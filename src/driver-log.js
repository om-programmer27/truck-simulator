import {supabase} from './supabase.js'

const localKey='truck-simulator:driver-log'
const lastKey=localKey+':last'
const cacheKey=localKey+':global'
const draftKey=id=>localKey+':reply:'+id
const limit=40
export const columns='id,driver_name,note,created_at,admin_reply,replied_at'
const valid=row=>row&&typeof row.note==='string'&&row.note.length<=500&&
  typeof row.driver_name==='string'&&Number.isFinite(Date.parse(row.created_at))

function read(key){
  try{return JSON.parse(localStorage.getItem(key))}catch{return null}
}
function write(key,value){
  try{localStorage.setItem(key,JSON.stringify(value));return true}catch{return false}
}

function storedRows(key){
  const stored=read(key)
  return Array.isArray(stored)?stored.filter(valid):[]
}

export function cacheComments(rows){
  write(cacheKey,rows)
}

export function replyDraft(row){
  return row.local?null:read(draftKey(row.id))
}

export function localComments(){
  // Keep the Supabase snapshot separate from notes created on this device.
  const local=storedRows(localKey).map(row=>({...row,local:true}))
  const cached=storedRows(cacheKey).map(row=>({...row,...replyDraft(row)}))
  return local.concat(cached).sort((a,b)=>Date.parse(b.created_at)-Date.parse(a.created_at))
}

export async function sendReply(row,text){
  const reply={admin_reply:text,replied_at:new Date().toISOString()}
  if(row.local){
    const rows=storedRows(localKey)
    // Older local notes have no id.
    const target=rows.find(item=>row.id!=null?item.id===row.id:item.created_at===row.created_at)
    if(!target)throw Error('Comment unavailable')
    Object.assign(target,reply)
    if(!write(localKey,rows))throw Error('Storage unavailable')
    return 'Saved on this device.'
  }
  if(row.id==null)throw Error('Missing comment id')
  if(supabase&&navigator.onLine!==false){
    const {data,error,status}=await supabase.rpc('reply_to_comment',{target_id:row.id,reply_text:text})
      .abortSignal(AbortSignal.timeout(8000))
    if(!error&&data!==false){
      try{localStorage.removeItem(draftKey(row.id))}catch{}
      const rows=storedRows(cacheKey)
      const target=rows.find(item=>item.id===row.id)
      if(target){
        Object.assign(target,reply)
        cacheComments(rows)
      }
      return 'Reply published.'
    }
    // Supabase reports network errors with status 0. Never mask a server rejection.
    if(status!==0)throw error||Error('Reply rejected')
  }
  if(!write(draftKey(row.id),reply))throw Error('Storage unavailable')
  return 'Saved on this device. Send again when online to publish.'
}

export function relativeTime(stamp,now=Date.now()){
  const age=Math.max(0,(now-Date.parse(stamp))/1000)
  if(age<60)return 'just now'
  if(age<3600)return Math.floor(age/60)+'m ago'
  if(age<86400)return Math.floor(age/3600)+'h ago'
  return Math.floor(age/86400)+'d ago'
}

function element(tag,label){
  const node=document.createElement(tag)
  node.textContent=label
  return node
}

export function timeLabel(stamp){
  const date=element('time',relativeTime(stamp))
  date.dateTime=stamp
  date.title=new Date(stamp).toLocaleString()
  return date
}

