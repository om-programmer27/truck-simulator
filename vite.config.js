import {defineConfig} from 'vite'

// tools/portable.mjs embeds a single entry (including Three and both
// inline workers) as a blob URL. Keep a size warning for that whole file.
export default defineConfig({build:{chunkSizeWarningLimit:2048}})
