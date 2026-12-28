import {selectorMoving,selectorPose} from './shifter.js'
import {defaultQuality,nextQuality,profiles,pixelBudget,pixelRatio} from './fidelity.js'
import {showPlates} from './plates.js'
import {warmDevice,loaderProgress} from './warmup.js'
import {Journey} from './journey.js'
import {FrameMeter,FramePacer,frameRates} from './pacing.js'
import {nextScale,resolutionPlan,WorkTimer} from './driving-resolution.js'
import {stillSamples} from './lens.js'
import {impactRate,captureImpact,wreckDuration} from './incident.js'
import {designFor,normalizedPaint} from './livery.js'
import {SectorBook} from './sectors.js'
import {Trial} from './trial.js'
import {climate} from './climate.js'
import {Renderer} from './renderer.js'
import {wiperLabels} from './truck-systems.js'
import {Drive,TICK} from './drive.js'
import {settle} from './freight.js'
import {loadGarage,finishes} from './garage.js'
import {readTank,saveTank,inZone,togglePump} from './fuel.js'
import {lineup,colours,paint} from './motor.js'
import {clamp,tunnelShade,sections,LENGTH} from './route.js'
import {Input} from './input.js'
import {HUD} from './hud.js'
import {Menu} from './menu.js'
import {Duo} from './duo.js'
import {AudioDirector,tracks} from './audio.js'

