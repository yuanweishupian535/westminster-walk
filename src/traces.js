import {T,v,rand,tau,pi,lamps} from './geo.js'
import {ground} from './navigation.js'
import {planting} from './trees.js'
import {common} from './shaders.js'
let footprints,mark=0,levels
export const footCount=()=>footprints.array.filter((v,i)=>i%4===3&&v>=0).length
const footFrag=`
varying vec2 st;
varying float age;
uniform float snowy;
float edge(vec2 p,vec2 r){
 return length(p/r)-1.;
}
void main(){
 vec2 s=st-.5;
 float front=edge(s-vec2(0.,.143),vec2(.36,.318));
 float heel=edge(s+vec2(.01,.262),vec2(.31,.176));
 float sole=min(front,heel);
 float ridge=step(.28,fract(17.*st.y-abs(s.x)*1.56));
 float amount=(1.-smoothstep(-.152,.098,sole))*(.46+.25*ridge)+.15*(1.-smoothstep(.062,.37,abs(sole)));
 if(sole>.36)discard;
 gl_FragColor=vec4(vec3(.012,.022,.032),snowy*amount*(1.-smoothstep(18.,58.,age))*.73);
}
`
export function footprintsInit(scene,un){
 const geo=new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(.167,.334).rotateX(-pi/2))
 const buffer=new Float32Array(56*4).fill(-333)
 geo.setAttribute('trace',new T.InstancedBufferAttribute(buffer,4))
 levels=new T.InstancedBufferAttribute(new Float32Array(56),1);geo.setAttribute('level',levels);geo.instanceCount=56
 footprints=geo.attributes.trace
 const mesh=new T.Mesh(geo,new T.ShaderMaterial({
  uniforms:un,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-.65,polygonOffsetUnits:-2,
  vertexShader:`
  attribute vec4 trace;attribute float level;
  varying vec2 st;
  varying float age;
  uniform float tm;
  void main(){
    age=tm-trace.w;
    vec2 p=position.xz;
    float a=trace.z;
    p=mat2(cos(a),-sin(a),sin(a),cos(a))*p+trace.xy;
    st=uv;
    gl_Position=projectionMatrix*viewMatrix*vec4(p.x,level+.017,p.y,1.);
  }`,
  fragmentShader:footFrag
 }))
 mesh.frustumCulled=false;mesh.renderOrder=1;scene.add(mesh)
}
export function track(x,z,yaw,time,side){
 let a=yaw-side*.088;levels.setX(mark,ground(x,z)+(Math.abs(z)<125&&Math.abs(x)>8.36?(Math.abs(x)<8.93?.034:.016):0));levels.needsUpdate=true
 footprints.setXYZW(mark,x+side*.109*Math.cos(yaw),z-side*.109*Math.sin(yaw),a,time)
 mark=(mark+1)%56
 footprints.needsUpdate=true
}
export function erase(){footprints.array.fill(-333);footprints.needsUpdate=true}
export function leaves(scene,un){
 const geo=new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(1,1))
 const values=[]
 function scatter(x,z,spread,n){
  for(let i=0;i<n;i++){
   let dx=(rand()-.5)*spread*2,dz=(rand()-.5)*spread*1.87
   if(Math.abs(x+dx)<9.024)continue
   let t=z+dz
   if(Math.abs(t)<125&&Math.abs(x+dx)>12.55)continue
   values.push(x+dx,t,rand()*tau,i%10===0?1:rand()*.843)
  }
 }
 for(let [x,z] of planting)scatter(x,z,6.6,108)
 for(let s of [-1,1])for(let i=0;i<24;i++)scatter(s*12.11,-121+i*10.31,1.64,20)
 geo.setAttribute('leaf',new T.InstancedBufferAttribute(new Float32Array(values),4));geo.instanceCount=values.length/4
 const mesh=new T.Mesh(geo,new T.ShaderMaterial({
  uniforms:un,side:T.DoubleSide,transparent:true,depthWrite:false,
  vertexShader:`
   attribute vec4 leaf;
   uniform float tm,autumn,spring;
   varying vec2 st;
   varying float seed,fade;
   void main(){
    float a=leaf.z;
    seed=fract(leaf.z*37.913);
    vec3 p=vec3(leaf.x,(abs(leaf.y)<125.&&abs(leaf.x)>8.44?.033:.018)+seed*.004,leaf.y);
    float size=(.084+seed*.112)*(.46+.54*autumn);
    fade=1.;
    if(leaf.w>.94){
     float t=tm*(.478+seed*.731);
     p.y=.02+mod(a*117.7-t,7.);
     p.x+=sin(t*1.34+a)*1.056;
     p.z+=cos(t*.87+a)*.761;
     a+=t*3.;
     fade=smoothstep(.154,.414,p.y)*(1.-smoothstep(5.,7.,p.y));
    }
    vec3 q=position*size;
    vec2 d=mat2(cos(a),sin(a),-sin(a),cos(a))*q.xy;
    p.x+=d.x;p.z+=d.y;
    if(leaf.w>.94)p.y+=q.y*sin(a*1.326);
    st=uv;
    fade*=1.-smoothstep(10.,42.,distance(cameraPosition,p));
    gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
   }`,
  fragmentShader:common+`
   varying vec2 st;
   varying float seed,fade;
   void main(){
    vec2 p=st-.5;
    float a=atan(p.x,p.y);
    float r=mix(.349+.048*cos(5.*a),.276+.127*cos(a*5.)+.051*cos(11.*a)+.029*cos(19.*a),autumn);
    if(length(p)>r)discard;
    vec3 leaf=mix(vec3(.823,.531,.45),mix(vec3(.226,.067,.013),vec3(.796,.346,.036),seed),autumn);
    gl_FragColor=vec4(leaf*(skyTint*.68+sunTint*.232),fade*(autumn+.62*spring)*(1.-snowy)*.924);
   }`
 }))
 mesh.frustumCulled=false;mesh.renderOrder=1;scene.add(mesh)
}
