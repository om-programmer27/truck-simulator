import {defineConfig} from 'vite'
import {readFileSync} from 'node:fs'
import {noticeFiles} from './tools/license-notices.mjs'

// tools/portable.mjs embeds a single entry (including Three and both
// inline workers) as a blob URL. Keep a size warning for that whole file.
export default defineConfig({
  build:{chunkSizeWarningLimit:2048},
  plugins:[{
    name:'license-notices',
    apply:'build',
    generateBundle(){
      for(const fileName of noticeFiles){
        const source=readFileSync(new URL('./'+fileName,import.meta.url))
        this.emitFile({type:'asset',fileName,source})
      }
    }
  }]
})
