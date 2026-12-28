import * as T from 'three'
import {mobile} from './fidelity.js'
import {gearLabel} from './shifter.js'
import {asset} from './asset.js'
import {extent} from './chart-extent.js'
import {label} from './instrument-type.js'
import {clamp,finishName,heading,LENGTH,roadPoint} from './route.js'

const white='#f8fbff',ice='#85dfff',silver='#b3c8d6',amber='#ffbc4d',red='#ff5741'
const start=.78*Math.PI,sweep=1.44*Math.PI
const tachX=156,airX=804,cy=153

function canvas(width,height){
  const sheet=document.createElement('canvas')
  sheet.width=width
  sheet.height=height
  return sheet.getContext('2d',{alpha:false})
}

// STRADA's resolve pass reads display-space RGB. The low alpha tags an
// opaque surface that moves with the cab for temporal reprojection.
function panel(c,name,anisotropy=2){
  const map=new T.CanvasTexture(c.canvas)
  map.name=name
  map.anisotropy=anisotropy
  return new T.ShaderMaterial({
    name,uniforms:{screenMap:{value:map}},
    vertexShader:`
      varying vec2 st;
      void main(){
        st=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader:`
      varying vec2 st;
      uniform sampler2D screenMap;
      void main(){
        vec3 pixels=texture2D(screenMap,st,-.35).rgb;
        float sheen=smoothstep(.68,1.1,st.y-.12*st.x);
        gl_FragColor=vec4(pixels+sheen*vec3(.015,.027,.042),.04);
      }
    `
  })
}

function arc(c,x,r,low,high,color,width){
  c.beginPath()
  c.arc(x,cy,r,start+sweep*low,start+sweep*high)
  c.strokeStyle=color
  c.lineWidth=width
  c.stroke()
}

// The two flanking scales are printed once per truck. Only the illuminated
// band, tach needle and live numbers change on top of the backplate.
function backplate(c,limit,imperial){
  const fade=c.createLinearGradient(0,0,0,300)
  fade.addColorStop(0,'#17293b')
  fade.addColorStop(.65,'#070e17')
  fade.addColorStop(1,'#101d29')
  c.fillStyle=fade
  c.fillRect(0,0,960,300)
  for(const x of [tachX,airX]){
    arc(c,x,129,0,1,'#66839a',2)
    arc(c,x,114,0,1,'#254257',18)
  }
  arc(c,tachX,128,1000/2500,1700/2500,'#67e79b',6)
  arc(c,tachX,128,limit*.88/2500,1,red,7)
  for(let n=0;n<=25;n++){
    const a=start+sweep*n/25,dx=Math.cos(a),dy=Math.sin(a)
    const major=n%5===0,len=major?99:109
    c.beginPath()
    c.moveTo(tachX+dx*122,cy+dy*122)
    c.lineTo(tachX+dx*len,cy+dy*len)
    c.strokeStyle=n*100>limit*.88?red:major?white:silver
    c.lineWidth=major?4:2
    c.stroke()
    if(major)label(c,n,tachX+dx*80,cy+dy*80,24,silver,650)
  }
  label(c,'x100',tachX,256,24,silver,600)
  label(c,'RPM',tachX,191,25,silver,620)
  label(c,'PSI',airX,204,28,silver,600)
  label(c,imperial?'mph':'km/h',415,199,33,silver,630)
  c.strokeStyle='#44617b'
  c.lineWidth=2
  c.beginPath()
  c.roundRect(537,72,112,94,13)
  c.stroke()
  c.fillStyle='#31546d'
  c.fillRect(305,225,350,2)
}

function gauges(c,s,speed,rpm,psi,gearText){
  const rev=clamp(rpm/2500,0,1)
  const hot=rpm>.88*s.maxRPM
  arc(c,tachX,114,0,rev,hot?red:ice,10)
  c.save()
  c.translate(tachX,cy)
  c.rotate(start+rev*sweep)
  c.fillStyle=amber
  c.beginPath()
  c.moveTo(91,-8)
  c.lineTo(141,0)
  c.lineTo(91,8)
  c.fill()
  c.restore()
  label(c,rpm,tachX,148,53,hot?red:white,680,'center','',114)

  const air=psi<65?red:psi<80?amber:ice
  for(let i=0;i<24;i++){
    const lit=i<Math.round(psi/5)
    arc(c,airX,110,(i+.09)/24,(i+.91)/24,lit?air:'#152535',25)
  }
  label(c,psi,airX,142,83,psi<80?air:white,620)
  label(c,psi<65?'LOW':'AIR',airX,256,32,air,680)

  label(c,speed,415,118,141,white,620,'center','',205)
  label(c,gearText,593,119,76,hot?amber:ice,685)
  label(c,s.manual&&!s.autopilot?'MAN':'AUTO',593,199,29,silver,635)
}

function telltales(){
  const arrow=new Path2D('M-27 0L-4 -20V-9H25V9H-4V20Z')
  const beam=new Path2D('M-4 -16V16C32 20 32 -20 -4 -16ZM-28 -12H-12M-28 0H-12M-28 12H-12')
  const jake=new Path2D('M-19 -9H8L13 -3H19V12H-10L-19 5ZM-4 -10V-16M-11 -16H4M-25 -5V5')
  const retarder=new Path2D('M-16 -15Q-29 0 -16 15M16 -15Q29 0 16 15M-12 0A12 12 0 1 0 12 0A12 12 0 1 0 -12 0')
  const diff=new Path2D('M-19 -13V13M19 -13V13M-19 0H-10L0 -10L10 0H19M-10 0L0 10L10 0M0 -10V-19M0 10V19')
  const off='#42596a'
  return (c,s)=>{
    function lamp(path,x,y,color,flip=false){
      c.save()
      c.translate(x,y)
      if(flip)c.scale(-1,1)
      c.strokeStyle=c.fillStyle=color||off
      c.lineWidth=5
      c.lineJoin='round'
      if(color){
        c.shadowColor=color
        c.shadowBlur=12
      }
      if(path===arrow)c.fill(path)
      else c.stroke(path)
      c.restore()
    }
    lamp(arrow,321,36,s.signalLeftFlash&&'#48ff94')
    lamp(arrow,639,36,s.signalRightFlash&&'#48ff94',true)
    lamp(beam,386,36,s.highBeam?'#489fff':s.lowBeam&&'#65dc92')
    const engine=s.jakeActive?'#61ffab':s.jakeBrake&&amber
    const brake=s.retarder&&amber,lock=s.diffLock&&amber
    lamp(jake,312,261,engine)
    lamp(retarder,446,261,brake)
    lamp(diff,578,261,lock)
    label(c,'JAKE',374,261,25,engine||off,650)
    label(c,s.retarder||'R',446,261,19,brake||off,700)
    label(c,'RET',509,261,25,brake||off,650)
    label(c,'DIFF',636,261,25,lock||off,650)
  }
}

function diesel(c,fuel){
  const color=fuel===0?red:fuel<15?amber:ice
  c.fillStyle=color
  c.fillRect(421,20,23,30)
  c.fillRect(418,48,29,4)
  c.fillStyle='#122332'
  c.fillRect(425,24,15,10)
  c.beginPath()
  c.moveTo(443,37);c.lineTo(449,37);c.lineTo(449,45)
  c.lineTo(455,45);c.lineTo(455,31);c.lineTo(448,24)
  c.strokeStyle=color;c.lineWidth=3;c.stroke()
  const barY=fuel<15?46:29
  c.fillStyle='#375163'
  c.fillRect(465,barY,74,14)
  c.fillStyle=color
  c.fillRect(465,barY,74*fuel/100,14)
  label(c,Math.ceil(fuel)+'%',576,36,26,color,680)
  if(fuel<15)label(c,fuel===0?'LIMP':'LOW',502,25,26,color,720)
}

// Use the same north-up relief plate and world coordinates as the road.
// The route and marker still render while the background decodes.
function navigationChart(c,atlas){
  const pos=new T.Vector3(),point=new T.Vector3()
  const shade=c.createLinearGradient(0,0,340,85)
  shade.addColorStop(0,'#06121df5')
  shade.addColorStop(.54,'#07121eb8')
  shade.addColorStop(1,'#06182518')
  const marker=new Path2D('M0 -24L17 17L0 10L-17 17Z')
  const {west,north,pitch}=extent
  return (s,imperial,tuned)=>{
    const markerY=tuned?148:210
    const d=s.d,angle=heading(d)+(s.yaw||0),scale=.49
    roadPoint(d,s.l,0,pos)
    c.fillStyle='#153e59'
    c.fillRect(0,0,512,320)
    c.save()
    c.translate(302,markerY)
    c.rotate(-angle)
    c.scale(scale,scale)
    c.translate(-pos.x,-pos.z)
    if(atlas?.naturalWidth){
      const x=pos.x-800,z=pos.z-800
      c.drawImage(atlas,(x-west)/pitch,(z-north)/pitch,1600/pitch,1600/pitch,x,z,1600,1600)
    }
    c.lineCap=c.lineJoin='round'
    for(const dir of [-1,1]){
      c.beginPath()
      const length=Math.min(1100,dir>0?LENGTH-d:d)
      for(let i=0;i<length+5;i+=5){
        roadPoint(d+dir*Math.min(i,length),0,0,point)
        c.lineTo(point.x,point.z)
      }
      c.lineWidth=19/scale
      c.strokeStyle='#0a1721'
      c.stroke()
      c.lineWidth=11/scale
      c.strokeStyle=dir>0?amber:silver
      c.stroke()
    }
    c.restore()
    c.fillStyle=shade
    c.fillRect(0,0,512,320)
    c.save()
    c.translate(302,markerY)
    c.lineJoin='round'
    c.lineWidth=12
    c.strokeStyle='#0c1721'
    c.stroke(marker)
    c.lineWidth=6
    c.strokeStyle=white
    c.stroke(marker)
    c.fillStyle='#167cef'
    c.fill(marker)
    c.restore()
    const dist=Math.max(0,LENGTH-d)
    const remain=dist<155?Math.round(dist*(imperial?3.28084:1))+(imperial?' ft':' m')
      :(dist*(imperial?1/1609.344:.001)).toFixed(1)+(imperial?' mi':' km')
    label(c,remain,24,49,52,white,670,'left')
    label(c,finishName,24,103,34,amber,640,'left','',252)
    if(!tuned){
      label(c,imperial?'500 ft':'200 m',24,263,24,white,580,'left')
      c.fillStyle=white
      c.fillRect(24,286,(imperial?152.4:200)*scale,4)
    }
    c.save()
    c.translate(456,55)
    c.rotate(-angle)
    c.fillStyle='#07121ec7'
    c.beginPath()
    c.arc(0,0,38,0,Math.PI*2)
    c.fill()
    c.fillStyle=red
    c.fill(marker)
    c.restore()
  }
}

function drawTuner(c,radio){
  const station=radio?.station
  c.fillStyle='#081722ed'
  if(!station){
    c.fillRect(316,246,196,74)
    label(c,'FM OFF',414,283,32,ice,650)
    return
  }
  c.fillRect(0,182,512,138)
  c.fillStyle=amber
  c.fillRect(0,182,512,4)
  label(c,'FM '+station.fm,22,223,42,amber,680,'left')
  label(c,station.name,22,282,40,white,640,'left','',466)
  c.fillStyle=ice
  for(let i=0;i<radio.bars.length;i++){
    const h=Math.max(5,radio.bars[i]*49)
    c.fillRect(353+i*23,247-h,14,h)
  }
}

export function createTruckDisplays(){
  const base=canvas(960,300),face=canvas(960,300),map=canvas(512,320)
  const badge=canvas(256,160),selector=panel(badge,'I-Shift selector')
  let lastGate
  function showGate(value){
    if(value===lastGate)return
    lastGate=value
    badge.fillStyle='#0c141a'
    badge.fillRect(0,0,256,160)
    label(badge,value,128,61,126,value==='R'?amber:ice,660)
    label(badge,'I-SHIFT',128,136,34,silver,640,'center','wide')
    selector.uniforms.screenMap.value.needsUpdate=true
  }
  // Three clamps anisotropy to the device limit when binding the texture.
  const cluster=panel(face,'Truck instruments',mobile?8:2)
  const navigation=panel(map,'Passo Sera navigation')
  const atlas=typeof Image==='undefined'?null:new Image()
  if(atlas)atlas.src=asset('./surface/relief.webp')
  const chart=canvas(512,320),lamps=telltales(),drawMap=navigationChart(chart,atlas)
  let lastRadio=-1,tuned=false
  let lastTime=-1,lastMap=-1,limit,units,gear,lights,lastRPM,lastSpeed,lastPSI
  let lastD,lastL,lastYaw,relief,lastFuel
  function update(s,imperial=false,radio,gearText=gearLabel(s)){
    const t=s.time??0
    const change=units!==imperial||limit!==s.maxRPM
    const reset=change||t<lastTime||t<lastMap||Math.abs(s.d-lastD)>25
    if(change){
      units=imperial
      limit=s.maxRPM
      backplate(base,limit,units)
    }
    // Respond to gear changes and telltales immediately. Limit the moving
    // readouts to 30 Hz and the map to 8 Hz, skipping unchanged canvases.
    const signals=(s.signalLeftFlash<<0)|(s.signalRightFlash<<1)|(s.highBeam<<2)|
      (s.jakeBrake<<3)|(s.jakeActive<<4)|(s.diffLock<<5)|(s.retarder<<6)|
      (s.range<<8)|((s.manual&&!s.autopilot)<<9)|(s.lowBeam<<10)
    const speed=Math.round((s.kmh??Math.abs(s.vel)*3.6)*(imperial?.621371:1))
    const rpm=Math.round(s.rpm??0),psi=Math.round(s.airPressure??115)
    const moving=speed!==lastSpeed||rpm!==lastRPM||psi!==lastPSI
    const fuel=s.fuel??100
    const fuelMark=Math.ceil(fuel)+(fuel<15?101:0)
    if(reset||gearText!==gear||lights!==signals||fuelMark!==lastFuel||(moving&&t-lastTime>=1/30)){
      face.drawImage(base.canvas,0,0)
      gauges(face,s,speed,rpm,psi,gearText)
      lamps(face,s)
      diesel(face,fuel)
      lastFuel=fuelMark
      cluster.uniforms.screenMap.value.needsUpdate=true
      lastTime=t
      gear=gearText
      lights=signals
      lastSpeed=speed
      lastRPM=rpm
      lastPSI=psi
    }
    const moved=s.d!==lastD||s.l!==lastL||s.yaw!==lastYaw
    const redraw=reset||tuned!==!!radio?.station||relief!==atlas?.naturalWidth||(moved&&t-lastMap>=.125)
    if(redraw){
      tuned=!!radio?.station
      drawMap(s,units,tuned)
      lastMap=t
      lastD=s.d
      lastL=s.l
      lastYaw=s.yaw
      relief=atlas?.naturalWidth
    }
    if(redraw||lastRadio!==radio?.revision){
      lastRadio=radio?.revision
      map.drawImage(chart.canvas,0,0)
      drawTuner(map,radio)
      navigation.uniforms.screenMap.value.needsUpdate=true
    }
  }
  return {cluster,navigation,selector,showGate,update}
}
