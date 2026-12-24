import test from 'node:test'
import assert from 'node:assert/strict'
import {Drive,TICK} from '../src/drive.js'
import {suspension} from '../src/chassis.js'
import {bay,tractorZone,stepFreight,inspectBay,jobs,settle,balance,cashKey} from '../src/freight.js'
import {LENGTH} from '../src/route.js'

function start(job=jobs[0],event){
  const s=new Drive(event)
  s.trafficEnabled=false
  s.reset(0,'drive',job)
  return s
}

test('Payload changes acceleration, braking distance, cornering roll and survives repairs',()=>{
  const results=jobs.map(job=>{
    const s=start(job)
    assert.equal(s.mass,s.car.weight+job.kg)
    s.tick({throttle:1},6)
    const speed=s.vel
    s.recover()
    assert.equal(s.trailer.cargoMass,job.kg)
    s.d=LENGTH-45;s.vel=16
    for(let i=0;i<1200&&s.vel>.1;i++)s.tick({brake:1})
    assert.ok(s.vel<=.1)
    const distance=s.d-(LENGTH-45)
    s.reset(0,'drive',job)
    s.ay=3
    for(let i=0;i<240;i++)suspension(s,TICK)
    return {speed,distance,roll:s.roll}
  })
  for(let i=1;i<results.length;i++){
    const a=results[i-1],b=results[i]
    assert.ok(b.speed<a.speed*.9)
    assert.ok(b.distance>a.distance*1.08)
    assert.ok(b.roll>a.roll*1.1)
  }
})

test('Collision damage decays into the integrity bar and persists across recovery',()=>{
  const loss=jobs.map(job=>{
    const s=start(job)
    s.impact(1.4,1)
    s.tick()
    const initial=s.contract.integrity
    s.tick({},.7)
    assert.ok(initial<100&&s.contract.integrity<initial)
    const after=s.contract.integrity
    s.recover()
    assert.equal(s.contract.integrity,after)
    s.impact(2,-1,true)
    s.tick({},1)
    assert.ok(s.contract.integrity<after)
    return 100-s.contract.integrity
  })
  assert.ok(loss[0]>loss[1]*1.6)
})

test('Rail and traffic contacts reach the load through the hull solver',()=>{
  const rail=start()
  rail.vel=15;rail.l=2.7;rail.yaw=.098
  rail.tick({},1)
  assert.equal(rail.contact.traffic,false)
  assert.ok(rail.contract.integrity<100)

  const traffic=new Drive()
  traffic.reset(0,'drive',jobs[0])
  traffic.vel=15
  Object.assign(traffic.traffic[0],{l:traffic.l,d:9,speed:6,targetSpeed:6})
  traffic.tick({},1)
  assert.equal(traffic.contact.traffic,true)
  assert.ok(traffic.contract.integrity<100)
})

test('Extreme cornering, ABS and locked braking cost integrity without a collision',()=>{
  for(const input of [{turn:1},{brake:1},{hand:1}]){
    const s=start()
    s.vel=15
    if(input.turn){s.wetness=0;s.l=-1.7}
    s.tick(input,1.25)
    assert.equal(s.contact,null)
    if(input.turn)assert.ok(s.ay>5.1)
    if(input.brake)assert.ok(s.abs>.5)
    assert.ok(s.contract.integrity<100&&s.contract.integrity>90)
  }
})

test('Crossing the stripe, forward alignment and a crooked trailer cannot deliver',()=>{
  const s=start()
  s.d=LENGTH;s.l=bay.l
  s.tick()
  assert.ok(!s.finished&&!s.contract.aligned)
  s.d=LENGTH+4
  assert.match(s.toggleTrailer(),/reverse/)
  assert.ok(s.contract.aligned)
  s.trailer.angle=.13
  inspectBay(s)
  assert.ok(!s.contract.aligned)
  s.trailer.angle=0;s.l=bay.l-1
  assert.match(s.toggleTrailer(),/Align/)
  assert.ok(s.trailer.attached)
  s.reset(LENGTH,'drive')
  s.tick()
  assert.ok(s.finished&&!s.contract)
})

