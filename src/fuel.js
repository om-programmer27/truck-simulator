import {pumpAt} from './route.js'
import {spend} from './garage.js'

const tankKey='strada-passo-sera-fuel'
export function readTank(){
  try{
    const raw=localStorage.getItem(tankKey),fuel=Number(raw)
    if(raw&&fuel>=0&&fuel<=100)return fuel
  }catch{}
  return 100
}
export function saveTank(s){
  if(s.mode!=='drive')return
  try{localStorage.setItem(tankKey,String(s.fuel))}catch{}
}
export function inZone(s){
  return s.mode==='drive'&&!!pumpAt(s.d,s.l)&&!s.wrecked&&!s.finished
}
export function canFuel(s){
  return inZone(s)&&Math.hypot(s.vel,s.sideVel)*3.6<2
}
export function togglePump(s){
  if(s.pump){s.pump=null;return}
  if(!canFuel(s))return 'Stop in the green fuel zone'
  if(s.fuel>=100)return 'Tank full'
  if(s.autopilot)s.toggleCruise()
  s.pump={paid:0,credit:0}
  s.reverseHold=0
}

export const fillPrice=fuel=>Math.ceil((100-fuel)/2)
export function depotFill(s){
  const price=fillPrice(s.fuel)
  if(!price)return 'Tank full'
  const error=spend(price)
  if(error)return error
  s.fuel=100
  saveTank(s)
  return 'Tank full · €'+price
}

// A shortened tank range makes fuel stops relevant on the 9 km route.
// Idle burns slowly. Overrun cuts injection until the engine returns to idle.
export function stepFuel(s,dt){
  if(s.mode!=='drive'||s.wrecked)return
  const pump=s.pump
  if(pump){
    if(!canFuel(s)){s.pump=null;return}
    if(pump.credit<=1e-8){
      const error=spend(1)
      if(error){s.pump=null;s.event('fuel',error);return}
      pump.paid++
      pump.credit=2
    }
    const amount=Math.min(10*dt,pump.credit,100-s.fuel)
    pump.credit-=amount
    s.fuel+=amount
    if(s.fuel>=100-1e-8){
      s.fuel=100
      s.pump=null
      s.event('fuel','Tank full · €'+pump.paid)
    }
    return
  }
  if(s.engineOn===false||!s.started||!s.fuel||canFuel(s))return
  const rpm=Math.min(1,s.rpm/s.maxRPM)
  const throttle=s.gear<0?s.reverseHold>.39?s.brake:0:s.throttle
  const payload=s.trailer.attached?s.trailer.cargoMass/30000:0
  const idle=throttle<.02&&rpm>.4?0:.006
  const rate=idle+throttle*(.096+.19*rpm)*(.86+.5*payload)
  s.fuel=Math.max(0,s.fuel-rate*dt*.54)
  if(!s.fuel)s.event('fuel','Tank empty · Limp mode · R to tow')
}
