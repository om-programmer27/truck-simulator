import * as T from 'three'
import {bay,tractorZone,tractorInside} from './freight.js'
import {roadPoint} from './route.js'

// Use one translucent decal over the crown, including the finish paint.
// Coordinates on the canvas are centimetres. The centre of the border
// matches the rectangle used by the kingpin test.
export function loadingBay(){
  const w=830,h=3200,offset=6
  const canvas=document.createElement('canvas')
  canvas.width=w;canvas.height=h
  const ctx=canvas.getContext('2d')
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  const geo=new T.PlaneGeometry(w/100,h/100,8,22)
  const pos=geo.attributes.position
  for(let i=0;i<pos.count;i++){
    const l=pos.getX(i),d=bay.d+offset+pos.getY(i)
    const p=roadPoint(d,l,.038-.00117*l*l)
    pos.setXYZ(i,p.x,p.y,p.z)
  }
  const material=new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,toneMapped:false})
  const mesh=new T.Mesh(geo,material)
  mesh.name='Porto Stella · Freight bay 01'
  mesh.layers.set(1) // Asphalt layer, visible in mirrors without casting a shadow.
  mesh.visible=false
  mesh.renderOrder=2
  let painted,parking
  function paint(aligned,stage){
    painted=aligned
    parking=stage
    const color=aligned?'#30ff91':'#ffb320'
    const x=w/2+bay.l*100,y=h/2+offset*100,a=bay.width*50,b=bay.length*50
    ctx.clearRect(0,0,w,h)
    ctx.fillStyle='rgba(14,26,34,.69)'
    ctx.fillRect(0,y-b-90,w,2*b+180)
    ctx.fillStyle='#d1d4c8'
    for(const sign of [-1,1]){
      for(let i=0;i<15;i++){
        ctx.save()
        ctx.translate(20+i*58,y+sign*(b+56))
        ctx.transform(1,0,-.6,1,0,0)
        ctx.fillRect(-12,-22,24,44)
        ctx.restore()
      }
    }
    ctx.textAlign='center'
    ctx.fillStyle='#f5f5ec'
    ctx.font='bold 84px Arial'
    ctx.fillText('BAY',202,y-101)
    ctx.font='bold 246px Arial'
    ctx.fillText('01',202,y+134)
    ctx.fillStyle=color
    ctx.globalAlpha=.19
    ctx.fillRect(x-a,y-b,2*a,2*b)
    ctx.globalAlpha=1
    ctx.strokeStyle=ctx.shadowColor=color
    ctx.shadowBlur=45
    ctx.lineWidth=19
    for(let i=0;i<3;i++)ctx.strokeRect(x-a,y-b,2*a,2*b)
    ctx.shadowBlur=15
    ctx.lineWidth=13
    for(const z of stage?[]:[y+170,y+30,y-110,y-805,y-690]){
      ctx.beginPath()
      ctx.moveTo(x-85,z);ctx.lineTo(x,z+57);ctx.lineTo(x+85,z)
      ctx.stroke()
    }
    ctx.shadowBlur=0
    ctx.strokeStyle='#faffea'
    ctx.lineWidth=5
    ctx.strokeRect(x-a,y-b,2*a,2*b)
    if(stage){
      const zone=tractorZone
      const cx=w/2+zone.l*100,cy=y-(zone.d-bay.d)*100
      const left=cx-zone.width*50,top=cy-zone.length*50
      const glow=stage===2?'#2bff88':'#36e7ff'
      ctx.shadowColor=ctx.strokeStyle=ctx.fillStyle=glow
      ctx.globalAlpha=.25
      ctx.fillRect(left,top,zone.width*100,zone.length*100)
      ctx.globalAlpha=1
      ctx.lineWidth=16
      ctx.shadowBlur=35
      for(let i=0;i<3;i++)ctx.strokeRect(left,top,zone.width*100,zone.length*100)
      ctx.shadowBlur=8
      ctx.lineWidth=4
      ctx.strokeStyle=ctx.fillStyle='#f4ffff'
      ctx.strokeRect(left,top,zone.width*100,zone.length*100)
      ctx.font='bold 220px Arial'
      ctx.fillText('P',cx,cy-58)
      ctx.font='bold 70px Arial'
      ctx.fillText('TRUCK',cx,cy+60)
      ctx.fillText('PARKING',cx,cy+145)
      ctx.shadowBlur=0
    }
    map.needsUpdate=true
  }
  return {mesh,update(s){
    mesh.visible=!!s.contract&&s.d>bay.d-190
    if(!mesh.visible)return
    const stage=s.trailer.attached?0:tractorInside(s)?2:1
    if(painted!==s.contract.aligned||parking!==stage)paint(s.contract.aligned,stage)
  }}
}
