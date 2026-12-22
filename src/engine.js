import {inflateSync} from 'three/addons/libs/fflate.module.js'
import {mobile,small,displayScale,progress,paint} from '../web/device.js'
import {contactField} from './navigation.js'
import {T,v,rand} from './geo.js'
import {footprintsInit,leaves} from './traces.js'
import {trees,season} from './trees.js'
import {importGLB,counts,lamps,cullDetails} from './model.js'
import {FXAAShader} from 'three/addons/shaders/FXAAShader.js'
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js'
import * as S from './shaders.js'
import * as temporal from './temporal.js'
import * as E from './effects.js'
export const renderer=new T.WebGLRenderer({canvas:document.querySelector('canvas'),antialias:false,powerPreference:'high-performance',alpha:false})
renderer.outputColorSpace=T.SRGBColorSpace
renderer.toneMapping=T.ACESFilmicToneMapping
renderer.shadowMap.enabled=true
renderer.shadowMap.type=T.PCFSoftShadowMap
renderer.shadowMap.autoUpdate=false
renderer.autoClear=false
renderer.info.autoReset=false
const city=new T.Scene(),bg=new T.Scene(),fx=new T.Scene(),sea=new T.Scene()
export const cam=new T.PerspectiveCamera(53,1,.255,1710)
cam.rotation.order='YXZ'
const mirrorCam=cam.clone()
const un={}
function set(k,x){if(un[k])un[k].value=x;else un[k]={value:x}}
for(let k of 'tm rainy snowy mist dusk night cold autumn spring wet quality mirrorY mirrorPass'.split(' '))set(k,0)
for(let k of ['sun','sunTint','skyTint','haze'])set(k,v())
for(let k of ['wideMatrix','nearMatrix','reflMatrix'])set(k,new T.Matrix4())
set('reflection',null);set('resolution',new T.Vector2());set('shadowStep',new T.Vector2())

