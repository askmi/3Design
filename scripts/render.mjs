import {chromium} from 'playwright-core'
import fs from 'node:fs'
import {site} from './assets.mjs'
import {syncMaterials} from './materials.mjs'
import {serve} from './serve.mjs'
import {buildViewer} from './viewer.mjs'
fs.rmSync(site,{recursive:true,force:true})
await buildViewer()
const {server,url}=await serve(0,site)
const b=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']})
try{
const page=await b.newPage({viewport:{width:960,height:760}})
page.on('pageerror',e=>console.log(e.message.slice(0,500)));page.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,800))})
await page.goto(url+'bathroom/?check')
await page.waitForFunction(()=>window.capture!==undefined,null,{timeout:100000})
// `1` is a quick draft into .preview/, anything else renders the published files.
const scale=+process.argv[2]||4,draft=scale===1
const save=(file,data)=>fs.writeFileSync(file,Buffer.from(data.split(',')[1],'base64'))
// The picture shown before the live scene: one wide, one tall. The build makes the small versions from them.
if(!draft){
 fs.mkdirSync('assets/posters/bathroom',{recursive:true})
 for(const [name,w,h] of [['wide',2880,1200],['tall',1170,2786]])save('assets/posters/bathroom/'+name+'.png',await page.evaluate(([w,h])=>window.capture('Умывальник',w,h),[w,h]))
}
for(let i=0;i<3;i++)save('.preview/material-'+i+'.png',await page.evaluate(i=>window.captureWood(i),i))
// View, file, size at scale 1; `draft` rows are also in the quick run, `layers` turn the engineering drawing on.
for(const [view,file,w,h,{draft:quick,layers}={}] of [
 ['Текстура','grain',490,440,{draft:true}],
 ['Дверь','door',540,490,{draft:true}],
 ['Полка','shelf',620,395,{draft:true}],
 ['Душ','shower',510,550,{draft:true}],
 ['Трап','drain',650,420],
 ['Унитаз','wc',555,560],
 ['Электрика','switches',580,430],
 ['Полки у зеркала','shelves',478,620],
 ['Глубина','depth',560,500],
 ['Выступ','return',530,560],
 ['Разделение','divider',580,455],
 ['Лейка','wand',460,540],
 ['Раковина','sink',580,430],
 ['Умывальник','mirror',500,550,{draft:true}],
 ['Сверху','plan',430,560],
 ['3D-план','isometric',560,520],
 ['Щиток','board',500,560],
 ['3D-план','xray',560,520,{layers:['frame','water','power','vent']}],
 ['Полотенцесушитель','rail',540,490]
]){
 if(draft&&!quick)continue
 save((draft?'.preview/':'assets/renders/bathroom/')+file+'.png',await page.evaluate(args=>window.capture(...args),[view,w*scale,h*scale,layers]))
 console.log(file)
}
await page.locator('#light-toggle').click();await page.locator('[data-light=evening]').click()
const dl=page.waitForEvent('download',{timeout:100000});await page.locator('#save').click();await(await dl).saveAs(draft?'.preview/room.glb':'assets/models/bathroom/room.glb')
if(!draft)await syncMaterials()
}finally{await b.close();server.close()}
