// Slots 0..2 belong to race and ghost models. Ambient traffic always has
// an explicit road variant, including the two derived body styles.
export const localVehicles=[
  'Viaggio Livia Turismo','Viaggio Rocca Q4','Viaggio Borgo Furgone'
]
export const roadTypes=[
  {variant:3,id:0,label:'Livia Compact',weight:1240,edge:.89,nose:2.06,tail:1.94,wb:2.34},
  {variant:4,id:1,label:'Rocca SUV',weight:1820,edge:.99,nose:2.31,tail:2.35,wb:2.77},
  {variant:5,id:2,label:'Borgo Delivery Van',weight:2150,edge:.91,nose:2.21,tail:2.20,wb:2.49},
  {variant:6,id:0,label:'Livia Sedan',weight:1510,edge:.95,nose:2.24,tail:2.27,wb:2.54},
  {variant:7,id:2,label:'Borgo Box Truck',weight:6800,edge:1.17,nose:3.08,tail:3.22,wb:3.68,heavy:true}
]
export const roadType=t=>roadTypes[t.variant-3]
const paint=['#e4e2dc','#babec2','#686e73','#253950','#202329','#8d2a2a']
const utility=[0,0,0,1,2,3],passenger=[0,1,1,2,2,3,4,5]
export function roadPaint(type,roll){
  const palette=type.heavy||type.variant===5?utility:passenger
  return paint[palette[Math.floor(roll*palette.length)]]
}
export const fleetKey=t=>t.variant??t.id
export function fetchFleet(load){
  return Promise.all(Array.from({length:3+localVehicles.length},(_,i)=>load(i,true)))
}
