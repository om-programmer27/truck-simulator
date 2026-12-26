import * as T from 'three'
import {bay,tractorZone,tractorInside} from './freight.js'
import {Batch} from './road.js'
import {heading,pavementPoint,yard,yardBoundary} from './route.js'

const {start,end,entry,exit,inner,outer,edge,flare}=yard
const steel=[.107,.145,.174],zinc=[.44,.49,.51],concrete=[.53,.51,.46]
const amber=[1,.54,.056],white=[.93,.91,.82],black=[.042,.055,.067]

// Use the road's two-metre seam, asphalt shader, tyre shadows and rain.
export function yardPaving(){
  const deck=new Batch()
  for(let d=entry;d<=end;d+=2){
    const left=d<=exit-6?edge:d>=exit?inner:edge+(inner-edge)*(d-exit+6)/6
    // Split the first row of the yard at the return of the entrance wall.
    const w=d<start?edge+(flare-edge)*(d-entry)/(start-entry):flare
    for(let i=0;i<=8;i++){
      const x=left+(w-left)*i/8
      const j=deck.vertex(pavementPoint(d,x),x,d,[0,0,0])
      if(i&&d>entry)deck.quad(j-10,j-9,j,j-1)
    }
  }
  const first=deck.pos.length/3
  for(let d=start;d<=end;d+=2){
    for(const x of [flare,outer]){
      const j=deck.vertex(pavementPoint(d,x),x,d,[0,0,0])
      if(x===outer&&j>first+1)deck.quad(j-3,j-2,j,j-1)
    }
  }
  return deck
}

function structures(){
  const b=new Batch()
  const box=(l,d,h,w,len,tall,color,spec=.09,glow=0)=>
    b.box(pavementPoint(d,l,h),w,tall,len,heading(d),color,spec,glow)
  // Concrete retaining plinth, yellow edge band, steel uprights and rails.
  for(let k=1;k<yardBoundary.length-2;k++){
    const [x,d]=yardBoundary[k],[xx,dd]=yardBoundary[k+1]
    const count=Math.ceil(Math.hypot(xx-x,dd-d)/3.2)
    const at=(i,h)=>pavementPoint(d+(dd-d)*i/count,x+(xx-x)*i/count,h)
    for(let i=0;i<count;i++){
      const a=at(i,0),c=at(i+1,0),mid=a.clone().lerp(c,.5)
      const yaw=Math.atan2(c.x-a.x,a.z-c.z),len=a.distanceTo(c)
      const beam=(h,w,size,color)=>b.box(mid.clone().setY(mid.y+h),w,size,len,yaw,color)
      beam(-.09,.44,1.64,concrete)
      beam(.74,.47,.13,i%2?black:amber)
      if(k!==1&&k!==6){
        b.box(at(i,1.48),.091,1.48,.091,yaw,steel,.41)
        for(const h of [1,1.52,2.14])beam(h,.066,.069,zinc)
        for(let j=1;j<8;j++)b.box(at(i+j/8,1.43),.029,1.27,.029,yaw,steel)
      }
    }
  }
  // Corrugated freight boxes, corner castings, door bars and ID plates.
  const colors=[[.68,.16,.075],[.071,.29,.38],[.83,.54,.118],[.154,.44,.38],[.68,.69,.65]]
  function container(x,d,z,id){
    const color=colors[id%colors.length],rib=color.map(v=>v*.72)
    box(x,d,z+1.31,2.44,12.1,2.58,color)
    for(const h of [.09,2.54])box(x,d,z+h,2.5,12.18,.14,rib)
    for(let i=-18;i<=18;i++)box(x-1.224,d+i*.314,z+1.3,.084,.131,2.32,rib)
    for(const s of [-1,1]){
      box(x+s*1.18,d-6.04,z+1.3,.12,.15,2.6,rib)
      box(x+s*.58,d-6.063,z+1.3,1.1,.04,2.25,rib)
      for(const bar of [.23,.88])box(x+s*bar,d-6.107,z+1.3,.048,.064,2.38,zinc,.63)
    }
    box(x-1.29,d-4.45,z+1.94,.046,1.63,.52,white)
  }
  for(let i=0;i<5;i++)for(let j=0;j<[2,1,3,2,1][i];j++)
    container(54,start+7+12.4*i,2.62*j,i+2*j)

  for(const [x,d] of [[inner+.4,exit],[inner+.4,end-1.5],[51.6,start+.6],[51.6,end-1.5],[32,start+.6],[32,end-1.5]]){
    box(x,d,.65,.6,.6,1.3,concrete)
    box(x,d,6,.18,.18,11,steel,.47)
    box(x,d,11,3.3,.21,.16,zinc)
    for(const offset of [-1.18,-.39,.39,1.18]){
      box(x+offset,d,11.42,.73,.54,.72,steel)
      box(x+offset,d,11.42,.64,.57,.56,[.84,.95,1],.35,2.1)
      box(x+offset,d,11.04,.59,.5,.045,white,.12,1.7)
    }
  }
  for(const x of [23,31])box(x,start+.32,3.3,.22,.22,6.6,steel)
  box(27,start+.32,5.4,10,.36,2.7,steel)
  // Close the exposed sides beneath the container row down to the cut.
  box(54,start+.12,-.35,4,.24,.72,concrete)
  box(33,end-.12,-.35,46,.24,.72,concrete)
  for(let d=start+1;d<end;d+=2)box(outer-.13,d,-.35,.26,2.1,.72,concrete)
  return b
}

