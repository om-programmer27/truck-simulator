import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Box3,Triangle,Vector3} from 'three'
import {bank,bridgeApproach,bridges,CHUNK,grade,heading,roadPoint,terrainHeight} from '../src/route.js'
import {corridor} from '../src/road.js'
import {scatter,STRIDE} from '../src/scatter.js'
import {Crinale} from '../src/crinale.js'
import {LightRig} from '../src/light.js'

const data=readFileSync(new URL('../public/models/crinale.bin',import.meta.url))
const ridge=new Crinale(new LightRig({}).u,new Int16Array(data.buffer,data.byteOffset,data.length/2)).geometry

// Sweep an overlapping box every two metres in the banked road frame.
// Check faces, including the long edges of the sparse reflection grid.
// The extra 25 cm covers inside/outside bend length and chord error.
const clearance=new Box3(new Vector3(-10.1,-1,-1.25),new Vector3(10.1,1000,1.25))
function section(d){
  const origin=roadPoint(d),s=Math.sin(heading(d)),c=Math.cos(heading(d))
  const tilt=bank(d),slope=grade(d)
  function local(p){
    p.sub(origin)
    const x=c*p.x+s*p.z,z=s*p.x-c*p.z
    return p.set(x,p.y-x*tilt-z*slope,z)
  }
  return {d,origin,local}
}
function checkGrid(geometry,sections){
  const {position}=geometry.attributes,index=geometry.index
  const tri=new Triangle(),bounds=new Box3()
  // Both the full and reduced indices live in the same buffer.
  for(let i=0;i<index.count;i+=3){
    const a=index.getX(i),b=index.getX(i+1),c=index.getX(i+2)
    tri.setFromAttributeAndIndices(position,a,b,c)
    bounds.setFromPoints([tri.a,tri.b,tri.c]).expandByScalar(11)
    for(const {d,origin,local} of sections){
      if(origin.x<bounds.min.x||origin.x>bounds.max.x||origin.z<bounds.min.z||origin.z>bounds.max.z)continue
      tri.setFromAttributeAndIndices(position,a,b,c)
      local(tri.a);local(tri.b);local(tri.c)
      assert(!clearance.intersectsTriangle(tri),'terrain at '+d+' m, triangle '+i/3)
    }
  }
}

test('Both gorge banks stay 25–40 m below every deck, including the ridge transition',()=>{
  for(const [start,end] of bridges)for(let d=start;d<=end;d+=2){
    const deck=roadPoint(d).y
    for(let l=-32;l<=66;l+=2){
      const depth=deck-terrainHeight(d,l)
      assert(depth>=25&&depth<=40,`depth ${depth} at ${d}, ${l}`)
    }
  }
})

for(const [start,end] of bridges)test('Bridge clearance through both approaches at '+start+' m',()=>{
  const a=start-bridgeApproach,b=end+bridgeApproach
  const sections=[]
  for(let d=a;d<=b;d+=.5){
    for(let l=-10;l<=10;l+=.5)assert(terrainHeight(d,l)<=roadPoint(d,l,-.00117*l*l-1.64).y)
    if(d%2===1)sections.push(section(d))
  }
  checkGrid(ridge,sections)
  for(let k=Math.floor((a-40)/CHUNK);k<=Math.floor((b+40)/CHUNK);k++){
    const chunk=corridor(k*CHUNK,{})
    checkGrid(chunk.userData.hill,sections)
    const items=scatter(k)
    for(let i=0;i<items.length;i+=STRIDE){
      const id=items[i+19]
      if(!(id>=5&&id<=10||id>=27&&id<=30))continue
      // The eroded rock masters fit inside a unit box in object space.
      const centre=new Vector3().fromArray(items,i+12)
      const axes=[0,4,8].map(j=>new Vector3().fromArray(items,i+j))
      for(const {d,origin,local} of sections){
        if(centre.distanceToSquared(origin)>40**2)continue
        const box=new Box3()
        for(let mask=0;mask<8;mask++){
          const p=centre.clone()
          for(let j=0;j<3;j++)p.addScaledVector(axes[j],mask&(1<<j)?1:-1)
          box.expandByPoint(local(p))
        }
        assert(!clearance.intersectsBox(box),'rock '+id+' at '+d+' m')
      }
    }
  }
})
