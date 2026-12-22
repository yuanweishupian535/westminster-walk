const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict')
process.chdir(path.resolve(__dirname,'..'))
const desktop=process.argv.includes('--windows')
const src='docs', dst=desktop?'windows/game':'dist', read=f=>fs.readFileSync(f,'utf8').replace(/^\uFEFF/,'')
const meta={triangles:desktop?1718985:1483977,materials:166}
const model=desktop?'windows/london.glb':'docs/assets/london-e7e7994eeb64.glb'
const sha=b=>crypto.createHash('sha256').update(b).digest('hex')
const manifest={model:['assets/london-'+sha(fs.readFileSync(model)).slice(0,12)+'.glb',fs.statSync(model).size],images:require('./images.json'),reduced:{}}
function put(name,data){
 const f=path.join(dst,name)
 fs.mkdirSync(path.dirname(f),{recursive:true})
 fs.writeFileSync(f,data)
}
put(manifest.model[0],fs.readFileSync(model))
for(const [name,size] of Object.values(manifest.images)){
 const bytes=fs.readFileSync(src+'/'+name)
 assert.equal(bytes.length,size)
 put(name,bytes)
}
put('credits.txt',fs.readFileSync(src+'/credits.txt'))
// Select desktop controls at build time, leaving the earlier touch sources intact.
const virtual=fs.readFileSync('web/device.js','utf8').replace(/^[\s\S]*?const cores=/,'export const mobile=false,ios=false;const cores=')
const keyboard='export const stick={x:0,y:0}, enableTouch=()=>{}, releaseTouch=()=>{}, refreshButtons=()=>{}'
const lib=path.resolve('node_modules')
require(lib+'/esbuild').build({
 entryPoints:['src/main.js'],bundle:true,write:false,minify:true,nodePaths:[lib],target:['es2021','safari15'],legalComments:'inline',format:'iife',
 define:{__TOTAL__:String(meta.triangles),__MATS__:String(meta.materials),__ASSETS__:JSON.stringify(manifest)},
 plugins:[{name:'desktop',setup(b){
   b.onLoad({filter:/[\\/]web[\\/]device\.js$/},()=>({contents:virtual}))
   b.onLoad({filter:/[\\/]web[\\/]touch\.js$/},()=>({contents:keyboard}))
 }}]
}).then(result=>{
 const code=result.outputFiles[0].contents
 const key='assets/westminster-'+sha(code).slice(0,12)+'.js'
 put(key,code)
 const css=read('web/mobile.css').split('#loading i{')[1].split('#gpuPanel')[0]
 const boot=read('web/boot.js').replace(/ const touch=[\s\S]*?(?= window.walkLoadError)/,'').replace(/ if\('serviceWorker'[\s\S]*?(?= if\(location.protocol)/,'').replace('__BUNDLE__',key)
 const html=read('src/index.html')
 .replace('</style>',()=> '#loading i{'+css+'\n</style>')
 .replace('<i></i>','<i><b id="meter"></b></i>')
 .replace('正在载入伦敦的夏日晴空</div>','正在准备伦敦街景</div><span id="percent">2%</span><button id="retry" hidden>重新载入</button>')
 .replace(/<script>\s*function failed[\s\S]*?<!--GAME-->/,()=>'<script>'+read('build/diagnostic.js')+'\n'+boot+'</script>')
 assert(html.includes(key)&&!html.includes('serviceWorker')&&!html.includes('touchRail'))
 assert(!Buffer.from(code).includes('touchRail')&&!Buffer.from(code).includes('mPause'))
 put('index.html',html)
 console.log(dst,key)
}).catch(e=>{console.error(e);process.exitCode=1})
