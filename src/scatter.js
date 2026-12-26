import {Matrix4,Quaternion,Euler,Vector3 as V} from 'three'
import {palmSite} from './palms.js'
import {bridgeApproach,stationGap,yardClearing} from './route.js'
import {biomeWeights} from './biomes.js'
import {signPocket} from './sign-sites.js'
import {cascadeClearing} from './falls-site.js'
import {streamStone} from './creek.js'
import {creekStart,creekEnd,drift,creekExtent,creekHead,creekWidth,CHUNK,TAU,blend,bridges,towns,tunnels,forests,ranges,random,noise,groundPoint,roadPoint,heading,grade,bank} from './route.js'

import {cuts} from './verge-ground.js'
import {underplant} from './underplant.js'
import {beds} from './bedding.js'
import {footholds} from './argine-sites.js'
export {cuts}
export const STRIDE=20
const crown=[[17.37,19.37],[18.54,19.09],[16.42,22.58],[11.125,22.224],[3.957,16.827]]

function sampler(){
  const cached=new Map()
  function vertex(d,s,i){
    const key=d*64+s*i+(s<0?-1:0)
    let p=cached.get(key)
    if(!p){
      p=groundPoint(d,cuts[i]*s)
      cached.set(key,p)
    }
    return p
  }
  return function plant(d,l,h=0){
    const s=l>0?1:-1,a=Math.abs(l),d0=Math.floor(d*.5)*2
    let i=0
    while(cuts[i+1]<a&&i<cuts.length-2)i++
    const f=s===1?i:i+1,k=f+s,v=(a-cuts[f])/(cuts[k]-cuts[f]),w=(d-d0)*.5
    const B=vertex(d0,s,k),D=vertex(d0+2,s,f)
    const p=new V()
    if(v+w<1){
      p.copy(vertex(d0,s,f)).multiplyScalar(1-v-w).addScaledVector(B,v).addScaledVector(D,w)
    }else{
      p.copy(vertex(d0+2,s,k)).multiplyScalar(v+w-1).addScaledVector(B,1-w).addScaledVector(D,1-v)
    }
    p.y+=h
    return p
  }
}

