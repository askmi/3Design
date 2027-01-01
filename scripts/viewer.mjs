// Builds the 3D bathroom. On the site every part is a separate hashed file, loaded when it is needed.
// `standalone` puts the same scene into one HTML file that opens without a server.
import fs from 'node:fs'
import path from 'node:path'
import * as esbuild from 'esbuild'
import {emit,lossless,model,picture,print,folder,site} from './assets.mjs'
import {loadMaterials,loadObjects,samplePath} from './materials.mjs'
const livingFiles={sofa:'models/living/sofa.bin',appliances:'models/living/appliances.bin',chair:'models/living/chair.bin',armchair:'models/living/armchair.bin',stone:'textures/living/piatra-grey.webp',porcelain:'textures/living/porcelain.webp',screen:'textures/living/screen.webp',splitShape:'models/living/tvwall.bin',splitColor:'textures/living/stone-color.webp',splitNormal:'textures/living/stone-normal.webp'}
const read=file=>fs.readFileSync(file,'utf8'),source='src/rooms/bathroom/',textures='assets/textures/bathroom/'
export async function buildViewer({standalone=false,out=site}={}){
 const add=async(name,data)=>{const url=emit(name,await data,{inline:standalone});return standalone?url:'../'+url}
 const [tile,board,washer,dryer,sample,toilet]=await Promise.all([
  add('stone.jpg',fs.readFileSync(textures+'pamesa-erding-pearl.jpg')),add('woodeco.webp',lossless(textures+'woodeco.png')),
  add('washer.webp',lossless(textures+'dreame-l9-w1.png')),add('dryer.webp',lossless(textures+'dreame-l9-d1.png')),
  add('woodeco-sample.webp',picture(textures+'woodeco.png',{width:132,quality:86})),
  add('toilet.bin',model('assets/models/bathroom/gsi-pura.bin'))
 ])
 const woods=await Promise.all(JSON.parse(read(source+'wood-options.json')).map(async({board,swatch,...option})=>{
  // The links to the source pictures stay in the file, the page has no use for them.
  const root=textures+'egger/'+option.id
  return {...option,texture:await add(option.id+'.jpg',fs.readFileSync(root+'.jpg')),thumbnail:await add(option.id+'-swatch.webp',picture(root+'-swatch.jpg',{width:132,quality:86}))}
 }))
 const panel=[150,74,552,148],buttons=[[159,82,302,147],[391,93,450,127],[490,98,528,120]]
 const [washerPrint,dryerPrint]=await Promise.all(['w1','d1'].map(name=>add('print.webp',print(textures+'dreame-l9-'+name+'.png',panel,buttons))))
 // Light of the room, packed by scripts/light.mjs.
 const lights=Object.fromEntries(await Promise.all([['room','room.bin'],['lamps','lamps.avif'],['strips','strips.avif'],['aroundLamps','env-lamps.avif'],['aroundStrips','env-strips.avif']]
  .map(async([key,name])=>[key,await add('light-'+name,fs.readFileSync('assets/light/bathroom/'+name))])))
 // The pictures of «Реализм» weigh more than the whole scene: they load on request and stay out of the single file.
 let realism
 if(!standalone){
  const root='assets/realism/bathroom/',room=JSON.parse(read(root+'room.json')),pictures={}
  const file=async name=>{const data=fs.readFileSync(root+name);return {url:await add(name,data),bytes:data.length}}
  for(const station in room.stations)for(const light of ['day','evening'])for(const size of ['full','small'])((pictures[station]??={})[light]??={})[size]=await file(`${station}-${light}-${size}.bin`)
  realism={...room,shape:await file('shape.bin'),pictures}
 }
 const hall=Object.fromEntries(await Promise.all(['loom','maple','view'].map(async name=>[name,await add('hall-'+name+'.jpg',fs.readFileSync('assets/textures/hallway/'+name+'.jpg'))])))
 hall.wardrobe=await add('hall-wardrobe.bin',fs.readFileSync('assets/models/hallway/wardrobe.bin'))
 // The bedroom: the page asks for these files on the way to the hallway, a finish of the panel when it is chosen.
 const bedroom=Object.fromEntries(await Promise.all([['bed','models/bedroom/bed.bin'],['clothes','models/bedroom/clothes.bin'],...['laptop','stool','head-panels','head-channels'].map(id=>[id,`models/bedroom/${id}.bin`]),['wardrobe-soft','textures/bedroom/wardrobe-soft.webp'],['laurent','textures/bedroom/laurent.webp'],['linen','textures/bedroom/linen-normal.webp'],...['sun'].flatMap(id=>[[id+'Normal',`textures/bedroom/${id}-normal.webp`],[id+'NormalSmall',`textures/bedroom/${id}-normal-small.webp`],[id+'Light',`textures/bedroom/${id}-light.webp`],[id+'Height',`textures/bedroom/${id}-height.webp`]])].map(async([key,file])=>[key,await add('bedroom-'+path.basename(file),fs.readFileSync('assets/'+file))])))
 bedroom.samples=Object.fromEntries(await Promise.all(['laurent','sun','smooth','ribbed','dark','light','head-panels','head-channels','walnut','stone'].map(async id=>[id,await add('card-'+id+'.webp',picture('assets/textures/bedroom/card-'+id+'.jpg',{width:264,quality:82}))])))
 // The kitchen and living room: loaded when somebody comes to the hallway.
 const living=Object.fromEntries(await Promise.all(Object.entries(livingFiles).map(async([key,file])=>[key,await add('living-'+path.basename(file),fs.readFileSync('assets/'+file))])))
 const materials=new Map(loadMaterials().map(item=>[item.id,item])),refs={}
 for(const id of new Set(Object.values(loadObjects()).flatMap(object=>object.refs))){
  const item=materials.get(id),sample=samplePath(item)
  refs[id]={description:item.description,article:item.article,url:item.catalogUrl,photo:sample&&await add(id+'.webp',picture(sample,{width:520,quality:80}))}
 }
 const put=(text,values)=>Object.entries(values).reduce((text,[mark,value])=>{
  if(text.split(mark).length!==2)throw new Error('Сборка: метка '+mark+' должна быть одна')
  return text.replace(mark,()=>value)
 },text)
 const scene=put(read(source+'scene.js'),{
  '/*FILES*/ {}':JSON.stringify({tile,board,sample,washer,dryer,washerPrint,dryerPrint,toilet,light:lights,realism,hall,bedroom,living}),'/*WOOD_OPTIONS*/ []':JSON.stringify(woods),
  '/*OBJECTS*/ {}':JSON.stringify(loadObjects()),'/*REFS*/ {}':JSON.stringify(refs),
  '/*SYSTEMS*/':read(source+'systems.js'),'/*ACTIONS*/':read(source+'actions.js')
 })
 const {metafile,outputFiles}=await esbuild.build({
  entryPoints:{bathroom:'scene'},bundle:true,format:'esm',target:'es2022',minify:true,metafile:true,write:false,legalComments:'none',charset:'utf8',
  splitting:!standalone,outdir:site+'/'+folder,entryNames:'[name].[hash]',chunkNames:'[name].[hash]',
  plugins:[{name:'scene',setup(build){
   build.onResolve({filter:/^scene$/},()=>({path:'scene',namespace:'scene'}))
   build.onLoad({filter:/.*/,namespace:'scene'},()=>({contents:scene,resolveDir:process.cwd(),loader:'js'}))
  }}]
 })
 const css=(await esbuild.transform(read(source+'scene.css'),{loader:'css',minify:true})).code
 const views=[...scene.match(/const positions=\{(.*)\}/)[1].matchAll(/'([^']+)':\[/g)].map(match=>match[1])
 const hallViews=[...read('src/rooms/hallway/hallway.js').matchAll(/^ '(Коридор • [^']+)':\[/gm)].map(match=>match[1])
 const bedViews=[...read('src/rooms/bedroom/bedroom.js').matchAll(/^ '((?:Спальня|Балкон) • [^']+)':\[/gm)].map(match=>match[1])
 const livingViews=[...read('src/rooms/living/living.js').matchAll(/^ '(Гостиная • [^']+)':\[/gm)].map(match=>match[1])
 let script,head='',poster=''
 if(standalone)script='<script type="module">'+outputFiles[0].text.replaceAll('</script','<\\/script')+'</script>'
 else{
  for(const file of outputFiles){fs.mkdirSync(path.dirname(file.path),{recursive:true});fs.writeFileSync(file.path,file.contents)}
  const entry=Object.keys(metafile.outputs).find(file=>path.basename(file).startsWith('bathroom.'))
  const needed=[entry,...metafile.outputs[entry].imports.filter(item=>item.kind==='import-statement').map(item=>item.path)].map(file=>'../'+path.relative(site,file))
  script=`<script type="module" src="${needed[0]}" onerror="second(this)"></script>`
  // The first frame is a ready picture: the live scene takes its place when it is drawn, pixel for pixel the same.
  const set=async(name,widths,format,quality)=>(await Promise.all(widths.map(async width=>await add(name+'.'+format,picture('assets/posters/bathroom/'+name+'.png',{width,format,quality}))+' '+width+'w'))).join(', ')
  const wide='sizes="max(100vw,240vh)"',tall='sizes="100vw"',portrait='(max-aspect-ratio:54/100)'
  const [wideAvif,wideWebp,tallAvif]=await Promise.all([set('wide',[1280,1920,2880],'avif',62),set('wide',[1920],'webp',82),set('tall',[640,1170],'avif',62)])
  poster=`<picture id="poster"><source media="${portrait}" type="image/avif" srcset="${tallAvif}" ${tall}><source type="image/avif" srcset="${wideAvif}" ${wide}><img src="${wideWebp.split(' ')[0]}" alt="" fetchpriority="high" decoding="sync"></picture>`
  head=needed.map(url=>`<link rel="modulepreload" href="${url}">`).join('')
   +[tile,woods[0].texture,washer,dryer,washerPrint,dryerPrint].map(url=>`<link rel="preload" as="image" href="${url}" crossorigin>`).join('')+[toilet,...Object.values(lights)].map(url=>`<link rel="preload" as="fetch" href="${url}" crossorigin>`).join('')
 }
 const html=put(read(source+'index.html'),{
  '<link rel="stylesheet" href="scene.css">':'<style>'+css+'</style>'+head,'<!--POSTER-->':poster,
  '<!--VIEWS-->':views.map(name=>`<button${name==='Умывальник'?' class="on"':''}>${name}</button>`).join(''),'<!--HALL_VIEWS-->':hallViews.map(name=>`<button data-view="${name}">${name.split(' • ')[1]}</button>`).join(''),'<!--BED_VIEWS-->':bedViews.map(name=>`<button data-view="${name}">${name.split(' • ')[1]}</button>`).join(''),'<!--LIVING_VIEWS-->':livingViews.map(name=>`<button data-view="${name}">${name.split(' • ')[1]}</button>`).join(''),'<!--SCENE-->':script
 })
 const target=standalone?out:out+'/bathroom/index.html'
 fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,html)
 if(!standalone)fs.copyFileSync('node_modules/three/LICENSE',site+'/bathroom/three-license.txt')
}
if(process.argv.includes('--standalone')){
 await buildViewer({standalone:true,out:'.preview/bathroom.html'})
 console.log('Готово: .preview/bathroom.html, открывается без сервера')
}
