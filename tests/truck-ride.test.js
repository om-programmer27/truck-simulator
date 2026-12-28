import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {Scene,Vector3} from 'three'
import {Motor} from '../src/motor.js'
import {Renderer} from '../src/renderer.js'
import {LightRig} from '../src/light.js'
import {Worker} from 'node:worker_threads'
import {resolveObjectURL} from 'node:buffer'
import {loadTruckGLTF} from '../src/truck-model.js'
import {Drive,TICK} from '../src/drive.js'
import {setup,stepChassis} from '../src/chassis.js'
import {sampleRide} from '../src/ride.js'
import {bank,bridges,grade,roadPoint} from '../src/route.js'
import {canCouple,stepTrailer} from '../src/trailer.js'
import {TRUCK} from '../src/truck-spec.js'

function close(a,b){
  assert.ok(Math.abs(a-b)<1e-8,a+' differs from '+b)
}

test('All eight hubs follow the road independently in the truck frame',()=>{
  const s=new Drive()
  s.reset(6035)
  s.yaw=.11
  const cy=Math.cos(s.yaw),sy=Math.sin(s.yaw)
  const surface=(d,l)=>roadPoint(d,l,-.00117*l*l).y
  for(let i=0;i<setup.length;i++){
    s.select(i)
    const {wheels,trailerWheels}=sampleRide(s,setup[i],TICK,0,cy,sy,setup[i].front,9.81)
    const hubs=[...wheels,...trailerWheels]
    assert.equal(hubs.length,8)
    assert.deepEqual(hubs.map(w=>w.z),[TRUCK.front,TRUCK.rear,...TRUCK.trailerAxles].flatMap(z=>[z,z]))
    for(const [j,w] of hubs.entries()){
      close(w.x,(j%2?1:-1)*(j<2?TRUCK.offset:TRUCK.rearOffset))
      close(w.d,s.d-w.z*cy-w.x*sy)
      close(w.l,s.l+w.x*cy-w.z*sy)
      const plane=surface(s.d,s.l)-w.z*grade(s.d)+w.x*bank(s.d)
      close(plane+w.travel,surface(w.d,w.l))
    }
    close(wheels.reduce((total,w)=>total+w.load,0),1)
  }
})

test('A bridge joint reaches the trailer tandems separately from the tractor',()=>{
  const s=new Drive()
  const cfg=setup[s.carId]
  for(const [axle,z] of TRUCK.trailerAxles.entries()){
    s.reset(bridges[0][0]+18+z)
    const {wheels,trailerWheels}=sampleRide(s,cfg,TICK,18,1,0,cfg.front,9.81)
    assert.ok(wheels.every(w=>!w.joint))
    for(const [i,w] of trailerWheels.entries()){
      assert.equal(w.joint>0,Math.floor(i/2)===axle)
    }
  }
})

test('Trailer spin follows signed contact speed, independent of drive axle lock',()=>{
  for(const speed of [12,-4]){
    const s=new Drive()
    s.reset(820)
    s.vel=speed
    s.rot=.18
    s.hand=1
    stepChassis(s,{hand:1},TICK)
    close(s.rearWheel,0)
    assert.equal(Math.sign(s.frontWheel),Math.sign(speed))
    const [left,right]=s.ride.trailerWheels
    const hitchSide=s.sideVel-s.rot*TRUCK.rear
    const tandem=(TRUCK.trailerAxles[0]+TRUCK.trailerAxles[1])/2
    const mid=(s.rot-hitchSide/(tandem-TRUCK.rear))*TICK/2
    const forward=s.vel*Math.cos(mid)-hitchSide*Math.sin(mid)
    close((left.spin-right.spin)*TRUCK.radius,s.trailer.rate*2*TRUCK.rearOffset*TICK)
    for(const w of s.ride.trailerWheels){
      close(w.spin*TRUCK.radius,(forward-s.trailer.rate*w.x)*TICK)
      assert.equal(Math.sign(w.spin),Math.sign(speed))
    }
    s.reset()
    assert.ok(s.ride.trailerWheels.every(w=>w.spin===0))
  }
})

test('Fifth wheel tracks a turn, straightens forward and limits a reverse jackknife',()=>{
  const s=new Drive()
  s.trafficEnabled=false
  s.reset(100)
  s.vel=6
  for(let i=0;i<81;i++)s.tick({turn:.72})
  assert(s.trailer.angle>.1&&s.trailer.angle<s.yaw)
  const wheel=s.ride.trailerWheels[0]
  const straight=s.l+wheel.x*Math.cos(s.yaw)-wheel.z*Math.sin(s.yaw)
  assert(wheel.l>straight+.25)
  s.rot=s.sideVel=0
  s.vel=6
  for(let i=0;i<120;i++)stepTrailer(s,TICK)
  assert(s.trailer.angle>0&&s.trailer.angle<.04)
  for(const sign of [-1,1]){
    s.vel=-4
    s.trailer.angle=sign*.3
    for(let i=0;i<240;i++)stepTrailer(s,TICK)
    close(s.trailer.angle,sign*TRUCK.maxArticulation)
  }
})

