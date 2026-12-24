// Serves the site the way the hosting does: brotli for text, permanent cache for hashed files.
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import zlib from 'node:zlib'
import {pathToFileURL} from 'node:url'
import {folder} from './assets.mjs'
const mime={'.js':'text/javascript','.css':'text/css','.html':'text/html; charset=utf-8','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.avif':'image/avif','.txt':'text/plain'}
export function serve(port=0,site='dist'){
 const root=fs.realpathSync(site),packed=new Map()
 const server=http.createServer((req,res)=>{
  try{
   const url=new URL(req.url,'http://localhost')
   let file=fs.realpathSync(path.join(root,decodeURIComponent(url.pathname)))
   if(fs.statSync(file).isDirectory())file=fs.realpathSync(path.join(file,'index.html'))
   const stat=fs.statSync(file)
   if(!file.startsWith(root+path.sep)||!stat.isFile())throw Error()
   const type=mime[path.extname(file)]||'application/octet-stream'
   res.setHeader('Content-Type',type)
   res.setHeader('Cache-Control',file.startsWith(root+path.sep+folder+path.sep)?'public, max-age=31536000, immutable':'no-cache')
   let data=fs.readFileSync(file)
   if(/^text/.test(type)&&/\bbr\b/.test(req.headers['accept-encoding'])){
    const key=file+stat.mtimeMs
    if(!packed.has(key))packed.set(key,zlib.brotliCompressSync(data,{params:{[zlib.constants.BROTLI_PARAM_QUALITY]:9}}))
    data=packed.get(key);res.setHeader('Content-Encoding','br')
   }
   res.setHeader('Content-Length',data.length);res.end(data)
  }catch{res.writeHead(404).end()}
 })
 return new Promise(done=>server.listen(port,'127.0.0.1',()=>done({server,url:'http://127.0.0.1:'+server.address().port+'/'})))
}
if(import.meta.url===pathToFileURL(process.argv[1]).href)console.log((await serve(Number(process.env.PORT||4173))).url)
