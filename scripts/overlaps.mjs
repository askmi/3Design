// Runs in the page: faces of the hallway that lie in one plane or closer than 1 mm to each other, look the same way and overlap. Such faces flicker.
// The ends of the ceiling and of the floor are left out. Prints lie on their devices on purpose: their material has polygonOffset, which keeps them in front.
export function overlaps(root,{near=.001,least=2e-6}={}){
 const groups=new Map();root.updateMatrixWorld(true)
 root.traverse(o=>{
  if(!o.isMesh||o.isReflector||!o.geometry.attributes.position)return
  const {position}=o.geometry.attributes,{index}=o.geometry,places=o.isInstancedMesh?Array.from({length:o.count},(_,i)=>{const place=o.matrixWorld.clone();o.getMatrixAt(i,place);return place.premultiply(o.matrixWorld).elements}):[o.matrixWorld.elements],count=index?.count??position.count,parts=o.geometry.groups.length&&Array.isArray(o.material)?o.geometry.groups:[{start:0,count,materialIndex:0}]
  for(const m of places){
  const at=i=>{const k=index?index.getX(i):i,x=position.getX(k),y=position.getY(k),z=position.getZ(k);return [m[0]*x+m[4]*y+m[8]*z+m[12],m[1]*x+m[5]*y+m[9]*z+m[13],m[2]*x+m[6]*y+m[10]*z+m[14]]}
  for(const {start,count:length,materialIndex} of parts){
   const material=[o.material].flat()[materialIndex];if(material.transparent)continue
   for(let i=start;i<Math.min(start+length,count);i+=3){
    const [a,b,c]=[at(i),at(i+1),at(i+2)],u=b.map((v,k)=>v-a[k]),v=c.map((w,k)=>w-a[k]),n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],size=Math.hypot(...n)
    if(size/2<least)continue
    for(let k=0;k<3;k++)n[k]/=size
    // Only faces along the axes: everything flat in the hallway is built of them, leaves are checked closed.
    const axis=n.findIndex(w=>Math.abs(w)>.99999);if(axis<0)continue
    const key=axis+(n[axis]>0?'+':'-'),[p,q]=[0,1,2].filter(k=>k!==axis),flat=[a,b,c].map(w=>[w[p],w[q]])
    if(!groups.has(key))groups.set(key,[])
    groups.get(key).push({d:a[axis],flat,low:[0,1].map(k=>Math.min(...flat.map(w=>w[k]))),high:[0,1].map(k=>Math.max(...flat.map(w=>w[k]))),o,print:material.polygonOffset,plain:!material.map&&material,name:(o.name||o.parent?.name||'без имени')+' · '+material.name})
   }
  }
  }
 })
 const area=(one,two)=>{ // of the common part of two triangles
  const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]),turn=t=>cross(...t)<0?[t[0],t[2],t[1]]:t
  let shape=turn(one);const cut=turn(two)
  for(let i=0;i<3&&shape.length;i++){
   const a=cut[i],b=cut[(i+1)%3],next=[]
   shape.forEach((p,k)=>{const q=shape[(k+1)%shape.length],s=cross(a,b,p),t=cross(a,b,q);if(s>=0)next.push(p);if(s>0&&t<0||s<0&&t>0)next.push([0,1].map(w=>p[w]+(q[w]-p[w])*s/(s-t)))})
   shape=next
  }
  return Math.abs(shape.reduce((sum,p,i)=>{const q=shape[(i+1)%shape.length];return sum+p[0]*q[1]-q[0]*p[1]},0))/2
 }
 const found=new Map()
 for(const [key,list] of groups){
  list.sort((a,b)=>a.d-b.d)
  // What stands on the floor or reaches the ceiling is never seen from there.
  if(key==='1-'||key==='1+')for(let i=list.length;i--;)if(key==='1-'?list[i].d<1e-4:list[i].d>2.5995)list.splice(i,1)
  for(let i=0;i<list.length;i++)for(let j=i+1;j<list.length&&list[j].d-list[i].d<near-1e-5;j++){
   const [a,b]=[list[i],list[j]],gap=b.d-a.d
   if(a.low[0]>=b.high[0]||b.low[0]>=a.high[0]||a.low[1]>=b.high[1]||b.low[1]>=a.high[1])continue
   if(gap>5e-5&&(key[1]==='+'?b:a).print)continue
   // Parts of one appliance lie closer together than the joints of the furniture; the back of a printed letter never shows.
   if(a.o.userData.model&&a.o.userData.model===b.o.userData.model&&(gap>2e-4||a.print||b.print))continue
   // Two pieces of one plain material look the same whichever is in front.
   if(a.plain&&a.plain===b.plain)continue
   const common=area(a.flat,b.flat);if(common<least)continue
   const name=[a.name,b.name].sort().join(' ↔ ')+' '+key,old=found.get(name)
   found.set(name,{mm2:(old?.mm2??0)+common*1e6,gap:Math.min(old?.gap??9,gap*1e3),at:old?.at??[key[0],+a.d.toFixed(4),...a.low.map((v,k)=>+((Math.max(v,b.low[k])+Math.min(a.high[k],b.high[k]))/2).toFixed(3))].join(' ')})
  }
 }
 return [...found].map(([name,{mm2,gap,at}])=>`${name}: ${mm2.toFixed(1)} мм², зазор ${gap.toFixed(2)} мм, ${at}`)
}
