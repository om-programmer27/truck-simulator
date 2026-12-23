import {BufferGeometry,Float32BufferAttribute,Mesh,Vector3} from 'three'
import {Batch} from './road.js'
import {LENGTH,random,roadPoint} from './route.js'

// The last cable bridge crosses a deep inlet. The quay is at sea level,
// parallel to the channel, with a landward apron below the south abutment.
export function freightPort(material){
  const batch=new Batch(),rng=random(462)
  const origin=roadPoint(LENGTH-320)
  const at=(x,y,z)=>new Vector3(origin.x-117+x,y,origin.z+z)
  const concrete=[.49,.477,.428],rail=[.155,.184,.216],ochre=[.987,.489,.081]
  const white=[.883,.874,.783],red=[.696,.161,.079],navy=[.067,.143,.238]
  const paint=[red,navy,[.121,.407,.45],white,[.28,.44,.35],ochre]
  const box=(x,y,z,w,h,l,c)=>batch.box(at(x,y,z),w,h,l,0,c)
  function cable(a,b,r){
    const u=new Vector3(0,0,r)
    batch.face(a.clone().sub(u),b.clone().sub(u),b.clone().add(u),a.clone().add(u),rail)
    const v=new Vector3().subVectors(b,a).cross(u).normalize().multiplyScalar(r)
    batch.face(a.clone().sub(v),b.clone().sub(v),b.clone().add(v),a.clone().add(v),rail)
  }
  box(12,1,0,83,5,222,concrete)
  box(33,1,111,41,5,49,concrete)
  for(const x of [-28,-9])box(x,3.61,0,.52,.23,220,rail)
  for(let z=-101;z<110;z+=10)box(-29.6,1.78,z,.83,3.39,1.17,rail)
  function stack(x,y,z,n){
    for(let i=0;i<n;i++){
      const c=paint[Math.floor(rng()*paint.length)]
      const h=y+2.64*i
      box(x,h+1.3,z,2.45,2.59,12.1,c)
      box(x,h+2.55,z,2.49,.12,12.13,c.map(v=>v*1.29))
      if(i===n-1)box(x,h+1.34,z+6.07,.081,2.42,.063,rail)
    }
  }
  for(const x of [1,15,29,43])for(let z=-97;z<=98;z+=14){
    if(Math.abs(z)<11||rng()<.13)continue
    const count=1+Math.floor(4*rng())
    for(let k=0;k<2;k++)stack(x+2.74*k,3.5,z,count)
  }
  // A yard gantry straddles the inland stacks, just below the bridge.
  for(const z of [-82,-68]){
    for(const x of [11,52]){
      box(x,4,z,5,1.2,4,rail)
      box(x,21,z,2,34,2,red)
    }
    box(31.5,38,z,46,2.68,2.5,red)
    for(const x of [11,52])cable(at(x,22,z),at(63-x,37,z),.18)
  }
  for(const x of [11,52])box(x,35,-75,2,2,16,red)
  box(42,39,-75,8,2.47,17,ochre)
  box(42,36,-68,5,3.55,4,white)
  box(42,36,-68,5.1,1.44,4.1,navy)
  // Ship-to-shore cranes with backstays, trolley, cab and spreader.
  function crane(z){
    for(const dz of [-8,8]){
      for(const x of [-28,-9]){
        box(x,5,z+dz,3.7,3,7,rail)
        box(x,25,z+dz,2.31,38,2.57,ochre)
      }
      box(-34,44,z+dz,91,2.25,1.65,ochre)
      box(-28,54,z+dz,1.72,24,1.65,ochre)
      for(const x of [-78,-54,10])cable(at(-28,65,z+dz),at(x,45,z+dz),.21)
    }
    for(const y of [42,65])box(-28,y,z,2.35,2.14,18,ochre)
    box(4,47,z,10,4.07,17,white)
    box(-39,42,z,6,2,19,rail)
    box(-39,40,z+7,3.74,3.46,4,white)
    box(-39,40,z+7,3.81,1.51,4.04,navy)
    for(const dz of [-5,5])cable(at(-39,42,z+dz),at(-39,24,z+dz),.148)
    box(-39,24,z,3,.74,12.8,ochre)
    stack(-39,21,z,1)
  }
  crane(-54)
  crane(41)
  // A loaded feeder alongside the quay, with a raked bow and raised wheelhouse.
  box(-47,3,0,26,8,164,navy)
  box(-47,.61,0,26.2,1.34,164,red)
  box(-47,7,0,26.3,.56,164,white)
  for(const x of [-60,-34]){
    batch.face(at(x,0,-82),at(x,7,-82),at(-47,7,-103),at(-47,0,-95),navy)
  }
  const bow=[[-60,-82],[-34,-82],[-47,-103]].map(([x,z])=>batch.vertex(at(x,7,z),0,0,white))
  batch.idx.push(...bow)
  for(let z=-74;z<55;z+=13)for(let j=-3;j<=3;j++)stack(-47+2.63*j,7.28,z,2+Math.floor(rng()*3))
  box(-47,14,67,16,14,15,white)
  box(-47,21,65,24,3,10,white)
  box(-47,21,65,24.2,1.28,10.2,navy)
  box(-47,26,65,.48,9,.48,rail)
  box(-47,25,74,6,10,4,red)

  // The north terminal stays in the forward view through the finish.
  // Its yard extends along the water beyond the lighthouse promenade.
  roadPoint(LENGTH,0,0,origin)
  origin.x-=35
  origin.z-=328
  box(10,1,0,80,5,208,concrete)
  for(const x of [-28,-9])box(x,3.61,0,.52,.23,206,rail)
  for(const x of [8,11,25,28,31])for(let z=-84;z<=88;z+=14){
    stack(x,3.5,z,1+Math.floor(3*rng()))
  }
  const firstCrane=batch.pos.length
  crane(-48)
  crane(42)
  // Taller deep-water cranes rise above the promenade and its sea wall.
  for(let j=firstCrane+1;j<batch.pos.length;j+=3)batch.pos[j]=3.5+(batch.pos[j]-3.5)*1.42

  // Reuse the basin shader and layer so the yard appears in the existing
  // reflection map, in a single draw with no extra reflection pass.
  const g=new BufferGeometry()
  g.setAttribute('position',new Float32BufferAttribute(batch.pos,3))
  const finish=[]
  for(let j=0;j<batch.tone.length;j+=3)finish.push(batch.tone[j],batch.tone[j+1],batch.tone[j+2],2/255)
  g.setAttribute('finish',new Float32BufferAttribute(finish,4))
  g.setIndex(batch.idx)
  g.computeVertexNormals()
  const mesh=new Mesh(g,material)
  mesh.name='Porto Stella freight quays'
  mesh.layers.set(6)
  return mesh
}
