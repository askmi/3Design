// «Реализм»: the bathroom shown with ready pictures from Blender Cycles instead of the live scene.
// The scene stays underneath. It gives the first picture, the cards of objects and the way back.
import * as T from 'three'
import {Field,loadPicture} from '../../field.js'
const {clamp,lerp}=T.MathUtils,degree=Math.PI/180
const angles=[30,70],usual=62,speed=.8
// Up to this tilt the frame slides over an upright camera, so vertical lines stay vertical. Only beyond it the camera leans.
const slide=.32,upright=pitch=>slide*Math.tanh(pitch/slide)
const ease=k=>k*k*k*(k*(k*6-15)+10)
const turn=(from,to)=>from+Math.atan2(Math.sin(to-from),Math.cos(to-from))
// Phones and computers short of memory keep only the nearest picture in full size.
const modest=matchMedia('(pointer:coarse)').matches||navigator.deviceMemory<8
// A camera at rest: how many times its frame is drawn to reach the full sharpness.
const samples=modest?12:24
// The way in and out of the shower goes around its wall.
const inShower=p=>p.z<-.54,corner={x:-.42,z:-.3}

export class Realism{
 // room: what the live scene lends. files: addresses from the build and the views of the menu: place, subject, angle.
 // The views left out there need the live scene.
 constructor(room,files,button){
  Object.assign(this,{room,files,button,on:false,level:0,light:'day',spin:[0,0],pace:[0,0],touches:new Map(),held:new Map(),bytes:new Map(),busy:new Set(),cubes:new Set()})
  this.camera=room.camera
  // Some views have a picture of their own. The rest of the places are points with pictures all around.
  this.views=files.views;const own=Object.values(this.views).map(view=>view.still),{mirror}=files
  this.field=new Field(room.renderer,{mirror,stations:Object.fromEntries(Object.entries(files.stations).filter(([name])=>!own.includes(name)))},{depth:modest?512:1024})
  // Pictures lost with the graphics card come back at the next click.
  room.canvas.addEventListener('webglcontextlost',()=>this.quit())
  for(const option of document.querySelectorAll('[data-light]'))option.addEventListener('click',()=>this.setLight(option.dataset.light))
 }
 toggle(){this.on&&!this.leaving?this.leave():this.enter()}

 // In and out
 enter(){
  const {room}=this
  if(!this.on){
   room.calm();const {views}=this
   this.locked=[...document.querySelectorAll('.scene-tools>button[data-live]')].filter(b=>!b.disabled);for(const b of this.locked)b.disabled=true
   if(!views[room.viewname()])room.view('Умывальник')
   this.back=room.pose();this.back.size=this.size=size(room.canvas);this.chosen=undefined
   this.pose={...plain,...this.back}
   this.hands=Object.keys(hands).map(name=>[name,room.canvas[name]]);for(const name in hands)room.canvas[name]=e=>this[hands[name]](e)
   this.on=true;this.light=document.querySelector('[data-light][aria-pressed=true]').dataset.light
  }
  this.leaving=false
  this.button.setAttribute('aria-pressed','true');document.body.classList.add('realism')
  // An untouched view keeps its subject, a camera moved by hand keeps its direction.
  if(this.untouched())this.show(this.back.name)
  else{const near=this.nearest();this.goal=undefined;this.glide({...this.pose,...xyz(this.field.points[near])},usual)}
  this.load()
 }
 leave(){
  const {room}=this
  this.leaving=true;this.button.setAttribute('aria-pressed','false');this.progress()
  // The scene places its own camera, the way there is played from here.
  const from=this.pose
  this.on=false
  this.home()
  const to=room.pose()
  this.on=true
  this.glide({...plain,...to},undefined,()=>this.quit(),from)
 }
 // The live scene takes over at once.
 quit(){
  if(!this.on)return
  const {room}=this
  this.on=this.leaving=false;this.level=0;this.way=undefined;this.touches.clear();this.spin=[0,0];this.pace=[0,0]
  for(const [name,hand] of this.hands)room.canvas[name]=hand
  for(const b of this.locked)b.disabled=false
  this.button.setAttribute('aria-pressed','false');document.body.classList.remove('realism');this.progress()
  this.home()
  // Pictures take up to a gigabyte of the graphics card, their files stay in the cache of the browser.
  this.look=this.next=this.newest=this.sight=undefined;this.held.clear();this.tidy();this.field.rest()
 }
 // Where the live scene goes on: the view chosen here or the very place it was left at.
 home(){
  const {room,back}=this
  if(this.chosen)return room.view(this.chosen)
  room.restore(back);if(back.size!==size(room.canvas))room.resize()
 }
 // The menu of views calls this first. False sends the view to the live scene.
 view(name){
  if(!this.on)return false
  if(!this.views[name]){this.quit();return false}
  if(this.leaving)return false
  this.chosen=name;this.show(name)
  for(const b of document.querySelectorAll('#views button'))b.classList.toggle('on',b.textContent===name)
  return true
 }

