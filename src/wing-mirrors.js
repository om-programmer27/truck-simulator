import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {TRUCK} from './truck-spec.js'

// Slopes in cab space at one metre behind the glass. A single off-axis
// frustum covers both lenses on each side, including the wide kerb view.
// The glass samples in normalized coordinates. Keep this optical aspect
// independent of the pixel grid so resizing never crops or stretches a pane.
const halfY=.62,aspect=3/4,halfX=halfY*aspect
export function wingMirror(side){
  const target=new T.WebGLRenderTarget(256,512,{
    minFilter:T.LinearFilter,magFilter:T.LinearFilter,generateMipmaps:false,stencilBuffer:false
  })
  target.texture.name=side<0?'Left wing':'Right wing'
  const camera=new T.PerspectiveCamera(2*Math.atan(halfY)*180/Math.PI,aspect,.16,136)
  camera.name=target.texture.name
  camera.layers.enable(1) // asphalt
  camera.layers.enable(3) // short canopy stream
  camera.layers.enable(5) // traffic
  camera.layers.enable(10) // trailer silhouette, never the glass itself
  const cx=side*.206,cy=-.215
  // Looking along +Z reverses camera X. Reverse it again when sampling
  // the glass so the truck appears at the inboard edge of each pane.
  camera.projectionMatrix.elements[8]=-cx/halfX
  camera.projectionMatrix.elements[9]=cy/halfY
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
  const rear=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),Math.PI)
  return {
    camera,target,
    crop(lower){
      const h=lower?.334:.448,w=h*.239/(lower?.176:.45)
      const x=side*(lower?.206:.115),y=lower?-.46:-.115
      return new T.Vector4(-.5*w/halfX,.5*h/halfY,.5-.5*(x-cx)/halfX,.5+.5*(y-cy)/halfY)
    },
    follow(cab){
      camera.position.set(1.535*side,2.636,-3.42).applyMatrix4(cab.matrixWorld)
      camera.quaternion.copy(cab.quaternion).multiply(rear)
      camera.updateMatrixWorld()
    }
  }
}

// The full GLB has over 130k triangles in the trailer wheels alone.
// Keep the box, rub rails, marker lamps, lockers and tandem axles in
// one draw, rigidly attached to the real (possibly parked) fifth wheel.
export function mirrorTrailer(u){
  const parts=[]
  function add(g,x,y,z,r,green,b){
    g.translate(x,y,z)
    const colors=new Float32Array(g.attributes.position.count*3)
    for(let i=0;i<colors.length;i+=3){
      colors[i]=r;colors[i+1]=green;colors[i+2]=b
    }
    g.setAttribute('color',new T.BufferAttribute(colors,3))
    parts.push(g)
  }
  const {rear,tail,radius,trailerAxles,rearOffset,fifthWheelHeight}=TRUCK
  const front=.24,mid=(front+tail)*.5,len=tail-front
  add(new T.BoxGeometry(2.49,2.61,len),0,2.635,mid,.87,.89,.91)
  for(const y of [1.345,3.91])add(new T.BoxGeometry(2.54,.092,len),0,y,mid,.53,.56,.59)
  add(new T.BoxGeometry(2.33,.59,2.39),0,.91,2.64,.19,.22,.24)
  add(new T.BoxGeometry(2.38,.24,len),0,1.17,mid,.12,.14,.15)
  for(const side of [-1,1]){
    for(const z of [front+.06,mid,tail-.06]){
      add(new T.BoxGeometry(.035,.077,.16),1.27*side,1.35,z,1,.56,.09)
    }
    for(const z of trailerAxles){
      add(new T.CylinderGeometry(radius,radius,.67,16).rotateZ(Math.PI/2),side*rearOffset,radius,z,.061,.069,.076)
      add(new T.CylinderGeometry(.284,.284,.04,12).rotateZ(Math.PI/2),side*(rearOffset+.334),radius,z,.46,.49,.52)
    }
  }
  const geometry=mergeGeometries(parts).translate(0,-fifthWheelHeight,-rear)
  const mesh=new T.Mesh(geometry,new T.ShaderMaterial({
    uniforms:u,vertexColors:true,
    vertexShader:`
      uniform vec3 sun,keyLight,bounce;
      uniform float under;
      varying vec3 tint;
      void main(){
        vec3 n=mat3(modelMatrix)*normal;
        float height=clamp(position.y*.28+.48,.31,1.);
        tint=color*(bounce*.98+keyLight*(.12+.55*max(dot(n,sun),0.)))*height*(1.-.54*under);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec3 tint;
      void main(){gl_FragColor=vec4(tint,1.);}`
  }))
  mesh.layers.set(10)
  mesh.name='Wing mirror trailer'
  mesh.matrixAutoUpdate=mesh.matrixWorldAutoUpdate=false
  mesh.renderOrder=-5
  return mesh
}
