// The kitchen and living room beside the hallway, in the same coordinates: x to the entrance, y up, z to the bedroom.
// The walls, the floor and the windows are built with the hallway, so the passage never shows emptiness. The kitchen and the furniture load on the way there.
import * as T from 'three'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import {level} from '../hallway/light.js'
import {inLiving,shelving,stone,cove,frame} from './light.js'
const pi=Math.PI
let options,kit,coming
// What the page gives the room before the hallway is built, as in src/rooms/bedroom/bedroom.js.
export const setup=given=>{options=given}
export const furnish=()=>coming??=(async()=>{const {furnish}=await import('./furniture.js');return furnish({kit:{...kit,parts:options.parts,texture:options.texture},files:options.files,changed:options.changed,card:options.card})})().catch(error=>{coming=undefined;throw error})

// One mesh from boxes [x0, x1, y0, y1, z0, z1]; turn: about the upright line through its middle.
const block=(list,turn=0)=>mergeGeometries(list.map(([x0,x1,y0,y1,z0,z1])=>new T.BoxGeometry(x1-x0,y1-y0,z1-z0).rotateY(turn).translate((x0+x1)/2,(y0+y1)/2,(z0+z1)/2)))
export function buildLiving(given){
 kit=given
 const {root,mesh,box,as,floor,windows,backdrop,materials,top,back,kitchen}=kit,L=-5.04,S=-1.4,deep=shelving.z[0],side=shelving.x[1],glass=back+.4,pier=stone.x[0]
 const own=Object.fromEntries(['paint','ceiling','maple','frame'].map(name=>{const {color,map,bumpMap,bumpScale,roughness,metalness}=materials[name];return [name,inLiving(Object.assign(new T.MeshStandardMaterial({color,map,bumpMap,bumpScale,roughness,metalness}),{name:materials[name].name+' • гостиная'}),{shell:true})]}))
 kit.own=own
 // The diffusers round the windows have the colour of the tape when they burn, by day they are milky strips that one hardly sees.
 const opal=Object.fromEntries([['ceiling',[.66,.64,.59]],['frame',[.11,.095,.075]]].map(([name,day])=>[name,Object.assign(materials.tape.clone(),{name:'Лента окна гостиной',userData:{day,night:materials.tape.color.toArray()}})]))
 // The end of the shelf unit at the glass: seen from outside and on the plan, in the bronze of its frame.
 const edge=inLiving(Object.assign(new T.MeshStandardMaterial({color:0x4b3a2d,roughness:.36,metalness:.8}),{name:'Бронза стеллажа'}))
 const from=root.children.length
 // The floor goes on from the hallway plank by plank, only the light on it changes.
 as('hall-floor',()=>{const before=root.children.length;floor(L,kitchen,S,back);floor(L,pier-.003,back,glass);floor(L,side,deep,S);for(const o of root.children.slice(before))if(o.material===materials.maple)o.material=own.maple})
 as('liv-ceiling',()=>{
  // A slot 32 mm wide runs in the ceiling along the glass and on along the short window: a profile of aluminium with an opal diffuser.
  const h=cove.wide/2,[p,q]=[cove.x-h,cove.x+h],[c,d]=cove.z,e=d-h,g=d+h,short=cove.end,ceil=(x0,x1,z0,z1,y=top)=>[x0,x1,y,top+.05,z0,z1]
  mesh(block([ceil(L,p,S,glass),ceil(p,q,S,c),ceil(p,q,g,glass),ceil(q,kitchen,S,back),ceil(q,short,back,e),ceil(q,short,g,glass),ceil(short,pier,back,glass),ceil(L,side,deep-.02,S),ceil(p,q,c,g,top+.014),ceil(q,short,e,g,top+.014)]),own.ceiling,0,0,0,'Потолок гостиной')
  const metal=inLiving(Object.assign(new T.MeshStandardMaterial({color:0xb4b0a9,roughness:.42,metalness:.7}),{name:'Алюминиевый профиль'})),m=.0012,lip=.004,y0=top-.0012,y1=top+.012
  // Walls of the profile inside the slot and its thin flanges on the ceiling.
  const inner=[[p,p+m,c,g],[q-m,q,c,e],[q,short,e,e+m],[p,short,g-m,g],[p,q,c,c+m],[short-m,short,e,g]],flanges=[[p-lip,p,c-lip,g+lip],[q,q+lip,c,e-lip],[q,short+lip,e-lip,e],[p,short,g,g+lip],[p,q,c-lip,c],[short,short+lip,e,g+lip]]
  mesh(block([...inner.map(([x0,x1,z0,z1])=>[x0,x1,y0,y1,z0,z1]),...flanges.map(([x0,x1,z0,z1])=>[x0,x1,y0,top-.0001,z0,z1])]),metal,0,0,0,'Профиль ленты окна')
  mesh(block([[p+m,q-m,top+.0012,top+.008,c+m,g-m],[q-m,short-m,top+.0012,top+.008,e+m,g-m]]),opal.ceiling,0,0,0,'Лента над окном')
 })
 as('liv-walls',()=>{
  box(kitchen-.0002,kitchen+.02,0,top,S,1.45,own.paint,'Стена кухни')
  // The wall of the sofa ends at the niche of the shelves, 1267 × 304 mm.
  box(side,kitchen,0,top,S-.02,S,own.paint,'Стена дивана');box(side,side+.02,0,top,deep,S-.02,own.paint,'Щека ниши');box(L,side+.02,0,top,deep-.02,deep,own.paint,'Задняя стена ниши')
  box(-3.62,pier,0,top,back,glass,own.paint,'Торец простенка')
 })
 as('liv-window',()=>{
  windows('z',L,S-.0,glass,4,own.frame);windows('x',glass,L,-3.62,1,own.frame)
  box(L-.004,L+.004,.061,top-.071,S+.031,glass-.031,materials.pane,'Стекло гостиной');box(L+.031,-3.651,.061,top-.071,glass-.004,glass+.004,materials.pane,'Стекло гостиной')
  box(L-.03,L+.03,0,top,deep,S-.0305,edge,'Рама за стеллажом')
  // Thin profiles in the frame: upright at both ends of the glass and in the corner, one more along its foot. Their diffusers look into the room.
  const dim=inLiving(Object.assign(new T.MeshStandardMaterial({color:0x2a2522,roughness:.4,metalness:.7}),{name:'Профиль ленты в раме'}))
  const {x,z,foot:y,start:s,end:e}=frame
  const bodies=[[x,x+.005,.06,2.53,s-.007,s+.007],[e-.007,e+.007,.06,2.53,z-.005,z],[x,x+.005,y-.007,y+.007,s+.007,z-.012],[x+.012,e-.007,y-.007,y+.007,z-.005,z]]
  const lights=[[x+.0048,x+.0062,.07,2.52,s-.004,s+.004],[e-.004,e+.004,.07,2.52,z-.0062,z-.0048],[x+.0048,x+.0062,y-.004,y+.004,s+.007,z-.012],[x+.012,e-.007,y-.004,y+.004,z-.0062,z-.0048]]
  // In the corner the profile stands across, its diffuser looks into the room between both windows.
  mesh(mergeGeometries([block(bodies),block([[x-.005,x+.013,.06,2.53,z-.0052,z-.0028]],-pi/4)]),dim,0,0,0,'Профиль ленты в раме')
  mesh(mergeGeometries([block(lights),block([[x+.0011,x+.0101,.07,2.52,z-.0063,z-.0049]],-pi/4)]),opal.frame,0,0,0,'Лента в раме окна')
 })
 backdrop()
 // --- maps in metres ---
 for(const o of root.children.slice(from))if(Object.values(opal).includes(o.material))o.onBeforeRender=()=>{const {day,night}=o.material.userData;o.material.color.setRGB(...day.map((v,i)=>night[i]+(v-night[i])*level.value))}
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