 untouched(){
  const [x,y,z,a,b,c]=this.room.positions[this.back.name],to=this.aimed({x,y,z},[a,b,c])
  return Math.hypot(x-this.back.x,y-this.back.y,z-this.back.z,to.yaw-this.back.yaw,to.pitch-this.back.pitch)<.002
 }

 // Camera
 show(name){const {at:[x,y,z],to,angle,...lines}=this.views[name];this.goal=name;this.glide(this.aimed({x,y,z},to,lines),angle);this.load()}
 // straight: the frame slides over an upright camera however low it looks. square: it slides sideways too, over a camera square to the wall.
 aimed(point,[a,b,c],{square,straight}={}){
  const yaw=Math.atan2(point.x-a,point.z-c),pitch=Math.atan2(b-point.y,Math.hypot(a-point.x,c-point.z)),quarter=Math.PI/2
  return {...xyz(point),yaw,pitch,slide:1,side:square?yaw-Math.round(yaw/quarter)*quarter:0,rise:square||straight?pitch-upright(pitch):0}
 }
 byDistance({x,y,z}=this.pose){const at=new T.Vector3(x,y,z),away=this.field.points.map(p=>p.distanceTo(at));return away.map((_,i)=>i).sort((a,b)=>away[a]-away[b])}
 nearest(place){return this.byDistance(place)[0]}
 // The angle is measured across the shorter side, a tall screen gets a taller picture.
 fovOf(angle){return 2*Math.atan(Math.tan(angle*degree/2)*Math.max(1,.878*this.room.canvas.clientHeight/this.room.canvas.clientWidth))/degree}
 glide(to,angle,done,from=this.pose){
  if(angle)this.angle=this.wanted=angle
  const far=Math.hypot(to.x-from.x,to.y-from.y,to.z-from.z),turned=Math.abs(turn(from.yaw,to.yaw)-from.yaw)
  const via=inShower(from)!==inShower(to)&&Math.max(from.x,to.x)>-.15&&corner,stays=far+turned<.001&&Math.abs((angle?this.fovOf(angle):to.fov)-from.fov)<.1
  this.pose={...from};this.spin=[0,0];this.pace=[0,0]
  this.way={via,from:{...from},to:{...to,yaw:turn(from.yaw,to.yaw),fov:angle?undefined:to.fov},k:0,seconds:stays?.4:clamp(.6+.45*far+.3*turned,.8,1.8),done}
 }
 move(dt){
  const {pose,way,room}=this,keys=room.keys
  if(way){
   // The first way in waits for the shaders, else it would stop halfway.
   if(!this.warm&&!way.done)return false
   if(keys.size&&!way.done)this.way=undefined
   else{
    way.k=Math.min(1,way.k+dt/way.seconds);const k=ease(way.k),{from,to}=way
    for(const key of ['x','y','z','yaw','pitch','slide','side','rise'])pose[key]=way.k===1?to[key]:lerp(from[key],to[key],k)
    if(way.via&&way.k<1)for(const key of ['x','z'])pose[key]=lerp(lerp(from[key],way.via[key],k),lerp(way.via[key],to[key],k),k)
    pose.fov=lerp(from.fov,to.fov??this.fovOf(this.angle),k)
    if(way.k===1){this.way=undefined;way.done?.();if(this.on)this.load()}
    return true
   }
  }
  let moved=false
  const key=(a,b)=>keys.has(a)-keys.has(b),aim=[key('d','a'),key('s','w')],grip=1-Math.exp(-dt*9)
  this.pace=this.pace.map((v,i)=>{v+=(aim[i]*speed-v)*grip;return Math.abs(v)<.002?0:v})
  if(this.pace.some(Boolean)){
   const [u,v]=this.pace.map(v=>v*dt),{sin,cos}=Math
   pose.x=clamp(pose.x+cos(pose.yaw)*u+sin(pose.yaw)*v,-.79,pose.z<-.54?-.102:.79)
   pose.z=clamp(pose.z+cos(pose.yaw)*v-sin(pose.yaw)*u,pose.x>-.102?-.54:-1.26,Math.max(.706,pose.z));moved=true
  }
  if(!this.touches.size&&this.spin.some(Boolean)){
   this.rotate(this.spin[0]*dt,this.spin[1]*dt)
   this.spin=this.spin.map(v=>{v*=Math.exp(-dt*5);return Math.abs(v)<.004?0:v});moved=true
  }
  if(Math.abs(this.wanted-this.angle)>.01){this.angle+=(this.wanted-this.angle)*(1-Math.exp(-dt*14));moved=true}
  const fov=this.fovOf(this.angle);if(fov!==pose.fov){pose.fov=fov;moved=true}
  return moved
 }
 // A camera turned by hand comes back to its own axis.
 rotate(yaw,pitch){const back=Math.exp(-4*(Math.abs(yaw)+Math.abs(pitch)));this.pose.side*=back;this.pose.rise*=back;this.pose.yaw+=yaw;this.pose.pitch=clamp(this.pose.pitch+pitch,-1.4,1.4)}
 aim(){
  const {camera,pose}=this,kept=pose.slide*upright(pose.pitch)+pose.rise,aspect=this.room.canvas.clientWidth/this.room.canvas.clientHeight
  camera.position.set(pose.x,pose.y,pose.z);camera.rotation.set(pose.pitch-kept,pose.yaw-pose.side,0,'YXZ')
  const {near,far}=camera,half=near*Math.tan(pose.fov*degree/2),up=near*Math.tan(kept),along=-near*Math.tan(pose.side)
  camera.projectionMatrix.makePerspective(along-half*aspect,along+half*aspect,up+half,up-half,near,far,camera.coordinateSystem)
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
 }

