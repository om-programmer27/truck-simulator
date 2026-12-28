import {ZONE,biomes,biomeWeights} from './biomes.js'
import {Vector3, MathUtils} from 'three'
export const {clamp,lerp}=MathUtils
export const mix=lerp
export const TAU=Math.PI*2
export const STAGE=ZONE, LENGTH=STAGE*biomes.length, CHUNK=80, PAVE=4.25, RAIL=4.68
const places=['Passo delle Aquile','Bosco Verde','Val di Rocca','Costa d’Oro']
export const sections=biomes.map(({start,name},i)=>({start,name:places[i],label:name}))
export const finishName='Porto Stella'
// Straight approaches between the forest switchbacks and above the coast.
export const fuelSites=[3466,7000]
export const stationGap=d=>Math.min(Math.abs(fuelSites[0]-d),Math.abs(fuelSites[1]-d))
export const forecourt=d=>smooth(48,20,stationGap(d))
export const rightKerb=d=>PAVE+.135+5*forecourt(d)
export const pumpAt=(d,l)=>stationGap(d)<=7&&Math.abs(l-6.9)<=2.1
export const tunnels=[[312,720],[2856,3016],[5800,5944],[7960,8152]]
export const bridges=[[1832,2144],[5104,5456],[7520,7704],[8592,8792]]
// The four retained surveys in bridges.bin use layouts 6, 5, 9 and 10
// from art/bridges.py. The tapered footways extend past both span joints.
export const bridgeApproach=24
export const deckWidths=[6.39,6.63,6.76,7.83]
export const deckMargins=[.31,.427,.427,.954]
export const towns=[[6112,6320],[8232,8472]]
export const creeks=[[3240,4160]]
export const forests=[[190,278],[802,1020],[2152,2800],[3040,4504],[4672,4856],[5504,5672],[6448,6656],[7064,7304]]
export const ranges=(d,arr,pad=0)=>{
  for(let i=0;i<arr.length;i++){
    const a=arr[i]
    if(d<a[0]-pad)return null
    if(d<=a[1]+pad)return a
  }
  return null
}
export function smooth(a,b,x){
  const f=clamp((x-a)/(b-a),0,1)
  return f*f*(3-2*f)
}
export function blend(d,list,pad){
  const m=ranges(d,list,pad)
  return m?smooth(-pad,0,Math.min(d-m[0],m[1]-d)):0
}
export function random(seed){
  let x=seed|0
  return ()=>{
    x=x+0x6d2b79f5|0
    let t=Math.imul(x^x>>>15,1|x)
    t=t+Math.imul(t^t>>>7,61|t)^t
    return ((t^t>>>14)>>>0)/4294967296
  }
}
function hash(i){
  let k=Math.imul(i^0x51b7028f,0x68e31da4)
  k=Math.imul(k^(k>>>14),0x1b56c4e9)
  return ((k^k>>>13)>>>0)/2147483648-1
}
export function noise(x,z){
  const i=Math.floor(x),j=Math.floor(z),fx=smooth(0,1,x-i),fz=smooth(0,1,z-j)
  const k=i+j*9311
  return mix(mix(hash(k),hash(k+1),fx),mix(hash(k+9311),hash(k+9312),fx),fz)
}
export const stageAt=d=>clamp(Math.floor(d/STAGE),0,sections.length-1)
export function timeStr(t){
  if(!(t>=0)||!Number.isFinite(t))return '–:––.–––'
  const ms=Math.floor(t*1000+1e-6)
  return String(Math.floor(ms/60000)).padStart(2,'0')+':'+String(Math.floor(ms/1000)%60).padStart(2,'0')+'.'+String(ms%1000).padStart(3,'0')
}
// All world queries share the same arc length table. Positive offset is the uphill shoulder.
const pad=1600, size=LENGTH+pad*2+10
const X=new Float64Array(size), Z=new Float64Array(size), Y=new Float64Array(size),
      A=new Float64Array(size), K=new Float64Array(size), S=new Float64Array(size), B=new Float64Array(size)
