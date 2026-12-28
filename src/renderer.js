import * as T from 'three'
import {boscoData} from './bosco.js'
import {SurfaceImages} from './surface-images.js'
import {collectLamps} from './lamp-field.js'
import {PhotoLens} from './lens.js'
import {orbitCamera} from './orbit.js'
import {impactView} from './incident.js'
import {BarrierMeshes} from './rail-repair.js'
import {LightRig,makeSky,common,surfaceFiles,fetchMaps,snapShadow} from './light.js'
import {headlightPower} from './truck-systems.js'
import {loadTruckGLTF,poseTrailer,reflectionWheels,wheelDetail} from './truck-model.js'
import {mirrorTrailer} from './wing-mirrors.js'
import {createTruckCockpit} from './truck-cockpit.js'
import {habitatData,Nature} from './nature.js'
import {loadCrinale} from './crinale.js'
import {ondaData} from './onda.js'
import {Riva} from './riva.js'
import {readRiva} from './riva-records.js'
import {profiles,mobile,pixelRatio,pixelBudget,screenScale,effectPlan,reflectionSchedule} from './fidelity.js'
import {reflectionBand} from './reflection-band.js'
import {signage} from './signage.js'
import {surfaceMaterials} from './surface.js'
import {Landscape} from './landscape.js'
import {corridor} from './road.js'
import {PalmView} from './palm-view.js'
import {RoadBands} from './road-bands.js'
import {vehicleData,Motor,lineup} from './motor.js'
import {ContactTrails} from './contact-trails.js'
import {Leaves} from './leaves.js'
import {Rainfall} from './weather.js'
import {CrashFX} from './crash-fx.js'
import {loadVillages} from './villages.js'
import {SunCache} from './sun-cache.js'
import {Optics} from './optics.js'
import {outputExtent} from './reconstruct.js'
import {loadTunnels} from './tunnels.js'
import {Rival} from './rival.js'
import {loadForte} from './forte.js'
import {loadPorto} from './porto.js'
import {buildRoadFleet} from './road-fleet.js'
import {fleetKey,fetchFleet} from './fleet.js'
import {loadCascata} from './cascata.js'
import {loadObservatory} from './osservatorio.js'
import {loadTiming} from './cronometro.js'
import {loadSprigs} from './sprigs.js'
import {loadIvy} from './ivy.js'
import {falesiaData} from './falesia.js'
import {pietraData} from './pietra.js'
import {argineData} from './argine.js'
import {SoilView} from './soil-view.js'
import {loadSottobosco} from './sottobosco.js'
import {loadWings} from './wings.js'
import {setCoat} from './patina.js'
import {Glance} from './glance.js'
import {ChaseRig} from './chase.js'
import {loadStella} from './stella.js'
import {loadingBay} from './loading-bay.js'
import {fuelMarkers} from './stations.js'
import {stationGap,onApron,pavementPoint,pavementGrade,pavementBank} from './route.js'
import {bay} from './freight.js'
import {loadFunivia} from './funivia.js'
import {loadBridges} from './bridges.js'
import {loadBasin} from './basin.js'
import {CHUNK,roadPoint,heading,grade,bank,clamp,smooth,blend,tunnels,tunnelShade,mix} from './route.js'

