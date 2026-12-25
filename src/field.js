// Ready pictures of a room, taken all around from a few points and laid onto the exact shape of the room.
// In a point the screen shows the picture itself. Between the points every pixel is put together from the pictures that see it.
// A camera at rest gets the same frame many times over, each time moved by a part of a pixel: see refine.
// A mirror is a window into the same room reflected in its plane: the pictures already hold the right reflection.
// The files are made by scripts/field.mjs.
import * as T from 'three'
import {MeshoptDecoder} from 'three/examples/jsm/libs/meshopt_decoder.module.js'

// The six sides of a picture have equal pixels per degree (EAC). A camera turned to one side of the world sees it the other way round than a cube map: x is flipped.
const common=`precision highp float;precision highp samplerCube;
uniform vec3 eye;uniform vec4 rect;uniform float plane,pixel;
vec3 warp(vec3 d){d.x=-d.x;d/=max(abs(d.x),max(abs(d.y),abs(d.z)));return atan(d)*1.2732395447;}
// How far from the edge of the mirror the line between two places passes through it, in metres. Below zero it misses the mirror.
float inMirror(vec3 from,vec3 to){
 vec3 d=to-from;if(d.z<=0.||to.z<plane+.0005)return -1.;
 vec2 m=from.xy+d.xy*(plane-from.z)/d.z,gap=min(m-rect.xy,rect.zw-m);return min(gap.x,gap.y);
}`
// Both passes over the shape must give the same depth to the last bit.
const vertexShader='invariant gl_Position;centroid varying vec3 at;varying vec3 whole;void main(){vec4 w=modelMatrix*vec4(position,1.);at=whole=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}'
// Banding of 8 bits disappears under noise of one step.
const finish='gl_FragColor=vec4(color,alpha);\n#include <colorspace_fragment>\ngl_FragColor.rgb+=(fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5)*noise;'
// A picture smaller than the screen stays crisp: Catmull-Rom from five samples instead of the soft filter of the graphics card.
const crisp=`vec3 crisp(samplerCube map,vec3 p,float width){
 vec3 a=abs(p),major=a.x>=a.y&&a.x>=a.z?vec3(1.,0.,0.):a.y>=a.z?vec3(0.,1.,0.):vec3(0.,0.,1.),u=major.x>0.?vec3(0.,1.,0.):vec3(1.,0.,0.),v=1.-major-u;
 vec3 at=(p*.5+.5)*width,f=fract(at-.5),c=at-f;
 vec3 w0=f*(-.5+f*(1.-.5*f)),w3=f*f*(.5*f-.5),w2=f*(.5+f*(2.-1.5*f)),mid=1.-w0-w3,near=(c-1.)/width*2.-1.,far=(c+2.)/width*2.-1.,both=(c+w2/mid)/width*2.-1.;
 float mu=dot(mid,u),mv=dot(mid,v),l=dot(w0,u)*mv,r=dot(w3,u)*mv,b=dot(w0,v)*mu,t=dot(w3,v)*mu,m=mu*mv;
 vec3 base=p*major,cu=both*u,cv=both*v;
 return max(vec3(0.),(textureLod(map,base+cu+cv,0.).rgb*m+textureLod(map,base+near*u+cv,0.).rgb*l+textureLod(map,base+far*u+cv,0.).rgb*r+textureLod(map,base+cu+near*v,0.).rgb*b+textureLod(map,base+cu+far*v,0.).rgb*t)/(l+r+b+t+m));
}
// lod counts from the size at which a pixel of the picture covers a pixel of the screen.
vec3 look(samplerCube map,vec3 p,float lod,float width){
 float own=clamp(1.-lod*3.,0.,1.);
 return own<1.?mix(textureLod(map,p,max(0.,lod)).rgb,own>0.?crisp(map,p,width):vec3(0.),own):crisp(map,p,width);
}`

