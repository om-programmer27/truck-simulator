export const stations=[
  null,
  {fm:'91.1',name:'DESI HIGHWAY',bpm:98},
  {fm:'98.3',name:'GT ROAD BHANGRA',bpm:126},
  {fm:'104.0',name:'RETRO NIGHTS',bpm:84},
  {fm:'94.2',name:'ALPINE LO-FI',bpm:76}
]

// Sixteenth-note grid. Pitches are semitones from Sa (D4).
// Bhupali uses only Sa, Re, Ga, Pa and Dha across the octaves.
const highway=[
  [0,0,3],[3,2,1],[4,4,4],[8,7,2],[10,9,2],[12,7,4],
  [16,4,3],[19,2,1],[20,0,3],[24,-3,2],[26,0,2],[28,2,3],
  [32,4,2],[34,7,2],[36,9,3],[39,12,5],[44,14,2],[46,12,2],
  [48,9,3],[51,7,2],[53,4,3],[56,2,2],[58,4,2],[60,0,4]
]
const tumbi=[12,0,12,15,12,null,7,10,12,null,19,17,15,12,null,10]
const brass=[[0,4,5],[6,7,2],[9,11,5],[16,9,4],[21,7,3],[26,4,4],
  [32,2,6],[39,4,2],[42,7,5],[48,6,3],[51,4,3],[56,2,6]]
const chords=[[0,4,7,11],[-3,0,4,7],[-7,-3,0,4],[-5,-1,2,5]]
const tau=2*Math.PI

// Short synthesised percussion samples, shared by all the patterns.
function percussion(ac,kind){
  const length=kind==='static'?.13:kind==='hat'?.09:.46
  const buffer=ac.createBuffer(1,Math.ceil(length*ac.sampleRate),ac.sampleRate)
  const data=buffer.getChannelData(0)
  let previous=0
  for(let i=0;i<data.length;i++){
    const t=i/ac.sampleRate,n=Math.random()*2-1,noise=n-previous
    previous=n
    let v
    if(kind==='static')v=noise*(.26+.18*Math.sin(190*t))*(1-t/length)
    else if(kind==='hat')v=noise*.38*Math.exp(-56*t)
    else{
      const low=kind==='bass'
      const phase=tau*((low?67:258)*t+(low?2.2:.81)*(1-Math.exp(-46*t)))
      v=(.68*Math.sin(phase)+.19*Math.sin(phase*2.04))*Math.exp(-(low?10:18)*t)
        +noise*.19*Math.exp(-91*t)
    }
    data[i]=v*Math.min(1,t*900,(length-t)*300)
  }
  return buffer
}

