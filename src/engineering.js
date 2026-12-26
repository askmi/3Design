// Engineering drawings for every room: one table of networks, pipe look, symbols, flow marks and call-outs.
// The rules and their sources are in .agents/skills/engineering-drawings/SKILL.md.
import * as T from 'three'

// Colours: water, drains and air by the MEP table for Revit of the Port Authority NY & NJ (V6, 2026),
// heating and condensate by CIBSE/SDE «Standard Symbols: Systems». Codes: EN 806-1, EN 12056-2, EN 16798-3.
// `dark` is the same hue made light enough for the black sheet of the evening.
export const networks={
 cold:{name:'Холодная вода',code:'PWC',color:0x0e0ee8,dark:0x5b97ff},
 hot:{name:'Горячая вода',code:'PWH',color:0xf20c68,dark:0xff4f8f},
 mixed:{name:'Смешанная вода',color:0x800da8,dark:0xdc78ff},
 drain:{name:'Канализация',color:0x8b4513,dark:0xcf935c},
 condensate:{name:'Конденсат',color:0x990066,dark:0xffa3de},
 flow:{name:'Тёплый пол, подача',color:0x993300,dark:0xe8632c},
 back:{name:'Тёплый пол, обратка',color:0xe64d00,dark:0xffab78},
 power:{name:'Розетки и питание',color:0xff8000,dark:0xff9a33},
 lighting:{name:'Освещение',color:0x8000ff,dark:0xa99bff},
 toiletAir:{name:'Вытяжка санузла',code:'ETA',color:0xffc000,dark:0xffc000},
 kitchenAir:{name:'Вытяжка кухни',code:'ETA',color:0xf2fa0a,dark:0xf2fa0a}
}
export const paper=0xf6f7f7,ink=0x20262b,halftone=0x98a2a9
const underlay=0x7d8b95,leader=0x59646c,note=0x3d474f
export const css=color=>'#'+color.toString(16).padStart(6,'0')

// Two sheets: white by day, black in the evening. Everything drawn with ink turns white on black, networks take their light shade.
const onBlack=new Map([[paper,0x0f1113],[ink,0xffffff],[halftone,0xc9d0d5],[underlay,0xffffff],[leader,0xaeb7bd],[note,0xccd3d7],...Object.values(networks).map(item=>[item.color,item.dark])])
let black=false
const inked=[]
export const shade=color=>black?onBlack.get(color)??color:color
// Everything drawn in the colours above goes through here, so one call repaints the drawing.
export function inkOf(material,color){material.color.set(shade(color));inked.push(()=>material.color.set(shade(color)));return material}
export function setSheet(evening){black=evening;for(const repaint of inked)repaint()}

// Flat colour with a dark rim: a pipe reads as an outlined shape in any light, day or evening.
let rimMap
function rim(){
 if(rimMap)return rimMap
 const n=128,canvas=document.createElement('canvas');canvas.width=canvas.height=n
 const c=canvas.getContext('2d'),g=c.createRadialGradient(n/2,n/2,0,n/2,n/2,n/2)
 g.addColorStop(0,'#fff');g.addColorStop(.78,'#fff');g.addColorStop(.93,'#c4c4c4');g.addColorStop(1,'#7d7d7d')
 c.fillStyle=g;c.fillRect(0,0,n,n);rimMap=new T.CanvasTexture(canvas);rimMap.colorSpace=T.SRGBColorSpace
 return rimMap
}
export const drawn=(color,props={})=>inkOf(new T.MeshMatcapMaterial({matcap:rim(),toneMapped:false,...props}),color)
export const flat=(color,props={})=>inkOf(new T.MeshBasicMaterial({toneMapped:false,...props}),color)
export const lines=(points,color=halftone)=>new T.LineSegments(new T.BufferGeometry().setFromPoints(points.map(p=>new T.Vector3(...p))),inkOf(new T.LineBasicMaterial({toneMapped:false}),color))

