import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {DRACOLoader} from 'three/addons/loaders/DRACOLoader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import {asset} from './asset.js'
import {TRUCK} from './truck-spec.js'
import {makeTruckWipers,truckWiperLayout} from './truck-wipers.js'

// Keep STRADA's paint, road probe, tunnel light and weather effects. The
// exported meshes have named materials but no textures or animation rig.
// 21–25 are truck-only finishes in the Motor shader.
const finishes=new Map([
  ['Atlantic blue • clearcoat',0],['Textured polymer',2],['Blue • shaded trim',21],
  ['Recess',19],['Powder coated steel',6],['Polished stainless',5],
  ['Brushed aluminium',4],['Projector',10],['Daylight strip',22],
  ['Amber lens',13],['Plate',11],['Pearl insulated panels',23],
  ['Satin white frame',24],['Ruby lens',7],['Smoked safety glass',1],
  ['Reflective gold',25],['Tyre rubber',3],['Tyre shoulder',3]
])

// Remove the baked blades and mount triangles from the windshield only.
// The polymer primitive also carries the seals around the pane.
function removeBakedWipers(g,material){
  const p=g.attributes.position,idx=g.index.array
  const keep=[]
  const blades=material==='Recess'
  if(!blades&&material!=='Textured polymer')return
  for(let i=0;i<idx.length;i+=3){
    const a=idx[i],b=idx[i+1],c=idx[i+2]
    const mount=blades||[a,b,c].every(j=>Math.abs(p.getX(j))<1&&p.getY(j)<2.45)
    if(!mount)keep.push(a,b,c)
  }
  g.setIndex(keep)
}

// The GLB combines both sets of mudguards and runs continuous ladder rails
// through the truck. Only straight longitudinal rails cross this cut, so
// shorten those faces at each frame end and keep each axle assembly intact.
function splitFrame(part,trailer){
  const back=part.clone()
  function trim(node,rear){
    node.traverse(m=>{
      if(!m.isMesh)return
      const g=m.geometry=m.geometry.clone(),p=g.attributes.position
      const cut=rear?2.32:2.10,idx=g.index.array,keep=[]
      const end=rear?Math.max:Math.min
      for(let i=0;i<idx.length;i+=3){
        const a=idx[i],b=idx[i+1],c=idx[i+2]
        if((end(p.getZ(a),p.getZ(b),p.getZ(c))>cut)===rear)keep.push(a,b,c)
      }
      for(let i=0;i<p.count;i++)p.setZ(i,rear?Math.max(cut,p.getZ(i)):Math.min(cut,p.getZ(i)))
      g.setIndex(keep)
      g.computeBoundingBox()
      g.computeBoundingSphere()
    })
  }
  trim(back,true)
  trim(part,false)
  trailer.add(back)
}

// GLTF exports one primitive per finish. The truck shader reads finish
// per vertex, so a rigid part needs only one draw. Keep each named pivot
// (especially each axle) independent and share its buffers across trucks.
function batchPart(part){
  if(part.children.length<2||!part.children.every(o=>o.isMesh&&o.visible&&o.geometry.index))return
  const geometries=part.children.map(o=>{
    const g=o.geometry
    for(const name in g.attributes)if(!['position','normal','finish'].includes(name))g.deleteAttribute(name)
    o.updateMatrix()
    return g.applyMatrix4(o.matrix)
  })
  const mesh=new T.Mesh(mergeGeometries(geometries),part.children[0].material)
  mesh.name=part.name+' finishes'
  part.clear()
  part.add(mesh)
}

