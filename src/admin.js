import './admin.css'
import {supabase} from './supabase.js'
import {localTotals,syncEvents} from './analytics.js'
import {columns,cacheComments,localComments,replyDraft,sendReply,timeLabel} from './driver-log.js'

const user=import.meta.env.VITE_ADMIN_USER||'om_admin'
async function matchesPassword(value){
  const {salt,iterations,digest}=import.meta.env.ADMIN_VERIFIER
  const encoder=new TextEncoder()
  const key=await crypto.subtle.importKey('raw',encoder.encode(value),'PBKDF2',false,['deriveBits'])
  const bits=await crypto.subtle.deriveBits({
    name:'PBKDF2',hash:'SHA-256',iterations,salt:encoder.encode(salt)
  },key,256)
  return btoa(String.fromCharCode(...new Uint8Array(bits)))===digest
}

const authKey='truck-simulator:admin'
const donationKey='truck-simulator:confirmed-upi'
const number=n=>n.toLocaleString()
const paths={
  back:'M20 12H4m7-7-7 7 7 7',
  logout:'M10 4H4v16h6m-1-8h12m-5-5 5 5-5 5',
  refresh:'M20 10a8 8 0 0 0-14-3L4 9m0-6v6h6m-6 5a8 8 0 0 0 14 3l2-2m0 6v-6h-6',
  visitors:'M15 21v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2M8.5 3a4 4 0 1 0 0 8 4 4 0 1 0 0-8M16 4a4 4 0 0 1 0 7m1 4q5 1 5 6',
  time:'M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20m0 5v5l4 2',
  average:'M12 6a8 8 0 1 0 0 16 8 8 0 1 0 0-16m-2-4h4m-2 12 3-4m3-2 2-2',
  comments:'M5 4h14q2 0 2 2v10q0 2-2 2H9l-6 4V6q0-2 2-2Zm2 5h10m-10 4h6',
  lock:'M5 10h14v11H5Zm3 0V7a4 4 0 1 1 8 0v3m-4 5v2'
}
const icon=name=>`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[name]}"/></svg>`
const brand=`<div class="brand"><span class="mark"><svg aria-hidden="true"><use href="#truck"/></svg></span>
  <span>TRUCK SIMULATOR<small>HEAVY HAUL EDITION</small></span></div>`
const back=`<button class="back">${icon('back')} Back to Portal</button>`
const root=document.createElement('main')
document.body.append(root)
document.body.className='console'
document.querySelector('meta[name="theme-color"]').content='#0c1118'
root.addEventListener('click',event=>{
  if(event.target.closest('.back')){
    const url=new URL(location.href)
    url.searchParams.delete('admin')
    url.hash=''
    location.assign(url)
  }
})

function login(){
  document.title='Sign in · Admin Analytics Dashboard · Truck Simulator'
  root.className='gate'
  root.innerHTML=`<div class="signin">
    <div class="scenery">${brand}</div>
    <div class="credentials">
      <p class="kicker">${icon('lock')} Admin Analytics Dashboard</p>
      <h1>Admin sign in</h1>
      <form>
        <label>Username<input name="username" autocomplete="username" required></label>
        <label>Password<input name="password" autocomplete="current-password" type="password" required></label>
        <p role="alert"></p>
        <button type="submit" class="primary">Sign in</button>
      </form>
      ${back}
    </div>
  </div>`
  const form=root.querySelector('form')
  const {username,password}=form.elements
  username.focus({preventScroll:true})
  form.onsubmit=async event=>{
    event.preventDefault()
    const submit=form.querySelector('button')
    submit.disabled=true
    let valid
    try{valid=username.value===user&&await matchesPassword(password.value)}
    catch{
      form.querySelector('[role=alert]').textContent='Use HTTPS or localhost to sign in.'
      return
    }finally{submit.disabled=false}
    if(!form.isConnected)return
    if(!valid){
      form.querySelector('[role=alert]').textContent='Incorrect username or password.'
      password.select()
      return
    }
    try{sessionStorage.setItem(authKey,'signed-in')}catch{}
    dashboard()
  }
}

