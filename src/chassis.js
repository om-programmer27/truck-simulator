import {stepTrailer} from './trailer.js'
import {bay} from './freight.js'
import {lineup} from './motor.js'
import {resetRide,sampleRide} from './ride.js'
import {stepAero,stepBrakes} from './thermals.js'
import {pavementBank,pavementGrade,onApron,clamp,curve,heading,mix,smooth,tunnelShade,LENGTH,TAU} from './route.js'
import {TRUCK} from './truck-spec.js'

const {abs,atan,atan2,cos,exp,max,min,sign,sin,sqrt,tanh}=Math
export const damp=(a,b,g,t)=>mix(a,b,1-exp(-g*t))
const GRAVITY=9.81
// Heavy commercial semi-truck physics configurations (6x4 tractor).
// Distances in metres, inertia per kg in m², redline speeds by gear in km/h.
// 12 forward gears arranged as Low Range (1–6) and High Range (7–12).
export const setup=[
  {wb:4.48,radius:TRUCK.radius,front:.47,height:1.38,inertia:9.8,drive:0,
    nose:3.18,tail:3.96,redline:2400,idle:620,
    gears:[11,15,20,26,34,43,54,67,82,98,116,136],
    corner:5.8,aero:.000045,delivery:.28,spring:.46,brakes:.46,lock:.64,boost:1.05,maxAir:120},
  {wb:4.85,radius:TRUCK.radius,front:.46,height:1.45,inertia:11.2,drive:0,
    nose:3.32,tail:4.14,redline:2500,idle:600,
    gears:[12,16,22,29,37,47,59,73,89,107,126,146],
    corner:6.1,aero:.000048,delivery:.25,spring:.49,brakes:.47,lock:.62,boost:1.12,maxAir:120},
  {wb:4.28,radius:TRUCK.radius,front:.48,height:1.32,inertia:8.9,drive:0,
    nose:3.04,tail:3.82,redline:2300,idle:650,
    gears:[10,14,18,24,31,39,49,61,75,90,108,126],
    corner:5.4,aero:.000042,delivery:.34,spring:.42,brakes:.45,lock:.66,boost:.96,maxAir:120}
]

export function setRatio(s,snap){
  const cfg=setup[s.carId]
  const gears=cfg.gears
  const speed=s.kmh
  let next=s.vel<-.08||s.reverseHold>.39?-1:clamp(s.gear,1,gears.length)
  if(!snap&&s.manual&&!s.autopilot&&next>0){
    // Select 1st gear in current range at a stop (1L or 1H)
    if(speed<3.2&&s.throttle<.03&&s.brake>.09)next=s.range?7:1
    if(s.request&&s.shift<=0){
      const selected=clamp(next+s.request,1,gears.length)
      if(selected!==next){
        const fraction=speed/gears[selected-1]
        if(s.request<0&&fraction>.995)s.event('shiftLimit')
        else if(s.request<0||fraction>.10||next<=2)next=selected
      }
      s.request=0
    }
  }else{
    s.request=0
    // Diesel automated-manual shifts early to stay inside peak torque band
    const upPoint=.72+.22*s.throttle
    const downPoint=.44+.16*s.throttle
    while(next>0&&next<gears.length&&speed>gears[next-1]*upPoint)next++
    while(next>1&&speed<gears[next-2]*downPoint)next--
  }
  if(next!==s.gear&&(snap||next===-1||s.gear===-1||s.shift<=0)){
    if(!snap&&speed>3&&next>0){
      const rangeCross=(s.gear<=6&&next>=7)||(s.gear>=7&&next<=6)
      const length=rangeCross?.42:[.28,.24,.34][s.carId]
      s.shiftFrom=s.gear
      s.shift=s.shiftLength=length
      s.downshift=next<s.gear
      s.event('shift',next-s.gear)
      if(rangeCross)s.event('rangeShift',next>=7?1:0)
    }
    s.gear=next
    if(next>0)s.range=next>=7?1:0
  }
  return speed/(s.gear===-1?24:gears[s.gear-1])*cfg.redline
}

