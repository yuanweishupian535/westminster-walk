import {mobile,defaultQuality,progress,paint} from '../web/device.js'
import {enableTouch,stick,releaseTouch,refreshButtons} from '../web/touch.js'
import {getAssets,firstFrame} from '../web/assets.js'
import {pi,tau} from './geo.js'
import {track,erase,footCount} from './traces.js'
import {cam,draw,resize,stats,finish,renderer} from './engine.js'
import {mechanics,rig,counts} from './model.js'
import {valid,blocked,ground,checks} from './navigation.js'
import * as audio from './audio.js'
const $=s=>document.querySelector(s),canvas=$('#world')
const clamp=(v,l,h)=>Math.max(l,Math.min(h,v))
let page='loading',started=false,drag=false,keyboard=new Set(),lastMove=0
const clearSky={dusk:0,night:0,rainy:0,snowy:0,mist:0,cold:0,autumn:0,spring:0}
const state={...clearSky},target={...clearSky}
const groups=[
 ['季节','G',['春季','夏季','秋季','冬季'],['spring','','autumn','cold']],
 ['时间','T',['白天','黄昏','黑夜'],['','dusk','night']],
 ['天气','R',['晴天','雨天','下雪天','大雾'],['','rainy','snowy','mist']],
 ['画质','',['流畅','精细','极致'],[]]
]
const choice=[1,0,3,defaultQuality]
let t=0,clock=43200,displayClock=clock,now=performance.now(),past=now,frame=0,lastHint=0,shown=0
const player={x:-9.95,z:125.12,yaw:.288,pitch:.082,fov:43}
let inspectionY=0
let vx=0,vz=0,stride=0,stepRight=1,motion=0,floorY=0,targetFov=43,turnIn=0,master=.58,sensitivity=.85
const MAX_DELTA=60, PITCH_MAX=85*pi/180, MAX_AIM=10*pi/180
const wrapYaw=angle=>Math.atan2(Math.sin(angle),Math.cos(angle))
let aimYaw=player.yaw,aimPitch=player.pitch,skipMouse=false,defocused=false
let lastInput=0,recentMotion=0,lastDX=0,lastDY=0
function syncLook(){
 lastInput=recentMotion=lastDX=lastDY=0
 aimYaw=player.yaw
 aimPitch=player.pitch
}
function spawn(){
 erase()
 Object.assign(player,{x:-9.95,z:125.12,yaw:.288,pitch:.082,fov:43})
 targetFov=43;turnIn=0;vx=vz=stride=motion=0;floorY=0
 syncLook()
}
function show(name){page=name;document.body.dataset.page=name}
function toast(txt,seconds=2.8){
 $('#toast').textContent=txt;$('#toast').style.opacity=1;shown=performance.now()+seconds*1000
}
function status(){
 $('#now time').textContent=[Math.floor(clock/3600)%24,Math.floor(clock/60)%60].map(n=>String(n).padStart(2,'0')).join(':')
 $('#now use').setAttribute('href','#'+(choice[2]===0?(choice[1]===2?'moon':'sun'):choice[2]===1?'rain':choice[2]===2?'snow':'fog'))
 $('#season').textContent=groups[0][2][choice[0]]
 $('#weather').textContent=groups[2][2][choice[2]]
 if(mobile)refreshButtons($('#season').textContent,$('#now time').textContent,$('#weather').textContent,$('#now use').getAttribute('href'))
}
function renderSize(){
 const el=$('#drawSize')
 if(el)el.textContent=canvas.width+' × '+canvas.height
}
function select(g,i){
 const [label,shortcut,items,keys]=groups[g]
 if(g===3&&choice[g]!==i)resize(i)
 if(g===2&&i!==2&&choice[g]===2)erase()
 if(g===1&&i!==choice[g]){
  clock=[12,19,22][i]*3600
  if(clock-displayClock>43200)displayClock+=86400
  if(clock-displayClock< -43200)displayClock-=86400
  audio.clearChimes()
  if(started)audio.chime(Math.floor(clock/3600),0,3.45)
 }
 if(g===3)renderSize()
 choice[g]=i
 keys.forEach((name,j)=>{if(name)target[name]=Number(j===i)})
 document.querySelectorAll('#group'+g+' button').forEach((b,j)=>b.setAttribute('aria-pressed',String(j===i)))
 status()
 lastHint=performance.now()
 if(page==='walk')toast(label+'  ·  '+items[i],1.7)
}
function setup(){
 if(!audio.supported){
   $('#audioButton').hidden=true
   $('#audioButton').style.display='none'
   $('#volume').disabled=true
   $('#volume').nextElementSibling.textContent='不可用'
 }
 groups.forEach(([name,key,labels],g)=>{
  const group=document.createElement('div')
  group.id='group'+g
  group.innerHTML='<header>'+name+(key?'<kbd>'+key+'</kbd>':'<span id="drawSize" title="实际渲染分辨率"></span>')+'</header><div class="choices"></div>'
  for(let [i,label] of labels.entries()){
   const btn=document.createElement('button');btn.textContent=label
   btn.onclick=()=>select(g,i);group.lastChild.appendChild(btn)
  }
  $('#groups').appendChild(group);select(g,choice[g])
 })
 for(let el of document.querySelectorAll('.fullscreen'))el.onclick=async()=>{
  try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{}
 }
 $('#audioButton').onclick=()=>{
  $('#volume').value=master?0:58;$('#volume').dispatchEvent(new Event('input'))
 }
 for(let el of document.querySelectorAll('input'))el.oninput=()=>{
  const n=Number(el.value)/100;el.nextElementSibling.textContent=el.value+'%'
  if(el.id==='volume'){
   master=n;audio.volume(n);$('#audioButton use').setAttribute('href',n?'#sound':'#mute')
  }else sensitivity=n
 }
 $('#start').onclick=$('#resume').onclick=$('#close').onclick=enter
 $('#home').onclick=()=>{spawn();enter()}
 $('#pause').onclick=e=>{if(e.target===$('#pause'))enter()}
}
function pointer(){
 if(mobile)return
 if(document.pointerLockElement===canvas)return
 const fallback=()=>{if(page==='walk')toast('按住鼠标拖动视角，或再点一次画面锁定鼠标',4.2)}
 try{
  if(canvas.requestPointerLock)canvas.requestPointerLock()?.catch(fallback)
  else fallback()
 }catch{fallback()}
}
function enter(){
 if(page==='loading'||page==='walk')return
 document.activeElement?.blur()
 defocused=false;syncLook()
 show('walk');pointer()
 try{audio.unlock();if(!started)audio.chime(12,0,1.37)}catch(e){console.warn('Audio',e)}
 started=true;lastHint=performance.now();shown=0
}
function pause(){
 if(page!=='walk')return
 releaseTouch();syncLook()
 keyboard.clear();drag=false;vx=vz=0;show('pause');audio.silence(true)
 if(document.pointerLockElement)document.exitPointerLock()
}
function look(dx,dy){
 if(!Number.isFinite(dx)||!Number.isFinite(dy)||(!dx&&!dy))return
 // During pointer lock, a recenter or a queued OS event can be a whole
 // screen wide. Reject that sample. Limit smaller isolated spikes by the
 // preceding motion, without slowing a sustained sweep or changing gain.
 const stamp=performance.now(),gap=stamp-lastInput
 const mag=Math.hypot(dx,dy)
 if(mag>240||stamp-now>118)return
 if(gap>85)recentMotion=lastDX=lastDY=0
 const reversal=dx*lastDX+dy*lastDY<0
 const threshold=Math.max(36,recentMotion*(reversal?2.6:4.5))
 lastInput=stamp
 if(mag>threshold){
    const limit=Math.min(MAX_DELTA,Math.max(14,recentMotion*2.3))
    dx*=limit/mag;dy*=limit/mag
 }
 recentMotion=.38*recentMotion+.62*Math.min(MAX_DELTA,mag)
 lastDX=dx;lastDY=dy
 turnIn=0
 const s=.0022*sensitivity*player.fov/55
 // Bound each event, including spikes long after pointer lock was acquired.
 const yawDelta=wrapYaw(aimYaw-player.yaw)-clamp(dx,-MAX_DELTA,MAX_DELTA)*s
 const pitchDelta=clamp(aimPitch-clamp(dy,-MAX_DELTA,MAX_DELTA)*s,-PITCH_MAX,PITCH_MAX)-player.pitch
 // A burst of events between two frames must not queue a delayed spin.
 const scale=MAX_AIM/Math.max(MAX_AIM,Math.hypot(yawDelta,pitchDelta))
 aimYaw=wrapYaw(player.yaw+yawDelta*scale)
 aimPitch=player.pitch+pitchDelta*scale
}
function followLook(dt){
 // Cap angular travel across high-rate bursts and discard stale targets.
 if(dt>=.0899){syncLook();return}
 const gain=1-Math.exp(-dt/.009)
 player.yaw=wrapYaw(player.yaw+wrapYaw(aimYaw-player.yaw)*gain)
 player.pitch=clamp(player.pitch+(aimPitch-player.pitch)*gain,-PITCH_MAX,PITCH_MAX)
}
function controls(){
 enableTouch({canvas,playing:()=>page==='walk',look,pause,
  zoom:delta=>targetFov=clamp(targetFov+delta,22,81),
  cycle:i=>select(i,(choice[i]+1)%groups[i][2].length),
  autoface:()=>{if(!turnIn&&Math.abs(player.z-125.12)<.02&&Math.abs(player.yaw-.288)<.003){turnIn=.69;targetFov=55}}
 })
 status()
 document.addEventListener('pointerlockchange',()=>{
  if(!document.pointerLockElement)pause()
  else if(page!=='walk')document.exitPointerLock()
  else {drag=false;shown=0;syncLook();skipMouse=true}
 })
 canvas.addEventListener('mousedown',()=>{if(page==='walk'&&!document.pointerLockElement&&!mobile){drag=true;pointer()}})
 window.addEventListener('mouseup',()=>drag=false)
 window.addEventListener('mousemove',e=>{
  if(defocused||document.hidden)return
  if(skipMouse){skipMouse=false;return}
  if(page==='walk'&&(document.pointerLockElement===canvas||drag))look(e.movementX,e.movementY)
 })
 window.addEventListener('wheel',e=>{
  if(page==='walk'){
   targetFov=clamp(targetFov+clamp(e.deltaY,-120,120)*.042,22,81)
   e.preventDefault()
  }
 },{passive:false})
 window.addEventListener('keydown',e=>{
  if(e.ctrlKey||e.altKey||e.metaKey)return
  const k=e.code
  if(page==='welcome'&&k==='Enter'&&e.target===document.body){enter();return}
  if(k==='Escape'&&!e.repeat){if(page==='walk')pause();return}
  if(page!=='walk')return
  if(k.startsWith('Arrow'))e.preventDefault()
  keyboard.add(k)
  if(e.repeat)return
  if(k==='KeyH'){document.body.classList.toggle('clean');lastHint=performance.now()}
  for(let i=0;i<3;i++)if(k==='Key'+groups[i][1])select(i,(choice[i]+1)%groups[i][2].length)
  if(k==='KeyW'&&Math.abs(player.z-125.12)<.02&&Math.abs(player.yaw-.288)<.003){
   turnIn=.69;targetFov=55
  }
 })
 window.addEventListener('keyup',e=>keyboard.delete(e.code))
 let resizeTimer
 window.addEventListener('resize',()=>{
  const apply=()=>{resize(choice[3]);renderSize()}
  if(!mobile)return apply()
  clearTimeout(resizeTimer);resizeTimer=setTimeout(apply,140)
 })
 window.addEventListener('blur',()=>{
  defocused=true;drag=false;skipMouse=true;syncLook()
  keyboard.clear();if(document.hidden||!document.pointerLockElement)pause()
 })
 window.addEventListener('focus',()=>{defocused=false;skipMouse=true;syncLook()})
 document.addEventListener('visibilitychange',()=>{syncLook();skipMouse=true;if(document.hidden)pause();past=performance.now()})
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();pause();show('loading');window.walkLoadError('图形内存不足或渲染中断。请关闭其他标签页再重试。')})
 canvas.addEventListener('webglcontextrestored',()=>{if(!mobile)location.reload()})
}
function move(dt){
 const key=k=>Number(keyboard.has(k))
 if(turnIn>0){
  turnIn=Math.max(0,turnIn-dt)
  let d=turnIn/.69;aimYaw=player.yaw=.288*d*d*(3-2*d)
 }
 followLook(dt)
 const horizontal=(key('ArrowLeft')-key('ArrowRight'))*dt*1.26
 const vertical=(key('ArrowUp')-key('ArrowDown'))*dt*.94
 if(horizontal){player.yaw=wrapYaw(player.yaw+horizontal);aimYaw=wrapYaw(aimYaw+horizontal)}
 if(vertical){
  player.pitch=clamp(player.pitch+vertical,-PITCH_MAX,PITCH_MAX)
  aimPitch=clamp(aimPitch+vertical,-PITCH_MAX,PITCH_MAX)
 }
 const forward=key('KeyW')-key('KeyS')+stick.y,across=key('KeyD')-key('KeyA')+stick.x
 const fast=key('ShiftLeft')||key('ShiftRight'),speed=(fast?5.36:2.075)/Math.max(1,Math.hypot(forward,across))
 const sn=Math.sin(player.yaw),cs=Math.cos(player.yaw),k=1-Math.exp(-14*dt)
 vx+=((cs*across-sn*forward)*speed-vx)*k
 vz+=((-cs*forward-sn*across)*speed-vz)*k
 let x=player.x,z=player.z
 const n=Math.max(1,Math.ceil(dt*Math.max(speed,Math.hypot(vx,vz))/.07))
 for(let i=0;i<n;i++){
  let dx=dt*vx/n,dz=dt*vz/n
  if(valid(player.x+dx,player.z))player.x+=dx
  if(valid(player.x,player.z+dz))player.z+=dz
 }
 let distance=Math.hypot(player.x-x,player.z-z)
 motion+=((distance/Math.max(dt,.001)>.237?1:0)-motion)*k
 stride+=distance/(fast?1.397:.918)
 if(stride>=1){stride%=1;stepRight*=-1;audio.footstep(state,stepRight,fast);if(state.snowy>.34)track(player.x,player.z,player.yaw,t,stepRight)}
 if(distance<.001&&(forward||across)&&performance.now()-lastMove>5400){
  if(player.z<-309.6||player.z>337.6||Math.abs(player.x)>411.6)toast('已到漫步区域边缘，沿河岸折返吧')
  lastMove=performance.now()
 }
 floorY+=(ground(player.x,player.z,true)-floorY)*k
 player.fov+=(targetFov-player.fov)*(1-Math.exp(-9*dt))
 audio.updateAudio(state,player.x,player.z,player.yaw)
}
function animate(dt){

 if(page==='walk'){
  let prev=Math.floor(clock/900)
  clock=(clock+dt)%86400
  if(prev!==Math.floor(clock/900))audio.chime(Math.floor(clock/3600),Math.floor(clock/900)%4)
  move(dt)
  if(frame%12===0)status()
  $('#prompt').style.opacity=now-lastHint>7800?'0':'1'
  $('#toast').style.opacity=now<shown?'1':'0'
 }
 for(let k of Object.keys(target)){
  const delta=target[k]-state[k]
  state[k]=Math.abs(delta)<.0009?target[k]:state[k]+delta*(1-Math.exp(-dt*1.535))
 }
 let diff=clock-displayClock
 if(Math.abs(diff)>43200)displayClock+=Math.sign(diff)*86400
 displayClock+=(clock-displayClock)*(1-Math.exp(-dt*2.26))
 mechanics(t,displayClock)
 cam.position.set(player.x,1.7+inspectionY+floorY-Math.cos(stride*tau)*motion*.023,player.z)
 cam.rotation.set(player.pitch,player.yaw,Math.sin(stride*pi)*stepRight*.0027*motion,'YXZ')
 cam.fov=player.fov;cam.updateProjectionMatrix()
}
function loop(ms){
 now=ms
 const dt=clamp((now-past)*.001,0,.09);past=now
 if(!document.hidden&&page!=='loading'){
  t+=dt;frame++;animate(dt);draw(t,state)
 }
 requestAnimationFrame(loop)
}

