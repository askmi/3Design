// The lit shelves in the niche behind the sofa, the black block over them with the air conditioner in it, and the things on the shelves.
import * as T from 'three'
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import {chance,suede} from '../soft.js'
import {shelving} from './light.js'
const pi=Math.PI,V=T.Vector3,top=2.6

// --- solids with rounded edges ---
// A closed outline in the plan, each point with its outward normal: [x, z, nx, nz]. Corners of the front and of the back have their own radius.
function rounded(x0,x1,z0,z1,front,back,n=10){
 const out=[]
 for(const [cx,cz,from,r] of [[x1-front,z1-front,0,front],[x0+front,z1-front,90,front],[x0+back,z0+back,180,back],[x1-back,z0+back,270,back]])
  for(let i=0;i<=n;i++){const t=(from+90*i/n)*pi/180;out.push([cx+r*Math.cos(t),cz+r*Math.sin(t),Math.cos(t),Math.sin(t)])}
 return out
}
// A polygon with sharp corners. inward: the normals point into it, for the walls of a hole.
function polygon(points,inward){
 const out=[],mid=points.reduce((s,[x,z])=>[s[0]+x/points.length,s[1]+z/points.length],[0,0])
 points.forEach((a,i)=>{const b=points[(i+1)%points.length];let nx=b[1]-a[1],nz=a[0]-b[0];const l=Math.hypot(nx,nz);if(((a[0]+b[0])/2-mid[0])*nx+((a[1]+b[1])/2-mid[1])*nz<0!==!!inward){nx=-nx;nz=-nz}out.push([a[0],a[1],nx/l,nz/l],[b[0],b[1],nx/l,nz/l])})
 return out
}
// A rounded edge at the bottom or at the top of a solid: rings of [y, how far in, share of the side normal, normal up, share of open air].
const roll=(y,r,up,n=4,air=1)=>Array.from({length:n+1},(_,i)=>{const t=(up?i/n:i/n-1)*pi/2,c=Math.cos(t),s=Math.sin(t);return [y+(up?-r:r)+r*s,r*(1-c),c,s,air]})
// The side through all rings and the caps asked for. Every triangle is turned towards its normals.
function prism(outline,rings,{bottom,top:lid,holes=[]}={}){
 const position=[],normal=[],color=[],index=[],m=outline.length,a=new V(),b=new V(),c=new V(),d=new V()
 const point=([x,z,nx,nz],[y,inset,side,up,air])=>{position.push(x-nx*inset,y,z-nz*inset);normal.push(nx*side,up,nz*side);color.push(air,air,air);return position.length/3-1}
 const tri=(i,j,k)=>{a.fromArray(position,i*3);b.fromArray(position,j*3).sub(a);c.fromArray(position,k*3).sub(a);b.cross(c);if(b.lengthSq()<1e-18)return;d.set(0,0,0);for(const q of [i,j,k])d.add(a.fromArray(normal,q*3));b.dot(d)<0?index.push(i,k,j):index.push(i,j,k)}
 let last
 for(const ring of rings){const now=outline.map(q=>point(q,ring));if(last)for(let i=0;i<m;i++){const j=(i+1)%m;tri(last[i],last[j],now[j]);tri(last[i],now[j],now[i])}last=now}
 for(const [ring,up,cuts] of [[bottom,-1,holes],[lid,1,[]]]){
  if(!ring)continue
  const flat=[ring[0],ring[1],0,up,ring[4]??1],loops=[outline,...cuts].map(loop=>loop.filter((q,i)=>{const p=loop[(i+loop.length-1)%loop.length];return Math.hypot(q[0]-p[0],q[1]-p[1])>1e-6}))
  const made=loops.flatMap(loop=>loop.map(q=>point(q,flat))),flat2=loops.map(loop=>loop.map(([x,z,nx,nz])=>new T.Vector2(x-nx*ring[1],z-nz*ring[1])))
  for(const [i,j,k] of T.ShapeUtils.triangulateShape(flat2[0],flat2.slice(1)))tri(made[i],made[j],made[k])
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(position,3));g.setAttribute('normal',new T.Float32BufferAttribute(normal,3));g.setAttribute('color',new T.Float32BufferAttribute(color,3));g.setIndex(index);return g
}
// Boxes with one tone for the black parts, so they merge with the rounded ones.
const tinted=(g,air=1)=>{g.deleteAttribute('uv');g.setAttribute('color',new T.BufferAttribute(new Float32Array(g.attributes.position.count*3).fill(air),3));return g.index?g:g.setIndex([...Array(g.attributes.position.count).keys()])}
const picture=(w,h,draw)=>{const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);return Object.assign(new T.CanvasTexture(c),{colorSpace:T.SRGBColorSpace,anisotropy:8})}
// A tube that gets thinner from its foot to its tip.
const stalk=(points,r0,r1,n=20)=>{
 const path=new T.CatmullRomCurve3(points.map(p=>new V(...p))),g=new T.TubeGeometry(path,n,1,6),q=g.attributes.position,at=new V(),c=new V()
 for(let i=0;i<=n;i++){path.getPointAt(i/n,c);const r=r0+(r1-r0)*i/n;for(let j=0;j<=6;j++){const k=i*7+j;at.fromBufferAttribute(q,k).sub(c).multiplyScalar(r).add(c);q.setXYZ(k,at.x,at.y,at.z)}}
 return g
}

