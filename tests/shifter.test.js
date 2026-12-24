import test from 'node:test'
import assert from 'node:assert/strict'
import {gearLabel,selectorPose} from '../src/shifter.js'

test('Low and high ranges share the six H-pattern gates',()=>{
  for(let gear=1;gear<=12;gear++){
    const s=Object.freeze({manual:true,gear,range:Number(gear>6),time:1})
    const p=selectorPose(s)
    const slot=(gear-1)%6+1
    assert.equal(p.active,String(slot))
    assert.equal(p.x,Math.floor((slot-1)/2)-1)
    assert.equal(p.y,slot%2?-1:1)
    assert.equal(p.split,s.range)
    assert.equal(gearLabel(s),String(slot)+(s.range?'H':'L'))
  }
  const reverse=selectorPose({manual:true,gear:-1})
  assert.deepEqual([reverse.active,reverse.x,reverse.y],['R',-2,-1])
  const neutral=selectorPose({manual:true,gear:0})
  assert.deepEqual([neutral.active,neutral.x,neutral.y],['N',0,0])
})

test('Cab waits for grip, holds the gear readout and chains shifts during the return',()=>{
  const s={manual:true,gear:2,time:1}
  const draw=dt=>{s.time+=dt;return {...selectorPose(s,false,true)}}
  const initial=draw(0)
  s.gear=3
  draw(0)
  const contact=draw(.18)
  assert.deepEqual([contact.x,contact.y,contact.display,contact.reach],[initial.x,initial.y,'2L',1])
  const neutral=draw(.085)
  assert.deepEqual([neutral.active,neutral.display,neutral.reach],['N','2L',1])
  const settled=draw(.08)
  assert.deepEqual([settled.active,settled.display,settled.reach],['3','3L',1])
  const returning=draw(.08)
  s.gear=4
  assert.equal(draw(0).reach,returning.reach)
  assert.equal(draw(.06).y,-1)
  assert.equal(draw(.05).reach,1)
  assert.equal(draw(.16).display,'4L')
  assert.equal(draw(.22).reach,0)
})

test('First render partway through a shift reconstructs the departure ratio',()=>{
  const s={gear:7,manual:true,range:1,time:2,shiftFrom:6,shiftLength:.42,shift:.21}
  const p=selectorPose(s,true)
  assert.equal(p.active,'N')
  assert(Math.abs(p.x)<1e-8&&Math.abs(p.split-.5)<1e-8)
  s.time+=.22
  s.shift=0
  assert.equal(selectorPose(s).active,'1')
  assert.equal(p.split,1)
})

test('Switching views mid-shift keeps the same live position, even on a reversal',()=>{
  const s={manual:true,gear:2,time:1}
  const p=selectorPose(s,true)
  s.gear=3
  selectorPose(s,true)
  s.time+=.12
  const middle={...selectorPose(s,true)}
  assert.deepEqual(selectorPose(s),middle)
  s.gear=-1
  selectorPose(s)
  assert.deepEqual([p.x,p.y],[middle.x,middle.y])
  s.time+=.12
  selectorPose(s,true)
  assert(p.x<middle.x&&p.y===0)
  s.time+=.13
  assert.equal(selectorPose(s,true).active,'R')
  assert.equal(gearLabel(s),'R')
})

test('Selector travels through neutral and repeated renders do not advance it',()=>{
  const s={manual:true,gear:6,time:1}
  const p=selectorPose(s)
  Object.assign(s,{gear:7,range:1,shiftLength:.42,shift:.42})
  selectorPose(s)
  assert.deepEqual([p.x,p.y,p.split],[1,1,0])
  s.time+=.21
  s.shift=.21
  selectorPose(s)
  assert.equal(p.active,'N')
  assert(Math.abs(p.x)<1e-8&&Math.abs(p.split-.5)<1e-8)
  assert.equal(p.y,0)
  const snapshot={...p}
  assert.deepEqual(selectorPose(s),snapshot)
  s.time+=.22
  s.shift=0
  selectorPose(s)
  assert.deepEqual([p.active,p.x,p.y,p.split],['1',-1,-1,1])
})

test('The illuminated gate follows the lever when the splitter moves mid-shift',()=>{
  const s={manual:true,gear:2,time:1}
  const p=selectorPose(s)
  Object.assign(s,{gear:3,shiftLength:.28,shift:.28})
  selectorPose(s)
  assert.equal(p.active,'2')
  Object.assign(s,{gear:9,range:1,time:1.14,shift:.14})
  selectorPose(s)
  assert.equal(p.active,'N')
  assert(Math.abs(p.x+.5)<1e-8)
  assert.equal(p.split,0)
  Object.assign(s,{time:1.29,shift:0})
  selectorPose(s)
  assert.equal(p.active,'3')
  assert.equal(p.y,-1)
  assert(p.split>0&&p.split<1&&p.moving)
  s.time=1.4
  selectorPose(s)
  assert.equal(p.split,1)
  assert(!p.moving)
})

test('Auto keeps D through forward ratios and moves between D, N and R',()=>{
  const s={manual:false,gear:1,time:2}
  const p=selectorPose(s)
  s.gear=3
  selectorPose(s)
  assert.equal(p.active,'D')
  assert(!p.moving)
  s.gear=-1
  selectorPose(s)
  s.time+=.12
  selectorPose(s)
  assert.equal(p.active,'N')
  s.time+=.13
  selectorPose(s)
  assert.deepEqual([p.active,p.x,p.y],['R',0,-1])
  s.gear=0
  selectorPose(s)
  s.time+=.25
  selectorPose(s)
  assert.deepEqual([p.active,p.x,p.y],['N',0,0])
})