// Load the supplied scene once. Keep its moving assemblies and share
// immutable buffers across the three selectable powertrains.
export async function loadTruckGLTF(url='./Truck.glb'){
  const cdn='https://www.gstatic.com/draco/versioned/decoders/1.5.7/'
  const manager=new T.LoadingManager()
  if(globalThis.__stradaFiles)manager.setURLModifier(path=>asset(path.replace(cdn,'./draco/')))
  const draco=new DRACOLoader(manager).setDecoderPath(cdn)
  const loader=new GLTFLoader().setDRACOLoader(draco).setMeshoptDecoder(MeshoptDecoder)
  let scene
  try{
    const gltf=await loader.loadAsync(asset(url))
    scene=gltf.scene
  }finally{draco.dispose()}
  const {scale,originZ,front,rear,trailerAxles,radius,offset,rearOffset}=TRUCK
  const world=new T.Matrix4().makeScale(-scale,scale,-scale).setPosition(0,.002,originZ)
  const trailer=new T.Group()
  trailer.name='Semitrailer body'
  const wheels=Array(8).fill(null)
  scene.updateMatrixWorld(true)
  const transform=new T.Matrix4()
  let budget=performance.now()
  for(const part of [...scene.children]){
    if(performance.now()-budget>6){
      await new Promise(resolve=>setTimeout(resolve,0))
      budget=performance.now()
    }
    const name=part.userData.name||part.name
    if(/^(Shadow|Source)/.test(name)){
      part.removeFromParent() // studio floor and miniature source copy
      continue
    }
    const match=/^Wheel[ _]+0([1-4])/.exec(name)
    const axle=match?Number(match[1])-1:-1
    part.traverse(mesh=>{
      if(!mesh.isMesh)return
      const g=mesh.geometry,material=mesh.material.name
      if(name.startsWith('Windshield'))removeBakedWipers(g,material)
      if(!g.index.count){mesh.visible=false;return}
      let finish=finishes.get(material)
      if(finish==null)throw Error('Unmapped truck material: '+material)
      if(material==='Projector'&&!name.startsWith('Front'))finish=5 // mirror faces
      if(material==='Ruby lens'&&name.startsWith('Tailboard'))finish=8
      g.applyMatrix4(transform.multiplyMatrices(world,mesh.matrixWorld))
      const p=g.attributes.position,values=new Uint8Array(p.count*2)
      for(let i=0;i<p.count;i++){
        // Only the actual brake lamps in the tailboard respond to braking.
        const y=p.getY(i)
        values[2*i]=finish===8&&(y<.7||y>1)?7:finish
        values[2*i+1]=Math.min(255,Math.round(176+94*y))
      }
      g.setAttribute('finish',new T.BufferAttribute(values,2))
    })
    if(!match){
      if(/Ladder|fenders/.test(name))splitFrame(part,trailer)
      else if(/Insulated|barn door|extrusions|lockers|Tailboard/.test(name)){
        // Shorten the front overhang to clear the rear corners of the cab
        // throughout the swing. Keep the rear doors and axles in place.
        if(/Insulated|extrusions/.test(name)){
          part.scale.z=.947
          part.position.z=7.53*(1-part.scale.z)
        }
        if(name.includes('lockers')){
          // Leave the forward bay clear for the retracting legs.
          part.traverse(mesh=>{
            if(!mesh.isMesh)return
            const p=mesh.geometry.attributes.position
            for(let i=0;i<p.count;i++){
              const z=p.getZ(i)
              if(z<4.1)p.setZ(i,4.1+(z-4.1)*.66)
            }
            mesh.geometry.computeBoundingBox()
            mesh.geometry.computeBoundingSphere()
          })
        }else part.position.y=.062
        trailer.add(part)
      }
      continue
    }
    // The Blender origins are all at (0,0,0). Rebase each assembly at
    // its own spindle before applying independent steering and roll.
    const center=new T.Box3().setFromObject(part).getCenter(new T.Vector3())
    const side=Math.sign(center.x)
    part.removeFromParent()
    part.traverse(o=>{if(o.isMesh)o.geometry.translate(-center.x,-center.y,-center.z)})
    const z=[front,rear,...trailerAxles][axle]
    const x=side*(axle?rearOffset:offset)
    wheels[2*axle+Number(side>0)]={part,x,z,axle}
  }
  if(wheels.includes(null))throw Error('Incomplete wheel assemblies in '+url)
  for(const part of scene.children)batchPart(part)
  for(const part of trailer.children)batchPart(part)
  for(const wheel of wheels)batchPart(wheel.part)
  const wipers=truckWiperLayout()
  return {...TRUCK,frontRadius:radius,isTruck:true,lite:false,scene,trailer,wheels,wipers}
}

