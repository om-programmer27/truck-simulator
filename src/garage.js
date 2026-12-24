import {balance,cashKey} from './freight.js'

export const garageKey='strada-passo-sera-upgrades'
export const engines=[420,540,750]
export const finishes=[
  ['Metallic Blue','#1762bd'],['Crimson Red','#be1634'],['Midnight Black','#10151d'],
  ['Arctic White','#f0f5fa'],['Emerald Green','#007951']
]

export function loadGarage(){
  let data
  try{data=JSON.parse(localStorage.getItem(garageKey))}catch{}
  const owned=finishes.map((_,i)=>data?.owned?.[i]===true)
  return {
    engine:[0,1,2].includes(data?.engine)?data.engine:0,
    air:data?.air===true,retarder:data?.retarder===true,owned,
    paint:Number.isInteger(data?.paint)&&owned[data.paint]?data.paint:-1
  }
}

export function offers(g){
  return [
    {id:'engine',name:'Engine tune',detail:g.engine===0?'420 HP → 540 HP':g.engine===1?'540 HP → 750 HP V8':'750 HP V8',price:[900,1800,0][g.engine],installed:g.engine===2},
    {id:'air',name:'Heavy-duty air brakes',detail:'Faster response and more brake force',price:700,installed:g.air},
    {id:'retarder',name:'Retarder',detail:'Stronger hold on descents',price:550,installed:g.retarder},
    ...finishes.map(([name,color],i)=>({id:'cab-'+i,name,color,index:i,price:g.owned[i]?0:250,installed:g.paint===i})),
    {id:'factory',name:'Factory paint',index:-1,price:0,installed:g.paint===-1}
  ]
}

// Use the freight wallet directly so a just-completed job is immediately spendable.
export function spend(price){
  const funds=balance()
  if(funds<price)return 'Insufficient funds'
  try{if(price)localStorage.setItem(cashKey,String(funds-price))}
  catch{return 'Storage unavailable'}
  return ''
}

export function buy(g,id){
  const offer=offers(g).find(o=>o.id===id)
  if(!offer||offer.installed)return 'Already installed'
  const next={...g,owned:g.owned.slice()}
  if(id==='engine')next.engine++
  else if(offer.index!=null){
    next.paint=offer.index
    if(next.paint>=0)next.owned[next.paint]=true
  }else next[id]=true
  const error=spend(offer.price)
  if(error)return error
  try{localStorage.setItem(garageKey,JSON.stringify(next))}
  catch{
    try{if(offer.price)localStorage.setItem(cashKey,String(balance()+offer.price))}catch{}
    return 'Could not save upgrade'
  }
  Object.assign(g,next)
  return ''
}
