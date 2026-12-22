// Footprints and stair profiles are taken directly from the Blender export.
// Blender XY is Three X,-Z. Horizontal sweeps are subdivided at 7 cm in the controller.
const grid=new Map(),stairs=[],all=[]
const key=(a,b)=>((a+1024)*2048+b)
function register(label,points){
 const xs=points.map(p=>p[0]),zs=points.map(p=>p[1])
 const o={label,points,x0:Math.min(...xs),x1:Math.max(...xs),z0:Math.min(...zs),z1:Math.max(...zs)}
 all.push(o)
 for(let a=Math.floor((o.x0-2)/12);a<=Math.floor((o.x1+2)/12);a++)
  for(let b=Math.floor((o.z0-2)/12);b<=Math.floor((o.z1+2)/12);b++){
   const i=key(a,b);if(!grid.has(i))grid.set(i,[]);grid.get(i).push(o)
  }
}
export function registerTree(x,z,r){register('tree',Array.from({length:8},(_,i)=>[x+r*Math.cos(i*.785398),z+r*Math.sin(i*.785398)]))}
export function registerNode(o){
 const d=o.userData
 if(d.blockRadius){
   const {x,z}=o.position,r=d.blockRadius
   register(o.name,Array.from({length:12},(_,i)=>[x+r*Math.cos(i*Math.PI/6),z+r*Math.sin(i*Math.PI/6)]))
 }
 if(o.name.startsWith('Collision_')){
   register(o.name,JSON.parse(d.collision_xy_metres).map(([x,y])=>[x,-y]))
   o.visible=false;return true
 }
 if(d.walk_frame_xy_yaw){
  let [x,y,a]=d.walk_frame_xy_yaw
  stairs.push({x,y,c:Math.cos(a),s:Math.sin(a),depth:d.walk_depth_range,profile:JSON.parse(d.walk_profile_sd_z)})
 }
 return false
}
export function ground(x,z,smooth=false){
 if(Math.abs(x)>95||Math.abs(z)<105||Math.abs(z)>145)return 0
 for(let st of stairs){
   const dx=x-st.x,dy=-z-st.y,along=st.c*dx+st.s*dy,depth=dx*st.s-dy*st.c
   if(depth<st.depth[0]-.06||depth>st.depth[1]||along<0||along>12.64)continue
   let p=st.profile
   for(let i=p.length-1;i>=0;i--){
    if(along>=p[i][0]){
     if(smooth&&i>0&&Math.abs(p[i][0]-p[i-1][0])<.00001)return p[i-1][1]+(p[i][1]-p[i-1][1])*Math.min(1,(along-p[i][0])/.21)
     return p[i][1]
    }
   }
 }
 return 0
}
// Second safety check. Only the original deck, pavements, lawn or a
// surveyed stair landing can support the player. Reject open water even
// if approached exactly at the join between two collision hulls.
const surfaces=[]
export function registerGround(geo,at){
 const p=geo.attributes.position,i=geo.index
 for(let j=0;j<i.count;j+=3){
   const a=i.getX(j),b=i.getX(j+1),c=i.getX(j+2)
   if([a,b,c].some(k=>Math.abs(p.getY(k)+at.y)>.021))continue
   const x=p.getX(a)+at.x,z=p.getZ(a)+at.z
   const u=p.getX(b)-p.getX(a),v=p.getZ(b)-p.getZ(a),r=p.getX(c)-p.getX(a),s=p.getZ(c)-p.getZ(a)
   const det=u*s-r*v
   if(Math.abs(det)<1e-8)continue
   surfaces.push({x,z,ux:s/det,uz:-r/det,vx:-v/det,vz:u/det})
 }
}
export function supported(x,z){
 for(const tri of surfaces){
   const X=x-tri.x,Z=z-tri.z,a=X*tri.ux+Z*tri.uz,b=X*tri.vx+Z*tri.vz
   if(a>=-.000005&&b>=-.000005&&a+b<=1.000005)return true
 }
 for(const {x:x0,y:y0,c,s,depth} of stairs){
   const dx=x-x0,dy=-z-y0,u=dx*c+dy*s,v=dx*s-dy*c
   if(u>=-.04&&u<=12.64&&v>=depth[0]-.05&&v<=depth[1]+.02)return true
 }
 return false
}
// Draw a local occlusion field from the exact GLB obstacles and tree bases.
// One texture for all seasons, independent of the sun shadow camera.
export function contactField(scale=1){
 const c=document.createElement('canvas'),ctx=c.getContext('2d')
 c.width=3072*scale;c.height=2304*scale
 ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height)
 ctx.translate(c.width/2,c.height/2);ctx.scale(3.5*scale,3.5*scale)
 ctx.lineJoin='round';ctx.lineCap='round'
 for(const p of all){
   ctx.beginPath()
   for(let i=0;i<p.points.length;i++){
    const [x,z]=p.points[i]
    if(!i)ctx.moveTo(x,z);else ctx.lineTo(x,z)
   }
   ctx.closePath()
   let wide=/Wall|Tower|Arcade|Door/.test(p.label),small=/Bollard|Bin|Standard|Fingerpost|Bridge|Landing|Quay|Shore/.test(p.label)
   let unit=wide?2.9:small?.52:1
   for(let [size,alpha]of [[3,.048],[2.35,.047],[1.78,.057],[1.34,.064],[.93,.084],[.58,.131],[.32,.16],[.15,.16]]){
     ctx.lineWidth=unit*size
     ctx.strokeStyle='rgba(0,0,0,'+alpha+')';ctx.stroke()
   }
   ctx.fillStyle='rgba(0,0,0,.18)';ctx.fill()
 }
 return c
}
const empty=[]
export function blocked(x,z,r=.32){
 if(z < -310 || z>338 || x< -412||x>412)return 'extent'
 for(const o of grid.get(key(Math.floor(x/12),Math.floor(z/12)))||empty){
  if(x<o.x0-r||z<o.z0-r||x>o.x1+r||z>o.z1+r)continue
  const p=o.points
  let inside=false
  for(let i=0,j=p.length-1;i<p.length;j=i++){
   const ax=p[j][0],az=p[j][1],bx=p[i][0],bz=p[i][1],u=bx-ax,v=bz-az
   if((az>z)!==(bz>z)&&x<ax+(z-az)*u/v)inside=!inside
   const t=Math.max(0,Math.min(1,((x-ax)*u+(z-az)*v)/(u*u+v*v||1)))
   if((x-ax-t*u)**2+(z-az-t*v)**2<=r*r)return o.label
  }
  if(inside)return o.label
 }
 return supported(x,z)?'':'WaterPlane'
}
export function valid(x,z){return !blocked(x,z)}
export function checks(){return {stairs,surfaces:surfaces.length,count:all.filter(o=>o.label.startsWith('Collision_')).length,bollards:all.filter(o=>o.label.startsWith('Bollard')).length,trees:all.filter(o=>o.label==='tree').length}}
