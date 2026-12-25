// Prepares the pictures of «Реализм»: node scripts/field.mjs <folder of the Blender set> [room]
// In: <point>/<day|evening>/<face>.png and proxy.bin, made by scripts/blender/pano.py and proxy.py from one frozen scene.
// The colours of day and evening come from scripts/look.mjs, the white of the lit lamps from scripts/lamps.mjs.
// Views of the menu may have a picture of their own: views/<day|evening>/<name>.png with views/lenses.json, made by views.py.
// Out: assets/realism/<room>/, ready for the site. The points and the views are in src/rooms/<room>/stations.json.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import zlib from 'node:zlib'
import {MeshoptEncoder,MeshoptSimplifier} from 'meshoptimizer'
import {picture} from './assets.mjs'
import {finished} from './lamps.mjs'
export const faces=['xn','xp','yp','yn','zp','zn'],lights=['day','evening']
// A computer takes the full size, a phone and the very first picture take the small one.
export const sizes={full:2048,small:1024}
const error=.0003 // metres between the simplified shape and the real one
// Pictures travel as one file: six lengths, then six sides or the one picture of a view.
async function pictures(files,width){
 const list=await Promise.all(files.map(file=>picture(file,{width,format:'avif',quality:70})))
 const head=Buffer.alloc(24);list.forEach((data,i)=>head.writeUInt32LE(data.length,i*4))
 return Buffer.concat([head,...list])
}
// The room and the mirror as Blender sees them (scripts/blender/proxy.py): counts, points, triangles. Equal places become one point,
// otherwise the simplified shape would tear at the seams. The result lies on a grid of 16 bits.
// Layout: points, indices, bytes, bytes, min xyz, step, then two packed streams.
async function shape(file){
 await Promise.all([MeshoptEncoder.ready,MeshoptSimplifier.ready])
 const raw=fs.readFileSync(file),data=raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength)
 const mesh=at=>{const [n,k]=new Uint32Array(data,at,2),end=at+8+12*(n+k);return {n,points:new Float32Array(data,at+8,3*n),index:new Uint32Array(data,at+8+12*n,3*k),end}}
 const room=mesh(0),glass=mesh(room.end),{n,points}=room
 const range=({n,points},c)=>{let min=Infinity,max=-Infinity;for(let i=c;i<3*n;i+=3){min=Math.min(min,points[i]);max=Math.max(max,points[i])}return [min,max]}
 const places=new Map(),same=Uint32Array.from({length:n},(_,i)=>{
  const key=[0,1,2].map(c=>Math.round(points[3*i+c]*1e6)).join()
  if(!places.has(key))places.set(key,i);return places.get(key)
 })
 const [index]=MeshoptSimplifier.simplify(room.index.map(i=>same[i]),points,3,0,error,['ErrorAbsolute','Prune'])
 const sides=[0,1,2].map(c=>range(room,c)),min=sides.map(s=>s[0]),step=Math.max(...sides.map(s=>s[1]-s[0]))/65535
 const [remap,unique]=MeshoptEncoder.reorderMesh(index,true,true),packed=new Uint16Array(unique*4)
 remap.forEach((to,i)=>{if(to!==0xffffffff)for(let c=0;c<3;c++)packed[to*4+c]=Math.round((points[3*i+c]-min[c])/step)})
 const vertices=MeshoptEncoder.encodeVertexBuffer(new Uint8Array(packed.buffer),unique,8),indices=MeshoptEncoder.encodeIndexBuffer(new Uint8Array(index.buffer,index.byteOffset,index.byteLength),index.length,4)
 const head=Buffer.alloc(32);[unique,index.length,vertices.length,indices.length].forEach((v,i)=>head.writeUInt32LE(v,i*4));[...min,step].forEach((v,i)=>head.writeFloatLE(v,16+i*4))
 console.log(`Форма: ${room.index.length/3} → ${index.length/3} треугольников`)
 const [x,y,z]=[0,1,2].map(c=>range(glass,c)),round=v=>+v.toFixed(5)
 return {data:zlib.gzipSync(Buffer.concat([head,vertices,indices]),{level:9}),mirror:{z:round(z[0]),rect:[x[0],y[0],x[1],y[1]].map(round)}}
}
if(process.argv[1]&&path.basename(process.argv[1])==='field.mjs'){
 const [folder,room='bathroom']=process.argv.slice(2),out='assets/realism/'+room
 if(!folder)throw new Error('Укажи папку набора: node scripts/field.mjs <папка>')
 // A long render may still be on its way: the site works with the points that are complete.
 const {points,views}=JSON.parse(fs.readFileSync(`src/rooms/${room}/stations.json`,'utf8')),places=Object.entries(points)
 const complete=([name])=>lights.every(light=>faces.every(face=>fs.existsSync(`${folder}/${name}/${light}/${face}.png`)))
 const stations=Object.fromEntries(places.filter(complete)),names=Object.keys(stations),late=places.filter(place=>!complete(place)).map(([name])=>name)
 if(!names.length)throw new Error('Нет ни одной готовой точки в '+folder)
 if(late.length)console.log('Пока без точек: '+late.join(', '))
 const {data,mirror}=await shape(folder+'/proxy.bin'),files=new Map([['shape.bin',data]]),total={full:0,small:0,views:0},spare=fs.mkdtempSync(path.join(os.tmpdir(),'field-'))
 process.on('exit',()=>fs.rmSync(spare,{recursive:true,force:true}))
 for(const name of names)for(const light of lights){
  const sides=await finished(faces.map(face=>`${folder}/${name}/${light}/${face}.png`),light,sizes.full*2/Math.PI,spare)
  await Promise.all(Object.entries(sizes).map(async([size,width])=>{const data=await pictures(sides,width);files.set(`${name}-${light}-${size}.bin`,data);total[size]+=data.length}))
 }
 // The picture of a view is as wide as a large screen and wider, the small one half of it.
 const lenses=fs.existsSync(folder+'/views/lenses.json')?JSON.parse(fs.readFileSync(folder+'/views/lenses.json','utf8')):{}
 for(const view of Object.values(views)){
  const {still,at}=view,file=light=>`${folder}/views/${light}/${still}.png`;delete view.still
  if(!lights.every(light=>fs.existsSync(file(light))))continue
  Object.assign(view,{still:'view-'+still,lens:lenses[still]});stations[view.still]=at
  for(const light of lights){
   const own=await finished([file(light)],light,1800/2/lenses[still].half[1],spare)
   await Promise.all(Object.entries({full:3690,small:1845}).map(async([size,width])=>{const data=await pictures(own,width);files.set(`view-${still}-${light}-${size}.bin`,data);if(size==='full')total.views+=data.length}))
  }
 }
 files.set('room.json',JSON.stringify({stations,views,mirror},null,1)+'\n')
 // The old set goes only when the new one is complete.
 fs.rmSync(out,{recursive:true,force:true});fs.mkdirSync(out,{recursive:true})
 for(const [name,data] of files)fs.writeFileSync(out+'/'+name,data)
 const mb=v=>(v/1e6).toFixed(2)+' МБ'
 console.log(`Готово: ${out}, точек ${names.length}. Снимки ${mb(total.full)}, для телефона ${mb(total.small)}, кадры видов ${mb(total.views)}, форма ${mb(files.get('shape.bin').length)}`)
}
