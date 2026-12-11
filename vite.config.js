import {defineConfig} from 'vite';
import {copyFileSync,mkdirSync} from 'node:fs';
mkdirSync('public/decoder',{recursive:true});
for(const f of ['libarchive.wasm','worker-bundle.js'])copyFileSync('node_modules/libarchive.js/dist/'+f,'public/decoder/'+f);
export default defineConfig({build:{chunkSizeWarningLimit:1100}});
