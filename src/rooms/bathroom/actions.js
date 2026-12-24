// Inlined into scene.js by the build: X-ray, moving parts, water on click.
const clock={value:0}
function toggle(id,open){
 const m=mechanisms[id];m.target=Number(open??!m.target);m.closeAt=undefined;dirty=true
}
function settle(){for(const m of Object.values(mechanisms)){m.t=m.target;m.apply(m.t)}for(const id in films)soak(id,9);model.updateMatrixWorld(true);dirty=true}

options('light',value=>{
 const night=value==='evening'
 mode.value=night?1.15:1
 // Evening: the ceiling lamps are off, only the strips are on.
 lampLevel.value=night?0:1
 lampGlass.color.set(night?0x5d5349:led.color)
 lamps.forEach(light=>{light.intensity=night?0:1.58})
 coveLight.intensity=night?.3:.55 // the strip itself is even, without a hot spot in the middle
 stripLights.forEach(light=>{light.intensity=night?light.userData.evening:0})
 sky.intensity=night?.24:.91
 scene.environmentIntensity=night?.07:.225
 waterLight.value=night?.42:1
 dirty=true
})

// X-ray: the finish turns into ghosts with outlines, the systems behind it stay solid.
// Ghosts give way to the solid parts that touch them, otherwise the shared planes flicker.
const behind={polygonOffset:true,polygonOffsetFactor:2,polygonOffsetUnits:64}
const ghostWall=new T.MeshBasicMaterial({color:0x9fb8c9,transparent:true,opacity:.035,depthWrite:false,side:T.DoubleSide,...behind})
const ghostThing=new T.MeshBasicMaterial({color:0x9fc4dc,transparent:true,opacity:.07,depthWrite:false,...behind})
const ghostLine=new T.LineBasicMaterial({color:0x8fb6cf,transparent:true,opacity:.5})
const ghostWalls=new Set(['wall-tile','floor-tile','ceiling','hallway']),ghostThings=new Set(['door','wc-cabinet','side-shelves','worktop','vanity-shelf','washer','dryer','mirror','paper-holder','shelf-decor'])
function setXray(value){
 if(value===xray)return
 xray=value
 const on=xray!=='off'
 for(const [mesh,id] of parts){
  const wall=ghostWalls.has(id)
  if(mesh===mirror||!wall&&!ghostThings.has(id))continue
  if(on&&!mesh.userData.ghost){
   mesh.userData.finish=mesh.material;mesh.material=wall?ghostWall:ghostThing
   if(!wall&&id!=='shelf-decor'&&!mesh.userData.outline){
    mesh.userData.outline=new T.LineSegments(new T.EdgesGeometry(mesh.geometry,35),ghostLine);mesh.add(mesh.userData.outline)
   }
  }else if(!on&&mesh.userData.ghost)mesh.material=mesh.userData.finish
  mesh.userData.ghost=on
  if(mesh.userData.outline)mesh.userData.outline.visible=on
 }
 mirror.visible=!on;systems.visible=on
 for(const list of Object.values(layers))for(const o of list)o.visible=xray==='all'||layers[xray]?.includes(o)
 $('#legend').hidden=!on;$('#cross').style.bottom=$('footer').offsetHeight+2+'px'
 for(const button of document.querySelectorAll('[data-xray]'))button.setAttribute('aria-pressed',String(button.dataset.xray===xray))
 planShell.visible=planView&&!on
 scene.background=on?xrayBackground:planView?planBackground:roomBackground
 if(planView)cutWalls(planNear)
 dirty=true
}
options('xray',value=>{
 const start=xray==='off'&&value!=='off'
 setXray(value)
 if(start&&!planView)view(planName)
})

