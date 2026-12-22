// Run after npm run build. Exercise real controls, both meshes and the rain shader.
import {preview} from 'vite'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {tunnels} from '../src/route.js'

const server=await preview({preview:{host:'127.0.0.1',port:0,open:false}})
let browser
try{
  browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',headless:true,args:['--enable-gpu','--mute-audio']})
  const page=await browser.newPage({viewport:{width:1280,height:720}})
  const errors=[]
  page.on('pageerror',e=>errors.push(String(e)))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  const url=new URL('?test=1&hud',server.resolvedUrls.local[0])
  await page.goto(url.href)
  await page.waitForFunction(()=>window.ready||document.querySelector('#load.error'),null,{timeout:120000})
  assert(await page.evaluate(()=>!!window.ready),await page.locator('#loadMessage').textContent())
  await page.evaluate(()=>{
    app.still=false
    Object.assign(app.prefs,{quality:0,weather:0,muted:true})
    app.applyPrefs()
    show(4710,'afternoon',4)
  })
  const shot=async name=>{
    if(process.env.SHOTS)await page.screenshot({path:'temp/wipers-'+name+'.png'})
  }
  await shot('park')
  for(let step=0;step<=8;step++){
    const sample=await page.evaluate(step=>{
      if(step)state.tick(undefined,1/(8*1.32))
      game.draw(state,state.time,null,true)
      const blades=[game.car.shell,game.cockpit.root].flatMap(root=>
        root.children.filter(m=>m.name.startsWith('Wiper ')).map(m=>m.quaternion.toArray()))
      return {blades,mode:state.wiperMode,sweep:state.wiperSweep,cabin:game.cockpit.root.visible}
    },step)
    assert.equal(sample.mode,3)
    assert(sample.cabin)
    assert.equal(sample.blades.length,4)
    for(const q of sample.blades)assert.deepEqual(q,sample.blades[0])
    assert(Math.abs(sample.sweep-(1-Math.cos(step*Math.PI/4))/2)<.0001)
    if(step===4){
      await shot('top')
      await page.evaluate(()=>game.draw(state,state.time,{azimuth:Math.PI,radius:7,pitch:.28,height:2.25,fov:29},true))
      await shot('front')
    }
  }
  console.log('Cabin and exterior blades synchronized')
  await page.evaluate(()=>document.querySelector('#indWip').click())
  assert.equal(await page.evaluate(()=>state.wiperMode),0)
  for(const mode of [1,2,3,4]){
    await page.keyboard.press('o')
    assert.equal(await page.evaluate(()=>state.wiperSetting),mode)
  }
  const modes=await page.evaluate(()=>{
    show(4520,'afternoon',4)
    const light=state.wiperMode
    state.weather=game.rig.weather=3
    state.tick(undefined,2)
    const delayed=state.wiperMode
    state.tick(undefined,2.5)
    game.draw(state,state.time,null,true)
    return [light,delayed,state.wiperMode,state.wiperSweep]
  })
  assert.deepEqual(modes,[2,2,0,0])
  console.log('Rain sensing, dry delay, parking, HUD button and keyboard passed')
  const beams=async(d,label,power)=>{
    const value=await page.evaluate(d=>{
      show(d,'afternoon',0)
      return [document.querySelector('#indBeam span').textContent,
        ...['Left','Right'].map(side=>game.car.shell.getObjectByName(side+' projector').intensity),
        game.car.params.lamps.value,game.u.lampsOn.value]
    },d)
    assert.deepEqual(value.slice(0,3),[label,power,power],'Beam test at '+d+' got '+value)
    assert.equal(value[3],value[4])
    assert.equal(value[4]>0,power>0)
  }
  for(const [a,b] of tunnels){
    await beams(a-10,'LOW',135)
    await beams((a+b)/2,'LOW',135)
    await beams(b+12,'OFF',0)
  }
  await page.keyboard.press('Shift+i')
  await beams(1500,'LOW',135)
  await beams(1680,'LOW',135)
  await page.keyboard.press('i')
  await beams(1500,'HIGH',460)
  await beams(1680,'HIGH',460)
  await page.keyboard.press('i')
  await beams(1680,'LOW',135)
  await page.keyboard.press('Shift+i')
  await beams(1680,'OFF',0)
  console.log(tunnels.length,'tunnel approaches, interiors, exits and manual lights passed')
  const info=await page.evaluate(()=>{
    const gl=game.r.getContext(),programs=game.r.info.programs
    return {programs:programs.length,linked:programs.every(p=>gl.getProgramParameter(p.program,gl.LINK_STATUS)),
      error:gl.getError(),lost:gl.isContextLost()}
  })
  console.log(info)
  assert(info.programs&&info.linked&&!info.lost&&!info.error)
  assert.deepEqual(errors,[])
}finally{
  await browser?.close()
  await server.close()
}