const params=new URLSearchParams(location.search)
const staging=params.get('test')==='1'
const canvas=document.getElementById('world')
const loader=document.getElementById('load')
const saveKey='strada-passo-sera-1'
function settings(){
  const p={
    sky:0,weather:0,layout:0,difficulty:0,camera:0,car:0,assist:0,gearbox:0,quality:defaultQuality,dynamic:true,frameLimit:0,traffic:true,hands:true,imperial:true,vibration:false,cinematic:!matchMedia('(prefers-reduced-motion: reduce)').matches,motion:!matchMedia('(prefers-reduced-motion: reduce)').matches,
    steering:0,reach:1,controlSize:1,contrast:1,leftPedals:false,
    muted:false,track:0,rival:0,sfx:.8,music:.38,fps:false,best:0,paints:lineup.map(c=>c.tint),designs:lineup.map(()=>designFor())
  }
  if(staging)return p
  let data
  try{data=JSON.parse(localStorage.getItem(saveKey))}catch{}
  if(!data)return p
  const caps={steering:1,reach:2,controlSize:2,contrast:2,layout:1,difficulty:1,sky:2,weather:3,car:lineup.length-1,assist:1,gearbox:1,camera:4,quality:profiles.length-1,frameLimit:2,rival:2,track:tracks.length-1}
  for(const key in p){
    const value=data[key]
    if(typeof value==='boolean'&&typeof p[key]==='boolean')p[key]=value
    if(typeof p[key]==='number'&&Number.isFinite(value)){
      if(key in caps)p[key]=clamp(Math.round(value),0,caps[key])
      else p[key]=clamp(value,0,key==='best'?1e6:1)
    }
  }
  if(data.routeLength!==LENGTH)p.best=0
  p.paints=p.paints.map((col,i)=>normalizedPaint(colours,col,data.paints?.[i]))
  p.designs=lineup.map((_,i)=>designFor(data.designs?.[i]))
  return p
}
function fatal(e){
  console.error(e)
  loader.hidden=false;loader.className='error'
  document.getElementById('loadMessage').textContent=/webgl|context/i.test(e?.message)?
    'WebGL 2 is unavailable. Enable graphics acceleration in your browser and refresh this page.':
    'The game could not load. '+(e?.message||'Please check the game files and refresh.')
}
export class Strada {
  constructor(){
    this.prefs=settings()
    this.pacer=new FramePacer()
    this.meter=new FrameMeter()
    this.hud=new HUD(name=>this.action(name))
    this.state=new Drive((type,data)=>this.event(type,data))
    this.state.upgrades=loadGarage()
    this.trial=new Trial()
    this.sectors=new SectorBook(staging)
    this.journey=new Journey(staging)
    this.audio=new AudioDirector(this.prefs)
    this.audio.onTrack=id=>{
      this.save()
      if(!this.menu.page)this.hud.toast('Now playing   /   '+tracks[id],3)
    }
    this.input=new Input(this)
    this.menu=new Menu(this)
    this.duo=new Duo(this,staging)
    this.hideHud=false
    this.record=false
    this.fps=0
    this.reducedMotion=matchMedia('(prefers-reduced-motion: reduce)')
    this.still=true;this.samples=0;this.saving=false
    this.step=0
    this.last=0;this.lastDraw=0;this.autoScale=.88;this.cooldown=0
    this.resetStats()
    this.frame=this.frame.bind(this)
    this.dirty=true
  }
  async prepare(){
    const report=loaderProgress(loader,document.getElementById('loadMessage'),!!window.__stradaFiles)
    report(0,'Opening the route')
    this.audio.preload()
    const game=this.game=new Renderer(canvas,v=>report(.54*v,v<.49?'Loading the landscape':'Preparing the road'))
    await Promise.all([game.prepare(this.prefs.quality,()=>{game.force=true;this.invalidate()}),this.trial.prepare(this.prefs.best,staging)])
    this.hud.chart.attach(game)
    game.cockpit.radio=this.audio.radio
    canvas.addEventListener('click',event=>{
      if(this.menu.page||!game.cockpit.root.visible)return
      const rect=canvas.getBoundingClientRect()
      const x=2*(event.clientX-rect.left)/rect.width-1
      const y=1-2*(event.clientY-rect.top)/rect.height
      if(game.cockpit.hitsRadio(game.camera,x,y))this.action('radio')
    })
    this.workTimer=new WorkTimer(game.r.getContext())
    const sample=this.audio.surfaceMaps(game.rig.u,game.r,game.funivia?.run)
      .then(()=>{this.state.sampleWater=game.trails.sample=this.audio.sonic.water})
    if(this.prefs.car)await this.select(this.prefs.car)
    else this.applyDesign()
    this.applyPrefs()
    this.state.reset()
    if(!staging)this.state.fuel=readTank()
    this.journey.begin(this.state)
    report(.55,'Preparing the light')
    await Promise.all([sample,warmDevice(game,(v,stage)=>report(.55+.4*v,stage),this.prefs.camera===4)])
    report(.97,'Ready at Passo delle Aquile')
    game.draw(this.state,0,null,true)
    this.samples=1;this.dirty=false
    this.hud.update(this.state,performance.now(),0)
    report(1,'Ready at Passo delle Aquile')
    this.hud.root.hidden=staging&&!params.has('hud')
    if(staging)loader.hidden=true
    else{
      loader.classList.add('done')
      setTimeout(()=>loader.hidden=true,470)
    }
    this.ready=true
    if(staging)await game.extendSpawn(()=>this.invalidate())
    else requestAnimationFrame(()=>game.extendSpawn(()=>this.invalidate()).catch(fatal))
    this.duo.ready()
    if(!staging&&!this.menu.page)this.menu.show('contracts')
    if(staging||import.meta.env.DEV||params.has('diagnostics')){
      Object.assign(window,{game,state:this.state,app:this,ready:true})
      if(staging)this.installStudio()
    }
    if(!staging)requestAnimationFrame(this.frame)
    const checkpoint=()=>{
      if(!staging)saveTank(this.state)
      if(this.state.pair)this.duo.checkpoint()
      else this.journey.checkpoint(this.state,true)
    }
    addEventListener('pagehide',checkpoint)
    addEventListener('resize',()=>{this.plan=null;this.quality();game.resize();this.invalidate()})
    document.addEventListener('fullscreenchange',()=>{
      if(this.menu.page==='settings')this.menu.build()
    })
    document.addEventListener('visibilitychange',()=>{
      if(document.hidden)checkpoint()
      if(document.hidden&&this.state.started&&!this.menu.page&&!staging)this.menu.show('pause')
      this.audio.sleep(document.hidden||!!this.portalPaused)
      this.last=0
      this.clearInput()
      this.invalidate()
    })
    canvas.addEventListener('webglcontextlost',event=>{
      event.preventDefault()
      this.lost=true
      this.audio.sleep(true)
      if(!this.menu.page)this.menu.show('pause')
      loader.hidden=false;loader.className='error'
      document.getElementById('loadMessage').textContent='Graphics paused. Waiting for the browser to restore WebGL.'
    })
    canvas.addEventListener('webglcontextrestored',()=>{
      game.force=true
      this.workTimer=new WorkTimer(game.r.getContext())
      this.lost=false;this.last=0
      this.audio.sleep(false)
      loader.hidden=true
      this.invalidate()
    })
  }
  installStudio(){
    const g=this.game,s=this.state
    g.scale=1;g.nature.density=1;g.resize()
    window.show=(d=0,style='afternoon',view=0,orb=null,l=1.38)=>{
      s.select(g.car.data.id)
      s.weather=g.rig.weather
      s.reset(d);s.l=l;s.lamps=tunnelShade(d)
      g.rig.style=style;g.camIndex=view
      this.hud.updatePrefs({...this.prefs,camera:view})
      g.force=true
      g.draw(s,0,orb)
      g.draw(s,0,orb)
      for(let i=1;i<Math.min(8,Number(params.get('samples')));i++)g.refine(s,i)
      this.hud.nextMap=0
      if(!this.hud.root.hidden)this.hud.update(s,performance.now(),0,!g.cockpit.root.visible)
    }
    window.show()
  }
  save(){
    if(!staging)try{localStorage.setItem(saveKey,JSON.stringify({...this.prefs,routeLength:LENGTH}))}catch{}
  }
  invalidate(){this.dirty=true}
  clearInput(){this.pacer.reset();this.meter.reset();this.input.clear();this.state.request=0;this.step=0;this.last=0;this.resetStats()}
  resetStats(){
    const f=this.stats??={}
    f.start=f.steady=f.seconds=f.fast=f.lag=0
  }
  restart(distance=0,mode=this.state.mode,job=null){
    this.state.difficulty=this.prefs.difficulty
    if(!staging)saveTank(this.state)
    this.state.reset(distance,mode,job)
    if(mode==='drive'&&!staging)this.state.fuel=readTank()
    this.journey.begin(this.state)
    this.trial.start(this.state)
    this.sectors.result=null
    this.record=false
    this.game.crashes.reset()
    this.hud.peer('')
    this.hud.expire(Infinity)
    this.game.trails.reset()
    this.game.leaves.reset()
    this.game.cockpit.repair?.()
    this.game.truckCockpit?.reset?.()
    this.game.force=true
    this.hud.nextMap=0
    this.audio.bird=3
    this.menu.close()
    this.applyPrefs()
    if(job){
      this.hideHud=this.hud.root.hidden=false
      this.hud.update(this.state,performance.now(),0)
    }
  }
  async select(id){
    if(id===this.state.carId||(this.state.competing||this.state.racing)&&this.state.started)return
    await this.game.changeCar(id,this.prefs.paints[id])
    this.state.select(id)
    this.prefs.car=id
    this.applyDesign()
    this.save()
    this.invalidate()
  }
  applyDesign(){
    const id=this.state.carId
    const tint=finishes[this.state.upgrades.paint]?.[1]??this.prefs.paints[id]
    this.game.car.setPaint(tint)
    this.state.railPaint=paint(tint).toArray()
    this.game.car.setDesign(this.prefs.designs[id])
  }
  setPaint(){
    this.applyDesign()
    this.save()
    this.invalidate()
  }
  quality(){
    const g=this.game,q=this.prefs.quality
    const rate=frameRates[this.prefs.frameLimit]||60
    if(!this.plan||q!==this.plan.profile||rate!==this.plan.rate){
      g.images?.select(q)
      this.plan=resolutionPlan(profiles[q],g.canvas.clientWidth,g.canvas.clientHeight,pixelRatio(profiles[q],g.handheld,devicePixelRatio),rate)
      Object.assign(this.plan,{profile:q,rate})
      this.autoScale=this.plan.initial
      this.cooldown=0
    }
    const {view,scale,mirrorScale,driving}=pixelBudget(q,this.autoScale,this.still,this.prefs.dynamic)
    if(g.view!==view||g.scale!==scale||g.mirrorScale!==mirrorScale||g.adaptive!==driving){
      this.workTimer?.reset()
      g.setFidelity(view,scale,mirrorScale,driving)
    }
  }
  applyPrefs(){
    const p=this.prefs,g=this.game,s=this.state
    const light=s.pair&&this.duo.setup||p
    const style=['journey','afternoon','sunset'][light.sky]
    if(g.rig.style!==style||g.rig.weather!==light.weather)g.force=true
    s.weather=g.rig.weather=light.weather
    climate(s,light.weather,s.d)
    g.rig.style=style
    g.camIndex=p.camera;g.motion=p.motion
    if(s.pair||!p.cinematic||this.reducedMotion.matches)s.incident=null
    g.cockpit.imperial=!!p.imperial
    g.cockpit.hands=p.hands
    this.quality()
    s.assist=p.assist?'sport':'tour'
    s.manual=p.gearbox===1
    if(!s.manual)s.request=0
    if(!s.competing)s.difficulty=p.difficulty
    s.trafficEnabled=p.traffic&&!s.racing&&!s.competing&&!s.pair
    s.updateTraffic(0)
    this.trial.show(s,p.rival)
    this.audio.apply()
    this.hud.radio(this.audio.radio)
    this.hud.updatePrefs(p)
    this.hud.nextMap=0
    this.save()
    this.invalidate()
  }
  async fullscreen(){
    try{
      if(document.fullscreenElement)await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    }catch{this.hud.toast('Fullscreen is unavailable in this browser')}
    this.invalidate()
  }
  async photo(){
    if(this.saving||this.lost||this.menu.page!=='photo')return
    const {state:s,game:g}=this
    const orbit=this.menu.orbit
    const button=this.menu.root.querySelector('[data-action="download"]')
    const label=button?.innerHTML
    const name=sections[Math.min(sections.length-1,s.sector)].name
    const pixels=matchMedia('(pointer:coarse)').matches?2073600:3686400
    this.saving=true
    if(button){button.disabled=true;button.textContent='Exposing…'}
    try{
      g.resize(pixels)
      g.draw(s,s.time,{...orbit},true)
      // One GPU submission per refresh keeps large captures responsive.
      for(let i=1;i<stillSamples(orbit,true);i++){
        await new Promise(resolve=>requestAnimationFrame(resolve))
        if(this.lost||this.menu.page!=='photo'||this.menu.orbit!==orbit||g.force)return
        g.refine(s,i)
      }
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'))
      if(!blob)throw new Error('Empty image')
      const a=document.createElement('a')
      a.href=URL.createObjectURL(blob)
      a.download='Truck Simulator - '+name+' - '+Date.now()+'.png'
      a.click()
      setTimeout(()=>URL.revokeObjectURL(a.href),3000)
    }catch(error){
      console.warn('Photo unavailable',error)
      this.hud.toast('Could not save this photo')
    }finally{
      if(button){button.disabled=false;button.innerHTML=label}
      this.saving=false
      if(!this.lost)g.resize()
      this.invalidate()
    }
  }
  action(name){
    if(!this.ready||this.menu.page)return
    const s=this.state,p=this.prefs
    if(name==='pause'||name==='photo'){
      this.audio.cue('confirm')
      this.menu.show(name)
    }
    if(name==='radio'){
      this.audio.cycleRadio()
      this.hud.radio(this.audio.radio)
    }
    if(name==='sound'){
      p.muted=!p.muted
      this.applyPrefs()
      this.audio.cue('tap')
    }
    if(name==='quality'){
      p.quality=nextQuality(p.quality)
      this.quality()
      this.hud.updatePrefs(p)
      this.save()
      this.invalidate()
    }
    if(name==='hud'){
      this.hideHud=!this.hideHud
      this.hud.root.hidden=this.hideHud
      this.hud.nextMap=0
    }
    if(name==='recover')s.recover()
    if(name==='gearbox'){
      if(s.autopilot)s.toggleCruise()
      p.gearbox=p.gearbox?0:1
      this.applyPrefs()
      this.hud.toast(p.gearbox?'Manual 12-speed engaged':'Automatic transmission',1.6)
    }
    if(name==='upshift'||name==='downshift'){
      const wasAuto=!s.manual
      if(s.paddle(name==='upshift'?1:-1)&&wasAuto){
        p.gearbox=1
        this.hud.updatePrefs(p)
        this.hud.toast('Manual 12-speed engaged',1.6)
      }
    }
    if(name==='ignition'){
      const before=s.engineOn
      const message=s.toggleIgnition()
      if(s.engineOn!==before)this.audio.setIgnition(s.engineOn,true)
      if(message)this.hud.toast(message,1.6)
    }
    if(name==='trailer'){
      const warning=s.toggleTrailer()
      if(warning)this.hud.toast(warning,2.5)
    }
    if(name==='range'){
      const hi=s.toggleRange()
      if(hi!==false)this.hud.toast(hi?'Range splitter · HIGH (7–12)':'Range splitter · LOW (1–6)',1.5)
    }
    if(name==='jake'){
      const on=s.toggleJake()
      this.hud.toast(on?'Engine Brake (Jake) · ON':'Engine Brake (Jake) · OFF',1.4)
    }
    if(name==='retarder'){
      const stage=s.cycleRetarder(1)
      this.hud.toast(stage?'Retarder · Stage '+stage+' / 3':'Retarder · OFF',1.4)
    }
    if(name==='diffLock'){
      const on=s.toggleDiffLock()
      this.hud.toast(on?'Differential Lock · LOCKED':'Differential Lock · OPEN',1.5)
    }
    if(name==='lowBeam'){
      const on=s.toggleLowBeam()
      this.hud.toast(on?'Low beams · ON':'Low beams · AUTO',1.3)
    }
    if(name==='highBeam'){
      const on=s.toggleHighBeam()
      this.hud.toast(on?'High-Beams · ON':'High-Beams · OFF',1.3)
    }
    if(name==='signalLeft')s.toggleSignal(-1)
    if(name==='signalRight')s.toggleSignal(1)
    if(name==='hazards'){
      const on=s.toggleHazards()
      this.hud.toast(on?'Hazard Lights · ON':'Hazard Lights · OFF',1.3)
    }
    if(name==='wipers'){
      const mode=s.cycleWipers()
      this.hud.toast('Wipers · '+wiperLabels[mode],1.3)
    }
    if(name==='horn'){
      this.hornTimerActive=true
      s.setHorn(true)
      clearTimeout(this.hornTimer)
      this.hornTimer=setTimeout(()=>{this.hornTimerActive=false;s.setHorn(false);this.invalidate()},520)
    }
    if(name==='hornOn')s.setHorn(true)
    if(name==='hornOff')s.setHorn(false)
    if(name==='pilot'){
      if(s.competing)this.hud.toast('Autopilot is off during races')
      else if(s.racing)this.hud.toast('Autopilot is off during time trials')
      else s.toggleCruise()
    }
    if(name==='camera'){
      if(s.wrecked&&s.incident){s.incident=null;this.invalidate();return}
      p.camera=(p.camera+1)%5
      this.applyPrefs()
    }
    if(name==='next'){
      p.muted=false
      if(!p.music)p.music=.38
      this.audio.switchTrack((p.track+1)%tracks.length)
      this.applyPrefs()
    }
    if(name==='refuel'||name==='full'&&inZone(s)){
      const warning=togglePump(s)
      if(warning)this.hud.toast(warning)
    }else if(name==='full')this.fullscreen()
    this.invalidate()
  }
  event(type,data){
    const {state:s,hud,game:g}=this
    this.audio.cue(type,data)
    if(type==='fuel')hud.toast(data,3)
    if(type==='blowout')this.input.feedback.blowout()
    if(type==='impact'){
      hud.expire(Infinity)
      if(data.critical)s.incident=captureImpact(s,data,!s.pair&&this.prefs.cinematic&&!this.reducedMotion.matches)
      this.input.feedback.impact(data)
      g.crashes.impact(data)
      g.cockpit.impact?.(data)
      if(data.penalty>0)hud.toast('Impact   +'+data.penalty+' s',1.45)
    }
    if(type==='recover'){
      this.input.feedback.stop()
      g.crashes.reset(s)
      g.trails.reset()
      g.leaves.reset()
      g.cockpit.repair?.()
      g.truckCockpit?.reset?.()
      g.force=true
      hud.toast(data?.tow?'Towed · 25% emergency fuel':data?.penalty?'Car repaired   +'+data.penalty+' s':'Car repaired',1.55)
    }
    if(type==='trailer')hud.toast(data?'Trailer coupled \u00b7 Landing gear raised':'Trailer parked \u00b7 Brakes locked',2)
    if(type==='shiftLimit')hud.toast('Too fast for that gear',1.18)
    if(type==='rangeShift')this.audio.cue('rangeShift',data)
    if(type==='airRelease')this.audio.cue('airRelease',data)
    if(type==='signalClick')this.audio.cue('signalClick',data)
    if(type==='switchClick')this.audio.cue('switchClick',data)
    if(type==='horn')this.audio.cue('horn',data)
    if(type==='pilot'){
      this.audio.cue(data?'confirm':'back')
      hud.toast(data?'Autopilot ON':'Autopilot OFF \u00b7 Manual control',1.6)
    }
    if(type==='split')hud.toast(this.sectors.notice(s,this.trial,this.prefs.rival),3)
    if(type==='finish'){
      if(s.contract){
        settle(s.contract)
        this.menu.show('delivery')
        return
      }
      if(s.pair){this.menu.show('duoFinish');return}
      if(s.racing&&s.valid&&(!this.prefs.best||s.timing<this.prefs.best)){
        this.record=true;this.prefs.best=s.timing;this.save()
      }
      this.journey.finish(s)
      this.sectors.finish(s,this.trial,this.prefs.rival)
      this.trial.finish(s,this.record,!staging)
      this.menu.show('finish')
    }
  }
  measure(now,dt){
    const f=this.stats
    const target=frameRates[this.prefs.frameLimit]||60
    if(!f.start){f.start=now;return}
    // Only normal intervals inform the dynamic resolution budget.
    if(dt>0&&dt<.157){
      f.steady++;f.seconds+=dt
      if(dt*target>1.32)f.lag++
      if(dt*target<1.08)f.fast++
    }
    const elapsed=now-f.start
    if(elapsed<1160)return
    if(this.prefs.dynamic&&now>this.cooldown&&f.seconds>.59){
      const next=nextScale(this.autoScale,this.plan,f,target,this.workTimer.cost())
      if(next!==this.autoScale){
        this.cooldown=now+(next>this.autoScale?3390:1060)
        this.autoScale=next
        this.quality()
      }
    }
    this.resetStats()
  }
  frame(now){
    requestAnimationFrame(this.frame)
    if(document.hidden||this.lost||this.saving||this.portalPaused)return
    const s=this.state,g=this.game
    const seconds=this.last?(now-this.last)*.001:0
    this.last=now
    const input=this.input.read()
    if(!this.menu.page){
      if(input.horn&&!s.horn)s.setHorn(true)
      else if(!input.horn&&s.horn&&!this.hornTimerActive)s.setHorn(false)
    }else if(s.horn)s.setHorn(false)
    if(s.pair)this.duo.tickGate()
    if(g.look.update(input,seconds,!!this.menu.page,this.reducedMotion.matches))this.invalidate()
    const parked=!s.pump&&!s.pair&&!s.time&&!s.started&&!s.autopilot&&s.rain<.01&&
      !s.wiperMode&&!s.wiperPhase&&!s.signalLeft&&!s.signalRight&&!s.hazards&&
      !input.brake&&!input.hand&&!input.throttle&&!input.turn
    const still=!!this.menu.page||parked||this.duo.locked
    if(!this.menu.page&&this.audio.radio.sample(now)){
      this.hud.radio(this.audio.radio)
      if(still&&g.cockpit.root.visible)this.dirty=true
    }
    if(parked&&!this.menu.page&&selectorMoving(s))this.invalidate()
    if(this.still!==still){
      this.still=still
      this.dirty=true
      this.meter.reset()
      this.resetStats()
      this.quality()
    }
    if(!still){
      if(!s.finished&&seconds>0&&seconds<5)this.onPlayTime?.(seconds)
      this.step+=clamp(seconds,0,.1)
      while(this.step>=TICK&&!s.finished){
        const budget=TICK/impactRate(s)
        if(this.step<budget)break
        this.step-=budget
        s.tick(input)
        this.input.feedback.sample(s,TICK)
        if(s.racing)this.trial.tick(s)
        if(s.wrecked&&s.wreckTime>wreckDuration)s.recover()
      }
      this.journey.checkpoint(s)
      if(!staging&&s.mode==='drive'&&this.lastFuel!==Math.floor(s.fuel)){
        this.lastFuel=Math.floor(s.fuel)
        saveTank(s)
      }
      this.input.feedback.flush(now)
      if(s.racing&&!s.finished)this.trial.show(s,this.prefs.rival)
      const active=!!s.pump||!!s.pair||!!s.wiperMode||!!s.wiperPhase||s.wrecked||s.autopilot||Math.abs(s.vel)>.12||s.idle<1.6||(s.racing||s.competing)&&s.started
      if(!active&&!this.dirty&&now-this.lastDraw<65)return
      if(!this.pacer.present(now,frameRates[this.prefs.frameLimit],this.dirty||s.finished))return
      if(active)this.measure(now,(now-this.lastDraw)*.001)
      else if(this.stats.start)this.resetStats()
      this.audio.update(s)
    }else{
      if(!this.menu.page&&this.dirty)this.audio.update(s)
      this.hud.expire(now)
      if(!this.dirty&&!g.wingsPending){
        // With the FPS overlay open, pace real stationary samples too.
        // Otherwise let the GPU sleep once the still image has converged.
        const live=this.prefs.fps&&!this.menu.page&&!this.hud.root.hidden
        if(live&&!this.pacer.present(now,frameRates[this.prefs.frameLimit]))return
        if(live||this.samples<stillSamples(this.menu.page==='photo'?this.menu.orbit:null)){
          // Rotate through the eight jitter positions with bounded history.
          if(live&&this.samples>=24)this.samples=16
          g.refine(s,this.samples++)
          if(live)this.hud.frameRate(this.fps=this.meter.sample(now))
        }
        return
      }
    }
    this.lastDraw=now
    this.dirty=false
    this.samples=1
    const measure=!still&&this.prefs.dynamic&&this.workTimer.begin()
    try{g.draw(s,s.time,this.menu.page?this.menu.orbit:null,still)}
    finally{if(measure)this.workTimer.end()}
    if(!this.menu.page){
      this.fps=this.meter.sample(now)
      // Camera overrides (rear look, impact cutaway) resolve during draw.
      // The cab samples its lever there, even with the instruments switched off.
      const exterior=!g.cockpit.root.visible
      if(!this.hud.root.hidden){
        if(s.pair&&now>=this.hud.nextMap)this.hud.peer(this.duo.status())
        this.hud.update(s,now,this.fps,exterior)
      }else if(exterior)selectorPose(s,true)
    }
  }
}

async function start(){
  const release=showPlates(loader)
  try{const app=new Strada();await app.prepare();return app}finally{release()}
}
export function launch(){return start().catch(fatal)}
