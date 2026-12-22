import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,Vector3} from 'three'
import {Drive} from '../src/drive.js'
import {tunnels} from '../src/route.js'
import {AUTO,headlightPower,tunnelBeam} from '../src/truck-systems.js'
import {makeTruckWipers,truckWiperLayout} from '../src/truck-wipers.js'

test('paired blades park horizontally, stay apart and clear the cab pillars and header',()=>{
  const root=new Group(),wipe=makeTruckWipers(root,truckWiperLayout())
  const [driver,passenger]=root.children
  assert.equal(root.children.length,2)
  const vertex=new Vector3()
  for(let step=0;step<=200;step++){
    wipe((1-Math.cos(step*Math.PI/100))/2)
    assert(driver.quaternion.equals(passenger.quaternion))
    let rightEdge=-Infinity
    for(const mesh of root.children){
      const p=mesh.geometry.attributes.position
      let left=Infinity,right=-Infinity
      for(let i=0;i<p.count;i++){
        vertex.fromBufferAttribute(p,i).applyQuaternion(mesh.quaternion).add(mesh.position)
        left=Math.min(left,vertex.x)
        right=Math.max(right,vertex.x)
        assert(Math.abs(vertex.x)<1.02&&vertex.y<2.94)
        // The first box is the wiping edge. Glass spans y=2.242..2.962 m.
        if(i<24){
          assert(vertex.y>2.242&&vertex.y<2.962)
          if(step===0||step===200){
            assert(Math.abs(vertex.y-2.28)<.009)
            assert.equal(mesh.quaternion.w,1)
          }
        }
      }
      assert(left>rightEdge)
      rightEdge=right
    }
    if(step===100)assert(driver.quaternion.angleTo(new Group().quaternion)>1.4)
  }
})

test('changing weather drives two sweep rates with hysteresis, dry delay and parking',()=>{
  const s=new Drive()
  s.weather=0
  for(const [d,mode,hz] of [[4300,0,0],[4520,2,.74],[4710,3,1.32],[5400,0,0]]){
    s.reset(d)
    assert.equal(s.wiperSetting,AUTO)
    assert.equal(s.wiperMode,mode)
    s.tick(undefined,.25)
    assert(Math.abs(s.wiperPhase-hz*.25)<1e-6)
  }
  s.weather=null
  for(const [rain,mode] of [[.55,2],[.64,3],[.55,3],[.42,2]]){
    s.rain=rain
    s.tick()
    assert.equal(s.wiperMode,mode)
  }
  s.rain=0
  s.tick(undefined,2.9)
  assert.equal(s.wiperMode,2)
  s.tick(undefined,.2)
  assert.equal(s.wiperMode,0)
  s.tick(undefined,1.2)
  assert.equal(s.wiperPhase,0)
  assert.equal(s.wiperSweep,0)
})

test('manual wiper modes stay selected through rain, then AUTO resumes without jumping',()=>{
  const s=new Drive()
  s.weather=2
  s.reset(0)
  s.tick(undefined,.3)
  assert(s.wiperSweep>.5)
  for(const mode of [0,1,2,3]){
    const phase=s.wiperPhase
    assert.equal(s.cycleWipers(),mode)
    assert.equal(s.wiperPhase,phase)
    s.tick(undefined,1.3)
    assert.equal(s.wiperMode,mode)
    if(!mode)assert.equal(s.wiperSweep,0)
  }
  s.weather=0
  s.reset(4520)
  assert.equal(s.wiperMode,3)
  assert.equal(s.cycleWipers(),AUTO)
  assert.equal(s.wiperMode,2)
})

test('every portal lights on approach, stays lit throughout and releases on exit in either direction',()=>{
  for(const [a,b] of tunnels){
    for(const reverse of [false,true]){
      const at=x=>tunnelBeam(reverse?b-x:a+x,reverse)
      assert.equal(at(-40),0)
      assert(at(-20)>0&&at(-20)<1)
      for(let d=-10;d<=b-a;d++)assert.equal(at(d),1)
      assert.equal(at(b-a+10),0)
    }
  }
})

test('manual low and high beam overrides survive portals and release to automatic lighting',()=>{
  const s=new Drive()
  const power=()=>headlightPower(s,0,0)
  s.d=1500
  assert.equal(power(),1)
  s.toggleLowBeam()
  s.d=1700
  assert.equal(power(),1)
  s.toggleHighBeam()
  s.d=1500
  assert(power()>1)
  s.d=1700
  assert(power()>1)
  s.toggleHighBeam()
  assert.equal(power(),1)
  s.toggleLowBeam()
  assert.equal(power(),0)
  assert(headlightPower(s,1,0)>0&&headlightPower(s,0,1)>0)
})