function buildHitch(motor,pivot){
  const {rear,fifthWheelHeight:h}=TRUCK
  function metal(parent,name,geometry,x,y,z,finish=6){
    const values=new Uint8Array(geometry.attributes.position.count*2)
    for(let i=0;i<values.length;i+=2){values[i]=finish;values[i+1]=231}
    geometry.setAttribute('finish',new T.BufferAttribute(values,2))
    const mesh=new T.Mesh(geometry,motor.material)
    mesh.name=name
    mesh.position.set(x,y,z)
    parent.add(mesh)
    return mesh
  }
  const box=(p,name,x,y,z,w,h,d,f)=>metal(p,name,new T.BoxGeometry(w,h,d),x,y,z,f)
  box(motor,'Slide rails',0,h-.157,rear,.88,.116,1.12)
  metal(motor,'Fifth wheel',new T.CylinderGeometry(.48,.48,.105,36,1,false,.34,Math.PI*2-.68),0,h-.0525,rear,4)
  metal(pivot,'Kingpin',new T.CylinderGeometry(.058,.04,.16,16),0,-.066,0,5)
  const gear=new T.Group()
  gear.name='Landing gear'
  pivot.add(gear)
  box(pivot,'Landing crossmember',0,-.092,1.18,2,.16,.19)
  for(const side of [-1,1]){
    const x=side*.99
    box(pivot,'Outer sleeve',x,-.3,1.18,.166,.58,.166)
    box(pivot,'Brace',x,-.23,1.45,.072,.065,.67,4).rotation.x=-.56
    box(gear,'Telescopic leg',x,-.777,1.18,.122,.55,.122,4)
    box(gear,'Landing foot',x,-h+.026,1.18,.35,.07,.34)
    box(gear,'Foot collar',x,-h+.088,1.18,.175,.068,.17,4)
  }
  return gear
}

// The asphalt samples blurred mip levels. Retain each hub transform,
// but give the puddle pass a tyre silhouette in place of nuts and treads.
function wetTyre(width){
  const g=new T.CylinderGeometry(TRUCK.radius,TRUCK.radius,width,20).rotateZ(Math.PI/2)
  const finish=new Uint8Array(g.attributes.position.count*2)
  for(let i=0;i<finish.length;i+=2){finish[i]=3;finish[i+1]=211}
  g.setAttribute('finish',new T.BufferAttribute(finish,2))
  return g
}
const frontTyre=wetTyre(.35),dualTyre=wetTyre(.67)
// At chase distance the eight exported wheels cost 258k triangles for
// roughly 40 pixels apiece. Revolve the tyre, rim and hub profiles once.
// The original steering and suspension pivots still drive every axle.
function roadWheel(dual){
  const parts=[]
  function profile(finish,points){
    const g=new T.LatheGeometry(points.map(([r,x])=>new T.Vector2(r,x)),32)
    const values=new Uint8Array(g.attributes.position.count*2)
    for(let i=0;i<values.length;i+=2){values[i]=finish;values[i+1]=218}
    g.setAttribute('finish',new T.BufferAttribute(values,2))
    parts.push(g.rotateZ(-Math.PI/2))
  }
  const radius=TRUCK.radius,w=dual?.335:.175
  const tread=dual?[[radius,-.035],[radius-.027,-.014],[radius-.027,.014],[radius,.035]]:[]
  profile(3,[[.282,-w],[.4,-w],[.478,.025-w],[radius,.055-w],...tread,
    [radius,w-.055],[.478,w-.025],[.4,w],[.282,w]])
  profile(4,[[0,-w],[.285,-w],[.285,w],[.253,w],[.236,w-.051],[.114,w-.051]])
  profile(6,[[.114,w-.051],[.104,w+.004],[0,w+.004]])
  return mergeGeometries(parts)
}
const steerWheel=roadWheel(false),tandemWheel=roadWheel(true)
export function wheelDetail(camera,compact){
  camera.layers.disable(compact?11:12)
  camera.layers.enable(compact?12:11)
}
export function reflectionWheels(car){
  for(let i=0;i<car.rims.length;i++){
    const wheel=car.rims[i]
    wheel.traverse(o=>{if(o.isMesh)o.layers.set(11)})
    const road=new T.Mesh(i<2?steerWheel:tandemWheel,car.material)
    if(i%2===0)road.rotation.y=Math.PI
    road.layers.set(12)
    wheel.add(road)
    const tyre=new T.Mesh(i<2?frontTyre:dualTyre,car.material)
    tyre.layers.set(8)
    wheel.add(tyre)
  }
}

