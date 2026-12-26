// What stands in the bedroom: src/rooms/bedroom/bedroom.js builds the walls and calls furnish() when somebody comes to the hallway.
// Sizes in metres, coordinates of the bathroom. x 2.419 — the wall behind the bed, z 7.716 — the window. docs/rooms/bedroom.md tells where they come from.
import * as T from 'three'
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import {Reflector} from 'three/examples/jsm/objects/Reflector.js'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import {MeshoptDecoder} from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import {load,unzip} from '../../retry.js'
import {level} from '../hallway/light.js'
import {closetOpen,inBedroom,lines} from './light.js'
const pi=Math.PI,V=T.Vector3,west=2.419,top=2.6
// Two leaves of glass on two tracks, the bed, the panel between two cabinets.
const wall=.219,meet=1.319,farGlass=3.567,nearGlass=3.602,panel=[4.22,6.02],panelLow=.95,cabinets=[[3.612,4.20],[6.04,6.70]],cabinetLow=1.15

export async function furnish({kit,files,changed,card}){
 // What lies on another surface closer than a millimetre is drawn in front of it.
 const ahead=(m,k)=>Object.assign(m,{polygonOffset:true,polygonOffsetFactor:-k,polygonOffsetUnits:-k})
 const {root,mesh,box,as,inside,hinge,grain,mechanism,leaves,actions,toggle,guard,materials}=kit
 const material=(name,color,roughness,metalness=0,more={},extra)=>inBedroom(Object.assign(new T.MeshStandardMaterial({color,roughness,metalness,...more}),{name}),extra)
 const phone=matchMedia('(max-width:900px)').matches,model=async url=>meshes(await load(url).then(unzip)),[bed,clothes,laptop,stool,panels3]=await Promise.all([files.bed,files.clothes,files.laptop,files.stool,files['head-panels']].map(model))

 // The visitor walks while the room is furnished: one part per frame, unseen until everything is ready.
 const unseen=[];let mark=root.children.length
 const pause=()=>{for(const o of root.children.slice(mark))if(o.visible){o.visible=false;unseen.push(o)}mark=root.children.length;return new Promise(done=>setTimeout(done,4))}
 // A chosen finish comes at once, but not before the room itself is shown.
 let shown=false;const put=o=>{if(!shown&&o.visible){o.visible=false;unseen.push(o)}root.add(o)}
 await pause()
 // --- finishes ---
 const enamel=material('Эмаль спальни',0xa39685,.5),sand=material('Лак песочный',0x9a8878,.5),black=material('Чёрный металл спальни',0x0e0e0f,.42,.2),seam=material('Тень',0x050505,.95),shy=k=>({key:'shy',uniforms:{shyness:{value:k}},head:'uniform float shyness;\n',fragment:[['/*FACE*/','bedAir=shyness;']]}),desk=material('Чёрная столешница',0x111112,.80,0,{},shy(.30)),shadowed=ahead(material('Чёрный профиль портала',0x060606,.35,1),1),grey=material('Выключатель у кровати',0x776f65,.45,.1)
 const mirrorDark=material('Тёмное стекло портала',0x414549,.045,1),carcass=material('Корпус шкафа спальни',0x474340,.6),drawer=material('Ящики',0x827a71,.5),steel=material('Штанга спальни',0x9a958c,.3,.9),wooden=material('Плечики',0x8a5a32,.5),boxes=material('Короб для вещей',0x34342f,.85)
 const inset=[[0x0e0e0f,.42],[0x776f65,.45],[0x050505,.95]].map(([c,r],i)=>ahead(material('Розетка '+i,c,r,.1),i+1)),label=ahead(material('Этикетка',0xd8cfbd,.9),1),crease=ahead(material('Сгиб обложки',0x120f0d,.95),1),sheets=material('Страницы',0xd8cfbd,.9),clothRed=material('Обложка тёмная',0x4d4038,.86),clothSand=material('Обложка светлая',0xa08f7a,.86),paper=material('Книга',0xc9c0b2,.8),clay=material('Керамика',0xb7a48e,.7),stone=material('Основание лампы',0x8b7256,.6),leaf=material('Листья',0x3d5a2b,.6,0,{side:T.DoubleSide}),twig=material('Ветка',0x4a3524,.8),bloom=material('Цветы',0xc9a24d,.7),screen=material('Экран',0x0a0a0b,.10),pot=material('Кашпо',0x77756f,.8)
 const walnut=inBedroom(Object.assign(new T.MeshStandardMaterial({map:materials.oak.map,bumpMap:materials.oak.map,bumpScale:.0012,roughness:.6,vertexColors:true,color:0x4a4c4f}),{name:'Орех за стеклом'}))
 const slatWood=inBedroom(Object.assign(new T.MeshStandardMaterial({map:materials.oak.map,bumpMap:materials.oak.map,bumpScale:.0012,roughness:.6,vertexColors:true,color:materials.oak.color}),{name:'Орех реек спальни'})),stoneSplit=material('Рифлёный камень',0x7b7269,.88,0,{vertexColors:true},{key:'split',head:suede.head,fragment:[['#include <normal_fragment_maps>',`{float up=clamp((hallPos.x+.985)/.010,0.,1.);vec3 q=hallPos*vec3(1.,.8,1.),wn=(vec4(normal,0.)*viewMatrix).xyz;float a=knot(q*110.),b=knot(q*150.+40.),c=knot(q*420.),d=knot(q*420.+17.);wn+=vec3(0.,(a-.5)*.22+(c-.5)*.08,(b-.5)*.25+(d-.5)*.10)*up;diffuseColor.rgb*=1.-.14*up*smoothstep(.62,.30,a)*smoothstep(.65,.35,c);normal=normalize((viewMatrix*vec4(wn,0.)).xyz);}`]]})
 const weave=linen(),creases=await kit.texture(files.linen);creases.wrapS=creases.wrapT=T.RepeatWrapping;creases.anisotropy=8
 const fabric=(name,color,scale=1,wrinkle=1,rib=0)=>material(name,color,.95,0,{vertexColors:true},{key:'cloth',uniforms:{weave:{value:weave},creases:{value:creases},weaveScale:{value:scale},wrinkle:{value:wrinkle},rib:{value:rib}},...cloth})
 const sheet=fabric('Бельё песочное',0xb8a596,1,.42),throwOver=fabric('Плед',0x50463f,.42,.18,1)
 const nubuck=(name,color)=>material(name,color,.93,0,{vertexColors:true},suede),padded=nubuck('Нубук изголовья',0x84715f),seatCloth=nubuck('Нубук стула',0x4a3d32),welt=nubuck('Кант стула',0x362c24),bronze=material('Тёмная бронза',0x3a2c22,.34,.85,{vertexColors:true})
 const tape=materials.tape,globe=material('Матовое стекло лампы',0x8f8a82,.42,0,{},{key:'globe',fragment:[['#include <emissivemap_fragment>',`#include <emissivemap_fragment>
{float to=max(dot(normal,normalize(vViewPosition)),0.),up=(vec4(normal,0.)*viewMatrix).y;
 // Frosted glass: brightest where one looks straight through it, darker to the rim and at the foot.
 totalEmissiveRadiance+=hallLevel*vec3(1.,.84,.62)*mix(.05,.40,pow(to,1.5))*(.80+.20*up);}`]]})
 const padded0=material('Основа изголовья',0x5e5348,.95)
 const lit=(o,material,day,night)=>{o.onBeforeRender=()=>material.color.setRGB(...day.map((v,i)=>night[i]+(v-night[i])*level.value));return o}
 const soft=box,round=(geometry,m,x,y,z,name)=>mesh(geometry,m,x,y,z,name)

 await pause()
 // --- the bed: a platform on a hidden support, cloth from the simulation ---
 as('bed',()=>{
  soft(.30,2.4175,.140,.250,4.159,6.079,sand,'Платформа кровати',.004)
  box(.72,2.40,0,.139,4.56,5.68,carcass,'Опора кровати')
  // The channel of the strip, seen only by somebody lying on the floor.
  for(const [x0,x1,z0,z1] of [[.355,2.40,4.214,4.224],[.355,2.40,6.014,6.024],[.355,.365,4.224,6.014]])box(x0,x1,.1375,.1395,z0,z1,tape,'Лента под кроватью')
  for(const {name,geometry} of bed)round(geometry,name==='plaid'?throwOver:sheet,0,0,0,{cover:'Покрывало',left:'Подушка',right:'Подушка',plaid:'Плед'}[name])
  // Behind the soft face of the head: its body, and the channel of the strip that lights the panel from below.
  box(2.3622,2.4175,.2525,.930,4.2255,6.0145,padded0,'Основа изголовья');box(2.3625,2.3665,.930,.9465,4.2275,6.0125,black,'Канал ленты изголовья');box(2.374,2.384,.9302,.9322,4.236,6.004,tape,'Лента изголовья')
 })

 await pause()
 // --- the head of the bed: three large cushions between narrow ones, or upright channels ---
 const heads={},headOf=(id,parts)=>as('bed-head',()=>parts.map(({geometry})=>{
  // Seams are deep: little light gets to the bottom.
  const depth=geometry.attributes.color;for(let i=0;i<depth.array.length;i++)depth.array[i]**=2.1;const o=round(geometry,padded,0,0,0,'Мягкое изголовье');o.removeFromParent();return o}))
 heads.panels=headOf('panels',panels3)
 let shownHead,headRequest=0
 async function chooseHead(id){
  const request=++headRequest;heads[id]??=model(files['head-'+id]).then(parts=>headOf(id,parts)).catch(error=>{delete heads[id];throw error});const now=await heads[id];if(request!==headRequest)return
  for(const o of await (heads[shownHead]??[]))o.removeFromParent();shownHead=id;for(const o of now)put(o);changed()
 }

 await pause()
 // --- the panel over the bed: two finishes, one at a time ---
 const [z0,z1]=panel,frames={}
 const back=as('bed-panel',()=>box(2.4055,west-.0005,panelLow-.05,top-.004,z0+.012,z1-.012,seam,'Подложка панно'))
 as('bed-panel',()=>{for(const z of [4.2035,6.0225])box(2.396,2.399,panelLow+.004,top-.006,z,z+.014,tape,'Лента у панно')})
 // Decoded beside the main thread, so a picture of 4096 points does not hold a frame.
 const picture=async(url,color)=>{const map=new T.Texture(await createImageBitmap(await load(url,'blob'),{imageOrientation:'flipY',premultiplyAlpha:'none',colorSpaceConversion:'none'}));map.flipY=false;map.needsUpdate=true;if(color)map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;return map}
 const panels={
  async laurent(){
   const map=await picture(files.laurent,true),m=material('Dekton Laurent',0xf0ece6,.48,0,{map},flat),o=as('bed-panel',()=>round(planar(new T.BoxGeometry(.012,top-.004-panelLow,z1-z0)),m,2.3995,(top-.004+panelLow)/2,(z0+z1)/2,'Dekton Laurent'))
   return [o]
  },
  sun:()=>relief('sun',{color:0xffffff,roughness:.56,metalness:.30,tall:.0349,name:'Рельеф «Солнце»',base:2.3985}),
 }
 async function relief(id,{tall,name,base,...look}){
  const [normals,light,heights]=await Promise.all([picture(files[id+(phone?'NormalSmall':'Normal')]),picture(files[id+'Light']),load(files[id+'Height'],'blob').then(b=>createImageBitmap(b,{colorSpaceConversion:'none',premultiplyAlpha:'none'}))])
  const m=material(name,look.color,look.roughness,look.metalness,{},{uniforms:{reliefMap:{value:normals},glowMap:{value:light}},key:'relief',...embossed})
  const o=as('bed-panel',()=>round(raised(heights,tall),m,base,(top-.004+panelLow)/2,(z0+z1)/2,name));return [o]
 }
 let shownPanel,panelRequest=0
 async function choosePanel(id){
  const request=++panelRequest;frames[id]??=panels[id]().catch(error=>{delete frames[id];throw error})
  const now=await frames[id];if(request!==panelRequest){if(id!==shownPanel)for(const o of now)o.removeFromParent();return}
  for(const other in frames)if(other!==id)Promise.resolve(frames[other]).then(list=>{if(other!==shownPanel)for(const o of list)o.removeFromParent()},()=>{})
  shownPanel=id;for(const o of now)put(o);changed()
 }

 await pause()
 // --- cabinets, shelves under them and what stands there ---
 cabinets.forEach(([a,b],i)=>{
  const id='bed-cabinet-'+(i+1),x=2.069,hingeAt=i?b:a
  as(id,()=>{
   for(const [p,q] of [[a,a+.018],[b-.018,b]])box(x+.022,west-.0005,cabinetLow,top-.0015,p,q,enamel,'Боковина навесного шкафа')
   box(x+.022,west-.0005,cabinetLow+.0003,cabinetLow+.018,a+.018,b-.018,enamel,'Дно навесного шкафа');box(x+.022,west-.0005,top-.022,top-.0018,a+.018,b-.018,carcass)
   const goods=inside('Внутри навесного шкафа',()=>{for(const y of [1.62,2.10])box(x+.05,west-.02,y,y+.018,a+.0185,b-.0185,sand,'Полка');box(west-.02,west-.001,cabinetLow+.0185,top-.0225,a+.0185,b-.0185,sand)
    for(const [y,n,s] of [[1.6385,5,3],[2.1185,3,8],[1.1685,4,5]])for(let k=0;k<n;k++){const tall=.19+.05*chance(k+s),w=.022+.014*chance(k*3+s);box(x+.13,x+.13+.15,y,y+tall,a+.05+k*.041,a+.05+k*.041+w,[paper,clay,boxes,drawer][(k+s)%4],'Книга',.002)}})
   goods.visible=false
   const door=hinge(x+.0215,hingeAt,()=>{box(x,x+.0205,cabinetLow-.0005,top-.003,a+.0008,b-.0008,enamel,'Фасад навесного шкафа',.0015)})
   mechanism(id,t=>{door.rotation.y=(i?1:-1)*1.55*t;goods.visible=t>0},1.1);actions[id]=()=>toggle(id)
  })
  as('bed-shelves',()=>{
   const [p,q]=i?[6.024,6.76]:[3.612,4.216]
   box(2.089,west-.0005,.44,.50,p,q,sand,'Полка у кровати',.003);box(2.404,west-.0005,.5005,cabinetLow-.0005,p+.0005,(i?b:q)-.0005,sand,'Стенка ниши')
   box(2.340,2.350,cabinetLow-.0035,cabinetLow-.0008,a+.03,b-.03,tape,'Лента ниши')
  })
  as('bed-switches',()=>{const z=i?6.17:4.085
   box(2.396,2.4035,.56,.64,z-.080,z+.080,grey,'Блок у кровати',.0015);const near=i?-1:1,disc=r=>new T.CircleGeometry(r,40).rotateY(-pi/2);box(2.3935,2.397,.5665,.6335,z+near*.0385-.036,z+near*.0385-.0004,grey,'Клавиша',.0012);box(2.3935,2.397,.5665,.6335,z+near*.0385+.0004,z+near*.0385+.036,grey,'Клавиша',.0012)
   box(2.3937,2.397,.5665,.6335,z-near*.0385-.036,z-near*.0385+.036,grey,'Розетка',.0012);round(disc(.0196),inset[0],2.3936,.600,z-near*.0385,'Гнездо розетки');round(disc(.0178),inset[1],2.3934,.600,z-near*.0385,'Дно розетки');for(const q of [-1,1])round(disc(.0024),inset[2],2.3932,.600,z-near*.0385+q*.0095,'Отверстие')})
 })
 await pause()
 as('bed-decor',()=>{
  // The lamp and the book on the left, a vase with a branch on the right.
  round(new T.CylinderGeometry(.062,.066,.026,48),stone,2.235,.5135,3.80,'Основание лампы');round(new T.SphereGeometry(.063,64,48),globe,2.235,.588,3.80,'Лампа-шар')
  // A hardcover: two boards, a rounded back, sheets a little smaller between them.
  const book=(x,y,z,w,h,d,cover,turn)=>{const o=inside('Книга',()=>{for(const at of [0,h-.0025])box(-w/2,w/2,at,at+.0025,-d/2,d/2,cover,'Обложка',.0009);const back=new T.CylinderGeometry(h/2,h/2,d,24,1,true,0,pi).rotateX(pi/2).scale(.45,1,1);mesh(back.rotateZ(pi),cover,-w/2+.0005,h/2,0,'Корешок');box(-w/2+.002,w/2-.004,.0025,h-.0025,-d/2+.004,d/2-.004,sheets,'Страницы');const flat=(a,b,c,m,name)=>mesh(new T.PlaneGeometry(b-a,c).rotateX(-pi/2),m,(a+b)/2,h+.0002,0,name);flat(-w/2+.010,-w/2+.0125,d-.004,crease,'Сгиб обложки');flat(.004,w/2-.018,.024,label,'Этикетка')});o.position.set(x,y,z);o.rotation.y=turn}
  book(2.228,.5005,4.03,.145,.023,.200,clothRed,.05);book(2.232,.5240,4.022,.128,.017,.176,clothSand,-.09)
  const outline=[[0,0],[.030,0],[.052,.012],[.070,.042],[.072,.066],[.056,.098],[.030,.112],[.026,.120],[.030,.126],[.025,.126],[.021,.119],[.021,.10],[0,.10]].map(q=>new T.Vector2(...q))
  round(new T.LatheGeometry(new T.SplineCurve(outline).getPoints(60),56),clay,2.225,.5002,6.36,'Ваза')
  const stems=[],buds=[],from=new V(2.225,.60,6.36);let n=0
  const grow=(a,way,long,thick,depth)=>{const b=a.clone().addScaledVector(way,long*.5).add(new V((chance(n)-.5)*.02,.004,(chance(n+1)-.5)*.02)),c=a.clone().addScaledVector(way,long).add(new V(0,-.012*depth,0)),path=new T.QuadraticBezierCurve3(a,b,c);n+=3
   stems.push(new T.TubeGeometry(path,8,thick,5))
   if(depth)for(let k=0;k<3;k++){const t=.35+.3*k,d=way.clone().add(new V((chance(n)-.5)*.9,.25*chance(n+1),(chance(n+2)-.5)*1.3)).normalize();n+=3;grow(path.getPoint(Math.min(t,1)),d,long*.50,thick*.62,depth-1)}
   for(let t=depth?.75:.25;t<=1;t+=.25){const p=path.getPoint(t);buds.push(new T.IcosahedronGeometry(.0042+.0035*chance(n++),1).scale(1,.8,1).translate(p.x,p.y,p.z))}}
  for(const [dx,dy,dz,long] of [[-.10,1,-.55,.30],[-.2,1,.25,.27],[.05,.9,.75,.25]])grow(from,new V(dx,dy,dz).normalize(),long,.0022,2)
  round(mergeGeometries(stems),twig,0,0,0,'Ветка');round(mergeGeometries(buds),bloom,0,0,0,'Цветы')
 })

 await pause()
 // --- the wardrobe ---
 const x0=wall+.018,x1=meet-.0195,inner=2.93
 const goodsFrom=root.children.length
 as('bed-wardrobe-inside',()=>{
  box(x0,x1,.0012,top-.0012,inner,inner+.012,carcass,'Задняя стенка');box(wall+.0005,x0,.001,top-.001,inner,3.535,carcass,'Боковина');box(x1,x1+.001,.001,top-.001,inner,3.5085,carcass,'Боковина')
  const shelf=(a,b,y,z=3.49)=>box(a,b,y-.009,y+.009,inner+.0125,z,carcass,'Полка'),low=x0+.0005,high=x1-.0005,cut=.965
  for(const y of [.075,.36,.80,1.06,2.22])shelf(low,high,y);box(cut-.009,cut+.009,.0845,.3505,inner+.0125,3.488,carcass,'Перегородка');box(cut-.009,cut+.009,.3695,.7905,inner+.0125,3.488,carcass,'Перегородка');box(low,high,.0015,.0655,inner+.02,3.46,carcass,'Цоколь')
  for(const y of [.372,.582])box(low+.003,cut-.012,y,y+.205,3.462,3.482,drawer,'Ящик',.0015)
  box(cut+.012,high-.003,.582,.787,3.462,3.482,drawer,'Ящик',.0015)
  // Boxes and folded clothes.
  const bin=(a,b,y,h)=>{box(a,b,y,y+h,3.12,3.44,boxes,'Короб',.006);box((a+b)/2-.030,(a+b)/2+.030,y+h*.70,y+h*.70+.014,3.4395,3.4425,steel,'Ручка короба',.0012)}
  bin(cut+.03,high-.03,.3695,.17);bin(cut+.03,high-.03,.0845,.20);bin(.93,1.26,2.2295,.21)
  const pile=(x,y,w,list)=>{for(const [m,h] of list){round(folded(w*(.95+.05*chance(y*91)),h,.27),m,x+(chance(y*77)-.5)*.012,y,3.30,'Стопка').rotation.y=(chance(y*53)-.5)*.05;y+=h-.001}}
  const linenTone=fabric('Свитер',0xc9baa4,.7,.4),sage=fabric('Футболки',0x8f8c82,1,.35),denim=fabric('Джинсы',0x2b3b52,.8,.35)
  pile(.62,2.2295,.34,[[sage,.045],[sage,.042],[linenTone,.060],[linenTone,.055]]);pile(.56,1.0695,.36,[[linenTone,.052]]);pile(.60,.0845,.40,[[denim,.050],[denim,.048],[denim,.046]]);pile(1.10,1.0695,.26,[[sage,.045]])
  // The rail with clothes, turned a little to the front as hangers do.
  round(new T.CylinderGeometry(.0125,.0125,x1-x0-.002,20).rotateZ(pi/2),steel,(x0+x1)/2,2.135,3.215,'Штанга')
  const wear=[['jacket',0xcbb99f,.42],['shirt',0xe6e2da,.495],['shirt',0x9aa3aa,.565],['jacket',0x222a3a,.64],['dress',0x6d5a4c,.72],['jacket',0x1b1a1a,.80],['shirt',0xb9a58c,.88],['dress',0x2d2c2b,.955],['shirt',0xd9d2c6,1.03],['jacket',0x5a4f44,1.11]]
  const shapes=Object.fromEntries(clothes.map(({name,geometry})=>[name,geometry])),hooks=[],bars=[]
  wear.forEach(([kind,color,x],i)=>{
   const turn=pi/2-.34+.14*(chance(i+4)-.5),o=round(shapes[kind],fabric('Одежда '+(i+1),color,.8,.3),x,2.135-.012,3.215,'Одежда');o.rotation.y=turn;o.scale.set(kind==='dress'?1:.79,kind==='dress'?.72:1,1)
   const place=g=>g.rotateY(turn).translate(x,2.135,3.215);hooks.push(place(new T.TorusGeometry(.0165,.0017,6,18,4.1).rotateZ(-.5)),place(new T.CylinderGeometry(.0017,.0017,.085,6).translate(0,-.058,0)));bars.push(place(new T.CapsuleGeometry(.0085,.09,4,8).rotateZ(pi/2).translate(0,-.112,0)))
  })
  round(mergeGeometries(hooks),steel,0,0,0,'Крючки');round(mergeGeometries(bars),wooden,0,0,0,'Плечики')
  for(const x of [x0+.0015,x1-.0055])box(x,x+.004,.03,top-.03,3.496,3.506,tape,'Лента шкафа')
  // Behind the second leaf stands the back of the hallway wardrobe, dressed in walnut.
  const sheet=round(grain(new T.BoxGeometry(west-meet-.002,top-.002,.006).toNonIndexed(),'y',.61,.13),walnut,(west+meet)/2,top/2,3.5285,'Ореховая панель')
 })
 // Nothing of it is drawn behind closed glass: there the glass shows its own soft picture.
 const wear=root.children.slice(goodsFrom),blurred=await kit.texture(files['wardrobe-soft'])
 await pause()
 const glass=as('bed-wardrobe',()=>{
  box(wall-.018,wall,.0005,top-.0005,3.0135,nearGlass+.001,shadowed,'Боковая стенка шкафа')
  box(wall,west-.0005,.0004,.012,3.545,nearGlass+.0045,black,'Нижняя направляющая');box(wall,west-.0005,top-.022,top-.0004,3.545,nearGlass+.0045,black,'Верхняя направляющая')
  const w=.014,rim=(a,b,z)=>[[a,a+w,.0125,top-.0225],[b-w,b,.0125,top-.0225],[a+w,b-w,.0125,.0265],[a+w,b-w,top-.0365,top-.0225]].map(([p,q,r,s])=>new T.BoxGeometry(q-p,s-r,.020).translate((p+q)/2,(r+s)/2,z-.0095))
  round(mergeGeometries(rim(meet-.012,west-.001,nearGlass)),black,0,0,0,'Рама второго полотна')
  const moving=round(mergeGeometries(rim(wall+.001,meet+.012,farGlass)),black,0,0,0,'Рама полотна у двери'),o=smoked(west-wall);kit.parts.set(o,'bed-wardrobe');moving.userData.open='bed-wardrobe'
  mechanism('bed-wardrobe',t=>{moving.position.x=(meet-wall-.014)*t;o.slide(moving.position.x);closetOpen.value=t*t*(3-2*t);for(const q of wear)q.visible=t>0&&!unseen.includes(q)},1.5)
  return o
 })
 // A press shows the finishes; the wardrobe slides open too.
 actions['bed-wardrobe']=actions['bed-wardrobe-inside']=()=>{toggle('bed-wardrobe');card('bed-wardrobe')}
 for(const id of ['bed-panel','bed-portal','bed-head','bed-niche','bed-laptop','bed-stools'])actions[id]=()=>card(id)
 // Tinted glass, frosted inside: a sharp reflection of the live room lies over a soft picture of the clothes. The picture is counted beforehand, scripts/bedroom.mjs,
 // the further a thing stands from the glass, the softer it is. The second leaf is blind: behind it stands the hallway wardrobe.
 function smoked(){
  const geometry=new T.BufferGeometry(),spots=new Float32Array(24),w=.0145,leaf=(k,a,b,z)=>[[a,.027],[b,.027],[b,top-.037],[a,top-.037]].forEach(([x,y],i)=>spots.set([x,y,z],(k*4+i)*3))
  leaf(0,wall+w,meet+.012-w,farGlass-nearGlass);leaf(1,meet-.012+w,west-.001-w,0)
  geometry.setAttribute('position',new T.BufferAttribute(spots,3));geometry.setAttribute('normal',new T.BufferAttribute(Float32Array.from({length:24},(_,i)=>i%3===2?1:0),3));geometry.setAttribute('uv',new T.BufferAttribute(new Float32Array(16),2));geometry.setIndex([0,1,2,0,2,3,4,5,6,4,6,7])
  const o=new Reflector(geometry,{textureWidth:phone?640:1280,textureHeight:phone?640:1280,clipBias:.001,multisample:phone?0:4,shader:{name:'Дымчатое стекло',
   uniforms:{color:{value:null},tDiffuse:{value:null},textureMatrix:{value:null},plainTone:{value:0},ribbed:{value:0},soft:{value:blurred},day:level,open:closetOpen},
   vertexShader:'varying vec3 place;void main(){place=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
   fragmentShader:`uniform sampler2D tDiffuse,soft;uniform float plainTone,ribbed,day,open;uniform mat4 textureMatrix;varying vec3 place;
#include <common>
void main(){
 vec3 v=normalize(cameraPosition-place);float c=abs(v.z),s=(fract(place.x/.0125)-.5)*2.,wide=fwidth(place.x/.0125),rib=ribbed*clamp(1.2-wide*1.6,0.,1.);
 // The coat on the glass keeps the reflection at 4 % straight on, a mirror along the wall.
 float f=.040+.960*pow(1.-c,4.5);
 // The leaf by the door stands 35 mm behind the plane the reflection is drawn for: it takes what the same look meets in that plane.
 vec3 hit=mix(cameraPosition,place,(cameraPosition.z-${nearGlass.toFixed(4)})/(cameraPosition.z-place.z));vec4 seen=textureMatrix*vec4(hit-vec3(0.,0.,${nearGlass.toFixed(4)}),1.);vec2 at=seen.xy/seen.w;
 vec3 mirror;
 if(ribbed>.5){float bend=s*.045/(1.+wide*2.);mirror=vec3(0.);for(int i=-2;i<=2;i++)mirror+=texture2D(tDiffuse,clamp(at+vec2(bend+float(i)*.006,0.),.002,.998)).rgb*.2;}
 else mirror=texture2D(tDiffuse,at).rgb;
 // The view outside is brighter than paper white here; in the glass it stays under the window itself.
 float top=max(mirror.r,max(mirror.g,mirror.b));mirror*=(min(top,.26)+max(top-.26,0.)*.22)/max(top,.001);
 if(plainTone>.5){gl_FragColor=vec4(.030,.027,.024,1.);return;}
 // The things hang 230 mm behind: they slide against the glass as one walks by.
 vec2 deep=place.xy-v.xy/max(c,.25)*.16;deep.x+=s*.016*ribbed;
 float u=(deep.x-${wall.toFixed(3)})/${(meet-wall).toFixed(3)};u=abs(mod(u+1.,2.)-1.);
 vec3 dim=texture2D(soft,vec2(u*.5*.98+.005,clamp(deep.y/2.6,.004,.996))).rgb,late=texture2D(soft,vec2(.505+u*.49*.98,clamp(deep.y/2.6,.004,.996))).rgb;
 vec3 behind=mix(late*late*vec3(1.12,.94,.76)*.00026,dim*dim*.022,day)*(1.+mix(26.,1.2,day)*open);
 // Only the half by the door is a wardrobe. The other half is blind: the same glass, nothing behind it.
 behind*=(1.+rib*(.30*s*s-.12))*step(place.x,${meet.toFixed(4)});
 gl_FragColor=vec4(mirror*f*vec3(1.,.99,.97)+(behind+vec3(.0024,.0021,.0018)*mix(.10,1.,day))*(1.-f),1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`}})
  const m=o.material
  o.position.set(0,0,nearGlass);o.name='Дымчатое стекло';root.add(o)
  guard(o)
  o.slide=x=>{leaf(0,wall+w+x,meet+.012-w+x,farGlass-nearGlass);geometry.attributes.position.needsUpdate=true;geometry.computeBoundingSphere()}
  o.slide(0);o.kind=ribbed=>{m.uniforms.ribbed.value=Number(ribbed);changed()}
  return o
 }

 await pause()
 // --- the portal of the door, light or dark ---
 const portals={},doorTop=kit.doorTop
 as('bed-portal',()=>{
  const e=-.823,w=wall-.018,[a,b]=kit.door,low=2.300,face=3.602,d=.006
  for(const [id,m] of [['light',kit.own.paint],['dark',mirrorDark]])portals[id]=inside('Портал '+id,()=>{
   const k=id==='dark'?d:.0015
   // The box with the grille over the door.
   box(e+k,w-k,low,top-.0005,face-k,face,m,'Короб над дверью');box(e+k,w-k,low,low+k,3.0125+k,face-k,m,'Короб над дверью')
   if(id==='dark'){box(e+.0002,e+k,.0005,top-.0005,3.0125,face,m,'Стенка портала')
    // The side of the wardrobe: sheets of glass between black profiles with an open joint.
    for(const [p,q] of [[.012,low-.004],[low+.001,top-.003]])box(w-k,w-.0002,p,q,3.0325,face-.012,m,'Стенка портала');for(const [p,q] of [[3.0195,3.0305],[face-.010,face]])box(w-k,w-.0002,.0005,top-.0005,p,q,black,'Стойка боковины шкафа')
   }else box(w-.004,w-.0002,.0005,top-.0005,3.0125+k,face-.010,m,'Стенка портала')
   for(const [p,q,r,s] of [[e+k,a-.002,.0005,low],[b+.002,w-k,.0005,low],[a-.002,b+.002,doorTop+.0005,low]])box(p,q,r,s,3.0125,3.0125+k,m,'Стена у двери')
   for(const y of [2.455,2.480,2.505])box(e+.17,w-.10,y,y+.013,face-.0003,face+.0012,seam,'Решётка')
   for(const y of [2.455,2.480,2.505])box(e+.17,w-.10,y-.0016,y,face-.0004,face+.0035,m,'Решётка')
  })
 })
 as('hall-bedroom-door',()=>{
  // The inner side of the leaf is dark glass, it turns with the leaf.
  const leafMesh=[...kit.parts.keys()].find(o=>o.name==='Дверь спальни');if(!leafMesh)return
  const {boundingBox:q}=(leafMesh.geometry.computeBoundingBox(),leafMesh.geometry),o=round(new T.BoxGeometry(q.max.x-q.min.x-.004,q.max.y-q.min.y-.004,.003),mirrorDark,0,0,0,'Дверь спальни • тёмное стекло')
  // The frame and the rims of the leaf stand in the light of the hallway: over them lies a thin black profile that shines from no side.
  // The leaf hangs on its hinge, so its depth is taken in the room and not from the hinge.
  leafMesh.updateWorldMatrix(true,false)
  const [a,b]=kit.door,e=.0084,t=.0004,z=leafMesh.getWorldPosition(new V()).z+q.max.z+.0040,f=3.0205,h=kit.doorTop
  for(const [x0,x1,y0,y1] of [[a-.0022,a+e,.0005,h+.0022],[b-e,b+.0022,.0005,h+.0022],[a+e,b-e,h-e,h+.0022]])box(x0,x1,y0,y1,f+.0001,f+.0012,shadowed,'Профиль портала у двери')
  box(a+e-t,a+e,.0005,h-e,z,f,shadowed,'Профиль портала у двери');box(b-e,b-e+t,.0005,h-e,z,f,shadowed,'Профиль портала у двери');box(a+e,b-e,h-e,h-e+t,z,f,shadowed,'Профиль портала у двери')
  const lx=(q.max.x-q.min.x)/2,ly=(q.max.y-q.min.y)/2,rim=(x0,x1,y0,y1)=>new T.PlaneGeometry(x1-x0,y1-y0).translate((x0+x1)/2,(y0+y1)/2,0),edge=round(mergeGeometries([rim(-lx,-lx+.0021,-ly,ly),rim(lx-.0021,lx,-ly,ly),rim(-lx+.0021,lx-.0021,-ly,-ly+.0021),rim(-lx+.0021,lx-.0021,ly-.0021,ly)]),shadowed,0,0,0,'Кромка двери спальни')
  // The light of the hallway glides along the edge of a half-open leaf: the same black as the portal keeps it dark.
  const quiet=Object.assign(shadowed.clone(),{name:'Чёрный торец двери',polygonOffset:false,onBeforeCompile:shadowed.onBeforeCompile,customProgramCacheKey:shadowed.customProgramCacheKey});leafMesh.parent.traverse(o=>{if(o.name==='Дверь спальни'||o.name==='Профиль двери')o.material=quiet})
  // The face under the walnut is never seen and lies next to the plate of the handle.
  {const g=leafMesh.geometry,n=g.attributes.normal,x=[...g.index.array],keep=[];for(let i=0;i<x.length;i+=3)if(n.getZ(x[i])>-.9)keep.push(x[i],x[i+1],x[i+2]);g.setIndex(keep)}
  leafMesh.parent.add(edge);edge.position.set(leafMesh.position.x,leafMesh.position.y,leafMesh.position.z+q.max.z+.0037)
  leafMesh.parent.add(o);o.position.set(leafMesh.position.x,leafMesh.position.y,leafMesh.position.z+q.max.z+.0018)
 })
 const choosePortal=id=>{for(const k in portals)if(k===id)put(portals[k]);else portals[k].removeFromParent();changed()}

 await pause()
 // --- the desk by the window ---
 as('bed-desk',()=>{
  const a=-.9878,b=west-.001,front=7.115,end=7.664,r=.12,s=new T.Shape();s.moveTo(a,-end);s.lineTo(b,-end);s.lineTo(b,-front-r);s.absarc(b-r,-front-r,r,0,pi/2,false);s.lineTo(a,-front);s.closePath()
  round(new T.ExtrudeGeometry(s,{depth:.036,bevelThickness:.002,bevelSize:.002,bevelOffset:-.002,bevelSegments:2,curveSegments:24}).rotateX(-pi/2),desk,0,.962,0,'Чёрная столешница')
  // MacBook Pro 16 by the sizes of the maker, the keys look into the room.
  const alloy=(name,color,rough,metal=.8)=>material(name,color,rough,metal,{vertexColors:true},shy(metal>.5?.50:.34)),skin={'mac-body':alloy('Алюминий Space Black',0x25211e,.44),'mac-pad':alloy('Трекпад',0x2c2825,.38,.7),'mac-well':alloy('Дно клавиатуры',0x0c0c0d,.6,.2),'mac-keys':alloy('Клавиши',0x131315,.50,0),'mac-print':alloy('Подписи клавиш',0xffffff,.6,0),'mac-dark':alloy('Чёрные части',0x070707,.6,0),'mac-bezel':alloy('Рамка экрана',0x040404,.10,0),'mac-lens':alloy('Камера',0x10131c,.08,.4),'mac-logo':alloy('Знак',0x1b1b1d,.07,1)}
  const glassy=new T.MeshBasicMaterial({name:'Экран ноутбука',map:wallpaper()})
  ;['mac-well','mac-dark','mac-pad','mac-bezel','mac-keys','mac-lens','mac-print'].forEach((name,i)=>ahead(skin[name],i+1));ahead(skin['mac-logo'],1);ahead(glassy,6)
  const o=inside('MacBook Pro 16',()=>{for(const {name,geometry} of laptop){if(name==='mac-screen')spread(geometry);const q=mesh(geometry,skin[name]??glassy,0,0,0,name==='mac-screen'?'Экран ноутбука':'MacBook Pro 16');if(name==='mac-screen')lit(q,glassy,[1.15,1.15,1.15],[.34,.34,.34])}})
  for(const q of o.children)kit.parts.set(q,'bed-laptop')
  o.position.set(.30,1.0003,7.375);o.rotation.y=pi-.10
 })
 as('bed-stools',()=>{
  const m={'stool-soft':seatCloth,'stool-seam':welt,'stool-metal':bronze}
  for(const [x,z,turn] of [[.24,6.985,.16],[1.20,6.96,-.20]]){const o=inside('GUBI Beetle',()=>{for(const {name,geometry} of stool)mesh(geometry,m[name],0,0,0,'GUBI Beetle Counter Chair')});o.position.set(x,0,z);o.rotation.y=pi+turn}
 })

 await pause()
 // --- the television on the pier, the balcony door ---
 as('bed-tv',()=>{box(-.8215,-.800,1.12,1.45,5.20,5.60,seam,'Крепление телевизора');box(-.800,-.776,1.02,1.72,4.785,6.015,black,'Телевизор',.003);box(-.7762,-.7745,1.031,1.715,4.7895,6.0105,screen,'Экран');box(-.7762,-.7750,1.0215,1.0295,4.7895,6.0105,black,'Нижняя кромка телевизора',.0005);box(-.796,-.780,1.0165,1.0201,5.37,5.43,seam,'Датчик пульта');box(-.8215,-.800,1.10,1.40,5.62,5.80,black,'Блок телевизора',.004)})
 as('bed-balcony-door',()=>{
  const x=-.985,[a,b]=[3.576,4.415],h=2.282,f=(z0,z1,y0,y1,d=.07)=>box(x,x+d,y0,y1,z0,z1,black,'Балконная дверь спальни',.002)
  f(a,a+.045,.0005,h);f(b-.045,b,.0005,h);f(a+.045,b-.045,h-.045,h)
  const door=hinge(x+.07,b-.048,()=>{const s=.066,l=a+.048,r=b-.048;for(const [z0,z1,y0,y1] of [[l,l+s,.008,h-.048],[r-s,r,.008,h-.048],[l+s,r-s,.008,.10],[l+s,r-s,h-.048-s,h-.048]])box(x+.012,x+.078,y0,y1,z0,z1,black,'Створка балконной двери',.002)
   box(x+.040,x+.046,.10,h-.048-s,l+s,r-s,materials.pane,'Стекло балконной двери');box(x+.0785,x+.0845,1.00,1.145,l+.020,l+.048,black,'Накладка ручки',.0028);mesh(new T.CylinderGeometry(.0095,.0095,.030,28).rotateZ(pi/2),black,x+.099,1.095,l+.034,'Шток ручки');box(x+.106,x+.119,1.086,1.104,l+.0245,l+.155,black,'Ручка балконной двери',.0055);mesh(new T.CylinderGeometry(.0085,.0085,.0012,28).rotateZ(pi/2),steel,x+.0850,1.030,l+.034,'Личинка замка');for(const y of [.35,1.95])box(x+.076,x+.090,y,y+.085,r-.006,r+.012,black,'Петля балконной двери',.003)})
  mechanism('bed-balcony-door',t=>{door.rotation.y=-1.45*t},1.4);actions['bed-balcony-door']=()=>toggle('bed-balcony-door')
 })
 await pause()
 as('bed-plant',()=>{
  const at=[-1.62,.001,3.98],outline=[[0,0],[.13,0],[.17,.30],[.175,.36],[.16,.36],[.15,.32],[0,.32]].map(q=>new T.Vector2(...q));round(new T.LatheGeometry(outline,40),pot,...at,'Кашпо')
  const stems=[],leaves=[];for(let k=0;k<11;k++){const a=k*2.4,far=.10+.20*chance(k),high=.55+.55*chance(k+20),end=new V(at[0]+Math.cos(a)*far,.32+high,at[2]+Math.sin(a)*far),path=new T.QuadraticBezierCurve3(new V(at[0]+Math.cos(a)*.03,.3,at[2]+Math.sin(a)*.03),new V(at[0]+Math.cos(a)*far*.4,.32+high*.6,at[2]+Math.sin(a)*far*.4),end);stems.push(new T.TubeGeometry(path,10,.004,5))
   for(let t=.25;t<=1;t+=.055){const p=path.getPoint(t),turn=t*40+k,s=.055+.045*chance(k*9+t*50),g=new T.PlaneGeometry(s*.55,s,2,3),q=g.attributes.position;for(let i=0;i<q.count;i++){const u=q.getY(i)/s+.5;q.setX(i,q.getX(i)*Math.sin(pi*Math.min(u*.92+.05,1))*1.25);q.setZ(i,-.25*s*u*u)}g.translate(0,s/2,0).rotateX(.9+.4*chance(t*77)).rotateY(turn).translate(p.x,p.y,p.z);g.computeVertexNormals();leaves.push(g)}}
  round(mergeGeometries(stems),twig,0,0,0,'Стебли');round(mergeGeometries(leaves),leaf,0,0,0,'Листья')
 })

 await pause()
 // --- two black profiles flush with the ceiling, three matt lights in each ---
 as('bed-tracks',()=>{
  const opal=new T.MeshBasicMaterial({name:'Матовый рассеиватель'})
  for(const z of lines.z){
   const [a,b]=lines.x,h=.020
   for(const q of [-1,1])box(a,b,top-.0012,top+.030,z+q*(h-.0008)-.0008,z+q*(h-.0008)+.0008,black,'Профиль 48 В');for(const [p,q] of [[a,a+.0016],[b-.0016,b]])box(p,q,top-.0012,top+.030,z-h+.0016,z+h-.0016,black,'Профиль 48 В')
   let from=a+.0016;for(const [p,q] of lines.lights){box(from,p-.0006,top+.0010,top+.030,z-h+.0022,z+h-.0022,black,'Чёрная вставка');lit(box(p,q,top+.0052,top+.012,z-h+.0022,z+h-.0022,opal,'Матовый свет'),opal,[1.75,1.62,1.42],[.0085,.008,.0075]);from=q+.0006}
   box(from,b-.0016,top+.0010,top+.030,z-h+.0022,z+h-.0022,black,'Чёрная вставка')
  }
 })

 await pause()
 // --- the recess beside the window: walnut slats or ribbed stone, a strip under the ceiling grazes them ---
 const niches={},recess=[6.4195,7.668],face0=-.9955
 as('bed-niche',()=>{
  const [a,b]=recess;box(face0,-.989,.010,top-.0005,a+.006,b-.006,seam,'Чёрная подложка ниши')
  for(const [p,q] of [[a+.0003,a+.006],[b-.006,b]])box(face0,-.9645,.0095,top-.0005,p,q,black,'Профиль ниши')
  box(-.955,-.943,top-.0022,top-.0004,a+.008,b-.008,tape,'Лента ниши у окна')
 })
 const nicheOf={
  walnut(){
   const [a,b]=recess,count=28,pitch=(b-a-.012-.030)/(count-1),turn=new T.Matrix4().makeBasis(new V(0,0,1),new V(1,0,0),new V(0,1,0)),section=new T.Shape([[-.015,0],[.015,0],[.015,.0205],[.0135,.022],[-.0135,.022],[-.015,.0205]].map(q=>new T.Vector2(...q))),list=[]
   for(let i=0;i<count;i++)list.push(grain(new T.ExtrudeGeometry(section,{depth:top-.012,bevelEnabled:false}).applyMatrix4(turn).translate(-.989,.010,a+.006+.015+pitch*i),'y',chance(i*3)*3.1,chance(i+40)*2.3,.88+.22*chance(i+80)))
   return as('bed-niche',()=>[round(mergeGeometries(list),slatWood,0,0,0,'Ореховые рейки ниши')])
  },
  stone(){
   // Split stone: ribs 21 mm wide with broken faces, smooth grooves between them.
   const [a,b]=recess,w=b-a-.012,count=48,cell=w/count,across=phone?6:10,down=phone?200:420,g=new T.PlaneGeometry(w,top-.012,count*across,down),{position:p,color}=g.attributes,tone=new Float32Array(p.count*3),noise=(x,y)=>{const i=Math.floor(x),j=Math.floor(y),f=x-i,h=y-j,u=f*f*(3-2*f),v=h*h*(3-2*h),q=(i,j)=>chance(i*7.13+j*131.7);return (q(i,j)*(1-u)+q(i+1,j)*u)*(1-v)+(q(i,j+1)*(1-u)+q(i+1,j+1)*u)*v}
   for(let i=0;i<p.count;i++){
    const z=p.getX(i)+w/2,y=p.getY(i),k=Math.min(Math.floor(z/cell+1e-6),count-1),u=(z/cell-k)*2-1,e=Math.abs(u),flat=T.MathUtils.smoothstep(e,.70,.80),chip=noise(k*9.7,y*16)*.55+noise(k*5.1+50,y*42)*.30+noise(z*260,y*210)*.25,lean=(noise(k*3.3,y*12+7)-.5)*u*.004,h=(1-flat)*(.0135+.0030*(chip-.5)+lean-.0025*e*e)
    p.setXYZ(i,h,y,p.getX(i));const t=(.62+.38*(1-flat))*(.78+.34*chip);tone.set([t,t*.985,t*.965],i*3)
   }
   g.setAttribute('color',new T.BufferAttribute(tone,3));g.setIndex([...Array(g.index.count/3).keys()].flatMap(i=>[g.index.getX(i*3),g.index.getX(i*3+2),g.index.getX(i*3+1)]));g.computeVertexNormals()
   return as('bed-niche',()=>[round(g,stoneSplit,-.9878,(top-.012)/2+.010,(a+b)/2,'Рифлёный камень')])
  }
 }
 let shownNiche
 const chooseNiche=id=>{niches[id]??=nicheOf[id]();for(const k in niches)for(const o of niches[k])if(k===id)put(o);else o.removeFromParent();shownNiche=id;changed()}
 chooseNiche('walnut')
 choosePortal('dark');await chooseHead('panels');await choosePanel('sun');await pause()

 const state={panel:()=>shownPanel,glass:'smooth',portal:'dark'}
 const pictures=files.samples
 return {
  show(){shown=true;for(const o of unseen.splice(0))o.visible=!wear.includes(o)},
  // What the cards of these things let one choose.
  choices:{
   'bed-panel':{now:()=>shownPanel,set:choosePanel,list:[['sun','Солнце','Лепной круг, рельеф до 35 мм',pictures.sun],['laurent','Камень','Dekton Laurent',pictures.laurent]]},
   'bed-head':{now:()=>shownHead,set:chooseHead,list:[['panels','Панели','Три большие, по краям узкие',pictures['head-panels']],['channels','Каналы','Вертикальные, шаг 120 мм',pictures['head-channels']]]},
   'bed-niche':{now:()=>shownNiche,set:chooseNiche,list:[['walnut','Рейки','Орех, как в коридоре',pictures.walnut],['stone','Камень','Колотые рёбра',pictures.stone]]},
   'bed-wardrobe':{now:()=>state.glass,set:id=>{state.glass=id;glass.kind(id==='ribbed')},list:[['smooth','Гладкое','Тонированное, матовое внутри',pictures.smooth],['ribbed','Рифлёное','Вертикальные рёбра 12,5 мм',pictures.ribbed]]},
   'bed-portal':{now:()=>state.portal,set:id=>{state.portal=id;choosePortal(id)},list:[['dark','Тёмный','Тёмное стекло, как шкаф',pictures.dark],['light','Светлый','Краска, как стены',pictures.light]]}
  }
 }

 // --- tools ---
 // The vertical face of the panel: u from the wardrobe to the window, v from the head of the bed up.
 function planar(g){const {position:p,uv}=g.attributes;g.computeBoundingBox();const {min,max}=g.boundingBox;for(let i=0;i<p.count;i++)uv.setXY(i,(p.getZ(i)-min.z)/(max.z-min.z),(p.getY(i)-min.y)/(max.y-min.y));return g}
 function raised(bitmap,tall){
  const w=bitmap.width,h=bitmap.height,canvas=new OffscreenCanvas(w,h),c=canvas.getContext('2d',{colorSpace:'srgb'});c.drawImage(bitmap,0,0);const pixels=c.getImageData(0,0,w,h).data
  const less=matchMedia('(max-width:900px)').matches?2:1,m=Math.floor((w-1)/less),n=Math.floor((h-1)/less),g=new T.PlaneGeometry(z1-z0,top-.004-panelLow,m,n),{position:p,normal,uv}=g.attributes
  for(let j=0;j<=n;j++)for(let i=0;i<=m;i++){const k=j*(m+1)+i,edge=!i||!j||i===m||j===n,z=p.getX(k),y=p.getY(k);p.setXYZ(k,edge?0:-pixels[(j*less*w+i*less)*4]/255*tall,y,z);normal.setXYZ(k,-1,0,0);uv.setXY(k,i/m,1-j/n)}
  g.computeBoundingSphere();return g
 }
}

