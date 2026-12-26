import * as T from 'three'
import {fuelSites,roadPoint,heading,grade,bank} from './route.js'

const jade=[.016,.47,.298],mint=[.13,1,.58],white=[.9,.96,1]
const navy=[.045,.094,.14],steel=[.396,.46,.497],black=[.015,.026,.039]

// Stamp the pump islands and canopy into the streamed road hardware batch.
// Slope the soffit along the grade so a full-height box clears both ends.
export function stationHardware(b,d){
  const yaw=heading(d)
  const box=(x,z,y,w,h,length,color,light=0)=>{
    const p=roadPoint(d+z,x,y-.00117*x*x)
    b.box(p,w,h,length,yaw,color,.24,light)
  }
  const roof=(x,y,w,h,len,color,light=0)=>{
    const start=b.pos.length
    box(x,0,y,w,h,len,color,light)
    const p=roadPoint(d,x)
    for(let i=start;i<b.pos.length;i+=3){
      const dx=b.pos[i]-p.x,dz=b.pos[i+2]-p.z
      b.pos[i+1]+=grade(d)*(dx*Math.sin(yaw)-dz*Math.cos(yaw))
    }
  }
  roof(7.82,6.1,7.06,.56,18.5,navy)
  roof(7.82,6.43,7.15,.13,18.6,jade,.62)
  roof(7.82,5.79,7.15,.085,18.6,mint,1.1)
  roof(7.82,5.715,6.87,.074,18.35,white,.24)
  for(const x of [5.15,7.15,9.15])roof(x,5.66,.16,.06,16.9,white,1.65)
  for(const z of [-6,0,6]){
    box(10.63,z,2.89,.49,5.89,.53,steel)
    box(10.36,z,3.5,.07,4.1,.18,mint,.83)
    box(10.28,z,.13,1.32,.26,3.05,steel)
    box(10.13,z,.54,.78,.72,1.36,jade,.22)
    box(10.13,z,1.47,.71,1.18,1.29,white)
    box(9.75,z,1.64,.07,.6,1.08,navy)
    box(9.7,z,1.7,.045,.21,.72,mint,.82)
    box(10.13,z,2.13,.82,.14,1.48,navy)
    for(const side of [-1,1]){
      box(9.78,z+side*.74,1.17,.085,1.37,.085,black)
      box(9.74,z+side*.74,1.65,.14,.38,.14,jade,.4)
      box(9.78,z+side*1.28,.72,.135,.94,.135,navy)
      box(9.78,z+side*1.28,1.07,.15,.14,.15,mint,.68)
    }
  }
}

function decal(width,height,draw){
  const canvas=document.createElement('canvas')
  canvas.width=width;canvas.height=height
  draw(canvas.getContext('2d'))
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  return new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,toneMapped:false})
}

export function fuelMarkers(){
  const ground=decal(512,1600,c=>{
    c.fillStyle='#08df8042'
    c.fillRect(46,100,420,1400)
    c.shadowColor=c.strokeStyle='#00ff83'
    c.lineWidth=14;c.shadowBlur=30
    for(let i=0;i<3;i++)c.strokeRect(46,100,420,1400)
    c.strokeStyle='#dcffe7';c.lineWidth=4;c.strokeRect(46,100,420,1400)
    c.shadowBlur=0
    c.fillStyle='#e6fff3';c.textAlign='center';c.font='bold 84px Arial'
    c.fillText('DIESEL',256,1340)
    c.lineWidth=16
    for(const y of [350,470,590]){
      c.beginPath();c.moveTo(155,y);c.lineTo(256,y-60);c.lineTo(357,y);c.stroke()
    }
  })
  const fascia=decal(1024,96,c=>{
    c.fillStyle='#082936';c.fillRect(0,0,1024,96)
    c.fillStyle='#59ffae';c.font='bold 68px Arial';c.fillText('DIESEL',670,74)
    c.fillStyle='#f1fffa';c.font='bold 42px Arial';c.fillText('TRUCK SIMULATOR',58,65,371)
    for(let i=0;i<3;i++)c.fillRect(464+34*i,26,17,45)
  })
  const root=new T.Group()
  root.name='Passo Sera · Fuel stops'
  for(const d of fuelSites){
    const geo=new T.PlaneGeometry(5.12,16,6,16)
    const pos=geo.attributes.position
    for(let i=0;i<pos.count;i++){
      const l=6.9+pos.getX(i)
      const p=roadPoint(d+pos.getY(i),l,.043-.00117*l*l)
      pos.setXYZ(i,p.x,p.y,p.z)
    }
    const zone=new T.Mesh(geo,ground)
    zone.layers.set(1)
    zone.renderOrder=2
    const sign=new T.Mesh(new T.PlaneGeometry(6.94,.56),fascia)
    const a=heading(d)
    sign.position.copy(roadPoint(d,7.82,6.1-.00117*7.82**2))
    sign.position.add(new T.Vector3(-Math.sin(a),-grade(d),Math.cos(a)).multiplyScalar(9.28))
    sign.rotation.set(0,-a,Math.atan(bank(d)),'YXZ')
    sign.layers.set(1)
    root.add(zone,sign)
  }
  return root
}
