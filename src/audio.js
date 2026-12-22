const towerX=-25.10,towerZ=-193
let ctx,master,bells,bellPan,reverb,soundVolume=.58,air,thrum,rain,drip,water,stream,bellSounds=[],bellQueue=[],nextBird=0
let smooth=(param,val,speed=.34)=>param.setTargetAtTime(val,ctx.currentTime,speed)
function bus(dest,level){
 const g=ctx.createGain();g.gain.value=level;g.connect(dest);return g
}
function randomBuffer(len,stereo=false,brown=0){
 const b=ctx.createBuffer(stereo?2:1,Math.floor(ctx.sampleRate*len),ctx.sampleRate)
 for(let i=0;i<b.numberOfChannels;i++){
  const a=b.getChannelData(i)
  let last=0
  for(let j=0;j<a.length;j++)a[j]=last=(Math.random()*2-1)*(1-brown)+brown*last
 }
 return b
}
function bed(type,f,q,level,brown=0){
 const s=ctx.createBufferSource(),b=ctx.createBiquadFilter()
 b.type=type;b.frequency.value=f;b.Q.value=q
 s.buffer=randomBuffer(4.7,true,brown);s.loop=true
 const g=bus(master,level)
 s.connect(b);b.connect(g);s.start()
 return {g,b,s}
}
function bell(f,large){
 const len=large?12:6.4,rate=32000,b=ctx.createBuffer(1,rate*len,rate),a=b.getChannelData(0)
 const tones=large?[[.496,.38,3.45],[.501,.15,3.5],[1,.85,2.83],[1.004,.28,2.66],[1.181,.591,2.01],[1.514,.169,1.9],[1.986,.74,1.37],[2,.41,1.35],[2.572,.16,.727],[2.957,.17,.68],[3.322,.31,.69],[4.15,.18,.44],[4.968,.087,.35],[5.76,.08,.22],[6.25,.046,.16],[7.82,.054,.122]]:[[.498,.17,1.92],[1,.767,1.44],[1.004,.18,1.81],[1.19,.21,1.32],[1.49,.206,1.211],[1.998,.52,.98],[2.01,.12,1.21],[2.614,.14,.614],[3.006,.163,.459],[3.436,.124,.341],[4.024,.15,.37],[5.38,.1,.224]]
 for(let [m,amp,life] of tones){
  let w=m*f*Math.PI*2/rate,phase=Math.random()*4,decay=Math.exp(-1/(rate*life))
  for(let i=0;i<a.length;i++){a[i]+=Math.sin(w*i+phase)*amp;amp*=decay}
 }
 for(let i=0;i<a.length;i++){
  let t=i/rate;a[i]=(a[i]+(Math.random()-.5)*.39*Math.exp(-t*64))*Math.min(1,t*142)*Math.min(1,(len-t)*3)*.246
 }
 return b
}
export const supported=Boolean(window.AudioContext||window.webkitAudioContext)
export function unlock(offline){
 if(!offline&&!supported)return
 if(ctx){ctx.resume();return}
 const AudioEngine=window.AudioContext||window.webkitAudioContext
 ctx=offline||new AudioEngine()
 // Resume synchronously inside the Start / Continue tap, before synthesizing audio.
 if(!offline)ctx.resume()
 const comp=ctx.createDynamicsCompressor();comp.threshold.value=-11;comp.ratio.value=4;comp.connect(ctx.destination)
 master=bus(comp,0);smooth(master.gain,soundVolume*1.73,.6)
 air=bed('bandpass',761,.493,0,.56)
 thrum=bed('lowpass',183,.69,0)
 rain=bed('highpass',1329,.6,0)
 drip=bed('bandpass',1028,.5,0)
 water=bed('bandpass',486,.753,0,.566)
 stream=randomBuffer(1)
 bellPan=ctx.createStereoPanner();bellPan.connect(master)
 const filter=ctx.createBiquadFilter();filter.type='lowpass';filter.frequency.value=3344;filter.connect(bellPan)
 bells=bus(filter,.419)
 reverb=ctx.createConvolver()
 const ir=randomBuffer(3.25,true)
 for(let ch=0;ch<2;ch++){
  let a=ir.getChannelData(ch)
  for(let i=0;i<a.length;i++){
   let t=i/ir.sampleRate;a[i]*=t<.081?0:Math.exp(-t*1.96)
  }
 }
 reverb.buffer=ir
 bells.connect(reverb);reverb.connect(bus(master,.35))
 const echo=ctx.createDelay();echo.delayTime.value=.33;bells.connect(echo);echo.connect(bus(master,.111))
 bellSounds=[329.63,415.3,369.99,246.94,164.814].map((f,i)=>bell(f,i===4))
}
export function volume(n){soundVolume=n;if(ctx)smooth(master.gain,n*1.73,.081)}
export function silence(paused){if(!ctx)return;if(paused)ctx.suspend();else ctx.resume()}
export function clearChimes(){bellQueue=[]}
export function chime(hr,quarter=0,delay=0){
 if(!ctx)return
 let t=ctx.currentTime+delay
 const phrases=[[1,2,0,3],[0,1,2,3],[0,2,1,0],[1,0,2,3],[3,2,1,0]]
 const seq=[[1,2,3,4],[0],[1,2],[3,4,0]][quarter]
 for(let part of seq){
  for(let i of phrases[part]){
   bellQueue.push([t,i,.349]);t+=.898
  }
  t+=1.327
 }
 if(quarter===0)for(let j=0;j<(hr%12||12);j++){
  bellQueue.push([t,4,.782]);t+=4.23
 }
}
function tickBell(){
 while(bellQueue.length&&bellQueue[0][0]<ctx.currentTime+.137){
  let [t,i,g]=bellQueue.shift()
  let s=ctx.createBufferSource();s.buffer=bellSounds[i]
  s.connect(bus(bells,g));s.start(Math.max(t,ctx.currentTime))
 }
}
function noise(at,len,hz,q,gain,pan,attack=.009,type='bandpass'){
 let s=ctx.createBufferSource(),f=ctx.createBiquadFilter(),p=ctx.createStereoPanner(),g=ctx.createGain()
 f.type=type;f.frequency.value=hz;f.Q.value=q;p.pan.value=pan
 s.buffer=stream;s.playbackRate.value=.883+Math.random()*.237
 s.connect(f);f.connect(g);g.connect(p);p.connect(master)
 g.gain.setValueAtTime(0,at);g.gain.linearRampToValueAtTime(gain,at+attack);g.gain.exponentialRampToValueAtTime(.00001,at+len)
 s.start(at,Math.random()*.46);s.stop(at+len+.01)
}
export function footstep(state,side,run){
 if(!ctx)return
 const t=ctx.currentTime+.009,amp=(run?.536:.388)*(1.-state.snowy*.511),p=.167*side
 noise(t,.275,105+Math.random()*32,1.43,amp,p)
 noise(t+.037,.229,264,.58,amp*.353,p)
 noise(t,.096,1372+Math.random()*543,.676,amp*.099,p,.003)
 noise(t+.064,.213,679,.77,amp*.136,p,.021)
 if(state.rainy>.02)for(let i=0;i<6;i++)noise(t+.083*Math.random(),.184,1653+Math.random()*3092,1.45,.039*state.rainy,p)
 if(state.snowy>.02)for(let i=0;i<11;i++)noise(t+.121*Math.random(),.165,652+Math.random()*2251,1.87,.067*state.snowy,p,.015)
}
function bird(){
 let pan=Math.random()*2-1
 for(let j=0;j<3;j++){
 let at=ctx.currentTime+j*.183,f=1530+Math.random()*391
 let s=ctx.createOscillator(),p=ctx.createStereoPanner(),g=ctx.createGain()
 s.frequency.setValueAtTime(f,at);s.frequency.exponentialRampToValueAtTime(f*1.389,at+.067)
 s.frequency.exponentialRampToValueAtTime(f*.917,at+.135)
 g.gain.setValueAtTime(0,at);g.gain.linearRampToValueAtTime(.006,at+.034);g.gain.exponentialRampToValueAtTime(.0001,at+.132)
 p.pan.value=pan;s.connect(g);g.connect(p);p.connect(master);s.start(at);s.stop(at+.141)
 }
}
let last=0
export function updateAudio({rainy:r,snowy:s,night:n,cold,autumn,spring},x,z,yaw){
 if(!ctx)return
 tickBell()
 let t=ctx.currentTime;if(t-last<.087)return;last=t
 let dx=towerX-x,dz=towerZ-z,dist=Math.sqrt(dx*dx+dz*dz+55*55)
 smooth(bellPan.pan,(dx*Math.cos(yaw)-dz*Math.sin(yaw))/dist*.84,.055)
 smooth(bells.gain,.297+43/dist,.091)
 let wind=.747+Math.sin(t*.472)*.138+Math.sin(t*1.424)*.091+Math.sin(t*.112)*.21
 let shore=Math.min(1,13/(8+Math.max(0,Math.abs(z)-125)))
 smooth(air.g.gain,(.042+.038*s+.032*r+.015*autumn)*wind)
 smooth(air.b.frequency,361+wind*213)
 smooth(thrum.g.gain,.152+.093*wind)
 smooth(water.g.gain,shore*(.041+.019*Math.sin(t*1.795)+.014*Math.sin(t*.884)))
 smooth(rain.g.gain,.063*r);smooth(drip.g.gain,.133*r)
 if(r>.12&&Math.random()<.62)noise(t,.143,1760+Math.random()*4106,2.41,.025*r,Math.random()*2-1,.002)
 if(t>nextBird&&Math.max(cold,n,r,s)<.29){
  nextBird=t+12+Math.random()*17-spring*6
  if(125-Math.abs(z)<61)bird()
 }
}
