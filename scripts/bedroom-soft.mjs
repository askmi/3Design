// The soft picture inside the wardrobe glass: takes what the open wardrobe shows by day and in the evening and blurs it as frosted glass does.
// node scripts/bedroom-soft.mjs — writes assets/textures/bedroom/wardrobe-soft.webp: day on the left, evening on the right. Run it after a change of the clothes.
import fs from 'node:fs'
import sharp from 'sharp'
import {chromium} from 'playwright-core'
import {buildViewer} from './viewer.mjs'
import {site} from './assets.mjs'
import {serve} from './serve.mjs'
const file='assets/textures/bedroom/wardrobe-soft.webp'
if(!fs.existsSync(file))await sharp({create:{width:8,height:8,channels:3,background:'#444'}}).webp().toFile(file)
fs.rmSync(site,{recursive:true,force:true});await buildViewer()
const {server,url}=await serve(0,site),browser=await chromium.launch({channel:'chrome'}),width=1.1,height=2.6,k=300,w=Math.round(width*k),h=height*k,far=height/2/Math.tan(12.5*Math.PI/180)*1.02
try{
 const page=await browser.newPage({viewport:{width:900,height:Math.round(h*1.02)}});await page.goto(url+'bathroom/?check');await page.waitForFunction(()=>window.hallReady,null,{timeout:60000});await page.evaluate(()=>window.bedroomLoad());await page.addStyleTag({content:'header,footer,#inspect{visibility:hidden!important}'})
 await page.evaluate(()=>{window.act('bed-wardrobe');window.settle();const root=window.hallwayRoot();root.updateMatrixWorld(true);root.traverse(o=>{if(!o.isMesh)return;o.geometry.computeBoundingBox();const q=o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld);if(q.max.z>3.5355||/стекло|Рама/.test(o.name))o.visible=false})})
 const half=[]
 for(const light of ['day','evening']){
  await page.evaluate(([light,far])=>{document.querySelector(`[data-light=${light}]`).click();window.settle();window.stand(.769,1.3,3.3+far,.769,1.3,3.3);document.querySelector('canvas').dispatchEvent(new WheelEvent('wheel',{deltaY:-1e5}));window.settle()},[light,far]);await page.waitForTimeout(400)
  const shot=await page.screenshot({path:`.preview/bedroom/work/soft-${light}.png`}),{data,info}=await sharp(shot).extract({left:Math.round(450-w/2),top:Math.round(h*.01),width:w,height:h}).removeAlpha().raw().toBuffer({resolveWithObject:true})
  // Light adds up in linear values; the square root goes into the picture.
  let lin=Float64Array.from(data,v=>(v/255)**2.2);const wide=Math.round(k*.024)
  // Three passes of a plain average along each side come close to a bell curve.
  for(let pass=0;pass<3;pass++)for(const [step,n,rows] of [[3,info.width,j=>j*info.width*3],[info.width*3,info.height,j=>j*3]]){
   const out=new Float64Array(lin.length),lines=step===3?info.height:info.width
   for(let j=0;j<lines;j++)for(let c=0;c<3;c++){const at=i=>lin[rows(j)+c+Math.min(Math.max(i,0),n-1)*step];let sum=0;for(let i=-wide;i<=wide;i++)sum+=at(i);for(let i=0;i<n;i++){out[rows(j)+c+i*step]=sum/(2*wide+1);sum+=at(i+wide+1)-at(i-wide)}}
   lin=out
  }
  half.push(await sharp(Buffer.from(Uint8Array.from(lin,v=>255*Math.sqrt(v))),{raw:{width:info.width,height:info.height,channels:3}}).resize(128,304,{fit:'fill'}).png().toBuffer())
 }
 await sharp({create:{width:256,height:304,channels:3,background:'#000'}}).composite(half.map((input,i)=>({input,left:i*128,top:0}))).webp({quality:88,smartSubsample:true}).toFile(file);console.log(file,fs.statSync(file).size)
}finally{await browser.close();server.close()}
