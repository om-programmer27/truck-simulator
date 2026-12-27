import {AUTO,wiperLabels} from './truck-systems.js'
import {gearLabel,selectorPose} from './shifter.js'
import {canCouple} from './trailer.js'
import {cash,bay,requirement,tractorZone,tractorInside} from './freight.js'
import {canFuel,inZone} from './fuel.js'
import {fuelSites,yard} from './route.js'
import {nextQuality,qualityNames} from './fidelity.js'
import {icon} from './icons.js'
import {tyreMessage} from './casing.js'
import {touchLayout,setTouch} from './touch.js'
import {Chart} from './chart.js'
import {timeToRepair} from './incident.js'
import {biomes,biomeAt} from './biomes.js'
import {clamp,stageAt,LENGTH,finishName,timeStr} from './route.js'
import {outlinedSpeed,dial,startAngle,sweep} from './instruments.js'
import {compass} from './navigation.js'
export {dial}
const $=id=>document.getElementById(id)
const text=(el,v)=>{if(el.textContent!==v)el.textContent=v}
const attribute=(el,key,v)=>{if(el.getAttribute(key)!==v)el.setAttribute(key,v)}

function readyToRelease(c){
  return !!c&&c.aligned&&c.reverse>=bay.minReverse&&!requirement(c)
}

function guidance(s,c){
  if(!s.trailer.attached){
    if(tractorInside(s))return Math.hypot(s.vel,s.sideVel)*3.6>=1?'Stop in Truck Parking':'E / ENGINE · Switch off to deliver'
    if(!s.engineOn)return 'Enter to restart'
    const x=tractorZone.l-s.l,d=tractorZone.d-s.d
    const cue=Math.abs(x)>.7?(x>0?'Right ':'Left ')+Math.abs(x).toFixed(1)+' m':
      Math.abs(d)<1.7?'Straighten the tractor':(d>0?'Forward ':'Reverse ')+Math.abs(d).toFixed(1)+' m'
    return 'Truck Parking · Cyan slot\n'+cue
  }
  const missing=requirement(c)
  if(s.d<bay.approach)return missing
  if(s.l<yard.inner){
    if(s.d<yard.entry)return 'Porto Stella · Turn right in '+Math.ceil(yard.entry-s.d)+' m'
    if(s.d>=yard.exit)return 'Reverse to the terminal entrance'
    return 'Turn right into the terminal · BAY 01'
  }
  if(c.aligned&&c.reverse>=bay.minReverse){
    if(missing)return missing
    return Math.hypot(s.vel,s.sideVel)>.45?'Aligned · Release brake to stop':'Aligned · T / TRAILER to uncouple'
  }
  if(Math.abs(c.lateral)>.65)return 'BAY 01 · Move trailer '+(c.lateral>0?'left':'right')+' '+Math.abs(c.lateral).toFixed(1)+' m'
  if(c.longitudinal>1.1)return 'Hold S / brake to reverse · '+c.longitudinal.toFixed(1)+' m'
  if(c.reverse<bay.minReverse)return 'Pass bay 01 · '+(3-c.longitudinal).toFixed(1)+' m forward'
  return Math.abs(c.lateral)>.25?'Move trailer '+(c.lateral>0?'left':'right')+' · '+Math.abs(c.lateral).toFixed(1)+' m':'Straighten the trailer'
}

function cargoHUD(s){
  const c=s.contract,box=$('cargo')
  box.hidden=!c
  if(!c)return
  const pct=Math.round(c.integrity)+'%'
  text($('cargoPct'),pct)
  text($('cargoPay'),cash(c.job.base))
  $('cargoFill').style.transform='scaleX('+(c.integrity/100).toFixed(4)+')'
  box.classList.toggle('damaged',c.integrity<75)
  box.classList.toggle('aligned',s.trailer.attached?readyToRelease(c):tractorInside(s))
  text($('bayGuide'),guidance(s,c))
}

