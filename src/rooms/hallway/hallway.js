// The hallway behind the bathroom door, in the same coordinates: x from the bathroom into the hallway, y up, z to the bedroom. Sizes: docs/rooms/entryway-hallway.md.
// It loads after the first frame of the bathroom. The switchboard comes from panel.js.
import * as T from 'three'
import {buildShoes} from './shoe.js'
import {buildKit,buildWardrobe,lift as liftSizes} from './wardrobe.js'
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import {Reflector} from 'three/examples/jsm/objects/Reflector.js'
import {buildSight} from './sight.js'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import * as board from './panel.js'
import {buildWine} from './wine.js'
import {buildBedroom} from '../bedroom/bedroom.js'
import {buildLiving} from '../living/living.js'
import {toCreasedNormals} from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import {asGlass,closet as closetLight,inHall,lamps,level,onBoard,open as openLight,sky} from './light.js'
const pi=Math.PI,V=T.Vector3
// Planes of the finish. The bathroom door stands 20 mm out of its wall, so the finish of that wall is as thick.
const west=2.419,east=1.0755,front=-.687,back=2.897,top=2.6,wardrobe=1.94,bend=.33,kitchen=-1.053,doorTop=2.283
// The floors meet under the middle of a closed leaf: with the stone of the bathroom at joint1, with the balcony at sash.
const joint1=1.0458,sash=2.948
const entry=[1.301,2.289],bath=[.097,.803],slats=[-.217,.473],glass=[.473,1.473],panel=[-.6035,-.3005,1.1885,1.8115],niche=[.86,1.10],shoes=[.003,.372],bedroom=[-.743,.057],balcony=[-2.032,-1.182],closet=1.319

