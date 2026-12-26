// The triangular wine rack: three tiers, in each a big triangle over the whole width and two halves. Pure numbers, x from the left wall, y from the floor of a tier.
const {atan,tan,sin,hypot,sqrt,PI}=Math
export const rack={left:-1.025,right:-.4725,base:.030,top:1.420,tiers:3,board:.016,foot:1.6125,back:1.6095,near:1.900}
rack.step=(rack.top-rack.base)/rack.tiers
const width=rack.right-rack.left,half=width/2,height=rack.step-rack.board,slope=atan(height/half),cut=rack.board/sin(slope)
Object.assign(rack,{width,half,height,slope,cut})
// The big triangle: rows of bottles from the narrow or the wide end. Every bottle lies on two below it or on the boards.
function big(r,down,rows){
 const list=[],D=2*r
 if(down){const y0=r/Math.cos(slope)+cut*tan(slope),dx=D*Math.cos(slope),dy=D*sin(slope);for(let k=0;k<rows;k++)for(let i=0;i<=k;i++)list.push([half+(2*i-k)*dx,y0+k*dy])}
 else{const x0=cut+r/tan(slope/2),p=(width-2*x0)/4,dy=sqrt(D*D-p*p/4);for(let k=0;k<rows;k++)for(let i=0;i<5-k;i++)list.push([x0+k*p/2+i*p,r+k*dy])}
 return list
}
// A half: bottles dropped one after another, each comes to rest at the lowest place where it is held from both sides.
function side(r,down,count){
 const D=2*r,e=1e-6,list=[],S=sin(slope),C=Math.cos(slope)
 // Lines [nx,ny,d]: a centre keeps n·p-d>=r. The wall, the floor or the board above, the slanted board.
 const lines=down?[[1,0,0],[0,-1,-height],[-S,C,0]]:[[1,0,0],[0,1,0],[-S,-C,-S*half]]
 const free=(x,y)=>lines.every(([a,b,d])=>a*x+b*y-d>=r-e)&&list.every(([u,v])=>hypot(x-u,y-v)>=D-e)
 // On the floor of the tier the row spreads from the wall to the slanted board, so nothing rolls apart.
 if(!down){const end=half-r/tan(slope/2),n=Math.floor((end-r)/D);for(let i=0;i<=n;i++)list.push([r+(end-r)*i/n,r])}
 while(list.length<count){
  const found=[],put=(x,y)=>{
   if(!free(x,y))return
   const holds=[...lines.filter(([a,b,d])=>a*x+b*y-d<r+1e-5).map(([a])=>-a),...list.filter(([u,v])=>v<y&&hypot(x-u,y-v)<D+1e-5).map(([u])=>u-x)]
   const floor=!down&&y<r+1e-5
   if(floor||holds.some(h=>h<e)&&holds.some(h=>h>-e)&&holds.length>1)found.push([x,y])
  }
  lines.forEach(([a,b,d],i)=>{
   for(const [m,n,q] of lines.slice(i+1)){const z=a*n-b*m;if(Math.abs(z)>1e-9)put(((d+r)*n-b*(q+r))/z,(a*(q+r)-m*(d+r))/z)}
   for(const [u,v] of list){const s=a*u+b*v-d-r,k=D*D-s*s;if(k>=0)for(const w of [-1,1])put(u-a*s-b*w*sqrt(k),v-b*s+a*w*sqrt(k))}
  })
  list.forEach(([u,v],i)=>{for(const [m,n] of list.slice(i+1)){const dx=m-u,dy=n-v,q=hypot(dx,dy),k=D*D-q*q/4;if(k>=0)for(const w of [-1,1])put((u+m)/2-dy/q*w*sqrt(k),(v+n)/2+dx/q*w*sqrt(k))}})
  if(!found.length)break
  list.push(found.sort((a,b)=>a[1]-b[1]||a[0]-b[0])[0])
 }
 return list
}
// Tiers from the bottom: does the big triangle stand on its point, what lies in it and in the halves: [kind, how much].
const plan=[
 {down:false,big:['noir',5],left:['cream',9],right:['gold',3]},
 {down:true,big:['red',5],left:['gold',4],right:['dark',9]},
 {down:false,big:['cream',3],left:['red',3],right:['red',9]}
]
export const radius={red:.0375,gold:.0375,dark:.0375,noir:.041,cream:.041}
rack.downs=plan.map(({down})=>down)
export const bottles=plan.flatMap(({down,big:[kind,rows],left,right},k)=>{
 const y=rack.base+rack.step*k,put=(kind,cell)=>([u,v])=>({kind,cell:k+cell,x:rack.left+u,y:y+v})
 return [...big(radius[kind],down,rows).map(put(kind,'big')),...side(radius[left[0]],!down,left[1]).map(put(left[0],'left')),...side(radius[right[0]],!down,right[1]).map(([u,v])=>[width-u,v]).map(put(right[0],'right'))]
})
