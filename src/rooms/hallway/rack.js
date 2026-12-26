// The wine rack: boards at 45° run down from both walls and plait, the end of each stands on the face of the next one from the other side.
// Pure numbers in metres: x from the left wall, y up from the floor of the rack. The pattern is measured from the photo of the owner.
const {abs,SQRT1_2:Q}=Math
// Above the plait: a walnut shelf and two of glass. Below it: a drawer.
export const rack={left:-1.025,right:-.4725,base:.330,top:1.404,board:.016,back:1.6095,near:1.892,strip:[1.8955,1.9055],shelf:1.420,shelves:[1.715,2.000],ceiling:2.285,rear:1.622}
const W=rack.right-rack.left,H=rack.top-rack.base,half=rack.board*Q
// Where the middle of a board meets its wall, down from the top in widths of the rack. to: the board it stands on.
const sides={l:[-.091,.376,.843,1.310,1.777],r:[.106,.573,1.040,1.507]}
// Faces as [normal x, normal y, offset]: a point p is outside a board when normal·p >= offset.
const above=(side,at)=>side==='l'?[Q,Q,(H-at*W+half)*Q]:[-Q,Q,(H-W-at*W+half)*Q]
const below=(side,at)=>{const [a,b,d]=above(side,at);return [-a,-b,-(d-rack.board)]}
const near=(side,at)=>sides[side].find(v=>abs(v-at)<.01)
const stands=(side,at)=>{
 const n=sides[side].indexOf(at),long=side==='l'?n%2===1:n%2===0
 return near(side==='l'?'r':'l',side==='l'?at+(long?.664:.197):at+(long?.270:-.197))
}
// Cuts a convex outline: what stays has normal·p >= offset.
const trim=(points,[a,b,d])=>points.flatMap(([x,y],i)=>{const [u,v]=points[(i+1)%points.length],p=a*x+b*y-d,q=a*u+b*v-d,out=p>=-1e-9?[[x,y]]:[];if(p*q<-1e-16)out.push([x+(u-x)*p/(p-q),y+(v-y)*p/(p-q)]);return out})
const flip=([a,b,d])=>[-a,-b,-d]
export const boards=Object.entries(sides).flatMap(([side,list])=>list.map(at=>{
 const to=stands(side,at),cuts=[flip(above(side,at)),flip(below(side,at)),...to===undefined?[]:[above(side==='l'?'r':'l',to)]]
 return {side,points:cuts.reduce(trim,[[0,0],[W,0],[W,H],[0,H]])}
}))
// Outlines of the bottles in metres from the foot up: [radius, height]. Real sizes: Bordeaux 300 × 76, Burgundy 300 × 82.
export const shapes={
 bordeaux:{r:.0375,tall:.300,cap:.236,label:[.052,.142],line:[[.030,0],[.036,.002],[.0375,.008],[.0375,.188],[.0365,.200],[.031,.212],[.022,.223],[.0163,.233],[.0145,.245],[.0140,.288],[.0140,.2895],[.0152,.2905],[.0152,.2985],[.0140,.300],[.0100,.300]]},
 burgundy:{r:.041,tall:.300,cap:.238,label:[.045,.122],line:[[.032,0],[.039,.002],[.041,.008],[.041,.128],[.0400,.145],[.0360,.166],[.0295,.189],[.0225,.211],[.0172,.232],[.0148,.250],[.0143,.288],[.0143,.2895],[.0155,.2905],[.0155,.2985],[.0142,.300],[.0100,.300]]}
}
// A bottle lies on a board along the front: its foot stands on the board that closes the cell, the neck looks up to the wall. Behind it lies one more.
// side, where its board and the board under its foot meet the walls, what lies in front and behind.
const cells=[['r',.106,-.091,'crimson','rosso'],['l',.376,.106,'noir','noir'],['r',.573,.376,'rosso','rosso'],['l',.843,1.040,'blanc','blanc'],['l',1.310,1.040,'crimson','rosso'],['r',1.507,1.310,'bordo','bordo']]
export const kinds={rosso:'bordeaux',crimson:'bordeaux',bordo:'bordeaux',gold:'bordeaux',noir:'burgundy',blanc:'burgundy'}
const first=rack.near-.035
export const bottles=cells.flatMap(([side,at,end,...pair])=>{
 const [a,b,d]=above(side,at),[m,n,e]=above(side==='l'?'r':'l',end)
 return pair.map((kind,k)=>{const r=shapes[kinds[kind]].r;return {kind,side,x:m*e+a*(d+r),y:n*e+b*(d+r),z:first-r-k*(2*r+.004),size:1}})
})
// Two small bottles of 0.2 litres, 186 mm, stand at the bottom.
for(const x of [.127,W-.0245])bottles.push({kind:'gold',side:'up',x,y:0,z:first-.030,size:.62})
