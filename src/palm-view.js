import {BufferAttribute,BufferGeometry,InstancedMesh,Matrix4,Vector3} from 'three'
import {LENGTH,CHUNK,TAU,groundPoint,random} from './route.js'
import {Batch} from './road.js'
import {palmSite} from './palms.js'

// Share the trunk and folded fronds across the coast. Each tile uses
// one frustum bound and one draw, regardless of how many sites it holds.
function palmGeometry(low){
  const batch=new Batch(),height=12,lean=1,rng=random(725)
  const rings=low?4:7,steps=low?2:6
  const center=t=>new Vector3(lean*t*t,height*t,.42*t)
  let last
  for(const t of low?[0,.82,1]:[0,.13,.49,.82,.97,1]){
    const radius=t===0?.42:t===1?.39:.26-.09*t
    const ring=[]
    for(let j=0;j<rings;j++){
      const a=TAU*j/rings
      ring.push(center(t).add(new Vector3(Math.cos(a)*radius,0,Math.sin(a)*radius)))
    }
    if(last)for(let j=0;j<rings;j++){
      const k=(j+1)%rings
      batch.face(last[j],last[k],ring[k],ring[j],[.356,.249,.163],-1)
    }
    last=ring
  }
  // Arch each folded frond out from the crown, leaving gaps between pinnae.
  const top=center(1)
  for(let i=0;i<17;i++){
    const a=i*2.4+rng()*.3,r=2.55+1.72*rng()
    const rise=1.52+2.9*i/17,drop=3.74-1.41*i/17
    const ink=[.106+.061*rng(),.236+.146*rng(),.062+.049*rng()]
    const tip=(t,w)=>new Vector3(top.x+r*t*Math.cos(a)-w*Math.sin(a),
      top.y+t*(rise-drop*t)-Math.abs(w)*.48,top.z+r*t*Math.sin(a)+w*Math.cos(a))
    for(let j=0;j<steps;j++){
      const t=j/steps,u=(j+1)/steps
      const width=.043+.37*Math.sin(Math.PI*(t+.08))
      for(const s of [-1,1]){
        batch.face(tip(t,0),tip(u,0),tip(Math.min(1,u+.092),s*width*.74),tip(t+.145,s*width),ink,.038)
      }
    }
  }
  const data=batch.packet(),g=new BufferGeometry()
  for(const key of ['position','normal','tone','uv']){
    g.setAttribute(key,new BufferAttribute(data[key],key==='uv'?2:3))
  }
  g.setAttribute('enamel',new BufferAttribute(new Uint8Array(data.position.length/3*4),4,true))
  g.setIndex(new BufferAttribute(data.index,1))
  return g
}

export class PalmView{
  constructor(stage,material){
    this.tiles=[]
    const full=palmGeometry(false),low=palmGeometry(true)
    const width=CHUNK*3
    for(let start=0;start<LENGTH;start+=width){
      const sites=[]
      for(let d=start;d<start+width;d+=16){
        const l=palmSite(d)
        if(!l)continue
        const rng=random(d+725),h=10+5*rng(),w=.84+.32*rng()
        const m=new Matrix4().makeRotationY((l<0?Math.PI:0)+rng()*1.4-.7)
        m.scale(new Vector3(w,h/12,w)).setPosition(groundPoint(d,l,-.68))
        sites.push(m)
      }
      if(!sites.length)continue
      const mesh=new InstancedMesh(full,material,sites.length)
      mesh.name='Coastal palms '+start
      sites.forEach((m,i)=>mesh.setMatrixAt(i,m))
      mesh.computeBoundingSphere()
      mesh.boundingSphere.radius+=1
      mesh.matrixAutoUpdate=mesh.matrixWorldAutoUpdate=false
      stage.add(mesh)
      this.tiles.push({mesh,start,end:start+width,full,low})
    }
  }
  select(d,back,ahead,compact){
    for(const {mesh,start,end,full,low} of this.tiles){
      const distance=Math.max(start-d,d-end)
      mesh.visible=start<d+ahead&&end>d-back
      mesh.geometry=compact||distance>195?low:full
    }
  }
}
