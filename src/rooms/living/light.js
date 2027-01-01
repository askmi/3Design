// Light of the kitchen and living room until it is baked, worked out for every point: the glass wall, the short window beside it and the balcony door
// as bright rectangles, the rectangle of the track on the ceiling, hidden strips and the light the room gives back. It stands on the light of the hallway.
import * as T from 'three'
import {inHall} from '../hallway/light.js'
// The track on the ceiling, 2000 × 2700 mm: the owner moved it from the walls, sheet 6 had 2000 × 3000.
export const track={x:[-4.303,-2.303],z:[-.49,2.21]}
// The kitchen: planes of the fronts, the niche and its strip. The shelf unit and the stone wall with their strips.
export const kitchen={wall:-1.053,face:-1.653,upper:-1.403,niche:[-.80,1.313],top:1,strip:[-1.095,1.5165]}
// high: where the shelves end, over them stands the black block with the air conditioner.
export const shelving={x:[-5.01,-3.773],z:[-1.704,-1.40],mid:-4.3915,high:2.217}
// The strips round the windows. cove: the middle of the slot in the ceiling, along the glass wall from z[0] to z[1] and on along the short window to end.
// frame: the planes the thin profiles sit on, their foot over the floor, the upright ones at the ends of the glass.
export const cove={x:-4.95,z:[-1.385,3.20],end:-3.655,wide:.032}
export const frame={x:-5.01,z:3.27,foot:.024,start:-1.377,end:-3.635}
export const stone={x:[-3.597,-2.032],face:2.737,niche:[.43,.70],back:2.880}
const f=v=>v.toFixed(4),k=kitchen,s=shelving,t=stone,o=cove,w=frame
const fragment=`
const vec3 warmStrip=vec3(1.,.70,.40),nicheStrip=vec3(1.,.81,.60);
vec3 side(vec3 a,vec3 b){float c=clamp(dot(a,b),-.9999,.9999);return cross(a,b)*acos(c)/sqrt(1.-c*c);}
float seesRect(vec3 p,vec3 n,vec3 a,vec3 u,vec3 w){
 vec3 q0=normalize(a-p),q1=normalize(a+u-p),q2=normalize(a+u+w-p),q3=normalize(a+w-p),f=(side(q0,q1)+side(q1,q2)+side(q2,q3)+side(q3,q0))*.15915494;
 float l=length(f);return max((l*l+dot(f,n))/(l+1.),0.);
}
float dim(float d,float far){return 1.-.30*exp(-max(d,0.)*far)-.20*exp(-max(d,0.)*far*5.);}
float within(float v,float a,float b,float soft){return smoothstep(a-soft,a+soft,v)*smoothstep(b+soft,b-soft,v);}
bool inNiche(vec3 p){return p.x>${f(k.face-.021)}&&p.z>${f(k.niche[0]-.001)}&&p.z<${f(k.niche[1]+.001)}&&p.y>.975&&p.y<2.2505;}
bool inShelves(vec3 p){return p.z<-1.3985&&p.x<${f(s.x[1]+.001)}&&p.y<${f(s.high+.001)};}
bool inStoneNiche(vec3 p){return p.z>${f(t.face+.002)}&&p.x>${f(t.x[0]+.064)}&&p.x<${f(t.x[1]-.064)}&&p.y>${f(t.niche[0]-.001)}&&p.y<${f(t.niche[1]+.001)};}
// The strips round the windows burn in the evening only. On the ceiling and on the floor beside them their light lies as a soft band.
float gap(vec2 p,vec2 a,vec2 b){vec2 u=b-a;return length(p-a-u*clamp(dot(p-a,u)/dot(u,u),0.,1.));}
float livRound(vec3 p,vec3 n){
 float c=0.;
 if(n.y<-.5&&p.y>2.585){
  float d=min(gap(p.xz,vec2(${f(o.x)},${f(o.z[0])}),vec2(${f(o.x)},${f(o.z[1])})),gap(p.xz,vec2(${f(o.x)},${f(o.z[1])}),vec2(${f(o.end)},${f(o.z[1])})));
  return .66*exp(-d*10.)+.34*exp(-d*2.1);
 }
 // Far from both windows the strips give nothing that is seen.
 float close=max(1.-smoothstep(-2.9,-2.0,p.x),smoothstep(1.3,2.3,p.z));if(close<=0.)return 0.;
 c+=.080*(bar(p,n,vec3(${f(o.x)},2.598,${f(o.z[0])}),vec3(${f(o.x)},2.598,${f(o.z[1])}),true)+bar(p,n,vec3(${f(o.x)},2.598,${f(o.z[1])}),vec3(${f(o.end)},2.598,${f(o.z[1])}),true));
 if(n.y>.5&&p.y<.02){
  float d=min(gap(p.xz,vec2(${f(w.x)},${f(w.start)}),vec2(${f(w.x)},${f(w.z)})),gap(p.xz,vec2(${f(w.x)},${f(w.z)}),vec2(${f(w.end)},${f(w.z)})));
  c+=.36*exp(-d*8.)+.13*exp(-d*2.2);
 }else c+=.022*(bar(p,n,vec3(${f(w.x)},${f(w.foot)},${f(w.start)}),vec3(${f(w.x)},${f(w.foot)},${f(w.z)}),false)+bar(p,n,vec3(${f(w.x)},${f(w.foot)},${f(w.z)}),vec3(${f(w.end)},${f(w.foot)},${f(w.z)}),false));
 c+=.016*(bar(p,n,vec3(${f(w.x+.004)},.06,${f(w.start)}),vec3(${f(w.x+.004)},2.53,${f(w.start)}),false)+bar(p,n,vec3(${f(w.x+.006)},.06,${f(w.z-.006)}),vec3(${f(w.x+.006)},2.53,${f(w.z-.006)}),false)+bar(p,n,vec3(${f(w.end)},.06,${f(w.z-.004)}),vec3(${f(w.end)},2.53,${f(w.z-.004)}),false));
 return min(c,1.3)*close;
}
// Hidden strips burn day and evening: a warm accent by day, the whole light of the room in the evening.
vec3 livStrips(vec3 p,vec3 n){
 float c=0.,k=0.;
 if(inShelves(p)){
  // Upright strips in the back corners of both sections, one more under the top. The glass boards let the light through.
  float left=step(p.x,${f(s.mid)}),a=mix(${f(s.mid+.016)},${f(s.x[0]+.016)},left),b=mix(${f(s.x[1]-.030)},${f(s.mid-.016)},left);
  c=.115*(bar(p,n,vec3(a,.10,-1.688),vec3(a,${f(s.high-.04)},-1.688),false)+bar(p,n,vec3(b,.10,-1.688),vec3(b,${f(s.high-.04)},-1.688),false))+.06*bar(p,n,vec3(a,${f(s.high-.037)},-1.66),vec3(b,${f(s.high-.037)},-1.66),true)+.055;
  return mix(vec3(1.,.66,.30),warmStrip,hallLevel)*min(c,1.9)*(2.75-1.95*hallLevel);
 }
 if(inStoneNiche(p))return warmStrip*(.165*bar(p,n,vec3(${f(t.x[0]+.075)},${f(t.niche[1]-.004)},${f(t.face+.040)}),vec3(${f(t.x[1]-.075)},${f(t.niche[1]-.004)},${f(t.face+.040)}),true)+.018)*(.16+1.45*exp(-(${f(t.niche[1])}-p.y)*13.))*(1.15+.25*hallLevel);
 // Under the wall cabinets, right by the splashback. Below the edge of the worktop and past the sides of the niche nothing gets.
 if(p.y<${f(k.strip[1]+.004)}&&p.x>-3.6){
  float out1=max(${f(k.face)}-p.x,0.),cut=p.x>${f(k.face)}?within(p.z,${f(k.niche[0]-.002)},${f(k.niche[1]+.002)},.002):smoothstep(.0,.35,p.y+.25-out1*.12)*within(p.z,-.95-out1*.4,1.5+out1*.4,.12+out1*.5);
  k+=.150*cut*(p.x>${f(k.face)}&&p.y<.985?0.:1.)*bar(p,n,vec3(${f(k.strip[0])},${f(k.strip[1])},${f(k.niche[0]+.016)}),vec3(${f(k.strip[0])},${f(k.strip[1])},${f(k.niche[1]-.016)}),true);
 }
 // What the stone of the niche gives back: to the wall cabinets from below, to the sides and the soffit.
 if(inNiche(p)){float up=max(p.y-1.0,0.);k+=.060*exp(-abs(p.y-1.30)*1.7)*(.75+.5*max(n.x,0.)+.25*abs(n.z))*(p.y>1.519?(n.y<-.5?1.3:mix(1.55,.42,hallLevel)*exp(-(p.y-1.52)*1.9)):1.);}
 // Over the stone wall: the strip grazes the broken ribs from the ceiling down.
 if(p.z>1.2&&p.y>.72&&p.x<-1.4)c+=.105*smoothstep(1.2,2.5,p.z)*bar(p,n,vec3(${f(t.x[0]+.01)},2.590,${f(t.face-.020)}),vec3(${f(t.x[1]-.01)},2.590,${f(t.face-.020)}),n.y>-.5);
 // On the stone itself it slides down for half a metre and picks out every broken edge that looks up.
 if(p.z>${f(t.face-.03)}&&p.y>.72&&p.x>${f(t.x[0]-.002)}&&p.x<${f(t.x[1]+.002)}){float d=max(2.59-p.y,0.);c+=(7.*exp(-d*8.)+2.9*exp(-d*3.1))*(.20+1.25*max(n.y,0.)+.20*abs(n.x));}
 // On the floor in front of the niche of the stone wall.
 {vec3 to=vec3(clamp(p.x,${f(t.x[0]+.1)},${f(t.x[1]-.1)}),.56,${f(t.face)})-p;float q=dot(to,to);if(p.z<${f(t.face)})c+=.020*max(dot(n,to)/sqrt(q),0.)*max(to.z,0.)/sqrt(q)/(q+.12);}
 // The lit shelves shine over the sofa, the air conditioner over them gets little.
 {vec3 to=vec3(clamp(p.x,-4.95,-3.85),clamp(p.y,.8,2.05),-1.42)-p;float q=dot(to,to);c+=.085*(1.+2.4*(1.-hallLevel))*(p.y>${f(s.high-.002)}&&p.z<-1.2?.16:1.)*max(dot(n,to)/sqrt(q)*.8+.2,0.)*max(-to.z,0.)/sqrt(q)/(q+.35);}
 // The niche of the kitchen lights the room in front of it.
 if(p.x<${f(k.face)}){vec3 to=vec3(-1.45,1.25,clamp(p.z,-.6,1.15))-p;float q=dot(to,to);k+=.050*max(dot(n,to)/sqrt(q)*.8+.2,0.)*max(to.x,0.)/sqrt(q)/(q+.40);}
 float soft=(.0125+.010*exp(-length((p-vec3(-1.6,1.2,.3))*vec3(1.,1.,.6))*.8)+.012*exp(-length((p-vec3(-4.3,1.4,-1.3))*vec3(.8,.8,1.))*.9)+.009*exp(-length((p-vec3(-2.8,1.6,2.7))*vec3(.7,.7,1.))*.9))*(1.+.2*n.y)*(1.-.45*hallLevel);
 if(hallLevel<1.)c+=(1.-hallLevel)*livRound(p,n);
 return (warmStrip*c+nicheStrip*k)*(1.12-.42*hallLevel)+vec3(1.,.74,.49)*soft;
}
vec3 livTrack(vec3 p,vec3 n){
 const float y=2.594,a=${f(track.x[0])},b=${f(track.x[1])},c=${f(track.z[0])},d=${f(track.z[1])};
 return vec3(1.05,.96,.86)*.070*(bar(p,n,vec3(a,y,c),vec3(b,y,c),true)+bar(p,n,vec3(a,y,d),vec3(b,y,d),true)+bar(p,n,vec3(a,y,c),vec3(a,y,d),true)+bar(p,n,vec3(b,y,c),vec3(b,y,d),true));
}
vec3 livDay(vec3 p,vec3 n){
 vec3 sky=vec3(1.0,.985,.965);
 return sky*(1.55*seesRect(p,n,vec3(-5.0,.06,-1.40),vec3(0.,2.47,0.),vec3(0.,0.,4.66))+1.45*seesRect(p,n,vec3(-5.0,.06,3.262),vec3(0.,2.47,0.),vec3(1.38,0.,0.))+1.10*seesRect(p,n,vec3(-1.98,.12,2.94),vec3(0.,2.1,0.),vec3(.75,0.,0.)));
}
// Big things that stand in the way of the light: the niche of the kitchen, the sofa along its wall.
float livShade(vec3 p,vec3 n){
 float a=1.;
 if(inNiche(p)){
  float d=clamp((p.x+1.653)/.6,0.,1.);
  if(p.y<1.5195)a*=mix(1.,.58,d)*(1.-.42*exp(-(1.52-p.y)*7.)*step(-1.41,p.x));else if(p.x>-1.66&&n.x<-.5)a*=1.-.42*exp(-(2.25-p.y)*8.);
  a*=1.-(n.z>.5?0.:.30)*exp(-(p.z-(${f(k.niche[0]+.012)}))*9.)-(n.z<-.5?0.:.30)*exp(-(${f(k.niche[1]-.012)}-p.z)*9.);
  if(n.y<-.5)a*=.62;
 }
 // The sofa darkens the wall softly around its back and its seat.
 if(p.z<-1.36&&n.z>.5&&p.x<-1.7)a*=1.-.40*exp(-7.*min(length(max(vec2(p.x+2.70,p.y-.72),0.)),length(max(vec2(p.x+2.30,p.y-.43),0.))));
 return a;
}
vec3 livLight(vec3 p,vec3 n){
 vec3 strips=livStrips(p,n);
#ifdef LIV_INSIDE
 // Inside a cabinet light comes through the open front only.
 {bool up=p.y>1.5195&&p.y<2.2505&&p.z>${f(k.niche[0])}&&p.z<${f(k.niche[1])};float d=p.x-(up?${f(k.upper)}:${f(k.face)});
 if(d>0.)return hallLevel*vec3(1.,.95,.88)*(.62+.14*max(-n.x,0.)+.10*n.y)*exp(-1.7*d)+warmStrip*.045*smoothstep(.02,.09,d)*(1.-.6*hallLevel)*exp(-1.4*d);}
#endif
 if(inShelves(p))return hallLevel*vec3(1.,.96,.90)*(.16+.30*max(n.z,0.)+.10*max(n.y,0.))+(1.-hallLevel)*vec3(.030,.025,.020)*(1.+max(n.z,0.))+strips*(p.z>-1.68?.42+.75*smoothstep(-.75,.95,n.y+.35*n.z):1.);
 if(inStoneNiche(p))return hallLevel*vec3(1.,.96,.90)*(.05+.05*max(-n.z,0.)+.07*n.y)+strips;
 vec3 day=livDay(p,n)+livTrack(p,n)+vec3(1.,.945,.885)*(.215+.17*exp(-max(p.x+5.,0.)*.42))*(1.-.10*n.y-.10*n.x);
 vec3 turned=smoothstep(.35,.65,abs(n));
 float corner=mix(dim(p.y,8.)*dim(2.6-p.y,8.),1.,turned.y);
 // Distances to the footprints of the kitchen, the stone wall and the pier: the floor and the ceiling darken towards them without a step, under the toe kick too.
 if((p.x<${f(k.face+.001)}||abs(n.y)>.5)&&!inNiche(p)){
  float wood=length(max(vec2(${f(k.face)}-p.x,p.z-1.943),0.)),rock=min(length(max(vec2(max(${f(t.x[0])}-p.x,p.x-(${f(t.x[1])})),${f(t.face)}-p.z),0.)),length(max(vec2(-3.6-p.x,2.897-p.z),0.)));
  corner*=mix(dim(wood,8.),1.,turned.x)*mix(dim(p.z+1.40,8.)*dim(rock,8.),1.,turned.z);
 }
 float shade=livShade(p,n);
 return hallLevel*day*corner*shade+strips*mix(1.,corner,.6)+(1.-hallLevel)*(vec3(.047,.036,.026)+vec3(.075,.062,.050)*step(${f(k.face-.05)},p.x)*max(-n.x,0.))*corner*shade;
}
// What a ray meets on one face of the box of the room: the glass wall, the kitchen opposite it, the stone wall, the sofa wall.
vec3 livFace(vec3 q,vec3 r,int axis,float t,float rough){
 vec3 hit=q+r*t,n=axis==0?vec3(-sign(r.x),0.,0.):axis==1?vec3(0.,-sign(r.y),0.):vec3(0.,0.,-sign(r.z)),tone=n.y>.5?vec3(.42,.36,.30):n.y<-.5?vec3(.80,.77,.73):vec3(.66,.62,.56);
 float blur=.004+rough*rough*t*1.1,lamp=0.;
 if(n.x<-.5){tone=mix(vec3(.62,.57,.50),vec3(.085,.062,.048),within(hit.z,-1.4,1.94,blur+.01));float niche=within(hit.z,${f(k.niche[0])},${f(k.niche[1])},blur)*within(hit.y,1.,2.25,blur);tone=mix(tone,vec3(.21,.175,.145),niche);lamp=niche*within(hit.y,1.0,1.52,blur+.03)*.24*exp(-max(1.52-hit.y,0.)*3.5);}
 if(n.z<-.5){float s=within(hit.x,${f(t.x[0])},${f(t.x[1])},blur);tone=mix(tone,vec3(.10,.092,.084),s);tone=mix(tone,vec3(.012),within(hit.x,-3.46,-2.17,blur)*within(hit.y,1.18,1.92,blur));lamp=s*(within(hit.y,${f(t.niche[0])},${f(t.niche[1])},blur)*.55+exp(-max(2.6-hit.y,0.)*6.)*.22);}
 if(n.z>.5)lamp=within(hit.x,-4.98,-3.79,blur)*within(hit.y,.75,${f(s.high)},blur)*.42;
 vec3 c=(rough<.2?livLight(clamp(hit,vec3(-4.95,.01,-1.39),vec3(-1.66,2.59,2.72)),n):hallLevel*vec3(.54,.51,.47)+(1.-hallLevel)*vec3(.040,.032,.024)+vec3(.012,.009,.006))*tone+warmStrip*lamp*(1.1-.5*hallLevel);
 float glass=0.;vec3 way=r;
 if(n.x>.5){glass=within(hit.y,.06,2.53,blur)*within(hit.z,-1.39,3.25,blur);for(int i=1;i<4;i++)glass*=1.-within(hit.z,-1.4+4.697*float(i)*.25-.03,-1.4+4.697*float(i)*.25+.03,blur)*min(1.,.03/blur+.3);way=vec3(r.z,r.y,-r.x);}
 if(n.z<-.5)glass=max(within(hit.x,-4.98,-3.63,blur)*within(hit.y,.06,2.53,blur),within(hit.x,-1.93,-1.28,blur)*within(hit.y,.12,2.2,blur));
 if(glass>0.){float e=way.y/max(way.z,.05);vec3 view=mix(vec3(.34,.37,.36),mix(vec3(1.9,2.,2.1),vec3(1.05,1.45,2.05),smoothstep(0.,.7,e)),smoothstep(-.03-rough,.05+rough,e));c=mix(c,mix(vec3(.010,.013,.022),view,hallLevel),glass);}
 // The strips round the windows, seen by smooth things: in the ceiling, at the ends of the glass and along its foot.
 if(hallLevel<1.){
  float wide=.012+blur,on=0.;
  if(n.y<-.5)on=max(exp(-pow((hit.x-(${f(o.x)}))/wide,2.))*within(hit.z,${f(o.z[0])},${f(o.z[1])},wide),exp(-pow((hit.z-${f(o.z[1])})/wide,2.))*within(hit.x,${f(o.x)},${f(o.end)},wide));
  else if(n.x>.5)on=max(max(exp(-pow((hit.z-(${f(w.start)}))/wide,2.)),exp(-pow((hit.z-${f(w.z)})/wide,2.)))*within(hit.y,.06,2.53,blur),exp(-pow((hit.y-${f(w.foot)})/wide,2.))*within(hit.z,${f(w.start)},${f(w.z)},blur));
  else if(n.z<-.5&&hit.x<${f(w.end+.05)})on=max(exp(-pow((hit.x-(${f(w.end)}))/wide,2.))*within(hit.y,.06,2.53,blur),exp(-pow((hit.y-${f(w.foot)})/wide,2.)));
  c+=(1.-hallLevel)*vec3(1.,.77,.47)*on*min(.022/wide,1.4);
 }
 // The lit sections of the track, seen by smooth things.
 if(n.y<-.5){float w=.012+blur,a=min(abs(hit.x-(${f(track.x[0])})),abs(hit.x-(${f(track.x[1])}))),b=min(abs(hit.z-(${f(track.z[0])})),abs(hit.z-(${f(track.z[1])})));float on=max(exp(-a*a/(w*w))*within(hit.z,${f(track.z[0])},${f(track.z[1])},w),exp(-b*b/(w*w))*within(hit.x,${f(track.x[0])},${f(track.x[1])},w));c+=hallLevel*vec3(1.,.95,.86)*on*min(.05/w,3.);}
 return c;
}
vec3 livSeen(vec3 p,vec3 r,float rough){
 r+=1e-5;vec3 a=vec3(-5.0,0.,-1.40),b=vec3(p.x>-1.68?-1.06:-1.655,2.6,p.z>2.70?2.90:2.735),q=clamp(p,a+.004,b-.004),t3=(mix(a,b,step(0.,r))-q)/r;
 int one=t3.x<t3.y?(t3.x<t3.z?0:2):(t3.y<t3.z?1:2);float t=min(min(t3.x,t3.y),t3.z);
 vec3 c=livFace(q,r,one,t,rough);
 if(rough>.2){
  vec3 rest=t3;if(one==0)rest.x=1e3;else if(one==1)rest.y=1e3;else rest.z=1e3;
  int two=rest.x<rest.y?(rest.x<rest.z?0:2):(rest.y<rest.z?1:2);float u=min(min(rest.x,rest.y),rest.z),w=.5*(1.-smoothstep(0.,.05+rough*rough*t*3.,u-t));
  if(w>.004)c=mix(c,livFace(q,r,two,u,rough),w);
 }
 return c;
}
// The shell runs on from the hallway: its light changes into the light of this room along the first metre.
vec3 hallLight(vec3 p,vec3 n){
#ifdef LIV_SHELL
 float w=smoothstep(-1.053,-2.1,p.x);if(w<=0.)return hallOnly(p,n);return mix(hallOnly(p,n),livLight(p,n),w);
#else
 return livLight(p,n);
#endif
}
void livGlint(inout float sum,vec3 p,vec3 n,vec3 v,float a){
 vec3 r=reflect(-v,n);float far=max(2.594-p.y,0.)/max(r.y,.08);
 for(int k=0;k<4;k++){
  vec3 at=k<2?vec3(clamp(p.x+r.x*far,${f(track.x[0])},${f(track.x[1])}),2.594,k==0?${f(track.z[0])}:${f(track.z[1])}):vec3(k==2?${f(track.x[0])}:${f(track.x[1])},2.594,clamp(p.z+r.z*far,${f(track.z[0])},${f(track.z[1])})),way=at-p;float d=dot(way,way);way/=sqrt(d);
  float w=min(a+.03/sqrt(d),1.),w2=w*w,nl=max(dot(n,way),0.),nh=max(dot(n,normalize(way+v)),0.),b=nh*nh*(w2-1.)+1.;
  sum+=.32*nl*max(way.y,0.)/(d+.1)*pow(a/w,2.)*w2/(3.1416*b*b)/max(4.*mix(nl*max(dot(n,v),.05),1.,.2),.1);
 }
}
`
const swap=(text,from,to)=>{if(!text.includes(from))throw new Error('Свет гостиной: в свете коридора нет строки '+from.slice(0,50));return text.replace(from,()=>to)}
// extra: {key, head, uniforms, vertexHead, vertex, fragment} as in the bedroom. shell: a surface that runs on from the hallway, inside: inside a cabinet.
let count=0
export function inLiving(material,extra={}){
 inHall(material)
 const hall=material.onBeforeCompile
 material.onBeforeCompile=p=>{
  hall(p)
  let g=swap(p.fragmentShader,'vec3 hallLight(vec3 p,vec3 n){','vec3 hallOnly(vec3 p,vec3 n){')
  g=swap(g,'void hallGlint(',fragment+'void hallGlint(')
  g=swap(g,'radiance+=(hallLight(end,-r)*vec3(.55,.48,.40)+hallGlow(hallPos,n)*.3)*air*GAIN;',`{vec3 away=normalize(mix(r,n,max(pow(material.roughness,3.)*.6,smoothstep(.78,.90,material.roughness))));radiance+=livSeen(hallPos,away,material.roughness)*livAir*(1.-.55*smoothstep(.42,.62,material.roughness))*(inShelves(hallPos)||inStoneNiche(hallPos)?(material.roughness<.1?.18:.45):inNiche(hallPos)?(material.roughness<.2?.45:.80):1.)*GAIN;
#ifdef LIV_INSIDE
   radiance*=.35;
#endif
  }`)
  g=swap(g,'vec3 face=n;','vec3 face=n;float livAir=1.;vec3 livOwn=vec3(0.);/*FACE*/')
  g=swap(g,'iblIrradiance+=PI*(hallLight(hallPos,face)*own+hallGlow(hallPos,n))*air*GAIN;','iblIrradiance+=PI*(hallLight(hallPos,face)*livAir+livOwn)*GAIN;')
  g=swap(g,'hallGlint(spots,hallPos,n,v,','livGlint(spots,hallPos,n,v,')
  for(const [from,to] of extra.fragment??[])g=swap(g,from,to.replaceAll('bedAir','livAir'))
  p.fragmentShader=(extra.shell?'#define LIV_SHELL\n':'')+(extra.inside?'#define LIV_INSIDE\n':'')+(extra.head??'')+g
  for(const [from,to] of extra.vertex??[])p.vertexShader=swap(p.vertexShader,from,to)
  p.vertexShader=(extra.vertexHead??'')+p.vertexShader
  Object.assign(p.uniforms,extra.uniforms)
 }
 const key='living '+(extra.shell?'shell ':'')+(extra.inside?'inside ':'')+(extra.key??(extra.head||extra.fragment?++count:0));material.customProgramCacheKey=()=>key
 return material
}