const shader=(vertexShader,fragmentShader,opts={})=>new T.ShaderMaterial({uniforms:un,vertexShader,fragmentShader,side:T.DoubleSide,...opts})
const anisotropy=Math.min(renderer.capabilities.getMaxAnisotropy(),mobile?(small?2:4):Infinity)
export async function textures(data){
 const loader=new T.TextureLoader()
 const entries=Object.entries(data)
 let ready=0
 async function loadNext(){
  while(entries.length){
   const [k,src]=entries.shift()
   if(k==='visibility'){
    const res=await fetch(src)
    if(!res.ok)throw Error('Visibility field '+res.status)
    const raw=inflateSync(new Uint8Array(await res.arrayBuffer()))
    if(raw.length!==4096*2048*2)throw Error('Visibility field length')
    const t=new T.DataTexture(raw,4096,2048,T.RGFormat)
    t.name='Facade horizons and contact distances'
    t.generateMipmaps=true;t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter
    t.needsUpdate=true;set('visibilityMap',t)
   }else if(k==='pbr'){
    const res=await fetch(src)
    if(!res.ok)throw Error('Material maps '+res.status)
    const width=1024,depth=8,size=width*width
    const planes=inflateSync(new Uint8Array(await res.arrayBuffer()))
    if(planes.length!==size*depth*4)throw Error('Material atlas length')
    const pixels=new Uint8ClampedArray(planes.length)
    for(let j=0;j<depth;j++){
      let p=j*size*4
      for(let i=p;i<(j*4+1)*size;i++){
        pixels[p++]=128+(planes[i]-32)*4
        pixels[p++]=128+(planes[i+size]-32)*4
        pixels[p++]=planes[i+size*2]*255/48
        pixels[p++]=planes[i+size*3]*255/48
      }
    }
    // XY normal, scalar linear reflectance and roughness. No sRGB transfer.
    const t=new T.DataArrayTexture(new Uint8Array(pixels.buffer),width,width,depth)
    t.name='London • material relief'
    t.colorSpace=T.NoColorSpace
    t.wrapS=t.wrapT=T.RepeatWrapping
    t.generateMipmaps=true;t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter
    t.anisotropy=anisotropy;t.needsUpdate=true
    set('masonryMap',t)
   }else if(k==='occluder'){
    // Direct single-channel depth avoids an RGBA decode and two full size
    // 4096x2048 canvas surfaces on WebKit. Deflated data is byte-exact.
    const res=await fetch(src)
    if(!res.ok)throw Error('Depth texture '+res.status)
    const raw=new Uint8Array(await res.arrayBuffer()),w=4096,h=2048
    const heights=inflateSync(raw,{out:new Uint8Array(w*h)})
    if(heights.length!==w*h)throw Error('Bad occlusion depth')
    const field=new T.DataTexture(heights,w,h,T.RedFormat)
    field.minFilter=field.magFilter=T.LinearFilter;field.needsUpdate=true
    set('occluderMap',field)
   }else{
    const t=await loader.loadAsync(src)
    t.flipY=false;t.wrapS=t.wrapT=T.RepeatWrapping
    if(['day','sunset','grey','night'].includes(k)){t.wrapT=T.ClampToEdgeWrapping;t.colorSpace=T.SRGBColorSpace}
    else t.colorSpace=T.NoColorSpace
    t.anisotropy=anisotropy
    set((({sunset:'dusk',grey:'over',asphalt:'road'})[k]||k)+'Map',t)
   }
   progress(72+17*(++ready/Object.keys(data).length),'正在载入天空和街道材质')
  }
 }
 await Promise.all(Array.from({length:mobile?2:5},loadNext))
}
bg.add(new T.Mesh(new T.BoxGeometry(2,2,2),shader(S.skyVert,S.skyFrag,{depthTest:false,depthWrite:false,side:T.BackSide})))
bg.children[0].frustumCulled=false
const hasHDR=renderer.extensions.has('EXT_color_buffer_float')
function target(w=1,h=1,samples=0,depth=false,hdr=true){
 const r=new T.WebGLRenderTarget(w,h,{type:hdr&&hasHDR?T.HalfFloatType:T.UnsignedByteType,depthBuffer:true,samples})
 if(depth)r.depthTexture=new T.DepthTexture(w,h,T.UnsignedIntType)
 return r
}
const main=target(1,1,0,true),mir=target(),street=target()
let mode=1,width,height,waterY=-8.35
const skyLight=new T.HemisphereLight(),direction=new T.DirectionalLight(),bulbs=[]
// Keep the shadow samples on a fixed light-space grid. Blend compact
// and broad PCF kernels according to measured blocker separation in metres.
// Unlike stretching the offsets, the outer taps fade to zero at cell edges.
const shadows=T.ShaderChunk.shadowmap_pars_fragment
const pcfsStart=shadows.indexOf('#elif defined( SHADOWMAP_TYPE_PCF_SOFT )')
const pcfsEnd=shadows.indexOf('#elif defined( SHADOWMAP_TYPE_VSM )',pcfsStart)
if(pcfsStart<0||pcfsEnd<0)throw Error('Three.js PCFSoft shader layout')
T.ShaderChunk.shadowmap_pars_fragment=shadows.slice(0,pcfsStart)+`
 #elif defined( SHADOWMAP_TYPE_PCF_SOFT )
  vec2 coord=shadowCoord.xy*shadowMapSize-.5;
  ivec2 home=ivec2(floor(coord));
  vec2 phase=fract(coord);
  vec2 covered=vec2(0.),totalWeight=vec2(0.);
  float blockerWeight=0.,blockerDist=0.;
  for(int iy=-1;iy<=2;iy++)for(int ix=-1;ix<=2;ix++){
   ivec2 tap=ivec2(ix,iy);
   vec2 dist=abs(vec2(tap)-phase);
   vec2 tight=max(vec2(0.),1.-dist/1.225);
   vec2 soft=max(vec2(0.),1.-dist*.5);
   vec2 w=vec2(tight.x*tight.y,soft.x*soft.y);
   ivec2 at=clamp(home+tap,ivec2(0),ivec2(shadowMapSize)-1);
   float gap=(shadowCoord.z-unpackRGBAToDepth(texelFetch(shadowMap,at,0)))*950.;
   float occluded=smoothstep(0.,.031,gap);
   covered+=w*occluded;
   totalWeight+=w;
   blockerDist+=clamp(gap,0.,24.)*w.y*occluded;
   blockerWeight+=w.y*occluded;
  }
  float penumbra=smoothstep(.3,12.,blockerDist/max(blockerWeight,.0001));
  vec2 factors=covered/totalWeight;
  shadow=1.-mix(factors.x,factors.y,clamp(shadowRadius*(.34+.66*penumbra),0.,1.));
 `+shadows.slice(pcfsEnd)