// The picture of a view, taken through a lens from its place: sharper than the pictures all around. Outside its frame they go on.
const through=`uniform vec3 place;uniform mat3 toLens;uniform sampler2D view;uniform vec4 lens;uniform vec2 dots;uniform float share;
vec3 crisp(vec2 p){
 vec2 at=p*dots,f=fract(at-.5),c=at-f,w0=f*(-.5+f*(1.-.5*f)),w3=f*f*(.5*f-.5),w2=f*(.5+f*(2.-1.5*f)),mid=1.-w0-w3,near=(c-1.)/dots,far=(c+2.)/dots,both=(c+w2/mid)/dots;
 float l=w0.x*mid.y,r=w3.x*mid.y,b=w0.y*mid.x,t=w3.y*mid.x,m=mid.x*mid.y;
 return max(vec3(0.),(textureLod(view,both,0.).rgb*m+textureLod(view,vec2(near.x,both.y),0.).rgb*l+textureLod(view,vec2(far.x,both.y),0.).rgb*r+textureLod(view,vec2(both.x,near.y),0.).rgb*b+textureLod(view,vec2(both.x,far.y),0.).rgb*t)/(l+r+b+t+m));
}
// Part of the pixel the view takes. p becomes its place in the picture, from the top left corner.
float framed(vec3 direction,out vec2 p){
 vec3 d=toLens*direction;p=(d.xy/max(-d.z,1e-4)-lens.zw)/lens.xy;vec2 rim=1.-smoothstep(vec2(.94,.985),vec2(1.),abs(p));p=vec2(p.x,-p.y)*.5+.5;
 return d.z<0.?rim.x*rim.y*share:0.;
}
vec3 lensed(vec2 p){float lod=log2(dots.y*pixel/(2.*lens.y))-still,own=clamp(1.-lod*3.,0.,1.);return own<1.?mix(textureLod(view,p,max(0.,lod)).rgb,own>0.?crisp(p):vec3(0.),own):crisp(p);}`