// Equipment on the sheet looks like a photo of goods, the same day and evening, whatever light the room has: two lamps over the middle of the room,
// a warm one behind them and a studio of soft boxes for metal to reflect. `boxes`: direction and light of each one.
const boxes=[[-.764,.515,.389,.571],[-.695,.626,-.354,.431],[.859,.501,-.106,1.309],[-.030,.348,.937,4.],[.213,.525,-.824,.356],[0,1,0,.367]]
const photoLight=`
{
 const vec4 at[3]=vec4[3](vec4(0.,2.31,-.83,1.),vec4(0.,2.31,.68,1.),vec4(0.,2.69,1.36,1.));
 // three.js fills this in only when the scene has lamps of its own.
 material.multiScatteringCompensation=1.+material.specularColorBlended*(1./(material.dfg.x+material.dfg.y)-1.);
 for(int k=0;k<3;k++){
  vec3 way=(viewMatrix*at[k]).xyz-geometryPosition;float far=length(way);directLight.direction=way/far;
  directLight.color=k<2?vec3(1.58,1.300,1.040)*getDistanceAttenuation(far,4.,1.65):vec3(.55,.321,.140)*getDistanceAttenuation(far,2.6,1.5);
  RE_Direct(directLight,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight);
 }
 vec3 up=transformNormalByInverseViewMatrix(geometryNormal,viewMatrix),view=transformDirectionByInverseViewMatrix(geometryViewDir,viewMatrix);
 irradiance+=.91*mix(vec3(.923,.791,.701),vec3(1.,.896,.783),.5+.5*up.y);
 iblIrradiance+=PI*studio(up,1.);radiance+=studio(normalize(mix(reflect(-view,up),up,pow4(material.roughness))),material.roughness);
}`
const studio=`
float studio(vec3 way,float rough){
 const vec4 box[6]=vec4[6](${boxes.map(box=>`vec4(${box.map(v=>v.toFixed(3))})`)});
 float light=.3-.2*min(way.y,0.)+.4*pow2(max(way.y,0.)),sharp=2.+1./(2.*pow4(rough)+.01);
 for(int k=0;k<6;k++)light+=box[k].w*sharp*exp(sharp*(dot(way,box[k].xyz)-1.))/(2.*PI*(1.-exp(-2.*sharp)));
 return .225*light;
}
`
const photos=new Map()
export function photo(material){
 if(!photos.has(material))photos.set(material,Object.assign(material.clone(),{onBeforeCompile(s){
  s.fragmentShader=s.fragmentShader.replace('#include <lights_physical_pars_fragment>','#include <lights_physical_pars_fragment>'+studio)
   .replace('#include <lights_fragment_maps>',photoLight).replace('#include <tonemapping_fragment>','gl_FragColor.rgb=ACESFilmicToneMapping(gl_FragColor.rgb*.89);')
 }}))
 return photos.get(material)
}

// The building is an underlay: thin grey edges and a breath of tone on the floor and walls.
// outline: corners of the room [x,z] in order; doors: [x1,z1,x2,z2,height].
export function shell(outline,height,doors=[]){
 const group=new T.Group(),edge=[],at=(p,y)=>[p[0],y,p[1]]
 outline.forEach((p,i)=>{const q=outline[(i+1)%outline.length];edge.push(at(p,0),at(q,0),at(p,height),at(q,height),at(p,0),at(p,height))})
 for(const [x1,z1,x2,z2,h] of doors)edge.push([x1,0,z1],[x1,h,z1],[x1,h,z1],[x2,h,z2],[x2,h,z2],[x2,0,z2])
 const tone=opacity=>flat(underlay,{transparent:true,opacity,depthWrite:false,side:T.DoubleSide})
 const floor=new T.Mesh(new T.ShapeGeometry(new T.Shape(outline.map(p=>new T.Vector2(p[0],-p[1])))),tone(.10));floor.rotation.x=-Math.PI/2
 group.add(floor)
 outline.forEach((p,i)=>{
  const q=outline[(i+1)%outline.length],wall=new T.Mesh(new T.PlaneGeometry(Math.hypot(q[0]-p[0],q[1]-p[1]),height),tone(.035))
  wall.position.set((p[0]+q[0])/2,height/2,(p[1]+q[1])/2);wall.rotation.y=-Math.atan2(q[1]-p[1],q[0]-p[0]);group.add(wall)
 })
 group.add(lines(edge));group.traverse(o=>{o.renderOrder=-1})
 return group
}