 // Hands
 press(e){
  if(e.metaKey||e.ctrlKey||this.leaving)return
  this.way=undefined;this.spin=[0,0]
  this.room.canvas.setPointerCapture(e.pointerId);this.touches.set(e.pointerId,[e.clientX,e.clientY,e.timeStamp])
 }
 drag(e){
  this.room.point(e)
  const last=this.touches.get(e.pointerId);if(!last)return
  const at=[e.clientX,e.clientY,e.timeStamp],scale=this.pose.fov*degree/this.room.canvas.clientHeight*1.25
  if(this.touches.size===2){
   const other=[...this.touches].find(([id])=>id!==e.pointerId)[1],gap=p=>Math.hypot(p[0]-other[0],p[1]-other[1])
   this.zoom(this.wanted*gap(last)/Math.max(gap(at),1));this.spin=[0,0]
  }else{
   const by=[-(at[0]-last[0])*scale,-(at[1]-last[1])*scale],dt=Math.max(.004,(at[2]-last[2])/1000),k=Math.min(1,dt*22)
   this.rotate(...by);this.spin=this.spin.map((v,i)=>v+(by[i]/dt-v)*k)
  }
  this.touches.set(e.pointerId,at);this.room.touch()
 }
 release(e){
  const last=this.touches.get(e.pointerId);if(!last)return
  this.touches.delete(e.pointerId)
  // A pause before letting go means the picture should stay.
  if(this.touches.size||e.timeStamp-last[2]>90)this.spin=[0,0]
  this.room.touch()
 }
 wheel(e){
  if(e.ctrlKey)e.preventDefault()
  if(!this.leaving)this.zoom(e.ctrlKey?this.wanted*Math.exp(e.deltaY*.01):this.wanted+e.deltaY*.035)
 }
 zoom(angle){this.wanted=clamp(angle,...angles)}

