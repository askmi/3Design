// Packs meshes that Blender wrote (.json with the list, .mesh with raw arrays) for the site; furniture.js of the rooms reads them.
// Layout: length of the list, the list in JSON, then two streams per mesh. A point is 16 bytes: place, how open it is to the air, normal.
import fs from 'node:fs'
import zlib from 'node:zlib'
import {MeshoptEncoder} from 'meshoptimizer'
await MeshoptEncoder.ready
// file: the path without its ending, only: the name of the one mesh to take.
export function packMesh(file,only){
 const all=JSON.parse(fs.readFileSync(file+'.json')),data=fs.readFileSync(file+'.mesh'),streams=[],list=[];let at=0
 const take=(Type,n)=>{const part=new Type(data.buffer.slice(data.byteOffset+at,data.byteOffset+at+n*4));at+=n*4;return part}
 for(const item of all){
  const n=item.vertices,position=take(Float32Array,3*n),normal=take(Float32Array,3*n),air=take(Float32Array,n),index=take(Uint32Array,item.indices);if(only&&item.name!==only)continue;list.push(item)
  const [remap,unique]=MeshoptEncoder.reorderMesh(index,true,true),min=[0,1,2].map(c=>{let v=Infinity;for(let j=c;j<3*n;j+=3)v=Math.min(v,position[j]);return v})
  let far=0;for(let j=0;j<3*n;j++)far=Math.max(far,position[j]-min[j%3])
  const scale=far/65535,packed=new Uint8Array(unique*16),p=new Uint16Array(packed.buffer),q=new Int16Array(packed.buffer)
  for(let v=0;v<n;v++){const to=remap[v];if(to===0xffffffff)continue;for(let c=0;c<3;c++){p[to*8+c]=Math.round((position[3*v+c]-min[c])/scale);q[to*8+4+c]=Math.round(normal[3*v+c]*1023)*32};p[to*8+3]=Math.round(air[v]*255)*256}
  const a=MeshoptEncoder.encodeVertexBuffer(packed,unique,16),b=MeshoptEncoder.encodeIndexBuffer(new Uint8Array(index.buffer,0,index.byteLength),index.length,4)
  Object.assign(item,{vertices:unique,min,scale,bytes:[a.length,b.length]});streams.push(Buffer.from(a),Buffer.from(b))
 }
 let head=Buffer.from(JSON.stringify(list));head=Buffer.concat([head,Buffer.alloc((4-head.length%4)%4,32)]);const long=Buffer.alloc(4);long.writeUInt32LE(head.length)
 return zlib.gzipSync(Buffer.concat([long,head,...streams]),{level:9})
}