// Symbols of IEC 60617 for installation plans and ISO 14617 for the fan and the floor drain, 100 × 100 grid.
const signs={
 socket(c){c.moveTo(50,12);c.lineTo(50,42);c.moveTo(26,42);c.lineTo(74,42);c.moveTo(74,68);c.arc(50,68,24,0,Math.PI,true)},
 switch(c){c.moveTo(48,66);c.arc(38,66,10,0,7);c.moveTo(45,58);c.lineTo(66,24);c.lineTo(78,31)},
 junction(c){c.moveTo(74,50);c.arc(50,50,24,0,7);c.moveTo(53,50);c.arc(50,50,3,0,7)},
 lamp(c){const d=26*Math.SQRT1_2;c.moveTo(76,50);c.arc(50,50,26,0,7);c.moveTo(50-d,50-d);c.lineTo(50+d,50+d);c.moveTo(50+d,50-d);c.lineTo(50-d,50+d)},
 outlet(c){c.moveTo(72,50);c.arc(50,50,22,0,7);c.moveTo(50,28);c.lineTo(50,72)},
 fan(c){c.moveTo(78,50);c.arc(50,50,28,0,7);c.moveTo(29,31);c.lineTo(76,42);c.moveTo(29,69);c.lineTo(76,58)},
 gully(c){c.rect(24,24,52,52);c.moveTo(68,50);c.arc(50,50,18,0,7)}
}
export const signNames={lamp:'Светильник',switch:'Выключатель',socket:'Розетка с заземлением',junction:'Распаечная коробка',outlet:'Вывод кабеля',fan:'Вентилятор',gully:'Трап'}
const drawings=new Map()
function drawing(kind,color){
 const id=kind+color+black
 if(!drawings.has(id)){
  const n=256,canvas=document.createElement('canvas');canvas.width=canvas.height=n
  const c=canvas.getContext('2d');c.scale(n/100,n/100)
  c.beginPath();c.arc(50,50,47,0,7);c.fillStyle=black?'#0f1113f2':'#fffffff2';c.fill();c.lineWidth=2;c.strokeStyle=css(shade(color));c.stroke()
  c.beginPath();signs[kind](c);c.lineWidth=6;c.lineCap='round';c.lineJoin='round';c.strokeStyle=css(shade(ink));c.stroke()
  drawings.set(id,canvas)
 }
 return drawings.get(id)
}
export const signImage=kind=>drawing(kind,halftone).toDataURL()
// normal: the side the symbol faces. It lies in the plane of the wall or ceiling, as ISO 6412-2 asks for isometric views.
export function sign(kind,color,normal){
 const size=.19
 const map=new T.CanvasTexture(drawing(kind,color));map.colorSpace=T.SRGBColorSpace;map.anisotropy=8
 inked.push(()=>{map.image=drawing(kind,color);map.needsUpdate=true})
 const o=new T.Mesh(new T.PlaneGeometry(size,size),flat(0xffffff,{map,transparent:true,side:T.DoubleSide,depthTest:false}))
 o.lookAt(...normal);o.renderOrder=3
 return o
}

// Direction of flow: a cone on the pipe. Slope: a right triangle above the pipe, thin end down the fall (ISO 6412-2, 7.7).
export function flowMark(path,t,r,material){
 const o=new T.Mesh(new T.ConeGeometry(r*1.75+.006,r*3.2+.028,24),material)
 o.position.copy(path.getPointAt(t));o.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),path.getTangentAt(t))
 return o
}
export function slopeMark(path,t,r){
 const size=.26,along=path.getTangentAt(t),a=[-size/2,0,0],b=[size/2,0,0],c=[-size/2,size*.24,0],o=lines([a,b,b,c,c,a],ink)
 o.position.copy(path.getPointAt(t));o.position.y+=r+.035;o.rotation.y=-Math.atan2(along.z,along.x)
 return o
}