// Longitudinal requests are accelerations before the combined-slip constraint.
function powertrain(s,cfg,dt){
  const u=s.vel, speed=abs(u), hand=s.hand
  if(s.reverseHold>.39){
    if(s.throttle>.18||s.brake<.125||s.wrecked)s.reverseHold=0
  }else if(!s.wrecked&&s.brake>.47&&speed<.16&&s.throttle<.05&&hand<.1&&s.d>.04){
    s.reverseHold+=dt
  }else s.reverseHold=0
  s.shift=max(0,s.shift-dt)
  const coupled=s.setRatio(s.wrecked)
  const back=s.gear<0
  const rev=cfg.redline
  const idleBase=cfg.idle||620
  const throttle=back?(s.reverseHold>.39?s.brake:0):s.throttle
  const airFactor=clamp((s.airPressure??115)/65,.42,1)
  const brakeReq=s.wrecked?.85:back?(s.reverseHold<.39?max(.22,s.throttle):0):s.brake
  const brake=brakeReq*airFactor
  s.brakeLight=s.wrecked?1:back?(s.throttle>.18?s.throttle:0):(s.brake>0.05||s.retarder>0||s.jakeActive?1:0)
  s.reverseLight=back&&!s.wrecked?1:0

  // Air brake compressor & reservoir dynamics (0–120 PSI)
  const prevBrake=s.prevBrake||0
  if(s.airPressure==null)s.airPressure=115
  // Compressor charges air proportional to diesel RPM
  const chargeRate=s.engineOn===false?0:(2.8+4.6*clamp(s.rpm/rev,0,1))*dt
  // Applying brakes consumes air; parking brake release consumes a puff too
  const applyDraw=max(0,brakeReq-prevBrake)*16.5
  const holdDraw=brakeReq>.05?brakeReq*2.1*dt:0
  s.airPressure=clamp(s.airPressure+chargeRate-applyDraw-holdDraw,0,cfg.maxAir||120)
  // Trigger pneumatic release hiss when releasing air brake pedal or handbrake
  if(brakeReq>.18)s.airArmed=max(s.airArmed||0,brakeReq)
  else if(s.airArmed&&brakeReq<.06){
    s.event('airRelease',{strength:clamp(s.airArmed,.25,1),pressure:s.airPressure/120})
    s.airArmed=0
  }
  if(hand>.45)s.handArmed=max(s.handArmed||0,hand)
  else if(s.handArmed&&hand<.12){
    s.event('airRelease',{strength:clamp(s.handArmed,.35,1),pressure:s.airPressure/120})
    s.handArmed=0
  }
  s.prevBrake=brakeReq
  s.prevHand=hand

  const idle=idleBase+sin(7.1*s.time)*16+sin(11.3*s.time)*9+
    s.engineDamage*(sin(21.3*s.time)*42+sin(9.9*s.time)*28)
  const clutch=max(idle,idle+throttle*(740+hand*680)-speed*38)
  const revFlare=s.tcs*90+hand*throttle*380
  const paddle=s.manual&&!s.autopilot&&!s.wrecked&&!back
  const match=paddle&&s.downshift&&s.shift>0?sin(Math.PI*s.shift/s.shiftLength):0
  const rpm=s.wrecked?idle:clamp(max(clutch,coupled+revFlare+match*160),idleBase*.9,rev)
  s.rpm=s.engineOn===false?0:damp(s.rpm,rpm,s.shift>0?12:8,dt)
  const load=s.rpm/rev
  const opening=paddle?max(throttle*(1-smooth(.95,1.,max(load,coupled/rev))),match*.12)
    :throttle*(1-smooth(.94,1.005,load))
  const boostLag=opening>s.driveLoad?1/cfg.delivery:8.5
  s.driveLoad=damp(s.driveLoad,opening,boostLag,dt)
  const shiftCut=s.shift>0?smooth(1,.72,s.shift/s.shiftLength)*smooth(.04,.55,s.shift/s.shiftLength):0

  // Heavy commercial turbo-diesel uphill torque curve: massive low-end lugging
  // torque between 40%–72% RPM, tapering cleanly near the governor.
  const lowEnd=smooth(.18,.44,load)
  const peakBand=1-.28*smooth(.74,1.02,load)
  const torque=(.62+.58*lowEnd)*peakBand*cfg.boost
  const hp=s.horsepower??s.car.power
  // Higher drivetrain torque multiplier in low gears for steep Passo Sera climbs
  // Removing the loaded box leaves the tractor and its driveline.
  const mass=s.mass??s.car.weight
  const power=hp*745.7*.90/mass
  const coupledSpeed=cfg.gears[max(0,s.gear-1)]/3.6
  const lowGearBoost=s.gear>0&&s.gear<=6?1.18:1.0
  const loading=Math.min(1,s.car.weight/mass)
  // Yard crawl keeps the stopping distance on pedal release within the
  // driver's alignment margin, even with the turbine on the fifth wheel.
  const crawl=s.contract&&s.d>=bay.crawl
  const reverse=crawl?smooth(1.25,.85,speed):smooth(7.2,5.8,speed)
  // With the trailer released, use the same walking pace for the short
  // transfer to Truck Parking as for backing into the loading bay.
  const parking=crawl&&!s.trailer.attached
  const demand=back?-s.driveLoad*2.45*Math.sqrt(loading)*reverse:
    (parking?smooth(1.6,1.1,speed):1)*s.driveLoad*power*torque*lowGearBoost/max(2.6,coupledSpeed)*(1-.88*shiftCut)*smooth(s.car.speed+2,s.car.speed-6,s.kmh)

  // Aero + rolling resistance tuned for heavy commercial tractor
  const drag=(.00058*speed*speed+s.ride.wingDragN/s.car.weight)*loading
  const rolling=.082+.0032*speed+s.ride.drag
  const scrub=s.scrape*(.18+.04*speed+(.0004+.0007*s.grinding)*speed*speed)
  const bent=s.bodyWear*(.12+.0003*speed*speed)

  // Engine Brake (Jake Brake): compression-release exhaust braking when off throttle
  const jakeOn=!!(s.jakeBrake&&!s.wrecked&&!back&&throttle<.06&&speed>2.2&&s.rpm>820)
  s.jakeActive=jakeOn
  const jakeForce=jakeOn?(1.45+2.65*clamp(load,.2,1)**1.5):0

  // Multi-stage Retarder (0–3): smooth hydrodynamic driveline braking
  const retStage=s.wrecked?0:clamp(s.retarder||0,0,3)
  const retarderForce=retStage>0&&speed>.8?(retStage*(s.tune?.retarder?1.48:.92)*smooth(1,14,speed)):0

  const resist=drag+rolling+scrub+bent+(1-throttle)*(.22+.36*load)+hand*.42+(jakeForce+retarderForce)*loading
  // Emergency governor allows a low-gear crawl to the next station. Slow
  // down progressively if the tank runs dry at highway speed.
  const limp=s.fuel===0
  const output=limp?clamp(demand,-1.6,2.2)*smooth(5,4,speed):demand
  const force=s.wrecked||s.engineOn===false?0:output*(1-.86*brake)*(1-.45*s.engineDamage)
  const overrun=paddle?(1-throttle)*.28*load*load+smooth(1,1.05,coupled/rev)*1.1:0
  const out=s.ride.propulsion
  out.drive=force
  out.brake=brake
  out.resistance=resist+overrun+(limp?3*smooth(4.7,5.3,speed):0)
  return out
}

