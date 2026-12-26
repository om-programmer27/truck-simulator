import {newTrailer,toggleTrailer} from './trailer.js'
import {bay,contract,cargoImpact,releaseWarning,stepFreight} from './freight.js'
import {stepFuel} from './fuel.js'
import {engines} from './garage.js'
import {AUTO,senseRain,wiperLabels} from './truck-systems.js'
import {advanceWiper} from './cockpit-weather.js'
import {climate} from './climate.js'
import {stepCoat} from './patina.js'
import {RailHistory} from './rails.js'
import {resetRide} from './ride.js'
import {lineup} from './motor.js'
import {clamp,heading,stageAt,STAGE,LENGTH} from './route.js'
import {setup,resetChassis,setRatio,stepChassis,suspension} from './chassis.js'
import {barrierContact,vehicleContact,mechanicalDamage,WRECK_DELTA_V} from './contact.js'
import {resetTraffic,updateTraffic,cruiseControls} from './traffic.js'
import {scoreRace} from './race.js'

const {abs,ceil,cos,exp,max,min,sin}=Math
export const TICK=1/120
const emptyInput={throttle:0,brake:0,turn:0,hand:0}

// Reserve extra solver steps only when fast-moving hulls could touch.
// Even a head-on encounter then advances about 20 cm per contact test.
function subdivisions(s,dt){
  let speed=0
  for(const other of s.nearby){
    if(abs(other.d-s.d)>7.1)break
    if(abs(other.l-s.l)>2.43+abs(sin(s.yaw))*2.3+abs(sin(other.yaw))*2.3)continue
    speed=max(speed,abs(s.vel-other.sign*other.speed)+abs(s.lat)+abs(other.sideVel))
  }
  if(abs(s.l)>1.6)speed=max(speed,abs(s.lat)+abs(s.rot)*2.4)
  return clamp(ceil(speed*dt/.202),1,8)
}

