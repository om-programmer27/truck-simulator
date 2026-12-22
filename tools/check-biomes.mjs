// Run after npm run build. Sample each region in a clean browser profile,
// including both sides of the three blends and a reverse jump on the HUD.
import {preview} from 'vite'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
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
    Object.assign(app.prefs,{quality,dynamic:true,weather:0,muted:true,fps:true})
    app.applyPrefs()
    // Studio mode normally has no animation loop. Use the live frame
    // scheduler, physics and adaptive resolution during driving samples.
    app.saving=true
    requestAnimationFrame(app.frame)
    const gl=game.r.getContext(),info=gl.getExtension('WEBGL_debug_renderer_info')
    return {renderer:info&&gl.getParameter(info.UNMASKED_RENDERER_WEBGL),preset:game.view.label,
      width:game.mainTarget.width,height:game.mainTarget.height}
  },Number(process.env.QUALITY||0)))
  for(const d of [5610,5750,6000,6250,6420,7560,12750,13000,13250,14104,17150,18750,19000,19250,20290,23660,24000,5999]){
    const result=await page.evaluate(async d=>{
      const gl=game.r.getContext()
      show(d,'journey',0)
      const place=document.getElementById('place').textContent
      let fps=null
      if([5610,6420,7560,17150,20290,23660].includes(d)){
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
      return {place,fps,scale:game.scale,linked:programs.every(p=>gl.getProgramParameter(p.program,gl.LINK_STATUS)),
        count:programs.length,error:gl.getError(),lost:gl.isContextLost()}
    },d)
    console.log(d,result.place,result.count,'programs',result.fps?result.fps+' FPS at scale '+result.scale:'')
    assert.deepEqual(errors,[])
    assert.equal(result.place,biomes[biomeAt(d)].name)
    assert(result.count>0&&result.linked&&!result.lost)
    assert.equal(result.error,0)
  }
  assert.deepEqual(errors,[])
}finally{
  await browser?.close()
  await server.close()
}
