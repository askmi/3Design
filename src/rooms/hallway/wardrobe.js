// The wardrobe of the bedroom wall: two rails of outer clothes, the upper one on a lift, shoes below, boxes above.
// The lift is Häfele Professional 805.24.230: widths 870–1190 mm, rail Ø28, 5–15 kg, two bodies 405 × 140 × 68 mm on the sides,
// a pull rod in the middle; down, the rail stands 560 mm in front of the wardrobe. Clothes and shoes: scripts/blender/wardrobe.py.
import * as T from 'three'
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import {meshes} from '../soft.js'
import {load,unzip} from '../../retry.js'
const pi=Math.PI,{sin,cos,abs,min,max,sqrt,floor}=Math
// The arm of the lift turns around the line through pivot, the rail stands on its end: straight up 2.26 m, straight ahead 1.47 m.
export const lift={pivot:[1.47,3.22],arm:.79,low:1.12,seconds:3.2}
// Which finishes a thing of the model has. A mesh is made for each at once, its form comes with the file.
const made={hanger:['wood','steel'],coat:['shell','lining','trim'],trench:['shell','lining','trim'],puffer:['shell','lining','tape','metal','rib'],peacoat:['shell','lining','trim'],blazer:['shell','lining','trim'],
 field:['shell','lining','metal'],leather:['shell','lining','metal'],down:['shell','lining','tape','metal','rib'],scarf:['shell'],bag:['shell','trim','metal'],
 white:['leather','trim','lining','sole','lace','metal','stitch'],suede:['leather','trim','lining','sole','lace','metal','stitch'],derby:['leather','trim','lining','sole','welt','lace','metal','stitch']}

// ————— Cloth and leather: a tile of 80 mm each, a tone around one and a relief —————
const chance=(x,y)=>{const s=sin(x*127.1+y*311.7)*43758.5453;return s-floor(s)}
function noise(x,y,wrap){
 const i=floor(x),j=floor(y),f=x-i,g=y-j,u=f*f*(3-2*f),v=g*g*(3-2*g),at=(a,b)=>chance((a%wrap+wrap)%wrap,(b%wrap+wrap)%wrap)
 return (at(i,j)*(1-u)+at(i+1,j)*u)*(1-v)+(at(i,j+1)*(1-u)+at(i+1,j+1)*u)*v
}
// u, v: place in the tile 0…1. [tone −1…1, height 0…1]
const surfaces={
 // Melton: a short nap with flecks, a faint herringbone.
 wool(u,v){const fine=noise(u*170,v*170,170),soft=noise(u*38,v*38,38),bone=abs(((u*16)%2)-1),rib=sin((v*34+bone*1.6)*2*pi);return [.55*(soft-.5)+.8*(fine-.5)+.16*rib+(chance(floor(u*256),floor(v*256))>.965?.7:0),.5*fine+.3*soft+.2*rib]},
 gabardine(u,v){const line=sin((u*46+v*46)*2*pi),fine=noise(u*128,v*128,128);return [.18*line+.3*(fine-.5),.5+.4*line+.15*fine]},
 nylon(u,v){const grid=max(Math.exp(-(((u*16)%1-.5)**2)*180),Math.exp(-(((v*16)%1-.5)**2)*180)),soft=noise(u*9,v*9,9);return [.12*grid+.18*(soft-.5),.35*grid+.5*soft]},
 cotton(u,v){const a=sin(u*52*pi)*sin(v*52*pi),slub=noise(u*64,v*11,64)*.5+noise(u*11,v*64,11)*.5,fade=noise(u*6,v*6,6);return [.2*a+.7*(slub-.5)+.4*(fade-.5),.5+.3*a+.2*slub]},
 leather(u,v){
  // Pebble grain: the way to the nearest seed of a loose grid, 2.5 mm apart.
  const n=32,x=u*n,y=v*n;let near=9,next=9
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){const a=floor(x)+i,b=floor(y)+j,w=(a+n)%n,h=(b+n)%n,d=Math.hypot(x-a-.2-.6*chance(w,h),y-b-.2-.6*chance(h+7,w));if(d<near){next=near;near=d}else if(d<next)next=d}
  const edge=min((next-near)*2.2,1),soft=noise(u*7,v*7,7);return [.18*(edge-.6)+.5*(soft-.5),.25+.6*edge]},
 suede(u,v){const nap=noise(u*200,v*200,200),lay=noise(u*13,v*13,13),mid=noise(u*52,v*52,52);return [.65*(lay-.5)+.7*(nap-.5)+.35*(mid-.5),.6*nap+.4*mid]}
}
const tiles={}
function tile(name){
 if(tiles[name])return tiles[name]
 const n=256,tone=new Uint8Array(n*n*4),relief=new Uint8Array(n*n*4)
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const [t,h]=surfaces[name](x/n,y/n),k=(y*n+x)*4
  tone.fill(max(0,min(255,222+t*66)),k,k+3);relief.fill(max(0,min(255,h*255)),k,k+3);tone[k+3]=relief[k+3]=255
 }
 const picture=data=>Object.assign(new T.DataTexture(data,n,n),{wrapS:T.RepeatWrapping,wrapT:T.RepeatWrapping,minFilter:T.LinearMipmapLinearFilter,magFilter:T.LinearFilter,generateMipmaps:true,anisotropy:8,needsUpdate:true})
 return tiles[name]={map:picture(tone),bumpMap:picture(relief)}
}
// The picture lies on a thing from the side it looks to most.
function unroll(geometry){
 const {position:p,normal:n}=geometry.attributes,uv=new Float32Array(p.count*2)
 for(let i=0;i<p.count;i++){
  const a=abs(n.getX(i)),b=abs(n.getY(i)),c=abs(n.getZ(i)),[u,v]=a>b&&a>c?[p.getZ(i),p.getY(i)]:b>c?[p.getX(i),p.getZ(i)]:[p.getX(i),p.getY(i)]
  uv[i*2]=u/.08;uv[i*2+1]=v/.08
 }
 geometry.setAttribute('uv',new T.BufferAttribute(uv,2));return geometry
}
// A shoe and its partner: the same, turned inside out across its width.
export function mirrored(geometry){
 const o=geometry.clone().scale(1,1,-1),index=o.index.array
 for(let i=0;i<index.length;i+=3){const k=index[i+1];index[i+1]=index[i+2];index[i+2]=k}
 return o
}

