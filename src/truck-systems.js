import {ranges,smooth,tunnels} from './route.js'

export const wiperLabels=['OFF','INT','LOW','HIGH','AUTO']
export const AUTO=4

// Keep sensing even during a manual override. Returning to AUTO uses the
// current rain band without restarting the blades or losing the dry delay.
export function senseRain(s,dt){
  if(s.rain>=.01){
    s.wiperHold=3
    // Separate up/down thresholds prevent chatter at the edge of a front.
    const heavy=s.autoWiper===3 ? .48 : .6
    s.autoWiper=s.rain>=heavy?3:2
  }else{
    s.wiperHold=Math.max(0,s.wiperHold-dt)
    if(s.wiperHold<=1e-8)s.autoWiper=0
  }
  s.wiperMode=s.wiperSetting===AUTO?s.autoWiper:s.wiperSetting
}

// Use the same stations as the portal meshes. Reach full power before
// crossing the entrance and fade out once the cab clears the far portal.
export function tunnelBeam(d,reverse=false){
  const span=ranges(d,tunnels,36)
  if(!span)return 0
  const entry=d-span[0],exit=span[1]-d
  return smooth(-36,-10,reverse?exit:entry)*smooth(-9,0,reverse?entry:exit)
}

export function headlightPower(s,dusk=0,cloud=0){
  if(s.highBeam)return 2.15
  if(s.manualLowBeam)return 1
  const darkness=Math.max(dusk,cloud)
  return Math.max(tunnelBeam(s.d,s.vel<-.1||s.gear===-1),smooth(.6,.9,darkness))
}
