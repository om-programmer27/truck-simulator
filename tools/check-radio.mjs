import {chromium} from 'playwright'
import assert from 'node:assert/strict'
// Run against npm run dev in a clean browser profile.
const browser=await chromium.launch({channel:'chrome',args:['--enable-gpu']})
try{
 const page=await browser.newPage({viewport:{width:1280,height:720}})
 const errors=[],audio=[]
 page.on('pageerror',e=>errors.push(String(e)))
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
 page.on('request',r=>{if(/\.(mp3|wav|ogg)/.test(r.url()))audio.push(r.url())})
 await page.goto('http://127.0.0.1:5173/?test=1&hud')
 await page.waitForFunction(()=>window.ready||document.querySelector('#load.error'),null,{timeout:150000})
 const pos=await page.evaluate(()=>{
  app.prefs.camera=4;app.applyPrefs();show(0,'journey',4)
  requestAnimationFrame(app.frame)
  const screen=game.cockpit.radioScreen
  const pt=screen.position.clone().set(0,-.055,0).applyMatrix4(screen.matrixWorld).project(game.camera)
  return {x:(pt.x+1)*innerWidth/2,y:(1-pt.y)*innerHeight/2}
 })
 console.log(pos,await page.locator('#radio').innerText())
 for(let i=1;i<=5;i++){
  if(i===2)await page.locator('#radio').click()
  else if(i===3)await page.mouse.click(pos.x,pos.y)
  else await page.keyboard.press('m')
  await page.waitForFunction(index=>{
   const r=app.audio.radio
   return r.index===index&&(index?Math.max(...r.bars)>.15:!r.channel)
  },i%5)
  await page.waitForTimeout(450)
  const status=await page.evaluate(()=>{
   const r=app.audio.radio
   return [r.index,r.station?.name,Math.max(...r.bars),r.revision,game.cockpit.radioScreen.material.uniforms.screenMap.value.version,app.audio.ac.state,game.r.getContext().getError()]
  })
  console.log(status,await page.locator('#radio').innerText(),errors,audio)
  if(process.env.CAPTURE&&i===2)await page.screenshot({path:'temp/radio.png'})
  assert.equal(status[0],i%5)
  assert.equal(status[6],0)
  if(i===5)assert.equal(status[2],0)
  else{
   assert((await page.locator('#radio').innerText()).includes(status[1]))
   await page.waitForFunction(old=>game.cockpit.radioScreen.material.uniforms.screenMap.value.version>old,status[4])
  }
  if(i===1){
   await page.keyboard.press('Shift+m')
   assert(await page.evaluate(()=>app.prefs.muted&&!app.audio.radio.channel))
   await page.keyboard.press('Shift+m')
   assert(await page.evaluate(()=>!!app.audio.radio.channel))
   await page.waitForFunction(()=>app.audio.radio.output.gain.value>.1)
   await page.evaluate(()=>app.audio.cue('airRelease',{strength:.85}))
   await page.waitForFunction(()=>app.audio.radio.output.gain.value<.025)
   await page.waitForFunction(()=>app.audio.radio.output.gain.value>.1)
  }
 }
 assert.deepEqual(errors,[])
 assert.deepEqual(audio,[])
}finally{await browser.close()}