test('A parked trailer stays fixed through drive-away, reverse and coupling',()=>{
  const latch=[]
  const s=new Drive((type,value)=>{if(type==='trailer')latch.push(value)})
  s.trafficEnabled=false
  s.reset(100)
  s.vel=3
  assert(s.toggleTrailer())
  assert(s.trailer.attached)
  s.vel=0
  s.toggleTrailer()
  const snapshot=structuredClone(s.trailer.parked)
  assert(canCouple(s))
  s.l+=.6
  assert(!canCouple(s))
  s.l-=.6
  // Allow for the steeper departure grade on the alpine pass.
  for(let i=0;i<360&&s.d<=110;i++)s.tick({throttle:1})
  assert(s.d>110)
  assert.deepEqual(s.ride.trailerWheels,snapshot.wheels)
  assert.deepEqual(s.trailer.parked.position.toArray(),Object.values(snapshot.position))
  assert(!canCouple(s))
  for(let i=0;i<1000;i++)s.tick({brake:1})
  assert.equal(s.gear,-1)
  assert(canCouple(s))
  assert.equal(s.vel,0)
  assert.deepEqual(s.ride.trailerWheels,snapshot.wheels)
  s.toggleTrailer()
  assert(s.trailer.attached)
  assert.deepEqual(latch,[false,true])
  s.toggleTrailer()
  s.recover()
  assert(!s.trailer.attached)
  s.reset()
  assert(s.trailer.attached)
})

test('Truck.glb pivots the box and tandem at the plate and parks them independently',async()=>{
  const glb=await readFile(new URL('../public/Truck.glb',import.meta.url))
  const url=URL.createObjectURL(new Blob([glb]))
  const shim=!globalThis.ProgressEvent
  if(shim)globalThis.ProgressEvent=class {}
  let data
  // Run Three's actual Draco worker against its packaged decoder in Node.
  const files=globalThis.__stradaFiles={}
  for(const name of ['draco_wasm_wrapper.js','draco_decoder.wasm']){
    const bytes=await readFile(new URL('../node_modules/three/examples/jsm/libs/draco/gltf/'+name,import.meta.url))
    files['draco/'+name]=URL.createObjectURL(new Blob([bytes]))
  }
  const previous=globalThis.Worker
  globalThis.Worker=class {
    constructor(url){
      this.ready=resolveObjectURL(url).text().then(source=>{
        const worker=new Worker(`
          const {parentPort}=require('node:worker_threads')
          globalThis.self=globalThis
          self.postMessage=(msg,buffers)=>parentPort.postMessage(msg,buffers)
          parentPort.on('message',data=>self.onmessage({data}))
          ${source}
        `,{eval:true})
        worker.on('message',data=>this.onmessage({data}))
        return worker
      })
    }
    postMessage(...args){this.ready.then(worker=>worker.postMessage(...args))}
    terminate(){this.ready.then(worker=>worker.terminate())}
  }
  try{data=await loadTruckGLTF(url)}
  finally{
    globalThis.Worker=previous
    for(const uri of Object.values(files))URL.revokeObjectURL(uri)
    delete globalThis.__stradaFiles
    URL.revokeObjectURL(url)
    if(shim)delete globalThis.ProgressEvent
  }
  const s=new Drive(),scene=new Scene(),u=new LightRig({}).u
  const car=new Motor({...data,id:0},u,'',0)
  scene.add(car)
  const draw=()=>Renderer.prototype.updateCar.call({scene,u,car},s)
  const hub=()=>car.rims[4].getWorldPosition(new Vector3())
  s.reset(1380)
  draw()
  const pin=car.trailer.position.clone(),initial=hub()
  close(pin.z,TRUCK.rear)
  close(pin.y,TRUCK.fifthWheelHeight)
  assert(car.trailer.getObjectByName('Insulated_box__|__main_panels'))
  assert(!car.shell.getObjectByName('Insulated_box__|__main_panels'))
  s.trailer.angle=.27
  draw()
  const turned=hub()
  assert(turned.distanceTo(initial)>.7)
  close(car.trailer.position.distanceTo(pin),0)
  s.toggleTrailer()
  draw()
  assert.equal(car.trailer.parent,scene)
  assert.equal(car.landingGear.position.y,0)
  close(hub().distanceTo(turned),0)
  s.d+=20
  draw()
  close(hub().distanceTo(turned),0)
  s.d-=20
  s.toggleTrailer()
  draw()
  assert.equal(car.trailer.parent,car)
  assert(car.landingGear.position.y>.4)
  close(hub().distanceTo(turned),0)
})
