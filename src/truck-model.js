import * as T from 'three'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {asset} from './asset.js'
import {TRUCK} from './truck-spec.js'
import {makeTruckWipers} from './truck-wipers.js'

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

// The parked arms share a primitive with the seals. Separate triangles
// inside the three mount envelopes, leaving the glass and its frame intact.
function splitWipers(g,material,arms){
  const p=g.attributes.position,idx=g.index.array
  const keep=[]
  const blades=material==='Recess'
  if(!blades&&material!=='Textured polymer')return
  for(let i=0;i<idx.length;i+=3){
    const a=idx[i],b=idx[i+1],c=idx[i+2]
    const x=(p.getX(a)+p.getX(b)+p.getX(c))/3
    const mount=blades||[a,b,c].every(j=>Math.abs(p.getX(j))<1&&p.getY(j)<2.45)
    if(mount){
      const points=arms[x>.4?0:x>-.3?1:2]
      for(const j of [a,b,c])points.push(p.getX(j),p.getY(j),p.getZ(j))
    }else keep.push(a,b,c)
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

// Load the supplied scene once. Keep its individual meshes and share
// immutable buffers across the three selectable powertrains.
export async function loadTruckGLTF(url='./Truck.glb'){
  const {scene}=await new GLTFLoader().loadAsync(asset(url))
  const {scale,originZ,front,rear,trailerAxles,radius,offset,rearOffset}=TRUCK
  const world=new T.Matrix4().makeScale(-scale,scale,-scale).setPosition(0,.002,originZ)
  const trailer=new T.Group()
  trailer.name='Semitrailer body'
  const arms=[[],[],[]],wheels=Array(8).fill(null)
  scene.updateMatrixWorld(true)
  for(const part of [...scene.children]){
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
      if(name.startsWith('Windshield'))splitWipers(g,material,arms)
      if(!g.index.count){mesh.visible=false;return}
      let finish=finishes.get(material)
      if(finish==null)throw Error('Unmapped truck material: '+material)
      if(material==='Projector'&&!name.startsWith('Front'))finish=5 // mirror faces
      if(material==='Ruby lens'&&name.startsWith('Tailboard'))finish=8
      g.applyMatrix4(new T.Matrix4().multiplyMatrices(world,mesh.matrixWorld))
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
  if(wheels.includes(null)||arms.some(a=>!a.length))throw Error('Incomplete wheel or wiper assemblies in '+url)
  const wipers=arms.map((xyz,i)=>{
    const pivot=new T.Vector3([.541667,-.166667,-.891667][i],2.26667,5.85).applyMatrix4(world)
    const geometry=new T.BufferGeometry()
    geometry.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
    geometry.applyMatrix4(world).translate(-pivot.x,-pivot.y,-pivot.z)
    return {geometry,pivot}
  })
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
    const spot=new T.SpotLight(0xfff4df,135,38,.29,.54,2)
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
      spot.intensity=s.highBeam?460:135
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
    pivot.rotation.set(0,t?.angle||0,0)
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
