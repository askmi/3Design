// Inlined into scene.js by the build. Metres, world axes: z+ is the mirror wall, x+ is the door wall.
// Board and pipes: site photo manifold-board-site-photo. Water points: sheet 9. Frame: 75 mm studs every 400 mm (owner).
const steel=plain(0xc9cdd0,.3,.8,{envMapIntensity:1.8}),brass=plain(0xb8975a,.35,.75),rubber=plain(0x23262a,.6)
const redPlastic=plain(0xd0392b,.5),bluePlastic=plain(0x1f5fc4,.5),greenPlastic=plain(0x147a4b,.5),hose=plain(0xe8eef0,.2,0,{transparent:true,opacity:.42,depthWrite:false})
const redSleeve=plain(0xd8391f,.75),blueSleeve=plain(0x1c62c9,.75),corrugated=plain(0x8f2a1c,.7)
{
 const canvas=document.createElement('canvas');canvas.width=64;canvas.height=8
 const c=canvas.getContext('2d'),shade=c.createLinearGradient(0,0,64,0)
 shade.addColorStop(0,'#000');shade.addColorStop(.5,'#fff');shade.addColorStop(1,'#000');c.fillStyle=shade;c.fillRect(0,0,64,8)
 const rings=new T.CanvasTexture(canvas);rings.wrapS=rings.wrapT=T.RepeatWrapping;rings.repeat.set(60,1)
 corrugated.bumpMap=rings;corrugated.bumpScale=2
}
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
const boardAxis=.511,outletRow=n=>Array.from({length:n},(_,i)=>boardAxis+(i-(n-1)/2)*.05)
const hotOutlets=outletRow(4),coldOutlets=outletRow(7),drainHoses=[boardAxis-.205,boardAxis+.205]
part='manifold'
{
 group('Коллекторный щиток • по фото с объекта',0,0,-.8365)
 const nut=steel.clone();nut.flatShading=true
 // Five-bar tread plate: groups of five parallel lens-shaped ribs, every next group is turned by 90 degrees.
 const n=256,height=new Float32Array(n*n),step=.125,half=.275,wide=.036
 for(let j=0;j<n;j++)for(let i=0;i<n;i++)for(const [cx,cy,s] of [[.5,.5,1],[0,0,-1],[1,0,-1],[0,1,-1],[1,1,-1]]){
  const x=i/n-cx,y=j/n-cy,along=(x+s*y)*Math.SQRT1_2/half,across=(x-s*y)*Math.SQRT1_2,k=Math.round(across/step)
  if(Math.abs(k)>2||Math.abs(along)>=1)continue
  const v=(across-k*step)/(wide*(1-along*along));if(Math.abs(v)<1)height[j*n+i]=(1-v*v)*Math.sqrt(1-along*along)
 }
 const canvas=document.createElement('canvas');canvas.width=canvas.height=n
 const c=canvas.getContext('2d'),image=c.createImageData(n,n),h=(i,j)=>height[(j+n)%n*n+(i+n)%n]
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){
  const dx=(h(i-1,j)-h(i+1,j))*2.6,dy=(h(i,j+1)-h(i,j-1))*2.6,l=Math.hypot(dx,dy,1)
  image.data.set([(dx/l*.5+.5)*255,(dy/l*.5+.5)*255,(1/l*.5+.5)*255,255],(j*n+i)*4)
 }
 c.putImageData(image,0,0)
 const tread=new T.CanvasTexture(canvas);tread.wrapS=tread.wrapT=T.RepeatWrapping;tread.repeat.set(14,21);tread.anisotropy=16
 // The sheet covers the whole back of the cabinet: 796 mm between the black sides, 1200 mm from bottom to top.
 box(boardAxis,1.996,-.0015,.796,1.2,.003,plain(0xc9ccce,.34,.85,{normalMap:tread,envMapIntensity:1.35})).name='Щит из рифлёного алюминия • 796 × 1200 мм'
 for(const dx of [-.365,.365])for(const y of [1.45,1.996,2.542]){rod(boardAxis+dx,y,.002,.013,.004,steel,'z');rod(boardAxis+dx,y,.006,.006,.006,nut,'z')}
 // FAR parts. Sizes in mm come from the maker's dimension sheets (far.eu), the assembly from the site photo.
 // Cast bodies are blasted brass under satin chrome: silvery with a fine grain. Hexagons and threads are machined and smooth.
 const grain=(()=>{
  const n=256,canvas=document.createElement('canvas');canvas.width=canvas.height=n
  const c=canvas.getContext('2d'),image=c.createImageData(n,n);let seed=7
  const random=()=>(seed=seed*16807%2147483647)/2147483647,noise=Float32Array.from({length:n*n},random)
  const at=(i,j)=>{let v=0;for(let b=-1;b<2;b++)for(let a=-1;a<2;a++)v+=noise[(j+b+n)%n*n+(i+a+n)%n];return v/9}
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
   const dx=(at(i-1,j)-at(i+1,j))*1.5,dy=(at(i,j+1)-at(i,j-1))*1.5,l=Math.hypot(dx,dy,1)
   image.data.set([(dx/l*.5+.5)*255,(dy/l*.5+.5)*255,(1/l*.5+.5)*255,255],(j*n+i)*4)
  }
  c.putImageData(image,0,0)
  const t=new T.CanvasTexture(canvas);t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=16;return t
 })()
 const cast=plain(0xd6d8d8,.45,.86,{normalMap:grain,normalScale:new T.Vector2(1.7,1.7),envMapIntensity:2.2})
 const machined=plain(0xd3d5d6,.20,.95,{envMapIntensity:1.8}),chrome=plain(0xeef0f2,.17,.9,{envMapIntensity:2.4})
 const nickel=plain(0xc3b49c,.27,.92,{envMapIntensity:1.7}),yellowBrass=plain(0xc79a45,.28,.9,{envMapIntensity:1.5})
 const black8144=plain(0x17181a,.55),wheelGreen=plain(0x0f7d43,.42),oring=plain(0x101112,.7),mm=.001,grainTile=.016
 const up=new V(0,1,0),axes={x:new V(1,0,0),'-x':new V(-1,0,0),y:up,'-y':new V(0,-1,0),z:new V(0,0,1)}
 function put(geo,m,x,y,z,dir='y'){const o=mesh(geo,m,x,y,z);o.quaternion.setFromUnitVectors(up,axes[dir]);return o}
 function grainScale(geo,u,v){const a=geo.attributes.uv;for(let i=0;i<a.count;i++)a.setXY(i,a.getX(i)*Math.max(1,Math.round(u/grainTile)),a.getY(i)*v/grainTile);return geo}
 // Turned part: [radius, height] in mm along the axis; sharp corners get a small bevel that catches the light.
 function turned(profile,m,x,y,z,dir='y',segments=56){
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
  const o=put(new T.LatheGeometry([...profile,[0,length]].map(q=>new T.Vector2(q[0]*mm,q[1]*mm)),48),m,x,y,z,dir);return o
 }
 function picture(w,h,draw,srgb=true){
  const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;draw(canvas.getContext('2d'),w,h)
  const t=new T.CanvasTexture(canvas);t.anisotropy=16;if(srgb)t.colorSpace=T.SRGBColorSpace;return t
 }
 const logo=(c,x,y,size,color)=>{c.save();c.translate(x,y);c.transform(1,0,-.16,1,0,0);c.fillStyle=color;c.font=`900 ${size}px Arial, sans-serif`;c.textAlign='center';c.textBaseline='middle';c.fillText('FAR',0,0);c.restore()}
 // Relief lettering of the casting: a light edge above, a dark one below.
 function relief(text,rotate){
  const map=picture(256,rotate?512:128,(c,w,h)=>{
   c.translate(w/2,h/2);if(rotate)c.rotate(-pi/2);c.font='900 '+(text.length>3?84:112)+'px Arial, sans-serif';c.textAlign='center';c.textBaseline='middle'
   for(const [d,color] of [[-3,'rgba(255,255,255,.85)'],[3,'rgba(30,32,34,.8)'],[0,'rgba(150,153,155,.95)']]){c.fillStyle=color;c.fillText(text,d*.6,d)}
  })
  return plain(0xffffff,.45,.6,{map,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2})
 }
 const reliefFAR=relief('FAR'),reliefUp=relief('FAR',true)
 // A patch that hugs a cylinder of radius r and faces the room.
 function wrap(m,r,w,h,x,y,z,axis='y'){
  const a=w/r,geo=new T.CylinderGeometry(r,r,h,20,1,true,-a/2,a)
  const o=mesh(geo,m,x,y,z);if(axis==='x')o.rotation.z=pi/2;return o
 }
 const labelYellow=plain(0xf2c21a,.5,0,{map:picture(96,128,(c,w,h)=>{c.fillStyle='#fff';c.fillRect(0,0,w,h);c.fillStyle='#222';c.font='700 54px Arial';c.textAlign='center';c.fillText('300',w/2,62);c.font='700 40px Arial';c.fillText('µm',w/2,106)})})
 // Gauge 2501: 52 mm across, 28 mm deep, a black case, a red pointer over a black one and a red knob.
 function dial(max,value){
  return plain(0xffffff,.22,0,{map:picture(512,512,(c,w)=>{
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
  })})
 }
 function gauge(x,y,z,max,value,stem){
  part='far-gauge'
  turned([[0,0],[24.5,0],[26,1.5],[26,26.5],[25.4,28],[23.6,28],[23.6,26.2],[0,26.2]],black8144,x,y,z,'z')
  mesh(new T.CircleGeometry(23.6*mm,56),dial(max,value),x,y,z+26.5*mm)
  mesh(new T.RingGeometry(23.5*mm,24.3*mm,56),chrome,x,y,z+28.2*mm)
  turned([[0,0],[4.4,0],[4.4,2.2],[3.6,3],[0,3]],plain(0xd8261a,.4),x,y,z+26.6*mm,'z',24)
  if(stem==='down'){nutOf(14,9,x,y-35*mm,z+12*mm,'y',yellowBrass);turned([[0,0],[5.5,0],[5.5,8],[0,8]],yellowBrass,x,y-41*mm,z+12*mm)}
  else{nutOf(14,8,x,y,z-8*mm,'z',yellowBrass)}
 }
 // One inlet from bottom to top as on the photo: elbow out of the wall, ball valve, filter 39A4, reducer 2855, elbow into the wall.
 function inlet(x,capColor,drain){
  const z=.058,foot=2.075,left=x-.062
  const elbow=(y,s)=>{
   part='manifold'
   const path=new T.CurvePath();path.add(new T.LineCurve3(new V(0,0,-z+.0005),new V(0,0,-.018)));path.add(new T.QuadraticBezierCurve3(new V(0,0,-.018),new V(0,0,0),new V(0,s*.018,0)))
   mesh(new T.TubeGeometry(path,40,.0125,24),nickel,x,y,z)
   turned([[0,0],[14.8,0],[14.8,4],[13.4,5],[13.4,9],[14.8,10],[14.8,14],[13.4,15],[13.4,18],[0,18]],nickel,x,y+s*.017,z,s>0?'y':'-y')
   turned([[14,0],[20,0],[20,2.5],[14,2.5]],nickel,x,y,.0002,'z')
  }
  elbow(foot,1)
  // Ball valve 3047 C with the black handle 8144; along the pipe means open.
  part='far-valve'
  const valve=foot+.070
  nutOf(30,15,x,valve-.036,z);turned([[0,0],[11.5,0],[11.5,8],[0,8]],cast,x,valve-.0215,z)
  turned([[0,-16],[13,-16],[16.5,-12],[16.5,11],[14.5,14],[14.5,17],[0,17]],cast,x,valve,z);nutOf(28,14.5,x,valve+.0165,z)
  turned([[0,0],[8.5,0],[8.5,22],[0,22]],cast,x,valve,z+.012,'z',32);wrap(reliefFAR,.0167,.017,.0085,x,valve-.006,z).rotation.y=-.9
  turned([[0,0],[10.5,0],[10.5,7],[7,11],[0,11]],black8144,x,valve,z+.029,'z',36)
  const grip=new T.Shape(),a=30.5*mm,b=6.2*mm;grip.moveTo(-b*.72,-a);grip.quadraticCurveTo(0,-a-.0012,b*.72,-a);grip.quadraticCurveTo(b*1.02,-a*.55,b*1.55,0);grip.quadraticCurveTo(b*1.02,a*.55,b*.72,a);grip.quadraticCurveTo(0,a+.0012,-b*.72,a);grip.quadraticCurveTo(-b*1.02,a*.55,-b*1.55,0);grip.quadraticCurveTo(-b*1.02,-a*.55,-b*.72,-a)
  mesh(new T.ExtrudeGeometry(grip,{depth:9*mm,bevelEnabled:true,bevelThickness:1.6*mm,bevelSize:1.6*mm,bevelSegments:4,curveSegments:16}),black8144,x,valve,z+.0385).name='Ручка крана'
  turned([[0,0],[7.8,0],[7.8,1.2],[7,2],[0,2]],capColor,x,valve,z+.0492,'z',40)
  // Filter 39A4 3/4": A 125, B 39, C 59, D 88, E 62, F 76, G 62.
  part='far-filter'
  const mid=valve+.031-.012+.062
  thread(13.2,14,x,mid-.062,z);turned([[0,0],[13.2,0],[13.2,9],[0,9]],machined,x,mid-.049,z)
  nutOf(35,15,x,mid-.0535,z);turned([[0,0],[14.6,0],[14.6,2],[13.8,3],[14.6,4],[14.6,72],[13.8,73],[14.6,74],[14.6,76],[0,76]],cast,x,mid-.038,z)
  nutOf(35,15,x,mid+.0385,z);turned([[0,0],[13.2,0],[13.2,10],[0,10]],machined,x,mid+.0525,z);thread(13.2,14,x,mid+.062,z)
  const bulge=new T.SphereGeometry(.0258,48,32);mesh(grainScale(bulge,.16,.08),cast,x-.0115,mid,z)
  turned([[0,0],[25.6,0],[29.2,3],[29.2,15],[0,15]],cast,x-.031,mid,z,'x').rotation.x=0
  turned([[0,0],[28.6,0],[31,2.4],[31,12],[29.8,13.2],[0,13.2]],cast,x-.0335,mid,z,'x').position.x-=.0005
  const bend=new T.CurvePath(),r=.0285;bend.add(new T.QuadraticBezierCurve3(new V(0,-r,0),new V(0,-r*.42,0),new V(r*.293,-r*.293,0)));bend.add(new T.QuadraticBezierCurve3(new V(r*.293,-r*.293,0),new V(r*.58,0,0),new V(r+.004,0,0)))
  mesh(grainScale(new T.TubeGeometry(bend,40,.0276,56),.05,.17),cast,left,mid,z)
  turned([[0,-46],[26.8,-46],[27.6,-45],[27.6,-28],[0,-28]],cast,left,mid,z)
  turned([[0,-59.5],[25.6,-59.5],[26.6,-58.4],[26.6,-46],[0,-46]],chrome,left,mid,z)
  turned([[0,20],[9.3,20],[9.3,39],[0,39]],cast,left,mid,z);wrap(reliefUp,.0279,.014,.028,left,mid-.0285,z)
  wrap(labelYellow,.0269,.009,.0115,left+.0115,mid-.0525,z+.0003).rotation.y=.42;
  g.children.at(-1).position.x=left
  // Drain cock: neck, black lever, knurled nut, hose tail, cap on a cord.
  nutOf(24,6.5,left,mid-.066,z);turned([[0,0],[9,0],[9,16],[0,16]],cast,left,mid-.082,z)
  turned([[0,0],[5,0],[5,15],[0,15]],black8144,left,mid-.079,z+.004,'z',24)
  box(left-.006,mid-.079,z+.0205,.033,.0085,.005,black8144,.002)
  const knurl=new T.Shape();for(let i=0;i<=72;i++){const a=i/72*2*pi,q=(i%2?13.2:12.1)*mm;knurl[i?'lineTo':'moveTo'](q*Math.cos(a),q*Math.sin(a))}
  const knurled=(k,h)=>{const o=new T.ExtrudeGeometry(knurl,{depth:h*mm,bevelEnabled:true,bevelThickness:.6*mm,bevelSize:.5*mm,bevelSegments:1});o.scale(k,k,1);o.rotateX(-pi/2);return o}
  put(knurled(1,8),machined,left,mid-.096,z)
  turned([[0,-125],[4.6,-125],[6.2,-121],[5.4,-120.6],[6.4,-115.5],[5.4,-115],[6.4,-110],[5.4,-109.5],[6.4,-104],[6.4,-95],[0,-95]],machined,left,mid,z,'y',36)
  run([[left+.010,mid-.092,z+.004],[left+.026,mid-.094,z+.004],[left+.034,mid-.116,z+.002],[left+.036,mid-.130,z]],.0011,plain(0xe9e7e0,.6),.012)
  put(knurled(.62,7),machined,left+.036,mid-.138,z,'y')
  gauge(left,mid+.072,z-.012,25,6,'down')
  // Reducer 2855 3/4": A 140, B 121, C 97. The bonnet points to the right, the flow goes up.
  part='far-reducer'
  const core=mid+.076-.013+.0485,s=.0485
  for(const e of [-1,1]){nutOf(32,13,x,core+(e>0?s-.013:-s),z,'y',cast);turned([[0,0],[14.2,0],[17,7],[24,26],[0,26]],cast,x,core-e*(s-.012)*-1,z,e>0?'-y':'y')}
  turned([[0,-19],[17,-18.4],[25,-13],[28.4,-5],[28.6,2],[28.6,34],[30.2,35.6],[30.2,52],[29,54],[19,63],[0,63]],cast,x,core,z,'x')
  nutOf(35,9,x+.0625,core,z,'x',cast);turned([[0,71],[18,71],[18,117.5],[0,117.5]],cast,x,core,z,'x')
  turned([[0,117.5],[17.6,117.5],[18.1,118],[18.1,120],[17,121],[0,121]],wheelGreen,x,core,z,'x').name='Зелёная крышка редуктора'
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
 function disc(cold){return discs[cold]??=plain(0xffffff,.6,0,{map:picture(256,256,(c,w)=>{
  c.fillStyle=cold?'#1746a8':'#d3221c';c.fillRect(0,0,w,w);c.translate(w/2,w/2);c.strokeStyle='#fff';c.fillStyle='#fff';c.lineWidth=7
  for(const s of [-1,1]){c.beginPath();c.arc(0,0,97,-pi/2+s*.62,-pi/2+s*1.75,s<0);c.stroke();const a=-pi/2+s*1.8;c.save();c.translate(97*Math.cos(a),97*Math.sin(a));c.rotate(a+s*pi/2);c.beginPath();c.moveTo(20,0);c.lineTo(-8,-13);c.lineTo(-8,13);c.fill();c.restore()}
  c.fillRect(-45,-100,90,38);logo(c,0,-80,36,cold?'#1746a8':'#d3221c')
  c.font='800 50px Arial';c.textAlign='center';c.textBaseline='middle';c.fillText('A',-58,36);c.fillText('C',58,36);c.font='800 40px Arial';c.fillText('+',-46,78);c.fillText('–',46,78)
  c.fillStyle='#b9bec2';c.fillRect(-13,30,26,82);c.strokeStyle='#5d6367';c.lineWidth=3;c.strokeRect(-13,30,26,82)
 })})}
 inlet(boardAxis-.170,plain(0xd0392b,.4),drainHoses[0]);inlet(boardAxis+.170,plain(0x1d4fb4,.4),drainHoses[1])
 const wheel=new T.Shape();for(let i=0;i<=120;i++){const a=i/120*2*pi,q=(16.6-1.7*Math.max(0,Math.cos(a*10))**2)*mm;wheel[i?'lineTo':'moveTo'](q*Math.cos(a),q*Math.sin(a))}
 const wheelGeo=new T.ExtrudeGeometry(wheel,{depth:16*mm,bevelEnabled:true,bevelThickness:1.2*mm,bevelSize:.9*mm,bevelSegments:3})
 // MULTIFAR section 3/4": outlets every 45 mm, B 32, D 18, E 49; the male end is on the left.
 function section(from,count,y,z,cold){
  const length=(59+45*(count-1))*mm
  thread(13.2,14,from,y,z,'x');turned([[0,13],[15.4,13],[15.4,length/mm-15],[17.4,length/mm-14],[0,length/mm-14]],cast,from,y,z,'x')
  nutOf(35,14.5,from+length-.0145,y,z,'x',cast,pi/6)
  for(let i=0;i<count;i++){
   const x=from+.028+i*.045
   turned([[0,0],[13.6,0],[12.6,9],[11.6,18],[0,18]],cast,x,y,z,'-y',40)
   turned([[0,0],[14,0],[13.4,20],[13.4,25],[0,25]],cast,x,y,z,'z',40)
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
  thread(13,11,x,y,z,dir);turned([[0,10],[15,10],[15,13.5],[14,13.5],[14,16],[0,16]],oring,x,y,z,dir)
  nutOf(48,15,x+(dir==='x'?1:-1)*.0155,y,z,dir,cast)
  turned([[0,30],[25,30],[25,31.5],[22.2,34.5],[0,34.5]],cast,x,y,z,dir)
  const dome=turned([[0,33],[21.8,33],[21.8,69],[21.2,72],[19.6,74],[17,75],[0,75]],cast,x,y,z,dir,96),p=dome.geometry.attributes.position
  for(let i=0;i<p.count;i++){
   const q=Math.hypot(p.getX(i),p.getZ(i)),a=Math.atan2(p.getZ(i),p.getX(i)),d=a-Math.round(a/(pi/3))*pi/3,k=Math.min(1,.0196/Math.cos(d)/Math.max(q,1e-6))
   p.setX(i,p.getX(i)*k);p.setZ(i,p.getZ(i)*k)
  }
  dome.geometry.computeVertexNormals();dome.name='Гаситель гидроудара'
 }
 // Feed: a straight fitting and an elbow that goes into the wall.
 function feed(x,y,z,s){
  part='manifold';const dir=s>0?'x':'-x'
  nutOf(30,12,x,y,z,dir,nickel);turned([[0,12],[13,12],[13,17],[0,17]],nickel,x,y,z,dir);nutOf(27,9,x+s*.017,y,z,dir,nickel)
  turned([[0,26],[14.8,26],[14.8,30],[13.4,31],[13.4,36],[14.8,37],[14.8,41],[12.5,43],[0,43]],nickel,x,y,z,dir)
  const path=new T.CurvePath();path.add(new T.LineCurve3(new V(s*.040,0,0),new V(s*.048,0,0)));path.add(new T.QuadraticBezierCurve3(new V(s*.048,0,0),new V(s*.066,0,0),new V(s*.066,0,-.018)));path.add(new T.LineCurve3(new V(s*.066,0,-.018),new V(s*.066,0,-z+.0005)))
  mesh(new T.TubeGeometry(path,48,.0125,24),nickel,x,y,z)
 }
 function outlets(xs,slots,y,z,sleeve){
  part='manifold'
  xs.forEach((x,i)=>{
   nutOf(25,17,x,y-.034,z,'y');g.children.at(-1).position.y=y-.0345
   turned([[0,0],[11,0],[11,6],[0,6]],machined,x,y-.0400,z)
   turned([[0,0],[13.6,0],[14.8,1.5],[14.8,113.5],[13.6,115],[0,115]],sleeve,x,y-.155,z,'y',36)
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
 const hotY=1.90,coldY=1.68,hotZ=.046,coldZ=.078,seat=.013
 part='far-manifold-hot'
 const hot=section(boardAxis-.0675-.028,4,hotY,hotZ,false)
 outlets(hot.outlets,hotOutlets,hotY,hotZ,redSleeve)
 feed(boardAxis-.0675-.028+.004,hotY,hotZ,-1);arrestor(boardAxis-.0675-.028+hot.length-.010,hotY,hotZ,'x')
 // The cold side is two sections, three and four outlets, screwed together: the gap after the third outlet is on the photo.
 const coldLength=.149+.194-seat,coldFrom=boardAxis-.0015-coldLength/2
 part='far-manifold-cold'
 const cold3=section(coldFrom,3,coldY,coldZ,true),cold4=section(coldFrom+cold3.length-seat,4,coldY,coldZ,true)
 outlets([...cold3.outlets,...cold4.outlets],coldOutlets,coldY,coldZ,blueSleeve)
 part='far-arrestor';nutOf(32,24,coldFrom+.010,coldY,coldZ,'-x',machined)
 arrestor(coldFrom-.003,coldY,coldZ,'-x');feed(cold4.outlets[3]+.031-.002,coldY,coldZ,1)
 for(const s of [-1,1]){bracket(boardAxis+s*.045,hotY,hotZ);bracket(boardAxis+s*.119,coldY,coldZ)}
}
// Everything the finish hides. Shown by the X-ray only.
const systems=new T.Group();systems.visible=false;systems.name='Рентген';scene.add(systems)
const glowing=(color,props={})=>plain(color,.5,0,{emissive:color,emissiveIntensity:.38,...props})
const hotPipe=glowing(0xff6040),coldPipe=glowing(0x409cff),sewerPipe=glowing(0x8b949c,{transparent:true,opacity:.75}),cableMat=glowing(0xffc23d),heatMat=glowing(0xff8fc7),stud=plain(0xc3ced8,.45,.35,{emissive:0x5c6a76,emissiveIntensity:.35})
const studs=Object.fromEntries(['W','N','E'].map(side=>[side,stud.clone()]))
const boxBody=glowing(0xffa24d,{transparent:true,opacity:.6}),brassBody=glowing(0xd8b25e)
const layers={}
function layer(name,...shownIn){const o=group(name);systems.add(o);for(const id of shownIn)(layers[id]??=[]).push(o);return o}
part='frame'
layer('Каркас перегородок • профиль 75 мм, шаг 400','frame','water','power')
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
 for(const x of [.12,.225,.80,.895]){box(x,.54,-.632,.027,1.08,.027,stud)}
 for(const y of [.014,1.075])box(.507,y,-.632,.80,.027,.027,stud)
}
part='block-wall'
layer('Существующие стены • блок','frame','water','power')
{
 const ghostBlock=new T.MeshBasicMaterial({color:0xcfd6da,transparent:true,opacity:.055,depthWrite:false}),line=new T.LineBasicMaterial({color:0x8d9aa5,transparent:true,opacity:.30})
 function blocks(x0,x1,z0,z1){
  const x=(x0+x1)/2,z=(z0+z1)/2,w=x1-x0,d=z1-z0,o=box(x,1.36,z,w,2.72,d,ghostBlock),along=w>d,points=[]
  o.userData.ghost=true;o.add(new T.LineSegments(new T.EdgesGeometry(o.geometry),line))
  for(let k=0;k<11;k++){
   const y=-1.36+k*.25,at=u=>along?[u,-0]:[0,u]
   for(const s of [-1,1]){
    const p=(u,yy)=>along?points.push(u,yy,s*d/2):points.push(s*w/2,yy,u),L=(along?w:d)/2
    p(-L,y);p(L,y)
    for(let u=-L+(k%2?.3:.6);u<L;u+=.6){p(u,y);p(u,Math.min(1.36,y+.25))}
   }
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(points,3));o.add(new T.LineSegments(g,line))
 }
 blocks(.206,1.05,-1.052,-.862);blocks(.10,.206,-1.55,-.862);blocks(-.99,.206,-1.75,-1.55)
}
part='installation'
layer('Инсталляция • рама 500 мм','frame','water')
{
 const blue=plain(0x2456b8,.45,.2,{emissive:0x12306a,emissiveIntensity:.5}),tank=plain(0xe7ecef,.6,0,{emissive:0x555a5e,emissiveIntensity:.3}),x=.512,z=-.715
 for(const s of [-1,1]){box(x+s*.23,.54,z,.04,1.08,.04,blue);box(x+s*.23,.006,z+.02,.09,.012,.12,blue);rod(x+s*.23,1.02,z-.065,.006,.11,steel,'z')}
 for(const y of [1.06,.40,.20])box(x,y,z,.42,.04,.035,blue)
 box(x,.80,z-.005,.40,.42,.085,tank,.02).name='Бачок'
 box(.512,.95,z+.055,.215,.13,.06,plain(0x3b6fd0,.6),.004).name='Окно кнопки смыва'
 run([[x,.60,z],[x,.345,z],[x,.345,-.61]],.024,tank,.05);run([[x,.215,-.60],[x,.215,z],[x,-.10,z]],.045,sewerPipe,.07)
 for(const s of [-1,1])rod(x+s*.09,.32,-.655,.006,.13,steel,'z')
 for(const hx of drainHoses)rod(hx,1.09,-.79,.013,.05,plain(0x6e747a,.6)).name='Ввод дренажа'
}
// Seven cold and four hot outlets on the photo match the water points of sheet 9.
const floorHot=-.040,floorCold=-.062,down=-.828
function supply(outlet,i,hot,points){
 const x=.40+i*.026,start=[outlet,1.386,-.8005]
 part=hot?'water-hot':'water-cold'
 const y=hot?floorHot:floorCold
 return run([start,[x,1.16,down],[x,y,down],...points(x,y)],.0085,hot?hotPipe:coldPipe)
}
layer('Вода','water')
{
 const shower=(sx,lane)=>(x,y)=>[[x,y,lane],[sx,y,lane],[sx,y,-1.475],[sx,.905,-1.475]]
 const hygienic=sx=>(x,y)=>[[x,y,-.665],[sx,y,-.665],[sx,.70,-.665]]
 const basin=(sx,lane)=>(x,y)=>[[x,y,lane],[sx,y,lane],[sx,y,1.51],[sx,.99,1.51]]
 const kitchen=(sz,lane)=>(x,y)=>[[x,y,lane],[-.70,y,lane],[-.70,y,sz],[-.9735,y,sz],[-.9735,.50,sz],[-1.10,.50,sz]]
 // Order of the consumers along the manifolds is assumed.
 supply(hotOutlets[0],0,true,shower(-.41,-.72));supply(coldOutlets[0],1,false,shower(-.335,-.70))
 supply(hotOutlets[1],2,true,hygienic(.210));supply(coldOutlets[1],3,false,hygienic(.250))
 supply(coldOutlets[2],4,false,(x)=>[[x,.30,down]]).visible=false
 supply(hotOutlets[2],5,true,basin(-.10,-.52));supply(coldOutlets[3],6,false,basin(-.05,-.48))
 supply(hotOutlets[3],7,true,kitchen(1.0,-.44))
 supply(coldOutlets[4],8,false,kitchen(1.05,-.40));supply(coldOutlets[5],9,false,kitchen(1.10,-.36))
 supply(coldOutlets[6],10,false,(x,y)=>[[x,y,-.32],[.70,y,-.32],[.70,y,1.51],[.70,.50,1.51],[.70,.50,1.44]])
 part='water-cold';run([[coldOutlets[2],1.386,-.8005],[.40,1.16,down],[.34,1.02,down],[.34,1.02,-.72]],.0085,coldPipe)
 rod(.34,1.02,-.715,.012,.03,steel,'z')
 // Concealed bodies of the taps.
 part='wall-box'
 box(-.372,.946,-1.462,.308,.103,.075,boxBody,.004).name='Внутренний блок душа • 308 × 103 мм'
 for(const x of [-.472,-.372,-.272])rod(x,.946,-1.435,.022,.06,brassBody,'z')
 rod(-.372,.946,-1.462,.017,.25,brassBody,'x')
 box(.230,.728,-.660,.10,.10,.07,boxBody,.004).name='Внутренний блок гигиенического душа';rod(.230,.728,-.645,.018,.06,brassBody,'z')
 box(-.052,1.026,1.505,.19,.10,.07,boxBody,.004).name='Внутренний блок смесителя раковины'
 for(const x of [-.104,0])rod(x,1.026,1.485,.018,.06,brassBody,'z');rod(-.052,1.026,1.505,.014,.13,brassBody,'x')
 part='water-hot';run([[-.50,.99,-1.462],[-.50,1.05,-1.475],[-.413,1.10,-1.475],[-.413,2.295,-1.475],[-.413,2.295,-1.41]],.0085,plain(0xc58cff,.5,0,{emissive:0xc58cff,emissiveIntensity:.35})).name='К верхнему душу • смешанная вода'
 // Waste: 90 mm from the WC, 50 mm from the shower, the basin and both machines.
 part='sewer'
 run([[.512,-.10,-.72],[.512,-.13,-.72],[.512,-.13,-.86]],.045,sewerPipe,.05).name='К стояку'
 run([[-.413,-.03,-1.38],[-.413,-.12,-1.38],[-.413,-.12,-.78],[.47,-.12,-.78]],.025,sewerPipe,.06).name='Слив душа • 50 мм'
 run([[0,.84,1.40],[0,.62,1.40],[0,.62,1.51],[0,-.12,1.51],[0,-.12,1.30],[.512,-.12,1.30],[.512,-.12,-.70]],.025,sewerPipe,.06).name='Слив раковины • 50 мм'
 for(const s of [-1,1])run([[s*.48,.60,1.44],[s*.48,.60,1.51],[s*.48,-.12,1.51],[s*.48,-.12,1.30],[.05*s,-.12,1.30]],.020,sewerPipe,.05).name='Слив машины'
}
layer('Электрика','power')
{
 const top=2.665,E=.968,N=1.505
 const cable=(points,r=.0045)=>as('cable',()=>run(points,r,cableMat,.03))
 const socket=(x,y,z,axis)=>as('socket-box',()=>{const o=rod(x,y,z,.034,.047,boxBody,axis);o.name='Подрозетник 68 мм';return o})
 // Feed from the hallway into a junction above the door.
 as('socket-box',()=>box(E,top,.45,.05,.09,.09,boxBody,.006)).name='Распаечная коробка'
 cable([[1.35,top,.45],[E,top,.45]],.007)
 for(const [i,z] of [.943,1.016,1.0892].entries()){
  socket(E-.018,1.091,z,'x')
  if(i!==2)cable([[E,top-.012*i,.45],[E,top-.012*i,z],[E,1.10,z]])
 }
 cable([[E-.01,1.091,1.016],[E-.01,1.091,1.089]])
 socket(E-.018,1.091,-.047,'x');cable([[E,top,.45],[E,top,-.047],[E,1.10,-.047]]);cable([[E,top+.02,-.047],[0,top+.02,-.047],[0,top+.02,-.168]])
 as('socket-box',()=>rod(0,top+.02,-.168,.05,.03,boxBody)).name='Вывод вытяжки • лист 8'
 // Lights, then the hidden strips.
 cable([[E,top-.02,.45],[.55,top-.02,.45],[.55,top-.02,.84],[.55,2.61,.84]]);cable([[.55,top-.02,.45],[.55,top-.02,-.32],[.55,2.61,-.32]])
 cable([[.55,top-.02,.84],[-.55,top-.02,.84],[-.55,2.61,.84]]);cable([[-.55,top-.02,.84],[-.55,top-.02,-.875],[-.55,2.61,-.875]])
 cable([[E,top-.035,.45],[E,top-.035,1.28],[0,top-.035,1.28],[0,2.62,1.31]])
 for(const s of [-1,1]){cable([[0,top-.035,1.28],[s*.765,top-.035,1.28],[s*.765,top-.035,N],[s*.765,1.60,N]]);for(const y of [1.608,2.102])cable([[s*.765,y,N],[s*.765,y,1.40]])}
 // No cable goes to the manifold board: it has no actuators. The strip under the cabinet is fed from the side wall.
 cable([[.55,top-.045,-.32],[E,top-.045,-.32],[E,top-.045,-.64],[E,1.385,-.64],[.90,1.385,-.64]])
 cable([[.55,top-.045,-.32],[.55,top-.045,-.50],[-.02,top-.045,-.50],[-.02,top-.045,-1.47],[-.02,1.40,-1.47],[-.27,1.40,-1.43]])
 // The floating profile is one strip around the corner, one feed is enough. The strip under the vanity goes from the outlet box.
 cable([[-.55,top-.03,.10],[-.872,top-.03,.10],[-.872,2.657,.10]])
 cable([[.42,.72,N],[.25,.72,N],[.25,.306,N],[.25,.306,.95]])
 // Outlets behind the machines and the lead of the towel rail (sheet 8, h=1100).
 for(const s of [-1,1]){
  socket(s*.42,.72,1.487,'z')
  cable([[E,top-.05,.45],[E,top-.05-s*.01,N],[s*.42,top-.05-s*.01,N],[s*.42,.72,N]])
 }
 cable([[-.55,top-.03,.024],[-.968,top-.03,.024],[-.968,1.10,.024],[-.92,1.10,.024]]);socket(-.95,1.10,.024,'x')
}
// The heated floor is a water one (owner): one loop of 16 mm pipe, no thermostat and no actuators. The route is assumed.
part='floor-heating'
layer('Водяной тёплый пол','water')
{
 const y=-.022,p=[[1.15,y,.72]];let left=true
 for(let i=0;i<9;i++,left=!left)p.push([left?.72:-.72,y,.72-.15*i],[left?-.72:.72,y,.72-.15*i])
 for(let i=0;i<4;i++)p.push([i%2?-.06:-.72,y,-.66-.16*i],[i%2?-.72:-.06,y,-.66-.16*i])
 p.push([-.80,y,-1.14],[-.80,y,.79],[1.15,y,.79])
 run(p.filter((q,k)=>k!==1),.008,heatMat,.06).name='Водяной тёплый пол • труба 16 мм'
}
const systemParts=new Set(['frame','block-wall','installation','water-hot','water-cold','wall-box','sewer','cable','socket-box','floor-heating'])
// The frame next to the camera turns translucent so that pipes and cables stay readable.
function tintFrame(near=''){
 for(const side in studs){const m=studs[side],faint=near.includes(side);if(m.transparent!==faint)m.needsUpdate=true;m.transparent=faint;m.opacity=faint?.13:1;m.depthWrite=!faint}
}
