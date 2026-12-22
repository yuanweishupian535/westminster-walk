const {ipcRenderer}=require('electron')
window.addEventListener('keydown',e=>{
 if(e.code!=='F11'&&e.key!=='F11')return
 e.preventDefault()
 e.stopImmediatePropagation()
 if(!e.repeat)ipcRenderer.send('westminster:fullscreen')
},true)
document.addEventListener('click',e=>{
 if(e.target.closest?.('.fullscreen')){
  e.preventDefault()
  e.stopImmediatePropagation()
  ipcRenderer.send('westminster:fullscreen')
 }
},true)