export function scatter(index){
  const start=index*CHUNK,end=start+CHUNK
  const rng=random(index*359+7878),u=(a,b)=>a+(b-a)*rng()
  const records=new Float32Array(3600*STRIDE)
  let n=0
  const habitat={},species=random(3911*index+63)
  // Select a species once for both the close mesh and distant crown.
  function speciesAt({alpine,forest,valley,coast}){
    const t=species()
    const fir=.87*alpine+.46*forest+.06*valley
    if(t<fir)return 3
    if(t<fir+.81*valley+.67*coast)return 4
    return species()<.52?1:species()<.56?0:2
  }
  const ground=sampler(),treeSites=[]
  const mat=new Matrix4(),q=new Quaternion(),e=new Euler(),dims=new V()
  function put(id,p,x,y,z,rot,bri=1,tint=1,tilt=0,roll=0,attr=0){
    if(n>=records.length)throw Error('Too many habitat instances')
    q.setFromEuler(e.set(tilt,rot,roll,'YXZ'))
    mat.compose(p,q,dims.set(x,y,z))
    mat.toArray(records,n)
    records[n+3]=attr
    records[n+16]=bri*tint
    records[n+17]=bri*(1.025-tint*.025)
    records[n+18]=bri*(1.18-.18*tint)
    records[n+19]=id
    n+=STRIDE
  }
  // Protect the survey envelopes of the final promenade and the high lift.
  const plaza=(d,l)=>l<0?d>=8882&&d<9132:yardClearing(d)&&l<75||stationGap(d)<51&&l<15
  function tree(d,l,id,h,a,far=false){
    if(!far&&habitat.coast&&Math.abs(l-palmSite(16*Math.round(d/16)))<2.5)return
    if(Math.abs(l)<24&&ranges(d,towns,7))return
    const p=ground(d,l,far?-.688:-.471)
    if(p.y<.28||l< -31||Math.abs(l)<10.4&&ranges(d,tunnels,14))return
    const scale=h/[17.37,17.39,20.26,20.5,14.92][id]
    // Keep low broadleaf branches outside the chase camera corridor.
    let girth=scale*u(.886,1.136)
    if(!far&&id<3)girth=Math.min(girth,(Math.abs(l)-2.85)/6.2)
    const b=u(.758,1.081)
    const autumn=id<3&&species()<habitat.forest*(id===1?.96:.61)
    const hue=autumn?u(1.85,2.74):u(.911,1.116)
    const phase=u(-3.7,3.7)
    // Gaps in the west canopy let shafts of sunlight cross the road.
    const clearance=Math.sin(d*.063+.019*l)+.418*Math.sin(.124*d-.098*l)
    if(l<0&&clearance>.714+.49*habitat.forest-.127*(far?1:0)&&blend(d,forests,76)>.083)return
    if(plaza(d,l)||cascadeClearing(d,l,3.8)||!far&&signPocket(d,l,1.33*girth,.88*girth)>.01)return
    if(l>0&&creekExtent(d)>.226&&l<creekWidth(d)+.21)return
    // The slipway and the sight line to the moored boats at Porto.
    if(d>=8660&&d<8886&&l<0)return
    // Keep tree trunks off the observatory terrace and the view from the bend.
    if(d>=2210&&d<2254&&l<0||d>=2166&&d<2211&&l>0&&l<13)return
    if(d>1060&&d<1220&&l<0)return
    if(d>1175&&d<1485&&Math.abs((p.x+21.69248)*.961262+(p.z+1158.70382)*.275637)<(d>1420?16:11))return
    // A trunk resting on a steep face can expose a whole root fan.
    // Test the footprint against the very same two triangles as the bank.
    if(!far){
      const r=(id===2?.729:id===0||id===1?.977:.393)*girth
      const floor=Math.min(ground(d,l-r).y,ground(d,l+r).y,ground(d-r,l).y,ground(d+r,l).y)
      p.y=Math.max(p.y-1.6,Math.min(p.y,floor+.008))
    }
    if(!far){
      put(id,p,girth,scale,girth,a,autumn?b*.841:b,hue,0,0,phase)
      treeSites.push(d,l,girth)
    }
    const [w,H]=crown[id]
    const view=roadPoint(d-60,1.3)
    const viewYaw=Math.atan2(view.x-p.x,view.z-p.z)
    const tile=(Math.round((viewYaw-a)*4/TAU)+32)%4+4*id
    put(17,p,girth*w,scale*H,scale,0,b*(autumn?.84:.941),hue,0,0,phase)
    records[n-STRIDE+7]=tile
    records[n-STRIDE+11]=far?1:0
    // The affine last row is available to the tree shader. Store the
    // exact station to keep long bends from shortening the incoming fade.
    records[n-STRIDE+15]=d
  }
  function outcrop(d,s,id,w,h,depth,yaw,offset,tilt,roll,b,g){
    // A tilted crag can overhang the abutment even with its origin on
    // dry ground. Include the eroded silhouette and inside-bend compression.
    if(ranges(d,bridges,bridgeApproach+1.8*Math.hypot(w,h,depth)))return
    // Align each angular boulder to the road, checking its scaled and
    // tilted box against the curb. Keep the low vertices below grade.
    const a=heading(d)
    const footprint=(w*1.14*Math.cos(yaw)+depth*1.073*Math.abs(Math.sin(yaw))+
      1.26*h*Math.abs(Math.sin(roll))*Math.cos(yaw)+1.21*h*Math.abs(Math.sin(tilt)*Math.sin(yaw)))
    let l=s*(offset+footprint)+(s>0&&id<9?creekExtent(d)*(creekWidth(d)-4.993):0)
    if(h>.25)l+=s*signPocket(d,l,1.24*depth+.6*w,footprint*.937)
    if(cascadeClearing(d,l,Math.min(5.5,depth)))return
    if(plaza(d,l)||s>0&&d>1269&&d<1286&&id<9)return
    if(s<0&&d>1060&&d<1220&&h>1.14)return
    const base=ground(d,l,-h*(s>0?.48:.411))
    const lower=ground(d,s*Math.max(4.619,Math.abs(l)-footprint*.679))
    if(base.y-lower.y>h*.823)base.y=lower.y+h*.716
    if(base.y+h<0)return
    put(id,base,w,h,depth,-a+yaw,b,g,tilt,roll)
  }
  for(const s of [-1,1]){
    for(let d=start+rng()*2.5;d<end;d+=u(1.52,3.72)){
      if(ranges(d,bridges,27)||ranges(d,tunnels,12)||ranges(d,towns,5))continue
      const wood=blend(d,forests,65),village=blend(d,towns,9)
      const near=s===1
      const rocks=near?.92:.4+wood*.48
      const {alpine,forest,valley,coast}=biomeWeights(d,habitat)
      // Stagger the dense canopy between the two belts. Keeping more of
      // the second row in the cheap crown pass limits leaf overdraw.
      const cover=.23*alpine+.81*forest+.51*valley+(near?.35:.086)*coast
      if(rng()<rocks&&village<.1){
        const w=u(.556,1.989)*(near?1:.687)
        const height=(near?u(.813,2.833)+w*.614:u(.541,1.791))*(1.-wood*.428)*(1+.24*alpine)
        outcrop(d,s,5+Math.floor(rng()*4),w,height,u(1.49,3.39),u(-.326,.31),u(4.73,5.435),u(-.21,.26),u(-.26,.131),u(.731,1.181),u(.933,1.094))
      }
      if(near&&village<.25&&rng()<.87-wood*.266){
        const w=u(2.237,4.611),hh=u(2.61,6.859)
        outcrop(d,s,5+Math.floor(rng()*4),w,hh,u(2.83,6.12),u(-.48,.346),u(5.376,7.167),u(-.36,.346),u(-.29,.061),u(.728,1.17),u(.913,1.061))
      }
      if(rng()<cover*(.35+.26*wood+.284*forest)*(1-village*.88)){
        tree(d,s*u(6.221,9.21),speciesAt(habitat),u(13.71,21.42)*(1-.29*alpine),u(0,TAU))
      }
      if(rng()<cover*(.31+.21*wood+.087*forest)*(1-village*.88)){
        tree(d,s*u(10.49,17.3),speciesAt(habitat),u(12.71,22.04),u(0,TAU))
      }
      if(village<.21){
        for(let i=0;i<5;i++){
          const b=u(.267,1.25)
          outcrop(d+u(-.927,.87),s,9+Math.floor(rng()*2),b*u(.36,.879),b*u(.228,.589),b*.661,u(-.895,.75),u(4.627,5.56),u(-.28,.246),u(-.275,.319),u(.66,1.173),1)
        }
      }
    }
    // A dense belt of lower-cost crowns beyond the immediate shoulder.
    for(let j=0;j<175;j++){
      const d=u(start,end)
      if(ranges(d,bridges,22)&&s<0)continue
      const l=s*(17+Math.pow(rng(),1.42)*104)
      const {alpine,forest,valley,coast}=biomeWeights(d,habitat)
      if(rng()>.76*forest+.16*alpine+.36*valley+(s>0?.32:.035)*coast)continue
      if(l>41&&rng()<alpine)continue
      tree(d,l,speciesAt(habitat),u(13.1,23.36),u(.31,5.286),true)
    }
    for(let j=0;j<548;j++){
      const d=u(start,end)
      const {alpine,valley,coast}=biomeWeights(d,habitat)
      if(rng()<.57*alpine+.27*valley+.37*coast)continue
      if(ranges(d,tunnels,6)||ranges(d,bridges,27)||ranges(d,towns,5))continue
      const layer=rng(),wood=blend(d,forests,54)
      const l=s*(4.626+u(.01,.365)+Math.pow(layer,2.2)*6.228)
      let id=rng()<.176+wood*.298?11:rng()<.67?12:15
      if(layer>.36&&rng()<.569)id=14
      if(layer<.486&&noise(d*.55,s*7)>.147&&rng()>.387+wood*.376)id=13
      const h=id===14?u(.783,1.927):id===12?u(.201,.614):id===13?u(.438,.853):u(.329,.893)
      const p=ground(d,l,-h*(id===11?.051:.129))
      const w=h*u(1.01,1.44)
      if(s>0&&creekExtent(d)>.25&&l>5.7&&l<creekWidth(d)-.32)continue
      if(plaza(d,l)||id===14&&Math.abs(d-12)<1.9&&s>0)continue
      const before=n
      put(id,p,w,h,w,u(0,TAU),u(.696,1.131),u(.91,1.141),u(-.216,.201),u(-.21,.21))
      if(h>.55&&signPocket(d,l,w*.63,w*.53)>.02){
        // Keep low flowers in the verge wherever the flower heads stay
        // below the sign face. Shrink taller plants instead of clearing a
        // wide bare triangle all the way down to the asphalt.
        const level=p.y-roadPoint(d,l).y
        const safe=Math.min(.751,1.016-level)
        if(safe<.267||id===14&&safe<.52)n=before
        else if(safe<h){
          const k=safe/h
          const j=before
          for(const dim of [0,1,2,4,5,6,8,9,10])records[j+dim]*=k
          records[j+13]+=(h-safe)*(id===11?.051:.129)
        }
      }
    }
    for(let j=0;j<49;j++){
      const d=u(start,end)
      if(ranges(d,tunnels,2)||ranges(d,bridges,7))continue
      const l=s*u(3.859,4.265),p=roadPoint(d,l,-.00117*l*l+.009)
      if(plaza(d,l))continue
      put(16,p,u(.49,1.01),1,u(.739,1.83),-heading(d),u(.76,1.136),1,grade(d),bank(d)-.00234*l)
    }
  }
  if(start<creekEnd&&end>creekStart){
    for(let i=start/2;i<end/2;i++){
      const {d,l,r,j,yaw,height,gloss}=streamStone(i)
      const ext=creekExtent(d)
      if(ext<.22||plaza(d,l))continue
      const p=roadPoint(d,l)
      p.y=creekHead(d)-.087-(1.-ext)*1.48
      put(j,p,r*.859,r*height,r*1.14,-heading(d)+yaw,gloss,.953,yaw*.386,.127)
    }
  }
  // Retain the surveyed fir and its exposed root bed above Lago di Sera.
  if(start<=592.53&&end>592.53)tree(592.53,-12.63,3,14.27,1.218)
  // A separate seed keeps the larger tree and rock survey invariant.
  const blades=random(index*557+1687)
  for(const s of [-1,1]){
    for(let i=0;i<205;i++){
      const d=start+CHUNK*(i+blades())/205
      if(ranges(d,bridges,24)||ranges(d,tunnels,5)||ranges(d,towns,6))continue
      const a=4.811+.163*blades()+blades()**2*1.684
      const l=s*a,wood=blend(d,forests,54)
      if(plaza(d,l)||s>0&&creekExtent(d)>.14&&a>5.647||drift(d,l)>.087)continue
      const bunch=noise(d*.297,s*28.76+a*.956)
      if(blades()>.755+bunch*.258-wood*.276)continue
      const width=.43+blades()*.516,height=(.126+blades()*.259)*(.91+.16*bunch)
      const plant=ground(d,l,-.018-height*.071)
      const flowers=noise(d*.18,l*.47)>.126&&wood<.326?blades():0
      put(23,plant,width,height,width,blades()*TAU,.684+.446*blades(),.869+.335*blades(),0,0,flowers)
    }
  }
  underplant(index,ground,put)
  beds(index,ground,put)
  footholds(index,ground,(id,frame,bri,tint)=>{
    if(n>=records.length)throw Error('Too many habitat instances')
    frame.toArray(records,n)
    records[n+16]=bri*tint
    records[n+17]=bri*(1.025-tint*.025)
    records[n+18]=bri*(1.18-.18*tint)
    records[n+19]=id
    n+=STRIDE
  },treeSites)
  return records.slice(0,n)
}
