// Electrical panel behind a glass door in the hallway. Layout: assembly diagram references/electrical/panel-assembly-diagram.png,
// 1 px of the 1414 px wide sheet = 0.42 mm. Devices and lines: `panel` in src/engineering.js. Faces are drawn on one canvas
// after the makers' photos in references/electrical/, so the module needs no image files.
// Origin: centre of the opening on the wall plane. Metres, x right, y up, +z into the hallway.
import {panel} from '../../engineering.js'

const K=.00042,X=px=>(px-919.5)*K,Y=py=>(1042.5-py)*K
export const niche={width:.303,height:.623,depth:.11}
// Depths: back of the niche, chassis, front of the DIN rail, front of a device body, front of its nose, wires.
const zBack=-.11,zPlate=-.104,zRail=-.094,zBody=-.05,zNose=-.026,zL=-.069,zN=-.076,zPE=-.084
const frameColor=0x17181a

export function buildPanel(T){
 const group=new T.Group();group.name='Электрощиток'
 const parts=[],bucket=new Map(),V=(x,y,z)=>new T.Vector3(x,y,z)

 // ---------- Atlas: every print of the board on one canvas, 10 px per millimetre of the device faces.
 const S=2048,canvas=document.createElement('canvas');canvas.width=canvas.height=S
 const c=canvas.getContext('2d');c.fillStyle='#e4e5e3';c.fillRect(0,0,S,S)
 let ax=0,ay=0,ah=0
 function tile(w,h,paint){
  if(ax+w>S){ax=0;ay+=ah+6;ah=0}
  const rect=[ax,ay,w,h];c.save();c.translate(ax,ay);c.beginPath();c.rect(0,0,w,h);c.clip();paint(c,w,h);c.restore()
  ax+=w+6;ah=Math.max(ah,h)
  return rect
 }
 const fill=(color,x,y,w,h,r=0)=>{c.fillStyle=color;c.beginPath();c.roundRect(x,y,w,h,r);c.fill()}
 const text=(s,x,y,size,color='#1d2226',weight=400,align='left')=>{c.fillStyle=color;c.font=`${weight} ${size}px Arial, Helvetica, sans-serif`;c.textAlign=align;c.textBaseline='middle';c.fillText(s,x,y)}
 const line=(points,w=3,color='#3b4146')=>{c.strokeStyle=color;c.lineWidth=w;c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.stroke()}
 const screwSeat=(x,y)=>{c.fillStyle='#c4c6c5';c.beginPath();c.arc(x,y,52,0,7);c.fill();c.fillStyle='#5b5f62';c.beginPath();c.arc(x,y,42,0,7);c.fill()}
 const logo=(w,y)=>{fill('#0a82c8',10,y-9,w-112,14);text(':hager',w-8,y-2,31,'#0a82c8',700,'right')}
 // Face of a 83 mm high Hager device: terminals 0–190, nose 190–640, terminals 640–830.
 const breaker=(article,rating,poles=1)=>tile(175*poles,830,(_,w)=>{
  fill('#e9eae8',0,0,w,830)
  for(let i=0;i<poles;i++){screwSeat(175*i+87,95);screwSeat(175*i+87,735)}
  line([[0,190],[w,190]],3,'#b9bcbb');line([[0,640],[w,640]],3,'#b9bcbb')
  logo(w,232)
  text(article.replace('MC','MC '),12,276,30,'#0c0f11',700);text(rating,12,312,30,'#0c0f11',700)
  c.strokeStyle='#555';c.lineWidth=2;c.strokeRect(14,338,62,28);text('6000',45,353,22,'#333',400,'center');c.strokeRect(34,372,22,26);text('3',45,386,20,'#333',400,'center')
  line([[w-34,262],[w-34,296],[w-50,330],[w-34,330],[w-34,366],[w-48,366],[w-48,388],[w-34,388],[w-34,404]],2)
  text('1',w-52,268,18);text('2',w-52,398,18)
  fill('#b4b8b9',20,415,w-40,190,8)
  for(let i=0;i<poles;i++)text('O  OFF',175*i+87,428,27,'#f7f7f5',400,'center')
  for(let i=1;i<poles;i++)line([[175*i,0],[175*i,830]],4,'#a7abaa')
  line([[1,0],[1,830]],3,'#b4b7b6');line([[w-1,0],[w-1,830]],3,'#b4b7b6')
 })
 const rcd=()=>tile(350,830,()=>{
  fill('#e9eae8',0,0,350,830)
  for(const x of [87,262]){screwSeat(x,105);screwSeat(x,730)}
  text('1',14,36,36);text('N',336,36,36,'#1d2226',400,'right');text('2',14,798,36);text('N',336,798,36,'#1d2226',400,'right')
  line([[0,190],[350,190]],3,'#b9bcbb')
  logo(350,230);text('CDA 240D',14,278,27,'#0c0f11',700);text('40 A/IΔn 0,03 A',337,278,22,'#0c0f11',700,'right')
  fill('#1d5c33',34,308,110,30,4)
  text('O',100,394,52,'#1d2226',700,'center')
  line([[160,372],[160,430],[282,430]],3);line([[190,372],[190,430]],3);line([[220,372],[220,430]],3);for(const x of [160,190,220])line([[x-10,398],[x+10,412]],3)
  text('A',326,398,30,'#1d2226',400,'center');c.strokeStyle='#333';c.lineWidth=2;c.strokeRect(308,418,36,22);line([[313,429],[320,423],[332,435],[339,429]],2)
  fill('#2c3135',200,458,120,26,4);text('Fehlerstromanzeige',260,504,16,'#444',400,'center')
  fill('#bfe4e6',12,528,326,112,8);line([[0,640],[350,640]],3,'#b9bcbb')
  line([[1,0],[1,830]],3,'#b4b7b6');line([[349,0],[349,830]],3,'#b4b7b6')
 })
 const relay=()=>tile(355,850,()=>{
  fill('#f1f2f0',0,0,355,850)
  for(const x of [95,265]){screwSeat(x,100);screwSeat(x,745)}
  text('1',14,40,32);text('2',341,40,32,'#1d2226',400,'right');text('3',14,820,32);text('4',341,820,32,'#1d2226',400,'right')
  text('L',16,160,32);text('N',339,160,32,'#1d2226',400,'right');text('L',16,690,32);text('N',339,690,32,'#1d2226',400,'right')
  text('вход',178,90,30,'#1d2226',400,'center');text('~100–420 В',178,130,27,'#1d2226',400,'center');text('выход',178,748,30,'#1d2226',400,'center')
  line([[0,188],[355,188]],3,'#b9bcbb');line([[0,662],[355,662]],3,'#b9bcbb')
  fill('#c9cdcf',30,205,252,170,8);text('V',322,300,40,'#1d2226',400,'center')
  text('RBUZ',22,622,44);text('D2-63',160,625,28,'#1d2226',700);text('63A',335,625,28,'#1d2226',400,'right')
  fill('#3f9d43',164,486,28,18,8);line([[150,462],[170,462],[196,448]],3)
 })
 const distribution=()=>tile(330,650,()=>{
  fill('#e7e8e6',0,0,330,650)
  fill('#4a5055',12,80,306,480,14)
  c.fillStyle='#8b9297';for(const [x,y,r] of [[105,175,58],[232,160,28]]){c.beginPath();c.arc(x,y,r,0,7);c.fill()}
  for(const x of [78,165,252]){c.fillStyle='#b9bfc3';c.beginPath();c.arc(x,400,32,0,7);c.fill()}
  for(const x of [60,130,200,270]){c.fillStyle='#b9bfc3';c.beginPath();c.arc(x,490,25,0,7);c.fill()}
  fill('#e9ecee',150,235,34,34,4);text('EKF',192,253,40,'#e9ecee',700)
  text('КБР-80',34,300,34,'#e9ecee',700);text('80 A  690 V',34,336,24,'#e9ecee')
  line([[262,328],[288,282],[314,328],[262,328]],4,'#e9ecee');text('!',288,312,24,'#e9ecee',700,'center')
 })
 const pill=(s,bg,w,h,border)=>tile(w,h,()=>{c.clearRect(0,0,w,h);fill(border,0,0,w,h,h/2);fill(bg,3,3,w-6,h-6,h/2-3);text(s,w/2,h/2+2,h*.62,'#20262b',700,'center')})
 const tag=s=>tile(64,104,()=>{fill('#f3bd18',0,0,64,104);c.translate(32,52);c.rotate(-Math.PI/2);text(s,0,2,44,'#17181a',700,'center')})
 const plate=(w,h,color,paint)=>tile(w,h,()=>{fill(color,0,0,w,h);paint?.()})
 const faces={MC110A:breaker('MC110A','C10'),MC116A:breaker('MC116A','C16'),MC132A:breaker('MC132A','C32'),MC240A:breaker('MC240A','C40',2),CDA240D:rcd(),'D2-63':relay(),'plc-kbr80':distribution()}
 const badges={},tags={},groups={}
 const slotPrint=(n,color,dark)=>()=>{for(let i=0;i<n;i++){fill(color,8+i*40,6,30,58,6);fill(dark,15+i*40,34,16,22,4)}}
 const pePush=plate(808,70,'#f2dd3a',slotPrint(20,'#fbec6a','#7d7116'))
 const peName=plate(1000,150,'#1e9e4a',()=>{text(':hager',20,105,52,'#10251a',700);text('⏚',930,105,70,'#10251a',400,'center');for(let i=0;i<7;i++)fill('#f2dd3a',40+i*145,120,26,26)})
 const nPush=plate(208,70,'#eceeee',slotPrint(5,'#fafbfb','#6c7378'))
 const nName=plate(290,150,'#1268b8',()=>{c.translate(145,75);c.rotate(Math.PI);text('N',-70,0,56,'#0d1c2c',700,'center');text('hager',50,0,48,'#0d1c2c',400,'center')})

 const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8
 // A green and yellow wire: long stripes along the whole length.
 const band=document.createElement('canvas');band.width=4;band.height=64
 {const b=band.getContext('2d');b.fillStyle='#0b7a26';b.fillRect(0,0,4,64);b.fillStyle='#ffd400';b.fillRect(0,4,4,10);b.fillRect(0,36,4,10)}
 const stripes=new T.CanvasTexture(band);stripes.colorSpace=T.SRGBColorSpace
 const lit=(color,props={},glow=.02)=>new T.MeshStandardMaterial({color,roughness:.5,metalness:0,emissive:color,emissiveIntensity:glow,...props})
 const printed=lit(0xf4f5f4,{map,emissiveMap:map,alphaTest:.5,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2},.02)
 const white=lit(0xeceeee),sheet=lit(0xe2e5e6,{roughness:.62}),grey=lit(0x858b8f,{roughness:.4}),dark=lit(0x25282b),steel=lit(0xc3c7ca,{roughness:.32,metalness:.75},.12)
 const zinc=lit(0xd9dbda,{roughness:.45,metalness:.35},.2),black=lit(0x0d0e0f,{roughness:.55},.05),blue=lit(0x0a4f9a),green=lit(0x0f8438),yellow=lit(0xf2dd3a),testBlue=lit(0x1585d0),cover=lit(0x3a4146,{roughness:.22})
 Object.entries({printed,white,sheet,grey,dark,steel,zinc,black,blue,green,yellow,testBlue,cover}).forEach(([name,m])=>{m.name='Щиток '+name})
 const brown=lit(0x5e2c10,{roughness:.42}),neutral=lit(0x0f4fae,{roughness:.42}),earth=lit(0xffffff,{roughness:.42,map:stripes,emissiveMap:stripes}),sheath=lit(0x2a2c2e,{roughness:.6}),sleeve=lit(0xf1e2d3)

 // ---------- Geometry collected by owner and material, merged at the end: one mesh per device and per wire colour.
 const statics={}
 function add(geo,material,x=0,y=0,z=0,owner=statics,rx=0){
  if(rx)geo.rotateX(rx)
  geo.translate(x,y,z)
  let byMaterial=bucket.get(owner);if(!byMaterial)bucket.set(owner,byMaterial=new Map())
  let list=byMaterial.get(material);if(!list)byMaterial.set(material,list=[])
  list.push(geo)
 }
 const box=(w,h,d,material,x,y,z,owner)=>add(new T.BoxGeometry(w,h,d),material,x,y,z,owner)
 function bevelled(w,h,d,material,x,y,z,owner,b=.0006){
  const s=new T.Shape(),a=w/2-b,q=h/2-b;s.moveTo(-a,-q);s.lineTo(a,-q);s.lineTo(a,q);s.lineTo(-a,q)
  const geo=new T.ExtrudeGeometry(s,{depth:d-2*b,bevelEnabled:true,bevelThickness:b,bevelSize:b,bevelSegments:1})
  geo.translate(0,0,-d/2+b);add(geo,material,x,y,z,owner)
 }
 // A print from the atlas: rect in canvas pixels, the plane faces +z.
 function label(rect,w,h,x,y,z,owner,turn=0){
  const geo=new T.PlaneGeometry(w,h),uv=geo.attributes.uv,[u,v,uw,vh]=rect
  for(let i=0;i<uv.count;i++)uv.setXY(i,(u+uv.getX(i)*uw)/S,1-(v+(1-uv.getY(i))*vh)/S)
  if(turn)geo.rotateZ(turn)
  add(geo,printed,x,y,z,owner)
 }
 const part=(rect,y0,y1)=>[rect[0],rect[1]+y0,rect[2],y1-y0]
 const disc=(r,d,material,x,y,z,owner,segments=14)=>add(new T.CylinderGeometry(r,r,d,segments),material,x,y,z,owner,Math.PI/2)
 function screw(x,y,z,owner,r=.0033){
  disc(r,.0024,steel,x,y,z,owner,12)
  box(r*1.3,r*.28,.0018,dark,x,y,z+.0014,owner);box(r*.28,r*1.3,.0018,dark,x,y,z+.0014,owner)
 }

 // ---------- Volta VU48NE is 348 × 755 mm. Only its inner part is seen, the ears of the chassis and the edges of the box stay behind the tile.
 const {width:W,height:H,depth:D}=niche
 box(W+.004,H+.004,.002,white,0,0,zBack-.001)
 for(const k of [-1,1]){box(.002,H+.004,D-.0005,white,k*(W/2+.001),0,-D/2-.00025);box(W,.002,D-.0005,white,0,k*(H/2+.001),-D/2-.00025)}

 // ---------- Chassis: white sheet with slots, cable clips and knock-outs.
 const slab=(x0,y0,x1,y1,z=zPlate,material=sheet,d=.002)=>box((x1-x0)*K,(y1-y0)*K,d,material,X((x0+x1)/2),Y((y0+y1)/2),z-d/2)
 slab(564,315,1273,1770)
 for(const px of [740,802,864,973,1035,1097])add(new T.TorusGeometry(29*K,.0006,4,24),grey,X(px),Y(441),zPlate+.0004)
 // Terminal carriers above and below, their end holders.
 for(const [y0,y1] of [[328.2,405.8],[1678,1756]]){
  slab(604,y0,1201,y1,zRail+.001,grey,.01)
  for(const x of [620,1218])slab(x-12,y0+4,x+12,y1-4,zRail+.004,steel,.012)
 }

 // ---------- DIN rails, 35 × 7.5 mm.
 const rows=[673,966,1258,1550]
 for(const py of rows){
  const x=X(928.5),w=529*K,y=Y(py)
  box(w,.027,.001,steel,x,y,zPlate+.0026)
  for(const sgn of [-1,1]){box(w,.001,.0075,steel,x,y+sgn*.0135,zRail-.00375);box(w,.005,.001,steel,x,y+sgn*.0155,zRail-.0005)}
  for(let px=690;px<1190;px+=57)box(33*K,12*K,.0034,dark,X(px),y,zPlate+.0026)
 }

 // ---------- Devices.
 const owners=new Map()
 function device(id){
  const info=panel.devices[id],owner={id,info};owners.set(id,owner);return owner
 }
 const badge=(id,x,y,z,owner)=>label(badges[id]??=pill(id,'#ffe14d',116,62,'#a98f14'),.0128,.0068,x,y,z,owner)
 // px: left edge and top of the face on the diagram.
 function modular(id,px,top,face,modules){
  const o=device(id),w=modules*42*K,h=197*K,x=X(px)+w/2,y=Y(top+h/K/2),mid=y
  const at=(mm)=>y+h/2-mm/1000
  bevelled(w-.0003,h,zBody-zRail,white,x,mid,(zRail+zBody)/2,o)
  bevelled(w-.0003,.045,zNose-zBody,white,x,at(41.5),(zBody+zNose)/2,o)
  // Terminal faces above and below the nose, then the face of the nose.
  const u=face[3]/83
  label(part(face,0,19*u),w-.0008,.019,x,at(9.5),zBody+.0007,o)
  label(part(face,19*u,64*u),w-.0008,.045,x,at(41.5),zNose+.0007,o)
  label(part(face,64*u,83*u),w-.0008,.019,x,at(73.5),zBody+.0007,o)
  for(let m=0;m<modules;m++){const sx=x+(m-(modules-1)/2)*w/modules;for(const mm of [face[3]===850?10:9.8,face[3]===850?74:73.5]){screw(sx,at(mm),zBody+.0016,o)}}
  return {o,x,y,w,at}
 }
 // Grey lever of the breaker, switched off: it points down.
 function lever(x,y,w,o){
  disc(.0042,w,grey,x,y,zNose-.0022,o,12)
  bevelled(w,.0095,.007,grey,x,y-.0035,zNose+.0035,o,.001)
  box(w,.0018,.002,white,x,y-.0075,zNose+.0072,o)
 }
 function mcb(id,px,top){
  const info=panel.devices[id],poles=info.article==='MC240A'?2:1
  const d=modular(id,px,top,faces[info.article],poles)
  for(let m=0;m<poles;m++)lever(d.x+(m-(poles-1)/2)*.0176,d.at(49.5),.0124,d.o)
  if(poles===2)bevelled(.0176,.0065,.0075,grey,d.x,d.at(56),zNose+.0058,d.o,.001)
  badge(id,d.x,d.at(61),zNose+.0012,d.o)
 }
 function rccb(id,px,top){
  const d=modular(id,px,top,faces.CDA240D,2)
  // Lever on the left, blue test button, label window.
  lever(d.x-.0075,d.at(47),.0118,d.o)
  bevelled(.0125,.0082,.004,testBlue,d.x+.0082,d.at(35),zNose+.002,d.o,.0009)
  box(.0012,.0046,.0012,white,d.x+.0082,d.at(35.2),zNose+.0046,d.o);box(.0046,.0012,.0012,white,d.x+.0082,d.at(33.3)+.0002,zNose+.0046,d.o)
  badge(id,d.x+.001,d.at(59.5),zNose+.0016,d.o)
 }
 mcb('QF1',676,575)
 for(const [i,px] of [676,718,760,802].entries())mcb('QF'+(2+i),px,869)
 rccb('QD1',844,869)
 for(const [i,px] of [928,970,1012,1054].entries())mcb('QF'+(6+i),px,869)
 rccb('QD2',676,1161);mcb('QF10',760,1161);rccb('QD3',802,1161)
 for(const [i,px] of [886,928,970,1012,1054].entries())mcb('QF'+(11+i),px,1161)
 rccb('QD4',676,1453);mcb('QF16',760,1453);mcb('QF17',802,1453);rccb('QD5',844,1453)
 for(const [i,px] of [928,970,1012].entries())mcb('QF'+(18+i),px,1453)

 // Voltage relay RBUZ D2-63 with its lit display.
 const screen=document.createElement('canvas');screen.width=256;screen.height=170
 const d2=screen.getContext('2d');d2.fillStyle='#10161a';d2.fillRect(0,0,256,170);d2.fillStyle='#eaf6ff';d2.shadowColor='#bfe4ff';d2.shadowBlur=8
 // Seven segments a to g.
 for(const [i,on] of ['abged','abgcd','abcdef'].entries()){
  const x=22+i*76,seg={a:[x+8,26,44,13],g:[x+8,78,44,13],d:[x+8,130,44,13],f:[x,34,13,48],b:[x+47,34,13,48],e:[x,86,13,48],c:[x+47,86,13,48]}
  for(const k of on)d2.fillRect(...seg[k])
 }
 const screenMap=new T.CanvasTexture(screen);screenMap.colorSpace=T.SRGBColorSpace
 {
  const d=modular('KV1',760,573,faces['D2-63'],2)
  add(new T.PlaneGeometry(.0252,.017),new T.MeshBasicMaterial({map:screenMap,toneMapped:false}),d.x-.0022,d.at(29),zNose+.0018,d.o)
  for(const [dx,mm,s] of [[-.0082,45,'−'],[.0082,45,'+'],[-.0082,53.5,'≡'],[.0082,53.5,'i']]){
   bevelled(.0095,.0062,.0022,white,d.x+dx,d.at(mm),zNose+.0011,d.o,.0007)
   label(tile(96,62,()=>{fill('#f4f5f3',0,0,96,62,14);text(s,48,33,44,'#23282c',400,'center')}),.0085,.0055,d.x+dx,d.at(mm),zNose+.0025,d.o)
  }
  badge('KV1',d.x,d.at(39.6),zNose+.0031,d.o)
 }
 // Distribution blocks EKF: one big terminal above, outputs below, a smoked cover.
 for(const [id,px] of [['XT1',845],['XT2',929]]){
  const o=device(id),x=X(px+41),y=Y(673),w=81*K,h=164*K
  bevelled(w,h,.037,white,x,y,zRail+.0185,o,.001)
  bevelled(w-.002,h-.014,.009,cover,x,y,zRail+.0415,o,.0012)
  label(faces['plc-kbr80'],w-.0006,h-.0004,x,y,zRail+.0468,o)
  screw(X(px+26),Y(642),zRail+.048,o,.0052)
  for(const dx of [19,41,63])screw(X(px+dx),Y(691),zRail+.048,o,.0028)
  badge(id,x,Y(708),zRail+.0494,o)
 }
 // Earth terminal Hager KN26E: six screws and twenty spring clamps.
 {
  const o=device('XPE1'),w=246*K,h=84*K,x=X(761),y=Y(367)
  bevelled(w,h,.026,green,x,y,zRail+.013,o)
  label(part(peName,0,150),w,58*K,x,Y(355),zRail+.0262,o)
  for(let i=0;i<6;i++)screw(X(669+i*36.6),Y(346),zRail+.027,o,.003)
  for(const px of [648,874])bevelled(18*K,34*K,.006,dark,X(px),Y(345),zRail+.028,o)
  bevelled(w,24*K,.008,yellow,x,Y(397),zRail+.029,o)
  label(pePush,w-.002,22*K,x,Y(397),zRail+.0332,o)
  label(badges.XPE1??=pill('XPE1','#ffe14d',150,62,'#a98f14'),.017,.0068,X(761),Y(424),zRail+.02,o)
 }
 // Five neutral terminals Hager KN06N.
 for(let i=0;i<5;i++){
  const id='XN'+(i+1),o=device(id),px=[638,744,849,954,1060][i],x=X(px+35),w=70*K
  bevelled(w,85*K,.026,blue,x,Y(1717),zRail+.013,o)
  label(nName,w-.001,46*K,x,Y(1724),zRail+.0262,o)
  bevelled(w,26*K,.008,white,x,Y(1688),zRail+.029,o)
  label(nPush,w-.001,24*K,x,Y(1688),zRail+.0332,o)
  screw(x,Y(1739),zRail+.027,o,.0036)
  for(const dx of [-25,25])box(14*K,36*K,.002,dark,x+dx*K,Y(1739),zRail+.027,o)
  label(badges[id]??=pill(id,'#ffe14d',116,62,'#a98f14'),.0128,.0068,x,Y(1753),zRail+.0285,o)
 }
 // Combs Hager KDN163A under the breakers.
 for(const [x0,x1,py] of [[683,838,1068],[935,1090,1068],[893,1090,1360],[767,838,1652],[935,1048,1652]])bevelled((x1-x0)*K,18*K,.006,white,X((x0+x1)/2),Y(py),zRail+.024)

 // ---------- Wires along the traces of the diagram, points in diagram pixels.
 function wire(points,z,material,r=.0019){
  const p=points.map(([px,py,dz=0])=>V(X(px),Y(py),z+dz)),path=new T.CurvePath();let from=p[0],bends=0
  for(let i=1;i<p.length;i++){
   if(i===p.length-1){path.add(new T.LineCurve3(from,p[i]));break}
   const a=p[i].clone().sub(from),b=p[i+1].clone().sub(p[i]),d=Math.min(.0075,a.length()*.49,b.length()*.49)
   const start=p[i].clone().addScaledVector(a.normalize(),-d),end=p[i].clone().addScaledVector(b.normalize(),d)
   path.add(new T.LineCurve3(from,start));path.add(new T.QuadraticBezierCurve3(start,p[i],end));from=end;bends++
  }
  // Straight runs take two rings, bends eight.
  for(const curve of path.curves){const n=curve.isLineCurve3?1:6;add(new T.TubeGeometry(curve,n,r,12,false),material)}
  return path
 }
 // Incoming cable ВВГнг 3×10: it comes through the entry in the top of the box, below it the sheath ends and three wires go on.
 {
  const x=X(911),z=-.0755,top=H/2,end=Y(352)
  const round=(w,d,h,material,y)=>add(new T.CylinderGeometry(1,1,h,28).scale(w,1,d),material,x,y,z)
  round(.0155,.0165,.006,grey,top-.003);round(.0125,.0135,.010,dark,top-.011);round(.0092,.0110,top-.016-end,sheath,(top-.016+end)/2)
 }
 wire([[898,344],[898,502],[697,502],[697,575]],zL,brown,.0024)
 wire([[911,344],[911,502],[739,502],[739,575]],zN,neutral,.0024)
 wire([[923,344],[923,502],[645,502],[645,409]],zPE,earth,.0024)
 // Top loop: to the relay and to the distribution blocks.
 wire([[655,815],[655,512],[781,512],[781,575]],zL,brown)
 wire([[760,512],[871,512],[871,640]],zL,brown)
 wire([[646,815],[646,512],[822,512],[822,575]],zN,neutral)
 wire([[800,512],[955,512],[955,640]],zN,neutral)
 // Under row 1: outputs of the input breaker and the relay.
 wire([[697,785],[697,815],[655,815]],zL,brown);wire([[739,785],[739,815],[646,815]],zN,neutral)
 wire([[781,787],[781,815],[700,815]],zL,brown);wire([[823,787],[823,815],[700,815]],zN,neutral)
 // Outputs of XT1 and XT2, the upper bus and the right hand risers.
 for(const px of [864,886,908])wire([[px,725],[px,815],[px-22,815]],zL,brown)
 for(const px of [948,970,992])wire([[px,725],[px,815],[px+22,815]],zN,neutral)
 wire([[690,815],[850,815]],zL,brown);wire([[690,815],[930,815]],zN,neutral)
 wire([[842,815],[1203,815],[1203,1400],[697,1400],[697,1356]],zL,brown)
 wire([[926,815],[1210,815],[1210,1400],[1180,1400]],zN,neutral)
 // Row 2.
 for(const [px,z,m] of [[865,zL,brown],[907,zN,neutral]])wire([[px+22,815],[px,815],[px,869]],z,m)
 wire([[697,1063],[697,1106],[655,1106],[655,815]],zL,brown)
 wire([[697,1106],[949,1106],[949,1063]],zL,brown);wire([[865,1063],[865,1106],[887,1106]],zL,brown)
 wire([[1210,1070],[1210,1106],[646,1106],[646,815]],zN,neutral);wire([[907,1063],[907,1106],[885,1106]],zN,neutral)
 // Row 3, fed from the lower side of the same bus.
 wire([[655,1070],[655,1106],[697,1106],[697,1161]],zL,brown);wire([[800,1106],[823,1106],[823,1161]],zL,brown)
 wire([[761,1106],[739,1106],[739,1161]],zN,neutral);wire([[887,1106],[865,1106],[865,1161]],zN,neutral)
 wire([[1203,1150],[1203,1117],[781,1117],[781,1161]],zL,brown)
 wire([[823,1355],[823,1400],[845,1400]],zL,brown);wire([[907,1355],[907,1400],[929,1400]],zL,brown)
 wire([[1210,1365],[1210,1400],[646,1400],[646,1086]],zN,neutral);wire([[865,1355],[865,1400],[843,1400]],zN,neutral)
 // Row 4.
 wire([[719,1400],[697,1400],[697,1453]],zL,brown);wire([[887,1400],[865,1400],[865,1453]],zL,brown)
 wire([[761,1400],[739,1400],[739,1453]],zN,neutral);wire([[929,1400],[907,1400],[907,1453]],zN,neutral)
 // Jumpers L7 and L8 in front of the devices, then the neutrals to the five terminals.
 const zJ=zNose+.004,dip=zBody+.004-zJ
 for(const [a,b] of [[697,781],[865,949]])wire([[a,1652,dip],[a,1640],[a,1614],[b,1614],[b,1640],[b,1652,dip]],zJ,brown)
 for(const px of [697,781,865,949]){const o=new T.CylinderGeometry(.0026,.0026,18*K,8);add(o,sleeve,X(px),Y(1651),zNose+.002)}
 wire([[646,1385],[646,1664],[645,1664],[645,1675]],zN,neutral)
 wire([[646,1600],[646,1666],[750,1666],[750,1675]],zN,neutral)
 wire([[739,1647],[739,1662],[960,1662],[960,1675]],zN,neutral,.0021);wire([[855,1662],[855,1675]],zN,neutral)
 wire([[907,1647],[907,1657],[1066,1657],[1066,1675]],zN,neutral)

 // Ferrules where a wire enters a terminal, then the yellow tags.
 const ferrule=(px,py,z)=>add(new T.CylinderGeometry(.0027,.0027,17*K,9),black,X(px),Y(py),z)
 for(const [py,list] of [[567,[[697,zL],[739,zN]]],[565,[[781,zL],[822,zN]]],[583,[[871,zL],[955,zN]]],[779,[[697,zL],[739,zN],[781,zL],[823,zN]]],
  [860,[[865,zL],[907,zN]]],[1071,[[697,zL],[865,zL],[907,zN],[949,zL]]],[1152,[[697,zL],[739,zN],[781,zL],[823,zL],[865,zN]]],
  [1363,[[697,zL],[823,zL],[865,zN],[907,zL]]],[1445,[[697,zL],[739,zN],[865,zL],[907,zN]]],[1655,[[739,zN],[907,zN]]],
  [1667,[[645,zN],[750,zN],[855,zN],[960,zN],[1066,zN]]],[419,[[645,zPE]]]])for(const [px,z] of list)ferrule(px,py,z)
 for(const px of [864,886,908,948,970,992])ferrule(px,763,px<920?zL:zN)
 for(const [s,px,py] of [['PE',645,444],['L1',697,542],['N1',739,542],['L2',781,540],['N2',822,540],['L3',871,547],['N3',955,547],
  ['L3',864,789],['L3',886,789],['L3',908,789],['N3',948,789],['N3',970,789],['N3',992,789],['L3',865,835],['N3',907,835],
  ['L3',697,1127],['N3',739,1127],['L3',823,1127],['N3',865,1127],['L3',697,1419],['N3',739,1419],['L3',865,1419],['N3',907,1419],
  ['L7',697,1630],['L7',781,1630],['L8',865,1630],['L8',949,1630],['N3',646,1640]]){
  const front=s==='L7'||s==='L8'?zNose+.007:s==='PE'?zPE+.004:s[0]==='L'?zL+.0028:zN+.003
  label(tags[s]??=tag(s),16*K,26*K,X(px),Y(py),front)
  // The sleeve of the tag around the wire.
  box(16*K,26*K,.004,yellow,X(px),Y(py),front-.0022)
 }
 // Line numbers next to the breakers.
 const lineTag=(n,px,py)=>{box(35*K,15*K,.0012,white,X(px),Y(py),zBody-.0012);label(groups[n]??=pill('Гр.'+n,'#ffffff',120,52,'#8b97ab'),35*K,15*K,X(px),Y(py),zBody-.0004)}
 for(const [id,info] of Object.entries(panel.devices))if(info.line){
  const i=info.line
  const [px,py]=i<=4?[697+(i-1)*42,839]:i<=8?[949+(i-5)*42,839]:i===9?[781,1394]:i<=14?[907+(i-10)*42,1131]:i<=16?[781+(i-15)*42,1423]:[949+(i-17)*42,1423]
  lineTag(i,px,py)
 }

 // ---------- Heights of the board, blurred twice, 2 mm a point: the light of the hallway makes soft shadows of them.
 const cols=152,lines=312,heights=new Float32Array(cols*lines)
 for(const [owner,byMaterial] of bucket)for(const list of byMaterial.values())for(const geo of list){
  geo.computeBoundingBox();const {min,max}=geo.boundingBox;if(owner===statics&&max.z<zRail+.02)continue
  const deep=(max.z-zBack)/.13,[c0,c1]=[min.x,max.x].map(x=>Math.round((x/W+.5)*cols)),[r0,r1]=[min.y,max.y].map(y=>Math.round((y/H+.5)*lines))
  for(let r=Math.max(r0,0);r<Math.min(r1,lines);r++)for(let k=Math.max(c0,0);k<Math.min(c1,cols);k++)heights[r*cols+k]=Math.max(heights[r*cols+k],deep)
 }
 const blurred=(source,radius)=>{let from=source;for(const [step,count,other,rows] of [[1,cols,cols,lines],[cols,lines,1,cols],[1,cols,cols,lines],[cols,lines,1,cols]]){
  const to=new Float32Array(from.length)
  for(let o=0;o<rows;o++){let sum=0;const at=i=>from[o*other+Math.min(Math.max(i,0),count-1)*step];for(let i=-radius;i<=radius;i++)sum+=at(i);for(let i=0;i<count;i++){to[o*other+i*step]=sum/(2*radius+1);sum+=at(i+radius+1)-at(i-radius)}}
  from=to}return from}
 const [tight,broad]=[blurred(heights,2),blurred(heights,7)],pixels=new Uint8Array(cols*lines*4).map((_,i)=>[tight,broad][i%4]?.[i>>2]*255||0)
 const shade=Object.assign(new T.DataTexture(pixels,cols,lines),{minFilter:T.LinearFilter,magFilter:T.LinearFilter,needsUpdate:true})

 // ---------- Merge and attach.
 function merged(byMaterial){
  const position=[],normal=[],uv=[],ranges=[],materials=[];let start=0
  for(const [material,list] of byMaterial){
   let count=0
   for(const geo of list){
    const flat=geo.index?geo.toNonIndexed():geo
    for(const [out,name] of [[position,'position'],[normal,'normal'],[uv,'uv']])for(const v of flat.attributes[name].array)out.push(v)
    count+=flat.attributes.position.count;flat.dispose();geo.dispose()
   }
   ranges.push([start,count]);materials.push(material);start+=count
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(position,3));geometry.setAttribute('normal',new T.Float32BufferAttribute(normal,3));geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  ranges.forEach(([from,count],i)=>geometry.addGroup(from,count,i))
  return new T.Mesh(geometry,materials)
 }
 const body=merged(bucket.get(statics));body.name='Шасси, рейки и провода';group.add(body)
 for(const owner of owners.values()){
  const mesh=merged(bucket.get(owner));mesh.name=owner.info.title;mesh.userData.panelPart=owner.id;group.add(mesh)
  parts.push({id:owner.id,mesh,label:owner.info.title,line:owner.info.line??null})
 }
 map.needsUpdate=true

 // ---------- Glass door with a thin black frame. Hinges on the left, the side of the entrance door:
 // the open leaf then stays out of the view from the hallway and from the bathroom door.
 const door=new T.Group();door.name='Дверца щитка';door.position.set(-.150,0,.006)
 const frame=new T.MeshStandardMaterial({color:frameColor,roughness:.35,metalness:.6})
 const glass=new T.MeshStandardMaterial({name:'Стекло щитка',color:0x000000,roughness:.06,metalness:0,transparent:true,opacity:.5,depthWrite:false,blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor})
 // The frame goes 10 mm into the opening, so the strip behind it is not seen from the side.
 const bar=(w,h,x,y,d=.022,z=-.005)=>{const o=new T.Mesh(new T.BoxGeometry(w,h,d),frame);o.position.set(x,y,z);door.add(o)}
 const dw=.300,dh=.620,t=.006
 bar(t,dh,t/2,0);bar(t,dh,dw-t/2,0);bar(dw-2*t,t,dw/2,dh/2-t/2);bar(dw-2*t,t,dw/2,-dh/2+t/2)
 const pane=new T.Mesh(new T.BoxGeometry(dw-2*t,dh-2*t,.004),glass);pane.position.set(dw/2,0,0);pane.renderOrder=2;door.add(pane)
 bar(.004,.05,dw-.012,0,.0155,-.00275)
 for(const y of [-.23,.23]){const o=new T.Mesh(new T.CylinderGeometry(.0035,.0035,.035,10),frame);o.position.set(-.001,y,.001);door.add(o)}
 group.add(door)
 // t: 0 closed, 1 open by 95 degrees.
 const open=t=>{door.rotation.y=-Math.min(1,Math.max(0,t))*1.66}

 frame.userData.door=glass.userData.door=true
 return {group,parts,open,door,shade}
}
