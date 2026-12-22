import {mobile,paint,progress} from '../web/device.js'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import {registerNode,registerGround} from './navigation.js'
import {surface} from './surface.js'
export const counts={materials:{},triangles:0,lamps:0,windows:0,colliders:0,drawables:0}
export const lamps=[],hands=[]
let flag, wheel,axis,seats,cabinBatches=[]
const instanceLists=[]
const volume=new T.Frustum(),viewProjection=new T.Matrix4(),cell=new T.Sphere()
export function cullDetails(cam,passCamera=null,shadowPass=false){
 // Cull individual transforms inside the long groups on the bridge, including
 // the reflected camera. A shadow update must retain off-screen casters.
 const clip=passCamera&&!shadowPass
 if(clip){
   passCamera.updateMatrixWorld()
   volume.setFromProjectionMatrix(viewProjection.multiplyMatrices(passCamera.projectionMatrix,passCamera.matrixWorldInverse))
 }
 let active=0
 for(const {mesh,positions,limit}of instanceLists){
   let k=0
   for(let i=0;i<positions.length;i++){
     const p=positions[i]
     if(limit&&p.distanceToSquared(cam.position)>limit*limit)continue
     if(clip){
       cell.copy(mesh.geometry.boundingSphere)
       cell.center.add(p)
       cell.radius+=.08
       if(!volume.intersectsSphere(cell))continue
     }
     if(mesh.order[k]!==i){
      mesh.order[k]=i;mesh.setMatrixAt(k,p.local);mesh.instanceMatrix.needsUpdate=true
     }
     k++
   }
   mesh.count=k;mesh.visible=k>0;active+=k
 }
 counts.activeDetails=active
}
const UP=([x,y,z])=>new T.Vector3(x,z,-y)
const roleByName={'pier lamps':26,'Distant steel':27,'Distant umber':27,'Distant pewter':27,'Distant ivory':27,'sash light':9,'smoke panes':9,'blue slate':14,'warm slate':14,Portland:11,Masonry:11,dressings:11,'Cornish granite':11,terracotta:25,'rubbed brick':25,'Union weave':24,'Union red':24,'Union blue':24,paving:1,'buff stone':1,'granite margin':1,'granite return':1,'shadow line':1,'blister':1,asphalt:2,red:3,'box yellow':3,'blue cycle':3,lane:3,saloon:23,Lawn:4,Capsule:19,opal:7,leaded:8,azure:9,glass:10,gasglass:5,ash:11,
   stone:11,rib:11,light:11,sill:11,edge:11,granite:12,green:13,'rail glint':13,malachite:13,mint:13,cast:13,bottle:13,brunswick:13,
   slate:14,'Seamed zinc':14,Roof:14,teak:15,oak:15,wood:15,coal:14}
