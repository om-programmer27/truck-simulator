import test from 'node:test'
import assert from 'node:assert/strict'
import {Drive,TICK} from '../src/drive.js'
import {setup,stepChassis} from '../src/chassis.js'
import {sampleRide} from '../src/ride.js'
import {bank,grade,roadPoint} from '../src/route.js'
import {TRUCK} from '../src/truck-spec.js'

function close(a,b){
  assert.ok(Math.abs(a-b)<1e-8,a+' differs from '+b)
}

test('All eight hubs follow the road independently in the truck frame',()=>{
  const s=new Drive()
  s.reset(16035)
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
    s.reset(730+z)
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
    for(const w of s.ride.trailerWheels){
      close(w.spin*TRUCK.radius,(s.vel-s.rot*w.x)*TICK)
      assert.equal(Math.sign(w.spin),Math.sign(speed))
    }
    s.reset()
    assert.ok(s.ride.trailerWheels.every(w=>w.spin===0))
  }
})
