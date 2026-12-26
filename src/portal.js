import './portal.css'
import {driverLog} from './driver-log.js'

const root=document.documentElement
const stage=document.querySelector('.stage')
const poster=stage.querySelector('.poster')
const launch=document.querySelector('#launch')
const expand=document.querySelector('#expand')
const leave=document.querySelector('#leave')
const links=[...document.querySelectorAll('nav a')]
let frame,playing=false

function focusGame(){
  if(!playing)return
  frame.focus({preventScroll:true})
  frame.contentWindow.focus()
}
function play(){
  if(!frame){
    frame=document.createElement('iframe')
    frame.title='Truck Simulator · Heavy Haul Edition'
    frame.src='./game.html'
    frame.allow='fullscreen; gamepad; autoplay'
    frame.addEventListener('load',focusGame)
    stage.prepend(frame)
  }
  playing=true
  root.classList.add('playing')
  poster.hidden=true
  leave.hidden=frame.inert=false
  frame.contentWindow.dispatchEvent(new Event('portal-resume'))
  stage.scrollIntoView({block:'start'})
  focusGame()
}

function setExpanded(active){
  root.classList.toggle('expanded',active)
  expand.querySelector('span').textContent=active?'Exit fullscreen':'Expand'
  expand.setAttribute('aria-label',expand.querySelector('span').textContent)
  expand.setAttribute('aria-pressed',String(active))
  if(!active&&playing)stage.scrollIntoView({block:'start'})
  focusGame()
}
async function toggleFullscreen(){
  if(document.fullscreenElement){
    await document.exitFullscreen()
  }else if(root.classList.contains('expanded')){
    setExpanded(false)
  }else{
    // A viewport-sized stage is also available in browsers without the API.
    try{await stage.requestFullscreen()}catch{setExpanded(true)}
  }
}
function browse(){
  if(playing){
    playing=false
    frame.inert=true
    frame.contentWindow.dispatchEvent(new Event('portal-pause'))
    root.classList.remove('playing')
    poster.hidden=false
    leave.hidden=true
    launch.querySelector('span').textContent='Resume Truck Simulator'
    launch.focus({preventScroll:true})
  }
  if(root.classList.contains('expanded'))toggleFullscreen()
}
launch.addEventListener('click',play)
leave.addEventListener('click',browse)
expand.addEventListener('click',toggleFullscreen)
document.addEventListener('fullscreenchange',()=>setExpanded(!!document.fullscreenElement))
document.addEventListener('keydown',event=>{
  if(event.key==='F11'){
    event.preventDefault()
    if(!event.repeat)toggleFullscreen()
  }
  if(event.key==='Escape'&&root.classList.contains('expanded'))toggleFullscreen()
})
stage.addEventListener('portal-expand',toggleFullscreen)
for(const anchor of document.querySelectorAll('a[href^="#"]')){
  anchor.addEventListener('click',event=>{
    if(anchor.hash==='#play'&&playing){
      event.preventDefault()
      focusGame()
    }else browse()
  })
}
function highlight(){
  const line=document.querySelector('header').offsetHeight+54
  // On wide screens the controls and route share their top edge.
  const current=links.filter(link=>document.querySelector(link.hash).getBoundingClientRect().top<=line)
  const last=current.at(-1)
  const selected=current.find(link=>link.hash===location.hash&&
    Math.abs(document.querySelector(link.hash).offsetTop-document.querySelector(last.hash).offsetTop)<5)
  for(const link of links){
    if(link===(selected||last||links[0]))link.setAttribute('aria-current','location')
    else link.removeAttribute('aria-current')
  }
}
addEventListener('scroll',highlight,{passive:true})
addEventListener('hashchange',highlight)
addEventListener('resize',()=>{if(playing&&!root.classList.contains('expanded'))stage.scrollIntoView({block:'start'})})
highlight()
driverLog()
