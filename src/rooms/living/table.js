// The dining table and its chairs (scripts/blender/chair.py).
import * as T from 'three'
import {level} from '../hallway/light.js'
import {suede} from '../soft.js'
import chairLines from '../../../scripts/blender/chair.json'
import armLines from '../../../scripts/blender/armchair.json'
const pi=Math.PI,top=2.6
// Bontempi Barone 52.86: round ø 1250 mm, 1750 × 1250 mm open, 750 mm high. The middle, the radius, half of the leaf.
const place={x:-3.20,z:1.40,R:.625,half:.25}

// A flat bent strip 100 × 25 mm with chamfers, cut level at both ends. It leaves the floor at the angle `a`, passes the middle and
// reaches the frame on the far side, turned by 25°, so the four miss each other.
function strip(a,x,z){const V=T.Vector3,at=(r,g,y)=>new V(Math.cos(g)*r,y,Math.sin(g)*r),P=at(.50,a,0),Q=at(.46,a+pi*205/180,.682),M=P.clone().lerp(Q,.5).add(at(.11,a+pi*205/180-pi/2,-.10))
 const curve=new T.QuadraticBezierCurve3(P,M,Q),side=new V(Q.z-P.z,0,P.x-Q.x).normalize(),N=64,w=.050,h=.0125,c=.004
 const cut=[[w-c,h],[-w+c,h],[-w,h-c],[-w,-h+c],[-w+c,-h],[w-c,-h],[w,-h+c],[w,h-c]],rings=[],p=[],ix=[]
 for(let i=0;i<=N;i++){const t=i/N,o=curve.getPoint(t),d=curve.getTangent(t),up=new V().crossVectors(d,side).normalize()
  rings.push(cut.map(([u,v])=>{const q=o.clone().addScaledVector(side,u).addScaledVector(up,v);if(i===0||i===N)q.addScaledVector(d,(o.y-q.y)/d.y);return q.add(new V(x,0,z))}))}
 // Each face is a strip of its own: the light runs smoothly along it and breaks at the edges only.
 const put=q=>p.push(q.x,q.y,q.z)-1
 for(let k=0;k<8;k++){const l=(k+1)%8,first=p.length/3;for(const r of rings){put(r[k]);put(r[l])}for(let i=0;i<N;i++){const A=first+2*i;ix.push(A,A+1,A+3,A,A+3,A+2)}}
 for(const [r,turn] of [[rings[0],false],[rings[N],true]]){const first=p.length/3;r.forEach(put);for(let k=1;k<7;k++)ix.push(first,first+(turn?k:k+1),first+(turn?k+1:k))}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(p.length/3*2),2));g.setIndex(ix);g.computeVertexNormals();return g}

