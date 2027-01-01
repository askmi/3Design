// The sofa along the wall, the chaise at the window: MONONOVA Franke, 2700 mm, in warm greige rogozhka. The mesh: scripts/blender/living_soft.py.
import * as T from 'three'
import {chance} from '../soft.js'

// One tile of the cloth is 140 mm: an even basket weave, two threads over two, 1.75 mm a thread, a faint melange.
const TILE=.14,YARNS=80
// Slopes of the threads in red and green, their tone in blue (.5 on the whole), in alpha how open a point is: the holes of the weave are dark.
function rogozhka(n){
 const step=n/YARNS,height=new Float32Array(n*n),tone=new Float32Array(n*n),data=new Uint8Array(n*n*4),rnd=(a,b)=>chance(a*12.9898+b*78.233)
 // A value that wanders along a thread and closes on itself after the tile.
 const along=(yarn,at,every,seed)=>{const m=YARNS/every,s=at/every,i=Math.floor(s),f=s-i,u=f*f*(3-2*f);return rnd(yarn+seed,(i+m)%m)*(1-u)+rnd(yarn+seed,(i+1)%m)*u}
 // Worked out once for every thread and every pixel along it, or the room would wait half a second.
 const table=(way,f)=>{const t=new Float32Array(YARNS*n);for(let y=0;y<YARNS;y++)for(let i=0;i<n;i++)t[y*n+i]=f(y,(i+.5)/step,way);return t}
 // Thickness: a little thicker and thinner here and there. Short flecks of another shade.
 const wides=[0,1].map(w=>table(w,(yarn,s,way)=>.88+.18*along(yarn,s,4,way*700+13))),flecks=[0,1].map(w=>table(w,(yarn,s,way)=>along(yarn,s,2,way*300+7)-.5))
 // Most threads are alike, some a shade darker, some a shade paler.
 const own=(yarn,way)=>{const k=rnd(yarn*3+1,way*41+5);return k<.18?-.13:k>.80?.11:(rnd(yarn,way+90)-.5)*.08}
 let mean=0
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const i=Math.floor(x/step),j=Math.floor(y/step),fx=(x+.5)/step-i,fy=(y+.5)/step-j,over=((i>>1)+(j>>1))&1,k=y*n+x
  const wa=wides[0][i*n+y],wb=wides[1][j*n+x],u=(fx*2-1)/wa,v=(fy*2-1)/wb
  // A thread on top arches over the two it crosses.
  const arch=f=>.64+.36*Math.sqrt(Math.sin(Math.PI*Math.min(Math.max(f,.02),.98)))
  const warp=Math.sqrt(Math.max(1-u*u,0))*(over?arch(((j&1)+fy)/2):.40),weft=Math.sqrt(Math.max(1-v*v,0))*(over?.40:arch(((i&1)+fx)/2))
  const top=warp>=weft,h=Math.max(warp,weft),yarn=top?i:j,way=top?0:1,at=top?y:x,s=(at+.5)/step,across=top?u:v
  height[k]=h
  // Two fibres of two shades twisted into one thread, and short dark and pale flecks in it.
  const twist=Math.sin((s*2.1+across*1.25)*Math.PI),fleck=flecks[way][yarn*n+at]
  tone[k]=own(yarn,way)+.05*twist*(.4+rnd(yarn,way+7))+.20*fleck*Math.abs(fleck)*2+.05*(rnd(x,y)-.5)+.15*(h-.62);mean+=tone[k]
 }
 mean/=n*n
 const slope=300*n/1024
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const k=y*n+x,dx=height[y*n+(x+1)%n]-height[y*n+(x+n-1)%n],dy=height[((y+1)%n)*n+x]-height[((y+n-1)%n)*n+x]
  data[k*4]=Math.max(0,Math.min(255,127.5-dx*slope));data[k*4+1]=Math.max(0,Math.min(255,127.5-dy*slope));data[k*4+2]=Math.max(0,Math.min(1,.5+tone[k]-mean))*255;data[k*4+3]=Math.min(1,.42+.68*height[k])*255
 }
 return Object.assign(new T.DataTexture(data,n,n),{wrapS:T.RepeatWrapping,wrapT:T.RepeatWrapping,minFilter:T.LinearMipmapLinearFilter,magFilter:T.LinearFilter,generateMipmaps:true,anisotropy:8,needsUpdate:true})
}
// The cloth lies on the mesh by three planes. No broad noise over it: from two metres it is one even colour.
const head=`uniform sampler2D yarn;
float sofaHash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float sofaNoise(vec2 p){vec2 w=fwidth(p);float keep=clamp(1.5-max(w.x,w.y),0.,1.);vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(.5,mix(mix(sofaHash(i),sofaHash(i+vec2(1.,0.)),f.x),mix(sofaHash(i+vec2(0.,1.)),sofaHash(i+1.),f.x),f.y),keep);}
`
const fragment=[['#include <normal_fragment_maps>',`{
 vec3 wn=normalize((vec4(normal,0.)*viewMatrix).xyz),w=pow(abs(wn),vec3(10.));w/=w.x+w.y+w.z;
 vec4 a=texture2D(yarn,hallPos.zy/${TILE}),b=texture2D(yarn,hallPos.xz/${TILE}+.31),c=texture2D(yarn,hallPos.xy/${TILE}+.57);
 vec4 s=a*w.x+b*w.y+c*w.z;
 vec2 lie=w.x>w.y&&w.x>w.z?hallPos.zy:w.y>w.z?hallPos.xz:hallPos.xy;
 float grain=sofaNoise(lie*420.+5.);
 float t=1.+.80*(s.b-.5)+.10*(grain-.5);
 diffuseColor.rgb*=t*(.70+.38*s.a);
 // A melange of two yarns: the dark threads lean to walnut, the pale ones to undyed linen.
 diffuseColor.rgb*=mix(vec3(1.03,.985,.94),vec3(.99,1.005,1.025),smoothstep(.36,.64,s.b));
 // Where the two seat modules meet (x -3.866) there is a narrow dark gap with a soft shadow, the piping inside it included.
 float joint=abs(hallPos.x+3.866),low=step(hallPos.y,.47)*step(hallPos.z,-.385);
 diffuseColor.rgb*=1.-low*(.34*exp(-pow(joint/.008,2.))+.16*exp(-pow(joint/.034,2.)));
 vec2 ea=a.rg*2.-1.,eb=b.rg*2.-1.,ec=c.rg*2.-1.;
 vec3 bump=(vec3(0.,ea.y,ea.x)*w.x+vec3(eb.x,0.,eb.y)*w.y+vec3(ec.x,ec.y,0.)*w.z)*.48;
 bump+=(vec3(sofaNoise(lie*380.),sofaNoise(lie*380.+19.),sofaNoise(lie*380.+43.))-.5)*.08;
 normal=normalize((viewMatrix*vec4(wn+bump,0.)).xyz);
 }`],
 // Cloth is lighter along its edge: the fibres that stand up catch the light.
 ['/*FACE*/','{float rim=pow(1.-max(dot(n,v),0.),3.);bedAir*=1.+.14*rim;}']]

