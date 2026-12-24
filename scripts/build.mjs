import fs from 'node:fs'
import {pathToFileURL} from 'node:url'
import * as esbuild from 'esbuild'
import {rooms} from '../src/rooms.js'
import {emit,picture,site} from './assets.mjs'
import {buildViewer} from './viewer.mjs'
fs.rmSync(site,{recursive:true,force:true})
await buildViewer()
// Gallery: three sizes of every render, the browser takes the one that fits the screen.
const images={}
await Promise.all(rooms.flatMap(([id,,,views])=>views.map(async([key])=>{
 const file=`assets/renders/${id}/${key}.png`
 images[id+'/'+key]=await Promise.all([[960,80],[1920,82],[4096,90]].map(async([width,quality])=>emit(id+'-'+key+'.webp',await picture(file,{width,quality}))))
})))
const css=(await esbuild.transform(fs.readFileSync('src/gallery.css','utf8'),{loader:'css',minify:true})).code
const script=(await esbuild.transform(`{const rooms=${JSON.stringify(rooms)},images=${JSON.stringify(images)};${fs.readFileSync('src/gallery.js','utf8')}}`,{minify:true,charset:'utf8'})).code
fs.writeFileSync(site+'/index.html',fs.readFileSync('src/index.html','utf8')
 .replace('<link rel="stylesheet" href="gallery.css">',()=>'<style>'+css+'</style>')
 .replace('<!--SCRIPT-->',()=>'<script>'+script.replaceAll('</script','<\\/script')+'</script>'))
if(import.meta.url===pathToFileURL(process.argv[1]).href){fs.rmSync('dist',{recursive:true,force:true});fs.renameSync(site,'dist')}
console.log('Готово · '+rooms.length+' помещений · '+rooms.flatMap(r=>r[3]).length+' ракурсов')
