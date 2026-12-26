import {Vector3} from 'three'
import {LENGTH,clamp,heading,pavementPoint,yard} from './route.js'
import {hitchOffset} from './trailer.js'
import {TRUCK} from './truck-spec.js'

export const jobs=[
  {name:'Light Express Freight',kg:8000,base:1200,fragility:1.8,detail:'Fast haul · Fragile cargo'},
  {name:'Alpine Timber Load',kg:18000,base:2400,fragility:1,detail:'Balanced weight and pay'},
  {name:'Heavy Industrial Turbine',kg:30000,base:4200,fragility:1,heavy:true,detail:'Low range + Jake Brake required'}
]
export const cash=n=>'€'+n.toLocaleString('en-US')
export const cashKey='strada-passo-sera-freight-cash'
export function balance(){
  try{
    const n=Number(localStorage.getItem(cashKey))
    if(Number.isSafeInteger(n)&&n>=0)return n
  }catch{}
  return 0
}
export const bay={d:LENGTH,l:yard.inner+7,yaw:heading(LENGTH),width:3.9,length:9.6,end:yard.end,
  approach:LENGTH-100,crawl:yard.entry-10,minReverse:.5,maxAngle:.14}
export const tractorZone={d:LENGTH+21,l:yard.outer-13,width:4,length:11}
const parkingOrigin=pavementPoint(tractorZone.d,tractorZone.l)
const parkingYaw=heading(tractorZone.d),tractor=new Vector3()
export function tractorInside(s){
  const zone=tractorZone
  // Project the four corners into the same tangent plane as the decal.
  pavementPoint(s.d,s.l,0,tractor).sub(parkingOrigin)
  const lateral=tractor.x*Math.cos(parkingYaw)+tractor.z*Math.sin(parkingYaw)
  const forward=tractor.x*Math.sin(parkingYaw)-tractor.z*Math.cos(parkingYaw)
  const yaw=heading(s.d)+s.yaw-parkingYaw,sn=Math.sin(yaw),cs=Math.cos(yaw)
  return [TRUCK.nose,-2.65].every(x=>
    Math.abs(lateral+x*sn)+halfWidth*Math.abs(cs)<=zone.width/2&&
    Math.abs(forward+x*cs)+halfWidth*Math.abs(sn)<=zone.length/2)
}
const origin=pavementPoint(bay.d,bay.l)
const halfLength=3.7,halfWidth=1.272,centre=TRUCK.tail-TRUCK.rear-halfLength
const alongMargin=bay.length/2-halfLength,sideMargin=bay.width/2-halfWidth

export function contract(job){
  return {job,integrity:100,pending:0,low:false,jake:false,aligned:false,reverse:0,
    lateral:0,longitudinal:0,angle:0,receipt:null}
}

export function cargoImpact(s,hit){
  const c=s.contract
  if(!c||!s.trailer.attached||s.finished)return
  // Include relative closing speed so striking a lightweight car still matters.
  const shock=Math.max(hit.deltaV,hit.traffic?hit.closing*.24:0,hit.scrape?.35:0)
  c.pending+=c.job.fragility*shock*(.95+.14*shock)
}

export function inspectBay(s){
  const c=s.contract
  if(!s.trailer.attached)return
  const pin=hitchOffset(s,origin,bay.yaw)
  const yaw=heading(s.d)+s.yaw-s.trailer.angle-bay.yaw
  const sn=Math.sin(yaw),cs=Math.cos(yaw)
  c.angle=Math.atan2(sn,cs)
  c.lateral=pin.x-centre*sn
  c.longitudinal=-pin.z-centre*cs
  // Both ends and all four corners must fit inside the painted rectangle.
  c.aligned=Math.abs(c.angle)<bay.maxAngle&&Math.abs(s.trailer.angle)<.35&&
    Math.abs(c.lateral)+halfLength*Math.abs(sn)+halfWidth*cs<=bay.width/2&&
    Math.abs(c.longitudinal)+halfLength*cs+halfWidth*Math.abs(sn)<=bay.length/2
}

export function requirement(c){
  if(!c.job.heavy)return ''
  if(!c.low)return 'Accelerate in low range (1–6)'
  if(!c.jake)return 'Enable JAKE (J) and coast above 10 km/h'
  return ''
}

export function releaseWarning(s){
  const c=s.contract
  inspectBay(s)
  if(!c.aligned)return 'Align the trailer in Porto Stella bay 01'
  if(c.reverse<bay.minReverse)return 'Pull past the bay, then reverse into it'
  return requirement(c)
}

export function stepFreight(s,dt){
  const c=s.contract
  // A hit just before release must still be included in the condition bonus.
  const shock=c.pending*(1-Math.exp(-dt*8))
  c.pending-=shock
  c.integrity=Math.max(0,c.integrity-shock)
  if(s.trailer.attached){
    if(s.gear>0&&!s.range&&s.throttle>.2&&s.vel>1)c.low=true
    if(s.jakeActive)c.jake=true
    const corner=Math.max(0,Math.abs(s.ay)/9.81-.52)
    const stop=s.vel>3?Math.max(s.brake>.72?s.abs:0,s.hand*s.slipRatio):0
    c.integrity=Math.max(0,c.integrity-c.job.fragility*(corner*8+stop*2.4)*dt)
    if(s.d>=bay.approach){
      inspectBay(s)
      if(s.autopilot&&s.d>=bay.crawl)s.toggleCruise()
      if(c.longitudinal< -alongMargin||c.longitudinal>alongMargin&&s.vel>=0)c.reverse=0
      if(s.vel<0&&c.longitudinal>=-alongMargin)c.reverse=Math.min(bay.minReverse,c.reverse-s.vel*dt)
    }else{
      c.aligned=false
      c.reverse=0
    }
    return false
  }
  return !!s.trailer.parked&&c.aligned&&tractorInside(s)&&
    Math.hypot(s.vel,s.sideVel)*3.6<1&&s.engineOn===false
}

export function settle(c){
  if(c.receipt)return c.receipt
  const base=c.job.base
  const condition=Math.round(base*.25*c.integrity/100)
  const error=Math.max(Math.abs(c.lateral)/sideMargin,Math.abs(c.longitudinal)/alongMargin,Math.abs(c.angle)/bay.maxAngle)
  const precision=Math.round(500*clamp(1-error,0,1))
  const total=base+condition+precision
  const wallet=balance()+total
  let saved=false
  try{localStorage.setItem(cashKey,String(wallet));saved=true}catch{}
  return c.receipt={base,condition,precision,total,wallet,saved}
}
