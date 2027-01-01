// Soft things of the bedroom and the living room: packed meshes, linen and nubuck. The shader parts extend inBedroom() and inLiving().
import * as T from 'three'
import {MeshoptDecoder} from 'three/examples/jsm/libs/meshopt_decoder.module.js'
export const chance=k=>Math.abs(Math.sin((k+1.37)*127.1)*43758.5453)%1
// Layout: scripts/mesh.mjs.
export async function meshes(data){
 await MeshoptDecoder.ready
 const size=new DataView(data).getUint32(0,true),list=JSON.parse(new TextDecoder().decode(new Uint8Array(data,4,size)));let at=4+size
 const made=[]
 for(const {name,vertices:n,indices:k,min,scale,bytes:[a,b]} of list){
  await new Promise(done=>setTimeout(done,4))
  const packed=new Uint8Array(n*16),index=new Uint8Array(k*4);MeshoptDecoder.decodeVertexBuffer(packed,n,16,new Uint8Array(data,at,a));at+=a;MeshoptDecoder.decodeIndexBuffer(index,k,4,new Uint8Array(data,at,b));at+=b
  const p=new Uint16Array(packed.buffer),q=new Int16Array(packed.buffer),position=new Float32Array(3*n),normal=new Float32Array(3*n),color=new Float32Array(3*n)
  for(let i=0;i<n;i++){const v=.24+.76*(p[8*i+3]/65280)**1.15;for(let c=0;c<3;c++){position[3*i+c]=p[8*i+c]*scale+min[c];normal[3*i+c]=q[8*i+4+c]/32736;color[3*i+c]=v**(1+.12*c)}}
  const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.BufferAttribute(position,3));geometry.setAttribute('normal',new T.BufferAttribute(normal,3));geometry.setAttribute('color',new T.BufferAttribute(color,3));geometry.setIndex(new T.BufferAttribute(new Uint32Array(index.buffer),1))
  made.push({name,geometry})
 }
 return made
}
// Linen, 64 mm of it: slopes of the threads in red and green, their tone in blue; the slopes of small creases of 260 mm in a second layer, alpha.
export function linen(){
 const n=512,threads=64,height=new Float32Array(n*n),tone=new Float32Array(n*n),data=new Uint8Array(n*n*4),step=n/threads
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const i=x/step|0,j=y/step|0,u=(x%step+.5)/step*2-1,v=(y%step+.5)/step*2-1,over=(i+j)%2,a=chance(i*3.1+7),b=chance(j*2.7+90)
  const warp=Math.sqrt(Math.max(1-(u/(.72+.24*a))**2,0))*(over?1:.55)*(1-.25*v*v*(over?1:0)),weft=Math.sqrt(Math.max(1-(v/(.72+.24*b))**2,0))*(over?.55:1)*(1-.25*u*u*(over?0:1))
  height[y*n+x]=Math.max(warp,weft);tone[y*n+x]=.5+.32*((warp>weft?a:b)-.5)+.36*(Math.max(warp,weft)-.7)
 }
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){const k=y*n+x,dx=height[y*n+(x+1)%n]-height[y*n+(x+n-1)%n],dy=height[((y+1)%n)*n+x]-height[((y+n-1)%n)*n+x];data[k*4]=127.5-dx*105;data[k*4+1]=127.5-dy*105;data[k*4+2]=Math.min(Math.max(tone[k],0),1)*255;data[k*4+3]=255}
 return Object.assign(new T.DataTexture(data,n,n),{wrapS:T.RepeatWrapping,wrapT:T.RepeatWrapping,minFilter:T.LinearMipmapLinearFilter,magFilter:T.LinearFilter,generateMipmaps:true,anisotropy:8,needsUpdate:true})
}
export const cloth={
 head:`uniform sampler2D weave,creases;uniform float weaveScale,wrinkle,rib;
float hash2(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
float thread(vec2 p){vec2 w=fwidth(p);float soft=clamp(1.3-max(w.x,w.y),0.,1.);vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(.5,mix(mix(hash2(i),hash2(i+vec2(1.,0.)),f.x),mix(hash2(i+vec2(0.,1.)),hash2(i+1.),f.x),f.y),soft);}
`,
 fragment:[['#include <normal_fragment_maps>',`
 float clothTone;{
  vec3 wn=normalize((vec4(normal,0.)*viewMatrix).xyz),w=pow(abs(wn),vec3(5.));w/=w.x+w.y+w.z;float k=15.6*weaveScale;
  vec3 a=texture2D(weave,hallPos.zy*k).rgb,b=texture2D(weave,hallPos.xz*k).rgb,c=texture2D(weave,hallPos.xy*k).rgb;clothTone=dot(vec3(a.b,b.b,c.b),w);
  // Thick and thin threads, five times larger: this is what one still sees from a metre away.
  vec2 lie=w.x>w.y&&w.x>w.z?hallPos.zy:w.y>w.z?hallPos.xz:hallPos.xy;float slub=.5*thread(lie*vec2(520.,21.)*weaveScale)+.5*thread(lie.yx*vec2(560.,17.)*weaveScale+31.);clothTone=mix(clothTone,.5+(slub-.5)*.30,.5);
  a=a*2.-1.;b=b*2.-1.;c=c*2.-1.;
  vec3 bump=(vec3(0.,a.y,a.x)*w.x+vec3(b.x,0.,b.y)*w.y+vec3(c.x,c.y,0.)*w.z)*.24;
  vec3 e=texture2D(creases,hallPos.zy/1.2+.37).rgb*2.-1.,f=texture2D(creases,hallPos.zx/1.2).rgb*2.-1.,g=texture2D(creases,hallPos.xy/1.2+.61).rgb*2.-1.;
  bump+=(vec3(0.,e.y,e.x)*w.x+vec3(f.y,0.,f.x)*w.y+vec3(g.x,g.y,0.)*w.z)*wrinkle;
  // Ribs of the throw run across the bed, 9 mm apart.
  if(rib>0.){float at=hallPos.x/.009,far=clamp(1.-fwidth(at)*1.6,0.,1.),s=sin(at*6.2832);bump.x+=rib*.42*s*far;clothTone+=rib*.30*cos(at*6.2832)*far;}
  normal=normalize((viewMatrix*vec4(wn+bump,0.)).xyz);
  diffuseColor.rgb*=.74+.52*clothTone;
 }`],
 // Cloth is lighter along its edge: the nap catches the light.
 ['/*FACE*/','{float rim=pow(1.-max(dot(n,v),0.),3.);bedAir*=1.+.45*rim;}']]
}
// Nubuck: a short nap that lies this way and that, softer light along the edge, no thread and no grid.
export const suede={key:'suede',head:`float knot(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);vec4 a=vec4(0.,1.,57.,58.)+dot(i,vec3(1.,57.,113.));vec4 x=fract(sin(mod(a,6283.))*43758.5453),y=fract(sin(mod(a+113.,6283.))*43758.5453),q=mix(x,y,f.z);vec2 r=mix(q.xz,q.yw,f.x);return mix(r.x,r.y,f.y);}
`,fragment:[['#include <normal_fragment_maps>',`{
 float size=length(fwidth(hallPos)),fine=clamp(1.-size/.0011,0.,1.),mid=clamp(1.-size/.006,0.,1.);
 float lay=knot(hallPos*vec3(19.,13.,19.))*.6+knot(hallPos*47.+9.)*.4,nap=knot(hallPos*vec3(900.,620.,900.))*fine+.5*(1.-fine),fleck=knot(hallPos*210.)*mid+.5*(1.-mid);
 diffuseColor.rgb*=.80+.18*lay+.13*nap+.09*fleck;
 vec3 wn=(vec4(normal,0.)*viewMatrix).xyz;wn+=(vec3(nap,fleck,1.-nap)-.5)*.16+(vec3(knot(hallPos*31.+3.),lay,knot(hallPos*29.+40.))-.5)*.07;normal=normalize((viewMatrix*vec4(wn,0.)).xyz);
 }`],
 ['/*FACE*/','{float rim=pow(1.-max(dot(n,v),0.),2.6);bedAir*=1.+.75*rim;}']]}