function park(s){
  s.d=LENGTH+9;s.l=bay.l;s.vel=s.rot=s.sideVel=s.yaw=s.trailer.angle=0
  s.tick({},1)
  for(let i=0;i<1500&&s.contract.longitudinal>.7;i++)s.tick({brake:1})
  s.tick({},2)
  assert.ok(s.contract.aligned&&s.contract.reverse>=.5)
}

test('Reverse, release, recouple and park tractor and shut down to finish once',()=>{
  let finishes=0
  const s=start(jobs[1],type=>{if(type==='finish')finishes++})
  park(s)
  assert.equal(s.toggleTrailer(),undefined)
  assert.equal(s.mass,s.car.weight*.54)
  assert.equal(s.toggleTrailer(),undefined)
  assert.equal(s.mass,s.car.weight+18000)
  s.toggleTrailer()
  const p=s.trailer.parked.position.clone()
  s.tick({throttle:1},.45)
  assert.equal(finishes,0)
  assert.match(s.toggleIgnition(),/Stop/)
  s.tick({hand:1},3)
  s.toggleIgnition()
  const fuel=s.fuel
  s.tick({throttle:1},1)
  assert.equal(s.rpm,0)
  assert.equal(s.fuel,fuel)
  assert.equal(finishes,0)
  s.toggleIgnition()
  assert.ok(s.rpm>0)
  s.d=tractorZone.d;s.l=tractorZone.l;s.vel=0
  s.tick({},1)
  assert.equal(finishes,0)
  s.toggleIgnition()
  s.tick({},1)
  assert.equal(finishes,1)
  assert.ok(s.finished)
  assert.equal(s.rpm,0)
  assert.deepEqual(s.trailer.parked.position,p)
})

test('Truck Parking requires the full tractor, speed below 1 km/h and a parked trailer',()=>{
  const s=start()
  park(s)
  s.toggleTrailer()
  s.toggleIgnition()
  s.d=tractorZone.d
  s.l=tractorZone.l+1
  assert.equal(stepFreight(s,TICK),false)
  s.l=tractorZone.l
  s.yaw=.35
  assert.equal(stepFreight(s,TICK),false)
  s.yaw=0
  s.sideVel=1/3.6
  assert.equal(stepFreight(s,TICK),false)
  s.sideVel=.99/3.6
  assert.equal(stepFreight(s,TICK),true)
  s.trailer.parked=null
  assert.equal(stepFreight(s,TICK),false)
  s.reset(0,'drive',jobs[0])
  assert.ok(s.engineOn&&s.rpm>0)
})

test('Turbine requires low-range propulsion and active engine braking',()=>{
  const s=start(jobs[2])
  park(s)
  assert.match(s.toggleTrailer(),/low range/)
  s.tick({throttle:1},2)
  assert.ok(s.contract.low)
  park(s)
  s.toggleJake()
  assert.match(s.toggleTrailer(),/JAKE/)
  s.tick({throttle:1},2)
  s.tick({},.45)
  assert.ok(s.contract.jake)
  park(s)
  assert.equal(s.toggleTrailer(),undefined)
  assert.ok(!s.trailer.attached)
})

test('Cash is credited once, includes both bonuses and accumulates across jobs',t=>{
  const storage=new Map()
  const local={getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)}
  const original=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:local})
  t.after(()=>{
    if(original)Object.defineProperty(globalThis,'localStorage',original)
    else delete globalThis.localStorage
  })
  const c=start().contract
  c.integrity=80
  const r=settle(c)
  assert.equal(r.total,1200+240+500)
  assert.equal(settle(c),r)
  assert.equal(storage.get(cashKey),String(r.total))
  const next=start(jobs[1]).contract
  next.lateral=.5
  const second=settle(next)
  assert.ok(second.precision<r.precision)
  assert.equal(balance(),r.total+second.total)
})
