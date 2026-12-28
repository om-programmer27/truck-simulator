import {supabase} from './supabase.js'

const sessionKey='truck-simulator:session_id'
const summaryPrefix='truck-simulator:visit:'
const queuePrefix='truck-simulator:pending:'
const pending=new Map()
let sending

function uuid(){
  if(crypto.randomUUID)return crypto.randomUUID()
  // randomUUID requires HTTPS. Local network previews can still use getRandomValues.
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,c=>{
    const n=crypto.getRandomValues(new Uint8Array(1))[0]&15
    return (c==='x'?n:(n&3)|8).toString(16)
  })
}

function read(key){
  try{return JSON.parse(localStorage.getItem(key))}catch{return null}
}
function save(key,value){
  try{localStorage.setItem(key,JSON.stringify(value))}catch{}
}
function stored(prefix){
  try{return Object.keys(localStorage).filter(key=>key.startsWith(prefix)).map(read).filter(Boolean)}
  catch{return []}
}

// Keep a compact local summary, independent of whether uploads succeed.
export function localTotals(){
  const visits=stored(summaryPrefix)
  const totals={visitors:visits.length,players:0,seconds:0,qr:0,tips:0}
  for(const visit of visits){
    if(visit.played)totals.players++
    for(const key of ['seconds','qr','tips'])totals[key]+=Number(visit[key])||0
  }
  return totals
}

async function send(){
  for(const [id,event] of pending){
    try{
      const {error}=await supabase.from('analytics_events').insert(event)
        .abortSignal(AbortSignal.timeout(8000))
      // A lost response or another tab may have already committed this UUID.
      if(error&&error.code!=='23505')break
      pending.delete(id)
      localStorage.removeItem(queuePrefix+id)
    }catch{break}
  }
}

function flush(){
  if(!supabase||navigator.onLine===false||!pending.size)return
  if(!sending)sending=send().finally(()=>{sending=null})
  return sending
}

// Scan storage on startup, reconnect and manual refresh, never per heartbeat.
export function syncEvents(){
  for(const event of stored(queuePrefix))pending.set(event.id,event)
  return flush()
}

export function startTracking(launch,stage,signal){
  let session
  try{session=sessionStorage.getItem(sessionKey)}catch{}
  const first=!session
  if(first){
    session=uuid()
    try{sessionStorage.setItem(sessionKey,session)}catch{}
  }

  function track(event_type,source=null){
    const play_seconds=event_type==='play_heartbeat'?30:0
    const visit=read(summaryPrefix+session)||{played:false,seconds:0,qr:0,tips:0}
    if(event_type==='game_start'||play_seconds)visit.played=true
    visit.seconds+=play_seconds
    if(source==='qr_view')visit.qr++
    if(source==='tip_click')visit.tips++
    save(summaryPrefix+session,visit)
    if(!supabase)return
    const event={id:uuid(),session_id:session,event_type,source,play_seconds,created_at:new Date().toISOString()}
    save(queuePrefix+event.id,event)
    pending.set(event.id,event)
    flush()
  }

  addEventListener('online',syncEvents,{signal})
  syncEvents()
  if(first)track('page_view')
  launch.addEventListener('click',()=>track('game_start'))
  stage.addEventListener('play-heartbeat',()=>track('play_heartbeat'))

  const tip=document.querySelector('#tip')
  tip.addEventListener('click',()=>{
    track('donate_view','tip_click')
    tip.textContent='Thank you!'
    tip.disabled=true
  },{once:true})

  const qr=document.querySelector('#support img')
  let viewed=false
  function view(){
    if(viewed||document.hidden)return
    viewed=true
    track('donate_view','qr_view')
  }
  function check(){
    const rect=qr.getBoundingClientRect()
    if(rect.height>0&&Math.min(rect.bottom,innerHeight)-Math.max(rect.top,0)>=rect.height*.5)view()
  }
  if('IntersectionObserver' in window){
    const observer=new IntersectionObserver(([entry])=>{
      if(entry.intersectionRatio>=.5)view()
      if(viewed)observer.disconnect()
    },{threshold:.5})
    observer.observe(qr)
    signal.addEventListener('abort',()=>observer.disconnect(),{once:true})
  }else{
    addEventListener('scroll',check,{passive:true,signal})
    addEventListener('resize',check,{signal})
    check()
  }
  document.addEventListener('visibilitychange',()=>{if(!viewed)check()},{signal})
}