export function table({mesh,box,as,inside,mechanism,mechanisms,actions,toggle,blocks,make,neva,vera,materials,merged,cube,shade,porcelain}){
 // --- the table: the halves part from the middle, one solid leaf rises between them and lies flush, the halves close on it ---
 // The walnut of the kitchen fronts. Its fibres lie along the picture, here along the nearest line of the frame: they follow every bend.
 const walnut=make('Орех стульев',0xffffff,.5,0,{map:materials.oak.map,bumpMap:materials.oak.map,bumpScale:.0006,vertexColors:true});walnut.color.setRGB(.66,.64,.61)
 // A change of the decor changes this wood too.
 const wooden=o=>{o.onBeforeRender=()=>{walnut.map=walnut.bumpMap=materials.oak.map};return o}
 const grain=(g,lines,flat)=>{const samples=Object.values(lines.curves).flatMap((c,n)=>[-1,1].flatMap(side=>{const curve=new T.CatmullRomCurve3(c.map(q=>new T.Vector3(q[0]*side,q[1],q[2]))),length=curve.getLength();return curve.getSpacedPoints(90).map((p,i)=>({p,t:curve.getTangentAt(i/90),s:length*i/90+n*.37+side*.13}))}))
  const q=g.attributes.position,uv=new Float32Array(q.count*2),v=new T.Vector3(),d=new T.Vector3(),put=(i,along,across)=>{uv[2*i]=.5+across*1800/1536;uv[2*i+1]=.5+along*1800/2048}
  for(let i=0;i<q.count;i++){v.fromBufferAttribute(q,i);let near=1e9,at;for(const c of samples){const far=v.distanceToSquared(c.p);if(far<near){near=far;at=c}}
   if(flat?.(v,near)){put(i,v.z,v.x);continue}d.subVectors(v,at.p);const across=new T.Vector3().crossVectors(at.t,Math.abs(at.t.y)>.9?new T.Vector3(1,0,0):new T.Vector3(0,1,0)).normalize();put(i,at.s+d.dot(at.t),d.dot(across)+.6*d.dot(across.clone().cross(at.t)))}
  g.setAttribute('uv',new T.BufferAttribute(uv,2));return g}
 // Cloth and leather, from the place on the thing: it moves with it.
 const own={vertexHead:'varying vec3 ownAt;\n',vertex:[['#include <begin_vertex>','#include <begin_vertex>\nownAt=position;']]},head=suede.head+'varying vec3 ownAt;\n'
 // Coarse basket cloth, 2.8 mm from knot to knot: cream knots between black-brown threads, each a little other in size, place and tone.
 // The picture holds 40 × 40 of them, so far off it melts into one even tone.
 const pitch=.0028,knots=40
 const weave=(()=>{const n=640,c=n/knots,colour=new Uint8Array(n*n*4),height=new Uint8Array(n*n*4),rnd=(a,b,k=0)=>{const q=Math.sin(((a+knots)%knots)*127.1+((b+knots)%knots)*311.7+k*74.7)*43758.5453;return q-Math.floor(q)}
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
   // The highest thread over this point: knots reach over the edges of their cells.
   let top=0,tone=[30,25,21];const i0=x/c|0,j0=y/c|0
   for(let i=i0-1;i<=i0+1;i++)for(let j=j0-1;j<=j0+1;j++){
    const warp=(i+j&1)===0,u=(x+.5)/c-i-.5-.16*(rnd(i,j,1)-.5),v=(y+.5)/c-j-.5-.16*(rnd(i,j,2)-.5),turn=.5*(rnd(i,j,3)-.5),a=u*Math.cos(turn)+v*Math.sin(turn),b=v*Math.cos(turn)-u*Math.sin(turn)
    const size=.9+.25*rnd(i,j,4),q=1-(warp?(a/.56)**2+(b/.66)**2:(a/.66)**2+(b/.52)**2)/size;if(q<=0)continue
    const h=Math.sqrt(q)*(warp?1:.82);if(h<=top)continue;top=h
    const fibre=.90+.10*Math.sin((warp?b*9+a*15:a*9+b*15)*2.2+rnd(i,j,5)*6),light=fibre*(.38+.62*h)*(.90+.20*rnd(i,j,6)),cream=warp
    tone=(cream?[168,159,145]:[50,42,36]).map(w=>w*light)}
   const k=(y*n+x)*4;colour.set([...tone,255],k);height.set([top*255,top*255,top*255,255],k)}
  return [colour,height].map((data,i)=>Object.assign(new T.DataTexture(data,n,n),{wrapS:T.RepeatWrapping,wrapT:T.RepeatWrapping,magFilter:T.LinearFilter,minFilter:T.LinearMipmapLinearFilter,generateMipmaps:true,anisotropy:8,colorSpace:i?T.NoColorSpace:T.SRGBColorSpace,needsUpdate:true}))})()
 // Wool does not shine, not even along the surface.
 const tweed=make('Двухцветная рогожка',0xbfbdbb,.97,0,{map:weave[0],bumpMap:weave[1],bumpScale:.0014,vertexColors:true,envMapIntensity:.4},{key:'tweed',fragment:[['#include <lights_physical_fragment>','#include <lights_physical_fragment>\nmaterial.specularColor*=.1;material.specularColorBlended*=.1;material.specularF90=.06;']]})
 // The cloth in metres over the surface: each face takes the plane it mostly lies in.
 const metres=g=>{const o=g.index?g.toNonIndexed():g,q=o.attributes.position,uv=new Float32Array(q.count*2),v=[new T.Vector3(),new T.Vector3(),new T.Vector3()],n=new T.Vector3(),e=new T.Vector3()
  for(let i=0;i<q.count;i+=3){v.forEach((p,k)=>p.fromBufferAttribute(q,i+k));n.subVectors(v[1],v[0]).cross(e.subVectors(v[2],v[0]));const a=[Math.abs(n.x),Math.abs(n.y),Math.abs(n.z)],main=a.indexOf(Math.max(...a))
   v.forEach((p,k)=>{uv[2*(i+k)]=(main===0?p.z:p.x)/(pitch*knots);uv[2*(i+k)+1]=(main===1?p.z:p.y)/(pitch*knots)})}
  o.setAttribute('uv',new T.BufferAttribute(uv,2));return o}
 const hide=make('Тёмная кожа кресла',0x1a100b,.62,0,{vertexColors:true,envMapIntensity:.3},{...own,key:'hide',head,fragment:[['#include <normal_fragment_maps>','{vec3 w=vec3(knot(ownAt*420.),knot(ownAt*420.+5.),knot(ownAt*420.+9.))-.5;normal=normalize(normal+w*.16);diffuseColor.rgb*=.92+.16*knot(ownAt*18.);}']]}),thread=make('Строчка кресла',0x8d6f55,.8,0,{vertexColors:true})
 const chairs=[],legs=make('Ножки гостиной',0x2b211b,.38,.8),linen=make('Светлый лён стула',0xc4baa9,.95,0,{vertexColors:true},{key:'flax',head:suede.head,fragment:[['#include <normal_fragment_maps>','{float a=knot(hallPos*vec3(900.,300.,900.)),b=knot(hallPos*vec3(300.,900.,300.));diffuseColor.rgb*=.84+.16*a+.16*b;normal=normalize(normal+(vec3(a,b,knot(hallPos*700.))-.5)*.18);}']]})
 const parts=Object.fromEntries(neva.map(q=>[q.name,q.geometry]));grain(parts.wood,chairLines,(v,near)=>v.y<.455&&near>.0009)
 const chair=(x,z,turn,name)=>{const o=inside(name,()=>{wooden(mesh(parts.wood,walnut,0,0,0,'Artisan Neva • орех'));mesh(parts.cushion,linen,0,0,0,'Artisan Neva • сиденье');shade(-.19,.19,-.20,.20,.15,.34)});o.position.set(x,0,z);o.rotation.y=turn;return o}
 // The armchair in the corner by the two windows, turned to the room and the sofa.
 const soft=Object.fromEntries(vera.map(q=>[q.name,q.geometry]));grain(soft.wood,armLines);soft.fabric=metres(soft.fabric)
 // The frame stands against the glass, where the light washes wood out: a deeper tone keeps it level with the chairs.
 const frame=walnut.clone();frame.onBeforeCompile=walnut.onBeforeCompile;frame.customProgramCacheKey=walnut.customProgramCacheKey;frame.color.setRGB(.46,.41,.36);frame.envMapIntensity=.35;frame.roughness=.63
 const armchair=()=>{const o=inside('Кресло Porada Vera',()=>{mesh(soft.wood,frame,0,0,0,'Porada Vera • орех').onBeforeRender=()=>{frame.map=frame.bumpMap=materials.oak.map};for(const [part,material,name] of [['fabric',tweed,'подушки'],['leather',hide,'кожаный пояс'],['stitch',thread,'строчка']])mesh(soft[part],material,0,0,0,'Porada Vera • '+name);shade(-.30,.30,-.34,.28,.20,.30)});o.position.set(-4.43,0,2.76);o.rotation.y=-.5;return o}
 as('liv-table',()=>{
  const {x,z,R,half}=place,H=.750,ceramic=make('Керамика стола',0xffffff,.38,0,{map:porcelain,bumpMap:porcelain,bumpScale:.0002,envMapIntensity:.45}),glass=make('Стекло крышки',0xc4cfca,.12,0),nickel=make('Полированный тёмный никель',0x55565a,.18,1,{envMapIntensity:.7})
  const flat=(shape,y0,y1,bevel)=>new T.ExtrudeGeometry(shape,{depth:y1-y0-2*bevel,bevelThickness:bevel,bevelSize:bevel,bevelOffset:-bevel,bevelSegments:2,curveSegments:48}).rotateX(-pi/2).translate(0,y0+bevel,0)
  // A half disc of the top on the side u, and the half ring of the frame under it, 25 mm in from the edge.
  const ends=u=>u>0?[-pi/2,pi/2]:[pi/2,3*pi/2],disc=(u,r)=>{const s=new T.Shape();s.absarc(0,0,r,...ends(u));return s},ring=(u,r,t)=>{const s=new T.Shape(),[a,b]=ends(u);s.absarc(0,0,r,a,b);s.absarc(0,0,r-t,b,a,true);return s}
  const slab=(a,b,D)=>{const s=new T.Shape();s.moveTo(a,-D);s.lineTo(b,-D);s.lineTo(b,D);s.lineTo(a,D);return s}
  // One picture over the open table: `at` is where the plate stands in it.
  const picture=(g,at)=>{const q=g.attributes.position,uv=g.attributes.uv;for(let i=0;i<q.count;i++)uv.setXY(i,(q.getX(i)+at)/2.083+.5,.5-q.getZ(i)/(2*R));return g}
  const plates=(shape,at,y,name)=>{mesh(picture(flat(shape,y-.004,y,.0008),at),ceramic,0,0,0,name);mesh(flat(shape,y-.010,y-.0041,.0012),glass,0,0,0,'Стекло под керамикой')}
  // The base: four strips and the flat cross that carries the guides.
  mesh(merged([0,1,2,3].map(i=>strip(pi/4+i*pi/2,x,z))),nickel,0,0,0,'Опора стола: четыре гнутые полосы')
  mesh(merged([0,1,2,3].map(i=>cube(-.02,.47,.676,.689-i*.0002,-.035,.035).rotateY(-(pi/4+i*pi/2+pi*205/180)).translate(x,0,z))),nickel,0,0,0,'Крестовина опоры')
  const halves=[-1,1].map(u=>{const o=inside('Половина крышки',()=>{plates(disc(u,R),u*half,H,u<0?'Крышка левая':'Крышка правая')
    mesh(flat(ring(u,R-.025,.008),.690,H-.0102,.0015),nickel,0,0,0,'Обод крышки')
    mesh(merged([-1,1].map(v=>cube(...[u*.01,u*.42].sort((p,q)=>p-q),.700,.730,v*.30-.012,v*.30+.012))),nickel,0,0,0,'Направляющие')});return o})
  // The leaf is one piece of 500 × 1250 mm with its two straight lengths of the frame. It rises level, it does not fold.
  const leaf=inside('Вставка стола',()=>{plates(slab(-half+.00025,half-.00025,R),0,0,'Вставка цельная')
   mesh(merged([-1,1].map(v=>cube(-half+.0005,half-.0005,.690-H,-.0102,v*(R-.029)-.004,v*(R-.029)+.004))),nickel,0,0,0,'Обод вставки')})
  for(const o of halves)o.position.z=z
  chairs.push(...[[-1,pi+.03],[1,-.025]].map(([s,turn],i)=>as('liv-chairs',()=>chair(x+(i?.02:-.015),z+s*(R+.12),turn,'Стул '+(i+1)))))
  shade(x-.46,x+.46,z-.46,z+.46,.42,.22)
  const set=t=>{const S=T.MathUtils.smoothstep,apart=half*S(t,0,.40);halves[0].position.x=x-apart;halves[1].position.x=x+apart
   // Stored, the leaf is under the closed top: it shows once the halves have left it.
   leaf.visible=apart>half-.0002
   leaf.position.set(x,H-.035*(1-S(t,.40,.90)),z)}
  mechanism('liv-table',set,3)
  set(0)
  actions['liv-table']=()=>toggle('liv-table')
  blocks.push(()=>{const s=mechanisms['liv-table'].t>0?half:0;return [x-R-s-.12,x+R+s+.12,z-R-.42,z+R+.42]})
 })
 return {chair,legs,armchair}
}
