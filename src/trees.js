import {T,K,v,pi,tau,sin,cos,sides,box,cyl,rod,quad,panel,ring,ball,profile,local,tilt,solidShape,line,floor,model,put,copies,flush,block,lamps,scale,hip,rand} from './geo.js'
function planeTree(detailed){
 const wood=0x645440
 let shoots=[]
 let color=[0x587530,0x466727,0x638537,0x4a692c][Math.floor(rand()*4)]
 function fork(p,a,elev,len,r,depth){
  let dir=v(sin(a)*cos(elev),sin(elev),cos(a)*cos(elev))
  const q=p.clone().addScaledVector(dir,len)
  let m=p.clone().lerp(q,.464);m.x+=(rand()-.5)*len*.25;m.z+=(rand()-.5)*len*.25
  let n=depth>2?7:4
  if(depth>1&&detailed){rod(p,m,r,wood,14,n,r*.86);rod(m,q,r*.855,wood,14,n,r*.63)}
  else rod(p,q,r,wood,14,n,r*.542)
  if(depth===0){
   shoots.push(q)
   return
  }
  let next=Math.min(1.514,Math.max(-.06,elev+(rand()-.43)*.73))
  fork(q,a+(rand()-.5)*.97,next,len*(.63+rand()*.218),r*.646,depth-1)
  fork(q,a+(rand()<.5?1:-1)*(.929+rand()*.87),Math.max(-.17,elev+(rand()-.54)*1.735),len*(.53+rand()*.29),r*.552,depth-1)
  if(rand()<.42)fork(m,a+pi*.76,elev*.55+rand()*.43,len*.654,r*.455,depth-1)
 }
 let q=v(.215,3.752,.253)
 profile(0,0,0,[[0,.6],[.345,.53],[.827,.384],[1.497,.33],[2.372,.312],[2.804,.388]],wood,14,10)
 rod(v(0,2.645,0),q,.37,wood,14,10,.263)
 for(let i=0;i<6;i++){
  let a=i*2.39
  fork(v(q.x*.5,2.546+i*.184,q.z*.46),a,.783+rand()*.606,2.731+rand()*.985,.209,detailed?3:2)
  rod(v(.028,1.22,0),v(sin(a)*.617,.079,cos(a)*.617),.109,wood,14,6,.126)
 }
 for(let p of shoots){
  let theta=rand()*tau,r=(detailed?1.64:2.67)+rand()*.62,tint=scale(color,.512+p.y*.046+rand()*.331)
  for(let j=0;j<3;j++){
   local(p.x,p.y,p.z,theta+j*1.86,()=>tilt(0,0,0,j===2?1.141:rand()*.925-.386,()=>{
     panel(0,0,0,r*(1.12+rand()*.31),r,tint,13)
   }))
  }
 }
 return model()
}

