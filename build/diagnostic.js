// Read the very WebGL2 context that the game already created. Never start a
// test renderer: a new canvas could have a different adapter preference.
;(()=>{
 const canvas=document.getElementById('world')
 const el=document.createElement('section')
 el.id='gpuPanel'
 el.hidden=true
 el.setAttribute('aria-label','渲染诊断')
 el.innerHTML='<div style="color:#edcf98;font-weight:600;letter-spacing:.08em">渲染诊断 <span style="float:right;font-weight:400" id="gpuKey">F3</span></div><div style="margin:5px 0" id="gpuName"></div><div id="gpuMetrics" style="font-variant-numeric:tabular-nums"></div>'
 el.style.cssText='position:fixed;z-index:12;left:max(14px,env(safe-area-inset-left));top:calc(env(safe-area-inset-top,0px) + 84px);max-width:min(420px,82vw);border:1px solid #f9e1b45e;border-radius:14px;padding:12px 16px;background:#071720ed;color:#fff9ed;font:14px/1.5 system-ui,sans-serif;pointer-events:none;overflow-wrap:anywhere'
 document.body.append(el)
 const metrics=el.querySelector('#gpuMetrics'),name=el.querySelector('#gpuName')
 const button=document.getElementById('gpuToggle')
 let raf=0,frames=0,start=0
 function sample(t){
  if(el.hidden)return
  if(!start)start=t
  else frames++
  if(t-start>=1000){
   metrics.textContent=canvas.width+' × '+canvas.height+'　·　'+(frames*1000/(t-start)).toFixed(1)+' FPS'
   start=t;frames=0
  }
  raf=requestAnimationFrame(sample)
 }
 function toggle(){
  if(document.body.dataset.page==='loading')return
  el.hidden=!el.hidden
  if(button)button.setAttribute('aria-pressed',String(!el.hidden))
  cancelAnimationFrame(raf)
  if(el.hidden)return
  let gpu=''
  try{
   const gl=canvas.getContext('webgl2')
   const ext=gl&&gl.getExtension('WEBGL_debug_renderer_info')
   if(ext)gpu=gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)
  }catch{}
  name.textContent=gpu||'当前浏览器未提供显卡型号'
  metrics.textContent=canvas.width+' × '+canvas.height+'　·　正在采样'
  start=frames=0;raf=requestAnimationFrame(sample)
 }
 document.addEventListener('visibilitychange',()=>{start=frames=0})
 window.addEventListener('keydown',e=>{
  if((e.code==='F3'||e.key==='F3')&&!e.altKey&&!e.ctrlKey&&!e.metaKey){
   e.preventDefault()
   if(!e.repeat)toggle()
  }
 })
 if(button)button.addEventListener('click',toggle)
})()
