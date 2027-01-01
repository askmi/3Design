// The kitchen and living room beside the hallway, in the same coordinates: x to the entrance, y up, z to the bedroom.
// The walls, the floor and the windows are built with the hallway, so the passage never shows emptiness. The kitchen and the furniture load on the way there.
import * as T from 'three'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import {level} from '../hallway/light.js'
import {inLiving,shelving,stone,cove} from './light.js'
const pi=Math.PI
let options,kit,coming
// What the page gives the room before the hallway is built, as in src/rooms/bedroom/bedroom.js.
export const setup=given=>{options=given}
export const furnish=()=>coming??=(async()=>{const {furnish}=await import('./furniture.js');return furnish({kit:{...kit,parts:options.parts,texture:options.texture},files:options.files,changed:options.changed,card:options.card})})().catch(error=>{coming=undefined;throw error})

// One mesh from boxes [x0, x1, y0, y1, z0, z1]; turn: about the upright line through its middle.
const block=(list,turn=0)=>mergeGeometries(list.map(([x0,x1,y0,y1,z0,z1])=>new T.BoxGeometry(x1-x0,y1-y0,z1-z0).rotateY(turn).translate((x0+x1)/2,(y0+y1)/2,(z0+z1)/2)))
export function buildLiving(given){
 kit=Object.assign(given,{faucet:options.faucet})
 const {root,mesh,box,as,floor,windows,backdrop,materials,top,back,kitchen}=kit,L=-5.04,S=-1.4,deep=shelving.z[0],side=shelving.x[1],glass=back+.4,pier=stone.x[0]
 const own=Object.fromEntries(['paint','ceiling','maple','frame'].map(name=>{const {color,map,bumpMap,bumpScale,roughness,metalness}=materials[name];return [name,inLiving(Object.assign(new T.MeshStandardMaterial({color,map,bumpMap,bumpScale,roughness,metalness}),{name:materials[name].name+' • гостиная'}),{shell:true})]}))
 kit.own=own
 // The tape in the curtain niche has the colour of the tape when it burns, by day it is a dull strip that one does not see.
 const opal=Object.assign(materials.tape.clone(),{name:'Лента окна гостиной',userData:{day:[.30,.29,.27],night:materials.tape.color.toArray()}})
 // The end of the shelf unit at the glass: seen from outside and on the plan, in the bronze of its frame.
 const edge=inLiving(Object.assign(new T.MeshStandardMaterial({color:0x4b3a2d,roughness:.36,metalness:.8}),{name:'Бронза стеллажа'}))
 const from=root.children.length
 // The floor goes on from the hallway plank by plank, only the light on it changes.
 as('hall-floor',()=>{const before=root.children.length;floor(L,kitchen,S,back);floor(L,pier+.015,back,glass);floor(L,side,deep,S);for(const o of root.children.slice(before))if(o.material===materials.maple)o.material=own.maple})
 as('liv-ceiling',()=>{
  // A curtain niche 160 mm wide and 130 mm deep runs in the ceiling along the glass wall and on along the short window, sharp edged, in the paint of the ceiling.
  const {x:g0,wide,deep:rise,end}=cove,n=g0+wide,g1=cove.z[1],m=g1-wide,up=top+rise,ceil=(x0,x1,z0,z1)=>[x0,x1,top,top+.05,z0,z1]
  mesh(block([ceil(n,kitchen,S,back),ceil(n,end,back,m),ceil(end,kitchen,back,glass),ceil(L,side,deep-.02,S),
   [L-.03,n,up,up+.02,S-.02,g1+.03],[n,end+.02,up,up+.02,m,g1+.03],
   [n,n+.02,top+.05,up,S,m],[n,end,top+.05,up,m-.02,m],
   [L-.03,L,top,up,S,g1],[L-.03,end,top,up,g1,g1+.03],[L,n,top,up,S-.02,S],[end,end+.02,top+.05,up,m,g1]]),own.ceiling,0,0,0,'Потолок гостиной')
  // Two thin white rails for the curtains at the top of the niche.
  const rail=inLiving(Object.assign(new T.MeshStandardMaterial({color:0xd9d6d0,roughness:.75}),{name:'Карниз штор'}))
  mesh(block([.055,.108].flatMap(d=>[[L+d-.009,L+d+.009,up-.016,up,S+.01,g1-d+.009],[L+d+.009,end-.005,up-.016,up,g1-d-.009,g1-d+.009]])),rail,0,0,0,'Карниз штор в нише')
  // The tape lies on the wall of the niche towards the room and looks at the glass: from the room it is never seen.
  mesh(block([[n-.006,n,top+.012,top+.022,S+.01,m+.006],[n,end-.01,top+.012,top+.022,m,m+.006]]),opal,0,0,0,'Лента над окном')
 })
 as('liv-walls',()=>{
  box(kitchen-.0002,kitchen+.02,0,top,S,1.45,own.paint,'Стена кухни')
  // The wall of the sofa ends at the niche of the shelves, 1267 × 304 mm.
  box(side,kitchen,0,top,S-.02,S,own.paint,'Стена дивана');box(side,side+.02,0,top,deep,S-.02,own.paint,'Щека ниши');box(L,side+.02,0,top,deep-.02,deep,own.paint,'Задняя стена ниши')
  // The end of the pier by the window is dressed in the stone of the wall, see tvwall.js.
  box(pier+.0165,pier+.045,0,top,back+.004,glass,own.paint,'Торец простенка')
 })
 as('liv-window',()=>{
  windows('z',L,S-.0,glass,4,own.frame);windows('x',glass,L,-3.62,1,own.frame)
  box(L-.004,L+.004,.061,top-.071,S+.031,glass-.031,materials.pane,'Стекло гостиной');box(L+.031,-3.651,.061,top-.071,glass-.004,glass+.004,materials.pane,'Стекло гостиной')
  box(L-.03,L+.03,0,top,deep,S-.0305,edge,'Рама за стеллажом')
 })
 backdrop()
 // --- maps in metres ---
 for(const o of root.children.slice(from))if(o.material===opal)o.onBeforeRender=()=>{const {day,night}=o.material.userData;o.material.color.setRGB(...day.map((v,i)=>night[i]+(v-night[i])*level.value))}
 root.updateMatrixWorld(true);const p=new T.Vector3(),n=new T.Vector3()
 for(const o of root.children.slice(from))if(o.material===own.paint){const {position,normal,uv}=o.geometry.attributes;for(let i=0;i<uv.count;i++){p.fromBufferAttribute(position,i).applyMatrix4(o.matrixWorld);n.fromBufferAttribute(normal,i);uv.setXY(i,(Math.abs(n.x)>.7?p.z:p.x)/.4,(Math.abs(n.y)>.7?p.z:p.y)/.4)}}
 // Where one can walk: [x0, x1, z0, z1] for the eye. blocks: furniture on the floor with the room a person needs around it, it may move.
 const blocks=kit.blocks=[]
 return {walk:[[-4.78,-1.88,-1.20,2.77],[-4.78,-1.18,2.07,2.77],[-4.78,-3.85,2.6,3.05]],blocks}
}
export const views={
 'Гостиная • Гостиная':[-1.95,1.42,2.42,-4.05,1.12,-.75,74,'straight'],
 'Гостиная • Кухня':[-4.40,1.50,-.72,-1.45,1.24,.34,62,'straight'],
 'Гостиная • ТВ-стена':[-3.10,1.50,-.08,-3.02,1.30,2.9,78,'square']
}
