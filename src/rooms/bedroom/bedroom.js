// The bedroom behind the wall z 2.897 of the hallway, in the same coordinates: x to the west wall of the flat, y up, z to the window.
// The door with its frame, the wall towards the hallway and the wardrobe in that wall belong to src/rooms/hallway/hallway.js.
// The walls, the floor and the window are built with the hallway, so the open door never shows emptiness. Furniture comes from furniture.js on the way there.
// kit: mesh, box, as, inside, hinge, floor, windows, backdrop and grain build in the shared scene, materials are the finishes of the flat,
// mechanism, leaves, actions and toggle are for things that move.
import * as T from 'three'
import {inBedroom,lines} from './light.js'
let options,kit,coming
// What the page gives the room before the hallway is built: addresses of files, texture(), parts, changed() to draw a new frame, card(id) to open the card of a thing.
export const setup=given=>{options=given}
// Loads the furniture once. The room is empty until then.
export const furnish=()=>coming??=(async()=>{const {furnish}=await import('./furniture.js');return furnish({kit:{...kit,parts:options.parts,texture:options.texture},files:options.files,changed:options.changed,card:options.card})})().catch(error=>{coming=undefined;throw error})

export function buildBedroom(given){
 kit=given
 const {root,box,as,floor,windows,backdrop,materials,west,top,doorTop,door}=kit,x0=-.996,pier=-.823,z0=3.0,z1=7.7,recess=7.5
 const own=Object.fromEntries(['paint','ceiling','maple','frame'].map(name=>{const {color,map,bumpMap,bumpScale,roughness,metalness}=materials[name];return [name,inBedroom(Object.assign(new T.MeshStandardMaterial({color,map,bumpMap,bumpScale,roughness,metalness}),{name:materials[name].name+' • спальня'}))]}))
 // In the light of a whole window the same plank would be paler than next door.
 own.maple.color.multiplyScalar(.88)
 kit.own=own
 // The floor goes on from the hallway plank by plank, only the light on it is of this room.
 as('hall-floor',()=>{const before=root.children.length;floor(x0,west,z0,z1);for(const o of root.children.slice(before))if(o.material===materials.maple)o.material=own.maple})
 as('bed-ceiling',()=>{
  // Two slots for the lines of light, dark above.
  {const [a,b]=lines.x;let from=2.95;for(const z of [...lines.z,null]){const to=z===null?recess:z-.0205;box(x0,west,top,top+.05,from,to,own.ceiling,'Потолок спальни');if(z===null)break
   box(x0,a-.0005,top,top+.05,to,z+.0205,own.ceiling,'Потолок спальни');box(b+.0005,west,top,top+.05,to,z+.0205,own.ceiling,'Потолок спальни');box(a-.002,b+.002,top+.031,top+.035,to-.002,z+.0225,materials.seam);from=z+.0205}}
  // The niche for a curtain in front of the window.
  box(x0,west,top+.12,top+.14,recess,z1+.03,own.ceiling);box(x0,west,top+.05,top+.12,recess-.02,recess,own.ceiling);box(x0,west,top+.0025,top+.12,z1+.010,z1+.027,own.ceiling)
 })
 as('bed-walls',()=>{
  const {paint}=own
  for(const [a,b] of [[0,top],[top,top+.12]])box(west,west+.02,a,b,2.95,z1+.028,paint,'Стена спальни')
  // Opposite the bed: the pier with the balcony door, then a recess of 173 mm up to the window.
  box(x0,pier,0,top,2.9285,3.575,paint,'Стена спальни');box(x0,pier,doorTop,top,3.575,4.416,paint,'Стена спальни');box(x0,pier,0,top,4.416,6.419,paint,'Простенок спальни')
  for(const [a,b] of [[0,top],[top,top+.12]])box(x0-.02,x0,a,b,6.40,z1+.028,paint,'Стена спальни')
  box(pier,door[0],0,top,z0,z0+.012,paint,'Стена спальни');box(door[1],.2,0,top,z0,z0+.012,paint,'Стена спальни');box(...door,doorTop,top,z0,z0+.012,paint,'Стена спальни')
  // A hidden skirting: a thin dark joint over the floor.
  for(const [a,b,c,d] of [[pier-.0005,pier+.0012,4.418,6.417],[x0-.0005,x0+.0012,6.4205,z1-.035],[west-.0012,west+.0005,3.612,z1-.035]])box(a,b,.0004,.008,c,d,materials.seam,'Скрытый плинтус')
 })
 as('bed-window',()=>{windows('x',z1,x0,west,3);box(x0+.031,west-.031,.061,top-.071,z1-.004,z1+.004,materials.pane,'Стекло окна');box(x0,west,top-.0005,top+.0004,z1-.0295,z1+.0295,materials.frame)})
 backdrop(1,21,Math.PI,-.12)
 // The balcony runs along this room too: the black front stands in hallway.js, here are the reveals of the door.
 as('hall-balcony',()=>{
  const white=root.children.find(o=>o.name==='Алюкобонд').material,b=-1.182
  for(const [p,q] of [[3.560,3.5755],[4.4155,4.43]])box(b,x0-.0005,0,doorTop,p,q,white,'Откос');box(b,x0-.0005,doorTop,doorTop+.015,3.5755,4.4155,white,'Откос');box(b,x0,-.03,-.0005,3.5755,4.4155,white,'Порог балкона')
 })
 // --- maps in metres ---
 root.updateMatrixWorld(true);const p=new T.Vector3(),n=new T.Vector3()
 for(const o of root.children)if(o.material===own.paint)metres(o)
 function metres(o){const {position,normal,uv}=o.geometry.attributes;for(let i=0;i<uv.count;i++){p.fromBufferAttribute(position,i).applyMatrix4(o.matrixWorld);n.fromBufferAttribute(normal,i);uv.setXY(i,(Math.abs(n.x)>.7?p.z:p.x)/.4,(Math.abs(n.y)>.7?p.z:p.y)/.4)}}
 // Where one can walk: [x0, x1, z0, z1] for the eye, around the bed and up to the desk.
 return {walk:[[-.62,.0,3.13,4.0],[-.60,.10,3.8,6.98],[-.60,2.25,6.28,6.52],[-.80,-.16,6.20,6.98],[.60,.82,6.28,6.98],[-.60,1.85,3.82,3.98]]}
}
export const views={
 'Спальня • Кровать':[-.62,1.40,6.68,1.6,.62,4.8,72,'straight'],
 'Спальня • Шкаф':[.62,1.38,6.45,.62,1.24,3.6,72,'straight'],
 'Спальня • Окно':[-.12,1.45,3.78,1.35,1.18,7.7,72,'straight'],
 'Балкон • Балкон':[-1.56,1.50,3.62,-2.15,1.22,7.7,72,'straight'],
 'Балкон • Вид на город':[-1.60,1.55,5.10,-6,1.30,6.10,72,'straight'],
 'Балкон • Двери':[-2.34,1.50,7.20,-1.45,1.15,3.6,66,'straight']
}
