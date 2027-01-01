// Light of the bedroom until it is baked, worked out for every point: the window and the balcony door as bright rectangles, six turning lamps, hidden strips
// and the light the room gives back. It stands on the light of the hallway, so both meet in the doorway without a line, and shares its colour table.
import * as T from 'three'
import {inHall} from '../hallway/light.js'
// Two lines of light in the ceiling: where they lie, and the three lights in each. By day they glow, in the evening they are off.
export const lines={z:[3.89,6.83],x:[-.201,1.799],lights:[[-.021,.279],[.649,.949],[1.319,1.619]]}
// How far the wardrobe stands open: its strips smoulder behind closed glass and rise with the leaf.
export const closetOpen={value:0}
const fragment=`
uniform float closetOpen;
const vec3 warmStrip=vec3(1.,.70,.40);
// Part of the sky a rectangle a, a+u, a+u+w, a+w covers for a surface turned to n. Behind its horizon it fades without a line.
vec3 side(vec3 a,vec3 b){float c=clamp(dot(a,b),-.9999,.9999);return cross(a,b)*acos(c)/sqrt(1.-c*c);}
float seesRect(vec3 p,vec3 n,vec3 a,vec3 u,vec3 w){
 vec3 q0=normalize(a-p),q1=normalize(a+u-p),q2=normalize(a+u+w-p),q3=normalize(a+w-p),f=(side(q0,q1)+side(q1,q2)+side(q2,q3)+side(q3,q0))*.15915494;
 float l=length(f);return max((l*l+dot(f,n))/(l+1.),0.);
}
float dim(float d,float far){return 1.-.30*exp(-max(d,0.)*far)-.20*exp(-max(d,0.)*far*5.);}
float within(float v,float a,float b,float soft){return smoothstep(a-soft,a+soft,v)*smoothstep(b+soft,b-soft,v);}
// Hidden strips burn day and evening. By day they are a warm accent, in the evening the whole light of the room.
vec3 bedStrips(vec3 p,vec3 n){
 float c=0.,soft=0.;
 // Under the bed, along three sides; the edge of the platform cuts the light off softly.
 if(p.y<.24){
  float out1=max(max(.30-p.x,4.159-p.z),p.z-6.079),cut=1.-smoothstep(.12,.62,out1);
  cut*=(1.-smoothstep(.10,.235,p.y))*(1.35-1.13*hallLevel);
  if(n.y>-.5)c+=.115*cut*(bar(p,n,vec3(.36,.150,4.219),vec3(2.40,.150,4.219),false)+bar(p,n,vec3(.36,.150,6.019),vec3(2.40,.150,6.019),false)+bar(p,n,vec3(.36,.150,4.219),vec3(.36,.150,6.019),false));
 }
 // Beside the panel: the light leaves the gap and climbs over the sides of the cabinets, the ceiling and the head of the bed.
 if(p.x>.6&&p.y>.72){
  // Far from the gap the edge of the cabinets draws a shadow that melts away.
  float hid=(p.x>2.36?.25:1.)*smoothstep(.6,2.0,p.x)*smoothstep(.72,1.0,p.y),far=max(2.069-p.x,0.);
  if(n.y<-.5)c+=.030*hid*within(p.z,4.206,6.034,.004+.55*far)*(bar(p,n,vec3(2.330,.96,4.212),vec3(2.330,2.595,4.212),false)+bar(p,n,vec3(2.330,.96,6.028),vec3(2.330,2.595,6.028),false));
  else
  if(p.z<4.2025)c+=.030*step(.5,n.z)*hid*bar(p,n,vec3(2.392,.96,4.216),vec3(2.392,2.595,4.216),false);
  else if(p.z>6.0375)c+=.030*step(.5,-n.z)*hid*bar(p,n,vec3(2.392,.96,6.024),vec3(2.392,2.595,6.024),false);
  else c+=.030*hid*(bar(p,n,vec3(2.330,.96,4.212),vec3(2.330,2.595,4.212),false)+bar(p,n,vec3(2.330,.96,6.028),vec3(2.330,2.595,6.028),false));
 }
 // Over the panel, under the ceiling: the same gap as beside it, between the cabinets.
 if(p.x>.6&&p.y>1.15&&p.y<2.5985+.01){
  float hid=(p.x>2.36?.25:1.)*smoothstep(.6,2.0,p.x),far=max(2.069-p.x,0.);
  if(n.y<-.5)c+=.032*hid*within(p.z,4.206,6.034,.004+.55*far)*bar(p,n,vec3(2.392,2.584,4.212),vec3(2.392,2.584,6.028),false)*(1.+1.2*smoothstep(1.9,2.36,p.x));
  else if(p.z>4.2025&&p.z<6.0375)c+=.030*hid*bar(p,n,vec3(2.330,2.584,4.212),vec3(2.330,2.584,6.028),false);
  else if(n.x>-.5)c+=.020*hid*step(.5,abs(n.z))*bar(p,n,vec3(2.392,2.584,4.216),vec3(2.392,2.584,6.024),false);
 }
 // Under the cabinets, over the shelves.
 if(p.x>1.7&&p.y<1.152&&p.y>.42){
  float s=bar(p,n,vec3(2.345,1.142,3.64),vec3(2.345,1.142,4.18),true)*within(p.z,3.60,4.216,.004)+bar(p,n,vec3(2.345,1.142,6.06),vec3(2.345,1.142,6.67),true)*within(p.z,6.024,p.x>2.41&&p.z>6.5?6.86:9.,p.z>6.5?.16:.004);
  // Past the end of the shelf and of the cabinet nothing cuts the light off sharply.
  float past=smoothstep(6.70,6.80,p.z);
  c+=.17*s*mix(p.y<.4995?0.:1.,smoothstep(.40,.66,p.y)*smoothstep(1.15,.92,p.y),past);
 }
 // In the ceiling niche over the window, and its turn along the wall of the desk.
 c+=.055*bar(p,n,vec3(-.98,2.615,7.53),vec3(2.40,2.615,7.53),true);
 if(p.x<.9&&p.z>4.2)c+=smoothstep(.9,-.2,p.x)*smoothstep(4.2,5.6,p.z)*(1.-.85*smoothstep(-.94,-.80,p.x))*(.30*bar(p,n,vec3(-.940,2.600,6.43),vec3(-.940,2.600,7.66),true)+.15*bar(p,n,vec3(-.925,2.600,6.43),vec3(-.925,2.600,7.66),false));
 // Inside the wardrobe: two upright strips by the front.
 if(p.z<3.55&&p.x>.215&&p.x<1.32){c=(1.-.35*hallLevel)*.05*(bar(p,n,vec3(.246,.05,3.500),vec3(.246,2.55,3.500),false)+bar(p,n,vec3(1.292,.05,3.500),vec3(1.292,2.55,3.500),false))*.52+.030;
  // The strips graze the back board: brighter by the sides, fading to the middle, so it joins them without a step.
  if(n.z>.5&&p.z<2.96)c+=.042*(exp(-(p.x-.237)*4.5)+exp(-(1.299-p.x)*4.5));
  return warmStrip*c*(.30+.70*closetOpen);}
 if(p.z<3.61&&p.x>1.31)return warmStrip*.10;
 // What walls and floor give back of all of them.
 // It lives near them and dies out towards the door and the ceiling.
 soft=.032*exp(-length((p-vec3(2.35,.9,5.1))*vec3(1.,1.,.62))*.95)+.010*exp(-max(p.y,0.)*2.2)*exp(-max(max(.3-p.x,4.16-p.z),max(p.z-6.08,0.))*1.1)+.0022;
 soft*=(1.+.25*n.y)*(1.-.45*hallLevel);
 return warmStrip*c*(1.12-.42*hallLevel)+vec3(1.,.70,.43)*soft;
}
// Things that stand in the way of the sky: the bed, the desk, the wardrobe.
float bedShade(vec3 p,vec3 n){
 float s=1.;
 if(p.y<.02&&n.y>.5){
  float out1=max(max(.30-p.x,4.159-p.z),p.z-6.079);
  if(out1<0.)s*=mix(.22,.96,exp(out1*8.));
  else s*=1.-seesRect(p,n,vec3(.30,.13,4.159),vec3(0.,0.,1.92),vec3(0.,.38,0.))*step(p.x,.30)-(p.z<4.159?seesRect(p,n,vec3(2.40,.13,4.159),vec3(-2.1,0.,0.),vec3(0.,.38,0.)):0.)-(p.z>6.079?seesRect(p,n,vec3(.30,.13,6.079),vec3(2.1,0.,0.),vec3(0.,.38,0.)):0.);
 }
 if(p.y<.96){float d=7.12-p.z;s*=1.-.30*smoothstep(.55,-.35,d)*smoothstep(-.9,.6,.96-p.y);}
 // Under the shelves and the cabinets, on the wall and on what lies below; on the wall beside them.
 float by=within(p.z,3.60,4.21,.03)+within(p.z,6.03,6.75,.05);
 if(p.x>2.05&&p.y<.44&&n.x<-.5)s*=1.-by*(.50*exp(-(.44-p.y)*5.)+.18*exp(-(.44-p.y)*30.));
 if(p.x>2.05&&p.y>.44&&p.y<1.15)s*=1.-by*(.38*exp(-(1.15-p.y)*4.5)+(n.y>.5?.30*smoothstep(2.06,2.40,p.x):.22*exp(-(p.y-.50)*22.)*step(n.x,-.5)));
 if(p.y<.02&&p.x>1.9)s*=1.-.34*by*smoothstep(1.9,2.35,p.x);
 if(p.x>2.40&&p.z>6.70&&p.y>1.12)s*=1.-.30*exp(-(p.z-6.70)*9.)*smoothstep(1.05,1.2,p.y);
 return s;
}
vec3 bedDay(vec3 p,vec3 n){
 vec3 sky=vec3(1.02,.985,.95),c=vec3(0.);
 // Above and below the desk the window is one, its frames take a tenth.
 c+=sky*2.30*seesRect(p,n,vec3(-.996,.02,7.68),vec3(0.,2.56,0.),vec3(3.415,0.,0.));
 c+=sky*1.30*seesRect(p,n,vec3(-.90,.02,3.60),vec3(0.,2.22,0.),vec3(0.,0.,.76));
 return c;
}
vec3 bedLines(vec3 p,vec3 n){return vec3(1.05,.95,.84)*.105*(bar(p,n,vec3(-.021,2.602,3.89),vec3(1.619,2.602,3.89),true)+bar(p,n,vec3(-.021,2.602,6.83),vec3(1.619,2.602,6.83),true));}
vec3 bedLight(vec3 p,vec3 n){
 vec3 strips=bedStrips(p,n);
 bool closet=p.z<3.55&&p.x>.215;
 if(closet)return hallLevel*(.45+.55*closetOpen)*vec3(1.,.93,.84)*(p.x<1.32?(.15+.03*max(n.z,0.)+.03*n.y)*(n.z>.5&&p.z<2.96?1.-.35*exp(-(p.x-.237)*9.)-.35*exp(-(1.299-p.x)*9.):1.):.10+.12*max(n.z,0.))*(1.-.25*smoothstep(3.4,2.95,p.z))+strips+.004;
 // What the room gives back: more by the window, less towards the wardrobe.
 vec3 day=bedDay(p,n)+vec3(1.,.925,.862)*(.165+.20*exp(-max(7.7-p.z,0.)*.42))*(1.-.10*n.y+.12*n.z);
 // The globe lamp on the shelf, only by day.
 {vec3 way=vec3(2.235,.588,3.80)-p;float d=dot(way,way);if(d<1.5)day+=vec3(1.,.74,.46)*.020*max(dot(n,way)/sqrt(d)*.8+.2,0.)/(d+.012)*smoothstep(1.5,.2,d);}
 day+=bedLines(p,n);
 // Corners give back less, smoothly from walls to floor.
 vec3 turned=smoothstep(.35,.65,abs(n));
 float corner=mix(dim(p.y,8.)*dim(2.6-p.y,8.),1.,turned.y);
 corner*=mix(dim(2.419-p.x,8.)*dim(p.x+(p.z<6.419?.823:.996),8.),1.,turned.x)*mix(dim(7.67-p.z,8.)*dim(p.z-(p.x>.2?3.602:3.012),8.),1.,turned.z);
 float shade=bedShade(p,n);
 return hallLevel*day*corner*shade+strips*mix(1.,corner,.6)+(1.-hallLevel)*vec3(.0032,.0029,.0027)*corner*shade;
}
// Colour of what a ray meets on one face of the box of the room. A rough surface sees only its tone, a smooth one the light on it too.
vec3 bedFace(vec3 q,vec3 r,int axis,float t,float rough){
 vec3 hit=q+r*t,n=axis==0?vec3(-sign(r.x),0.,0.):axis==1?vec3(0.,-sign(r.y),0.):vec3(0.,0.,-sign(r.z)),tone=n.y>.5?vec3(.42,.36,.30):n.y<-.5?vec3(.80,.77,.73):vec3(.66,.62,.56);
 float blur=.004+rough*rough*t*1.1;
 if(n.x<-.5){
  // The wall behind the bed: the dark panel, the cabinets beside it, the bed itself.
  tone=mix(tone,vec3(.40,.35,.29),within(hit.z,3.61,6.70,blur)*smoothstep(1.15-blur,1.15+blur,hit.y));
  tone=mix(tone,vec3(.050,.042,.036),within(hit.z,4.22,6.02,blur)*smoothstep(.95-blur,.95+blur,hit.y));
 }
 // Smoked glass of the wardrobe and of the portal.
 if(n.z>.5)tone=vec3(.10,.09,.08);
 vec3 c=(rough<.2?bedLight(clamp(hit,vec3(-.81,.01,3.01),vec3(2.41,2.59,7.67)),n):hallLevel*vec3(.52,.48,.43)+vec3(.024,.017,.010))*tone;
 if(axis==2&&r.z>0.){
  float open=within(hit.x,-.96,2.38,blur)*within(hit.y,.06,2.53,blur);
  open*=1.-within(hit.x,.112,.172,blur)*min(1.,.03/blur+.3);open*=1.-within(hit.x,1.251,1.311,blur)*min(1.,.03/blur+.3);
  open*=1.-.94*within(hit.y,.955,1.045,blur);
  // The horizon: the sky above, hills and the town below.
  float e=r.y/max(r.z,.05);
  vec3 view=mix(vec3(.34,.37,.36),mix(vec3(1.9,2.,2.1),vec3(1.05,1.45,2.05),smoothstep(0.,.7,e)),smoothstep(-.03-rough,.05+rough,e));
  c=mix(vec3(.012)*hallLevel+.002,mix(vec3(.010,.013,.022),view,hallLevel),open);
 }
 else if(n.x>.5)c=mix(c,mix(vec3(.010,.013,.022),vec3(1.2,1.25,1.3),hallLevel),within(hit.z,3.64,4.36,blur)*within(hit.y,.05,2.24,blur));
 return c;
}
// Where a ray goes: the room is a box, its far wall is the window with frames and the desk in front. Near an edge of the box a rough surface sees both faces.
vec3 bedSeen(vec3 p,vec3 r,float rough){
 r+=1e-5;vec3 a=vec3(-.82,0.,3.0),b=vec3(2.419,2.6,7.68),q=clamp(p,a+.004,b-.004),t3=(mix(a,b,step(0.,r))-q)/r;
 int one=t3.x<t3.y?(t3.x<t3.z?0:2):(t3.y<t3.z?1:2);float t=min(min(t3.x,t3.y),t3.z);
 vec3 c=bedFace(q,r,one,t,rough);
 if(rough>.2){
  vec3 rest=t3;if(one==0)rest.x=1e3;else if(one==1)rest.y=1e3;else rest.z=1e3;
  int two=rest.x<rest.y?(rest.x<rest.z?0:2):(rest.y<rest.z?1:2);float u=min(min(rest.x,rest.y),rest.z),w=.5*(1.-smoothstep(0.,.05+rough*rough*t*3.,u-t));
  if(w>.004)c=mix(c,bedFace(q,r,two,u,rough),w);
 }
 return c;
}
float bedPart(vec3 p){return p.x>.19&&p.z>2.935||p.z>3.6?1.:smoothstep(3.02,3.5,p.z);}
vec3 hallLight(vec3 p,vec3 n){float w=bedPart(p);return w>=1.?bedLight(p,n):mix(hallOnly(p,n),bedLight(p,n),w);}
// The highlight of the two lines: the nearest point of each to where the surface looks.
void bedGlint(inout float sum,vec3 p,vec3 n,vec3 v,float a){
 vec3 r=reflect(-v,n);
 for(int k=0;k<2;k++){
  vec3 at=vec3(clamp(p.x+r.x*max(2.6-p.y,0.)/max(r.y,.08),-.021,1.619),2.602,k==0?3.89:6.83),way=at-p;float d=dot(way,way);way/=sqrt(d);
  float w=min(a+.03/sqrt(d),1.),w2=w*w,nl=max(dot(n,way),0.),nh=max(dot(n,normalize(way+v)),0.),b=nh*nh*(w2-1.)+1.;
  sum+=.45*nl*max(way.y,0.)/(d+.1)*pow(a/w,2.)*w2/(3.1416*b*b)/max(4.*mix(nl*max(dot(n,v),.05),1.,.2),.1);
 }
}
`
const swap=(text,from,to)=>{if(!text.includes(from))throw new Error('Свет спальни: в свете коридора нет строки '+from.slice(0,50));return text.replace(from,()=>to)}
// extra: {defines, uniforms, vertex: [[from, to]…], fragment: [[from, to]…]} — what the material adds to the shader.
let count=0
export function inBedroom(material,extra={}){
 inHall(material)
 const hall=material.onBeforeCompile
 material.onBeforeCompile=s=>{
  hall(s)
  let f=swap(s.fragmentShader,'vec3 hallLight(vec3 p,vec3 n){','vec3 hallOnly(vec3 p,vec3 n){')
  f=swap(f,'void hallGlint(',fragment+'void hallGlint(')
  // What the surface mirrors comes from the box of the room, not from a point beside it.
  f=swap(f,'radiance+=(hallLight(end,-r)*vec3(.55,.48,.40)+hallGlow(hallPos,n)*.3)*air*GAIN;','{vec3 away=normalize(mix(r,n,pow(material.roughness,3.)*.6));radiance+=bedSeen(hallPos,away,material.roughness)*bedAir*(hallPos.z<3.55&&hallPos.x>.215?.15:1.)*GAIN;}')
  f=swap(f,'vec3 face=n;','vec3 face=n;float bedAir=1.;vec3 bedOwn=vec3(0.);/*FACE*/')
  f=swap(f,'iblIrradiance+=PI*(hallLight(hallPos,face)*own+hallGlow(hallPos,n))*air*GAIN;','iblIrradiance+=PI*(hallLight(hallPos,face)*bedAir+bedOwn)*GAIN;')
  f=swap(f,'hallGlint(spots,hallPos,n,v,','bedGlint(spots,hallPos,n,v,')
  for(const [from,to] of extra.fragment??[])f=swap(f,from,to)
  s.fragmentShader=(extra.head??'')+f
  for(const [from,to] of extra.vertex??[])s.vertexShader=swap(s.vertexShader,from,to)
  s.vertexShader=(extra.vertexHead??'')+s.vertexShader
  Object.assign(s.uniforms,{closetOpen},extra.uniforms)
 }
 const key='bedroom '+(extra.key??(extra.head||extra.fragment?++count:0));material.customProgramCacheKey=()=>key
 return material
}