// Forces in the wheel frame, divided by vehicle mass (m/s²). Each contact
// has its own friction circle, so a saturated inside tyre cannot borrow
// cornering force from the far side of the car. A soft casing and a lifted
// tread build cornering force more slowly as slip angle increases.
function tire(w,request,flex,slide,capacity,priority,modulation,lock){
  const grip=w.capacity=capacity*w.load*w.grip
  const raw=tanh(flex*(1-.261*w.skim-.349*(1-w.pressure)))*slide
  const reserve=priority*raw
  const limit=grip*modulation*sqrt(max(0,1-reserve*reserve))
  const x=w.fx=clamp(request,-limit,limit)
  const room=sqrt(max(0,grip*grip-x*x))
  const y=w.fy=clamp(grip*raw,-room,room)*(1-.71*lock)
  w.contactUse=sqrt(x*x+y*y)/grip
}

// Equal torque at light load. As the tyres approach saturation, distribute
// pressure and drive torque to the planted wheel, retaining the inside
// wheel's own braking and combined slip limits. The contact split excludes
// ordinary cornering weight transfer, which the yaw model already sees.
function axle(out,l,r,request,alpha,capacity,corner,priority,modulation,lock,braking,diffLock=false){
  const left=l.load*l.grip,right=r.load*r.grip
  const use=smooth(.41,.881,abs(request)/(capacity*(left+right)))
  let share=diffLock?.5:mix(.5,left/(left+right),use)
  if(braking&&(l.fade||r.fade)){
    const a=share*(1-l.fade),b=(1-share)*(1-r.fade)
    share=a/(a+b)
  }
  const flex=corner*alpha,slide=1-.185*smooth(.125,.52,abs(alpha))
  tire(l,request*share,flex,slide,capacity,priority,modulation,lock)
  tire(r,request*(1-share),flex,slide,capacity,priority,modulation,lock)
  const x=l.fx+r.fx,y=l.fy+r.fy
  const shortfall=abs(request-x)
  const loss=shortfall>.01?clamp(shortfall/max(1,abs(request)),0,1):0
  const split=l.fx-r.fx-x*use*(l.load-r.load)/(l.load+r.load)
  out.x=x;out.y=y;out.loss=loss;out.split=split
  out.share=abs(x)>.001?l.fx/x:share
  out.use=use
  return out
}