function fuelHUD(s,exterior){
  const meter=$('diesel'),button=$('pumpAction')
  meter.hidden=!exterior||s.mode!=='drive'
  if(!meter.hidden){
    meter.classList.toggle('reserve',s.fuel<15)
    text($('fuelValue'),s.fuel===0?'LIMP · R to tow':(s.fuel<15?'LOW · ':'')+Math.ceil(s.fuel)+'%')
    $('fuelBar').style.transform='scaleX('+(s.fuel/100).toFixed(3)+')'
  }
  const inside=inZone(s)
  const ahead=fuelSites.find(d=>d>s.d+7&&d-s.d<240)
  button.hidden=s.mode!=='drive'||(!inside&&!ahead)
  if(button.hidden)return
  button.disabled=!canFuel(s)||s.fuel>=100
  text(button,!inside?'Diesel ↗  '+Math.ceil(ahead-s.d)+' m':!canFuel(s)?'Stop to refuel':
    s.pump?'F · Stop pump   '+Math.ceil(s.fuel)+'%   −€'+s.pump.paid:
    s.fuel>=100?'Tank full':'F · Refuel   €1 per 2%')
}

export function lengthLabel(m,imperial=false){
  const n=Math.max(0,m)
  const long=n*(imperial?1/1609.344:.001)
  if(long<.1)return imperial?Math.ceil(n*3.28084)+' ft':Math.ceil(n)+' m'
  return long.toFixed(1)+(imperial?' mi':' km')
}
const waypoint=`<svg viewBox="0 0 24 24" fill="none" class="waypoint" aria-hidden="true">
  <path d="M12 1.65 22.35 12 12 22.35 1.65 12Z" stroke="currentColor" stroke-width="2.35"/>
  <path d="M12 8.95 15.05 12 12 15.05 8.95 12Z" fill="currentColor"/>
</svg>`

// Picture the car looking forward. Keep an individual marker even if two
// tyres fail at once and the text has switched to a count.
function axleDiagram(mask,ruptured){
  let wheels=''
  for(let i=0;i<4;i++){
    const ink=ruptured&(1<<i)?'#ff6246':mask&(1<<i)?'#ffc552':'#b0bdc0'
    wheels+='<rect x="'+(i%2?17.1:.9)+'" y="'+(i<2?3.5:18.5)+'" width="4" height="8" rx="1.25" fill="'+ink+'"/>'
  }
  return '<svg class="axle" viewBox="0 0 22 30" aria-hidden="true"><path fill="none" stroke="#dce8e7" stroke-width="1.2" stroke-linejoin="round" d="M7 25.5V6Q7 2 11 2T15 6V25.5Q15 28 11 28T7 25.5ZM7.3 10H15M7.3 21H15"/>'+wheels+'</svg>'
}

const gearbox=`<div id="gearbox" hidden role="img" aria-label="Manual gearbox">
  <svg viewBox="0 0 144 106" aria-hidden="true">
    <defs>
      <linearGradient id="shiftSteel" x2="0" y2="1">
        <stop stop-color="#fff"/><stop offset=".54" stop-color="#899aa2"/><stop offset="1" stop-color="#455663"/>
      </linearGradient>
    </defs>
    <text x="11" y="16" class="shiftHeading">MANUAL</text>
    <rect x="85" y="4" width="53" height="17" rx="4" fill="#ffffff12"/>
    <rect x="90" y="7" width="8" height="11" rx="2" fill="#080d12"/>
    <rect id="splitThumb" x="91" y="13" width="6" height="4" rx="1" fill="#ffd164"/>
    <text id="shiftRange" x="117" y="16" text-anchor="middle">LOW</text>
    <path d="M0 25H144" stroke="#ffffff21"/>
    <path d="M25 48V64H118M56 48V80M87 48V80M118 48V80" fill="none" stroke="#080d12" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M25 48V64H118M56 48V80M87 48V80M118 48V80" fill="none" stroke="#95a8b4" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
    <g fill="#d6e5ed">
      <circle cx="25" cy="48" r="2.5"/>
      <circle cx="56" cy="48" r="2.5"/><circle cx="56" cy="80" r="2.5"/>
      <circle cx="87" cy="48" r="2.5"/><circle cx="87" cy="80" r="2.5"/>
      <circle cx="118" cy="48" r="2.5"/><circle cx="118" cy="80" r="2.5"/>
    </g>
    <g class="gateLabels" text-anchor="middle">
      <text x="12" y="68">N</text><text x="25" y="38">R</text>
      <text x="56" y="38">1</text><text x="56" y="100">2</text>
      <text x="87" y="38">3</text><text x="87" y="100">4</text>
      <text x="118" y="38">5</text><text x="118" y="100">6</text>
    </g>
    <line id="shiftRail" y1="64" stroke="var(--accent)" stroke-width="3" stroke-linecap="round"/>
    <g id="shiftKnob">
      <circle r="8.6" fill="#080c12"/><circle r="7.6" fill="url(#shiftSteel)"/>
      <circle r="6" fill="#17232b"/><circle r="4.1" fill="#ffd164"/>
    </g>
  </svg>
</div>`

