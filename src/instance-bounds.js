import {Sphere} from 'three'

// Plant shaders pack range, species and colour in the fourth matrix row.
// Three's affine sphere transform would divide the centre by these values.
// Bound all anchors, then pad for the largest rotated or wind-blown instance.
export function updateBounds(mesh){
  if(!mesh.count)return
  const sphere=mesh.boundingSphere??=new Sphere()
  const geometry=mesh.geometry
  if(!geometry.boundingSphere)geometry.computeBoundingSphere()
  const local=geometry.boundingSphere
  const radius=local.center.length()+local.radius
  const m=mesh.instanceMatrix.array
  let x0=Infinity,y0=Infinity,z0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity
  let scale=0
  for(let i=0;i<mesh.count*16;i+=16){
    const x=m[i+12],y=m[i+13],z=m[i+14]
    x0=Math.min(x0,x);y0=Math.min(y0,y);z0=Math.min(z0,z)
    x1=Math.max(x1,x);y1=Math.max(y1,y);z1=Math.max(z1,z)
    scale=Math.max(scale,
      m[i]**2+m[i+1]**2+m[i+2]**2+
      m[i+4]**2+m[i+5]**2+m[i+6]**2+
      m[i+8]**2+m[i+9]**2+m[i+10]**2)
  }
  sphere.center.set((x0+x1)*.5,(y0+y1)*.5,(z0+z1)*.5)
  sphere.radius=.5*Math.hypot(x1-x0,y1-y0,z1-z0)+(radius+1)*Math.sqrt(scale)+1
}
