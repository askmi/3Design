// The kitchen along the wall x -1.053: whole fronts from the wall to the corner, tall units around a niche with its own thin frame, a stone worktop, everything opens.
// Metres, coordinates of the flat: the fronts look to -x. Sizes and reasons: docs/rooms/living-kitchen.md.
import * as T from 'three'
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import {appliances,hobMarks} from './appliances.js'
import {kitchen as plan} from './light.js'
const pi=Math.PI,{wall,face,upper,niche:[n0,n1]}=plan,thick=.020,gap=.0015
// Columns from the wall of the sofa to the corner at the passage: ovens 600, drawers 713, dishwasher 600, sink 800, fridge 630 with the side panel. No filler and no strip of another colour: the fronts meet the wall and the corner.
export const columns=[-1.40,n0,-.087,.513,1.313,1.943],ends=[-1.40,1.943]
const low=.103,grip=.938,ledge=.976,slab=.988,top=1,under=1.52,over=2.25,high=2.578,lid=.012
// The glass of the hob is 110 mm from the cheek of the niche: Teka asks for 100 to a tall side. The bowl leaves 100 mm of stone on its right.
const hob=n0+.012+.110+.150,sink=.901,bowl=[-1.590,-1.190,sink-.30,sink+.30]
// Four equal fronts in the niche. The row above goes on with their middle joint.
const seams=[0,1,2,3,4].map(i=>n0+lid+(n1-n0-2*lid)*i/4),tops=[columns[0],n0,seams[2],n1,columns[5]]
// The robot stands behind the plinth under the ovens: its door, 440 mm wide.
const dock=[-1.326,-.886]
const chance=k=>Math.abs(Math.sin((k+1.37)*127.1)*43758.5453)%1

