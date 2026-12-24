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
  assert.deepEqual(await p.locator('.scene-tools > button').evaluateAll(buttons=>buttons.map(b=>(b.getAttribute('aria-label')||b.textContent).trim())),['Выбрать МДФ','WC-бокс▾','Свет▾','Рентген▾','↓ GLB'])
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
 const setOption=async(name,value)=>{
  await p.locator(`#${name}-toggle`).click()
  const option=p.locator(`[data-${name}=${value}]`)
  const box=await option.boundingBox(),toggle=await p.locator(`#${name}-toggle`).boundingBox()
  assert.ok(box.y>=toggle.y+toggle.height&&box.x>=0&&box.x+box.width<=p.viewportSize().width,'Список не под кнопкой: '+name)
  await option.click()
  await p.locator(`#${name}-picker`).waitFor({state:'hidden'})
  assert.equal(await option.getAttribute('aria-pressed'),'true')
  assert.equal(await p.locator(`#${name}-picker [aria-pressed=true]`).count(),1)
 }
 // Evening: every ceiling lamp is off, only the strips glow, and their colour is the same as by day.
 const lights=()=>p.evaluate(()=>window.lightState()),byDay=await lights()
 assert.ok(byDay.lamps.every(v=>v>0)&&byDay.lens===byDay.strip)
 await setOption('light','evening')
 const byNight=await lights()
 assert.ok(byNight.lamps.every(v=>v===0)&&byNight.lampGlow===0&&byNight.lens!==byNight.strip,'Вечером горят потолочные светильники')
 assert.ok(byNight.stripLevel>=byDay.stripLevel&&byNight.bounce.every(v=>v>0),'Вечером не горит подсветка')
 assert.equal(byNight.strip,byDay.strip,'Изменился цвет подсветки')
 await setOption('light','day')
 assert.deepEqual(await lights(),byDay,'День не вернулся после вечера')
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
 // The decor dims with the room in the evening and is exactly the catalogue colour again by day.
 const brightness=images=>p.evaluate(list=>Promise.all(list.map(async src=>{
  const img=new Image();img.src=src;await img.decode()
  const c=document.createElement('canvas');c.width=c.height=16;const g=c.getContext('2d');g.drawImage(img,0,0,16,16)
  return g.getImageData(0,0,16,16).data.reduce((sum,v,i)=>i%4===3?sum:sum+v,0)/768
 })),images)
 await setOption('light','evening')
 const [dayWood,eveningWood]=[await brightness(original),await brightness(await snapshot())]
 assert.ok(eveningWood.every((v,i)=>v>dayWood[i]*.3&&v<dayWood[i]*.9),`МДФ вечером: ${eveningWood} против ${dayWood}`)
 await setOption('light','day')
 assert.deepEqual(await snapshot(),original)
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
   window.settle()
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
 // The cutaway plan shows both ends of the room as it turns, and the room is whole again afterwards.
 const planParts=()=>p.evaluate(()=>{
  const found=new Set()
  for(let x=10;x<innerWidth;x+=12)for(let y=10;y<innerHeight;y+=12)found.add(window.partAt(x,y))
  return [...found]
 })
 await p.locator('#views').getByRole('button',{name:'3D-план',exact:true}).click()
 const front=await planParts()
 for(const id of ['toilet','floor-tile','door'])assert.ok(front.includes(id),'3D-план: не видно '+id)
 assert.ok(!front.includes('mirror'))
 const {width:planWidth,height:planHeight}=p.viewportSize()
 await p.mouse.move(planWidth*.2,planHeight*.45);await p.mouse.down();await p.mouse.move(planWidth*.2+224,planHeight*.45);await p.mouse.up()
 const back=await planParts()
 for(const id of ['mirror','washer','door'])assert.ok(back.includes(id),'3D-план после поворота: не видно '+id)
 // The box moves between two walls; choosing a place from another view shows the result.
 await p.locator('#views').getByRole('button',{name:'Раковина',exact:true}).click()
 await setOption('holder','toilet')
 assert.equal(await p.locator('#views .on').textContent(),'Унитаз')
 const atToilet=await pointOf('Унитаз','paper-holder')
 await setOption('holder','side')
 await p.waitForFunction(point=>window.partAt(...point)!=='paper-holder',atToilet)
 const atSide=await pointOf('Унитаз','paper-holder')
 assert.ok(atSide[0]>atToilet[0],'Бокс не перешёл на стену справа')
 await p.screenshot({path:'.preview/holder-side.png'})
 await setOption('holder','toilet')
 await p.waitForFunction(point=>window.partAt(...point)==='paper-holder',atToilet)
 await p.screenshot({path:'.preview/holder-toilet.png'})
 await setOption('holder','side')
 await p.waitForFunction(point=>window.partAt(...point)==='paper-holder',atSide)
 // Real mouse clicks open, close and switch things.
 const state=()=>p.evaluate(()=>window.sceneState())
 const click=async(view,part)=>{
  await p.mouse.click(...await pointOf(view,part))
  await p.evaluate(()=>window.settle())
  return state()
 }
 for(const [view,part,id=part] of [['Дверь','door'],['Дверь','wc-cabinet'],['Полка','vanity-shelf'],['Полка','washer'],['Полка','dryer'],['Унитаз','paper-holder']]){
  assert.ok((await click(view,part)).open.includes(id),'Не открылось: '+id)
  assert.ok(!(await click(view,part)).open.includes(id),'Не закрылось: '+id)
 }
 assert.ok((await click('Унитаз','toilet')).open.includes('toilet'))
 await p.waitForFunction(()=>!window.sceneState().open.includes('toilet')&&!window.sceneState().moving,null,{timeout:30000})
 assert.deepEqual((await click('Лейка','shower-mixer')).water,['overhead'])
 assert.deepEqual((await click('Лейка','shower-mixer')).water,['hand'])
 assert.deepEqual((await click('Лейка','shower-mixer')).water,[])
 assert.deepEqual((await click('Раковина','basin-faucet')).water,['basin'])
 assert.deepEqual((await click('Раковина','basin-faucet')).water,[])
 // The bidet spray needs the open bowl: there is no drain in the floor next to the WC.
 const spray=await click('Унитаз','hygienic-shower')
 assert.deepEqual(spray.water,['hygienic']);assert.ok(spray.open.includes('toilet'),'Крышка закрыта, а вода течёт')
 const dry=await click('Унитаз','hygienic-shower')
 assert.deepEqual(dry.water,[]);assert.ok(!dry.open.includes('toilet'))
 // The water has no sound.
 assert.ok(!/AudioContext/.test(await p.content()),'В сцене остался звук')
 // Keys only click, the light changes only from the menu. Lamps do not react.
 const before=await state()
 const light=()=>p.locator('[data-light][aria-pressed=true]').allTextContents(),lightBefore=await light()
 for(const part of ['ceiling-light','led-strip'])await p.evaluate(id=>window.act(id),part)
 assert.deepEqual(await state(),before)
 assert.deepEqual((await click('Электрика','switches')).pressed.length,1)
 assert.deepEqual(await click('Электрика','switches'),before)
 assert.deepEqual((await click('Унитаз','vent-switch')).pressed,['Клавиша • вентиляция'])
 assert.deepEqual(await click('Унитаз','vent-switch'),before)
 await click('Унитаз','flush-plate')
 await p.waitForFunction(()=>!window.sceneState().pressed.length&&!window.sceneState().moving)
 assert.deepEqual(await state(),before);assert.deepEqual(await light(),lightBefore)
 // Dragging turns the camera and opens nothing.
 const grip=await pointOf('Дверь','door')
 await p.mouse.move(...grip);await p.mouse.down();await p.mouse.move(grip[0]+90,grip[1],{steps:4});await p.mouse.up()
 await p.evaluate(()=>window.settle());assert.ok(!(await state()).open.includes('door'),'Поворот камеры открыл дверь')
 // The board stands behind the cabinet doors, its view opens them and closes them again.
 await pointOf('Щиток','manifold')
 assert.ok((await state()).open.includes('wc-cabinet')||(await state()).moving)
 // A plain click on a FAR part opens its catalogue card, the next click closes it.
 for(const [part,article] of [['far-filter','39A4'],['far-reducer','2855'],['far-gauge','2501'],['far-valve','3047C'],['far-manifold-hot','3856'],['far-manifold-cold','3850'],['far-arrestor','2895']]){
  const point=await pointOf('Щиток',part)
  await p.mouse.click(...point);await showPart(part,'Артикул '+article)
  assert.ok((await card.locator('a').evaluateAll(links=>links.map(link=>link.href))).some(href=>href.startsWith('https://far.eu/')&&href.includes('art='+article)))
  if(part==='far-filter')await p.screenshot({path:'.preview/far-filter.png'})
  await p.mouse.click(...point);await hidden()
 }
 // No two visible surfaces share a plane, otherwise stripes flicker while the camera moves.
 for(const [view,...turns] of [['Щиток',[0,0],[.5,0],[-.5,0]],['Полотенцесушитель',[0,0],[0,.4],[-1.2,-.3]],['Полка',[0,0],[.5,0]],['Дверь',[0,0],[.4,0]],['Умывальник',[0,0],[0,.4]],['Сверху',[0,0]]]){
  await p.locator('#views').getByRole('button',{name:view,exact:true}).click()
  await p.evaluate(()=>window.settle())
  for(const turn of turns){const share=await p.evaluate(turn=>window.flicker(...turn),turn);assert.ok(share<.0015,`Мерцание на ракурсе ${view} ${turn}: ${(share*100).toFixed(2)}% пикселей`)}
 }
 // The X-ray goes to the cutaway plan, every layer shows its own systems and the finish comes back.
 await p.locator('#views').getByRole('button',{name:'Умывальник',exact:true}).click()
 for(const [layer,has,lacks] of [['all',['frame','water-hot','water-cold','cable','sewer'],[]],['frame',['frame'],['cable','water-hot']],['water',['water-hot','sewer','floor-heating'],['cable']],['power',['cable'],['water-hot','floor-heating']]]){
  await setOption('xray',layer)
  assert.equal(await p.locator('#views .on').textContent(),'3D-план')
  const seen=await planParts()
  for(const id of has)assert.ok(seen.includes(id),`Рентген ${layer}: не видно ${id}`)
  for(const id of lacks)assert.ok(!seen.includes(id),`Рентген ${layer}: лишнее ${id}`)
  if(layer==='all'){assert.ok(await p.locator('#legend').isVisible());await p.screenshot({path:'.preview/xray.png'})}
 }
 await setOption('xray','off')
 assert.ok(!(await planParts()).includes('cable')&&await p.locator('#legend').isHidden())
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
 await p.mouse.move(...await pointOf('Электрика','switches'))
 await p.keyboard.down('Control')
 await showPart('switches','Образцов и ссылок нет')
 assert.equal(await card.locator('img,a').count(),0)
 await p.keyboard.up('Control');await hidden()
 const handle=await pointOf('Электрика','door-handle')
 await p.mouse.move(...handle)
 await p.keyboard.down('Control')
 await showPart('door-handle','SPUTNIK-SM')
 await p.screenshot({path:'.preview/inspect-handle.png'})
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
 console.log('OK · 28 ракурсов · 11 декоров × 3 поверхности · 3D-план · подсказки · место WC-бокса · клики по предметам · рентген · мобильное управление · локальная сборка')
}finally{await b.close()}