export class Drive {
  constructor(event=()=>{}){
    this.event=event
    this.hitHistory=new Map()
    this.assist='tour'
    this.difficulty=0
    this.manual=false
    this.trafficEnabled=true
    this.wetness=1
    this.weather=null
    this.rain=0
    this.wiperSetting=AUTO
    // Optional CPU sampler shared with the wheel spray and sound. Takes
    // (lateral metres, distance metres), returns a 0..1 standing water mask.
    this.sampleWater=null
    this.carId=0
    this.mode='drive'
    this.reset()
  }
  select(i){
    const changed=i!==this.carId
    if(changed&&this.competing&&this.started&&!this.finished)return
    if(changed&&!this.racing){
      // A replacement body keeps the road position and wheel motion.
      this.bodyWear=this.alignment=this.damage=this.hitTimer=this.scrape=this.grinding=0
      this.engineDamage=0
      this.tyreDamage=[0,0,0,0]
      this.hitHistory.clear()
      this.wrecked=false
      this.wreckTime=0
      this.incident=null
      this.contact=null
    }
    this.carId=i
    if(this.competing&&this.race)this.race.player.carId=i
    if(changed)resetRide(this)
    this.gear=1
    this.shift=0
    this.rpm=clamp(this.setRatio(true),630,this.maxRPM)
  }
  reset(distance=0,mode=this.mode,job=null){
    this.engineOn=true
    this.fuel=100
    this.pump=null
    if(mode!=='pair')this.pair=null
    const d=mode==='race'?0:clamp(distance,0,LENGTH)
    this.hitHistory.clear()
    this.rails=new RailHistory()
    this.contract=job&&mode==='drive'&&d===0?contract(job):null
    Object.assign(this,{mode,d,trailer:newTrailer(this.contract?.job.kg),l:1.38,time:0,idle:0,penalty:0,runTime:0,peak:0,
      started:false,finished:false,sector:stageAt(d),entry:d,passes:0,
      sectorTimes:[],sectorPeaks:[],legPeak:0,lastGate:0,autopilot:false,valid:d===0,prevHeading:heading(d)})
    if(this.weather!=null)climate(this,this.weather,d)
    resetChassis(this)
    this.wiperHold=this.autoWiper=this.wiperPhase=this.wiperSweep=0
    senseRain(this,0)
    resetTraffic(this,d)
    this.select(this.carId)
    this.updateTraffic(0)
  }
  get car(){return lineup[this.carId]}
  get tune(){return this.mode==='drive'?this.upgrades:null}
  get horsepower(){return this.tune?engines[this.tune.engine]:this.car.power}
  get mass(){return this.trailer.attached?this.car.weight+this.trailer.cargoMass:this.car.weight*.54}
  get roadEnd(){return this.contract?bay.end:LENGTH}
  get steeringLock(){return setup[this.carId].lock}
  get maxRPM(){return setup[this.carId].redline}
  get kmh(){return abs(this.vel)*3.6}
  get timing(){return this.runTime+this.penalty}
  get racing(){return this.mode==='trial'}
  get competing(){return this.mode==='race'}
  recover(){
    if(this.finished)return
    const tow=this.fuel===0
    if(tow)this.fuel=25
    this.pump=null
    this.hitHistory.clear()
    this.pair?.resetCar()
    if(this.trailer.attached)this.trailer=newTrailer(this.trailer.cargoMass)
    if(this.contract&&!this.trailer.parked){
      this.contract.reverse=0
      this.contract.aligned=false
    }
    const penalty=this.racing&&this.started&&!this.wrecked?3:0
    this.penalty+=penalty
    // Search backwards, never skip metres of the timed course. Stay in
    // the forward lane and clear both wrecks and following traffic.
    // Leave a dropped trailer in place. A loaded rig gets another
    // approach to the gate, a solo tractor restarts in the open yard.
    const retry=this.contract&&this.d>=bay.crawl
    const solo=retry&&this.trailer.parked
    const l=solo?bay.l+10:this.pair?.host?-1.786:1.786
    let d=solo?bay.d:retry?bay.crawl:this.d
    for(let i=0;i<21;i++){
      const occupied=this.nearby.some(t=>{
        if(!t.active||abs(t.l-l)>2.57)return false
        const gap=(d-t.d)*t.sign
        if(t.wrecked)return abs(gap)<18
        return gap> -6.2&&gap<7.4+max(0,t.speed)*1.31
      })
      if(!occupied||d<=0)break
      d=max(0,d-2.65)
    }
    const speed=retry||this.wrecked||tow||!this.engineOn?0:clamp(this.vel,0,9)
    this.d=d
    this.l=l
    if(this.weather!=null)climate(this,this.weather,d)
    resetChassis(this)
    this.vel=speed
    this.rpm=this.engineOn===false?0:clamp(this.setRatio(true),630,this.maxRPM)
    this.prevHeading=heading(d)
    this.passing=null
    this.nextPlan=0
    this.cruiseLane=l
    this.updateTraffic(0)
    this.event('recover',{penalty,tow})
  }
  toggleIgnition(){
    if(this.wrecked||this.finished)return
    if(this.engineOn&&Math.hypot(this.vel,this.sideVel)*3.6>=1)return 'Stop before switching off the engine'
    if(this.autopilot)this.toggleCruise()
    this.engineOn=!this.engineOn
    this.rpm=this.engineOn?630:0
    this.reverseHold=this.driveLoad=this.throttle=this.request=0
    this.idle=0
    return this.engineOn?'Engine on':'Engine off · Enter to start'
  }
  toggleCruise(){
    if(!this.engineOn)return false
    if(this.racing||this.competing||this.finished||this.wrecked)return false
    if(!this.autopilot&&this.contract&&this.d>=bay.crawl)return false
    this.autopilot=!this.autopilot
    this.passing=null
    this.nextPlan=0
    this.cruiseLane=this.l
    if(this.autopilot)this.valid=false
    else{
      // Release AI commands immediately. The physical rack still moves smoothly.
      this.angle=this.throttle=this.driveLoad=this.brake=0
    }
    this.event('pilot',this.autopilot)
    return this.autopilot
  }
  paddle(direction){
    if(!this.engineOn||this.wrecked||this.finished||this.gear<0||!this.started)return false
    if(this.autopilot)this.toggleCruise()
    // Allow immediate manual 12-speed shifting when pressing Z/X
    if(!this.manual)this.manual=true
    if(this.request||Math.abs(direction)!==1)return false
    this.request=direction
    return true
  }
  toggleTrailer(){
    if(this.contract&&this.trailer.attached){
      const warning=releaseWarning(this)
      if(warning)return warning
    }
    return toggleTrailer(this)
  }
  toggleRange(){
    if(this.wrecked||this.finished)return false
    this.range=this.range?0:1
    if(this.gear>0){
      const local=((this.gear-1)%6)+1
      this.gear=this.range?local+6:local
    }
    this.event('rangeShift',this.range)
    return this.range
  }
  toggleJake(){
    if(this.autopilot)this.toggleCruise()
    this.jakeBrake=!this.jakeBrake
    this.event('switchClick',this.jakeBrake)
    return this.jakeBrake
  }
  cycleRetarder(dir=1){
    if(this.autopilot)this.toggleCruise()
    this.retarder=((this.retarder||0)+dir+4)%4
    this.event('switchClick',this.retarder>0)
    return this.retarder
  }
  toggleDiffLock(){
    this.diffLock=!this.diffLock
    this.event('switchClick',this.diffLock)
    return this.diffLock
  }
  toggleLowBeam(){
    this.manualLowBeam=!this.manualLowBeam
    this.event('switchClick',this.manualLowBeam)
    return this.manualLowBeam
  }
  toggleHighBeam(){
    this.highBeam=!this.highBeam
    this.event('switchClick',this.highBeam)
    return this.highBeam
  }
  toggleSignal(side){
    if(side<0){
      this.signalLeft=!this.signalLeft
      if(this.signalLeft)this.signalRight=false
    }else{
      this.signalRight=!this.signalRight
      if(this.signalRight)this.signalLeft=false
    }
    this.signalTimer=0
    this.signalFlash=!!(this.signalLeft||this.signalRight||this.hazards)
    this.signalLeftFlash=this.signalFlash&&(this.signalLeft||this.hazards)
    this.signalRightFlash=this.signalFlash&&(this.signalRight||this.hazards)
    if(this.signalFlash)this.event('signalClick',true)
    return side<0?this.signalLeft:this.signalRight
  }
  toggleHazards(){
    this.hazards=!this.hazards
    this.signalTimer=0
    this.signalFlash=!!(this.signalLeft||this.signalRight||this.hazards)
    this.signalLeftFlash=this.signalFlash&&(this.signalLeft||this.hazards)
    this.signalRightFlash=this.signalFlash&&(this.signalRight||this.hazards)
    this.event('signalClick',this.hazards)
    return this.hazards
  }
  cycleWipers(){
    this.wiperSetting=(this.wiperSetting+1)%wiperLabels.length
    senseRain(this,0)
    this.event('switchClick',this.wiperMode>0)
    return this.wiperSetting
  }
  setHorn(on){
    const next=!!on
    if(next===!!this.horn)return
    this.horn=next
    this.event('horn',next)
  }
  setRatio(snap=false){return setRatio(this,snap)}
  pace(dt=TICK){return cruiseControls(this,dt)}
  updateTraffic(dt){updateTraffic(this,dt)}