direction.castShadow=true;direction.shadow.mapSize.set(4096,4096)
Object.assign(direction.shadow.camera,{left:-232,right:232,top:205,bottom:-205,near:50,far:1000})
direction.shadow.camera.updateProjectionMatrix()
direction.shadow.normalBias=.065;direction.shadow.bias=-.000032
direction.target.position.set(-35,26,-52)
city.add(direction,direction.target,skyLight)
for(let i=0;i<2;i++){const l=new T.PointLight(0xffbd6a,0,16,2);bulbs.push(l);city.add(l)}
const lastSun=v()
// Filter the same radiance used by the sky and water, once at load time.
// Three samples the PMREM at the roughness of each Standard/Physical surface.
const noon=[-.678,.731,.513], horizon=[.554,.783,1.096], beam=[.991,1.,1.027]
function buildProbe(){
 const filter=new T.PMREMGenerator(renderer)
 un.sun.value.fromArray(noon).normalize()
 un.sunTint.value.fromArray(beam)
 un.skyTint.value.set(1,1.09,1.21)
 un.haze.value.fromArray(horizon)
 set('skyProbe',1)
 try{
   const env=filter.fromScene(bg,0,.1,10,{size:256})
   env.texture.name='Thames • daylight sky and ground bounce'
   city.environment=env.texture
 }finally{
   set('skyProbe',0)
   filter.dispose()
 }
}

function streetLights(){
 const data=new Uint8Array(1024*1024)
 for(const p of lamps){
  for(let x=Math.floor(p.x)-14;x<p.x+14;x++)for(let z=Math.floor(p.z)-14;z<p.z+14;z++){
   const d=(p.x-x-.5)**2+(p.z-z-.5)**2,i=(z+512)*1024+x+512
   data[i]=Math.min(255,data[i]+(p.y>5?85:229)*Math.exp(-d/38))
  }
 }
 const map=new T.DataTexture(data,1024,1024,T.RedFormat);map.needsUpdate=true
 map.minFilter=map.magFilter=T.LinearFilter;set('illumMap',map)
 // Eight bridge standards on each side. Single bar for the three lanterns on each standard.
 const posts=lamps.filter(p=>p.y>5&&p.x<0&&Math.abs(p.x)<15&&Math.abs(p.z)<125)
 const centers=[]
 for(const p of posts)if(!centers.some(q=>Math.abs(p.z-q.z)<.08))centers.push(p)
 set('bridgePool',centers.slice(0,8).map(p=>new T.Vector2(p.z,p.y)))
}
function particles(){
 const g=new T.InstancedBufferGeometry()
 g.copy(new T.PlaneGeometry(2,2))
 let a=new Float32Array(3*18600)
 for(let i=0;i<a.length;i++)a[i]=rand()
 g.setAttribute('seed',new T.InstancedBufferAttribute(a,3))
 g.instanceCount=a.length/3
 const m=new T.Mesh(g,shader('varying vec2 vUv;\n'+E.particleVert.replace('void main(){','void main(){vUv=uv;'),E.particleFrag,{transparent:true,depthWrite:false,side:T.FrontSide}))
 m.frustumCulled=false;fx.add(m);return m
}
particles()
const trailScene=new T.Scene(),leavesScene=new T.Scene()

