// Make a browser-only edition of the same production build. Convert one
// payload at a time so base64 decoding doesn't require a second 70 MB string.
import {mkdir,readFile,open,readdir,rename} from 'node:fs/promises'
import {gzipSync} from 'node:zlib'
import {extname} from 'node:path'
import {noticeComment} from './license-notices.mjs'

const folder=process.env.CANDIDATE?'temp/candidate':'play'
await mkdir(folder,{recursive:true})
const html=await readFile('dist/game.html','utf8')
const modulePath=html.match(/<script[^<>]*src="\.\/(assets\/[^"]+?\.js)"/)?.[1]
const stylesPath=html.match(/<link[^<>]*href="\.\/(assets\/[^"]+?\.css)"/)?.[1]
if(!modulePath||!stylesPath)throw Error('Missing production files. Run the Vite build first.')
const css=await readFile('dist/'+stylesPath,'utf8')
// The first plate is visible even as the browser parses the offline archive.
const poster='data:image/png;base64,'+(await readFile('dist/loading/truck-1.png')).toString('base64')
const initial=html.replace(/  <link rel="(?:preconnect|preload)" .+>\n/g,'').replace(/src="\.?\/loading\/truck-1\.png"/,'src="'+poster+'"').replace(/<script[^<>]*src="\.\/assets\/[^"]+?\.js"><\/script>/,'')
  .replace(/<link[^<>]*href="\.\/assets\/[^"]+?\.css">/,()=>'<style>'+css+'</style>')
  .replace('</body>','').replace('</html>','').trimEnd()
const kinds={'.png':'image/png','.webp':'image/webp','.mp3':'audio/mpeg','.wav':'audio/wav','.js':'text/javascript'}
const order=[]
for(const dir of ['loading','models','surface','sound']){
  for(const name of (await readdir('dist/'+dir)).sort()){
    if(!/\.(car|bin|webp|png|mp3|wav)$/.test(name))continue
    if(dir!=='loading'||name!=='truck-1.png')order.push(dir+'/'+name)
  }
}
order.push('draco/draco_wasm_wrapper.js','draco/draco_decoder.wasm','Truck.glb',modulePath)
const temporary=folder+'/Strada.partial'
const handle=await open(temporary,'w')
try{
  await handle.writeFile(initial+'\n'+noticeComment()+'\n')
  for(const name of order){
    const type=kinds[extname(name)]||'application/octet-stream'
    let contents=await readFile((name.startsWith('draco/')?'node_modules/three/examples/jsm/libs/draco/gltf/':'dist/')+name.replace(/^draco\//,''))
    const zip=/\.(bin|car|js|glb)$/.test(name)
    if(zip)contents=gzipSync(contents,{level:7})
    const encoded=contents.toString('base64')
    const tag='<script type="application/octet-stream" data-file="'+name+'" data-type="'+type+'"'+(zip?' data-gzip':'')+'>'
    await handle.writeFile(tag+encoded+'</script>\n')
  }
  await handle.writeFile('<script>\n('+boot.toString()+')()\n</script>\n</body>\n</html>\n')
  console.log('Bundled',order.length,'files in',((await handle.stat()).size/1048576).toFixed(2),'MiB')
}finally{await handle.close()}
await rename(temporary,folder+'/Strada.html')

async function boot(){
  const files=window.__stradaFiles=Object.create(null)
  const screen=document.getElementById('load')
  const label=document.getElementById('loadMessage')
  files['loading/truck-1.png']=screen.querySelector('.plate').src
  function bytes(s){
    if(Uint8Array.fromBase64)return Uint8Array.fromBase64(s)
    const raw=atob(s)
    const a=new Uint8Array(raw.length)
    for(let i=0;i<raw.length;i++)a[i]=raw.charCodeAt(i)
    return a
  }
  try{
    if(!('DecompressionStream' in window))throw new Error('Open this game in a recent browser with gzip support.')
    const list=document.querySelectorAll('script[data-file]')
    let index=0,entry
    for(const node of list){
      const name=node.dataset.file,type=node.dataset.type
      const input=new Blob([bytes(node.textContent)],{type})
      node.replaceChildren()
      node.remove()
      let file=input
      if(node.hasAttribute('data-gzip')){
        const stream=input.stream().pipeThrough(new DecompressionStream('gzip'))
        file=await new Response(stream,{headers:{'Content-Type':type}}).blob()
      }
      files[name]=URL.createObjectURL(file)
      if(type==='text/javascript')entry=files[name]
      screen.style.setProperty('--loaded',.03+.18*++index/list.length)
    }
    await import(entry)
  }catch(error){
    screen.hidden=false
    screen.className='error'
    label.textContent='The offline game could not start. '+error.message
    console.error(error)
  }
}
