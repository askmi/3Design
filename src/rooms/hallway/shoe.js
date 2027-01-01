// The niche for shoes by the entrance: five pairs of EU 42 stand upright on their heels, soles to the back wall.
// The tray lies on the floor and turns up into a rim of 50 mm in the plane of the wall. Over the shoes there is room to lift them across the rim.
// The shoes themselves — scripts/blender/wardrobe.py: laces, tongue, dark lining, stitching, welt.
import * as T from 'three'
import {mirrored} from './wardrobe.js'
// c: floor of the niche, face: its front, deep: its back, l…r: between its sides.
export function buildShoes({kit,mesh,box,inside,metal,c,face,deep,l,r}){
 const tray=.002,rim=.050,row=['white','graphite','derby','suede','black'],wide=(r-l)/row.length
 box(face,deep,c-.0025,c-.0025+tray,l,r,metal,'Поддон для обуви');box(face,face+tray,c-.0025,c+rim,l,r,metal,'Борт поддона',.0006)
 row.forEach((name,k)=>{
  const shape={graphite:'suede',black:'white'}[name]??name
  for(const side of [-1,1])inside('Пара обуви',()=>{
   for(const o of kit.thing(mesh,shape,'Обувь',name,side<0?mirrored:undefined))o.position.set(deep-.0015,c+.001,l+wide*(k+.5)+side*.0535)
  })
 })
}