// Water. The room is simple enough to trace reflections analytically: ceiling, walls and the four lamps.
const waterLight={value:1}
const roomGLSL=`uniform float light,lampLevel;
vec3 room(vec3 p,vec3 d){
 vec3 wall=vec3(.62,.57,.51);
 if(d.y<=.02)return wall*.7*light;
 vec3 q=p+d*(2.6-p.y)/d.y;
 vec2 out2=max(abs(q.xz-vec2(0.,.02))-vec2(.9,1.42),0.);
 vec3 c=mix(vec3(.86,.83,.78),wall,smoothstep(0.,.5,length(out2)));
 float g=0.;
 g+=exp(-dot(q.xz-vec2(-.55,-.875),q.xz-vec2(-.55,-.875))/.012);g+=exp(-dot(q.xz-vec2(.55,-.32),q.xz-vec2(.55,-.32))/.012);
 g+=exp(-dot(q.xz-vec2(-.55,.84),q.xz-vec2(-.55,.84))/.012);g+=exp(-dot(q.xz-vec2(.55,.84),q.xz-vec2(.55,.84))/.012);
 return c*light+vec3(6.,5.6,5.)*g*lampLevel;
}
`
const premultiplied={transparent:true,depthWrite:false,blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor}
// Drops fly on ballistic paths. A drop is a camera-facing streak as long as its way during one film frame.
const viewHeight={value:900}
const dropMaterial=new T.ShaderMaterial({
 ...premultiplied,side:T.DoubleSide,uniforms:{clock,viewHeight,light:waterLight,lampLevel},
 vertexShader:`attribute vec3 origin,speed;attribute vec4 drop;uniform float clock,viewHeight;varying vec2 at;varying float cover;
 vec3 path(float t){return origin+speed*t+vec3(0.,-4.9*t*t,0.);}
 void main(){
  float t=fract(drop.x+clock/drop.y)*drop.y;
  vec4 a=viewMatrix*vec4(path(t),1.),b=viewMatrix*vec4(path(max(t-drop.z,0.)),1.);
  vec3 way=a.xyz-b.xyz+vec3(0.,-1e-5,0.),side=normalize(cross(way,a.xyz));
  float pixel=-2.*a.z/(projectionMatrix[1][1]*viewHeight),w=max(drop.w,.55*pixel);
  cover=min(1.,drop.w/w);at=vec2(position.x,position.y);
  gl_Position=projectionMatrix*vec4(mix(b.xyz,a.xyz,position.y)+side*position.x*w,1.);
 }`,
 fragmentShader:`uniform float light;varying vec2 at;varying float cover;
 void main(){
  float edge=1.-smoothstep(.75,1.,abs(at.x)),ends=smoothstep(0.,.35,at.y)*(1.-smoothstep(.93,1.,at.y));
  float shine=exp(-pow((at.x+.3)/.28,2.)),rim=smoothstep(.45,.85,abs(at.x));
  float a=(.10+.16*rim)*edge*ends*cover;
  vec3 c=vec3(.40,.38,.36)*a+vec3(1.,.98,.95)*shine*.62*edge*ends*cover;
  gl_FragColor=vec4(c*light,a+shine*.30*edge*ends*cover);
 }`
})
const random=(n=>()=>(n=(n*16807)%2147483647)/2147483647)(7)
const spread=a=>(random()-.5)*a
// list: [start, velocity, life, streak in seconds, half width in metres]
function drops(list){
 const geo=new T.InstancedBufferGeometry(),origin=[],speed=[],drop=[]
 geo.setAttribute('position',new T.Float32BufferAttribute([-1,0,0,1,0,0,1,1,0,-1,1,0],3));geo.setIndex([0,1,2,0,2,3])
 for(const [p,v,life,streak,width,phase=random()] of list){origin.push(...p);speed.push(...v);drop.push(phase,life,streak,width)}
 for(const [name,data,n] of [['origin',origin,3],['speed',speed,3],['drop',drop,4]])geo.setAttribute(name,new T.InstancedBufferAttribute(new Float32Array(data),n))
 geo.instanceCount=list.length
 const o=new T.Mesh(geo,dropMaterial);o.frustumCulled=false;o.visible=false;o.renderOrder=6
 o.onBeforeRender=renderer=>{const target=renderer.getRenderTarget();viewHeight.value=target?target.height:renderer.domElement.height}
 scene.add(o);return o
}
const fall=(height,v)=>(v+Math.sqrt(v*v+19.6*height))/9.8
// A jet leaves the nozzle as an unbroken thread and falls apart into drops further down.
function jet2drops(list,p,v,life,n,width){
 for(let k=0;k<4;k++)list.push([p,v,.11,.05,width*.7,k/4+random()*.05])
 for(let k=0;k<n;k++)list.push([p,[v[0]+spread(.05),v[1]+spread(.08),v[2]+spread(.05)],life,.011+random()*.009,width*(.7+random()*.7)])
}
function splash(x,z,radius,n,y,power=1){return Array.from({length:n},()=>{
 const a=random()*2*pi,r=radius*Math.sqrt(random()),b=random()*2*pi,up=(.45+random()*.75)*power,out=(.1+random()*.45)*power
 return [[x+r*Math.sin(a),y,z+r*Math.cos(a)],[out*Math.sin(b),up,out*Math.cos(b)],up/4.9,.007,.0005+random()*.0005]
})}
// The wet film: it spreads from the place of impact and runs down the slope into the slot of the drain.
const filmShader={
 vertexShader:'varying vec3 at;void main(){vec4 p=modelMatrix*vec4(position,1.);at=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}',
 fragmentShader:`uniform float clock,amount,radius,widen,way,rain,flow;uniform vec3 hit;uniform vec2 sides;varying vec3 at;
 ${roomGLSL}
 float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
 float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
 // Distance to the edge of the film, negative inside. q.y grows towards the drain.
 float shore(vec2 q){
  float r=radius*(.35+.65*amount),wobble=(noise(q*9.+3.+clock*.05)-.5)*radius*.34+(noise(q*24.)-.5)*radius*.07;
  float d=q.y<0.?length(q)-r:abs(q.x)-r-widen*q.y;
  d=max(d,q.y-mix(r,way+.2,smoothstep(0.,.55,amount)));
  return d+wobble;
 }
 float rings(vec2 q,float size,float shift){
  vec2 p=q/size+shift,i=floor(p),f=fract(p)-.5;float k=hash(i+shift),t=fract(clock*(1.5+k)+k*7.);
  i+=floor(clock*(1.5+k)+k*7.);vec2 c=(vec2(hash(i+1.7),hash(i+5.1))-.5)*.3;
  float x=(length(f-c)-t*.34)/.055;return exp(-x*x)*(1.-t)*(1.-t);
 }
 float height(vec2 q){
  float d=shore(q),film=smoothstep(0.,-.010,d),l=length(q),down=clamp(q.y/way,0.,1.);
  // Long wavelets carried by the current, finer and faster close to the drain.
  vec2 s=vec2(q.x*(1.-.25*down),q.y-clock*flow);
  float h=.0010*film+film*(.0016*noise(s*vec2(30.,13.))+.0008*noise(s*vec2(74.,30.)+9.)+.00030*noise(s*vec2(170.,75.)));
  if(rain>.5){float m=1.-smoothstep(radius*.75,radius*1.05,l);h+=film*m*.0019*(rings(q,.052,0.)+rings(q,.037,.37)+rings(q,.071,.71));}
  else{
   // Tap: a thin smooth disc around the jet, a standing ridge around it, waves behind the ridge.
   float edge=radius*.62*(1.+.045*sin(atan(q.x,q.y)*3.+clock*1.3)+.025*sin(atan(q.x,q.y)*7.-clock*2.9));
   float inside=1.-smoothstep(edge-.003,edge+.003,l);
   h=mix(h,.00035,inside)+.0011*exp(-pow((l-edge)/.0036,2.))+film*(1.-inside)*.00045*sin((l-edge)*420.-clock*26.)*exp(-(l-edge)*32.);
  }
  return h;
 }
 void main(){
  vec2 q=vec2(at.x-hit.x,(at.z-hit.z)*sign(flow2()));
  if(at.x<sides.x||at.x>sides.y)discard;
  float d=shore(q);if(d>.004)discard;
  const float e=.0012;float h=height(q);
  vec2 g=vec2(height(q+vec2(e,0.))-h,height(q+vec2(0.,e))-h)/e;g.y*=sign(flow2());
  vec3 n=normalize(vec3(-g.x,1.,-g.y)),v=normalize(cameraPosition-at),r=reflect(-v,n);r.y=abs(r.y);
  float f=.045+.955*pow(1.-clamp(dot(n,v),0.,1.),4.),wet=smoothstep(.004,-.006,d)*smoothstep(0.,.12,amount);
  // Bubbles ride on the current.
  vec2 b=vec2(q.x,q.y-clock*flow*.9)/vec2(.043,.06),bi=floor(b);float br=hash(bi+31.),bubble=0.;
  if(br>.62){float R=.0009+.0014*hash(bi+4.);float l=length((fract(b)-.2-.6*vec2(hash(bi+2.),hash(bi+8.)))*vec2(.043,.06));bubble=smoothstep(.0007,.0,abs(l-R))*.5+smoothstep(R,0.,l)*.12;}
  bubble*=smoothstep(-.012,-.03,d);
  // Slopes focus and shade the light on the stone under the water.
  float caustic=clamp((g.x*.7-g.y)*3.2,-1.,1.),slope=clamp(length(g)*1.6,0.,1.);
  vec3 c=room(at,r)*f+vec3(.9,.88,.84)*light*(bubble*.5+.20*max(caustic,0.));
  float a=clamp(.15+.12*slope+.16*max(-caustic,0.)+f*.8+bubble*.4,0.,.9);
  gl_FragColor=vec4(c*wet,a*wet);
 }`.replaceAll('flow2()','heading').replace('uniform vec2 sides;','uniform vec2 sides;uniform float heading;')
}
function wetFilm(corners,values){
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(corners.flat(),3));geo.setIndex([0,1,2,0,2,3])
 const uniforms={clock,light:waterLight,lampLevel,amount:{value:0}};for(const k in values)uniforms[k]={value:values[k]}
 const o=new T.Mesh(geo,new T.ShaderMaterial({...premultiplied,...filmShader,side:T.DoubleSide,uniforms}));o.visible=false;o.renderOrder=4;scene.add(o);return o
}
const water={},films={}
{
 const slot=-1.3595,floorY=.0012,floorFilm=(x,z,radius,widen)=>wetFilm([[-.912,floorY,slot],[.086,floorY,slot],[.086,floorY,-.45],[-.912,floorY,-.45]],
  {hit:new V(x,0,z),radius,widen,way:z-slot,rain:1,flow:.30,heading:-1,sides:new T.Vector2(-.912,.086)})
 const over=[],hand=[],hygienic=[],x=-.413,z=-.994
 for(let j=0;j<7;j++)for(let i=0;i<Math.max(1,j*6);i++){
  const a=i*pi/3/Math.max(1,j)
  jet2drops(over,[x+.022*j*Math.sin(a),2.183,z+.022*j*Math.cos(a)],[spread(.03),-1.1,spread(.03)],fall(2.18,-1.1),7,.0011)
 }
 water.overhead=[drops([...over,...splash(x,z,.17,340,.003)])];films.overhead=floorFilm(x,z,.255,.20)
 const hx=.097-.369,hz=-1.534+.132+.0525+.014
 for(let row=0;row<12;row++)for(let i=-2;i<=2;i++){
  const y=1.144-row*.0052,v=1.12
  jet2drops(hand,[hx+.0128*Math.sin(i*.27),y,hz],[Math.sin(i*.27)*.26,-.38-row*.012,v-row*.02],fall(y,-.40),6,.0007)
 }
 water.hand=[drops([...hand,...splash(hx,-.865,.10,200,.003)])];films.hand=floorFilm(hx,-.865,.17,.20)
 // The hand piece turns to the bowl, the lid opens, the spray ends inside the bowl.
 for(let k=0;k<26;k++){const a=k*2.4,r=.0022*Math.sqrt(k);jet2drops(hygienic,[.262+r*Math.cos(a),.852+r*Math.sin(a),-.472],[.80+spread(.05),.12,.36+spread(.05)],.30,4,.0006)}
 water.hygienic=[drops(hygienic)]
 // The basin slopes to the slot at the wall, the water runs back along it.
 const sx=0,sz=1.281,bottom=z=>.876+.0678*(1.44-z),top=1.0085,foot=bottom(sz)
 const profile=[];for(let i=0;i<=40;i++){const s=i/40*(top-foot),k=top-foot-s;profile.push(new T.Vector2(.0068*Math.pow(.25/(.25+19.6*s),.25)+.0045*Math.exp(-k/.0016),top-s))}
 const stream=new T.Mesh(new T.LatheGeometry(profile,32),new T.ShaderMaterial({...premultiplied,uniforms:{clock,light:waterLight,lampLevel},
  vertexShader:`uniform float clock;varying vec3 at,n;
  void main(){float s=1.0085-position.y,k=smoothstep(.03,.12,s);vec3 o=normalize(vec3(normal.x,0.,normal.z)+1e-6);
  float wave=sin(position.y*330.+clock*60.)*.6+sin(position.y*190.+clock*41.+o.x*2.)*.4;
  vec4 p=modelMatrix*vec4(position+o*wave*.00035*k,1.);p.x+=.0005*k*sin(clock*7.);
  at=p.xyz;n=normalize(normal+vec3(0.,wave*.22*k,0.));gl_Position=projectionMatrix*viewMatrix*p;}`,
  fragmentShader:`varying vec3 at,n;${roomGLSL}
  void main(){vec3 N=normalize(n),v=normalize(cameraPosition-at);float c=abs(dot(N,v)),f=.02+.98*pow(1.-c,5.);
  vec3 side=normalize(cross(vec3(0.,1.,0.),v));float s=dot(N,side);
  float shine=exp(-pow((s+.42)/.13,2.))*.60+exp(-pow((s-.62)/.09,2.))*.30,dark=.34*smoothstep(.55,.95,abs(s));
  vec3 col=room(at,reflect(-v,N))*f*.8+vec3(1.,.98,.95)*light*shine;
  gl_FragColor=vec4(col,clamp(.05+dark+f*.6+shine*.55,0.,.95));}`
 }))
 stream.position.set(sx,0,sz);stream.visible=false;stream.renderOrder=5;scene.add(stream)
 water.basin=[stream,drops(splash(sx,sz,.012,26,foot+.002,.45))]
 const up=.0009,near=.95,far=1.4445
 films.basin=wetFilm([[-.302,bottom(far)+up,far],[.302,bottom(far)+up,far],[.302,bottom(near)+up,near],[-.302,bottom(near)+up,near]],
  {hit:new V(sx,0,sz),radius:.056,widen:.42,way:far-sz,rain:0,flow:.24,heading:1,sides:new T.Vector2(-.302,.302)})
}
const flowing=new Set()
// The film spreads in about a second and drains away slower.
function soak(id,dt){
 const film=films[id],now=film.material.uniforms.amount,target=Number(flowing.has(id))
 if(now.value===target)return
 now.value=target?Math.min(1,now.value+dt/1.3):Math.max(0,now.value-dt/2.6);film.visible=now.value>0;dirty=true
}
function pour(id,on=!flowing.has(id)){
 on?flowing.add(id):flowing.delete(id)
 for(const o of water[id])o.visible=on
 if(id==='hygienic')aimHygienic(on)
 dirty=true
}
// Without a drain in the floor the spray only makes sense into the open bowl.
function aimHygienic(on){
 mechanisms['hygienic-shower'].target=Number(on)
 mechanisms.toilet.target=Number(on);mechanisms.toilet.closeAt=undefined
}
// One valve: the shower goes overhead, then to the hand shower, then off.
function shower(target){for(const id of ['overhead','hand'])pour(id,id===target)}

