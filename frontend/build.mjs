import { build } from 'esbuild';
import {fileURLToPath} from 'node:url';
import {writeFile} from 'node:fs/promises';
const directory=fileURLToPath(new URL('.',import.meta.url));
const result=await build({absWorkingDir:directory,tsconfigRaw:{compilerOptions:{jsx:'react-jsx'}},entryPoints:['./src/main.jsx'],bundle:true,format:'esm',target:['es2022'],jsx:'automatic',outfile:'../static/react-ui.js',minify:true,legalComments:'eof',metafile:true,define:{'process.env.NODE_ENV':'"production"'}});
await writeFile(new URL('build-meta.json',import.meta.url),JSON.stringify(result.metafile,null,2));
