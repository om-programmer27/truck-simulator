// With npm run dev running, use node tools/check-mirrors.mjs [base URL].
import {chromium} from 'playwright'
import assert from 'node:assert/strict'

const browser=await chromium.launch({
  channel:process.env.BROWSER_CHANNEL||'chrome',headless:true,args:['--enable-gpu','--mute-audio']
})
try{
  const page=await browser.newPage({viewport:{width:1280,height:720}})
  const errors=[]
  page.on('pageerror',e=>errors.push(String(e)))
  page.on('console',m=>{
    if(m.type()==='error'||m.type()==='warning'&&/webgl|shader|glsl|gpu|three\./i.test(m.text()))errors.push(m.text())
  })
  await page.goto(new URL('?test=1&hud',process.argv[2]||'http://127.0.0.1:5173/').href)
  await page.waitForFunction(()=>window.ready||document.querySelector('#load.error'),null,{timeout:150000})
  assert(await page.evaluate(()=>!!window.ready),await page.locator('#loadMessage').textContent())
  console.log(await page.evaluate(async quality=>{
    Object.assign(app.prefs,{quality,fps:true,dynamic:true,muted:true,camera:4,weather:0,frameLimit:0})
    app.still=false
    app.applyPrefs()
    app.saving=true
    requestAnimationFrame(app.frame)
    const r=game.r,gl=r.getContext(),info=gl.getExtension('WEBGL_debug_renderer_info')
    const original=r.render,wings=game.cockpit.wings
    const tally=window.tally={left:0,right:0,main:0,triangles:0,calls:0,wingCalls:0,wingTriangles:0}
    r.render=function(scene,camera){
      const target=r.getRenderTarget()
      const side=camera===wings[0].camera?0:camera===wings[1].camera?1:-1
      const stats=r.info.render,calls=stats.calls,triangles=stats.triangles
      if(side>=0){
        if(r.shadowMap.autoUpdate||target!==wings[side].target||camera.layers.isEnabled(2))throw Error('Unsafe wing pass')
        if(side!==(game.frame&1))throw Error('Incorrect wing parity')
        if(target.width!==game.view.wingWidth||target.height!==game.view.wingHeight)throw Error('Invalid wing size')
        tally[side?'right':'left']++
      }else if(camera===game.camera){
        if(game.u.passId.value!==0||!game.camera.position.equals(game.u.eyePos.value))throw Error('Leaked mirror state')
        tally.main++
      }
      original.call(r,scene,camera)
      if(side>=0){
        tally.wingCalls+=stats.calls-calls
        tally.wingTriangles+=stats.triangles-triangles
      }
      tally.calls+=stats.calls-calls
      tally.triangles+=stats.triangles-triangles
    }
    show(0,'journey',0)
    if(tally.left||tally.right)throw Error('Wing pass in exterior view')
    show(0,'journey',4)
    if(tally.left!==1||tally.right!==1)throw Error('Stationary mirrors skipped')
    const start=performance.now()
    for(let i=0;i<30;i++)await new Promise(requestAnimationFrame)
    return {gpu:info&&gl.getParameter(info.UNMASKED_RENDERER_WEBGL),preset:game.view.label,
      idleHz:Math.round(30000/(performance.now()-start)),targets:wings.map(w=>[w.target.width,w.target.height])}
  },Number(process.env.QUALITY||2)))
  for(const d of [820,3260,5260,7060,7968]){
    const result=await page.evaluate(async d=>{
      show(d,'journey',4)
      app.last=app.lastDraw=0
      app.resetStats()
      state.started=true
      state.vel=16
      state.toggleCruise()
      const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))
      app.saving=false
      await wait(3200)
      for(const k in tally)tally[k]=0
      const start=performance.now(),frame=game.frame
      await wait(3000)
      app.saving=true
      const elapsed=performance.now()-start,frames=game.frame-frame
      const gl=game.r.getContext(),programs=game.r.info.programs
      return {frames,counter:document.getElementById('fps').textContent,left:tally.left,right:tally.right,main:tally.main,travel:Math.round(state.d-d),
        fps:+(1000*frames/elapsed).toFixed(1),scale:game.scale,wingHeight:game.cockpit.wings[0].target.height,calls:Math.round(tally.calls/frames),
        triangles:Math.round(tally.triangles/frames),wingCalls:Math.round(tally.wingCalls/frames),
        wingTriangles:Math.round(tally.wingTriangles/frames),programs:programs.length,
        linked:programs.every(p=>gl.getProgramParameter(p.program,gl.LINK_STATUS)),error:gl.getError(),lost:gl.isContextLost()}
    },d)
    console.log(d,result)
    assert.deepEqual(errors,[])
    assert(result.frames>0&&result.travel>0)
    assert.match(result.counter,/^[1-9]\d* FPS$/)
    assert.equal(result.main,result.frames)
    assert.equal(result.left+result.right,result.frames)
    assert(Math.abs(result.left-result.right)<=1)
    assert(result.wingCalls>0&&result.wingTriangles>0)
    assert(result.programs&&result.linked&&!result.lost&&!result.error)
    if(process.env.CAPTURE)await page.screenshot({path:'temp/wings-'+d+'.png'})
  }
  const status=await page.evaluate(()=>{
    // Exercise live transitions, including the comparison samplers on Low.
    const gl=game.r.getContext()
    for(const [quality,w,h,map] of [[3,256,512,2304],[1,128,256,0],[2,256,384,1024]]){
      app.prefs.quality=quality
      app.prefs.weather=2
      app.applyPrefs()
      show(1992,'journey',4)
      const {target}=game.cockpit.wings[0]
      if(target.width!==w||target.height!==h)throw Error('Wrong target after preset change')
      if(game.u.shadePixel.value!==(map?1/map:0)||game.u.planarRoad.value!==!!map)throw Error('Incorrect effects')
      if(map===1024&&game.shadowTex.height!==1024)throw Error('Medium atlas height')
      if(gl.getError())throw Error('WebGL error switching to '+game.view.label)
    }
    show(8700,'journey',4)
    show(3800,'journey',0)
    const programs=game.r.info.programs
    return {programs:programs.length,linked:programs.every(p=>gl.getProgramParameter(p.program,gl.LINK_STATUS)),
      error:gl.getError(),lost:gl.isContextLost()}
  })
  if(process.env.CAPTURE)await page.screenshot({path:'temp/tractor.png'})
  console.log('Weather and exterior checks',status)
  assert(status.linked&&!status.lost&&!status.error)
  assert.deepEqual(errors,[])
}finally{
  await browser.close()
}
