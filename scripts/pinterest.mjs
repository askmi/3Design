// Pinterest: node scripts/pinterest.mjs <ссылка на пин, pin.it или публичную доску>…
// Скачивает картинку в .preview/pinterest/ для разбора по навыку material-intake. Индекс не меняет.
import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('..',import.meta.url)))
const dir='.preview/pinterest/'
const get=async url=>{
 const response=await fetch(url,{headers:{'user-agent':'Mozilla/5.0'},signal:AbortSignal.timeout(20000)})
 if(!response.ok)throw new Error(`HTTP ${response.status}: ${url}`)
 return response
}
const isPinterest=url=>/(^|\.)pinterest\.[a-z.]+$/.test(url.hostname)||url.hostname==='pin.it'
const decode=s=>s.replace(/&#x([0-9a-f]+);/gi,(_,n)=>String.fromCodePoint(parseInt(n,16))).replace(/&#(\d+);/g,(_,n)=>String.fromCodePoint(+n)).replaceAll('&quot;','"').replaceAll('&lt;','<').replaceAll('&gt;','>').replaceAll('&amp;','&')
const pinId=url=>new URL(url).pathname.match(/\/pin\/(?:[^/]*--)?(\d+)/)?.[1]
async function save(name,urls){
 for(const url of urls.filter(Boolean)){
  const response=await get(url).catch(()=>null)
  const ext={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'}[response?.headers.get('content-type')]
  if(!ext)continue
  const file=`${dir}pin-${name}.${ext}`
  fs.mkdirSync(dir,{recursive:true})
  fs.writeFileSync(file,Buffer.from(await response.arrayBuffer()))
  return file
 }
 throw new Error('Не удалось скачать картинку пина '+name)
}
const imageKey=url=>url?.match(/^https:\/\/i\.pinimg\.com\/[^/]+\/((?:[0-9a-f]{2}\/){3}[0-9a-f]{32})\./)?.[1]
async function savePin(id){
 const link=`https://www.pinterest.com/pin/${id}/`
 const html=await (await get(link)).text()
 const meta=name=>{const tag=html.match(new RegExp(`<meta[^>]*property="${name}"[^>]*>`))?.[0];return tag?decode(tag.match(/content="([^"]*)"/)?.[1]??''):''}
 const preview=meta('og:image'),key=imageKey(preview)
 if(!key)throw new Error('Нет картинки: пин закрыт или удалён, '+link)
 // The original is larger; its extension can differ, so take the address from the page.
 const original=html.match(new RegExp(`https://i\\.pinimg\\.com/originals/${key}\\.\\w+`))?.[0]
 return {file:await save(id,[original,preview]),catalogUrl:link,title:meta('og:title')||null,origin:meta('og:see_also')||null}
}
// A board feed hides pin numbers and their pages carry no image, so the feed itself is the source.
async function saveBoardPin(item){
 const link=item.match(/<link>([^<]+)/)?.[1].trim(),key=imageKey(decode(item).match(/<img src="([^"]+)"/)?.[1])
 if(!link||!key)throw new Error('Нет картинки в ленте доски: '+link)
 const file=await save(key.slice(-32,-22),['originals','736x'].map(size=>`https://i.pinimg.com/${size}/${key}.jpg`))
 return {file,catalogUrl:link,title:decode(item.match(/<title>([^<]*)/)?.[1]??'').trim()||null,origin:null}
}
let failed=false
for(const input of process.argv.slice(2))try{
 let url=new URL(input)
 if(!isPinterest(url))throw new Error('Это не Pinterest: '+input)
 if(!pinId(url)){
  url=new URL((await get(url)).url)
  if(!isPinterest(url))throw new Error('Ссылка ведёт не на Pinterest: '+url)
 }
 const id=pinId(url)
 if(id){console.log(JSON.stringify(await savePin(id)));continue}
 const [user,board]=url.pathname.split('/').filter(Boolean)
 if(!board||user==='pin')throw new Error('Нужна ссылка на пин или доску: '+input)
 const rss=await (await get(`https://www.pinterest.com/${user}/${board}.rss`)).text()
 const items=rss.match(/<item>[\s\S]*?<\/item>/g)??[]
 console.log(`Доска ${user}/${board}, последних пинов: ${items.length}. Более старые пришлите ссылками`)
 while(items.length)await Promise.all(items.splice(0,4).map(async item=>{
  try{console.log(JSON.stringify(await saveBoardPin(item)))}catch(e){failed=true;console.error('Ошибка · '+e.message)}
 }))
}catch(e){failed=true;console.error('Ошибка · '+e.message)}
if(process.argv.length<3){failed=true;console.error('Укажите ссылку на пин или доску')}
if(failed)process.exitCode=1