const actions={
 door:()=>toggle('door'),'door-handle':()=>toggle('door'),
 'wc-cabinet':()=>toggle('wc-cabinet'),'paper-holder':()=>toggle('paper-holder'),'vanity-shelf':()=>toggle('vanity-shelf'),
 washer:()=>toggle('washer'),dryer:()=>toggle('dryer'),
 toilet(){if(flowing.has('hygienic'))return pour('hygienic');toggle('toilet');if(mechanisms.toilet.target)mechanisms.toilet.closeAt=clock.value+4},
 'shower-mixer':()=>shower(flowing.has('overhead')?'hand':flowing.has('hand')?null:'overhead'),
 'overhead-shower':()=>shower(flowing.has('overhead')?null:'overhead'),'hand-shower':()=>shower(flowing.has('hand')?null:'hand'),
 'hygienic-shower':()=>pour('hygienic'),'basin-faucet':()=>pour('basin'),
 switches:press,'vent-switch':press,'flush-plate':press,
 ...Object.fromEntries(Object.keys(objects).filter(id=>id.startsWith('far-')).map(id=>[id,showCatalogue]))
}
// Plumbing parts open the card with the catalogue link on a plain click; the next click or turn closes it.
function showCatalogue(mesh){
 const id=parts.get(mesh)
 if(!pointer||id===closed)return
 fillCard(id,pointer);inspected=id;inspectedWood=selectedWood;pinned=true
 card.hidden=false;placeCard(pointer)
}
function press({userData:{key,springs}}){
 if(!key)return
 toggle(key,springs?true:undefined)
 if(springs)mechanisms[key].closeAt=clock.value+.28
}
const reacts=mesh=>mesh&&(actions[parts.get(mesh)]===press?mesh.userData.key:actions[parts.get(mesh)])
function act(mesh){if(mesh)actions[parts.get(mesh)]?.(mesh)}
function hover(){
 if(!hovering||drag||inspecting||!pointer)return
 hovering=false
 can.style.cursor=reacts(hitAt(pointer))?'pointer':''
}
function animate(dt){
 clock.value+=dt
 for(const m of Object.values(mechanisms)){
  if(m.closeAt!==undefined&&clock.value>m.closeAt){m.target=0;m.closeAt=undefined}
  if(m.t===m.target)continue
  m.t=m.target>m.t?Math.min(1,m.t+dt/m.seconds):Math.max(0,m.t-dt/m.seconds)
  m.apply(m.t*m.t*(3-2*m.t));dirty=true
 }
 for(const id in films)soak(id,dt)
 if(flowing.size)dirty=true
}
window.lightState=()=>({lamps:lamps.map(l=>l.intensity),lens:lampGlass.color.getHex(),strip:led.color.getHex(),stripLevel:mode.value,lampGlow:lampLevel.value,sky:sky.intensity,environment:scene.environmentIntensity,bounce:stripLights.map(l=>l.intensity)})
window.sceneState=()=>({open:Object.keys(mechanisms).filter(id=>mechanisms[id].t===1&&!id.startsWith('key: ')),pressed:Object.keys(mechanisms).filter(id=>mechanisms[id].t===1&&id.startsWith('key: ')).map(id=>id.slice(5)),moving:Object.values(mechanisms).some(m=>m.t!==m.target),water:[...flowing],xray})
window.settle=settle
// Turns the camera and counts the pixels that change when only the near plane moves: surfaces in one plane flicker, all others stay.
window.flicker=(yawBy=0,pitchBy=0)=>{
 const gl=R.getContext(),w=gl.drawingBufferWidth,h=gl.drawingBufferHeight,near=camera.near,from=camera.rotation.clone()
 const frame=scale=>{camera.near=near*scale;camera.updateProjectionMatrix();R.render(scene,camera);const a=new Uint8Array(w*h*4);gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,a);return a}
 camera.rotation.y+=yawBy;camera.rotation.x+=pitchBy
 const a=frame(1),b=frame(1.02);let count=0
 for(let i=0;i<a.length;i+=4)if(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])>14)count++
 camera.near=near;camera.rotation.copy(from);camera.updateProjectionMatrix();dirty=true
 return count/(w*h)
}