const each=(count,body)=>Array.from({length:count},(_,i)=>body.replaceAll('#',i)).join('\n')
const blendShader=count=>`${common}
centroid varying vec3 at;varying vec3 whole;
uniform vec3 station[${count}];uniform float ready[${count}],density[${count}],width[${count}],alpha,debug,noise,still,turned;
uniform samplerCube picture[${count}],seen[${count}];
${crisp}
${through}
const vec2 ring[4]=vec2[4](vec2(1.,.4),vec2(-.4,1.),vec2(-1.,-.4),vec2(.4,-1.));
vec3 normal;float grain;
// How far the plane of this pixel lies in a direction next to the direction to the pixel.
float reach(vec3 v,float d,vec3 t){float k=dot(normal,v)/dot(normal,t);return k>0.?clamp(k,d*.94,d*1.06):d*1.06;}
float slack(float d){return .004+.0025*d;}
// The nearest surface in a direction: x directly, y through the mirror. What stands in front of the mirror hides the reflection.
float found(vec2 s,vec3 from,vec3 t){
#if THROUGH
 float k=(plane-from.z)/t.z;return s.x<k-slack(k)?s.x:s.y;
#else
 return s.x;
#endif
}
// Part of four directions around the given one in which the point sees this very surface and nothing in front of it.
// They stand on a ring or, with loose=1, anywhere inside it: from pixel to pixel at other places, so that the part changes without steps.
float visible(samplerCube map,vec3 from,vec3 v,float d,float radius,float loose){
 vec3 n=v/d,side=normalize(cross(n,abs(n.y)<.9?vec3(0.,1.,0.):vec3(1.,0.,0.))),up=cross(n,side);float sum=0.,e=slack(d),turn=grain*1.5708*max(loose,still),c=cos(turn),s=sin(turn);
 for(int k=0;k<4;k++){
  vec2 o=mat2(c,s,-s,c)*ring[k]*radius*mix(1.,sqrt(fract(grain*7.+float(k)*.25)),loose);vec3 t=n+side*o.x+up*o.y;
  sum+=smoothstep(-e,-e*.4,found(textureLod(map,t,0.).rg,from,t)-reach(v,d,t));
 }
 return sum*.25;
}
// A gap no point looks into takes the colour of the same surface next to it.
vec4 beside(samplerCube map,samplerCube colors,vec3 from,vec3 v,float d,float lod){
 vec3 n=v/d,side=normalize(cross(n,abs(n.y)<.9?vec3(0.,1.,0.):vec3(1.,0.,0.))),up=cross(n,side);vec4 sum=vec4(0.);float e=slack(d),turn=grain*1.5708,c=cos(turn),s=sin(turn);
 for(int r=0;r<6;r++){
  float radius=.0025*exp2(float(r));
  for(int k=0;k<4;k++){vec2 o=mat2(c,s,-s,c)*ring[k];vec3 t=n+(side*o.x+up*o.y)*radius;
   float gap=abs(found(textureLod(map,t,0.).rg,from,t)-reach(v,d,t));
   sum+=vec4(textureLod(colors,warp(t),max(0.,lod)+1.).rgb,1.)*(1.-smoothstep(e,e*2.5,gap))/pow(radius,4.);}
 }
 return sum;
}
void main(){
 // The side walls go on behind the mirror and lie in one plane with their own reflection.
 if((inMirror(eye,at)>0.)!=(THROUGH==1))discard;
 grain=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+turned);
 vec3 toEye=at-eye,color=vec3(0.);float de=length(toEye);vec3 e=toEye/de;
 vec2 p;float over=share>0.?framed(at-place,p):0.;if(over<1.){
 normal=normalize(cross(dFdx(whole),dFdy(whole)));
 float facing=max(abs(dot(normal,e)),.05),w[${count}],k[${count}],h[${count}],best=0.,most=0.,first=0.;
 ${each(count,`{
  vec3 v=at-station[#];float d=length(v);vec3 n=v/d;w[#]=k[#]=h[#]=0.;
  // Next to its edges a picture holds a mix of both sides: such a place is left to the other pictures.
  float inside=THROUGH==1?inMirror(station[#],at)*density[#]/d:1.;if(THROUGH==1&&inside>0.)inside=max(1e-4,smoothstep(EDGE,EDGE*4.,inside));
  if(ready[#]>0.&&inside>0.){
   float away=1.-dot(n,e),far=max(0.,log2(d/de)),c=max(abs(dot(normal,n)),.03);
   w[#]=ready[#]*inside/pow(2e-5+away+FAR*far*min(1.,away*200.),SHARP)*mix(1.,min(1.,c/facing),min(1.,away*400.));
   if(w[#]>0.){float s=found(textureLod(seen[#],v,0.).rg,station[#],n);w[#]*=smoothstep(-6.,-2.,(s-d)/slack(d)*c)+1e-7;}
   best=max(best,w[#]);
  }
 }`)}
 // k: the smooth share of a picture among pictures that agree. h: its chance to win where they do not.
 ${each(count,`if(w[#]>best*NEED){
  vec3 v=at-station[#];float d=length(v),near=visible(seen[#],station[#],v,d,EDGE/density[#],0.),wide=near>0.?visible(seen[#],station[#],v,d,.014,1.):0.;
  near*=near;k[#]=w[#]*near*near;h[#]=k[#]*(.05+wide*wide);k[#]*=.001+pow(max(0.,wide*2.-1.),1.5);most=max(most,k[#]);first=max(first,h[#]);
 }`)}
 if(most>best*RIM){
  // Pictures that agree are mixed. Two pictures of one shiny thing never do: there the best one takes the place almost alone.
  vec3 c[${count}],top=vec3(0.);vec4 soft=vec4(0.),hard=vec4(0.);float agree=1.;
  ${each(count,`if(max(k[#]/most,h[#]/first)>.02){
   vec3 v=at-station[#];float d=length(v),lod=log2(density[#]*pixel*de/d)-still;
   c[#]=still>0.?look(picture[#],warp(v),lod,width[#]):textureLod(picture[#],warp(v),max(0.,lod)).rgb;if(h[#]==first)top=c[#];
  }`)}
  ${each(count,`if(max(k[#]/most,h[#]/first)>.02){float r=h[#]/first;vec3 gap=sqrt(c[#])-sqrt(top);agree=min(agree,mix(1.,exp(-dot(gap,gap)*STRICT),smoothstep(.02,.3,r)));soft+=vec4(c[#],1.)*k[#]/most;hard+=vec4(c[#],1.)*pow(r,ALONE);}`)}
  color=mix(hard.rgb/hard.a,soft.rgb/soft.a,agree);
 }else{
  // What no picture shows through the mirror is taken from the place on the mirror itself. In a shallow crack, or one seen at a sharp angle, the edge in front of it goes on.
  vec4 near=vec4(0.),blur=vec4(0.);vec3 front=vec3(0.);float depth=1e3;vec3 spot=THROUGH==1?eye+toEye*((plane-eye.z)/toEye.z):at;
  ${each(count,`if(ready[#]>0.){vec3 v=at-station[#];float d=length(v),lod=log2(density[#]*pixel*de/d);
   if(w[#]>0.){near+=beside(seen[#],picture[#],station[#],v,d,lod);float s=d-found(textureLod(seen[#],v,0.).rg,station[#],v/d);if(s<depth){depth=s;front=textureLod(picture[#],warp(v),max(0.,lod)).rgb;}}
   blur+=vec4(textureLod(picture[#],warp(spot-station[#]),max(0.,lod)+4.).rgb,1.);}`)}
  color=near.a>0.?near.rgb/near.a:blur.rgb/blur.a*(THROUGH==1?1.:.6);
  color=mix(color,front,smoothstep(.01,.03,depth)*(1.-smoothstep(.08,.16,depth)*smoothstep(.15,.35,facing)));
  if(debug>.5)color=depth<.07?vec3(0.,0.,1.):near.a>0.?vec3(0.,1.,0.):vec3(1.,0.,1.);
 }}
 if(over>0.)color=mix(color,lensed(p),over);
 ${finish}
}`
const cutShader=`${common}centroid varying vec3 at;void main(){if((inMirror(eye,at)>0.)!=(THROUGH==1))discard;gl_FragColor=vec4(0.);}`
// In a point the direction of a pixel is all it takes. Between the points the same sheet lies behind everything and shows through the hairline gaps of the shape:
// there the direction from the nearest point is found by the distances around it.
const directVertex='varying vec2 spot;void main(){spot=position.xy;gl_Position=vec4(position.xy,1.,1.);}'
const directShader=`${common}
varying vec2 spot;uniform mat4 fromScreen;uniform mat3 toWorld;uniform vec3 station;uniform samplerCube picture,seen;uniform float density,width,alpha,noise,still;
${crisp}
${through}
void main(){
 vec4 q=fromScreen*vec4(spot,.5,1.);vec3 d=q.xyz/q.w,world=normalize(toWorld*d),color=vec3(0.),away=eye-station,v=world;d/=-d.z;
 for(int i=0;i<5;i++)v=away+world*max(.01,dot(normalize(v)*textureLod(seen,v,0.).r-away,world));
 vec2 p;float over=share>0.?framed(world,p):0.;
 if(over<1.)color=look(picture,warp(v),log2(density*pixel/pow(dot(d,d),.75))-still,width);
 if(over>0.)color=mix(color,lensed(p),over);
 ${finish}
}`
const showShader=`varying vec2 spot;uniform sampler2D sum;uniform float alpha,noise;void main(){vec3 color=texelFetch(sum,ivec2(gl_FragCoord.xy),0).rgb;${finish}}`
// Distances around a point: the nearest surface wins, whatever the order.
const seenShader=`${common}centroid varying vec3 at;
void main(){
 if(THROUGH==1&&inMirror(eye,at)<=0.)discard;
 float d=distance(at,eye);gl_FragColor=THROUGH==1?vec4(100.,d,0.,1.):vec4(d,100.,0.,1.);
}`

export async function get(url){
 const answer=await fetch(url)
 if(!answer.ok)throw new Error(answer.status+' '+url)
 return answer
}

export class Field{
 // points: {name:[x,y,z]}, mirror: {z,rect:[x0,y0,x1,y1]}
 constructor(renderer,{stations,mirror},{depth=1024}={}){
  this.renderer=renderer;this.names=Object.keys(stations);this.points=this.names.map(name=>new T.Vector3(...stations[name]));this.depth=depth
  const count=this.names.length,shared=this.uniforms={
   eye:{value:new T.Vector3()},rect:{value:new T.Vector4(...mirror.rect)},plane:{value:mirror.z},pixel:{value:.001},alpha:{value:1},debug:{value:0},noise:{value:1/255},still:{value:0},turned:{value:0},
   place:{value:new T.Vector3()},toLens:{value:new T.Matrix3()},view:{value:null},lens:{value:new T.Vector4()},dots:{value:new T.Vector2()},share:{value:0},
   station:{value:this.points},ready:{value:Array(count).fill(0)},density:{value:Array(count).fill(1)},width:{value:Array(count).fill(1)},picture:{value:Array(count).fill(null)},seen:{value:Array(count).fill(null)}
  }
  const material=(fragmentShader,through,more)=>new T.ShaderMaterial({vertexShader,fragmentShader,side:T.DoubleSide,transparent:true,defines:{THROUGH:through,SHARP:'1.5',EDGE:'2.',ALONE:'3.',STRICT:'400.',NEED:'.02',RIM:'1e-5',FAR:'.015'},uniforms:shared,...more})
  const colors=blendShader(count)
  this.scene=new T.Scene();this.around=new T.Scene();this.screen=new T.Scene();this.screen.matrixWorldAutoUpdate=false
  this.plane=mirror.z;this.shapes=[]
  for(const through of [0,1]){
   const add=(scene,look,order)=>{const mesh=new T.Mesh(undefined,look);mesh.frustumCulled=false;mesh.renderOrder=order;mesh.userData.through=through;scene.add(mesh);this.shapes.push(mesh);return mesh}
   add(this.scene,material(cutShader,through,{colorWrite:false}),0)
   add(this.scene,material(colors,through,{depthWrite:false,depthFunc:T.EqualDepth}),1)
   add(this.around,material(seenShader,through,{depthTest:false,depthWrite:false,blending:T.CustomBlending,blendEquation:T.MinEquation}),0)
  }
  this.direct=new T.ShaderMaterial({vertexShader:directVertex,fragmentShader:directShader,transparent:true,depthWrite:false,uniforms:{
   ...shared,fromScreen:{value:new T.Matrix4()},toWorld:{value:new T.Matrix3()},station:{value:new T.Vector3()},picture:{value:null},seen:{value:null},density:{value:1},width:{value:1}
  }})
  const triangle=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3))
  this.average=new T.ShaderMaterial({vertexShader:directVertex,fragmentShader:showShader,transparent:true,depthTest:false,depthWrite:false,uniforms:{sum:{value:null},alpha:{value:1},noise:shared.noise}})
  this.result=new T.Scene();this.result.matrixWorldAutoUpdate=false
  for(const [scene,look] of [[this.scene,this.direct],[this.screen,this.direct],[this.result,this.average]]){const sheet=new T.Mesh(triangle,look);sheet.frustumCulled=false;sheet.renderOrder=.5;scene.add(sheet)}
 }
 async shape(url){
  const [data]=await Promise.all([get(url).then(r=>new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()),MeshoptDecoder.ready])
  const [n,k,a,b]=new Uint32Array(data,0,4),[x,y,z,step]=new Float32Array(data,16,4),places=new Uint8Array(n*8),index=new Uint8Array(k*4)
  MeshoptDecoder.decodeVertexBuffer(places,n,8,new Uint8Array(data,32,a));MeshoptDecoder.decodeIndexBuffer(index,k,4,new Uint8Array(data,32+a,b))
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.BufferAttribute(new Uint16Array(places.buffer),4));geometry.setIndex(new T.BufferAttribute(new Uint32Array(index.buffer),1))
  for(const mesh of this.shapes){
   const {through}=mesh.userData
   mesh.geometry=geometry;mesh.position.set(x,y,through?2*this.plane-z:z);mesh.scale.set(step,step,through?-step:step)
  }
  this.geometry=geometry
 }
 // Gets the shaders ready while the picture of another scene stays on the screen. Needs the shape.
 async compile(camera,scene){
  const {renderer}=this,target=distances(8),sum=sheet(8,8),ready=[],into=(place,...scenes)=>{renderer.setRenderTarget(place);for(const scene of scenes)ready.push(renderer.compileAsync(scene,camera))}
  into(target,this.around);into(sum,this.scene,this.screen);into(null,this.scene,this.screen,this.result)
  await Promise.all(ready);target.dispose()
  // The very first draw into each kind of target still holds the page for a third of a second. Here nobody sees it: on the screen it draws nothing.
  const auto=renderer.autoClear;this.uniforms.alpha.value=0
  renderer.setRenderTarget(sum);renderer.render(this.scene,camera);renderer.setRenderTarget(null);await frame()
  renderer.render(scene,camera);renderer.autoClear=false;renderer.clearDepth();renderer.render(this.scene,camera);renderer.autoClear=auto
  sum.dispose();await frame()
 }
 // Which surfaces a point sees: once per point, a few milliseconds.
 look(i){
  const {renderer,uniforms}=this
  if(uniforms.seen.value[i])return
  const target=distances(this.depth)
  const camera=new T.CubeCamera(.02,20,target),color=renderer.getClearColor(new T.Color()),alpha=renderer.getClearAlpha(),auto=renderer.autoClear
  camera.position.copy(this.points[i]);uniforms.eye.value.copy(this.points[i])
  renderer.setClearColor(new T.Color(100,100,0),1);renderer.autoClear=true
  camera.update(renderer,this.around)
  renderer.setClearColor(color,alpha);renderer.autoClear=auto
  uniforms.seen.value[i]=target.texture;(this.targets??=[]).push(target)
 }
 // Gives the memory of the graphics card back until the next look.
 rest(){for(const target of this.targets??[])target.dispose();this.sum?.dispose();this.targets=this.sum=undefined;this.uniforms.seen.value.fill(null);this.uniforms.picture.value=this.points.map(()=>null);this.uniforms.view.value=null;this.direct.uniforms.picture.value=this.direct.uniforms.seen.value=null}
 // The point the place lies in, or -1.
 at(place){return this.points.findIndex(p=>p.distanceToSquared(place)<1e-10)}
 // Whether the picture of a view fills the whole screen: then the pictures all around change nothing on it.
 filled(camera,{place,lens:{yaw,half,to}}){
  const corner=new T.Vector3(),turned=new T.Matrix4().makeRotationY(-yaw)
  return place.distanceToSquared(camera.position)<1e-10&&[-1,1].every(x=>[-1,1].every(y=>{
   const {x:a,y:b,z}=corner.set(x,y,.5).unproject(camera).sub(place).applyMatrix4(turned)
   return z<0&&Math.abs(a/-z-to[0])<half[0]*.94&&Math.abs(b/-z-to[1])<half[1]*.985
  }))
 }
 // Draws a look over the current picture. look: {pictures, ready}, both by the number of the point, and view: the picture of a view with its place and lens.
 draw(camera,look,alpha=1){
  const {renderer,uniforms}=this,height=renderer.getDrawingBufferSize(new T.Vector2()).y,auto=renderer.autoClear
  camera.updateMatrixWorld()
  uniforms.eye.value.setFromMatrixPosition(camera.matrixWorld);uniforms.alpha.value=alpha
  uniforms.pixel.value=2/camera.projectionMatrix.elements[5]/height
  // The grain between two pictures moves from frame to frame, the eye sees its average.
  if(!uniforms.still.value)uniforms.turned.value=(uniforms.turned.value+.618034)%1
  renderer.autoClear=false
  const {direct}=this,away=this.points.map((p,i)=>look.ready[i]?p.distanceTo(uniforms.eye.value):Infinity),near=away.indexOf(Math.min(...away)),picture=look.pictures[near]
  direct.uniforms.station.value=this.points[near];direct.uniforms.picture.value=picture;direct.uniforms.seen.value=uniforms.seen.value[near];direct.uniforms.density.value=density(picture);direct.uniforms.width.value=picture.userData.width
  direct.uniforms.fromScreen.value.copy(camera.projectionMatrixInverse);direct.uniforms.toWorld.value.setFromMatrix4(camera.matrixWorld)
  // The picture of a view gives way within the first two centimetres of a walk.
  const {view}=look,share=view?1-T.MathUtils.smoothstep(uniforms.eye.value.distanceTo(view.place),0,.02):0
  uniforms.share.value=share;uniforms.view.value=share?view.picture:null
  if(share){
   const {picture,lens:{yaw,half,to}}=view,{width,height}=picture.userData
   uniforms.place.value.copy(view.place);uniforms.lens.value.set(...half,...to);uniforms.dots.value.set(width,height);uniforms.toLens.value.setFromMatrix4(new T.Matrix4().makeRotationY(-yaw))
  }
  renderer.clearDepth()
  if(this.at(uniforms.eye.value)===near)renderer.render(this.screen,camera)
  else{
   uniforms.picture.value=look.pictures;uniforms.ready.value=look.ready;uniforms.density.value=look.pictures.map(picture=>picture?density(picture):1);uniforms.width.value=look.pictures.map(picture=>picture?.userData.width??1)
   renderer.render(this.scene,camera)
  }
  renderer.autoClear=auto
 }
 // While the camera stands still every call adds one more sample of the same frame, moved by a part of a pixel.
 // The average has the full detail of the pictures and clean edges. show tells how much of it goes over the frame on the screen.
 refine(camera,look,n,show=1){
  const {renderer,uniforms}=this,{x,y}=renderer.getDrawingBufferSize(new T.Vector2()),{projectionMatrix:p,projectionMatrixInverse:q}=camera,kept=p.clone(),part=k=>(n*k+.5)%1-.5
  if(this.sum?.width!==x||this.sum.height!==y){this.sum?.dispose();this.sum=sheet(x,y)}
  p.elements[8]+=2*part(.7548777)/x;p.elements[9]+=2*part(.5698403)/y;q.copy(p).invert()
  uniforms.still.value=1;uniforms.noise.value=0;uniforms.turned.value=n*.618034%1
  renderer.setRenderTarget(this.sum);this.draw(camera,look,1/(n+1));renderer.setRenderTarget(null)
  uniforms.still.value=0;uniforms.noise.value=1/255
  p.copy(kept);q.copy(p).invert()
  if(!show)return
  const {average}=this,auto=renderer.autoClear;average.uniforms.sum.value=this.sum.texture;average.uniforms.alpha.value=show
  renderer.autoClear=false;renderer.render(this.result,camera);renderer.autoClear=auto
 }
 dispose(){
  this.rest();this.geometry?.dispose();for(const mesh of this.shapes)mesh.material.dispose();this.direct.dispose();this.average.dispose()
 }
}
const distances=size=>new T.WebGLCubeRenderTarget(size,{type:T.HalfFloatType,format:T.RGFormat,minFilter:T.LinearFilter,magFilter:T.LinearFilter,generateMipmaps:false,depthBuffer:false})
const sheet=(w,h)=>new T.WebGLRenderTarget(w,h,{type:T.HalfFloatType,minFilter:T.NearestFilter,magFilter:T.NearestFilter,generateMipmaps:false})
const density=picture=>picture.userData.width/(Math.PI/2)
const frame=()=>new Promise(requestAnimationFrame)

// One file holds the six sides of a picture all around or the one picture of a view. progress gets the bytes as they arrive, moving tells whether the camera is on its way.
export async function loadPicture(renderer,url,progress,moving){
 const answer=await get(url),parts=[]
 for(const reader=answer.body.getReader();;){
  const {done,value}=await reader.read()
  if(done)break
  parts.push(value);progress?.(value.length)
 }
 const data=await new Blob(parts).arrayBuffer(),sizes=[...new Uint32Array(data,0,6)].filter(Boolean);let at=24
 const images=await Promise.all(sizes.map(size=>createImageBitmap(new Blob([data.slice(at,at+=size)],{type:'image/avif'}),{premultiplyAlpha:'none',colorSpaceConversion:'none'})))
 // One picture at a time, whatever else is on its way.
 return line=line.catch(()=>{}).then(()=>upload(renderer,images,moving))
}
let line=Promise.resolve()
// The graphics card takes a big picture with a stop, so it goes there in strips: 4 MB per frame, only 1 MB while the camera moves.
async function upload(renderer,images,moving){
 const gl=renderer.getContext(),{state,properties}=renderer,around=images.length>1,kind=around?gl.TEXTURE_CUBE_MAP:gl.TEXTURE_2D,texture=gl.createTexture(),{width,height}=images[0]
 state.bindTexture(kind,texture);gl.texStorage2D(kind,Math.log2(Math.max(width,height))+1|0,gl.SRGB8_ALPHA8,width,height)
 for(const [name,value] of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(kind,name,value)
 for(const [side,image] of images.entries()){
  for(let y=0,rows;y<height;y+=rows){
   await frame()
   rows=Math.min(height-y,2**(moving?.()?18:20)/width|0);state.bindTexture(kind,texture)
   for(const [name,value] of [[gl.UNPACK_FLIP_Y_WEBGL,false],[gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false],[gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,gl.NONE],[gl.UNPACK_SKIP_ROWS,y]])state.pixelStorei(name,value)
   gl.texSubImage2D(around?gl.TEXTURE_CUBE_MAP_POSITIVE_X+side:kind,0,0,y,width,rows,gl.RGBA,gl.UNSIGNED_BYTE,image)
   state.pixelStorei(gl.UNPACK_SKIP_ROWS,0)
  }
  image.close()
 }
 await frame()
 state.bindTexture(kind,texture);gl.generateMipmap(kind);state.unbindTexture()
 // three takes the texture as it is.
 const picture=around?new T.CubeTexture():new T.Texture()
 Object.assign(picture.userData,{width,height});properties.get(picture).__webglTexture=texture;picture.addEventListener('dispose',()=>gl.deleteTexture(texture))
 return picture
}
