// The HUD and cab read the same pose. No input or transmission state is
// written here. X selects a rail, Y selects the forward or rear detent.
const poses=new WeakMap()
const neutral={gate:'N',x:0,y:0}
const reverse={gate:'R',x:-2,y:-1}
const autoReverse={gate:'R',x:0,y:-1}
const drive={gate:'D',x:0,y:1}
const forward=Array.from({length:6},(_,i)=>({gate:String(i+1),x:Math.floor(i/2)-1,y:i%2?1:-1}))

function detent(gear,manual){
  if(!gear)return neutral
  if(gear<0)return manual?reverse:autoReverse
  return manual?forward[(gear-1)%6]:drive
}
export function gearLabel(s){
  const {gate}=detent(s.gear,true)
  return s.gear>0?gate+(s.range||s.gear>6?'H':'L'):gate
}
function ease(t){
  t=Math.max(0,Math.min(1,t))
  return t*t*(3-2*t)
}
export function selectorMoving(s){return poses.get(s)?.moving}

// The glove closes on the knob before the lever leaves its detent.
const approach=.17,depart=.19,travel=.15,arrive=depart+travel,finish=.53
function handProgress(t){
  return Math.max(0,Math.min(1,t/approach,(finish-t)/.17))
}

export function selectorPose(s,exterior=false,hands=false){
  const manual=!!s.manual&&!s.autopilot
  const gear=s.gear??0
  const high=Number(!!s.range||gear>6)
  const {gate,x:column,y:row}=detent(gear,manual)
  // The parked renderer sleeps at time zero. Use wall time for a splitter
  // change before launch, and simulation time for moving or paused shots.
  const time=s.time||0
  const clock=time||performance.now()*.001
  let p=poses.get(s)
  const shifting=s.shift>0&&s.shiftLength>0
  // The first paddle press opens the H-pattern. Start it at the previous
  // ratio, since the automatic D detent would look like fourth gear.
  // An already visible cab lever instead continues from its physical pose.
  if(!p||time<p.time||s.ride!==p.ride||(exterior&&manual&&!p.manual)){
    const from=shifting&&s.shiftFrom!=null?s.shiftFrom:gear
    const start=detent(from,manual)
    const range=shifting&&from>0?Number(from>6):high
    p={ride:s.ride,time,clock,...start,active:start.gate,manual,high:range,split:range,moving:false,
      gear:from,handTime:finish,display:gearLabel(s),reach:0}
    poses.set(s,p)
  }
  const dt=time&&p.time===0?time:Math.max(0,clock-p.clock)
  p.clock=clock
  p.time=time
  const changeGate=gate!==p.gate||manual!==p.manual
  const timed=changeGate&&shifting&&gear>0
  p.handTime=Math.min(finish,p.handTime+dt)
  // Chain shifts from the current reach, even partway through the return.
  if(hands&&(changeGate||gear!==p.gear||high!==p.high)){
    p.handTime=approach*handProgress(p.handTime)
  }
  p.gear=gear
  p.reach=ease(handProgress(p.handTime))
  if(p.handTime>=arrive)p.display=gearLabel(s)
  const wait=Math.max(0,depart-p.handTime)
  if(changeGate){
    p.fromX=p.x
    p.fromY=p.y
    p.fromGate=manual===p.manual?p.active:'N'
    p.gate=gate
    p.manual=manual
    p.duration=hands?travel:timed?s.shiftLength:.24
    p.elapsed=hands?-wait:timed?s.shiftLength-s.shift:0
  }else if(p.travelling)p.elapsed+=dt
  if(changeGate||p.travelling){
    const t=Math.min(1,p.elapsed/p.duration)
    if(t===1){
      p.x=column
      p.y=row
    }else if(column===p.fromX){
      p.y=p.fromY+(row-p.fromY)*ease(t)
    }else{
      // Leave the old gate, cross the neutral slot, then enter the new gate.
      const leave=p.fromY?.31:0,enter=row?.69:1
      p.x=p.fromX+(column-p.fromX)*ease((t-leave)/(enter-leave))
      p.y=p.fromY*(1-ease(t/.31))+row*ease((t-.69)/.31)
    }
    p.travelling=t<1
  }
  // A range command can arrive while the lever is crossing the rails.
  // Only a simultaneous ratio change shares the gearbox's shift clock.
  if(high!==p.high){
    p.fromSplit=p.split
    p.high=high
    p.splitDuration=hands?travel:timed?p.duration:.24
    p.splitElapsed=hands?-wait:timed?p.elapsed:0
  }else if(p.split!==high)p.splitElapsed+=dt
  if(p.split!==high){
    const t=p.splitElapsed/p.splitDuration
    p.split=t>=1?high:p.fromSplit+(high-p.fromSplit)*ease(t)
  }
  p.moving=p.handTime<finish||!!p.travelling||p.split!==high
  // Keep the departure gate lit until the knob reaches the neutral rail.
  p.active=Math.abs(p.y)<.14?'N':p.x===column&&p.y*row>0?gate:p.fromGate
  return p
}
