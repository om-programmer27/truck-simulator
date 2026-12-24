import {biomeWeights} from './biomes.js'
import {stationGap} from './route.js'
import {LENGTH,bridges,random,ranges,towns,tunnels} from './route.js'
import {signPocket} from './sign-sites.js'

// An even station and a sampled bank column put every trunk on a mesh vertex.
export function palmSite(d){
  if(d%16||d>=LENGTH-120||ranges(d,bridges,24)||ranges(d,towns,10)||ranges(d,tunnels,18))return 0
  const rng=random(d*71)
  if(rng()>=.84*biomeWeights(d).coast)return 0
  const l=rng()<.56?-7.19:7.19
  if(l>0&&stationGap(d)<52)return 0
  return signPocket(d,l,3,1.4)>.01?0:l
}
