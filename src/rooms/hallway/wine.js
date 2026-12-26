// The third section of the wardrobe by the bathroom: a glass door in a black profile, power supplies on top, glass shelves, a rack of triangles below.
// It has no cooling. Bottles lie in pyramids with the neck to the viewer, their places come from rack.js. Sizes: docs/rooms/entryway-hallway.md.
import * as T from 'three'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import {cellar as plan,inCellar} from './light.js'
import {rack,bottles} from './rack.js'
const pi=Math.PI,V=T.Vector3
// Outlines of the bottles in metres from the foot up: [radius, height]. Real sizes: Bordeaux 300 × 76, Burgundy 300 × 82, champagne 320 × 89.
const shapes={
 bordeaux:{r:.0375,tall:.300,cap:.236,label:[.052,.142],line:[[.030,0],[.036,.002],[.0375,.008],[.0375,.188],[.0365,.200],[.031,.212],[.022,.223],[.0163,.233],[.0145,.245],[.0140,.288],[.0140,.2895],[.0152,.2905],[.0152,.2985],[.0140,.300],[.0100,.300]]},
 burgundy:{r:.041,tall:.300,cap:.238,label:[.045,.122],line:[[.032,0],[.039,.002],[.041,.008],[.041,.128],[.0400,.145],[.0360,.166],[.0295,.189],[.0225,.211],[.0172,.232],[.0148,.250],[.0143,.288],[.0143,.2895],[.0155,.2905],[.0155,.2985],[.0142,.300],[.0100,.300]]}
}
// kind: shape, colour of the glass, how much it hides, the wine, the capsule, the label.
const wines={
 red:{shape:'bordeaux',glass:0x0d1a0b,hide:.80,wine:0x2a0408,cap:0x5e1019,label:0},
 dark:{shape:'bordeaux',glass:0x0d1a0b,hide:.80,wine:0x2a0408,cap:0x17171a,label:0},
 gold:{shape:'bordeaux',glass:0x0e1f10,hide:.80,wine:0x8f7c3a,cap:0xb08d4c,label:3},
 noir:{shape:'burgundy',glass:0x1b1206,hide:.80,wine:0x3d060a,cap:0x17171a,label:1},
 cream:{shape:'burgundy',glass:0x2c3310,hide:.34,wine:0x8f7426,cap:0xd8c9a6,label:2}
}