const splashes=new T.Scene()
function makeSplashes(){
 const geom=new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(2,2))
 const seeds=new Float32Array(1480*3)
 for(let i=0;i<seeds.length;i++)seeds[i]=rand()
 geom.setAttribute('seed',new T.InstancedBufferAttribute(seeds,3));geom.attributes.seed.meshPerAttribute=4;geom.instanceCount=4*seeds.length/3
 const obj=new T.Mesh(geom,shader(E.splashVert,E.splashFrag,{transparent:true,depthWrite:false,side:T.FrontSide}))
 obj.frustumCulled=false;splashes.add(obj)
}
export async function finish(assets){
 const world=await importGLB(city,un,shader(E.waterVert,E.waterFrag),assets,anisotropy)
 progress(72,'正在准备环境材质');await paint()
 await textures(assets.textures)
 progress(90,'正在布置河岸与路灯');await paint()
 sea.add(world.water);waterY=world.waterLevel
 streetLights();trees(city,un,anisotropy)
 const occlusion=new T.CanvasTexture(contactField(mobile?.5:1));occlusion.flipY=false;occlusion.anisotropy=anisotropy;set("contactMap",occlusion)
 footprintsInit(trailScene,un);leaves(leavesScene,un);makeSplashes()
 if(hasHDR)buildProbe()
}
const fsCam=new T.OrthographicCamera(-1,1,1,-1,.1,4)
fsCam.position.z=1
const ldr=new T.WebGLRenderTarget(1,1,{depthBuffer:false})
const fxaaUniforms={tDiffuse:{value:ldr.texture},resolution:{value:new T.Vector2()}}
// Single mip level avoids undefined implicit derivatives inside FXAA's
// data-dependent endpoint search on D3D. Keep a single exit in ApplyFXAA.
const fxaaSrc=FXAAShader.fragmentShader
 .replace('_SubpixelBlending = 1.0;', '_SubpixelBlending = 0.48;')
 .replace('_RelativeThreshold = 0.063;', '_RelativeThreshold = 0.092;')
 .replace('texture( tex2D, uv )','textureLod( tex2D, uv, 0. )')
 .replace('vec2 edgeStep;', 'vec2 edgeStep=vec2(0.);')
 .replace('float pDistance, nDistance;','float pDistance=0., nDistance=0.;')
 .replace('float shortestDistance;', 'float shortestDistance=0.;')
 .replace('bool deltaSign;', 'bool deltaSign=false;')
 .replace(/if \( ShouldSkipPixel[^]*?float pixelBlend/, 'if (!ShouldSkipPixel(luminance)){ float pixelBlend')
 .replace(/return Sample\( tex2D, uv \);\s*\}\s*void main/, '} return Sample( tex2D, uv ); } void main')
