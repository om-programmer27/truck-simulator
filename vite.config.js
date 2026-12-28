import {defineConfig} from 'vite'
import {readFileSync} from 'node:fs'
import {noticeFiles} from './tools/license-notices.mjs'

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
