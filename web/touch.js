import {mobile} from './device.js'

export const stick={x:0,y:0}
let reset=()=>{}, updateStatus=()=>{}
export const releaseTouch=()=>reset()
export const refreshButtons=(...args)=>updateStatus(...args)

export function enableTouch({canvas,playing,look,zoom,pause,cycle,autoface}){
 if(!mobile)return
 const $=id=>document.getElementById(id)
 const pad=$('stick'),thumb=$('thumb'),hint=$('lookHint'),hits=new Map()
 const controls=[$('mSeason'),$('mTime'),$('mWeather')]
 const buttons=controls.map(b=>b.querySelector('span'))
 const weatherIcon=$('mWeather').querySelector('use')
 let left=null,startX=0,startY=0,radius=36,spread=0
 const root=document.documentElement
 if(!document.fullscreenEnabled||!root.requestFullscreen)root.classList.add('no-full')
 $('sensitivity').parentElement.firstChild.nodeValue='转向灵敏度'
 $('rotate').querySelector('strong').textContent='请将设备横过来'
 controls.forEach((button,i)=>button.addEventListener('click',()=>{if(playing())cycle(i)}))
 $('mPause').addEventListener('click',pause)
 $('hideTouch').addEventListener('click',()=>{
   const clean=document.body.classList.toggle('clean')
   $('hideTouch').setAttribute('aria-pressed',String(clean))
 })
 updateStatus=(season,time,weather,icon)=>{
  const values=[season,time,weather]
  for(let i=0;i<3;i++){
   if(buttons[i].textContent!==values[i])buttons[i].textContent=values[i]
  }
  if(weatherIcon.getAttribute('href')!==icon)weatherIcon.setAttribute('href',icon)
 }
 function releaseLeft(){
  left=null;stick.x=stick.y=0
  pad.classList.remove('held')
  pad.style.transform=thumb.style.transform=''
 }
 reset=()=>{releaseLeft();hits.clear();spread=0}
 function drag(x,y){
  const dx=x-startX,dy=startY-y,len=Math.hypot(dx,dy)
  const pct=Math.max(0,Math.min(1,(len/radius-.09)/.91))
  const ratio=pct/Math.max(.001,len)
  stick.x=dx*ratio;stick.y=dy*ratio
  if(stick.y>.33&&Math.abs(stick.x)<.26)autoface()
  thumb.style.transform='translate3d('+stick.x*radius+'px,'+-stick.y*radius+'px,0)'
 }
 function distance(){
  const [a,b]=hits.values()
  return Math.hypot(a.x-b.x,a.y-b.y)
 }
 function begin(e){
  if(!playing()||e.pointerType==='mouse')return
  e.preventDefault()
  const {clientX:x,clientY:y,pointerId:id}=e
  if(x<innerWidth*.43 && left===null){
   left=id
   const box=pad.getBoundingClientRect()
   const cx=box.left+box.width/2,cy=box.top+box.height/2
   const moved=Math.hypot(x-cx,y-cy)>box.width*.56
   startX=moved?x:cx;startY=moved?y:cy
   radius=box.width*.34
   pad.style.transform='translate3d('+(startX-cx)+'px,'+(startY-cy)+'px,0)'
   pad.classList.add('held')
   drag(x,y)
  }else if(hits.size<2){
   hits.set(id,{x,y})
   if(hits.size===2)spread=distance()
   hint.style.opacity=0
  }else return
  try{canvas.setPointerCapture(id)}catch{}
 }
 function move(e){
  const id=e.pointerId,x=e.clientX,y=e.clientY
  if(!playing()||(id!==left&&!hits.has(id)))return
  e.preventDefault()
  if(id===left)drag(x,y)
  else{
   const point=hits.get(id),dx=x-point.x,dy=y-point.y
   point.x=x;point.y=y
   if(hits.size===1){
    const scale=Math.min(4.2,2850/innerWidth)
    look(dx*scale,dy*scale)
   }else{
    const next=distance()
    if(spread>8&&next>8)zoom(Math.log(spread/next)*42)
    spread=next
   }
  }
 }
 function end(e){
  if(e.pointerId===left)releaseLeft()
  if(hits.delete(e.pointerId))spread=0
 }
 canvas.addEventListener('pointerdown',begin)
 canvas.addEventListener('pointermove',move)
 for(const type of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(type,end)
 canvas.addEventListener('contextmenu',e=>e.preventDefault())
 // Safari may deliver native magnification gestures despite touch-action.
 for(const type of ['gesturestart','gesturechange','gestureend'])canvas.addEventListener(type,e=>e.preventDefault(),{passive:false})
 addEventListener('pagehide',()=>{reset();pause()})
 const portrait=matchMedia('(orientation: portrait)')
 function rotated(){reset();if(portrait.matches)pause()}
 if(portrait.addEventListener)portrait.addEventListener('change',rotated)
 else portrait.addListener(rotated)
}