async function start(){
 const assets=await getAssets()
 await finish(assets)
 progress(95,'正在准备第一帧画面')
 await paint()
 resize(choice[3]);setup()
 // Apply the selected season, time and weather before the welcome frame.
 Object.assign(state,target)
 controls()
 animate(0);draw(t,state)
 renderer.getContext().finish()
 counts.firstMs=performance.now()
 firstFrame()
 await paint()
 show('welcome')
 if(location.hash==='#inspect'){
   window.lab={player,choice,state,counts,select,rig,stats,ground,valid,blocked,checks,footCount,spawn,
    get page(){return page},get clock(){return displayClock},get seconds(){return t},
    pose(x,z,yaw=0,pitch=0,fov=55,height=1.7){
      inspectionY=height-1.7
      Object.assign(player,{x,z,yaw,pitch,fov});vx=vz=stride=motion=turnIn=0;targetFov=fov;floorY=ground(x,z,true);syncLook()
    },
    scene(g,h,r){
      select(0,g);select(1,h);select(2,r)
      Object.assign(state,target);displayClock=clock
    },
    testWheel(seconds){mechanics(seconds,displayClock);const result=rig();mechanics(t,displayClock);return result}
   }
 }
 past=performance.now();requestAnimationFrame(loop)
}
start().catch(e=>{console.error(e);window.walkLoadError('资源载入失败，请检查网络或关闭其他标签页后重试。')})
