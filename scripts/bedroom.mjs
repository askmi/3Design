// Packs what scripts/blender/bedroom_*.py made for the bedroom: cloth as compressed meshes, reliefs and the stone as pictures.
// node scripts/bedroom.mjs — reads .preview/bedroom/work/, writes assets/models/bedroom/ and assets/textures/bedroom/.
import fs from 'node:fs'
import zlib from 'node:zlib'
import sharp from 'sharp'
import {MeshoptEncoder} from 'meshoptimizer'
const from='.preview/bedroom/work/',models='assets/models/bedroom/',textures='assets/textures/bedroom/'
for(const folder of [models,textures])fs.mkdirSync(folder,{recursive:true})
await MeshoptEncoder.ready
const size=file=>console.log(file,Math.round(fs.statSync(file).size/1024)+' КБ')
const only=process.argv.slice(2)
// Layout: length of the list, the list in JSON, then two streams per mesh. A point is 16 bytes: place, how open it is to the air, normal.
for(const [name,file,part] of [['bed'],['clothes'],['laptop'],['stool'],['head-panels','heads'],['head-channels','heads']].map(([a,b])=>[a,b??a,!!b])){
 const all=JSON.parse(fs.readFileSync(from+file+'.json')),data=fs.readFileSync(from+file+'.mesh'),streams=[],list=[];let at=0
 const take=(Type,n)=>{const part=new Type(data.buffer.slice(data.byteOffset+at,data.byteOffset+at+n*4));at+=n*4;return part}
 for(const item of all){
  const n=item.vertices,position=take(Float32Array,3*n),normal=take(Float32Array,3*n),air=take(Float32Array,n),index=take(Uint32Array,item.indices);if(part&&item.name!==name)continue;list.push(item)
  const [remap,unique]=MeshoptEncoder.reorderMesh(index,true,true),min=[0,1,2].map(c=>{let v=Infinity;for(let j=c;j<3*n;j+=3)v=Math.min(v,position[j]);return v})
  let far=0;for(let j=0;j<3*n;j++)far=Math.max(far,position[j]-min[j%3])
  const scale=far/65535,packed=new Uint8Array(unique*16),p=new Uint16Array(packed.buffer),q=new Int16Array(packed.buffer)
  for(let v=0;v<n;v++){const to=remap[v];if(to===0xffffffff)continue;for(let c=0;c<3;c++){p[to*8+c]=Math.round((position[3*v+c]-min[c])/scale);q[to*8+4+c]=Math.round(normal[3*v+c]*1023)*32};p[to*8+3]=Math.round(air[v]*255)*256}
  const a=MeshoptEncoder.encodeVertexBuffer(packed,unique,16),b=MeshoptEncoder.encodeIndexBuffer(new Uint8Array(index.buffer,0,index.byteLength),index.length,4)
  Object.assign(item,{vertices:unique,min,scale,bytes:[a.length,b.length]});streams.push(Buffer.from(a),Buffer.from(b))
 }
 let head=Buffer.from(JSON.stringify(list));head=Buffer.concat([head,Buffer.alloc((4-head.length%4)%4,32)]);const long=Buffer.alloc(4);long.writeUInt32LE(head.length)
 fs.writeFileSync(models+name+'.bin',zlib.gzipSync(Buffer.concat([long,head,...streams]),{level:9}));size(models+name+'.bin')
}
if(!only.includes('models')){
 const name='sun',{width,height,top}=JSON.parse(fs.readFileSync(from+name+'.json')),raw=(kind,channels)=>sharp(fs.readFileSync(`${from}${name}-${kind}.raw`),{raw:{width,height,channels}})
 // Heights: one point every 3.5 mm, 255 is the highest one.
 const high=new Float32Array(fs.readFileSync(from+name+'-height.f32').buffer.slice(0)),grey=Buffer.alloc(width*height);for(let i=0;i<grey.length;i++)grey[i]=Math.round(high[i]/top*255)
 await sharp(grey,{raw:{width,height,channels:1}}).resize(515,473,{kernel:'mitchell',fit:'fill'}).webp({lossless:true,effort:6}).toFile(textures+name+'-height.webp')
 // The computer gets every point the relief was worked out in, the phone a half.
 await Promise.all([raw('normal',3).webp({quality:54,effort:5,smartSubsample:true}).toFile(textures+name+'-normal.webp'),raw('normal',3).resize(2048).webp({quality:64,effort:5,smartSubsample:true}).toFile(textures+name+'-normal-small.webp'),raw('light',3).resize(2048).webp({quality:72,effort:5,smartSubsample:true}).toFile(textures+name+'-light.webp')])
 for(const kind of ['normal','normal-small','light','height'])size(textures+name+`-${kind}.webp`)
 console.log('Высота рельефа',top)
}
// Creases of linen, 1.2 × 1.2 m, tiles without a joint.
await sharp(fs.readFileSync(from+'linen-normal.raw'),{raw:{width:1024,height:1024,channels:3}}).webp({quality:86,effort:6,smartSubsample:true}).toFile(textures+'linen-normal.webp');size(textures+'linen-normal.webp')
{
 // Dekton Laurent: the photo of the whole slab from the page of the maker. It shows 2.31 : 1 of a slab 3320 × 1660 mm, so its height is taken for 1650 mm.
 const slab=sharp('references/materials/dekton-laurent-full-slab.jpg'),{width,height}=await slab.metadata(),wide=Math.round(height*1.8/1.65)
 await slab.extract({left:Math.round(width*.262),top:0,width:wide,height}).resize(1964,1800).toColourspace('srgb').webp({quality:84,effort:6}).toFile(textures+'laurent.webp');size(textures+'laurent.webp')
}