  // The event's point and normal use each car's own frame, +X right, +Y up,
  // +Z rear. Normal points from body to contact. Speed is signed forward
  // speed before the impulse, closing is relative normal speed, deltaV and
  // otherDeltaV are impulse magnitudes divided by each mass, all in m/s.
  // energyJ is the kinetic energy lost by the pair, including rotation.
  // normalImpulse and tangentImpulse are in N·s. The signed tangent and
  // pre-contact slipSpeed (m/s) use local [-normal.z, 0, normal.x].
  // force is normalized for audio. "critical" fires once at deltaV >= 15 m/s.
  // side is ±1 for panning. A traffic hit has traffic=true, other references
  // the traffic body, and otherPoint/otherNormal use that body's local frame.
  // scrape marks tangential rubs, and penalty is the time actually added in
  // seconds. A critical hit includes the subsequent repair in its 8 s charge.
  notifyContact(data){
    // Keep distinct cooldowns for a vehicle and the adjacent rail. When
    // squeezed between them, alternating contact callbacks must not keep
    // retriggering sparks, impact audio and time penalties every substep.
    const key=data.other??data.side
    const last=this.hitHistory.get(key)
    if(this.hitTimer>0&&!data.critical&&last&&last.until>this.time&&
       data.deltaV<max(1.3,last.deltaV*1.6))return
    for(const [target,hit] of this.hitHistory)if(hit.until<=this.time)this.hitHistory.delete(target)
    const wasWrecked=this.wrecked
    if(data.critical){
      if(this.autopilot)this.toggleCruise()
      this.wrecked=true
      this.wreckTime=0
      this.shift=0
      this.driveLoad=0
      this.throttle=0
    }
    this.contact=data
    cargoImpact(this,data)
    if(!wasWrecked)this.pair?.rail?.(data,this.time)
    this.hitTimer=data.traffic ? .42:.364
    this.hitHistory.set(key,{until:this.time+this.hitTimer,deltaV:data.deltaV})
    this.damage=max(this.damage,data.force)
    // Keep wear separate from the short camera shake. A blow near the
    // steering axle can introduce a slight pull, capped at 5% of input.
    const severity=clamp((data.deltaV-1.65)/17.8,0,.65)
    this.bodyWear+=(1-this.bodyWear)*severity
    if(data.point[2]<-.48&&abs(data.point[0])>.48){
      this.alignment=clamp(this.alignment+data.side*severity*.071,-.05,.05)
    }
    const penalize=!wasWrecked&&this.racing&&this.started&&data.deltaV>=1
    data.penalty=penalize?(data.critical?8:data.traffic?3:1):0
    this.penalty+=data.penalty
    this.event('impact',data)
  }
  // Compatibility entry point for diagnostics that inject a synthetic hit.
  // Physical contacts use the hull solver, which applies both impulses first.
  impact(force,side,traffic=false){
    const deltaV=max(0,force)
    const point=[side*this.car.edge,.549,0]
    mechanicalDamage(this,this.carId,point,deltaV)
    this.notifyContact({
      force:clamp(.065+deltaV/12.3,.065,1),side,traffic,
      point,normal:[side,0,0],energyJ:.5*this.mass*deltaV**2,
      normalImpulse:this.mass*deltaV,tangentImpulse:0,slipSpeed:0,
      speed:this.vel,deltaV,other:null,otherPoint:null,otherNormal:null,
      otherDeltaV:0,scrape:false,closing:deltaV,critical:deltaV>=WRECK_DELTA_V&&!this.wrecked
    })
  }
  tick(control=emptyInput,dt=TICK){
    if(this.finished||dt<=0||!Number.isFinite(dt))return
    if(dt>TICK+1e-10){
      const count=ceil(dt/TICK-1e-10)
      for(let i=0;i<count&&!this.finished;i++)this.tick(control,dt/count)
      return
    }
    // Advance at the fixed physics rate, including the final parking stroke.
    // Switching cameras or accumulating still samples must never reset a sweep.
    senseRain(this,dt)
    this.wiperPhase=advanceWiper(this.wiperPhase,this.time,this.time+dt,this.rain,this.wiperMode)
    this.wiperSweep=(1-Math.cos(this.wiperPhase*Math.PI*2))*.5
    const active=control.throttle||control.brake||control.hand||abs(control.turn)>.12
    if(this.competing){
      this.autopilot=false
      if(!this.started&&!(control.throttle>.01)){
        this.time+=dt
        this.idle+=dt
        stepCoat(this,dt)
        return
      }
    }
    if(active&&this.autopilot)this.toggleCruise()
    if(this.autopilot)control=this.pace(dt)
    if(!this.engineOn)control={hand:1,brake:0,turn:0,throttle:0}
    if(this.pump){
      if(control.throttle>.01||this.wrecked)this.pump=null
      else control={hand:1,brake:.5,turn:0,throttle:0}
    }
    if(!this.started&&(control.throttle>.01||this.vel>.21)){
      this.started=true
      this.event('start')
    }
    this.time+=dt
    if(this.started)this.runTime+=dt
    this.idle=active?0:this.idle+dt
    this.hitTimer=max(0,this.hitTimer-dt)
    this.damage*=exp(-dt*5.7)
    this.scrape*=exp(-dt*9.71)
    this.grinding=clamp(this.grinding+(this.scrape>.33?1.31:-2.42)*dt,0,1)
    if(this.wrecked)this.wreckTime+=dt
    const count=subdivisions(this,dt)
    const h=dt/count
    for(let i=0;i<count;i++){
      const before=this.d
      stepChassis(this,control,h)
      this.updateTraffic(h)
      for(const other of this.nearby){
        if(abs(other.d-this.d)>8)break
        if(!other.finished&&(!other.remote||this.pair?.solid))vehicleContact(this,other)
      }
      barrierContact(this)
      this.lat=this.vel*sin(this.yaw)+this.sideVel*cos(this.yaw)
      suspension(this,h)
      if(this.competing){
        scoreRace(this,before,h)
        if(this.race.player.finishTime!=null)break
      }
    }
    if(this.weather!=null)climate(this,this.weather,this.d)
    // Turn signal & hazard relay flasher (0.42 s half-cycle)
    if(this.signalLeft||this.signalRight||this.hazards){
      this.signalTimer=(this.signalTimer||0)+dt
      if(this.signalTimer>=.42){
        this.signalTimer-=.42
        this.signalFlash=!this.signalFlash
        this.event('signalClick',this.signalFlash)
      }
      this.signalLeftFlash=this.signalFlash&&(this.signalLeft||this.hazards)
      this.signalRightFlash=this.signalFlash&&(this.signalRight||this.hazards)
    }else{
      this.signalTimer=0
      this.signalFlash=this.signalLeftFlash=this.signalRightFlash=false
    }
    stepCoat(this,dt)
    this.peak=max(this.peak,this.kmh)
    this.legPeak=max(this.legPeak,this.kmh)
    this.prevHeading=heading(this.d)
    stepFuel(this,dt)
    const delivered=this.contract&&stepFreight(this,dt)
    const gate=min(LENGTH,(this.sector+1)*STAGE)
    if(!this.wrecked&&(delivered||this.d>=gate&&(!this.contract||gate<LENGTH))){
      const split=this.timing-this.lastGate
      this.sectorTimes.push(split)
      this.sectorPeaks.push(this.legPeak)
      this.legPeak=0
      this.lastGate=this.timing
      this.sector++
      if(delivered||!this.contract&&this.d>=LENGTH){
        this.finished=true
        this.autopilot=false
        this.vel=this.lat=this.sideVel=this.rot=0
        this.throttle=0
        this.brake=this.brakeLight=1
        this.rpm=this.engineOn?630:0
        this.gear=1
        this.event('finish')
      }else this.event('split',split)
    }
  }
}
