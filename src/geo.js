import * as T from 'three'
export { T }
export const pi=Math.PI, tau=pi*2, sin=Math.sin, cos=Math.cos, sides=[-1,1]
let seed=28916
export const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
export const scale=(c,k)=> (Math.min(255,(c>>16)*k)<<16)+(Math.min(255,((c>>8)&255)*k)<<8)+Math.min(255,(c&255)*k)|0
export const K={stone:0,iron:1,ashlar:2,paving:3,road:4,roof:5,quay:6,glass:7,light:8,gold:9,paint:10,crest:11,gothic:12,leaves:13,bark:14,clock:15,city:16,flag:17,sign:18,eye:19,grass:20,slate:21,door:22,mark:23,details:24}
export const v=(x,y,z)=>new T.Vector3(x,y,z)
const ax=v(1,0,0),ay=v(0,1,0),az=v(0,0,1)
let scene,mat,trans=new T.Matrix4(),normTrans=new T.Matrix3()
let pos=[],nor=[],cols=[],uvs=[],inds=[]
export function initGeo(s,m){scene=s;mat=m}
function matrix(m,fn){let save=trans;trans=save.clone().multiply(m);normTrans.getNormalMatrix(trans);fn();trans=save;normTrans.getNormalMatrix(trans)}
export function local(x,y,z,a,fn){matrix(new T.Matrix4().makeRotationY(a).setPosition(x,y,z),fn)}
export function tilt(x,y,z,a,fn){matrix(new T.Matrix4().makeRotationX(a).setPosition(x,y,z),fn)}
export function model(){
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
 g.setAttribute('normal',new T.Float32BufferAttribute(nor,3))
 g.setAttribute('tint',new T.Uint8BufferAttribute(cols,4,true))
 g.setAttribute('uv',new T.Float32BufferAttribute(uvs,2))
 g.setIndex(inds)
 pos=[];nor=[];cols=[];uvs=[];inds=[]
 g.computeBoundingSphere()
 return g
}
export function put(g,x=0,y=0,z=0,a=0,m=mat){
 let mesh=new T.Mesh(g,m)
 mesh.applyMatrix4(trans.clone().multiply(new T.Matrix4().makeRotationY(a).setPosition(x,y,z)))
 mesh.matrixAutoUpdate=false;mesh.updateMatrix()
 scene.add(mesh);return mesh
}
export function flush(){if(!pos.length)return;let s=trans;trans=new T.Matrix4();let o=put(model());trans=s;return o}
export function copies(g,points,m=mat){
 if(!points.length)return
 const mesh=new T.InstancedMesh(g,m,points.length)
 points.forEach(([x,y,z,a=0,w=1,h=w,d=w,rx=0],i)=>{
 let t=new T.Matrix4().makeRotationY(a).multiply(new T.Matrix4().makeRotationX(rx)).scale(v(w,h,d)).setPosition(x,y,z)
 mesh.setMatrixAt(i,trans.clone().multiply(t))
 })
 mesh.computeBoundingSphere();scene.add(mesh);return mesh
}
let vp=v(),vn=v()
function vertex(p,n,c,k,u,t){
 vp.copy(p).applyMatrix4(trans);vn.copy(n).applyNormalMatrix(normTrans)
 pos.push(vp.x,vp.y,vp.z);nor.push(vn.x,vn.y,vn.z);cols.push(c>>16,c>>8&255,c&255,k);uvs.push(u,t)
}
const p0=v(),p1=v(),p2=v(),p3=v(),cross=v(),cross2=v()
export function quad(a,b,c,d,col,k=0,normal=null,w=1,h=1){
 let i=pos.length/3
 let n=normal||cross.subVectors(b,a).cross(cross2.subVectors(d,a)).normalize()
 vertex(a,n,col,k,0,0);vertex(b,n,col,k,w,0);vertex(c,n,col,k,w,h);vertex(d,n,col,k,0,h)
 inds.push(i,i+1,i+2,i,i+2,i+3)
}
export function panel(x,y,z,w,h,c,k=0,tu=1,tv=1){
 let a=w/2,b=h/2
 quad(p0.set(x-a,y-b,z),p1.set(x+a,y-b,z),p2.set(x+a,y+b,z),p3.set(x-a,y+b,z),c,k,az,tu,tv)
}
export function floor(x,y,z,w,d,c,k=0,tu=1,tv=1){
 let a=w/2,b=d/2
 quad(p0.set(x-a,y,z+b),p1.set(x+a,y,z+b),p2.set(x+a,y,z-b),p3.set(x-a,y,z-b),c,k,ay,tu,tv)
}
export function box(x,y,z,w,h,d,c,k=0){
 let l=x-w/2,r=x+w/2,b=y-h/2,t=y+h/2,f=z+d/2,a=z-d/2
 quad(p0.set(l,b,f),p1.set(r,b,f),p2.set(r,t,f),p3.set(l,t,f),c,k,az)
 quad(p0.set(r,b,a),p1.set(l,b,a),p2.set(l,t,a),p3.set(r,t,a),c,k)
 quad(p0.set(r,b,f),p1.set(r,b,a),p2.set(r,t,a),p3.set(r,t,f),c,k,ax)
 quad(p0.set(l,b,a),p1.set(l,b,f),p2.set(l,t,f),p3.set(l,t,a),c,k)
 quad(p0.set(l,t,f),p1.set(r,t,f),p2.set(r,t,a),p3.set(l,t,a),c,k,ay)
 quad(p0.set(l,b,a),p1.set(r,b,a),p2.set(r,b,f),p3.set(l,b,f),c,k)
}
export function hip(x,y,z,w,d,w2,d2,h,c,k=5){
 let a=w/2,b=d/2,l=w2/2,r=d2/2
 let s=[v(x-a,y,z+b),v(x+a,y,z+b),v(x+a,y,z-b),v(x-a,y,z-b)],t=[v(x-l,y+h,z+r),v(x+l,y+h,z+r),v(x+l,y+h,z-r),v(x-l,y+h,z+r)]
 for(let i=0;i<4;i++)quad(s[i],s[(i+1)%4],t[(i+1)%4],t[i],c,k)
 quad(...t,c,k)
}
export function cyl(x,y,z,rb,rt,h,col,k=0,n=8,cap=true,a=pi/n){
 let i=pos.length/3,top=[],bot=[]
 for(let j=0;j<n;j++){
 let s=sin(a+j*tau/n),c=cos(a+j*tau/n)
 bot.push(v(x+s*rb,y,z+c*rb));top.push(v(x+s*rt,y+h,z+c*rt))
 }
 for(let j=0;j<n;j++)quad(bot[j],bot[(j+1)%n],top[(j+1)%n],top[j],col,k)
 if(!cap)return
 i=pos.length/3
 for(let j=0;j<n;j++){vertex(top[j],ay,col,k,0,0);vertex(bot[j],v(0,-1,0),col,k,0,0)}
 for(let j=1;j<n-1;j++)inds.push(i,i+2*j,i+2*j+2,i+1,i+2*j+3,i+2*j+1)
}
export function profile(x,y,z,arr,col,k=1,n=12){
 for(let i=1;i<arr.length;i++){let [b,rb]=arr[i-1],[t,rt,c=col,m=k]=arr[i];cyl(x,y+b,z,rb,rt,t-b,c,m,n,i===arr.length-1)}
}
export function rod(a,b,r,col,k=1,n=6,t=r){
 let d=b.clone().sub(a),len=d.length();if(len<.00001)return
 let m=new T.Matrix4().makeRotationFromQuaternion(new T.Quaternion().setFromUnitVectors(ay,d.normalize())).setPosition(a)
 matrix(m,()=>cyl(0,0,0,r,t,len,col,k,n,false))
}
export function line(points,r,col,k=1,n=6){
 for(let i=1;i<points.length;i++)rod(points[i-1],points[i],r,col,k,n)
}
export function ring(x,y,z,r,thick,deep,c,k=1,n=32){
 for(let i=0;i<n;i++){
 let a=i*tau/n,b=(i+1)*tau/n
 const p=(t,d,f)=>v(x+cos(t)*d,y+sin(t)*d,z+f)
 let A=p(a,r,0),B=p(b,r,0),C=p(b,r-thick,0),D=p(a,r-thick,0)
 quad(A,B,C,D,c,k)
 if(deep){quad(B,A,p(a,r,-deep),p(b,r,-deep),c,k);quad(D,C,p(b,r-thick,-deep),p(a,r-thick,-deep),c,k)}
 }
}
export function solidShape(shape,d,col,k=1){
 let geo=new T.ExtrudeGeometry(shape,{depth:d,bevelEnabled:false,curveSegments:6}),attr=geo.attributes
 let i=pos.length/3
 for(let j=0;j<attr.position.count;j++){
 vertex(p0.fromBufferAttribute(attr.position,j),p1.fromBufferAttribute(attr.normal,j),col,k,0,0);inds.push(i+j)
 }
 geo.dispose()
}
export function ball(x,y,z,w,h,d,col,k=1,n=10){
 let g=new T.SphereGeometry(1,n,Math.max(4,n>>1)),i=pos.length/3
 matrix(new T.Matrix4().makeScale(w,h,d).setPosition(x,y,z),()=>{
 for(let j=0;j<g.attributes.position.count;j++)vertex(p0.fromBufferAttribute(g.attributes.position,j),p1.fromBufferAttribute(g.attributes.normal,j),col,k,...[g.attributes.uv.getX(j),g.attributes.uv.getY(j)])
 })
 for(let j of g.index.array)inds.push(i+j);g.dispose()
}
export const lamps=[],blocks=[]
export function block(x,z,w,d){blocks.push([x-w/2-.27,x+w/2+.27,z-d/2-.27,z+d/2+.27])}