export function buildKitchen({kit,m,make,quartz,gear}){
 const {root,mesh,box,as,inside,hinge,grain,mechanism,mechanisms,actions,toggle}=kit,{wood,bronze,lining,paint,seam,tape,steel,black}=m
 // Things inside a cabinet get the light that comes through its open front.
 const inner=(name,color,rough,metal=0,more={},extra={})=>make(name,color,rough,metal,more,{inside:true,key:'inside',...extra})
 const carcass=inner('Корпус кухни',0x4a4038,.6),sack=inner('Пакет',0xb9b0a2,.85,0,{vertexColors:true}),board=inner('Полка кухни',0x5d5046,.6),china=inner('Фарфор',0xcfc4b4,.35),porcelain=inner('Фарфор в тени',0xcfc4b4,.35,0,{vertexColors:true}),clay=inner('Керамика кухни',0xa18a74,.6),metal=inner('Нержавейка',0x9a968f,.28,.9),dark=inner('Тёмный лоток',0x2b2622,.7),pan=inner('Чугун',0x1f1d1c,.5,.3),linen=inner('Короб кухни',0x8d7b69,.85),white=inner('Внутри холодильника',0xd9d8d4,.45),glassware=inner('Стекло посуды',...m.pure(.07,.34,.30)),slides=inner('Графитовый борт ящика',0x3a3b3d,.42,.55),rope=inner('Плетёная корзина',0x77614a,.9),felt=inner('Войлочный короб',0x57504a,.95),lime=inner('Керамический короб',0xb9ab98,.7),oak=inner('Деревянная крышка',0x7d6248,.6),food=[0x6b7158,0x8a5f4a,0xa38a64,0xcfc3ab,0x3f342a].map((c,i)=>inner('Продукты '+i,c,.6))
 const enamel=inner('Эмаль духовки',0x17181a,.4,.2),glow=new T.MeshBasicMaterial({color:0xffd9a0,name:'Лампа духовки'}),led=new T.MeshBasicMaterial({color:0xffe4b4,toneMapped:false,name:'Точка сенсора'})
 const above=[],insides=[],place=appliances({mesh,inside,make,inner,pure:m.pure,gear})
 // Parts over the sight line of the plans: they go when one looks at the flat from above.
 const upperPart=build=>{const from=root.children.length,r=build();above.push(...root.children.slice(from));return r}
 const merged=(list,material,name)=>mesh(mergeGeometries(list.map(g=>{const q=g.index?g.toNonIndexed():g;for(const k of Object.keys(q.attributes))if(!['position','normal','uv'].includes(k))q.deleteAttribute(k);return q})),material,0,0,0,name)
 // The same with a tone for every point: light that does not get between things.
 const shaded=(list,material,name,tone)=>{const o=merged(list,material,name),{position:p}=o.geometry.attributes,c=new Float32Array(p.count*3);for(let i=0;i<p.count;i++)c.fill(tone(p.getX(i),p.getY(i),p.getZ(i)),3*i,3*i+3);o.geometry.setAttribute('color',new T.BufferAttribute(c,3));return o}
 const cube=(x0,x1,y0,y1,z0,z1)=>new T.BoxGeometry(x1-x0,y1-y0,z1-z0).translate((x0+x1)/2,(y0+y1)/2,(z0+z1)/2)
 const lathe=(outline,n=40)=>new T.LatheGeometry(outline.map(q=>new T.Vector2(...q)),n)
 // A wooden panel: the picture lies in the coordinates of the wall, so the grain runs on from front to front.
 const timber=(x0,x1,y0,y1,z0,z1,name,r=.0008)=>mesh(grain(new RoundedBoxGeometry(x1-x0,y1-y0,z1-z0,2,r),'y',(z0+z1)/2+.11,(y0+y1)/2+.34,1),wood,(x0+x1)/2,(y0+y1)/2,(z0+z1)/2,name)
 const front=(x,y0,y1,z0,z1,name,material)=>material?box(x,x+thick,y0,y1,z0+gap,z1-gap,material,name,.001):timber(x,x+thick,y0,y1,z0+gap,z1-gap,name)
 // Moves single points of a panel: a corner cut at 45°.
 const bevel=(o,move)=>{const p=o.geometry.attributes.position,c=o.position;for(let i=0;i<p.count;i++){const [x,y,z]=move(p.getX(i)+c.x,p.getY(i)+c.y,p.getZ(i)+c.z);p.setXYZ(i,x-c.x,y-c.y,z-c.z)}o.geometry.computeVertexNormals();return o}
 // Turns around a horizontal line through x, y.
 const flap=(x,y,build)=>{const o=inside('Откидной фасад',build);for(const child of o.children){child.position.x-=x;child.position.y-=y}o.position.set(x,y,0);return o}
 // What is inside shows only while something is open.
 const goods=(id,build)=>{const o=inside('Содержимое',build);o.visible=false;insides.push([id,o]);return o}
 const moves=(id,apply,time=1)=>{mechanism(id,t=>{const s=t*t*(3-2*t);apply(s,t);for(const [key,o] of insides)if(key===id)o.visible=t>0},time);actions[id]=()=>toggle(id)}

 // A level sheet of the same wood: the top of the kitchen, and the caps of the tall units where the plan takes the upper row away.
 const deck=(x0,x1,y0,y1,z0,z1,name)=>mesh(grain(new T.BoxGeometry(x1-x0,y1-y0,z1-z0).toNonIndexed(),'z',(x0+x1)/2,(z0+z1)/2,1),wood,(x0+x1)/2,(y0+y1)/2,(z0+z1)/2,name)

 // Things to keep things in: a coiled basket, a soft box with a label, a tin with a wooden lid, folded linen. x, y, z: the middle of the front edge at the bottom.
 const basket=(x,y,z,w,h,d)=>{const n=Math.round(h/.015),l=[];for(let i=0;i<n;i++){const k=1-.05*(1-i/n)+(i%2)*.006;l.push(new RoundedBoxGeometry(d*k,.0165,w*k,2,.0072).translate(x+d/2,y+.0078+i*h/n,z))}merged(l,rope,'Корзина');mesh(new RoundedBoxGeometry(d*.92,.002,w*.90,2,.0009),dark,x+d/2,y+h+.0025,z,'Корзина • внутри');mesh(new T.TorusGeometry(.026,.0042,8,24,pi).rotateZ(pi).rotateY(pi/2).translate(x-.002,y+h*.72,z),felt,0,0,0,'Ручка корзины')}
 const chest=(x,y,z,w,h,d,mm=felt)=>{mesh(new RoundedBoxGeometry(d,h,w,3,.012),mm,x+d/2,y+h/2,z,'Короб');mesh(new RoundedBoxGeometry(d+.006,h*.24,w+.006,3,.008),mm,x+d/2,y+h*.885,z,'Крышка короба');box(x-.0016,x+.004,y+h*.34,y+h*.52,z-.032,z+.032,m.steel,'Ярлык',.0008)}
 const tin=(x,y,z,r,h)=>{mesh(lathe([[0,0],[r-.004,0],[r,.005],[r,h],[r-.004,h],[0,h]],40),lime,x,y,z,'Банка');mesh(lathe([[0,0],[r+.001,0],[r+.001,.014],[r-.003,.016],[0,.016]],40),oak,x,y+h,z,'Крышка банки')}
 const folded=(x,y,z,w,n,d=.30)=>{for(let i=0;i<n;i++)mesh(new RoundedBoxGeometry(d-.012*chance(i+z*9),.030,w-.010*chance(i*3+z),4,.0145),[linen,lime,felt][i%3],x+d/2,y+.016+i*.031,z,'Сложенный текстиль')}

 // --- the portal and what joins it to the wardrobe of the hallway ---
 as('kit-frame',()=>{
  // Towards the hallway the side is closed with the same wood, in one plane with the wardrobe. It meets the front of the fridge at 45° right on the corner, so the corner is one piece.
  const o=timber(face+.0012,wall-.0015,.002,high,ends[1]-thick,ends[1]-.0015,'Боковая панель кухни');bevel(o,(x,y,z)=>x<face+.01&&z<ends[1]-.01?[x+thick,y,z]:[x,y,z])
  upperPart(()=>{deck(face+.004,wall-.001,2.5735,2.5765,columns[0]+.0028,columns[5]-thick-.0015,'Крышка кухни');box(face+.012,face+.016,high+.0003,2.5995,ends[0]+.002,ends[1]-.012,seam,'Теневой зазор');box(face+.016,wall-.01,high+.0003,2.5995,ends[1]-.016,ends[1]-.012,seam,'Теневой зазор')})
  // The second frame, 12 mm, goes round the niche; its lower side lies under the stone.
  const near=face-.008
  for(const [a,b] of [[n0,n0+lid],[n1-lid,n1]]){box(near,near+.020,ledge,over,a,b,bronze,'Рамка ниши',.0008);box(near+.020,wall-lid,top-.012,over-lid,a,b,lining,'Щека ниши')}
  box(near,near+.020,ledge,slab,n0+lid,n1-lid,bronze,'Рамка ниши',.0008)
  upperPart(()=>{box(near,near+.020,over-lid,over,n0+lid,n1-lid,bronze,'Рамка ниши',.0008);box(near+.020,wall-lid,over-lid,over-.0015,n0,n1,lining,'Верх ниши')})
 })
 // The arris of the inner frame, in the tone of the frame: the owner wants no light line round the niche.
 as('kit-frame',()=>{const near=face-.0092,w=.0021;for(const z of [n0+lid-w+.0014,n1-lid-.0014])box(near,near+.008,slab+.0014,over-lid+w-.0028,z,z+w,bronze,'Кромка рамки',.0004);upperPart(()=>box(near,near+.008,over-lid-.0014,over-lid+w-.0014,n0+lid+.0016,n1-lid-.0016,bronze,'Кромка рамки',.0004));for(const [a,b] of [[columns[0],columns[1]],[columns[4],columns[5]]]){const o=deck(face+.003,wall-.008,2.2545,2.2575,a+.004,b-.004,'Срез пенала');o.userData.lid=true;o.visible=false}})
 as('kit-plinth',()=>{
  const [u,v]=dock;box(face+.050,face+.066,.002,.1005,columns[0]+.0015,u-.0015,bronze,'Цоколь');box(face+.050,face+.066,.002,.1005,v+.0015,columns[5]-thick-.0035,bronze,'Цоколь');box(face+.052,wall,0,.002,columns[0],u-.002,seam);box(face+.052,wall,0,.002,v+.002,columns[5]-thick-.001,seam)
  for(const y of [.040,.055,.070])box(face+.0487,face+.0502,y,y+.007,1.43,1.80,seam,'Решётка холодильника')
 })
 // The grip runs under the worktop and goes on over the fridge: there it parts the freezer from the fridge, and both doors are taken by it.
 as('kit-grip',()=>{const a=columns[1],b=n1-.0005,c=columns[5]-thick-.001;box(face+.022,face+.026,grip-.0005,ledge-.002,b,c,lining,'Профиль-выемка');box(face+.0015,face+.022,ledge-.002,ledge,b,c,bronze,'Профиль-выемка');box(face+.022,face+.026,grip-.004,ledge+.001,a,b,lining,'Профиль-выемка');box(face+.0015,face+.022,ledge-.002,ledge,a,b,bronze,'Профиль-выемка')})
 // Walls between the columns, floors of the units, the back.
 as('kit-body',()=>{
  const x0=face+.0275,x1=wall-.002,sides=[],w=columns[5]-thick-.0005;for(const z of columns){const at=z===columns[0]?z+.0095:z===columns[5]?w-.0095:z,tall=[columns[0],columns[1],columns[4],columns[5]].includes(z);sides.push(cube(x0,x1,.1,tall?2.25:slab-.02,at-.009,at+.009))}
  merged([...sides,cube(x0,x1,.1,.102,columns[1],w),cube(x0,x1,.1,.102,columns[0],dock[0]-.004),cube(x0,x1,.1,.102,dock[1]+.004,columns[1]),cube(x1-.004,x1,.1,slab-.02,columns[0],w),cube(x1-.004,x1,slab-.02,2.25,columns[0],columns[1]),cube(x1-.004,x1,slab-.02,2.25,columns[4],w),cube(x0,x1,.600,.6175,columns[0]+.0185,columns[1]-.009),cube(x0,x1,1.2165,1.2340,columns[0]+.0185,columns[1]-.009),cube(x0,x1,1.6700,1.6875,columns[0]+.0185,columns[1]-.009)],carcass,'Корпус кухни')
  upperPart(()=>merged([cube(x0,x1,2.2502,2.262,columns[0]+.0005,w),cube(x1-.004,x1,2.262,2.573,columns[0]+.0005,w),...tops.map((z,i)=>{const c=i===4?w-.018:i?z-.009:z+.0005;return cube(x0,x1,2.262,2.573,c,c+.018)})],carcass,'Корпус антресоли'))
 })

 // --- worktop and splashback: one slab, the veins run from the wall over the top ---
 // Unfolded in metres: down the splashback, out over the top, down its front edge. Side edges go on along the wall.
 const slabbed=g=>{const {position:p,normal:n,uv}=g.attributes;for(let i=0;i<p.count;i++){const y=p.getY(i)-top;uv.setXY(i,(p.getZ(i)-n0+.05-(Math.abs(n.getZ(i))>.6?y:0))/2.2,(p.getX(i)-wall+lid+y+.64)/1.2)}return g}
 as('kit-worktop',()=>{
  const s=new T.Shape([[n0+lid,-face],[n1-lid,-face],[n1-lid,-(wall-lid)],[n0+lid,-(wall-lid)]].map(q=>new T.Vector2(...q))),[a,b,c,d]=bowl,r=.012,hole=new T.Path()
  hole.moveTo(c+r,-b);hole.lineTo(d-r,-b);hole.absarc(d-r,-b+r,r,-pi/2,0);hole.lineTo(d,-a-r);hole.absarc(d-r,-a-r,r,0,pi/2);hole.lineTo(c+r,-a);hole.absarc(c+r,-a-r,r,pi/2,pi);hole.lineTo(c,-b+r);hole.absarc(c+r,-b+r,r,pi,1.5*pi);s.holes.push(hole)
  // The shape lies in z and -x; it stands up along y.
  const g=new T.ExtrudeGeometry(s,{depth:lid-.0012,bevelThickness:.0006,bevelSize:.0006,bevelOffset:-.0006,bevelSegments:2,curveSegments:8}),q=g.attributes.position,h=g.attributes.normal
  for(let i=0;i<q.count;i++){const [u,v,w]=[q.getX(i),q.getY(i),q.getZ(i)];q.setXYZ(i,-v,slab+.0006+w,u);const [e,f,k]=[h.getX(i),h.getY(i),h.getZ(i)];h.setXYZ(i,-f,k,e)}
  // (u,v,w) → (-v,w,u) is a mirror, so the triangles change hands.
  for(const a of Object.values(g.attributes))for(let i=0;i<a.count;i+=3)for(let k=0;k<a.itemSize;k++){const u=(i+1)*a.itemSize+k,v=(i+2)*a.itemSize+k;[a.array[u],a.array[v]]=[a.array[v],a.array[u]]}
  mesh(slabbed(g),quartz,0,0,0,'Столешница • Piatra Grey')
 })
 as('kit-splashback',()=>mesh(slabbed(new T.BoxGeometry(lid,under-slab+.018,n1-n0).toNonIndexed().translate(wall-lid/2,(slab+.002+under+.02)/2,(n0+n1)/2)),quartz,0,0,0,'Фартук • Piatra Grey'))
 as('kit-sockets',()=>{
  // Two sockets cut out of the same slab, sheet 8: 1100 mm.
  for(const z of [.2615,.3445]){
   // Flush with the stone: a plate in a thin dark joint, without a top edge that would catch the strip.
   const set=(g,x,mm,name,y=1.10,zz=z)=>mesh(slabbed(g.rotateY(-pi/2).translate(wall-lid-x,y,zz)),mm,0,0,0,name),disc=(r,...q)=>set(new T.CircleGeometry(r,40),...q)
   set(new T.PlaneGeometry(.0812,.0812),.0012,seam,'Шов розетки');set(new T.PlaneGeometry(.080,.080),.0024,quartz,'Розетка в камне');disc(.0203,.0036,seam,'Гнездо розетки');disc(.0195,.0048,quartz,'Гнездо розетки')
   for(const s of [-1,1])disc(.0024,.0060,seam,'Гнездо розетки',1.10,z+s*.0095)
  }
 })
 as('kit-strip',()=>{box(plan.strip[0]-.006,plan.strip[0]+.006,plan.strip[1],under-.0004,n0+lid+.004,n1-lid-.004,tape,'Лента под шкафами')})

 // --- hob, hood ---
 as('kit-hob',()=>{
  // One plate 300 × 510 mm with chamfered edges, the marks are printed on it.
  const x0=-1.620,x1=-1.110,g=make('Стекло варочной панели',0x08080a,.06,0,{},{key:'hob',fragment:[['/*FACE*/','livAir*=.55;']]}),top2=Object.assign(make('Teka • разметка панели',0xffffff,.06,0,{map:hobMarks()},{key:'hobmarks',fragment:[['/*FACE*/','livAir*=.55;']]}),{polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2})
  box(x0,x1,top+.0003,top+.0058,hob-.15,hob+.15,g,'Teka IZS 34700 MST',.0016);const o=mesh(new T.PlaneGeometry(.2966,.5066).rotateX(-pi/2).rotateY(-pi/2),top2,(x0+x1)/2,top+.00595,hob,'Teka IZS 34700 MST')
  box(x0+.01,x1-.01,.947,slab-.001,hob-.14,hob+.14,carcass,'Корпус панели')
 })
 upperPart(()=>as('kit-hood',()=>{
  const a=n0+lid+.006,b=a+.52,mid=(a+b)/2;box(-1.385,-1.125,under-.006,under+.001,a,b,black,'Встроенная вытяжка',.0015)
  for(const [c,d] of [[a+.025,mid-.004],[mid+.004,b-.025]]){box(-1.365,-1.150,under-.0075,under-.0055,c,d,steel,'Фильтр вытяжки',.0008);for(let i=1;i<8;i++)box(-1.360,-1.155,under-.0092,under-.0074,c+(d-c)*i/8-.0012,c+(d-c)*i/8+.0012,seam)}
 }))

 // --- sink and tap ---
 as('kit-sink',()=>{
  const [a,b,c,d]=bowl,e=.002,rings=[],N=10,loft=(list,r0)=>{const points=[],index=[],count=4*(N+1);for(const [inset,y,r] of list)for(const [cx,cz,t0] of [[1,1,0],[-1,1,90],[-1,-1,180],[1,-1,270]])for(let i=0;i<=N;i++){const t=(t0+90*i/N)*pi/180,hx=(b-a)/2+e-inset,hz=(d-c)/2+e-inset;points.push((a+b)/2+cx*(hx-r)+r*Math.cos(t),y,(c+d)/2+cz*(hz-r)+r*Math.sin(t))}
   for(let j=0;j<list.length-1;j++)for(let i=0;i<count;i++){const p=j*count+i,q=j*count+(i+1)%count;index.push(p,q,p+count,q,q+count,p+count)}
   const base=points.length/3;points.push((a+b)/2,list.at(-1)[1]-.003,(c+d)/2);for(let i=0;i<count;i++)index.push(base-count+i,base-count+(i+1)%count,base)
   const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(points,3));g.setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(points.length/3*2),2));g.setIndex(index);g.computeVertexNormals();return g}
  const R=.012;mesh(loft([[0,slab-.0002,R+.002],[0,.82,R+.002],[.002,.808,R+.006],[.008,.799,R+.010],[.018,.7965,R+.012],[.05,.7955,R+.012]]),m.gun2,0,0,0,'Мойка подстольная')
  mesh(new T.CylinderGeometry(.045,.045,.003,48),m.gun,-1.33,.7965,sink,'Слив');mesh(new T.TorusGeometry(.040,.0012,8,48).rotateX(pi/2),seam,-1.33,.798,sink)
 })
 as('kit-tap',()=>{
  // Omoikiri Kanto GM-BL by its photo and the sizes of the shop: 495 high, 155 wide, the spout 220 out and 206 over the worktop. The levers lie along the wall, the tall one is for water, the short one for drinking water.
  const x=-1.126,z=sink,g=make('Вороненая сталь смесителя',0x4b4a4d,.33,.85),name='Omoikiri Kanto GM-BL',reach=.220,X=x-reach,hose=make('Чёрный матовый шланг',0x131314,.78),body=(outline,mm,dx,y,label)=>mesh(lathe(outline,48),mm,x+dx,top+y,z,label)
  // A turned piece with a small bevel on both ends.
  const turned=(r,a,b,c=.0008)=>[[0,a],[r-c,a],[r,a+c],[r,b-c],[r-c,b],[0,b]]
  body(turned(.0275,.0002,.0095),g,0,0,name);body(turned(.0208,.0095,.050),g,0,0,name)
  const across=(r,a,b,c)=>mesh(lathe(turned(r,a,b,c),56).rotateX(pi/2),g,x,top+.063,z,name);across(.0230,-.0560,.0240,.0005);across(.0230,-.0775,-.0570,.0012);across(.0230,.0250,.0775,.0012);mesh(lathe(turned(.0219,-.060,.060),40).rotateX(pi/2),seam,x,top+.063,z,name)
  const lever=mesh(lathe(turned(.0048,.019,.076),48),g,x,top+.063,z+.0560,name+' • рычаг воды');body(turned(.0041,.082,.105),g,0,0,name+' • рычаг питьевой воды').position.z=z-.0640
  // The post with its joints, the collar of the hose.
  body(turned(.0131,.070,.317),seam,0,0,name);for(const [a,b] of [[.076,.1065],[.1071,.2710],[.2716,.3000],[.3006,.3180]])body(turned(.0137,a,b,.0004),g,0,0,name+' • стойка')
  // The black hose goes up, over and down into the spray.
  const R=reach/2,h=top+.4945-.0140-R,path=new T.CurvePath();class Arc extends T.Curve{getPoint(t,o=new T.Vector3()){return o.set(x-R+R*Math.cos(pi*t),h+R*Math.sin(pi*t),z)}}
  path.add(new T.LineCurve3(new T.Vector3(x,top+.317,z),new T.Vector3(x,h,z)));path.add(new Arc());path.add(new T.LineCurve3(new T.Vector3(X,h,z),new T.Vector3(X,top+.322,z)));mesh(new T.TubeGeometry(path,110,.0140,28),hose,0,0,0,name+' • гибкий шланг')
  // The spray: a cylinder of two parts, a narrower mouth.
  body(turned(.0132,.2060,.2110,.0010),seam,-reach,0,name+' • лейка');body(turned(.0152,.2200,.3215),seam,-reach,0,name+' • лейка');body(turned(.0162,.2100,.3015,.0010),g,-reach,0,name+' • лейка');body(turned(.0162,.3022,.3230,.0007),g,-reach,0,name+' • лейка')
  // The flat bar from the post holds the spray, the small spout of the drinking water hangs under it.
  mesh(new RoundedBoxGeometry(reach-.0128-.0158,.0072,.0140,2,.0008),g,(x-.0128+X+.0158)/2,top+.2900,z,name+' • планка');body(turned(.0088,.2640,.2870),g,-reach+.056,0,name+' • носик питьевой воды');body(turned(.0069,.2625,.2650,.0004),seam,-reach+.056,0,name+' • носик питьевой воды')
  // A click tips the lever towards the room and the water runs out of the spray into the bowl.
  mechanism('kit-tap',t=>{lever.rotation.z=.62*t},.35);kit.faucet('kit-tap',{x:X,z,top:top+.2062,foot:.7965,r:.0085,bowl:[bowl[0]+.012,bowl[1]-.012,bowl[2]+.012,bowl[3]-.012]})
 })
 as('kit-decor',()=>{
  // A tray with a carafe and two tumblers, as on the picture of the owner.
  const x=-1.22,z=-.06;box(x-.10,x+.10,top+.0003,top+.010,z-.17,z+.17,m.tray,'Поднос',.003)
  mesh(lathe([[0,0],[.040,0],[.043,.006],[.043,.105],[.034,.135],[.016,.165],[.0145,.225],[.019,.235],[.0175,.235],[.013,.224],[.0145,.165],[.032,.133],[.041,.104],[.041,.008],[0,.006]],48),m.glass,x+.02,top+.0102,z-.075,'Графин');mesh(lathe([[0,.0065],[.0403,.0085],[.0403,.086],[0,.0861]],40),m.water,x+.02,top+.0102,z-.075,'Вода')
  for(const [dx,dz] of [[.035,.045],[-.035,.095]])mesh(lathe([[0,0],[.030,0],[.033,.004],[.036,.085],[.0345,.085],[.0315,.008],[0,.007]],40),m.glass,x+dx,top+.0102,z+dz,'Стакан')
 })

 // --- drawers: a front, a box on hidden runners, what lies in it ---
 function drawer(id,z0,z1,y0,y1,travel,fill,{deep=.50,tall=.09,floor=y0+.022,title='Ящик'}={}){
  const o=inside(title,()=>{front(face,y0,y1,z0,z1,title+' • фасад');goods(id,()=>{
   const a=z0+.026,b=z1-.026,x0=face+thick,x1=x0+deep;merged([cube(x0,x1,floor-.012,floor,a,b),cube(x0,x1,floor,floor+tall,a,a+.012),cube(x0,x1,floor,floor+tall,b-.012,b),cube(x1-.012,x1,floor,floor+tall,a+.012,b-.012)],dark,'Короб ящика')
   fill?.({a:a+.012,b:b-.012,x0:x0+.002,x1:x1-.014,y:floor})})})
  moves(id,s=>{o.position.x=-travel*s},.9);return o
 }
 // One front 713 × 835 mm under the hob. It brings out the lower drawer; two more stand behind it on runners of their own and come out one by one.
 const outer='kit-drawer-pots',ways={};
 const level=(id,y,tall,reach,fill,title)=>{const [z0,z1]=[columns[1],columns[2]],a=z0+.026,b=z1-.026,x0=face+thick+.010,x1=x0+.47,o=goods(outer,()=>{
   // Graphite sides 13 mm with a rail, a low front of glass.
   merged([cube(x0,x1,y-.010,y,a+.0135,b-.0135),cube(x1-.012,x1,y,y+tall,a+.0135,b-.0135)],dark,title);for(const z of [a,b-.0130])box(x0,x1,y-.012,y+tall,z,z+.0130,slides,title,.003);box(x0-.0025,x0+.0095,y-.008,y+tall-.012,a+.0145,b-.0145,slides,title,.002);box(x0+.0015,x0+.0055,y+tall-.0115,y+tall+.030,a+.0135,b-.0135,glassware,title,.001)
   for(const z of [a-.011,b+.001])box(x0+.03,x1,y+.004,y+.016,z,z+.010,metal,'Направляющая',.001)
   fill({a:a+.0145,b:b-.0145,x0:x0+.012,x1:x1-.014,y:y+.0005})})
  const show=()=>{const t=mechanisms[outer]?.t??0,u=mechanisms[id]?.t??0,ease=t=>t*t*(3-2*t);o.position.x=-Math.min(.48*ease(t),.035+(reach-.035)*ease(u))*(t>0?1:0)};ways[id]=show
  mechanism(id,show,.8);actions[id]=()=>{if(!mechanisms[outer].target)toggle(outer);toggle(id)}}
 // Flat outlines of cutlery, 0.2 m long, handle to the front.
 const blade=(kind)=>{const s=new T.Shape();s.moveTo(-.0045,0);s.quadraticCurveTo(0,-.006,.0045,0);s.lineTo(.0028,.10)
  if(kind==='knife'){s.lineTo(.0085,.115);s.lineTo(.0085,.19);s.quadraticCurveTo(.006,.215,-.003,.215);s.lineTo(-.0035,.10)}
  else if(kind==='spoon'){s.lineTo(.003,.135);s.bezierCurveTo(.020,.150,.017,.198,0,.200);s.bezierCurveTo(-.017,.198,-.020,.150,-.003,.135);s.lineTo(-.0028,.10)}
  else{s.lineTo(.003,.130);s.quadraticCurveTo(.0115,.140,.0115,.152);for(const k of [0,1,2]){const x=.0115-k*.0066;s.lineTo(x,.198);s.lineTo(x-.0032,.198);s.lineTo(x-.0038,.156);s.lineTo(x-.0062,.156)}s.lineTo(-.0083,.198);s.lineTo(-.0115,.198);s.lineTo(-.0115,.152);s.quadraticCurveTo(-.0115,.140,-.003,.130);s.lineTo(-.0028,.10)}
  // Length along +x, width along z, lying.
  return new T.ExtrudeGeometry(s,{depth:.0018,bevelThickness:.0004,bevelSize:.0004,bevelSegments:1,curveSegments:8}).rotateX(-pi/2).rotateY(-pi/2)}
 const plate=(r,h=.020)=>lathe([[0,.002],[r*.55,.002],[r*.60,0],[r*.64,.003],[r,h],[r,h+.002],[r*.62,.0055],[0,.0045]],44)
 const cup=(r,h)=>lathe([[0,0],[r*.62,0],[r*.70,.004],[r,h*.55],[r,h],[r-.003,h],[r-.003,h*.55],[r*.62,.008],[0,.007]],32)
 const at=(g,x,y,z)=>g.clone().translate(x,y,z)
 as('kit-drawer-cutlery',()=>level('kit-drawer-cutlery',.7800,.060,.40,({a,b,x0,x1,y})=>{
  // A tray with six channels: forks, spoons, knives, teaspoons, two for tools.
  const n=6,w=(b-a-.004)/n,ribs=[];for(let i=0;i<=n;i++)ribs.push(cube(x0+.02,x0+.33,y,y+.045,a+w*i,a+w*i+.004));ribs.push(cube(x0+.02,x0+.024,y,y+.045,a,b),cube(x0+.33,x0+.334,y,y+.045,a,b));merged(ribs,m.traywood,'Лоток для приборов')
  const list=[],kinds=['fork','spoon','knife','fork','spoon','knife'],shape=Object.fromEntries(['fork','spoon','knife'].map(k=>[k,blade(k)]))
  kinds.forEach((kind,i)=>{const small=i>2?.80:1;for(let k=0;k<6;k++){const g=shape[kind].clone().scale(small,1,small).rotateY((chance(i*7+k)-.5)*.05);list.push(g.translate(x0+.055+.02*chance(k+i*3),y+.003+(k>>1)*.0045,a+w*(i+.5)+.002+((k%2)-.5)*w*.40))}})
  merged(list,inner('Приборы • сталь',0xd6d3cc,.24,.55),'Приборы')
  merged([cube(x0+.35,x0+.46,y+.001,y+.03,a+.02,a+.27),cube(x0+.35,x0+.46,y+.001,y+.025,a+.32,b-.04)],linen,'Салфетки')
 },'Внутренний ящик с приборами'))
 as('kit-drawer-plates',()=>level('kit-drawer-plates',.4600,.140,.44,({a,b,x0,y})=>{
  const list=[],bowls=[];for(const [u,v,r,n] of [[.135,.135,.125,8],[.135,.405,.125,6],[.370,.115,.100,8]])for(let i=0;i<n;i++)list.push(at(plate(r),x0+u,y+.001+i*.0075,a+v));for(const [u,v,n] of [[.385,.310,4],[.385,.485,5]])for(let i=0;i<n;i++)bowls.push(at(cup(.075,.062),x0+u,y+.001+i*.017,a+v))
  merged(list,china,'Тарелки');merged(bowls,clay,'Пиалы')
 },'Внутренний ящик с тарелками'))
 as('kit-drawer-pots',()=>drawer('kit-drawer-pots',columns[1],columns[2],low,grip,.48,({a,x0,y})=>{
  const body=[],ears=[],lids=[];for(const [u,v,r,h,k] of [[.150,.150,.115,.135,0],[.150,.432,.105,.115,0],[.375,.120,.080,.095,1]]){body.push(at(lathe([[0,0],[r-.008,0],[r,.008],[r,h],[r+.003,h+.002],[r-.003,h+.002],[r-.004,.012],[0,.008]],48),x0+u,y,a+v));for(const s of k?[1]:[-1,1])ears.push(k?new T.CapsuleGeometry(.008,.13,4,10).rotateX(pi/2).translate(x0+u,y+h-.018,a+v+r+.07):new T.TorusGeometry(.022,.0045,8,16,pi).rotateX(pi/2).rotateY(s>0?pi/2:-pi/2).translate(x0+u,y+h-.020,a+v+s*r))
   if(!k)lids.push(at(lathe([[0,.030],[.014,.030],[.014,.018],[.006,.014],[r*.6,.010],[r,.0025],[r,0],[0,0]],44),x0+u,y+h+.003,a+v))}
  merged(body,metal,'Кастрюли');merged(ears,pan,'Ручки кастрюль');merged(lids,metal,'Крышки');mesh(lathe([[0,0],[.080,0],[.100,.042],[.096,.042],[.078,.005],[0,.005]],44),pan,x0+.365,y,a+.475,'Сковорода')
 },{tall:.15,title:'Ящик под варкой'}))
 {const apply=mechanisms[outer].apply;mechanisms[outer].apply=(...q)=>{apply(...q);for(const show of Object.values(ways))show()}}
 // Shutting the front takes the inner drawers back in.
 actions[outer]=()=>{if(mechanisms[outer].target)for(const id in ways)if(mechanisms[id].target)toggle(id);toggle(outer)}

 // --- dishwasher: the front falls, two baskets come out ---
 as('kit-dishwasher',()=>{
  // Midea MID60S350i, 598 × 815 × 550 mm, stands on its feet behind the front.
  const id='kit-dishwasher',[a,b]=[columns[2],columns[3]],mid=(a+b)/2,x=face+thick+.0005,up=.055,name='Midea MID60S350i'
  goods(id,()=>place('dishwasher',x,up,mid,name))
  const sets=[['rackbottom',.196,.44,()=>{const l=[],c=[];for(let i=0;i<11;i++)l.push(plate(.128,.022).rotateZ(-pi/2+.16).translate(-.060-i*.034,.132,-.150+(i%2)*.003));for(let i=0;i<7;i++)l.push(plate(.098).rotateZ(-pi/2+.16).translate(-.070-i*.036,.104,.115));return [l,c]}],['racktop',.462,.35,()=>{const l=[],c=[];for(let i=0;i<8;i++)l.push(cup(.040,.082).rotateX(pi).translate(-.065-(i%4)*.100,.090,i>3?.165:-.170));for(let i=0;i<4;i++)c.push(cup(.065,.050).rotateX(pi).rotateZ(.35).translate(-.09-i*.095,.066,0));return [l,c]}],['racktray',.706,.26,()=>{const l=[],c=[];for(let i=0;i<16;i++)c.push(blade(['fork','spoon','knife','spoon'][i%4]).translate(i>7?-.475:-.255,.012,-.205+(i%8)*.0585));return [[],c]}]]
  const racks=sets.map(([kind,y0,,fill],k)=>goods(id,()=>{place(kind,x+.046,up+y0,mid,name);const [l,c]=fill(),move=g=>g.map(q=>q.scale(-1,1,1).translate(x+.046,up+y0+.002,mid));for(const g of [...l,...c]){const i=g.index;if(i)for(let j=0;j<i.count;j+=3){const t=i.getX(j+1);i.setX(j+1,i.getX(j+2));i.setX(j+2,t)}else for(const q of Object.values(g.attributes))for(let j=0;j<q.count;j+=3)for(let n=0;n<q.itemSize;n++){const u=(j+1)*q.itemSize+n,v=(j+2)*q.itemSize+n;[q.array[u],q.array[v]]=[q.array[v],q.array[u]]}}
   if(l.length)shaded(move(l),porcelain,'Посуда в корзине',(x,y,z)=>.42+.58*T.MathUtils.smoothstep(y,up+y0+.03,up+y0+.24));if(c.length)merged(move(c),k===2?metal:clay,'Посуда в корзине')}))
  const door=flap(face,low+.004,()=>{front(face,low,grip,a,b,'Посудомойка • фасад');goods(id,()=>place('dishdoor',x,up,mid,name))})
  moves(id,(s,t)=>{const fall=T.MathUtils.smoothstep(t,0,.6),out=T.MathUtils.smoothstep(t,.55,1);door.rotation.z=1.53*fall;racks.forEach((o,i)=>{o.position.x=-sets[i][2]*out})},1.5)
 })

 // --- under the sink: the drawer with bins comes out when a foot touches the light in the plinth ---
 as('kit-bin',()=>{
  goods('kit-bin',()=>{const x=-1.33;mesh(new T.CylinderGeometry(.045,.045,.05,28),dark,x,.765,sink);mesh(new T.TubeGeometry(new T.CatmullRomCurve3([[x,.75,sink],[x,.68,sink],[x+.05,.645,sink],[x+.10,.68,sink],[x+.14,.715,sink],[wall-.03,.72,sink]].map(q=>new T.Vector3(...q))),40,.020,16),dark,0,0,0,'Сифон')})
  drawer('kit-bin',columns[3],columns[4],low,grip,.47,({a,b,x0,y})=>{
   // Two buckets and a small one; the frame over them is open at the back for the trap.
   const pail=(x,z,w,d,h)=>{const g=new RoundedBoxGeometry(w,h,d,3,.018),q=g.attributes.position;for(let i=0;i<q.count;i++){const s=.93+.07*(q.getY(i)/h+.5);q.setX(i,q.getX(i)*s);q.setZ(i,q.getZ(i)*s)}g.computeVertexNormals();
    // Open at the top: the flat of the lid goes, the rounded rim stays. A bag darkens towards the bottom.
    const flat=g.index?g.toNonIndexed():g,p=flat.attributes.position,keep=[];for(let i=0;i<p.count;i+=3)if(Math.min(p.getY(i),p.getY(i+1),p.getY(i+2))<h/2-.0006)keep.push(i,i+1,i+2);flat.setIndex(keep)
    const bag=new T.BoxGeometry(w-.037,h-.016,d-.037,1,12,1);bag.clearGroups();const v=bag.attributes.position,tone=[],shut=[];for(let i=0;i<v.count;i++){const u=v.getY(i)/(h-.016)+.5,s=.93+.07*u,k=.06+.94*u**2.6;v.setX(i,v.getX(i)*s);v.setZ(i,v.getZ(i)*s);tone.push(k,k,k)}
    for(let i=0;i<bag.index.count;i+=3){const t=[0,1,2].map(k=>bag.index.getX(i+k));if(bag.attributes.normal.getY(t[0])<.5)shut.push(t[0],t[2],t[1])}
    for(let i=0;i<v.count;i++)bag.attributes.normal.setXYZ(i,...['getX','getY','getZ'].map(k=>-bag.attributes.normal[k](i)));bag.setIndex(shut);bag.setAttribute('color',new T.Float32BufferAttribute(tone,3));mesh(bag,sack,x,y+h/2+.0095,z,'Пакет в ведре')
    return flat.translate(x,y+h/2+.002,z)}
   merged([pail(x0+.145,a+.172,.25,.32,.40),pail(x0+.145,b-.172,.25,.32,.40)],felt,'Вёдра Hailo');merged([pail(x0+.375,a+.150,.17,.27,.30)],felt,'Ведро для органики')
   // The back of the drawer is high and has a deep notch: the trap of the sink stays where it is while the drawer comes and goes.
   const s=new T.Shape(),h=.575,u=.105,v=.33,r=.045,mid=sink;s.moveTo(a,0);s.lineTo(b,0);s.lineTo(b,h);s.lineTo(mid+u,h);s.lineTo(mid+u,v+r);s.absarc(mid+u-r,v+r,r,0,-pi/2,true);s.lineTo(mid-u+r,v);s.absarc(mid-u+r,v+r,r,-pi/2,-pi,true);s.lineTo(mid-u,h);s.lineTo(a,h);s.closePath()
   mesh(new T.ExtrudeGeometry(s,{depth:.012,bevelEnabled:false,curveSegments:10}).rotateY(-pi/2),lime,x0+.478,y,0,'Задняя стенка с вырезом под сифон')
   // A shallow tray for bags over the back bucket, cut round the trap the same way.
   for(const [c,d] of [[a,mid-u],[mid+u,b]]){box(x0+.300,x0+.462,y+.425,y+.433,c+.003,d-.003,lime,'Полочка у сифона',.002);box(x0+.300,x0+.306,y+.433,y+.470,c+.003,d-.003,lime,'Полочка у сифона',.001)}
  },{tall:.10,title:'Ящик под мойкой'})
 })
 as('kit-sensor',()=>{const x=face+.0493;mesh(new T.CylinderGeometry(.014,.014,.002,36).rotateZ(pi/2),black,x,.055,sink,'Hailo Libero 3.0');mesh(new T.CircleGeometry(.0055,28).rotateY(-pi/2),led,x-.0024,.055,sink,'Точка сенсора')})
 actions['kit-sensor']=()=>toggle('kit-bin')

 // --- the column by the sofa: the robot and its water below, the oven, black glass with the coffee machine and the cooker, a cupboard ---
 {
  const [a,b]=[columns[0],columns[1]],mid=(a+b)/2,edge=.003,hot=look=>['black','gun','handle','print','glow','display'].includes(look)
  // Bosch BCRI3BX1: the robot 84 mm high drives out through the plinth, its station washes the mops and lets the water go by itself.
  as('kit-robot',()=>{
   const id='kit-robot',c=(dock[0]+dock[1])/2,name='Bosch BCRI3BX1';place('station',face+.092,.0012,c,name)
   const door=flap(face+.052,.0985,()=>box(face+.050,face+.066,.0035,.0985,dock[0]+.0011,dock[1]-.0011,bronze,'Дверца робота',.001)),o=place('robot',face+.290,.0205,c,name,{open:()=>true}),home=o.position.clone()
   // Out into the room, then along the sofa to the table and back.
   const path=new T.CatmullRomCurve3([[home.x,c],[face-.10,c],[face-.30,c+.10],[face-.345,c+.45],[face-.345,c+1.15]].map(([x,z])=>new T.Vector3(x,0,z)),false,'centripetal')
   moves(id,(s,t)=>{door.rotation.z=1.42*T.MathUtils.smoothstep(t,0,.10);const k=T.MathUtils.smoothstep(t,.10,1),p=path.getPointAt(k),v=path.getTangentAt(k);o.position.set(p.x,k>0?T.MathUtils.lerp(home.y,.0012,T.MathUtils.smoothstep(k,.04,.16)):home.y,p.z);o.rotation.y=Math.atan2(v.x,v.z)},5)
  })
  as('kit-robot-service',()=>{
   const id='kit-robot-service',x1=wall-.006,pipe=(pts,r,mm,name,n=40)=>mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(q=>new T.Vector3(...q)),false,'centripetal'),n,r,14),mm,0,0,0,name)
   goods(id,()=>{
    place('waterbox',face+.085,.322,mid+.003,'Bosch BCRI3BX1 • вода и пыль');box(face+.06,x1,.304,.3205,a+.0190,b-.0095,board,'Полка под модулем')
    // In the wall: an angle valve for cold water, a trap for the drain, a socket; hoses go down behind the shelf into the station.
    const v=[x1-.002,.545,b-.150];mesh(lathe([[0,0],[.026,0],[.026,.004],[.010,.007],[.0085,.030],[.012,.032],[.012,.050],[0,.052]],28).rotateZ(pi/2),metal,x1,v[1],v[2],'Угловой кран');mesh(new T.CylinderGeometry(.011,.013,.022,6).rotateZ(pi/2),pan,x1-.062,v[1],v[2],'Угловой кран')
    pipe([[x1-.040,.545,b-.150],[x1-.042,.515,b-.150],[x1-.045,.480,b-.165],[x1-.110,.478,b-.185],[x1-.200,.478,b-.150]],.0065,metal,'Подвод холодной воды')
    mesh(lathe([[0,0],[.034,0],[.034,.005],[.024,.008],[.024,.055],[0,.055]],32).rotateZ(pi/2),white,x1,.530,a+.170,'Слив в стену');pipe([[x1-.050,.530,a+.170],[x1-.085,.530,a+.170],[x1-.105,.512,a+.170],[x1-.105,.492,a+.170],[x1-.140,.480,a+.172],[x1-.175,.492,a+.175],[x1-.178,.520,a+.180]],.0165,white,'Сифон')
    pipe([[x1-.178,.540,a+.180],[x1-.190,.565,a+.200],[x1-.230,.560,a+.250],[x1-.250,.500,a+.270],[x1-.250,.470,a+.275]],.0085,dark,'Слив робота')
    for(const [z,mm] of [[a+.060,dark],[b-.050,dark]])pipe([[x1-.055,.478,z+(z<mid?.05:-.05)],[x1-.030,.470,z],[x1-.018,.38,z],[x1-.018,.22,z],[x1-.040,.150,z+(z<mid?.05:-.05)]],.0080,mm,'Шланг станции')
    box(x1-.010,x1-.001,.505,.585,mid-.040,mid+.040,white,'Розетка робота',.003);mesh(lathe([[0,0],[.0205,0],[.0205,.004],[0,.004]],32).rotateZ(pi/2),dark,x1-.009,.545,mid,'Розетка робота')
    mesh(lathe([[0,0],[.019,0],[.019,.030],[.012,.036],[0,.036]],28).rotateZ(pi/2),dark,x1-.012,.545,mid,'Вилка');pipe([[x1-.046,.545,mid],[x1-.070,.540,mid+.01],[x1-.085,.500,mid+.03],[x1-.120,.476,mid+.05]],.0035,dark,'Кабель')
   })
   const door=hinge(face,a+edge,()=>front(face,low,.6165,a+edge-gap,b,'Шкаф робота • фасад'));moves(id,s=>{door.rotation.y=-1.50*s})
  })
  // Teka HLB 8400 FBK: 595 × 595 mm, black glass in one plane with the wood.
  as('kit-oven',()=>{
   const id='kit-oven',y0=.6185,name='Teka HLB 8400 FBK';place('oven',face,y0,mid+.0008,name,{open:hot})
   const door=flap(face+.003,y0+.006,()=>place('ovendoor',face,y0,mid+.0008,name,{open:look=>look!=='enamel'}))
   moves(id,s=>{door.rotation.z=1.53*s},1.1)
  })
  // Behind a front of the same black glass: it swings up and slides back over the machines. Two shelves come out, each on its own runners.
  const shelf=(id,z0,z1,build)=>goods('kit-niche',()=>{box(face+.030,face+.520,1.2475,1.2595,z0,z1,slides,'Выдвижная полка',.0015);box(face+.0285,face+.0315,1.2440,1.2640,z0,z1,m.gun,'Край полки',.0008);for(const z of [z0+.012,z1-.024])box(face+.050,face+.515,1.2385,1.2470,z,z+.012,metal,'Направляющая',.001);build()})
  const shelves={},pulls={}
  as('kit-coffee',()=>{shelves['kit-coffee']=shelf('kit-coffee',a+.022,a+.222,()=>place('coffee',face+.050,1.2600,a+.122,'Smeg BCC13 Black Matt',{open:()=>true}));pulls['kit-coffee']=.26})
  let lid;as('kit-ninja',()=>{shelves['kit-ninja']=shelf('kit-ninja',a+.226,b-.011,()=>{const c=a+.226+.176;place('ninja',face+.030,1.2600,c,'Ninja Speedi ON400EU',{open:()=>true});lid=place('ninjalid',face+.030,1.2600,c,'Ninja Speedi ON400EU',{open:()=>true});
   // The lid turns round its hinge on the left.
   for(const o of lid.children){o.position.set(.150,-.170,0)}lid.translateX(-.150).translateY(.170)});pulls['kit-ninja']=.36})
  as('kit-niche',()=>{
   const id='kit-niche',y0=1.2155,y1=1.6685
   goods(id,()=>{box(face+.0278,wall-.0065,1.2342,1.2360,a+.0190,b-.0095,lining,'Дно ниши');for(const z of [a+.0190,b-.0115])box(face+.0278,wall-.0065,1.2361,1.6698,z,z+.0020,lining,'Стенка ниши');box(wall-.0095,wall-.0066,1.2361,1.6698,a+.0211,b-.0116,lining,'Задняя стенка ниши техники')
    box(wall-.030,wall-.022,1.6660,1.6690,a+.03,b-.02,tape,'Лента ниши техники');box(wall-.0125,wall-.0096,1.44,1.52,mid-.075,mid+.075,black,'Розетки ниши',.001);for(const s of [-1,1])mesh(new T.CylinderGeometry(.0195,.0195,.002,32).rotateZ(pi/2),dark,wall-.0130,1.48,mid+s*.037,'Розетки ниши')})
   const door=flap(face+.0005,y1,()=>{box(face,face+.006,y0,y1,a+edge,b-gap,black,'Фасад ниши • чёрное стекло',.0012);box(face+.0062,face+.019,y0+.006,y1-.006,a+edge+.006,b-gap-.006,slides,'Рама фасада ниши',.001)}),x=door.position.x
   const show=()=>{const t=mechanisms[id].t,S=T.MathUtils.smoothstep,out=S(t,.72,1);door.rotation.z=-(pi/2-.005)*S(t,0,.46);door.position.x=x+.455*S(t,.42,.74);door.position.y=y1-.0005*S(t,0,.4)
    for(const key in shelves){const u=mechanisms[key].t,s=S(u,0,key==='kit-ninja'?.6:1);shelves[key].position.x=-pulls[key]*s*out;if(key==='kit-ninja')lid.rotation.z=1.35*S(u,.6,1)*out}}
   moves(id,show,1.8);for(const key in shelves){mechanism(key,show,key==='kit-ninja'?1.6:.9);actions[key]=()=>{const now=mechanisms[key].target;if(!now){for(const other in shelves)if(other!==key&&mechanisms[other].target)toggle(other);if(!mechanisms[id].target)toggle(id)}toggle(key)}}
   actions[id]=()=>{if(mechanisms[id].target)for(const key in shelves)if(mechanisms[key].target)toggle(key);toggle(id)}
  })
  as('kit-column-top',()=>{const id='kit-column-top';goods(id,()=>{box(face+.03,wall-.006,1.955,1.973,a+.0190,b-.0095,board,'Полка');const list=[];for(let i=0;i<3;i++)list.push(at(cup(.10+.012*i,.10),face+.20,1.6885+i*.035,a+.16));merged(list,clay,'Миски');for(const [z,r,h] of [[a+.36,.050,.15],[a+.485,.050,.11]])tin(face+.14,1.6885,z,r,h);basket(face+.06,1.9735,a+.21,.26,.15,.34)})
   const door=hinge(face,a+edge,()=>front(face,1.6715,over-.0015,a+edge-gap,b,'Шкаф над техникой • фасад'));moves(id,s=>{door.rotation.y=-1.5*s})})
 }

 // --- the fridge: Teka RBF 78385 FI behind two fronts, hinged on the side of the passage ---
 // It stands on a base 110 mm high, so that the gap between its own doors lies exactly behind the grip at the worktop. The edges of the fronts meet the side panel at 45°.
 const mitre=o=>bevel(o,(x,y,z)=>x>face+.01&&z>columns[5]-.01?[x,y,z-thick]:[x,y,z])
 // What stands in it: fruit turned on a lathe with its dimple and stem, bottles of glass with a label and a cap, jars.
 const fresh=(name,c,r=.35)=>inner(name,c,r),grocery={tomato:fresh('Помидор',0x8c2416,.22),lemon:fresh('Лимон',0xc79a22,.45),apple:fresh('Яблоко',0x6d7f2c,.28),lime:fresh('Лайм',0x4d6a24,.4),avocado:fresh('Авокадо',0x28301c,.6),stem:fresh('Черешок',0x3a3d1e,.7),rice:fresh('Рис',0xb9ab8c,.9),salad:fresh('Салат',0x4f6430,.8),berry:fresh('Ягоды',0x4a1626,.5),cheese:fresh('Сыр',0xc39a4a,.5),lid:fresh('Крышка контейнера',0x77756f,.5),wine:fresh('Тёмное стекло',0x10160d,.08),milk:fresh('Молоко',0xd8d4c8,.3),juice:fresh('Сок',0xa85a14,.15),label:fresh('Этикетка',0xb8ac94,.8),cap:fresh('Крышка бутылки',0x22211f,.4)},jams=[0x5a1018,0x8a4a12,0x3c4a1c,0x7a5a20,0xb09a70].map((c,i)=>fresh('Банка '+i,c,.12))
 const fruit=(kind,r,x,y,z)=>{const tall={lemon:1.18,avocado:1.35,lime:1.05,apple:.94,tomato:.86}[kind],l=[];for(let i=0;i<=20;i++){const t=i/20*pi,dip=['apple','tomato'].includes(kind)?.16*Math.exp(-(((pi-t)/.30)**2)):-.10*Math.exp(-(((pi-t)/.20)**2));l.push([Math.sin(t)*r,(1-Math.cos(t)-dip)*r*tall])}const o=mesh(lathe(l,28),grocery[kind],x,y,z,'Продукты');if(tall<1)mesh(new T.CylinderGeometry(.0012,.0018,.012,8),grocery.stem,x,y+2*r*tall-.16*r+.003,z,'Продукты');return o}
 const bottle=(kind,x,y,z,k=1)=>{const g={water:glassware}[kind]??grocery[kind],wide=kind==='milk'||kind==='juice',l=wide?[[0,0],[.031,0],[.034,.004],[.034,.130],[.031,.155],[.020,.185],[.019,.214],[.021,.216],[.021,.222],[0,.222]]:[[0,0],[.032,0],[.0345,.004],[.0345,.14],[.029,.165],[.0145,.195],[.0135,.222],[.0160,.224],[.0160,.236],[0,.237]],put=(l,mm,name)=>mesh(lathe(l.map(([r,h])=>[r*(k<1?.95:1),h*k]),40),mm,x,y,z,name);put(l,g,'Бутылка');put([[.0347,.035],[.0349,.0355],[.0349,.108],[.0347,.1085]].map(([r,h])=>[wide?r-.0005:r,h]),grocery.label,'Этикетка');if(kind==='water')put([[0,.006],[.0325,.006],[.0325,.140],[0,.1405]],m.water,'Вода');const t=l.at(-1)[1],r=wide?.0222:.0168;put([[0,t-.012],[r,t-.012],[r,t+.007],[r-.001,t+.008],[0,t+.008]],grocery.cap,'Крышка')}
 const jar=(i,x,y,z,r,h)=>{mesh(lathe([[0,0],[r-.003,0],[r,.004],[r,h-.010],[r-.004,h],[0,h]],32),jams[i%5],x,y,z,'Банка');mesh(lathe([[r+.0002,h*.25],[r+.0004,h*.26],[r+.0004,h*.66],[r+.0002,h*.67]],32),grocery.label,x,y,z,'Этикетка');mesh(lathe([[0,0],[r-.001,0],[r-.001,.012],[r-.003,.014],[0,.014]],32),metal,x,y+h+.0002,z,'Крышка')}
 as('kit-fridge',()=>{
  const id='kit-fridge',[a,b]=[columns[4],columns[5]],mid=(a+.009+b-thick-.0185)/2,up=.2135,x=face+thick+.0005,name='Teka RBF 78385 FI',X=x+.100,state={}
  const body=inside('Содержимое',()=>{
   box(face+.040,wall-.010,.1035,up-.0005,a+.0095,b-thick-.0190,board,'Подставка холодильника');place('fridge',x,up,mid,name);box(face+.030,wall-.006,2.176,2.194,a+.0095,b-thick-.0190,board,'Глухая полка над холодильником')
   // Shelves of glass: 1.206, 1.402, 1.598, 1.794; the drawers under them.
   const on=[1.0995,1.2955,1.4915,1.6875].map(y=>y+up+.0003),z0=mid-.205,y0=.806+up+.004
   for(let i=0;i<5;i++)fruit(i%2?'lemon':'tomato',.033+.002*chance(i),X+.06+.072*(i%2),y0,z0+.06+.075*i);fruit('apple',.040,X+.20,y0,z0+.33);fruit('apple',.041,X+.21,y0,z0+.24);for(let i=0;i<4;i++)fruit(i%2?'lime':'avocado',.025+.004*(i%2?0:1),X+.07+.055*(i%2),.962+up+.004,z0+.08+.060*i)
   const pack=(u,v,w,h,d,y,mm)=>mesh(new RoundedBoxGeometry(d,h,w,3,.008),mm,X+u+d/2,y+h/2,z0+v+w/2,'Контейнер');for(const [y,v] of [[on[2],.02],[on[2]+.078,.02],[on[1],.24]]){pack(.03,v,.17,.066,.20,y,glassware);pack(.034,v+.004,.162,.040,.192,y+.004,[grocery.rice,grocery.salad,grocery.berry][v>.1?2:y>on[2]+.01?1:0]);pack(.027,v-.003,.176,.010,.206,y+.0650,grocery.lid)}pack(.05,.05,.13,.045,.13,on[0]+.0041,grocery.cheese);pack(.046,.046,.138,.004,.138,on[0],oak)
   for(const [u,v,kind] of [[.08,.30,'wine'],[.08,.38,'water'],[.17,.34,'wine']])bottle(kind,X+u,on[3],z0+v,.78)
   for(let i=0;i<4;i++)jar(i,X+.08,on[0],z0+.24+i*.070,.030,.0725)
   mesh(cup(.08,.07),clay,X+.13,on[1],z0+.11,'Миска');for(let i=0;i<5;i++)fruit('tomato',.019,X+.13+.030*Math.cos(i*1.26),on[1]+.040,z0+.11+.030*Math.sin(i*1.26))
  })
  const door=hinge(face,b-gap,()=>{
   mitre(front(face,ledge+.0015,over-.0015,a,b,'Холодильник • фасад'))
   goods(id,()=>{place('fridgedoor',x,up,mid,name);['milk','juice','water','wine'].forEach((kind,i)=>bottle(kind,x+.098,.8545+up,mid-.13+i*.085))
    for(let i=0;i<4;i++)jar(i+1,x+.095,1.2195+up,mid-.13+i*.070,.026,.078)})
  })
  body.visible=false
  const swing=(id,door)=>moves(id,s=>{door.rotation.y=1.55*s;state[id]=s;body.visible=Object.values(state).some(v=>v>0)},1.2)
  swing(id,door)
  // The end of the grip at the corner: a piece of the same wood, mitred like the fronts.
  mitre(front(face,grip+.0015,ledge-.0032,b-.030,b,'Заглушка выемки'))
  as('kit-freezer',()=>swing('kit-freezer',hinge(face,b-gap,()=>{mitre(front(face,low,grip,a,b,'Морозилка • фасад'));goods('kit-freezer',()=>place('freezerdoor',x,up,mid,name))})))
 })

 // --- wall cabinets in the niche: painted, taken by their lower edge ---
 upperPart(()=>{
  const y0=under+.0005,y1=over-lid-.002,x0=upper+thick,x1=wall-lid-.0005
  as('kit-uppers',()=>{merged([cube(x0,x1,y1-.016,y1,seams[0],seams[4]),cube(x1-.006,x1,y0+.016,y1,seams[0],seams[4]),...[seams[0]+.008,seams[1],seams[2],seams[3],seams[4]-.008].map(z=>cube(x0,x1,y0+.016,y1-.016,z-.008,z+.008))],carcass,'Корпус верхних шкафов')
   box(x0,x1,y0,y0+.016,seams[0]+.0015,seams[4]-.0015,paint,'Дно верхних шкафов')})
  const sets=[({a,b})=>{box(x0+.004,x1-.01,1.56,1.80,a+.03,b-.03,steel,'Мотор вытяжки',.004);mesh(new T.CylinderGeometry(.075,.075,.42,32),metal,x0+.16,2.01,(a+b)/2,'Воздуховод')},({a,b,y})=>{const l=[],c=[];for(const [v,n] of [[.10,4],[.24,5],[.38,3]])for(let i=0;i<n;i++)l.push(at(cup(.055,.05),x0+.13,y[0]+i*.014,a+v));for(let i=0;i<6;i++)c.push(at(plate(.11),x0+.13,y[1]+i*.007,a+.15));merged(l,clay,'Пиалы');merged(c,china,'Блюда');tin(x0+.12,y[1],a+.37,.050,.15);tin(x0+.12,y[2],a+.13,.052,.13)},
   ({a,b,y})=>{const l=[],c=[];for(let i=0;i<6;i++)c.push(at(cup(.040,.075),x0+.08+(i%2)*.11,y[0],a+.09+(i>>1)*.13));for(let i=0;i<7;i++)l.push(at(plate(.10),x0+.13,y[1]+i*.007,a+.15));for(let i=0;i<5;i++)l.push(at(plate(.085),x0+.13,y[1]+i*.007,a+.40));merged(c,china,'Чашки');merged(l,china,'Тарелки');const s=[];for(let i=0;i<3;i++)s.push(at(cup(.075,.07),x0+.13,y[2]+i*.02,a+.17));merged(s,clay,'Салатники');tin(x0+.12,y[2],b-.13,.052,.12)},
   ({a,b,y})=>{const l=[],w=[];for(let i=0;i<8;i++)l.push(at(lathe([[0,0],[.031,0],[.034,.105],[.0325,.105],[.029,.006],[0,.006]],28),x0+.07+(i%2)*.10,y[0],a+.08+(i>>1)*.12));for(let i=0;i<6;i++)w.push(at(lathe([[0,.002],[.032,.002],[.030,.004],[.004,.008],[.0035,.085],[.012,.095],[.036,.135],[.034,.185],[.0325,.185],[.034,.135],[0,.098]],28),x0+.08+(i%2)*.11,y[1],a+.10+(i>>1)*.15));merged(l,glassware,'Стаканы');merged(w,glassware,'Бокалы');for(const [z,r,h] of [[a+.11,.050,.15],[a+.235,.050,.12],[a+.35,.044,.09]])tin(x0+.12,y[2],z,r,h)}]
  for(let i=0;i<4;i++){
   const id='kit-upper-'+(i+1),[a,b]=[seams[i],seams[i+1]],left=i%2===0,levels=[y0+.0165,1.765,2.005]
   as(id,()=>{
    goods(id,()=>{if(i)for(const y of [1.747,1.987])box(x0+.012,x1-.007,y,y+.0175,a+.0085,b-.0085,board,'Полка');else box(x0+.012,x1-.007,1.838,1.8555,a+.0165,b-.0085,board,'Полка');sets[i]({a,b,y:levels})})
    // The painted front hangs 14 mm below the bottom of the cabinet: this is the grip.
    const door=hinge(upper,left?a+gap:b-gap,()=>front(upper,under-.014,y1,a,b,'Верхний шкаф • крашеный фасад',paint));moves(id,s=>{door.rotation.y=(left?-1:1)*1.6*s})
   })
  }
  // --- the narrow row above everything, in one plane with the tall units: what is seldom needed ---
  for(let i=0;i<4;i++){
   const id='kit-top-'+(i+1),[a,b]=[tops[i],tops[i+1]]
   as(id,()=>{
    goods(id,()=>{const x=face+.055,y=2.2625;[()=>basket(x,y,a+.20,.30,.19,.38),()=>{chest(x,y,a+.22,.32,.20,.40);basket(x,y,a+.70,.34,.16,.38)},()=>{folded(x+.02,y,a+.22,.30,5);chest(x,y,a+.62,.26,.17,.40,linen);tin(x+.10,y,b-.13,.060,.17)},()=>chest(x,y,b-.24,.36,.21,.40)][i]()})
    const door=flap(face,high,()=>{const o=front(face,over+.0025,high,a,b,'Антресоль • фасад');if(i===3)mitre(o)});moves(id,s=>{door.rotation.z=-1.5*s},.9)
   })
  }
 })
 for(const o of above)o.userData.above=true
 return {above}
}
