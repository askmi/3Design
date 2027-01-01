// Light of the hallway until it is baked: the lamps, the daylight of the rooms beside it and the hidden strips, worked out for every point.
// It uses the colour table of the bathroom, so both rooms are seen through one camera.
import * as T from 'three'
import {rack} from './rack.js'
import {lit} from '../../light.js'
export const lamps=[[1.736,-.087],[1.736,1.166],[1.736,2.419],[.506,2.419]]
// lamp: 1 by day, 0 in the evening. sky: brightness of the view behind the windows.
// open: soft light of its own for the flat without a ceiling, zero inside the rooms.
export const open={value:0},level={value:1},sky={value:new T.Color(1,1,1)}
// How far the leaves of the wardrobe by the bedroom are open: its two strips burn with them.
export const closet={value:0}
const f=v=>v.toFixed(4)
const place={value:lamps.map(([x,z])=>new T.Vector2(x,z))}
const vertex='varying vec3 hallPos;\n',placed='#include <project_vertex>\n#ifdef USE_INSTANCING\nhallPos=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;\n#else\nhallPos=(modelMatrix*vec4(transformed,1.)).xyz;\n#endif'
// How bright the whole hallway is against the bathroom.
const fragment=`#define GAIN .28
varying vec3 hallPos;
uniform float hallLevel,hallOpen,closetOn;uniform vec2 hallLamp[${lamps.length}];
float inBox(vec3 p,vec3 a,vec3 b){return all(greaterThan(p,a))&&all(lessThan(p,b))?1.:0.;}
float edge(float d){return 1.-.30*exp(-max(d,0.)*8.);}
// How much of lamp k gets here: the corner of the bathroom stands between the entrance and the passage.
float seen(int k,vec3 p){
 if(k<2)return smoothstep(.9,1.1,p.x)*(k==1?1.:1.-smoothstep(2.6,3.4,p.z)*.5);
 return smoothstep(1.7,2.,p.z+max(p.x-1.,0.)*3.)*(1.-smoothstep(2.9,3.5,p.z)*step(-1.1,p.x)*.9);
}
// Light of an even thin line from a to b on a surface turned to n, exact, so there are no dots. down: the line shines downwards only.
float bar(vec3 p,vec3 n,vec3 a,vec3 b,bool down){
 vec3 u=normalize(b-a),w=a-p;float t0=dot(w,u),t1=dot(b-p,u);w-=t0*u;float q=dot(w,w)+1e-5,r0=t0*t0+q,r1=t1*t1+q,c=dot(n,w),e=dot(n,u);c=.5*(c+sqrt(c*c+.0006));
 if(!down)return max(c*(t1/sqrt(r1)-t0/sqrt(r0))/q+e*(1./sqrt(r0)-1./sqrt(r1)),0.);
 float s=sqrt(q);return max(w.y,0.)*max(c*((t1/r1-t0/r0)/(2.*q)+(atan(t1/s)-atan(t0/s))/(2.*q*s))+e*.5*(1./r0-1./r1),0.);
}
const vec3 slatsLow=vec3(2.3893,.8475,-.2112),slatsHigh=vec3(2.54,1.1125,.4672),shoesLow=vec3(2.3893,.0095,-.2112),shoesHigh=vec3(2.54,.3845,.4672);
// Things on the shelf of the niche: a soft shadow where they stand.
float under(vec3 p){vec2 a=(p.xz-vec2(2.451,.03))/vec2(.055,.112),b=(p.xz-vec2(2.455,.315))/.036;return p.y<.8612?(1.-.35*exp(-pow(dot(a,a),2.)*.7))*(1.-.6*exp(-dot(b,b)*.55)):1.;}
// The wine section of the wardrobe: two upright strips in its sides, right in front of the boards.
bool inCellar(vec3 p){return inBox(p,vec3(${f(rack.left-.008)},.01,1.60),vec3(${f(rack.right+.008)},${f(rack.ceiling+.004)},1.914))>0.;}
const float stripZ=${f((rack.strip[0]+rack.strip[1])/2)};
const vec3 cellarWarm=vec3(1.,.66,.31);
float cellarLevel(){return mix(2.4,.62,hallLevel);}
// The strip over a point above the plait: its height. Each glass shelf has one behind it, the last one is under the board of the power supplies.
float strip(vec3 p){return p.y<${f(rack.shelves[0])}-.001?${f(rack.shelves[0]-.0128)}:p.y<${f(rack.shelves[1])}-.001?${f(rack.shelves[1]-.0128)}:${f(rack.ceiling+.0045)};}
vec3 cellarGlow(vec3 p,vec3 n){
 // Front edges of the boards see the room, not the strips: light by day, dark against the lit cells in the evening.
 if(n.z>.95&&abs(p.z-${f(rack.near)})<.0006)return mix(cellarWarm*.10,vec3(.62,.58,.52),hallLevel);
 if(p.y>${f(rack.top+.008)}){
  float y=strip(p),far=max(y-p.y,0.),c=.050*bar(p,n,vec3(${f(rack.left)},y,${f(rack.rear)}),vec3(${f(rack.right)},y,${f(rack.rear)}),true);
  // Glass shelves let the light of the strips above through.
  if(p.y<${f(rack.shelves[1])}-.001)c+=.030*bar(p,n,vec3(${f(rack.left)},y+.285,${f(rack.rear)}),vec3(${f(rack.right)},y+.285,${f(rack.rear)}),true);
  return cellarWarm*(c+(.085+.10*exp(-far*7.))*(n.y<-.5?.8:1.))*cellarLevel();
 }
 // The deeper in a cell, the less of the strips is seen past the boards; the rest is light the walnut gives back.
 float deep=max(stripZ-p.z,0.),c=0.;
 for(int k=0;k<2;k++){float x=k==0?${f(rack.left)}:${f(rack.right)},d=abs(x-p.x);c+=bar(p,n,vec3(x,${f(rack.base)},stripZ),vec3(x,${f(rack.top)},stripZ),false)*d/sqrt(d*d+deep*deep+1e-4);}
 return cellarWarm*(.026*c*exp(-deep*5.)+mix(.085,.045,hallLevel)+.11*exp(-deep*9.))*cellarLevel();
}
// The wardrobe by the bedroom: a strip in the front edge of each side, the main light inside in the evening, soft by day.
// The box reaches out in front of the leaves, so the coats on the lowered lift are lit too.
vec3 closetGlow(vec3 p,vec3 n){
 const float l=1.3255,r=2.4015,z=2.955;
 float deep=max(p.z-z,0.),c=0.;
 for(int k=0;k<2;k++){float x=k==0?l:r,d=abs(x-p.x);c+=bar(p,n,vec3(x,.07,z),vec3(x,2.38,z),false)*(.35+.65*d/sqrt(d*d+deep*deep+1e-4));}
 // What the walls give back reaches the coats on the lowered lift.
 float front=.22*(1.-smoothstep(2.75,2.95,p.z))*(1.-.7*max(n.y,0.));
 return vec3(1.,.77,.456)*(.085*min(c,13.)*exp(-deep*1.1)+.13+front)*mix(1.,.25,hallLevel)*closetOn*smoothstep(1.85,2.35,p.z);
}
vec3 hallGlow(vec3 p,vec3 n){
 vec3 c=vec3(0.);
 if(closetOn>0.&&inBox(p,vec3(1.317,0.,1.85),vec3(2.41,2.409,3.52))>0.)return closetGlow(p,n);
 if(inCellar(p))return cellarGlow(p,n);
 // Behind the cover of the power supplies: what comes over from the strip below.
 if(inBox(p,vec3(-1.04,2.28,1.60),vec3(-.46,2.60,1.914))>0.)return cellarWarm*(.10+.10*max(n.z,0.))*(1.-.6*hallLevel);
 if(inBox(p,slatsLow,slatsHigh)>0.){
  float low=(1.1-p.y)/.24;
  c+=vec3(1.,.77,.456)*(.30*bar(p,n,vec3(2.408,1.1035,-.198),vec3(2.408,1.1035,.454),true)*under(p))+vec3(1.,.86,.68)*(.15-.06*low)*(n.y<-.5?.8:1.);
 }
 // The niche for shoes on the floor: the same strip, a little more light given back by the walnut.
 if(inBox(p,shoesLow,shoesHigh)>0.)c+=vec3(1.,.77,.456)*(.30*bar(p,n,vec3(2.408,.3755,-.198),vec3(2.408,.3755,.454),true))+vec3(1.,.86,.68)*(.17-.07*(.372-p.y)/.35)*(n.y<-.5?.8:1.);
 if(hallLevel<1.&&inBox(p,vec3(2.415,1.1875,-.6045),vec3(2.54,1.8125,-.2995))>0.){
  // The strip of the switchboard runs behind the frame of its door and burns in the evening only.
  const float l=-.5995,r=-.3045,d=1.1935,t=1.8065,x=2.4325;
  c+=(1.-hallLevel)*vec3(1.,.67,.29)*(.0075*(bar(p,n,vec3(x,d,l),vec3(x,t,l),false)+bar(p,n,vec3(x,d,r),vec3(x,t,r),false)+bar(p,n,vec3(x,d,l),vec3(x,d,r),false)+bar(p,n,vec3(x,t,l),vec3(x,t,r),false))+.055);
 }
 return c;
}
// How much of the hallway a point sees from between the slats, from the niche and from behind the frame of the switchboard.
float hollow(vec3 p,vec3 n){
 if(p.x<2.3893||p.z<-.2112||p.z>.4672)return 1.;
 float d=p.x-2.389;
 if(p.y>.8475&&p.y<1.1125)return mix(.85,.42,smoothstep(0.,.12,d))*(n.y<-.5?.6:1.)*under(p);
 if(p.y<.3845)return mix(.85,.45,smoothstep(0.,.12,d))*(n.y<-.5?.6:1.);
 if(d>.027)return .04;
 return abs(n.x)>.8?mix(1.,.10,smoothstep(.015,.0215,d)):.9*(1.-d/sqrt(d*d+.00017))+.04;
}
// The light of the bedroom, day comes from its window at z 7.7.
vec3 roomLight(vec3 p,vec3 n){
 return hallLevel*vec3(1.,.97,.93)*(.42+.30*max(n.z,0.)*smoothstep(8.,4.,p.z)+.35*max(n.z*.6+n.y*.4,0.)*smoothstep(3.,7.6,p.z))*edge(p.y)*edge(2.6-p.y)+vec3(.025,.0215,.0185);
}
// 1 where a doorway in the wall z 2.897 lets the floor run on.
float doorway(float x){return max(smoothstep(-.80,-.70,x)*smoothstep(.11,.01,x),smoothstep(-2.09,-1.99,x)*smoothstep(-1.12,-1.22,x));}
// One light for the whole flat: rooms change into each other over some length of the floor, never at a line.
// The steps that are left stand inside walls: x -3.608 and -1.09 behind z 2.95.
vec3 hallLight(vec3 p,vec3 n){
 vec3 day=vec3(1.,.97,.93),warm=vec3(1.03,.90,.82);
 float lying=smoothstep(.35,.65,abs(n.y)),shut=1.,behind=step(2.897,p.z);
 float open=behind*step(-3.608,p.x)*(1.-step(-1.09,p.x))*mix(smoothstep(2.93,3.05,p.z),smoothstep(2.897,3.35,p.z),lying);
 float asleep=behind*step(-1.09,p.x)*mix(smoothstep(2.93,3.0,p.z),smoothstep(2.897,3.9,p.z),lying*step(p.y,1.3));
 // Inside the wardrobes light comes through the front only.
 // The leaves open: what bulges out to their plane is still inside the wardrobe.
 if(inBox(p,vec3(1.325,0.,closetOn>0.?2.898:2.925),vec3(2.42,2.61,3.52))>0.){shut=.62*exp(-1.4*(p.z-2.925))*(.75+.25*max(-n.z,0.));asleep=0.;}
 else if(inBox(p,vec3(-1.05,0.,1.5),vec3(.745,2.61,1.915))>0.)shut=.62*exp(-1.6*(1.915-p.z))*(.75+.25*max(n.z,0.));
 if(asleep>=1.)return roomLight(p,n);
 vec3 air=hallLevel*day*(1.1+.5*n.y)+.02;
 if(open>=1.)return air;
 // Bounced light of the lamps: the walls and the floor give it back warm.
 vec3 all=hallLevel*warm*(.42-.10*n.y);
 for(int k=0;k<${lamps.length};k++){
  vec3 way=vec3(hallLamp[k].x,2.585,hallLamp[k].y)-p;float d=dot(way,way);way/=sqrt(d);
  all+=hallLevel*vec3(1.05,.89,.83)*seen(k,p)*max(dot(n,way),0.)*smoothstep(.10,.98,way.y)*mix(.72,.55,smoothstep(.3,.7,n.y))/(d+.35);
 }
 // Daylight of the kitchen comes along the passage, the balcony door lights the floor and the wall in front of it.
 // It fades along the way, so the floor has no line where the kitchen begins.
 float far=max(p.x+1.053,0.);
 all+=hallLevel*day*mix((.10+.38*max(-n.x,0.)+.10*max(n.y,0.))*exp(-far*.75)*smoothstep(1.2,2.1,p.z),.34+.30*max(-n.x,0.)+.12*n.y,smoothstep(-.1,-1.053,p.x)*(p.x<-1.053?1.:smoothstep(1.2,1.9,p.z)));
 vec3 way=vec3(-1.607,1.2,2.95)-p;float d=dot(way,way);way/=sqrt(d);
 all+=hallLevel*day*max(dot(n,way),0.)*max(way.z,0.)*.85/(d+.5);
 all+=(1.-hallLevel)*vec3(.030,.025,.021);
 // The niche lights the floor and the wall opposite a little, evening included.
 vec3 to=vec3(2.36,.95,.13)-p;float q=dot(to,to);all+=vec3(1.,.72,.40)*.022*max(dot(n,to/sqrt(q)),0.)/(q+.05);
 to=vec3(2.35,.30,.13)-p;q=dot(to,to);all+=vec3(1.,.72,.40)*.018*max(dot(n,to/sqrt(q)),0.)/(q+.06);
 vec3 up=vec3(2.36,1.5,-.45)-p;q=dot(up,up);all+=(1.-hallLevel)*vec3(1.,.60,.20)*.028*max(dot(n,up/sqrt(q)),0.)/(q+.05);
 // The strip behind the edge of the mirror: a warm band on the wall beside it, a little light opposite.
 vec2 band=vec2(2.408,1.478)-p.xz;q=dot(band,band);all+=vec3(1.,.70,.40)*.034*(max(dot(n.xz,band/sqrt(q)),0.)+.10*smoothstep(2.89,2.4,p.z)*step(1.478,p.z)*step(2.40,p.x))/(sqrt(q)+.03)*(p.z>1.94?smoothstep(-1.8,.6,p.x):step(1.05,p.x));
 // The wine section lights the passage through its glass door.
 if(p.z>1.941){for(int k=0;k<3;k++){vec3 to=vec3(-.75,.35+.75*float(k),1.92)-p;float q=dot(to,to);all+=cellarWarm*mix(.040,.012,hallLevel)*max(dot(n,to),0.)*max(-to.z,0.)/(q*q+.02);}}
 // Reflected rays look every way, so walls and floors change into each other smoothly.
 vec3 turned=smoothstep(.35,.65,abs(n));float pass=lying*step(p.y,1.3)*doorway(p.x);float corner=mix(edge(p.y)*edge(2.6-p.y),1.,turned.y);
 // The doorway of the bathroom has no wall to darken the floor.
 if(p.x>1.044){corner*=mix(mix(mix(1.,edge(p.x-1.075),smoothstep(1.94,1.5,p.z)),1.,lying)*edge(2.419-p.x),1.,turned.x);corner*=mix(edge(p.z+.687),1.,turned.z);}
 if(p.z>1.94)corner*=mix(mix(edge(2.897-p.z),1.,max(pass,smoothstep(-3.2,-3.6,p.x)))*(p.x<.75&&p.x>-1.053?mix(edge(p.z-1.94),1.,lying):1.),1.,turned.z);
 // Floor and ceiling darken towards the wardrobe block along its round corner.
 if(lying>0.&&p.z<3.3&&(p.z>-.69||p.x<-1.)){float gap=length(max(vec2(max(p.x-.7455,-.723-p.x),p.z-1.61),0.))-.33;corner*=mix(edge(gap),1.,1.-lying+lying*(p.y<.05&&p.x>.9?smoothstep(.06,.14,p.z)*smoothstep(.84,.76,p.z):0.));}
 vec3 here=mix(all*corner*shut,air,open);return asleep>0.?mix(here,roomLight(p,n),asleep):here;
}
void hallGlint(inout float sum,vec3 p,vec3 n,vec3 v,float a){
 for(int k=0;k<${lamps.length};k++){
  vec3 way=vec3(hallLamp[k].x,2.585,hallLamp[k].y)-p;float d=dot(way,way);way/=sqrt(d);
  float w=min(a+.018/sqrt(d),1.),w2=w*w,nl=max(dot(n,way),0.),nh=max(dot(n,normalize(way+v)),0.),b=nh*nh*(w2-1.)+1.,f=pow(a/w,2.);
  sum+=seen(k,p)*nl*smoothstep(.22,.92,way.y)/(d+.1)*f*w2/(3.1416*b*b)/max(4.*mix(nl*max(dot(n,v),.05),1.,.2),.1);
 }
}
`
const received=`
{
 vec3 n=transformNormalByInverseViewMatrix(geometryNormal,viewMatrix),v=transformDirectionByInverseViewMatrix(geometryViewDir,viewMatrix),r=reflect(-v,n);
 float air=hollow(hallPos,n);vec3 own=vec3(1.);
#ifdef HALL_BOARD
 // Its white is neutral, the devices shade the rail and each other: the picture holds how high the board stands around a point.
 {vec2 at=(vec2(hallPos.z,hallPos.y)-vec2(-.452,1.5))/vec2(.303,.623)+.5;float high=2.419-hallPos.x+.11,near=texture2D(boardShade,at+vec2(0.,.004)).r,wide=texture2D(boardShade,at+vec2(0.,.010)).g;
 air*=1.-.75*clamp((near*.13-high)/.022,0.,1.);air*=1.-.50*clamp((wide*.13-high)/.05,0.,1.);own=vec3(1.12,1.20,1.30);
 // The devices stand in front, the back of the box lies in their shade.
 air*=mix(.50,1.,smoothstep(.012,.062,high));}
 // The own glow of zinc and steel stands for the reflected day, in the evening it is weak and warm.
 if(metalnessFactor>.1)totalEmissiveRadiance*=mix(vec3(.45,.33,.19),vec3(1.),hallLevel);
#endif
 vec3 face=n;
#ifdef HALL_POCKET
 // Inside a milled grip light is spread evenly, its shadows are in the colour of the points.
 face=normalize(n+vec3(0.,0.,sign(n.z)*3.*smoothstep(1.,.85,vColor.r)));
#endif
 iblIrradiance+=PI*(hallLight(hallPos,face)*own+hallGlow(hallPos,n))*air*GAIN;
 if(hallOpen>0.)iblIrradiance+=PI*hallOpen*mix(vec3(1.,.80,.60),vec3(1.),hallLevel)*(.8+.2*n.y-.06*n.x)*GAIN;
 // What a surface reflects: the light of the place the ray goes to, on walls of the colour of Loom.
 vec3 end=hallPos+r*.6;end.z=min(end.z,max(2.92,hallPos.z));if(hallPos.z>1.94)end.z=max(end.z,1.945);
 if(inBox(hallPos,vec3(-1.04,0.,1.59),vec3(-.46,2.61,1.915))>0.)end=clamp(end,vec3(-1.02,0.,1.61),vec3(-.48,2.59,1.91));
 // Inside the wardrobe by the bedroom a reflected ray stops at its walls, or round things take the light behind them in patches.
 if(inBox(hallPos,vec3(1.317,0.,2.898),vec3(2.42,2.61,3.52))>0.)end=clamp(end,vec3(1.33,.01,2.93),vec3(2.41,2.59,3.51));
 radiance+=(hallLight(end,-r)*vec3(.55,.48,.40)+hallGlow(hallPos,n)*.3)*air*GAIN;
#ifndef HALL_CELLAR
 // The floor mirrors the lit section softly.
 if(hallPos.y<.001&&hallPos.z>1.941&&r.z<-.01){
  float t=(1.92-hallPos.z)/r.z;vec3 h=hallPos+r*t;float soft=.03+.16*t;
  radiance+=cellarWarm*mix(.62,.16,hallLevel)*smoothstep(-1.03-soft,-1.03+soft,h.x)*smoothstep(-.47+soft,-.47-soft,h.x)*smoothstep(2.3+soft,2.3-soft,h.y)*smoothstep(-soft,soft,h.y)*GAIN;
 }
#else
 // Smooth things show the strip over them as a bright line, and the hallway in front.
 if(inCellar(hallPos)){
  float rough=.0025+material.roughness*.05;
  if(hallPos.y>${f(rack.top+.008)}){if(r.y>.01){float t=(strip(hallPos)-hallPos.y)/r.y;vec3 h=hallPos+r*t;float w=.004+rough*(.5+t*4.),d=(h.z-${f(rack.rear)})/w;
   radiance+=cellarWarm*cellarLevel()*min(.030/w,4.)*exp(-d*d)*smoothstep(${f(rack.left-.01)},${f(rack.left+.01)},h.x)*smoothstep(${f(rack.right+.01)},${f(rack.right-.01)},h.x)*GAIN*4.;}}
  else if(abs(r.x)>.01){float t=((r.x>0.?${f(rack.right)}:${f(rack.left)})-hallPos.x)/r.x;vec3 h=hallPos+r*t;float w=.004+rough*(.5+t*4.),d=(h.z-stripZ)/w;
   radiance+=cellarWarm*cellarLevel()*min(.030/w,4.)*exp(-d*d)*smoothstep(${f(rack.base)},${f(rack.base+.05)},h.y)*smoothstep(${f(rack.top)},${f(rack.top-.05)},h.y)*GAIN*4.;}
  if(r.z>.01){vec3 h=hallPos+r*(1.93-hallPos.z)/r.z;radiance+=hallLevel*vec3(.34,.35,.36)*smoothstep(-1.03,-.98,h.x)*smoothstep(-.47,-.52,h.x)*(.25+.5*smoothstep(.3,2.2,h.y))*GAIN;}
 }
#endif
 float spots=0.;hallGlint(spots,hallPos,n,v,max(material.roughness*material.roughness,.02));
 reflectedLight.directSpecular+=air*material.specularColorBlended*spots*hallLevel*2.4*GAIN;
#ifdef HALL_POCKET
 // A milled grip reflects as little as it is lit, its light is in the colour of the points.
 radiance*=vColor.r;reflectedLight.directSpecular*=vColor.r;
#endif
#ifdef HALL_GLASS
 // The picture behind is darkened by blending, so only a trace of the room is added on top of it: black stays black.
 radiance*=.10;reflectedLight.directSpecular*=.5;
#endif
#ifdef HALL_BLACK
 const vec3 cool=vec3(.84,.96,1.07);iblIrradiance*=cool;radiance*=cool*.8;reflectedLight.directSpecular*=cool*.75;
 // On the balcony black things face the open air, not the light walls of a room.
 if(hallPos.z>3.02&&hallPos.x<-1.0&&hallPos.x>-3.7){radiance*=.30;iblIrradiance*=.6;}
#endif
}`
function dress(s){
 Object.assign(s.uniforms,{hallLevel:level,hallOpen:open,hallLamp:place,closetOn:closet})
 if(s.fragmentShader.includes('#include <lights_fragment_maps>')){
  s.vertexShader=vertex+s.vertexShader.replace('#include <project_vertex>',placed)
  s.fragmentShader=fragment+s.fragmentShader.replace('#include <lights_fragment_maps>',received)
 }
 lit(s)
}
// tint: how much lighter and warmer the photo of the finish is shown here.
// black: the warm light must not turn a black finish brown.
export const inHall=(material,tint,black)=>{
 material.onBeforeCompile=tint?s=>{dress(s);s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>\ndiffuseColor.rgb*=vec3(${tint.map(v=>v.toFixed(3))});`)}:dress
 if(black){material.onBeforeCompile=s=>{dress(s);s.fragmentShader='#define HALL_BLACK\n'+s.fragmentShader};material.customProgramCacheKey=()=>'hall black'}
 if(tint)material.customProgramCacheKey=()=>'hall'+tint
 return material
}
// Smoked glass: its colour is black, blending takes its share of what is behind.
export const asGlass=material=>{
 material.onBeforeCompile=s=>{dress(s);s.fragmentShader='#define HALL_GLASS\n'+s.fragmentShader};material.customProgramCacheKey=()=>'hall glass';return material
}
// Things of the wine section. clear: thin colourless glass, dense at its edges; bottle: thick at the edges; door: smoked, nearly without a tone.
const thick=`float facing=abs(dot(normalize(normal),normalize(vViewPosition)));`
const kinds={
 clear:`{${thick}float rim=pow(1.-facing,3.6),shine=dot(min(reflectedLight.directSpecular+reflectedLight.indirectSpecular*.35,vec3(.10)),vec3(.33));diffuseColor.a=.015+.20*rim;outgoingLight=vec3(.97,1.,1.02)*(shine+pow(1.-facing,5.)*mix(.10,.30,hallLevel));}`,
 bottle:`{${thick}outgoingLight-=reflectedLight.indirectSpecular*mix(.92,.85,hallLevel)*smoothstep(.0,.5,facing);diffuseColor.a=mix(diffuseColor.a,1.,pow(1.-facing,1.6));outgoingLight+=diffuseColor.rgb*pow(1.-facing,.8)*cellarGlow(hallPos,vec3(0.,0.,1.))*GAIN*.8;}`,
 shelf:`{${thick}diffuseColor.a=mix(diffuseColor.a,.55,pow(1.-facing,4.));}`,
 door:`{${thick}float graze=pow(1.-facing,4.);diffuseColor.a=mix(diffuseColor.a,.92,graze);outgoingLight=min(outgoingLight*(.10+.9*graze),vec3(.10+.22*graze)*(.15+.85*hallLevel));}`
}
export const inCellar=(material,kind)=>{
 const change=kinds[kind];material.onBeforeCompile=s=>{dress(s);s.fragmentShader='#define HALL_CELLAR\n'+(change?s.fragmentShader.replace('#include <opaque_fragment>',change+'\n#include <opaque_fragment>'):s.fragmentShader)}
 material.customProgramCacheKey=()=>'hall cellar '+(change?kind:'');return material
}
// The switchboard: shade is the picture of its heights. Prints are read a little sharper than the screen asks for.
export const onBoard=(material,shade)=>{
 material.onBeforeCompile=s=>{dress(s);s.uniforms.boardShade={value:shade};s.fragmentShader='#define HALL_BOARD\nuniform sampler2D boardShade;\n'+s.fragmentShader.replace('#include <map_fragment>','#ifdef USE_MAP\n diffuseColor*=texture2D(map,vMapUv,-.8);\n#endif')}
 material.customProgramCacheKey=()=>'hall board';return material
}
