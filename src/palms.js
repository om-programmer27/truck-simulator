import {Vector3} from 'three'
import {biomeWeights} from './biomes.js'
import {bridges,groundPoint,random,ranges,TAU,towns,tunnels} from './route.js'
import {signPocket} from './sign-sites.js'

// An even station and a sampled bank column put every trunk on a mesh vertex.
// Keep each crown in its road packet, including the distant silhouette.
export function palmSite(d){
  if(d%16||d<18750||d>=23880||ranges(d,bridges,24)||ranges(d,towns,10)||ranges(d,tunnels,18))return 0
  const rng=random(d*71)
  if(rng()>.74*biomeWeights(d).coast)return 0
  const l=rng()<.56?-7.19:7.19
  return signPocket(d,l,3,1.4)>.01?0:l
}

export function palms(batch,start,end){
  const first=batch.idx.length
  for(let d=start;d<end;d+=2){
    const l=palmSite(d)
    if(!l)continue
    const root=groundPoint(d,l,-.68)
    const rng=random(d+725),height=10+5*rng(),lean=.48+rng()
    const center=t=>root.clone().add(new Vector3(Math.sign(l)*lean*t*t,height*t,.42*t))
    let last
    for(const t of [0,.13,.49,.82,.97,1]){
      const radius=t===0?.42:t===1?.39:.26-.09*t
      const ring=[]
      for(let j=0;j<7;j++){
        const a=TAU*j/7
        ring.push(center(t).add(new Vector3(Math.cos(a)*radius,0,Math.sin(a)*radius)))
      }
      if(last)for(let j=0;j<7;j++){
        const k=(j+1)%7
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
      for(let j=0;j<6;j++){
        const t=j/6,u=(j+1)/6
        const width=.043+.37*Math.sin(Math.PI*(t+.08))
        for(const s of [-1,1]){
          batch.face(tip(t,0),tip(u,0),tip(Math.min(1,u+.092),s*width*.74),tip(t+.145,s*width),ink,.038)
        }
      }
    }
  }
  for(let j=first;j<batch.idx.length;j++)batch.contour.push(batch.idx[j])
}
