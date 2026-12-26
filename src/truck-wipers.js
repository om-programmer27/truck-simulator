import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

// Dimensions in the plane of the cab windshield, shared with the rain mask.
export const screen={width:2.24,height:1.031,y:2.645,z:-3.531,rake:Math.atan(.29)}
export const bladeSpec={tip:.748,heel:.084,offset:.103,arc:1.43,mount:.029}
const normal=new T.Vector3(0,-Math.sin(screen.rake),Math.cos(screen.rake))
const rubber=new T.MeshBasicMaterial({vertexColors:true})

// Merge the spring arm, yoke, rubber and spindle into one draw per side.
// The thin wiping edge is nearest the glass, with the arm outboard of it.
export function truckWiperLayout(){
  const {tip,heel,offset,mount}=bladeSpec
  const parts=[]
  function part(g,x,y,z,paint){
    const rgb=new T.Color(paint),count=g.attributes.position.count
    const colors=new Float32Array(count*3)
    for(let i=0;i<count;i++)rgb.toArray(colors,3*i)
    g.setAttribute('color',new T.BufferAttribute(colors,3))
    parts.push(g.translate(x,y,z))
  }
  function bar(x,y,x2,y2,z,width,depth,paint){
    const g=new T.BoxGeometry(Math.hypot(x2-x,y2-y),width,depth)
    part(g.rotateZ(Math.atan2(y2-y,x2-x)),(x+x2)/2,(y+y2)/2,z,paint)
  }
  const mid=-(heel+tip)/2
  bar(-tip,offset,-heel,offset,0,.014,.01,0x101418)
  bar(-tip+.01,offset,-heel-.01,offset,-.01,.022,.01,0x252a2e)
  for(const side of [-1,1]){
    bar(mid,offset,mid+side*.28,offset,-.02,.014,.012,0x34393e)
    for(const gap of [.13,.28]){
      const x=mid+side*gap
      bar(x-.014,offset,x+.014,offset,-.015,.026,.018,0x181c20)
    }
  }
  bar(0,0,-.094,.054,-.034,.037,.017,0x22272b)
  bar(-.096,.054,mid,offset,-.034,.021,.014,0x30363b)
  part(new T.CylinderGeometry(.031,.031,.054,16).rotateX(Math.PI/2),0,0,-.015,0x171b1f)
  part(new T.BoxGeometry(.066,.038,.033),mid,offset,-.03,0x191f23)
  const geometry=mergeGeometries(parts).rotateX(screen.rake)
  const h=mount-screen.height/2
  return [-.25,.715].map(x=>({
    geometry,pivot:new T.Vector3(x,screen.y+h*normal.z,screen.z-h*normal.y).addScaledVector(normal,-.012)
  }))
}

export function makeTruckWipers(root,wipers){
  const blades=wipers.map(({geometry,pivot},i)=>{
    const blade=new T.Mesh(geometry,rubber)
    blade.name='Wiper '+(i+1)
    blade.layers.set(2)
    blade.position.copy(pivot)
    root.add(blade)
    return blade
  })
  return sweep=>{
    for(const blade of blades)blade.quaternion.setFromAxisAngle(normal,-bladeSpec.arc*sweep)
  }
}