// Call-outs by ISO 128-22: a dot on the object, a thin leader, the text stands on the reference line.
// They are drawn over the picture in screen pixels, so the text has one size at any zoom. A place is searched for every frame:
// outside the drawing first, never over another text. What does not fit is left out, the lowest rank first.
export class Callouts{
 constructor(){this.items=[];this.scene=new T.Scene();this.camera=new T.OrthographicCamera(0,1,0,-1,-1,1);this.dots=[]}
 // rank 1 is always shown, 2 only when its layer is alone.
 // clear: pixels around the point the leader keeps away from, for a symbol that stands there.
 add(layer,rank,at,title,text='',color=ink,clear=0){this.items.push({layer,rank,at:new T.Vector3(...at),title,text,color,clear})}
 // Points of the networks: text prefers places without them.
 busy(layer,at){this.dots.push({layer,at})}
 build(item,ratio){
  if(item.ratio===ratio&&item.black===black)return
  item.group?.traverse(o=>{o.geometry?.dispose();o.material?.map?.dispose();o.material?.dispose()})
  item.group?.removeFromParent()
  const canvas=document.createElement('canvas'),c=canvas.getContext('2d'),bold='600 12px system-ui, sans-serif',thin='400 11.5px system-ui, sans-serif'
  c.font=bold;let w=c.measureText(item.title).width;c.font=thin;w=Math.ceil(Math.max(w,c.measureText(item.text).width))+8
  const h=item.text?32:18
  canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);c.scale(ratio,ratio)
  c.fillStyle=css(shade(paper))+'db';c.fillRect(0,0,w,h);c.textBaseline='alphabetic'
  c.fillStyle=css(shade(ink));c.font=bold;c.fillText(item.title,4,13);c.fillStyle=css(shade(note));c.font=thin;c.fillText(item.text,4,27)
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.minFilter=map.magFilter=T.LinearFilter;map.generateMipmaps=false
  const over={depthTest:false,depthWrite:false,transparent:true},paint=(color,props)=>new T.MeshBasicMaterial({color:shade(color),toneMapped:false,...over,...props}),plane=()=>new T.PlaneGeometry(1,1)
  item.label=new T.Mesh(plane(),paint(0xffffff,{map}));item.label.scale.set(canvas.width/ratio,canvas.height/ratio,1)
  item.shelf=new T.Mesh(plane(),paint(item.color));item.leader=new T.Mesh(plane(),paint(leader));item.dot=new T.Mesh(new T.CircleGeometry(2.6,20),paint(item.color))
  item.leader.renderOrder=1;item.dot.renderOrder=2;item.label.renderOrder=3;item.shelf.renderOrder=4
  item.group=new T.Group();item.group.add(item.leader,item.dot,item.label,item.shelf);this.scene.add(item.group)
  Object.assign(item,{w:canvas.width/ratio,h:canvas.height/ratio,ratio,black})
 }
 // layers: what is shown now. inset: pixels taken by the page controls, [top,bottom].
 // taken: rectangles under an open list.
 draw(renderer,camera,layers,inset=[12,12],taken=[]){
  const {x:W,y:H}=renderer.getSize(new T.Vector2()),ratio=renderer.getPixelRatio(),p=new T.Vector3(),alone=layers.size===1
  const screen=at=>{p.copy(at).project(camera);return p.z<1&&p.z>-1?[(p.x+1)/2*W,(1-p.y)/2*H]:undefined}
  const busy=this.dots.filter(d=>layers.has(d.layer)).map(d=>screen(d.at)).filter(Boolean)
  const middle=busy.reduce((s,q)=>[s[0]+q[0]/busy.length,s[1]+q[1]/busy.length],[0,0]),placed=[]
  const hit=(a,b,gap=3)=>a[0]<b[2]+gap&&a[2]>b[0]-gap&&a[1]<b[3]+gap&&a[3]>b[1]-gap
  const cross=(a,b,c,d)=>{const s=(p,q,r)=>(q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]);return s(a,b,c)*s(a,b,d)<0&&s(c,d,a)*s(c,d,b)<0}
  const through=(a,b,r)=>cross(a,b,[r[0],r[1]],[r[2],r[3]])||cross(a,b,[r[0],r[3]],[r[2],r[1]])
  for(const item of this.items){
   const wanted=layers.has(item.layer)&&(alone||item.rank===1),tip=wanted&&screen(item.at)
   if(item.group)item.group.visible=false
   if(!tip||tip[0]<0||tip[1]<0||tip[0]>W||tip[1]>H)continue
   this.build(item,ratio)
   let best,least=W<700?150:240 // no text is better than a leader through the whole drawing
   for(const side of [-1,1])for(const reach of [26,48,76,110,150,200,260,330])for(const rise of [-1.5,-.8,-.35,0,.35,.8,1.5]){
    const k=reach/Math.hypot(1,rise),x=tip[0]+side*k,y=tip[1]+rise*k,left=side>0?x:x-item.w,rect=[left,y-item.h,left+item.w,y+1]
    if(rect[0]<8||rect[2]>W-8||rect[1]<inset[0]||rect[3]>H-inset[1]||taken.some(r=>hit(rect,r)))continue
    if(placed.some(q=>hit(rect,q.rect)||through(tip,[x,y],q.rect)||through(q.tip,q.end,rect)))continue
    let cost=reach*.55+(rise===0?14:0)
    for(const q of busy)if(q[0]>rect[0]-5&&q[0]<rect[2]+5&&q[1]>rect[1]-5&&q[1]<rect[3]+5)cost+=16
    for(const q of placed)if(cross(tip,[x,y],q.tip,q.end))cost+=140
    if((x-tip[0])*(tip[0]-middle[0])<0)cost+=26
    if((y-tip[1])*(tip[1]-middle[1])<0)cost+=12
    if(item.last===side+' '+reach+' '+rise)cost-=30
    if(cost<least){least=cost;best={x,y,left,rect,id:side+' '+reach+' '+rise}}
   }
   item.group.visible=Boolean(best);item.rect=best?.rect
   if(!best)continue
   item.last=best.id;placed.push({rect:best.rect,tip,end:[best.x,best.y]})
   const snap=v=>Math.round(v*ratio)/ratio,left=snap(best.left),y=snap(best.y),far=Math.hypot(best.x-tip[0],y-tip[1]),skip=item.clear/far,from=[tip[0]+(best.x-tip[0])*skip,tip[1]+(y-tip[1])*skip],dx=best.x-from[0],dy=y-from[1]
   item.label.position.set(left+item.w/2,-(y-item.h/2),0)
   item.shelf.position.set(left+item.w/2,-(y+.6),0);item.shelf.scale.set(item.w,1.2,1)
   item.leader.position.set(from[0]+dx/2,-(from[1]+dy/2),0);item.leader.scale.set(Math.hypot(dx,dy),1,1);item.leader.rotation.z=-Math.atan2(dy,dx)
   item.dot.position.set(tip[0],-tip[1],0);item.dot.visible=!item.clear
  }
  this.camera.right=W;this.camera.bottom=-H;this.camera.updateProjectionMatrix()
  const auto=renderer.autoClear;renderer.autoClear=false;renderer.render(this.scene,this.camera);renderer.autoClear=auto
 }
}

