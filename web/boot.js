// Run before the deferred game bundle. Allow game play even when Safari
// denies persistent storage, e.g. in a restricted browsing session.
;(()=>{
 const $=id=>document.getElementById(id)
 const touch=/iPhone|iPad|iPod/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)||
 (navigator.maxTouchPoints>0&&(matchMedia('(pointer:coarse)').matches||/Android|Mobile/i.test(navigator.userAgent)))
 if(touch)document.documentElement.classList.add('touch')
 if(!document.fullscreenEnabled||!document.documentElement.requestFullscreen)document.documentElement.classList.add('no-full')
 window.walkLoadError=function(message){
  if(document.body.dataset.page!=='loading')return
  $('loadtext').textContent=message
  $('retry').hidden=false
  $('percent').hidden=true
  $('retry').onclick=()=>location.reload()
 }
 const error=event=>{
   if(document.body.dataset.page!=='loading')return
   const msg=String(event.reason?.message||event.message||'')
   window.walkLoadError(/WebGL|context/i.test(msg)?'此设备未能启动 WebGL 2，请在支持硬件加速的浏览器中打开。':'载入中断，请检查网络后重试。')
 }
 addEventListener('error',error);addEventListener('unhandledrejection',error)
 if('serviceWorker' in navigator&&window.isSecureContext){
   navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'}).catch(()=>{})
 }
 if(location.protocol==='file:'){
   window.walkLoadError('网页版需使用网站链接打开。请部署完整静态目录后访问。')
   return
 }
 const script=document.createElement('script')
 script.src='./__BUNDLE__'
 script.onerror=()=>window.walkLoadError('无法连接到游戏资源，请检查网络后重试。')
 document.head.append(script)
})()