function batchMesh(batch,material,road=false){
  const geo=new T.BufferGeometry()
  for(const [attr,values,size] of [['position',batch.pos,3],['tone',batch.tone,3],['uv',batch.uv,2]])
    geo.setAttribute(attr,new T.Float32BufferAttribute(values,size))
  if(!road)geo.setAttribute('enamel',new T.BufferAttribute(new Uint8Array(4*batch.pos.length/3),4,true))
  geo.setIndex(batch.idx)
  geo.computeVertexNormals()
  const mesh=new T.Mesh(geo,material)
  if(road){mesh.layers.set(1);mesh.renderOrder=-3}
  return mesh
}

function decal(root,x,d,w,h,scale,vertical=false){
  const canvas=document.createElement('canvas')
  canvas.width=w*scale;canvas.height=h*scale
  const ctx=canvas.getContext('2d')
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  const mesh=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({
    map,transparent:true,depthWrite:false,toneMapped:false
  }))
  mesh.position.copy(pavementPoint(d,x,vertical?5.4:.026))
  mesh.rotation.set(vertical?0:-Math.PI/2,-heading(d),0,'YXZ')
  mesh.layers.set(1)
  mesh.renderOrder=2
  root.add(mesh)
  ctx.translate(canvas.width/2,canvas.height/2)
  ctx.scale(scale,scale)
  ctx.textAlign='center'
  ctx.textBaseline='middle'
  return {mesh,ctx,map}
}

// Use full-size glyph metrics before scaling back to metres. Some
// browsers round fractional CSS pixel advances to whole pixels.
function lettering(c,text,size,x,y,maxWidth){
  c.save()
  c.translate(x,y)
  c.scale(.01,.01)
  c.font='900 '+Math.round(100*size)+'px Arial'
  c.fillText(text,0,0,maxWidth*100)
  c.restore()
}

function arrow(c,x,y,angle){
  c.save()
  c.translate(x,y)
  c.rotate(angle)
  c.beginPath()
  c.moveTo(0,-2);c.lineTo(1.03,.2);c.lineTo(.33,.12);c.lineTo(.33,2)
  c.lineTo(-.33,2);c.lineTo(-.33,.12);c.lineTo(-1.03,.2)
  c.fill()
  c.restore()
}

