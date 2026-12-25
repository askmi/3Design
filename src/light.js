// Light of a room baked in Blender Cycles and shown by the live scene: maps for the big surfaces, a volume for small and moving things,
// panoramas for reflections, colour tables for the screen. scripts/light.mjs packs the data, docs/live-light.md tells the whole way.
import * as T from 'three'
const {lerp,smoothstep}=T.MathUtils

const answer=async url=>{const got=await fetch(url);if(!got.ok)throw new Error('Свет: '+url+' '+got.status);return got}
const picture=async url=>createImageBitmap(await (await answer(url)).blob(),{premultiplyAlpha:'none',colorSpaceConversion:'none'})
// files: addresses of the five files of scripts/light.mjs.
export async function loadLight(files){
 const [room,lamps,strips,aroundLamps,aroundStrips]=await Promise.all([
  answer(files.room).then(got=>new Response(got.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()),
  ...[files.lamps,files.strips,files.aroundLamps,files.aroundStrips].map(picture)
 ])
 const size=new DataView(room).getUint32(0,true)
 return {...JSON.parse(new TextDecoder().decode(new Uint8Array(room,4,size))),bytes:new Uint8Array(room,4+size),pictures:{lamps,strips,aroundLamps,aroundStrips}}
}

const value={}
for(const name of ['lightMap','lightVolume','aroundMap','lampLevel','volumeFrom','volumeSize','roomMin','roomMax','roomEye','shutMin','shutMax','shutFace','shutLamp','solidMin','solidMax','lampAt','lampColor','lampShape','stripAt','stripColor','opened','studio','screenTable','screenWhite','screenRange'])value[name]={value:null}
// How many separately moving parts have a place in the light map, and how many closed boxes the room has.
const movers=32,boxes=4,solids=2,lampCount=4
// Panorama for reflections: every next size is half of the last one and shows a rougher surface.
const roughSteps=6
value.opened.value=new Float32Array(movers);value.studio.value=new T.Vector2()

// The colour table of the master scene takes the place of a tone curve: linear light in, finished screen colour out.
{
 const chunk='tonemapping_pars_fragment',empty='vec3 CustomToneMapping( vec3 color ) { return color; }'
 if(!T.ShaderChunk[chunk].includes(empty))throw new Error('three: не найдена своя кривая цвета')
 T.ShaderChunk[chunk]=T.ShaderChunk[chunk].replace(empty,`
uniform highp sampler3D screenTable;
uniform mat3 screenWhite;
uniform vec3 screenRange;
vec3 CustomToneMapping(vec3 color){
 vec3 at=saturate((log2(max(screenWhite*color,1e-7))-screenRange.x)*screenRange.y);
 vec3 c=texture(screenTable,(at*(screenRange.z-1.)+.5)/screenRange.z).rgb;
 // Half a step of noise hides the steps of an 8-bit screen on the ceiling. The noise stands still.
 c+=(fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5)/255.;
 return mix(pow(max(c+.055,0.)/1.055,vec3(2.4)),c/12.92,lessThanEqual(c,vec3(.04045)));
}`)
}

const vertex=`
attribute vec3 baked;
attribute float dim;
uniform float opened[${movers}];
varying vec3 roomPos,spot;
varying vec2 wide;
varying float open;
`
// baked: place in the light map, then the number of the moving part × 4 and two marks of a face longer than the tile of the photo.
// dim: how much light does not get into a thin gap.
const placed=`
roomPos=(modelMatrix*vec4(transformed,1.)).xyz;open=1.-dim;
{
 int code=int(baked.z+.5);
 spot=vec3(baked.xy,baked.x>0.?1.-opened[code/4]:0.);
 wide=vec2(code%2,code/2%2);
}`
// Light of the lamps and of the strips is already mixed for the hour: rgb, alone in a — how much of it comes from the lamps.
const fragment=`
varying vec3 roomPos,spot;
varying vec2 wide;
varying float open;
uniform sampler2D lightMap,aroundMap;
uniform highp sampler3D lightVolume;
uniform float lampLevel;uniform vec2 studio;
uniform vec3 volumeFrom,volumeSize,roomMin,roomMax,roomEye;
uniform vec4 shutLamp[${boxes}];
uniform vec3 shutMin[${boxes}],shutMax[${boxes}],shutFace[${boxes}],solidMin[${solids}],solidMax[${solids}];
uniform vec3 lampAt[${lampCount}],lampColor,stripColor;uniform vec2 lampShape;uniform vec4 stripAt;
// Four reads give a smooth curve between the points of the map, so edges of shadows have no steps.
vec4 softly(vec2 uv){
 vec2 size=vec2(textureSize(lightMap,0)),at=uv*size-.5,f=fract(at),i=at-f+.5;
 vec2 a=(1.-f)*(1.-f)*(1.-f)/6.,b=2./3.-.5*f*f*(2.-f),c=2./3.-.5*(1.-f)*(1.-f)*(1.+f),d=f*f*f/6.,s=a+b,t=c+d;
 vec2 low=(i-1.+b/s)/size,high=(i+1.+d/t)/size;
 return s.y*(s.x*textureLod(lightMap,low,0.)+t.x*textureLod(lightMap,vec2(high.x,low.y),0.))+t.y*(s.x*textureLod(lightMap,vec2(low.x,high.y),0.)+t.x*textureLod(lightMap,high,0.));
}
// Light on a small face turned to n: six sides of every point of the volume.
vec4 inVolume(vec3 p,vec3 n){
 vec3 at=clamp((p-volumeFrom)*10.,vec3(0.),volumeSize-1.)+.5,part=n*n,side=vec3(n.x>0.?0.:1.,n.y>0.?2.:3.,n.z>0.?4.:5.),size=vec3(volumeSize.xy,volumeSize.z*6.);
 return part.x*textureLod(lightVolume,vec3(at.xy,at.z+side.x*volumeSize.z)/size,0.)
  +part.y*textureLod(lightVolume,vec3(at.xy,at.z+side.y*volumeSize.z)/size,0.)
  +part.z*textureLod(lightVolume,vec3(at.xy,at.z+side.z*volumeSize.z)/size,0.);
}
// Inside furniture and behind the door light comes through the opening: the deeper, the less. Behind the door there is also a lamp.
vec4 beyond;
vec4 openAir(vec3 p){
 vec3 q=p;beyond=vec4(0.);
 for(int k=0;k<${boxes};k++)if(all(greaterThan(q,shutMin[k]))&&all(lessThan(q,shutMax[k]))){q=mix(q,shutFace[k],lessThan(shutFace[k],vec3(8.)));beyond=shutLamp[k];break;}
 return vec4(q,exp(-2.2*distance(p,q)));
}
// Without the roof the eye also meets faces that look out of the room: ends and tops of the walls, backs of furniture. No light was baked for them.
bool looksOut(vec3 n){vec3 q=roomPos+n*.03;return studio.y>0.&&(any(lessThan(mix(roomMin,q,lessThan(n,vec3(-.5))),roomMin))||any(greaterThan(mix(roomMax,q,greaterThan(n,vec3(.5))),roomMax)));}
vec4 roomLight(vec3 n,vec4 air){
 if(spot.z==1.)return softly(spot.xy);
 vec4 light=inVolume(air.xyz,n)*air.w;vec3 way=beyond.xyz-roomPos;
 light.rgb+=mix(vec3(1.,.72,.45),vec3(1.),lampLevel)*beyond.w*(.28+.04*n.y+max(dot(n,normalize(way)),0.)/(1.+dot(way,way)));
 return spot.z>0.?mix(light,softly(spot.xy),spot.z):light;
}
vec2 inAround(vec3 way){return vec2(atan(way.z,way.x)*.15915494+.5,asin(clamp(way.y,-1.,1.))*.31830989+.5);}
// The panorama was taken from the middle of the room: a ray goes on to the wall or the furniture it meets, then the middle looks at that place.
// A rough surface close to the wall sees a small piece of it, so the picture has to be sharper there.
// It gathers light from a wide cone: a thing with wideGloss() sends five rays, each of them meets its own wall, and the farther the wall, the softer its picture.
// Seen straight, it also shows the light of its own corner, which the volume knows: the more so the rougher it is. So do all small things
// and everything in a hollow the middle of the room cannot see.
#ifndef RAYS
#define RAYS 1
#endif
vec3 mirrored(vec3 n,vec3 v,float rough,vec4 air){
 vec3 r=normalize(mix(reflect(-v,n),n,pow4(rough)))+1e-5,p=clamp(roomPos,roomMin+.002,roomMax-.002),side=normalize(cross(r,abs(r.y)<.9?vec3(0.,1.,0.):vec3(1.,0.,0.))),c=vec3(0.);
 mat2x3 across=mat2x3(side,cross(side,r));float spread=RAYS>1?smoothstep(.2,.4,rough):0.,cone=1.8*pow2(rough)*spread,all=0.,straight=0.;vec2 uv;
 for(int i=0;i<RAYS;i++){
  vec3 to=i==0?r:normalize(r+across[i%2]*(i>2?-cone:cone))+1e-5,edge=(mix(roomMin,roomMax,step(0.,to))-p)/to;
  float part=i==0?1.:max(dot(n,to),0.),far=min(min(edge.x,edge.y),edge.z);bool hidden=false;
  for(int k=0;k<${solids};k++){
   vec3 a=(solidMin[k]-p)/to,b=(solidMax[k]-p)/to,low=min(a,b),high=max(a,b);
   float enter=max(max(low.x,low.y),low.z),leave=min(min(high.x,high.y),high.z);if(enter<leave&&leave>0.){if(enter>0.)far=min(far,enter);else hidden=true;}
  }
  vec3 at=p+to*far-roomEye;float away=length(at);vec2 place=inAround(at/away);
  if(i==0){uv=place;straight=hidden?1.:max(smoothstep(.4,.9,dot(n,r)),1.-spot.z);}
  c+=part*textureLod(aroundMap,place,rough*mix(1.,.8,spread)*mix(min(far/away,1.),1.,max(.28,rough*straight))*(RAYS>1?sqrt(max(far/away,1.)):1.)*${roughSteps-1}.).rgb;all+=part;
 }
 c/=all;float own=(RAYS>1?.7:1.)*smoothstep(.12,.5,rough)*straight;
 if(own>0.)c*=mix(1.,min(dot(inVolume(air.xyz,r).rgb,vec3(.3333))*air.w/max(dot(textureLod(aroundMap,uv,${roughSteps-1}.).rgb,vec3(.3333)),1e-5),1.6),own);
 return c;
}
`
// The sources themselves in everything that shines: the ceiling lamps as spots of light, wide on stone and wood, sharp on metal,
// and the strip under the furniture as a soft stripe on the floor. The strip itself is never seen, so polished things do not show it.
// Where the baked light is far weaker than the open source would give, something stands in its way.
const glints=`
void glint(inout vec3 sum,vec3 n,vec3 v,float nv,float a,vec3 way,float near,float size,float light){
 float nl=dot(n,way);light*=nl*near*near;if(nl<=0.||light<=0.)return;
 // A lamp is a small disc, not a point: its spot is never smaller than itself.
 float w=min(a+.5*size*near,1.),w2=w*w;vec3 h=normalize(way+v);float nh=dot(n,h),d=nh*nh*(w2-1.)+1.;
 float part=light*pow2(a/w)*w2/(PI*d*d)*.5/mix(2.*nl*nv,nl+nv,w);
 sum+=vec3(part,part*pow(1.-max(dot(v,h),0.),5.),light);
}
vec3 glints(vec3 n,vec3 v,vec4 light,vec3 f0,float rough){
 float a=pow2(rough),nv=max(dot(n,v),1e-3);vec3 all=vec3(0.);
 if(lampLevel>0.){
  vec3 sum=vec3(0.);
  for(int k=0;k<${lampCount};k++){vec3 way=lampAt[k]-roomPos;float near=inversesqrt(dot(way,way));way*=near;glint(sum,n,v,nv,a,way,near,lampShape.y,smoothstep(lampShape.x,1.,way.y));}
  all+=(f0*(sum.x-sum.y)+sum.y)*lampColor*lampLevel*smoothstep(.45,1.,light.a*PI/max(sum.z*lampColor.g*lampLevel,1e-6));
 }
 if(roomPos.y<stripAt.y&&rough>.2){
  vec3 sum=vec3(0.);
  for(int k=0;k<4;k++){vec3 way=stripAt.xyz-roomPos;way.x+=stripAt.w*(float(k)*.5-.75);float near=inversesqrt(dot(way,way));way*=near;glint(sum,n,v,nv,a,way,near,stripAt.w*.25,way.y*.25);}
  all+=(f0*(sum.x-sum.y)+sum.y)*stripColor*smoothstep(.45,1.,(dot(light.rgb,vec3(.3333))-light.a)*PI/max(sum.z*stripColor.g,1e-6))*smoothstep(.2,.4,rough);
 }
 return all;
}
`
const received=`
{
 vec3 n=transformNormalByInverseViewMatrix(geometryNormal,viewMatrix),v=transformDirectionByInverseViewMatrix(geometryViewDir,viewMatrix);
 bool outer=looksOut(n);vec4 air=openAir(roomPos),light=outer?vec4(0.):roomLight(n,air)*open;vec3 paper=studio.y*mix(vec3(1.,.78,.56),vec3(1.),lampLevel);light.rgb+=outer?paper*(.8+.2*n.y-.06*n.x):vec3(studio.x*(.4+.3*n.y));
 // Light that has got into a hollow goes from wall to wall there and takes on their colour.
 vec3 deeper=1.-material.diffuseColor*(1.-open);
 iblIrradiance+=PI*light.rgb*dot(deeper,vec3(.3333))/deeper;
 if(studio.x==0.)reflectedLight.directSpecular+=glints(n,v,light,material.specularColorBlended,material.roughness)*open;
 #ifdef USE_ENVMAP
  // A material with a room of its own to reflect: drums of the machines.
  radiance+=getIBLRadiance(geometryViewDir,geometryNormal,material.roughness)*light.rgb;
 #else
  if(outer)radiance+=paper*.3;
  else{radiance+=mirrored(n,v,material.roughness,air)*open;vec3 r=reflect(-v,n);radiance+=studio.x*(.12+.9*smoothstep(-.5,.6,r.y)+1.1*smoothstep(.25,.7,r.y)+.8*smoothstep(.3,.8,abs(r.x)));}
 #endif
 #ifdef USE_CLEARCOAT
  clearcoatRadiance+=mirrored(transformNormalByInverseViewMatrix(geometryClearcoatNormal,viewMatrix),v,material.clearcoatRoughness,air)*open;
 #endif
}`
const swap=(text,from,to)=>{if(!text.includes(from))throw new Error('three: нет места '+from);return text.replace(from,to)}
// Every material of the page gets the colour table, every material of a real thing the light of the room.
export function lit(s){
 Object.assign(s.uniforms,value)
 if(!s.fragmentShader.includes('#include <lights_fragment_maps>'))return
 s.vertexShader=vertex+swap(s.vertexShader,'#include <project_vertex>','#include <project_vertex>'+placed)
 for(const [from,to] of [['#include <lights_pars_begin>','#include <lights_pars_begin>'+fragment],['#include <lights_physical_pars_fragment>','#include <lights_physical_pars_fragment>'+glints],['#include <lights_fragment_maps>',received]])s.fragmentShader=swap(s.fragmentShader,from,to)
}
T.Material.prototype.onBeforeCompile=function(s){lit(s)}
// For dark rough things, where the reflection is most of what is seen. On light stone it would cost much and show nothing.
export const wideGloss=material=>{material.defines.RAYS=5;return material}

// One pass of the graphics card over a picture.
const stage=new T.Mesh(new T.PlaneGeometry(2,2)),eye=new T.Camera();stage.frustumCulled=false
const pass=(uniforms,main)=>new T.RawShaderMaterial({
 glslVersion:T.GLSL3,depthTest:false,depthWrite:false,uniforms:Object.fromEntries(Object.entries(uniforms).map(([name,value])=>[name,{value}])),
 vertexShader:'in vec3 position;void main(){gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:'precision highp float;precision highp int;precision highp sampler2D;out vec4 light;\n'+main
})
function paint(renderer,material,target,level=0){
 const before=renderer.getRenderTarget();stage.material=material;target.viewport.set(0,0,target.width>>level,target.height>>level)
 renderer.setRenderTarget(target,0,level);renderer.render(stage,eye);renderer.setRenderTarget(before)
}
const canvasFor=(width,height,more)=>new T.WebGLRenderTarget(width,height,{type:T.HalfFloatType,depthBuffer:false,...more})
// The pictures hold light on a logarithmic curve in 8 bits. The graphics card turns them back into light once, at the start.
// `map`: a light map, a grey picture with red, green and blue one after another. Its close neighbours that differ by a step or less are averaged:
// a slope of the ceiling gets back what 8 bits have cut into steps.
function decoded(renderer,bitmap,{low,stops},map){
 const sharply={generateMipmaps:false,minFilter:T.NearestFilter,magFilter:T.NearestFilter},{width}=bitmap,height=map?bitmap.height/3:bitmap.height,target=canvasFor(width,height)
 const picture=Object.assign(new T.Texture(bitmap),{...sharply,flipY:false,needsUpdate:true}),whole=map?canvasFor(width,height,{...sharply,type:T.UnsignedByteType}):undefined
 if(map){
  const gather=pass({picture},`uniform sampler2D picture;void main(){ivec2 at=ivec2(gl_FragCoord.xy),next=ivec2(0,${height});light=vec4(texelFetch(picture,at,0).r,texelFetch(picture,at+next,0).r,texelFetch(picture,at+next*2,0).r,1.);}`)
  paint(renderer,gather,whole);gather.dispose()
 }
 const material=pass({source:whole?.texture??picture},`uniform sampler2D source;
 void main(){
  ivec2 at=ivec2(gl_FragCoord.xy),last=textureSize(source,0)-1;vec3 c=texelFetch(source,at,0).rgb*255.,sum=c,n=vec3(1.);
  for(int i=1;i<${map?33:1};i++){
   float turn=float(i)*2.399963,r=sqrt(float(i)/32.)*11.;
   vec3 d=texelFetch(source,clamp(at+ivec2(round(vec2(cos(turn),sin(turn))*r)),ivec2(0),last),0).rgb*255.,k=1.-smoothstep(1.2,2.4,abs(d-c));
   sum+=d*k;n+=k;
  }
  light=vec4(${low.toFixed(5)}*(exp2(sum/n*${(stops/255).toFixed(8)})-1.),1.);
 }`)
 paint(renderer,material,target);picture.dispose();whole?.dispose();material.dispose();bitmap.close()
 return target
}
// Two pictures of light become one for the hour: lamps × level + strips.
const mixing='uniform sampler2D lamps,strips;uniform float level;vec4 mixed(vec3 a,vec3 b){a*=level;return vec4(a+b,dot(a,vec3(.3333)));}\n'
const mixedMap='void main(){ivec2 at=ivec2(gl_FragCoord.xy);light=mixed(texelFetch(lamps,at,0).rgb,texelFetch(strips,at,0).rgb);}'
// height: of the blurred panorama made by PMREMGenerator, its reading code needs three numbers from it.
const mixedAround=height=>`#define ENVMAP_TYPE_CUBE_UV
#define CUBEUV_TEXEL_WIDTH ${(1/(3*Math.max(height/4,112))).toFixed(10)}
#define CUBEUV_TEXEL_HEIGHT ${(1/height).toFixed(10)}
#define CUBEUV_MAX_MIP ${(Math.log2(height)-2).toFixed(1)}
#define texture2D texture
uniform float rough;uniform vec2 size;
${T.ShaderChunk.common}
${T.ShaderChunk.cube_uv_reflection_fragment}
void main(){
 vec2 at=(gl_FragCoord.xy/size-.5)*vec2(PI2,PI);vec3 way=vec3(cos(at.y)*cos(at.x),sin(at.y),cos(at.y)*sin(at.x));
 light=mixed(textureCubeUV(lamps,way,rough).rgb,textureCubeUV(strips,way,rough).rgb);
}`

// shut: closed boxes of the room, {box: [low corner, high corner], face: plane the light comes through, 9 for an axis that stays,
// hollow: [low, high] of the empty space in it, lamp: [x, y, z, power] of its own}.
// solid: what stands in the room and hides the walls, [low corner, high corner].
// lamps: small bright sources above, [x, y, z], they are seen in polished things as spots of light. strip: name of the mesh of the strip under the furniture.
export class RoomLight{
 constructor(renderer,data,{shut=[],solid=[],lamps=[],strip}){
  Object.assign(this,{renderer,data,strip,worn:[],watched:[]})
  const {pictures,curves,volume,color,bytes}=data
  const [lampMap,stripMap]=[[pictures.lamps,curves.lamps],[pictures.strips,curves.strips]].map(([picture,curve])=>decoded(renderer,picture,curve,true))
  const pmrem=new T.PMREMGenerator(renderer),[lampAround,stripAround]=[pictures.aroundLamps,pictures.aroundStrips].map(picture=>{
   const flat=decoded(renderer,picture,curves.env,false);flat.texture.mapping=T.EquirectangularReflectionMapping
   const {texture}=pmrem.fromEquirectangular(flat.texture);flat.dispose();return texture
  });pmrem.dispose()
  this.map=canvasFor(lampMap.width,lampMap.height);this.mapPass=pass({lamps:lampMap.texture,strips:stripMap.texture,level:1},mixing+mixedMap)
  const [width,height]=[1024,512],sizes=Array.from({length:11},(_,level)=>({width:Math.max(width>>level,1),height:Math.max(height>>level,1)}))
  this.around=canvasFor(width,height,{minFilter:T.LinearMipmapLinearFilter,generateMipmaps:false,wrapS:T.RepeatWrapping});this.around.texture.mipmaps=sizes
  this.aroundPass=pass({lamps:lampAround,strips:stripAround,level:1,rough:0,size:new T.Vector2()},mixing+mixedAround(lampAround.image.height))
  value.lightMap.value=this.map.texture;value.aroundMap.value=this.around.texture
  const half=new Float32Array(256).map((_,code)=>curves.volume.low*(2**(code/255*curves.volume.stops)-1)),cells=volume.count[0]*volume.count[1]*volume.count[2]
  // Light of the volume, lamps and strips apart: side by side, three colours of a point together.
  this.air=volume.at.map(from=>{
   const out=new Float32Array(cells*18)
   for(let side=0;side<6;side++)for(let c=0;c<3;c++)for(let i=0,to=side*cells*3+c,read=from+(side*3+c)*cells;i<cells;i++,to+=3)out[to]=half[bytes[read+i]]
   return out
  })
  value.lightVolume.value=Object.assign(new T.Data3DTexture(new Uint16Array(cells*24),volume.count[0],volume.count[1],volume.count[2]*6),{type:T.HalfFloatType,minFilter:T.LinearFilter,magFilter:T.LinearFilter})
  const corners=(list,k)=>Array.from({length:boxes},(_,i)=>new T.Vector3(...list[i]?.[k]??[9,9,9]))
  value.shutMin.value=corners(shut.map(({box})=>box),0);value.shutMax.value=corners(shut.map(({box})=>box),1);value.shutFace.value=corners(shut.map(({face})=>[face]),0)
  value.shutLamp.value=Array.from({length:boxes},(_,i)=>new T.Vector4(...shut[i]?.lamp??[0,0,0,0]));this.beyond=shut.map(({lamp})=>lamp?.[3]??0)
  this.hollows=shut.map(({hollow:[low,high]})=>new T.Box3(new T.Vector3(...low),new T.Vector3(...high)))
  ;[value.solidMin,value.solidMax].forEach((uniform,k)=>{uniform.value=Array.from({length:solids},(_,i)=>new T.Vector3(...solid[i]?.[k]??[9,9,9]))})
  const {power,edge,radius}=data.lamp
  value.lampAt.value=Array.from({length:lampCount},(_,i)=>new T.Vector3(...lamps[i]??[0,9e3,0]));value.lampShape.value=new T.Vector2(edge,radius);value.lampColor.value=new T.Color(data.lamp.color).multiplyScalar(power)
  value.stripAt.value=new T.Vector4(0,-9,0,0);value.stripColor.value=new T.Vector3()
  value.volumeFrom.value=new T.Vector3(...volume.origin);value.volumeSize.value=new T.Vector3(...volume.count)
  value.roomMin.value=new T.Vector3(...data.room.min);value.roomMax.value=new T.Vector3(...data.room.max);value.roomEye.value=new T.Vector3(...data.env)
  // Two finished tables, the third one is on the screen: between day and evening it is their mix.
  this.tables=['day','evening'].map(light=>{
   const cells=color.size**3,from=color[light].at,out=new Uint8Array(cells*4).fill(255)
   for(let c=0;c<3;c++)for(let i=0,last=0;i<cells;i++)out[i*4+c]=last=last+bytes[from+c*cells+i]&255
   return out
  })
  const size=color.size,table=new T.Data3DTexture(this.tables[0].slice(),size,size,size)
  Object.assign(table,{minFilter:T.LinearFilter,magFilter:T.LinearFilter,needsUpdate:true})
  value.screenTable.value=table;value.screenWhite.value=new T.Matrix3();value.screenRange.value=new T.Vector3(color.min,1/(color.max-color.min),size)
  this.set(0)
 }
 // evening 0..1: the lamps go down, the table and the white balance follow.
 set(evening){
  if(evening===this.evening)return
  this.evening=evening
  const {renderer,mapPass,aroundPass,around,data:{color}}=this,level=1-evening
  this.beyond.forEach((power,i)=>{value.shutLamp.value[i].w=power*(1-.88*evening)})
  value.lampLevel.value=mapPass.uniforms.level.value=aroundPass.uniforms.level.value=level
  paint(renderer,mapPass,this.map)
  for(let step=0;step<roughSteps;step++){aroundPass.uniforms.rough.value=step/(roughSteps-1);aroundPass.uniforms.size.value.set(around.width>>step,around.height>>step);paint(renderer,aroundPass,around,step)}
  const volume=value.lightVolume.value,cells=volume.image.data,[lamps,strips]=this.air,half=T.DataUtils.toHalfFloat
  for(let i=0,to=0;i<lamps.length;i+=3,to+=4){
   const r=lamps[i]*level,g=lamps[i+1]*level,b=lamps[i+2]*level
   cells[to]=half(r+strips[i]);cells[to+1]=half(g+strips[i+1]);cells[to+2]=half(b+strips[i+2]);cells[to+3]=half((r+g+b)/3)
  }
  volume.needsUpdate=true
  const table=value.screenTable.value,to=table.image.data,[day,night]=this.tables
  const gain=Math.exp(lerp(Math.log(color.day.gain),Math.log(color.evening.gain),evening))
  value.screenWhite.value.set(...color.day.white.map((v,i)=>lerp(v,color.evening.white[i],evening)*gain))
  if(evening===0||evening===1)to.set(evening?night:day);else for(let i=0;i<to.length;i++)to[i]=lerp(day[i],night[i],evening)+.5
  table.needsUpdate=true
 }
 // Finds the baked surfaces among the meshes of the model while everything stands as it was baked. A mesh that does not match keeps the light of the volume.
 fit(model){
  const {meshes,places:{at,pattern,marks,total,range},bytes}=this.data,numbers=from=>new Uint16Array(bytes.slice(from,from+total*4).buffer),place=numbers(at),lines=numbers(pattern)
  const counts=new Set(meshes.map(mesh=>mesh.count)),found=new Map(),box=new T.Box3(),v=new T.Vector3(),n=new T.Vector3(),groups=new Map(),missing=[]
  model.updateMatrixWorld(true)
  model.traverse(o=>{
   const p=o.isMesh&&o.geometry.attributes.position;if(!p||!counts.has(p.count))return
   box.makeEmpty();for(let i=0;i<p.count;i++)box.expandByPoint(v.fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld))
   const key=p.count;if(!found.has(key))found.set(key,[]);found.get(key).push({o,box:[...box.min.toArray(),...box.max.toArray()]})
  })
  let from=0
  for(const {count,box,stone,name} of meshes){
   const start=from,list=found.get(count)??[],i=list.findIndex(item=>item.box.every((value,k)=>Math.abs(value-box[k])<4e-4));from+=count
   if(i<0){missing.push(name+' ['+box.map(value=>value.toFixed(3)).join(' ')+']');continue}
   const [{o}]=list.splice(i,1),{geometry,parent}=o
   // Parts of one hinge move together.
   if(!groups.has(parent)){groups.set(parent,groups.size);this.watched.push({o,at:new T.Vector3().setFromMatrixPosition(o.matrixWorld)})}
   const number=groups.get(parent),baked=new Float32Array(count*3),{position,normal}=geometry.attributes
   // A dark face that looks into a hollow is lit by the volume: the hollow may open. One corner there takes the whole face with it.
   const faces=[],open=new Set()
   for(let k=0;k<count;k++)if(bytes[marks+start+k]&4){
    v.fromBufferAttribute(position,k).applyMatrix4(o.matrixWorld);n.fromBufferAttribute(normal,k).transformDirection(o.matrixWorld)
    faces[k]=[...n,v.dot(n)].map(x=>Math.round(x*500)).join();if(this.inside(v.addScaledVector(n,.02)))open.add(faces[k])
   }
   const spots=Array.from({length:count},(_,k)=>open.has(faces[k])?-1:k),{dim}=geometry.attributes
   // The eye sees the first millimetres of a thin gap, the map has the mean light of its whole depth. So the sides of a tile take the light of the edge
   // of its face, and what stands in a gap as a whole is lit by the volume.
   if(dim){
    const span=face=>[0,total].reduce((sum,shift)=>{const at=[0,1,2,3].map(i=>place[start+face*4+i+shift]);return sum+Math.max(...at)-Math.min(...at)},0)
    const front=count===24?[0,1,2,3,4,5].filter(face=>!dim.getX(face*4)).sort((a,b)=>span(b)-span(a))[0]:undefined
    for(let k=0;k<count;k++)if(dim.getX(k)){
     const away=j=>v.fromBufferAttribute(position,k).distanceTo(n.fromBufferAttribute(position,j))
     spots[k]=front===undefined?-1:[0,1,2,3].map(i=>front*4+i).sort((a,b)=>away(a)-away(b))[0]
    }
   }
   spots.forEach((at,k)=>baked.set([...at<0?[0,0]:[place[start+at]/65535,place[start+at+total]/65535],number*4+(bytes[marks+start+k]&3)],k*3))
   this.wear(geometry,'baked',baked,3)
   if(stone){
    const uv=new Float32Array(count*2);for(let k=0;k<count;k++)for(let c=0;c<2;c++)uv[k*2+c]=lines[start+k+c*total]/65535*(range[1]-range[0])+range[0]
    this.wear(geometry,'uv',uv,2)
   }
  }
  if(groups.size>movers)throw new Error('Свет: подвижных частей больше '+movers)
  if(missing.length)console.warn('Свет: детали не совпали с запечёнными, у них общий свет комнаты:',missing.join(' · '))
  this.missing=missing
  box.setFromObject(model.getObjectByName(this.strip)).getSize(v);value.stripColor.value.fromArray(this.data.strip).multiplyScalar(v.x)
  value.stripAt.value.set(0,box.min.y,0,v.x/2);box.getCenter(v);value.stripAt.value.x=v.x;value.stripAt.value.z=v.z
 }
 inside(p){return this.hollows.some(box=>box.containsPoint(p))}
 // Numbers of the vertices only the screen needs. An exported file gets the model as it was built: undress it before and dress after.
 wear(geometry,name,numbers,size){
  this.worn.push({geometry,name,built:geometry.attributes[name],shown:new T.BufferAttribute(numbers,size)});geometry.setAttribute(name,this.worn.at(-1).shown)
 }
 dress(on){for(const {geometry,name,built,shown} of this.worn)if(on||built)geometry.setAttribute(name,on?shown:built);else geometry.deleteAttribute(name)}
 // Soft light from all sides for a model seen without its roof, so without lamps. outside: the light on faces that look out of the room.
 studio(light=0,outside=0){value.studio.value.set(light,outside)}
 // A part that has left its place cannot keep the light of that place: it goes over to the light of the volume. Called before every picture.
 watch(){
  const at=new T.Vector3()
  this.watched.forEach(({o,at:home},i)=>{value.opened.value[i]=smoothstep(at.setFromMatrixPosition(o.matrixWorld).distanceTo(home),.012,.12)})
 }
}
