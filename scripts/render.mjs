import './viewer.mjs'
import { chromium } from 'playwright-core'
import fs from 'node:fs'
import {syncMaterials} from './materials.mjs'
import {pathToFileURL} from 'node:url'
import path from 'node:path'
const b=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']})
try{
const page=await b.newPage({viewport:{width:960,height:760}})
page.on('pageerror',e=>console.log(e.message.slice(0,500)));page.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,800))})
await page.goto(pathToFileURL(path.resolve('dist/bathroom/index.html')).href)
await page.waitForFunction(()=>window.capture!==undefined,null,{timeout:100000})
const scale=+process.argv[2]||4
fs.mkdirSync('.preview',{recursive:true})
for(let i=0;i<3;i++){
 const image=await page.evaluate(i=>window.captureWood(i),i)
 fs.writeFileSync('.preview/material-'+i+'.png',Buffer.from(image.split(',')[1],'base64'))
}
for(let [n,file,w,h,layer] of [['Текстура','grain',490,440],['Дверь','door',540,490],['Полка','shelf',620,395],['Душ','shower',510,550],['Трап','drain',650,420],['Унитаз','wc',555,560],['Электрика','switches',580,430],['Полки у зеркала','shelves',478,620],['Глубина','depth',560,500],['Выступ','return',530,560],['Разделение','divider',580,455],['Лейка','wand',460,540],['Раковина','sink',580,430],['Умывальник','mirror',500,550],['Сверху','plan',430,560],['3D-план','isometric',560,520],['Щиток','board',500,560],['3D-план','xray',560,520,'all'],['Полотенцесушитель','rail',540,490]]){
 if(scale===1&&!['door','grain','shelf','shower','mirror'].includes(file))continue
 let data=await page.evaluate(args=>window.capture(...args),[n,w*scale,h*scale,layer]);fs.writeFileSync((scale===1?'.preview/':'assets/renders/bathroom/')+file+'.png',Buffer.from(data.split(',')[1],'base64'));console.log(file)}
await page.locator('#light-toggle').click();await page.locator('[data-light=evening]').click();await page.getByText('Душ',{exact:true}).click();await page.keyboard.down('w');await page.keyboard.up('w')
const dl=page.waitForEvent('download',{timeout:100000});await page.locator('#save').click();await(await dl).saveAs(scale===1?'.preview/room.glb':'assets/models/bathroom/room.glb')
if(scale!==1)await syncMaterials()
}finally{await b.close()}