export function attachTruck(motor){
  const {shell,data,params}=motor
  function bind(node){
    if(node.isMesh)node.material=motor.material
  }
  shell.traverse(bind)
  const pivot=motor.trailer=new T.Group()
  pivot.name='Fifth-wheel pivot'
  pivot.position.set(0,data.fifthWheelHeight,data.rear)
  motor.add(pivot)
  const body=data.trailer.clone()
  body.position.copy(pivot.position).negate()
  body.traverse(bind)
  pivot.add(body)
  motor.landingGear=buildHitch(motor,pivot)
  motor.landingGear.position.y=.46
  for(const {part,x,z,axle} of data.wheels){
    const wheel=part.clone()
    wheel.traverse(bind)
    wheel.name=['Steer','Drive','Trailer forward','Trailer rear'][axle]+(x<0?' L':' R')
    wheel.position.set(x,data.radius,z)
    wheel.rotation.order='YXZ'
    motor.rims.push(wheel)
    if(axle>=2)body.add(wheel)
    else motor.add(wheel)
  }
  const wipe=makeTruckWipers(shell,data.wipers)
  const beams=[-1,1].map(side=>{
    const spot=new T.SpotLight(0xfff4df,0,38,.29,.54,2)
    spot.name=side<0?'Left projector':'Right projector'
    spot.position.set(side*.978,1.042,-3.708)
    spot.target.position.set(side*1.32,0,-23)
    shell.add(spot,spot.target)
    return spot
  })
  const signals=new T.Vector2()
  params.indicators={value:signals}
  params.trailerPower={value:1}
  return s=>{
    wipe(s.wiperSweep||0)
    signals.set(Number(!!s.signalLeftFlash),Number(!!s.signalRightFlash))
    for(const spot of beams){
      spot.intensity=s.highBeam?460:135*params.lamps.value
      spot.distance=s.highBeam?76:38
      spot.angle=s.highBeam?.212:.29
      spot.target.position.z=s.highBeam?-51:-23
    }
  }
}

// Park directly in the scene so camera changes and tractor motion cannot
// drag the trailer. The original body coordinates remain valid for shading.
export function poseTrailer(motor,s,scene){
  const pivot=motor.trailer,t=s.trailer
  if(!pivot)return
  motor.params.trailerPower.value=t?.parked?0:1
  if(t?.parked){
    if(pivot.parent!==scene)scene.add(pivot)
    pivot.position.copy(t.parked.position)
    pivot.quaternion.copy(t.parked.rotation)
    motor.landingGear.position.y=0
    pivot.updateMatrixWorld(true)
  }else{
    if(pivot.parent!==motor)motor.add(pivot)
    pivot.position.set(0,TRUCK.fifthWheelHeight,TRUCK.rear)
    pivot.rotation.set(0,t?.angle||0,t?.cargoMass?s.roll*.46:0,'YXZ')
    motor.landingGear.position.y=.46
  }
}

export function poseTruck(motor,ride,steer,frontRad,rearRad){
  const {rims,data}=motor
  const turn=Math.tan(steer),rack=turn*data.offset/(data.rear-data.front)
  for(let i=0;i<rims.length;i++){
    const wheel=rims[i]
    const patch=i<4?ride?.wheels[i]:ride?.trailerWheels?.[i-4]
    wheel.position.y=data.radius+(patch?.travel??0)
    wheel.rotation.x=-(i<2?frontRad:i<4?rearRad:patch?.spin??rearRad)
    if(i<2)wheel.rotation.y=-Math.atan(turn/(1+(i?-rack:rack)))
  }
}
