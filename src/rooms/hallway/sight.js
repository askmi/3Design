// What stands behind a solid wall is not drawn: from the bed the graphics card used to draw the whole kitchen behind two walls, every frame.
// Seen from above every wall is a line from floor to ceiling. A thing goes when the lines between it and the eye cover the whole of it, so the picture stays the same.
import {Box3} from 'three'
// [x0, z0, x1, z1, the door that has to be closed]. Lines run inside the walls of flat.js, windows and open passages are left out.
// Between the leaf of the bedroom and its frame one sees through a joint of 1.5 mm, so the lines leave it open too.
const lines=[
 [.995,-.96,.995,.10],[.995,.08,.995,.82,'door'],[.995,.80,.995,1.53],[-.985,-1.44,-.985,1.53],[-.985,1.53,.94,1.53],[.19,-.96,1.0,-.96],
 [-3.72,-1.46,-.985,-1.46],[-3.58,3.06,-2.06,3.06],[-1.155,3.06,-1.02,3.06],
 [-1.02,2.96,-.7351,2.922],[-.7334,2.922,.0474,2.922,'hall-bedroom-door'],[.0491,2.922,.26,2.93],[.25,2.93,1.312,2.93],[1.312,2.93,1.312,3.522],[1.312,3.522,2.47,3.522],
 [-1.02,2.96,-1.02,3.56],[-1.02,4.43,-1.02,6.40],[2.48,-.72,2.48,7.72]
]
const pi=Math.PI,hidden=3,turn=a=>a>pi?a-2*pi:a<-pi?a+2*pi:a
export function buildSight(root,mechanisms){
 const known=new WeakMap(),box=new Box3()
 // Where a mesh stands from above, counted again when it has moved or changed its form.
 function footprint(o){
  const e=o.matrixWorld.elements,form=o.geometry.attributes.position,old=known.get(o)
  if(old&&old.form===form&&old.version===form.version&&old.count===o.count&&old.e.every((v,i)=>v===e[i]))return old.at
  if(!o.geometry.boundingBox||old&&old.version!==form.version)o.geometry.computeBoundingBox()
  if(o.isInstancedMesh)o.computeBoundingBox()
  box.copy(o.isInstancedMesh?o.boundingBox:o.geometry.boundingBox).applyMatrix4(o.matrixWorld)
  const at=[box.min.x-.01,box.max.x+.01,box.min.z-.01,box.max.z+.01];known.set(o,{form,version:form.version,count:o.count,e:[...e],at});return at
 }
 // x, z: the eye. mirror: [nx, nz, d], the eye stands behind this plane and looks through it, walls on its own side do not count.
 function walls(x,z,mirror){
  const out=[]
  for(let [a,b,c,d,door] of lines){
   if(door&&mechanisms[door]?.t!==0)continue
   if(mirror){
    const [u,v,w]=mirror,p=a*u+b*v-w-.02,q=c*u+d*v-w-.02;if(p<=0&&q<=0)continue
    if(p<0||q<0){const k=p/(p-q),m=a+(c-a)*k,n=b+(d-b)*k;if(p<0){a=m;b=n}else{c=m;d=n}}
   }
   // The line as an equation, positive on the far side.
   let u=b-d,v=c-a,w=-(u*a+v*b);const s=u*x+v*z+w;if(Math.abs(s)<1e-4)continue;if(s>0){u=-u;v=-v;w=-w}
   const from=Math.atan2(b-z,a-x),wide=turn(Math.atan2(d-z,c-x)-from);out.push([u,v,w,wide<0?from+wide:from,Math.abs(wide)])
  }
  return out
 }
 function covered(at,x,z,list){
  const [a,b,c,d]=at;if(x>=a&&x<=b&&z>=c&&z<=d)return false
  const middle=Math.atan2((c+d)/2-z,(a+b)/2-x);let low=0,high=0
  for(const q of [a,b])for(const r of [c,d]){const t=turn(Math.atan2(r-z,q-x)-middle);low=Math.min(low,t);high=Math.max(high,t)}
  if(high-low>3)return false
  const spans=[]
  for(const [u,v,w,from,wide] of list){
   if(u*(u>0?a:b)+v*(v>0?c:d)+w<0)continue
   const start=turn(turn(from)-middle);spans.push([start,start+wide],[start-2*pi,start-2*pi+wide])
  }
  spans.sort((p,q)=>p[0]-q[0]);let reach=low
  for(const [s,e] of spans){if(s>reach)return false;if(e>reach)reach=e;if(reach>=high)return true}
  return false
 }
 function look(x,z,mirror){
  const list=walls(x,z,mirror)
  root.traverse(o=>{if(o.isMesh)o.layers.set(covered(footprint(o),x,z,list)?hidden:0)})
 }
 let eye
 return {
  // Before a frame: the place of the eye, nothing to see all.
  from(p){if(p){eye=[p.x,p.z];root.updateMatrixWorld(true);look(...eye)}else if(eye){eye=undefined;root.traverse(o=>{if(o.isMesh)o.layers.set(0)})}},
  // A mirror draws the room once more from the other side of its plane: its own choice for that picture, then back. all: nothing is left out.
  mirrored(o,draw,all){
   if(!eye)return draw()
   const e=o.matrixWorld.elements,n=Math.hypot(e[8],e[10]),u=e[8]/n,v=e[10]/n,w=u*e[12]+v*e[14],s=eye[0]*u+eye[1]*v-w
   if(s<=0)return draw()
   const main=[];root.traverse(m=>{if(m.isMesh)main.push(m,m.layers.mask)})
   if(all)for(let i=0;i<main.length;i+=2)main[i].layers.set(0);else look(eye[0]-2*s*u,eye[1]-2*s*v,[u,v,w])
   try{draw()}finally{for(let i=0;i<main.length;i+=2)main[i].layers.mask=main[i+1]}
  }
 }
}