export function resetChassis(s){
  Object.assign(s,{
    vel:0,sideVel:0,lat:0,yaw:0,rot:0,steer:0,slide:0,angle:0,wheel:0,
    gear:1,range:0,rpm:630,shift:0,shiftLength:0,request:0,downshift:false,driveLoad:0,throttle:0,brake:0,hand:0,reverseHold:0,
    prevBrake:0,prevHand:0,airArmed:0,handArmed:0,airPressure:115,
    jakeBrake:s.jakeBrake??false,jakeActive:false,retarder:s.retarder??0,diffLock:s.diffLock??false,
    manualLowBeam:s.manualLowBeam??false,highBeam:s.highBeam??false,signalLeft:false,signalRight:false,hazards:false,
    signalFlash:false,signalLeftFlash:false,signalRightFlash:false,signalTimer:0,
    horn:false,
    brakeLight:0,reverseLight:0,frontWheel:0,rearWheel:0,
    pitch:0,roll:0,heave:0,shake:0,slip:0,camYaw:0,camRoll:0,lamps:0,
    ax:0,ay:0,normalG:1,abs:0,tcs:0,pitchRate:0,rollRate:0,heaveRate:0,
    scrape:0,grinding:0,damage:0,bodyWear:0,alignment:0,hitTimer:0,contact:null,wrecked:false,wreckTime:0,incident:null,
    curb:0,steerDemand:0,frontSlip:0,rearSlip:0,slipRatio:0,
    engineDamage:0,tyreDamage:[0,0,0,0]
  })
  resetRide(s)
}

