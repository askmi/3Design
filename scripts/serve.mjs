import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
const root=fs.realpathSync('dist'),port=Number(process.env.PORT||4173)
const mime={'.js':'text/javascript','.css':'text/css','.html':'text/html','.png':'image/png','.txt':'text/plain'}
http.createServer((req,res)=>{
 try{
  let url=new URL(req.url,'http://localhost')
  let file=fs.realpathSync(path.join(root,decodeURIComponent(url.pathname)))
  if(fs.statSync(file).isDirectory())file=fs.realpathSync(path.join(file,'index.html'))
  if(!file.startsWith(root+path.sep)||!fs.statSync(file).isFile())throw Error()
  res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream')
  fs.createReadStream(file).pipe(res)
 }catch{res.writeHead(404).end()}
}).listen(port,'127.0.0.1',()=>console.log('http://127.0.0.1:'+port))