function duration(value){
  const seconds=Math.round(value)
  return Math.floor(seconds/3600)+'h '+Math.floor(seconds%3600/60)+'m '+seconds%60+'s'
}

async function totals(){
  if(supabase&&navigator.onLine!==false){
    try{
      await syncEvents()
      const {data,error}=await supabase.rpc('portal_analytics').abortSignal(AbortSignal.timeout(8000))
      if(!error&&data)return {...data,global:true}
    }catch{}
  }
  return localTotals()
}

async function comments(){
  if(supabase&&navigator.onLine!==false){
    try{
      // Page past the PostgREST row cap, including ties in creation time.
      const rows=[],size=500
      let count
      do{
        const {data,count:total,error}=await supabase.from('comments').select(columns,rows.length?{}:{count:'exact'})
          .order('created_at',{ascending:false}).order('id',{ascending:false})
          .range(rows.length,rows.length+size-1).abortSignal(AbortSignal.timeout(8000))
        if(error)throw error
        count??=total
        rows.push(...data)
        if(!data.length||count==null&&data.length<size)break
      }while(count==null||rows.length<count)
      cacheComments(rows)
      return {rows,count,global:true}
    }catch{}
  }
  return {rows:localComments()}
}

function replyForm(row){
  const form=document.createElement('form')
  form.innerHTML=`<label><span></span><textarea name="reply" rows="2" required></textarea></label>
    <div class="actions"><small role="status"></small><button class="primary" type="submit">Send Reply</button></div>`
  const label=form.querySelector('span')
  const input=form.elements.reply
  const button=form.querySelector('button')
  const status=form.querySelector('small')
  const draft=replyDraft(row)
  label.textContent=row.admin_reply?'Edit Reply':'Reply'
  input.value=draft?.admin_reply??row.admin_reply??''
  if(draft)status.textContent='Saved on this device. Send again when online to publish.'
  else if(row.local)status.textContent='Local comment · Replies stay on this device.'
  form.onsubmit=async event=>{
    event.preventDefault()
    const text=input.value.trim()
    if(!text){
      status.textContent='Enter a reply before sending.'
      input.focus()
      return
    }
    if(button.disabled)return
    button.disabled=input.readOnly=true
    status.textContent='Sending…'
    try{
      status.textContent=await sendReply(row,text)
      input.value=text
      label.textContent='Edit Reply'
    }catch{
      status.textContent='Could not save the reply. Please try again.'
    }finally{button.disabled=input.readOnly=false}
  }
  return form
}

function displayComments(list,rows){
  list.replaceChildren()
  if(!rows.length)list.textContent='No comments yet.'
  for(const row of rows){
    const li=document.createElement('li')
    const name=document.createElement('strong')
    const note=document.createElement('p')
    name.textContent=row.driver_name
    note.textContent=row.note
    li.append(name,timeLabel(row.created_at))
    if(row.id!=null&&!row.local){
      const id=document.createElement('small')
      id.textContent=' #'+row.id
      li.append(id)
    }
    li.append(note,replyForm(row))
    list.append(li)
  }
}

function confirmed(panel){
  const counter=panel.querySelector('#confirmed')
  const undo=panel.querySelector('#undo')
  const message=panel.querySelector('[role=status]')
  function update(change=0){
    try{
      const saved=Number(localStorage.getItem(donationKey))
      const count=Math.max(0,(Number.isSafeInteger(saved)?saved:0)+change)
      if(change)localStorage.setItem(donationKey,String(count))
      counter.textContent=number(count)
      undo.disabled=count===0
      message.textContent=change===1?'Donation logged on this device.':change===-1?'Removed one donation.':'Saved on this device only.'
    }catch{message.textContent='Local storage unavailable. Count cannot be saved.'}
  }
  panel.querySelector('#confirm').onclick=()=>update(1)
  undo.onclick=()=>update(-1)
  update()
}

