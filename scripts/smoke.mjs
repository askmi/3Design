import {chromium} from 'playwright-core'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {rooms} from '../src/rooms.js'
import {checkMaterials,loadMaterials,loadObjects} from './materials.mjs'
import './build.mjs'
checkMaterials()
const files=fs.readdirSync('dist',{recursive:true}).filter(f=>fs.statSync('dist/'+f).isFile())
const allow=['index.html','gallery.css','gallery.js','rooms.js','bathroom/index.html','bathroom/three-license.txt',...rooms.flatMap(([id,,,items])=>items.map(([key])=>'assets/renders/'+id+'/'+key+'.png'))]
assert.deepEqual(files.sort(),allow.sort())
const glb=fs.readFileSync('assets/models/bathroom/room.glb')
assert.equal(glb.length,glb.readUInt32LE(8))
const json=JSON.parse(glb.subarray(20,20+glb.readUInt32LE(12)))
const body=json.materials.find(m=>m.name==='Тёмный матовый корпус')
const glass=json.materials.find(m=>m.name==='Непрозрачное тёмное стекло люка')
assert.equal(body.pbrMetallicRoughness.metallicFactor,0)
assert.ok(body.pbrMetallicRoughness.roughnessFactor>=.9)
assert.equal(glass.alphaMode??'OPAQUE','OPAQUE')
assert.ok(!glass.pbrMetallicRoughness.baseColorTexture)
assert.ok(!glass.extensions?.KHR_materials_transmission)
assert.ok(glass.emissiveTexture)
const heightOf=(node,edge)=>{
 const primitive=json.meshes[node.mesh].primitives[0]
 return (node.translation?.[1]??node.matrix?.[13]??0)+json.accessors[primitive.attributes.POSITION][edge][1]
}
const worktop=json.nodes.find(node=>node.name==='Сплошная столешница')
assert.ok(Math.abs(heightOf(worktop,'max')-.916)<.00001)
assert.ok(Math.abs(heightOf(worktop,'min')-.852)<.00001)
const appliances=json.nodes.filter(node=>node.name==='Корпус машины под столешницей')
assert.equal(appliances.length,2)
for(const node of appliances)assert.ok(Math.abs(heightOf(node,'max')-heightOf(worktop,'min'))<.00001)
const vanity=json.nodes.find(node=>node.name==='PS3143BW • фасад под умывальником')
assert.ok(Math.abs(heightOf(vanity,'min')-.3)<.00001)
const woods=json.materials.filter(m=>m.name?.includes('PS3143BW'))
assert.equal(woods.length,3)
for(const m of woods){assert.ok(m.pbrMetallicRoughness.baseColorFactor[0]<.7);assert.ok(m.pbrMetallicRoughness.baseColorTexture)}
fs.mkdirSync('.preview',{recursive:true})
const b=await chromium.launch({channel:'chrome',args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
try{
 const p=await b.newPage({viewport:{width:1200,height:820}})
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 p.on('requestfailed',r=>{if(r.failure().errorText!=='net::ERR_ABORTED')errors.push(r.url().slice(0,80))})
 await p.goto(pathToFileURL('dist/index.html').href)
 await p.screenshot({path:'.preview/gallery.png'})
 for(const [slug,,,items]of rooms)for(const [key,title]of items){
  await p.evaluate(hash=>{location.hash=hash},slug+'/'+key)
  await p.waitForFunction(label=>document.querySelector('#caption').textContent===label,title)
  await p.locator('#hero').evaluate(el=>el.decode())
  assert.ok((await p.locator('#hero').getAttribute('src')).includes(slug+'/'+key+'.png'))
 }
 await p.setViewportSize({width:390,height:844})
 await p.locator('nav a').first().click();await p.locator('#next').click()
 await p.waitForFunction(()=>location.hash==='#bathroom/door'&&document.querySelector('#hero').getAttribute('src')==='assets/renders/bathroom/door.png')
 await p.locator('#hero').evaluate(el=>el.decode())
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
 await p.screenshot({path:'.preview/mobile.png'})
 await p.locator('.tour').click()
 await p.waitForFunction(()=>!!window.capture,null,{timeout:100000})
 const checkToolbar=async()=>{
  assert.equal(await p.locator('#wood-toggle span').first().textContent(),'MDF')
  assert.deepEqual(await p.locator('.scene-tools > button').evaluateAll(buttons=>buttons.map(b=>(b.getAttribute('aria-label')||b.textContent).trim())),['Выбрать МДФ','Вечер','↓ GLB'])
  const bounds=await p.locator('.scene-tools > button').evaluateAll(buttons=>buttons.map(b=>{
   const {y,height,left,right}=b.getBoundingClientRect()
   return {y,height,left,right,inside:left>=0&&right<=innerWidth}
  }))
  assert.ok(bounds.every(b=>b.inside&&b.height===bounds[0].height))
  for(let i=1;i<bounds.length;i++){
   const a=bounds[i-1],b=bounds[i]
   assert.ok(a.y===b.y?a.right<=b.left:a.y+a.height<=b.y)
  }
  if(await p.evaluate(()=>innerWidth>=720))assert.ok(bounds.every(b=>b.y===bounds[0].y))
 }
 await checkToolbar()
 await p.locator('#light').click()
 assert.equal(await p.locator('#light').textContent(),'День')
 await p.locator('#light').click()
 await checkToolbar()
 await p.getByRole('button',{name:'Дверь',exact:true}).click()
 assert.ok(await p.locator('#cross button').evaluateAll(buttons=>buttons.every(b=>{
  const r=b.getBoundingClientRect()
  return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===b
 })))
 await p.screenshot({path:'.preview/mobile3d.png'})
 const toggle=p.getByRole('button',{name:'Выбрать МДФ'})
 const options=p.locator('#wood-options button')
 const openPicker=async()=>{await toggle.click();await p.locator('#wood-picker').waitFor()}
 await openPicker()
 assert.equal(await options.count(),11)
 assert.equal(await options.first().getAttribute('aria-pressed'),'true')
 assert.match(await options.first().textContent(),/Твой образец · WOODECO · PS3143BW/)
 await p.locator('#wood-options img').evaluateAll(images=>Promise.all(images.map(img=>img.decode())))
 await p.screenshot({path:'.preview/mdf-mobile.png'})
 const snapshot=async()=>p.evaluate(()=>[0,1,2].map(window.captureWood))
 await p.keyboard.press('Escape')
 await p.locator('#wood-picker').waitFor({state:'hidden'})
 const original=await snapshot()
 await p.locator('#light').click()
 assert.deepEqual(await snapshot(),original)
 await p.locator('#light').click()
 const seen=[...original.map(data=>new Set([data]))]
 await p.context().setOffline(true)
 for(let i=1;i<11;i++){
  await openPicker()
  const option=options.nth(i)
  await option.click()
  await p.locator('#wood-picker').waitFor({state:'hidden'})
  assert.equal(await option.getAttribute('aria-pressed'),'true')
  const current=await snapshot()
  current.forEach((data,j)=>{
   assert.ok(!seen[j].has(data),`Декор ${i} не изменил поверхность ${j}`)
   seen[j].add(data)
  })
 }
 await p.setViewportSize({width:1280,height:860})
 await checkToolbar()
 await p.screenshot({path:'.preview/toolbar-desktop.png'})
 await openPicker()
 await options.nth(1).click()
 await p.locator('#wood-picker').waitFor({state:'hidden'})
 await p.getByRole('button',{name:'Душ',exact:true}).click()
 await p.screenshot({path:'.preview/mdf-casella.png'})
 const objects=loadObjects(),catalog=new Map(loadMaterials().map(item=>[item.id,item]))
 assert.deepEqual([...new Set(await p.evaluate(()=>window.partNames()))].sort(),Object.keys(objects).sort())
 const card=p.locator('#inspect')
 const pointOf=async(view,part)=>{
  await p.locator('#views').getByRole('button',{name:view,exact:true}).click()
  const point=await p.evaluate(part=>{
   for(let y=90;y<innerHeight-160;y+=10)for(let x=30;x<innerWidth-30;x+=10)
    if([[0,0],[4,0],[-4,0],[0,4],[0,-4]].every(([a,b])=>window.partAt(x+a,y+b)===part))return [x,y]
  },part)
  assert.ok(point,`${view}: не виден предмет ${part}`)
  return point
 }
 const showPart=async(part,text)=>{
  await p.waitForFunction(part=>!document.querySelector('#inspect').hidden&&document.querySelector('#inspect').dataset.part===part,part)
  const content=await card.innerText()
  assert.ok(content.includes(objects[part].name)&&content.includes(text),content)
  await card.locator('img').evaluateAll(images=>Promise.all(images.map(image=>image.decode())))
  await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))))
  const box=await card.boundingBox()
  assert.ok(box.x>=0&&box.y>=0&&box.x+box.width<=1280&&box.y+box.height<=860)
 }
 const hidden=()=>card.waitFor({state:'hidden'})
 // Object with a reference; the popup opens without moving the mouse and closes on release.
 await p.mouse.move(...await pointOf('Раковина','basin-faucet'))
 assert.ok(await card.isHidden())
 await p.keyboard.down('Meta')
 await showPart('basin-faucet','DE-0322I-MG')
 await card.locator('img').evaluate(image=>image.decode())
 assert.equal(await card.locator('a').getAttribute('href'),catalog.get('dericci-de-0322i-mg-basin-faucet').catalogUrl)
 await p.screenshot({path:'.preview/inspect-reference.png'})
 // The cursor reaches the link without losing the popup.
 const link=await card.locator('a').boundingBox()
 await p.mouse.move(link.x+link.width/2,link.y+link.height/2,{steps:12})
 await showPart('basin-faucet','DE-0322I-MG')
 assert.ok(await card.locator('a').evaluate(link=>link.matches(':hover')))
 await p.keyboard.up('Meta');await hidden()
 // Reference known by name only, then no reference at all.
 await p.mouse.move(...await pointOf('Унитаз','hygienic-shower'))
 await p.keyboard.down('Control')
 await showPart('hygienic-shower','Ссылки на каталог нет')
 await p.keyboard.up('Control');await hidden()
 const handle=await pointOf('Электрика','door-handle')
 await p.mouse.move(...handle)
 await p.keyboard.down('Control')
 await showPart('door-handle','Образцов и ссылок нет')
 assert.equal(await card.locator('img,a').count(),0)
 await p.screenshot({path:'.preview/inspect-no-reference.png'})
 // Control+click neither opens the browser menu nor turns the camera.
 assert.ok(await p.locator('canvas').evaluate(can=>!can.dispatchEvent(new MouseEvent('contextmenu',{ctrlKey:true,cancelable:true}))))
 await p.mouse.down();await p.mouse.move(handle[0]+80,handle[1]);await p.mouse.up()
 assert.equal(await p.evaluate(point=>window.partAt(...point),handle),'door-handle')
 await p.evaluate(()=>window.dispatchEvent(new Event('blur')));await hidden()
 await p.keyboard.up('Control')
 // The popup follows the selected decor; EGGER H1386 is active here.
 await p.mouse.move(...await pointOf('Дверь','door'))
 await p.keyboard.down('Meta')
 await showPart('door','H1386 ST40')
 assert.equal(await card.locator('a').getAttribute('href'),catalog.get('egger-h1386-40').catalogUrl)
 await p.screenshot({path:'.preview/inspect-decor.png'})
 await p.mouse.move(...await pointOf('Раковина','worktop'))
 await showPart('worktop','Pamesa')
 assert.equal(await card.locator('img').count(),1)
 assert.ok(await card.evaluate(card=>card.scrollHeight<=card.clientHeight))
 // The mirror hides a reflection, not other objects.
 await p.mouse.move(...await pointOf('Умывальник','mirror'))
 await showPart('mirror','Образцов и ссылок нет')
 await p.keyboard.up('Meta');await hidden()
 await p.getByRole('button',{name:'Душ',exact:true}).click()
 const download=p.waitForEvent('download',{timeout:100000})
 await p.locator('#save').click()
 const exported=fs.readFileSync(await(await download).path())
 const exportedJson=JSON.parse(exported.subarray(20,20+exported.readUInt32LE(12)))
 const selectedMaterials=exportedJson.materials.filter(m=>m.name==='EGGER H1386 ST40')
 assert.equal(selectedMaterials.length,3)
 for(const material of selectedMaterials)assert.ok(material.pbrMetallicRoughness.baseColorTexture)
 await openPicker()
 await p.screenshot({path:'.preview/mdf-desktop.png'})
 await options.first().click()
 await p.locator('#wood-picker').waitFor({state:'hidden'})
 assert.deepEqual(await snapshot(),original)
 await p.mouse.move(...await pointOf('Дверь','door'))
 await p.keyboard.down('Meta')
 await showPart('door','PS3143BW')
 await p.screenshot({path:'.preview/inspect-woodeco.png'})
 await p.keyboard.up('Meta');await hidden()
 assert.deepEqual(errors,[])
 console.log('OK · 25 ракурсов · 11 декоров × 3 поверхности · подсказки · мобильное управление · локальная сборка')
}finally{await b.close()}
