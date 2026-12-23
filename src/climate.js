import {smooth,tunnelShade} from './route.js'

// Distance fixes each rain band to the landscape. The player can double
// back through a front, or jump to a sector without waiting for a fade.
export const weatherNames=['Changing','After rain','Rain','Dry']
const front=(x,a,b,c,d)=>smooth(a,b,x)*(1-smooth(c,d,x))

export function climate(out,mode,d){
  let rain=0,cover=0,damp=1
  if(mode===0){
    // The last forest front clears as the road exits the canyon portal.
    // Mist arrives before the first drops. Pavement takes longer to dry.
    rain=.66*front(d,2700,2910,3100,3400)
       +.56*front(d,3780,4010,4170,4420)
    cover=.64*front(d,2560,2880,3160,3450)
         +.48*front(d,3800,4000,4180,4450)
    damp=1-.822*front(d,4410,4900,6610,7120)
  }else if(mode===2){
    rain=1
    cover=.974
  }else if(mode===3){
    damp=0
  }
  out.wetness=damp
  out.rain=rain*(1-tunnelShade(d))
  out.cover=cover
  return out
}