function dashboard(){
  document.title='Admin analytics · Truck Simulator'
  root.className='report'
  const card=(id,title,caption)=>`<section class="stat panel">
    <h2>${icon(id)}${title}</h2><strong id="${id}">—</strong><p>${caption}</p></section>`
  root.innerHTML=`<div class="topline">${brand}<div class="actions">${back}
    <button id="logout">${icon('logout')} Logout</button></div></div>
    <div class="heading"><div><p class="kicker">All time</p><h1>Admin analytics</h1></div>
      <button id="refresh" class="primary">${icon('refresh')} Refresh Data</button>
    </div>
    <p id="status" role="status"></p>
    <div class="stats">
      ${card('visitors','Total website visitors','Unique sessions')}
      ${card('time','Total playtime','Active game time')}
      ${card('average','Average playtime','Per visitor session')}
      ${card('comments','Total comments','Driver log entries')}
    </div>
    <div class="breakdowns">
      <section class="panel audience"><h2>Players vs. view-only visitors</h2>
        <div class="split">
          <div class="donut" aria-hidden="true"><strong id="share">—</strong>played</div>
          <div class="legend">
            <div>Players<strong id="players">—</strong></div>
            <div>View-only visitors<strong id="viewers">—</strong></div>
          </div>
        </div>
        <p>Average per player <strong id="player-time">—</strong></p>
      </section>
      <section class="panel donations"><h2>Donations tracker</h2>
        <div class="bar">QR views<strong id="qr">—</strong></div>
        <div class="bar">Tip clicks<strong id="tips">—</strong></div>
        <div class="manual">
          <p>Confirmed UPI donations <strong id="confirmed">—</strong></p>
          <div class="actions"><button id="confirm">Log Confirmed UPI Donation</button><button id="undo">Undo</button></div>
          <small role="status"></small>
        </div>
      </section>
    </div>
    <section class="panel notes"><h2>All comments</h2><ol></ol></section>`
  const find=selector=>root.querySelector(selector)
  const put=(id,value)=>{find('#'+id).textContent=value}
  const button=find('#refresh')
  find('#logout').onclick=()=>{
    try{sessionStorage.removeItem(authKey)}catch{}
    login()
  }
  confirmed(find('.manual'))
  async function refresh(){
    button.disabled=true
    put('status','Refreshing data…')
    const [stats,log]=await Promise.all([totals(),comments()])
    if(!button.isConnected)return
    const {visitors,players,seconds,qr,tips}=stats
    const percent=n=>visitors?100*n/visitors:0
    const share=n=>Number(percent(n).toFixed(2))+'%'
    const split=n=>number(n)+' · '+share(n)
    put('visitors',number(visitors))
    put('time',duration(seconds))
    put('average',duration(visitors?seconds/visitors:0))
    put('comments',number(log.count??log.rows.length))
    put('players',split(players))
    put('viewers',split(visitors-players))
    put('share',share(players))
    put('player-time',duration(players?seconds/players:0))
    const ring=find('.donut')
    ring.style.setProperty('--share',percent(players)+'%')
    ring.classList.toggle('empty',!visitors)
    for(const [id,value] of Object.entries({qr,tips})){
      put(id,number(value))
      find('#'+id).parentElement.style.setProperty('--share',100*value/Math.max(1,qr,tips)+'%')
    }
    displayComments(find('ol'),log.rows)
    const source=global=>global?'Supabase':'this device only'
    put('status',`Events from ${source(stats.global)} · Comments from ${source(log.global)} · Updated ${new Date().toLocaleTimeString()}`)
    button.disabled=false
  }
  button.onclick=refresh
  refresh()
}

function open(){
  let authorized=false
  try{authorized=sessionStorage.getItem(authKey)==='signed-in'}catch{}
  if(authorized)dashboard()
  else login()
}
open()
addEventListener('pageshow',event=>{if(event.persisted)open()})
