// Visual regions are independent of the six navigation and timing stages.
// All distances are spline stations, including the extensions beyond each end.
export const biomes=[
  {start:0,name:'High Alpine Pass'},
  {start:6000,name:'Pine & Autumn Forest'},
  {start:13000,name:'Terraced Valley & Canyon'},
  {start:19000,name:'Coastal Highway & Harbor'}
]
export const biomeAt=d=>d<biomes[1].start?0:d<biomes[2].start?1:d<biomes[3].start?2:3
const half=250
function enter(d,i){
  const t=Math.min(1,Math.max(0,(d-biomes[i].start+half)/(2*half)))
  return t*t*(3-2*t)
}
export function biomeWeights(d,out={}){
  const a=enter(d,1),b=enter(d,2),c=enter(d,3)
  out.alpine=1-a
  out.forest=a-b
  out.valley=b-c
  out.coast=c
  return out
}

// The bank and the distant mesh both supply exact station attributes.
// Bake the weights at vertices so samples stay fixed when the truck moves.
const edge=biomes.slice(1).map(b=>'smoothstep('+(b.start-half)+'.,'+(b.start+half)+'.,d)')
export const biomeVertex=`
varying vec4 region;
vec4 biomeWeights(float d){
  vec3 t=vec3(${edge.join(',')});
  return vec4(1.-t.x,t.x-t.y,t.y-t.z,t.z);
}`