export function buildWine({mesh,box,as,inside,hinge,grain,material,materials,g:root,west,face,h,gap,x0,x1,gripTop,changed}){
 const {oak,metal,seam,tape,steel,clay,brass}=materials,{left:L,right:R,base,middle,ceiling,front,rear}=plan,back=1.602,near=1.900,wall=.010,board=.016,group=new T.Group()
 const instanced=[],dark=material('Тёмная задняя стенка',0x3a3129,.62),black=material('Чёрный профиль витрины',0x0e0e0f,.42,.2)
 const wood=[],profile=[],strips=[],cube=(a,b,c,d,e,f)=>new T.BoxGeometry(b-a,d-c,f-e).translate((a+b)/2,(c+d)/2,(e+f)/2)
 const plank=(a,b,c,d,e,f,along,k)=>wood.push(grain(cube(a,b,c,d,e,f).toNonIndexed(),along,k*.37%2.7,k*.53%1.9,.94+.12*(k*.71%1)))
 // A board of walnut with the strip sunk 5 mm into its lower side.
 const lit=(a,b,y,z,k,open=0)=>{
  const w=.007;if(!open)plank(a,b,y-.006,y,back+.008,near,'x',k);plank(a,b,y-board,y-.006,back+.008,z-w,'x',k);plank(a,b,y-board,y-.006,z+w,near,'x',k)
  profile.push(cube(a,b,y-.0100,y-.0061,z-w,z+w),cube(a,b,y-board+.0004,y-.0100,z-w,z-w+.0014),cube(a,b,y-board+.0004,y-.0100,z+w-.0014,z+w));strips.push(cube(a+.002,b-.002,y-.0112,y-.0102,z-w+.0014,z+w-.0014))
 }
 as('hall-wine',()=>{
  // Walnut inside, a dark back.
  plank(L-wall,L,h[0],h[1]-.004,back,near+.010,'y',1);plank(R,R+wall,h[0],h[1]-.004,back,near+.010,'y',2);plank(L,R,h[1]-.018,h[1]-.004,back,near,'x',3)
  box(L,R,h[0],h[1]-.018,back,back+.0075,dark,'Задняя стенка витрины')
  // Tiers: horizontal boards with a strip in both faces at the front edge, slanted boards between them, mitred at the ends.
  const glow=(y,z)=>{const w=.007;plank(L,R,y-.006,y,back+.0075,z-w,'x',y*90);plank(L,R,y-.006,y,z+w,near,'x',y*90)
   profile.push(cube(L,R,y-.0060,y-.0004,z-w,z-w+.0014),cube(L,R,y-.0060,y-.0004,z+w-.0014,z+w));strips.push(cube(L+.002,R-.002,y-.0060,y-.0042,z-w+.0014,z+w-.0014))}
  plank(L,R,h[0],base-.006,back+.0075,near,'x',4);glow(base,plan.up)
  for(let k=1;k<rack.tiers;k++){const y=base+rack.step*k;lit(L,R,y,front,6+k,.006);glow(y,plan.up)}
  const {half,height,slope,cut}=rack
  rack.downs.forEach((down,k)=>{for(const side of [-1,1]){
   const points=[[0,0],[cut,0],[half,height-cut*Math.tan(slope)],[half,height]].map(([x,y])=>new T.Vector2(side*(x-half),down?height-y:y)),turn=side*(down?1:-1)*(pi/2-slope)
   // The grain runs along the board: turned upright for the picture, then back.
   const o=new T.ExtrudeGeometry(new T.Shape(points),{depth:near-back-.0075,bevelEnabled:false}).rotateZ(-turn)
   wood.push(grain(o,'y',k*.37+side*.21,k*.53,.97+.05*side).rotateZ(turn).translate((L+R)/2,base+rack.step*k,back+.0075))
  }})
  lit(L,R,middle,front,31);lit(L,R,ceiling+board,rear,32)
  mesh(mergeGeometries(wood),oak,0,0,0,'Орех витрины')
  // Glass shelves 8 mm: a clear sheet, a greenish edge, the strip holds them from behind.
  const sheet=inCellar(new T.MeshStandardMaterial({name:'Стеклянная полка',color:0x0d1a16,roughness:.05,transparent:true,opacity:.14,depthWrite:false}),'shelf'),edge=material('Кромка стекла',0x5f9a86,.18)
  for(const y of plan.shelves){
   const o=box(L+.001,R-.001,y-.008,y,back+.026,near-.0035,sheet,'Стеклянная полка');o.renderOrder=3
   box(L+.001,R-.001,y-.0078,y-.0002,near-.0034,near-.0024,edge,'Кромка полки')
   profile.push(cube(L,R,y-.0095,y+.003,back+.008,back+.012),cube(L,R,y-.0095,y-.0082,back+.012,back+.034),cube(L,R,y-.0170,y-.0095,back+.026,back+.0275),cube(L,R,y-.0170,y-.0095,back+.0125,back+.014));strips.push(cube(L+.002,R-.002,y-.0125,y-.0108,back+.014,back+.026))
  }
  mesh(mergeGeometries(profile),black,0,0,0,'Профиль ленты');mesh(mergeGeometries(strips),tape,0,0,0,'Лента витрины')
 })

 // --- bottles ---
 const glassware=(kind,color,opacity)=>inCellar(new T.MeshStandardMaterial({name:'Стекло бутылки',color,roughness:.07,transparent:true,opacity}),kind)
 const smooth=(line,n,bend=.12)=>{const c=new T.CatmullRomCurve3(line.map(([r,y])=>new V(r,y,0)),false,'catmullrom',bend);return c.getPoints(n).map(p=>new T.Vector2(Math.max(p.x,0),p.y))}
 const turned=(line,n=36,step=30)=>new T.LatheGeometry(line,n)
 // The wine stands level: the point of the glass above it goes down to it. up: the way up in the axes of the bottle.
 const filled=(line,up,level,n=36)=>{const o=turned([new T.Vector2(0,line[0].y+.004),...line.map(p=>new T.Vector2(Math.max(p.x-.0026,.0004),p.y))],n),{position:p}=o.attributes,q=new V();for(let i=0;i<p.count;i++){q.fromBufferAttribute(p,i);const over=q.dot(up)-level;if(over>0)q.addScaledVector(up,-over);p.setXYZ(i,q.x,q.y,q.z)}o.computeVertexNormals();return o}
 const labels=drawLabels(),paper=inCellar(Object.assign(new T.MeshStandardMaterial({map:labels,roughness:.85,name:'Этикетка'}),{}),'paper')
 const label=(shape,k)=>{const {r,label:[a,b]}=shapes[shape],arc=1.95,o=new T.CylinderGeometry(r+.0003,r+.0003,b-a,12,1,true,-arc/2,arc).translate(0,(a+b)/2,0),{uv}=o.attributes;for(let i=0;i<uv.count;i++)uv.setXY(i,(k%2+uv.getX(i))/2,1-(k>>1)/2-(1-uv.getY(i))/2);return o}
 // Bottles lie with the foot at the back. Glass is round, so only the label turns.
 const laid=new T.Quaternion().setFromAxisAngle(new V(1,0,0),pi/2),frame=new T.Matrix4()
 const lying=bottles.map(({kind,x,y},i)=>({kind,at:new V(x,y,rack.foot),turn:laid,label:laid.clone().multiply(new T.Quaternion().setFromAxisAngle(new V(0,1,0),pi+.9*Math.sin(i*2.7)))}))
 const many=(geometry,m,list,name,order=0)=>{if(!list.length)return;const o=new T.InstancedMesh(geometry,m,list.length);list.forEach(({at,turn},i)=>o.setMatrixAt(i,frame.compose(at,turn,new V(1,1,1))));o.renderOrder=order;o.name=name;o.instanceMatrix.needsUpdate=true;o.computeBoundingSphere();o.computeBoundingBox();place(o);instanced.push(o);return o}
 const place=o=>{const own=mesh(new T.BufferGeometry(),dark);const parent=own.parent;parent.remove(own);adopt(own,o);parent.add(o)}
 const adopt=(from,to)=>{changed(from,to)}
 as('hall-wine-rack',()=>{
  for(const [kind,{shape,glass,hide,wine,cap,label:k}] of Object.entries(wines)){
   const line=smooth(shapes[shape].line,20),{r,cap:from}=shapes[shape],all=lying.filter(o=>o.kind===kind),juice=inCellar(new T.MeshStandardMaterial({name:'Вино',color:wine,roughness:.25}),'wine')
   many(filled(line,new V(0,0,-1),r*.62,20),juice,all,'Вино')
   many(turned(line,26),glassware('bottle',glass,hide),all,'Бутылка',1)
   const neck=line.filter(p=>p.y>=from);many(turned([new T.Vector2(neck[0].x+.0002,from-.0015),...neck.map(p=>new T.Vector2(p.x+.0005,p.y)),new T.Vector2(0,neck.at(-1).y+.0006)],26),inCellar(new T.MeshStandardMaterial({name:'Капсула',color:cap,roughness:.36,metalness:kind==='gold'?.55:.15}),'cap'),all,'Капсула')
   many(label(shape,k),paper,all.map(o=>({at:o.at,turn:o.label})),'Этикетка')
  }
 })

 // --- glasses, a decanter, two things ---
 as('hall-wine-glass',()=>{
  const clear=inCellar(new T.MeshStandardMaterial({name:'Бокал',color:0x000000,roughness:.03,transparent:true,opacity:1,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor}),'clear')
  const foot=[[.0,.0035],[.010,.0036],[.034,.0016],[.036,.0008]].map(([r,y])=>[r,y]),stem=(y)=>[[.0062,.010],[.0040,.022],[.0034,.050],[.0036,y-.012],[.0068,y-.003]]
  const outline=(bowl,y)=>smooth([...foot.toReversed(),...stem(y),...bowl],72,.5)
  const kinds={
   red:turned(outline([[.022,.094],[.036,.112],[.0435,.140],[.0425,.170],[.0375,.200],[.0335,.226]],.092),44),
   balloon:turned(outline([[.026,.090],[.044,.106],[.0535,.132],[.0510,.162],[.0425,.190],[.0365,.214]],.088),44),
   flute:turned(outline([[.012,.092],[.022,.114],[.0285,.146],[.0280,.180],[.0245,.232]],.090),36)
  },spots={red:[],balloon:[],flute:[]},put=(kind,x,y,z)=>spots[kind].push({at:new V(x,y+.0003,z),turn:new T.Quaternion()})
  const [low,high]=plan.shelves,m=(L+R)/2
  for(const u of [-.195,-.065,.065,.195])put('red',m+u,low,1.800+(u*u>.01?.012:-.012))
  put('balloon',m+.075,middle,1.775);put('balloon',m+.198,middle,1.805)
  for(const u of [-.205,-.125,-.045])put('flute',m+u,high,1.790+(u===-.125?.030:0))
  for(const k in kinds)many(kinds[k],clear,spots[k],'Бокал',4)
  // The decanter with a little wine in it.
  const body=smooth([[.050,0],[.088,.004],[.0960,.018],[.086,.040],[.055,.066],[.028,.092],[.0185,.120],[.0170,.165],[.0215,.200],[.0390,.236]],72,.5),at=[m-.150,middle+.0003,1.775]
  const o=mesh(turned(body,56),clear,...at,'Декантер');o.renderOrder=4
  mesh(filled(body.filter(p=>p.y<.05),new V(0,1,0),.027),inCellar(new T.MeshStandardMaterial({name:'Вино в декантере',color:0x2f0509,roughness:.12}),'wine'),...at,'Вино')
  // A clay vase and a low brass bowl for corks.
  const vase=smooth([[.030,0],[.046,.010],[.058,.050],[.052,.095],[.028,.128],[.022,.142],[.026,.152]],44,.5);mesh(turned([new T.Vector2(0,0),...vase,new T.Vector2(.022,.150),new T.Vector2(.019,.138),new T.Vector2(0,.125)],48),clay,m+.175,high+.0003,1.79,'Ваза')
  const bowl=[[0,.002],[.024,0],[.040,.010],[.054,.034],[.058,.052],[.0562,.052],[.052,.034],[.038,.012],[0,.006]].map(q=>new T.Vector2(...q));mesh(turned(bowl,48),brass,m+.062,high+.0003,1.80,'Латунная чаша')
  const cork=[];for(const [u,v,w,t] of [[-.014,-.010,.016,.3],[.016,.006,.016,1.4],[-.002,.018,.024,2.3],[.006,-.018,.026,.9]])cork.push(new T.CylinderGeometry(.0115,.0115,.044,14).rotateZ(pi/2).rotateY(t).translate(m+.062+u,high+w,1.80+v));mesh(mergeGeometries(cork),material('Пробка',0xb58a5c,.9),0,0,0,'Пробки')
 })

 // --- power supplies of all strips: three Mean Well XLG-100-24-A, 140 × 63 × 32 mm, on two rails behind a cover ---
 const low=ceiling+board,upper=h[1]-.018
 const supplies=[]
 as('hall-supply',()=>{
  const white=material('Корпус блока питания',0xd9dadb,.38,.35),wire=material('Провод',0x101011,.55),clip=material('Рейка блоков питания',0xa9abad,.35,.8),grey=material('Клеммная коробка',0xb4b7b9,.6),s0=back+.0075,rail=s0+.007
  const xs=[L+.085,L+.225,L+.365],y=low+.142,print=drawPlate(),plate=inCellar(new T.MeshStandardMaterial({map:print,roughness:.5,name:'Шильдик',polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}),'paper')
  for(const v of [-.067,.067])box(L+.030,R-.030,y+v-.009,y+v+.009,s0,rail,clip,'Рейка блоков питания')
  const cables=[],cable=(points,r=.0034)=>cables.push(new T.TubeGeometry(new T.CatmullRomCurve3(points.map(q=>new V(...q))),34,r,8)),z=rail+.016
  xs.forEach((x,i)=>{
   supplies.push(['PS'+(i+1),box(x-.0315,x+.0315,y-.062,y+.062,rail,rail+.032,white,'Блок питания '+(i+1),.002)])
   for(const v of [-1,1]){box(x-.0285,x+.0285,y+v*.070-.001-(v<0?0:.008),y+v*.070+.001+(v<0?.008:0),rail,rail+.002,white,'Лапка блока питания');for(const u of [-.020,.020])mesh(new T.CylinderGeometry(.0036,.0036,.0024,14).rotateX(pi/2),steel,x+u,y+v*.0665,rail+.003,'Винт')
    mesh(new T.CylinderGeometry(.0068,.0068,.012,16),wire,x,y+v*.068,z,'Ввод кабеля')}
   mesh(new T.PlaneGeometry(.054,.112),plate,x,y,rail+.0326,'Шильдик '+(i+1))
   // Mains come from the box on the right along the top, 24 V leaves through the shelf below.
   const over=upper-.016-i*.009;cable([[x,y+.072,z],[x,over-.012,z],[x+.014,over,z],[R-.075,over,z],[R-.058+i*.012,over-.014,z],[R-.058+i*.012,y+.062,z]])
   cable([[x,y-.072,z],[x-.004,low+.034,z],[x-.010,low+.012,z-.004],[x-.010,low+.0004,z-.006]],.0038)
  })
  box(R-.082,R-.016,y-.040,y+.062,rail,rail+.034,grey,'Клеммная коробка',.003);cable([[R-.049,y-.040,z],[R-.049,low+.030,z],[R-.044,low+.0004,z-.004]],.0046)
  mesh(mergeGeometries(cables),wire,0,0,0,'Провода блоков питания')
 })
 // The cover with slots for air lifts off.
 const cover=as('hall-wine-power',()=>{
  const w=R-L-.003,t=upper-low-.003,s=new T.Shape([[-w/2,-t/2],[w/2,-t/2],[w/2,t/2],[-w/2,t/2]].map(q=>new T.Vector2(...q)))
  for(const v of [-.088,.088])for(let i=-11;i<=11;i++){const q=new T.Path(),x=i*.021,r=.0022,k=.020;q.absarc(x,v+k-r,r,0,pi,false);q.absarc(x,v-k+r,r,pi,2*pi,false);q.closePath();s.holes.push(q)}
  return mesh(new T.ExtrudeGeometry(s,{depth:.002,bevelEnabled:false,curveSegments:5}),black,(L+R)/2,(low+upper)/2,1.872,'Съёмная крышка')
 })

 // --- the door: a black profile of 20 mm, smoked glass, the grip is a groove in the stile by the seam ---
 const door=as('hall-wine',()=>hinge(x0,face,()=>{
  const a=x0+gap,b=x1-gap,z=face-.022,s=.020,[y0,y1]=h,bars=[cube(a,a+s,y0,y1,z,face),cube(b-s,b,gripTop,y1,z,face),cube(a+s,b-s,y1-s,y1,z,face),cube(a+s,b-s,y0,y0+s,z,face)]
  // Below the grip line the stile is 8 mm wide in front, behind it lies the floor of the groove, 14 mm deep.
  bars.push(cube(b-s,b-.012,y0,gripTop,z,face),cube(b-.012,b,y0,gripTop,z,z+.008));mesh(mergeGeometries(bars),black,0,0,0,'Рама стеклянной двери')
  const o=box(a+s-.002,b-s+.002,y0+s-.002,y1-s+.002,face-.014,face-.009,inCellar(new T.MeshStandardMaterial({name:'Стекло витрины',color:0x000000,roughness:.05,transparent:true,opacity:.16,depthWrite:false,blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor}),'door'),'Стекло витрины');o.renderOrder=6
 }))
 // For files: every bottle as a piece of its own.
 let copies;const asFile=on=>{
  if(on&&!copies)copies=instanced.map(o=>{const list=[],m=new T.Matrix4();for(let i=0;i<o.count;i++){o.getMatrixAt(i,m);list.push(o.geometry.clone().applyMatrix4(m))}const copy=new T.Mesh(mergeGeometries(list),o.material);copy.name=o.name;o.parent.add(copy);return copy})
  instanced.forEach((o,i)=>{o.visible=!on;if(copies)copies[i].visible=on})
 }
 const rest=cover.position.clone()
 return {door,cover,supplies,asFile,lift:t=>{const k=T.MathUtils.smoothstep(t,0,.35),q=T.MathUtils.smoothstep(t,.3,1);cover.position.set(rest.x,rest.y,rest.z+.030*k+.10*q);cover.position.y-=.42*q;cover.visible=t<.985}}
}

