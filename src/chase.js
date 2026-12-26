import {Quaternion,Vector3} from 'three'
import {bank,blend,bridges,clamp,grade,heading,mix,roadPoint,smooth,stationGap} from './route.js'
import {TRUCK} from './truck-spec.js'

// Exact critically damped step for a constant target between renders.
// Store velocities in simulation seconds so a 30 Hz cap changes no tuning.
class Spring {
  value=0
  velocity=0
  step(target,dt,rate){
    if(dt<0){
      this.velocity=0
      return this.value=target
    }
    const error=this.value-target
    const impulse=(this.velocity+rate*error)*dt
    const decay=Math.exp(-rate*dt)
    this.velocity=(this.velocity-rate*impulse)*decay
    return this.value=target+(error+impulse)*decay
  }
}

export class ChaseRig {
  speed=new Spring()
  yaw=new Spring()
  pitch=new Spring()
  glanceEye=new Vector3()
  glanceRotation=new Quaternion()
  time=-Infinity
  position(cam,s,center,dock,glance=null){
    const {d,l,time=0}=s
    const elapsed=time-this.time
    const dt=elapsed<0||elapsed>.25||Math.abs(d-this.last)>10?-1:elapsed
    this.time=time
    this.last=d
    const speed=this.speed.step(smooth(0,31,Math.abs(s.vel)),dt,7)
    const yaw=this.yaw.step(.42*(s.camYaw??s.yaw??0),dt,12+5*speed)
    const pitch=this.pitch.step(Math.atan(grade(d))+.2*(s.pitch||0),dt,11+4*speed)
    const z=TRUCK.tail+11.6+1.1*speed
    const rear=d-z,a=heading(d),back=heading(rear)
    // The short side-look arm needs a continuous handoff to the longer
    // chase boom, especially as the player's look control returns to zero.
    const turn=glance?smooth(0,.72,Math.abs(glance.angle)):0
    if(turn){
      glance.position(cam,s,center,0)
      if(turn===1)return
      this.glanceEye.copy(cam.position)
      this.glanceRotation.copy(cam.quaternion)
    }
    const glanceFov=cam.fov
    const eye=roadPoint(rear,0,0,cam.position)
    // Bias toward the driver's side to see past the box. Constrain the
    // boom at its own road station, including tight bends and portals.
    const pullOff=smooth(36,16,stationGap(rear))*smooth(3,6,l)
    const lateral=(center.x-eye.x)*Math.cos(back)+(center.z-eye.z)*Math.sin(back)
    const span=blend(rear,bridges,20)
    const offset=clamp(lateral-z*Math.sin(a+yaw-back)-5.25-span*1.3-pullOff*4,-3.85-span*1.02,3.85)
    roadPoint(rear,offset,3.65+.28*speed+(s.shake||0)+dock*10.99,eye)
    const aim=Math.atan2(center.x-eye.x,eye.z-center.z)
    const lead=heading(d+12+speed*8)-a
    const narrow=clamp(1.57/cam.aspect-1,0,1.4)
    cam.fov=43+narrow*16+speed*3+5*dock
    cam.rotation.set(pitch-mix(.079,.736,dock),-aim-.14*lead+.019-.045*narrow,
      (s.camRoll||0)+bank(d)*.36,'YXZ')
    if(dock){
      // Stay over the rig as it crosses the terminal. The usual chase
      // boom is confined to the road and would lose a broadside tractor.
      const across=smooth(4,14,l)*dock
      const height=23+across*9
      const right=Math.min(7,Math.max(0,27-l))
      eye.x=mix(eye.x,center.x+Math.cos(a)*right-Math.sin(a)*14,dock)
      eye.z=mix(eye.z,center.z+Math.sin(a)*right+Math.cos(a)*14,dock)
      eye.y=mix(eye.y,center.y+height,dock)
      cam.rotation.set(mix(cam.rotation.x,-Math.atan2(height,16),dock),mix(cam.rotation.y,-a,dock),0,'YXZ')
      cam.fov+=5*across
    }
    if(turn){
      cam.position.lerp(this.glanceEye,turn)
      cam.quaternion.slerp(this.glanceRotation,turn)
      cam.fov=mix(cam.fov,glanceFov,turn)
    }
  }
}
