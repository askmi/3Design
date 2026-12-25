// Production files: compressed once, named by their content, cached forever by the browser.
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import {createHash} from 'node:crypto'
import sharp from 'sharp'
import {MeshoptEncoder,MeshoptSimplifier} from 'meshoptimizer'
const version='1',cache='node_modules/.cache/3design/'
export const folder='_static'
// Every script builds into its own folder. Only a finished build takes the place of dist, so an open site keeps working during tests and renders.
export const site='.preview/site-'+path.parse(process.argv[1]).name
export const digest=data=>createHash('sha256').update(data).digest('hex')
// Slow conversions are kept between builds, the key covers the input and the recipe.
export async function cached(input,recipe,make){
 const file=cache+digest(Buffer.concat([Buffer.from(version+recipe+'\0'),input])).slice(0,32)
 if(fs.existsSync(file))return fs.readFileSync(file)
 const data=await make(input)
 fs.mkdirSync(cache,{recursive:true})
 fs.writeFileSync(file+'.'+process.pid,data);fs.renameSync(file+'.'+process.pid,file)
 return data
}
const mime={webp:'image/webp',avif:'image/avif',jpg:'image/jpeg',png:'image/png',bin:'application/octet-stream'}
// Returns the address of a file: a hashed name on the site, or the data itself for the single-file build.
export function emit(name,data,{inline=false}={}){
 const {name:base,ext}=path.parse(name)
 if(inline)return `data:${mime[ext.slice(1)]};base64,`+data.toString('base64')
 const file=`${folder}/${base}.${digest(data).slice(0,10)}${ext}`
 fs.mkdirSync(site+'/'+folder,{recursive:true});fs.writeFileSync(site+'/'+file,data)
 return file
}
// Same pixels, smaller file: for maps that are measured or tinted.
export const lossless=file=>cached(fs.readFileSync(file),'lossless',data=>sharp(data).webp({lossless:true,effort:6,exact:true}).toBuffer())
export const picture=(file,{width,format='webp',quality=82})=>cached(fs.readFileSync(file),`${format} ${width} ${quality}`,data=>
 sharp(data).resize({width,withoutEnlargement:true})[format]({quality,effort:format==='avif'?4:5,...(format==='avif'&&{chromaSubsampling:'4:4:4'})}).toBuffer())
// A photo of a control panel without the light of its studio: every pixel divided by the bare metal around it. The metal turns into the middle grey 188,
// that is a half in linear light, only the print and the buttons differ from it. area: the strip of the photo, spots: where the buttons are, [left, top, right, bottom].
export const print=(file,area,spots)=>cached(fs.readFileSync(file),'print 1 '+JSON.stringify([area,spots]),async data=>{
 const {data:photo,info:{width,height}}=await sharp(data).removeAlpha().raw().toBuffer({resolveWithObject:true}),[x0,y0,x1,y1]=area,w=x1-x0,h=y1-y0
 const linear=v=>(v/=255)<=.04045?v/12.92:((v+.055)/1.055)**2.4,screen=v=>Math.round(255*(v<=.0031308?12.92*v:1.055*Math.min(1,v)**(1/2.4)-.055))
 const metal=await sharp(photo,{raw:{width,height,channels:3}}).extract({left:x0,top:y0,width:w,height:h}).greyscale().median(41).raw().toBuffer(),out=Buffer.alloc(width*height*3,screen(.5))
 for(const [a,b,c,d] of spots)for(let y=b;y<d;y++)for(let x=a;x<c;x++)for(let k=0;k<3;k++)out[(y*width+x)*3+k]=screen(linear(photo[(y*width+x)*3+k])/linear(metal[(y-y0)*w+x-x0])/2)
 return sharp(out,{raw:{width,height,channels:3}}).webp({lossless:true,effort:6}).toBuffer()
})
// The factory model has 350 000 triangles. Flat and hidden areas are merged with an error under 0.05 mm,
// positions take 16 bits (8 µm), normals 16 bits. Layout: count, then [id, vertices, indices, bytes, bytes, min xyz, step] and two streams per mesh.
export const model=file=>cached(fs.readFileSync(file),'meshopt 1',async data=>{
 await Promise.all([MeshoptEncoder.ready,MeshoptSimplifier.ready])
 const raw=zlib.gunzipSync(data),source=raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength),parts=[]
 let count=0
 for(let i=0;i<source.byteLength;count++){
  const [id,n,k]=new Uint32Array(source,i,3);i+=12
  const position=new Float32Array(source,i,3*n);i+=12*n
  const normal=new Float32Array(source,i,3*n);i+=12*n
  let index=new Uint32Array(source,i,k).slice();i+=4*k
  ;[index]=MeshoptSimplifier.simplifyWithAttributes(index,position,3,normal,3,[.35,.35,.35],null,0,.00004,['ErrorAbsolute'])
  const [remap,unique]=MeshoptEncoder.reorderMesh(index,true,true)
  const min=[0,1,2].map(c=>{let v=Infinity;for(let j=c;j<position.length;j+=3)v=Math.min(v,position[j]);return v})
  const size=[0,1,2].map(c=>{let v=-Infinity;for(let j=c;j<position.length;j+=3)v=Math.max(v,position[j]);return v-min[c]}),scale=Math.max(...size)/65535
  const packed=new Uint8Array(unique*12),p=new Uint16Array(packed.buffer),q=new Int16Array(packed.buffer)
  for(let v=0;v<n;v++){
   const to=remap[v];if(to===0xffffffff)continue
   for(let c=0;c<3;c++){p[to*6+c]=Math.round((position[v*3+c]-min[c])/scale);q[to*6+3+c]=Math.round(normal[v*3+c]*32767)}
  }
  const vertices=MeshoptEncoder.encodeVertexBuffer(packed,unique,12),indices=MeshoptEncoder.encodeIndexBuffer(new Uint8Array(index.buffer,index.byteOffset,index.byteLength),index.length,4)
  const head=Buffer.alloc(36);[id,unique,index.length,vertices.length,indices.length].forEach((v,j)=>head.writeUInt32LE(v,j*4));[...min,scale].forEach((v,j)=>head.writeFloatLE(v,20+j*4))
  parts.push(head,Buffer.from(vertices),Buffer.from(indices))
 }
 const head=Buffer.alloc(4);head.writeUInt32LE(count)
 return zlib.gzipSync(Buffer.concat([head,...parts]),{level:9})
})