export function driverLog(signal){
  const form=document.querySelector('#comment-form')
  const {driver,note,website}=form.elements
  const submit=form.querySelector('button')
  const count=document.querySelector('#count')
  const status=document.querySelector('#log-status')
  const feedback=document.querySelector('#feedback')
  const feed=document.querySelector('#feed')
  let client=supabase,rows=[],last=read(lastKey),pending=false,ready=false
  let refreshTimer,pollTimer,version=0

  function show(data){
    rows=data.filter(valid).slice(0,limit)
    const items=rows.map(row=>{
      const item=document.createElement('li')
      item.append(element('strong',row.driver_name),timeLabel(row.created_at),element('p',row.note))
      if(row.admin_reply?.trim()){
        const reply=document.createElement('div')
        reply.className='developer-reply'
        reply.append(element('strong','Developer · Om'))
        if(Number.isFinite(Date.parse(row.replied_at)))reply.append(timeLabel(row.replied_at))
        reply.append(element('p',row.admin_reply))
        item.append(reply)
      }
      return item
    })
    feed.replaceChildren(...(items.length?items:[element('li','No notes yet. Leave the first entry.')]))
  }
  function loadLocal(){
    show(localComments())
  }
  function localMode(message){
    status.textContent=message+' Notes stay on this device.'
    loadLocal()
    addEventListener('storage',event=>{
      if(event.key===null||event.key.startsWith(localKey))loadLocal()
    },{signal})
  }

  async function refresh(){
    const request=++version
    const {data,error}=await client.from('comments').select(columns)
      .order('created_at',{ascending:false}).limit(limit).abortSignal(AbortSignal.timeout(8000))
    if(request!==version)return
    if(error)throw error
    status.textContent='Global driver log · Comments are public.'
    show(data)
  }
  function schedule(){
    clearTimeout(refreshTimer)
    refreshTimer=setTimeout(()=>refresh().catch(()=>{
      status.textContent='Global log unavailable. Retrying shortly.'
    }),240)
  }
  async function connect(){
    if(!client)return localMode('Local driver log.')
    try{
      await refresh()
    }catch{
      client=null
      return localMode('Global log unavailable.')
    }
    if(signal.aborted)return
    const channel=client.channel('driver-log').on('postgres_changes',
      {event:'*',schema:'public',table:'comments'},schedule)
    channel.subscribe(state=>{
      if(state==='SUBSCRIBED')schedule()
    })
    // Also catch missed changes after reconnects or a disabled publication.
    pollTimer=setInterval(()=>{if(!document.hidden)schedule()},60000)
    function disconnect(event){
      if(event.persisted)return
      clearInterval(pollTimer)
      clearTimeout(refreshTimer)
      client.removeChannel(channel)
    }
    addEventListener('pagehide',disconnect,{signal})
    signal.addEventListener('abort',disconnect,{once:true})
  }

  note.addEventListener('input',()=>{
    count.textContent=note.value.length+' / 500'
    feedback.textContent=''
  })
  form.addEventListener('submit',async event=>{
    event.preventDefault()
    if(!ready||pending||website.value)return
    const name=driver.value.trim()||'Anonymous driver'
    const body=note.value.trim()
    if(!body||body.length>500||name.length>48){
      feedback.textContent='Enter a note of 1–500 characters and a name of up to 48 characters.'
      return
    }
    const now=Date.now()
    const previous=read(lastKey)||last
    const wait=previous?Math.ceil((previous.at+15000-now)/1000):0
    if(wait>0){
      feedback.textContent='Please wait '+wait+'s before posting again.'
      return
    }
    const normalized=body.toLowerCase().replace(/\s+/g,' ')
    if(previous?.body===normalized&&now-previous.at<300000){
      feedback.textContent='You already posted that note.'
      return
    }
    pending=submit.disabled=true
    note.readOnly=driver.readOnly=true
    const draft={driver_name:name,note:body}
    try{
      if(client){
        const {data,error}=await client.from('comments').insert(draft).select(columns).single()
        if(error||!valid(data))throw error
        version++
        show([data,...rows.filter(item=>item.id!==data.id)])
        feedback.textContent='Comment posted.'
      }else{
        const local={...draft,id:'local-'+now,created_at:new Date(now).toISOString()}
        const saved=write(localKey,[local,...storedRows(localKey)].slice(0,limit))
        if(saved)loadLocal()
        else show([local,...rows])
        feedback.textContent=saved?'Saved on this device.':'Saved for this session only.'
      }
      last={body:normalized,at:Date.now()}
      write(lastKey,last)
      note.value=''
      count.textContent='0 / 500'
    }catch{
      feedback.textContent='Could not post to the global log. Your note is still here. Please try again.'
    }finally{
      pending=submit.disabled=false
      note.readOnly=driver.readOnly=false
    }
  })
  const timeTimer=setInterval(()=>{
    if(!document.hidden)for(const time of feed.querySelectorAll('time'))time.textContent=relativeTime(time.dateTime)
  },60000)
  signal.addEventListener('abort',()=>clearInterval(timeTimer),{once:true})
  connect().finally(()=>{ready=true;submit.disabled=false})
}
