import {common} from './shaders.js'
export const waterVert=`
varying vec3 pos;
void main(){
 vec4 p=modelMatrix*vec4(position,1.);
 pos=p.xyz;
 gl_Position=projectionMatrix*viewMatrix*p;
}
`
export const waterFrag=common+`
#include <packing>
varying vec3 pos;
uniform vec2 bridgePool[8];
uniform sampler2D visibilityMap,sunDepth;
uniform mat4 waterShadowMatrix;
// A wave's height gradient gives its slope. Attenuate frequencies smaller
// than a pixel before computing normals to avoid crawling sun highlights.
vec2 train(vec2 p,vec2 k,float omega,float strength,float pixel){
 float phase=dot(p,k)-omega*tm;
 float fade=1.-smoothstep(1.15,3.8,pixel*length(k));
 return k*strength*fade*(cos(phase)+.14*cos(2.*phase+.65));
}
vec2 ripples(vec2 p,float px){
 vec2 flow=vec2(-.36,-.076)*tm;
 vec2 a=texture2D(noiseMap,(p+flow)*vec2(.019,.044)).gb-.5;
 vec2 b=texture2D(noiseMap,(p+flow*.43)*vec2(.036,.072)).rg-.5;
 vec2 c=texture2D(noiseMap,(p.yx-flow.yx*.32)*vec2(.152,.051)).bg-.5;
 vec2 st=p+vec2(.36,.19)*a;
 vec2 slope=train(st,vec2(1.94,.71),4.58,.0105,px)
   +train(st,vec2(3.36,-1.19),6.15,.007,px)
   +train(st,vec2(-1.47,6.67),7.95,.0028,px)
   +train(st,vec2(11.95,5.36),11.37,.00195,px);
 return slope+(a*.153+b*.17+c*(.21+.19*rainy))*(1.-smoothstep(.62,2.75,px));
}
float directLight(vec3 p){
 vec3 shadowPos=(waterShadowMatrix*vec4(p,1.)).xyz;
 vec2 uv=shadowPos.xy;
 vec2 border=min(uv,1.-uv);
 float lit=1.;
 if(min(border.x,border.y)>.0){
  vec2 size=vec2(textureSize(sunDepth,0));
  vec2 fracUV=fract(uv*size-.5);
  vec2 base=uv-fracUV/size;
  vec4 light;
  for(int j=0;j<4;j++){
    vec2 off=vec2(j%2,j/2);
    float delta=shadowPos.z-unpackRGBAToDepth(textureLod(sunDepth,base+off/size,0.));
    light[j]=1.-smoothstep(.00002,.00015,delta);
  }
  lit=mix(mix(light.x,light.y,fracUV.x),mix(light.z,light.w,fracUV.x),fracUV.y);
  lit=mix(1.,lit,smoothstep(.0,.052,min(border.x,border.y)));
 }
 // The walkable deck is deliberately omitted from the city caster pass.
 vec2 deck=abs(p.xz+sun.xz*(-p.y-.41)/max(.1,sun.y));
 float blocked=(1.-smoothstep(12.82,13.25,deck.x))*(1.-smoothstep(124.6,125.25,deck.y));
 return lit*(1.-blocked);
}
void main(){
 vec3 V=cameraPosition-pos;
 float d=length(V);
 V/=d;
 vec2 st=pos.xz;
 float pixel=max(length(dFdx(st)),length(dFdy(st)));
 vec2 wave=ripples(st,pixel);
 vec3 N=normalize(vec3(-wave.x,1.,-wave.y));
 vec3 H=normalize(V+sun);
 float nd=sat(dot(N,V));
 float grazing=pow(1.-mix(nd,sat(V.y),.41),5.);
 float f=.021+.979*grazing;
 // Project the perturbed direction into the planar mirror's own lens.
 vec3 ray=reflect(-V,N);
 vec3 flatRay=reflect(-V,vec3(0.,1.,0.));
 vec4 q=reflMatrix*vec4(ray-flatRay,0.);
 vec4 uv0=reflMatrix*vec4(pos,1.);
 vec2 tilt=(q.xy-q.w*uv0.xy/max(.01,uv0.w))*.5;
 vec2 distortion=clamp(tilt*vec2(.235,.394+.29*night)*min(1.,98./d),-.095,.095);
 vec3 m=reflected(pos,distortion)*vec3(.942,.969,.934);
 if(night+dusk>.034){
   float amt=night+.44*dusk;
   vec3 streak=vec3(0.);
   for(int i=0;i<5;i++){
     float q=(float(i)-2.)*.016+wave.y*.048;
     streak+=reflected(pos,distortion*.56+vec2(.0006*float(i),q));
   }
   m=mix(m,streak*.177,amt*.43);
   m+=vec3(1.,.57,.186)*max(.0,streak.r-streak.b*1.36)*amt*.19;
 }
 vec2 bankUV=vec2(.5,.375)+pos.xz*vec2(4./4096.,4./2048.);
 float inside=1.-smoothstep(182.,190.,abs(pos.z));
 inside*=1.-smoothstep(500.,510.,abs(pos.x));
 float contact=mix(1.,textureLod(visibilityMap,bankUV,clamp(log2(max(1.,pixel*3.1)),0.,3.)).g,inside);
 float mudLine=texture2D(noiseMap,st*vec2(.0026,.0084)-vec2(tm*.00069,0.)).g;
 vec3 mud=mix(vec3(.039,.089,.084),vec3(.122,.142,.104),smoothstep(.264,.779,mudLine))*skyTint;
 float bridge=smoothstep(10.5,18.5,abs(st.x));
 float sunlit=directLight(pos);
 float shade=mix(sunlit,bridge*.51,sat(rainy+snowy+night+mist));
 float scatter=(.215+.288*bridge+.63*shade)*(.77+.23*contact);
 vec3 bulk=mud*scatter;
 float weight=clamp(f+.076+.136*night+.052*dusk,.0,.95);
 vec3 rgb=mix(bulk,m,weight)*mix(.37,1.,contact);
 float sparkle=pow(sat(dot(N,H)),1060.)*3.75+pow(sat(dot(N,H)),120.)*.136;
 rgb+=sunTint*sparkle*sunlit*contact;
 // The subpixel bulbs can disappear in a low-resolution mirror. Integrate
 // their elongated specular lobes against the animated wave normals.
 if(night+.43*dusk>.01&&abs(st.x)>12.74&&abs(st.x)<120.){
   vec2 eye=normalize(V.xz);
   float lobe=0.;
   for(int j=0;j<8;j++){
    vec3 off=vec3(sign(st.x)*13.4,bridgePool[j].y,bridgePool[j].x)-pos;
    float r=length(off.xz);
    vec2 basin=normalize(off.xz)+eye;
    float crossX=basin.x*eye.y-basin.y*eye.x;
    float longY=off.y/(r+.1)-V.y;
    float d2=pow(abs(crossX+wave.x*.115),2.)*1180.+longY*longY*5.2;
    lobe+=max(0.,1.-d2*.22)/(1.+d2)*smoothstep(.1,.5,length(off.xz/r-eye)*.44)*min(1.,36./(r+1.));
   }
   float glints=smoothstep(.04,.3,wave.y+wave.x*.32);
   rgb+=vec3(1.,.564,.169)*lobe*(night+.43*dusk)*(.12+1.62*glints)*smoothstep(12.75,14.3,abs(st.x));
 }
 float rainNoise=texture2D(noiseMap,st*.457+vec2(.03,-.067)*tm).b;
 rgb+=skyTint*(.011+.022*rainy)*smoothstep(.58,.804,rainNoise)*shade;
 float broken=smoothstep(.46,.769,rainNoise+wave.x*.71+wave.y*.127);
 float trace=smoothstep(.453,.79,1.-contact)*broken;
 rgb=mix(rgb,skyTint*.245,trace*.39*(1.-night));
 gl_FragColor=vec4(fog(rgb,pos),1.);
}
`
export const postVert=`
varying vec2 tc;
void main(){tc=uv;gl_Position=vec4(position.xy,0.,1.);}
`
export const postFrag=`
#include <tonemapping_pars_fragment>
varying vec2 tc;
uniform sampler2D frame,zBuffer;
uniform vec2 inv;
uniform float quality,dusk,night,rainy,snowy,mist;
uniform vec2 clip;
float depth(vec2 st){float d=textureLod(zBuffer,st,0.).x;return clip.x/(clip.y-d);}
// Symmetric depth pairs keep flat and sloped paving from self-occluding.
// The view-dependent step is expressed in metres then projected using the live lens.
uniform float projY;
float ao(){
 float z=depth(tc);
 if(z>468.)return 1.;
 float px=2.*inv.y*z/projY;
 float base=clamp(.087*z,.266,1.63);
 float radius=clamp(base/px,3.2,86.);
 float occ=0.,weight=0.;
 float a=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))))*1.571;
 vec2 dir=vec2(cos(a),sin(a));
 for(int i=0;i<12;i++){
  dir=mat2(.362375,.932033,-.932033,.362375)*dir;
  float u=(.5+float(i))*.0833333;
  float len=max(1.06,radius*(.02+.98*u*u));
  vec2 dv=dir*inv*len;
  float x=z-depth(tc+dv);
  float y=z-depth(tc-dv);
  // Compare each pair against the projected local tangent, keeping
  // slopes on long pavements neutral and rejecting silhouette halos.
  float span=px*len;
  float bias=.0024+z*.00032+.079*span;
  float range=max(.22,base*.68+span*.88);
  float w=1.-.39*u;
  float curve=smoothstep(bias,4.4*bias,x+y);
  float separation=max(abs(x),abs(y));
  float attenuation=1.-smoothstep(range*.22,range,separation);
  float proximity=1.-smoothstep(.02,.47,span);
  occ+=w*curve*attenuation*(.855+.445*proximity);
  weight+=w;
 }
 return 1.-min(.54,.938*occ/weight)*(1.-.61*night)*(1.-smoothstep(285.,466.,z))*mix(1.,exp(-.018*z),mist);
}
void main(){
 vec3 c=texture2D(frame,tc).rgb;
 if(quality>.49){
  vec2 a=vec2(inv.x,0.);
  vec3 avg=(texture2D(frame,tc+a).rgb+texture2D(frame,tc-a).rgb+texture2D(frame,tc+a.yx).rgb+texture2D(frame,tc-a.yx).rgb)*.25;
  float contrast=length(c-avg)/(.095+length(c)+length(avg));
  float sharpen=mix(.185,.335,step(1.5,quality))*(1.-.68*smoothstep(.28,.74,contrast))*(1.-.41*mist);
  c+=clamp((c-avg)*sharpen,-c*.165,c*.165);
 }
 if(quality>.49)c*=ao();
 vec2 v=tc-.5;
 c*=1.-.124*smoothstep(.04,.55,dot(v,v));
 c=mix(vec3(dot(c,vec3(.2126,.7152,.0722))),c,1.013-.148*rainy-.075*snowy);
 gl_FragColor=vec4(max(c,vec3(0.)),1.);
 gl_FragColor=sRGBTransferOETF(vec4(ACESFilmicToneMapping(gl_FragColor.rgb),1.));
 // Chroma adjustment in display space avoids a luminance shift in
 // saturated paint and gold. Keep night, dusk and overcast grades intact.
 float fair=clamp(1.-night-dusk,0.,1.)*clamp(1.-rainy-snowy-mist,0.,1.);
 float luma=dot(gl_FragColor.rgb,vec3(.2126,.7152,.0722));
 gl_FragColor.rgb=mix(gl_FragColor.rgb,vec3(luma),.17*fair+.24*mist);
 gl_FragColor.rgb+=(fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))))-.5)*.004;
}
`
export const particleVert=`
attribute vec3 seed;
uniform float tm,rainy,snowy;
uniform vec2 resolution;
varying float strength,flake;
varying vec3 light;
uniform float night,dusk;
void main(){
 flake=step(.45,fract(seed.z*153.32+seed.x*79.14));
 float speed=mix(10.+fract(seed.y*135.3+seed.x*36.69)*15.,.66+fract(seed.z*122.582+seed.x*78.322)*1.49,flake);
 vec3 offset=vec3(tm*(.568+fract(seed.x*126.671+seed.y*246.591)*.75),-tm*speed,tm*.233);
 offset.x+=flake*sin(tm*.92+seed.y*152.)*.665;
 offset.z+=flake*cos(tm+seed.x*97.)*.637;
 vec3 p=mod(seed*vec3(43.,25.,43.)+offset-cameraPosition,vec3(43.,25.,43.))-vec3(21.5,12.5,21.5)+cameraPosition;
 vec4 view=viewMatrix*vec4(p,1.);
 float d=-view.z;
 strength=mix(rainy*.468,snowy*1.12,flake)*smoothstep(.16,1.1,d)*(1.-smoothstep(12.,21.,length(view.xyz)));
 if(p.y<.014&&(abs(p.x)<13.||abs(p.z)>125.))strength=0.;
 vec3 wind=mat3(viewMatrix)*vec3(-.089,1.,-.014);
 vec2 sz=mix(vec2(.00085*d+.0024,.127),vec2(.014+seed.x*.027),flake);
 vec2 dp=position.xy*sz;
 view.xy+=mix(mat2(wind.y,-wind.x,wind.x,wind.y)*dp,dp,flake);
 light=mix(vec3(.59,.73,.89),vec3(1.41,1.48,1.51),flake)*(.99-.53*night-.144*dusk);
 gl_Position=projectionMatrix*view;
}
`
export const particleFrag=`
varying float strength,flake;
varying vec3 light;
varying vec2 vUv;
void main(){
 vec2 c=vUv-.5;
 float a=1.-smoothstep(.053,.5,length(c));
 gl_FragColor=vec4(light,strength*a);
}
`


