// Copy only clean texels to the public material. No price tag or metadata.
import {chromium} from 'playwright-core'
import fs from 'node:fs'
const browser=await chromium.launch({channel:'chrome'})
try {
 const page=await browser.newPage()
 const source=fs.readFileSync('references/materials/woodeco-ps3143bw-store-sample.png')
 const png=await page.evaluate(async data=>{
   const board=new Image()
   board.src='data:image/png;base64,'+data
   await board.decode()
   if(board.width!==960||board.height!==1280)throw Error('Проверьте размер фото WOODECO')
   const c=document.createElement('canvas');c.width=514;c.height=684
   c.getContext('2d').drawImage(board,160,430,c.width,c.height,0,0,c.width,c.height)
   return c.toDataURL().split(',')[1]
 },source.toString('base64'))
 fs.writeFileSync('assets/textures/bathroom/woodeco.png',Buffer.from(png,'base64'))
}finally{await browser.close()}