export class TruckRadio{
  index=0
  bars=new Float32Array(6)
  revision=0
  get station(){return stations[this.index]}
  connect(ac,destination){
    this.ac=ac
    this.output=ac.createGain()
    this.output.gain.value=0
    this.meter=ac.createAnalyser()
    this.meter.fftSize=1024
    this.meter.smoothingTimeConstant=.48
    this.bins=new Uint8Array(this.meter.frequencyBinCount)
    this.meter.connect(this.output).connect(destination)
    this.samples={}
    for(const kind of ['bass','tabla','hat','static'])this.samples[kind]=percussion(ac,kind)
    this.reeds=ac.createPeriodicWave(new Float32Array(8),new Float32Array([0,1,.47,.31,.22,.08,.1,.04]))
    this.horn=ac.createPeriodicWave(new Float32Array(5),new Float32Array([0,1,.57,.32,.14]))
  }
  tune(index){
    this.index=index
    this.revision++
    this.bars.fill(0)
    this.stop()
    if(this.ac)this.hit('static',this.ac.currentTime,.36,1,this.meter)
  }
  duckForBrake(){
    if(!this.channel)return
    const level=this.output.gain,t=this.ac.currentTime
    level.cancelScheduledValues(t)
    level.setTargetAtTime(this.volume*.075,t,.008)
    level.setTargetAtTime(this.volume,t+.39,.12)
  }
  sync(volume){
    if(!this.ac)return
    if(volume!==this.volume){
      this.volume=volume
      this.output.gain.cancelScheduledValues(this.ac.currentTime)
      this.output.gain.setTargetAtTime(volume,this.ac.currentTime,.018)
    }
    if(!volume||!this.station){this.stop();return}
    if(this.channel)return
    this.channel=this.ac.createGain()
    this.channel.connect(this.meter)
    this.step=0
    this.next=this.ac.currentTime+.11
    this.schedule()
    this.timer=setInterval(()=>this.schedule(),55)
  }
  stop(){
    clearInterval(this.timer)
    if(!this.channel)return
    const old=this.channel
    old.gain.setTargetAtTime(0,this.ac.currentTime,.009)
    setTimeout(()=>old.disconnect(),70)
    this.channel=null
    this.bars.fill(0)
    this.revision++
  }
  sample(now){
    if(!this.channel||now<this.refresh)return false
    this.refresh=now+90
    this.meter.getByteFrequencyData(this.bins)
    const edges=[45,140,300,560,950,1800,5000]
    for(let i=0;i<6;i++){
      const scale=this.meter.fftSize/this.ac.sampleRate
      let peak=0
      for(let j=Math.round(edges[i]*scale);j<Math.round(edges[i+1]*scale);j++)peak=Math.max(peak,this.bins[j])
      this.bars[i]=Math.max(.08,(peak-70)/185)
    }
    this.revision++
    return true
  }
  hit(kind,time,level,rate=1,dest=this.channel){
    const src=this.ac.createBufferSource(),amp=this.ac.createGain()
    src.buffer=this.samples[kind]
    src.playbackRate.value=rate
    amp.gain.value=level
    src.connect(amp).connect(dest)
    src.start(time)
  }
  note(kind,pitch,time,duration,level){
    const ac=this.ac,osc=ac.createOscillator(),env=ac.createGain()
    const frequency=293.665*2**(pitch/12)
    const pluck=kind==='tumbi',keys=kind==='keys',pad=kind==='pad'
    if(kind==='reed'||kind==='brass')osc.setPeriodicWave(kind==='reed'?this.reeds:this.horn)
    else osc.type=pluck?'sawtooth':pad?'triangle':'sine'
    osc.frequency.setValueAtTime(frequency*(pluck?1.075:kind==='brass'?.977:1),time)
    osc.frequency.exponentialRampToValueAtTime(frequency,time+.035)
    const attack=(pluck||keys)?.005:pad?.16:.047
    env.gain.setValueAtTime(0,time)
    env.gain.linearRampToValueAtTime(level,time+attack)
    env.gain.exponentialRampToValueAtTime(level*(pluck?.006:keys?.12:.76),time+duration)
    env.gain.linearRampToValueAtTime(0,time+duration+(pad?.19:.044))
    osc.connect(env).connect(this.channel)
    osc.start(time)
    osc.stop(time+duration+.2)
  }
  schedule(){
    const dt=15/this.station.bpm,now=this.ac.currentTime
    // Fill ahead on the audio clock. Skip missed beats after a long stall.
    if(this.next<now){
      const missed=Math.ceil((now-this.next)/dt)
      this.step+=missed
      this.next+=missed*dt
    }
    while(this.next<now+.28){
      this.play(this.step++%64,this.next,dt)
      this.next+=dt
    }
  }
  play(i,time,dt){
    const beat=i%16,bar=i>>4,station=this.index
    const t=time+(i%2?dt*(station===4?.24:.085):0)
    if(station===2){
      if([0,3,6,8,11,14].includes(beat))this.hit('bass',t,.62,beat%4?1.19:.87)
      if([2,4,7,10,12,15].includes(beat))this.hit('tabla',t,.36,1.41)
      const p=tumbi[beat]
      if(p!==null)this.note('tumbi',p+(bar===3&&beat>9?5:0),t,dt*1.45,.22)
      return
    }
    if(station===4){
      if([0,7,10].includes(beat))this.hit('bass',t,.45,.86)
      if(beat%8===4)this.hit('tabla',t,.22,.76)
      if(i%2===0)this.hit('hat',t,.13)
      if(!beat||beat===10)for(const p of chords[bar]){
        this.note('keys',p-12,t,dt*(beat?5:9),.108)
        this.note('keys',p+7,t,.21,.024)
      }
      if(beat===0)this.note('keys',chords[bar][0]-24,t,dt*12,.17)
      return
    }
    const soft=station===3
    if([0,6,8,11].includes(beat))this.hit('bass',t,soft?.24:.46,beat===6?1.52:1)
    if([2,4,7,10,12,14,15].includes(beat))this.hit('tabla',t,(soft?.13:.29)*(i%2?.5:1),beat%4?1:.77)
    if(!beat)for(const p of soft?chords[bar]:[0,7])this.note('pad',p-12,t,dt*16,.055)
    for(const [at,p,n] of soft?brass:highway)if(i===at){
      this.note(soft?'brass':'reed',p,t,dt*n*.92,.23)
      if(!soft)this.note('reed',p+.055,t,dt*n*.91,.075)
    }
  }
}