// ————— Finishes —————
export function buildKit({material}){
 const cloth=(name,surface,color,roughness,bump=.5,more={})=>material(name,new T.Color(color).multiplyScalar(1.17),roughness,0,{...tile(surface),bumpScale:bump*.001,vertexColors:true,...more})
 const plain=(name,color,roughness,metalness=0)=>material(name,color,roughness,metalness,{vertexColors:true})
 const chrome=plain('Сталь фурнитуры одежды',0xa9a6a0,.28,.88),horn=plain('Пуговицы',0x2b211a,.34),lining=plain('Подкладка пальто',0x3b322c,.62),dark=plain('Лента молнии',0x121211,.6),gun=plain('Фурнитура куртки',0x77736c,.34,.9)
 const finish={
  hanger:{wood:cloth('Орех плечиков','gabardine',0x3a2314,.42,.08),steel:chrome},
  coat:{shell:cloth('Шерсть верблюжья','wool',0x93724f,.93,.9),lining,trim:horn},
  trench:{shell:cloth('Габардин плаща','gabardine',0xa8967a,.78,.35),lining,trim:plain('Пряжки плаща',0x49301e,.4)},
  puffer:{shell:cloth('Нейлон пуховика','nylon',0x454a3c,.84,.65),lining,tape:dark,metal:gun,rib:cloth('Трикотаж манжет','cotton',0x363b2f,.95,.7)},
  peacoat:{shell:cloth('Шерсть синяя','wool',0x222a39,.93,.9),lining,trim:horn},
  blazer:{shell:cloth('Твид серый','wool',0x6a625a,.92,1.3),lining,trim:horn},
  linen:{shell:cloth('Лён пиджака','cotton',0xa4937a,.86,.9),lining,trim:horn},
  field:{shell:cloth('Хлопок куртки','cotton',0x625c40,.86,.8),lining,metal:gun},
  leather:{shell:cloth('Кожа куртки','leather',0x3d2618,.46,.40),lining,metal:chrome},
  down:{shell:cloth('Нейлон белый','nylon',0xc6bcaa,.86,.65),lining,tape:dark,metal:gun,rib:cloth('Трикотаж светлый','cotton',0x8f8576,.9,.5)},
  scarf:{shell:cloth('Шерсть шарфа','wool',0x66717c,.95,1.2)},
  bag:{shell:cloth('Кожа сумки','leather',0x5a4636,.6,.5),trim:cloth('Ремни сумки','leather',0x33251a,.55,.3),metal:gun},
  white:{leather:cloth('Кожа белая','leather',0xd3cdc1,.48,.22),trim:cloth('Замша светлая','suede',0xb3a895,.92,.4),lining:cloth('Подкладка кед','cotton',0x4a433b,.95,.4),sole:cloth('Резина подошвы','suede',0xddd6c8,.62,.15),lace:cloth('Шнурки светлые','cotton',0xe2ddd2,.8,.5),metal:chrome,stitch:plain('Строчка светлая',0xbcb3a3,.7)},
  suede:{leather:cloth('Замша ореховая','suede',0x85705a,.95,.8),trim:cloth('Замша тёмная','suede',0x5f4d3d,.95,.8),lining:cloth('Подкладка замшевых','cotton',0x2a241f,.95,.4),sole:cloth('Резина молочная','suede',0xcfc3ae,.66,.15),lace:cloth('Шнурки бежевые','cotton',0xa8967d,.82,.5),metal:gun,stitch:plain('Строчка замши',0xc0ad92,.7)},
  graphite:{leather:cloth('Замша графит','suede',0x4b4d50,.95,.8),trim:cloth('Замша чёрная','suede',0x2b2c2e,.95,.8),lining:cloth('Подкладка графит','cotton',0x1f1f20,.95,.4),sole:cloth('Резина светлая','suede',0xd2cabb,.66,.15),lace:cloth('Шнурки графит','cotton',0x3a3b3d,.82,.5),metal:gun,stitch:plain('Строчка графит',0x77787a,.7)},
  black:{leather:cloth('Кожа чёрная','leather',0x1b1a19,.40,.20),trim:cloth('Кожа чёрная гладкая','leather',0x121111,.34,.16),lining:cloth('Подкладка чёрных кед','cotton',0x2c2825,.95,.4),sole:cloth('Резина белая','suede',0xd8d2c6,.62,.15),lace:cloth('Шнурки чёрные','cotton',0x191817,.8,.5),metal:chrome,stitch:plain('Строчка чёрная',0x35322f,.7)},
  derby:{leather:cloth('Кожа коричневая','leather',0x3e2114,.30,.16),trim:cloth('Кожа тёмная','leather',0x2a150d,.34,.16),lining:cloth('Кожаная подкладка','leather',0x7a5434,.6,.25),sole:cloth('Кожаная подошва','suede',0x201812,.55,.1),welt:cloth('Рант','leather',0x4d2f1b,.42,.2),lace:cloth('Шнурки вощёные','cotton',0x24150d,.45,.3),metal:gun,stitch:plain('Строчка дерби',0x9d835f,.6)}
 }
 const waiting=[]
 // A mesh of one thing in one finish; until the file is here it is a point.
 const empty=()=>new T.BufferGeometry().setAttribute('position',new T.BufferAttribute(new Float32Array(9),3)).setAttribute('normal',new T.BufferAttribute(new Float32Array(9),3)).setAttribute('color',new T.BufferAttribute(new Float32Array(9),3)).setAttribute('uv',new T.BufferAttribute(new Float32Array(6),2))
 let parts
 const give=(mesh,key,turn)=>{if(!parts)return waiting.push([mesh,key,turn]);mesh.geometry=turn?turn(parts[key]):parts[key]}
 return {
  finish,
  // place: where the meshes go; finishes: other than the ones of the thing.
  thing(mesh,name,title,finishes=name,turn){return made[name].map(kind=>{const o=mesh(empty(),finish[finishes][kind],0,0,0,title);give(o,name+'.'+kind,turn);if(kind==='metal')o.position.y=-.003;return o})},
  async load(url){
   const list=await meshes(await load(url).then(unzip));parts=Object.fromEntries(list.map(({name,geometry})=>[name,unroll(geometry)]))
   for(const [mesh,key,turn] of waiting.splice(0))give(mesh,key,turn)
  }
 }
}

