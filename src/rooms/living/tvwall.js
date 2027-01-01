// The wall of split stone with its niche and the television. The stone is built here from the table and the maps of scripts/blender/tvwall.py:
// ribs 19 mm wide with broken faces and sawn grooves between them, one continuous relief over the front, both corners and both ends.
import * as T from 'three'
import {chance,suede} from '../soft.js'
import {load,unzip} from '../../retry.js'
import {stone} from './light.js'
const pi=Math.PI,top=2.6
// The atlas of scripts/blender/tvwall.py: 16 ribs, each 1.35 m long and shaped every 15 mm. Metres here, millimetres there.
const VARIANTS=16,ROWS=90,STEP=.015,PITCH_MM=25.997,DEPTH=.0125,CORNER=.013,WALL=2.897,GLASS=3.2645
// The reveal of the niche: how far it starts from the ends of the wall and how deep the edges of the stone turn in.
const INSET=.068,TURN=.030

export async function tvwall({mesh,box,as,mechanism,actions,toggle,make,pure,seam,black,tape,lit,screenMap,files,kit}){
 const [p0,p1]=stone.x,face=stone.face,[n0,n1]=stone.niche
 const phone=matchMedia('(max-width:900px)').matches
 const [table,colour,relief]=await Promise.all([load(files.splitShape).then(unzip).then(data=>new Int16Array(data)),kit.texture(files.splitColor),kit.texture(files.splitNormal)])
 for(const map of [colour,relief]){
  map.wrapT=T.RepeatWrapping;map.anisotropy=8
  // A phone holds a quarter of the texels.
  if(phone){const small=Object.assign(document.createElement('canvas'),{width:512,height:1024});small.getContext('2d').drawImage(map.image,0,0,512,1024);map.image=small}
 }
 colour.colorSpace=T.SRGBColorSpace

 // The plan of the stone as one line: from the wall along the right end, round the corner, across the front, round and along the left end up to the frame of the window.
 const front=face-.007,end=WALL-front-CORNER,arc=pi/2*CORNER,across=p1-p0-2*CORNER,length=2*(end+arc)+across+GLASS-WALL
 const plan=s=>{
  if(s<end)return [p1,WALL-s,1,0]
  if(s<end+arc){const a=(s-end)/CORNER;return [p1-CORNER+CORNER*Math.cos(a),front+CORNER-CORNER*Math.sin(a),Math.cos(a),-Math.sin(a)]}
  if(s<end+arc+across)return [p1-CORNER-(s-end-arc),front,0,-1]
  if(s<end+2*arc+across){const a=pi/2+(s-end-arc-across)/CORNER;return [p0+CORNER+CORNER*Math.cos(a),front+CORNER-CORNER*Math.sin(a),Math.cos(a),-Math.sin(a)]}
  return [p0,front+CORNER+(s-end-2*arc-across),-1,0]
 }
 // A rib stands exactly on each corner, 60 pitches lie between them; the niche begins in the middle of a groove.
 const pitch=(across+arc)/60,first=end+arc/2,from=end+arc+INSET-CORNER,to=end+arc+across-INSET+CORNER
 const ribs=[];for(let k=-7;k<=84;k++){const s=first+k*pitch;if(s+pitch/2>0&&s-pitch/2<length)ribs.push({k,s,v:(k*7+112+Math.floor(chance(k*3.7)*3))%VARIANTS,off:Math.floor(chance(k*11.3+5)*ROWS),niche:s>from&&s<to})}
 const rows=[.002,n0,n1,top-.002];for(let y=STEP*(phone?2:1);y<top-.006;y+=STEP*(phone?2:1))rows.push(y);rows.sort((a,b)=>a-b)
 // One row of a rib: millimetres from its left side and depth, [groove, edge, inner, inner, edge, groove].
 const profile=(rib,y)=>{
  const t=(y/STEP+rib.off)%ROWS,i=Math.floor(t),f=t-i,a=(rib.v*ROWS+i)*6,b=(rib.v*ROWS+(i+1)%ROWS)*6,[l,r,...z]=[0,1,2,3,4,5].map(c=>(table[a+c]*(1-f)+table[b+c]*f)/1000)
  const x=[l-.45,l+.55,l+(r-l)*.34,l+(r-l)*.66,r-.55,r+.45],h=[-DEPTH,...z.map(v=>v/1000),-DEPTH]
  return x.map((mm,c)=>({mm,h:h[c],s:Math.min(Math.max(rib.s-pitch/2+mm/PITCH_MM*pitch,0),length)}))
 }
 const point=(s,h,y)=>{const [x,z,nx,nz]=plan(s);return [x+nx*h,y,z+nz*h]}
 // The television hangs in front of the ribs and throws a soft shadow on them, the deeper below it, where no strip reaches.
 const wide=1.2379,high=.7088,mid=1.551,cx=(p0+p1)/2
 const shadow=(x,y)=>{const a=Math.max(Math.abs(x-cx)-wide/2+.006,0),b=y<mid?Math.max(mid-high/2-y,0)*.45:Math.max(y-mid-high/2+.004,0)*1.6;return 1-.52*Math.exp(-Math.hypot(a,b)/.016)}
 const build=(position,uv,color,index)=>{const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(position,3));if(uv)g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));if(color)g.setAttribute('color',new T.Float32BufferAttribute(color,3));g.setIndex(index);g.computeVertexNormals();return g}
 const ribbed=()=>{
  const position=[],uv=[],color=[],index=[],at=[]
  for(const rib of ribs){
   const spans=rib.niche?[rows.filter(y=>y<=n0),rows.filter(y=>y>=n1)]:[rows]
   // Tiles of six ribs and 600 mm: the stone of each has its own tone, a corner tile turns round the corner whole.
   const column=Math.floor((rib.k+3)/6),slide=chance(column*5.3)*.6
   for(const span of spans){const start=position.length/3
    for(const y of span){
     const tile=Math.floor((y+slide)/.6),tone=1+(chance(column*13.1+tile*7.7)-.5)*.26,warm=(chance(column*3.9+tile*17.3)-.5)*.05
     profile(rib,y).forEach(({mm,h,s},c)=>{
      const q=point(s,h,y);at.push(s);position.push(...q);uv.push((rib.v+mm/PITCH_MM)/VARIANTS,(y/STEP+rib.off)/ROWS)
      let ao=c===0||c===5?.30:1-.34*T.MathUtils.smoothstep(-h,.0006,.0052);if(q[2]<face+.02)ao*=shadow(q[0],y);ao*=tone
      color.push(ao*(1+warm),ao,ao*(1-warm))
     })}
    for(let j=0;j<span.length-1;j++)for(let c=0;c<5;c++){const a=start+j*6+c;/* cut off at the end of the wall */if(at[a]===at[a+1]&&at[a+6]===at[a+7])continue;index.push(a,a+1,a+7,a,a+7,a+6)}
   }
  }
  return build(position,uv,color,index)
 }
 // The floor of the grooves: one sheet under all ribs, 12.5 mm behind their crests.
 const grooves=()=>{
  const position=[],color=[],index=[],stops=[0,end,from,to,end+arc+across,length]
  for(let i=0;i<=4;i++)stops.push(end+arc*i/4,end+arc+across+arc*i/4)
  const along=[...new Set(stops.map(v=>+v.toFixed(5)))].sort((a,b)=>a-b),levels=[.002,n0,n1,mid-high/2-.05,mid-high/2+.02,mid+high/2-.02,mid+high/2+.02,top-.002].sort((a,b)=>a-b)
  for(let i=0;i<along.length-1;i++)for(let j=0;j<levels.length-1;j++){
   const a=along[i],b=along[i+1],c=levels[j],d=levels[j+1],s=(a+b)/2;if(s>from&&s<to&&c>=n0&&d<=n1)continue
   const at=position.length/3;for(const [u,y] of [[a,c],[b,c],[b,d],[a,d]]){const q=point(u,-DEPTH,y),ao=q[2]<face+.03?shadow(q[0],y):1;position.push(...q);color.push(ao,ao,ao)}
   index.push(at,at+1,at+2,at,at+2,at+3)
  }
  return build(position,null,color,index)
 }
 // The edges of the stone turn 30 mm into the niche: the sawn sides follow the broken profile above and below, the lining starts right behind them.
 const inner=face+TURN
 const reveal=()=>{
  const position=[],index=[],quad=(a,b,c,d)=>{const at=position.length/3;position.push(...a,...b,...c,...d);index.push(at,at+1,at+2,at,at+2,at+3)}
  for(const y of [n0,n1]){
   const line=[point(from,-DEPTH,y)];for(const rib of ribs)if(rib.niche)for(const {s,h} of profile(rib,y))line.push(point(s,h,y));line.push(point(to,-DEPTH,y))
   for(let i=0;i<line.length-1;i++){const a=line[i],b=line[i+1],c=[b[0],y,inner],d=[a[0],y,inner];y===n0?quad(a,b,c,d):quad(a,d,c,b)}
  }
  const right=p1-INSET,left=p0+INSET,z=front+DEPTH
  quad([right,n0,z],[right,n0,inner],[right,n1,inner],[right,n1,z]);quad([left,n0,inner],[left,n0,z],[left,n1,z],[left,n1,inner])
  return build(position,null,null,index)
 }

 as('liv-stone',()=>{
  const split=make('Колотый рифлёный камень',0xffffff,.84,0,{vertexColors:true,flatShading:true,map:colour,normalMap:relief,normalScale:new T.Vector2(1.2,1.2)},{key:'split'})
  const floor=make('Канавки камня',0x2b2927,.94,0,{vertexColors:true})
  const cut=make('Срез камня',0x58544f,.80,0,{flatShading:true},{key:'cut',head:suede.head,fragment:[['#include <normal_fragment_maps>','{float a=knot(hallPos*430.),b=knot(hallPos*120.),c=knot(hallPos*38.);diffuseColor.rgb*=.70+.30*a+.22*b+.10*c;}']]})
  mesh(ribbed(),split,0,0,0,'Рифлёный камень');mesh(grooves(),floor,0,0,0,'Канавки камня');mesh(reveal(),cut,0,0,0,'Кромка ниши ТВ')
  // The frame behind the stone, out of sight: it closes the joint under the ceiling.
  const core=front+DEPTH+.004
  box(p0+.016,p1-.016,.001,n0-.010,core,WALL-.001,seam,'Каркас ТВ-стены');box(p0+.016,p1-.016,n1+.010,top-.001,core,WALL-.001,seam,'Каркас ТВ-стены')
  // One lining all round the niche, flush behind the stone: no lip, no second material.
  const lining=make('Ниша ТВ-стены',0x746658,.78,0,{},{key:'lining',head:suede.head,fragment:[['#include <normal_fragment_maps>','{float a=knot(hallPos*520.),b=knot(hallPos*vec3(60.,90.,60.)),c=knot(hallPos*14.);diffuseColor.rgb*=.86+.14*a+.08*b+.07*c;}']]})
  const a=p0+INSET,b=p1-INSET,back=stone.back
  box(a,b,n0-.008,n0,inner,back,lining,'Полка ниши');box(a,b,n1,n1+.008,inner,back,lining,'Верх ниши');box(a-.008,a,n0-.008,n1+.008,inner,back,lining,'Щека ниши ТВ');box(b,b+.008,n0-.008,n1+.008,inner,back,lining,'Щека ниши ТВ');box(a-.008,b+.008,n0-.008,n1+.008,back,back+.006,lining,'Задняя стенка ниши ТВ')
  box(a+.006,b-.006,n1-.004,n1-.0005,inner+.004,inner+.016,tape,'Лента ниши ТВ')
  // The strip under the ceiling runs round both corners with the stone.
  box(p0-.017,p1+.017,top-.004,top-.0005,face-.024,face-.014,tape,'Лента ТВ-стены')
  box(p0-.017,p0-.007,top-.004,top-.0005,face-.014,GLASS-.170,tape,'Лента ТВ-стены');box(p1+.007,p1+.017,top-.004,top-.0005,face-.014,WALL-.008,tape,'Лента ТВ-стены')
  // Between the stone and the frame of the balcony door the painted reveal is covered by a dark panel, 56 mm stay free beside the handle.
  box(p1+.0002,p1+.008,0,2.283,WALL-.016,WALL+.031,make('Панель у балконной двери',0x1a1918,.45,.1),'Панель у балконной двери',.0015)
 })
 as('liv-tv',()=>{
  // Samsung The Frame 55″: 1237,9 × 708,8 × 24,9 mm, screen 1209,6 × 680,4, on its flat wall mount 10 mm before the crests of the stone.
  const back=front-.010,face0=back-.0249,y0=mid-high/2,y1=mid+high/2,sw=1.2096,sh=.6804
  box(cx-.20,cx+.20,mid-.15,mid+.15,back,front+.006,seam,'Крепление телевизора')
  box(cx-wide/2,cx+wide/2,y0,y1,face0+.0020,back,make('Корпус телевизора',0x0b0b0c,.30,.1),'Телевизор',.004)
  const rim=make('Рамка телевизора',0x151516,.34,.65),edge=(wide-sw)/2,rise=(high-sh)/2
  for(const [a,b,c,d] of [[-wide/2,wide/2,high/2-rise,high/2],[-wide/2,wide/2,-high/2,-high/2+rise],[-wide/2,-wide/2+edge,-high/2+rise,high/2-rise],[wide/2-edge,wide/2,-high/2+rise,high/2-rise]])box(cx+a,cx+b,mid+c,mid+d,face0,face0+.004,rim,'Рамка телевизора',.0008)
  box(cx-.032,cx+.032,y0-.007,y0+.001,face0+.004,face0+.016,rim,'Датчик телевизора',.001)
  const picture=new T.MeshBasicMaterial({map:screenMap,name:'Картинка телевизора',toneMapped:false}),screen=mesh(new T.PlaneGeometry(sw,sh).rotateY(pi),picture,cx,mid,face0+.0008,'Экран телевизора');lit(screen,picture,[.94,.94,.94],[.34,.34,.34])
  // A trace of the room in the matte glass.
  const glass=mesh(new T.PlaneGeometry(sw,sh).rotateY(pi),make('Стекло телевизора',...pure(0,.05,.22)),cx,mid,face0+.0001,'Стекло телевизора');glass.material.roughness=.22
  mechanism('liv-tv',t=>{screen.visible=t<.5},.15);actions['liv-tv']=()=>toggle('liv-tv')
 })
}
