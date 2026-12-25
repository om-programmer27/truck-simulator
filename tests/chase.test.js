import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,Mesh,PerspectiveCamera,Vector3} from 'three'
import {ChaseRig} from '../src/chase.js'
import {LENGTH,roadPoint,heading,grade,bank,bridges,ranges} from '../src/route.js'
import {TRUCK} from '../src/truck-spec.js'
import {reflectionWheels,wheelDetail} from '../src/truck-model.js'

test('Chase keeps the horizon, tractor and rear corners in view across the route',()=>{
  const cam=new PerspectiveCamera(),rig=new ChaseRig(),p=new Vector3()
  for(const aspect of [16/9,9/16])for(const vel of [0,31])for(let d=0;d<=LENGTH;d+=8){
    const l=1.38,center=roadPoint(d,l)
    cam.aspect=aspect
    rig.time=-Infinity
    rig.position(cam,{d,l,vel},center,0)
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
    const rear=d-TRUCK.tail-(vel?12.7:11.6)
    const eye=cam.position,base=roadPoint(rear),a=heading(rear)
    const offset=(eye.x-base.x)*Math.cos(a)+(eye.z-base.z)*Math.sin(a)
    const height=eye.y-base.y-bank(rear)*offset
    assert(height>=3.4&&height<=4&&Math.abs(offset)<(ranges(rear,bridges,20)?5:4))
    assert(Math.abs(cam.rotation.x-Math.atan(grade(d)))<.1)
    const h=heading(d)
    for(const x of [-1.28,1.28])for(const z of [-TRUCK.nose,TRUCK.tail])for(const y of [0,4]){
      p.set(x*Math.cos(h)-z*Math.sin(h),y-z*grade(d)+x*bank(d),x*Math.sin(h)+z*Math.cos(h))
      p.add(center).project(cam)
      assert(Math.max(Math.abs(p.x),Math.abs(p.y))<.98&&p.z<1,`corner at ${d}, aspect ${aspect}, ${p.toArray()}`)
    }
  }
})

test('Speed response is damped and independent of the presentation cap',()=>{
  function response(rate){
    const cam=new PerspectiveCamera(),rig=new ChaseRig(),center=roadPoint(40,1)
    const s={d:40,l:1,time:0,vel:0}
    rig.position(cam,s,center,0)
    s.vel=31
    for(let i=1;i<=rate/2;i++){
      s.time=i/rate
      rig.position(cam,s,center,0)
    }
    assert(rig.speed.value>0&&rig.speed.value<1)
    return cam.position
  }
  assert(response(30).distanceTo(response(60))<1e-8)
})

test('The main camera draws one wheel per spindle and leaves puddle tyres independent',()=>{
  const rims=Array.from({length:8},()=>new Group().add(new Mesh()))
  const cam=new PerspectiveCamera()
  cam.layers.enable(2)
  reflectionWheels({rims})
  for(const compact of [false,true,false]){
    wheelDetail(cam,compact)
    for(const rim of rims){
      const [original,road,wet]=rim.children
      assert.equal(cam.layers.test(original.layers),!compact)
      assert.equal(cam.layers.test(road.layers),compact)
      assert(!cam.layers.test(wet.layers)&&wet.layers.isEnabled(8))
      assert(road.geometry.index.count/3<1500)
      road.geometry.computeBoundingBox()
      assert(Math.abs(road.geometry.boundingBox.max.y-TRUCK.radius)<1e-6)
    }
  }
})
