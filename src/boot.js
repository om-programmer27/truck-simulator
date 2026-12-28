import {launch} from './main.js'

const game=launch()
// Only the embedded edition needs the portal's focus and pause controls.
const frame=window.frameElement
if(frame?.parentElement.classList.contains('stage')){
  addEventListener('keydown',event=>{
    if(event.key==='F11'){
      event.preventDefault()
      if(!event.repeat)frame.parentElement.dispatchEvent(new Event('portal-expand'))
    }else if(event.key==='Escape'&&frame.ownerDocument.documentElement.classList.contains('expanded')&&!frame.ownerDocument.fullscreenElement){
      frame.parentElement.dispatchEvent(new Event('portal-expand'))
    }
  })
  game.then(app=>{
    if(!app)return
    let elapsed=0
    app.onPlayTime=seconds=>{
      elapsed+=seconds
      if(elapsed>=30){
        elapsed-=30
        frame.parentElement.dispatchEvent(new Event('play-heartbeat'))
      }
    }
    function pause(){
      app.portalPaused=true
      app.clearInput()
      if(!app.menu.page)app.menu.show('pause')
      app.audio.sleep(true)
    }
    addEventListener('portal-pause',pause)
    addEventListener('portal-resume',()=>{
      app.portalPaused=false
      app.audio.sleep(document.hidden)
      app.clearInput()
      app.invalidate()
    })
    if(frame.inert)pause()
  })
}
