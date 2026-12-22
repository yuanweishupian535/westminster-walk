export const common=`
uniform float tm, rainy, snowy, mist, dusk, night, cold, autumn, spring, wet, quality;
uniform vec3 sun, skyTint, sunTint, haze;
uniform sampler2D noiseMap,reflection;
uniform mat4 reflMatrix;
uniform float mirrorY;
float hash(vec2 p) {
 vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
 q+=dot(q,q.yzx+33.33);
 return fract((q.x+q.y)*q.z);
}
float sat(float a){return clamp(a,0.,1.);}
float sq(float a){return a*a;}
vec3 lin(vec3 a){return a*a;}
vec3 fog(vec3 rgb,vec3 p){
 vec3 delta=p-cameraPosition;
 float dist=length(delta);
 float low=1.0-smoothstep(-4.,52.,p.y);
 float amount=max(0.,dist-394.)*.00073+dist*(.000041+(.000029+cold*.000042)*low+.00087*rainy+.00108*snowy);
 float mu=max(dot(normalize(delta),sun),0.);
 vec3 f=haze+sunTint*(.024*pow(mu,5.)+.128*pow(mu,32.))*(1.-night);
 // Clear-air scattering is weak along the bridge, stronger beyond the
 // embankment. The long path through low humid air softens the skyline.
 float fair=sat(1.-night-dusk)*sat(1.-rainy-snowy-mist);
 float pathKm=dist*.001;
 float scatter=pathKm*(.096+.042*low+.050*cold+1.04*smoothstep(.255,.894,pathKm));
 amount=mix(amount,scatter,fair);
 // A shallow river fog bank. Integrate density over the view ray,
 // so the tower crown emerges gradually while the quays disappear.
 if(mist>.001){
   float altitude=max(p.y-3.,0.)*.013;
   float average=1./(1.+.46*altitude+.085*altitude*altitude);
   vec2 mid=(cameraPosition.xz+p.xz)*.5;
   float billow=texture2D(noiseMap,mid*.0029+vec2(tm*.00053,0.)).g;
   float tau=max(0.,dist-1.4)*(.0129+.0037*cold+.0027*low)*average;
   tau*=.83+.34*billow;
   amount+=tau*mist;
   f=mix(f,haze*(1.+.078*(billow-.5)+.086*pow(mu,7.)*(1.-night)),mist);
 }
 return mix(rgb,f,1.-exp(-amount));
}
vec3 reflected(vec3 p,vec2 distortion){
 vec4 q=reflMatrix*vec4(p,1.);
 vec2 uv=q.xy/q.w*.5+.5;
 vec2 edge=min(uv,1.-uv);
 vec2 st=clamp(uv+distortion,vec2(.002),vec2(.998));
 return mix(haze*.76,texture2D(reflection,st).rgb,smoothstep(-.045,.012,min(edge.x,edge.y)));
}
`
export const skyVert=`
varying vec3 ray;
void main(){
 ray=position;
 vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
 gl_Position=p.xyww;
}
`
export const skyFrag=common+`
uniform sampler2D dayMap,duskMap,nightMap,overMap;
uniform float skyProbe;
vec3 fairSky(vec3 r,float u,float y,float mu){
 // Spherical mapping retains the detailed cloud contours of the existing
 // CC0 panorama. Recover structure in sunlit rims and grey undersides
 // separately from the atmospheric gradient underneath.
 float h=max(0.,r.y);
 vec2 uv=vec2(u-.054+sin(tm*.005)*.004,y);
 vec3 photo=textureLod(dayMap,uv,skyProbe*1.65).rgb;
 float l=dot(photo,vec3(.2126,.7152,.0722));
 float whiteness=photo.r/max(.015,photo.b);
 float veil=smoothstep(.25,.825,whiteness)*smoothstep(.085,.39,l);
 float cover=max(veil,smoothstep(.33,.82,l)*.94);
 float zenith=pow(1.-exp(-3.52*h),.84);
 vec3 air=mix(haze,vec3(.031,.164,.486),zenith);
 air+=vec3(.115,.154,.201)*pow(mu,4.);
 vec3 cloud=mix(vec3(.236,.313,.423),vec3(1.81,1.86,1.98),pow(smoothstep(.171,.913,l),1.38));
 cloud+=vec3(1.95,1.85,1.75)*smoothstep(.803,1.,l);
 float extinction=1.-smoothstep(.02,.3,h);
 cloud=mix(cloud,haze,extinction*.49);
 vec3 sky=mix(air,cloud,cover);
 // Broad forward scattering, aureole, and a small sun disk. Clamp only
 // the probe's disk contribution since direct sun already lights the city.
 float theta2=max(0.,2.-2.*mu);
 float halo=.31/(1.+theta2*19.)+1.5/(1.+theta2*740.);
 float disk=1.-smoothstep(.000013,.000034,theta2);
 sky+=sunTint*(halo*(1.-.67*cover)+disk*mix(22.,4.,skyProbe));
 return mix(haze,sky,smoothstep(-.021,.085,r.y));
}
varying vec3 ray;
void main(){
 vec3 r=normalize(ray);
 float u=atan(r.x,-r.z)*.15915494;
 float y=acos(clamp(r.y,0.,1.))*.6295;
 float over=sat(rainy+snowy+mist);
 float mu=max(dot(r,sun),0.);
 float el=max(r.y,0.);
 float altitude=1.-exp(-el*3.42);
 vec3 day=fairSky(r,u,y,mu);
 if(skyProbe>.5){
   vec3 ground=mix(vec3(.132,.133,.139),vec3(.285,.267,.242),smoothstep(-.72,-.075,r.y));
   gl_FragColor=vec4(mix(ground,day,smoothstep(-.049,.115,r.y)),1.);
   return;
 }
 if(night+dusk+over<.0001){gl_FragColor=vec4(day,1.);return;}
 vec3 eve=textureLod(duskMap,vec2(u+.6065+sin(tm*.005)*.004,y),0.).rgb;
 vec3 stars=textureLod(nightMap,vec2(u+.19,y),0.).rgb;
 vec3 clouds=textureLod(overMap,vec2(u+.63+tm*.00026,y),0.).rgb;
 vec3 amber=mix(vec3(2.14,.574,.091),vec3(.153,.112,.21),smoothstep(.026,.555,el));
 amber=mix(amber,vec3(.029,.042,.119),smoothstep(.45,.99,el));
 float bank=smoothstep(.065,.561,eve.r+.16*eve.g-.09*eve.b);
 vec3 cloudTint=eve*mix(vec3(2.095,.921,.289),vec3(1.015,.733,.926),smoothstep(.09,.68,el));
 eve=mix(amber,cloudTint,.41+.38*bank);
 eve+=vec3(.649,.146,.016)*exp(-el*7.8);
 stars=stars*vec3(.016,.022,.035)+mix(vec3(.057,.054,.056),vec3(.007,.009,.016),smoothstep(.0,.58,r.y));
 stars+=clouds*vec3(.033,.028,.024)*(1.-altitude*.7);
 vec3 rgb=day*(1.-night-dusk)+dusk*eve+night*stars;
 rgb=mix(rgb,clouds*skyTint*1.47+snowy*haze*.266,over*.956);
 rgb=mix(rgb,vec3(.033,.027,.024)+clouds*vec3(.153,.131,.119),night*rainy*.9);
 rgb+=dusk*sunTint*(pow(mu,92.)*.231+pow(mu,812.)*.581+smoothstep(.999921,.999939,mu)*9.)*(1.-night);
 rgb=mix(haze,rgb,mix(1.,smoothstep(-.015,.095,r.y),max(dusk+night,over)));
 vec3 veil=haze*(1.+altitude*(.29-.59*night)+altitude*(clouds.g-.48)*.32);
 veil+=vec3(1.,.91,.78)*(.115+.19*dusk)*pow(mu,13.)*(1.-night);
 gl_FragColor=vec4(mix(rgb,veil,mist),1.);
}
`
