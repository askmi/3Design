import fs from 'node:fs'
import {rooms} from '../src/rooms.js'
fs.rmSync('dist',{recursive:true,force:true})
await import('./viewer.mjs')
const files=['index.html','gallery.css','gallery.js']
for(const f of files)fs.copyFileSync('src/'+f,'dist/'+f)
fs.writeFileSync('dist/rooms.js','window.rooms='+JSON.stringify(rooms))
for(const [id,,,views] of rooms){
 const dir='assets/renders/'+id
 fs.mkdirSync('dist/'+dir,{recursive:true})
 for(const [key] of views)fs.copyFileSync(dir+'/'+key+'.png','dist/'+dir+'/'+key+'.png')
}
console.log('Готово в dist · '+rooms.length+' помещений · '+rooms.flatMap(r=>r[3]).length+' ракурсов')
