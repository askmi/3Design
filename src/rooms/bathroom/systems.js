// Inlined into scene.js by the build. Metres, world axes: z+ is the mirror wall, x+ is the door wall.
// Board and pipes: site photo manifold-board-site-photo. Water points: sheet 9. Frame: 75 mm studs every 400 mm (owner).
const steel=plain(0xc9cdd0,.3,.8,{envMapIntensity:1.8}),hose=plain(0xe8eef0,.2,0,{transparent:true,opacity:.42,depthWrite:false})
const redSleeve=plain(0xd8391f,.75),blueSleeve=plain(0x1c62c9,.75),corrugated=plain(0x8f2a1c,.7)
corrugated.bumpMap=painted(64,8,c=>{
 const shade=c.createLinearGradient(0,0,64,0)
 shade.addColorStop(0,'#000');shade.addColorStop(.5,'#fff');shade.addColorStop(1,'#000');c.fillStyle=shade;c.fillRect(0,0,64,8)
},tiled)
corrugated.bumpMap.repeat.set(60,1);corrugated.bumpScale=2
// A pipe with straight runs and bends of a fixed radius.
function run(points,r,m,bend=.035){
 const p=points.map(q=>new V(...q)),path=new T.CurvePath();let from=p[0]
 for(let i=1;i<p.length;i++){
  if(i===p.length-1){path.add(new T.LineCurve3(from,p[i]));break}
  const a=p[i].clone().sub(from),b=p[i+1].clone().sub(p[i]),d=Math.min(bend,a.length()*.49,b.length()*.49)
  const start=p[i].clone().addScaledVector(a.normalize(),-d),end=p[i].clone().addScaledVector(b.normalize(),d)
  path.add(new T.LineCurve3(from,start));path.add(new T.QuadraticBezierCurve3(start,p[i],end));from=end
 }
 return mesh(new T.TubeGeometry(path,Math.max(24,Math.ceil(path.getLength()/.018)),r,10,false),m,0,0,0)
}
// The owner wants the board symmetric: everything is centred on the cabinet, which is also the WC axis.
// Parts are FAR, their order comes from the photo. These rows are the pipes where they enter the wall, 25 mm apart.
const boardAxis=.4565,outletRow=n=>Array.from({length:n},(_,i)=>boardAxis+(i-(n-1)/2)*.05)
const hotOutlets=outletRow(4),coldOutlets=outletRow(7),drainHoses=[boardAxis-.205,boardAxis+.205]
part='manifold'
{
 const boardFrom=model.children.length
 group('Коллекторный щиток • по фото с объекта',0,0,-.8365)
 const nut=steel.clone();nut.flatShading=true
 // Five-bar tread plate: groups of five parallel lens-shaped ribs, every next group is turned by 90 degrees.
 const n=256,tread=painted(n,n,null,{...tiled,anisotropy:16});tread.repeat.set(14,21)
 work.push(function*(){
 const height=new Float32Array(n*n),step=.125,half=.275,wide=.036
 for(let j=0;j<n;j++){if(j%8===7)yield;for(let i=0;i<n;i++)for(const [cx,cy,s] of [[.5,.5,1],[0,0,-1],[1,0,-1],[0,1,-1],[1,1,-1]]){
  const x=i/n-cx,y=j/n-cy,along=(x+s*y)*Math.SQRT1_2/half,across=(x-s*y)*Math.SQRT1_2,k=Math.round(across/step)
  if(Math.abs(k)>2||Math.abs(along)>=1)continue
  const v=(across-k*step)/(wide*(1-along*along));if(Math.abs(v)<1)height[j*n+i]=(1-v*v)*Math.sqrt(1-along*along)
 }}
 const h=(i,j)=>height[(j+n)%n*n+(i+n)%n]
 yield*slopes(tread,h,2.6,2.6)
 }())
 // The sheet covers the whole back of the cabinet: 882 mm between the black sides, 1200 mm from bottom to top.
 box(boardAxis,1.996,-.0015,.882,1.2,.003,plain(0xc9ccce,.34,.85,{normalMap:tread,envMapIntensity:1.35})).name='Щит из рифлёного алюминия • 882 × 1200 мм'
 for(const dx of [-.408,.408])for(const y of [1.45,1.996,2.542]){rod(boardAxis+dx,y,.002,.013,.004,steel,'z');rod(boardAxis+dx,y,.006,.006,.006,nut,'z')}
 // FAR parts. Sizes in mm come from the maker's dimension sheets (far.eu), the assembly from the site photo.
 // Cast bodies are blasted brass under satin chrome: silvery with a fine grain. Hexagons and threads are machined and smooth.
 const grain=painted(n,n,null,{...tiled,anisotropy:16})
 work.push(function*(){
  let seed=7
  const random=()=>(seed=seed*16807%2147483647)/2147483647,noise=Float32Array.from({length:n*n},random)
  const at=(i,j)=>{let v=0;for(let b=-1;b<2;b++)for(let a=-1;a<2;a++)v+=noise[(j+b+n)%n*n+(i+a+n)%n];return v/9}
  yield*slopes(grain,at,1.5,1.5)
 }())
 const cast=plain(0xd6d8d8,.45,.86,{normalMap:grain,normalScale:new T.Vector2(1.7,1.7),envMapIntensity:2.2})
 const machined=plain(0xd3d5d6,.20,.95,{envMapIntensity:1.8}),chrome=plain(0xeef0f2,.17,.9,{envMapIntensity:2.4})
 const nickel=plain(0xc3b49c,.27,.92,{envMapIntensity:1.7}),yellowBrass=plain(0xc79a45,.28,.9,{envMapIntensity:1.5})
 const black8144=plain(0x17181a,.55),wheelGreen=plain(0x0f7d43,.42),oring=plain(0x101112,.7),mm=.001,grainTile=.016
 const up=new V(0,1,0),axes={x:new V(1,0,0),'-x':new V(-1,0,0),y:up,'-y':new V(0,-1,0),z:new V(0,0,1)}
 function put(geo,m,x,y,z,dir='y'){const o=mesh(geo,m,x,y,z);o.quaternion.setFromUnitVectors(up,axes[dir]);return o}
 function grainScale(geo,u,v){const a=geo.attributes.uv;for(let i=0;i<a.count;i++)a.setXY(i,a.getX(i)*Math.max(1,Math.round(u/grainTile)),a.getY(i)*v/grainTile);return geo}
 // Turned part: [radius, height] in mm along the axis; sharp corners get a small bevel that catches the light.
 function lathed(profile,m,x,y,z,dir='y',segments=56){
  const p=profile.map(q=>new T.Vector2(q[0],q[1])),out=[]
  p.forEach((q,i)=>{
   if(!i||i===p.length-1)return out.push(q)
   const a=p[i-1].clone().sub(q),b=p[i+1].clone().sub(q),la=a.length(),lb=b.length()
   if(!la||!lb||-a.dot(b)/(la*lb)>.86)return out.push(q)
   const c=Math.min(.55,la*.3,lb*.3),s=q.clone().addScaledVector(a,c/la),e=q.clone().addScaledVector(b,c/lb)
   out.push(s,s.clone(),e,e.clone())
  })
  // The grain keeps one size: u by the widest girth, v by the length along the profile.
  const geo=new T.LatheGeometry(out.map(q=>q.multiplyScalar(mm)),segments),uv=geo.attributes.uv,along=[0]
  for(let i=1;i<out.length;i++)along.push(along[i-1]+out[i].distanceTo(out[i-1]))
  const around=Math.max(1,Math.round(2*pi*Math.max(...out.map(q=>q.x))/grainTile))
  for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*around,along[i%out.length]/grainTile)
  return put(geo,m,x,y,z,dir)
 }
 // Hexagon nut with the corners turned off on both faces. flats is the wrench size.
 function nutOf(flats,length,x,y,z,dir='y',m=machined,turn=0){
  const R=flats/Math.sqrt(3)*.985,shape=new T.Shape()
  for(let i=0;i<6;i++)shape[i?'lineTo':'moveTo'](R*mm*Math.cos(i*pi/3+turn),R*mm*Math.sin(i*pi/3+turn))
  shape.closePath()
  const b=.9*mm,geo=new T.ExtrudeGeometry(shape,{depth:length*mm-2*b,bevelEnabled:true,bevelThickness:b,bevelSize:b,bevelOffset:-b,bevelSegments:2})
  geo.translate(0,0,b);geo.rotateX(-pi/2)
  const uv=geo.attributes.uv;for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)/grainTile,uv.getY(i)/grainTile)
  return put(geo,m,x,y,z,dir)
 }
 function thread(r,length,x,y,z,dir='y',m=machined){
  const profile=[[0,0],[r-1,0]],turns=Math.round(length/1.8)
  for(let i=0;i<turns;i++)profile.push([r,(i+.45)*length/turns],[r-1,(i+.95)*length/turns])
  return put(new T.LatheGeometry([...profile,[0,length]].map(q=>new T.Vector2(q[0]*mm,q[1]*mm)),48),m,x,y,z,dir)
 }
 const printed={anisotropy:16,colorSpace:T.SRGBColorSpace}
 const logo=(c,x,y,size,color)=>{c.save();c.translate(x,y);c.transform(1,0,-.16,1,0,0);c.fillStyle=color;c.font=`900 ${size}px Arial, sans-serif`;c.textAlign='center';c.textBaseline='middle';c.fillText('FAR',0,0);c.restore()}
 // Relief lettering of the casting: a light edge above, a dark one below.
 function lettering(text,rotate){
  const map=painted(256,rotate?512:128,(c,w,h)=>{
   c.translate(w/2,h/2);if(rotate)c.rotate(-pi/2);c.font='900 '+(text.length>3?84:112)+'px Arial, sans-serif';c.textAlign='center';c.textBaseline='middle'
   for(const [d,color] of [[-3,'rgba(255,255,255,.85)'],[3,'rgba(30,32,34,.8)'],[0,'rgba(150,153,155,.95)']]){c.fillStyle=color;c.fillText(text,d*.6,d)}
  },printed)
  return plain(0xffffff,.45,.6,{map,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2})
 }
 const reliefFAR=lettering('FAR'),reliefUp=lettering('FAR',true)
 // A patch that hugs a cylinder of radius r and faces the room.
 function wrap(m,r,w,h,x,y,z,axis='y'){
  const a=w/r,geo=new T.CylinderGeometry(r,r,h,20,1,true,-a/2,a)
  const o=mesh(geo,m,x,y,z);if(axis==='x')o.rotation.z=pi/2;return o
 }
 const labelYellow=plain(0xf2c21a,.5,0,{map:painted(96,128,(c,w,h)=>{c.fillStyle='#fff';c.fillRect(0,0,w,h);c.fillStyle='#222';c.font='700 54px Arial';c.textAlign='center';c.fillText('300',w/2,62);c.font='700 40px Arial';c.fillText('µm',w/2,106)},printed)})
 // Gauge 2501: 52 mm across, 28 mm deep, a black case, a red pointer over a black one and a red knob.
 function dial(max,value){
  return plain(0xffffff,.22,0,{map:painted(512,512,(c,w)=>{
   c.fillStyle='#f3f4f1';c.fillRect(0,0,w,w);c.translate(w/2,w/2)
   const angle=v=>(135+270*v/max)*pi/180,steps=max===25?50:40,major=max===25?5:2
   for(let i=0;i<=steps;i++){
    const v=i*max/steps,a=angle(v),big=Math.abs(v/major-Math.round(v/major))<1e-6
    c.strokeStyle='#26292c';c.lineWidth=big?6:2.5;c.beginPath();c.moveTo(218*Math.cos(a),218*Math.sin(a));c.lineTo((big?184:200)*Math.cos(a),(big?184:200)*Math.sin(a));c.stroke()
    if(big){c.fillStyle='#1c1f22';c.font='600 40px Arial';c.textAlign='center';c.textBaseline='middle';c.fillText(String(Math.round(v)),150*Math.cos(a),150*Math.sin(a))}
   }
   c.fillStyle='#1c1f22';c.font='600 38px Arial';c.textAlign='center';c.fillText('bar',0,-66)
   c.fillStyle='#b99034';for(const s of [-1,1]){c.beginPath();c.arc(s*34,104,11,0,7);c.fill()}
   c.fillStyle='#12833f';c.fillRect(-56,132,112,50);logo(c,0,158,44,'#fff')
   const hand=(v,color,tail)=>{c.save();c.rotate(angle(v));c.fillStyle=color;c.beginPath();c.moveTo(-tail,-13);c.lineTo(196,-3);c.lineTo(196,3);c.lineTo(-tail,13);c.fill();c.restore()}
   hand(value,'#17191b',52);hand(max*.5,'#dd2a1c',0)
  },printed)})
 }
 function gauge(x,y,z,max,value,stem){
  part='far-gauge'
  lathed([[0,0],[24.5,0],[26,1.5],[26,26.5],[25.4,28],[23.6,28],[23.6,26.2],[0,26.2]],black8144,x,y,z,'z')
  mesh(new T.CircleGeometry(23.6*mm,56),dial(max,value),x,y,z+26.5*mm)
  mesh(new T.RingGeometry(23.5*mm,24.3*mm,56),chrome,x,y,z+28.2*mm)
  lathed([[0,0],[4.4,0],[4.4,2.2],[3.6,3],[0,3]],plain(0xd8261a,.4),x,y,z+26.6*mm,'z',24)
  if(stem==='down'){nutOf(14,9,x,y-35*mm,z+12*mm,'y',yellowBrass);lathed([[0,0],[5.5,0],[5.5,8],[0,8]],yellowBrass,x,y-41*mm,z+12*mm)}
  else{nutOf(14,8,x,y,z-8*mm,'z',yellowBrass)}
 }
 // One inlet from bottom to top as on the photo: elbow out of the wall, ball valve, filter 39A4, reducer 2855, elbow into the wall.
 function inlet(x,capColor,drain){
  const z=.058,foot=2.075,left=x-.062
  const elbow=(y,s)=>{
   part='manifold'
   const path=new T.CurvePath();path.add(new T.LineCurve3(new V(0,0,-z+.0005),new V(0,0,-.018)));path.add(new T.QuadraticBezierCurve3(new V(0,0,-.018),new V(0,0,0),new V(0,s*.018,0)))
   mesh(new T.TubeGeometry(path,40,.0125,24),nickel,x,y,z)
   lathed([[0,0],[14.8,0],[14.8,4],[13.4,5],[13.4,9],[14.8,10],[14.8,14],[13.4,15],[13.4,18],[0,18]],nickel,x,y+s*.017,z,s>0?'y':'-y')
   lathed([[14,0],[20,0],[20,2.5],[14,2.5]],nickel,x,y,.0002,'z')
  }
  elbow(foot,1)
  // Ball valve 3047 C with the black handle 8144; along the pipe means open.
  part='far-valve'
  const valve=foot+.070
  nutOf(30,15,x,valve-.036,z);lathed([[0,0],[11.5,0],[11.5,8],[0,8]],cast,x,valve-.0215,z)
  lathed([[0,-16],[13,-16],[16.5,-12],[16.5,11],[14.5,14],[14.5,17],[0,17]],cast,x,valve,z);nutOf(28,14.5,x,valve+.0165,z)
  lathed([[0,0],[8.5,0],[8.5,22],[0,22]],cast,x,valve,z+.012,'z',32);wrap(reliefFAR,.0167,.017,.0085,x,valve-.006,z).rotation.y=-.9
  lathed([[0,0],[10.5,0],[10.5,7],[7,11],[0,11]],black8144,x,valve,z+.029,'z',36)
  const grip=new T.Shape(),a=30.5*mm,b=6.2*mm;grip.moveTo(-b*.72,-a);grip.quadraticCurveTo(0,-a-.0012,b*.72,-a);grip.quadraticCurveTo(b*1.02,-a*.55,b*1.55,0);grip.quadraticCurveTo(b*1.02,a*.55,b*.72,a);grip.quadraticCurveTo(0,a+.0012,-b*.72,a);grip.quadraticCurveTo(-b*1.02,a*.55,-b*1.55,0);grip.quadraticCurveTo(-b*1.02,-a*.55,-b*.72,-a)
  mesh(new T.ExtrudeGeometry(grip,{depth:9*mm,bevelEnabled:true,bevelThickness:1.6*mm,bevelSize:1.6*mm,bevelSegments:4,curveSegments:16}),black8144,x,valve,z+.0385).name='Ручка крана'
  lathed([[0,0],[7.8,0],[7.8,1.2],[7,2],[0,2]],capColor,x,valve,z+.0492,'z',40)
  // Filter 39A4 3/4": A 125, B 39, C 59, D 88, E 62, F 76, G 62.
  part='far-filter'
  const mid=valve+.031-.012+.062
  thread(13.2,14,x,mid-.062,z);lathed([[0,0],[13.2,0],[13.2,9],[0,9]],machined,x,mid-.049,z)
  nutOf(35,15,x,mid-.0535,z);lathed([[0,0],[14.6,0],[14.6,2],[13.8,3],[14.6,4],[14.6,72],[13.8,73],[14.6,74],[14.6,76],[0,76]],cast,x,mid-.038,z)
  nutOf(35,15,x,mid+.0385,z);lathed([[0,0],[13.2,0],[13.2,10],[0,10]],machined,x,mid+.0525,z);thread(13.2,14,x,mid+.062,z)
  const bulge=new T.SphereGeometry(.0258,48,32);mesh(grainScale(bulge,.16,.08),cast,x-.0115,mid,z)
  lathed([[0,0],[25.6,0],[29.2,3],[29.2,15],[0,15]],cast,x-.031,mid,z,'x')
  lathed([[0,0],[28.6,0],[31,2.4],[31,12],[29.8,13.2],[0,13.2]],cast,x-.034,mid,z,'x')
  const bend=new T.CurvePath(),r=.0285;bend.add(new T.QuadraticBezierCurve3(new V(0,-r,0),new V(0,-r*.42,0),new V(r*.293,-r*.293,0)));bend.add(new T.QuadraticBezierCurve3(new V(r*.293,-r*.293,0),new V(r*.58,0,0),new V(r+.004,0,0)))
  mesh(grainScale(new T.TubeGeometry(bend,40,.0276,56),.05,.17),cast,left,mid,z)
  lathed([[0,-46],[26.8,-46],[27.6,-45],[27.6,-28],[0,-28]],cast,left,mid,z)
  lathed([[0,-59.5],[25.6,-59.5],[26.6,-58.4],[26.6,-46],[0,-46]],chrome,left,mid,z)
  lathed([[0,20],[9.3,20],[9.3,39],[0,39]],cast,left,mid,z);wrap(reliefUp,.0279,.014,.028,left,mid-.0285,z)
  wrap(labelYellow,.0269,.009,.0115,left,mid-.0525,z+.0003).rotation.y=.42
  // Drain cock: neck, black lever, knurled nut, hose tail, cap on a cord.
  nutOf(24,6.5,left,mid-.066,z);lathed([[0,0],[9,0],[9,16],[0,16]],cast,left,mid-.082,z)
  lathed([[0,0],[5,0],[5,15],[0,15]],black8144,left,mid-.079,z+.004,'z',24)
  box(left-.006,mid-.079,z+.0205,.033,.0085,.005,black8144,.002)
  const knurl=new T.Shape();for(let i=0;i<=72;i++){const a=i/72*2*pi,q=(i%2?13.2:12.1)*mm;knurl[i?'lineTo':'moveTo'](q*Math.cos(a),q*Math.sin(a))}
  const knurled=(k,h)=>{const o=new T.ExtrudeGeometry(knurl,{depth:h*mm,bevelEnabled:true,bevelThickness:.6*mm,bevelSize:.5*mm,bevelSegments:1});o.scale(k,k,1);o.rotateX(-pi/2);return o}
  put(knurled(1,8),machined,left,mid-.096,z)
  lathed([[0,-125],[4.6,-125],[6.2,-121],[5.4,-120.6],[6.4,-115.5],[5.4,-115],[6.4,-110],[5.4,-109.5],[6.4,-104],[6.4,-95],[0,-95]],machined,left,mid,z,'y',36)
  run([[left+.010,mid-.092,z+.004],[left+.026,mid-.094,z+.004],[left+.034,mid-.116,z+.002],[left+.036,mid-.130,z]],.0011,plain(0xe9e7e0,.6),.012)
  put(knurled(.62,7),machined,left+.036,mid-.138,z,'y')
  gauge(left,mid+.072,z-.012,25,6,'down')
  // Reducer 2855 3/4": A 140, B 121, C 97. The bonnet points to the right, the flow goes up.
  part='far-reducer'
  const core=mid+.076-.013+.0485,s=.0485
  for(const e of [-1,1]){nutOf(32,13,x,core+(e>0?s-.013:-s),z,'y',cast);lathed([[0,0],[14.2,0],[17,7],[24,26],[0,26]],cast,x,core+e*(s-.012),z,e>0?'-y':'y')}
  lathed([[0,-19],[17,-18.4],[25,-13],[28.4,-5],[28.6,2],[28.6,34],[30.2,35.6],[30.2,52],[29,54],[19,63],[0,63]],cast,x,core,z,'x')
  nutOf(35,9,x+.0625,core,z,'x',cast);lathed([[0,71],[18,71],[18,117.5],[0,117.5]],cast,x,core,z,'x')
  lathed([[0,117.5],[17.6,117.5],[18.1,118],[18.1,120],[17,121],[0,121]],wheelGreen,x,core,z,'x').name='Зелёная крышка редуктора'
  wrap(reliefUp,.0288,.012,.024,x+.018,core-.004,z,'x').rotation.set(.5,0,-pi/2,'XYZ')
  gauge(x+.012,core+.026,z+.0385,10,3)
  part='far-reducer';nutOf(27,11,x,core+s,z,'y',nickel)
  elbow(core+s+.044,-1)
  // The clear drain hose goes straight down behind the manifolds as on the photo.
  part='manifold'
  run([[left,mid-.108,z],[left,2.03,z],[left,1.95,.013],[left,1.80,.013],[drain,1.60,.013],[drain,1.44,.024],[drain,1.386,.030]],.0082,hose,.045).name='Дренаж фильтра'
 }
 // The two inlets are the same unit as on the photo, centred as a pair.
 const discs={}
 function disc(cold){return discs[cold]??=plain(0xffffff,.6,0,{map:painted(256,256,(c,w)=>{
  c.fillStyle=cold?'#1746a8':'#d3221c';c.fillRect(0,0,w,w);c.translate(w/2,w/2);c.strokeStyle='#fff';c.fillStyle='#fff';c.lineWidth=7
  for(const s of [-1,1]){c.beginPath();c.arc(0,0,97,-pi/2+s*.62,-pi/2+s*1.75,s<0);c.stroke();const a=-pi/2+s*1.8;c.save();c.translate(97*Math.cos(a),97*Math.sin(a));c.rotate(a+s*pi/2);c.beginPath();c.moveTo(20,0);c.lineTo(-8,-13);c.lineTo(-8,13);c.fill();c.restore()}
  c.fillRect(-45,-100,90,38);logo(c,0,-80,36,cold?'#1746a8':'#d3221c')
  c.font='800 50px Arial';c.textAlign='center';c.textBaseline='middle';c.fillText('A',-58,36);c.fillText('C',58,36);c.font='800 40px Arial';c.fillText('+',-46,78);c.fillText('–',46,78)
  c.fillStyle='#b9bec2';c.fillRect(-13,30,26,82);c.strokeStyle='#5d6367';c.lineWidth=3;c.strokeRect(-13,30,26,82)
 },printed)})}
 inlet(boardAxis-.170,plain(0xd0392b,.4),drainHoses[0]);inlet(boardAxis+.170,plain(0x1d4fb4,.4),drainHoses[1])
 const wheel=new T.Shape();for(let i=0;i<=120;i++){const a=i/120*2*pi,q=(16.6-1.7*Math.max(0,Math.cos(a*10))**2)*mm;wheel[i?'lineTo':'moveTo'](q*Math.cos(a),q*Math.sin(a))}
 const wheelGeo=new T.ExtrudeGeometry(wheel,{depth:16*mm,bevelEnabled:true,bevelThickness:1.2*mm,bevelSize:.9*mm,bevelSegments:3})
 // MULTIFAR section 3/4": outlets every 45 mm, B 32, D 18, E 49; the male end is on the left.
 function section(from,count,y,z,cold){
  const length=(59+45*(count-1))*mm
  thread(13.2,14,from,y,z,'x');lathed([[0,13],[15.4,13],[15.4,length/mm-15],[17.4,length/mm-14],[0,length/mm-14]],cast,from,y,z,'x')
  nutOf(35,14.5,from+length-.0145,y,z,'x',cast,pi/6)
  for(let i=0;i<count;i++){
   const x=from+.028+i*.045
   lathed([[0,0],[13.6,0],[12.6,9],[11.6,18],[0,18]],cast,x,y,z,'-y',40)
   lathed([[0,0],[14,0],[13.4,20],[13.4,25],[0,25]],cast,x,y,z,'z',40)
   mesh(wheelGeo,wheelGreen,x,y,z+.0262).name='Вентиль'
   mesh(new T.CircleGeometry(.0137,48),disc(cold),x,y,z+.0438)
   mesh(new T.SphereGeometry(.0044,24,12,0,2*pi,0,pi/2).scale(1,.5,1).rotateX(pi/2),chrome,x,y,z+.0440)
   if(i<count-1&&i%2===count%2)wrap(reliefUp,.0156,.011,.020,x+.0225,y,z).rotation.z=-pi/2
  }
  return {length,outlets:Array.from({length:count},(_,i)=>from+.028+i*.045)}
 }
 // Water hammer arrestor 2895 3/4": A 75, B 53, C 11; facets on the dome.
 function arrestor(x,y,z,dir){
  part='far-arrestor'
  thread(13,11,x,y,z,dir);lathed([[0,10],[15,10],[15,13.5],[14,13.5],[14,16],[0,16]],oring,x,y,z,dir)
  nutOf(48,15,x+(dir==='x'?1:-1)*.0155,y,z,dir,cast)
  lathed([[0,30],[25,30],[25,31.5],[22.2,34.5],[0,34.5]],cast,x,y,z,dir)
  const dome=lathed([[0,33],[21.8,33],[21.8,69],[21.2,72],[19.6,74],[17,75],[0,75]],cast,x,y,z,dir,96),p=dome.geometry.attributes.position
  for(let i=0;i<p.count;i++){
   const q=Math.hypot(p.getX(i),p.getZ(i)),a=Math.atan2(p.getZ(i),p.getX(i)),d=a-Math.round(a/(pi/3))*pi/3,k=Math.min(1,.0196/Math.cos(d)/Math.max(q,1e-6))
   p.setX(i,p.getX(i)*k);p.setZ(i,p.getZ(i)*k)
  }
  dome.geometry.computeVertexNormals();dome.name='Гаситель гидроудара'
 }
 // Feed: a straight fitting and an elbow that goes into the wall.
 function feed(x,y,z,s){
  part='manifold';const dir=s>0?'x':'-x'
  nutOf(30,12,x,y,z,dir,nickel);lathed([[0,12],[13,12],[13,17],[0,17]],nickel,x,y,z,dir);nutOf(27,9,x+s*.017,y,z,dir,nickel)
  lathed([[0,26],[14.8,26],[14.8,30],[13.4,31],[13.4,36],[14.8,37],[14.8,41],[12.5,43],[0,43]],nickel,x,y,z,dir)
  const path=new T.CurvePath();path.add(new T.LineCurve3(new V(s*.040,0,0),new V(s*.048,0,0)));path.add(new T.QuadraticBezierCurve3(new V(s*.048,0,0),new V(s*.066,0,0),new V(s*.066,0,-.018)));path.add(new T.LineCurve3(new V(s*.066,0,-.018),new V(s*.066,0,-z+.0005)))
  mesh(new T.TubeGeometry(path,48,.0125,24),nickel,x,y,z)
 }
 function outlets(xs,slots,y,z,sleeve){
  part='manifold'
  xs.forEach((x,i)=>{
   nutOf(25,17,x,y-.0345,z,'y')
   lathed([[0,0],[11,0],[11,6],[0,6]],machined,x,y-.0400,z)
   lathed([[0,0],[13.6,0],[14.8,1.5],[14.8,113.5],[13.6,115],[0,115]],sleeve,x,y-.155,z,'y',36)
   const slot=slots[i],front=sleeve===blueSleeve
   run([[x,y-.150,z],[x,y-.185,z],[x+(slot-x)*.5,front?1.475:1.50,front?z*.8:.034],[slot,1.43,.036],[slot,1.386,.036]],.0122,corrugated,.045)
  })
 }
 function bracket(x,y,z){
  part='manifold';box(x,y+.030,z-.022,.018,.062,.003,machined,.001)
  box(x,y+.0205,z-.010,.018,.003,.022,machined,.001)
  for(const dy of [.030,.052])rod(x,y+dy,z-.0202,.0032,.0008,oring,'z')
  rod(x,y+.052,(z-.0235)/2,.0055,z-.0235,machined,'z');nutOf(10,5,x,y+.052,z-.0205,'z')
 }
 const hotY=1.90,coldY=1.68,hotZ=.046,coldZ=.078,seat=.013,hotFrom=boardAxis-.0675-.028
 part='far-manifold-hot'
 const hot=section(hotFrom,4,hotY,hotZ,false)
 outlets(hot.outlets,hotOutlets,hotY,hotZ,redSleeve)
 feed(hotFrom+.004,hotY,hotZ,-1);arrestor(hotFrom+hot.length-.010,hotY,hotZ,'x')
 // The cold side is two sections, three and four outlets, screwed together: the gap after the third outlet is on the photo.
 const coldLength=.149+.194-seat,coldFrom=boardAxis-.0015-coldLength/2
 part='far-manifold-cold'
 const cold3=section(coldFrom,3,coldY,coldZ,true),cold4=section(coldFrom+cold3.length-seat,4,coldY,coldZ,true)
 outlets([...cold3.outlets,...cold4.outlets],coldOutlets,coldY,coldZ,blueSleeve)
 part='far-arrestor';nutOf(32,24,coldFrom+.010,coldY,coldZ,'-x',machined)
 arrestor(coldFrom-.003,coldY,coldZ,'-x');feed(cold4.outlets[3]+.031-.002,coldY,coldZ,1)
 for(const s of [-1,1]){bracket(boardAxis+s*.045,hotY,hotZ);bracket(boardAxis+s*.119,coldY,coldZ)}
 // Behind the closed cabinet doors.
 mechanisms['wc-cabinet'].inside=behind(model,boardFrom)
}
// Everything the finish hides. Shown by the «Инженерка» switch only.
const systems=new T.Group();systems.visible=false;systems.name='Инженерка';scene.add(systems)
// Colours, symbols and marks follow src/engineering.js, one convention for every room. Equipment is neutral grey, colour belongs to networks.
const net=Object.fromEntries(Object.entries(networks).map(([id,{color}])=>[id,drawn(color)])),{hot:hotPipe,cold:coldPipe,mixed:mixedPipe,drain:sewerPipe}=net
const airDuct=drawn(networks.toiletAir.color,{transparent:true,opacity:.86}),hoodDuct=drawn(networks.kitchenAir.color,{transparent:true,opacity:.86})
const stud=drawn(0xb3bfc8),boxBody=drawn(0xc3cbd0,{transparent:true,opacity:.8}),brassBody=drawn(0x8a949b),fanBody=drawn(0xc3cbd0),grille=drawn(0x5d676e)
const studs=Object.fromEntries(['W','N','E'].map(side=>[side,stud.clone()]))
// Two DN 110 stacks stand in the shaft behind the WC: the working one on the axis of the bowl, the vent one next to it.
// The kitchen has a duct of its own in the same shaft. All of it stands on the middle line of the shower, from there the kitchen duct turns left.
const shaftZ=-1.00,stackX=boardAxis,ventX=stackX+.225,airX=.175
// The room itself: corners from the mirror wall clockwise, the door opening. Shown under the networks, not with the frame alone.
const building=shell([[-.913,1.45],[.913,1.45],[.913,-.60],[0,-.60],[0,-1.402],[-.913,-1.402]],2.60,[[.913,.10,.913,.80,2.285]])
systems.add(building)
const callouts=new Callouts()
const layers={}
// A symbol on the wall or ceiling: normal is the side it faces.
function mark(kind,network,x,y,z,normal){const o=sign(kind,networks[network].color,normal);o.position.set(x,y,z);parts.set(o,part);g.add(o);return o}
// Arrow of the flow, t is the place along the pipe.
function arrow(pipe,t,r){const o=flowMark(pipe.geometry.parameters.path,t,r,pipe.material);o.position.add(pipe.position);parts.set(o,part);g.add(o)}
function slope(pipe,t,r){const o=slopeMark(pipe.geometry.parameters.path,t,r);parts.set(o,part);g.add(o)}
function layer(name,...shownIn){const o=group(name);systems.add(o);for(const id of shownIn)(layers[id]??=[]).push(o);return o}
part='frame'
layer('Каркас перегородок • профиль 75 мм, шаг 400','frame')
{
 const high=2.72,off=.0605 // stud centre behind the finished face: tile and 12.5 mm board, then half of 75 mm
 // A C-stud: web across the wall, two flanges along it.
 function profile(x,y,z,h,alongX,w=.05,vertical=true){
  const t=.0025,stud=studs[alongX?'N':x<0?'W':'E']
  if(vertical){
   if(alongX){box(x,y,z,t,h,.075,stud);for(const s of [-1,1])box(x+w/2,y,z+s*.0365,w,h,t,stud)}
   else{box(x,y,z,.075,h,t,stud);for(const s of [-1,1])box(x+s*.0365,y,z+w/2,t,h,w,stud)}
  }else if(alongX){box(x,y,z,h,t,.075,stud);for(const s of [-1,1])box(x,y+.02,z+s*.0365,h,.04,t,stud)}
  else{box(x,y,z,.075,t,h,stud);for(const s of [-1,1])box(x+s*.0365,y+.02,z,t,.04,h,stud)}
 }
 const W=-.913-off,E=.913+off,N=1.45+off,wEnd=-1.40
 for(let z=N-.10;z>wEnd+.05;z-=.4)profile(W,high/2,z,high,false)
 profile(W,high/2,wEnd,high,false)
 for(let x=-.86;x<.9;x+=.4)profile(x,high/2,N,high,true)
 for(const z of [-.60,-.575+.4,.036,.812,1.21])profile(E,high/2,z,high,false)
 profile(E,2.32,.45,.70,false,.05,false)
 for(const z of [.30,.65])profile(E,2.52,z,.40,false)
 for(const y of [.002,high-.04]){
  profile(W,y,(N+wEnd)/2,N-wEnd,false,.05,false);profile(0,y,N,1.95,true,.05,false)
  if(y>1)profile(E,y,(N-.6)/2,N+.6,false,.05,false)
  else{profile(E,y,(-.6+.085)/2,.68,false,.05,false);profile(E,y,(.815+N)/2,N-.815,false,.05,false)}
 }
 // Plasterboard casing of the WC unit.
 for(const x of [.033,.170,.743,.895]){box(x,.54,-.632,.027,1.08,.027,stud)}
 for(const y of [.014,1.075])box(.464,y,-.632,.888,.027,.027,stud)
}
part='installation'
layer('Инсталляция • рама 500 мм','water')
{
 const blue=drawn(0x9aa6ae),tank=drawn(0xdfe5e8),x=boardAxis,z=-.715
 for(const s of [-1,1]){box(x+s*.23,.54,z,.04,1.08,.04,blue);box(x+s*.23,.006,z+.02,.09,.012,.12,blue);rod(x+s*.23,1.02,z-.065,.006,.11,steel,'z')}
 for(const y of [1.06,.40,.20])box(x,y,z,.42,.04,.035,blue)
 box(x,.80,z-.005,.40,.42,.085,tank,.02).name='Бачок'
 box(x,.95,z+.055,.215,.13,.06,drawn(0xb9c4cb),.004).name='Окно кнопки смыва'
 run([[x,.60,z],[x,.345,z],[x,.345,-.61]],.024,tank,.05);
 for(const s of [-1,1])rod(x+s*.09,.32,-.655,.006,.13,steel,'z')
 for(const hx of drainHoses)rod(hx,1.09,-.79,.013,.05,sewerPipe).name='Ввод дренажа'
}
// Seven cold and four hot outlets on the photo match the water points of sheet 9.
const floorHot=-.040,floorCold=-.062,down=-.828
function supply(outlet,i,hot,points){
 // Left of the bowl: its waste goes straight back to the stack and needs the middle free.
 const x=.1025+i*.026,start=[outlet,1.386,-.8005]
 part=hot?'water-hot':'water-cold'
 const y=hot?floorHot:floorCold
 const pipe=run([start,[x,.98,down],[x,y,down],...points(x,y)],.0085,hot?hotPipe:coldPipe)
 arrow(pipe,.62,.0085);return pipe
}
layer('Вода','water')
{
 const shower=(sx,lane)=>(x,y)=>[[x,y,lane],[sx,y,lane],[sx,y,-1.475],[sx,.905,-1.475]]
 const hygienic=(x,y)=>[[x,y,-.665],[x,.70,-.665]]
 // Owner: everything for the kitchen, the basin and the washing machine goes along the towel-rail wall. The kitchen turns left through it,
 // the others turn right along the mirror wall. Nothing crosses the middle of the floor. The lanes are nested, so the pipes do not cross.
 const kitchen=(lane,side,sz)=>(x,y)=>[[x,y,lane],[side,y,lane],[side,y,sz],[-.948,y,sz],[-.948,.50,sz],[-1.10,.50,sz]]
 const mirrorWall=(lane,side,back,sx,...up)=>(x,y)=>[[x,y,lane],[side,y,lane],[side,y,back],[sx,y,back],...up]
 // Order of the consumers along the manifolds is assumed.
 supply(hotOutlets[0],0,true,shower(-.4535,-.72));supply(coldOutlets[0],1,false,shower(-.3785,-.70))
 supply(hotOutlets[1],2,true,hygienic);supply(coldOutlets[1],3,false,hygienic)
 supply(hotOutlets[2],5,true,kitchen(-.56,-.84,1.0));supply(coldOutlets[3],6,false,kitchen(-.53,-.81,1.05));supply(coldOutlets[4],7,false,kitchen(-.50,-.78,1.10))
 supply(hotOutlets[3],8,true,mirrorWall(-.47,-.75,1.505,-.104,[-.104,.99,1.505]));supply(coldOutlets[5],9,false,mirrorWall(-.44,-.72,1.475,0,[0,.99,1.475]))
 supply(coldOutlets[6],10,false,mirrorWall(-.41,-.69,1.445,.70,[.70,.50,1.445]))
 part='water-cold';run([[coldOutlets[2],1.386,-.8005],[.2845,1.12,-.775],[.2845,1.02,-.72]],.0085,coldPipe)
 rod(.2845,1.02,-.715,.012,.03,steel,'z')
 // Concealed bodies of the taps.
 part='wall-box'
 box(-.4155,.946,-1.462,.308,.103,.075,boxBody,.004).name='Внутренний блок душа • 308 × 103 мм'
 for(const x of [-.5155,-.4155,-.3155])rod(x,.946,-1.435,.022,.06,brassBody,'z')
 rod(-.4155,.946,-1.462,.017,.25,brassBody,'x')
 box(.1745,.728,-.660,.10,.10,.07,boxBody,.004).name='Внутренний блок гигиенического душа';rod(.1745,.728,-.645,.018,.06,brassBody,'z')
 box(-.052,1.026,1.505,.19,.10,.07,boxBody,.004).name='Внутренний блок смесителя раковины'
 for(const x of [-.104,0])rod(x,1.026,1.485,.018,.06,brassBody,'z');rod(-.052,1.026,1.505,.014,.13,brassBody,'x')
 part='water-hot';run([[-.5435,.99,-1.462],[-.5435,1.05,-1.475],[-.4565,1.10,-1.475],[-.4565,2.295,-1.475],[-.4565,2.295,-1.41]],.0085,mixedPipe).name='К верхнему душу • смешанная вода'
 // Waste by the owner: 50 mm inside the walls with a 3 % fall, from the door corner under the mixer, along the towel rail wall,
 // into the floor in the shower corner and across to the working stack. The WC goes straight back into the same stack, above that branch.
 part='sewer'
 const wallN=1.522,wallW=-.984,corner=-1.34,fall=.03,alongN=x=>.40-fall*(.83-x),alongW=z=>alongN(wallW)-fall*(wallN-z)
 run([[.83,.75,1.44],[.83,.75,wallN],[.83,alongN(.83),wallN]],.016,net.condensate,.04).name='Дренаж кондиционера • 32 мм'
 const main=run([[.86,alongN(.86),wallN],[wallW,alongN(wallW),wallN],[wallW,alongW(corner),corner],[wallW,-.10,corner],[-.30,-.12,corner],[-.05,-.13,-1.135],[stackX-.135,-.142,-1.135],[stackX,-.25,shaftZ]],.025,sewerPipe,.06)
 main.name='Канализация в стенах • 50 мм, уклон 3 %'
 for(const t of [.13,.52,.86])arrow(main,t,.025)
 for(const t of [.075,.44])slope(main,t,.025)
 for(const [x,y,r,name] of [[.48,.60,.020,'Слив стиральной машины'],[0,.62,.025,'Слив раковины • 50 мм'],[-.48,.60,.020,'Слив сушильной машины']])
  run([[x,y,1.44],[x,y,wallN],[x,alongN(x),wallN]],r,sewerPipe,.04).name=name
 run([[-.4565,-.03,-1.38],[-.4565,-.115,-1.38],[-.4565,-.115,corner]],.025,sewerPipe,.03).name='Слив душа • 50 мм'
 const soil=run([[stackX,.215,-.60],[stackX,.206,-.89],[stackX,.095,shaftZ]],.045,sewerPipe,.05)
 soil.name='Унитаз прямо в стояк • 90 мм';arrow(soil,.46,.045)
 const stack=run([[stackX,2.78,shaftZ],[stackX,-.42,shaftZ]],.055,sewerPipe);stack.name='Рабочий стояк • 110 мм';arrow(stack,.62,.055)
 // The vent stack carries air only: same network, see-through, the arrow points up.
 const air=drawn(networks.drain.color,{transparent:true,opacity:.5}),vent=run([[ventX,-.42,shaftZ],[ventX,2.78,shaftZ]],.055,air);vent.name='Фановый стояк • 110 мм, вентиляция';arrow(vent,.62,.055)
 // Owner: the two are connected. The height is assumed, above every fixture.
 run([[stackX,1.08,shaftZ],[ventX,1.305,shaftZ]],.045,air).name='Перемычка стояков • воздух'
}
part='shaft'
layer('Шахта','water','vent')
{
 // Behind the WC, 750 mm wide inside on sheet 1. The depth is assumed.
 for(const [x,z,w,d] of [[stackX,-1.02,.75,.30],[airX,shaftZ,.18,.18]]){
 const o=box(x,1.23,z,w,3.1,d,flat(halftone,{transparent:true,opacity:.09,depthWrite:false}))
 o.userData.ghost=true;o.add(new T.LineSegments(new T.EdgesGeometry(o.geometry),inkOf(new T.LineBasicMaterial({toneMapped:false}),halftone)))
 }
}
// Owner: the bathroom fan is left of the board and a little in front of it, its duct leaves through the top right corner of the shower wall to the neighbours, not into the shaft.
// The kitchen hood hangs behind the middle of the towel rail wall, its duct goes over the middle of the shower into the shaft.
layer('Вентиляция','vent')
{
 const y=2.663,fanX=-.08,fanZ=-.66,hoodX=-1.19,hoodZ=.02
 part='vent-duct'
 // The two ducts cross over the shower. Round ones do not fit there one above the other, so both go flat at the crossing.
 const flat0=-.84,flat1=-1.16,flatW=-.24,flatE=.06,high=y+.034,low=y-.029
 const toilet=run([[fanX,2.635,fanZ],[fanX,y+.012,fanZ-.02],[fanX,y+.012,flat0]],.05,airDuct,.02);toilet.name='Вытяжка санузла • канал 100 мм'
 box(fanX,high,(flat0+flat1)/2,.11,.055,flat0-flat1,airDuct).name='Вытяжка санузла • плоская вставка 110 × 55 мм'
 const outside=run([[fanX,y+.012,flat1],[fanX,y+.012,-1.80]],.05,airDuct);outside.name='Вытяжка санузла к соседям • канал 100 мм';arrow(outside,.78,.05)
 for(const z of [flat0,flat1])box(fanX,y+.012,z,.12,.112,.02,airDuct,.004)
 const kitchen=run([[hoodX,1.95,hoodZ],[hoodX,y,hoodZ],[hoodX,y,shaftZ],[flatW,y,shaftZ]],.0625,hoodDuct,.10)
 kitchen.name='Вытяжка кухни • канал 125 мм';for(const t of [.42,.78])arrow(kitchen,t,.0625)
 box((flatW+flatE)/2,low,shaftZ,flatE-flatW,.06,.204,hoodDuct).name='Вытяжка кухни • плоская вставка 204 × 60 мм'
 run([[flatE,y,shaftZ],[airX,y,shaftZ],[airX,2.78,shaftZ]],.0625,hoodDuct,.07).name='Вытяжка кухни в шахту • канал 125 мм'
 for(const x of [flatW,flatE])box(x,y-.002,shaftZ,.02,.126,.214,hoodDuct,.004)
 part='vent-fan'
 box(fanX,2.592,fanZ,.16,.012,.16,fanBody,.006);rod(fanX,2.625,fanZ,.05,.06,fanBody)
 for(let i=0;i<5;i++)box(fanX,2.585,fanZ-.05+i*.025,.12,.003,.008,grille)
 mark('fan','toiletAir',fanX,2.583,fanZ,[0,-1,0])
 part='kitchen-hood'
 box(hoodX,1.86,hoodZ,.20,.20,.20,fanBody,.006);box(hoodX-.05,1.74,hoodZ,.34,.05,.60,fanBody,.008).name='Кухонная вытяжка • с обратной стороны стены'
}
layer('Электрика','power')
{
 const top=2.665,E=.968,N=1.505
 const cable=(points,m=net.power,r=.0055)=>as('cable',()=>run(points,r,m,.03)),lit=points=>cable(points,net.lighting)
 const socket=(x,y,z,axis)=>as('socket-box',()=>{const o=rod(x,y,z,.034,.047,boxBody,axis);o.name='Подрозетник 68 мм';return o})
 // Feed from the hallway into a junction above the door.
 as('socket-box',()=>box(E,top,.45,.05,.09,.09,boxBody,.006)).name='Распаечная коробка'
 arrow(cable([[1.35,top,.45],[E,top,.45]],net.power,.008),.4,.006)
 for(const [i,z] of [.943,1.016,1.0892].entries()){
  socket(E-.018,1.091,z,'x')
  if(i!==2)[lit,cable][i]([[E,top-.012*i,.45],[E,top-.012*i,z],[E,1.10,z]])
 }
 cable([[E-.01,1.091,1.016],[E-.01,1.091,1.089]])
 socket(E-.018,1.091,-.047,'x');cable([[E,top,.45],[E,top,-.047],[E,1.10,-.047]]);cable([[E,top+.02,-.047],[-.08,top+.02,-.047],[-.08,top+.02,-.56]])
 as('socket-box',()=>rod(-.08,top+.02,-.56,.03,.03,boxBody)).name='Питание вентилятора'
 // Lights, then the hidden strips.
 lit([[E,top-.02,.45],[.55,top-.02,.45],[.55,top-.02,.84],[.55,2.61,.84]]);lit([[.55,top-.02,.45],[.55,top-.02,-.32],[.55,2.61,-.32]])
 lit([[.55,top-.02,.84],[-.55,top-.02,.84],[-.55,2.61,.84]]);lit([[-.55,top-.02,.84],[-.55,top-.02,-.875],[-.55,2.61,-.875]])
 lit([[E,top-.035,.45],[E,top-.035,1.28],[0,top-.035,1.28],[0,2.62,1.31]])
 for(const s of [-1,1]){lit([[0,top-.035,1.28],[s*.765,top-.035,1.28],[s*.765,top-.035,N],[s*.765,1.60,N]]);for(const y of [1.608,2.102])lit([[s*.765,y,N],[s*.765,y,1.40]])}
 // No cable goes to the manifold board: it has no actuators. The strip under the cabinet is fed from the side wall.
 lit([[.55,top-.045,-.32],[E,top-.045,-.32],[E,top-.045,-.64],[E,1.385,-.64],[.90,1.385,-.64]])
 lit([[.55,top-.045,-.32],[.55,top-.045,-.50],[-.02,top-.045,-.50],[-.02,top-.045,-1.47],[-.02,1.40,-1.47],[-.27,1.40,-1.43]])
 // The floating profile is one strip around the corner, one feed is enough. The strip under the vanity goes from the outlet box.
 lit([[-.55,top-.03,.10],[-.872,top-.03,.10],[-.872,2.657,.10]])
 lit([[.42,.72,N],[.25,.72,N],[.25,.306,N],[.25,.306,1.43]])
 // Outlets behind the machines and the lead of the towel rail (sheet 8, h=1100).
 for(const s of [-1,1]){
  socket(s*.42,.72,1.487,'z')
  cable([[E,top-.05,.45],[E,top-.05-s*.01,N],[s*.42,top-.05-s*.01,N],[s*.42,.72,N]])
 }
 cable([[-.55,top-.03,.024],[-.968,top-.03,.024],[-.968,1.10,.024],[-.92,1.10,.024]]);socket(-.95,1.10,.024,'x')
 // Symbols stand on the devices, facing the room.
 part='socket-box'
 mark('junction','power',E-.03,top,.45,[-1,0,0]);mark('switch','lighting',E-.05,1.091,.943,[-1,0,0]);mark('switch','power',E-.05,1.091,-.047,[-1,0,0])
 for(const z of [1.016,1.0892])mark('socket','power',E-.05,1.091,z,[-1,0,0]).scale.setScalar(.48)
 for(const s of [-1,1])mark('socket','power',s*.42,.72,1.455,[0,0,-1])
 mark('outlet','power',-.91,1.10,.024,[1,0,0]);mark('outlet','power',-.08,top,-.56,[0,-1,0])
 part='ceiling-light'
 for(const [x,z] of [[.55,.84],[.55,-.32],[-.55,.84],[-.55,-.875]])mark('lamp','lighting',x,2.598,z,[0,-1,0])
 // Linear luminaires: a line with a bar at both ends, in the exact place of the strips.
 part='led-strip';model.updateMatrixWorld(true)
 for(const [mesh,id] of [...parts]){
  if(id!=='led-strip'||mesh.material!==led)continue
  const {min,max}=new T.Box3().setFromObject(mesh),size=max.clone().sub(min),c=min.clone().add(max).multiplyScalar(.5),alongX=size.x>size.z,length=alongX?size.x:size.z
  rod(c.x,c.y,c.z,.0065,length,net.lighting,alongX?'x':'z')
  for(const s of [-1,1])alongX?rod(c.x+s*length/2,c.y,c.z,.0065,.07,net.lighting,'z'):rod(c.x,c.y,c.z+s*length/2,.0065,.07,net.lighting,'x')
 }
}
// Water heated floor (owner): one loop of 16 mm pipe, only where people step. None in the shower, under the WC, the machines and the vanity.
// Nested arcs: every arc starts and ends at the wall with the door and embraces the one before it. The turns between them are at that wall too.
// The manifold is on the landing: the pipe comes in through the door to the smallest arc and leaves through the door from the largest one.
// It stays 120 mm away from the walls (sheet 10) and clear of the water pipes along the towel-rail wall. The number of the arcs is assumed.
part='floor-heating'
let heatingLength
layer('Водяной тёплый пол','water')
{
 const y=-.022,count=5,wall=.79,outer=new T.CatmullRomCurve3([
  [wall,-.02],[.52,-.02],[.30,-.04],[.14,-.15],[-.02,-.29],[-.22,-.36],[-.44,-.31],[-.58,-.15],[-.63,.07],[-.63,.34],[-.57,.57],[-.40,.71],[-.16,.76],[.20,.76],[wall,.76]
 ].map(([x,z])=>new V(x,y,z)),false,'centripetal'),path=[[1.15,y,.33]]
 // From the largest arc to the line in the middle of the door, in equal steps: the pipes never touch.
 for(let k=count-1;k>=0;k--){
  const inward=k/(count-.5),arc=[]
  for(let i=0;i<=44;i++){
   const p=outer.getPointAt(i/44),deep=Math.sin(pi*i/44)
   arc.push([p.x+(wall-.94*deep-p.x)*inward,y,p.z+(.37-.17*deep-p.z)*inward])
  }
  path.push(...(k%2?arc.reverse():arc))
 }
 path[0][2]=path[1][2];path.push([1.15,y,path.at(-1)[2]])
 const half=path.length>>1,halves=[path.slice(0,half+1),path.slice(half)].map((points,i)=>run(points,.008,i?net.back:net.flow,.06))
 halves.forEach((pipe,i)=>{pipe.name='Водяной тёплый пол • '+(i?'обратка':'подача')+', труба 16 мм'})
 arrow(halves[0],.012,.008);arrow(halves[0],.45,.008);arrow(halves[1],.5,.008);arrow(halves[1],.93,.008)
 heatingLength=halves.reduce((sum,pipe)=>sum+pipe.geometry.parameters.path.getLength(),0)
}
// Fixtures and machines are hidden together with the finish, only the points where they connect remain.
layer('Точки подключения воды и слива','water')
{
 const ring=(x,y,z,axis,m,r=.026)=>{
  const o=mesh(new T.TorusGeometry(r,.007,10,32),m,x,y,z);if(axis==='x')o.rotation.y=pi/2;if(axis==='y')o.rotation.x=pi/2
  return o
 }
 const wall=1.45,shower=-1.402,wc=-.598
 part='water-point'
 for(const [name,x,y,z,axis,...pipes] of [
  ['стиральная машина',.70,.50,wall,'z',coldPipe],
  ['верхний душ',-.4565,2.295,shower,'z',mixedPipe],
  ['гигиенический душ',.1745,.728,wc,'z',hotPipe,coldPipe],['унитаз',.2845,1.02,-.68,'z',coldPipe]
 ])pipes.forEach((m,i)=>{ring(x+(pipes.length>1?(i-.5)*.104:0),y,z,axis,m).name='Вывод воды • '+name})
 part='drain-point'
 for(const [name,x,y,z,axis,r] of [['раковина',0,.62,wall,'z',.036],['стиральная машина',.48,.60,wall,'z',.032],['сушильная машина',-.48,.60,wall,'z',.032],['душ',-.4565,-.012,-1.38,'y',.036],['кондиционер',.83,.75,wall,'z',.024],['унитаз',boardAxis,.215,wc,'z',.056]])
  ring(x,y,z,axis,name==='кондиционер'?net.condensate:sewerPipe,r).name='Вывод слива • '+name
}
mark('gully','drain',-.4565,.004,-1.18,[0,1,0])
// Call-outs: what it is, then code, size and height h above the finished floor in mm. Rank 1 stays when several layers are on.
// A row ends with the network that gives its colour (ink without one) and the pixels the leader keeps clear of a symbol.
{
 for(const [layer,rank,at,title,text,network,clear] of [
  ['water',1,[.86,2.30,-.83],'Коллекторный щиток','PWC × 7 · PWH × 4'],
  ['water',1,[.65,.80,-.68],'Инсталляция','PWC h 1020 · DN 90'],
  ['water',1,[-.4155,.946,-1.42],'Смеситель душа','PWC + PWH · h 946'],
  ['water',2,[-.4565,2.295,-1.41],'Верхний душ','смешанная вода · h 2295','mixed'],
  ['water',2,[.1745,.728,-.60],'Гигиенический душ','PWC + PWH · h 728'],
  ['water',1,[-.052,1.026,1.47],'Смеситель раковины','PWC + PWH · h 1026'],
  ['water',2,[0,.62,1.45],'Раковина','DN 50 · h 620','drain'],
  ['water',1,[.70,.50,1.45],'Стиральная машина','PWC h 500 · DN 40 h 600','cold'],
  ['water',2,[-.48,.60,1.45],'Сушильная машина','DN 40 · h 600','drain'],
  ['water',2,[.83,.75,1.44],'Кондиционер','конденсат DN 32 · h 750','condensate'],
  ['water',1,[-1.10,.50,1.05],'Кухня','PWC × 2 · PWH · h 500'],
  ['water',1,[stackX,2.45,shaftZ],'Рабочий стояк','DN 110','drain'],
  ['water',1,[ventX,2.62,shaftZ],'Фановый стояк','вентиляция · DN 110','drain'],
  ['water',1,[-.75,.352,1.522],'DN 50','уклон 3 %','drain'],
  ['water',2,[-.984,.297,-.05],'DN 50','уклон 3 %','drain'],
  ['water',1,[stackX,.207,-.88],'Слив унитаза','DN 90 · прямо в стояк','drain'],
  ['water',2,[-.4565,0,-1.18],'Трап душа','DN 50','drain'],
  ['water',1,[.20,-.022,.76],'Тёплый пол',`труба 16 · ${Math.round(heatingLength)} м`,'flow'],
  ['power',1,[.95,2.665,.45],'Распаечная коробка','ввод из коридора','power',14],
  ['power',1,[.90,1.091,.943],'Свет и подсветка','выключатель · h 1091','lighting',14],
  ['power',1,[.90,1.091,1.05],'2 розетки','h 1091','power',14],
  ['power',2,[.90,1.091,-.047],'Вентиляция','выключатель · h 1091','power',14],
  ['power',1,[.42,.72,1.45],'Стиральная машина','розетка · h 720','power',14],
  ['power',2,[-.42,.72,1.45],'Сушильная машина','розетка · h 720','power',14],
  ['power',1,[-.91,1.10,.024],'Полотенцесушитель','вывод кабеля · h 1100','power',14],
  ['power',2,[-.08,2.66,-.56],'Вентилятор','вывод кабеля','power',14],
  ['power',1,[-.55,2.60,.84],'Светильник × 4','','lighting',14],
  ['power',2,[-.876,2.657,.60],'Парящий профиль','LED','lighting'],
  ['power',2,[.30,2.612,1.312],'Над зеркалом','LED','lighting'],
  ['power',2,[.765,1.608,1.40],'Полки × 4','LED','lighting'],
  ['power',2,[.80,1.382,-.566],'Под шкафом','LED','lighting'],
  ['power',2,[-.55,1.384,-1.43],'Ниша душа','LED','lighting'],
  ['power',2,[.20,.297,1.43],'Под тумбой','LED','lighting'],
  ['vent',1,[-.08,2.60,-.66],'Вентилятор санузла','ETA · Ø 100','toiletAir'],
  ['vent',1,[-.08,2.675,-1.55],'Канал санузла','Ø 100 · к соседям','toiletAir'],
  ['vent',1,[-1.19,2.663,-.70],'Канал кухни','ETA · Ø 125','kitchenAir'],
  ['vent',1,[-1.24,1.74,.20],'Кухонная вытяжка','за стеной','kitchenAir'],
  ['vent',1,[airX,2.70,shaftZ],'Вентканал кухни','в шахте, отдельно от стояков','kitchenAir']
 ])callouts.add(layer,rank,at,title,text,networks[network]?.color,clear)
 for(const id of ['water','power','vent'])for(const group of layers[id])group.traverse(o=>{
  const path=o.geometry?.parameters?.path
  if(path?.getPointAt)for(let i=0,n=Math.max(2,Math.ceil(path.getLength()/.09));i<=n;i++)callouts.busy(id,path.getPointAt(i/n))
 })
 for(let x=.12;x<.95;x+=.12)for(let y=.1;y<2.6;y+=.12)callouts.busy('water',new V(x,y,-.8))
}
// The frame next to the camera turns translucent so that pipes and cables stay readable.
function tintFrame(near=''){
 for(const side in studs){const m=studs[side],faint=near.includes(side);if(m.transparent!==faint)m.needsUpdate=true;m.transparent=faint;m.opacity=faint?evening?.24:.13:1;m.depthWrite=!faint}
}
