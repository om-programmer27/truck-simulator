// Keep only the current and incoming truck captures decoded.
import {asset} from './asset.js'
export const plates=[
  [1,'Volvo FH16 750 • 30T Articulated','Alpine Pass → Porto Stella',.30],
  [2,'Volvo FH16 750 • 12-Speed','Misty Pine Forest → Val di Rocca',.32],
  [3,'Volvo FH16 750 • 30T Articulated','Canyon Viaduct → Costa d’Oro',.26],
  [4,'Volvo FH16 750 • 12-Speed','Coastal Harbor → Porto Stella',.5],
  [5,'Volvo FH16 750 • Night Cab','Coastal Tunnel → Porto Stella',.45]
]
const key='strada-freight-plates'
export function showPlates(loader){
  const frames=loader.querySelectorAll('.plate')
  const note=loader.querySelector('.photoNote')
  if(frames.length!==2||!note)return ()=>{}
  const truck=loader.querySelector('#plateName'),place=loader.querySelector('#platePlace')
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
  let front=0,timer,closed=false,index=0
  // On quick repeat visits pick up the gallery where it left off.
  try{index=Number(localStorage.getItem(key))||0}catch{}
  if(!Number.isInteger(index)||index<0||index>=plates.length)index=0
  const queue=ms=>{if(!closed)timer=setTimeout(advance,ms)}
  function remember(){try{localStorage.setItem(key,String((index+1)%plates.length))}catch{}}
  async function advance(){
    if(closed||loader.hidden||loader.classList.contains('done'))return
    if(document.hidden){queue(980);return}
    const frame=frames[1-front]
    const [id,name,region,crop]=plates[index]
    frame.fetchPriority='low'
    frame.src=asset('./loading/truck-'+id+'.png')
    frame.style.objectPosition=(100*crop)+'% 50%'
    try{await frame.decode()}catch{
      // Slow networks can skip a plate without ever delaying the road.
      index=(index+1)%plates.length
      queue(1610);return
    }
    if(closed||loader.hidden||loader.classList.contains('done'))return
    remember()
    hideFallback()
    frame.classList.add('visible')
    frames[front].classList.remove('visible')
    front=1-front
    if(!reduced)note.animate?.([{opacity:0},{opacity:1}],{duration:540,easing:'ease-out'})
    truck.textContent=name;place.textContent=region
    index=(index+1)%plates.length
    queue(reduced?6300:4380)
  }
  // The inline mountain scene remains visible if the poster cannot load.
  const poster=frames[0]
  const fallback=loader.querySelector('.loadFallback')
  const hideFallback=()=>{if(fallback)fallback.style.display='none'}
  if(poster.naturalWidth)hideFallback()
  else poster.addEventListener('load',hideFallback,{once:true})
  function posterError(){
    poster.removeAttribute('src')
    if(!closed&&front===0){clearTimeout(timer);queue(0)}
  }
  if(index===0){
    remember()
    index=1
    if(poster.complete&&!poster.naturalWidth)posterError()
    else{poster.addEventListener('error',posterError,{once:true});queue(3880)}
  }else queue(0)
  return ()=>{
    closed=true;clearTimeout(timer)
    // The title fades over the first complete frame. Free decoded memory
    // after the dissolve, preserving the inline error message if needed.
    setTimeout(()=>{for(const frame of frames)frame.removeAttribute('src')},580)
  }
}
