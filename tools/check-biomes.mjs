// Run after npm run build. Sample each region in a clean browser profile,
// including both sides of the three blends and a reverse jump on the HUD.
import {preview} from 'vite'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {CHUNK,LENGTH,finishName} from '../src/route.js'
import {lengthLabel} from '../src/hud.js'
import {biomes,biomeAt} from '../src/biomes.js'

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
  console.log(await page.evaluate(quality=>{
    app.still=false
    Object.assign(app.prefs,{quality,imperial:false,dynamic:true,weather:0,muted:true,fps:true})
    app.applyPrefs()
    // Studio mode normally has no animation loop. Use the live frame
    // scheduler, physics and adaptive resolution during driving samples.
    app.saving=true
    requestAnimationFrame(app.frame)
    const gl=game.r.getContext(),info=gl.getExtension('WEBGL_debug_renderer_info')
    return {renderer:info&&gl.getParameter(info.UNMASKED_RENDERER_WEBGL),preset:game.view.label,
      width:game.mainTarget.width,height:game.mainTarget.height}
  },Number(process.env.QUALITY||0)))
  for(const d of [0,820,2125,2249,2250,2375,3260,4375,4499,4500,4625,5260,6625,6749,6750,6875,7140,7968,8660,9000,2249]){
    const result=await page.evaluate(async d=>{
      const gl=game.r.getContext()
      show(d,'journey',0)
      const place=document.getElementById('place').textContent
      const remain=document.getElementById('remain').textContent
      const next=document.getElementById('next').textContent
      const progress=parseFloat(document.getElementById('progress').style.transform.slice(7))
      let fps=null
      if([820,3260,5260,7140,8660].includes(d)){
        app.resetStats()
        app.last=app.lastDraw=0
        app.saving=false
        state.started=true
        state.vel=16
        state.toggleCruise()
        const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))
        await wait(3600)
        const start=performance.now(),frame=game.frame
        await wait(3000)
        fps=Math.round(1000*(game.frame-frame)/(performance.now()-start))
        app.saving=true
        if(state.d<=d||!fps)throw Error('Drive stalled at '+d)
      }
      const programs=game.r.info.programs
      return {place,remain,next,progress,fps,scale:game.scale,linked:programs.every(p=>gl.getProgramParameter(p.program,gl.LINK_STATUS)),
        count:programs.length,error:gl.getError(),lost:gl.isContextLost()}
    },d)
    console.log(d,result.place,result.count,'programs',result.fps?result.fps+' FPS at scale '+result.scale:'')
    assert.deepEqual(errors,[])
    assert.equal(result.place,biomes[biomeAt(d)].name)
    assert.equal(result.remain,lengthLabel(LENGTH-d))
    assert.equal(result.next,finishName)
    assert(Math.abs(result.progress-d/LENGTH)<.000001)
    assert(result.count>0&&result.linked&&!result.lost)
    assert.equal(result.error,0)
  }
  // Run every physics tick from rest. Render at least once per streamed
  // road packet, including inside each bore and across each deck.
  const drive=await page.evaluate(async chunk=>{
    show(0,'journey',0)
    const gl=game.r.getContext(),zones=new Set()
    let frames=0,station=0
    state.toggleCruise()
    while(!state.finished&&state.time<480){
      state.tick()
      if(state.d<station&&!state.finished)continue
      game.draw(state,state.time)
      app.hud.nextMap=0
      app.hud.update(state,performance.now(),0)
      zones.add(document.getElementById('place').textContent)
      if(gl.getError()||gl.isContextLost())throw Error('WebGL failure at '+state.d)
      frames++
      station+=chunk
      await new Promise(requestAnimationFrame)
    }
    const linked=game.r.info.programs.every(p=>gl.getProgramParameter(p.program,gl.LINK_STATUS))
    return {finished:state.finished,d:state.d,time:state.runTime,splits:state.sectorTimes,
      zones:[...zones],frames,linked,programs:game.r.info.programs.length}
  },CHUNK)
  console.log(drive)
  assert.deepEqual(errors,[])
  assert(drive.finished&&drive.d===LENGTH&&drive.linked)
  assert(drive.time>=360&&drive.time<=480)
  assert.deepEqual(drive.zones,biomes.map(b=>b.name))
}finally{
  await browser?.close()
  await server.close()
}