// ————— The wardrobe —————
// a, b: inner faces of the sides; z0, z1: behind the doors and the back board.
export function buildWardrobe({kit,mesh,box,inside,shelf,material,mechanism,materials:{board1,steel,metal,seam,cloth},a,b,z0,z1,changed}){
 const [py,pz]=lift.pivot,chrome=material('Хром лифта',0xc9c8c4,.16,.92),body=material('Пластик лифта',0x1c1c1e,.5),face=material('Крышка лифта',0x262628,.34),grey=material('Кнопка лифта',0x9a9894,.4,.3)
 const clickable=o=>{o.userData.open='hall-bedroom-lift';return o}
 const rod=(r,from,to,m,name,sides=20)=>{const d=new T.Vector3(...to).sub(new T.Vector3(...from)),o=mesh(new T.CylinderGeometry(r,r,d.length(),sides),m,...from.map((v,i)=>(v+to[i])/2),name);o.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),d.normalize());return o}
 const block=(w,h,d,m,x,y,z,name,r=.006)=>mesh(new RoundedBoxGeometry(w,h,d,3,min(r,w/2.2,h/2.2,d/2.2)),m,x,y,z,name)
 // --- boards, boxes, the lower rail, the tray ---
 shelf(a,b,2.41,z0,z1);shelf(a,b,.029,z0,z1)
 for(const [x,w,h,c] of [[a+.25,.40,.150,1],[b-.28,.44,.132,3]]){box(x-w/2,x+w/2,2.419,2.419+h,z0+.07,z1-.04,cloth[c],'Коробка',.008);box(x-w/2-.005,x+w/2+.005,2.419+h-.03,2.419+h+.006,z0+.063,z1-.035,cloth[c],'Крышка коробки',.005);box(x-.045,x+.045,2.45,2.478,z0+.066,z0+.07,metal,'Ярлык коробки',.002)}
 rod(.0125,[a+.002,lift.low,pz],[b-.002,lift.low,pz],steel,'Штанга')
 for(const x of [a+.004,b-.004])rod(.022,[x-.004,lift.low,pz],[x+.004,lift.low,pz],metal,'Держатель штанги')
 box(a+.012,b-.012,.038,.041,z0+.03,z1-.03,metal,'Лоток для обуви',.001);box(a+.012,b-.012,.041,.056,z0+.03,z0+.038,metal,'Бортик лотка',.002)
 // --- the lift: a body on every side, the arm moves in its slot ---
 for(const [wall,inward] of [[a,1],[b,-1]]){
  const at=d=>wall+inward*d,part=(w,h,d,m,x,y,z,r)=>clickable(block(w,h,d,m,x,y,z,'Корпус лифта',r))
  part(.028,.405,.140,body,at(.014),py,pz,.004);part(.018,.405,.140,face,at(.059),py,pz,.007)
  part(.020,.405,.012,body,at(.040),py,pz+.064,.003);part(.020,.19,.012,body,at(.040),py-.1075,pz-.064,.003);part(.020,.05,.140,body,at(.040),py-.1775,pz,.003)
  // On the cover: the axle, the catch and the raised plate of the maker.
  clickable(rod(.014,[at(.068),py,pz],[at(.072),py,pz],grey,'Ось лифта'));clickable(rod(.0045,[at(.0715),py,pz],[at(.0735),py,pz],metal,'Ось лифта',6))
  part(.003,.040,.080,body,at(.0692),py-.062,pz,.001);part(.005,.018,.030,grey,at(.0705),py-.118,pz-.046,.002)
  for(const y of [-.185,.185])for(const z of [-.052,.052])clickable(rod(.0045,[at(.0665),py+y,pz+z],[at(.0705),py+y,pz+z],grey,'Винт лифта',10))
 }
 const xl=a+.040,xr=b-.040,mid=(a+b)/2
 const arms=inside('Рычаги лифта',()=>{for(const x of [xl,xr]){clickable(block(.012,lift.arm-.015,.024,chrome,x,(lift.arm-.015)/2,0,'Рычаг лифта',.004));clickable(rod(.019,[x-.009,0,0],[x+.009,0,0],body,'Ступица рычага'))}})
 arms.position.set(0,py,pz)
 // The rail with its elbows and the joint for the pull rod, at zero: it goes where the arms take it.
 const rail=inside('Штанга на лифте',()=>{
  clickable(rod(.014,[xl,0,0],[mid+.10,0,0],chrome,'Штанга лифта',28));clickable(rod(.012,[mid+.09,0,0],[xr,0,0],chrome,'Штанга лифта',28))
  clickable(rod(.0155,[mid+.082,0,0],[mid+.102,0,0],body,'Муфта штанги'))
  for(const x of [xl,xr]){clickable(block(.026,.040,.040,body,x,-.002,0,'Уголок лифта',.012));clickable(block(.015,.046,.028,body,x,-.028,0,'Уголок лифта',.005))}
  clickable(block(.034,.044,.044,body,mid,-.002,0,'Узел тяги',.012));for(const z of [-.013,.013])clickable(rod(.005,[mid,.018,z],[mid,.031,z],body,'Барашек узла',12))
 })
 const pull=inside('Тяга лифта',()=>{
  clickable(block(.018,.045,.018,body,0,-.040,0,'Узел тяги',.006));clickable(rod(.0065,[0,-.05,0],[0,-1.05,0],chrome,'Тяга лифта',18))
  const line=[[.0001,-1.100],[.020,-1.100],[.030,-1.096],[.0305,-1.090],[.022,-1.080],[.013,-1.066],[.0095,-1.046],[.008,-1.040],[.0001,-1.040]]
  clickable(mesh(new T.LatheGeometry(line.map(q=>new T.Vector2(...q)),32),body,0,0,0,'Ручка тяги'))
 })
 // --- clothes on hangers, their fronts to the left ---
 const things=[]
 const hang=(name,title,x,turn,finishes=name)=>inside(title,()=>{
  const o=inside(title,()=>{if(name)kit.thing(mesh,name,'Одежда коридора',finishes);kit.thing(mesh,'hanger','Плечики')});o.rotation.y=-pi/2+turn
 })
 // upper: [what, x, turn, its length from the rail]
 for(const [name,x,turn,long] of [['coat',a+.115,.07,1.10],['puffer',a+.262,-.03,1.00],['trench',a+.440,.07,1.09],['peacoat',a+.655,-.06,.90],['blazer',a+.797,.02,.84],['leather',a+.934,-.06,.74]]){
  const o=hang(name,name?'Вещь наверху':'Пустые плечики',x,turn);o.traverse(q=>clickable(q));o.position.set(x,0,0);things.push({o,long})
 }
 for(const [name,x,turn,finishes] of [['field',a+.135,-.04],['down',a+.30,.05],['leather',a+.47,-.03],['blazer',a+.62,.07,'linen']])hang(name,name?'Вещь внизу':'Пустые плечики',x,turn,finishes).position.set(x,lift.low,pz)
 // A scarf thrown over the rail, a bag on its hook at the end, shoe boxes between the pairs.
 const scarf=inside('Шарф',()=>kit.thing(mesh,'scarf','Шарф'));scarf.position.set(a+.755,lift.low,pz);scarf.rotation.y=-pi/2
 inside('Сумка',()=>kit.thing(mesh,'bag','Сумка')).position.set(a+.915,lift.low,pz)
 for(const [y0,y1,x0,x1,c,turn] of [[.041,.161,a+.385,a+.680,1,0],[.1625,.2705,a+.400,a+.672,3,1]]){
  const z=z0+.085+turn*.012
  box(x0,x1,y0,y1-.028,z,z+.175,cloth[c],'Коробка обуви',.004);box(x0-.004,x1+.004,y1-.028,y1,z-.004,z+.179,cloth[c],'Крышка обувной коробки',.004)
  box((x0+x1)/2-.036,(x0+x1)/2+.036,y0+.028,y0+.062,z-.0025,z+.002,metal,'Ярлык обувной коробки',.001)
 }
 // --- two pairs on the tray, toes to the back ---
 const flat=new T.Matrix4().set(0,0,-1,0, -1,0,0,0, 0,1,0,0, 0,0,0,1)
 for(const [name,x] of [['white',a+.25],['derby',b-.27]])for(const side of [-1,1])inside('Обувь в шкафу',()=>{
  for(const o of kit.thing(mesh,name,'Обувь в шкафу',name,g=>(side<0?mirrored(g):g.clone()).applyMatrix4(flat))){o.position.set(x+side*.062,.0425,z0+.17+side*.004);o.rotation.y=side*.04}
 })
 // --- the motion ---
 // How high the shoulders and the hooks of the lower row stand at this depth.
 const below=z=>{const d=abs(z-pz);return d<.035?1.15:d<.29?1.085-.07*(d/.29)**2:-1}
 // How far a thing swings forward about the rail so that its hem passes over the lower row.
 const clear=(y,z,long)=>{
  for(let k=0;k<.5;k+=.008){
   const c=cos(k),s=sin(k);let free=true
   for(const [w,h] of [[.28,long],[.14,long],[0,long],[-.14,long],[-.28,long],[.28,long*.75],[.28,long*.5]]){if(z-h*s+w*c>=below(z-h*s+w*c)&&y-h*c-w*s<below(z-h*s+w*c)+.012){free=false;break}}
   if(free)return k
  }
  return .5
 }
 // t: how far the movement has come, 0 up, 1 down.
 function pose(t){
  const e=t*t*(3-2*t),angle=e*pi/2,y=py+lift.arm*cos(angle),z=pz-lift.arm*sin(angle),going=sin(pi*t),time=t*lift.seconds
  arms.rotation.x=-angle;rail.position.set(0,y,z);pull.position.set(mid,y,z);pull.rotation.x=.045*going*sin(9.4*time)
  things.forEach(({o,long},i)=>{o.position.y=y;o.position.z=z;o.rotation.x=clear(y,z,long)+.028*going*(1+sin(8.6*time+i*.9))})
  changed?.(t)
 }
 mechanism('hall-bedroom-lift',eased=>pose(.5-sin(Math.asin(1-2*eased)/3)),lift.seconds)
 pose(0)
}
