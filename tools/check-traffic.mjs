// Run after npm run build. Optional SHOTS=1 saves inspection frames.
import {preview} from 'vite'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {roadTypes} from '../src/fleet.js'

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
  const counts=await page.evaluate(()=>{
    app.still=false
    Object.assign(app.prefs,{quality:0,weather:3,muted:true,traffic:true})
    app.applyPrefs()
    app.hud.root.hidden=true
    const counts={},samples=new Map()
    for(let d=0;d<23500;d+=47){
      state.reset(d)
      for(const t of state.traffic){
        counts[t.variant]=(counts[t.variant]||0)+1
        samples.set(t.variant,t)
      }
    }
    window.samples=samples
    return counts
  })
  console.log(counts)
  assert.deepEqual(Object.keys(counts),roadTypes.map(t=>String(t.variant)))
  for(const [d,weather,lamps] of [[800,3,0],[1520,3,1],[4710,0,.912]]){
    await page.evaluate(({d,weather})=>{
      game.rig.weather=weather
      show(d,'afternoon',3,null,0)
    },{d,weather})
    for(const {variant,label} of roadTypes){
      const result=await page.evaluate(({variant,d})=>{
        const sample=samples.get(variant)
        state.nearby=[-1,1].map(sign=>({...sample,active:true,d:d+11,l:sign*1.85,sign,brake:sign>0?1:0}))
        game.draw(state,0,null,true)
        const [a,b]=state.nearby.map(t=>game.trafficPool.get(t))
        return {label:a.data.label,shared:a.shell.geometry===b.shell.geometry,
          wheels:a.rims.length,lamps:a.params.lamps.value,brake:b.params.brake.value}
      },{variant,d})
      assert.deepEqual(result,{label,shared:true,wheels:4,lamps,brake:1})
      if(process.env.SHOTS)await page.screenshot({path:'temp/traffic-'+d+'-'+variant+'.png'})
    }
  }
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
