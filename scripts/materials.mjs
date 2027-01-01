// Index of design renders, references and drawings: check, or refresh hashes and popup photos.
import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {pathToFileURL} from 'node:url'
import {panel} from '../src/engineering.js'
const read=file=>JSON.parse(fs.readFileSync(file))
const hash=file=>createHash('sha256').update(fs.readFileSync(file)).digest('hex')
const folders={'references/renders/':'design','references/drawings/':'drawing','references/':'reference','assets/renders/':'design','assets/textures/bathroom/egger/':'reference'}
const fields=['id','type','room','object','description','path','status','source','catalogUrl','article','related','attachments','hash']
const kinds=['renders','drawings','materials','furniture','appliances','plumbing','lighting','electrical','climate','inspiration']
const rooms=['bathroom','bedroom','entryway','hallway','kitchen','living-room','shared']
const samples='assets/samples/'
export const loadMaterials=()=>read('materials.json')
// The devices of the switchboard live in the table of the drawing, with the line they protect in the note.
const lines=new Map(panel.lines.map(line=>[line.id,line]))
const devices=Object.fromEntries(Object.entries(panel.devices).map(([id,{title,rating,ref}])=>{
 const line=lines.get(id)
 const fed=panel.lines.filter(line=>line.rcd===id).map(line=>line.line)
 const note=line?[`Линия ${line.line}: ${line.load}`,rating,line.cable,line.rcd?'УЗО '+line.rcd:'без УЗО'].join(' · '):fed.length?`${rating} · линии ${fed.join(', ')}`:rating
 return ['el-'+id,{name:line?`${id} · ${line.load}`:title,refs:[ref],...note&&{note}}]
}))
export const loadObjects=()=>({...read('src/rooms/bathroom/objects.json'),...read('src/rooms/hallway/objects.json'),...read('src/rooms/bedroom/objects.json'),...read('src/rooms/living/objects.json'),...devices})
// The hash in the name makes a stale photo visible as a missing file.
export const samplePath=item=>/\.(png|jpe?g|webp)$/.test(item.path??'')?samples+item.id+'-'+item.hash.slice(0,8)+'.jpg':null
function samplePaths(items){
 const byId=new Map(items.map(item=>[item.id,item])),result=new Map()
 for(const [key,{refs}] of Object.entries(loadObjects()))for(const id of refs){
  assert.ok(byId.has(id),`Предмет ${key}: нет записи ${id} в materials.json`)
  const file=samplePath(byId.get(id))
  if(file)result.set(file,byId.get(id))
 }
 return result
}
const list=dir=>fs.existsSync(dir)?fs.readdirSync(dir,{recursive:true}).map(f=>path.join(dir,f)).filter(f=>fs.statSync(f).isFile()&&!['.DS_Store','.gitkeep'].includes(path.basename(f))):[]
export function checkMaterials(){
 const items=loadMaterials(),ids=new Set(items.map(item=>item.id)),paths=new Set()
 assert.equal(ids.size,items.length,'Повторяется id в materials.json')
 for(const item of items){
  assert.deepEqual(Object.keys(item),fields,'Поля записи '+item.id)
  for(const key of ['room','object','description'])assert.ok(item[key],item.id+': пустое поле '+key)
  assert.ok(['design','reference','drawing'].includes(item.type),item.id+': неизвестный тип')
  for(const id of item.related)assert.ok(ids.has(id),`${item.id}: нет связанной записи ${id}`)
  if(item.catalogUrl!==null)assert.match(item.catalogUrl,/^https:\/\//,item.id)
  if(item.path===null){assert.equal(item.hash,null,item.id);continue}
  assert.ok(!paths.has(item.path),'Файл в индексе дважды: '+item.path)
  paths.add(item.path)
  const folder=Object.keys(folders).find(dir=>item.path.startsWith(dir))
  assert.equal(folders[folder],item.type,item.id+': тип не подходит папке')
  const [top,...rest]=item.path.split('/')
  if(item.path.startsWith('references/renders/')){
   const version=item.id.match(/^(.+)-v([1-9]\d*)$/)
   assert.ok(version&&rooms.includes(item.room)&&item.id.startsWith(item.room+'-')&&path.parse(item.path).name===item.id,item.path+': нужно имя <помещение>-<вид>-v<номер>')
   assert.ok(['approved','draft'].includes(item.status),item.id+': статус рендера approved или draft')
   if(+version[2]>1)assert.ok(ids.has(version[1]+'-v'+(version[2]-1)),item.id+': нет предыдущей версии')
  }
  if(item.type==='drawing')assert.ok(['approved','rejected'].includes(item.status),item.id+': статус чертежа approved или rejected')
  if(top==='references')assert.ok(rest.length===2&&kinds.includes(rest[0]),item.path+': нужна папка references/<вид>/, виды: '+kinds.join(', '))
  assert.ok(fs.existsSync(item.path),'Нет файла: '+item.path)
  assert.equal(item.hash,hash(item.path),'Не совпал хеш: '+item.path)
 }
 for(const dir of ['references','assets/renders'])for(const file of list(dir))assert.ok(paths.has(file),'Файла нет в materials.json: '+file)
 for(const option of read('src/rooms/bathroom/wood-options.json')){
  const item=items.find(item=>item.path==='assets/textures/bathroom/egger/'+option.id+'-swatch.jpg')
  assert.equal(item?.catalogUrl,option.page,'Декор не совпал с индексом: '+option.id)
 }
 assert.deepEqual(list(samples).sort(),[...samplePaths(items).keys()].sort(),'Выполните npm run materials: устарели фото в '+samples)
 return items.length
}
export async function syncMaterials(){
 const items=loadMaterials()
 for(const item of items)if(item.path&&(!item.hash||item.path.startsWith('assets/renders/')))item.hash=hash(item.path)
 const wanted=samplePaths(items)
 fs.mkdirSync(samples,{recursive:true})
 for(const file of list(samples))if(!wanted.has(file))fs.rmSync(file)
 const missing=[...wanted].filter(([file])=>!fs.existsSync(file))
 if(missing.length){
  const {default:sharp}=await import('sharp')
  for(const [file,item] of missing)await sharp(item.path).autoOrient().flatten({background:'#fff'}).resize({width:560,height:560,fit:'inside',withoutEnlargement:true}).jpeg({quality:82}).toFile(file)
 }
 fs.writeFileSync('materials.json','[\n'+items.map(item=>JSON.stringify(item)).join(',\n')+'\n]\n')
}
if(import.meta.url===pathToFileURL(process.argv[1]).href){
 if(!process.argv.includes('--check'))await syncMaterials()
 console.log('Индекс материалов: '+checkMaterials()+' записей')
}
