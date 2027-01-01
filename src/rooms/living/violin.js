// GUBI Violin Dining Chair, a back of walnut and a soft seat, 540 × 760 × 520 mm. The joints of the frame are measured from two photos of GUBI: both cameras were found together with the points.
// Metres, the middle of the chair in zero, who sits on it looks to -z.
import * as T from 'three'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'
const pi=Math.PI,V=T.Vector3,smooth=T.MathUtils.smoothstep,lerp=T.MathUtils.lerp
// Right side; the left one is its mirror. foot, bend under the seat, where the rail meets the back leg, the back leg from its foot to the back, the crossbar, the two rods.
const foot=[.204,-.2425],bend=[.181,.418,-.2135],joint=[.2385,.391,.1355],rear=[.241,.2400],hold=[.2395,.667,.0585],bar=[.2385,.269,.1695],rod=[.0125,.694,.2525]
// The back in plan: an ellipse with its middle behind the seat. t from -1 to 1.
const wide=.2602,deep=.318,far=.2545,reach=1.42,plan=t=>[wide*Math.sin(t*reach),far-deep+deep*Math.cos(t*reach)]
const under=t=>lerp(.692,.6605,smooth(Math.abs(t),.05,.95)),over=t=>lerp(.759,.7120,smooth(Math.abs(t),.10,1.10))