const yieldTask=()=>new Promise(resolve=>setTimeout(resolve,0))
const V=T.Vector3
const paintFaces=[2,4,0,5,2,1,4,3]
const noTraffic=[]
function inTrafficRange(t,d,back,orbit){
  return t.active&&Math.abs(t.d-d)<(mobile?250:278)&&(t.d>d-back||orbit)
}
const defaultViews=[
  null, // The articulated chase boom follows the road behind the trailer.
  {z:21.2,y:8.48,tilt:.319,fov:51},
  {z:-3.89,y:2.38,tilt:.074,fov:65},
  {z:-3.98,y:1.05,tilt:.03,fov:66},
  {z:-2.167,y:2.695,tilt:.17,fov:70}
]
function target(width,height,depth=false,mips=false,samples=0){
  return new T.WebGLRenderTarget(width,height,{
    generateMipmaps:mips,
    minFilter:mips?T.LinearMipmapLinearFilter:T.LinearFilter,
    depthBuffer:true,
    depthTexture:depth?new T.DepthTexture(width,height,T.UnsignedIntType):null,
    samples
  })
}
function gridDetail(geometry,coarse){
  const full=geometry.userData.full
  geometry.setDrawRange(coarse?full:0,coarse?geometry.index.count-full:full)
}
function release(g){
  g.removeFromParent()
  g.traverse(o=>{if(o.userData.own)o.geometry.dispose();if(o.isInstancedMesh)o.dispose()})
}
export class Renderer {
  constructor(canvas,report){
    this.canvas=canvas
    this.report=report
    this.r=new T.WebGLRenderer({canvas,antialias:false,powerPreference:'high-performance',alpha:false,stencil:false})
    this.r.toneMapping=T.ACESFilmicToneMapping
    this.handheld=mobile
    this.r.shadowMap.autoUpdate=false
    this.r.info.autoReset=false
    this.r.setClearColor(0x89949e)
    this.scene=new T.Scene()
    this.fuelMarkers=fuelMarkers()
    this.scene.add(this.fuelMarkers)
    // Transform dynamic objects once, then reuse the results for every
    // shadow, paint, glass and asphalt pass in the same frame.
    this.scene.matrixWorldAutoUpdate=false
    this.camera=new T.PerspectiveCamera(51,1.77,.222,6600)
    this.camera.layers.enable(1)
    this.camera.layers.enable(2)
    this.camera.layers.enable(3)
    this.camera.layers.enable(4)
    this.camera.layers.enable(5)
    this.camera.layers.enable(6)
    this.camera.layers.enable(7)
    this.camera.layers.enable(9) // Opaque foreground depth, main camera only
    this.stage=new T.Group()
    this.scene.add(this.stage)
    this.chunks=new Map()
    this.roadGroups=[]
    this.bands=new RoadBands(this.stage)
    this.barriers=new BarrierMeshes()
    this.scale=1
    this.adaptive=false
    this.mirrorScale=.712
    this.frame=0
    this.roadFrame=this.paintFrame=-5
    this.probeMark=-Infinity
    this.nextFace=0
    this.lightMark=-Infinity
    this.camIndex=0
    this.look=new Glance()
    this.chase=new ChaseRig()
    this.view=profiles[0]
    this.data={}
    this.garage=new Map()
    this.partners=new Map()
    this.position=0
    this.lens=new PhotoLens()
    this.reflectionNormal=new V()
    this.passDirection=new V()
    this.passPoint=new V()
    this.passLateral=new V()
  }
  async prepare(index=0,redraw){
    this.view=profiles[index]
    const images=this.images=new SurfaceImages(this.handheld,index,this.r.capabilities.maxTextureSize,redraw)
    this.landscape=new Landscape()
    this.landscape.configure(this.view)
    this.landscape.warm(0)
    const files=[...surfaceFiles,'botany.webp']
    // Materials share these uniform objects even if the model finishes
    // before its texture. Start all independent requests in the same turn.
    const maps=Object.fromEntries([...files,'bosco','onda','signs'].map(f=>[f.split('.')[0],{value:null}]))
    this.preloadMaps=Object.keys(maps)
    let count=0
    const notify=()=>this.report?.(.7*++count/(files.length+20))
    const truck=loadTruckGLTF()
    const textures=fetchMaps(files,notify,images,maps)
    const habitatTask=habitatData()
    this.rig=new LightRig(maps)
    this.u=this.rig.u
    this.soil=new SoilView(this.u)
    this.sky=makeSky(this.u)
    this.scene.add(this.sky)
    this.trails=new ContactTrails(this.scene,this.u)
    this.leaves=new Leaves(this.scene,this.u)
    this.precipitation=new Rainfall(this.scene,this.u)
    this.crashes=new CrashFX(this.scene,this.u)
    this.u.crashLight={value:this.crashes.heat}
    this.materials=surfaceMaterials(this.u)
    this.setupPost()
    // Queue the long film, atmosphere and pavement links during asset I/O.
    // warmDevice will query these same programs after the rig is assembled.
    if(this.r.extensions.has('KHR_parallel_shader_compile')){
      const [resolve,isolate,scatter,film,air]=this.optics.passes
      this.r.compile(film,this.camera,this.scene)
      const group=new T.Group()
      group.children=[resolve,isolate,scatter,air,this.sky]
      for(const name of ['road','hill','hard','sign']){
        group.children.push(new T.Mesh(this.sky.geometry,this.materials[name]))
      }
      this.r.setRenderTarget(this.mainTarget)
      try{this.r.compile(group,this.camera,this.scene)}
      finally{this.r.setRenderTarget(null)}
    }
    const [data,habitat,lite,loam,windTable,
      villages,basin,tunnels,funivia,wings,ivy,sprigs,cascade,
      timing,understory,relief,strata,bankBeds,crinale,coast]=await Promise.all([
      truck,habitatTask,fetchFleet(vehicleData),boscoData(),ondaData(),
      loadVillages(this.u,this.r,images),loadBasin(this.u),
      loadTunnels(this.u,images),loadFunivia(this.u),
      loadWings(this.u),loadIvy(this.u),
      habitatTask.then(h=>loadSprigs(this.u,h)),loadCascata(this.u),
      loadTiming(this.u),loadSottobosco(this.u),falesiaData(),pietraData(),argineData(),
      loadCrinale(this.u),readRiva(),textures
    ].map(async pending=>{
      const result=await pending
      if(pending!==textures)notify()
      return result
    }))
    maps.bosco.value=loam
    maps.onda.value=windTable
    await yieldTask()
    maps.signs.value=signage()
    this.trafficData=[...lite.slice(0,3),...buildRoadFleet(lite)]
    this.rival=new Rival(this.scene,lite)
    this.trafficPool=new Map()
    this.localCars=[]
    this.standby=this.trafficData.map(()=>[])
    this.trafficLookup=t=>this.trafficPool.get(t)
    this.report?.(.74)
    await yieldTask()
    this.crinale=crinale
    this.scene.add(crinale.root)
    this.wings=wings
    this.understory=understory
    this.ivy=ivy
    this.sprigs=sprigs
    this.cascade=cascade
    this.timing=timing
    this.scene.add(timing.root)
    basin.root.add(wings.root)
    this.funivia=funivia
    this.villages=villages
    this.tunnels=tunnels
    this.basin=basin
    this.report?.(.76)
    await yieldTask()
    this.cockpit=this.truckCockpit=createTruckCockpit(this.u,data.wipers)
    this.wingTrailer=mirrorTrailer(this.u)
    this.scene.add(this.wingTrailer)
    this.scene.add(villages.root,basin.root,this.cockpit.root,tunnels.root,funivia.root)
    this.bay=loadingBay(this.materials)
    this.scene.add(this.bay.mesh)
    this.report?.(.79)
    await yieldTask()
    this.nature=new Nature(habitat,this.u,this.landscape,relief,strata,bankBeds)
    this.nature.spawn=true
    this.nature.view=this.view
    this.nature.density=this.view.density
    this.u.sight.value=this.view.sight
    this.report?.(.82)
    await yieldTask()
    this.riva=new Riva(habitat,this.u,coast)
    this.scene.add(this.riva.root,this.nature.root,ivy.root,sprigs.root,cascade.root,understory.root)
    const span=this.handheld?34:50
    this.shadowCamera=new T.OrthographicCamera(-span,span,span,-span,1,238)
    this.sunCache=new SunCache()
    this.shadowDepth=new T.MeshDepthMaterial({side:T.DoubleSide})
    this.shadowDepth.colorWrite=false
    this.mirrorTex=target(720,405,false,true)
    this.mirrorCamera=new T.PerspectiveCamera()
    this.mirrorCamera.layers.enable(3)
    this.mirrorCamera.layers.enable(4)
    this.mirrorCamera.layers.enable(5)
    this.mirrorCamera.layers.enable(8)
    // The hill silhouettes baked into the sky are sufficient in shallow puddles.
    this.u.mirrorMap.value=this.mirrorTex.texture
    this.cubeTarget=new T.WebGLCubeRenderTarget(256,{generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter})
    this.cubeCam=new T.CubeCamera(.11,1300,this.cubeTarget)
    this.u.probe.value=this.cubeTarget.texture
    this.cubeCam.layers.enable(1)
    this.cubeCam.layers.enable(3)
    this.data=lineup.map(({name},id)=>({...data,id,variant:id,label:name}))
    await this.changeCar(0)
    const {scale,mirrorScale}=pixelBudget(index,1,true)
    this.setFidelity(this.view,scale,mirrorScale)
    this.report?.(.85)
    // Assemble one terrain packet at a time. On browsers without a
    // worker, even the fallback scatter jobs return control between tiles.
    const {rear,road}=this.view
    const first=-3,last=this.spawnEnd=Math.ceil((this.nature.forestRange(0,false)+14)/CHUNK)
    const total=rear+road+1+last-first+2
    let done=0
    const step=async()=>{
      this.report?.(.85+.15*++done/total)
      await yieldTask()
    }
    for(let k=first;k<=last;k++){
      this.landscape.get('grove',k)
      await step()
    }
    this.soil.update(this.landscape,0)
    await step()
    for(let k=-rear;k<=road;k++){
      this.addRoad(k)
      await step()
    }
    this.stream(0,true)
  }
  async extendSpawn(redraw){
    await yieldTask()
    this.palms??=new PalmView(this.stage,this.materials.hard)
    const view=this.view
    for(let k=this.spawnEnd+1;k<=Math.ceil((view.forest+14)/CHUNK);k++){
      if(this.index!==0||this.view!==view)break
      this.nature.silhouettes(this.landscape.get('grove',k))
      await yieldTask()
    }
    this.nature.spawn=false
    this.nature.last=-Infinity
    redraw()
    // The first bridge is at 1,832 m. Keep remote buildings and their
    // atlases off the startup path, then install them in survey order.
    const {u,images,scene,basin}=this
    const distant=[
      ['bridges',loadBridges,scene],['forte',loadForte,basin.root],
      ['observatory',loadObservatory,scene],['porto',loadPorto,basin.root],
      ['stella',loadStella,scene]
    ]
    for(const [name,load,parent] of distant){
      await yieldTask()
      try{
        const object=await load(u,images)
        this[name]=object
        parent.add(object.root)
        if(name==='bridges')basin.crossings=object.root
        if(this.index>0)redraw()
      }catch(error){console.warn('Could not load '+name,error)}
    }
  }
  async changeCar(id,tint=lineup[id].tint){
    this.crashes?.reset()
    this.cockpit.reset()
    this.car?.trailer?.removeFromParent()
    this.car?.removeFromParent()
    let car=this.garage.get(id)
    if(!car){
      car=new Motor(this.data[id],this.u,common,tint)
      // The road mirror sees the truck itself, including all four axles.
      car.traverse(o=>{o.layers.set(2);o.layers.enable(8)})
      reflectionWheels(car)
      car.renderOrder=-40
      this.garage.set(id,car)
    }
    this.car=car
    car.setPaint(tint)
    this.scene.add(car)
    this.trails.reset()
    this.force=true
  }
  setFidelity(view,scale,mirrorScale,adaptive=false){
    if(view!==this.view){
      this.view=view
      this.nature.view=view
      this.nature.density=view.density
      this.u.sight.value=view.sight
      this.landscape.configure(view)
      this.index=undefined
      this.force=true
    }
    if(!adaptive&&this.adaptive&&this.sunCache.resolution!==view.shadow)this.force=true
    this.adaptive=adaptive
    const {paint:size,atlas}=effectPlan(view,scale,adaptive)
    this.sunCache.resolution=atlas
    if(this.cubeTarget.width!==size){
      this.cubeTarget.setSize(size,size)
      this.probeMark=-Infinity
    }
    this.scale=scale
    this.mirrorScale=mirrorScale
    this.resize()
  }
  resize(exportPixels=0){
    this.width=Math.max(2,this.canvas.clientWidth);this.height=Math.max(2,this.canvas.clientHeight)
    const ratio=this.width/this.height
    const dpr=pixelRatio(this.view,this.handheld,window.devicePixelRatio)
    if(this.r.getPixelRatio()!==dpr)this.r.setPixelRatio(dpr)
    const factor=exportPixels?Math.min(4096/Math.max(this.width,this.height),Math.sqrt(exportPixels/(this.width*this.height))):
      Math.min(this.handheld?dpr:1.25,screenScale(this.width,this.height,dpr,this.scale,this.view.pixels))
    const w=Math.max(2,Math.round(this.width*factor)),h=Math.max(2,Math.round(this.height*factor))
    this.camera.aspect=ratio
    this.camera.updateProjectionMatrix()
    const reconstruct=this.reconstruct!==false&&this.adaptive&&this.view!==profiles[1]&&!exportPixels
    const [outW,outH]=outputExtent(w,h,this.width,this.height,dpr,reconstruct,this.view===profiles[2]?1.25:1.53)
    // setSize takes logical dimensions. Offscreen targets and photo exports
    // are already in physical pixels, so apply DPR only once.
    if(this.canvas.width!==outW||this.canvas.height!==outH)this.r.setSize(outW/dpr,outH/dpr,false)
    this.mainTarget.setSize(w,h)
    const {wingWidth,wingHeight}=this.view
    for(const {target} of this.cockpit.wings){
      if(target.width!==wingWidth||target.height!==wingHeight)this.wingMask=0
      target.setSize(wingWidth,wingHeight)
    }
    const {detail:density}=effectPlan(this.view,this.scale,this.adaptive,exportPixels)
    this.optics.resize(w,h,density,outW,outH)
    // Resolve subpixel rails and wires while stopped. During a drive the
    // temporal resolve and the dynamic resolution budget share this work.
    this.u.planarRoad.value=this.mirrorScale>0
    if(this.u.planarRoad.value){
      const ms=exportPixels?Math.max(.748,this.mirrorScale):this.mirrorScale
      // Keep the wet-road reflection at its previous mobile pixel budget.
      const lowCost=this.handheld&&!exportPixels
      const mw=lowCost?Math.min(w,this.width):w,mh=lowCost?Math.min(h,this.height):h
      this.mirrorTex.setSize(Math.max(144,Math.round(ms*mw)),Math.max(108,Math.round(ms*mh)))
    }else this.mirrorTex.setSize(1,1)
    // A resolution change needs a fresh road mirror. It leaves the actual
    // positions of the sun, probe and vehicle unchanged. Preserve those
    // maps rather than rebuilding the entire cube on the first throttle.
    this.mirrorMark=-Infinity
    this.optics.valid=false
  }
  addRoad(i){
    const g=corridor(i*CHUNK,this.materials,this.landscape.get('road',i))
    this.chunks.set(i,g)
    this.stage.add(g)
    g.updateMatrixWorld(true)
    g.traverse(node=>{node.matrixAutoUpdate=false;node.matrixWorldAutoUpdate=false})
  }
  stream(d,jump=false){
    const c=Math.floor(d/CHUNK)
    if(this.index===c&&!jump)return
    this.index=c
    this.landscape.warm(c)
    const {road,rear}=this.view
    for(const [k,g] of this.chunks)if(k<c-rear||k>c+road){
      this.chunks.delete(k);release(g)
    }
    for(let i=c-rear;i<=c+road;i++)if(!this.chunks.has(i))this.addRoad(i)
    this.bands.sync(this.chunks,c,road)
    this.roadGroups.length=0
    for(const group of this.chunks.values())this.roadGroups.push(group)
  }
  visible(d,back,ahead,compact=false){
    this.palms?.select(d,back,this.handheld?Math.min(ahead,250):ahead,compact)
    for(let i=0;i<this.roadGroups.length;i++){
      const g=this.roadGroups[i]
      const offset=g.userData.start-d
      g.visible=offset<ahead&&offset+CHUNK> -back
      const {panel,farCount,works,worksCount,bankDepth,hill,stream}=g.userData
      if(g.visible&&hill)gridDetail(hill,compact)
      if(g.visible&&stream)gridDetail(stream,compact||Math.abs(offset)>208)
      if(bankDepth)bankDepth.visible=g.visible&&offset>=-223&&offset<203
      const far=compact||offset>71*this.view.verge||offset< -153*this.view.verge
      if(g.visible&&panel)panel.drawRange.count=far?farCount:Infinity
      if(g.visible&&works){
        const {contour,worksFull}=g.userData
        const distant=contour&&(compact||this.adaptive&&this.longRails!==false&&Math.abs(offset)>230&&
          works.boundingSphere.distanceToPoint(this.camera.position)>Math.max(156,this.mainTarget.height*.225))
        const {beams,sheetCount}=g.userData
        const instanced=beams&&!distant&&!this.scene.overrideMaterial&&!this.barriers.active.has(g)
        if(beams)for(const beam of beams)beam.visible=!!instanced
        const skip=instanced?sheetCount:0
        works.drawRange.start=distant?worksFull:skip
        works.drawRange.count=distant?contour:(far?worksCount:worksFull)-skip
      }
    }
  }
  setupPost(){
    this.mainTarget=target(1,1,true)
    this.optics=new Optics(this.mainTarget,this.u)
    this.motion=true
  }
  updateCar(s,shutter=false){
    const {d,l,vel}=s
    const a=heading(d)+(s.yaw||0)
    pavementPoint(d,l,.009,this.car.position)
    this.car.rotation.set(Math.atan(pavementGrade(d,l)),-a,Math.atan(pavementBank(d,l)),'YXZ')
    const brake=s.brakeLight??s.brake??0
    const light=headlightPower(s,this.u.dusk.value,this.u.rainCloud.value)
    s.lowBeam=light>0&&!s.highBeam
    this.car.pose(s.rearWheel??s.wheel??0,s.steer||0,s.pitch||0,s.roll||0,s.heave||0,brake,light,s.reverseLight,s.frontWheel,s.ride,shutter?s:null)
    poseTrailer(this.car,s,this.scene)
    this.car.updateTruckLights?.(s)
    setCoat(this.car.params,s)
    this.car.updateAero?.(s)
    this.car.updateMatrixWorld()
    const u=this.u
    u.playerPos.value.copy(this.car.position);u.playerDir.value.set(Math.sin(a),0,-Math.cos(a))
    const pivot=this.car.trailer.matrixWorld.elements
    u.trailerFrame.value.set(pivot[12],pivot[14],pivot[8],pivot[10])
    u.brakePower.value=brake;u.lampsOn.value=light
  }
  // A second driver has the same bodywork and deformation mesh as the
  // local car. Both can select the same model: their paint, wheel frames,
  // glass and damage must still be independent. Reuse prepared geometry.
  partner(t){
    const id=t.id
    if(!this.data[id])return null
    if(!this.partners.has(id)){
      const own={...this.u,playerPos:{value:new V()},playerDir:{value:new V(0,0,-1)},odometer:{value:t.d}}
      const car=new Motor(this.data[id],own,common,t.tint,this.data[0])
      car.params.surfaceTag.value=.78
      this.partners.set(id,car)
    }
    return this.partners.get(id)
  }
  updateTraffic(s,orbit,shutter=false){
    const cars=this.trafficPool,lights=this.u.cars.value,axes=this.u.axes.value
    const list=s.nearby??noTraffic
    // Manual beam switches affect only the player.
    const trafficLight=Math.max(this.u.dusk.value*.82,this.u.rainCloud.value)
    const back=this.look.enabled||this.incident?278:this.camIndex===4?146:26
    for(const t of cars.keys())if(!inTrafficRange(t,s.d,back,orbit)||!list.includes(t)){
      const car=cars.get(t)
      if(car.data.lite)this.standby[car.data.variant??t.id].push(car)
      car.removeFromParent()
      cars.delete(t)
    }
    let count=0
    for(const t of list){
      if(!inTrafficRange(t,s.d,back,orbit))continue
      let car=cars.get(t)
      const partner=t.remote?this.partner(t):null
      if(partner&&car?.data.lite&&!car.panelDamage){
        car.removeFromParent()
        this.standby[t.id].push(car)
        car=null
      }
      if(!car){
        const index=fleetKey(t)
        car=partner||this.standby[index].pop()||new Motor(this.trafficData[index],this.u,common,t.tint)
        car.setPaint(t.tint)
        car.traverse(o=>o.layers.set(5))
        this.scene.add(car)
        cars.set(t,car)
      }
      const a=heading(t.d)+(t.sign<0?Math.PI:0)+t.yaw
      roadPoint(t.d,t.l,-.00117*t.l*t.l+.009,car.position)
      car.rotation.set(Math.atan(grade(t.d))*t.sign,-a,Math.atan(bank(t.d))*t.sign,'YXZ')
      if(!car.data.lite){
        car.params.playerPos.value.copy(car.position)
        car.params.playerDir.value.set(Math.sin(a),0,-Math.cos(a))
        car.params.odometer.value=t.d
        setCoat(car.params,s)
        car.updateAero?.({time:t.time,vel:t.speed,brake:t.brake,ride:t.visualRide})
      }
      car.poseTraffic(t,Math.max(trafficLight,tunnelShade(t.d)),shutter)
      car.updateMatrixWorld()
      if(count<lights.length){
        this.localCars[count]=car
        lights[count].set(car.position.x,car.position.y,car.position.z,car.params.brake.value)
        axes[count].set(Math.sin(a),0,-Math.cos(a))
        count++
      }
    }
    this.localCars.length=count
    while(count<lights.length)lights[count++].set(1e4,0,1e4,0)
  }
  positionCamera(s,orbit){
    const {d,l,vel}=s
    const cam=this.camera,aspect=cam.aspect
    const glance=this.look.enabled&&!orbit
    const cutaway=!orbit&&!glance&&impactView(s)
    this.incident=!!cutaway
    if(cutaway)orbit=cutaway
    const seated=orbit?.seat?orbit:null
    const driving=!!seated||this.camIndex===4&&!orbit&&!this.look.rear
    cam.near=driving?.077:.222
    const dock=s.contract?smooth(bay.crawl,bay.crawl+30,d):0
    if(this.chase&&(orbit||this.camIndex!==0))this.chase.time=-Infinity
    if(cam.view?.enabled)cam.clearViewOffset()
    if(orbit&&!seated){
      orbitCamera(cam,s,this.car.position,orbit)
    }else if(this.camIndex===0&&!seated){
      this.chase.position(cam,s,this.car.position,dock,glance?this.look:null)
    }else if(glance&&!driving){
      this.look.position(cam,s,this.car.position,this.camIndex)
    }else{
      const g=grade(d),a=heading(d)
      const speed=smooth(2,70,Math.abs(vel))
      const relAspect=clamp(1.57/aspect,1,2.4)
      const v=defaultViews[seated?4:this.camIndex]
      const look=!!seated||this.camIndex>=2
      const lead=heading(d+12+speed*8)-a
      const rot=a+(s.camYaw??s.yaw??0)*(look?.87:.42)
      const z=v.z+(look?0:(relAspect-1)*1.13+speed*.28)
      const tunnel=look?0:blend(d-z,tunnels,24)
      const y=mix(v.y+(!look?(relAspect-1)*.52:0),4.55,tunnel)
      const pullOff=smooth(36,16,stationGap(d-12))*smooth(3,6,l)
      const offset=look?0:-2.55*(1-tunnel)-pullOff*4
      const da=rot+(look?.04:.196)*lead
      cam.position.copy(this.car.position)
      cam.position.x+=Math.cos(rot)*offset-Math.sin(rot)*z
      cam.position.z+=Math.sin(rot)*offset+Math.cos(rot)*z
      cam.position.y+=y-g*z+(s.shake||0)
      cam.fov=v.fov+(relAspect-1)*(look?8:14)+speed*6
      cam.rotation.set(Math.atan(g)-mix(v.tilt,.216,tunnel)+(s.pitch||0)*.32,-da+Math.atan(offset/(z-2)),(s.camRoll||0)+bank(d)*.48,'YXZ')
      if(dock&&!look){
        // Lift chase views smoothly so the driver can see both rear corners.
        cam.position.y+=dock*8
        cam.rotation.x-=dock*.43
      }
    }
    cam.updateProjectionMatrix();cam.updateMatrixWorld()
    this.u.eyePos.value.copy(cam.position)
    // The exported cab is closed and tinted. In driver view substitute the
    // clear, rain-responsive cabin and keep the exterior out of the near plane.
    this.car.visible=!driving&&(!!orbit||glance||this.camIndex<2)
    this.cockpit.root.visible=driving
    if(driving)this.cockpit.update(s,cam,this.car,seated,glance?this.look.angle:0)
  }
  shadow(plan){
    const u=this.u,c=this.shadowCamera
    this.shadowTex=plan.target
    if(plan.first){
      const center=roadPoint(plan.anchor+8,0,3.8,this.passPoint)
      const dir=this.passDirection.copy(u.sun.value)
      dir.y=mix(.537,.354,u.dusk.value)
      c.position.copy(center).addScaledVector(dir,116)
      c.lookAt(center);c.updateMatrixWorld()
      snapShadow(c,this.shadowTex.width,this.shadowTex.height)
      plan.vp.multiplyMatrices(c.projectionMatrix,c.matrixWorldInverse)
    }
    const old=this.scene.overrideMaterial,now=u.clock.value
    this.scene.overrideMaterial=this.shadowDepth
    this.sky.visible=false
    u.clock.value=plan.phase
    this.r.setRenderTarget(this.shadowTex)
    this.visible(plan.anchor,77,162)
    c.layers.set(0)
    this.r.render(this.scene,c)
    c.layers.set(3)
    this.nature.selectPass(3)
    this.scene.overrideMaterial=this.nature.depth
    this.r.autoClear=false
    this.r.render(this.scene,c)
    this.r.autoClear=true
    u.clock.value=now
    this.scene.overrideMaterial=old
    this.sky.visible=true
    if(plan.complete(u))this.lightMark=plan.anchor
  }
  reflections(d){
    this.u.passId.value=2
    this.visible(d,106,144,true)
    const cube=this.cubeCam
    cube.position.copy(this.car.position);cube.position.y+=1.224
    this.nature.selectPass(2)
    if(this.force||Math.abs(this.probeMark-d)>10){
      cube.update(this.r,this.scene)
      this.nextFace=0
    }else{
      const k=paintFaces[this.nextFace]
      cube.updateMatrixWorld()
      this.r.setRenderTarget(this.cubeTarget,k)
      this.r.render(this.scene,cube.children[k])
      this.nextFace=(this.nextFace+1)%8
    }
    this.probeMark=d
    this.u.passId.value=0
  }
  mirror(d,l=0){
    const u=this.u,cam=this.camera,c=this.mirrorCamera
    const dir=this.passDirection.set(Math.sin(heading(d)),0,-Math.cos(heading(d)))
    const lateral=this.passLateral.set(-dir.z,0,dir.x)
    const apron=onApron(d,l)
    const normal=this.reflectionNormal.set(0,1,0).addScaledVector(dir,-pavementGrade(d,l)).addScaledVector(lateral,-pavementBank(d,l)).normalize()
    const plane=pavementPoint(d,apron?l:0,0,this.passPoint)
    const h=cam.position.dot(normal)-plane.dot(normal)
    c.position.copy(cam.position).addScaledVector(normal,-2*h)
    c.up.set(0,1,0).applyQuaternion(cam.quaternion).reflect(normal)
    c.lookAt(cam.getWorldDirection(dir).reflect(normal).add(c.position))
    c.fov=cam.fov+4;c.aspect=cam.aspect;c.near=cam.near;c.far=cam.far
    c.view=cam.view
    c.updateProjectionMatrix();c.updateMatrixWorld()
    u.mirrorVP.value.multiplyMatrices(c.projectionMatrix,c.matrixWorldInverse)
    u.passId.value=1
    this.visible(d,this.look.enabled||this.incident?267:this.cockpit.root.visible?155:79,267,this.adaptive)
    this.nature.selectPass(1)
    const target=this.mirrorTex
    const rows=!apron&&this.adaptive&&this.reflectionCrop!==false&&!this.look.enabled&&!this.incident?
      reflectionBand(this.chunks,u.mirrorVP.value,target.height):target.height
    target.scissor.set(0,0,target.width,rows)
    target.scissorTest=rows!==target.height
    this.r.setRenderTarget(target)
    this.r.render(this.scene,c)
    u.passId.value=0
  }
  drawWings(d,around){
    const {r,u,cockpit,wingTrailer}=this
    const sight=u.sight.value,shade=u.shadePixel.value
    // Reuse the published SunCache. Neither wing requests shadow work,
    // a paint probe update, wet-road recursion or a post-processing chain.
    if(this.handheld)u.shadePixel.value=0
    u.passId.value=4
    u.sight.value=134
    try{
      wingTrailer.matrixWorld.copy(this.car.trailer.matrixWorld)
      this.visible(d,140,6,true)
      this.bridges?.update(d,this.view,around,true)
      this.tunnels.update(d,this.view,around,true)
      this.nature.selectPass(4)
      const side=(this.frame>>(this.handheld?1:0))&1
      const wing=cockpit.wings[side]
      this.wingMask|=1<<side
      wing.follow(cockpit.root)
      u.eyePos.value.copy(wing.camera.position)
      r.setRenderTarget(wing.target)
      r.render(this.scene,wing.camera)
    }finally{
      u.shadePixel.value=shade
      u.sight.value=sight
      this.bridges?.update(d,this.view,around)
      this.tunnels.update(d,this.view,around)
      u.eyePos.value.copy(this.camera.position)
      u.passId.value=0
    }
  }
  // Reuse the same simulation instant, shadow map, mirrors and world
  // transforms for subsequent samples at rest or in Photo.
  refine(s,sample){
    this.r.info.reset()
    this.lens.sample(this.camera,sample)
    this.u.eyePos.value.copy(this.camera.position)
    this.optics.expose(this.camera,this.car,s.time,false,true,false,sample,this.lens)
    this.r.setRenderTarget(this.mainTarget)
    this.r.render(this.scene,this.camera)
    this.optics.finish(this.r)
  }
  draw(s,time,orbit,still=false){
    this.r.info.reset()
    const d=s.d
    this.stream(d)
    this.barriers.apply(s.rails,this.chunks,this.index)
    this.rig.update(d,time)
    this.u.timedRun.value=Number(!!(s.racing||s.competing))
    this.forte?.update(d,time)
    this.cascade.update(d,this.nature.density)
    this.observatory?.update(d,time)
    this.timing.update(s)
    this.porto?.update(d,time)
    this.wings.update(d,time)
    this.villages.update(d)
    this.funivia.update(d,time)
    this.stella?.update(d,time)
    this.bay.update(s)
    this.fuelMarkers.visible=stationGap(d)<340
    const shutter=this.motion&&!still&&!orbit
    this.updateCar(s,shutter)
    const wasInCab=this.cockpit.root.visible
    this.positionCamera(s,orbit)
    this.lens.set(this.camera,this.car,orbit,this.cockpit)
    this.updateTraffic(s,orbit,shutter)
    this.rival.update(s,orbit,this.look.rear)
    this.precipitation.update(s,this.camera,this.mainTarget.height)
    this.leaves.update(s,this.camera.position)
    this.trails.update(s,this.car,this.trafficPool)
    collectLamps(this.u.lampOutput.value,this.car,this.localCars)
    this.scene.updateMatrixWorld()
    const around=!!orbit||this.look.enabled||this.incident
    const economy=this.handheld||this.view===profiles[1]||this.view===profiles[2]
    wheelDetail(this.camera,economy&&!around&&this.camIndex<2)
    this.crinale.update(d,this.view,around)
    this.bridges?.update(d,this.view,around)
    this.tunnels.update(d,this.view,around)
    this.nature.populate(d,this.force,around,this.cockpit.root.visible,this.camera)
    this.soil.update(this.landscape,d)
    this.ivy.update(this.nature,d,around)
    this.sprigs.update(this.nature,around,this.force)
    this.understory.update(this.nature,around,this.force,this.camera)
    this.riva.update(this.nature,around,this.force,this.camera)
    // SunCache renders a custom depth atlas. Throttle actual GPU writes
    // while still advancing the history blend every frame.
    const refresh=this.force||still||!(this.frame&1)||Math.abs(d-this.lightMark)>26
    const request=refresh&&this.sunCache.begin(d,this.lightMark,this.scale,this.u.clock.value,this.force,still||!!orbit)
    this.sunCache.advance(this.u,d,this.u.clock.value,!!request)
    if(request)this.shadow(request)
    this.basin.update(this.r,this.camera,this.force||this.prevView!==this.camIndex,!!orbit,this.view)
    // Puddles keep their world-space projection between refreshes.
    // Always refresh on cuts and every time the viewpoint changes abruptly.
    const reframe=this.force||this.prevView!==this.camIndex||!!orbit!==this.hadOrbit||
      this.look.cut||this.incident!==this.wasIncident||this.camIndex>=2&&this.look.enabled!==this.wasLooking
    // Fixed Medium runs at .935, just above the adaptive skip threshold.
    // Budget the wet-road and paint passes even at native preset scale.
    const skip=(economy||this.scale<.932)&&!reframe&&!orbit&&!still&&time>0
    const moving=skip&&(economy||this.adaptive&&this.scale<.842)&&this.interleave!==false
    const schedule=reflectionSchedule(this.frame,skip,moving,!!request,
      Math.abs(this.mirrorMark-d),Math.abs(s.yaw-this.mirrorYaw),Math.abs(this.probeMark-d),
      this.frame-this.roadFrame,this.frame-this.paintFrame)
    if(this.force||schedule&2){
      this.reflections(d)
      this.paintFrame=this.frame
    }
    if(this.u.planarRoad.value&&(reframe||(schedule&1)&&this.u.damp.value>.001)){
      this.roadFrame=this.frame
      this.mirror(d,s.l)
      this.mirrorMark=d
      this.mirrorYaw=s.yaw
    }
    this.hadOrbit=!!orbit
    this.wasLooking=this.look.enabled
    this.wasIncident=this.incident
    // A stationary frame must not freeze with a newly allocated pane blank.
    if(!wasInCab||this.force)this.wingMask=0
    if(this.cockpit.root.visible&&(!this.handheld||!(this.frame&1)))this.drawWings(d,around)
    this.wingsPending=this.cockpit.root.visible&&this.wingMask!==3
    this.nature.selectPass(0)
    this.optics.expose(this.camera,this.car,time,reframe,still||!!orbit||time===0,this.motion,0,this.lens)
    this.prevView=this.camIndex
    this.force=false
    this.visible(d,around?this.view.back:74,this.view.ahead)
    this.r.setRenderTarget(this.mainTarget)
    const combined=this.mergeStrips!==false&&!around&&!still
    if(combined)this.bands.begin(this.camera)
    try{
      this.r.render(this.scene,this.camera)
    }finally{
      if(combined)this.bands.end()
    }
    this.optics.finish(this.r)
    this.frame++
  }
}
