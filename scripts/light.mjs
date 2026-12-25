// Packs the light of a room for the site: `npm run light`, from .preview/blender/bake/ into assets/light/bathroom/.
// The data come from Cycles: scripts/blender/bake.py makes them and describes them in light.json. What the page does with them is in src/light.js.
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import sharp from 'sharp'
import {FloatType} from 'three'
import {EXRLoader} from 'three/examples/jsm/loaders/EXRLoader.js'
import {table} from './look.mjs'
const room='bathroom',to='assets/light/'+room+'/'
// A working copy of the project inside .preview/ reads the data of the project itself.
const from=['.preview/blender/bake/','../blender/bake/'].find(folder=>fs.existsSync(folder+'light.json'))
if(!from)throw new Error('Нет .preview/blender/bake/light.json, сначала запусти scripts/blender/bake.py')
const baked=JSON.parse(fs.readFileSync(from+'light.json','utf8')),buffer=file=>{const data=fs.readFileSync(from+file);return data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength)}
// Rows go from the bottom of the picture up, as WebGL stores them.
function exr(name){
 const {data,width,height}=new EXRLoader().setDataType(FloatType).parse(buffer(name+'.exr')),n=width*height,step=data.length/n,rgb=new Float32Array(n*3)
 for(let i=0;i<n;i++)for(let c=0;c<3;c++)rgb[i*3+c]=Math.max(0,data[i*step+c])
 return {rgb,width,height}
}
// Light takes 8 bits on a logarithmic curve, so dark and bright places keep the same relative step: value = low*(2^(code*stops)-1).
// `top` cuts the tape itself, on the screen everything above it is white.
const curves={lamps:{low:.01,top:.33},strips:{low:.0015,top:4},volume:{low:.002,top:6},env:{low:.002,top:12}}
for(const curve of Object.values(curves))curve.stops=Math.log2(1+curve.top/curve.low)
const code=(value,{low,top,stops})=>Math.round(Math.log2(1+Math.min(value,top)/low)/stops*255)
const coded=({rgb},curve)=>Buffer.from(Uint8Array.from(rgb,value=>code(value,curve)))
const image=(data,width,height)=>sharp(data,{raw:{width,height,channels:3}})
const avif=(data,width,height,quality)=>image(data,width,height).avif({quality,chromaSubsampling:'4:4:4',effort:7}).toBuffer()
// A colour picture loses a step or two of one colour in the packing, on a dark ceiling that is seen as a stain.
// So the light maps are grey pictures: red, green and blue one after another.
function layers(data,width,height){
 const n=width*height,out=Buffer.alloc(n*3);for(let i=0;i<n;i++)for(let c=0;c<3;c++)out[c*n+i]=data[i*3+c]
 return sharp(out,{raw:{width,height:height*3,channels:1}}).toColourspace('b-w').avif({quality:80,effort:6}).toBuffer()
}

fs.mkdirSync(to,{recursive:true})
const save=(name,data)=>{fs.writeFileSync(to+name,data);return data.length}
const sizes={}
const maps={lamps:exr('lamps'),strips:exr('strips')},{size}=baked.atlas
const work=arraysOf('work.npz',{rects:BigInt64Array,points:Float64Array,normals:Float64Array,uv1:Float32Array}),charts=facesOfMap(work.rects)
// The face of the unwrap under every corner of the model, and the corners of every face.
const corners=new Map(),faceOf=Array.from({length:work.uv1.length/2},(_,i)=>{
 const x=work.uv1[i*2]*size,y=work.uv1[i*2+1]*size,face=charts.find(([a,b,w,h])=>x>=a&&x<=a+w&&y>=b&&y<=b+h)
 if(!face)throw new Error('light.json: вершина '+i+' вне развёртки')
 corners.set(face,[...corners.get(face)??[],i])
 return face
})
const point=(i,k)=>work.points[i*3+k],near=(a,b)=>Math.abs(a-b)<.003
uncover(/^Гигиенический бокс/)
clean(maps.strips)
calm()
join()
await Promise.all(['lamps','strips'].map(async group=>{
 const map=maps[group],env=exr('env-'+group)
 sizes[group]=save(group+'.avif',await layers(coded(map,curves[group]),map.width,map.height))
 sizes['env-'+group]=save('env-'+group+'.avif',await avif(coded(env,curves.env),env.width,env.height,72))
}))