const edges=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({...FXAAShader,fragmentShader:fxaaSrc,uniforms:fxaaUniforms,toneMapped:false,depthTest:false,depthWrite:false}))
const postU={projY:{value:2},toneMappingExposure:{value:1},inv:{value:new T.Vector2()},frame:{value:null},zBuffer:{value:main.depthTexture},clip:{value:new T.Vector2(cam.far*cam.near/(cam.far-cam.near),cam.far/(cam.far-cam.near))}}
for(const k of ['quality','rainy','snowy','mist','night','dusk'])postU[k]=un[k]
if(mobile)postU.quality={value:0}
const post=new T.Mesh(new T.PlaneGeometry(2,2),shader(E.postVert,E.postFrag,{uniforms:postU,toneMapped:false,depthTest:false,depthWrite:false}))
// The transparent sky and all ordinary surfaces carry alpha <= 1. Only luminous
// windows and lamp glass write an HDR coverage flag, preserving proper occlusion.
const bloom=new UnrealBloomPass(new T.Vector2(64,64),.36,.272,.33)
bloom.materialHighPassFilter.fragmentShader=`
varying vec2 vUv;uniform sampler2D tDiffuse;uniform float luminosityThreshold;
void main(){
 vec2 pixel=.52/vec2(textureSize(tDiffuse,0));
 vec3 total=vec3(0.);
 for(int i=0;i<4;i++){
 vec4 sampleCol=texture2D(tDiffuse,vUv+pixel*vec2(i%2==1?1.:-1.,i>1?1.:-1.));
 float emit=smoothstep(1.014,1.31,sampleCol.a)*smoothstep(.17,1.,sampleCol.r);
 total+=sampleCol.rgb*emit;
 }
 gl_FragColor=vec4(total*.25,0.);
}`
export function resize(q=mode){
 mode=q;set('quality',q);temporal.reset()
 const w=Math.max(2,innerWidth),h=Math.max(2,innerHeight),p=displayScale(w,h,q)
 if(mobile)postU.quality.value=q===2?1:0
 width=Math.max(2,Math.round(w*p));height=Math.max(2,Math.round(h*p))
 renderer.setSize(width,height,false);cam.aspect=w/h;cam.updateProjectionMatrix()
 main.setSize(width,height);ldr.setSize(width,height);fxaaUniforms.resolution.value.set(1/width,1/height)
 const f=mobile?Math.min([.33,.43,.51][mode],[320,490,660][mode]/width):Math.min([.34,.47,.56][mode], [560,895,1152][mode]/width)
 mir.setSize(Math.ceil(width*f),Math.ceil(height*f))
 street.setSize(Math.ceil(width*f*.87),Math.ceil(height*f*.87))
 const bloomScale=mobile?(q===2?.44:0):.67
 bloom.setSize(Math.max(64,Math.round(width*bloomScale)),Math.max(64,Math.round(height*bloomScale)))
 postU.inv.value.set(1/width,1/height);un.resolution.value.set(width,height)
 const shadowSize=Math.min(renderer.capabilities.maxTextureSize,mobile?[1024,1536,2048][q]:[2048,4096,4096][q])
 const sh=direction.shadow
 if(sh.mapSize.x!==shadowSize){sh.map?.dispose();sh.map=null;sh.mapSize.setScalar(shadowSize)}
 sh.bias=shadowSize>2048?-.000026:-.000054;sh.normalBias=shadowSize>2048?.048:.098
 lastSun.set(0,0,0);reflectionAge=999
}

