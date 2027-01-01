// The niche for shoes by the entrance: three pairs of EU 42 stand on their heels, soles to the back, on a black tray behind a thin rail.
// The shoes themselves — scripts/blender/wardrobe.py: laces, tongue, dark lining, stitching, welt.
import * as T from 'three'
import {mirrored} from './wardrobe.js'
// c: floor of the niche, face: its front, deep: its back, l…r: between its sides.
export function buildShoes({kit,mesh,box,inside,metal,c,face,deep,l,r}){
 const tray=.002,wide=(r-l)/3
 box(face+.002,deep,c,c+tray,l,r,metal,'Поддон для обуви')
 // The rail: a rod of 8 mm on three posts.
 const rod=mesh(new T.CylinderGeometry(.004,.004,r-l,16).rotateX(Math.PI/2),metal,face+.010,c+.052,(l+r)/2,'Рейка для обуви')
 for(const z of [l+.012,(l+r)/2,r-.012])mesh(new T.CylinderGeometry(.0028,.0028,.052,12),metal,rod.position.x,c+.026,z,'Стойка рейки')
 ;['white','suede','derby'].forEach((name,k)=>{
  for(const side of [-1,1])inside('Пара обуви',()=>{
   for(const o of kit.thing(mesh,name,'Обувь',name,side<0?mirrored:undefined)){o.position.set(deep-.0175,c+tray+.0015,l+wide*(k+.5)+side*.0525);o.rotation.z=-.045}
  })
 })
}
