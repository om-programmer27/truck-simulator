import {chromium} from 'playwright'
// Render the five loading plates from a production build (npm run build).
import {mkdir} from 'node:fs/promises'
import {preview} from 'vite'
await mkdir('public/loading',{recursive:true})
const b=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',args:['--enable-gpu','--mute-audio']})
const server=await preview({preview:{host:'127.0.0.1'}})
try{
  const p=await b.newPage({viewport:{width:1920,height:1080}})
  p.on('pageerror',console.log)
  await p.goto(server.resolvedUrls.local[0]+'?test=1&samples=8')
  await p.waitForFunction(()=>window.ready,null,{timeout:150000})
  await p.evaluate(()=>{
   Object.assign(app.prefs,{quality:3,dynamic:false,traffic:false})
   app.applyPrefs()
   const orig=game.positionCamera.bind(game)
   game.positionCamera=function(s,o){
    orig(s,o)
    if(!o)return
    const c=this.camera,pos=this.car.position,theta=-this.car.rotation.y
    const pt=(x,y,z)=>pos.clone().add(pos.clone().set(x,y,z).applyAxisAngle(pos.clone().set(0,1,0),-theta))
    c.position.copy(pt(...o.from));c.lookAt(pt(...o.at));c.fov=o.fov;c.updateProjectionMatrix();c.updateMatrixWorld()
    this.u.eyePos.value.copy(c.position)
   }
   window.capture=([d,style,weather,from,at,fov])=>{
     game.rig.weather=weather
     const o=from?{azimuth:2.9,radius:12,pitch:.22,fov,from,at}:null
     show(d,style,from?0:4,o)
   }
  })
  const scenes=[
   [1976,'afternoon',0,[-7,1.6,-13],[0,2.18,1.45],29],
   [3928,'afternoon',0,[-5,2.3,-12],[0,2.24,1.7],33],
   [5302,'afternoon',0,[-19,10,-16],[0,2,4],30],
   [8733,'sunset',0,[-2.9,6.9,24],[0,3.45,3],34],
   [8070,'sunset',2]
  ]
  for(const [i,s] of scenes.entries()){
   await p.evaluate(s=>capture(s),s)
   await p.screenshot({path:'public/loading/truck-'+(i+1)+'.png'})
   console.log("Captured truck-"+(i+1))
  }
}finally{await b.close();server.httpServer.close()}