function drawGearbox(s,exterior){
  const widget=$('gearbox')
  const p=exterior&&selectorPose(s,true)
  const hidden=!p||!p.manual
  if(widget.hidden!==hidden)widget.hidden=hidden
  if(hidden)return
  const range=p.high?'HIGH':'LOW'
  const active=p.active
  const label='Manual gearbox, '+active+', '+range+' range'
  if(widget.getAttribute('aria-label')!==label){
    widget.setAttribute('aria-label',label)
    for(const el of widget.querySelectorAll('.gateLabels text'))el.classList.toggle('selected',el.textContent===active)
    text($('shiftRange'),range)
  }
  const x=(87+p.x*31).toFixed(2),y=(64+p.y*16).toFixed(2)
  attribute($('shiftKnob'),'transform','translate('+x+' '+y+')')
  const rail=$('shiftRail')
  attribute(rail,'x1',x)
  attribute(rail,'x2',x)
  attribute(rail,'y2',y)
  attribute($('splitThumb'),'y',(13-p.split*5).toFixed(2))
}

export class HUD{
  constructor(onAction){
    const hud=this.root=$('hud')
    hud.innerHTML=`
      <div class="objective">
        <aside id="standing" hidden><span>Position</span><div><strong id="rank">6</strong><small id="field">/ 6</small></div></aside>
        <div class="routeUnit">
          <div class="objectiveTitle"><span id="place"></span><span class="trackRule"><i id="progress"></i></span></div>
          <div class="nextLeg">`+waypoint+`<span id="next"></span><span id="remain"></span></div>
          <div id="partner" hidden></div>
          <aside id="cargo" hidden>
            <div>Cargo integrity <b id="cargoPct"></b><strong id="cargoPay" title="Base pay"></strong></div>
            <div class="cargoTrack"><i id="cargoFill"></i></div>
            <div id="bayGuide"></div>
          </aside>
          <div id="diesel" hidden><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M2 21h15M5 21V4h9v17M5 11h9m0 2h3v4a2 2 0 0 0 4 0V9l-4-4"/></svg>
            <span><i id="fuelBar"></i></span><b id="fuelValue"></b></div>
          <div class="now" id="now" role="status"></div>
        </div>
      </div>
      <button id="pumpAction" data-do="refuel" aria-keyshortcuts="F" hidden></button>
      <div class="corner">
        <aside id="timer" hidden>
          <span id="discipline">Time trial</span><strong id="chrono">00:00.000</strong>
          <small id="rival"></small><small id="penalty"></small>
        </aside>
        <div class="quick">
          <button class="tapCamera" data-hold="back" aria-label="Hold for rear view">`+icon('rear',18)+`</button>
          <button class="tapCamera" data-do="camera" aria-label="Change camera">`+icon('view',18)+`</button>
          <button id="radio" data-do="radio" title="Next radio station · M" aria-label="Radio off. Next station (M)">
            <b>FM OFF</b><span></span><em aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i></em>
          </button>
          <button data-do="quality" id="quality"></button>
          <button data-do="sound" id="sound" aria-label="Toggle audio" title="Toggle audio · Shift+M"></button>
          <i></i>
          <button data-do="pause" aria-label="Pause" title="Pause · Escape">`+icon('pause',18)+`</button>
        </div>
        <div id="fps" hidden></div>
      </div>
      <div class="navigator"><canvas id="map" width="448" height="448" aria-label="Route ahead"></canvas></div>
      <div class="instruments">
        `+dial(2400)+`
        <span id="gear">1L</span>
        <span id="speed">0</span>
        <svg id="speedFace" viewBox="-78 -36 156 72" fill="none" stroke="currentColor" stroke-width="5.66" stroke-linecap="butt" stroke-linejoin="round" aria-hidden="true"></svg>
        <span id="units">km/h</span>
        <div id="airGauge" aria-label="Air brake pressure"><span id="airLabel">AIR</span><div class="airTrack"><i id="airFill"></i></div><b id="airPsi">115</b></div>
        <div class="assists"><span id="abs">ABS</span><span id="driveMode">Auto 12</span><span id="tcs">TCS</span></div>
      </div>
      `+gearbox+`
      <div id="drivingControls">
        <div id="truckBar" role="toolbar" aria-label="Truck systems">
          <button class="truckBtn sig" id="indSigL" data-do="signalLeft" title="Left turn signal (,)">◄</button>
          <button class="truckBtn" id="indRange" data-do="range" title="High / Low range splitter (U)"><b>RNG</b><span>LOW</span></button>
          <button class="truckBtn" id="indJake" data-do="jake" title="Engine Brake / Jake Brake (J)"><b>JAKE</b><span>OFF</span></button>
          <button class="truckBtn" id="indRet" data-do="retarder" title="Retarder stages 0–3 (K)"><b>RET</b><span>0</span></button>
          <button class="truckBtn" id="indDiff" data-do="diffLock" title="Differential Lock (L)"><b>DIFF</b><span>OFF</span></button>
          <button class="truckBtn" id="indPilot" data-do="pilot" title="Toggle Autopilot (P)" aria-keyshortcuts="P" aria-pressed="false"><b>AUTOPILOT</b><span>OFF</span></button>
          <button class="truckBtn" id="indEngine" data-do="ignition" title="Toggle engine at rest (E or Enter)" aria-keyshortcuts="E Enter"><b>ENGINE</b><span>ON</span></button>
          <button class="truckBtn" id="indTrailer" data-do="trailer" title="Couple or uncouple trailer (T)" aria-keyshortcuts="T" aria-pressed="true"><b>TRAILER</b><span>COUPLED</span></button>
          <button class="truckBtn" id="indBeam" data-do="highBeam" title="High beams (I) / Low beams on or auto (Shift+I)"><b>BEAM</b><span>OFF</span></button>
          <button class="truckBtn" id="indHaz" data-do="hazards" title="Hazard Lights (Y)"><b>▲</b><span>HAZ</span></button>
          <button class="truckBtn" id="indWip" data-do="wipers" title="Wipers (O) / Auto, Off, Intermittent, Low, High"><b>WIP</b><span>AUTO</span></button>
          <button class="truckBtn" id="indHorn" data-do="horn" title="Air Horn (hold G)"><b>HORN</b><span>G</span></button>
          <button class="truckBtn sig" id="indSigR" data-do="signalRight" title="Right turn signal (.)">►</button>
        </div>
        `+touchLayout()+`
      </div>
      <strong id="duoCount" hidden aria-live="polite"></strong>
      <button class="signal" id="signal" aria-live="polite" data-do="recover" hidden disabled></button>
      `
    this.chart=new Chart()
    this.drawMap=compass($('map'),this.chart)
    this.redline=2400
    this.showTime=0;this.nextMap=0
    this.announce=''
    this.isTouch=matchMedia('(any-pointer:coarse), (max-width:900px)')
    this.wideCabin=matchMedia('(min-aspect-ratio:4/3)')
    this.mapFrame=hud.querySelector('.navigator')
    hud.querySelectorAll('button[data-do]').forEach(b=>b.onclick=()=>{onAction(b.dataset.do);b.blur()})
  }
  radio(radio){
    const button=$('radio'),station=radio.station
    if(button.dataset.station!==String(radio.index)){
      button.dataset.station=radio.index
      button.querySelector('b').textContent=station?'FM '+station.fm:'FM OFF'
      button.querySelector('span').textContent=station?.name||''
      button.setAttribute('aria-label',(station?'FM '+station.fm+' '+station.name:'Radio off')+'. Next station (M)')
    }
    const bars=button.querySelector('em').children
    for(let i=0;i<bars.length;i++)bars[i].style.transform='scaleY('+Math.max(.1,radio.bars[i])+')'
  }
  updatePrefs(p){
    const quality=$('quality')
    quality.textContent=qualityNames[p.quality]
    quality.title='Graphics · '+quality.textContent+'. Switch to '+qualityNames[nextQuality(p.quality)]
    quality.setAttribute('aria-label',quality.title)
    $('sound').innerHTML=icon(p.muted?'muted':'volume',20)
    $('sound').setAttribute('aria-pressed',String(!p.muted))
    $('units').textContent=p.imperial?'mph':'km/h'
    $('fps').hidden=!p.fps
    $('paddles').hidden=!p.gearbox
    $('shiftMode').textContent=p.gearbox?'MAN':'AUTO'
    $('shiftMode').setAttribute('aria-pressed',String(!!p.gearbox))
    setTouch(this.root,p)
    this.imperial=p.imperial
    this.compact=p.layout===1
    this.root.classList.toggle('compact',this.compact)
    this.dialVisible=p.camera!==4
    if(!this.dialVisible||!p.gearbox)$('gearbox').hidden=true
    this.root.querySelector('.instruments').hidden=!this.dialVisible
    this.nextMap=0
  }
  peer(value){
    const partner=$('partner')
    text(partner,value)
    partner.hidden=!value
    if(!value)$('duoCount').hidden=true
  }
  toast(value,seconds=2){
    text($('now'),value)
    $('now').classList.add('in')
    this.showTime=performance.now()+seconds*1000
  }
  expire(now){
    if(this.showTime&&now>this.showTime){$('now').classList.remove('in');this.showTime=0}
  }
  frameRate(fps){
    const value=Math.round(fps)
    if(value!==this.lastFPS){
      this.lastFPS=value
      text($('fps'),value+' FPS')
    }
  }
  update(s,now,fps,exterior=this.dialVisible){
    cargoHUD(s)
    fuelHUD(s,exterior)
    drawGearbox(s,exterior)
    const section=stageAt(s.d)
    const dest=LENGTH
    const v=s.kmh*(this.imperial?.621371:1)
    const racing=s.competing&&s.race
    const region=biomeAt(s.d)
    if(this.region!==region){
      this.region=region
      text($('place'),biomes[region].name)
    }
    if(this.current!==section||this.mode!==s.mode){
      this.current=section;this.mode=s.mode
      text($('next'),finishName)
      $('timer').hidden=!(s.racing||racing)
      $('standing').hidden=!racing
      text($('discipline'),racing?'Road race':'Time trial')
      this.root.classList.toggle('inEvent',!!(racing||s.racing))
      this.nextMap=0
    }
    this.root.classList.toggle('rolling',s.started)
    this.expire(now)
    if(now>=this.nextMap||s.finished){
      // Retain the HUD map when the centre screen is outside a narrow view.
      const onDash=!this.dialVisible&&this.wideCabin.matches
      if(this.mapFrame.hidden!==onDash)this.mapFrame.hidden=onDash
      if(!this.compact&&!onDash)this.drawMap(s,dest)
      this.nextMap=now+48
      text($('remain'),lengthLabel(dest-s.d,this.imperial))
      $('progress').style.transform='scaleX('+clamp(s.d/LENGTH,0,1)+')'
      if(!$('fps').hidden)this.frameRate(fps)
    }
    if(racing){
      text($('chrono'),timeStr(s.timing))
      const first=racing.place===1,gap=first?racing.behind:racing.ahead
      text($('rank'),String(racing.place))
      text($('field'),'/ '+racing.total)
      $('rival').classList.toggle('ahead',first)
      text($('rival'),s.started&&gap!=null?(first?'Lead  ':'Next  ')+lengthLabel(gap,this.imperial):'')
      text($('penalty'),'')
    }else if(s.racing){
      text($('chrono'),timeStr(s.timing))
      const target=s.rival,delta=target?.delta??0
      const lead=delta<-.0049
      $('rival').classList.toggle('ahead',lead)
      text($('rival'),target?target.label+'   '+(s.started?(lead?'−':'+')+Math.abs(delta).toFixed(2):timeStr(target.target)):'')
      text($('penalty'),s.penalty?'+'+s.penalty+' s':'')
    }
    if(this.redline!==s.maxRPM){
      this.redline=s.maxRPM
      this.root.querySelector('.rpm').outerHTML=dial(s.maxRPM)
    }
    if(this.dialVisible){
      const maxVal=s.maxRPM<=3500?Math.ceil(s.maxRPM/500)*500:Math.ceil(s.maxRPM/1000)*1000
      const rpm=clamp(s.rpm/maxVal,0,1)
      if(!this.compact){
        attribute($('needle'),'transform','rotate('+(startAngle+sweep*rpm).toFixed(3)+' 132 132)')
        attribute($('rpmPath'),'stroke-dasharray',(rpm*100).toFixed(4)+' 100')
        attribute($('rpmPath'),'stroke',s.rpm>.88*s.maxRPM?'#ff634a':(s.rpm>=1000&&s.rpm<=1700?'#4de088':'#fff'))
      }
      const n=Math.round(v)
      if(n!==this.lastSpeed){
        this.lastSpeed=n
        text($('speed'),String(n))
        $('speedFace').innerHTML=outlinedSpeed(n)
      }
      const manual=s.manual&&!s.autopilot&&s.gear>0
      text($('gear'),(s.gear<=0?'':(manual?'M':'A'))+gearLabel(s))
      $('gear').classList.toggle('sequential',manual)
      $('gear').classList.toggle('shiftReady',s.rpm>s.maxRPM*.90)
      text($('driveMode'),s.autopilot?'Pilot':s.manual?'Man 12':'Auto 12')
      $('tcs').classList.toggle('active',s.tcs>.14)
      $('abs').classList.toggle('active',s.abs>.14)
      // Air brake reservoir pressure readout
      const psi=Math.round(s.airPressure??115)
      const psiFrac=clamp(psi/120,0,1)
      text($('airPsi'),psi<65?'LOW '+psi:String(psi))
      $('airFill').style.transform='scaleX('+psiFrac.toFixed(3)+')'
      $('airGauge').classList.toggle('warn',psi<80&&psi>=65)
      $('airGauge').classList.toggle('crit',psi<65)
    }
    // Interactive Truck Dashboard Indicators
    const engine=$('indEngine')
    engine.classList.toggle('lit-amber',!s.engineOn)
    engine.classList.toggle('lit-sig',!!s.contract&&!s.trailer.attached&&tractorInside(s))
    attribute(engine,'aria-pressed',String(s.engineOn))
    text(engine.lastElementChild,s.engineOn?'ON':'OFF')
    const trailer=$('indTrailer')
    const coupled=s.trailer?.attached??true,ready=canCouple(s)
    trailer.classList.toggle('lit-amber',!coupled&&!ready)
    trailer.classList.toggle('lit-sig',ready||coupled&&readyToRelease(s.contract))
    trailer.setAttribute('aria-pressed',String(coupled))
    text(trailer.lastElementChild,coupled?'COUPLED':ready?'COUPLE':'PARKED')
    const pilot=$('indPilot')
    pilot.classList.toggle('lit-cyan',s.autopilot)
    pilot.setAttribute('aria-pressed',String(s.autopilot))
    text(pilot.lastElementChild,s.autopilot?'ON':'OFF')
    const hiRange=!!(s.range||s.gear>=7)
    $('indSigL').classList.toggle('lit-sig',!!s.signalLeftFlash)
    $('indSigR').classList.toggle('lit-sig',!!s.signalRightFlash)
    $('indRange').classList.toggle('lit-amber',hiRange)
    text($('indRange').lastElementChild,hiRange?'HIGH':'LOW')
    $('indJake').classList.toggle('lit-amber',!!s.jakeBrake)
    $('indJake').classList.toggle('lit-active',!!s.jakeActive)
    text($('indJake').lastElementChild,s.jakeActive?'ACT':s.jakeBrake?'ON':'OFF')
    const ret=s.retarder||0
    $('indRet').classList.toggle('lit-amber',ret>0)
    text($('indRet').lastElementChild,ret?String(ret)+'/3':'OFF')
    $('indDiff').classList.toggle('lit-amber',!!s.diffLock)
    text($('indDiff').lastElementChild,s.diffLock?'LCK':'OFF')
    $('indBeam').classList.toggle('lit-blue',!!s.highBeam)
    $('indBeam').classList.toggle('lit-cyan',!!s.lowBeam)
    text($('indBeam').lastElementChild,s.highBeam?'HIGH':s.lowBeam?'LOW':'OFF')
    $('indHaz').classList.toggle('lit-red',!!(s.hazards&&s.signalFlash))
    $('indHaz').classList.toggle('armed-red',!!s.hazards)
    const wm=s.wiperMode||0
    $('indWip').classList.toggle('lit-cyan',wm>0)
    text($('indWip').lastElementChild,s.wiperSetting===AUTO?'AUTO':wiperLabels[wm])
    $('indHorn').classList.toggle('lit-amber',!!s.horn)
    const fade=Math.max(s.ride?.frontFade??0,s.ride?.rearFade??0)
    this.hot=fade>(this.hot?.054:.124)
    const tyre=tyreMessage(s)
    const mechanical=!!(tyre||s.engineDamage>.27||s.tyreDamage?.some(w=>w>.38))
    const touch=this.isTouch.matches
    const repair=!!(s.wrecked||tyre||mechanical&&!this.hot)
    const note=s.wrecked?'Recovering in '+Math.max(1,Math.ceil(timeToRepair(s)))+' s':
      tyre||(this.hot?'Brake temperature high':mechanical?(s.engineDamage>.27?'Engine damage':'Wheel damage'):'')
    let mask=s.ride?.burstMask||0
    if(note)for(let i=0;i<4;i++)if(s.tyreDamage?.[i]>.38||s.ride?.wheels[i]?.pressure<.81)mask|=1<<i
    const burst=s.ride?.burstMask||0
    const key=note?note+','+mask+','+burst+','+touch:''
    if(key!==this.announce){
      this.announce=key
      const el=$('signal')
      el.hidden=!note
      el.disabled=!repair
      if(!note){el.textContent='';el.removeAttribute('aria-label');return}
      // Only fixed HUD copy and locally computed numerical values are drawn.
      const mark=mask?axleDiagram(mask,burst):icon(this.hot&&!repair?'brake':'car',22)
      const hint=touch?'Tap to repair':'Press R to repair'
      el.setAttribute('aria-label',note+(repair?'. '+hint:''))
      el.classList.toggle('severe',!!burst||s.wrecked)
      el.innerHTML=mark+'<span><b>'+note+'</b>'+(repair?'<small>'+hint+'</small>':'')+'</span>'
    }
  }
}
