// The live scene next to the frames of Cycles in the finished look, from the same cameras: node scripts/compare.mjs [vanity,shower|all] [height of a frame]
// Writes .preview/compare.png: Cycles, site, difference × 4. Prints the mean brightness of the big surfaces, frame against site.
import {chromium} from 'playwright-core'
import fs from 'node:fs'
import sharp from 'sharp'
import {site} from './assets.mjs'
import {shown} from './look.mjs'
import {serve} from './serve.mjs'
import {buildViewer} from './viewer.mjs'
const [names='vanity,shower,wc,shelves',height='900']=process.argv.slice(2),tall=+height,gap=14,title=34
// A working copy of the project inside .preview/ reads the frames of the project itself.
const frames=['.preview/blender/final/','../blender/final/'].find(folder=>fs.existsSync(folder))
if(!frames)throw new Error('Нет .preview/blender/final/, сначала посчитай кадры: docs/visualization.md')
// Cameras of the master scene. shift: how far the frame slides up, the same rule as in scripts/blender/room.py.
const views={}
for(const [,name,line] of fs.readFileSync('scripts/blender/bathroom.py','utf8').match(/VIEWS = \{[^]*?\n\}/)[0].matchAll(/^ {4}'([\w-]+)': (\{.*\}),$/gm)){
 const {at,to,shift,...rest}=JSON.parse(line.replaceAll("'",'"').replaceAll('(','[').replaceAll(')',']').replace(/([[ -])\./g,'$10.'))
 views[name]={from:at,to,shift:shift??(to[1]-at[1])/Math.hypot(to[0]-at[0],to[2]-at[2]),...rest}
}
// Plain parts of the big surfaces: x, y, width, height as shares of the frame.
const zones={
 vanity:{стена:[.02,.30,.10,.2],пол:[.3,.93,.4,.06],столешница:[.1,.575,.8,.02],'потолок в зеркале':[.36,.05,.28,.06],фасад:[.37,.62,.24,.16]},
 shower:{стена:[.88,.35,.1,.2],'стена душа':[.24,.55,.22,.18],пол:[.25,.88,.3,.08],потолок:[.25,.02,.3,.08],шкаф:[.52,.10,.32,.30]},
 wc:{стена:[.36,.2,.2,.2],пол:[.1,.85,.2,.1]},shelves:{стена:[.75,.4,.2,.3],потолок:[.52,.03,.1,.04]}
}
const wanted=names==='all'?Object.keys(views):names.split(','),rows=[]
for(const light of ['day','evening'])for(const name of wanted){const file=frames+name+(light==='evening'?'-evening':'')+'.png';if(fs.existsSync(file))rows.push({name,light,file})}
await buildViewer()
const {server,url}=await serve(0,site),b=await chromium.launch({channel:'chrome'})
try{
 const page=await b.newPage()
 page.on('pageerror',e=>console.log(e.message.slice(0,500)));page.on('console',m=>{if(m.text().startsWith('Свет'))console.log(m.text().slice(0,500))})
 await page.goto(url+'bathroom/?check');await page.waitForFunction(()=>window.shoot,null,{timeout:60000})
 for(const row of rows){
  const {size:[width,height],...camera}=views[row.name]
  const data=await page.evaluate(([light,camera])=>{document.querySelector(`[data-light=${light}]`).click();return window.shoot(camera)},[row.light,{...camera,width,height}])
  row.live=Buffer.from(data.split(',')[1],'base64')
 }
}finally{await b.close();server.close()}

const small=picture=>picture.removeAlpha().resize({height:tall}).raw().toBuffer({resolveWithObject:true})
const mean=({data,info},[x,y,w,h])=>{
 let sum=0,n=0
 for(let v=Math.round(y*info.height);v<(y+h)*info.height;v++)for(let u=Math.round(x*info.width);u<(x+w)*info.width;u++,n++){const i=(v*info.width+u)*3;sum+=.2126*data[i]+.7152*data[i+1]+.0722*data[i+2]}
 return sum/n
}
const parts=[];let top=0,width=0
for(const {name,light,file,live} of rows){
 const pair=await Promise.all([small(await shown(file,light)),small(sharp(live))]),[a,b]=pair,apart=Buffer.from(a.data.map((v,i)=>Math.min(255,Math.abs(v-b.data[i])*4)))
 const said=Object.entries({'весь кадр':[0,0,1,1],...zones[name]}).map(([zone,place])=>{const [x,y]=pair.map(picture=>mean(picture,place));return zone+' '+x.toFixed(0)+' / '+y.toFixed(0)+' ('+((y/x-1)*100).toFixed(1)+' %)'})
 console.log(name,light==='day'?'день':'вечер','·',said.join(' · '))
 let left=gap
 for(const [label,data] of [[name+(light==='day'?', день':', вечер')+' · Cycles',a.data],['сайт',b.data],['разница × 4',apart]]){
  parts.push({input:Buffer.from(`<svg width="${a.info.width}" height="${title}"><text y="24" font-family="Helvetica" font-size="19" fill="#222">${label}</text></svg>`),left,top},{input:data,raw:{width:a.info.width,height:a.info.height,channels:3},left,top:top+title})
  left+=a.info.width+gap
 }
 width=Math.max(width,left);top+=tall+title+gap
}
await sharp({create:{width,height:top,channels:3,background:'#f4f2ef'}}).composite(parts).png().toFile('.preview/compare.png')
console.log('.preview/compare.png')
