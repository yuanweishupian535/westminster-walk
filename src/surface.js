import * as T from 'three'
import {common} from './shaders.js'
const header=common+`
varying vec4 lwStyle;
flat varying float lwSeed; varying vec2 lwUV;
uniform vec2 gridDims;
uniform sampler2D roomLights;
vec3 roomAt(vec2 c){
 int id=(int(lwSeed)*1371+int(c.x)+int(c.y)*109) & 262143;
 return texelFetch(roomLights,ivec2(id & 511,id >> 9),0).rgb;
}
varying vec3 lwPosition;
uniform sampler2D microMap,snowMap,pathMap,illumMap,contactMap;
uniform float mirrorPass;
uniform sampler2D occluderMap,visibilityMap;
const vec2 westAxis=vec2(-.996985423,-.077589091);
const vec2 quayAxis=vec2(-.077589091,.996985423);
uniform highp sampler2DArray masonryMap;
varying vec3 lwLocal;
// Measure runoff below projecting stonework in the existing orthographic
// facade depth atlas. Only surfaces near the front elevation receive streaks.
float underSill(vec3 world,vec3 nw,bool tower,out float cavity){
 cavity=1.;
 vec2 q=world.xz+(tower?vec2(25.1,193.):vec2(35.3,129.4));
 vec2 pt=vec2(dot(q,westAxis),dot(q,quayAxis));
 vec2 axis=vec2(dot(nw.xz,westAxis),dot(nw.xz,quayAxis));
 vec2 st;float depth,scale;
 if(tower){
   float face=0.;
   if(abs(pt.x)>abs(pt.y)){
    float s=sign(pt.x);face=s>0.?1.:3.;pt=vec2(-pt.y,pt.x)*s;
   }else if(pt.y<0.){face=2.;pt=-pt;}
   if(world.y>74.||world.y<0.||abs(pt.x)>9.7)return 0.;
   st=vec2(1380.+face*384.,698.)+18.*vec2(pt.x,world.y);
   depth=pt.y-3.;scale=255./52.;
 }else{
   bool side=pt.y<-.75&&pt.x<1.05&&abs(axis.x)>.52;
   if(side)pt=vec2(-pt.y,-pt.x);
   if(pt.y< -12.94||pt.x< -1.||pt.x>(side?74.:287.)||world.y<0.||world.y>44.)return 0.;
   st=vec2(42.,side?718.:14.)+14.*vec2(pt.x,world.y);
   depth=pt.y+13.;scale=255./16.;
 }
 vec2 uv=st/vec2(4096.,2048.);
 float nearDepth=textureLod(occluderMap,uv,0.).r*scale;
 float aligned=1.-smoothstep(.12,.66,abs(nearDepth-depth));
 float lod=clamp(log2(max(1.,length(world-cameraPosition)*.009)),0.,3.);
 float exposed=textureLod(visibilityMap,uv,lod).r;
 cavity=mix(1.,exposed,aligned);
 float lip=textureLod(occluderMap,uv+vec2(0.,3./2048.),0.).r*scale;
 float high=textureLod(occluderMap,uv+vec2(0.,10./2048.),0.).r*scale;
 return (1.-smoothstep(.17,.71,abs(nearDepth-depth)))*
    (.68*smoothstep(.034,.225,lip-depth)+.32*smoothstep(.08,.31,high-depth));
}
// Trace the short section of the beam near the masonry. Use actual returns of
// the Blender facade in wall-local metres, with a widening penumbra.
float transmission(vec3 p,vec3 r,vec2 atlasOffset,bool tower){
  vec2 uv=atlasOffset+p.xy*(tower?18.:14.);
  float z0=(p.z+(tower?-3.:13.))*(tower?52.:16.);
  float occ=0.;
  for(int k=1;k<=10;k++){
    float t=float(k);
    float metres=(.059*t+.012*t*t)*(tower?.76:1.);
    float travel=min(1.,metres/max(.1,r.z));
    vec2 tc=uv+r.xy*(travel*(tower?18.:14.));
    float sampleZ=textureLod(occluderMap,tc/vec2(4096.,2048.),0.).r*255.;
    float obstruction=(sampleZ-z0)/(tower?52.:16.)-r.z*travel;
    occ=max(occ,smoothstep(.012,.079+.225*metres,obstruction));
  }
  return 1.-.956*occ;
}
float spotOnStone(vec3 p,vec3 n,vec3 light,vec3 target,float width,float energy,vec2 atlas,bool tower){
  vec3 ray=light-p;
  float d2=dot(ray,ray);
  vec3 L=ray*inversesqrt(.00001+d2);
  float along=dot(L,normalize(light-target));
  float cosine=max(0.,dot(L,n));
  float lobe=exp2(-width*max(0.,1.-along));
  float flux=energy*cosine*lobe/(d2+energy*.055+2.);
  if(flux<.002||ray.z<=.0)return 0.;
  return flux*transmission(p,ray,atlas,tower);
}
float sqFall(float x){return exp(-x*x);}
vec3 westminsterLight(vec3 P,vec3 N,bool tower){
 vec2 R=P.xz+(tower?vec2(25.1,193.):vec2(35.3,129.4));
 vec2 uv=vec2(dot(R,westAxis),dot(R,quayAxis));
 vec2 un=vec2(dot(N.xz,westAxis),dot(N.xz,quayAxis));
 float h=P.y;
 vec3 lampColour=vec3(1.,.735,.427);
 vec3 skyBounce=vec3(.024,.027,.034)*(.77+.23*N.y);
 vec3 result=vec3(0.);
 if(tower){
  // Four local frames rotate with the clock tower, never with the camera.
  float face=0.;
  if(abs(uv.x)>abs(uv.y)){
    float sg=sign(uv.x);
    face=sg>0.?1.:3.;uv=vec2(-uv.y,uv.x)*sg;un=vec2(-un.y,un.x)*sg;
  }else if(uv.y<0.){face=2.;uv=-uv;un=-un;}
  vec3 p=vec3(uv.x,h,uv.y),n=vec3(un.x,N.y,un.y);
  vec2 origin=vec2(1380.+face*384.,698.);
  float shaft=0.,lantern=0.;
  if(h<75.){
   for(int i=-1;i<=1;i++){
     float f=float(i);
     shaft+=spotOnStone(p,n,vec3(f*4.55,.55,11.8),vec3(f*3.14,11.,5.83),13.,89.,origin,true);
     shaft+=spotOnStone(p,n,vec3(f*4.45,9.64,9.13),vec3(f*3.28,23.,5.87),28.,207.,origin,true);
     shaft+=spotOnStone(p,n,vec3(f*3.87,27.52,7.94),vec3(f*3.57,39.,5.87),31.,42.,origin,true);
     lantern+=spotOnStone(p,n,vec3(f*3.54,61.18,7.5),vec3(f*3.28,64.14,5.96),9.,21.,origin,true);
   }
  }
  float side=face==0.?1.:(face==3.?.46:.28);
  float wash=.34*sqFall((h-12.)/23.)+.072*sqFall((h-34.)/14.);
  float halo=.123*sqFall((h-62.9)/3.35)+.064*sqFall((h-54.)/5.1);
  float base=.12+.88*max(n.z-.12*n.y,0.);
  result=skyBounce*.63+vec3(1.,.627,.267)*side*(shaft*.715+wash*.39*base)
     +vec3(1.,.848,.529)*(.63+.37*side)*(lantern*1.09+halo*.53*base);
 }else{
 // Two set-back wings, with a separate and much softer wash on each end pavilion.
 float along=uv.x;
 bool flank=uv.y<-.75 && uv.x<1.05 && abs(un.x)>.52;
 vec3 p=flank?vec3(-uv.y,h,-uv.x):vec3(along,h,uv.y);
 vec3 n=flank?vec3(-un.y,N.y,-un.x):vec3(un.x,N.y,un.y);
 float x=p.x,depth=p.z;
 float face=max(.0,n.z-.25*n.y);
 float glow=.0,accent=.0;
 vec2 origin=flank?vec2(42.,718.):vec2(42.,14.);
 if(depth>-12.95&&h<45.&&x> -1.&&x<(flank?74.:287.)){
  float mid=floor((x-2.6)/7.2+.5);
  for(int i=-2;i<=2;i++){
   float index=mid+float(i);
   float place=2.6+index*7.2;
   if(place<0.||place>(flank?68.:286.))continue;
   float varied=.88+.15*cos(index*1.864)+.085*sin(index*.774);
   bool endBay=flank||place<27.36||place>258.64;
   float setback=endBay?0.:(place>129.&&place<157.?-5.97:-10.32);
   float wingDist=min(place,286.-place);
   float gain=endBay?(flank?.036+.15*sqFall((place-19.)/7.)+.12*sqFall((place-57.)/6.):
     .066+.135*sqFall((wingDist-24.)/5.)+.036*sqFall((wingDist-5.)/5.)):.94;
   float reach=endBay?4.3:8.03;
   vec3 foot=vec3(place,.46,setback+reach);
   glow+=spotOnStone(p,n,foot,vec3(place+.7*sin(index),8.9,setback),14.,158.*varied,origin,false)*gain;
   vec3 high=vec3(place-1.3,1.53,setback+reach+1.71);
   glow+=spotOnStone(p,n,high,vec3(place-1.6,21.6,setback),54.,355.*varied,origin,false)*gain;
   if(!endBay)accent+=spotOnStone(p,n,vec3(place+1.18,12.52,setback+2.27),
     vec3(place+.27,18.6,setback),18.,35.*varied,origin,false);
  }
 }
 float atRiver=smoothstep(-19.,-10.,depth);
 float direct=glow*.545+accent*.83;
 // Spill from the main terrace reaches the inner corner more strongly than
 // the return towards the bridge. A tighter low fixture grazes the last pier.
 if(!flank&&depth> -1.15&&h<43.){
   float endX=x<143.?26.:260.;
   direct+=spotOnStone(p,n,vec3(endX,.38,2.81),vec3(endX,7.3,.0),13.,36.,origin,false);
   direct+=spotOnStone(p,n,vec3(x<143.?3.15:282.85,.29,3.32),vec3(x<143.?2.22:283.78,5.,.0),24.,8.,origin,false);
 }
 float nearGallery=flank?.0:smoothstep(18.,38.,x)*(1.-smoothstep(247.,266.,x));
 float bounced=(.025+.082*nearGallery)*sqFall((h-9.3)/15.5)*(.14+face*.65);
 float edge=.012*sqFall((h-14.)/21.)+.025*sqFall((h-2.)/6.);
 vec3 indirect=vec3(1.,.717,.494)*(edge+bounced*atRiver);
 float victoria=length((P.xz+vec2(291.5,235.7))/16.);
 float relief=exp(-.46*victoria*victoria)*sqFall((h-46.)/18.)*(.075+.476*max(N.z-.34*N.y,0.));
 result=skyBounce*.438+indirect+vec3(1.,.879,.685)*direct+lampColour*relief;
 }
 return result;
}

const vec3 honey=vec3(1.,.501,.163);
float drops(vec2 st){
 vec2 id=floor(st);
 float f=hash(id);
 float t=fract(tm*1.63+f*17.);
 float r=length(fract(st)-vec2(.3+f*.4,.3+fract(f*37.)*.4));
 return sin(79.*(r-t*.28))*(1.-t)*(1.-smoothstep(.0,.088,abs(r-t*.28)));
}

`
const litSurface=`
vec3 P=lwPosition;
int encodedStyle=int(lwStyle.z+.5),region=int(lwStyle.w+.5) & 63;
int role=encodedStyle & 63,finishID=encodedStyle >> 6;

vec3 V=normalize(cameraPosition-P);
float rangeM=distance(cameraPosition,P);
vec3 Nw=normalize(inverseTransformDirection(normal,viewMatrix));
float up=Nw.y;
// The riverside footway changes from paving to granite. Keep vertical
// quay faces out of the pavement pass, even at the junction with the deck.
bool quayStone=region==1 && role==12 && up>.86 && abs(P.y)<.04;
bool groundRole=(role>=1&&role<=4)||quayStone;
vec3 na=abs(Nw);
vec2 detailUV=na.y>.72?P.xz:na.x>na.z?P.zy:P.xy;
vec3 nt=texture2D(noiseMap,detailUV*.072).rgb;
vec3 grain=texture2D(microMap,detailUV*.55).rgb;
vec2 delta=(grain.rg-.5)*.105;
float lampsOn=sat(night+.571*dusk+.102*rainy+.29*mist);
float lwBloom=0.,pool=0.;
roughnessFactor=lwStyle.x;metalnessFactor=lwStyle.y;
vec3 lwAlbedo=diffuseColor.rgb;
// Use metre-scale planar charts on the actual surface. Avoid basing UVs
// on the perturbed normal. This keeps mortar horizontal across adjacent bays.
// For the spinning wheel and painted tubes, use stable object-space grain.
vec3 baseN=normalize(inverseTransformDirection(nonPerturbedNormal,viewMatrix));
vec3 sampleP=region==15?lwLocal:P;
vec3 dpdx=dFdx(sampleP),dpdy=dFdy(sampleP);
float paneMask=0.,paneTint=.5,paneReveal=1.;
float cavity=1.,shelter=0.;
if((region==3||region==4)&&abs(baseN.y)<.87&&role!=7&&role!=18)
 shelter=underSill(P,baseN,region==3,cavity);
float paneId=floor(lwStyle.w/64.+.001);
#if defined(USE_MAP) && defined(USE_NORMALMAP)
 if(role==16||role==6||role==8)paneMask=texture2D(normalMap,vNormalMapUv).a;
#endif
if(finishID>0){
 vec3 U=abs(baseN.y)>.999 ? vec3(1.,0.,0.) : normalize(vec3(baseN.z,0.,-baseN.x));
 vec3 B=normalize(cross(baseN,U));
 if(finishID==7){
  U=vec3(.8660254,.5,0.);B=vec3(-.25,.4330127,.8660254);
 }
 mat3x2 chart=transpose(mat2x3(U,B));
 vec2 coord=chart*sampleP;
 vec2 uv=coord/4.096;
 vec2 ddx=chart*dpdx/4.096,ddy=chart*dpdy/4.096;
 // Offset complete sets of horizontal courses along their mortar boundary.
 // Both gradients remain continuous for anisotropic filtering at the wrap.
 if(finishID==1||finishID==2||finishID==4)uv.x+=.381966*floor(uv.y);
 vec4 finish=textureGrad(masonryMap,vec3(uv,float(finishID-1)),ddx,ddy);
 float hard=1.-paneMask;
 float mapGain=mix(.93,1.17,smoothstep(.215,.78,nt.b));
 float base=finish.b*2.;
 if(finishID==7)mapGain=1.;
 diffuseColor.rgb*=mix(1.,base*mapGain,hard);
 float grit=finish.a;
 if(finishID==7||finishID==8)grit=roughnessFactor+grit-(finishID==7?.398:.52);
 roughnessFactor=mix(roughnessFactor,clamp(grit,.22,.967),hard);
 vec2 slope=(finish.rg*255.-128.)/128.;
 float fade=1.-smoothstep(46.,205.,rangeM);
 vec3 bump=U*slope.x+B*slope.y;
 normal=normalize(normal+mat3(viewMatrix)*bump*hard*fade*(1.-.64*snowy)*(finishID==7?.36:.87));
 if(finishID<=3&&!groundRole){
  vec2 drift=vec2(coord.x*1.17,coord.y*.064);
  vec3 streak=textureGrad(noiseMap,drift,(chart*dpdx)*vec2(1.17,.064),(chart*dpdy)*vec2(1.17,.064)).rgb;
  float flow=smoothstep(.39,.716,.56*streak.r+.27*streak.b+.17*nt.g);
  float baseDirt=1.-smoothstep(-.12,1.75+nt.r*1.88,P.y);
  float lip=0.;
  if(abs(baseN.y)<.58)lip=shelter;
  #if defined(USE_MAP)
   if(role==16){
    vec2 cell=fract(vMapUv*max(gridDims,vec2(1.)));
    float atSill=(1.-smoothstep(.0,.169,cell.y))*smoothstep(.03,.14,cell.x)*(1.-smoothstep(.86,.97,cell.x));
    lip=max(lip,atSill);
   }
  #endif
  float patina=baseDirt*(.19+.22*flow)+lip*(.158+.37*flow)+
    (.032+.135*flow)*smoothstep(.27,.716,nt.r)+.116*(1.-smoothstep(-.94,.02,up));
  patina*=hard*(1.-.68*night);
  // Lime on weathered ribs and rain-darkened stone under ledges.
  vec3 limestone=vec3(.98,.931,.848)*dot(diffuseColor.rgb,vec3(.28,.61,.11));
  float lime=(region==3||region==4)?.052:.028;
  diffuseColor.rgb=mix(diffuseColor.rgb,limestone,lime*hard*(1.-night));
  diffuseColor.rgb*=1.-min(.72,patina)*vec3(1.,.91,.79);
  if(role==11){
   float wear=smoothstep(.424,.71,grain.b)*max(0.,baseN.y);
   float limeEdge=region==4||region==3?smoothstep(.445,.787,lwAlbedo.r):.0;
   diffuseColor.rgb*=1.+wear*.084+limeEdge*.10*(flow-.33);
  }
  roughnessFactor=min(.97,roughnessFactor+patina*.144);
 }
}

if(groundRole){
 vec3 relief=texture2D(pathMap,detailUV*.268).rgb;
 diffuseColor.rgb*=.844+.182*nt.g+.104*relief.b+.106*(nt.r-.53);
 // World-anchored tar joints and local reinstatements, shared between paint and asphalt.
 if((role==2||role==3)&&up>.86&&abs(P.x)<13.&&rangeM<108.){
   vec2 cell=vec2(4.1,10.7);
   vec2 uv=P.xz+vec2(.72,4.21);
   vec2 id=floor(uv/cell);
   float r=hash(id),s=hash(id+vec2(2.,63.));
   vec2 q=(fract(uv/cell)-.5)*cell-vec2(.65*(r-.5),1.95*(s-.5));
   float fade=1.-smoothstep(48.,104.,rangeM);
   float edge=length(dpdx.xz)+length(dpdy.xz);
   float irregular=(nt.r-.5)*.083+(grain.g-.5)*.051;
   vec2 bounds=abs(q)-vec2(.39+.91*s,1.+1.97*r);
   float curb=max(bounds.x,bounds.y)+irregular;
   float repair=step(.66,r)*fade;
   float joint=1.-smoothstep(.012,.036+min(.036,edge),abs(curb));
   float fissure=abs(q.x+.132*q.y+.13*sin(q.y*2.3+r*7.)+.22*(relief.r-.5)+irregular);
   float tar=(1.-smoothstep(.008,.027+min(.04,edge*.4),fissure))*(1.-smoothstep(1.,3.6,abs(q.y)))*step(s,.39)*fade;
   float patchMask=repair*(1.-smoothstep(-.016,.014,curb));
   if(role==2){
     diffuseColor.rgb*=1.-patchMask*(.14+.24*s)-.49*max(repair*joint,tar)/(1.+edge*13.);
     roughnessFactor-=.16*tar+.061*patchMask;
     delta+=(grain.gr-.5)*(.21*tar+.126*joint*repair);
   }else{
     float wear=grain.r*.46+relief.b*.28+nt.g*.26;
     float wheel=1.-smoothstep(.23,.67,abs(mod(P.x+.81,1.62)-.81));
     float chips=smoothstep(.53,.664,wear+.053*wheel+.066*patchMask);
     float exposed=(.79*chips+.13*tar+.09*nt.g)*fade;
     diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.073,.078,.084)*(.63+.75*grain.b),clamp(exposed,0.,.87));
     roughnessFactor+=.06*chips;
   }
 }
 // Wind-driven grit follows the raised curb and ironwork. Slab palettes
 // and chipped joints are indexed in metres, independent of the 5m instancing.
 if(region==27&&up>.85){
   float ax=abs(P.x);
   float x=clamp((ax-9.6)/.71,-1.,4.);
   float course=floor(x);
   float z=(-P.z+125.)*.8+.5*mod(course,2.);
   vec2 stone=vec2(course*sign(P.x)+8.*sign(P.x),floor(z));
   float old=hash(stone);
   float joint=min(.355-.71*abs(fract(x)-.5),.625-1.25*abs(fract(z)-.5));
   if(ax<9.6||ax>=12.44)joint=.5-abs(fract(P.z)-.5);
   float border=min(abs(ax-8.78),abs(ax-12.71));
   vec3 dirt=texture2D(noiseMap,P.xz*.33+nt.gr*.069).rgb;
   vec3 grit=texture2D(microMap,P.xz*2.86).rgb;
   float seam=exp(-max(0.,joint)*22.)*(.14+.59*dirt.g);
   float gutter=exp(-border*2.86)*(.33+.53*nt.g+.41*dirt.r);
   float stain=smoothstep(.495,.695,.45*nt.g+.31*dirt.r+.24*grain.b);
   float pits=smoothstep(.652,.809,grit.r*.57+grain.r*.43);
   float foot=smoothstep(.53,.69,.45*dirt.g+.35*nt.b+.2*grain.g);
   vec3 stoneTint=mix(vec3(.655,.622,.568),vec3(.979,.975,.964),old);
   stoneTint*=1.-.23*smoothstep(.78,.87,hash(floor(stone*vec2(.8,.34))));
   float ingrained=clamp(seam*.58+gutter*.81+stain*.62+pits*.67+.31*foot,0.,.81);
   diffuseColor.rgb*=stoneTint*mix(vec3(1.),vec3(.231,.185,.132),ingrained);
   diffuseColor.rgb*=mix(vec3(1.),vec3(.65,.72,.49),smoothstep(.46,.76,gutter*dirt.b)*.8);
   roughnessFactor=clamp(roughnessFactor+.12*ingrained-.103*foot,.39,.96);
   delta+=(grit.gb-.5)*(.097+.26*ingrained);
 }
 if(role==2&&abs(P.z)<125.&&up>.81){
   float grooves=abs(mod(abs(P.x),3.17)-1.585);
   float rubber=(1.-smoothstep(.065,.31,abs(grooves-.846+.18*(nt.g-.5))))*(1.-smoothstep(6.01,6.4,abs(P.x)));
   float channel=smoothstep(7.54,8.44,abs(P.x));
   float stain=smoothstep(.52,.68,nt.b*.48+grain.r*.21+relief.b*.31);
   diffuseColor.rgb*=1.-(.085+.173*nt.g)*rubber-.29*stain-.43*channel*nt.g;
   roughnessFactor-=.082*rubber;
 }
 if(region==27){
  vec3 chips=texture2D(microMap,detailUV*1.84).rgb;
  diffuseColor.rgb*=clamp(.91+.31*(chips.b-.5)+.29*(grain.g-.47)+.142*(nt.g-.45),.65,1.21);
  delta+=(chips.rg-.5)*.23;
 }
 if(role<=2||quayStone)delta+=(relief.rg-.5)*((role==1||quayStone)?.31:.42);
 if(abs(P.z)<125.2)diffuseColor.rgb*=1.-.27*exp(-abs(abs(P.x)-12.73)*4.7)-.15*exp(-abs(abs(P.x)-8.6)*5.3);
 if(role==4)diffuseColor.rgb*=mix(vec3(1.),vec3(.8,1.28,.74),spring)*mix(vec3(1.),vec3(1.25,.67,.29),autumn)*mix(vec3(1.),vec3(.79,.70,.61),cold);
 else diffuseColor.rgb*=vec3(1.+.057*autumn-.064*cold,1.-.044*autumn,1.-.087*autumn+.038*cold);
 if(rainy>.001&&up>.62){
   pool=rainy*smoothstep(.433,.63,nt.r*.5+nt.g*.31+grain.b*.19);
   roughnessFactor=mix(roughnessFactor,.168,.26*rainy+.65*pool);
   diffuseColor.rgb*=1.-rainy*.37;
 }
}else if(role==11||role==12){
 float speck=.883+.115*nt.r+.135*(nt.g-.36)+.12*grain.b;
 // Undersides and the stone returns between bays receive less skylight.
 diffuseColor.rgb*=speck*mix(.59,1.,smoothstep(-.94,.045,up));
 if(role==12)diffuseColor.rgb*=mix(vec3(.265,.345,.28),vec3(1.),smoothstep(-8.4,-3.9,P.y+nt.r));
}else if(role==25){
 diffuseColor.rgb*=.98+.097*(nt.r-.5)+.09*(grain.g-.42);
}else if(role==13){
 diffuseColor.rgb*=.89+.17*grain.b+.083*(nt.g-.45);
 diffuseColor.rgb*=.69+.31*smoothstep(.02,.56,P.y);
 float enamel=texture2D(microMap,detailUV*2.34).b;
 roughnessFactor=clamp(roughnessFactor+(grain.r-.5)*.185+(enamel-.47)*.16-.098*max(up,0.),.207,.72);
 diffuseColor.rgb*=mix(vec3(1.),vec3(1.14,1.071,.917),smoothstep(.639,.823,enamel)*.73);
 delta*=.465;
}else delta*=.085;
if(!groundRole&&role!=5){
 diffuseColor.rgb*=1.-rainy*.103;
 roughnessFactor=mix(roughnessFactor,max(.16,roughnessFactor*.59),rainy);
}
if(snowy>.001&&up>.04&&role!=5){
 vec3 ice=texture2D(snowMap,detailUV*.309).rgb;
 float mask=smoothstep(.1,.8,up+nt.b*.305-.138)*smoothstep(.06,.88,snowy+nt.r*.35-.16);
 if(role==14)mask=max(mask,snowy*smoothstep(.11,.48,up+.21*nt.r-.12));
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.794,.847,.911)*(.655+ice.b*.447),mask);
 roughnessFactor=mix(roughnessFactor,.892,mask);metalnessFactor*=1.-mask;
 delta=mix(delta,(ice.rg-.5)*.42,mask);
}
vec3 surfaceOffset=na.y>.72?vec3(delta.x,0.,delta.y):na.x>na.z?vec3(0.,delta.y,delta.x):vec3(delta,0.);
normal=normalize(normal+mat3(viewMatrix)*surfaceOffset*(1.-smoothstep(35.,110.,rangeM)));
if(role==5){
 float grazing=pow(1.-sat(dot(Nw,V)),3.);
 diffuseColor.a=clamp(.172+.67*grazing+.16*rainy,.19,.86);
 diffuseColor.rgb=mix(vec3(.268,.438,.446),vec3(.948,.725,.446),lampsOn);
 roughnessFactor=.126;metalnessFactor=.042;
 totalEmissiveRadiance=honey*(.04+1.78*lampsOn);
}else if(role==20){
 totalEmissiveRadiance=vec3(1.,.564,.207)*(.153+(9.84+3.32*pow(sat(dot(Nw,V)),5.))*lampsOn);
 lwBloom=1.85*lampsOn;
}else if(role==7){
 totalEmissiveRadiance=vec3(1.,.925,.704)*(.104+lampsOn*1.93);
 lwBloom=.097*lampsOn;
}else if(role==18){
 totalEmissiveRadiance=vec3(.05,.03,.012)*lwAlbedo;
}else if(role==19){
 #ifdef USE_MAP
 // Preserve the opaque gaskets, steel collars, roof and sill of the
 // UV shell. Only the panoramic glazing takes on the soft Fresnel tint.
 float ax=vMapUv.x,el=-cos(6.2831853*vMapUv.y);
 float edgeS=abs(ax-.5);
 float rail=max(1.-smoothstep(.047,.068,abs(edgeS-.246)),1.-smoothstep(.002,.008,edgeS));
 float bars=min(min(abs(edgeS-.065),abs(edgeS-.185)),min(abs(edgeS-.307),abs(edgeS-.421)));
 float trim=max(rail,1.-smoothstep(.0035,.007,bars));
 trim=max(trim,max(smoothstep(.703,.761,el),1.-smoothstep(-.55,-.483,el)));
 trim=max(trim,smoothstep(.932,.955,edgeS*2.));
 float grazing=pow(1.-sat(dot(Nw,V)),2.5);
 float band=1.-smoothstep(.028,.048,abs(el+.402));
 trim=max(trim,band);
 vec3 shell=mix(lwAlbedo,vec3(.315,.392,.419),.79*(1.-smoothstep(-.8,-.56,el)));
 diffuseColor.rgb=mix(vec3(.054,.153,.212)+lwAlbedo*.286,shell,trim);
 diffuseColor.a=mix(.171+.374*grazing,1.,trim);
 roughnessFactor=mix(.094,.298,trim);metalnessFactor=.042+.35*trim;
 totalEmissiveRadiance=lampsOn*(vec3(.008,.02,.041)+band*vec3(.264,.479,.622)+trim*shell*vec3(.119,.216,.288));
 totalEmissiveRadiance+=max(0.,-up)*trim*shell*.184*(1.-night);
 #endif
}else if(role==26){
 totalEmissiveRadiance=vec3(1.,.71,.419)*lampsOn*2.42;
 lwBloom=.31*lampsOn;
}else if(role==27 && abs(up)<.38){
 vec2 rows=vec2(detailUV.x*.294,P.y*.262);
 vec2 margins=abs(fract(rows)-.5);
 vec2 aa=min(vec2(.46),fwidth(rows)*.58);
 vec2 pane=1.-smoothstep(vec2(.301,.263)-aa,vec2(.301,.263)+aa,margins);
 vec3 unit=roomAt(floor(rows));
 diffuseColor.rgb*=1.-pane.x*pane.y*(.46+unit.y*.19);
 totalEmissiveRadiance=vec3(.52,.349,.19)*lampsOn*pane.x*pane.y*step(.768,unit.r)*unit.z;
}else if(role==24){
 vec2 f=(lwUV-.5)*vec2(2.,1.);
 float aa=clamp(fwidth(f.y)+.35*fwidth(f.x),.002,.08)*.57;
 float s=(abs(f.y)-.5*abs(f.x))*.894427;
 vec3 red=vec3(.73,.008,.043),blue=vec3(.002,.024,.145),white=vec3(.987,.975,.922);
 vec3 cloth=mix(white,blue,smoothstep(.10-aa,.10+aa,abs(s)));
 cloth=mix(red,cloth,smoothstep(.03333-aa,.03333+aa,abs(s-.03333*sign(f.x*f.y))));
 float crossD=min(abs(f.x),abs(f.y));
 cloth=mix(white,cloth,smoothstep(.16667-aa,.16667+aa,crossD));
 diffuseColor.rgb=mix(red,cloth,smoothstep(.10-aa,.10+aa,crossD));
 totalEmissiveRadiance=diffuseColor.rgb*(.076+.101*lampsOn);
}else if(role==23){
  float onboard=hash(floor(vec2(detailUV.x*.602,P.y*.414)));
  totalEmissiveRadiance=lampsOn*mix(vec3(.012,.036,.071),vec3(.72,.39,.14),smoothstep(.45,.86,onboard));
  diffuseColor.rgb+=skyTint*.048;
  roughnessFactor=.157;
}else if(role==21){
 diffuseColor.rgb=mix(lwAlbedo,vec3(.57,.228,.057),.84);
 roughnessFactor=.49;
 totalEmissiveRadiance=vec3(.218,.084,.019)*(.82+1.41*lampsOn);
}else if(role==22){
 totalEmissiveRadiance=vec3(.057,.072,.08)*(.58+.55*lampsOn);
 roughnessFactor=.305;
}else if(role==17){
 totalEmissiveRadiance=vec3(.415,.042,.021)*lampsOn*(.137+lwAlbedo.r*.874);
}else if(role==16&&gridDims.x>0.){
 #if defined(USE_MAP) && defined(USE_NORMALMAP)
 vec2 cells=floor(vMapUv*gridDims);
 vec3 room=roomAt(cells);
 float selectRoom=room.r,shade=room.g;paneTint=room.b;
 // Coverage is filtered in linear space before mipmapping.
 float pane=paneMask;
 float lit=step(gridDims.y>7.? .67:.605,selectRoom);
 float rim=1.-sat(dot(V,Nw));
 float sky=smoothstep(.07,.87,fract(vMapUv.y*gridDims.y));
 vec2 inner=abs(fract(vMapUv*gridDims)-.5);
 float reveal=1.-smoothstep(.27,.465,max(inner.x,inner.y));
 paneReveal=.56+.44*reveal;
 vec3 paneCol=diffuseColor.rgb*(.56+reveal*.34)*(.36+shade*1.09)+skyTint*(.016+.061*rim+.018*sky)*(.4+.75*shade);
 diffuseColor.rgb=mix(diffuseColor.rgb,paneCol,pane);
 roughnessFactor=mix(roughnessFactor,.161,pane);metalnessFactor*=1.-pane;
 float curtain=mix(1.,.46,step(.78,shade)*smoothstep(.48,.54,fract(vMapUv.x*gridDims.x)));
 float glow=pane*lit*lampsOn*(.26+.72*shade)*curtain;
 totalEmissiveRadiance=mix(vec3(1.,.448,.126),vec3(1.,.798,.539),room.b)*glow;
 lwBloom=glow*.78;
 #endif
}else if((role>=6&&role<=10)||role==16){
 float glass=smoothstep(.002,.018,lwAlbedo.b-lwAlbedo.r)*smoothstep(.016,.06,lwAlbedo.b);
 if(role==9||role==10)glass=1.;
 if(role==16)glass=paneMask;
 #if defined(USE_NORMALMAP)
 if(role==6||role==8)glass=paneMask*smoothstep(.008,.036,lwAlbedo.b);
 #endif
 vec2 opening=fract(lwUV);
 float rim=min(min(opening.x,1.-opening.x),min(opening.y,1.-opening.y));
 paneReveal=.48+.52*smoothstep(.008,.095,rim);
 paneTint=roomAt(vec2(paneId,257.)).g;
 paneMask=glass;
 vec2 cells=floor(vec2(detailUV.x*.204 + (na.x>.77?34.:0.),P.y*.202));
 vec3 windowRecord=roomAt(cells);float prob=windowRecord.r;
 float power=(role==16?.432:role==9?.625:1.45)*(.069+.931*step(role==9?.57:.43,prob))*(.41+prob*.77);
 if(region==4){
  // Glazing on the corner pavilions, lantern and roof mostly stays unlit.
  float above=smoothstep(2.,6.,P.y)*(1.-smoothstep(23.,32.,P.y));
  float roomChance=step(.929,prob)*above;
  power=.005+.008*windowRecord.g+roomChance*(.057+.109*windowRecord.g);
 }else if(region==3) power*=.018;
 else if(region==28||region==29||(region>=32&&region<=34)){
  power=step(region==28?.726:.812,prob)*(.092+.379*windowRecord.b);
  diffuseColor.rgb+=vec3(.016,.022,.026)*(.54+.68*prob)*(1.-night);
 }
 float glow=power*glass*(.91+.085*sin(P.y*29.6))*lampsOn;
 totalEmissiveRadiance=mix(vec3(1.,.457,.114),vec3(1.,.795,.431),windowRecord.b)*glow;
 lwBloom=glow*.68;
 roughnessFactor=mix(roughnessFactor,.142,glass);metalnessFactor*=1.-glass;
 diffuseColor.rgb*=1.-.209*glass;diffuseColor.rgb+=glass*skyTint*.023;
}
`
const finishing=`
// The prefiltered sky probe supplies specular radiance. Preserve window
// tracery, reflect the bright sky above the facing roofline and retain
// deeper interior tones when the reflected ray hits the opposite bank.
if(paneMask>.001&&abs(baseN.y)<.9){
 vec3 glassN=normalize(mix(baseN,Nw,.21));
 vec3 ray=reflect(-V,glassN);
 ray=normalize(ray+vec3(.026*(paneTint-.5),.032*(paneTint-.5),0.));
 float fres=.044+.956*pow(1.-sat(dot(glassN,V)),5.);
 float height=smoothstep(-.132,.182,ray.y);
 vec3 incident=skyTint*.47;
 #ifdef ENVMAP_TYPE_CUBE_UV
   incident=textureCubeUV(envMap,ray,.173).rgb;
 #endif
 float dark=1.-night-.55*dusk;
 float intensity=mix(.46,1.46,height)*dark*(1.-rainy*.39);
 // Exposure to the sky varies across recessed panes. The extra term is
 // attenuated by the frame and is disabled when the interior lamps are on.
 intensity*=paneReveal*(.52+1.12*paneTint);
 vec3 silver=incident*vec3(.922,.987,1.067);
 float film=clamp((fres+.021)*intensity,0.,.66);
 outgoingLight*=1.-(.29*(1.-paneReveal)+.13*(.5-paneTint))*paneMask*dark;
 outgoingLight=mix(outgoingLight,silver,paneMask*film);
}

if(lampsOn>.001){
 if(night+dusk>.001&&(region==3||region==4)&&role!=18&&role!=7){
   vec3 incoming=westminsterLight(P,Nw,region==3);
   float response=role==14?.16:(role==6||role==8||role==10)?.078:1.;
   float fill=region==4?.527:.53;
   outgoingLight*=1.-night*fill;
   outgoingLight+=diffuseColor.rgb*incoming*response*(night+.29*dusk)*(1.-.088*rainy);
 }
 if(P.y<8.2&&P.y> -4.&&role!=5){
   float energy=texture2D(illumMap,P.xz/1024.+.5).r;
   if(region==4)energy*=.116;
   outgoingLight+=honey*energy*diffuseColor.rgb*lampsOn*1.135*(.43+.67*max(.0,up));
 }
}
if(groundRole&&rainy>.002&&up>.64&&mirrorPass<.5&&P.y>-.04){
 vec2 warp=delta*.181+(nt.gb-.5)*.012;
 if(rangeM<28.&&quality>.5)warp+=.018*vec2(drops(P.xz*2.),drops(P.xz*2.+.216));
 vec3 mirrorColor=reflected(P,warp*min(1.,5.7/rangeM));
 float fres=pow(1.-sat(dot(Nw,V)),3.);
 outgoingLight=mix(outgoingLight,mirrorColor,(.162+.645*fres)*(.23*rainy+.771*pool));
}
if(!groundRole&&P.y<1.3&&P.y>=0.&&role!=5)outgoingLight*=.66+.34*smoothstep(.031,1.32,P.y);
if(groundRole){
 float ao=texture2D(contactMap,P.xz*vec2(3.5/3072.,3.5/2304.)+.5).r;
 float inDeck=1.-smoothstep(124.45,126.25,abs(P.z));
 inDeck*=1.-smoothstep(13.,14.,abs(P.x));
 if(inDeck>.001){
   vec2 uv=vec2(.5,.875)+P.zx*vec2(16./4096.,16./2048.);
   float shadow=textureLod(visibilityMap,uv,clamp(log2(max(1.,rangeM*.043)),0.,4.)).g;
   ao=mix(ao,min(.55+.45*ao,shadow),inDeck);
 }
 outgoingLight*=mix(1.,ao,.947-.21*snowy);
}
if(P.y< -6.7 && !groundRole){
 float atWater=1.-smoothstep(.025,1.54,abs(P.y+8.35));
 outgoingLight*=mix(vec3(1.),vec3(.47,.516,.49),atWater);
}
outgoingLight*=mix(1.,cavity,.21*(1.-night));
if(mist>.001)lwBloom*=exp(-.016*rangeM*mist);
outgoingLight=fog(outgoingLight,P);
`
// Derive a small linear tangent-space normal map from the actual UV atlas.
// Stone and mortar recesses use separate slopes, with a wider gradient at the reveals.
function relief(map){
 const img=map.image,w=img.width,h=img.height
 const c=document.createElement("canvas");c.width=w;c.height=h
 const gc=c.getContext("2d",{willReadFrequently:true});gc.drawImage(img,0,0)
 const arr=gc.getImageData(0,0,w,h).data,field=new Float32Array(w*h)
 for(let j=0;j<w*h;j++){
    const r=arr[4*j],g=arr[4*j+1],b=arr[4*j+2]
    field[j]=b>r+3?.049:(r*.71+g*.29)/255
 }
 const dst=new Uint8Array(w*h*4)
 const get=(x,y)=>field[((y+h)%h)*w+(x+w)%w]
 for(let y=0,j=0;y<h;y++)for(let x=0;x<w;x++,j+=4){
    const dx=(get(x-1,y)-get(x+1,y))*.94+(get(x-4,y)-get(x+4,y))*.48
    const dy=(get(x,y-1)-get(x,y+1))*.79+(get(x,y-3)-get(x,y+3))*.42
    const s=127.5/Math.hypot(dx,dy,1)
    dst[j]=Math.round(127.5+s*dx);dst[j+1]=Math.round(127.5+s*dy)
    dst[j+2]=Math.round(127.5+s);dst[j+3]=arr[j+2]>arr[j]+6?255:0
 }
 c.width=c.height=1
 const tex=new T.DataTexture(dst,w,h,T.RGBAFormat)
 tex.name='Carved joints · '+map.name;tex.wrapS=map.wrapS;tex.wrapT=map.wrapT
 tex.anisotropy=map.anisotropy;tex.minFilter=T.LinearMipmapLinearFilter;tex.magFilter=T.LinearFilter
 tex.colorSpace=T.NoColorSpace;tex.generateMipmaps=true;tex.needsUpdate=true
 return tex
}
// One immutable, reproducible lighting decision per room, even in mirror passes.
function makeRooms(){
 const bytes=new Uint8Array(512*512*4)
 let seed=0x5ab279
 for(let i=0;i<bytes.length;i++){
   seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;bytes[i]=seed>>>24
 }
 const t=new T.DataTexture(bytes,512,512,T.RGBAFormat)
 t.needsUpdate=true;return t
}
const roomLights=makeRooms()
export function surface(source,un){
 const lens=source.name==='W2 | gasglass'||source.name==='W2 | Capsule'
 const Material=lens?T.MeshPhysicalMaterial:T.MeshStandardMaterial
 const m=new Material({side:T.DoubleSide,vertexColors:true,map:source.map,transparent:source.transparent,
 opacity:source.opacity,depthWrite:!source.transparent,alphaTest:source.alphaTest,roughness:1.,metalness:1.})
 if(lens){
    m.transparent=true;m.depthWrite=false;m.ior=1.485
    m.clearcoat=.88;m.clearcoatRoughness=.114;m.specularIntensity=.86
    m.forceSinglePass=false
 }
 const bay={"W2 | Portland bays":[2,6],"W2 | Terracotta bays":[2,4],"W2 | Curtain wall":[3,9]}[source.name]
 if((bay||source.name.startsWith('W2 | Bay ')||source.name==='W2 | leaded')&&source.map){m.normalMap=relief(source.map);m.normalScale.set(.95,.96)}
 m.name=source.map?.name||'Westminster PBR'
 m.onBeforeCompile=shader=>{
   Object.assign(shader.uniforms,un);shader.uniforms.roomLights={value:roomLights};shader.uniforms.gridDims={value:new T.Vector2(...(bay||[0,0]))}
   shader.vertexShader='varying vec3 lwLocal; attribute vec4 style; attribute float blockSeed; flat varying float lwSeed; varying vec2 lwUV; varying vec4 lwStyle; varying vec3 lwPosition;\n'+shader.vertexShader.replace('#include <worldpos_vertex>',`#include <worldpos_vertex>
    vec4 wp=vec4(transformed,1.);
    #ifdef USE_INSTANCING
      wp=instanceMatrix*wp;
    #endif
    lwPosition=(modelMatrix*wp).xyz;lwLocal=position;
    lwStyle=style;lwSeed=blockSeed;lwUV=uv;`)
   shader.fragmentShader=header+shader.fragmentShader
     .replace('#include <clipping_planes_fragment>',`#include <clipping_planes_fragment>
       if(mirrorPass>.5&&lwPosition.y<mirrorY+.015)discard;`)
     .replace('#include <emissivemap_fragment>',litSurface)
     .replace('#include <aomap_fragment>',`#include <aomap_fragment>
        reflectedLight.indirectDiffuse*=mix(1.,cavity,.85-.53*night);
        reflectedLight.indirectSpecular*=mix(1.,cavity,.59-.37*night);`)
     .replace('#include <opaque_fragment>',finishing+'\n#include <opaque_fragment>\nif(lwBloom>.001)gl_FragColor.a=1.+min(2.,lwBloom);')
 }
 m.customProgramCacheKey=()=>lens?'Westminster glass':'LW5'
 return m
}
