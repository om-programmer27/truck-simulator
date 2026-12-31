import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {previewDrive} from './drive-preview.mjs'

function layout(){
  const frame=window.frameElement.getBoundingClientRect()
  const rects=[]
  const issues=[]
  function add(el,dx=0,dy=0){
    const {left,top,width,height}=el.getBoundingClientRect()
    if(!width||!height||getComputedStyle(el).opacity==='0')return
    const x=left+dx,y=top+dy,r=x+width,b=y+height
    const name=el.id||el.dataset.do||el.dataset.hold||el.className
    if(x<-.5||y<-.5||r>innerWidth+.5||b>innerHeight+.5)issues.push(name+' clipped')
    for(const box of rects){
      if(x<box.r-.5&&box.x<r-.5&&y<box.b-.5&&box.y<b-.5)issues.push(name+' overlaps '+box.name)
    }
    rects.push({name,x,y,r,b})
  }
  const selectors='.objective,.quick button,#timer,#fps,.navigator,.instruments,#gearbox,#truckBar,#touch button,#signal,#pumpAction,#now'
  for(const el of document.querySelectorAll(selectors))add(el)
  if(parent.document.documentElement.classList.contains('expanded')){
    for(const el of parent.document.querySelectorAll('.stage-actions button')){
      if(el.getBoundingClientRect().bottom>frame.top)add(el,-frame.left,-frame.top)
    }
  }
  return {issues,rects}
}
const web=await previewDrive()
const errors=[]
let b
try{
 b=await chromium.launch({channel:process.env.CHANNEL||'msedge',args:['--enable-unsafe-swiftshader','--use-angle=swiftshader','--mute-audio']})
 const page=await b.newPage({hasTouch:true,isMobile:true,viewport:{width:844,height:390}})
 page.setDefaultTimeout(120000)
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text().replace(/\?apikey=[^']+/g,'?[redacted]'))})
 page.on('pageerror',e=>errors.push(e.message))
 await page.addInitScript(()=>{
   localStorage.setItem('strada-passo-sera-1',JSON.stringify({quality:1,muted:true,frameLimit:1}))
 })
 await page.route('https://**/*',r=>r.fulfill({json:[]}))
 await page.routeWebSocket('wss://**/*',ws=>ws.close())
 await page.route('**/game.html',r=>r.fulfill({status:302,headers:{location:'/game.html?diagnostics=1'}}))
 await page.goto(web.origin,{waitUntil:'domcontentloaded'})
 await page.locator('#launch').tap()
 await page.locator('#expand').tap()
 const frame=page.frames()[1]
 await frame.waitForURL('**/game.html?diagnostics=1')
 console.log('Loading',frame.url())
 await frame.waitForFunction(()=>window.ready,null,{timeout:360000})
 console.log('Game loaded')
 await frame.evaluate(()=>app.menu.act('haul-0'))
 await frame.locator('#hud').waitFor({state:'visible'})
 mkdirSync('temp/mobile-hud',{recursive:true})
 const check=async label=>{
   const {issues,rects}=await frame.evaluate(layout)
   await page.screenshot({path:'temp/mobile-hud/'+label+'.png'})
   if(issues.length)console.log(label,issues,rects)
   assert.deepEqual(issues,[],label)
 }
 await frame.evaluate(()=>{
   const original=app.action.bind(app)
   window.taps=[]
   app.action=name=>{taps.push(name);original(name)}
 })
 const cdp=await page.context().newCDPSession(page)
 for(const hold of ['steer','throttle','brake','hand','left','right']){
   await frame.evaluate(hold=>{
     app.prefs.steering=Number(hold==='left'||hold==='right')
     app.hud.updatePrefs(app.prefs)
     if(!app.state.autopilot)app.action('pilot')
   },hold)
   assert.equal(await frame.evaluate(()=>app.state.autopilot),true)
   const button=frame.locator('[data-hold="'+hold+'"]')
   assert.deepEqual(await button.evaluate(el=>{
     const style=getComputedStyle(el)
     return [style.touchAction,style.userSelect,style.pointerEvents]
   }),['none','none','auto'])
   await button.tap()
   assert.equal(await frame.evaluate(()=>app.state.autopilot),false,hold)
 }
 await frame.evaluate(()=>{app.prefs.steering=0;app.hud.updatePrefs(app.prefs)})
 console.log('Steering, brake, handbrake and accelerator taps took control')
 for(const [width,height] of [[844,390],[915,412]]){
   await page.setViewportSize({width,height})
   await frame.waitForFunction(w=>innerWidth===w,width)
   const bar=frame.locator('#truckBar')
   await bar.evaluate(el=>el.scrollLeft=0)
   await check(width+'-auto')
   await frame.locator('#shiftMode').tap()
   await frame.locator('#paddles').waitFor({state:'visible'})
   await check(width+'-manual')
   const {x,y,width:w,height:h}=await bar.boundingBox()
   const swipe=(type,dx)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:x+dx,y:y+h/2}]})
   await frame.evaluate(()=>taps.length=0)
   await bar.evaluate(el=>{window.finishedSwipe=new Promise(done=>el.addEventListener('scrollend',()=>done(true),{once:true}))})
   await swipe('touchStart',w-18)
   for(let i=1;i<=8;i++)await swipe('touchMove',w-18-(w-36)*i/8)
   await swipe('touchEnd')
   await frame.waitForFunction(()=>window.finishedSwipe)
   assert.ok(await bar.evaluate(el=>el.scrollLeft>40))
   assert.deepEqual(await frame.evaluate(()=>taps),[])
   await bar.evaluate(el=>el.scrollLeft=0)

   const actions=['range','jake','retarder','diffLock','pilot','ignition','trailer','highBeam','hazards','wipers','horn']
   for(const name of actions){
     const btn=bar.locator('[data-do="'+name+'"]')
     await btn.evaluate(el=>el.scrollIntoView({inline:'center',block:'nearest',behavior:'instant'}))
     await btn.tap()
     assert.equal(await frame.evaluate(()=>taps.at(-1)),name)
     if(name==='pilot'||name==='ignition')await btn.tap()
   }
   await check(width+'-end')
   for(const name of ['upshift','downshift']){
     await frame.locator('[data-do="'+name+'"]').tap()
     assert.equal(await frame.evaluate(()=>taps.at(-1)),name)
   }
   await frame.locator('#shiftMode').tap()
   assert.equal(await frame.evaluate(()=>app.state.manual),false)
   console.log(width+'x'+height+' checked')
 }
 await page.locator('#expand').tap()
 await page.locator('#expand[aria-pressed=false]').waitFor()
 await page.locator('#leave').tap()
 await page.locator('#launch').waitFor()
 assert.deepEqual(errors,[])
}finally{
 console.log('Browser errors',errors)
 await b?.close()
 await web.close()
}
