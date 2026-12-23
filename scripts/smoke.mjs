import {chromium} from 'playwright-core'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {rooms} from '../src/rooms.js'
import {createHash} from 'node:crypto'
import './build.mjs'
if(fs.existsSync('originals/index.json')){
 for(const a of JSON.parse(fs.readFileSync('originals/index.json'))){
  assert.equal(createHash('sha256').update(fs.readFileSync(a.path)).digest('hex'),a.hash)
 }
}
const files=fs.readdirSync('dist',{recursive:true}).filter(f=>fs.statSync('dist/'+f).isFile())
const allow=['index.html','gallery.css','gallery.js','rooms.js','bathroom/index.html','bathroom/three-license.txt',...rooms.flatMap(([id,,,items])=>items.map(([key])=>'assets/renders/'+id+'/'+key+'.png'))]
assert.deepEqual(files.sort(),allow.sort())
const glb=fs.readFileSync('assets/models/bathroom/room.glb')
assert.equal(glb.length,glb.readUInt32LE(8))
const json=JSON.parse(glb.subarray(20,20+glb.readUInt32LE(12)))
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
 await p.getByRole('button',{name:'Дверь',exact:true}).click()
 assert.ok(await p.locator('#cross button').evaluateAll(buttons=>buttons.every(b=>{
  const r=b.getBoundingClientRect()
  return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===b
 })))
 await p.screenshot({path:'.preview/mobile3d.png'})
 await p.getByRole('button',{name:'Образец'}).click()
 await p.locator('#close').click()
 assert.deepEqual(errors,[])
 console.log('OK · gallery · 25 images · WebGL · materials · file list')
}finally{await b.close()}