// One binary file: a line of JSON, then streams of numbers. Similar numbers stand together, so gzip packs them well.
const streams=[],head={curves,room:baked.room,env:baked.env.at,volume:{origin:baked.volume.origin,step:baked.volume.step,count:baked.volume.count},color:{}}
let length=0
const put=data=>{const at=length;streams.push(Buffer.from(data.buffer,data.byteOffset,data.byteLength));length+=data.byteLength;return at}
// Ceiling lamps by the master scene: watts per steradian, colour, cosine of the edge of the beam, radius of the source. strip: a metre of it, straight ahead.
{
 const master=fs.readFileSync('scripts/blender/'+room+'.py','utf8'),number=mark=>{const found=mark.exec(master);if(!found)throw new Error(room+'.py: нет '+mark);return found[1]}
 head.lamp={power:number(/LAMP_CANDELA = ([\d.]+)/)/683,color:parseInt(number(/LAMP_COLOR = 0x(\w+)/),16),edge:Math.cos(number(/spot_size=math\.radians\((\d+)\)/)*Math.PI/360),radius:Number(number(/shadow_soft_size=([\d.]+)/))}
 // A strip shines from a flat face, its flux per metre keeps the brightness of the colour the eye would see. Cycles sends a quarter of the watts straight ahead.
 const luma=([r,g,b])=>.2126*r+.7152*g+.0722*b,seen=parseInt(number(/STRIP_COLOR = 0x(\w+)/),16),tone=number(/STRIP_LIGHT = \(([\d., ]+)\)/).split(',').map(Number)
 const linear=[16,8,0].map(shift=>{const c=(seen>>shift&255)/255;return c<=.04045?c/12.92:((c+.055)/1.055)**2.4})
 head.strip=tone.map(c=>c*luma(linear)/luma(tone)*number(/STRIP_LUMEN = (\d+)/)/683/4)
}
// The volume keeps its order: x, y, z, then the six sides; the picture of the bake is taken apart here.
{
 const [nx,ny,nz]=baked.volume.count
 head.volume.at=['lamps','strips'].map(group=>{
  const {rgb,width}=exr('volume-'+group),out=new Uint8Array(nx*ny*nz*6*3)
  for(let side=0,i=0;side<6;side++)for(let c=0;c<3;c++)for(let z=0;z<nz;z++)for(let y=0;y<ny;y++)for(let x=0;x<nx;x++)out[i++]=code(rgb[((y+ny*z)*width+x+nx*side)*3+c],curves.volume)
  return put(out)
 })
}
// Exposure and white balance as in Blender, then the finished look, one for the site and the gallery.
for(const light of ['day','evening']){
 const {gain,white_matrix:white}=baked.color[light],{size,data}=table(light),cells=size**3
 if(size!==baked.color.size)throw new Error('Таблица цвета '+light+': шагов '+size)
 // Differences along red are small numbers.
 const out=new Uint8Array(cells*3)
 for(let c=0;c<3;c++)for(let i=0,last=0;i<cells;i++){const value=Math.round(data[i*3+c]*255);out[c*cells+i]=value-last;last=value}
 head.color[light]={gain,white:white.flat(),at:put(out)}
}
Object.assign(head.color,{size:baked.color.size,min:baked.color.log2_min,max:baked.color.log2_max})
// Places in the light map, 16 bits, and one byte of marks: 1 and 2 for a face longer than the tile of the photo, 4 for a face without light.
// If such a face looks into a hollow of furniture, the page lights it from the volume.
{
 const bin=buffer('light.bin'),total=baked.meshes.reduce((sum,mesh)=>sum+mesh.count,0)
 const place=new Uint16Array(total*2),pattern=new Uint16Array(total*2),marks=new Uint8Array(total),range=[-1,4]
 let at=0
 head.meshes=baked.meshes.map(({name,count,box,uv1,uv,wide:big})=>{
  const spots=new Float32Array(bin,uv1,count*2),stone=uv===null?null:new Float32Array(bin,uv,count*2),faces=new Map()
  for(let i=0;i<count;i++){
   const face=faceOf[at+i]
   for(let k=0;k<2;k++)place[at+i+k*total]=Math.round(spots[i*2+k]*65535)
   if(face.dark)marks[at+i]=4
   if(!stone)continue
   const seen=faces.get(face)??{low:[9,9],high:[-9,-9],list:[]};faces.set(face,seen);seen.list.push(i)
   for(let k=0;k<2;k++){
    const value=stone[i*2+k];seen.low[k]=Math.min(seen.low[k],value);seen.high[k]=Math.max(seen.high[k],value)
    if(value<range[0]||value>range[1])throw new Error(name+': рисунок камня вне диапазона')
    pattern[at+i+k*total]=Math.round((value-range[0])/(range[1]-range[0])*65535)
   }
  }
  // A long face meets lines where the photo is mirrored. The page hides them, it needs to know the long sides.
  // Parts of one tall wall are cut out of a common pattern: all of them are long upwards.
  if(big){
   const long=[...faces.values()].map(({low,high})=>[0,1].map(k=>high[k]-low[k]>1.0005)),part=!long.flat().includes(true)
   ;[...faces.values()].forEach(({list},j)=>{for(const i of list)marks[at+i]+=part?2:long[j][0]+2*long[j][1]})
  }
  at+=count
  return {count,box:box.flat(),stone:Boolean(stone),name}
 })
 const startOf=mesh=>baked.meshes.slice(0,baked.meshes.indexOf(mesh)).reduce((sum,{count})=>sum+count,0)
 {
  // The end of the gap by the ceiling, 45 mm wide, got a few points of the map. The wall beside it is lit by the same strip: its light goes on round the corner.
  const face=(at,axis,sign)=>{
   const mesh=baked.meshes.find(({name,box:[low]})=>name==='Потолок'&&at.every((v,k)=>near(low[k],v))),start=startOf(mesh)
   return corners.get(faceOf[start+Array.from({length:mesh.count},(_,i)=>work.normals[(start+i)*3+axis]*sign>.9).indexOf(true)])
  }
  const end=face([-.94,2.6,1.3],2,-1),[up,along]=laid(face([-.9235,2.59,-1.402],0,1),[1,2]),corner=[-.913,1.2995]
  for(const i of end)for(const [side,to] of [[up,point(i,1)],[along,corner[1]+corner[0]-point(i,0)]])place[i+side.way*total]=Math.round((side.start+side.scale*to)/size*65535)
 }
 head.places={at:put(place),pattern:put(pattern),marks:put(marks),total,range}
}
// Where almost no light comes, the denoiser leaves dark dots. The middle of the neighbours takes their place, edges of shadows stay.
function clean({rgb},low=.02,reach=4){
 const source=rgb.slice()
 for(const [x,y,w,h] of charts)for(let v=y;v<y+h;v++)for(let u=x;u<x+w;u++){
  const at=(v*size+u)*3,near=[]
  if(source[at+1]>low)continue
  for(let b=Math.max(y,v-reach);b<=Math.min(y+h-1,v+reach);b+=2)for(let a=Math.max(x,u-reach);a<=Math.min(x+w-1,u+reach);a+=2)near.push((b*size+a)*3)
  const middle=near.sort((p,q)=>source[p+1]-source[q+1]).slice((near.length>>1)-2,(near.length>>1)+3)
  for(let c=0;c<3;c++)rgb[at+c]=middle.reduce((sum,from)=>sum+source[from+c],0)/middle.length
 }
}
// Narrow faces are too small for the denoiser of the bake: their spots are smoothed along the face, edges of shadows stay.
function calm(narrow=16,reach=14){
 for(const {rgb} of Object.values(maps))for(const [x,y,w,h] of charts){
  if(Math.min(w,h)>narrow||Math.max(w,h)<reach)continue
  const step=w>h?1:size,length=Math.max(w,h),line=new Float32Array(length*3)
  for(let row=0;row<Math.min(w,h);row++){
   const start=(y*size+x+row*(w>h?size:1))*3
   for(let i=0;i<length;i++){
    const at=start+i*step*3,own=rgb[at+1]+1e-4;let sum=0;line.fill(0,i*3,i*3+3)
    for(let j=Math.max(0,i-reach);j<=Math.min(length-1,i+reach);j++){
     const from=start+j*step*3,share=Math.exp(-(((j-i)/reach*2)**2)-(Math.log2((rgb[from+1]+1e-4)/own)/.5)**2);sum+=share
     for(let c=0;c<3;c++)line[i*3+c]+=rgb[from+c]*share
    }
    for(let c=0;c<3;c++)line[i*3+c]/=sum
   }
   for(let i=0;i<length;i++)for(let c=0;c<3;c++)rgb[start+i*step*3+c]=line[i*3+c]
  }
 }
}
// One wall is cut into several faces, and each was cleaned of noise on its own. Across a cut the light has to go on without a step.
function join(reach=24){
 const walls=new Map()
 for(const [face,list] of corners){
  const flat=[0,1,2].find(k=>list.every(i=>near(point(i,k),point(list[0],k))))
  if(flat===undefined||face.dark||Math.min(face[2],face[3])<12)continue
  const wall=[flat,work.normals[list[0]*3+flat]>0,Math.round(point(list[0],flat)*500)].join()
  walls.set(wall,[...walls.get(wall)??[],{face,sides:laid(list,[0,1,2].filter(k=>k!==flat))}])
 }
 for(const {rgb} of Object.values(maps))for(let pass=0;pass<2;pass++){
  const change=new Float32Array(size*size)
  for(const faces of walls.values())for(const one of faces)for(const two of faces)for(const j of [0,1]){
   const across=[one.sides[j],two.sides[j]],along=[one.sides[1-j],two.sides[1-j]],low=Math.max(...along.map(side=>side.low)),high=Math.min(...along.map(side=>side.high))
   if(!near(across[0].high,across[1].low)||high-low<.03)continue
   // The texel at a place along the cut and at a depth from it.
   const texel=(part,place,depth)=>{
    const {face}=[one,two][part],spot=[],a=across[part],b=along[part]
    spot[a.way]=a.start+a.scale*(part?a.low:a.high)+Math.sign(a.scale)*(part?1:-1)*(depth+.5);spot[b.way]=b.start+b.scale*place
    const [u,v]=spot.map((at,k)=>Math.max(face[k],Math.min(face[k]+face[k+2]-1,Math.floor(at))));return v*size+u
   }
   const count=Math.round((high-low)*Math.abs(along[0].scale)),places=Array.from({length:count},(_,i)=>low+(i+.5)/count*(high-low))
   const steps=places.map(place=>{
    const [a,b]=[0,1].map(part=>Math.max(0,1.5*rgb[texel(part,place,0)*3+1]-.5*rgb[texel(part,place,1)*3+1])+1e-4),step=Math.log2(b/a)
    // A big step is a shadow of a thing that touches the wall, and in the dark there is nothing to join.
    return {step,share:Math.min(a,b)/(Math.min(a,b)+.001)*Math.max(0,1-Math.abs(step)/.7)}
   })
   places.forEach((place,i)=>{
    let sum=0,all=.2
    for(let k=Math.max(0,i-12);k<=Math.min(count-1,i+12);k++){const share=steps[k].share*Math.exp(-(((k-i)/6)**2));sum+=steps[k].step*share;all+=share}
    for(const part of [0,1]){
     const deep=Math.min(reach,Math.abs(across[part].high-across[part].low)*Math.abs(across[part].scale)/2)
     for(let depth=0;depth<deep;depth++)change[texel(part,place,depth)]+=(part?-1:1)*sum/all/2*(1-depth/deep)**2
    }
   })
  }
  change.forEach((step,i)=>{if(step)for(let c=0;c<3;c++)rgb[i*3+c]*=2**step})
 }
}
// How a flat face lies in the map: along each axis of the room its ends, the way on the map, texels per metre and the start.
function laid(list,axes){
 return axes.map(k=>{
  const a=list[0],b=list.find(i=>!near(point(i,k),point(a,k))&&axes.every(j=>j===k||near(point(i,j),point(a,j))))??list.find(i=>!near(point(i,k),point(a,k)))
  const way=Math.abs(work.uv1[b*2]-work.uv1[a*2])>Math.abs(work.uv1[b*2+1]-work.uv1[a*2+1])?0:1,scale=(work.uv1[b*2+way]-work.uv1[a*2+way])*size/(point(b,k)-point(a,k)),all=list.map(i=>point(i,k))
  return {low:Math.min(...all),high:Math.max(...all),way,scale,start:work.uv1[a*2+way]*size-point(a,k)*scale}
 })
}
// A flat thing that can move to another place leaves a spot without light on its wall. The spot is filled from its edges.
function uncover(name){
 const own=new Set(),box=[[9,9,9],[-9,-9,-9]];let at=0
 for(const mesh of baked.meshes){
  if(name.test(mesh.name)){for(let i=0;i<mesh.count;i++)own.add(at+i);for(let k=0;k<3;k++){box[0][k]=Math.min(box[0][k],mesh.box[0][k]);box[1][k]=Math.max(box[1][k],mesh.box[1][k])}}
  at+=mesh.count
 }
 const thick=[0,1,2].map(k=>box[1][k]-box[0][k]),flat=thick.indexOf(Math.min(...thick)),axes=[0,1,2].filter(k=>k!==flat);let filled=0
 for(const [[x,y,w,h],list] of corners){
  if(own.has(list[0])||!list.every(i=>near(point(i,flat),box[0][flat])||near(point(i,flat),box[1][flat]))||axes.some(k=>Math.max(...list.map(i=>point(i,k)))<box[0][k]||Math.min(...list.map(i=>point(i,k)))>box[1][k]))continue
  // Along each side of the wall: which way the unwrap goes and where the thing begins and ends.
  const spot=[[9e9,-9e9],[9e9,-9e9]]
  laid(list,axes).forEach(({way,scale,start},j)=>{for(const side of box){const to=start+side[axes[j]]*scale;spot[way]=[Math.min(spot[way][0],to),Math.max(spot[way][1],to)]}})
  const [[x0,x1],[y0,y1]]=spot.map(([low,high],k)=>[Math.max([x,y][k],Math.floor(low)-2),Math.min([x+w,y+h][k]-1,Math.ceil(high)+1)])
  for(const {rgb} of Object.values(maps)){
   const read=(u,v,c)=>rgb[(v*size+u)*3+c],edges=[[x0-1>=x,(u,v,c)=>read(x0-1,v,c),u=>u-x0+1],[x1+1<x+w,(u,v,c)=>read(x1+1,v,c),u=>x1+1-u],[y0-1>=y,(u,v,c)=>read(u,y0-1,c),(u,v)=>v-y0+1],[y1+1<y+h,(u,v,c)=>read(u,y1+1,c),(u,v)=>y1+1-v]].filter(([open])=>open)
   for(let v=y0;v<=y1;v++)for(let u=x0;u<=x1;u++){
    const shares=edges.map(([,,far])=>far(u,v)**-2),all=shares.reduce((a,b)=>a+b)
    for(let c=0;c<3;c++)rgb[(v*size+u)*3+c]=edges.reduce((sum,[,value],i)=>sum+value(u,v,c)*shares[i],0)/all
   }
  }
  filled+=(x1-x0+1)*(y1-y0+1)
 }
 if(!filled)throw new Error('Стена за предметом не найдена: '+name)
}
// Arrays of numpy from the working file of the bake.
function arraysOf(file,types){
 const zip=Buffer.from(buffer(file)),arrays={}
 for(let i=0;zip.readUInt32LE(i)===0x04034b50;){
  // numpy writes the sizes into the ZIP64 field of the header.
  const nameLength=zip.readUInt16LE(i+26),extra=zip.readUInt16LE(i+28),name=zip.toString('utf8',i+30,i+30+nameLength)
  let bytes=zip.readUInt32LE(i+18);if(bytes===0xffffffff)bytes=Number(zip.readBigUInt64LE(i+30+nameLength+12))
  const start=i+30+nameLength+extra,text=10+zip.readUInt16LE(start+8)
  const Type=types[name.replace('.npy','')];if(Type)arrays[name.replace('.npy','')]=new Type(new Uint8Array(zip.subarray(start+text,start+bytes)).buffer)
  i=start+bytes
 }
 return arrays
}
// Rectangles of the unwrap: x, y, width, height and whether the face got no light.
function facesOfMap(rects){
 return Array.from({length:rects.length/4},(_,i)=>{
  const face=[...rects.subarray(i*4,i*4+4)].map(Number);let sum=0
  for(const {rgb,width} of Object.values(maps))for(let v=face[1];v<face[1]+face[3];v++)for(let u=face[0];u<face[0]+face[2];u++)sum+=rgb[(v*width+u)*3+1]
  return Object.assign(face,{dark:sum/face[2]/face[3]<.004})
 })
}
const line=Buffer.from(JSON.stringify(head)),start=Buffer.alloc(4)
start.writeUInt32LE(line.length)
sizes.room=save('room.bin',zlib.gzipSync(Buffer.concat([start,line,...streams]),{level:9}))
const total=Object.values(sizes).reduce((a,b)=>a+b)
console.log(Object.entries(sizes).map(([name,size])=>name+' '+Math.round(size/1024)+' КБ').join(' · '),'· всего',Math.round(total/1024),'КБ в',path.normalize(to))