// Coordinates use forward and right. Positive yaw and wheel lock turn right.
// Relative yaw rotates the body from the centreline tangent. Turning on a
// banked curve changes this tangent even with both wheels pointed straight.
export function stepChassis(s,input,dt){
  const cfg=setup[s.carId],car=lineup[s.carId]
  const auto=s.autopilot
  const stable=auto||s.assist==='tour'
  const hand=s.wrecked?0:clamp(+input.hand||0,0,1)
  const turn=s.wrecked?0:clamp(+input.turn||0,-1,1)
  const gas=s.wrecked?0:clamp(+input.throttle||0,0,1)
  const stop=s.wrecked ? .83:clamp(+input.brake||0,0,1)
  // Heavy truck steering is slightly slower/heavier; air brake pedals modulate smoothly
  s.throttle=damp(s.throttle,gas,gas>s.throttle?10:18,dt)
  s.hand=damp(s.hand,hand,hand>s.hand?8:5,dt)
  s.brake=damp(s.brake,stop,s.tune?.air?25:14,dt)
  // Driver demand changes immediately. Only the physical rack takes time to move.
  s.angle=auto?damp(s.angle,turn,12,dt):turn
  const u=s.vel,v=s.sideVel,r=s.rot,speed=abs(u)
  const slope=pavementGrade(s.d,s.l)
  const incline=pavementBank(s.d,s.l)-(onApron(s.d,s.l)?0:.00234*s.l)
  const k=curve(s.d)
  const rRoad=heading(s.d)
  const cy=cos(s.yaw),sy=sin(s.yaw)
  const pitchGrade=(pavementGrade(s.d+2,s.l)-pavementGrade(s.d-2,s.l))*.25
  const vertical=clamp(1+speed*speed*pitchGrade/GRAVITY,.69,1.251)
  s.normalG=damp(s.normalG,vertical,8,dt)
  s.lamps=tunnelShade(s.d)
  // Differential lock recovers traction loss in wet/rain conditions
  const diffBonus=s.diffLock?1.16:1.0
  const wet=s.wetness*(1-.54*s.lamps)
  const coefficient=car.grip*(1.08-.24*wet*(s.diffLock?.55:1))*(stable?1.05:1)*diffBonus
  stepAero(s,dt)
  const mass=s.mass??car.weight
  const wingDown=s.ride.wingDownN/mass
  const g=GRAVITY*(s.normalG+cfg.aero*speed*speed)+wingDown
  // High CG produces significant longitudinal load transfer under braking & throttle
  const aft=wingDown*(cfg.front+.67/cfg.wb)
  const dragMoment=s.ride.wingDragN/mass*1.07
  const transfer=clamp((s.ax*cfg.height+dragMoment)/(cfg.wb*g),-.34,.32)
  const weightF=clamp(cfg.front-aft/g-transfer,.20,.78)
  const lateralTransfer=clamp(abs(s.ay)/GRAVITY*.068,0,.14)
  const ride=sampleRide(s,cfg,dt,speed,cy,sy,weightF,g)
  const {drive,brake,resistance}=powertrain(s,cfg,dt)
  const capacity=coefficient*g*(1-lateralTransfer)
  const front=capacity*ride.front,rear=capacity*ride.rear,grip=front+rear
  const a=cfg.wb*(1-cfg.front),b=cfg.wb*cfg.front
  const dir=u<-.01?-1:1
  const beta=atan2(v,max(2.4,speed))
  // Manual lock depends only on speed and driver input. Road heading and
  // measured yaw rate are feedback signals for the automatic driver only.
  const low=1-smooth(3,10,speed)
  const steeringLock=min(cfg.lock,atan(cfg.wb*9/max(1,speed*speed)))
  let desired=(s.angle+s.alignment)*steeringLock
  let target=0
  if(auto){
    const inputMax=min(speed*.887*cfg.lock/cfg.wb,grip*1.06/max(3,speed))
    const preview=curve(s.d+u*.138)
    const rFeed=preview*u/max(.82,1-s.l*preview)
    const course=clamp(s.yaw+dir*beta,-.47,.47)
    const aim=u<-.01?0:rFeed-clamp(speed*.53,.06,3.92)*course
    const demand=(s.angle+s.alignment)*inputMax*dir+(1-.727*s.hand)*aim
    target=clamp(demand,-inputMax*1.215,inputMax*1.215)
    const kinematic=atan(cfg.wb*target/max(.61,speed))*dir
    const slipComp=target*speed*.00176*dir
    const rateComp=clamp((target-r)*.098*dir,-.104,.104)
    desired=mix(kinematic+slipComp+rateComp,s.angle*cfg.lock,low)
  }
  // The driver can oppose a damaged rack. A fresh tie-rod strike reaches
  // the wheels even when the wreck has no steering input.
  s.steerDemand=clamp((s.wrecked?0:desired)+ride.rack,-cfg.lock,cfg.lock)
  s.steer=damp(s.steer,s.steerDemand,auto?19.5:10,dt)
  const sd=sin(s.steer),cd=cos(s.steer)
  const fwdFront=u*cd+(v+a*r)*sd
  const frontSlip=atan2(u*sd-(v+a*r)*cd,max(5.5,abs(fwdFront)))
  const rearSlip=atan2(b*r-v,max(5.5,speed))
  s.frontSlip=frontSlip
  s.rearSlip=rearSlip
  // A tyre sliding broadside with almost no forward motion uses its
  // friction to arrest lateral slip even with the brakes fully applied.
  const rolling=abs(v)>.31?min(1,speed/(.64*abs(v))):1
  // Heavy commercial air brakes generate ~8.4 m/s² peak deceleration
  // Trailer brakes provide additional force, but cannot fully compensate
  // for payload inertia at maximum pressure.
  const loadRatio=min(1,(car.weight+6000)/mass)
  const brakeDemand=brake*(s.tune?.air?11.1:8.85)*rolling*loadRatio**.8
  const fBias=mix(cfg.brakes,weightF,.42)
  const stopF=brakeDemand*fBias*(1-ride.frontFade)
  const serviceR=brakeDemand*(1-fBias)*(1-ride.rearFade)
  const stopR=serviceR+s.hand*7.5*rolling
  const driveF=drive*cfg.drive,driveR=drive*(1-cfg.drive)
  const priority=brake>.052 ? .78:stable ? .93:.79
  const rearPriority=brake>.052 ? .968:priority
  // ABS backs pressure off before lock-up, retaining a steering margin
  // under full braking. Wet surfaces need a larger margin.
  const modulation=1-brake*(.058+.074*wet)
  const [fl,fr,rl,rr]=ride.wheels
  const {x:fx0,y:fy0,loss:lossF,split:splitF,share:shareF,use:frontUse}=axle(ride.frontForces,fl,fr,driveF-dir*stopF,frontSlip,
    capacity,cfg.corner,priority,modulation,0,stopF>abs(driveF),false)
  const {x:fx1,y:fy1,loss:lossR,split:splitR,share:shareR,use:rearUse}=axle(ride.rearForces,rl,rr,driveR-dir*stopR,rearSlip,
    capacity,cfg.corner*1.12,rearPriority*(1-s.hand),modulation,s.hand,serviceR>abs(driveR),!!s.diffLock)
  const fx=fx0*cd-fy0*sd,fy=fy0*cd+fx0*sd
  const ax=fx+fx1, ay=fy+fy1
  const groundX=-GRAVITY*(slope*cy+incline*sy)*smooth(0,1.6,speed)
  const groundY=GRAVITY*(slope*sy-incline*cy)*smooth(.37,3.5,speed)
  // Slight turning drag when differential lock is engaged on tight turns
  const diffDrag=s.diffLock?abs(s.steer)*0.48*smooth(1,12,speed):0
  const longitudinal=ax+groundX-dir*(resistance+diffDrag)
  const lateral=ay+groundY
  // A wetter or softer right shoulder tugs the car to the right while
  // coasting. Under hard braking the higher-grip side can pull it back.
  // ABS and suspension compliance damp the imbalance without removing it.
  const split=splitF*cd+splitR
  // Use only the achieved share of braking force. Drag, grade and later
  // collision impulses cannot heat the discs or introduce pad imbalance.
  const brakeF=clamp(dir*(driveF-fx0),0,stopF)
  const brakeR=clamp(dir*(driveR-fx1),0,stopR)
  const splitLimit=(ride.fadeBiasF||ride.fadeBiasR) ? .31:1.75
  const imbalance=clamp(split,-splitLimit,splitLimit)
  const roadMoment=(dir*ride.pull+imbalance*ride.track*.5)*(stable ? .283:.555)*smooth(2,9,speed)
  const yawMoment=(a*fy-b*fy1+roadMoment)/cfg.inertia
  const stability=(3.83+4.78*brake)*(1-.878*s.hand)*smooth(3,13,speed)
  const yawSafe=clamp(grip/max(6,speed),.138,2.1)
  const counter=beta*stability*(1.62+smooth(.07,.184,abs(beta))*2.21)
  const corrective=auto?clamp((target-r)*stability+counter,-3.83,3.83):0
  const spin=clamp((abs(r)-yawSafe*1.24)*5.58,0,6.6)*sign(r)
  const yawAcc=yawMoment+corrective-spin*(1-.63*s.hand)
  // Only the automatic driver may steer back towards the road heading.
  const maxSpin=.32
  const arrest=auto?smooth(maxSpin*.561,maxSpin,abs(s.yaw))*smooth(.2,3,speed):0
  let nextR=clamp(r+(yawAcc-sign(s.yaw)*arrest*14)*dt,-3.15,3.15)
  // Integrate momentum in the original frame, then rotate it into the
  // new body frame. An Euler approximation to the rotation added kinetic
  // energy during high-rate spins, especially at the first contact.
  const turnStep=.5*(r+nextR)*dt,c=cos(turnStep),sn=sin(turnStep)
  const ahead=u+longitudinal*dt,across=v+lateral*dt
  let nextU=ahead*c+across*sn
  let nextV=across*c-ahead*sn
  // At walking speed the longitudinal direction is governed by the clutch.
  if(u>=0&&s.gear>0&&nextU<0||u<=0&&s.gear<0&&nextU>0)nextU=0
  if(speed<.137&&gas<.01&&s.reverseHold<=.39)nextU=0
  if((s.hand>.73||hand>.78)&&speed<.31)nextU=0
  if(s.wrecked&&speed<.171||s.d===0&&nextU<0)nextU=0
  if(speed<7){
    const slowR=nextU*Math.tan(s.steer)/cfg.wb
    // At low road speed the tyres follow the rack only once lateral
    // velocity and rotation are also close to the rolling solution.
    // A broadside impact on a parked car must still slide on its tyres.
    const residual=abs(nextV-slowR*b)+.68*abs(nextR-slowR)
    const calm=(1-smooth(1.3,7,speed))*(1-smooth(.22,1.16,residual))*(1-exp(-dt*24))
    nextR=mix(nextR,slowR,calm)
    nextV=mix(nextV,slowR*b,calm)
  }
  // Static friction cancels the brake reaction of a turned, parked
  // wheel. A real lateral impact still moves the body out of this state.
  if(nextU===0&&abs(v)<.07&&abs(r)<.065)nextR=nextV=0
  nextV*=exp(-(arrest*7.3+(s.wrecked ? .14:0))*dt)
  s.vel=clamp(nextU,min(-12.1,u),max(u,car.speed/3.6))
  s.sideVel=clamp(nextV,-39,39)
  s.rot=nextR
  const forward=s.vel*c-s.sideVel*sn,right=s.vel*sn+s.sideVel*c
  s.lat=forward*sy+right*cy
  const progress=(forward*cy-right*sy)/(1-s.l*k)
  s.d=clamp(s.d+progress*dt,0,s.roadEnd??LENGTH)
  if(s.contract&&s.d>=s.roadEnd&&s.vel>0)s.vel=0
  s.l+=s.lat*dt
  if(s.d===0&&s.vel<0)s.vel=0
  s.yaw+=.5*(r+s.rot)*dt-(heading(s.d)-rRoad)
  // Net acceleration loads the suspension. A parked car stays level.
  s.ax=damp(s.ax,clamp((forward-u)/dt,-17,13),13,dt)
  s.ay=damp(s.ay,clamp((right-v)/dt,-23,23),11,dt)
  s.slide=damp(s.slide,-beta,14,dt)
  const wheelForward=s.vel*cd+(s.sideVel+a*s.rot)*sd
  stepBrakes(s,dt,brakeF,brakeR,dir*.5*(fwdFront+wheelForward),
             dir*.5*(u+s.vel),dir*.5*(r+s.rot),cd,frontUse,rearUse,shareF,shareR)
  const frontSpeed=wheelForward/cfg.radius*(1-.073*s.abs+cfg.drive*s.tcs*.08)
  const rearSpeed=s.vel/cfg.radius*(1-.075*s.abs+.081*s.tcs)*(1-s.hand)
  s.frontWheel=(s.frontWheel+frontSpeed*dt)%TAU
  s.rearWheel=(s.rearWheel+rearSpeed*dt)%TAU
  stepTrailer(s,dt)
  s.wheel=s.rearWheel
  const boost=max(lossF,lossR)
  s.abs=damp(s.abs,brake>.28&&speed>3?clamp(boost*2.6,0,1):0,23,dt)
  s.tcs=damp(s.tcs,brake<.1&&gas>.1&&s.hand<.5&&speed>.18?clamp(boost*1.6,0,1):0,15,dt)
  const slip=max(abs(rearSlip),abs(frontSlip))
  const scrub=smooth(.083,.276,slip)
  const lock=s.hand*smooth(2,18,speed)
  s.slipRatio=max(scrub,lock,s.tcs*.24,s.abs*.27)
  const motion=smooth(.3,3.5,speed+abs(v))
  s.slip=damp(s.slip,clamp(motion*(s.slipRatio+ride.shoulder*.09+s.scrape*.45),0,1),20,dt)
}