// Rows of points into a smooth skin; `closed`: every row is a ring.
const skin=(rows,uvs)=>{const n=rows[0].length,position=[],uv=[],index=[];rows.forEach((row,j)=>row.forEach((p,i)=>{position.push(...p);uv.push(...uvs(j,i))}));for(let j=0;j<rows.length-1;j++)for(let i=0;i<n-1;i++){const a=j*n+i,b=a+1,c=a+n,d=c+1;index.push(a,b,c,b,d,c)}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(position,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(index);g.computeVertexNormals()
 // The first and the last point of a ring are one place: one normal for both.
 const q=g.attributes.normal;for(let j=0;j<rows.length;j++){const a=j*n,b=a+n-1,v=new V(q.getX(a)+q.getX(b),q.getY(a)+q.getY(b),q.getZ(a)+q.getZ(b)).normalize();q.setXYZ(a,...v);q.setXYZ(b,...v)}return g}
// A round tube with its own radius at every place, u from 0 to 1.
const tube=(points,radius,steps=40,sides=20)=>{const path=points instanceof T.Curve?points:new T.LineCurve3(...points),g=new T.TubeGeometry(path,steps,1,sides),n=g.attributes.position,c=new V();for(let i=0;i<n.count;i++){const u=Math.floor(i/(sides+1))/steps,r=radius(u);path.getPointAt(u,c);n.setXYZ(i,c.x+(n.getX(i)-c.x)*r,c.y+(n.getY(i)-c.y)*r,c.z+(n.getZ(i)-c.z)*r)}return g}

export function back(){
 const rows=[],across=[],N=150,M=44
 for(let j=0;j<=N;j++){
  const t=-1+2*j/N,[x,z]=plan(t),[x1,z1]=plan(t+.002),l=Math.hypot(x1-x,z1-z),nx=(z1-z)/l,nz=-(x1-x)/l
  // The ends are rounded over 14 mm, the piece is thicker in the middle.
  const end=(1-Math.abs(t))*.43/.014,shut=end<1?Math.sqrt(Math.max(1-(1-end)**2,0)):1,half=lerp(.0135,.0100,smooth(Math.abs(t),.15,1))*(.25+.75*shut),a=under(t),b=over(t),mid=(a+b)/2,tall=(b-a)/2*(.72+.28*shut),row=[],off=[]
  for(let i=0;i<=M;i++){const q=i/M*2*pi,c=Math.cos(q),s=Math.sin(q),e=.30,u=Math.sign(c)*Math.abs(c)**e*half*(j%N?1:0),v=Math.sign(s)*Math.abs(s)**e*tall*(j%N?1:0)
   // The inner side leans back a little to the top.
   row.push([x+nx*u,mid+v,z+nz*u]);off.push(u)}
  rows.push(row);across.push(off)
 }
 // One solid piece: the fibres run on over the top and the bottom.
 return skin(rows,(j,i)=>[j/N*.86,rows[j][i][1]-.66+across[j][i]*.9])
}

export function seat(){
 // In plan a triangle with soft corners: wide in front, narrow between the back legs.
 const rim=q=>{const c=Math.cos(q),s=Math.sin(q),r=.2280-.0170*Math.cos(3*(q+pi/2));return [c*r*1.160,s*r*(s>0?.96:.990)-.043]},rows=[],N=120,M=34
 const crown=(x,z)=>.0100*smooth(Math.abs(x),.03,.19)*smooth(-z,-.02,.20)-.008*Math.exp(-(x*x)/.0040)*smooth(z,.06,.19)
 for(let j=0;j<=M;j++){const k=j/M,row=[]
  for(let i=0;i<=N;i++){const [X,Z]=rim(i/N*2*pi),f=k*pi,up=f<pi/2,r=Math.abs(Math.sin(f))**(up?.72:.60),c=Math.cos(f),x=X*r,z=Z*r-.030*(1-r),y=.446+(up?.038*Math.abs(c)**.62+crown(x,z)*Math.min(c*2.2,1):-(.0215+.011*smooth(z,-.02,.19))*Math.abs(c)**.55)-.034*smooth(z,-.12,.205)
   row.push([x,y,z])}
  rows.push(row)}
 const g=skin(rows,(j,i)=>[rows[j][i][0],rows[j][i][2]]),n=g.attributes.normal,p=g.attributes.position,tone=[]
 for(let i=0;i<=N;i++){n.setXYZ(i,0,1,0);n.setXYZ(M*(N+1)+i,0,-1,0)}
 for(let i=0;i<p.count;i++){const v=.34+.66*smooth(p.getY(i),.424,.452);tone.push(v,v,v)}g.setAttribute('color',new T.Float32BufferAttribute(tone,3))
 // The pile: four layers over the cloth, the shader leaves only the loops of each. They sink into the cloth under the rim. The cloth lies deeper by the height of the pile, so the seat keeps its size.
 const layer=h=>{const o=g.clone(),q=o.attributes.position,uv=o.attributes.uv,last=Math.round(M*.66);for(let j=0;j<=M;j++)for(let i=0;i<=N;i++){const k=j*(N+1)+i,up=(h-1)*.0022*(1-smooth(j/M,.56,.64))-(h?.0006*smooth(j/M,.60,.66):0);q.setXYZ(k,p.getX(k)+n.getX(k)*up,p.getY(k)+n.getY(k)*up,p.getZ(k)+n.getZ(k)*up);uv.setXY(k,h,0)}
  if(h)o.setIndex([...g.index.array].slice(0,last*N*6));return o}
 for(let i=0;i<p.count;i++)g.attributes.uv.setXY(i,0,0)
 return mergeGeometries([0,.25,.5,.75,1].map(layer))
}

export function frame(){
 const list=[]
 for(const s of [1,-1]){
  const at=(x,y,z)=>new V(s*x,y,z),f=at(foot[0],.006,foot[1]),b=at(...bend),j=at(...joint),r=at(rear[0],.006,rear[1]),h=at(...hold)
  // The front leg and the rail are one tube, bent under the seat.
  const d=.042,path=new T.CurvePath(),p=b.clone().lerp(f,d/b.distanceTo(f)),q=b.clone().lerp(j,d/b.distanceTo(j));path.add(new T.LineCurve3(f,p));path.add(new T.QuadraticBezierCurve3(p,b,q));path.add(new T.LineCurve3(q,j));list.push(tube(path,u=>lerp(.0062,.0090,smooth(u,0,.42))-.0012*smooth(u,.62,.9),110))
  list.push(tube([r,h.clone().add(new V().subVectors(h,r).normalize().multiplyScalar(.010))],u=>u<.55?lerp(.0062,.0086,smooth(u,0,.5)):lerp(.0086,.0060,smooth(u,.55,1)),48))
  for(const e of [f,r])list.push(new T.LatheGeometry([[0,0],[.0072,0],[.0088,.0012],[.0094,.0036],[.0088,.0062],[.0068,.0078],[.0060,.0086]].map(q=>new T.Vector2(...q)),28).translate(e.x,0,e.z))
 }
 list.push(tube([new V(-bar[0],bar[1],bar[2]),new V(bar[0],bar[1],bar[2])],()=>.0070,2))
 // Welds: a small bead where the crossbar meets the back legs and where the rail ends on them. Four screw heads under the crossbar, as in the front drawing of GUBI.
 for(const s of [1,-1]){list.push(new T.TorusGeometry(.0072,.0017,8,24).rotateY(pi/2).translate(s*(bar[0]-.0062),bar[1],bar[2]));list.push(new T.SphereGeometry(.0096,20,12).scale(.92,.80,1).translate(s*joint[0],joint[1],joint[2]))
  for(const x of [.050,.128])list.push(new T.SphereGeometry(.0042,14,8,0,2*pi,pi/2,pi/2).translate(s*x,bar[1]-.0066,bar[2]))}
 // Two rods, one bent wire: they start side by side on the crossbar and run into the back.
 const R=.0118,y=bar[1]+.0070+R+.0030,up=new V(0,rod[1]-y,rod[2]-bar[2]).normalize(),low=new V(0,y,bar[2]),wire=new T.CurvePath(),end=s=>new V(s*rod[0],rod[1]+.012,rod[2]);class Bow extends T.Curve{getPoint(t,o=new V()){const a=-pi+pi*t;return o.copy(low).addScaledVector(up,Math.sin(a)*R).add(new V(Math.cos(a)*R,0,0))}}
 wire.add(new T.LineCurve3(end(-1),new V(-R,low.y,low.z)));wire.add(new Bow());wire.add(new T.LineCurve3(new V(R,low.y,low.z),end(1)));list.push(tube(wire,()=>.0042,130,14))
 // The web that spreads from the rods to the crossbar.
 {const s=new T.Shape(),w=R+.0018,h=.017;s.moveTo(-w-.010,0);s.quadraticCurveTo(-w,.002,-w,h);s.lineTo(-R,h);s.absarc(0,h,R,pi,2*pi,false);s.lineTo(w,h);s.quadraticCurveTo(w,.002,w+.010,0);s.closePath();list.push(new T.ExtrudeGeometry(s,{depth:.0050,bevelThickness:.0012,bevelSize:.0006,bevelSegments:2,curveSegments:14}).translate(0,0,-.0025).rotateX(Math.atan2(up.z,up.y)).translate(0,bar[1]+.0035,bar[2]))}
 // Two flat bars under the seat hold it on the rails.
 for(const z of [-.150,.040]){const k=(z-bend[2])/(joint[2]-bend[2]),x=lerp(bend[0],joint[0],k),y=lerp(bend[1],joint[1],k);list.push(new T.BoxGeometry(2*x,.0090,.030).translate(0,y+.0035,z))}
 return mergeGeometries(list.map(g=>{const q=g.index?g.toNonIndexed():g;for(const k of Object.keys(q.attributes))if(!['position','normal','uv'].includes(k))q.deleteAttribute(k);return q}))
}
