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

// Load the supplied scene once. Keep its individual meshes and share
// immutable buffers across the three selectable powertrains.
export async function loadTruckGLTF(url='./Truck.glb'){
  const {scene}=await new GLTFLoader().loadAsync(asset(url))
  const {scale,originZ,front,rear,trailerAxles,radius,offset,rearOffset}=TRUCK
  const world=new T.Matrix4().makeScale(-scale,scale,-scale).setPosition(0,.002,originZ)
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
    if(!match)continue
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
  return {...TRUCK,frontRadius:radius,isTruck:true,lite:false,scene,wheels,wipers}
}

export function attachTruck(motor){
  const {shell,data,params}=motor
  function bind(node){
    if(node.isMesh)node.material=motor.material
  }
  shell.traverse(bind)
  for(const {part,x,z,axle} of data.wheels){
    const wheel=part.clone()
    wheel.traverse(bind)
    wheel.name=['Steer','Drive','Trailer forward','Trailer rear'][axle]+(x<0?' L':' R')
    wheel.position.set(x,data.radius,z)
    wheel.rotation.order='YXZ'
    motor.rims.push(wheel)
    motor.add(wheel)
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