// Electrical panel of the flat, for «Инженерка» and the 3D board (src/rooms/hallway/panel.js).
// Source: references/electrical/panel-single-line-diagram.png and panel-assembly-diagram.png, goods: panel-estimate-goods.png.
// `ref` is the id of the card photo and link in materials.json.
const mcb=(article,rating,ref)=>({article,rating,ref})
const C10=mcb('MC110A','C10','hager-mc110a-mcb-1p-c10'),C16=mcb('MC116A','C16','hager-mc116a-mcb-1p-c16'),C32=mcb('MC132A','C32','hager-mc132a-mcb-1p-c32')
// [line, breaker, kind, load, cable section, RCD]
const panelLines=[
 [1,'QF2',C10,'WiFi (роутер над винным шкафом)','1,5',null],[2,'QF3',C10,'Свет: спальня, кухня-гостиная','1,5',null],[3,'QF4',C10,'Свет: санузел','1,5',null],[4,'QF5',C10,'Подсветка (трансформаторы)','1,5',null],
 [5,'QF6',C10,'Вентмашина','1,5','QD1'],[6,'QF7',C10,'Насос отопления','1,5','QD1'],[7,'QF8',C16,'Кондиционер 1','2,5','QD1'],[8,'QF9',C16,'Кондиционер 2','2,5','QD1'],
 [9,'QF10',C32,'Варочная панель','6','QD2'],
 [10,'QF11',C16,'Духовой шкаф','2,5','QD3'],[11,'QF12',C16,'Розетки: фартук','2,5','QD3'],[12,'QF13',C16,'Розетки: остров','2,5','QD3'],[13,'QF14',C16,'Посудомойка','2,5','QD3'],[14,'QF15',C10,'Холодильник','1,5','QD3'],
 [15,'QF16',C16,'Розетки: спальня','2,5','QD4'],[16,'QF17',C16,'Розетки: гостиная','2,5','QD4'],
 [17,'QF18',C16,'Розетки: санузел','2,5','QD5'],[18,'QF19',C16,'Стиральная машина','2,5','QD5'],[19,'QF20',C16,'Сушильная машина','2,5','QD5']
].map(([line,id,kind,load,section,rcd])=>({line,id,...kind,load,cable:`ВВГнг(А)-LS 3×${section}`,rcd}))
const unit=(title,article,rating,ref)=>({title,article,rating,ref,line:null})
const devices={
 QF1:unit('QF1 · вводной автомат 2P C40','MC240A','C40','hager-mc240a-mcb-2p-c40'),
 KV1:unit('KV1 · реле напряжения RBUZ D2-63','D2-63','63 А','rbuz-d2-63-voltage-relay'),
 XT1:unit('XT1 · распределительный блок, фаза','plc-kbr80','80 А','ekf-kbr80-distribution-block'),
 XT2:unit('XT2 · распределительный блок, нейтраль','plc-kbr80','80 А','ekf-kbr80-distribution-block'),
 ...Object.fromEntries(panelLines.map(item=>[item.id,{title:`${item.id} · ${item.rating} · ${item.load}`,article:item.article,rating:item.rating,ref:item.ref,line:item.line}])),
 ...Object.fromEntries([1,2,3,4,5].map(n=>['QD'+n,unit(`QD${n} · УЗО 40 А, 30 мА, тип A`,'CDA240D','40 А / 30 мА','hager-cda240d-rccb-2p-40a-30ma')])),
 XPE1:unit('XPE1 · шина земли','KN26E',null,'hager-kn26e-earth-terminal'),
 ...Object.fromEntries([1,2,3,4,5].map(n=>['XN'+n,unit(`XN${n} · шина нейтрали`,'KN06N',null,'hager-kn06n-neutral-terminal')]))
}
export const panel={
 name:'Электрика',board:'Щиток Hager Volta VU48NE, 4 × 12 модулей',ref:'hager-volta-vu48ne-enclosure',
 feed:'ВВГнг(А)-LS 3×10, TN-C-S, 230 В',comb:'hager-kdn163a-busbar-1p-12m',
 lines:panelLines,devices,
 // Power supplies of the strips, all on line 4, in the top of the wine section. Which strips each one feeds is our proposal.
 supplies:[['PS1','ленты ванной'],['PS2','ниша, зеркало и щиток'],['PS3','винная секция']].map(([id,load])=>({id,load,line:4,article:'XLG-100-24-A',rating:'24 В'}))
}