// A short vertical jet and three outward droplets per hit. Use the same
// ground tile for an entire lifetime, so the splash stays put when walking.
export const splashVert=`
attribute vec3 seed;
uniform float tm,rainy;
varying vec2 vUv;
varying float strength;
void main(){
 float id=float(gl_InstanceID%4);
 float phase=tm*(1.26+.718*seed.x)+seed.z*23.;
 float life=fract(phase);
 vec2 p=mod(seed.xy*14.+floor(phase)*vec2(3.327,8.602)-cameraPosition.xz,14.)-7.+cameraPosition.xz;
 float a=seed.z*386.+id*(1.74+.67*seed.x);
 float rand=fract(sin(a)*462.17);
 float t=life*(1.82+.79*rand);
 float y=t*(1.-t)*(.156+.223*rand);
 float d=length(cameraPosition.xz-p);
 strength=rainy*(1.-smoothstep(2.7,6.8,d))*(1.-smoothstep(.23,.92,t))*(.35+.44*rand);
 if(abs(p.x)>12.7&&abs(p.y)<125.)strength=0.;
 p+=vec2(cos(a),sin(a))*t*(.067+.064*rand);
 vec4 view=viewMatrix*vec4(p.x,max(y,0.)+(abs(p.y)<125.&&abs(p.x)>8.43?.036:.015),p.y,1.);
 view.xy+=position.xy*vec2(.0091,.016)*(.76+.51*rand+.067*d);
 vUv=uv;gl_Position=projectionMatrix*view;
}`
export const splashFrag=`
uniform float night;
varying vec2 vUv;
varying float strength;
void main(){
 float a=1.-smoothstep(.029,.5,length(vUv-.5));
 gl_FragColor=vec4(mix(vec3(.84,.98,1.18),vec3(.424,.394,.303),night),strength*a);
}`
