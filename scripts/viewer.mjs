import fs from 'node:fs'
import {loadMaterials,loadObjects,samplePath} from './materials.mjs'
fs.mkdirSync('dist/bathroom',{recursive:true})
const read=f=>fs.readFileSync(f,'utf8'), b64=f=>fs.readFileSync(f).toString('base64')
const prefix='node_modules/three/', src={}
for(const [name,file] of Object.entries({core:'build/three.core',three:'build/three.module',round:'examples/jsm/geometries/RoundedBoxGeometry',mirror:'examples/jsm/objects/Reflector',room:'examples/jsm/environments/RoomEnvironment',glb:'examples/jsm/exporters/GLTFExporter'}))src[name]=Buffer.from(read(prefix+file+'.js').replaceAll('./three.core.js','core')).toString('base64')
let html=read('src/rooms/bathroom/index.html').replace('<link rel="stylesheet" href="scene.css">',()=>'<style>'+read('src/rooms/bathroom/scene.css')+'</style>').replace('/*LIB*/',JSON.stringify(src)).replace('/*SCENE*/',()=>read('src/rooms/bathroom/scene.js').replace('/*SYSTEMS*/',()=>read('src/rooms/bathroom/systems.js')).replace('/*ACTIONS*/',()=>read('src/rooms/bathroom/actions.js'))).replace('TILE_DATA',b64('assets/textures/bathroom/pamesa-erding-pearl.jpg'))
html=html.replace('WASH_DATA',b64('assets/textures/bathroom/dreame-l9-w1.png')).replace('DRY_DATA',b64('assets/textures/bathroom/dreame-l9-d1.png'))
html=html.replace("PURA_DATA",b64("assets/models/bathroom/gsi-pura.bin"))
html=html.replace('DECOR_DATA',b64('assets/textures/bathroom/woodeco.png'))
const woodOptions=JSON.parse(read('src/rooms/bathroom/wood-options.json')).map(option=>{
 const root='assets/textures/bathroom/egger/'+option.id
 return {
  ...option,
  texture:'data:image/jpeg;base64,'+b64(root+'.jpg'),
  thumbnail:'data:image/jpeg;base64,'+b64(root+'-swatch.jpg')
 }
})
html=html.replace('/*WOOD_OPTIONS*/ []',()=>JSON.stringify(woodOptions))
const materials=new Map(loadMaterials().map(item=>[item.id,item]))
const refs={}
for(const id of new Set(Object.values(loadObjects()).flatMap(object=>object.refs))){
 const item=materials.get(id),sample=samplePath(item)
 refs[id]={description:item.description,article:item.article,url:item.catalogUrl,photo:sample&&'data:image/jpeg;base64,'+b64(sample)}
}
html=html.replace('/*OBJECTS*/ {}',()=>JSON.stringify(loadObjects())).replace('/*REFS*/ {}',()=>JSON.stringify(refs))
fs.writeFileSync('dist/bathroom/index.html',html)

fs.copyFileSync('node_modules/three/LICENSE','dist/bathroom/three-license.txt')