const ray=v(),up=v(),mirrorLook=v(),waterVP=new T.Matrix4(),groundVP=new T.Matrix4()
let needShadow=true,reflectionAge=999,wasRain=false,wasBare=false,pass=0
const priorQ=new T.Quaternion(),priorPos=v()
function renderCity(camera,target){
 cullDetails(cam,camera,needShadow)
 renderer.setRenderTarget(target);renderer.clear()
 renderer.render(bg,camera)
 if(needShadow){renderer.shadowMap.needsUpdate=true;needShadow=false}
 renderer.render(city,camera)
}
function reflect(y,buffer,matrix){
 mirrorCam.copy(cam);mirrorCam.position.y=2*y-cam.position.y
 cam.getWorldDirection(ray);ray.y*=-1
 up.set(0,1,0).applyQuaternion(cam.quaternion);up.y*=-1
 mirrorCam.up.copy(up)
 mirrorCam.lookAt(mirrorLook.copy(mirrorCam.position).add(ray))
 mirrorCam.updateMatrixWorld()
 matrix.multiplyMatrices(mirrorCam.projectionMatrix,mirrorCam.matrixWorldInverse)
 set('mirrorPass',1);set('mirrorY',y);set('reflection',null)
 renderCity(mirrorCam,buffer)
 set('mirrorPass',0)
}
const lightColor=new T.Color(),sunVec=v(),weights=v()
function lighting(s){
 const {dusk:d,night:n,rainy:r,snowy:w,mist:m,cold}=s,a=1-n-d,g=r+w+m
 const mix=(dst,day,eve,night)=>{
   const x=a*day[0]+d*eve[0]+n*night[0],y=a*day[1]+d*eve[1]+n*night[1],z=a*day[2]+d*eve[2]+n*night[2]
   return dst.isColor?dst.setRGB(x,y,z):dst.set(x,y,z)
 }
 const fair=a*(1-g)
 mix(sunVec,noon,[-.804,.186,-.57],[-.45,.652,.8]).normalize()
 if(sunVec.distanceToSquared(lastSun)>.000002||wasBare!==(cold>.68)){
   lastSun.copy(sunVec);needShadow=true;wasBare=cold>.68
   direction.position.copy(direction.target.position).addScaledVector(lastSun,496)
 }
 un.sun.value.copy(lastSun)
 mix(un.sunTint.value,beam,[1.75,.68,.185],[.016,.024,.048]).multiplyScalar(1-.995*g)
 mix(un.skyTint.value,[1,1.09,1.21],[.612,.397,.35],[.054,.103,.201]).multiplyScalar(1-.43*r)
 mix(un.haze.value,horizon,[1.485,.455,.121],[.046,.047,.055])
 mix(weights,[.344,.469,.623],[.369,.293,.322],[.081,.076,.074])
 un.haze.value.lerp(weights,r*.966)
 mix(weights,[.743,.815,.92],[.617,.487,.476],[.067,.097,.155])
 un.haze.value.lerp(weights,w*.957)
 mix(weights,[.558,.617,.673],[.416,.325,.278],[.046,.054,.068])
 un.haze.value.lerp(weights,m)
 mix(direction.color,[1,.903,.771],[1,.407,.121],[.46,.678,1])
 direction.color.lerp(lightColor.fromArray(beam),fair)
 direction.intensity=(5.06*a+.36*fair+3.67*d+.246*n)*(1-.965*r-.925*w-.986*m)
 direction.shadow.intensity=1-.8*g
 direction.shadow.radius=1.+.74*d+.62*g
 mix(skyLight.color,[.716,.859,1],[.875,.657,.671],[.26,.419,.716])
 skyLight.color.lerp(lightColor.setRGB(.84,.902,1),g*(1-.74*n))
 mix(skyLight.groundColor,[.618,.532,.43],[.777,.457,.319],[.236,.223,.327])
 skyLight.intensity=( (.675+.131*g)*a+.671*d+.362*n)*(1+.742*r+1.09*w+.82*m)
 skyLight.color.lerp(lightColor.setRGB(.699,.829,1.),fair)
 skyLight.groundColor.lerp(lightColor.setRGB(.52,.522,.537),fair)
 skyLight.intensity*=1+(hasHDR?-.285:.492)*fair
 city.environmentIntensity=(.145*a+.119*d+.038*n+.338*fair)*(1-.155*r-.42*m)
 renderer.toneMappingExposure=(.888*a-.098*fair+1.086*d+1.295*n)*(1-.071*w+.137*r)
 const k=n+.46*d+.22*a*m
 if(k>.001){
   lamps.sort((p,q)=>p.distanceToSquared(cam.position)-q.distanceToSquared(cam.position))
   for(let i=0;i<bulbs.length;i++){
     let p=lamps[i]
     if(i===1)p=lamps.find(x=>x.distanceToSquared(lamps[0])>16)||p
     bulbs[i].position.copy(p);bulbs[i].position.y-=.38
     bulbs[i].intensity=k*21*Math.max(0,1-p.distanceTo(cam.position)/24)
   }
 }else for(let b of bulbs)b.intensity=0
}
const lastCamera=v(),lastRotation=new T.Quaternion()
let lastFov=0
export function draw(t,s){
 renderer.info.reset();pass++
 set('tm',t);for(const k of Object.keys(s))set(k,s[k])
 set('wet',s.rainy)
 season(s);lighting(s)
 const wet=s.rainy>.002&&cam.position.y>.11
 const motion=priorQ.angleTo(cam.quaternion)>.0027||cam.position.distanceToSquared(priorPos)>.077
 const refresh=needShadow||wet!==wasRain||(mobile?
   reflectionAge>=(motion?[2,2,1][mode]:[5,4,2][mode]):
   motion||reflectionAge>=(mode===0?3:mode===1?2:1))
 if(wet&&(!mobile||mode<2)){
   // Spread two render targets across frames instead of stalling every
   // other frame. Both are projected using their own last camera matrix.
   const reset=!wasRain||reflectionAge>90||priorQ.angleTo(cam.quaternion)>.052||cam.position.distanceToSquared(priorPos)>.15
   if(reset||pass%2===0)reflect(waterY,mir,waterVP)
   if(reset||pass%2===1)reflect(0,street,groundVP)
   reflectionAge=0;priorQ.copy(cam.quaternion);priorPos.copy(cam.position)
 }else if(refresh){
  reflect(waterY,mir,waterVP)
  if(wet)reflect(0,street,groundVP)
  reflectionAge=0;priorQ.copy(cam.quaternion);priorPos.copy(cam.position)
 }
 wasRain=wet;reflectionAge++
 const displaced=cam.position.distanceToSquared(lastCamera)>1e-10||lastRotation.angleTo(cam.quaternion)>.000001||Math.abs(cam.fov-lastFov)>.0001
 if(lastRotation.angleTo(cam.quaternion)>.129||cam.position.distanceToSquared(lastCamera)>1.44||Math.abs(cam.fov-lastFov)>4.)temporal.reset()
 if(hasHDR&&!mobile&&mode>0&&displaced)temporal.jitter(cam,width,height)
 lastCamera.copy(cam.position);lastRotation.copy(cam.quaternion);lastFov=cam.fov
 set('reflection',wet?street.texture:null);un.reflMatrix.value.copy(groundVP)
 renderCity(cam,main)
 set('reflection',mir.texture);un.reflMatrix.value.copy(waterVP)
 set('sunDepth',direction.shadow.map?.texture||null)
 set('waterShadowMatrix',direction.shadow.matrix)
 renderer.render(sea,cam)
 if(s.snowy>.005)renderer.render(trailScene,cam)
 if(s.autumn+s.spring>.003)renderer.render(leavesScene,cam)
 if(s.rainy>.01)renderer.render(splashes,cam)
 if(s.rainy+s.snowy>.002)renderer.render(fx,cam)
 if(hasHDR&&(!mobile||mode===2)&&s.night+s.dusk+s.mist>.012){
   bloom.strength=.245*s.night+.185*s.dusk+.193*s.mist
   bloom.radius=.24+.245*s.mist
   bloom.render(renderer,null,main,.016,false)
 }
 postU.projY.value=cam.projectionMatrix.elements[5]
 postU.frame.value=hasHDR&&!mobile&&mode>0?temporal.resolve(renderer,cam,fsCam,main):main.texture
 postU.toneMappingExposure.value=renderer.toneMappingExposure
 renderer.setRenderTarget(ldr);renderer.render(post,fsCam)
 renderer.setRenderTarget(null);renderer.render(edges,fsCam)
}
export function stats(){
 const info=renderer.info.render
 return {width,height,mode,mobile,bloomEnabled:hasHDR&&(!mobile||mode===2),ssao:postU.quality.value>.49,anisotropy,near:cam.near,far:cam.far,aa:hasHDR&&!mobile&&mode>0?"TAA + FXAA":"FXAA",frames:pass,HDR:hasHDR,exposure:renderer.toneMappingExposure,shadow:direction.shadow.mapSize.x,
 calls:info.calls,triangles:info.triangles,mirror:[mir.width,mir.height],waterY,wet:wasRain,lights:bulbs.map(l=>l.intensity),cam:[...cam.position.toArray(),...cam.quaternion.toArray(),cam.fov]}
}