// Four labels of our own in one picture, names say only the kind of wine.
function drawLabels(){
 const n=512,canvas=document.createElement('canvas');canvas.width=canvas.height=n*2;const x=canvas.getContext('2d')
 ;[['ROSSO','riserva · 2019','#efe8d8','#5a1520','№ 7'],['PINOT NOIR','vieilles vignes · 2020','#f3efe6','#20242b','№ 12'],['BLANC','sur lie · 2022','#f2eee0','#8c7434','№ 4'],['BRUT','blanc de blancs','#1d2320','#c9ae72','№ 1']].forEach(([name,more,paper,ink,number],k)=>{
  x.save();x.translate(k%2*n,(k>>1)*n);x.fillStyle=paper;x.fillRect(0,0,n,n);x.strokeStyle=x.fillStyle=ink;x.textAlign='center'
  x.lineWidth=5;x.strokeRect(30,34,n-60,n-68);x.lineWidth=2;x.strokeRect(42,46,n-84,n-92)
  // The mark: hills in thin lines.
  x.lineWidth=5;for(let j=0;j<4;j++){x.beginPath();for(let i=0;i<=60;i++){const u=i/60,y=188+j*17-46*Math.exp(-(((u-.36-.05*j)/.13)**2))-32*Math.exp(-(((u-.66+.03*j)/.11)**2));x[i?'lineTo':'moveTo'](120+u*(n-240),y)}x.stroke()}
  x.font='500 34px Georgia,serif';x.fillText(number,n/2,112);x.font=`600 ${name.length>6?58:86}px Georgia,serif`;x.fillText(name,n/2,342);x.font='italic 34px Georgia,serif';x.fillText(more,n/2,396);x.fillRect(n/2-46,424,92,4);x.restore()
 })
 return Object.assign(new T.CanvasTexture(canvas),{colorSpace:T.SRGBColorSpace,anisotropy:8})
}
// The plate of the power supply by the data sheet of the maker.
function drawPlate(){
 const canvas=document.createElement('canvas');canvas.width=256;canvas.height=512;const x=canvas.getContext('2d');x.fillStyle='#e9eaea';x.fillRect(0,0,256,512);x.save();x.translate(128,256);x.rotate(-pi/2);x.textAlign='center'
 x.fillStyle='#b8322a';x.fillRect(-236,-112,92,60);x.fillStyle='#fff';x.font='700 34px Arial';x.fillText('MW',-190,-70);x.fillStyle='#17181a';x.font='700 44px Arial';x.fillText('XLG-100-24-A',52,-66)
 x.font='500 24px Arial';x.textAlign='left';['INPUT 100–305 V~  50/60 Hz','OUTPUT 24 V ⎓  4 A  96 W','IP67   tc 90 °C   SELV'].forEach((t,i)=>x.fillText(t,-226,2+i*36));x.fillRect(-236,-34,472,3);x.restore()
 return Object.assign(new T.CanvasTexture(canvas),{colorSpace:T.SRGBColorSpace,anisotropy:8})
}
