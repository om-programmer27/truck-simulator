import * as T from 'three'

// Both views use the exact same GLB blades, rotating about the normal of
// the raked glass. Separate meshes allow either view to be hidden safely.
const normal=new T.Vector3(0,-.29,1).normalize()
const rubber=new T.MeshBasicMaterial({color:0x202428,side:T.DoubleSide})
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
    for(const blade of blades)blade.quaternion.setFromAxisAngle(normal,-1.37*sweep)
  }
}