const tint={'W2 | green':[.90,.90,.89],'W2 | vermilion':[.94,1.09,1.05],'W2 | stone':[1.02,1.04,1.065],'Mass | Lawn':[.53,.72,.43]}
// 1-based layer in the material array. Keep game roles (rain, glow, snow)
// independent of finish, including layered facades with inset windows.
const finishByName=new Map()
for(const [i,names] of [
 'stone|ash|edge|light|sill|rib|well|shade|Portland|Masonry|dressings|Bath|Copings|Pale|Cornice|dressed flint|pearl|Portland bays|City mid|City light|City pale|Bay 0|Bay 1|Bay 2|Bay 3',
 'brick|Brickcap|Brickwork|terracotta|rubbed brick|Terracotta bays',
 'granite|Cornish granite|kerb|joint|Curtain wall|Pier trim',
 'slate|Roof|blue slate|warm slate|City roof|coal',
 'asphalt',
 'paving|granite margin|buff stone|granite return|blister|York 0|York 1|York 2|York 3|York 4|York 5',
 'green|rail glint|malachite|mint|cast|bottle|brunswick|lampblack|brass|bronze|bronze stud|Steel|wrought iron|lead frame|bollard|river iron|gilt|gold|span red|white lead',
 'zinc|Seamed zinc|Lead caps|Lead|lead|riveted copper|Verdigris'
].entries())for(const name of names.split('|'))finishByName.set(name,i+1)
function describes(o,m,anisotropy){
 const name=m.name,k=name.replace(/^.*\| /,''),key=o.userData.name||o.name
 const role= k.startsWith('York ')?1:key.startsWith('Lamp_')?(k==='gasglass'?5:k==='opal'?20:0):key.startsWith('WindowGlow_')?(k==='leaded'?6:9):
 key.startsWith('EyeCabin_')?(k==='Capsule'?19:k==='teak'?21:22):key.startsWith('Clock')?18:key.includes('Dial and')?(k==='opal'?7:18):
 /^(Bay |Portland bays|Terracotta bays|Curtain wall)/.test(k)?16:key.startsWith('Eye • perimeter')?17:roleByName[k]||0
 const c=m.color.clone()
 if(tint[name])c.multiply(new T.Color(...tint[name]))
 let metal=m.metalness,rough=m.roughness
 if(role===11){metal=0;rough=.76}
 if(role===13){rough=Math.max(.39,rough);metal=Math.min(.26,metal)}
 const group=o.userData.stage_group
 let finish=finishByName.get(k)||0
 if(role===18||role===19||role===24||role===7)finish=0
 if(group===15&&['Ice','Porcelain','Lip','Copings','Indigo','Steel'].includes(k))finish=7
 if(k==='brown'&&[3,4,5,32].includes(group))finish=1
 if(finish>0&&finish<=6){metal=0;rough=[0,.73,.82,.79,.56,.83,.76][finish]}
 if(finish===7){
  const trim=['brass','bronze','bronze stud','gilt','gold'].includes(k)
  metal=trim?.83:k==='Steel'?.59:.08
  rough=trim?.315:group===15?.36:.428
 }
 if(finish===8){metal=.59;rough=.536}
 if(role===6||role===8||role===9||role===10||k==='kiosk glass'){metal=0;rough=.173}
 if(m.map){m.map.colorSpace=T.SRGBColorSpace;m.map.anisotropy=anisotropy}
 for(const t of [m.roughnessMap,m.normalMap,m.metalnessMap])if(t)t.colorSpace=T.NoColorSpace
 counts.materials[name]={base:m.color.getHexString(),final:c.getHexString(),metal,rough,tex:m.map?.name||'',alpha:m.opacity}

 // A stable per-building key independent of camera pose and time.
 let seed=17
 for(let i=0;i<key.length;i++)seed=(seed*31+key.charCodeAt(i))%997
 return {c,rough,metal,role,group,seed,finish}
}
// An island is a connected piece of glass, even when shaped like a pointed
// arch. Share the daylight tint across all triangles in that island. Do not
// change the room seed used for the existing nighttime illumination.
function paneCharts(g,offset,style,tex){
 const p=g.attributes.position.array,n=g.attributes.normal.array,count=p.length/3
 const ids=Uint32Array.from({length:count},(_,i)=>i)
 const root=i=>{while(ids[i]!==i){ids[i]=ids[ids[i]];i=ids[i]}return i}
 const idx=g.index.array,bounds=new Map()
 for(let i=0;i<idx.length;i+=3){
  const a=root(idx[i]);ids[root(idx[i+1])]=a;ids[root(idx[i+2])]=a
 }
 for(let i=0;i<count;i++){
  const j=root(i),q=3*i,t=3*j,u=p[q]*n[t+2]-p[q+2]*n[t],v=p[q+1]
  let b=bounds.get(j)
  if(!b)bounds.set(j,b=[u,v,u,v])
  b[0]=Math.min(b[0],u);b[1]=Math.min(b[1],v);b[2]=Math.max(b[2],u);b[3]=Math.max(b[3],v)
  if(!g.attributes.uv){tex[2*(offset+i)]=u;tex[2*(offset+i)+1]=v}
  style[(offset+i)*4+3]+=((j*997+193)%4093)*64
 }
 if(!g.attributes.uv)for(let i=0;i<count;i++){
  const b=bounds.get(root(i)),k=2*(offset+i)
  for(let c=0;c<2;c++)tex[k+c]=b[c+2]-b[c]>.005?(tex[k+c]-b[c])/(b[c+2]-b[c]):.5
 }
}
function build(rows,anchor){
 let nv=0,ni=0
 for(const r of rows){nv+=r.g.attributes.position.count;ni+=r.g.index.count}
 const a=new Float32Array(nv*3),b=new Float32Array(nv*3),tex=new Float32Array(nv*2),colors=new Float32Array(nv*3)
 const seeds=new Uint16Array(nv),style=new Float32Array(nv*4),index=nv>65534?new Uint32Array(ni):new Uint16Array(ni)
 let offset=0,start=0
 for(const {g,at,desc} of rows){
   const p=g.attributes.position.array,n=g.attributes.normal.array
   const dx=at.x-anchor.x,dy=at.y-anchor.y,dz=at.z-anchor.z
   const {c,rough,metal,role,group}=desc
   for(let i=0;i<p.length/3;i++){
     let j=(offset+i)*3,k=(offset+i)*4
     a[j]=p[3*i]+dx;a[j+1]=p[3*i+1]+dy;a[j+2]=p[3*i+2]+dz
     colors[j]=c.r;colors[j+1]=c.g;colors[j+2]=c.b
     seeds[offset+i]=(desc.seed*163+Math.round(n[i*3]*100)*41+Math.round(n[i*3+2]*100)*23+32768)%65536;style[k]=rough;style[k+1]=metal;style[k+2]=role+64*desc.finish;style[k+3]=group
   }
   b.set(n,offset*3)
   if(g.attributes.uv)tex.set(g.attributes.uv.array,offset*2)
   if([6,8,9,10,16].includes(role))paneCharts(g,offset,style,tex)
   for(let i of g.index.array)index[start++]=i+offset
   offset+=g.attributes.position.count
 }
 let g=new T.BufferGeometry()
 for(const [name,arr,dim]of [['position',a,3],['normal',b,3],['uv',tex,2],['color',colors,3],['style',style,4],['blockSeed',seeds,1]])g.setAttribute(name,new T.BufferAttribute(arr,dim))
 g.setIndex(new T.BufferAttribute(index,1));g.computeBoundingSphere()
 // Static attributes can release their CPU copies after the GPU upload. Keep
 // the dynamic flag, mechanical matrices, positions and indices available.
 if(mobile)for(const name of ['normal','uv','color','style','blockSeed']){
  g.attributes[name].onUpload(function(){if(this.usage===T.StaticDrawUsage)this.array=null})
 }
 return g
}
export async function importGLB(s,un,waterMaterial,assets,anisotropy){
 const tick=performance.now()
 const parsing=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(assets.model,'')
 assets.model=null
 const gltf=await parsing
 progress(65,'正在整理桥面与河岸')
 await paint()
 counts.decodeMs=performance.now()-tick
 const root=gltf.scene
 root.updateMatrixWorld(true)
 const groups=new Map(),mats=new Map()
 wheel=root.getObjectByName('LondonEyeWheel')
 axis=new T.Vector3(...wheel.userData.spinAxisGLTF).normalize()
 seats=wheel.children.filter(k=>k.name.startsWith('EyeCabin_'))
 const zone=(g,p)=>g===4?'palace'+Math.floor((p.x+25)/100):g===3?'tower':g===2?'bridge':g===1?'area':g>=15?'south'+g:g===7?'sky':g===5?'west':g===6?'east':'prop'+(Math.abs(p.z)<125?0:p.z>0?1:2)
 let water,waterLevel=0
 const logical=[...root.children.filter(k=>k!==wheel),...wheel.children]
 for(const owner of logical){
   const key=owner.userData.name||owner.name
   if(registerNode(owner)){counts.colliders++;counts.materials['W2 | physics']={hidden:true};continue}
   if(key==='WaterPlane'){
    counts.materials[owner.material.name]={shader:'WaterPlane'}
    water=owner;waterLevel=water.getWorldPosition(new T.Vector3()).y
    water.material=waterMaterial;water.renderOrder=3
    counts.triangles+=2;continue
   }
   if(key.startsWith('Lamp_')){lamps.push(owner.getWorldPosition(new T.Vector3()));counts.lamps++}
   if(key.startsWith('WindowGlow_'))counts.windows++
   const hand=key.startsWith('Clock')
   const pod=key.startsWith('EyeCabin_'),spins=owner.parent===wheel
   let pivot
   if(hand){
     pivot=new T.Group();pivot.name=key;pivot.position.copy(owner.position);s.add(pivot)
     hands.push({pivot,axis:UP(owner.userData.axis_outward).normalize(),rest:owner.userData.clockwise_radians_at_rest,period:key.startsWith('ClockMinute')?3600:43200})
   }
   owner.traverse(o=>{
     if(!o.isMesh)return
     const source=o.material,at=o.getWorldPosition(new T.Vector3()),g=o.geometry
     if(key.startsWith("III Site |")||key.startsWith("III BR | Deck"))registerGround(g,at)
     const desc=describes(owner,source,anisotropy)
     counts.triangles+=g.index.count/3
     const paint=key.startsWith('BridgePaint')||key.includes('Lane paint')||key.includes('BridgeName_')||key.includes('Panel joints')
     const base=key.startsWith('III BR | Deck')||desc.group===27
     const matKey=(source.map?.uuid||'opaque')+(source.transparent?'_glass'+source.name:'')+(paint?'_decal':'')+(pod?source.name:'')
     if(!mats.has(matKey)){
       const obj=surface(source,un)
       if(paint)Object.assign(obj,{polygonOffset:true,polygonOffsetFactor:-.55,polygonOffsetUnits:-1.7})
       mats.set(matKey,obj)
     }
     // Batch small static street elevations. Retain instancing for high-detail hardware.
     const inst=desc.group===33&&!owner.userData.lod_m?null:owner.userData.inst
     const oneColumn=inst&&(desc.group>=21||mobile&&!paint&&!source.alphaTest)&&!source.map&&!source.transparent
     const gk=inst?'instances/'+inst+'/'+(oneColumn?'column':source.name):(desc.role===24?'cloth':paint?'decal':base?'deck':pod?'capsule':spins?'rotor':hand?key:zone(desc.group,at))+'/'+matKey
     if(!groups.has(gk))groups.set(gk,{mat:mats.get(matKey),items:[],pod,pivot,spins,inst,limit:owner.userData.lod_m||0})
     groups.get(gk).items.push({g,at,desc,owner})
   })
 }
 // Retain the mechanical pivots while batching stationary GLB surfaces by district and texture.
 for(const child of wheel.children)child.visible=false
 s.add(wheel)
 progress(70,'正在合并街景与地标')
 await paint()
 for(const [key,{items,mat,pod,pivot,spins,inst,limit}]of groups){
    const parent=spins?wheel:pivot||s
    let o
    if(inst){
      const template=items.filter(r=>r.owner===items[0].owner)
      const copies=items.filter((r,i)=>i===0||r.owner!==items[i-1].owner)
      if(template.length*copies.length!==items.length)throw Error('Mixed instance layouts '+key)
      o=new T.InstancedMesh(build(template,items[0].at),mat,copies.length)
      const positions=copies.map(({at},i)=>{at.local=new T.Matrix4().makeTranslation(at.x,at.y,at.z);o.setMatrixAt(i,at.local);return at})
      o.computeBoundingSphere();o.order=positions.map((p,i)=>i)
      o.instanceMatrix.setUsage(T.DynamicDrawUsage)
      instanceLists.push({mesh:o,positions,limit})
    }else if(pod){
      if(items.length!==32)throw Error('Missing capsule instances')
      o=new T.InstancedMesh(build([items[0]],items[0].at),mat,32);o.frustumCulled=false
      o.instanceMatrix.setUsage(T.DynamicDrawUsage);cabinBatches.push(o)
    }else o=new T.Mesh(build(items,parent.position),mat)
    if(key.startsWith('cloth/')){
      const geometry=o.geometry,attr=geometry.attributes.position
      flag={geometry,attr,rest:attr.array.slice(),uv:geometry.attributes.uv.array}
      // Updated every frame.
      attr.setUsage(T.DynamicDrawUsage);geometry.attributes.normal.setUsage(T.DynamicDrawUsage)
      geometry.boundingSphere.radius+=2
    }
    if(mat.isMeshPhysicalMaterial)counts.physical=(counts.physical||0)+1
    if(mat.normalMap)counts.relief=(counts.relief||0)+1
    o.name=key;o.castShadow=items[0].desc.group!==27&&(items[0].desc.group<29||items[0].desc.group>=32)&&!limit&&!mat.transparent&&!key.startsWith('sky')&&!key.startsWith('south17')&&!key.startsWith('area')&&!key.startsWith('deck')&&!key.startsWith('decal')&&!spins
    if(key.startsWith('decal'))o.renderOrder=1
    o.receiveShadow=true
    parent.add(o);counts.drawables++
 }
 counts.cabinBatches=cabinBatches.length;counts.capsules=seats.length;counts.handCount=hands.length;counts.mats=Object.keys(counts.materials).length
 counts.prepareMs=performance.now()-tick
 if(counts.triangles!==__TOTAL__-3044||counts.lamps!==72||counts.windows!==25||counts.colliders!==247||counts.mats!==__MATS__||hands.length!==8||seats.length!==32||!water||cabinBatches.length!==3)throw Error('GLB data check failed '+JSON.stringify({...counts,materials:undefined}))
 return {water,waterLevel}
}
export function mechanics(t,seconds){
 if(flag){
    const {geometry,attr,rest,uv}=flag,p=attr.array
    const gust=.82+.16*Math.sin(t*1.85)+.11*Math.cos(t*.73),wind=t*4.18+.6*Math.sin(1.36*t)
    for(let i=0,j=0;i<p.length;i+=3,j+=2){
       const u=uv[j],v=uv[j+1],phase=10.65*u-wind+.77*v
       const a=Math.sin(phase+.4*Math.sin(v*3.8+t)),b=Math.sin(phase*1.91-.9*v-wind*.48)
       p[i]=rest[i]-u*.327*(.52+.12*a+.064*b+.13*gust)
       p[i+1]=rest[i+1]+.327*u*(.24*a+.13*b-.21*(1-v)-.28)+.105*(u*u-u)
       p[i+2]=rest[i+2]+.327*u*gust*(.91*a+.23*b+.24*Math.sin(13*v+2*t+u*6))
    }
    attr.needsUpdate=true;geometry.computeVertexNormals()
 }
 const a=t*Math.PI*2/600
 wheel.quaternion.setFromAxisAngle(axis,a)
 for(let i=0;i<seats.length;i++){
   let pod=seats[i]
   pod.quaternion.copy(wheel.quaternion).invert()
   pod.updateMatrix()
   for(const batch of cabinBatches)batch.setMatrixAt(i,pod.matrix)
 }
 for(const batch of cabinBatches)batch.instanceMatrix.needsUpdate=true
 for(const h of hands)h.pivot.quaternion.setFromAxisAngle(h.axis,h.rest-seconds%h.period*(2*Math.PI/h.period))
}
export function rig(){
 return {centres:seats.slice(0,2).map(c=>c.getWorldPosition(new T.Vector3()).toArray()),degrees:wheel.quaternion.angleTo(new T.Quaternion())*180/Math.PI,maxTilt:Math.max(...seats.map(c=>c.getWorldQuaternion(new T.Quaternion()).angleTo(new T.Quaternion()))),hands:hands.map(h=>h.pivot.quaternion.toArray())}
}
