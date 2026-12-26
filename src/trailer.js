import {Euler,Quaternion,Vector3} from 'three'
import {pavementBank,clamp,pavementGrade,heading,pavementPoint,TAU} from './route.js'
import {TRUCK} from './truck-spec.js'

const {rear:pinZ,fifthWheelHeight:height,trailerAxles,radius,maxArticulation}=TRUCK
const drawbar=(trailerAxles[0]+trailerAxles[1])*.5-pinZ
const {abs,cos,sin}=Math
const euler=new Euler(),up=new Vector3(0,1,0),offset=new Vector3()
const pin=new Vector3(),rotation=new Quaternion()

export function newTrailer(cargoMass=0){
  return {attached:true,cargoMass,angle:0,rate:0,parked:null}
}

// Same road frame as Renderer.updateCar. Suspension moves the cab independently
// of the chassis-mounted plate. Store a world transform when the jaws open.
function hitch(s){
  const yaw=heading(s.d)+s.yaw
  rotation.setFromEuler(euler.set(Math.atan(pavementGrade(s.d,s.l)),-yaw,Math.atan(pavementBank(s.d,s.l)),'YXZ'))
  pavementPoint(s.d,s.l,.009,pin)
  pin.add(offset.set(0,height,pinZ).applyQuaternion(rotation))
  return yaw
}

function alignment(s){
  const p=s.trailer.parked
  const delta=hitch(s)-p.heading
  offset.subVectors(pin,p.position).applyAxisAngle(up,p.heading)
  return Math.atan2(sin(delta),cos(delta))
}

// Project the actual kingpin into a fixed yard frame. Positive z is aft.
export function hitchOffset(s,origin,yaw){
  hitch(s)
  return offset.subVectors(pin,origin).applyAxisAngle(up,yaw)
}

export function canCouple(s){
  if(!s.trailer?.parked)return false
  const angle=alignment(s)
  return abs(angle)<.35&&abs(offset.x)<.24&&abs(offset.z)<.39&&abs(offset.y)<.22
}

export function toggleTrailer(s){
  const t=s.trailer
  if(s.finished||s.wrecked)return 'Recover or restart before coupling'
  if(Math.hypot(s.vel,s.sideVel)>.45||abs(s.rot)>.12)return 'Stop the truck first'
  if(t.attached){
    if(abs(t.angle)>=.35)return 'Straighten the trailer before uncoupling'
    const yaw=hitch(s)
    t.parked={
      d:s.d,l:s.l,heading:yaw-t.angle,position:pin.clone(),
      rotation:rotation.clone().multiply(new Quaternion().setFromAxisAngle(up,t.angle)),
      wheels:s.ride.trailerWheels.map(w=>({...w}))
    }
  }else{
    if(!canCouple(s))return 'Reverse slowly and align the fifth wheel with the kingpin'
    t.angle=alignment(s)
    t.parked=null
  }
  if(s.autopilot)s.toggleCruise()
  t.attached=!t.attached
  t.rate=0
  s.valid=false
  s.event('trailer',t.attached)
}

// The tandem midpoint has zero lateral velocity in the trailer frame.
// Resolve the hitch velocity into that frame. Reverse naturally amplifies
// articulation. At the mechanical stops the tyres scrub instead of folding.
export function stepTrailer(s,dt){
  const t=s.trailer
  if(!t)return
  if(!t.attached){
    if(s.vel<0&&abs(s.d-t.parked.d)<4){
      const angle=alignment(s)
      // Seat the pin in the throat without reversing through the parked box.
      if(abs(angle)<1.1&&abs(offset.x)<2.35&&offset.z>=0&&offset.z<2){
        // Resolve the penetration, including residual reverse torque while S is held.
        const correction=offset.z/Math.max(.45,cos(angle))
        s.d+=correction*cos(s.yaw)
        s.l+=correction*sin(s.yaw)
        s.vel=0
        s.driveLoad=0
      }
    }
    return
  }
  const u=s.vel,v=s.sideVel-pinZ*s.rot
  const initialRate=(u*sin(t.angle)+v*cos(t.angle))/drawbar
  const mid=t.angle+(s.rot-initialRate)*dt*.5
  const rate=(u*sin(mid)+v*cos(mid))/drawbar
  const next=clamp(t.angle+(s.rot-rate)*dt,-maxArticulation,maxArticulation)
  t.rate=s.rot-(next-t.angle)/dt
  t.angle=next
  const speed=u*cos(mid)-v*sin(mid)
  for(const w of s.ride.trailerWheels){
    w.spin=(w.spin+(speed-t.rate*w.x)*dt/radius)%TAU
  }
}