export function shelves({mesh,box,as,inside,mechanism,actions,toggle,make,pure,earth,wood,bronze,tape,lit,merged,cube,lathe,kit,seam}){
 const [a,b]=shelving.x,[z0,z1]=shelving.z,c=shelving.mid,w=.028,high=shelving.high,low=shelving.low,pitch=(high-.034-low)/4,levels=[1,2,3].map(i=>low+pitch*i+.004),left=a+w,right=b-w-.001
 const bays=[[a+.013,c-.009],[c+.009,b-.014]],soft=(x,y,z,X,Y,Z,r=.0015)=>new RoundedBoxGeometry(X-x,Y-y,Z-z,2,r).translate((x+X)/2,(y+Y)/2,(z+Z)/2)
 // --- the lit shelves ---
 as('liv-shelves',()=>{
  // Veneer of walnut tone. The air gets less under every board, at the cheeks and under the top: this is in the colour of the points.
  const shaded=(g,du,tone,air)=>{kit.grain(g,'y',du,du*1.7,tone);const {position:p,color}=g.attributes;for(let i=0;i<p.count;i++){const k=air(p.getX(i),p.getY(i),p.getZ(i));color.setXYZ(i,color.getX(i)*k,color.getY(i)*k*.965,color.getZ(i)*k*.93)}return g}
  const near=(d,k,far)=>d<0?1:1-k*Math.exp(-d/far),boards=y=>levels.reduce((s,l)=>s*near(l-.008-y,.34,.028)*near(y-l,.20,.014),1)*near(high-.034-y,.36,.03)*near(y-low,.3,.04)
  const walls=[a+.012,c-.008,c+.008,b-.013],back=shaded(new T.PlaneGeometry(b-a-.001,high-low,62,90).translate((a+b)/2,(high+low)/2,z0+.006),.35,.56,(x,y)=>boards(y)*walls.reduce((s,u)=>s*(1-.26*Math.exp(-Math.abs(x-u)/.025)),1))
  mesh(back,wood,0,0,0,'Задняя стенка стеллажа')
  const deep=z1-.046-z0-.006,cheeks=[[a,a+.012,low,high-.002],[c-.008,c+.008,low,high-.034],[b-.013,b-.001,low,high-.002],[a+.012,b-.013,high-.034,high-.030]].map(([x0,x1,y0,y1],i)=>shaded(new T.BoxGeometry(x1-x0,y1-y0,deep,1,Math.max(1,Math.round((y1-y0)*55)),4).translate((x0+x1)/2,(y0+y1)/2,z0+.006+deep/2),1.1+i*.4,.52,(x,y,z)=>(y1-y0>.1?boards(y):1)*near(z-z0-.006,.3,.03)))
  mesh(mergeGeometries(cheeks),wood,0,0,0,'Боковины стеллажа')
  // Under the shelves the niche is closed flush with the wall by a matt black panel, and a veneer ledge 30 mm thick lies over it at the height of the back of the sofa.
  box(a,b,0,low-.03,z1-.018,z1,make('Чёрная панель ниши',0x0c0c0c,.94),'Чёрная панель ниши')
  mesh(shaded(new T.BoxGeometry(b-a,.03,z1+.004-z0,24,1,4).translate((a+b)/2,low-.015,(z0+z1+.004)/2),2.3,.9,()=>1),wood,0,0,0,'Полка над панелью')
  // Frame of anodised profiles with a groove along their face, as the posts of a shelf system.
  const posts=[[a,a+w,low,top-.002],[c-w/2,c+w/2,low,high-.03],[b-w-.001,b-.001,low,top-.002]],frame=posts.map(([x,X,y,Y])=>soft(x,y,z1-.045,X,Y,z1+.004,.002))
  for(const [x,X] of [[left,c-w/2],[c+w/2,right]])frame.push(soft(x,low,z1-.045,X,low+.03,z1+.004,.002))
  for(const [y,Y] of [[high-.03,high],[top-.032,top-.002]])frame.push(soft(left,y,z1-.045,right,Y,z1+.004,.002))
  mesh(merged(frame),bronze,0,0,0,'Рама стеллажа')
  const shadow=make('Паз профиля',0x0d0b0a,.7);mesh(merged([...posts.map(([x,X,y,Y])=>cube((x+X)/2-.0012,(x+X)/2+.0012,y+.01,Y-.01,z1+.0039,z1+.0051)),...[high-.015,top-.017].map(y=>cube(left+.004,right-.004,y-.001,y+.001,z1+.0039,z1+.0051))]),shadow,0,0,0,'Пазы рамы')
  // Glass shelves 8 mm on steel pins, their polished front edge is dark green and catches the strips.
  const glass=[],rim=[],pins=[]
  for(const y of levels)for(const [p,q] of bays){
   glass.push(cube(p+.001,q-.001,y-.008,y,z0+.007,z1-.052));rim.push(cube(p+.001,q-.001,y-.0082,y+.0002,z1-.0520,z1-.0508))
   for(const [x,s] of [[p,1],[q,-1]])for(const z of [z0+.045,z1-.085])pins.push(new T.CylinderGeometry(.0034,.0034,.016,14).rotateZ(pi/2).translate(x+s*.007,y-.0114,z),new T.CylinderGeometry(.0052,.0052,.003,14).rotateZ(pi/2).translate(x+s*.0005,y-.0114,z))
  }
  mesh(merged(glass),make('Стеклянная полка',...pure(.10,.30,.55)),0,0,0,'Стеклянные полки')
  mesh(merged(rim),make('Кромка стеклянной полки',0x64796c,.18,.1),0,0,0,'Кромки полок')
  mesh(merged(pins),make('Полкодержатель стали',0x9d9993,.3,.9),0,0,0,'Полкодержатели')
  // Upright strips in profiles in the back corners of both sections, one more under the top.
  const rails=[],profiles=[]
  for(const [x,s] of [[a+.012,1],[c-.008,-1],[c+.008,1],[b-.013,-1]]){const u=x+s*.008;profiles.push(cube(u-.008,u+.008,low+.006,high-.040,z0+.006,z0+.011));rails.push(cube(u-.004,u+.004,low+.016,high-.046,z0+.0105,z0+.0132))}
  for(const [p,q] of bays){profiles.push(cube(p+.015,q-.015,high-.039,high-.034,z0+.031,z0+.047));rails.push(cube(p+.02,q-.02,high-.0405,high-.0385,z0+.035,z0+.043))}
  mesh(merged(profiles),make('Профиль ленты стеллажа',0x2a2522,.4,.7),0,0,0,'Профили лент');mesh(merged(rails),tape,0,0,0,'Ленты стеллажа')
  // Two doors of smoked glass in thin frames, on two hinges each, with a slim grip at the middle post.
  const smoke=make('Дымчатое стекло стеллажа',...pure(.10,.10,.12,.6)),edges=[],f=.009,y0=low+.032,y1=high-.032
  for(const [x,X,side] of [[left+.001,c-w/2-.001,-1],[c+w/2+.001,right-.001,1]]){
   box(x+f,X-f,y0+f,y1-f,z1-.012,z1-.008,smoke,'Дымчатое стекло стеллажа')
   edges.push(soft(x,y0,z1-.015,x+f,y1,z1-.004,.001),soft(X-f,y0,z1-.015,X,y1,z1-.004,.001),soft(x+f,y0,z1-.015,X-f,y0+f,z1-.004,.001),soft(x+f,y1-f,z1-.015,X-f,y1,z1-.004,.001))
   const hinge=side<0?x+.002:X-.002,grip=side<0?X-f/2:x+f/2;for(const y of [low+.18,high-.22])edges.push(new T.CylinderGeometry(.0042,.0042,.052,14).translate(hinge,y,z1-.002));edges.push(soft(grip-.003,low+.46,z1-.004,grip+.003,low+.78,z1+.008,.0025))
  }
  mesh(merged(edges),bronze,0,0,0,'Створки стеллажа')
 })
 // --- the block over the shelves: Samsung WindFree AR12CVHCAWKNAP, black, 820 × 299 × 215, between two panels of the same matt black ---
 // It is set into the niche and stands 100 mm out of the front of the shelves. The air leaves through some 23 800 holes, the flap stays shut.
 const W=.820,H=.299,D=.215,x=c-.0005,y0=high+.003,front=z1+.100,rear=front-D,gap=.0035
 const rings=[...roll(0,.012,false,5,.85),...roll(H,.034,true,8)]
 const shell=make('Кондиционер • чёрный матовый',0x1d1d20,.55,0,{vertexColors:true},{key:'mattegrain',head:suede.head,fragment:[['#include <normal_fragment_maps>','{float fine=clamp(1.-length(fwidth(hallPos))/.0016,0.,1.),g=knot(hallPos*1300.);diffuseColor.rgb*=1.+.14*(g-.5)*fine;}']]})
 // The perforated field: holes 1.6 mm, staggered, 2.72 mm apart. One tile holds two holes, its mipmaps give an even matt tone from afar.
 const PW=.772,PH=.194,step=.00272,TW=64,TH=111
 const tile=(draw,color)=>{const t=picture(TW,TH,draw);t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(PW/step,PH/(step*Math.sqrt(3)));t.anisotropy=16;if(!color)t.colorSpace=T.NoColorSpace;return t}
 const spots=[[TW/2,TH/2],[0,0],[TW,0],[0,TH],[TW,TH]],r=TW*.30
 const holes=tile(g=>{g.fillStyle='#fff';g.fillRect(0,0,TW,TH);g.fillStyle='#262626';for(const [u,v] of spots){g.beginPath();g.arc(u,v,r,0,2*pi);g.fill()}},true)
 const dents=tile(g=>{const d=g.createImageData(TW,TH);for(let v=0;v<TH;v++)for(let u=0;u<TW;u++){let nx=0,ny=0;for(const [a2,b2] of spots){const dx=u-a2,dy=v-b2,l=Math.hypot(dx,dy),k=(l-r)/5;if(Math.abs(k)<1&&l>0){const s=.6*(1-k*k);nx=-dx/l*s;ny=dy/l*s}}const i=(v*TW+u)*4;d.data[i]=127.5+127*nx;d.data[i+1]=127.5+127*ny;d.data[i+2]=127.5+127*Math.sqrt(1-nx*nx-ny*ny);d.data[i+3]=255}g.putImageData(d,0,0)},false)
 const panel=make('Кондиционер • перфорация',0x28282c,.5,.15,{map:holes,normalMap:dents})
 const over={transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}
 const word=(text,w,font)=>picture(w,96,g=>{g.fillStyle='#b9bcc0';g.font=font;g.textAlign='center';g.textBaseline='middle';g.fillText(text,w/2,50)})
 as('liv-ac',()=>{
  const o=inside('Кондиционер',()=>{
   mesh(prism(rounded(-W/2,W/2,0,D,.024,.006),rings,{bottom:rings[0],top:rings.at(-1)}),shell,0,0,0,'Корпус кондиционера')
   mesh(new T.PlaneGeometry(PW,PH).translate(0,.160,D+.0014),panel,0,0,0,'Перфорированная панель кондиционера')
   // The joints round the shut flap and the ribs of the intake on the top.
   const lines=[.009,.053].map(y=>tinted(new T.BoxGeometry(W-.075,.0011,.0008).translate(0,y,D+.0002),.25))
   for(let i=0;i<6;i++)lines.push(tinted(new T.BoxGeometry(W-.09,.0016,.006).translate(0,H+.0004,.035+i*.022),.7))
   mesh(mergeGeometries(lines),shell,0,0,0,'Стыки кондиционера')
   mesh(new T.PlaneGeometry(.112,.042).translate(W/2-.098,.031,D+.0024),make('Кондиционер • дисплей',0x040405,.16,.1),0,0,0,'Дисплей кондиционера')
   mesh(new T.PlaneGeometry(.075,.012).translate(-W/2+.075,.238,D+.0028),make('Логотип Samsung',0xffffff,.35,.3,{map:word('SAMSUNG',600,'700 84px "Helvetica Neue",Arial'),...over}),0,0,0,'Логотип Samsung')
   mesh(new T.PlaneGeometry(.068,.012).translate(W/2-.072,.238,D+.0028),make('Логотип WindFree',0xffffff,.35,.3,{map:word('WindFree™',544,'300 84px "Helvetica Neue",Arial'),...over}),0,0,0,'Логотип WindFree')
  });o.position.set(x,y0,rear)
  const digits=picture(256,96,g=>{g.fillStyle='#cfe9ff';g.textBaseline='middle';g.font='300 74px "Helvetica Neue",Arial';g.fillText('23',60,50);g.font='26px Arial';g.fillText('°C',150,30)})
  const lamp=new T.MeshBasicMaterial({map:digits,color:0x9a9a9a,transparent:true,depthWrite:false,name:'Индикатор кондиционера',toneMapped:false}),dot=mesh(new T.PlaneGeometry(.09,.034),lamp,x+W/2-.098,y0+.031,front+.0034,'Индикатор кондиционера');dot.visible=false
  mechanism('liv-ac',t=>{dot.visible=t>.5},.8);actions['liv-ac']=()=>toggle('liv-ac')
 })
 as('liv-shelves',()=>{
  const panels=[]
  for(const [p,q] of [[left+gap,x-W/2-gap],[x+W/2+gap,right-gap]])panels.push(prism(rounded(p,q,0,D,.012,.006),rings,{bottom:rings[0],top:rings.at(-1)}))
  const group=inside('Боковые панели блока',()=>{mesh(mergeGeometries(panels),shell,0,0,0,'Боковые панели блока')});group.position.set(0,y0,rear)
  // Behind the block and behind the grille it is black.
  const y1=y0+H+.003,y2=top-.032
  box(left,right,high,y1+.004,z0+.007,rear-.002,seam,'Тень за блоком');box(left,right,y1+.004,y2,z0+.007,front-.034,seam,'Тень за решёткой')
  // The grille is framed to the width of the block, so it reads as one with it.
  const slats=[];for(let i=0;i<3;i++)slats.push(tinted(new RoundedBoxGeometry(right-left-.034,.0036,.024,2,.0012).rotateX(.48).translate((left+right)/2,y1+.0095+i*.0128,front-.0135),1))
  for(const u of [left+gap,right-gap-.012])slats.push(tinted(soft(u,y1,front-.030,u+.012,y2,front,.003),1))
  slats.push(tinted(soft(left+gap,y2-.007,front-.030,right-gap,y2,front,.003),1))
  mesh(mergeGeometries(slats),make('Ламели забора воздуха',0x202023,.42,.25,{vertexColors:true}),0,0,0,'Решётка забора воздуха')
 })
 // --- the things on the shelves ---
 as('liv-shelf-decor',()=>{
  const z=-1.565,lx=(bays[0][0]+bays[0][1])/2,rx=(bays[1][0]+bays[1][1])/2,L2=low,[L3,L4,L5]=levels
  // Where a thing stands on glass there is a small dark ground under it.
  const spot=picture(64,64,g=>{const r=g.createRadialGradient(32,32,0,32,32,32);r.addColorStop(0,'rgba(0,0,0,.62)');r.addColorStop(.55,'rgba(0,0,0,.40)');r.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=r;g.fillRect(0,0,64,64)})
  const ground=new T.MeshBasicMaterial({map:spot,transparent:true,depthWrite:false,toneMapped:false,name:'Тень на полке'}),grounds=[]
  const stands=(u,y,rx0,rz=rx0,v=z)=>grounds.push(new T.PlaneGeometry(rx0*2,rz*2).rotateX(-pi/2).translate(u,y+.0005,v))
  // Stoneware with dark and light grains.
  const speckle=(base,seed)=>picture(512,256,g=>{g.fillStyle=base;g.fillRect(0,0,512,256);for(let i=0;i<2600;i++){const k=chance(i+seed),r=.5+1.7*chance(i*3+seed)**3;g.fillStyle=k<.6?`rgba(70,48,32,${.2+.6*chance(i*5)})`:`rgba(255,248,232,${.15+.35*chance(i*7)})`;g.beginPath();g.arc(chance(i*1.7+seed)*512,chance(i*2.3+seed)*256,r,0,7);g.fill()}})
  const stone=(name,base,rough,seed)=>make(name,0xffffff,rough,0,{map:speckle(base,seed)},earth)
  const sand=stone('Глина песочная','#d8c9b2',.88,1),chalk=stone('Керамика молочная','#e4ddd0',.62,40),coal=stone('Керамика графит','#3a3531',.46,90),clay=stone('Глина тёплая','#c49a76',.90,7)
  const pot=(outline,m,u,y,name,v=z,n=64)=>{const path=new T.SplineCurve(outline.map(q=>new T.Vector2(...q))),points=path.getPoints(outline.length*5).map(q=>[Math.max(q.x,0),q.y]);const g=lathe(points,n),p=g.attributes.position;for(let i=0;i<p.count;i++){const X=p.getX(i),Z=p.getZ(i),k=1+.008*Math.sin(Math.atan2(Z,X)*3+p.getY(i)*40+u*9);p.setX(i,X*k);p.setZ(i,Z*k)}g.computeVertexNormals();return mesh(g,m,u,y,v,name)}
  const ball=(r,m,u,y,v=z)=>{const g=new T.SphereGeometry(r,40,28),p=g.attributes.position;for(let i=0;i<p.count;i++){const q=new V().fromBufferAttribute(p,i),k=1+.025*Math.sin(q.x*90+q.y*60)*Math.sin(q.z*80);p.setXYZ(i,q.x*k,q.y*k*.94,q.z*k)}g.computeVertexNormals();mesh(g,m,u,y+r*.93,v,'Камень')}
  // --- books: two boards, a round spine with its print and the block of the leaves ---
  const leavesMap=picture(256,8,g=>{g.fillStyle='#e6ddca';g.fillRect(0,0,256,8);for(let i=0;i<256;i+=2){g.fillStyle=`rgba(120,100,70,${.10+.28*chance(i)})`;g.fillRect(i,0,1,8)}}),paper=make('Страницы книг',0xffffff,.92,0,{map:leavesMap}),boards=new Map()
  // The spines share one picture, the blocks of the leaves one mesh, the boards one mesh for each colour.
  const covered=color=>boards.get(color)??boards.set(color,[]).get(color),spines=[],blocks=[],strip=96,books=14
  const atlas=document.createElement('canvas');atlas.width=strip*books;atlas.height=640;const ink2d=atlas.getContext('2d')
  let made=0
  // u, y: centre on the shelf and its foot. t, h, d: thickness, height, depth of the upright book. flat: it lies. lean: it leans over to the left, radians.
  const book=(u,y,{t,h,d=.16,color,ink='#e9e2d2',title,flat=false,lean=0,v=z,turn=0})=>{
   const id=made++,face=d/2;{const g=ink2d,W2=strip,H2=640;g.save();g.translate(id*strip,0);g.beginPath();g.rect(0,0,W2,H2);g.clip();g.fillStyle=color;g.fillRect(0,0,W2,H2);for(let i=0;i<900;i++){g.fillStyle=`rgba(${chance(i)>.5?'255,255,255':'0,0,0'},.05)`;g.fillRect(chance(i*3)*W2,chance(i*7)*H2,1+chance(i)*2,1)}
     g.fillStyle=ink;for(const at of id%3?[.09,.115]:[.07])g.fillRect(8,at*H2,W2-16,3);if(id%2)g.fillRect(8,.88*H2,W2-16,3);g.translate(W2/2,H2*.17);g.rotate(pi/2);g.font=`${id%2?'600 34px Georgia':'500 31px "Helvetica Neue", Arial'}`;g.textBaseline='middle';g.fillText(title.split('').join(id%2?'':'\u200a'),0,2,H2*.62);g.font='italic 22px Georgia';g.fillText(['Meyer','Ito','Lindqvist','Serra','Novak'][id%5],H2*.60,1,H2*.16);g.restore()}
   const spine=new T.PlaneGeometry(t,h,10,1),p=spine.attributes.position;for(let i=0;i<p.count;i++){const k=2*p.getX(i)/t;p.setZ(i,face-.003+.0035*Math.sqrt(Math.max(1-k*k*.85,0)))}spine.computeVertexNormals()
   {const uv=spine.attributes.uv;for(let i=0;i<uv.count;i++)uv.setX(i,(id+.02+.96*uv.getX(i))/books)}
   const covers=merged([soft(-t/2,-h/2,-d/2,-t/2+.0025,h/2,face-.002,.0008),soft(t/2-.0025,-h/2,-d/2,t/2,h/2,face-.002,.0008)]),block=new T.BoxGeometry(t-.0056,h-.007,d-.012).translate(0,0,-.002)
   const m=new T.Matrix4().makeTranslation(u,y,v).multiply(new T.Matrix4().makeRotationY(turn))
   if(flat)m.multiply(new T.Matrix4().makeTranslation(0,t/2,0)).multiply(new T.Matrix4().makeRotationZ(pi/2))
   // A leaning book turns about its lower left corner.
   else m.multiply(new T.Matrix4().makeTranslation(-t/2,0,0)).multiply(new T.Matrix4().makeRotationZ(lean)).multiply(new T.Matrix4().makeTranslation(t/2,h/2,0))
   covered(color).push(covers.applyMatrix4(m));spines.push(spine.applyMatrix4(m));blocks.push(block.applyMatrix4(m))
  }
  // --- olive: a stem that forks, long narrow leaves in pairs, folded along the middle ---
  const bark=make('Ветка оливы',0x594a39,.85,0,{},earth),leafage=make('Листья оливы',0xffffff,.64,0,{vertexColors:true,side:T.DoubleSide}),wigs=[],leaves=[]
  const leaf=(at,way,roll0,len,tone)=>{
   const p=[],col=[],ix=[],n=6,across=new V().crossVectors(way,Math.abs(way.y)>.9?new V(1,0,0):new V(0,1,0)).normalize().applyAxisAngle(way,roll0),over=new V().crossVectors(across,way).normalize()
   for(let i=0;i<=n;i++){const s=i/n,half=len*.12*Math.sin(pi*Math.min(s*.94+.03,1))**.9,mid=at.clone().addScaledVector(way,s*len).addScaledVector(over,-len*.16*s*s)
    for(const k of [-1,0,1]){const q=mid.clone().addScaledVector(across,k*half).addScaledVector(over,k?.18*half:-.10*half);p.push(q.x,q.y,q.z);const light=k?1:1.28;col.push(tone[0]*light,tone[1]*light,tone[2]*light)}}
   for(let i=0;i<n;i++)for(const k of [0,1]){const q=i*3+k;ix.push(q,q+1,q+4,q,q+4,q+3)}
   const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('color',new T.Float32BufferAttribute(col,3));g.setIndex(ix);g.computeVertexNormals();leaves.push(g)
  }
  const twig=(points,r,from,len,seed)=>{
   wigs.push(stalk(points,r,.0005));const path=new T.CatmullRomCurve3(points.map(q=>new V(...q))),long=path.getLength(),count=Math.round(long*(1-from)/.017)
   for(let i=0;i<=count;i++){const s=from+(1-from)*i/Math.max(count,1),at=path.getPointAt(s),way=path.getTangentAt(s);for(const side of i===count?[0]:[-1,1]){const k=seed+i*13+side*5,turn=new V().crossVectors(way,new V(chance(k)-.5,chance(k+1)*.4,chance(k+2)+.2)).normalize(),dir=way.clone().multiplyScalar(.75).addScaledVector(turn,side*(.55+.5*chance(k+3))).normalize(),g=.80+.40*chance(k+4),pale=chance(k+6)>.72;leaf(at,dir,(chance(k+5)-.5)*2.2,len*(.72+.5*chance(k+7))*(1-.3*s*s),pale?[.20*g,.24*g,.17*g]:[.095*g,.135*g,.065*g])}}
  }
  // Level 1.22, right: the round vase with the olive branch.
  {const u=rx+.085,y=L3;pot([[0,0],[.044,0],[.052,.004],[.070,.040],[.074,.075],[.060,.112],[.032,.134],[.023,.146],[.025,.162],[.030,.170],[.026,.172],[.020,.164],[.018,.140],[0,.130]],chalk,u,y,'Ваза с веткой');stands(u,y,.085)
   twig([[u,y+.13,z],[u-.012,y+.19,z+.004],[u-.052,y+.25,z+.012],[u-.112,y+.292,z+.02]],.0028,.16,.043,3)
   twig([[u-.004,y+.15,z],[u+.010,y+.22,z-.012],[u+.004,y+.275,z-.01],[u-.018,y+.313,z-.002]],.0024,.22,.040,57)
   twig([[u+.002,y+.14,z],[u+.036,y+.20,z+.016],[u+.074,y+.236,z+.03],[u+.108,y+.246,z+.038]],.0022,.25,.038,101)
   twig([[u-.032,y+.222,z+.008],[u-.040,y+.268,z-.014],[u-.066,y+.298,z-.03]],.0012,.15,.034,211)}
  // Level 1.89: a bottle vase with dry grass, a stone beside it; books lying with a bowl.
  {const u=lx-.085,y=L5;pot([[0,0],[.040,0],[.050,.005],[.056,.035],[.055,.070],[.040,.100],[.018,.116],[.012,.128],[.012,.150],[.015,.156],[.012,.158],[.009,.150],[.008,.120],[0,.11]],coal,u,y,'Ваза-бутыль');stands(u,y,.068)
   const straw=make('Сухие колосья',0xb89c72,.9),stems=[],ears=[]
   for(let i=0;i<9;i++){const k=i*7+2,dx=(i-4)*.019+(chance(k)-.5)*.02,dz=(chance(k+1)-.5)*.06,tall=.215+.052*chance(k+2),tip=[u+dx,y+tall,z+dz],path=[[u,y+.12,z],[u+dx*.35,y+.12+(tall-.12)*.55,z+dz*.35],tip];stems.push(stalk(path,.0009,.00045,12))
    for(let j=0;j<16;j++){const s=k+j*3,g=new T.SphereGeometry(.5,6,5).scale(.0028,.0095,.0028).translate(0,.0048,0).rotateZ((chance(s)-.5)*1.5-dx*2).rotateX((chance(s+1)-.5)*1.2).translate(tip[0]+(chance(s+2)-.5)*.008-dx*.10*j/16,tip[1]-j*.0036,tip[2]+(chance(s+3)-.5)*.008);ears.push(g)}}
   mesh(merged([...stems,...ears]),straw,0,0,0,'Сухоцветы');ball(.036,sand,lx+.085,y,z+.02);stands(lx+.085,y,.04,.04,z+.02)}
  book(rx-.02,L5,{t:.034,h:.235,d:.165,color:'#b9ac94',ink:'#2d2822',title:'NORDIC ROOMS',flat:true});book(rx-.028,L5+.034,{t:.027,h:.205,d:.150,color:'#3b3733',title:'LIGHT AND FORM',flat:true,turn:.06});stands(rx-.02,L5,.15,.11)
  pot([[0,0],[.030,0],[.036,.006],[.066,.030],[.078,.052],[.075,.054],[.064,.038],[.034,.014],[0,.012]],sand,rx-.03,L5+.061,'Чаша')
  // Level 1.56: a row of books with one leaning on it and a stone; a ring of clay on two books.
  {let u=lx-.205;const row=[[.030,.245,'#d9cebb','#3a332a','ARCHITECTURE'],[.022,.228,'#8d6a4f','#efe6d4','JAPAN'],[.038,.262,'#2f302e','#d8cdb4','THE CERAMIC ART'],[.018,.214,'#c9bca3','#2d2822','MINIMA'],[.026,.238,'#6f7261','#efe8d6','GARDENS'],[.034,.222,'#e2dacb','#5c4a38','COLOUR STUDIES']]
   for(const [t,h,color,ink,title] of row){book(u+t/2,L4,{t,h,color,ink,title,v:z+.006*(chance(t*300)-.5)});u+=t+.0008}
   const h=.205,lean=.23;book(u+.014+h*Math.sin(lean),L4,{t:.028,h,color:'#a68f70',ink:'#241f1a',title:'TRAVEL NOTES',lean});stands((lx-.205+u)/2,L4,(u-lx+.205)/2+.03,.10);ball(.044,coal,lx+.19,L4,z+.015);stands(lx+.19,L4,.05,.05,z+.015)}
  book(rx+.01,L4,{t:.026,h:.215,color:'#e0d7c6',ink:'#4a3d2f',title:'SCULPTURE',flat:true});book(rx+.004,L4+.026,{t:.021,h:.190,d:.140,color:'#97765a',title:'MATTER',flat:true,turn:-.07});stands(rx+.01,L4,.14,.10)
  {const ring=new T.TorusGeometry(.068,.030,32,90),q=ring.attributes.position;for(let i=0;i<q.count;i++){const s=Math.atan2(q.getY(i),q.getX(i)),k=1+.15*Math.sin(s+.6);q.setXYZ(i,q.getX(i)*1.10*k,q.getY(i)*.92*k,q.getZ(i)*(1.0+.28*Math.sin(s)))}ring.computeVertexNormals();ring.rotateZ(.35);ring.computeBoundingBox();mesh(ring,clay,rx+.005,L4+.047-ring.boundingBox.min.y,z,'Скульптура')}
  // Level 1.22, left: the lamp of ribbed glass and a cup.
  const ribbed=(R2,h,n=30)=>{const g=lathe([[0,0],[R2*.62,0],[R2*.80,.010],[R2,h*.42],[R2*.94,h],[R2*.90,h],[R2*.96,h*.42],[R2*.76,.014],[0,.010]],n*6),q=g.attributes.position;for(let i=0;i<q.count;i++){const X=q.getX(i),Z=q.getZ(i),k=1+.026*Math.cos(Math.atan2(Z,X)*n);q.setX(i,X*k);q.setZ(i,Z*k)}g.computeVertexNormals();return g}
  const amber=make('Рифлёное стекло',0x8a5c36,.10,0,{transparent:true,opacity:.52,depthWrite:false,side:T.DoubleSide}),flame=new T.MeshBasicMaterial({color:0xffc98a,name:'Свет лампы',toneMapped:false})
  mesh(ribbed(.078,.175),amber,lx-.07,L3+.0005,z,'Лампа из рифлёного стекла');lit(mesh(new T.SphereGeometry(.026,28,20).scale(1,1.3,1),flame,lx-.07,L3+.052,z,'Свет лампы'),flame,[.72,.58,.40],[1.0,.62,.26]);pot([[0,0],[.022,0],[.028,.004],[.030,.017],[0,.017]],coal,lx-.07,L3,'Цоколь лампы',z,40);stands(lx-.07,L3,.095)
  pot([[0,0],[.028,0],[.033,.004],[.037,.035],[.038,.066],[.035,.068],[.033,.062],[.030,.012],[0,.010]],clay,lx+.115,L3,'Чашка',z+.02,48);stands(lx+.115,L3,.044,.044,z+.02)
  // Level 0.90, above the back of the sofa: art books with a stone, a vase of amber glass.
  book(lx,L2,{t:.040,h:.285,d:.20,color:'#d5cab6',ink:'#332c24',title:'THE MODERN HOUSE',flat:true,v:z});book(lx-.01,L2+.040,{t:.032,h:.250,d:.185,color:'#5a5148',title:'ATELIER',flat:true,turn:.05});stands(lx,L2,.18,.13);ball(.046,chalk,lx+.02,L2+.072)
  mesh(ribbed(.082,.19),amber,rx+.06,L2+.0005,z,'Ваза из рифлёного стекла')
  pot([[0,0],[.050,0],[.058,.006],[.064,.055],[.060,.105],[.044,.120],[.040,.120],[.052,.100],[.052,.012],[0,.010]],coal,rx-.12,L2,'Кашпо');stands(rx-.12,L2,.075)
  for(const [color,list] of boards)mesh(merged(list),make('Переплёт '+color,new T.Color(color).getHex(),.82,0,{},earth),0,0,0,'Книга')
  const print=Object.assign(new T.CanvasTexture(atlas),{colorSpace:T.SRGBColorSpace,anisotropy:8})
  mesh(merged(spines),make('Корешки книг',0xffffff,.78,0,{map:print}),0,0,0,'Корешки книг');mesh(merged(blocks),paper,0,0,0,'Страницы книг')
  mesh(merged(wigs),bark,0,0,0,'Ветка оливы');mesh(mergeGeometries(leaves),leafage,0,0,0,'Листья оливы')
  mesh(merged(grounds),ground,0,0,0,'Тени на полках')
 })
}