function markings(root){
  const {ctx:c}=decal(root,27,start+.1,10,2.6,96,true)
  c.fillStyle='#103445'
  c.fillRect(-5,-1.3,10,2.6)
  c.fillStyle='#ffbd32'
  c.fillRect(-5,.92,10,.38)
  c.fillStyle='#fff9e8'
  lettering(c,'PORTO STELLA',1.08,0,-.54,9.15)
  lettering(c,'HARBOR FREIGHT TERMINAL',.54,0,.44,9.15)
  const {ctx:inbound}=decal(root,12,entry+19,5,10,64)
  inbound.fillStyle='#ffca52'
  arrow(inbound,0,0,.54)

  const {ctx:g}=decal(root,31,bay.d,40,60,32)
  g.fillStyle='rgba(255,215,92,.88)'
  g.fillRect(17.9,-29,.14,58)
  for(const side of [-1,1]){
    for(let i=0;i<34;i++){
      g.save()
      g.translate(-10+i*.84,side*27.7)
      g.rotate(.57)
      g.fillRect(-.12,-.93,.24,1.86)
      g.restore()
    }
  }
  g.fillStyle='#f2edd4'
  for(let y=-24;y<27;y+=3)g.fillRect(-8,y,.15,1.42)
  for(let i=0;i<=4;i++)g.fillRect(-4+i*5,13,.14,12)
  g.fillRect(-4,25,20,.14)
  for(let i=0;i<4;i++)lettering(g,'0'+(i+2),1.4,-1.5+i*5,23,3)
  for(const [x,y,angle] of [[-14,20,0],[-14,15,0],[-6,-12,Math.PI/2],[1,-12,Math.PI/2],[8,-12,Math.PI/2]]){
    arrow(g,x,y,angle)
  }
}

function slot(root,zone,parking){
  const {mesh,ctx:c,map}=decal(root,zone.l,zone.d,8,18,80)
  const w=zone.width,h=zone.length
  mesh.name=parking?'Tractor Parking':'BAY 01'
  let previous
  return stage=>{
    if(previous===stage)return
    previous=stage
    const color=stage===2?'#38ff94':stage===1?parking?'#37e6ff':'#ffb329':'#eee9d6'
    c.clearRect(-4,-9,8,18)
    c.fillStyle='rgba(14,26,34,.53)'
    c.fillRect(-w/2-.46,-h/2-.45,w+.92,h+.9)
    c.strokeStyle=c.shadowColor=c.fillStyle=color
    c.globalAlpha=stage?.23:.07
    c.fillRect(-w/2,-h/2,w,h)
    c.globalAlpha=1
    c.shadowBlur=stage?35:0
    c.lineWidth=.2
    for(let i=0;i<3;i++)c.strokeRect(-w/2,-h/2,w,h)
    c.shadowBlur=0
    c.fillStyle='#fffce9'
    lettering(c,parking?'P':'BAY',parking?2.6:1.22,0,-1.3,w-.6)
    lettering(c,parking?'TRUCK':'01',parking?.88:2.55,0,.73,w-.55)
    lettering(c,parking?'PARKING':'TRAILER',.71,0,2.41,w-.55)
    for(let sign of [-1,1])for(let i=-3;i<=3;i++){
      c.save()
      c.translate(i*.6,sign*(h/2+.84))
      c.rotate(.48)
      c.fillRect(-.13,-.26,.26,.52)
      c.restore()
    }
    if(!parking){
      c.lineWidth=.19
      for(const y of [-7.9,-6.8]){
        c.beginPath()
        c.moveTo(-.96,y);c.lineTo(0,y+.58);c.lineTo(.96,y);c.stroke()
      }
    }
    map.needsUpdate=true
  }
}

export function loadingBay(materials){
  const mesh=new T.Group()
  mesh.name='Porto Stella · Harbor Freight Terminal'
  mesh.add(batchMesh(yardPaving(),materials.road,true),batchMesh(structures(),materials.hard))
  markings(mesh)
  const trailer=slot(mesh,bay,false),tractor=slot(mesh,tractorZone,true)
  return {mesh,update(s){
    mesh.visible=s.d>entry-460
    if(!mesh.visible)return
    const active=!!s.contract,park=active&&!s.trailer.attached
    trailer(!active?0:s.contract.aligned?2:1)
    tractor(!park?0:tractorInside(s)?2:1)
  }}
}
