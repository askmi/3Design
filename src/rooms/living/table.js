// The dining table and its chairs.
import * as T from 'three'
import {level} from '../hallway/light.js'
import {suede} from '../soft.js'
import {back as violinBack,frame as violinFrame,seat as violinSeat} from './violin.js'
const pi=Math.PI,top=2.6
// Kave Home Axis: 1200 × 800 mm closed, 1800 × 800 mm open, 750 mm high. The middle; half of the closed length and of the depth.
const place={x:-3.20,z:1.18,w:.60,d:.40}

export function table({mesh,box,as,inside,mechanism,mechanisms,actions,toggle,blocks,make,seam,m,merged,cube,shade,porcelain}){
 // --- the table: the halves part from the middle, the folded leaf rises between them, opens and lies flush, the halves close on it ---
 // Looped wool: round loops of 3 mm with a pile of 2 mm in four layers (violin.js), uv.x is the height of the layer. They stay with the chair when it moves.
 const own={vertexHead:'varying vec3 ownAt;varying vec2 ownUv;varying mat3 ownTurn;\n',vertex:[['#include <begin_vertex>','#include <begin_vertex>\nownAt=position;ownUv=uv;ownTurn=mat3(modelMatrix);']]},ownHead=suede.head+'varying vec3 ownAt;varying vec2 ownUv;varying mat3 ownTurn;\n'
 const loops={...own,vertex:[['#include <begin_vertex>','#include <begin_vertex>\nownAt=position-normal*uv.x*.0022;ownUv=uv;ownTurn=mat3(modelMatrix);']],key:'loops',head:ownHead+`vec4 knots(vec3 p){vec3 q=p/.0030+(vec3(knot(p*420.),knot(p*420.+40.),knot(p*420.+80.))-.5)*.9,i=floor(q-.5);float best=9.,tone=0.;vec3 away=vec3(0.);for(int k=0;k<8;k++){vec3 c=i+vec3(k&1,(k>>1)&1,k>>2),r=fract(sin(vec3(dot(c,vec3(127.1,311.7,74.7)),dot(c,vec3(269.5,183.3,246.1)),dot(c,vec3(113.5,271.9,124.6))))*43758.5453),d=q-c-.5-(r-.5)*.60;float m=dot(d,d);if(m<best){best=m;away=d;tone=r.x;}}return vec4(away,best+.12*(tone-.5));}
`,fragment:[['#include <normal_fragment_maps>',`{
 float near=clamp(1.5-length(fwidth(ownAt))/.0050,0.,1.);vec4 k=knots(ownAt);float pile=clamp(1.08-k.w*1.9,0.,1.),far=knot(ownAt*85.)*.5+knot(ownAt*33.)*.5;
 if(ownUv.x>0.&&pile<ownUv.x*.90*near)discard;
 vec3 side=ownTurn*k.xyz;vec3 eye=normalize(vViewPosition);normal=normalize(normal+mat3(viewMatrix)*side*1.1*near);normal=normalize(normal+eye*max(.25-dot(normal,eye),0.));diffuseColor.rgb*=.95+near*(.26*(smoothstep(0.,.9,pile)-.62)+.20*dot(side,vec3(-.62,.45,.60)))+.06*far;}`],['/*FACE*/','{float rim=pow(1.-max(dot(n,v),0.),2.6);bedAir*=1.+.45*rim;}']]}
 // Solid American walnut: fine straight fibres follow the bent piece, a few dark year lines, open pores. What is finer than a pixel turns into its mean.
 const walnutGrain={...own,key:'walnut',head:ownHead,fragment:[['#include <map_fragment>',`#include <map_fragment>
 {float u=ownUv.x,w=ownUv.y+.0030*sin(u*7.+1.3)+.0012*sin(u*19.),px=length(fwidth(ownUv));vec3 keep=clamp(1.4-px*vec3(260.,620.,1300.),0.,1.);
 float year=knot(vec3(u*2.6,w*260.,1.)),band=knot(vec3(u*6.,w*620.,5.)),fine=knot(vec3(u*16.,w*1500.,9.)),pore=smoothstep(.66,.84,knot(vec3(u*85.,w*1900.,3.)))*keep.z,dark=smoothstep(.60,.78,year)*keep.x;
 float tone=mix(.5,year,keep.x)*.25+mix(.5,band,keep.y)*.40+mix(.5,fine,keep.z)*.35;
 diffuseColor.rgb*=mix(vec3(.50,.48,.47),vec3(1.50,1.52,1.53),smoothstep(.22,.78,tone))*(1.-.30*dark)*(1.-.30*pore);}`]]}
 const chairs=[],legs=make('Ножки гостиной',0x2b211b,.38,.8),loopy=make('Букле стула',0xa8947a,1,0,{vertexColors:true},loops),walnut=make('Американский орех',0x3d2f25,.82,0,{},walnutGrain),matte=make('Чёрная рама стула',0x131211,.58,.15),violin=[[violinSeat(),loopy,'сиденье'],[violinBack(),walnut,'спинка'],[violinFrame(),matte,'рама']]
 const chair=(x,z,turn,name)=>{const o=inside(name,()=>{for(const [geometry,material,part] of violin)mesh(geometry,material,0,0,0,'GUBI Violin Dining Chair • '+part);shade(-.19,.19,-.20,.20,.15,.34)});o.position.set(x,0,z);o.rotation.y=turn;return o}
 as('liv-table',()=>{
  const {x,z,w,d}=place,ceramic=make('Керамогранит стола',0xffffff,.55,0,{map:porcelain,bumpMap:porcelain,bumpScale:.0003}),core=make('Подложка крышки',0x2a2622,.8)
  const H=.750,slab=.006,thick=.018,half=.299,out=.306
  // A plate in plan from a to b, its corners at the ends `ends` rounded.
  const plate=(a,b,y0,y1,D,r,ends)=>{const s=new T.Shape(),q=(e,v)=>ends.includes(e)?v:.0008,l=q(-1,r),k=q(1,r),bevel=.0006
   const A=a+bevel,B=b-bevel,E=D-bevel;s.moveTo(A+l,-E);s.lineTo(B-k,-E);s.absarc(B-k,-E+k,k,-pi/2,0);s.lineTo(B,E-k);s.absarc(B-k,E-k,k,0,pi/2);s.lineTo(A+l,E);s.absarc(A+l,E-l,l,pi/2,pi);s.lineTo(A,-E+l);s.absarc(A+l,-E+l,l,pi,3*pi/2)
   return new T.ExtrudeGeometry(s,{depth:y1-y0-2*bevel,bevelThickness:bevel,bevelSize:bevel,bevelSegments:2,curveSegments:10}).rotateX(-pi/2).translate(0,y0+bevel,0)}
  // One picture over the open table: `at` is where the plate stands in it.
  const top=(a,b,at,ends,name,y)=>{const g=plate(a,b,y-slab,y,d,.045,ends),q=g.attributes.position,uv=g.attributes.uv;for(let i=0;i<q.count;i++)uv.setXY(i,(q.getX(i)+at+.9)/1.8,(d-q.getZ(i))/(2*d));mesh(g,ceramic,0,0,0,name)
   const in_=e=>ends.includes(e)?.014:.001;mesh(plate(a+in_(-1),b-in_(1),y-thick,y-slab-.0001,d-.014,.035,ends),core,0,0,0,'Подложка крышки')}
  // Four thin round legs of black steel. The apron: long rails on the frame and a skirt on each half above them, one dark band; the guides run inside.
  const frame=[],guides=[];for(const u of [-1,1])for(const v of [-1,1])frame.push(new T.CylinderGeometry(.019,.012,.689,32).translate(x+u*(w-.065),.3445,z+v*(d-.040)))
  const side=v=>z+v*(d-.030)
  for(const v of [-1,1]){frame.push(cube(x-w+.065,x+w-.065,.648,.692,side(v)-.011,side(v)+.011));guides.push(cube(x-w+.08,x+w-.08,.680,.690,z+v*(d-.080)-.009,z+v*(d-.080)+.009))}
  for(const u of [-.16,.16])frame.push(cube(x+u-.015,x+u+.015,.650,.670,z-d+.07,z+d-.07))
  mesh(merged(frame),legs,0,0,0,'Каркас стола');mesh(merged(guides),legs,0,0,0,'Направляющие')
  const halves=[-1,1].map(u=>{const o=inside('Половина крышки',()=>{top(...(u<0?[-w,-.0005]:[.0005,w]),u*.30,[u],u<0?'Крышка левая':'Крышка правая',H)
    const run=[];for(const v of [-1,1]){const at=v*(d-.080);run.push(cube(...[u*.40,u*.55].sort((p,q)=>p-q),.6905,H-thick-.0002,at-.012,at+.012),cube(...[u*.08,u*.55].sort((p,q)=>p-q),H-thick-.004,H-thick-.0002,at-.006,at+.006))}mesh(merged(run),legs,0,0,0,'Каретки');const skirt=[-1,1].map(v=>cube(...[u*.005,u*(w-.065)].sort((p,q)=>p-q),.696,H-thick-.004,v*(d-.030)-.009,v*(d-.030)+.009));mesh(merged(skirt),legs,0,0,0,'Царга половины')});return o})
  // The leaf: two boards on a hinge. Folded they lie ceramic to ceramic under the top; the second one turns over.
  const leaf=inside('Вставка стола',()=>{}),lid=inside('Створка вставки',()=>{})
  const into=(o,f)=>{const list=inside('Часть вставки',f);o.add(list)}
  into(leaf,()=>{top(-half,-.00025,0,[],'Вставка A',0);const l=[];for(const v of [-.22,.22])l.push(cube(-.24,-.03,-thick-.016,-thick-.0002,v-.012,v+.012));mesh(merged(l),legs,0,0,0,'Подъёмник вставки')})
  into(lid,()=>top(.00025,half,0,[],'Вставка B',0))
  leaf.add(lid)
  for(const o of halves)o.position.z=z
  chairs.push(...[[-1,pi+.03],[1,-.025]].map(([s,turn],i)=>as('liv-chairs',()=>chair(x+(i?.02:-.015),z+s*(d+.17),turn,'Стул '+(i+1)))))
  shade(x-w+.05,x+w-.05,z-d+.05,z+d-.05,.42,.22)
  const set=t=>{const S=T.MathUtils.smoothstep,apart=out*S(t,0,.30)-(out-.30)*S(t,.84,1);halves[0].position.x=x-apart;halves[1].position.x=x+apart
   // Stored, the leaf lies inside the closed apron: it shows once the halves have left it.
   leaf.visible=apart>.299
   leaf.position.set(x,.711+(H-.711)*S(t,.30,.50),z);lid.rotation.z=pi*(1-S(t,.50,.82))}
  mechanism('liv-table',set,3)
  set(0)
  actions['liv-table']=()=>toggle('liv-table')
  blocks.push(()=>{const s=mechanisms['liv-table'].t>0?.31:0;return [x-w-s-.12,x+w+s+.12,z-d-.42,z+d+.42]})
 })
 return {chair,legs}
}
