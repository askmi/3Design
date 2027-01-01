import {chromium} from 'playwright-core'
import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'
import hallObjects from '../src/rooms/hallway/objects.json' with {type:'json'}
import bedObjects from '../src/rooms/bedroom/objects.json' with {type:'json'}
import livObjects from '../src/rooms/living/objects.json' with {type:'json'}
import {rooms} from '../src/rooms.js'
import {checkMaterials,loadMaterials,loadObjects} from './materials.mjs'
import {serve} from './serve.mjs'
import {site} from './assets.mjs'
import {overlaps} from './overlaps.mjs'
import './build.mjs'
checkMaterials()
const files=fs.readdirSync(site,{recursive:true}).filter(f=>fs.statSync(site+'/'+f).isFile())
assert.deepEqual(files.filter(f=>!f.startsWith('_static/')).sort(),['bathroom/index.html','bathroom/three-license.txt','index.html'])
// Files with a permanent cache carry the hash of their content in the name, and nothing useless is published.
const pages=files.filter(f=>/\.(html|js)$/.test(f)).map(f=>fs.readFileSync(site+'/'+f,'utf8')).join('')
for(const file of files.filter(f=>f.startsWith('_static/'))){
 assert.match(file,/\.[0-9A-Za-z]{8,10}\.(js|webp|avif|jpg|bin)$/)
 assert.ok(pages.includes(file.split('/').pop()),'Лишний файл на сайте: '+file)
}
const glb=fs.readFileSync('assets/models/bathroom/room.glb')
assert.equal(glb.length,glb.readUInt32LE(8))
const gltf=data=>JSON.parse(data.subarray(20,20+data.readUInt32LE(12))),json=gltf(glb)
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
const vanity=json.nodes.find(node=>node.name==='МДФ • фасад под умывальником')
assert.ok(Math.abs(heightOf(vanity,'min')-.3)<.00001)
const placeOf=node=>node.translation??node.matrix?.slice(12,15)??[0,0,0]
// Floor tiles 1200 × 600, whole across the shower: the only lengthwise joint is to the right of it.
const tiles=json.nodes.filter(node=>node.name==='Плитка пола').map(node=>{
 const {min,max}=json.accessors[json.meshes[node.mesh].primitives[0].attributes.POSITION],[x,,z]=placeOf(node)
 return {x0:x+min[0],x1:x+max[0],z0:z+min[2],z1:z+max[2]}
})
assert.ok(tiles.length>=8&&tiles.every(t=>t.x1-t.x0<1.2001&&t.z1-t.z0<.6001),'Плитка пола больше 1200 × 600')
const inShower=tiles.filter(t=>t.z0<-.7&&t.x0<-.5)
assert.ok(inShower.length>=2&&inShower.every(t=>t.x0<-.91&&t.x1>-.003),'В душе есть продольный шов')
const woods=json.materials.filter(m=>m.name==='EGGER H1369 ST40')
assert.equal(woods.length,3)
for(const m of woods)assert.ok(m.pbrMetallicRoughness.baseColorTexture)
const objects=loadObjects(),catalog=new Map(loadMaterials().map(item=>[item.id,item]))
// The graphics card draws the pages, SOFTWARE_GL=1 is for a computer without one and is several times slower.
const {server,url}=await serve(0,site),b=await chromium.launch({channel:'chrome',args:process.env.SOFTWARE_GL?['--use-angle=swiftshader','--enable-unsafe-swiftshader']:[]})
const errors=[]
async function newPage(width,height,device){
 const p=await b.newPage({viewport:{width,height},...device})
 p.on('pageerror',e=>errors.push(e.message))
 // A part that no longer stands as it was baked says so in the console: the light has to be baked again.
 p.on('console',m=>{if(m.type()==='warning'&&m.text().startsWith('Свет'))errors.push(m.text())})
 p.on('requestfailed',r=>{if(r.failure().errorText!=='net::ERR_ABORTED')errors.push(r.url().slice(0,80))})
 p.on('console',m=>{if(m.type()==='error'&&!m.location().url.endsWith('/favicon.ico'))errors.push(m.text().slice(0,300))})
 // Reads the pixels of a picture, drawn at w × h or at its own size.
 await p.addInitScript(()=>{window.pixels=async(url,w,h)=>{
  const image=new Image();image.src=url;await image.decode()
  const c=document.createElement('canvas'),width=c.width=w??image.width,height=c.height=h??image.height,g=c.getContext('2d',{willReadFrequently:true})
  g.drawImage(image,0,0,width,height)
  return Object.assign((x,y,w=1,h=1)=>g.getImageData(x,y,w,h).data,{width,height})
 }})
 return p
}
// Holds a key for so long in the time of the scene: a frame moves the visitor by at most .05 s, so on a busy computer the clock on the wall runs ahead.
async function hold(p,key,ms){
 await p.keyboard.down(key);await p.evaluate(ms=>new Promise(done=>{let last=performance.now(),sum=0;const step=now=>{sum+=Math.min(50,Math.max(0,now-last));last=now;sum<ms?requestAnimationFrame(step):done()};requestAnimationFrame(step)}),ms);await p.keyboard.up(key)
}
async function room(width=1280,height=860,device){
 const p=await newPage(width,height,device)
 // With ?check the other rooms wait for a click, see openAhead in scene.js: what comes by itself is checked in rooms().
 await p.goto(url+'bathroom/?check');await p.waitForFunction(()=>!!window.capture,null,{timeout:100000})
 return p
}
// The bottom menu: the list of rooms, then a view of the room one stands in.
async function enter(p,id){
 const press=q=>p.evaluate(()=>matchMedia('(hover:none)').matches).then(touch=>touch?p.locator(q).tap():p.locator(q).click())
 await press('#room-toggle');await press(`[data-room=${id}]`);await p.waitForFunction(id=>document.querySelector(`[data-room=${id}]`).getAttribute('aria-pressed')==='true'&&!document.querySelector('#room-toggle').hasAttribute('aria-busy'),id)
}
async function visit(p,name){
 const button=p.locator(`#hall-views [data-view="${name}"]`),id={'Коридор':'hall','Спальня':'bedroom','Гостиная':'living','Балкон':'balcony'}[name.split(' • ')[0]]
 if(!await button.isVisible())await enter(p,id??'hall')
 await button.click()
}
// Everything a check needs on the page of the room.
function tools(p){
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
 const toggle=p.getByRole('button',{name:'Выбрать МДФ'})
 const options=p.locator('#wood-options button')
 const openPicker=async()=>{await toggle.click();await p.locator('#wood-picker').waitFor()}
 const snapshot=()=>p.evaluate(()=>[0,1,2].map(window.captureWood))
 const card=p.locator('#inspect')
 const openView=name=>p.locator('#views').getByRole('button',{name,exact:true}).click()
 const twoFrames=()=>p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))))
 const pointOf=async(view,part)=>{
  await openView(view)
  const point=await p.evaluate(part=>{
   window.settle()
   const clear=(x,y)=>[[0,0],[4,0],[-4,0],[0,4],[0,-4]].every(([a,b])=>window.partAt(x+a,y+b)===part),near=[]
   for(let y=90;y<innerHeight-160;y+=10)for(let x=30;x<innerWidth-30;x+=10){if(clear(x,y))return [x,y];if(window.partAt(x,y)===part)near.push([x,y])}
   // Thin things like the door handle fall between the points of the grid.
   for(const [x,y] of near)for(let b=-6;b<=6;b++)if(clear(x,y+b))return [x,y+b]
  },part)
  assert.ok(point,`${view}: не виден предмет ${part}`)
  return point
 }
 const showPart=async(part,text)=>{
  await p.waitForFunction(part=>!document.querySelector('#inspect').hidden&&document.querySelector('#inspect').dataset.part===part,part)
  const content=await card.innerText()
  assert.ok(content.includes(objects[part].name)&&content.includes(text),content)
  // Right after the start a card changes its photo for the loaded copy.
  await p.waitForFunction(()=>window.photosReady&&window.hallReady)
  await card.locator('img').evaluateAll(images=>Promise.all(images.map(image=>image.decode())))
  await twoFrames()
  const box=await card.boundingBox()
  assert.ok(box.x>=0&&box.y>=0&&box.x+box.width<=1280&&box.y+box.height<=860)
 }
 const hidden=()=>card.waitFor({state:'hidden'})
 const planParts=()=>p.evaluate(()=>{
  const found=new Set()
  for(let x=10;x<innerWidth;x+=12)for(let y=10;y<innerHeight;y+=12)found.add(window.partAt(x,y))
  return [...found]
 })
 const state=()=>p.evaluate(()=>window.sceneState())
 const click=async(view,part)=>{
  await p.mouse.click(...await pointOf(view,part))
  await p.evaluate(()=>window.settle())
  return state()
 }
 return {setOption,toggle,options,openPicker,snapshot,card,openView,twoFrames,pointOf,showPart,hidden,planParts,state,click}
}
// The parts do not depend on each other and run at the same time.
async function galleryAndDecors(){
 const p=await newPage(1200,820)
 const {setOption,toggle,options,openPicker,snapshot,openView}=tools(p)
 await p.goto(url)
 await p.screenshot({path:'.preview/gallery.png'})
 for(const [slug,,,items]of rooms)for(const [key,title]of items){
  await p.evaluate(hash=>{location.hash=hash},slug+'/'+key)
  await p.waitForFunction(label=>document.querySelector('#caption').textContent===label,title)
  await p.locator('#hero').evaluate(el=>el.decode())
  assert.ok((await p.locator('#hero').evaluate(el=>el.currentSrc)).includes('/'+slug+'-'+key+'.'))
 }
 await p.setViewportSize({width:390,height:844})
 await p.locator('nav a').first().click();await p.locator('#next').click()
 await p.waitForFunction(()=>location.hash==='#bathroom/door'&&document.querySelector('#hero').currentSrc.includes('/bathroom-door.'))
 await p.locator('#hero').evaluate(el=>el.decode())
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
 await p.screenshot({path:'.preview/mobile.png'})
 // The page of the room shows its first picture before the scene is ready and stays light.
 const answers=[],weigh=r=>answers.push(r)
 p.on('response',weigh)
 await p.locator('.tour').click()
 assert.ok(await p.locator('#poster img').count()<=1)
 await p.waitForFunction(()=>!!window.capture,null,{timeout:100000})
 p.off('response',weigh);await p.waitForLoadState('load')
 const loaded=(await Promise.all(answers.map(async r=>{await r.finished();return (await r.request().sizes()).responseBodySize}))).reduce((sum,v)=>sum+v,0)
 console.log('Первая загрузка ванной',(loaded/1e6).toFixed(2),'МБ')
 assert.ok(loaded>5e5&&loaded<3e6,'Первая загрузка стала тяжелее: '+loaded)
 assert.equal(await p.locator('#poster').count(),0)
 const checkToolbar=async()=>{
  assert.equal(await p.locator('#wood-toggle span').first().textContent(),'MDF')
  assert.deepEqual(await p.locator('.scene-tools > button').evaluateAll(buttons=>buttons.filter(b=>b.offsetWidth).map(b=>(b.getAttribute('aria-label')||b.textContent).trim())),['Реализм','Выбрать МДФ','WC-бокс▾','Свет▾','Инженерка▾','↓ GLB'])
  const bounds=await p.locator('.scene-tools > button').evaluateAll(buttons=>buttons.filter(b=>b.offsetWidth).map(b=>{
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
 // Evening: every ceiling lamp is off, only the strips glow, and their colour is the same as by day. The light changes smoothly.
 const change=evening=>p.evaluate(async evening=>{const seen=new Set();for(let i=0;i<600&&!seen.has(evening);i++){seen.add(window.lightState().evening);await new Promise(requestAnimationFrame)}return [...seen]},evening)
 const lights=()=>p.evaluate(()=>window.lightState()),byDay=await lights()
 assert.ok(byDay.lamps===1&&byDay.glass>0&&byDay.evening===0,'Днём не горят потолочные светильники')
 // The record starts before the click: on a busy computer the click alone takes longer than the change.
 const recorded=change(1);await setOption('light','evening')
 const steps=await recorded;assert.ok(steps.length>4&&steps.at(-1)===1&&steps.every((v,i)=>!i||v>steps[i-1]),'Свет сменился рывком: '+steps)
 const byNight=await lights()
 assert.ok(byNight.lamps===0&&byNight.glass===0&&byNight.evening===1,'Вечером горят потолочные светильники')
 assert.equal(byNight.strip,byDay.strip,'Изменился цвет подсветки')
 await setOption('light','day');await change(0)
 assert.deepEqual(await lights(),byDay,'День не вернулся после вечера')
 await checkToolbar()
 await openView('Дверь')
 assert.ok(await p.locator('#cross button').evaluateAll(buttons=>buttons.every(b=>{
  const r=b.getBoundingClientRect()
  return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===b
 })))
 await p.screenshot({path:'.preview/mobile3d.png'})
 await openPicker()
 assert.equal(await options.count(),11)
 assert.equal(await options.first().getAttribute('aria-pressed'),'true')
 assert.match(await options.first().textContent(),/Тёмный дуб Каселла.*EGGER · H1369 ST40/)
 assert.match(await options.nth(1).textContent(),/Твой образец · WOODECO · PS3143BW/)
 // The list loads its pictures only when it opens: a busy computer needs a moment for them.
 await p.waitForFunction(()=>[...document.querySelectorAll('#wood-options img')].every(img=>img.complete&&img.naturalWidth))
 await p.locator('#wood-options img').evaluateAll(images=>Promise.all(images.map(img=>img.decode())))
 await p.screenshot({path:'.preview/mdf-mobile.png'})
 await p.keyboard.press('Escape')
 await p.locator('#wood-picker').waitFor({state:'hidden'})
 const original=await snapshot()
 // The decor dims with the room in the evening and is the very same again by day. How much is left of the daylight: in the frames of Cycles .29 on the door, .23 on the cabinet and .47 on the front under the basin.
 const brightness=images=>p.evaluate(list=>Promise.all(list.map(async src=>(await window.pixels(src,16,16))(0,0,16,16).reduce((sum,v,i)=>i%4===3?sum:sum+v,0)/768)),images)
 await setOption('light','evening')
 const [dayWood,eveningWood]=[await brightness(original),await brightness(await snapshot())]
 assert.ok(eveningWood.every((v,i)=>v>dayWood[i]*[.16,.16,.32][i]&&v<dayWood[i]*[.33,.33,.58][i]),`МДФ вечером: ${eveningWood} против ${dayWood}`)
 await setOption('light','day')
 assert.deepEqual(await snapshot(),original)
 const seen=[...original.map(data=>new Set([data]))]
 for(let i=1;i<11;i++){
  await openPicker()
  const option=options.nth(i)
  await option.click()
  await p.locator('#wood-picker').waitFor({state:'hidden'})
  await p.waitForFunction(i=>document.querySelectorAll('#wood-options button')[i].getAttribute('aria-pressed')==='true',i)
  const current=await snapshot()
  current.forEach((data,j)=>{
   assert.ok(!seen[j].has(data),`Декор ${i} не изменил поверхность ${j}`)
   seen[j].add(data)
  })
 }
 await p.setViewportSize({width:1280,height:860})
 await checkToolbar()
 await p.screenshot({path:'.preview/toolbar-desktop.png'})
}
async function clicks(){
 const p=await room()
 const {setOption,card,openView,pointOf,showPart,hidden,planParts,state,click}=tools(p)
 await p.waitForFunction(()=>window.hallReady)
 // The furniture of the bedroom is not here yet, bedroom() checks it.
 assert.deepEqual([...new Set(await p.evaluate(()=>window.partNames()))].filter(id=>!bedObjects[id]&&!livObjects[id]).sort(),Object.keys(objects).filter(id=>!bedObjects[id]&&!livObjects[id]).sort())
 // The cutaway plan shows both ends of the room as it turns, and the room is whole again afterwards.
 await openView('3D-план')
 const front=await planParts()
 for(const id of ['toilet','floor-tile','door'])assert.ok(front.includes(id),'3D-план: не видно '+id)
 assert.ok(!front.includes('mirror'))
 const {width:planWidth,height:planHeight}=p.viewportSize()
 await p.mouse.move(planWidth*.2,planHeight*.45);await p.mouse.down();await p.mouse.move(planWidth*.2+224,planHeight*.45);await p.mouse.up()
 const back=await planParts()
 for(const id of ['mirror','washer','door'])assert.ok(back.includes(id),'3D-план после поворота: не видно '+id)
 // The box moves between two walls; choosing a place from another view shows the result.
 await openView('Раковина')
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
 for(const [view,part,id=part] of [['Дверь','door'],['Дверь','wc-cabinet'],['Полка','vanity-shelf'],['Полка','washer'],['Полка','dryer'],['Унитаз','paper-holder']]){
  assert.ok((await click(view,part)).open.includes(id),'Не открылось: '+id)
  assert.ok(!(await click(view,part)).open.includes(id),'Не закрылось: '+id)
 }
 assert.ok((await click('Унитаз','toilet')).open.includes('toilet'))
 await p.evaluate(()=>window.advance(4.1))
 await p.waitForFunction(()=>!window.sceneState().open.includes('toilet')&&!window.sceneState().moving,null,{timeout:30000})
 // The lever goes down before the leaf moves, on both sides. A closing door leaves it alone.
 const lever=()=>p.evaluate(async()=>{
  const rest=window.leverTips(),low=[0,0];window.act('door')
  while(window.sceneState().moving){window.leverTips().forEach((y,i)=>{low[i]=Math.max(low[i],rest[i]-y)});await new Promise(requestAnimationFrame)}
  return {low,back:window.leverTips().map((y,i)=>Math.abs(y-rest[i]))}
 })
 const opening=await lever(),closing=await lever()
 assert.ok(opening.low.every(v=>v>.05)&&opening.back.every(v=>v<.001),'Ручка двери не нажимается вниз: '+JSON.stringify(opening))
 assert.ok(closing.low.every(v=>v<.002),'Ручка двери нажимается при закрывании: '+JSON.stringify(closing))
 // The middle lever turns the water on and off, the left one chooses the shower.
 const knob=async name=>{await p.evaluate(name=>{window.act('shower-mixer',name);window.settle()},name);return (await state()).water}
 assert.deepEqual(await knob('Переключатель'),[]);assert.deepEqual(await knob('Переключатель'),[])
 assert.deepEqual(await knob('Смеситель'),['overhead']);assert.deepEqual(await knob('Переключатель'),['hand'])
 assert.deepEqual(await knob('Смеситель'),[]);assert.deepEqual(await knob('Смеситель'),['hand'])
 assert.deepEqual(await knob('Переключатель'),['overhead']);assert.deepEqual(await knob('Смеситель'),[])
 const knobs=json.nodes.filter(node=>/^(Переключатель|Смеситель) • /.test(node.name)).map(node=>[node.name.split(' ')[0],placeOf(node)[0]]).filter(k=>Math.abs(k[1])>.1)
 assert.ok(Math.max(...knobs.filter(k=>k[0]==='Переключатель').map(k=>k[1]))<Math.min(...knobs.filter(k=>k[0]==='Смеситель').map(k=>k[1])),'Переключатель душа не слева от смесителя')
 assert.deepEqual((await click('Раковина','basin-faucet')).water,['basin'])
 assert.deepEqual((await click('Раковина','basin-faucet')).water,[])
 // Rings on the wet floor come from falling drops only: with the shower off the film is smooth, then the floor is dry.
 const film=await p.evaluate(async()=>{
  const canvas=document.querySelector('canvas');[...document.querySelectorAll('#views button')].find(b=>b.textContent==='Трап').click();window.settle()
  const frame=()=>new Promise(done=>requestAnimationFrame(()=>{
   const w=canvas.width*.2|0,h=canvas.height*.1|0,c=document.createElement('canvas');c.width=w;c.height=h
   const g=c.getContext('2d');g.drawImage(canvas,canvas.width*.4,canvas.height*.6,w,h,0,0,w,h);done(g.getImageData(0,0,w,h))
  }))
  // Share of pixels, in percent, where the water makes a sharp edge: rings do, a smooth film does not.
  const dry=await frame(),rough=({data,width})=>{let sharp=0,n=0;for(let i=4;i<data.length-4;i+=4)if((i/4)%width>1){sharp+=Math.abs((data[i]-dry.data[i])*2-(data[i-4]-dry.data[i-4])-(data[i+4]-dry.data[i+4]))>9;n++}return sharp/n*100}
  const result={};window.act('overhead-shower');window.advance(3);await frame();window.advance(.01);result.on=rough(await frame())
  window.act('overhead-shower');window.advance(.6);result.off=rough(await frame())
  window.advance(3);result.dry=rough(await frame());return result
 })
 console.log('Вода на полу душа',JSON.stringify(film))
 assert.ok(film.on>5&&film.off<1.5&&film.dry===0,'Душ выключен, а на воде круги от капель: '+JSON.stringify(film))
 // The mirror shows the wood as it is, only a little darker because of the glass: the middle of the same front, straight and in the mirror. In the dark evening one step of 8 bits is already 7 %.
 // The camera stands 5 cm before that front and looks straight into the mirror, so the views of the menu may move.
 const reflected=await p.evaluate(async()=>{
  const mean=async url=>{const read=await window.pixels(url)
   const d=read(0,0,read.width,read.height),sum=[0,0,0];for(let i=0;i<d.length;i+=4)for(let k=0;k<3;k++)sum[k]+=d[i+k];return sum.map(v=>Math.round(v/d.length*40)/10)}
  const result=[]
  for(const light of ['day','evening']){
   document.querySelector(`[data-light=${light}]`).click()
   result.push([await mean(window.captureWood(1)),await mean(window.shoot({from:[.228,1.995,-.55],to:[.228,1.995,1.44],half:.0182,width:264,height:338}))])
  }
  document.querySelector('[data-light=day]').click();return result
 })
 console.log('Дерево и его отражение, день и вечер',JSON.stringify(reflected))
 for(const [real,mirrored] of reflected)real.forEach((v,i)=>assert.ok(mirrored[i]>v*.82-1&&mirrored[i]<v*1.04+1,'Дерево в зеркале другого тона: '+JSON.stringify(reflected)))
 // The bidet spray needs the open bowl: there is no drain in the floor next to the WC.
 const spray=await click('Унитаз','hygienic-shower')
 assert.deepEqual(spray.water,['hygienic']);assert.ok(spray.open.includes('toilet'),'Крышка закрыта, а вода течёт')
 const dry=await click('Унитаз','hygienic-shower')
 assert.deepEqual(dry.water,[]);assert.ok(!dry.open.includes('toilet'))
 // In the evening the glaze must not show highlights of lights that do not exist.
 const glare=()=>p.evaluate(async()=>{
  document.querySelector('[data-light=evening]').click()
  ;[...document.querySelectorAll('#views button')].find(b=>b.textContent==='Унитаз').click()
  window.act('toilet');window.settle()
  const read=await window.pixels(window.capture('Унитаз',innerWidth,innerHeight),innerWidth,innerHeight)
  // Asking for the part under a point is slow: a coarse grid finds the toilet, a fine one reads it, brightest points first.
  // The first of them that is inside the toilet is the answer. Its outline is left out, the wall shines through there.
  const at=[];for(let y=10;y<innerHeight;y+=20)for(let x=10;x<innerWidth;x+=20)if(window.partAt(x,y)==='toilet')at.push([x,y])
  const [xs,ys]=[0,1].map(i=>at.map(q=>q[i])),fine=[]
  for(let y=Math.min(...ys)-16;y<Math.max(...ys)+20;y+=4)for(let x=Math.min(...xs)-16;x<Math.max(...xs)+20;x+=4){const [r,g,b]=read(x,y);fine.push([(r+g+b)/3,x,y])}
  const top=fine.sort((a,b)=>b[0]-a[0]).find(([,x,y])=>[[0,0],[5,0],[-5,0],[0,5],[0,-5]].every(([a,b])=>window.partAt(x+a,y+b)==='toilet'))
  window.act('toilet');window.settle();document.querySelector('[data-light=day]').click()
  return {max:top?.[0],points:at.length}
 })
 const shine=await glare();console.log('Блик в чаше вечером',JSON.stringify(shine))
 assert.ok(shine.points>25&&shine.max<80,'Вечером в чаше унитаза неестественный блик: '+JSON.stringify(shine))
 // The strip in the niche lights the shower side of the divider, but burns no white spot on it. In the frame of Cycles the wall next to such a niche has 171 at most.
 const sheets=await p.evaluate(async()=>{
  const shot=async(view,layers,evening)=>{
   document.querySelector(`[data-light=${evening?'evening':'day'}]`).click()
   return window.pixels(window.capture(view,1300,1100,layers),1300,1100)
  }
  const room=await shot('3D-план',[],true);let spot=0
  for(let x=500;x<570;x+=10)for(let y=290;y<430;y+=10){const d=room(x,y,9,9);let sum=0;for(let i=0;i<d.length;i+=4)sum+=(d[i]+d[i+1]+d[i+2])/3;spot=Math.max(spot,sum/81)}
  const sheet=[],boards=[]
  for(const evening of [false,true]){sheet.push([...(await shot('3D-план',['water'],evening))(4,4)].slice(0,3));boards.push((await shot('Щиток',['water'],evening))(450,350,400,400))}
  const day=await shot('3D-план',[],false) // leaves the page as it was: day, no drawing
  const plans=[day,room].map(read=>[...read(40,540)].slice(0,3))
  // Lines and texts change with the sheet, equipment keeps its colour.
  let same=0,equipment=0
  for(let i=0;i<boards[0].length;i+=4){const [a,b]=boards.map(d=>[d[i],d[i+1],d[i+2]]);if(Math.min(...a)>235||Math.max(...b)<30)continue;equipment++;if(a.every((v,k)=>Math.abs(v-b[k])<6))same++}
  return {plans,spot,sheet,equipment,same:same/equipment}
 })
 console.log('Вечер: стена душа и лист инженерки',JSON.stringify(sheets))
 // The plan stands on a light backdrop by day and on a dark one in the evening, from the very first frame.
 assert.ok(Math.min(...sheets.plans[0])>210&&Math.max(...sheets.plans[1])<60,'Фон 3D-плана: днём светлый, вечером тёмный: '+JSON.stringify(sheets.plans))
 assert.ok(sheets.spot>120,'Вечером не горит подсветка');assert.ok(sheets.spot<190,'Вечером светящееся пятно на стене душа')
 assert.ok(Math.min(...sheets.sheet[0])>235&&Math.max(...sheets.sheet[1])<30,'Лист инженерки: днём белый, вечером чёрный')
 assert.ok(sheets.equipment>5000&&sheets.same>.9,'Цвет щитка зависит от света')
 // The water has no sound.
 assert.ok(!/AudioContext/.test(await p.content()),'В сцене остался звук')
 // The menu holds the views the owner uses; the rest are gallery pictures.
 assert.deepEqual((await p.locator('#views button').allTextContents()).slice(0,3),['3D-план','Сверху','Умывальник'])
 for(const name of ['Текстура','Выступ','Разделение','Электрика'])assert.equal(await p.locator('#views').getByRole('button',{name,exact:true}).count(),0,'Лишний вид в меню: '+name)
 // Keys only click, the light changes only from the menu. Lamps do not react.
 const before=await state()
 const light=()=>p.locator('[data-light][aria-pressed=true]').allTextContents(),lightBefore=await light()
 for(const part of ['ceiling-light','led-strip'])await p.evaluate(id=>window.act(id),part)
 assert.deepEqual(await state(),before)
 assert.deepEqual((await click('Дверь','switches')).pressed.length,1)
 assert.deepEqual(await click('Дверь','switches'),before)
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
}
async function surfacesAndSystems(){
 const p=await room()
 const {openView,twoFrames,planParts,state}=tools(p)
 // No two visible surfaces share a plane, otherwise stripes flicker while the camera moves.
 for(const [view,...turns] of [['Щиток',[0,0],[.5,0],[-.5,0]],['Полотенцесушитель',[0,0],[0,.4],[-1.2,-.3]],['Полка',[0,0],[.5,0]],['Дверь',[0,0],[.4,0]],['Умывальник',[0,0],[0,.4]],['Сверху',[0,0]]]){
  await openView(view)
  await p.evaluate(()=>window.settle())
  for(const turn of turns){const share=await p.evaluate(turn=>window.flicker(...turn),turn);assert.ok(share<.0015,`Мерцание на ракурсе ${view} ${turn}: ${(share*100).toFixed(2)}% пикселей`)}
 }
 // «Инженерка» opens with every layer on the cutaway plan, a tick takes a layer away, the last one brings the finish back.
 // The list and the drawing go together: one click shows both, a click on the drawing keeps both, the next click on the button hides both.
 await openView('Умывальник')
 const everything=['frame','water','power','vent']
 const setLayers=async wanted=>{
  if(await p.locator('#systems-picker').isHidden())await p.locator('#systems-toggle').click()
  await p.locator('#systems-picker').waitFor()
  // Ticks first, then crosses: the last layer taken away closes the list.
  for(const on of [true,false])for(const id of everything){
   const button=p.locator(`[data-system=${id}]`)
   if(wanted.includes(id)===on&&(await button.getAttribute('aria-pressed')==='true')!==on)await button.click()
  }
  await p.locator('#systems-picker').waitFor({state:wanted.length?'visible':'hidden'})
  assert.deepEqual((await state()).systems.sort(),[...wanted].sort())
  await twoFrames()
 }
 const furniture=['toilet','washer','dryer','heated-rail','worktop','wall-tile','floor-tile','door','mirror','overhead-shower','hygienic-shower']
 const list=p.locator('#systems-picker'),button=p.locator('#systems-toggle')
 for(let i=0;i<2;i++){
  await button.click();assert.deepEqual((await state()).systems,everything);assert.ok(await list.isVisible())
  await p.mouse.click(60,300);assert.ok(await list.isVisible()&&(await state()).systems.length===4,'Клик по чертежу закрыл список')
  await button.click();assert.deepEqual((await state()).systems,[]);assert.ok(await list.isHidden(),'«Инженерка» выключена, а список открыт')
 }
 const pipes=['water-hot','water-cold','sewer','floor-heating']
 for(const [layers,has,lacks] of [[everything,['frame','cable','vent-duct',...pipes],[]],[['frame'],['frame'],['cable','vent-duct','installation',...pipes]],[['water'],[...pipes,'installation'],['cable','frame','vent-duct']],[['power'],['cable','socket-box'],['frame','vent-duct',...pipes]],[['vent'],['vent-duct','vent-fan'],['frame','cable',...pipes]]]){
  await setLayers(layers)
  assert.equal(await p.locator('#views .on').textContent(),'3D-план')
  const seen=await planParts()
  for(const id of has)assert.ok(seen.includes(id),`Инженерка ${layers}: не видно ${id}`)
  for(const id of [...lacks,...furniture])assert.ok(!seen.includes(id),`Инженерка ${layers}: лишнее ${id}`)
  assert.ok(await p.locator('#legend').isVisible()||layers[0]==='frame'&&layers.length===1)
  // Texts never lie on one another or under the controls.
  const labels=await p.evaluate(()=>window.callouts()),[top,bottom]=await p.evaluate(()=>[document.querySelector('header').offsetHeight,innerHeight-document.querySelector('footer').offsetHeight])
  if(layers[0]!=='frame'||layers.length>1)assert.ok(labels.length>=3,`Инженерка ${layers}: нет подписей`)
  const box=await list.boundingBox()
  labels.forEach(({title,rect:a},i)=>{
   assert.ok(a[2]<=box.x||a[0]>=box.x+box.width||a[3]<=box.y||a[1]>=box.y+box.height,'Подпись под списком: '+title)
   assert.ok(a[0]>=0&&a[2]<=1280&&a[1]>=top-1&&a[3]<=bottom+1,'Подпись за краем: '+title)
   for(const {title:other,rect:b} of labels.slice(i+1))assert.ok(a[2]<=b[0]||b[2]<=a[0]||a[3]<=b[1]||b[3]<=a[1],`Подписи одна на другой: ${title}, ${other}`)
  })
  await p.screenshot({path:`.preview/systems-${layers.length>1?'all':layers[0]}.png`})
 }
 // Owner: two stacks in the shaft, the WC goes straight back into the working one, everything else comes to it from the shower side.
 const [soil,waste,stack,vent]=await p.evaluate(()=>['Унитаз прямо в стояк','Канализация в стенах','Рабочий стояк','Фановый стояк'].map(window.pipeEnds))
 const meets=(end,pipe)=>Math.hypot(end[0]-pipe[0][0],end[2]-pipe[0][2])<.001
 assert.ok(meets(soil[1],stack)&&Math.abs(soil[0][0]-soil[1][0])<.001,'Унитаз не идёт прямо в рабочий стояк')
 assert.ok(meets(waste[1],stack)&&waste[1][1]<soil[1][1],'Слив с пола не приходит в рабочий стояк ниже унитаза')
 assert.ok(!meets(soil[1],vent)&&!meets(waste[1],vent),'Слив заведён в фановый стояк')
 // The kitchen duct goes over the middle of the shower into the shaft, the bathroom duct straight out through the shower wall.
 const [kitchen,own,out]=await p.evaluate(()=>['Вытяжка кухни','Вытяжка кухни в шахту','Вытяжка санузла к соседям'].map(window.pipeEnds))
 assert.ok(Math.abs(kitchen[1][2]+1)<.03&&Math.abs(own[1][2]+1)<.03&&own[1][0]>.05&&own[1][0]<stack[0][0]-.15,'Вытяжка кухни не посередине душа или не в своём канале')
 assert.ok(out[1][2]<-1.5&&out[1][0]<0&&out[1][0]>-.2,'Вытяжка санузла не уходит через правый угол стены душа')
 await setLayers([])
 assert.ok(!(await planParts()).includes('cable')&&(await planParts()).includes('toilet')&&await p.locator('#legend').isHidden())
}
async function popupsAndExport(){
 const p=await room()
 const {options,openPicker,snapshot,card,openView,pointOf,showPart,hidden}=tools(p)
 const original=await snapshot()
 await openPicker()
 await options.nth(2).click()
 await p.locator('#wood-picker').waitFor({state:'hidden'})
 await openView('Душ')
 await p.screenshot({path:'.preview/mdf-casella.png'})
 // Object with a reference; the popup opens without moving the mouse and closes on release.
 await p.mouse.move(...await pointOf('Раковина','basin-faucet'))
 assert.ok(await card.isHidden())
 await p.keyboard.down('Meta')
 await showPart('basin-faucet','DE-0322I-MG')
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
 await p.mouse.move(...await pointOf('Дверь','switches'))
 await p.keyboard.down('Control')
 await showPart('switches','Образцов и ссылок нет')
 assert.equal(await card.locator('img,a').count(),0)
 await p.keyboard.up('Control');await hidden()
 const handle=await pointOf('Дверь','door-handle')
 await p.mouse.move(...handle)
 await p.keyboard.down('Control')
 await showPart('door-handle','Запасной ключ лежит внутри ручки')
 await p.screenshot({path:'.preview/inspect-handle.png'})
 // Control+click neither opens the browser menu nor turns the camera.
 assert.ok(await p.locator('canvas').evaluate(can=>!can.dispatchEvent(new MouseEvent('contextmenu',{ctrlKey:true,cancelable:true}))))
 await p.mouse.down();await p.mouse.move(handle[0]+80,handle[1]);await p.mouse.up()
 assert.equal(await p.evaluate(point=>window.partAt(...point),handle),'door-handle')
 await p.evaluate(()=>window.dispatchEvent(new Event('blur')));await hidden()
 await p.keyboard.up('Control')
 // The popup follows the selected decor; EGGER H1386 is active here.
 await p.mouse.move(...await pointOf('Дверь','wc-cabinet'))
 await p.keyboard.down('Meta')
 await showPart('wc-cabinet','H1386 ST40')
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
 await openView('Душ')
 const download=p.waitForEvent('download',{timeout:100000})
 await p.locator('#save').click()
 const exported=fs.readFileSync(await(await download).path())
 const selectedMaterials=gltf(exported).materials.filter(m=>m.name==='EGGER H1386 ST40')
 assert.equal(selectedMaterials.length,3)
 for(const material of selectedMaterials)assert.ok(material.pbrMetallicRoughness.baseColorTexture)
 await openPicker()
 await p.screenshot({path:'.preview/mdf-desktop.png'})
 await options.first().click()
 await p.locator('#wood-picker').waitFor({state:'hidden'})
 assert.deepEqual(await snapshot(),original)
 await p.mouse.move(...await pointOf('Дверь','wc-cabinet'))
 await p.keyboard.down('Meta')
 await showPart('wc-cabinet','H1369 ST40')
 // The door is a hidden door with its own finish, not a board.
 await p.mouse.move(...await pointOf('Дверь','door'))
 await showPart('door','ProfilDoors Invisible')
 assert.ok(!/МДФ|WOODECO|EGGER/.test(await card.innerText()))
 await p.screenshot({path:'.preview/inspect-woodeco.png'})
 await p.keyboard.up('Meta');await hidden()
}
// Every photo of every card is on the page already: the server may be gone when the card opens.
async function photosInCards(){
 const p=await room()
 await p.waitForFunction(()=>window.photosReady)
 await p.route('**/*',route=>route.abort())
 const shown=await p.evaluate(async()=>{
  const result=[]
  for(const id of new Set(window.partNames()))for(const image of window.cardImages(id)){
   await image.decode().catch(()=>{})
   result.push([id,image.naturalWidth,image.src.slice(0,5)])
  }
  return result
 })
 const wanted=Object.keys(objects).filter(id=>!bedObjects[id]&&!livObjects[id]&&objects[id].refs.some(ref=>/\.(png|jpe?g|webp)$/.test(catalog.get(ref).path??'')))
 assert.ok(shown.length>30&&wanted.every(id=>shown.some(([other])=>other===id)),'Не у всех предметов есть фото: '+wanted.filter(id=>!shown.some(([other])=>other===id)))
 for(const [id,width,scheme] of shown)assert.ok(width>=100&&scheme==='blob:','Фото не показано: '+id)
}
// «Реализм» shows ready pictures: they come in on a click, follow the hand and the light, and leave the room exactly as it was.
async function realism(){
 const p=await room()
 const {setOption,openView,showPart,hidden}=tools(p)
 const button=p.locator('#realism-toggle'),state=()=>p.evaluate(()=>window.realism().state()),frame=()=>p.evaluate(()=>document.querySelector('canvas').toDataURL())
 const brightness=async()=>p.evaluate(async()=>(await window.pixels(document.querySelector('canvas').toDataURL(),64,64))(0,0,64,64).reduce((sum,v,i)=>i%4===3?sum:sum+v,0)/12288)
 // Everything has arrived, nothing moves or fades.
 const ready=async(light='day')=>{
  await p.waitForFunction(light=>{const s=window.realism()?.state();return s?.light===light&&s.level===1&&s.ready.length===s.points},light,{timeout:100000})
  await p.evaluate(()=>window.realism().settle());return frame()
 }
 await p.waitForFunction(()=>window.photosReady)
 const live=await frame(),answers=[];p.on('response',r=>answers.push(r.url()))
 await button.click();const picture=await ready()
 assert.ok(answers.some(url=>/centre-day-small/.test(url))&&!answers.some(url=>/evening/.test(url)),'Грузится не то: '+answers)
 assert.equal(await button.getAttribute('aria-pressed'),'true');assert.notEqual(picture,live)
 assert.deepEqual(await p.locator('.scene-tools > button:disabled').evaluateAll(buttons=>buttons.map(b=>b.id)),['wood-toggle','holder-toggle','systems-toggle','save'])
 const day=await brightness();assert.ok(day>70&&day<235,'Снимок пустой: '+day)
 await p.screenshot({path:'.preview/realism.png'})
 // The hand turns the camera, the wheel brings the picture closer, a click opens nothing.
 const from=await state()
 await p.mouse.move(640,400);await p.mouse.down();await p.mouse.move(800,400,{steps:5});await p.mouse.up();await p.mouse.wheel(0,-300)
 const turned=await ready(),to=await state()
 assert.notEqual(turned,picture);assert.ok(Math.abs(to.pose.yaw-from.pose.yaw)>.1&&to.pose.fov<from.pose.fov-5,'Камера не слушается: '+JSON.stringify([from,to]))
 await p.mouse.click(640,600);assert.deepEqual((await p.evaluate(()=>window.sceneState())).open.filter(id=>!id.startsWith('hall-hook-')),[])
 // Between the points the picture is put together from several and has no holes.
 await p.keyboard.down('w');await p.waitForTimeout(500);await p.keyboard.up('w')
 const walked=await ready(),there=await state()
 assert.notEqual(walked,turned);assert.ok(Math.hypot(there.pose.x-to.pose.x,there.pose.z-to.pose.z)>.05,'Шаг вперёд не сделан')
 await openView('Полка');await ready()
 const place=await p.evaluate(()=>{for(let y=200;y<700;y+=10)for(let x=100;x<1200;x+=10)if([[0,0],[8,0],[-8,0],[0,8],[0,-8]].every(([a,b])=>window.partAt(x+a,y+b)==='washer'))return [x,y]})
 await p.mouse.move(...place);await p.keyboard.down('Meta');await showPart('washer',catalog.get(objects.washer.refs[0]).article??'');await p.keyboard.up('Meta');await hidden()
 const byDay=await brightness();await setOption('light','evening');await ready('evening')
 const byNight=await brightness();assert.ok(byNight<byDay*.8&&byNight>2,`Вечер: ${byNight} против ${byDay}`)
 await p.screenshot({path:'.preview/realism-evening.png'})
 await setOption('light','day');await ready()
 // The views that need the live scene bring it back.
 await openView('3D-план')
 assert.equal((await state()).on,false);assert.equal(await p.locator('#views .on').textContent(),'3D-план')
 assert.equal(await p.locator('.scene-tools > button:disabled').count(),0)
 // The way back ends in the very same picture.
 await openView('Умывальник');await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))))
 assert.equal(await frame(),live,'Обычный режим изменился')
 await button.click();await ready();await button.click()
 await p.waitForFunction(()=>!window.realism().state().on,null,{timeout:30000});await p.mouse.move(640,20)
 assert.equal(await button.getAttribute('aria-pressed'),'false');assert.equal(await frame(),live,'Обычный режим после выхода другой')
}
// A real phone: a dense screen, touches and no Command key. A narrow window of a desktop browser behaves differently.
async function phone(){
 const p=await room(412,740,{deviceScaleFactor:3,isMobile:true,hasTouch:true}),screen=await p.context().newCDPSession(p)
 const fits=async(width,height)=>{
  await p.setViewportSize({width,height})
  await p.waitForFunction(([w,h])=>document.querySelector('canvas').clientWidth===w&&document.querySelector('canvas').clientHeight===h,[width,height],{timeout:5000}).catch(()=>{})
  const seen=await p.evaluate(()=>{
   const boxes=[...document.querySelectorAll('.scene-tools > button, footer nav')].filter(e=>e.offsetWidth).map(e=>e.getBoundingClientRect())
   return {page:[innerWidth,document.documentElement.scrollWidth,document.querySelector('canvas').clientWidth,document.querySelector('canvas').clientHeight],
    outside:boxes.filter(r=>r.left<0||r.top<0||r.right>innerWidth+.5||r.bottom>innerHeight+.5).length,
    rows:new Set([...document.querySelectorAll('.scene-tools > button')].filter(b=>b.offsetWidth).map(b=>b.getBoundingClientRect().top)).size}
  })
  assert.deepEqual(seen,{page:[width,width,width,height],outside:0,rows:1},`Телефон ${width} × ${height}: сайт не по экрану`)
 }
 // The browser bar shows and hides, the phone turns and turns back.
 for(const size of [[412,796],[892,340],[360,660],[412,740]])await fits(...size)
 const touch=(type,...points)=>screen.send('Input.dispatchTouchEvent',{type,touchPoints:points.map(([x,y],id)=>({x,y,id}))})
 const tap=async at=>{await touch('touchStart',at);await touch('touchEnd')}
 const hold=async at=>{await touch('touchStart',at);await p.locator('#inspect').waitFor();await touch('touchEnd')}
 const swipe=async(from,to)=>{await touch('touchStart',...from);for(let i=1;i<=8;i++)await touch('touchMove',...from.map(([x,y],n)=>[x+(to[n][0]-x)*i/8,y+(to[n][1]-y)*i/8]));await touch('touchEnd')}
 // The middle of what is seen of an object, and how much of the screen it takes.
 const find=id=>p.evaluate(id=>{const seen=[];for(let y=60;y<innerHeight-60;y+=6)for(let x=10;x<innerWidth-10;x+=6)if(window.partAt(x,y)===id)seen.push([x,y]);return {count:seen.length,at:seen[seen.length>>1]}},id)
 // Two of the folding hooks in the hallway stand open from the start.
 const opened=()=>p.evaluate(()=>window.sceneState().open.filter(id=>!id.startsWith('hall-hook-'))),card=p.locator('#inspect'),close=card.getByRole('button',{name:'Закрыть'})
 // A press goes to a point of the screen, so the eye must have stopped.
 await p.evaluate(()=>window.settle())
 const washer=await find('washer')
 await hold(washer.at)
 assert.equal(await card.getAttribute('data-part'),'washer')
 const box=await card.boundingBox()
 assert.ok(box.x>=0&&box.x+box.width<=412&&box.y>=0&&Math.abs(box.y+box.height-732)<1,'Карточка не внизу экрана: '+JSON.stringify(box))
 assert.deepEqual(await opened(),[],'Удержание открыло предмет')
 await close.tap();await card.waitFor({state:'hidden'})
 // A tap opens what opens and tells about the rest.
 await tap(washer.at);await p.waitForFunction(()=>window.sceneState().open.includes('washer'))
 await tap((await find('washer')).at);await p.waitForFunction(()=>!window.sceneState().open.includes('washer'))
 await tap((await find('wall-tile')).at);await card.waitFor()
 assert.equal(await card.getAttribute('data-part'),'wall-tile')
 await close.tap()
 // Two fingers bring the room closer and open nothing, the page itself does not grow.
 const before=(await find('mirror')).count
 await swipe([[176,370],[236,370]],[[146,370],[266,370]])
 assert.ok((await find('mirror')).count>before*2,'Щипок не приблизил')
 await swipe([[86,740-20],[126,740-20]],[[16,740-20],[196,740-20]])
 assert.equal(await p.evaluate(()=>visualViewport.scale),1,'Щипок увеличил страницу')
 assert.deepEqual(await opened(),[]);assert.ok(await card.isHidden())
 const still=await p.evaluate(()=>document.querySelector('canvas').toDataURL())
 await swipe([[320,370]],[[120,370]])
 await p.waitForFunction(still=>document.querySelector('canvas').toDataURL()!==still,still)
 await p.screenshot({path:'.preview/phone.png'})
}
// A mobile network loses requests. The room repeats them, and if that fails too it says so in Russian and offers to try again.
async function network(){
 const open=async lose=>{
  const p=await b.newPage({viewport:{width:1280,height:860}}),seen=new Map()
  p.on('pageerror',e=>{if(!/fetch/i.test(e.message))errors.push(e.message)})
  await p.route('**/_static/**',route=>{const file=route.request().url().split('?')[0],n=(seen.get(file)??0)+1;seen.set(file,n);return lose(file,n)?route.abort('internetdisconnected'):route.continue()})
  await p.goto(url+'bathroom/',{waitUntil:'commit'})
  return p
 }
 const started=p=>p.waitForFunction(()=>performance.getEntriesByName('scene').length,null,{timeout:100000})
 // Two losses in a row of every file of data and one of every script.
 const patchy=await open((file,n)=>n<=(file.endsWith('.js')?1:2));await started(patchy);await patchy.close()
 let lost=true
 const p=await open(file=>lost&&file.includes('light-room')),message=p.locator('#load.failed')
 await message.waitFor({timeout:100000})
 assert.match(await message.innerText(),/Не удалось загрузить[\s\S]*Повторить/);assert.doesNotMatch(await message.innerText(),/[A-Za-z]{4}/)
 lost=false;await message.getByRole('button',{name:'Повторить'}).click();await started(p)
 // Tablets and big monitors: the page is as wide as the screen and every option is on it, in one row.
 for(const [width,height] of [[820,1180],[1180,820],[2520,1080],[2560,1440],[3840,2160]]){
  await p.setViewportSize({width,height})
  const seen=await p.evaluate(()=>{const boxes=[...document.querySelectorAll('.scene-tools > button')].filter(b=>b.offsetWidth).map(b=>b.getBoundingClientRect())
   return {page:document.documentElement.scrollWidth,outside:boxes.filter(r=>r.left<0||r.right>innerWidth+.5).length,rows:new Set(boxes.map(r=>r.top)).size}})
  assert.deepEqual(seen,{page:width,outside:0,rows:1},`Экран ${width} × ${height}`)
 }
 await p.close()
}
// Out of the bathroom through its door, to the balcony door and back. Walls and closed doors stop the visitor.
async function hallway(){
 for(const [id,o] of Object.entries(hallObjects))assert.ok(o.refs?.length||o.note,'Пустая карточка в коридоре: '+id)
 const p=await room();await p.waitForFunction(()=>window.hallReady)
 const flat=()=>p.evaluate(`(${overlaps})(window.hallwayRoot())`)
 assert.deepEqual(await flat(),[],'В коридоре грани лежат в одной плоскости и рябят')
 // Doors open: the same for everything they show.
 const doors=['hall-entry-door','hall-panel','hall-wardrobe','hall-wine','hall-bedroom-wardrobe','hall-bedroom-door','hall-balcony-door']
 for(const id of doors)await p.evaluate(id=>window.act(id),id)
 await p.evaluate(()=>window.settle());assert.deepEqual(await flat(),[],'При открытых дверях грани лежат в одной плоскости и рябят')
 for(const id of doors)await p.evaluate(id=>window.act(id),id)
 await p.evaluate(()=>window.settle())
 const at=()=>p.evaluate(()=>window.stand()),menu=p.locator('#hall-views')
 const walk=async(key,ms)=>{await hold(p,key,ms);await p.evaluate(()=>window.settle())}
 const look=(x,y,z,tx,ty,tz)=>p.evaluate(v=>window.stand(...v),[x,y,z,tx,ty,tz])
 const act=id=>p.evaluate(id=>{window.act(id);window.settle()},id)
 await look(.3,1.5,.45,2.4,1.5,.45);await walk('w',2500)
 assert.ok((await at())[0]<=.8,'Прошли сквозь закрытую дверь: '+await at())
 assert.ok(await menu.isHidden())
 await act('door');await walk('w',2500)
 const out=await at();assert.ok(out[0]>1.2&&out[0]<2.42,'Не вышли в коридор: '+out);assert.ok(await menu.isVisible())
 assert.ok(await p.locator('#views').isHidden())
 await look(1.75,1.5,1.0,1.75,1.5,2.9);await walk('w',2500)
 const wall=await at();assert.ok(wall[2]>1.8&&wall[2]<2.9,'Стена спальни не остановила: '+wall)
 await look(-.35,1.5,2.4,-.35,1.5,4);await walk('w',2500)
 assert.ok((await at())[2]<2.8,'Прошли сквозь закрытую дверь спальни: '+await at())
 await act('hall-bedroom-door');await walk('w',2500);assert.ok((await at())[2]>3.3,'Не вошли в спальню: '+await at());await act('hall-bedroom-door')
 await look(1.4,1.5,2.4,-3,1.5,2.4);await walk('w',3500)
 const balcony=await at();assert.ok(balcony[0]<-1.1,'Не дошли до балконной двери: '+balcony)
 // The menu holds the views of the room one stands in, so come back from the balcony first.
 await look(1.75,1.5,1.0,1.75,1.5,-.6);await p.evaluate(()=>window.settle())
 for(const name of ['Входная дверь','Щиток','Коридор','Спальня и балкон']){
  await menu.getByRole('button',{name,exact:true}).click();await p.evaluate(()=>window.settle())
  assert.equal(await menu.locator('.on').textContent(),name)
 }
 for(const id of ['hall-entry-door','hall-panel','hall-wardrobe','hall-wine','hall-bedroom-wardrobe','hall-bedroom-door','hall-balcony-door']){
  await act(id);assert.ok((await p.evaluate(()=>window.sceneState().open)).includes(id),'Не открылось: '+id);await act(id)
 }
 // The coat lift: a click on its rail brings it forward and down with the coats; a click on the wardrobe raises it, then the doors close.
 const rail=()=>p.evaluate(()=>{let y=9,z=9;const root=window.hallwayRoot();root.updateMatrixWorld(true);root.traverse(o=>{if(o.name!=='Штанга лифта')return;o.geometry.computeBoundingBox();const q=o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld);if(q.max.x-q.min.x>.3){y=Math.min(y,(q.min.y+q.max.y)/2);z=Math.min(z,(q.min.z+q.max.z)/2)}});return {y,z,open:window.sceneState().open.filter(id=>id.startsWith('hall-bedroom-'))}})
 const pull=()=>p.evaluate(()=>{window.act('hall-bedroom-wardrobe','Штанга лифта');window.settle()})
 await act('hall-bedroom-wardrobe');const up=await rail();assert.ok(up.y>2.2&&up.z>3.15,'Штанга лифта не на месте: '+JSON.stringify(up))
 await pull();const low=await rail();assert.ok(low.y<1.55&&low.z<2.5&&low.open.includes('hall-bedroom-lift'),'Лифт не опустил штангу: '+JSON.stringify(low))
 await pull();assert.ok((await rail()).y>2.2,'Лифт не поднял штангу')
 await pull();await act('hall-bedroom-wardrobe');const shut=await rail();assert.ok(shut.y>2.2&&!shut.open.length,'Шкаф не закрылся после лифта: '+JSON.stringify(shut))
 // «Инженерка»: the list of 19 lines, 15 devices and 3 power supplies, the frame on the board, the card of a breaker.
 // Each folding hook opens and folds by itself, two are open from the start.
 const hooks=()=>p.evaluate(()=>window.sceneState().open.filter(id=>id.startsWith('hall-hook-')).sort())
 const press=n=>p.evaluate(n=>{window.act('hall-hooks','Крючок '+n);window.settle()},n)
 assert.deepEqual(await hooks(),[],'Крючки выступают из стены');await press(2);assert.deepEqual(await hooks(),['hall-hook-2'])
 await press(1);await press(2);assert.deepEqual(await hooks(),['hall-hook-1']);await press(1)
 const open=()=>p.evaluate(()=>window.sceneState().open.includes('hall-panel')),list=p.locator('#hall-systems')
 // The browser reports the change of a list a moment later.
 const systemsClick=async()=>{await p.locator('#hall-systems-toggle').click();await p.waitForTimeout(150);await p.evaluate(()=>window.settle())}
 await systemsClick()
 assert.ok(await open()&&await list.isVisible());assert.equal(await list.locator('button').count(),37)
 const shot=()=>p.locator('canvas').first().screenshot(),plain=await shot()
 await list.locator('[data-device=QF14]').click();await p.waitForTimeout(200);assert.notDeepEqual(await shot(),plain,'Линия не выделена на щитке')
 const [x,y]=await p.evaluate(()=>{window.settle();return window.deviceAt('QF14')})
 await p.mouse.click(x,y);const card=p.locator('#inspect');await card.waitFor()
 for(const text of ['QF14','Линия 13: Посудомойка','MC116A'])assert.ok((await card.innerText()).includes(text),'В карточке автомата нет: '+text)
 assert.match(await card.locator('a').getAttribute('href'),/^https:\/\/hager\.com/);assert.ok(await card.locator('img').count())
 // A power supply: the eye goes to the wine section, its door opens, the cover comes off. The next line leads back.
 const glass=()=>p.evaluate(()=>{window.settle();return window.sceneState().open.filter(id=>id.startsWith('hall-wine')).sort()})
 await list.locator('[data-device=PS2]').click();assert.deepEqual(await glass(),['hall-wine','hall-wine-power'],'Блоки питания не открылись')
 await p.screenshot({path:'.preview/supplies.png'})
 await list.locator('[data-device=QF5]').click();assert.deepEqual(await glass(),[],'Винная секция не закрылась')
 await systemsClick();assert.ok(!await open()&&await list.isHidden()&&await card.isHidden(),'«Инженерка» коридора не закрылась')
 // The next frame puts the closed glass in its place.
 await p.waitForTimeout(200);await p.mouse.click(x,y);await p.evaluate(()=>window.settle());assert.ok(await open(),'Дверца щитка не открылась нажатием');await act('hall-panel')
 await enter(p,'bath');await p.evaluate(()=>window.settle())
 assert.ok(await menu.isHidden()&&await p.locator('#views').isVisible(),'Не вернулись в ванную')
 await p.close()
 const small=await room(412,740,{deviceScaleFactor:2,isMobile:true,hasTouch:true});await small.waitForFunction(()=>window.hallReady)
 await enter(small,'hall');await small.waitForTimeout(300)
 const seen=await small.evaluate(()=>{const boxes=[...document.querySelectorAll('.scene-tools > button, footer nav, #room-toggle')].filter(e=>e.offsetWidth).map(e=>e.getBoundingClientRect())
  return {page:document.documentElement.scrollWidth,outside:boxes.filter(r=>r.left<0||r.right>innerWidth+.5||r.bottom>innerHeight+.5).length}})
 assert.deepEqual(seen,{page:412,outside:0},'Коридор на телефоне не по экрану')
 await small.screenshot({path:'.preview/phone-hallway.png'});await small.close()
}
// The bedroom comes with the hallway, its furniture only on the way there. Finishes change in the cards of the things.
async function bedroom(){
 for(const [id,o] of Object.entries(bedObjects))assert.ok(o.refs?.length||o.note,'Пустая карточка в спальне: '+id)
 const p=await room();await p.waitForFunction(()=>window.hallReady&&window.photosReady)
 const loaded=()=>p.evaluate(()=>performance.getEntriesByType('resource').map(e=>e.name.split('/').pop()).filter(f=>/^(bedroom|card)-/.test(f)))
 assert.deepEqual(await loaded(),[],'Спальня грузится вместе с ванной')
 await p.evaluate(()=>{window.before=new Set();window.hallwayRoot().traverse(o=>window.before.add(o))})
 await enter(p,'hall');await p.waitForFunction(()=>window.bedroomReady);await p.evaluate(()=>window.settle())
 // The furniture of the bedroom stays in the bedroom: once a profile of its door closed the way to the living room.
 assert.deepEqual(await p.evaluate(()=>{const out=[];window.hallwayRoot().updateMatrixWorld(true);window.hallwayRoot().traverse(o=>{if(!o.isMesh||window.before.has(o))return;const g=o.geometry;g.computeBoundingBox();const z=g.boundingBox.clone().applyMatrix4(o.matrixWorld).min.z;if(z<2.88)out.push(o.name+' '+z.toFixed(2))});return out}),[],'Детали спальни стоят в коридоре')
 await p.evaluate(()=>window.stand(.8,1.5,2.4,-5,1.5,2.4));await p.keyboard.down('w');await p.waitForFunction(()=>window.stand()[0]<-1.5,null,{timeout:20000}).catch(()=>{});await p.keyboard.up('w');await p.evaluate(()=>window.settle())
 {const [x]=await p.evaluate(()=>window.stand());assert.ok(x<-1.4,'Из коридора не пройти в гостиную: '+x)}
 assert.deepEqual([...new Set(await p.evaluate(()=>window.partNames()))].filter(id=>bedObjects[id]).sort(),Object.keys(bedObjects).filter(id=>!/^bed-(panel|head|niche)-/.test(id)).sort())
 const names=['bed','clothes','laptop','stool','head-panels','sun-normal.','sun-light','sun-height','linen','wardrobe-soft'].map(n=>'bedroom-'+n);assert.ok((await loaded()).every(f=>names.some(n=>f.startsWith(n))),'Лишние файлы спальни: '+await loaded())
 const all=files.filter(f=>path.basename(f).startsWith('bedroom-')).reduce((sum,f)=>sum+fs.statSync(site+'/'+f).size,0);assert.ok(all<8e6,'Спальня тяжелее 8 МБ: '+all)
 const flat=()=>p.evaluate(`(${overlaps})(window.hallwayRoot())`),menu=p.locator('#hall-views')
 for(const [panel,portal,head,niche] of [['laurent','dark','channels','stone'],['sun','light','panels','walnut']]){
  await p.evaluate(async([a,b,c,d])=>{await window.choose('bed-panel',a);window.choose('bed-portal',b);await window.choose('bed-head',c);window.choose('bed-niche',d);window.settle()},[panel,portal,head,niche])
  assert.deepEqual(await flat(),[],'В спальне грани лежат в одной плоскости и рябят: '+panel)
 }
 const doors=['bed-wardrobe','bed-cabinet-1','bed-cabinet-2','bed-balcony-door','hall-bedroom-door']
 for(const id of doors)await p.evaluate(id=>window.act(id),id)
 await p.evaluate(()=>window.settle());for(const id of doors)assert.ok((await p.evaluate(()=>window.sceneState().open)).includes(id),'Не открылось: '+id)
 assert.deepEqual(await flat(),[],'При открытых шкафах спальни грани рябят')
 for(const id of doors)await p.evaluate(id=>window.act(id),id)
 await p.keyboard.press('Escape')
 for(const [button,name] of [['Кровать','Спальня • Кровать'],['Шкаф','Спальня • Шкаф'],['Окно','Спальня • Окно']]){
  await visit(p,name);await p.evaluate(()=>window.settle());assert.equal(await menu.locator('.on').textContent(),button)
  assert.match(await p.locator('header').innerText(),/СПАЛЬНЯ/i)
 }
 // Clothes hang between the back of the wardrobe and its glass.
 const wear=await p.evaluate(()=>{const seen=[];window.hallwayRoot().traverse(o=>{if(o.name!=='Одежда')return;const {position:a}=o.geometry.attributes,e=o.matrixWorld.elements;let low=9,high=0;for(let i=0;i<a.count;i++){const z=e[2]*a.getX(i)+e[6]*a.getY(i)+e[10]*a.getZ(i)+e[14];low=Math.min(low,z);high=Math.max(high,z)}seen.push([low,high])});return seen})
 assert.ok(wear.length===10&&wear.every(([a,b])=>a>2.942&&b<3.545),'Одежда проходит сквозь шкаф: '+wear)
 // Five centimetres of air between the hems and what lies on the shelf below.
 const air=await p.evaluate(()=>{const hems=[],piles=[];window.hallwayRoot().traverse(o=>{if(!/^(Одежда|Стопка)$/.test(o.name))return;o.geometry.computeBoundingBox();const q=o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld);if(q.max.z>3.6||q.min.x<.23||q.max.x>1.31)return;if(o.name==='Одежда')hems.push(q.min.y);else if(q.min.y>1.05&&q.max.y<1.6)piles.push(q.max.y)});return piles.length?Math.min(...hems)-Math.max(...piles):0})
 assert.ok(air>=.05,'Одежда касается стопок: '+air)
 // One finish at a time, every other one leaves the room.
 const parts=()=>p.evaluate(()=>{const seen=[];window.hallwayRoot().traverseVisible(o=>{if(['Dekton Laurent','Рельеф «Солнце»'].includes(o.name))seen.push(o.name)});return seen})
 const card=p.locator('#inspect')
 await p.evaluate(()=>window.stand(.2,1.5,5.1,2.4,1.6,5.1));await p.evaluate(()=>window.settle())
 const pin=async()=>{const {width,height}=p.viewportSize();await p.mouse.click(width/2,height/2);await card.waitFor()};await pin()
 assert.equal(await card.locator('.choices button').count(),2)
 for(const [key,name] of [['sun','Рельеф «Солнце»'],['laurent','Dekton Laurent']]){
  await card.locator(`[data-choice=${key}]`).click();await p.waitForFunction(k=>document.querySelector(`[data-choice=${k}]`)?.getAttribute('aria-pressed')==='true',key)
  assert.deepEqual(await parts(),[name])
 }
 assert.match(await card.locator('a').first().getAttribute('href'),/^https:\/\/www\.cosentino\.com/)
 // Walls, the bed and the wardrobe stop the visitor.
 const walk=async(from,to)=>{await p.evaluate(v=>window.stand(...v),[...from,...to]);await hold(p,'w',2000);await p.evaluate(()=>window.settle());return p.evaluate(()=>window.stand())}
 // From every view of the bottom menu all four arrows on the screen lead somewhere.
 for(const name of ['Спальня • Кровать','Спальня • Шкаф','Спальня • Окно'])for(const k of 'wsad'){
  await visit(p,name);await p.evaluate(()=>window.settle())
  const from=await p.evaluate(()=>window.stand());await p.locator(`[data-k=${k}]`).hover();await p.mouse.down();await p.waitForTimeout(400);await p.mouse.up()
  const to=await p.evaluate(()=>window.stand());assert.ok(Math.hypot(to[0]-from[0],to[2]-from[2])>.08,`${name}: стрелка ${k} не ведёт никуда`)
 }
 // The whole flat as a model: from both rooms, turned, clicked, and back to walking.
 const seen=()=>p.evaluate(()=>{let n=0;window.hallwayRoot().traverseVisible(()=>n++);return n}),picture=()=>p.locator('canvas').first().screenshot()
 for(const from of ['Коридор • Коридор','Спальня • Кровать']){
  const go=name=>visit(p,name);await go(from);await p.evaluate(()=>window.settle());const before=await seen(),opened=await p.evaluate(()=>window.sceneState().open)
  for(const name of ['Квартира • 3D-план','Квартира • Сверху']){
   await go(name);await p.evaluate(()=>window.settle());assert.equal(await menu.locator('.on').getAttribute('data-view'),name)
   assert.match(await p.locator('header').innerText(),/КВАРТИРА/i);assert.equal(await p.locator('#cross').isVisible(),false,'Стрелки ходьбы на плане')
   // The double wardrobe shows both halves with their things, whichever room one comes from.
   if(name.endsWith('3D-план')){const ids=await p.evaluate(()=>{const s=new Set();for(let y=60;y<innerHeight-60;y+=4)for(let x=10;x<innerWidth-10;x+=4)s.add(window.partAt(x,y));return [...s]});for(const id of ['bed-wardrobe','hall-bedroom-wardrobe'])assert.ok(ids.includes(id),`${name} из «${from}»: не видно ${id}`)
    const things=await p.evaluate(()=>{const s=new Set();window.hallwayRoot().traverseVisible(o=>s.add(o.name));return [...s]});for(const thing of ['Одежда','Одежда коридора'])assert.ok(things.includes(thing),`${name} из «${from}»: в шкафу нет вещей: ${thing}`);assert.ok(!things.includes('Дымчатое стекло'),'На плане вещи закрыты тёмным стеклом')}
   const {width,height}=p.viewportSize(),first=await picture();await p.mouse.move(width/2,height/2);await p.mouse.down();await p.mouse.move(width/2+90,height/2+30,{steps:4});await p.mouse.up();await p.waitForTimeout(150)
   assert.ok(!first.equals(await picture()),name+': перетаскивание не меняет кадр');await go(name);await p.evaluate(()=>window.settle())
   // A click on the wardrobe that is seen from here opens it, the next one closes it.
   const id=name.endsWith('Сверху')?'hall-bedroom-door':'hall-wardrobe',spot=()=>p.evaluate(id=>{for(let y=60;y<innerHeight-60;y+=3)for(let x=10;x<innerWidth-10;x+=3)if(window.partAt(x,y)===id)return [x,y]},id)
   const at=await spot();assert.ok(at,`${name}: не видно ${id}`);await p.mouse.click(...at);await p.evaluate(()=>window.settle())
   assert.ok((await p.evaluate(()=>window.sceneState().open)).some(o=>o.startsWith(id)),`${name}: нажатие не открыло ${id}`)
   await p.evaluate(id=>{if(window.sceneState().open.includes(id))window.act(id);window.settle()},id)
  }
  await go(from);await p.evaluate(()=>window.settle());assert.equal(await seen(),before,'После плана в комнате пропали или остались лишние предметы');assert.deepEqual(await p.evaluate(()=>window.sceneState().open),opened,'План оставил створки открытыми')
  assert.equal(await p.locator('#cross').isVisible(),true)
  const start=await p.evaluate(()=>window.stand());await p.keyboard.down('w');await p.waitForTimeout(500);await p.keyboard.up('w');const end=await p.evaluate(()=>window.stand());assert.ok(Math.hypot(end[0]-start[0],end[2]-start[2])>.08,'После плана не пойти из '+from)
 }
 // A place too close to a wall never holds anybody.
 let at=await walk([-.90,1.5,7.05],[2,1.5,4.5]);assert.ok(at[0]>-.6,'Застряли у стены: '+at)
 at=await walk([-.3,1.5,5.2],[-.3,1.5,9]);assert.ok(at[2]>6.4&&at[2]<7.1,'Не дошли до окна: '+at)
 at=await walk([-.3,1.5,5],[3,1.5,5]);assert.ok(at[0]<.3,'Прошли сквозь кровать: '+at)
 // The balcony runs along the whole bedroom, its railing holds.
 at=await walk([-1.9,1.5,5.4],[-1.9,1.5,9]);assert.ok(at[2]>7&&at[2]<7.6,'Балкон не идёт вдоль всей спальни: '+at)
 at=await walk([-1.9,1.5,6],[-5,1.5,6]);assert.ok(at[0]>-2.6,'Прошли сквозь перила: '+at)
 at=await walk([1,1.5,3.9],[1,1.5,0]);assert.ok(at[2]>3.65,'Прошли сквозь шкаф: '+at)
 await p.close()
 const small=await room(412,740,{deviceScaleFactor:2,isMobile:true,hasTouch:true});await small.waitForFunction(()=>window.hallReady)
 await enter(small,'hall');await small.waitForFunction(()=>window.bedroomReady);await visit(small,'Спальня • Кровать');await small.waitForTimeout(300)
 assert.equal(await small.evaluate(()=>document.documentElement.scrollWidth),412);await small.screenshot({path:'.preview/phone-bedroom.png'});await small.close()
}
// The kitchen and living room: loads on the way there, everything opens, the table unfolds, the corner has two states, both plans show it.
async function living(){
 const words=o=>o.name.length>2&&(o.refs?.length||o.note)
 for(const [id,o] of Object.entries(livObjects)){assert.ok(words(o),'Пустая карточка в гостиной: '+id);for(const ref of o.refs)assert.ok(catalog.has(ref),`Нет записи ${ref} для ${id}`)}
 // Things without a chosen model say so and give their size.
 for(const id of ['kit-hood','kit-sink','liv-track','liv-stone'])assert.match(livObjects[id].note,/\d.*[Мм]одель[^.]*не выбрана|[Мм]одель[^.]*не выбрана.*\d/s,'Карточка не говорит о модели или размере: '+id)
 const p=await room();await p.waitForFunction(()=>window.hallReady)
 const loaded=()=>p.evaluate(()=>performance.getEntriesByType('resource').map(e=>e.name.split('/').pop()).filter(f=>/^living-/.test(f)))
 assert.deepEqual(await loaded(),[],'Гостиная грузится вместе с ванной')
 await enter(p,'hall');await p.waitForFunction(()=>window.livingReady&&window.bedroomReady);await p.evaluate(()=>window.settle());assert.equal((await loaded()).length,10)
 const menu=p.locator('#hall-views'),settle=()=>p.evaluate(()=>window.settle()),act=id=>p.evaluate(id=>{window.act(id);window.settle()},id),opened=()=>p.evaluate(()=>window.sceneState().open),stand=v=>p.evaluate(v=>window.stand(...v),v),flat=()=>p.evaluate(`(${overlaps})(window.hallwayRoot())`)
 const go=async name=>{await visit(p,name);await settle()},names=()=>p.evaluate(()=>[...new Set(window.partNames())].filter(id=>/^(kit|liv)-/.test(id)))
 // One row of views on a laptop.
 assert.ok(await menu.evaluate(e=>e.offsetHeight<60&&e.scrollWidth<=e.clientWidth+1),'Меню видов не в один ряд')
 // Middle screens: the bar never leaves the page nor covers its neighbour, the button of the view is whole.
 const wide=p.viewportSize();for(const width of [768,1024,1180,1280]){
  await p.setViewportSize({width,height:800});await p.waitForTimeout(150)
  for(const view of ['Квартира • 3D-план','Гостиная • ТВ-стена','Коридор • Спальня и балкон']){await go(view);await p.waitForTimeout(60)
   const s=await p.evaluate(()=>{const r=q=>document.querySelector(q).getBoundingClientRect(),bar=r('#hall-views'),on=r('#hall-views .on'),back=r('#room-toggle');return {page:document.documentElement.scrollWidth<=innerWidth,bar:bar.left>=back.right&&back.left>=0&&bar.right<=innerWidth&&bar.height<60,on:on.left>=bar.left-.5&&on.right<=bar.right+.5}})
   assert.deepEqual(s,{page:true,bar:true,on:true},`Меню видов при ширине ${width}: ${view}`)}
 }
 await p.setViewportSize(wide);await go('Гостиная • Гостиная')
 // Every thing has a card and every card its photos.
 const found=await names(),pick=async(id,name)=>{await p.locator('#corner-toggle').click();await p.locator(`[data-corner=${id}]`).click();await p.keyboard.press('Escape');await settle();assert.equal(await p.locator(`[data-corner=${id}]`).getAttribute('aria-pressed'),'true');assert.deepEqual(await p.evaluate(()=>{const s=[];window.hallwayRoot().traverseVisible(o=>{if(o.name==='Рабочий стол'&&!o.isMesh)s.push(o.name)});return s}),name?[name]:[])}
 assert.deepEqual(found.sort(),Object.keys(livObjects).sort())
 const photos=await p.evaluate(async ids=>{const out=[];for(const id of ids)for(const image of window.cardImages(id)){await image.decode().catch(()=>{});if(!image.naturalWidth)out.push(id)}return out},found);assert.deepEqual(photos,[],'Нет фото в карточке')
 assert.deepEqual(await flat(),[],'В гостиной грани лежат в одной плоскости и рябят')
 for(const [button,view] of [['Гостиная','Гостиная • Гостиная'],['Кухня','Гостиная • Кухня'],['ТВ-стена','Гостиная • ТВ-стена']]){await go(view);assert.equal(await menu.locator('.on').textContent(),button);assert.match(await p.locator('header').innerText(),/ГОСТИНАЯ/i)}
 await p.screenshot({path:'.preview/living.png'})
 // Both states of the corner.
 await pick('desk','Рабочий стол');assert.deepEqual(await flat(),[],'С рабочим столом грани рябят');await pick('empty')
 // The same decor on the kitchen and the desk, one button changes both.
 const boards=()=>p.evaluate(()=>{const s=new Set();window.hallwayRoot().traverse(o=>{if(o.isMesh&&/^(Верхний шкаф|Антресоль|Холодильник • фасад|Столешница рабочего стола)/.test(o.name)&&o.material.vertexColors)s.add(o.material.map.uuid)});return [...s]}),before=await boards();assert.equal(before.length,1)
 await p.locator('#wood-toggle').click();await p.locator('#picker button[aria-pressed=false], #wood-picker button[aria-pressed=false]').first().click();await p.waitForFunction(old=>{let now;window.hallwayRoot().traverse(o=>{if(o.name==='Холодильник • фасад')now=o.material.map.uuid});return now!==old},before[0]);await p.keyboard.press('Escape')
 // All that opens stands open together and nothing shares a plane; the drawer under the sink answers the foot sensor too.
 // Behind the front under the hob two drawers go by themselves; of the two shelves over the oven only one is out at a time.
 const doors=(await names()).filter(id=>/^kit-(drawer|dishwasher|bin|oven|niche|coffee|ninja|robot|column|fridge|freezer|upper-|top-)/.test(id)).sort((a,b)=>/cutlery|plates|coffee|ninja/.test(a)-/cutlery|plates|coffee|ninja/.test(b));assert.equal(doors.length,22)
 for(const id of doors){await act(id);assert.ok((await opened()).includes(id),'Не открылось: '+id)}
 assert.ok(!(await opened()).includes('kit-coffee'),'Обе полки ниши выдвинуты сразу')
 assert.deepEqual(await flat(),[],'При открытой кухне грани рябят')
 for(const id of doors)if((await opened()).includes(id))await act(id);assert.deepEqual((await opened()).filter(id=>/^kit-/.test(id)),[])
 // An inner drawer and a shelf bring out what stands before them, and go back together with it.
 for(const [inner,outer] of [['kit-drawer-plates','kit-drawer-pots'],['kit-coffee','kit-niche']]){await act(inner);const now=await opened();assert.ok(now.includes(inner)&&now.includes(outer),'Не открылось вместе: '+inner);await act(outer);assert.deepEqual((await opened()).filter(id=>/^kit-/.test(id)),[],'Осталось открытым: '+inner)}
 await act('kit-sensor');assert.ok((await opened()).includes('kit-bin'),'Датчик не открыл ящик под мойкой')
 // The table: ø 1250 closed, 1750 × 1250 open. The halves part evenly from the middle, the one-piece leaf between them lies flush.
 const box=names=>p.evaluate(names=>{const out={};window.hallwayRoot().updateMatrixWorld(true);window.hallwayRoot().traverseVisible(o=>{if(!o.isMesh||!names.some(n=>o.name===n))return;const {position:a}=o.geometry.attributes,e=o.matrixWorld.elements,b=out[o.name]??=[9,-9,9,-9,9,-9];for(let i=0;i<a.count;i++){const [x,y,z]=[a.getX(i),a.getY(i),a.getZ(i)];for(const k of [0,1,2]){const v=e[k]*x+e[4+k]*y+e[8+k]*z+e[12+k];b[2*k]=Math.min(b[2*k],v);b[2*k+1]=Math.max(b[2*k+1],v)}}});return out},names)
 const tops=['Крышка левая','Крышка правая','Вставка цельная'],near=(a,b,d=.002)=>Math.abs(a-b)<d
 let t=await box(tops);const mid=(t[tops[0]][0]+t[tops[1]][1])/2;assert.ok(near(t[tops[1]][1]-t[tops[0]][0],1.25)&&near(t[tops[0]][1],t[tops[1]][0])&&!t[tops[2]],'Сложенный стол: '+JSON.stringify(t))
 await act('liv-table');assert.deepEqual(await flat(),[],'При разложенном столе грани рябят')
 t=await box(tops);{const [l,r,a]=tops.map(n=>t[n]);assert.ok(near(r[1]-l[0],1.75)&&near((l[0]+r[1])/2,mid)&&near(a[1]-a[0],.5)&&near(a[5]-a[4],1.25)&&near(a[0],l[1])&&near(r[0],a[1])&&[r,a].every(q=>near(q[3],l[3])),'Разложенный стол: '+JSON.stringify(t))}
 // Each chair apart from its neighbour, from the drawer of the sink and from the open door of the dishwasher, with the table open and closed.
 const clear=async state=>{await act('kit-dishwasher');const g=await p.evaluate(()=>{const root=window.hallwayRoot(),out={};root.updateMatrixWorld(true);root.traverseVisible(o=>{if(!o.isMesh)return;const key=/Neva/.test(o.name)&&/^Стул \d$/.test(o.parent.name)?o.parent.name:['Ящик под мойкой • фасад','Посудомойка • фасад'].includes(o.name)?o.name:null;if(!key)return;const {position:a}=o.geometry.attributes,e=o.matrixWorld.elements,b=out[key]??=[9,-9,9,-9];for(let i=0;i<a.count;i++)[0,2].forEach((k,n)=>{const v=e[k]*a.getX(i)+e[4+k]*a.getY(i)+e[8+k]*a.getZ(i)+e[12+k];b[2*n]=Math.min(b[2*n],v);b[2*n+1]=Math.max(b[2*n+1],v)})});return out}),apart=(a,b)=>Math.max(g[a][0]-g[b][1],g[b][0]-g[a][1],g[a][2]-g[b][3],g[b][2]-g[a][3])
  for(const [a,b,d] of [['Стул 1','Стул 2',.06],['Стул 1','Ящик под мойкой • фасад',.03],['Стул 2','Ящик под мойкой • фасад',.03],['Стул 1','Посудомойка • фасад',.03]])assert.ok(apart(a,b)>=d,`${state}: ${a} и ${b}, зазор ${apart(a,b).toFixed(3)}`);await act('kit-dishwasher')}
 await clear('Стол разложен');await act('liv-table');await clear('Стол сложен');await act('kit-sensor')
 // The fridge: two fronts parted by the grip at the worktop. The tap fits under the wall cabinets.
 {const q=await p.evaluate(()=>{const s={};window.hallwayRoot().traverse(o=>{if(!o.isMesh)return;const k=o.name==='Холодильник • фасад'?'fridge':o.name==='Морозилка • фасад'?'freezer':/^Omoikiri Kanto/.test(o.name)?'tap':null;if(!k)return;o.geometry.computeBoundingBox();const b=o.geometry.boundingBox,y=o.getWorldPosition(o.position.clone()).y,v=s[k]??=[9,-9];v[0]=Math.min(v[0],b.min.y+y);v[1]=Math.max(v[1],b.max.y+y)});return s});assert.ok(near(q.freezer[0],.103)&&near(q.freezer[1],.938)&&near(q.fridge[0],.9775)&&near(q.fridge[1],2.2485),'Фасады холодильника: '+q.freezer+' '+q.fridge);assert.ok(near(q.tap[1],1.495,.003)&&near(q.tap[0],1),'Смеситель: '+q.tap)}
 // The air conditioner hangs in front of the shelves with the free space its manual asks for: 30 mm over it, 50 at the sides, nothing below within 500.
 {const q=await p.evaluate(()=>{const b=[9,-9,9,-9,9,-9],under=[];const root=window.hallwayRoot(),each=f=>root.traverseVisible(o=>{if(!o.isMesh)return;o.geometry.computeBoundingBox();f(o,o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld))});each((o,g)=>{if(/кондиционера$/i.test(o.name))[g.min.x,g.max.x,g.min.y,g.max.y,g.min.z,g.max.z].forEach((v,i)=>b[i]=i%2?Math.max(b[i],v):Math.min(b[i],v))})
   each((o,g)=>{if(!/ондиционер|кондиционера/i.test(o.name)&&g.max.y<b[2]+.01&&g.max.y>b[2]-.5&&g.max.z>-1.39&&g.min.z<b[5]&&g.max.x>b[0]&&g.min.x<b[1]&&g.max.x-g.min.x<3)under.push(o.name)});return {b,under}})
  const [x0,x1,y0,y1,z0,z1]=q.b;assert.ok(near(x1-x0,.820,.004)&&near(y1-y0,.299,.008)&&near(z1-z0,.215,.004)&&2.6-y1>.03&&x0+5.01>.05&&-3.773-x1>.05,'Кондиционер: '+JSON.stringify(q.b));assert.deepEqual(q.under,[],'Под кондиционером преграда')}
 await act('liv-ac');assert.ok((await opened()).includes('liv-ac'),'Кондиционер не включился');await act('liv-ac')
 // A click on the television turns the picture off and on.
 const picture=()=>p.evaluate(()=>{let on;window.hallwayRoot().traverse(o=>{if(o.name==='Экран телевизора')on=o.visible});return on}),press=async id=>{const at=await p.evaluate(id=>{for(let y=80;y<innerHeight-90;y+=6)for(let x=10;x<innerWidth-10;x+=6)if([[0,0],[8,0],[0,8],[-8,0],[0,-8]].every(([a,b])=>window.partAt(x+a,y+b)===id))return [x,y]},id);assert.ok(at,'Не видно '+id);await p.mouse.click(...at);await settle()}
 await go('Гостиная • ТВ-стена');await press('liv-tv');assert.equal(await picture(),false);await press('liv-tv');assert.equal(await picture(),true)
 await go('Гостиная • Кухня');await press('kit-oven');assert.ok((await opened()).includes('kit-oven'));await act('kit-oven')
 // The arrows lead somewhere from every view; the wood, the sofa and the table stop the visitor, the hallway and the balcony let through.
 for(const name of ['Гостиная • Гостиная','Гостиная • Кухня','Гостиная • ТВ-стена']){let moved=0;for(const k of 'wsad'){await go(name);const from=await p.evaluate(()=>window.stand());await p.locator(`[data-k=${k}]`).hover();await p.mouse.down();await p.waitForTimeout(500);await p.mouse.up();const to=await p.evaluate(()=>window.stand());moved+=Math.hypot(to[0]-from[0],to[2]-from[2])>.08}assert.ok(moved>=3,`${name}: ведут только ${moved} стрелки`)}
 const walk=async(from,to,ms=2500)=>{await stand([...from,...to]);await hold(p,'w',ms);await settle();return p.evaluate(()=>window.stand())}
 let at=await walk([-2.2,1.5,-.9],[1,1.5,-.9]);assert.ok(at[0]<-1.75,'Прошли сквозь кухню: '+at)
 at=await walk([-2.3,1.5,.2],[-2.9,1.5,-3]);assert.ok(at[2]>-.6||at[0]>-2.4,'Прошли сквозь диван: '+at)
 at=await walk([-3.25,1.5,2.6],[-3.25,1.5,-3]);assert.ok(at[2]>1.6||Math.abs(at[0]+3.25)>.6,'Прошли сквозь стол: '+at)
 at=await walk([-2.4,1.5,2.3],[2,1.5,2.4],4000);assert.ok(at[0]>-.6,'Из гостиной не выйти в коридор: '+at)
 await act('hall-balcony-door');at=await walk([-1.6,1.5,2.4],[-1.6,1.5,6],4000);assert.ok(at[2]>3.6,'Из гостиной не выйти на балкон: '+at);await act('hall-balcony-door')
 // «Инженерка» works from here and leaves the room as it was.
 await go('Гостиная • Гостиная');await p.locator('#hall-systems-toggle').click();await p.waitForTimeout(200);assert.ok(await p.locator('#hall-systems').isVisible());await p.locator('#hall-systems-toggle').click();await p.waitForTimeout(200);assert.ok(await p.locator('#hall-systems').isHidden())
 // Both plans show the furniture; from above the worktop is in sight under the upper row.
 const seen=async wanted=>{const ids=await p.evaluate(()=>{const s=new Set();for(let y=60;y<innerHeight-60;y+=9)for(let x=innerWidth*.12;x<innerWidth*.88;x+=9)s.add(window.partAt(x,y));return [...s]});for(const id of wanted)assert.ok(ids.includes(id),'На плане не видно '+id)}
 await go('Квартира • 3D-план');await seen(['liv-sofa','liv-shelves','liv-table','liv-chairs','kit-frame','kit-worktop','kit-oven']);await go('Квартира • Сверху');await seen(['liv-sofa','liv-table','liv-chairs','kit-worktop','kit-hob','kit-sink','kit-frame']);await go('Гостиная • Кухня')
 assert.equal(await p.evaluate(()=>{let on=false;window.hallwayRoot().traverse(o=>{if(o.userData.lid)on||=o.visible});return on}),false,'Срезы плана остались в комнате')
 await p.close()
 const small=await room(390,844,{deviceScaleFactor:2,isMobile:true,hasTouch:true});await small.waitForFunction(()=>window.hallReady);await enter(small,'hall');await small.waitForFunction(()=>window.livingReady)
 for(const name of ['Гостиная • Гостиная','Гостиная • Кухня','Гостиная • ТВ-стена']){await visit(small,name);await small.waitForTimeout(300)}
 assert.deepEqual(await small.evaluate(()=>({page:document.documentElement.scrollWidth,outside:[...document.querySelectorAll('.scene-tools > button, footer nav, #room-toggle')].filter(e=>e.offsetWidth).map(e=>e.getBoundingClientRect()).filter(r=>r.left<0||r.right>innerWidth+.5||r.bottom>innerHeight+.5).length})),{page:390,outside:0},'Гостиная на телефоне не по экрану')
 await small.screenshot({path:'.preview/phone-living.png'});await small.close()
}
// The list of rooms leads straight to each of them, the menu beside it shows only its views. The rooms come by themselves while one looks at the bathroom.
async function moving(){
 const p=await newPage(1440,810);await p.goto(url+'bathroom/');await p.waitForFunction(()=>window.bedroomReady&&window.livingReady,null,{timeout:60000})
 assert.match(await p.locator('header').innerText(),/ВАННАЯ/i)
 const bar=()=>p.evaluate(()=>{const nav=document.querySelector('footer nav:not([hidden])'),r=document.querySelector('#room-toggle').getBoundingClientRect();return {views:[...nav.children].filter(e=>e.offsetWidth).map(e=>e.textContent),on:nav.querySelector('.on')?.textContent,row:nav.offsetHeight<60,at:[Math.round(r.left),Math.round(r.width)]}}),place=(await bar()).at
 const plans=['3D-план','Сверху']
 for(const [id,title,views,on] of [['bedroom','СПАЛЬНЯ',['Кровать','Шкаф','Окно'],'Кровать'],['balcony','БАЛКОН',['Балкон','Вид на город','Двери'],'Балкон'],['living','КУХНЯ-ГОСТИНАЯ',['Гостиная','Кухня','ТВ-стена'],'Гостиная'],['hall','КОРИДОР',['Входная дверь','Щиток','Коридор','Спальня и балкон'],'Коридор']]){
  await enter(p,'bath');await enter(p,id)
  assert.deepEqual(await bar(),{views:[...plans,...views],on,row:true,at:place},'Меню помещения '+id);assert.match(await p.locator('header').innerText(),new RegExp(title,'i'))
  // The plan keeps the room one came from.
  await p.locator('[data-view="Квартира • 3D-план"]').click();assert.deepEqual((await bar()).views,[...plans,...views],'План потерял помещение '+id)
 }
 await enter(p,'bath');const bath=await bar();assert.ok(bath.row&&bath.views.length===14&&bath.on==='Умывальник','Меню ванной: '+JSON.stringify(bath))
 // What stands behind a wall is not drawn, and the picture is the same as with everything drawn.
 await enter(p,'bedroom')
 const same=await p.evaluate(async()=>{
  const gl=document.querySelector('canvas').getContext('webgl2'),root=window.hallwayRoot(),out=[],frame=()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))
  const read=()=>{const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight,a=new Uint8Array(w*h*4);gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,a);return a},meshes=f=>root.traverse(o=>{if(o.isMesh)f(o)})
  for(const open of [false,true]){
   if(open)for(const id of ['hall-bedroom-door','hall-balcony-door','bed-balcony-door'])window.act(id)
   window.settle()
   for(const v of [[-.62,1.4,6.68,1.6,.6,4.8],[-.06,1.3,3.85,-1,1.2,2.9],[.62,1.4,6.45,.62,1.2,3.6],[-2.1,1.3,5.5,-1.4,1.2,3.3],[-4.4,1.5,-.7,-1.4,1.2,.3],[-3.1,1.5,2.4,-1,1.3,2.5],[1.8,1.45,2.5,-3,1.25,2.4],[1.7,1.4,-.4,1.7,1.2,2.9]]){
    window.stand(...v);await frame();const a=read();let gone=0,all=0;meshes(o=>{all++;gone+=o.layers.mask!==1})
    meshes(o=>{o.layers.mask=1;o.layers.set=()=>{}});document.querySelector('canvas').dispatchEvent(new WheelEvent('wheel',{deltaY:0,cancelable:true}));await frame();const b=read();meshes(o=>{delete o.layers.set})
    let wrong=0;for(let i=0;i<a.length;i+=4)wrong+=Math.abs(a[i]-b[i])>6||Math.abs(a[i+1]-b[i+1])>6||Math.abs(a[i+2]-b[i+2])>6
    out.push({v:v.slice(0,3).join(),open,wrong,share:gone/all})
   }
  }
  return out})
 assert.deepEqual(same.filter(o=>o.wrong>20),[],'Спрятано то, что видно');assert.ok(same[0].share>.5&&same.reduce((sum,o)=>sum+o.share,0)/same.length>.3,'Рисуется то, что за стенами: '+JSON.stringify(same.map(o=>+o.share.toFixed(2))))
 await p.close()
}
try{
 // node scripts/smoke.mjs living hallway: only these parts.
 const only=process.argv.slice(2),parts=[network,phone,galleryAndDecors,clicks,surfacesAndSystems,popupsAndExport,photosInCards,realism,hallway,bedroom,living,moving]
 await Promise.all(parts.filter(part=>!only.length||only.includes(part.name)).map(part=>part()))
 assert.deepEqual(errors,[])
 console.log('OK · 28 ракурсов · коридор · спальня · гостиная · 11 декоров × 3 поверхности · 3D-план · подсказки · фото в карточках · место WC-бокса · клики по предметам · инженерка · мобильное управление · первая загрузка · реализм · телефон · обрыв сети · большие экраны')
}finally{await b.close();server.close()}