const elevation=[
  [-1700,206],[-500,267],[-60,289],[380,322],[700,338],[1440,354],[2000,326],[2300,301,-48/880],
  [2720,276],[3160,248],[3500,222],[3810,196],[4190,174],[4600,185],
  [5180,217],[5600,198,50/1320],[5820,204],[6290,178],[6720,147],[7040,119,-52/1100],
  [7540,83],[8010,75],[8400,47],[8870,58],[9180,65],[10700,72]
]
// Keep the fine vertical profile of each surveyed viaduct and its approaches.
function relief(d){
  return 1.55*Math.sin(.019*d+.16)+.8*Math.sin(.0083*d+.51)+.117*Math.sin(d*.047)
}
function sampleSpline(points,d,i){
  const [a,y]=points[i], [b,t]=points[i+1], [c,r]=points[Math.max(0,i-1)], [e,q]=points[Math.min(i+2,points.length-1)]
  const f=(d-a)/(b-a)
  // Optional surveyed grades lock the approach tangents where a new climb joins a deck.
  const m0=(points[i][2]??(t-r)/(b-c))*(b-a),m1=(points[i+1][2]??(q-y)/(e-a))*(b-a)
  return mix(y,t,f*f*(3-2*f))+f*(1-f)*((1-f)*m0-f*m1)
}
// Retain the pass switchbacks, forest bends, valley colonnade and final
// coastal approach at their original radii. Long tangents join the surveys.
const nodes=[
  [-1700,0],[-1364.2509,-0.3382123],[-1276.826,0.5360365],[-1164.3403,0.4186194],
  [-1065.6757,-0.5680273],[-991.686,-0.4173969],[-954.1156,-0.39444],[-875.818,0.3009237],
  [-684.5209,-0.7126918],[-540.4795,0.727722],[-446.9718,-0.2073548],[-346.1455,-0.0239815],
  [-207.6202,0.4559234],[-108.8591,0.1119405],[-23.6254,-0.0985712],[4.8474,-0.0931497],
  [148.6188,-0.0232504],[214.7091,0.3720193],[341.4515,-0.379755],[480.5126,0.6678863],
  [617.4393,0.066253],[703.5729,-0.3621422],[786.657,0.3021487],[850.4506,-0.1880799],
  [883.4768,-0.1777355],[985.15,0.4924509],[1096.7906,-0.8056953],[1182.8672,-0.4954856],
  [1222.5054,-0.4682339],[1329.6332,0.7083936],[1449.0307,-0.6799493],[1547.4942,0.4649754],
  [1675.6749,-0.4895464],[1777.7967,0.6979169],[1863.1208,-0.2942238],[1916.9797,-0.2780415],
  [2007.9871,0.7801847],[2134.4055,-0.6897964],[2165.0906,-0.6518576],[2272.0989,0.592425],
  [2453.7637,0.4601908],[2488.7552,0.4348803],[2610.8876,-0.2072427],[2768.6001,-0.3445404],
  [2878.8432,0.5897235],[2994.6578,0.0524618],[3044.9774,0.0495764],[3238.7128,-0.1304989],
  [3343.4707,0.4464762],[3466.6566,-0.4841029],[3593.359,0.5896459],[3622.1466,0.5572153],
  [3754.9152,-0.3084305],[3957.1758,0.5468253],[4084.5731,0.1999338],[4198.234,-0.6229298],
  [4287.7663,-0.4833894],[4383.2963,0.4094139],[4530,-.19],[4640,.21],
  [4751.35,-0.1828682],[4916.3921,0.3430572],[5085.1102,-0.2217489],[5212.4231,0.3411016],
  [5311.8017,-0.5123494],[5492.9953,-0.3712817],[5635.7491,-0.3382123],[5723.174,0.5360365],
  [5835.6597,0.4186194],[5934.3243,-0.5680273],[6008.314,-0.4173969],[6045.8844,-0.39444],
  [6140,0.39],[6250,0.41],[6410,-0.49],[6620,-0.48],
  [6740,0.13],[6814.7941,0.3925768],[6932.8912,-0.2363046],[6967.4608,-0.2233079],
  [7049.7142,-0.1751483],[7156.3514,0.5347654],[7281.902,-0.2074059],[7316.7674,-0.1959986],
  [7441.2052,0.5503916],[7550.6266,-0.3559293],[7739.8599,0.4950363],[7921.2928,-0.4993482],
  [8065.8307,0.5496405],[8172.3469,-0.1585224],[8256.8257,0.3167824],[8352.4527,-0.2694539],
  [8403.097,-0.2546339],[8518.7323,0.3136405],[8559.5956,0.2963902],[8719.3922,-0.5167772],
  [8819.375,0.0036796],[8937.398,-0.2519944],[9027.7171,-0.2736442],[9072.2918,-0.2585938],
  [9158.5178,0.3884196],[9242.3754,-0.1739263],[9348.0431,0.2831199],[9452.9741,-0.279287],
  [9536.7088,0.4210466],[9626.782,-0.3904236],[9715.5495,-0.0491127],[9826.1006,0.2958552],
  [9913.3342,-0.4643322],[9948.5708,-0.4387939],[10081.3366,0.6340504],[10216.6549,-0.5850329],
  [10327.2874,-0.4969455],[10440.5799,0.4697568],[10555.2224,-0.3732889],[10766.2063,0.0694548]
]
async function buildPath(){
  let gi=0,hi=0
  // Other modules read the completed survey during initialization.
  // Yield only on the UI thread, before publishing any route queries.
  for(let i=0;i<size;i++){
    if(i&&i%3072===0&&typeof document!=='undefined')await new Promise(resolve=>setTimeout(resolve,0))
    const d=i-pad
    while(d>nodes[gi+1][0])gi++
    while(d>elevation[hi+1][0])hi++
    A[i]=sampleSpline(nodes,d,gi)
    const ripple=d<4500?mix(relief(d+16000),relief(d+9000),smooth(2400,4400,d))
      :mix(relief(d+9000),relief(d+15000),smooth(5600,6700,d))
    Y[i]=sampleSpline(elevation,d,hi)+ripple
    if(i>0){
      const theta=(A[i-1]+A[i])*.5
      const len=Math.sqrt(1-(Y[i]-Y[i-1])**2)
      X[i]=X[i-1]+Math.sin(theta)*len;Z[i]=Z[i-1]-Math.cos(theta)*len
    }
  }
  for(let i=1;i<size-1;i++){
    S[i]=(Y[i+1]-Y[i-1])*.5
    K[i]=(A[i+1]-A[i-1])*.5
    B[i]=clamp((A[Math.min(size-1,i+15)]-A[Math.max(0,i-15)])*-.114,-.065,.065)
  }
  const ox=X[pad],oz=Z[pad]
  for(let i=0;i<size;i++){X[i]-=ox;Z[i]-=oz}
}
await buildPath()
const get=(data,d)=>{const a=clamp(d+pad,1,size-3),i=Math.floor(a);return mix(data[i],data[i+1],a-i)}
export const heading=d=>get(A,d), grade=d=>get(S,d), altitude=d=>get(Y,d), curve=d=>get(K,d), bank=d=>get(B,d)
export function roadPoint(d,l=0,h=0,target=new Vector3()){
  const a=heading(d)
  return target.set(get(X,d)+l*Math.cos(a),get(Y,d)+h+l*bank(d),get(Z,d)+l*Math.sin(a))
}
// Porto Stella. Stations and lateral limits are shared by the paving,
// clearance survey, collision edges and delivery targets.
export const yard=Object.freeze({
  entry:LENGTH-56,exit:LENGTH-14,start:LENGTH-32,end:LENGTH+32,
  edge:4.585,inner:10,outer:56,flare:20,y:Math.round(altitude(LENGTH)*32)/32
})
// Follow the right-hand boundary in driving order. The strip behind
// the outer wall is reserved for container stacks and mast foundations.
export const yardBoundary=[
  [4.385,yard.entry-20],[4.385,yard.entry],[yard.flare,yard.start],
  [yard.outer-4,yard.start],[yard.outer-4,yard.end-1],
  [yard.inner,yard.end-1],[yard.inner,yard.exit-6],
  [4.385,yard.exit],[4.385,yard.end+20]
]
export const yardClearing=d=>d>=yard.entry-14&&d<=yard.end+18
export const yardEntrance=d=>d>=yard.entry&&d<yard.exit
export const onApron=(d,l)=>l>=yard.edge&&yardClearing(d)
export function pavement(d,l){
  const y=altitude(d)+l*bank(d)-.00117*l*l
  return onApron(d,l)?mix(y,yard.y,smooth(yard.edge,yard.inner,l)):y
}
export function pavementPoint(d,l,h=0,target){
  const p=roadPoint(d,l,0,target)
  p.y=pavement(d,l)+h
  return p
}
export const pavementGrade=(d,l)=>onApron(d,l)?
  (pavement(d+.1,l)-pavement(d-.1,l))*5:grade(d)
