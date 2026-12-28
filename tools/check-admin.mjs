// Browser regression check with a fake Supabase project and a deterministic game clock.
import {createServer} from 'vite'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'

process.env.VITE_ADMIN_PASS='test-password'
const server=await createServer({server:{host:'127.0.0.1',port:0},define:{
  'import.meta.env.VITE_SUPABASE_URL':JSON.stringify('https://test.invalid'),
  'import.meta.env.VITE_SUPABASE_ANON_KEY':JSON.stringify('test-key'),
  'import.meta.env.VITE_ADMIN_USER':JSON.stringify('test-driver')
}})
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge',headless:true})
try{
  await server.listen()
  const url=server.resolvedUrls.local[0]
  const page=await browser.newPage()
  page.setDefaultTimeout(25000)
  const events=[],errors=[]
  let online=false,requests=0
  page.on('pageerror',error=>errors.push(error.message))
  await page.routeWebSocket('wss://test.invalid/**',ws=>ws.close())
  await page.route('https://**/*',route=>{
    const req=route.request()
    const {hostname,pathname}=new URL(req.url())
    if(hostname==='www.gstatic.com'&&pathname.startsWith('/draco/'))return route.fulfill({status:204})
    assert.equal(hostname,'test.invalid')
    if(!online)return route.fulfill({status:400,json:{message:'Offline'}})
    if(pathname.endsWith('/comments')){
      return route.fulfill({headers:{'Content-Range':'0-0/1005','Access-Control-Expose-Headers':'Content-Range'},
        json:[{driver_name:'Driver',created_at:new Date().toISOString(),note:'<b>Safe</b>'}]})
    }
    if(pathname.endsWith('/analytics_events')){
      events.push(req.postDataJSON())
      return route.fulfill({status:201})
    }
    assert.equal(pathname,'/rest/v1/rpc/portal_analytics')
    requests++
    return route.fulfill({json:{visitors:4,players:1,seconds:3720,qr:6,tips:2}})
  })
  await page.route('**/src/main.js*',route=>route.fulfill({contentType:'application/javascript',body:
    'export async function launch(){return window.app={menu:{page:"pause"},clearInput(){},invalidate(){},audio:{sleep(){}}}}'}))
  const visible=selector=>page.locator(selector).waitFor()
  const value=selector=>page.locator(selector).innerText()
  async function publicOnly(){
    await visible('#launch')
    assert.doesNotMatch(await value('body'),/admin|logout|sign in|analytics/i)
    assert.equal(await page.locator('a[href*="admin"],input[type=password],.console').count(),0)
  }
  for(const route of ['#/admin','/#/admin','#//admin/overview','#Admin','?admin=1','?test=1&admin=1#play']){
    await page.goto(url+route)
    await visible('.signin [name=username]')
    await visible('.signin input[type=password]')
    await visible('.signin button[type=submit]')
    assert.match(await value('.signin'),/Admin Analytics Dashboard/i)
    assert.equal(await page.locator('#launch,.report').count(),0)
    assert.equal(await page.evaluate(()=>sessionStorage.getItem('truck-simulator:session_id')),null)
  }
  console.log('Signed-out visits via admin hashes, double slash and query passed')
  await page.goto(url)
  await publicOnly()
  await page.reload()
  await publicOnly()
  await page.click('#launch')
  await page.waitForFunction(()=>!!document.querySelector('iframe')?.contentWindow.app?.onPlayTime)
  await page.evaluate(()=>{
    const {app}=document.querySelector('iframe').contentWindow
    for(let i=0;i<61;i++)app.onPlayTime(1)
  })
  await page.click('#leave')
  await page.click('.donate')
  await page.click('#tip')
  await page.waitForFunction(()=>Object.keys(localStorage).filter(k=>k.startsWith('truck-simulator:pending:')).length===6)
  await page.locator('textarea').fill('Local comment')
  await page.click('#comment-form button')
  await visible('#feed strong')
  const before=await page.evaluate(()=>performance.timeOrigin)
  await page.evaluate(()=>location.hash='/admin')
  await visible('.signin')
  assert.equal(await page.evaluate(()=>performance.timeOrigin),before,'admin entry reloaded the portal')
  assert.equal(await page.locator('#launch,iframe').count(),0)
  await page.evaluate(()=>location.hash='/admin/overview')
  await visible('.signin')
  assert.equal(await page.evaluate(()=>performance.timeOrigin),before)
  await page.fill('[name=username]','test-driver')
  await page.fill('[name=password]','incorrect')
  await page.click('[type=submit]')
  await visible('[role=alert]')
  assert.equal(await page.locator('.report').count(),0)
  if(process.env.CAPTURE)await page.screenshot({path:'temp/admin-login.png'})
  await page.fill('[name=password]','test-password')
  await page.click('[type=submit]')
  await visible('#refresh:enabled')
  assert.equal(await value('#visitors'),'1')
  assert.equal(await value('#players'),'1 · 100%')
  assert.equal(await value('#time'),'0h 1m 0s')
  assert.equal(await value('#qr'),'1')
  assert.equal(await value('#tips'),'1')
  assert.equal(await value('#confirmed'),'0')
  assert.equal(await value('.notes li p'),'Local comment')
  await page.click('#confirm')
  await page.reload()
  await visible('#refresh:enabled')
  assert.equal(await value('#confirmed'),'1')
  await page.click('#undo')
  assert.equal(await value('#confirmed'),'0')
  console.log('Public isolation, hash gate, session login, local comments, events and UPI counter passed')
  online=true
  await page.click('#refresh')
  await visible('#refresh:enabled')
  assert.equal(requests,1)
  assert.equal(events.length,6)
  assert.equal(new Set(events.map(row=>row.session_id)).size,1)
  assert.equal(new Set(events.map(row=>row.id)).size,6)
  assert.deepEqual(events.map(row=>row.event_type).sort(),['donate_view','donate_view','game_start','page_view','play_heartbeat','play_heartbeat'])
  assert.equal(events.reduce((n,event)=>n+event.play_seconds,0),60)
  assert.equal(await value('#viewers'),'3 · 75%')
  assert.equal(await value('#players'),'1 · 25%')
  assert.equal(await value('#average'),'0h 15m 30s')
  assert.equal(await value('#player-time'),'1h 2m 0s')
  assert.equal(await value('#comments'),(1005).toLocaleString())
  assert.equal(await value('.notes li p'),'<b>Safe</b>')
  assert.equal(await page.locator('.notes b').count(),0)
  for(const width of [1280,768,390,320]){
    await page.setViewportSize({width,height:850})
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width)
    if(process.env.CAPTURE)await page.screenshot({path:'temp/admin-'+width+'.png',fullPage:true})
  }
  await page.click('.back')
  await publicOnly()
  await page.goto(url+'?admin=1')
  await visible('#refresh:enabled')
  await page.click('#logout')
  await visible('.signin')
  await page.reload()
  await visible('.signin')
  await page.click('.back')
  await publicOnly()
  await page.goto(url+'?admin=0#play')
  await publicOnly()
  assert.equal(events.length,6)
  assert.deepEqual(errors,[])
  console.log('Supabase retry, exact totals, refresh, mobile layout, query gate and logout passed')
}finally{
  await browser.close()
  await server.close()
}