// The picture on the screen, drawn here: quiet dunes before dawn.
function wallpaper(){
 const w=1382,h=894,canvas=new OffscreenCanvas(w,h),c=canvas.getContext('2d'),sky=c.createLinearGradient(0,0,0,h*.75);sky.addColorStop(0,'#141a2b');sky.addColorStop(.55,'#4a4a5e');sky.addColorStop(1,'#c79a7c');c.fillStyle=sky;c.fillRect(0,0,w,h)
 const sun=c.createRadialGradient(w*.68,h*.47,0,w*.68,h*.47,w*.42);sun.addColorStop(0,'rgba(255,214,170,.75)');sun.addColorStop(.12,'rgba(250,190,140,.30)');sun.addColorStop(1,'rgba(240,170,120,0)');c.fillStyle=sun;c.fillRect(0,0,w,h)
 ;[['#7d6a70','#5d4f5b',.50,.050,.0031,.4],['#6a5058','#43343f',.60,.075,.0024,2.1],['#8a5d49','#2f2430',.71,.090,.0019,4.4],['#4a3438','#15121b',.85,.080,.0027,1.2]].forEach(([light,dark,y,tall,k,s])=>{const line=x=>h*(y+tall*(Math.sin(x*k+s)+.45*Math.sin(x*k*2.3+s*3))),g=c.createLinearGradient(0,h*(y-tall),0,h*(y+.24));g.addColorStop(0,light);g.addColorStop(1,dark);c.fillStyle=g;c.beginPath();c.moveTo(0,h);for(let x=0;x<=w;x+=6)c.lineTo(x,line(x));c.lineTo(w,h);c.closePath();c.fill();c.strokeStyle='rgba(255,205,165,.20)';c.lineWidth=2;c.beginPath();for(let x=0;x<=w;x+=6)c.lineTo(x,line(x));c.stroke()})
 return Object.assign(new T.CanvasTexture(canvas),{colorSpace:T.SRGBColorSpace,anisotropy:8})
}
// The screen of the open laptop: across is x, up is the way from the hinge.
function spread(g){const p=g.attributes.position,a=new V(),uv=new Float32Array(p.count*2);g.computeBoundingBox();const {min,max}=g.boundingBox;for(let i=0;i<p.count;i++){a.fromBufferAttribute(p,i);uv.set([(a.x-min.x)/(max.x-min.x),(a.y-min.y)/(max.y-min.y)],i*2)}g.setAttribute('uv',new T.BufferAttribute(uv,2));g.deleteAttribute('color')}
const chance=k=>Math.abs(Math.sin((k+1.37)*127.1)*43758.5453)%1
// Colour of the points: how much light gets there, warm in the depth as cloth lights itself.
function shaded(g,f){const {position:p,normal:n}=g.attributes,color=new Float32Array(p.count*3),a=new V(),b=new V();for(let i=0;i<p.count;i++){const v=f(a.fromBufferAttribute(p,i),b.fromBufferAttribute(n,i));color.set([v,v**1.08,v**1.18],i*3)}g.setAttribute('color',new T.BufferAttribute(color,3));return g}
// A folded piece: soft edges, a slightly uneven top.
function folded(w,h,d){const g=new RoundedBoxGeometry(w,h,d,5,h*.42),p=g.attributes.position;for(let i=0;i<p.count;i++){const x=p.getX(i)/w,z=p.getZ(i)/d;p.setY(i,p.getY(i)+h/2+.004*Math.sin(x*8+w*90)*Math.cos(z*6)*(p.getY(i)>0?1:0)-.005*(2*Math.abs(x))**4*(p.getY(i)>0?1:0))}g.computeVertexNormals();return shaded(g,(q,n)=>n.y<-.5?.4:.55+.45*T.MathUtils.smoothstep(q.y/h,0,.55))}
// Layout: scripts/bedroom.mjs.
async function meshes(data){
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
function linen(){
 const n=512,threads=64,height=new Float32Array(n*n),tone=new Float32Array(n*n),data=new Uint8Array(n*n*4),step=n/threads
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const i=x/step|0,j=y/step|0,u=(x%step+.5)/step*2-1,v=(y%step+.5)/step*2-1,over=(i+j)%2,a=chance(i*3.1+7),b=chance(j*2.7+90)
  const warp=Math.sqrt(Math.max(1-(u/(.72+.24*a))**2,0))*(over?1:.55)*(1-.25*v*v*(over?1:0)),weft=Math.sqrt(Math.max(1-(v/(.72+.24*b))**2,0))*(over?.55:1)*(1-.25*u*u*(over?0:1))
  height[y*n+x]=Math.max(warp,weft);tone[y*n+x]=.5+.32*((warp>weft?a:b)-.5)+.36*(Math.max(warp,weft)-.7)
 }
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){const k=y*n+x,dx=height[y*n+(x+1)%n]-height[y*n+(x+n-1)%n],dy=height[((y+1)%n)*n+x]-height[((y+n-1)%n)*n+x];data[k*4]=127.5-dx*105;data[k*4+1]=127.5-dy*105;data[k*4+2]=Math.min(Math.max(tone[k],0),1)*255;data[k*4+3]=255}
 return Object.assign(new T.DataTexture(data,n,n),{wrapS:T.RepeatWrapping,wrapT:T.RepeatWrapping,minFilter:T.LinearMipmapLinearFilter,magFilter:T.LinearFilter,generateMipmaps:true,anisotropy:8,needsUpdate:true})
}
const cloth={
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
const spot=[['#include <uv_vertex>','#include <uv_vertex>\nbedUv=uv;']],glow=`vec3(1.,.70,.40)*1.15`
// A flat slab between two strips: the same light the reliefs were worked out with.
const flat={key:'slab',vertexHead:'varying vec2 bedUv;\n',vertex:spot,head:'varying vec2 bedUv;\nfloat slabGlow(float d){float s=.30*.30/(d*d+.20);s*=.05;for(int i=0;i<4;i++){vec2 q=i==0?vec2(.010,.34):i==1?vec2(.028,.27):i==2?vec2(.055,.22):vec2(.095,.17);float r=(q.x+.012)/d,l=sqrt(1.+r*r);s+=q.y*r/l*.05/(d*l+.012);}return s;}\n',
 fragment:[['/*FACE*/',`bedAir=.88;bedOwn=${glow}*(slabGlow(bedUv.x*1.8+.022)+slabGlow((1.-bedUv.x)*1.8+.022)+1.5*slabGlow(bedUv.y*1.646+.020))*step(.5,-n.x);`]]}
// A relief. First picture: slopes and how worn the point is; second: how open it is, the light of the side strips and of the strip in the head, both with their shadows.
const embossed={vertexHead:'varying vec2 bedUv;\n',vertex:spot,head:'varying vec2 bedUv;\nuniform sampler2D reliefMap,glowMap;\nvec3 bedMap;float worn;\n',
 fragment:[['#include <roughnessmap_fragment>',`bedMap=texture2D(glowMap,bedUv).rgb;vec3 slopes=texture2D(reliefMap,bedUv).rgb;worn=slopes.b;
 // Dark wax stays in the depth, the crests are rubbed to a warm bronze.
 diffuseColor.rgb=mix(mix(vec3(.034,.028,.023),vec3(.140,.115,.094),smoothstep(.08,.55,worn)),vec3(.37,.312,.258),smoothstep(.50,1.,worn)*.78)*(.60+.40*bedMap.r);
 float roughnessFactor=roughness-.20*smoothstep(.45,.95,worn);`],
 ['#include <metalnessmap_fragment>','float metalnessFactor=metalness*(.25+.9*smoothstep(.35,.9,worn));'],
 ['#include <normal_fragment_maps>','{vec2 m=slopes.rg*2.-1.;normal=normalize((viewMatrix*vec4(-sqrt(max(1.-dot(m,m),.04)),m.y,m.x,0.)).xyz);}'],
 ['/*FACE*/',`bedAir=.24+.76*bedMap.r*(.45+.55*bedMap.r);bedOwn=${glow}*(bedMap.g*bedMap.g*1.15+bedMap.b*bedMap.b*2.1);`]]}
// Nubuck: a short nap that lies this way and that, softer light along the edge, no thread and no grid.
const suede={key:'suede',head:`float knot(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);vec4 a=vec4(0.,1.,57.,58.)+dot(i,vec3(1.,57.,113.));vec4 x=fract(sin(mod(a,6283.))*43758.5453),y=fract(sin(mod(a+113.,6283.))*43758.5453),q=mix(x,y,f.z);vec2 r=mix(q.xz,q.yw,f.x);return mix(r.x,r.y,f.y);}
`,fragment:[['#include <normal_fragment_maps>',`{
 float size=length(fwidth(hallPos)),fine=clamp(1.-size/.0011,0.,1.),mid=clamp(1.-size/.006,0.,1.);
 float lay=knot(hallPos*vec3(19.,13.,19.))*.6+knot(hallPos*47.+9.)*.4,nap=knot(hallPos*vec3(900.,620.,900.))*fine+.5*(1.-fine),fleck=knot(hallPos*210.)*mid+.5*(1.-mid);
 diffuseColor.rgb*=.80+.18*lay+.13*nap+.09*fleck;
 vec3 wn=(vec4(normal,0.)*viewMatrix).xyz;wn+=(vec3(nap,fleck,1.-nap)-.5)*.16+(vec3(knot(hallPos*31.+3.),lay,knot(hallPos*29.+40.))-.5)*.07;normal=normalize((viewMatrix*vec4(wn,0.)).xyz);
 }`],
 ['/*FACE*/','{float rim=pow(1.-max(dot(n,v),0.),2.6);bedAir*=1.+.75*rim;}']]}
