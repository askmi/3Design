// The last touch for the frames of Blender: the look of the room (look.mjs) and, by day, lit lamps.
// On a photo a lit lamp is white and glows a little, the colours of the scene leave it light grey.
import path from 'node:path'
import sharp from 'sharp'
import {shown} from './look.mjs'
const linear=v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4,screen=v=>v>=1?1:v<=.0031308?v*12.92:1.055*v**(1/2.4)-.055
const between=(a,b,v)=>{v=Math.min(1,Math.max(0,(v-a)/(b-a)));return v*v*(3-2*v)}
const levels=Float32Array.from({length:256},(_,v)=>between(.62,.74,linear(v/255))) // how much of a lamp there is in a pixel of this brightness
// The glow is the light spread in a lens: parts of it and their widths in radians.
const glow=[[.135,.0045],[.06,.014],[.03,.045]],tint=[1,.97,.93]
const near=[[1,1],[1,-1],[-1,1],[-1,-1],[1,0],[-1,0],[0,1],[0,-1]],apart=[[2,0],[-2,0],[0,2],[0,-2],...near.slice(0,4)]
// The share of a lamp in every pixel of an untouched frame, 8 bits per channel.
// A lamp is an even disc of one cold white in a much darker ring, a bright spot on a wall fades slowly.
function lamps(data,w,h){
 const share=new Float32Array(w*h),seen=new Uint8Array(w*h),at=(x,y)=>Math.min(h-1,Math.max(0,y))*w+Math.min(w-1,Math.max(0,x))
 const disc=(x,y)=>{
  const i=at(x,y)*3,red=data[i],cold=data[i+2]-red
  return red>220&&red<227&&cold>0&&cold<3&&apart.every(([a,b])=>{const j=at(x+a,y+b)*3;return [0,1,2].every(c=>Math.abs(data[j+c]-data[i+c])<2)})
 }
 for(let i=0;i<w*h;i++)if(!seen[i]&&disc(i%w,i/w|0)){
  const found=[i],box=[w,h,0,0];seen[i]=1
  for(const p of found){
   const x=p%w,y=p/w|0;box[0]=Math.min(box[0],x);box[1]=Math.min(box[1],y);box[2]=Math.max(box[2],x);box[3]=Math.max(box[3],y)
   for(const [a,b] of near){const u=x+a,v=y+b,next=v*w+u;if(u>=0&&v>=0&&u<w&&v<h&&!seen[next]&&disc(u,v)){seen[next]=1;found.push(next)}}
  }
  const [l,t,r,b]=[box[0]-6,box[1]-6,box[2]+6,box[3]+6],around=[],inside=[]
  for(let y=Math.max(0,t);y<=Math.min(h-1,b);y++)for(let x=Math.max(0,l);x<=Math.min(w-1,r);x++){inside.push([x,y]);if(x===l||x===r||y===t||y===b)around.push(data[at(x,y)*3])}
  if(around.reduce((sum,v)=>sum+v,0)/around.length>195)continue
  // The edge of the disc is softened over its neighbours.
  const full=(x,y)=>{const j=at(x,y)*3;return levels[Math.min(data[j],data[j+1],data[j+2])]}
  for(const [x,y] of inside)share[at(x,y)]=(4*full(x,y)+near.reduce((sum,[a,b],k)=>sum+(k<4?1:2)*full(x+a,y+b),0))/16
 }
 return share
}
// A place beyond the edge of a side of the cube: the side it lies on and the place there, from -1 to 1.
function over(side,s,t){
 const p=[[1,-t,-s],[-1,-t,s],[s,1,t],[s,-1,-t],[s,-t,1],[-s,-t,-1]][side].map(v=>Math.tan(v*Math.PI/4)),size=p.map(Math.abs),k=size.indexOf(Math.max(...size)),[x,y,z]=p.map(v=>Math.atan(v/size[k])*4/Math.PI)
 return k===0?x>0?[0,-z,-y]:[1,z,-y]:k===1?y>0?[2,x,z]:[3,x,-z]:z>0?[4,x,-y]:[5,-x,-y]
}
// Few pixels hold a lamp, so every one of them is spread on its own.
function spread(from,width,sigma){
 const reach=Math.ceil(sigma*3),kernel=Array.from({length:2*reach+1},(_,i)=>Math.exp(-((i-reach)**2)/2/sigma**2)),sum=kernel.reduce((a,b)=>a+b)
 for(const step of [1,width]){
  const to=new Float32Array(from.length)
  from.forEach((v,i)=>{if(v)for(let k=-reach;k<=reach;k++){const at=i+k*step;if(at>=0&&at<to.length&&(step>1||(at/width|0)===(i/width|0)))to[at]+=v*kernel[k+reach]/sum}})
  from=to
 }
 return from
}
// The glow is counted at half the size, with a margin all around: a lamp near the edge of a side also lights the next one.
function light(sides,density){
 const half=sides.map(({share,w,h})=>{const part=new Float32Array((w>>1)*(h>>1));share.forEach((v,i)=>{if(v)part[(i/w>>1)*(w>>1)+(i%w>>1)]+=v/4});return part}),margin=Math.ceil(glow.at(-1)[1]*density/2*3)
 sides.forEach(({pixels,max,share,w,h},side)=>{
  const W=(w>>1)+2*margin,H=(h>>1)+2*margin,wide=new Float32Array(W*H);let any=false
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
   const u=x-margin,v=y-margin,inside=u>=0&&v>=0&&u<w>>1&&v<h>>1;if(!inside&&sides.length<6)continue
   const [i,s,t]=inside?[side,u,v]:over(side,(u+.5)*4/w-1,(v+.5)*4/h-1),part=half[i][inside?t*(w>>1)+s:Math.min((h>>1)-1,(t+1)*h/4|0)*(w>>1)+Math.min((w>>1)-1,(s+1)*w/4|0)]
   if(part){wide[y*W+x]=part;any=true}
  }
  if(!any)return
  const halo=new Float32Array(W*H);for(const [part,sigma] of glow)spread(wide,W,sigma*density/2).forEach((v,i)=>{halo[i]+=v*part})
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const more=halo[((y>>1)+margin)*W+(x>>1)+margin];if(more<2e-4)continue
   const i=(y*w+x)*3,m=share[y*w+x];for(let c=0;c<3;c++)pixels[i+c]=screen(linear(pixels[i+c]/max)*(1-m)+m+more*tint[c])*max+.5
  }
 })
}
// files: the six sides of a cube or one frame, name: day or evening, density: pixels per radian in the middle of a frame. Writes ready copies into the folder.
export async function finished(files,name,density,folder){
 const sides=await Promise.all(files.map(async file=>{
  const deep=(await sharp(file).metadata()).depth==='ushort',{data,info:{width:w,height:h}}=await (await shown(file,name)).raw({depth:deep?'ushort':'uchar'}).toBuffer({resolveWithObject:true})
  return {file,w,h,max:deep?65535:255,pixels:deep?new Uint16Array(data.buffer,data.byteOffset,data.length/2):data,share:name==='day'&&lamps(await sharp(file,{ignoreIcc:true}).removeAlpha().raw().toBuffer(),w,h)}
 }))
 if(name==='day')light(sides,density)
 return Promise.all(sides.map(async({file,w,h,max,pixels})=>{
  const to=path.join(folder,file.replaceAll(/[^\w.-]/g,'_')),image=sharp(pixels,{raw:{width:w,height:h,channels:3}})
  await (max>255?image.toColourspace('rgb16'):image).png({compressionLevel:1}).toFile(to);return to
 }))
}