export async function buildHallway({renderer,scene,files,texture,parts,mechanism,mechanisms,actions,toggle,bathDoor,wood,bathroomMirror}){
 const [loomMap,mapleMap,viewMap]=await Promise.all([files.loom,files.maple,files.view].map(texture))
 for(const map of [loomMap,mapleMap,viewMap]){map.colorSpace=T.SRGBColorSpace;map.wrapS=map.wrapT=T.RepeatWrapping;map.anisotropy=8}
 mapleMap.wrapT=T.MirroredRepeatWrapping;viewMap.wrapS=viewMap.wrapT=T.RepeatWrapping
 const root=new T.Group();root.name='Коридор';scene.add(root)
 let g=root,part='hall-wall'
 // Moving leaves one can bump into: {o: hinge, at: its place, to: the way from it to the far edge when closed}.
 let stocking,supplies=[]
 const asFile=[],leaves={},open=id=>()=>toggle(id)
 const material=(name,color,roughness,metalness=0,more={})=>inHall(Object.assign(new T.MeshStandardMaterial({color,roughness,metalness,...more}),{name}),null,/^(Чёрн|Алюм|Тёмное стекло)/.test(name))
 // Even noise for the skin of paint and enamel, a tile is 400 mm wide.
 function grit(soft){
  const n=256,data=new Uint8Array(n*n*4);let from=Float32Array.from({length:n*n},(_,i)=>Math.abs(Math.sin(i*12.9898+78.233)*43758.5453)%1)
  for(const step of [1,n]){const to=new Float32Array(n*n);for(let i=0;i<n*n;i++){const x=i%n,y=i/n|0,at=d=>step===1?y*n+(x+d+n)%n:(y+d+n)%n*n+x;let sum=0,all=0;for(let d=-3;d<=3;d++){const w=Math.exp(-d*d/(2*soft*soft));sum+=w*from[at(d)];all+=w}to[i]=sum/all}from=to}
  for(let i=0;i<n*n;i++)data.fill(Math.min(Math.max(128+(from[i]-.5)*420*soft,0),255),i*4,i*4+4)
  return Object.assign(new T.DataTexture(data,n,n),{wrapS:T.RepeatWrapping,wrapT:T.RepeatWrapping,minFilter:T.LinearMipmapLinearFilter,magFilter:T.LinearFilter,generateMipmaps:true,anisotropy:8,needsUpdate:true})
 }
 const loom=material('Loom Natural',0xffffff,.82,0,{map:loomMap,bumpMap:loomMap,bumpScale:.0011})
 const maple=material('Bergen Maple',0xffffff,.62,0,{map:mapleMap,bumpMap:mapleMap,bumpScale:.0008})
 const joint=material('Затирка Loom',0xb9ab98,.95),floorJoint=material('Затирка пола',0x9a8b7b,.95),paint=material('Краска',0xe8e1d1,.9,0,{bumpMap:grit(1.1),bumpScale:.0007}),enamel=material('Эмаль',0x877b6e,.44,0,{bumpMap:grit(.6),bumpScale:.00012,vertexColors:true}),ceiling=material('Потолок',0xf4f1ec,.95)
 const black=material('Чёрная матовая дверь',0x0b0c0e,.46),metal=material('Чёрный металл',0x0e0e0f,.38,.2),seam=material('Чёрная щель',0x050505,.9),frame=material('Алюминий балконной двери',0x1a1918,.45,.1)
 const board1=material('Корпус шкафа',0xc3b19d,.72),cloth=[0xe6ddcf,0xc9b59d,0x6f655c,0xb39a80].map((c,i)=>material('Ткань '+i,c,.95)),hanger=material('Вешалка',0x8a5a32,.5),felt=material('Войлок',0x0b0b0b,1),clay=material('Ваза',0xb9aea0,.85),brass=material('Ключи',0x6f6a62,.32,.85)
 const white=material('Балкон',0xe9e6e0,.9),darkGlass=material('Тёмное стекло двери',0x0b0b0c,.08),steel=material('Петля',0x8c8984,.35,.9),lens=new T.MeshBasicMaterial({color:0xfff4e2,name:'Стекло светильника коридора'}),tape=new T.MeshBasicMaterial({color:0xffe4b4,toneMapped:false,name:'Лента коридора'})
 const outside=new T.MeshBasicMaterial({map:viewMap,name:'Вид из окна',toneMapped:false}),pane=inHall(new T.MeshStandardMaterial({color:0xffffff,transparent:true,opacity:.07,roughness:.05,name:'Стекло',depthWrite:false}))
 enamel.onBeforeCompile=(dress=>s=>{dress(s);s.fragmentShader='#define HALL_POCKET\n'+s.fragmentShader})(enamel.onBeforeCompile);enamel.customProgramCacheKey=()=>'hall enamel'
 const oak=Object.assign(inHall(new T.MeshStandardMaterial({map:wood.map,bumpMap:wood.map,bumpScale:.0012,roughness:.6,vertexColors:true}),[.80,.76,.69]),{name:'Дерево коридора',userData:{hall:true}})
 // Clothes and shoes of scripts/blender/wardrobe.py, they come when somebody goes into the hallway.
 const kit=buildKit({material})
 // --- small tools ---
 const mesh=(geometry,m,x=0,y=0,z=0,name)=>{const o=new T.Mesh(geometry,m);o.position.set(x,y,z);if(name)o.name=name;g.add(o);parts.set(o,part);return o}
 // From corner to corner.
 const box=(x0,x1,y0,y1,z0,z1,m,name,r=0)=>{const s=[Math.abs(x1-x0),Math.abs(y1-y0),Math.abs(z1-z0)];return mesh(r?new RoundedBoxGeometry(...s,2,r):new T.BoxGeometry(...s),m,(x0+x1)/2,(y0+y1)/2,(z0+z1)/2,name)}
 const as=(id,build)=>{const outer=part;part=id;const result=build();part=outer;return result}
 const inside=(name,build)=>{const outer=g,o=new T.Group();o.name=name;outer.add(o);g=o;build();g=outer;return o}
 // What the build makes turns around the vertical line through x, z.
 const hinge=(x,z,build,parent=g)=>{const outer=g,o=new T.Group();o.position.set(x,0,z);parent.add(o);g=o;build();g=outer;for(const child of o.children){child.position.x-=x;child.position.z-=z}return o}
 const without=(rects,[a0,a1,b0,b1])=>rects.flatMap(([u0,u1,v0,v1])=>{
  if(a0>=u1||a1<=u0||b0>=v1||b1<=v0)return [[u0,u1,v0,v1]]
  const m0=Math.max(u0,a0),m1=Math.min(u1,a1)
  return [[u0,a0,v0,v1],[a1,u1,v0,v1],[m0,m1,v0,b0],[m0,m1,b1,v1]].map(([p,q,s,t])=>[Math.max(p,u0),Math.min(q,u1),Math.max(s,v0),Math.min(t,v1)]).filter(([p,q,s,t])=>q-p>1e-4&&t-s>1e-4)
 })
 // The view from all windows is one dome around the flat with the horizon at eye level. The picture covers 120° and goes round without a seam.
 // Its rows: 576 for -80…-28°, 1792 for -28…25°, 192 for 25…45°, see view() in scripts/hall-textures.py.
 let dome
 function backdrop(){
  if(dome)return
  const lats=[-89,-80,-70,-60,-50,-40,-28,-20,-10,0,10,25,35,45,60,80],n=72,points=[],uvs=[],index=[],R=18
  const row=a=>a<=-80?0:a<-28?(a+80)/52*.225:a<=25?.225+(a+28)/53*.7:a<45?.925+(a-25)/20*.075:1
  for(const a of lats)for(let i=0;i<=n;i++){const t=i/n*2*pi,b=a*pi/180;points.push(R*Math.cos(b)*Math.sin(t),R*Math.sin(b),R*Math.cos(b)*Math.cos(t));uvs.push(-i/n*3+.62,.0008+.9984*row(a))}
  for(let j=0;j<lats.length-1;j++)for(let i=0;i<n;i++){const a=j*(n+1)+i,b=a+n+1;index.push(a,b,a+1,a+1,b,b+1)}
  const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(points,3));geometry.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));geometry.setIndex(index);geometry.computeVertexNormals()
  dome=mesh(geometry,outside,-1.6,1.45,3,'Вид из окна')
 }
 // A wall of tiles 1200 × 600 with 1.5 mm joints. side: x or z the wall runs along, at: its plane, out: where its face looks.
 function tiles(side,at,out,u0,u1,holes=[],{first=u0,y0=0,y1=top}={}){
  const line=.00075,faces=[],grout=[],d=.008
  const block=([a,b,c,e],near,far)=>{const s=[b-a,e-c,Math.abs(far-near)],m=[(a+b)/2,(c+e)/2,at-out*(near+far)/2];return side==='x'?new T.BoxGeometry(...s).translate(...m):new T.BoxGeometry(s[2],s[1],s[0]).translate(m[2],m[1],m[0])}
  for(let u=first-1.2*Math.ceil((first-u0)/1.2);u<u1-1e-4;u+=1.2)for(let v=0;v<y1-1e-4;v+=.6){
   let rects=[[Math.max(u0,u+(u>u0?line:0)),Math.min(u1,u+1.2-(u+1.2<u1?line:0)),Math.max(y0,v+line),Math.min(y1,v+.6-line)]].filter(([a,b,c,e])=>b-a>.001&&e-c>.001)
   for(const hole of holes)rects=rects.flatMap(rect=>without([rect],hole))
   for(const rect of rects)faces.push(block(rect,0,d))
  }
  // The grout ends a little before the edges of the tiles.
  const back=.0035;let rects=[[u0+back,u1-back,y0+back,y1-back]];for(const [p,q,r,t] of holes)rects=without(rects,[p-back,q+back,r-back,t+back])
  for(const rect of rects)grout.push(block(rect,.0012,.03))
  mesh(mergeGeometries(grout),joint);return mesh(mergeGeometries(faces),loom,0,0,0,'Loom Natural • стена')
 }
 // Planks 1200 × 200 run along the passage to the balcony, as in the renders of the owner. One grid for the whole flat.
 function floor(x0,x1,z0,z1){
  const list=[],gap=.0006
  for(let i=Math.floor((z0-front)/.2);front+i*.2<z1-1e-4;i++)for(let j=Math.floor((x0-west)/1.2)-1;west+j*1.2<x1+1.2;j++){
   const z=front+i*.2,shift=[0,.4,.8,.2,.6,1][(i%6+6)%6],x=west+j*1.2-shift
   const a=Math.max(x+gap,x0),b=Math.min(x+1.2-gap,x1),c=Math.max(z+gap,z0),e=Math.min(z+.2-gap,z1);if(b-a<.002||e-c<.002)continue
   const o=new T.BoxGeometry(b-a,.01,e-c).translate((a+b)/2,-.005,(c+e)/2),{position:p,uv}=o.attributes,kind=((i*3+j)%8+8)%8,turn=(i*7+j*13>>2)&1
   for(let k=0;k<p.count;k++){const along=(p.getX(k)-x)/1.2,across=(p.getZ(k)-z)/.2;uv.setXY(k,(kind+.02+.96*(turn?1-across:across))/8,.004+.992*(turn?1-along:along))}
   list.push(o)
  }
  mesh(new T.BoxGeometry(x1-x0-.0036,.02,z1-z0-.0036),floorJoint,(x0+x1)/2,-.0115,(z0+z1)/2);mesh(mergeGeometries(list),maple,0,0,0,'Bergen Maple • пол')
 }
 // An enamelled front 22 mm thick. The grip is milled into it along the edge at the seam: 32 mm wide, 16 mm deep, from 1.15 m down to the floor and open there.
 // Its upper corner has a radius of 16 mm, the edge of 1 mm, the inner corner of 8 mm. side: the way to the seam, beyond: how far the hollow goes on behind the seam.
 // The colour of a point holds how much light gets into the grip.
 const gripTop=1.15,gripWide=.032,gripDeep=.016
 function facade(x0,x1,y0,y1,z,out,side,beyond,name){
  // u runs from the seam (0) back to the hinges (-w), d into the leaf.
  const w=Math.abs(x1-x0),seamX=side>0?Math.max(x0,x1):Math.min(x0,x1),thick=.022,m=.001,q=Math.SQRT1_2,flip=side*out<0,points=[],normals=[],colors=[]
  const corner=(p,n,c)=>{points.push(seamX+side*p[0],p[1],z-out*p[2]);normals.push(side*n[0],n[1],-out*n[2]);colors.push(c,c,c)}
  const tri=(...t)=>{if(flip)t=[t[0],t[2],t[1]];for(const [p,n,c=1] of t)corner(p,n,c)}
  const quad=(a,b,c,d,n)=>{tri([a,n],[b,n],[c,n]);tri([a,n],[c,n],[d,n])}
  // A flat sheet given by its outline; place turns its two coordinates into u, y, d. It is wound so that it looks along n.
  const flat=(outline,place,n)=>{
   const g=new T.ShapeGeometry(new T.Shape(outline.map(v=>new T.Vector2(...v)))).toNonIndexed().attributes.position
   for(let i=0;i<g.count;i+=3){let t=[0,1,2].map(k=>place(g.getX(i+k),g.getY(i+k)));const [a,b,c]=t.map(v=>new V(v[0],v[1],-v[2])),way=b.clone().sub(a).cross(c.clone().sub(a)).dot(new V(n[0],n[1],-n[2]));if(way<0)t=[t[0],t[2],t[1]];tri(...t.map(v=>[v,n]))}
  }
  // The section of the grip: [way from its outline, depth, how much the surface looks to the side, how much to the front].
  const section=[],R=.008
  for(let i=0;i<=4;i++){const t=i*pi/8;section.push([m*Math.sin(t),m-m*Math.cos(t),Math.sin(t),Math.cos(t)])}
  section.push([m,.0035,1,0],[m,.0055,1,0]);for(let i=0;i<=8;i++){const t=i*pi/16;section.push([m+R-R*Math.cos(t),gripDeep-R+R*Math.sin(t),Math.cos(t),Math.sin(t)])}
  for(const s of [.0125,.016,.0195,.023,.0265,.0295,gripWide])section.push([s,gripDeep,0,1])
  // The outline: along the top from the seam, around the corner, down to the floor. For a way s inwards from it.
  const r=.016,lows=[0,.006,.013,.022,.034,.05,.075,.11,.16,.24,.36,.54,.72,.88,.98,1].map(k=>k)
  const outline=s=>{
   const u=s<r?-gripWide+r:-gripWide+s,y=s<r?gripTop-r:gripTop-s,left=Math.max(r-s,0),list=[]
   for(let i=0;i<=4;i++)list.push([u*i/4,gripTop-s,0,-1])
   for(let i=1;i<10;i++){const t=pi/2+i*pi/20;list.push([u+left*Math.cos(t),y+left*Math.sin(t),-Math.cos(t),-Math.sin(t)])}
   for(const k of lows)list.push([-gripWide+s,y+(y0-y)*k,1,0]);return list
  }
  // How much of the light in front of the leaf a point sees, more comes from above. The floor gives back a part.
  const rays=220,ways=Array.from({length:rays},(_,k)=>{const y=1-(k+.5)/rays*2,t=k*2.399963,l=Math.sqrt(1-y*y);return [l*Math.cos(t),y,l*Math.sin(t)]})
  const light=(p,n)=>{
   if(p[2]<1e-6)return 1;let seen=0,all=0
   for(const a of ways){let u=a[0]+n[0],y=a[1]+n[1],d=a[2]-n[2];const l=Math.hypot(u,y,d)||1;u/=l;y/=l;d/=l;const weight=1+.55*y;all+=weight
    if(d<.02)continue;const t=p[2]/d,at=p[0]+u*t,high=p[1]+y*t;if(at<-gripWide+.0008||at>beyond||high>gripTop-.0008)continue;seen+=high<0?weight*.45:weight}
   return .03+.85*Math.min(seen/all*1.12,1)**2
  }
  const rows=section.map(([s,d,aside,ahead])=>outline(s).map(([u,y,a,b])=>{const p=[u,y,d],n=[a*aside,b*aside,-ahead];const k=Math.min(d/m,1)**3;return [p,n,1-k+k*light(p,n)]}))
  for(let j=0;j<rows.length-1;j++)for(let i=0;i<rows[0].length-1;i++){const a=rows[j][i],b=rows[j][i+1],c=rows[j+1][i+1],e=rows[j+1][i];tri(a,b,c);tri(a,c,e)}
  const edge=outline(0),foot=section.map(([s,d])=>[-gripWide+s,d]),head=section.map(([s,d])=>[gripTop-s,d])
  flat([[-w+m,y0+m],[-gripWide,y0+m],...edge.slice(4,-1).reverse().map(([u,y])=>[u,y]),[-m,gripTop],[-m,y1-m],[-w+m,y1-m]],(u,y)=>[u,y,0],[0,0,-1])
  // Chamfers of 1 mm, sides, back. The ends show the section of the grip.
  quad([-w,y0,m],[-gripWide,y0,m],[-gripWide,y0+m,0],[-w+m,y0+m,0],[0,-q,-q]);quad([0,gripTop,m],[0,y1,m],[-m,y1-m,0],[-m,gripTop,0],[q,0,-q]);quad([0,y1,m],[-w,y1,m],[-w+m,y1-m,0],[-m,y1-m,0],[0,q,-q]);quad([-w,y1,m],[-w,y0,m],[-w+m,y0+m,0],[-w+m,y1-m,0],[-q,0,-q])
  flat([[y1,m],[y1,thick],[y0,thick],[y0,gripDeep],...head.slice(4).reverse()],(y,d)=>[0,y,d],[1,0,0]);flat([[-w,m],[-w,thick],[0,thick],...foot.slice(4).reverse()],(u,d)=>[u,y0,d],[0,-1,0])
  quad([0,y1,thick],[-w,y1,thick],[-w,y1,m],[0,y1,m],[0,1,0]);quad([-w,y1,thick],[-w,y0,thick],[-w,y0,m],[-w,y1,m],[-1,0,0]);quad([-w,y0,thick],[-w,y1,thick],[0,y1,thick],[0,y0,thick],[0,0,1])
  const geometry=new T.BufferGeometry();for(const [key,list] of [['position',points],['normal',normals],['color',colors]])geometry.setAttribute(key,new T.Float32BufferAttribute(list,3));geometry.setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(points.length/3*2),2))
  return mesh(geometry,enamel,0,0,0,name)
 }
 const plain=geometry=>{geometry.setAttribute('color',new T.BufferAttribute(new Float32Array(geometry.attributes.position.count*3).fill(1),3));return geometry}

 // --- floor and ceiling ---
 as('hall-floor',()=>{floor(joint1,west,front,back);floor(kitchen,joint1,1.59,back);floor(...bedroom,back,3.0);floor(...balcony,back,sash)})
 as('hall-ceiling',()=>{
  box(east-.03,west,top,top+.05,front,1.9,ceiling);box(kitchen,west,top,top+.05,1.9,back,ceiling);box(kitchen,east-.03,top,top+.05,1.59,1.9,ceiling)
  for(const [x,z] of lamps)as('hall-light',()=>{
   const ring=mesh(new T.RingGeometry(.036,.046,40).rotateX(pi/2),ceiling,x,top-.003,z);ring.name='Кольцо светильника'
   mesh(new T.CylinderGeometry(.0465,.0465,.004,40,1,true),ceiling,x,top-.002,z);mesh(new T.CylinderGeometry(.036,.036,.001,40),lens,x,top-.0015,z,'Светильник')
  })
 })

 // --- entrance: one black plane from wall to wall and up to the ceiling ---
 const doorH=2.189
 as('hall-entry-door',()=>{
  box(east,entry[0]-.0015,0,top,front-.05,front,black);box(entry[1]+.0015,west,0,top,front-.05,front,black);box(entry[0]-.0015,entry[1]+.0015,doorH+.0015,top,front-.05,front,black)
  const door=hinge(entry[1],front,()=>{
   box(...entry,.006,doorH,front-.06,front,black,'Входная дверь',.0008)
   as('hall-entry-lock',()=>{box(entry[0]+.045,entry[0]+.125,.80,1.40,front,front+.030,metal,'Замок-тяга',.006);box(entry[0]+.052,entry[0]+.118,1.24,1.385,front+.030,front+.0315,darkGlass)})
  })
  mechanism('hall-entry-door',t=>{door.rotation.y=1.5*t},1.4);leaves['hall-entry-door']={o:door,at:[entry[1],front],to:[-.988,0]}
  as('hall-rooms',()=>{box(1.10,3,-.02,0,-2.4,front-.05,floorJoint);box(1.10,3,top,top+.02,-2.4,front-.05,ceiling);box(1.10,3,0,top,-2.42,-2.4,paint);box(1.08,1.10,0,top,-2.4,front-.05,paint);box(3,3.02,0,top,-2.4,front-.05,paint)
   box(west,3,0,top,front-.05,front-.049,paint)})
 })

 // --- wall of the bathroom: dark mirror, door, rounded corner, wardrobe ---
 const mirrors=[]
 // A mirror shows the live scene. Inside the picture of another mirror it is a plain tone: two mirrors face each other.
 let nested=0
 const sight=buildSight(root,mechanisms)
 const guard=(o,all=false)=>{const draw=o.onBeforeRender;o.onBeforeRender=function(...given){
  const plainTone=this.material.uniforms.plainTone;if(plainTone)plainTone.value=nested
  if(nested)return;nested=1;try{sight.mirrored(this,()=>draw.apply(this,given),all)}finally{nested=0;if(plainTone)plainTone.value=0}}}
 function mirror(w,h,x,y,z,turn,{tint,add,far,size,name}){
  const o=new Reflector(new T.PlaneGeometry(w,h),{textureWidth:size,textureHeight:size,clipBias:.001,multisample:4})
  o.material.uniforms.plainTone={value:0}
  o.material.fragmentShader='uniform float plainTone;\n'+o.material.fragmentShader.replace('blendOverlay( base.rgb, color )',`mix(base.rgb,vec3(${far}),plainTone)*vec3(${tint})+vec3(${add})`)
  o.position.set(x,y,z);o.rotation.y=turn;o.name=name;root.add(o);parts.set(o,part);guard(o)
  // Files get a plain sheet with a name Blender knows.
  const copy=mesh(new T.PlaneGeometry(w,h),material(name,0x888888,0,1),x,y,z);copy.rotation.y=turn;copy.visible=false;parts.delete(copy);mirrors.push([o,copy])
 }
 as('hall-dark-mirror',()=>{
  const z=(front+bath[0]-.002)/2,w=bath[0]-.002-front
  box(east-.02,east-.002,0,top,front,bath[0]-.002,black);mirror(w,top-.006,east,top/2,z,pi/2,{tint:'.16,.165,.17',add:'.0012',far:'0.',size:1024,name:'Тёмное зеркало'})
 })
 // The tile ends at a dark joint of 2 mm, there the enamel of the round corner begins in the same plane.
 tiles('z',east,1,bath[0]-.002,wardrobe-bend-.002,[[bath[0],bath[1],-1,2.2855]],{first:bath[1]});box(east-.02,east-.004,0,top,wardrobe-bend-.0019,wardrobe-bend+.004,seam);box(east-.02,east-.0012,0,top,wardrobe-bend-.0095,wardrobe-bend-.0038,joint)
 as('hall-wardrobe',()=>mesh(plain(new T.CylinderGeometry(bend,bend,top,64,1,true,0,pi/2)),enamel,east-bend,top/2,wardrobe-bend,'Скруглённый угол шкафа')) // from +z to +x
 // A shelf unit between two fronts and the back wall: sides, shelves, a rail with clothes, drawers.
 const shelf=(x0,x1,y,z0,z1)=>box(x0,x1,y-.009,y+.009,z0,z1,board1,'Полка')
 // Folded things: every piece is folded twice, its front shows two soft edges, the sides show the layers. They lie a little uneven.
 const stack=(x,y,z,w,d,colors)=>{let level=y;colors.forEach((c,i)=>{
  const chance=k=>Math.abs(Math.sin((x*31+z*17+y*7+i*5.3+k)*127.1)*43758.5)%1,tall=.046+.016*chance(1),r=tall/4,wide=w*(.90+.10*chance(2)),deep=d*(.90+.10*chance(3)),s=new T.Shape()
  s.moveTo(-deep/2+r*1.6,0);s.lineTo(deep/2-r,0);s.absarc(deep/2-r,r,r,-pi/2,pi/2,false);s.lineTo(deep/2-r*1.7,2*r);s.absarc(deep/2-r*1.15,3*r,r,-pi/2,pi/2,false);s.lineTo(-deep/2+r*1.6,4*r);s.absarc(-deep/2+r*1.6,2*r,2*r,pi/2,3*pi/2,false)
  const g=new T.ExtrudeGeometry(s,{depth:wide-.016,steps:12,bevelThickness:.008,bevelSize:.0045,bevelOffset:-.0045,bevelSegments:3,curveSegments:7}).translate(0,0,-(wide-.016)/2).rotateY(pi/2),q=g.attributes.position
  // z of the outline now runs along -x of the room, the soft edge looks to the front.
  for(let k=0;k<q.count;k++){const u=q.getX(k)/wide,v=q.getZ(k)/deep,h=q.getY(k)/tall;q.setY(k,q.getY(k)+h*(.0045*Math.sin(u*7+chance(4)*6)*Math.cos(v*4+chance(5)*6)-.006*(2*Math.abs(u))**3));q.setZ(k,q.getZ(k)+.004*Math.sin(u*9+chance(6)*6)*h)}
  const soft=toCreasedNormals(g,.9);if(z>back)soft.rotateY(0);else soft.rotateY(pi)
  const o=mesh(soft,cloth[c],x+(chance(7)-.5)*.014,level,z+(chance(8)-.5)*.012,'Стопка');o.rotation.y=(chance(9)-.5)*.09;level+=tall-.0015
 })}
 // A coat seen from the front, on a rail that runs away from the eye.
 function coat(x,y,z,c,long,i,aside=0,size=1,full=1){
  const turn=aside+(i*37%7-3)*(aside?.03:.012),rows=36,round=40,points=[],index=[],step=T.MathUtils.smoothstep,o=new T.Group();o.position.set(x,y-.062,z);o.rotation.y=turn;o.scale.set(size,1,full);g.add(o);const outer=g;g=o
  // The body: rings from the collar to the hem, folds grow towards the hem.
  const wide=t=>.058+.137*Math.sqrt(step(t,0,.085))-.012*step(t,.12,.42)+.030*step(t,.45,1),thick=t=>.012+.010*step(t,0,.12),fold=(u,t)=>.0045*Math.sin(u*7+i*2.1)*step(t,.3,1)*Math.cos(u*1.3)
  for(let k=0;k<=rows;k++){const t=(k/rows)**1.4;for(let m=0;m<round;m++){const a=m/round*2*pi,u=Math.cos(a),v=Math.sin(a);points.push(Math.sign(u)*Math.abs(u)**.75*wide(t),-t*long-.035*Math.abs(u)*step(t,0,.1)*(1-t),Math.sign(v)*Math.abs(v)**.6*thick(t)+fold(u*2,t))}}
  for(let k=0;k<rows;k++)for(let m=0;m<round;m++){const a=k*round+m,b=k*round+(m+1)%round;index.push(a,b,a+round,b,b+round,a+round)}
  const body=new T.BufferGeometry();body.setAttribute('position',new T.Float32BufferAttribute(points,3));body.setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(points.length/3*2),2));body.setIndex(index.map((_,k)=>index[k-k%3+[0,2,1][k%3]]));body.computeVertexNormals();mesh(body,cloth[c],0,0,0,'Пальто')
  for(const k of [-1,1]){
   const sleeve=new T.TubeGeometry(new T.CatmullRomCurve3([[k*.150,-.045,0],[k*.198,-.095,0],[k*.222,-.30,-.001],[k*.232,-.50,.002],[k*.226,-long*.60,.004]].map(q=>new V(...q))),20,.034,14).scale(1,1,.55);mesh(sleeve,cloth[c],0,0,0,'Рукав');if(aside)continue
   const l=new T.Shape([[k*.040,-.022],[k*.010,-.10],[k*.003,-.31],[k*.060,-.17],[k*.047,-.135],[k*.080,-.115]].map(q=>new T.Vector2(...q)));mesh(new T.ExtrudeGeometry(l,{depth:.002,bevelThickness:.0015,bevelSize:.0015,bevelSegments:2}),cloth[c],0,0,.0215,'Лацкан')
  }
  if(!aside)box(.002,.0045,-long+.01,-.31,.0205,.0285,cloth[2],'Борт');if(!aside)for(const q of [.36,.48,.60])mesh(new T.CylinderGeometry(.008,.008,.003,20).rotateX(pi/2),cloth[2],-.018,-q,.0235,'Пуговица')
  g=outer
  const hook=mesh(new T.TorusGeometry(.016,.0018,6,16,4.2),steel,x,y+.002,z);hook.rotation.y=turn+pi/2;mesh(new T.CapsuleGeometry(.008,.36*size,4,8).rotateZ(pi/2),hanger,x,y-.078,z).rotation.y=turn
 }
 // Two shoes, toes to the front: x, y, z of the middle.
 function pair(x,y,z,c){for(const u of [-.05,.05]){
  const sole=new T.Shape();sole.moveTo(-.030,-.115);sole.quadraticCurveTo(-.030,-.135,0,-.135);sole.quadraticCurveTo(.030,-.135,.030,-.115);sole.quadraticCurveTo(.026,-.02,.040,.06);sole.quadraticCurveTo(.044,.13,0,.135);sole.quadraticCurveTo(-.044,.13,-.040,.06);sole.quadraticCurveTo(-.026,-.02,-.030,-.115)
  mesh(new T.ExtrudeGeometry(sole,{depth:.014,bevelEnabled:false,curveSegments:10}).rotateX(-pi/2).rotateY(pi),cloth[0],x+u,y,z,'Обувь')
  const upper=new T.ExtrudeGeometry(sole,{depth:.060,bevelThickness:.008,bevelSize:-.004,bevelSegments:3,curveSegments:10}).rotateX(-pi/2).rotateY(pi),q=upper.attributes.position
  // The toe is low, the heel is high.
  for(let i=0;i<q.count;i++){const t=T.MathUtils.smoothstep(q.getZ(i),-.03,.125);q.setY(i,.0125+Math.max(q.getY(i),0)*(1-.62*t));q.setX(i,q.getX(i)*(1-.12*q.getY(i)/.07))}
  upper.computeVertexNormals();mesh(upper,cloth[c],x+u,y,z,'Обувь')
 }}
 as('hall-wardrobe',()=>{
  // Three fronts of 600 mm as on sheet 5; the pair next to the corner opens together. The seams are 3 mm wide.
  const x=[east-bend,.146,-.4535,kitchen],gap=.0015,h=[.012,top-.004],back=1.602,face=wardrobe-.035
  box(kitchen+.02,x[0],0,.011,1.62,wardrobe-.03,seam);mesh(plain(new T.BoxGeometry(.018,top,wardrobe-.0235-1.45)),enamel,kitchen+.009,top/2,(wardrobe-.0235+1.45)/2,'Боковина шкафа')
  box(x[0]-.02,x[0]-.002,0,top,1.6,wardrobe-.0235,board1);box(kitchen+.018,x[0],0,top,1.592,back,board1)
  // Behind the seams of the closed fronts it is dark.
  const dark=box(x[2]-.009,x[0]-.021,.011,top-.001,wardrobe-.0262,wardrobe-.0242,seam,'Темнота за створками')
  const strips=[x[1],x[2]].map(at=>inside('Тёмный шов',()=>{box(at-.0014,at+.0014,gripTop+.001,top-.005,wardrobe-.012,wardrobe-.003,seam);box(at-.0014,at+.0014,.013,gripTop+.001,wardrobe-.0212,wardrobe-.0175,seam)}))
  const goods=inside('Внутри шкафа у ванной',()=>{
   for(const at of [x[1],x[2]])box(at-.009,at+.009,.012,top-.01,back,wardrobe-.03,board1)
   const cell=[[x[1]+.009,x[0]-.021],[x[2]+.009,x[1]-.009]],put=(k,ys)=>ys.forEach(y=>shelf(cell[k][0],cell[k][1],y,back,face)),mid=k=>(cell[k][0]+cell[k][1])/2
   // By the corner: shoes below, folded clothes above.
   put(0,[.10,.34,.58,.94,1.30,1.66,2.02,2.36])
   for(const [y,c] of [[.10,1],[.34,2]])for(const u of [-.15,.13])pair(mid(0)+u,y+.0095,1.745,c+(u>0))
   pair(mid(0)-.15,.5895,1.745,0);box(mid(0)+.02,mid(0)+.24,.5895,.75,1.63,1.87,cloth[3],'Коробка',.004)
   stack(mid(0)-.14,.9495,1.745,.25,.25,[1,0,1,3]);stack(mid(0)+.14,.9495,1.745,.25,.25,[2,2,3]);stack(mid(0)-.13,1.3095,1.745,.26,.25,[0,3,1]);stack(mid(0)+.14,1.6695,1.745,.25,.25,[1,1,0,2]);stack(mid(0)-.14,1.6695,1.745,.25,.25,[3,0]);box(mid(0)-.22,mid(0)+.22,2.0295,2.24,1.63,1.88,cloth[1],'Коробка',.004)
   // The middle: coats one behind the other on a rail that pulls out, shoes on the floor of it.
   put(1,[.10,2.10,2.36]);for(const u of [-.15,.13])pair(mid(1)+u,.1095,1.745,u>0?3:0)
   const rail=mesh(new T.CylinderGeometry(.011,.011,.285,20).rotateX(pi/2),steel,mid(1),2.02,1.758);rail.name='Выдвижная штанга';box(mid(1)-.016,mid(1)+.016,2.028,2.091,1.63,1.88,metal,'Направляющая штанги',.002)
   ;[[1.655,3,1.16],[1.705,2,1.08],[1.755,0,1.02],[1.805,2,1.12],[1.855,1,1.05]].forEach(([z,c,long],i)=>coat(mid(1),2.02,z,c,long,i))
  })
  const one=hinge(x[0],wardrobe,()=>{facade(x[1]+gap,x[0]-.003,...h,wardrobe,1,-1,.035,'Шкаф у ванной • створка 1');box(x[0]-.0031,x[0]-.0001,...h,wardrobe-.0205,wardrobe-.0015,seam,'Уплотнитель створки')}),two=hinge(x[2],wardrobe,()=>facade(x[2]+gap,x[1]-gap,...h,wardrobe,1,1,.035,'Шкаф у ванной • створка 2'))
  // The third section towards the kitchen is glass: src/rooms/hallway/wine.js.
  const wine=buildWine({mesh,box,as,inside,hinge,grain,material,materials:{oak,seam,tape,steel,clay,brass},face:wardrobe,h,gap,x0:x[3],x1:x[2],gripTop,changed:(from,to)=>{parts.set(to,parts.get(from));parts.delete(from)}}),three=wine.door
  supplies=wine.supplies
  asFile.push(wine.asFile)
  for(const o of [one,two])o.traverse(o=>{o.userData.open='hall-wardrobe'})
  goods.visible=false
  const lit=()=>{goods.visible=mechanisms['hall-wardrobe'].t>0||one.rotation.y>0;dark.visible=!goods.visible;strips[0].visible=!one.rotation.y;strips[1].visible=!two.rotation.y&&!three.rotation.y}
  mechanism('hall-wardrobe',t=>{one.rotation.y=1.62*t;two.rotation.y=-1.62*t;lit()},1.1)
  // It stops at a right angle, in front of the end of the wall: the fridge of the kitchen stands behind it.
  mechanism('hall-wine',t=>{three.rotation.y=-1.55*t;lit()},1.1);mechanism('hall-wine-power',wine.lift,.9)
  actions['hall-wine']=()=>{if(mechanisms['hall-wine'].target)mechanisms['hall-wine-power'].target=0;toggle('hall-wine')};actions['hall-wine-power']=o=>{if(!mechanisms['hall-wine'].target)return toggle('hall-wine');toggle('hall-wine-power')}
  leaves['hall-wardrobe']={o:one,at:[x[0],wardrobe],to:[-.6,0]};leaves.two={o:two,at:[x[2],wardrobe],to:[.6,0]};leaves.three={o:three,at:[x[3],wardrobe],to:[.6,0]}
 })

 let devices=new Map(),face,frames,smoked
 // --- opposite wall: switchboard, slats with hooks and a niche, mirror. All of it lies in one plane with the tile, nothing stands out ---
 tiles('z',west,-1,front,back,[[panel[0]-.003,panel[1]+.003,panel[2]-.003,panel[3]+.003],[slats[0],glass[1],-1,top+1],[front-1,slats[1],-1,shoes[1]+.0125]],{first:glass[1]})
 as('hall-panel',()=>{
  const [a,b,c,e]=panel
  if(board.buildPanel){
   const {group,parts:list,open:swing,shade}=board.buildPanel(T);group.position.set(west+.0125,(c+e)/2,(a+b)/2);group.rotation.y=-pi/2;root.add(group)
   group.traverse(o=>{
    if(!o.isMesh&&!o.isInstancedMesh)return
    parts.set(o,'hall-panel');for(const m of [o.material].flat())if(m.name==='Стекло щитка')smoked=m
   for(const m of [o.material].flat())if(m.onBeforeCompile===T.Material.prototype.onBeforeCompile&&m.isMeshStandardMaterial)m.userData.door?m.name==='Стекло щитка'?asGlass(m):inHall(m):onBoard(m,shade)
   })
   if(swing){swing(0);mechanism('hall-panel',swing,1);actions['hall-panel']=open('hall-panel')}
   // A click on a device opens its card, the rest of the board and the glass move the door.
   for(const {id,mesh:o} of list)parts.set(o,'el-'+id)
   devices=new Map([...list.map(({id,mesh:o})=>[id,o]),...supplies]);face=group
  }
 })
 // --- the hanger: sixteen walnut slats on black felt, five hooks, a walnut niche with its light in the upper board ---
 // Every piece of wood gets its own place of the picture and its own tone. along: the way the grain runs.
 function grain(geometry,along,du=0,dv=0,tone=1){
  const {position:p,normal:n,uv}=geometry.attributes,color=new Float32Array(p.count*3).fill(tone)
  for(let i=0;i<p.count;i++){
   const [x,y,z]=[p.getX(i),p.getY(i),p.getZ(i)],[a,b,c]=[n.getX(i),n.getY(i),n.getZ(i)].map(Math.abs)
   const [u,v]=along==='y'?b>.7?[z,x]:[c>.7?x:z,y]:c>.7?[y,x]:[b>.7?x:y,z]
   uv.setXY(i,.5+(u+du)*1800/1536,.5+(v+dv)*1800/2048)
  }
  geometry.setAttribute('color',new T.BufferAttribute(color,3));return geometry
 }
 as('hall-slats',()=>{
  const [a,b]=slats,rim=.006,face=west,cloth=west+.022,count=16,pitch=.043,first=(a+b)/2-pitch*(count-1)/2,wall=.012,gap=.003
  box(face,cloth+.010,shoes[1]+wall,top,a,a+rim,metal,'Боковой профиль');box(face,cloth+.010,0,top,b-rim,b,metal,'Боковой профиль')
  for(const [y0,y1] of [[shoes[1]+wall,niche[0]-wall],[niche[1]+wall,top]])box(cloth,cloth+.010,y0,y1,a+rim,b-rim,felt,'Войлок')
  const at=i=>first+pitch*i,random=i=>Math.abs(Math.sin(i*12.9898+4.1)*43758.5453)%1,turn=new T.Matrix4().makeBasis(new V(0,0,1),new V(-1,0,0),new V(0,-1,0))
  const section=new T.Shape([[-.015,0],[.015,0],[.015,.0205],[.0135,.022],[-.0135,.022],[-.015,.0205]].map(q=>new T.Vector2(...q))),list=[],hooks=[[1,1.72],[7,1.72],[13,1.72],[4,1.50],[10,1.50]]
  const cut=new T.Shape([[-.015,0],[.015,0],[.015,.0205],[.0135,.022],[.0108,.022],[.0108,.0125],[-.0108,.0125],[-.0108,.022],[-.0135,.022],[-.015,.0205]].map(q=>new T.Vector2(...q)))
  for(let i=0;i<count;i++)for(const [y0,y1] of [[shoes[1]+wall+gap,niche[0]-wall-gap],[niche[1]+wall+gap,top]])
  {
   // A slat with a hook has a pocket 9.5 mm deep for it.
   const hook=hooks.find(([k,y])=>k===i&&y>y0&&y<y1),cuts=hook?[[y0,hook[1]-.0275,section],[hook[1]-.0275,hook[1]+.0275,cut],[hook[1]+.0275,y1,section]]:[[y0,y1,section]]
   for(const [from,to,shape] of cuts)list.push(grain(new T.ExtrudeGeometry(shape,{depth:to-from,bevelEnabled:false}).applyMatrix4(turn).translate(cloth,to,at(i)),'y',random(i)*3.1,random(i+40)*2.3,.88+.22*random(i+80)))
  }
  mesh(mergeGeometries(list),oak,0,0,0,'Рейки')
  // Two boxes. One at the height of a hand: four boards mitred at the corners, the channel of the light runs through the upper one.
  // One on the floor for shoes, from the wall of the entrance door to the mirror, without a light: its bottom is the tray.
  const z1=b-rim,deep=face+.118,slot=[face+.012,face+.026],wood=[],r=z1-wall,channel=new T.MeshBasicMaterial({color:0x070707,name:'Чёрный профиль ниши'}) // its ends go into the mitred sides
  const board=(corners,x0,x1,along,k)=>{
   const edge=.0003,geometry=new T.ExtrudeGeometry(new T.Shape(corners.map(q=>new T.Vector2(...q))),{depth:x1-x0-2*edge,bevelSize:edge,bevelOffset:-edge,bevelThickness:edge,bevelSegments:1})
   wood.push(grain(geometry.rotateY(-pi/2).translate(x1-edge,0,0),along,random(k)*2.7,random(k+9)*1.9,.96+.1*random(k+5)))
  }
  for(const [c,e,z0,low] of [[...niche,a+rim,false],[...shoes,front+.0015,true]]){
   const y0=low?.0005:c-wall,y1=e+wall,end=deep+wall,l=z0+wall,upper=[[l,e],[r,e],[z1,y1],[z0,y1]],at=low?y0:c
   if(!low)board([[z0,y0],[z1,y0],[r,c],[l,c]],face,end,'z',3)
   board([[z0,y0],[l,at],[l,e],[z0,y1]],face,end,'y',5);board([[z1,y0],[z1,y1],[r,e],[r,at]],face,end,'y',7)
   if(low)board(upper,face,end,'z',11);else{board(upper,face,slot[0],'z',11);board(upper,slot[1],end,'z',11)}
   wood.push(grain(new T.BoxGeometry(.01,e-at,z1-z0-2*wall).toNonIndexed().translate(deep+.005,(at+e)/2,(z0+z1)/2),'y',1.3,.4,.98))
   if(low)continue
   box(slot[0],slot[0]+.001,e,y1,l-.010,r+.010,channel);box(slot[1]-.001,slot[1],e,y1,l-.010,r+.010,channel);box(slot[0]+.001,slot[1]-.001,e+.004,y1-.004,l-.006,r+.006,tape,'Рассеиватель ниши');box(slot[0]+.001,slot[1]-.001,y1-.004,y1,l-.010,r+.010,channel)
  }
  mesh(mergeGeometries(wood),oak,0,0,0,'Короб ниши')
  as('hall-shoes',()=>buildShoes({kit,mesh,box,inside,metal,c:shoes[0],face,deep,l:front+.0015+wall,r}))
  as('hall-hooks',()=>{
   // Sugatsune NF-45D-BL by the drawing of the maker: an arm 53 × 20 mm turns down by 45° on a body 45 × 19 mm. Here both sit in a pocket of the slat, a folded arm lies in the plane of the wall.
   hooks.forEach(([i,y],k)=>{
    const id='hall-hook-'+(k+1),z=at(i),floor=face+.0095,low=y-.0265,axis=[floor-.0022,low+.0035]
    box(floor-.0045,floor-.0002,low+.001,low+.045,z-.0095,z+.0095,black,'Крючок • корпус',.0009)
    // Under the arm: the screw and the slot of the cover.
    mesh(new T.CylinderGeometry(.0034,.0034,.0008,20).rotateZ(pi/2),steel,floor-.0047,low+.0375,z);box(floor-.0058,floor-.0040,low+.012,low+.029,z-.0045,z+.0045,seam)
    const arm=new T.Group();arm.position.set(axis[0],axis[1],z);g.add(arm);const outer=g;g=arm
    const plate=mesh(new RoundedBoxGeometry(.0030,.053,.020,3,.0009),black,face+.0020-axis[0],y-axis[1],0,'Крючок '+(k+1));box(-.0052,.0008,-.0028,.0032,-.0085,.0085,black,'Крючок • ось',.0012)
    // The rib that holds a loop.
    const rib=mesh(new T.CapsuleGeometry(.0013,.010,4,10).rotateX(pi/2),black,face+.0037-axis[0],y+.0215-axis[1],0,'Крючок • упор');g=outer
    for(const o of [plate,rib,...arm.children])o.userData.open=id
    mechanism(id,t=>{arm.rotation.z=pi/4*(t*t*(3-2*t))},.55)
    for(const o of g.children)if(o.isMesh&&o.name.startsWith('Крючок • корпус')&&!o.userData.open)o.userData.open=id
   })
   actions['hall-hooks']=o=>toggle(o.userData.open??'hall-hook-1')
  })
  as('hall-niche-decor',()=>{
   const x=face+.062,c=niche[0]
   // A low tray with a rim, the keys lie in it.
   const plate=(w,h,k)=>{const q=new T.Shape(),u=w/2,t=h/2;q.moveTo(-u+k,-t);q.lineTo(u-k,-t);q.absarc(u-k,-t+k,k,-pi/2,0);q.lineTo(u,t-k);q.absarc(u-k,t-k,k,0,pi/2);q.lineTo(-u+k,t);q.absarc(-u+k,t-k,k,pi/2,pi);q.lineTo(-u,-t+k);q.absarc(-u+k,-t+k,k,pi,1.5*pi);return q}
   const lay=(shape,depth,y,m,name,more={})=>mesh(new T.ExtrudeGeometry(shape,{depth,bevelEnabled:false,curveSegments:10,...more}).rotateX(-pi/2),m,x,y,.03,name)
   const wide=plate(.088,.200,.012);lay(wide,.003,c+.0002,metal,'Лоток');const ring=plate(.088,.200,.012);ring.holes.push(plate(.084,.196,.010));lay(ring,.011,c+.0032,metal,'Лоток')
   const key=()=>{const q=new T.Shape();q.absarc(0,0,.0115,-.32,-pi*2+.32,true);q.lineTo(.040,.0036);q.lineTo(.043,0);for(const [u,v] of [[.040,-.0036],[.036,-.0016],[.033,-.0036],[.029,-.0014],[.025,-.0036],[.020,-.0036]])q.lineTo(u,v);q.closePath();const eye=new T.Path();eye.absarc(-.005,0,.0032,0,2*pi);q.holes.push(eye);return new T.ExtrudeGeometry(q,{depth:.0018,bevelEnabled:false,curveSegments:14}).rotateX(-pi/2)}
   for(const [k,turn,y] of [[0,.55,.0034],[1,-.15,.0054],[2,-.95,.0074]]){const o=mesh(key(),brass,x+.004+.005*Math.cos(turn),c+y,.052-.005*Math.sin(turn),'Ключи');o.rotation.y=turn-pi/2+.25;o.rotation.z=-.03}
   const hoop=mesh(new T.TorusGeometry(.0135,.0009,8,40).rotateX(pi/2),brass,x+.002,c+.0085,.066,'Ключи');hoop.rotation.x=.12
   // A small vase of unglazed clay.
   const line=new T.SplineCurve([[.024,0],[.034,.012],[.043,.040],[.041,.070],[.026,.098],[.0165,.114],[.0165,.126],[.020,.135]].map(q=>new T.Vector2(...q))).getPoints(40),inner=[new T.Vector2(.0182,.1345),new T.Vector2(.0145,.124),new T.Vector2(.0145,.10),new T.Vector2(0,.095)]
   mesh(new T.LatheGeometry([new T.Vector2(0,0),...line,...inner],56),clay,x+.004,c+.0002,.315,'Ваза')
  })
 })
 as('hall-mirror',()=>{
// The glass lies in the plane of the tile, a slot of 5 mm beside it holds the strip.
  const [a,b]=glass;box(west+.006,west+.014,0,top,a+.0005,b-.0005,seam,'Кант зеркала');box(west+.002,west+.004,.01,top-.01,b-.0045,b-.0015,tape,'Лента зеркала')
  mirror(b-a-.010,top-.016,west,top/2,(a+b)/2,-pi/2,{tint:'.90,.905,.90',add:'0.',far:'.30,.26,.215',size:1536,name:'Зеркало коридора'})
 })

 // --- wall of the bedroom ---
 const handles=[...parts.keys()].filter(o=>parts.get(o)==='door-handle'&&o.parent===bathDoor)
 // The tile ends in the corner with the west wall. From here on the walls are smooth and painted.
 as('hall-paint',()=>{
  const [a,b]=balcony,[c,e]=bedroom,split=-1
  // Three sheets, so the plan of the flat takes them away one by one: by the balcony, around the door, behind the wardrobe of the bedroom.
  const behind=.24
  for(const outline of [[[-3.597,0],[a,0],[a,doorTop],[b,doorTop],[b,0],[split,0],[split,top],[-3.597,top]],[[split,0],[c,0],[c,doorTop],[e,doorTop],[e,0],[behind,0],[behind,top],[split,top]],[[behind,0],[closet,0],[closet,top],[behind,top]]])mesh(new T.ExtrudeGeometry(new T.Shape(outline.map(q=>new T.Vector2(...q))),{depth:.03,bevelEnabled:false}),paint,0,0,back,'Крашеная стена')
 })
 as('hall-bedroom-wardrobe',()=>{
  const mid=(west+closet)/2,gap=.0015,deep=3.51,z=back
  box(closet,closet+.0028,0,top,back+.0305,back+.036,seam);box(closet+.006,west-.0125,top-.002,top,back+.0015,back+.03,seam);box(closet+.0015,west-.0135,0,.008,back+.0015,back+.1,seam);
  box(closet-.018,closet,0,top,back+.0365,deep,board1);box(closet,west,0,top,deep,deep+.01,board1);box(west-.012,west,0,top,back+.0235,deep,board1)
  const goods=inside('Внутри шкафа у спальни',()=>{
   const a=closet+.002,b=west-.014,z0=back+.05,z1=deep
   buildWardrobe({kit,mesh,box,inside,shelf,material,mechanism,materials:{board1,steel,metal,seam,cloth},a,b,z0,z1})
   // A warm strip let into the front edge of each side, the diffuser looks inwards.
   for(const [wall,inward] of [[a,1],[b,-1]]){
    const band=(from,to,y0,y1,w,m,name)=>box(...[wall+inward*from,wall+inward*to].sort((p,q)=>p-q),y0,y1,2.955-w,2.955+w,m,name)
    band(-.004,.0028,.06,2.39,.008,metal,'Профиль ленты шкафа');band(.0028,.0042,.07,2.38,.0045,tape,'Лента шкафа')
   }
  });goods.visible=false
  const dark=box(closet+.007,west-.013,.009,top-.008,back+.0242,back+.0262,seam,'Темнота за створками'),strip=inside('Тёмный шов',()=>{box(mid-.0014,mid+.0014,gripTop+.001,top-.004,back+.003,back+.012,seam);box(mid-.0014,mid+.0014,.011,gripTop+.001,back+.0175,back+.0212,seam)})
  box(closet+.0001,closet+.0029,0,top,back+.0025,back+.022,seam);box(west-.0029,west+.012,0,top,back+.0012,back+.022,seam);box(west+.0015,west+.012,.001,top-.002,back+.0225,back+.06,seam)
  const one=hinge(west-.003,back,()=>{facade(mid+gap,west-.003,.010,top-.003,z,-1,-1,.035,'Шкаф у спальни • левая створка')}),two=hinge(closet+.003,back,()=>{facade(closet+.003,mid-gap,.010,top-.003,z,-1,1,.035,'Шкаф у спальни • правая створка')})
  for(const o of [one,two])o.traverse(o=>{o.userData.open='hall-bedroom-wardrobe'})
  // The leaves stand at a right angle, the arms of the lift pass between them. While its rail is out they cannot close: the lift goes up first.
  let shut=false
  const swing=t=>{const out=mechanisms['hall-bedroom-lift'].t>0,open=out?1:t;one.rotation.y=-pi/2*open;two.rotation.y=pi/2*open;goods.visible=open>0;dark.visible=strip.visible=!open;closetLight.value=open}
  mechanism('hall-bedroom-wardrobe',swing,1.1)
  const raise=mechanisms['hall-bedroom-lift'],pose=raise.apply,door=mechanisms['hall-bedroom-wardrobe']
  raise.apply=(eased,target)=>{pose(eased,target);const t=door.t;swing(t*t*(3-2*t));if(!eased&&!raise.target&&shut){shut=false;door.target=0}}
  actions['hall-bedroom-wardrobe']=o=>{
   // A click on the rail or on what hangs from it moves the lift, everything else moves the leaves.
   if(o?.userData.open==='hall-bedroom-lift'&&door.target){shut=false;return toggle('hall-bedroom-lift')}
   if(door.target&&(raise.target||raise.t>0)){shut=true;raise.target=0;return}
   shut=false;toggle('hall-bedroom-wardrobe')
  }
  actions['hall-bedroom-lift']=()=>actions['hall-bedroom-wardrobe']({userData:{open:'hall-bedroom-lift'}})
  leaves['hall-bedroom-wardrobe']={o:one,at:[west,back],to:[-.55,0]};leaves.closet2={o:two,at:[closet,back],to:[.55,0]}
 })
 as('hall-bedroom-door',()=>{
  // The frame is black through the whole wall, so no white edge shows around the opening from either side.
  const [a,b]=bedroom,e=.008,deep=3.0205
  for(const [x0,x1,y0,y1] of [[a,a+e,0,doorTop],[b-e,b,0,doorTop],[a+e,b-e,doorTop-e,doorTop]])box(x0,x1,y0,y1,back+.0005,deep,metal,'Короб двери спальни')
  const arms=[],over=(m,k)=>Object.assign(m,{polygonOffset:true,polygonOffsetFactor:-k,polygonOffsetUnits:-k}),latch=over(material('Фурнитура двери',0x232325,.34,.6),1),slot=over(material('Гнездо фурнитуры',0x050505,.9),2),bolt=over(material('Винты и язычок',0x8c8984,.35,.9),2),screw=(x,y,z,out)=>{mesh(new T.CylinderGeometry(.0034,.0034,.0005,18).rotateZ(pi/2),bolt,x+out*.0001,y,z,'Винт')}
  // The leaf: a body of black aluminium 48 mm thick, walnut in front, dark glass behind. The glass comes from src/rooms/bedroom/furniture.js,
  // it lies on the body between the rims: 3 mm thick, 2 mm smaller on every side. All four edges show the profile.
  const x0=a+e+.0015,x1=b-e-.0015,y0=.007,y1=doorTop-e-.001,rim=.0025,front=back+.0008,bed=back+.0453,glassed=bed+.0034,w=x1-x0,h=y1-y0,cx=(x0+x1)/2,cy=(y0+y1)/2
  // The hinges are hidden in the edge, the leaf turns around its inner corner and opens close to the frame.
  const door=hinge(x0,glassed,()=>{
   box(x0,x1,y0,y1,front+.003,bed,metal,'Дверь спальни')
   const around=(z0,z1,t)=>[[x0,x1,y0,y0+t],[x0,x1,y1-t,y1],[x0,x0+t,y0+t,y1-t],[x1-t,x1,y0+t,y1-t]].map(([p,q,r,s])=>new T.BoxGeometry(q-p,s-r,z1-z0).translate((p+q)/2,(r+s)/2,(z0+z1)/2))
   mesh(mergeGeometries([...around(front,front+.003,rim),...around(bed,glassed,.0019)]),metal,0,0,0,'Профиль двери')
   mesh(grain(new T.BoxGeometry(w-2*rim-.0004,h-2*rim-.0004,.0034).toNonIndexed(),'y',.37,.21),oak,cx,cy,front+.0019,'Дверь спальни • орех')
   // The magnetic latch in the free edge: a plate with rounded ends, the bolt, the square of the key, two screws.
   const z=(front+glassed)/2,plate=(w,h,t,m,x,y,name)=>{const r=w/2,q=new T.Shape();q.absarc(0,h/2-r,r,0,pi,false);q.absarc(0,-h/2+r,r,pi,2*pi,false);return mesh(new T.ExtrudeGeometry(q,{depth:t,bevelThickness:.0002,bevelSize:.0002,bevelSegments:1,curveSegments:12}).rotateY(pi/2),m,x,y,z,name)}
   plate(.018,.196,.0005,latch,x1-.0002,1.000,'Планка защёлки');box(x1+.0004,x1+.0011,1.004,1.032,z-.0055,z+.0055,bolt,'Магнитный язычок',.0003);box(x1+.0004,x1+.0009,.945,.969,z-.0055,z+.0055,slot,'Окно ключа')
   // Hidden hinges: their bodies lie in the edge at three heights.
   for(const y of [.25,1.14,2.03]){box(x0-.0004,x0+.002,y-.055,y+.055,z-.0115,z+.0115,latch,'Скрытая петля',.0004);box(x0-.0008,x0+.001,y-.030,y+.030,z-.0075,z+.0075,slot,'Гнездо петли');for(const k of [-.043,.043])screw(x0-.0004,y+k,z,-1)}
   for(const y of [.914,1.086])screw(x1+.0006,y,z,1)
   // The handle of the bathroom door, Morelli MH-63-S50 BL, in the same place of the leaf.
   for(const o of handles){const out=o.position.z>-.131?1:-1,copy=o.clone();copy.position.set(b-.055,1.012,out>0?glassed-.002:back+.0028);copy.traverse(q=>{if(q.isMesh){if(q===copy.children[0])q.position.z+=out*.0020;q.material=q===copy||q.geometry.boundingBox?.max.x<0?metal:darkGlass;parts.set(q,part)}});copy.name='Ручка Morelli';g.add(copy)}
  })
  // The strike plate and the halves of the hinges in the frame.
  const z=(front+glassed)/2;box(b-e-.0005,b-e+.001,.905,1.095,z-.010,z+.010,latch,'Ответная планка',.0004);box(b-e-.0008,b-e+.003,1.002,1.034,z-.0065,z+.0065,slot,'Гнездо язычка')
  for(const y of [.25,1.14,2.03]){box(a+e-.001,a+e+.0005,y-.055,y+.055,z-.0115,z+.0115,latch,'Скрытая петля',.0004);box(a+e-.003,a+e+.0008,y-.030,y+.030,z-.0075,z+.0075,slot,'Гнездо петли')
   // The arm between both halves is seen while the leaf stands open.
   arms.push(box(a+e-.004,a+e+.004,y-.020,y+.020,z,glassed+.004,latch,'Рычаг петли',.001))}
  mechanism('hall-bedroom-door',t=>{door.rotation.y=-1.5*t;for(const o of arms)o.visible=t>.3},1.4)
 })
 as('hall-switches',()=>{for(const x of [.217,-.903]){
  box(x-.060,x+.060,1.04,1.14,back-.009,back,metal,'Выключатель',.002);box(x-.050,x+.050,1.052,1.128,back-.0105,back-.008,seam)
  for(const k of [-1,0,1])box(x+k*.033-.0155,x+k*.033+.0155,1.053,1.127,back-.013,back-.009,metal,'Клавиша',.0012)
 }})

 // --- balcony door, balcony, view ---
 as('hall-balcony-door',()=>{
  const [a,b]=balcony,z=back+.03,w=.045,y1=doorTop
  for(const x of [a,b])box(x-(x===b?0:.012),x+(x===b?.012:0),0,y1,back+.03,back+.129,paint,'Откос');box(a,b,y1,y1+.012,back+.03,back+.129,paint)
  for(const [x0,x1,y0,y] of [[a,a+w,0,y1],[b-w,b,0,y1],[a+w,b-w,y1-w,y1]])box(x0,x1,y0,y,z,z+.07,frame,'Рама балконной двери')
  const s=.068,l=a+w+.003,r=b-w-.003
  const door=hinge(b-w,z,()=>{
   for(const [x0,x1,y0,y] of [[l,l+s,.007,y1-w-.003],[r-s,r,.007,y1-w-.003],[l+s,r-s,y1-w-.003-s,y1-w-.003],[l+s,r-s,.007,.034+s+.02]])box(x0,x1,y0,y,z-.012,z+.055,frame,'Створка балконной двери',.002)
   box(l+s,r-s,.12,y1-w-s,z+.018,z+.024,pane,'Стекло балконной двери')
   box(l+.016,l+.052,.985,1.115,z-.020,z-.012,metal,'Ручка балкона',.003);box(l+.024,l+.044,1.055,1.075,z-.060,z-.018,metal);box(l+.022,l+.165,1.054,1.076,z-.066,z-.052,metal,'Ручка балкона',.004)
   box(l+.018,l+.050,.86,.945,z-.018,z-.012,metal,'Личинка',.004)
  })
  mechanism('hall-balcony-door',t=>{door.rotation.y=1.45*t},1.4);leaves['hall-balcony-door']={o:door,at:[b,z],to:[-.76,0]}
 })
 // The balcony of the owner: along the whole bedroom, 1500 mm wide (measured from the line on the picture, not on the drawing). Clear glass in thick black
 // profile, grey tiles, a front of black aluminium composite sheets, a black ceiling.
 as('hall-balcony',()=>{
  const wall=-1.182,near=back+.30,edge=-2.70,end=7.78,sheet=.025,slab=-.10,roof=2.70,door=[3.5755,4.4155]
  const composite=material('Чёрный алюкобонд',0x060607,.36,.1),shade=material('Чёрный руст',0x040404,.9),ceiling=material('Чёрный потолок балкона',0x050505,.9),profile=material('Чёрный профиль перил',0x040405,.42,.1)
  const stone=material('Серая плитка балкона',0xffffff,.72,0,{vertexColors:true}),grout=material('Шов плитки балкона',0x232424,.95)
  const rail=inHall(new T.MeshStandardMaterial({color:0xdfe9e6,transparent:true,opacity:.13,roughness:.04,name:'Стекло перил',depthWrite:false}))
  // Tiles 600 × 600 with 3 mm joints, whole ones start at the bedroom.
  const list=[],tile=(x0,x1,z0,z1,k)=>{if(x1-x0<.004||z1-z0<.004)return;const o=new T.BoxGeometry(x1-x0,.010,z1-z0).translate((x0+x1)/2,-.005,(z0+z1)/2),tone=.098+.010*(Math.abs(Math.sin(k*12.9898+4.1)*43758.5453)%1);o.setAttribute('color',new T.Float32BufferAttribute(Array.from({length:72},(_,i)=>tone*[1,1.005,1.01][i%3]),3));list.push(o)}
  const x1=wall-sheet-.002,z0=near+sheet+.002,x0=edge+.058,z1=end-.058
  for(let i=0;x1-i*.6>x0;i++)for(let j=0;z0+j*.6<z1;j++)tile(Math.max(x0,x1-(i+1)*.6+.003),x1-i*.6,z0+j*.6,Math.min(z1,z0+(j+1)*.6-.003),i*17+j)
  // The step of the door of the living room.
  tile(balcony[0]+.001,balcony[1]-.001,sash+.0018,near+sheet-.001,91)
  mesh(mergeGeometries(list),stone,0,0,0,'Плитка балкона');box(x0+.003,x1-.003,slab+.003,-.004,z0+.003,z1-.003,grout,'Пол балкона');box(balcony[0]+.004,balcony[1]-.004,-.05,-.004,sash+.005,near+sheet-.004,grout,'Пол балкона')
  box(balcony[0]+.0025,balcony[1]-.0025,-.04,-.003,sash-.002,sash+.003,floorJoint,'Шов у балкона')
  // The front: sheets with open joints of 8 mm in one line with the doors. Every wall is a piece of its own, the plan of the flat takes them away.
  const front=(side,at,out,us,holes)=>{
   const faces=[],rows=[slab,1.14,doorTop,roof],put=([a,b,c,e],n,f)=>{const s=[b-a,e-c,f-n],m=[(a+b)/2,(c+e)/2,at+out*(n+f)/2];return side==='x'?new T.BoxGeometry(...s).translate(...m):new T.BoxGeometry(s[2],s[1],s[0]).translate(m[2],m[1],m[0])}
   let under=[[us[0]+.004,us.at(-1)-.004,slab+.004,roof-.001]];for(const [a,b,c,e] of holes)under=without(under,[a-.004,b+.004,c,e+.004])
   for(let i=0;i<us.length-1;i++)for(let j=0;j<3;j++){let r=[[us[i]+(i?.004:0),us[i+1]-(i<us.length-2?.004:0),rows[j]+(j?.004:0),rows[j+1]-(j<2?.004:0)]];for(const [a,b,c,e] of holes)r=without(r,[a,b,c,e]);for(const q of r)faces.push(put(q,.012,sheet))}
   mesh(mergeGeometries(faces),composite,0,0,0,'Алюкобонд');mesh(mergeGeometries(under.map(q=>put(q,.0005,.012))),shade,0,0,0,'Алюкобонд • руст')
  }
  front('x',near,1,[-3.618,-2.826,balcony[0],wall-sheet],[[...balcony,-1,doorTop]])
  front('z',wall,-1,[near+sheet,...door,5.25,6.09,6.93,end],[[...door,-1,doorTop]])
  // Black reveals of both doors.
  for(const [a,b] of [[balcony[0]-.012,balcony[0]],[balcony[1],balcony[1]+.012]])box(a,b,0,doorTop,near-.17,near+(a<-2?sheet:0),composite,'Откос балкона');box(balcony[0],balcony[1],doorTop,doorTop+.012,near-.17,near+sheet,composite,'Откос балкона')
  box(edge,wall-sheet,roof,roof+.02,near+sheet,end,ceiling,'Потолок балкона')
  // The railing: posts at the ends and in the corner, a bottom and a top rail 60 mm thick, whole sheets of glass between them.
  const w=.056,high=1.10,bars=[],bar=(a,b,c,d,e,f)=>bars.push(new T.BoxGeometry(b-a,d-c,f-e).translate((a+b)/2,(c+d)/2,(e+f)/2)),mid=edge+w/2,far=end-w/2,start=near+sheet,stop=wall-sheet
  for(const [a,b] of [[slab,.075],[high-.060,high]]){bar(edge,edge+w,a,b,start,end);bar(edge+w,stop,a,b,end-w,end)}
  bar(edge,edge+w,.075,high-.060,start,start+w);bar(edge,edge+w,.075,high-.060,end-w,end);bar(stop-w,stop,.075,high-.060,end-w,end)
  mesh(mergeGeometries(bars),profile,0,0,0,'Перила')
  const l0=start+w,l1=end-w,n=3;for(let i=0;i<n;i++)box(mid-.006,mid+.006,.075,high-.060,l0+(l1-l0)*i/n+(i?.005:0),l0+(l1-l0)*(i+1)/n-(i<n-1?.005:0),rail,'Стекло перил')
  box(edge+w,stop-w,.075,high-.060,far-.006,far+.006,rail,'Стекло перил')
  backdrop(-2.5,17,pi,.06)
 })

 // --- the rooms beside the hallway ---
 // Windows: a dark frame from the floor to the ceiling. side: the axis they run along, at: their plane.
 const windows=(side,at,from,to,n,m=frame)=>{for(let i=0;i<=n;i++){const u=from+(to-from)*i/n;side==='z'?box(at-.03,at+.03,0,top,u-.03,u+.03,m):box(u-.03,u+.03,0,top,at-.03,at+.03,m)}
   for(const [y0,y1] of [[0,.06],[top-.07,top]])side==='z'?box(at-.03,at+.03,y0,y1,from,to,m):box(from,to,y0,y1,at-.03,at+.03,m)}
 const finishes={loom,maple,paint,enamel,ceiling,oak,black,metal,seam,frame,board1,cloth,white,darkGlass,steel,lens,tape,outside,pane}
 const pzOut=liftSizes.pivot[1]-liftSizes.arm
 const asleep=buildBedroom({T,root,mesh,box,as,inside,hinge,floor,windows,backdrop,grain,plain,material,inHall,mechanism,mechanisms,leaves,actions,toggle,guard,west,top,doorTop,back,door:bedroom,
  materials:finishes})
 const living=buildLiving({T,root,mesh,box,as,inside,hinge,floor,windows,backdrop,grain,plain,material,mechanism,mechanisms,leaves,actions,toggle,guard,top,back,kitchen,materials:finishes})
 // Nobody walks through the clothes of the lowered rail.
 living.blocks.push(()=>mechanisms['hall-bedroom-lift'].t>.15?[closet,west,pzOut-.30,back]:[9,9,9,9])

 // --- the hall side of the bathroom door ---
 const skin=new T.Mesh(new T.BoxGeometry(.690,2.262,.003),oak);skin.position.set(.35,1.139,-.0013);plain(skin.geometry);skin.name='Дверь ванной • сторона коридора';skin.visible=false;bathDoor.add(skin);parts.set(skin,'door')
 {const {uv,position:p}=skin.geometry.attributes;for(let i=0;i<uv.count;i++)uv.setXY(i,.5+p.getX(i)*1800/1536,.5+p.getY(i)*1800/2048)}

 // --- maps in metres ---
 for(const m of Object.values(mechanisms))if(m.t===0)m.apply(0,0)
 root.updateMatrixWorld(true)
 {
  const p=new V(),n=new V()
  root.traverse(o=>{
   if(!o.isMesh||![loom,paint,enamel].includes(o.material))return
   const {position,normal,uv}=o.geometry.attributes,size=o.material===loom?1.2:.4
   for(let i=0;i<uv.count;i++){
    p.fromBufferAttribute(position,i).applyMatrix4(o.matrixWorld);n.fromBufferAttribute(normal,i).transformDirection(o.matrixWorld)
    // Around the corner the picture runs on, into the grips as well.
    const along=o.name.startsWith('Скруглённый')?bend*(pi/2-Math.atan2(n.x,n.z)):o.name.includes('створка')?p.x+p.z:Math.abs(n.x)>.7?p.z:p.x
    uv.setXY(i,along/size,Math.abs(n.y)>.7?p.z/size:p.y/size)
   }
  })
 }
 if(bathroomMirror)guard(bathroomMirror,true)
 Object.assign(actions,{'hall-entry-door':open('hall-entry-door'),'hall-entry-lock':open('hall-entry-door'),'hall-bedroom-door':open('hall-bedroom-door'),'hall-balcony-door':open('hall-balcony-door'),'hall-wardrobe':o=>toggle(o.userData.open??'hall-wardrobe'),})

 // --- where one can walk: open areas [x0, x1, z0, z1] for the eye, doorways count when their door is open ---
 const isOpen=id=>mechanisms[id]?.t>.85,free=[
  [1.20,2.25,-.54,2.77],[-1.4,2.25,2.07,2.77],...living.walk,
  [.68,1.32,.24,.66,'door'],[-.60,-.09,2.6,3.32,'hall-bedroom-door'],...asleep.walk,[-1.90,-1.32,2.6,3.45,'hall-balcony-door'],[-2.42,-1.42,3.42,7.5],[-1.50,-.55,3.84,4.16,'bed-balcony-door']
 ]
 leaves.door={o:bathDoor,at:[1.073,.10],to:[.70,0],bath:true}
 const stands=({x,z},[a,b,c,e])=>x>=a&&x<=b&&z>=c&&z<=e,inRoom=p=>inBathroom(p)&&p.x<=.79||free.some(area=>!area[4]&&stands(p,area))
 // A door that closes on someone in the doorway lets them out, but from a room a closed door lets nobody in.
 // Furniture: [x0, x1, z0, z1]. Who already stands closer than allowed, say in a view over the sofa or after a table was unfolded, may walk away from it, never further in.
 const inside1=(x,z)=>living.blocks.reduce((most,block)=>{const [a,b,c,e]=typeof block==='function'?block():block;return Math.max(most,Math.min(x-a,b-x,z-c,e-z))},0)
 const within=(x,z,here)=>{const now=inside1(x,z);return (!now||now<=inside1(here.x,here.z))&&onFloor(x,z,here)}
 const onFloor=(x,z,here)=>free.some(area=>stands({x,z},area)&&(!area[4]||isOpen(area[4])||stands(here,area)&&!inRoom(here)))
 // A view may stand closer to a wall than one can walk: from there every step that does not lead further out is open.
 const gap=(x,z)=>Math.min(...free.filter(area=>!area[4]).map(([a,b,c,e])=>Math.hypot(Math.max(a-x,0,x-b),Math.max(c-z,0,z-e))))
 // Distance to the nearest open leaf.
 const tip=new V()
 function toLeaf(x,z){
  let least=9
  for(const {o,at,to} of Object.values(leaves)){
   if(!o.rotation.y)continue
   tip.set(to[0],0,to[1]).applyQuaternion(o.quaternion);if(o===bathDoor)tip.applyAxisAngle(new V(0,1,0),-pi/2)
   const t=T.MathUtils.clamp(((x-at[0])*tip.x+(z-at[1])*tip.z)/tip.lengthSq(),0,1);least=Math.min(least,Math.hypot(x-at[0]-tip.x*t,z-at[1]-tip.z*t))
  }
  return least
 }
 const inBathroom=p=>p.x<.93&&p.x>-.95&&p.z<1.5&&p.z>-1.5
 return {
  root,oak,mirrors,inBathroom,sight,blocks:living.blocks,
  // Moves the eye; false — the step belongs to the bathroom.
  walk(p,dx,dz){
   const bathroom=inBathroom(p)&&p.x<=.79,out=!bathroom&&!within(p.x,p.z,p)&&gap(p.x,p.z)
   for(const [u,v] of [[dx,dz],[dx,0],[0,dz]]){
    const x=p.x+u,z=p.z+v
    if(bathroom&&x<=.79)return false
    if(!u&&!v||!within(x,z,p)&&!(out&&gap(x,z)<=out))continue
    const now=toLeaf(x,z);if(now<.11&&now<toLeaf(p.x,p.z))continue
    p.x=x;p.z=z;return true
   }
   return !bathroom
  },
  // Every frame: what is seen and how bright it is.
  // light: what a flat without a ceiling gets on top.
  update(on,lamp,light=0){
   openLight.value=light
   if(on&&files.wardrobe)stocking??=kit.load(files.wardrobe).catch(error=>{stocking=undefined;throw error}).catch(console.error)
   root.visible=skin.visible=on;level.value=lamp;lens.color.setRGB(.05+.9*lamp,.05+.87*lamp,.05+.8*lamp)
   // Through the smoked glass the lit board is seen better in the evening than by day.
   smoked.opacity=.52+.09*lamp
   outside.color.setRGB(.012+.988*lamp,.016+.984*lamp,.03+.97*lamp)
  },
  // Frames around devices of the switchboard: [[id, colour, width in metres]…].
  mark(list){
   frames?.traverse(o=>o.geometry?.dispose());frames?.removeFromParent();frames=undefined
   if(!list.length||!face)return
   const own=devices.get(list[0][0]);frames=new T.Group();frames.name='Выделение на щитке';own.parent.add(frames);frames.position.copy(own.position)
   for(const [id,color,w] of list){
    const o=devices.get(id);o.geometry.computeBoundingBox()
    const {min,max}=o.geometry.boundingBox,m=new T.MeshBasicMaterial({color,toneMapped:false}),z=max.z+.002,gap=.0012,[x0,x1,y0,y1]=[min.x-gap,max.x+gap,min.y-gap,max.y+gap]
    for(const [a,b,c,e] of [[x0-w,x1+w,y1,y1+w],[x0-w,x1+w,y0-w,y0],[x0-w,x0,y0,y1],[x1,x1+w,y0,y1]])frames.add(new T.Mesh(new T.BoxGeometry(b-a,e-c,.002).translate((a+b)/2,(c+e)/2,z),m))
   }
  },
  // For the export: sheets instead of live mirrors.
  asFile(on){for(const [live,copy] of mirrors){live.visible=!on;copy.visible=on}for(const change of asFile)change(on)}
 }
}
export const views={
 'Коридор • Входная дверь':[1.80,1.36,2.22,1.765,1.20,-.687,66,'straight'],
 'Коридор • Щиток':[1.45,1.5,-.452,2.419,1.5,-.452,60,'square'],
 'Блоки питания':[-.70,2.02,2.62,-.75,2.36,1.65,48,'straight'],
 'Щиток над списком':[1.10,1.5,-.452,2.419,1.18,-.452,68,'square'],
 'Коридор • Коридор':[1.70,1.42,-.52,1.72,1.16,2.897,66,'straight'],
 'Коридор • Спальня и балкон':[1.80,1.45,2.50,-3.0,1.25,2.38,74,'straight']
}