// Exact underdamped response to a held target. Contact impulses add to
// the incoming velocity. Taking extra solver steps near a collision then
// leaves the body resonance and settling time unchanged.
function spring(s,position,velocity,target,stiffness,halfDamping,rate,dt,lo,hi){
  const k=stiffness*rate*rate,decay=halfDamping*rate
  const frequency=sqrt(k-decay*decay)
  const envelope=exp(-decay*dt)
  const c=envelope*cos(frequency*dt),q=envelope*sin(frequency*dt)/frequency
  const x=s[position]-target,v=s[velocity]
  const next=target+(c+decay*q)*x+q*v
  const speed=(c-decay*q)*v-k*q*x
  s[position]=clamp(next,lo,hi)
  // A hard stop absorbs outward travel without trapping a returning spring.
  s[velocity]=(next>=hi&&speed>0||next<=lo&&speed<0)?0:speed
}

export function suspension(s,dt){
  const cfg=setup[s.carId]
  const ride=s.ride,rate=cfg.spring
  const wingG=ride.wingDownN/((s.mass??s.car.weight)*GRAVITY)
  // Soft, tall semi-truck air-ride suspension: visible body roll in mountain
  // corners and noticeable nose dive under heavy air braking.
  const pitch=clamp(s.ax*(cfg.height*.0092)+ride.pitch+.015*wingG,-.078,.058)
  const payload=s.trailer?.attached?s.trailer.cargoMass||0:0
  const roll=clamp(s.ay*(cfg.height*.0118)*(1+payload/36000)+ride.roll,-.145,.145)
  const sink=min(.022,.015*(cfg.aero*s.vel*s.vel+wingG)/(rate*rate))
  const heave=clamp((1-s.normalG)*.125+ride.heave-sink,-.085,.065)
  spring(s,'pitch','pitchRate',pitch,165,7.2,rate,dt,-.095,.095)
  spring(s,'roll','rollRate',roll,142,6.4,rate,dt,-.165,.165)
  spring(s,'heave','heaveRate',heave,138,5.8,rate,dt,-.095,.085)
  s.camYaw=damp(s.camYaw,clamp(s.yaw-.39*s.slide,-.623,.623),5.5,dt)
  s.camRoll=damp(s.camRoll,clamp(s.ay*.0028,-.062,.062),4.2,dt)
  const scrape=s.scrape*.018*sin(s.time*62.9)
  s.shake=s.damage*.064*sin(s.time*82.3)+scrape+ride.vibration
}