import {registerTree,blocked} from './navigation.js'
import {common} from './shaders.js'
export const planting=[]
function atlas(){
 // Keep the original tree positions and fork sequence. The leaf atlas has its own seed.
 for(let i=0;i<95;i++){
   const x=(rand()-.5)*950,y=(rand()-.5)*950
   if(x*x+y*y<246000)for(let j=0;j<73;j++)rand()
 }
 let seed=13579
 const sample=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 const a=document.createElement('canvas');a.width=a.height=1024
 const g=a.getContext('2d'),leaf=new Path2D('M0 0 L-6 -4 L-17 -3 L-14 -10 L-24 -18 L-17 -18 L-19 -24 L-9 -21 L-11 -32 L-6 -29 L0 -45 L6 -30 L11 -34 L9 -21 L21 -24 L17 -18 L24 -18 L14 -10 L17 -3 L7 -4 Z')
 g.translate(512,512)
 for(let j=0;j<56;j++){
   const r=62+327*Math.sqrt(sample()),phi=j*2.4
   const x=r*Math.sin(phi),y=r*Math.cos(phi)
   g.strokeStyle='#67543f';g.lineWidth=3
   g.beginPath();g.moveTo(.61*x,.61*y);g.lineTo(x,y);g.stroke()
   for(let i=0;i<32;i++){
     const t=sample()*6.283,d=sample()*101
     const h=1.04+.83*sample(),l=Math.round(116+sample()*70+i*1.58-y*.04)
     g.save();g.translate(x+Math.sin(t)*d,y+Math.cos(t)*d);g.rotate(t+sample()*1.82)
     g.scale(h*(.48+.55*sample()),h)
     g.fillStyle='rgb('+l+','+(l+3)+','+(l-11)+')';g.fill(leaf)
     g.strokeStyle='rgba(255,253,206,.36)';g.lineWidth=.96
     g.beginPath();g.moveTo(0,6);g.lineTo(0,-39)
     for(const u of [-1,1]){g.moveTo(0,-5);g.lineTo(17*u,-18);g.moveTo(0,-16);g.lineTo(9*u,-26)}
     g.stroke();g.restore()
   }
 }
 const t=new T.CanvasTexture(a);t.colorSpace=T.SRGBColorSpace
 return t
}
const canopies=[],bark=new T.MeshStandardMaterial({color:0x584031,roughness:.9})
export function trees(scene,un,anisotropy){
 const leaf=atlas();leaf.anisotropy=anisotropy
 const models=Array.from({length:4},(_,i)=>planeTree(i<1))
 const buckets=new Map()
 function tree(x,z,h=1){
   if(blocked(x,z,1.31)||planting.some(([a,b])=>(x-a)**2+(z-b)**2<28))return
   registerTree(x,z,.39*h);planting.push([x,z])
   const j=Math.abs(x)<150&&rand()>.54?0:1+Math.floor(rand()*3)
   const k=[j,z<0?0:1,Math.floor(x/110)].join()
   if(!buckets.has(k))buckets.set(k,{j,matrices:[]})
   buckets.get(k).matrices.push(new T.Matrix4().makeRotationY(rand()*tau).scale(v(h,h*.94,h)).setPosition(x,0,z))
 }
 // Lines of plane trees on the South Bank, Whitehall and the hospital gardens.
 for(let i=0;i<23;i++){
    let x=36+i*14.45
    tree(x,134+.081*x,.8+rand()*.29)
 }
 for(let i=0;i<10;i++)tree(-30-i*8.26,139-i*.25,.93+rand()*.38)
 for(let i=0;i<8;i++){tree(-52-i*7.65,174+rand()*16,1.17+rand()*.32);tree(-55-i*8.03,212+rand()*17,1.14+rand()*.59)}
 for(let i=0;i<19;i++){let x=27+i*12.74;tree(x,-144+x*.094,.87+rand()*.4)}
 for(let i=0;i<9;i++){tree(11.5,-156-13.4*i,.79+rand()*.334);tree(-15.,158+17*i,1.08)}
 for(let i=0;i<11;i++)tree(-321-i*8.4,-176-rand()*15,1.36+rand()*.5)
 for(let i=0;i<5;i++)tree(-20-i*14.2,259+rand()*14,1.1+rand()*.39)
 // Continue the existing plane-tree instances along Whitehall Gardens.
 for(let i=0;i<16;i++){
   const x=271+i*14.89
   tree(x,-128+.089*(x-271),.88+.37*rand())
   if(i<10&&i%2===0)tree(x+5,-166+.089*(x-271),1.25+.22*rand())
 }
 const patch=m=>{
   m.onBeforeCompile=shader=>{
     Object.assign(shader.uniforms,un)
     shader.vertexShader='varying vec3 posTree;\n'+shader.vertexShader.replace('#include <worldpos_vertex>',`#include <worldpos_vertex>
       posTree=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;`)
     shader.fragmentShader=common+'uniform float mirrorPass; varying vec3 posTree;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
       if(mirrorPass>.5&&posTree.y<mirrorY+.021)discard;
       #ifndef USE_MAP
        vec2 barkUV=posTree.xz+posTree.y*vec2(.157,-.082);
        vec3 flakes=texture2D(noiseMap,barkUV*.67+posTree.y*.142).rgb;
        float grain=texture2D(noiseMap,barkUV*3.7+flakes.xy*.049).g;
        float mottling=smoothstep(.41,.61,.6*flakes.r+.4*flakes.b+.19*(grain-.5));
        outgoingLight*=mix(vec3(.79,.88,.89),vec3(1.78,2.02,1.96),mottling)*(.65+.69*grain);
        outgoingLight*=mix(.53,1.,smoothstep(.03,.67,posTree.y));
       #endif
       outgoingLight=fog(outgoingLight,posTree);
       #include <opaque_fragment>`)
   }
   m.customProgramCacheKey=()=> 'Tree'
   return m
 }
 patch(bark)
 const canopy=patch(new T.MeshStandardMaterial({map:leaf,color:0x90ac5f,alphaTest:.56,side:T.DoubleSide,roughness:.96}))
 const arrays=models.map(g=>{
   let sets=[[],[]]
   for(let k of g.index.array)sets[g.attributes.tint.array[k*4+3]===13?1:0].push(k)
   return sets.map(indices=>{const a=new T.BufferGeometry()
      for(let k of ['position','normal','uv'])a.setAttribute(k,g.attributes[k])
      return a.setIndex(indices)
   })
 })
 for(let {j,matrices}of buckets.values())for(let i of [0,1]){
    const obj=new T.InstancedMesh(arrays[j][i],i?canopy:bark,matrices.length)
    matrices.forEach((m,k)=>obj.setMatrixAt(k,m))
    obj.computeBoundingSphere();obj.castShadow=obj.receiveShadow=true
    scene.add(obj);if(i)canopies.push(obj)
 }
}
const summer=new T.Color(0x88a054),fall=new T.Color(0xf78d28),bloom=new T.Color(0xadd35d),ice=new T.Color(0xcedbe2)
export function season(s){
 if(!canopies.length)return
 const m=canopies[0].material
 m.color.copy(summer).lerp(bloom,s.spring).lerp(fall,s.autumn).lerp(ice,s.snowy*.7)
 let bare=s.cold>.68
 m.alphaTest=.53+Math.min(.39,s.cold*.57)
 for(let o of canopies)o.visible=!bare
}
