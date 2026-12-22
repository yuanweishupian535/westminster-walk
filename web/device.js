// Identify an iPad even if it requests the desktop version of the site.
// Keep this decision stable across changes of orientation and external keyboards.
export const ios=/iPhone|iPad|iPod/i.test(navigator.userAgent) ||
 (navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)
export const mobile=ios || (navigator.maxTouchPoints>0 &&
 (matchMedia('(pointer:coarse)').matches || /Android|Mobile/i.test(navigator.userAgent)))
const cores=navigator.hardwareConcurrency||4
const ram=navigator.deviceMemory||0
export const small=mobile&&((ram>0&&ram<=3)||cores<=4||Math.min(screen.width,screen.height)<370)
export const defaultQuality=mobile?(small?0:1):(cores>=8?2:1)
export function displayScale(w,h,q){
 const scale=mobile?(small?[.9,1.08,1.34]:[1,1.32,1.5]):[1,1.5,2]
 const max=mobile?(small?[300000,475000,740000]:[415000,740000,1150000]):[1090000,2440000,4096000]
 return Math.min(devicePixelRatio||1,scale[q],Math.sqrt(max[q]/Math.max(1,w*h)))
}
export function progress(percent,label){
 const n=Math.min(100,Math.max(0,Math.round(percent)))
 document.getElementById('loadtext').textContent=label
 document.getElementById('percent').textContent=n+'%'
 document.getElementById('meter').style.transform='scaleX('+n/100+')'
 document.getElementById('loading').setAttribute('aria-valuenow',String(n))
}
export const paint=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))