export const pavementBank=(d,l)=>onApron(d,l)?
  (pavement(d,l+.1)-pavement(d,l-.1))*5:bank(d)

export function direction(d,target=new Vector3()){
  const a=heading(d)
  return target.set(Math.sin(a),grade(d),-Math.cos(a)).normalize()
}
export function sidePoint(d,l,h=0,target=new Vector3()){
  const limited=clamp(l,-32,32)
  roadPoint(d,limited,h,target)
  target.x+=l-limited
  return target
}
export const creekStart=creeks[0][0]-32, creekEnd=creeks.at(-1)[1]+32
export const creekExtent=d=>blend(d,creeks,31)
export const creekWidth=d=>10.84+1.38*noise(d*.034,932)+.516*noise(d*.093,388)
// Sample the longitudinal profile through a monotone warp. Closely
// spaced contours form little pools and rapids without reversing the flow.
export const creekHead=d=>altitude(d+1.538*Math.sin(.45*d)+.171*Math.sin(1.34*d))-.388+bank(d)*5.25
// Uneven banks left by the plough. Their height also controls the snow
// coverage in the ground material. Keep the kerbs and bridge joints clear.
export function drift(d,l){
  if(d<816||d>1160)return 0
  const width=Math.abs(l)
  if(width<4.53||width>8.38)return 0
  const verge=smooth(4.53,5.25,width)*(1-smooth(5.41,8.38,width))
  const line=smooth(816,910,d)*(1-smooth(1040,1160,d))*(1-blend(d,bridges,35))
  const pile=noise(d*.056,Math.sign(l)*8+.047*width)+.313*noise(d*.311,l*.651)
  return (.023+.287*smooth(-.223,.794,pile))*line*verge
}
// Above the surveyed shoulders raise granite ridges or cut benches into
// the hillside. Both the worker and distant mesh use this same profile.
const slopeWeights={}
function ridge(d,l,y){
  if(l<=32)return y
  const {alpine,valley}=biomeWeights(d,slopeWeights)
  if(alpine){
    const peak=166+71*noise(d/181,l/93)+32*noise(d/55,l/38)+13*noise(d/12,l/16)
    y+=alpine*smooth(32,142,l)*peak
  }
  if(valley){
    const shelf=altitude(d)+24+6*noise(d/110,7)+2*noise(d/28,l/43)
    const benches=11*smooth(41,46.6,l)+14*smooth(59.7,66,l)+18*smooth(88,97,l)+25*smooth(121,135,l)
    y=mix(y,shelf+benches,valley*smooth(32,41,l)*(1-smooth(135,250,l)))
  }
  return y
}
// Work in banked spline coordinates, including the crown. Carry the cap
// through the next lateral grid column and one extra row at each end so
// the chords of the coarser reflection and skyline meshes also clear.
export function clearBridge(d,l,y,rowPitch=2){
  const x=Math.abs(l)
  if(x>=16.58)return y
  const end=bridgeApproach+rowPitch
  const span=ranges(d,bridges,end+6)
  if(!span)return y
  const gap=Math.max(span[0]-d,d-span[1])
  const weight=smooth(end+6,end,gap)*smooth(16.58,11.02,x)
  const deckY=altitude(d)+bank(d)*l-.00117*l*l
  return mix(y,Math.min(y,deckY-1.65),weight)
}
export function terrainHeight(d,l){
  if(l< -32){
    // Continue the road section down to the actual water level. The old
    // profile resumed climbing offshore and was cut off at a constant
    // offset, leaving angular yellow wedges across the mouth of a bay.
    if(l<=-166)return -7
    const edge=terrainHeight(d,-32)
    if(edge<0)return -7
    const wood=blend(d,forests,76)
    const broad=noise(d*.0082,62.59),bay=noise(d*.021,19.36)
    const span=clamp(7+Math.pow(edge,.863)*1.32+wood*18+broad*18+bay*9,13,142)
    const x=-l-32
    const along=noise(d*.052,x*.039)+.47*noise(d*.119,x*.092)
    const f=(x+smooth(0,22,x)*(along*4.32+2.35*noise(d*.155,x*.182)))/span
    const rough=(3.47*along+7.82*broad+4.31*bay+2.64*noise(d*.029,x*.031))*smooth(0,13,x)
    // Shadowed ribs alternate with lower coves. Even in heavily wooded
    // areas the outermost points meet the lake on an irregular contour.
    const rib=1.-Math.abs(noise(.034*d+x*.006,x*.032))
    // Vertical curtains at the end of a gallery used to read as straight
    // triangular ramps across the lake. Interleave a short crest, steeper
    // joint faces and a longer foot of loose stone. The surface still
    // shares its first point with the regularly spaced verge survey.
    const cap=smooth(47,108,edge)
    const fault=noise(d*.031+x*.014,104.31+x*.022)
    const offset=.107*cap*fault+.041*noise(d*.137,x*.053)
    const front=f+offset*smooth(0,.26,f)
    const scar=.221*smooth(-.04,.261,front)+.493*smooth(.192,.424,front)+
               .213*smooth(.373,.767,front)+.073*smooth(.61,.931,front)
    const fall=mix(f,scar,.802*cap*smooth(0,7,x))
    const fluting=(rib-.558)*6.7+noise(d*.162,x*.263)*2.61
    const base=rough*(1.-smooth(.78,1.08,f))
    const shoulder=smooth(0,.157,f)*(1.-smooth(.54,1.,f))
    const y0=edge*(1.-fall)+base+shoulder*(rib*7.9-6.+cap*fluting*1.72)
    return mix(clamp(y0,-7,Math.max(6,edge+3)), -7, smooth(107,134,x))
  }
  const a=Math.max(0,Math.abs(l)-PAVE)
  const rocky=(noise(d/21,l/9)+.55*noise(d/7,l/3)+.2*noise(d/2,l/1.26))*Math.min(3.1,.07+a*.128)
  const village=blend(d,towns,32)
  const wood=blend(d,forests,76)
  const cliff=blend(d,tunnels,35)
  const gradeBias=bank(d)*clamp(l,-32,32)
  let height
  if(l>0){
    const strength=.87+.31*Math.cos(d*.021)+.56*noise(d/83,15)
    height=.043+Math.max(0,a-.95)*(.78+.36*strength)*Math.max(.16,strength)
    height+=rocky+.14*noise(d*.24,l*.2)
    height+=smooth(.6,10,a)*cliff*11.6
    height=mix(height,Math.max(0,a-14)*1.07+.01+rocky*.16,village)
    if(d>creekStart&&d<creekEnd&&l<21){
      const ext=creekExtent(d)
      if(ext>0){
        const end=creekWidth(d)
        const channel=smooth(5.03,6.55,l)*(1-smooth(end-1.62,end+.57,l))
        const flood=creekHead(d)-altitude(d)-gradeBias-.44+rocky*.212
        const rise=.113+Math.max(0,l-end)*(.87+strength*.722)+rocky*.678
        const slope=mix(rise,height,smooth(end+2.35,20.,l))
        height=mix(height,mix(slope,flood,channel),ext*smooth(4.93,5.51,l))
      }
    }
  }else{
    const slope=1.09+.35*noise(d*.009,52)
    height=.01-Math.max(0,a-1.11)*slope+rocky
    height=mix(height,Math.max(0,a-1.32)*(.35+noise(d*.019,42)*.32)+rocky*1.29,wood*.98)
    height=mix(height,.01+rocky*.11-Math.max(0,a-14)*1.17,village*.78)
    height=mix(height,Math.max(0,a-.33)*1.41+rocky+11*smooth(.8,8,a),cliff)
  }
  let final=altitude(d)+gradeBias-.038+smooth(0,.84,a)*height+drift(d,l)
  if(l>4.23&&l<17&&stationGap(d)<56){
    // Cut the bank behind the pumps. Keep the forest stream below the deck.
    const apron=altitude(d)+gradeBias-.00117*l*l-.12
    const cut=smooth(56,48,stationGap(d))*smooth(17,13,l)*smooth(4.23,4.54,l)
    final=mix(final,Math.min(final,apron),cut)
  }
  if(l>25){
    const p=sidePoint(d,l)
    const n=noise(p.x*.006,p.z*.006)
    const far=altitude(d)+10+Math.min(126,l*.433)*(.68+.56*n)+noise(d*.019,l*.052)*6
    final=ridge(d,l,mix(final,far,smooth(25,84,l)))
  }
  if(l< -29)final-=(-(l+29)/54)*Math.max(0,final+5)*.81
  // Cut AFTER ridge and terrace generation. Refer both banks to the
  // deck, never to the summit. The downhill shore inherits the -32 m
  // edge above. Keep one coarse survey row clear beyond each joint.
  const span=ranges(d,bridges,390)
  if(span){
    const x=Math.abs(l),gap=Math.max(span[0]-d,d-span[1])
    const spread=smooth(8,100,x)
    const mouth=bridgeApproach+4+262*spread+100*smooth(40,330,x)
    const cut=smooth(mouth,10+62*spread,gap)
    if(cut>0){
      const floor=altitude(d)-34+3.5*noise(d/48,l/27)+1.5*noise(d/13,l/8)
      // On hairpins the far flank is directly in the driver's sightline.
      // Carry the cut through the skyline mesh as rolling foothills, so
      // the original alpine summit cannot become a wall across the bend.
      const rise=smooth(76,468,x)*(48+28*noise(d/102,l/88)+12*noise(d/42,l/69))
      final=mix(final,floor+rise,cut)
    }
  }
  // The skyline has 10 m rows, and sidePoint stops rotating beyond
  // 32 m. Allow for both the row pitch and the skew of the outer bank.
  if(l>=4.235&&l<88&&d>yard.entry-28&&d<yard.end+36){
    const cut=smooth(yard.entry-28,yard.entry-12,d)*smooth(yard.end+36,yard.end+18,d)*smooth(88,66,l)
    final=mix(final,yard.y-.5,cut)
  }
  return clearBridge(d,l,final)
}
export function groundPoint(d,l,h=0){
  const v=sidePoint(d,l);v.y=terrainHeight(d,l)+h
  return v
}
export function tunnelShade(d){
  const m=ranges(d,tunnels,9)
  return m?smooth(-7,9,Math.min(d-m[0],m[1]-d)):0
}