export function sofa({mesh,as,blocks,make,shade,sofa}){
 const weave=rogozhka(matchMedia('(max-width:900px)').matches?512:1024)
 const woven=(name,color)=>make(name,color,.95,0,{vertexColors:true},{key:'sofa yarn',head,uniforms:{yarn:{value:weave}},fragment})
 const skin={sofa:[woven('Ткань дивана',0x7c736a),'Диван'],welt:[woven('Кант дивана',0x665d54),'Кант дивана'],pillow:[woven('Ткань подушек',0x80776d),'Подушка'],legs:[make('Опоры дивана',0x161616,.42,.55),'Опоры дивана']}
 // --- the sofa along the wall, the chaise at the window ---
 as('liv-sofa',()=>{
  for(const {name,geometry} of sofa){const [material,label]=skin[name]
   // Where the modules touch, the baked shade falls to nothing: a real gap between two pieces of pale cloth is a deep grey, not black.
   if(name==='sofa'){const {position,color}=geometry.attributes;for(let i=0;i<color.count;i++)if(Math.abs(position.getX(i)+3.866)<.06&&position.getZ(i)>-.75){const a=color.getX(i),b=a+.26*Math.max(1-a/.55,0)**2;color.setXYZ(i,b,b,b)}}
   mesh(geometry,material,0,0,0,label)}
  // The plinth stands 16 mm off the floor: almost black right under it, a soft halo around. The chaise comes out to z -.09, the other half to -.39.
  for(const [x0,x1,z1] of [[-4.98,-3.87,-.12],[-3.87,-2.32,-.41]]){shade(x0+.08,x1-.08,-1.34,z1-.08,.07,.62);shade(x0+.05,x1-.05,-1.36,z1-.05,.24,.40)}
 })
 // The way out of it leads into the room only, so its sides at the glass and at the wall lie far away. To the kitchen fronts 650 mm are left.
 blocks.push([-9,-2.301+.24,-9,-.39+.24],[-9,-3.866+.24,-9,-.09+.24])
}
