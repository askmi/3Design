// Packs what scripts/blender/bedroom_*.py made for the bedroom: cloth as compressed meshes, reliefs and the stone as pictures.
// node scripts/bedroom.mjs — reads .preview/bedroom/work/, writes assets/models/bedroom/ and assets/textures/bedroom/.
import fs from 'node:fs'
import sharp from 'sharp'
import {packMesh} from './mesh.mjs'
const from='.preview/bedroom/work/',models='assets/models/bedroom/',textures='assets/textures/bedroom/'
for(const folder of [models,textures])fs.mkdirSync(folder,{recursive:true})
const size=file=>console.log(file,Math.round(fs.statSync(file).size/1024)+' КБ')
const only=process.argv.slice(2)
for(const [name,file,part] of [['bed'],['clothes'],['laptop'],['stool'],['head-panels','heads'],['head-channels','heads']].map(([a,b])=>[a,b??a,!!b])){
 fs.writeFileSync(models+name+'.bin',packMesh(from+file,part?name:undefined));size(models+name+'.bin')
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