 // Pictures. The nearest point comes first, small, together with the picture of the view in the size of the screen.
 // The other points and the full pictures follow in the background.
 async load(){
  if(this.loading)return
  this.loading=true;this.button.removeAttribute('title')
  try{
   this.shaped??=this.field.shape(this.files.shape.url).then(()=>this.field.compile(this.camera,this.room.scene)).then(()=>{this.warm=true})
   await Promise.all([this.shaped,this.work(),this.work()])
   this.progress()
  }catch(error){
   console.error(error);this.shaped=undefined
   if(!this.look&&this.on)this.leave()
   fail('Снимки не загрузились. Проверьте связь и попробуйте ещё раз.',()=>this.button.click())
  }finally{this.loading=false}
 }
 tasks(){
  const {still}=this.views[this.goal]??{},list=[],full=[],order=this.byDistance(this.way?.to)
  order.forEach((i,place)=>{
   const have=this.held.get(i)
   if(place===1&&still&&(this.sight?.name!==still||this.sight.light!==this.light))list.push([still,this.room.canvas.clientHeight*Math.min(2,devicePixelRatio)>1000?'full':'small'])
   if(have?.full)return
   if(!have)list.push([i,'small'])
   if(!modest||!place)full.push([i,'full'])
  })
  // The nearest picture in full size goes before the small ones of the far points.
  list.splice(Math.min(3,list.length),0,...full.splice(0,1));list.push(...full)
  return list.map(([i,size])=>({i,size,light:this.light,key:i+size+this.light})).filter(task=>!this.busy.has(task.key))
 }
 async work(count=Infinity){
  for(let task;count--&&this.on&&(task=this.tasks()[0]);){
   this.busy.add(task.key)
   try{
    const {i,size,light}=task,own=typeof i==='string',file=this.files.pictures[own?i:this.field.names[i]][light][size]
    const cube=await loadPicture(this.room.renderer,file.url,got=>{this.bytes.set(file.url,(this.bytes.get(file.url)??0)+got);this.progress()},()=>this.moving)
    await this.shaped
    this.cubes.add(cube)
    if(own){
     const view=Object.values(this.views).find(view=>view.still===i)
     if(this.on&&light===this.light){this.sight={name:i,light,picture:cube,place:new T.Vector3(...view.at),lens:view.lens};this.renew()}
    }else if(this.on&&light===this.light&&!this.held.get(i)?.full){
     this.field.look(i)
     if(modest&&size==='full')for(const have of this.held.values())delete have.full
     this.held.set(i,{...modest&&this.held.get(i),[size]:cube});this.renew()
    }
    this.tidy()
   }finally{this.busy.delete(task.key)}
  }
 }
 setLight(light){
  if(!this.on||light===this.light)return
  this.light=light
  // The old pictures stay on the screen until the new ones are here.
  this.held.clear();this.sight=undefined;this.load()
 }
 // A new picture always comes in smoothly. The first ones wait for each other: a view for its own picture, any other place for enough points to see the whole room.
 renew(){
  const {field,sight}=this,{still}=this.views[this.goal]??{},to=this.way?.to??this.pose
  if(this.look?.light!==this.light){
   const whole=still?sight?.name===still&&field.filled(this.camera,sight):field.points[this.nearest(to)].distanceTo(to)<.01
   if(still&&sight?.name!==still||this.held.size<(whole?1:this.look?3:2))return
  }
  const count=field.names.length,look={pictures:Array(count).fill(null),ready:Array(count).fill(0),light:this.light,view:sight}
  for(const [i,{full,small}] of this.held){look.pictures[i]=full??small;look.ready[i]=1}
  this.newest=look
 }
 progress(){
  const wanted=this.on&&!this.leaving?this.field.names.map(name=>this.files.pictures[name][this.light][modest?'small':'full']):[]
  const part=wanted.reduce((sum,file)=>sum+Math.min(file.bytes,this.bytes.get(file.url)??0),0)/Math.max(1,wanted.reduce((sum,file)=>sum+file.bytes,0)),busy=wanted.length>0&&part<1
  this.button.setAttribute('aria-busy',String(busy));this.button.style.setProperty('--part',part.toFixed(3))
 }
 tidy(){
  const used=new Set([this.look,this.next?.look,this.newest].flatMap(look=>look?[...look.pictures,look.view?.picture]:[]).concat(this.sight?.picture,[...this.held.values()].flatMap(have=>[have.small,have.full])))
  for(const cube of this.cubes)if(!used.has(cube)){cube.dispose();this.cubes.delete(cube)}
 }

