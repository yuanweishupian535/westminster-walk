import {T} from './geo.js'
import {postVert} from './effects.js'
// Reproject the preceding luminance-compressed samples with neighborhood clamping.
const temporalFrag=`
uniform mat4 reproj;
uniform vec2 pixel;
uniform float activeBlend;
uniform sampler2D frame,depthTex,history;
varying vec2 tc;
vec3 shrink(vec3 x){return x/(1.+max(max(x.r,x.g),x.b));}
vec3 expand(vec3 x){return x/(1.-min(.99,max(max(x.r,x.g),x.b)));}
void main(){
 vec3 src=texture2D(frame,tc).rgb;
 vec3 c=shrink(src);
 float z=texture2D(depthTex,tc).x;
 vec4 p=reproj*vec4(tc*2.-1.,z*2.-1.,1.);
 vec2 st=p.xy/p.w*.5+.5;
 float valid=activeBlend*float(p.w>0.&&all(greaterThan(st,vec2(0.)))&&all(lessThan(st,vec2(1.))));
 vec3 prev=shrink(texture2D(history,clamp(st,.0001,.9999)).rgb);
 vec2 u=vec2(pixel.x,0.);
 vec2 v=vec2(0.,pixel.y);
 vec3 a=shrink(texture2D(frame,tc+u).rgb);
 vec3 b=shrink(texture2D(frame,tc+v).rgb);
 vec3 d=shrink(texture2D(frame,tc-u).rgb);
 vec3 e=shrink(texture2D(frame,tc-v).rgb);
 vec3 mn=min(min(a,b),min(d,e));
 vec3 mx=max(max(a,b),max(d,e));
 vec3 range=mx-mn;
 vec3 low=min(mn,c)-range*.091;
 vec3 high=max(mx,c)+range*.091;
 prev=clamp(prev,low,high);
 float disagreement=length(c-prev);
 float motion=length((st-tc)/pixel);
 float weight=valid*(.773-.225*smoothstep(.065,.92,motion)-.228*smoothstep(.97,12.,motion)-.248*smoothstep(.09,.586,disagreement));
 vec3 mixColor=mix(c,prev,max(0.,weight)*(1.-.74*smoothstep(14.,85.,motion)));
 gl_FragColor=vec4(expand(clamp(mixColor,vec3(0.),vec3(.982))),1.);
}
`
function frame(){
 return new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false})
}
let current=frame(),history=frame(),index=0,ready=false
const mat=new T.Matrix4(),prev=new T.Matrix4(),vp=new T.Matrix4()
const offset=[[.0,-.167],[-.25,.167],[.25,-.389],[-.375,-.056],[.125,.279],[-.125,-.278],[.375,.056],[-.437,.389]]
const u={reproj:{value:mat},pixel:{value:new T.Vector2()},frame:{value:null},history:{value:null},depthTex:{value:null},activeBlend:{value:0}}
const mesh=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({vertexShader:postVert,fragmentShader:temporalFrag,uniforms:u,depthWrite:false,depthTest:false}))
export function reset(){ready=false;index=0}
export function jitter(cam,w,h){
 let [dx,dy]=offset[index++%8]
 cam.projectionMatrix.elements[8]+=dx*1.548/w
 cam.projectionMatrix.elements[9]+=dy*1.548/h
 cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()
}
export function resolve(renderer,cam,fsCam,raw){
 if(current.width!==raw.width||current.height!==raw.height){
  for(let t of [current,history])t.setSize(raw.width,raw.height)
  u.pixel.value.set(1/raw.width,1/raw.height)
  ready=false
 }
 cam.updateProjectionMatrix()
 vp.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse)
 mat.copy(vp).invert().premultiply(prev)
 u.activeBlend.value=ready?1:0;u.frame.value=raw.texture;u.depthTex.value=raw.depthTexture;u.history.value=history.texture
 renderer.setRenderTarget(current);renderer.render(mesh,fsCam)
 prev.copy(vp)
 let output=current.texture
 ;[current,history]=[history,current]
 ready=true
 return output
}
