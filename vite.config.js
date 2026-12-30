import {defineConfig,loadEnv} from 'vite'
import {pbkdf2Sync,randomBytes} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {noticeFiles} from './tools/license-notices.mjs'

const dracoFiles=['draco_wasm_wrapper.js','draco_decoder.wasm','draco_decoder.js']
const decoder=name=>readFileSync('node_modules/three/examples/jsm/libs/draco/gltf/'+name)

// tools/portable.mjs embeds a single entry (including Three and both
// inline workers) as a blob URL. Keep a size warning for that whole file.
export default defineConfig({
  worker:{format:'es'},
  build:{
    chunkSizeWarningLimit:2048,
    modulePreload:{polyfill:false},
    rollupOptions:{input:{index:'index.html',game:'game.html'}}
  },
  plugins:[{
    name:'local-draco',
    configureServer(server){
      server.middlewares.use('/draco',(req,res,next)=>{
        const name=req.url.slice(1)
        if(!dracoFiles.includes(name))return next()
        res.setHeader('Content-Type',name.endsWith('.wasm')?'application/wasm':'text/javascript')
        res.end(decoder(name))
      })
    },
    generateBundle(){
      for(const name of dracoFiles){
        this.emitFile({type:'asset',fileName:'draco/'+name,source:decoder(name)})
      }
    }
  },{
    // Only publish a salted verifier. This still gates the UI on the client.
    name:'admin-verifier',
    config(_, {mode}){
      const env=loadEnv(mode,process.cwd(),'VITE_ADMIN_')
      if(!env.VITE_ADMIN_PASS)return {define:{
        'import.meta.env.ADMIN_VERIFIER':JSON.stringify({
          salt:'bb0c36b287404899bb87dd868dbdc298',iterations:600000,
          digest:'KCnlLEL4YCEnUyDIeO9KIXHdGNandkRmHcYwf1+2cE0='
        })
      }}
      const salt=randomBytes(16).toString('hex')
      const iterations=600000
      const digest=pbkdf2Sync(env.VITE_ADMIN_PASS,salt,iterations,32,'sha256').toString('base64')
      return {define:{
        'import.meta.env.VITE_ADMIN_PASS':'undefined',
        'import.meta.env.ADMIN_VERIFIER':JSON.stringify({salt,iterations,digest})
      }}
    }
  },{
    name:'license-notices',
    apply:'build',
    generateBundle(){
      const portal=['@fontsource/anton','@fontsource-variable/dm-sans','@supabase/supabase-js']
      const licenses=portal.map(pkg=>pkg+'\n'+readFileSync('node_modules/'+pkg+'/LICENSE','utf8'))
      this.emitFile({type:'asset',fileName:'PORTAL-LICENSES.txt',source:licenses.join('\n\n')})
      for(const fileName of noticeFiles){
        const source=readFileSync(new URL('./'+fileName,import.meta.url))
        this.emitFile({type:'asset',fileName,source})
      }
    }
  }]
})