 // One frame. True when something was drawn.
 frame(dt){
  const {room,field,camera}=this,moved=this.move(dt);if(!this.on)return true
  const now=size(room.canvas),resized=now!==this.size;if(resized){this.size=now;room.resize()}
  let fading=false
  if(this.look){
   const to=this.leaving?0:1
   if(this.level!==to){this.level=to?Math.min(1,this.level+dt/.4):Math.max(0,this.level-dt/.4);fading=true}
   if(this.next){
    this.next.k=Math.min(1,this.next.k+dt/this.next.seconds);fading=true
    if(this.next.k===1){this.look=this.next.look;this.next=undefined;this.tidy()}
   }
   if(!this.next&&this.newest!==this.look){
    const {newest,look:{light,pictures,view}}=this,same=newest.light===light
    if(!same||moved){this.next={look:newest,k:0,seconds:same?.3:.7};fading=true}
    // At rest new pictures come with the next sharp frame, which grows over the one on the screen: nothing softens on the way.
    // In a point or behind the picture of a view that fills the screen they change nothing.
    else if(!fading){
     const here=field.at(camera.position),kept=view===newest.view&&(view&&field.filled(camera,view)||pictures[here]&&pictures[here]===newest.pictures[here])
     this.look=newest;if(!kept)this.sample=0;this.tidy()
    }
   }
  }else if(this.newest){this.look=this.newest;fading=true}
  this.moving=moved||fading
  if(!this.moving&&!resized&&!room.dirty())return this.sharpen()
  this.sample=0;this.aim()
  if(!this.look||this.level<1)room.renderer.render(room.scene,camera)
  if(this.look&&this.level>0){
   const smooth=ease(this.level)
   field.draw(camera,this.look,smooth)
   if(this.next?.k>0)field.draw(camera,this.next.look,ease(this.next.k)*smooth)
  }
  room.drawn()
  return true
 }
 // The camera stands: within half a second the frame gains the full sharpness of the pictures, then the graphics card rests.
 sharpen(){
  const n=this.sample
  if(!this.look||this.level<1||n===samples)return false
  this.aim();this.field.refine(this.camera,this.look,n,n<4?0:n<samples-1?.25:1);this.sample++
  return true
 }
 // For checks: everything that moves or fades is over.
 settle(){if(this.way)this.way.k=1;this.spin=[0,0];this.angle=this.wanted;for(let i=0;i<samples+4;i++)this.frame(2)}
 state(){return {on:this.on,level:this.level,light:this.look?.light,sight:this.look?.view?.name,points:this.field.names.length,ready:[...this.held].map(([i,have])=>this.field.names[i]+(have.full?' full':' small')),pose:this.pose&&{...this.pose},still:!this.way&&!this.next,sharp:this.sample===samples}}
}
const hands={onpointerdown:'press',onpointermove:'drag',onpointerup:'release',onpointercancel:'release',onwheel:'wheel'}
const xyz=({x,y,z})=>({x,y,z})
// A scene that slides its own frame tells how far, any other has the frame in the middle.
const plain={slide:0,side:0,rise:0}
const size=canvas=>[canvas.clientWidth,canvas.clientHeight,devicePixelRatio].join()
