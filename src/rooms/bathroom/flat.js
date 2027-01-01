// The whole flat as a model without its ceiling: which walls stand, which are cut low, and the light caps on their cuts.
// The camera, turning and zoom are those of the 3D plan of the bathroom in scene.js. Metres: x to the west wall, y up, z to the window of the bedroom.
import * as T from 'three'
import {closetOpen} from '../bedroom/light.js'
// From above everything over sight is cut away.
export const sight=2.2
const full=2.6,low=.10,under=-.10,slab=.004
// The middle of a room and of the whole flat: where the first frame looks.
export const centres={hall:[.95,1.9],bedroom:[.85,5.3],living:[-3.05,.85],flat:[-1.25,3.0]}
export const limits=[-5,2.5,-1.8,7.8]
// top: footprints of the cut, up to the faces of the finish. body: what closes the wall from outside. over: the wall above a door, from this height.
// holds: everything of the rooms that stands in this area belongs to the wall and goes with it. bath: the side of the bathroom.
// clad: the black front on it. cut: is the wall in the way? x and z: where the camera is, room: the room one looks at.
const walls=[
 {top:[[2.419,2.60,-.79,7.83]],body:[[2.55,2.60,-.79,7.83]],holds:[[2.05,2.62,-.69,2.9],[2.05,2.62,3.6,7.66],[2.41,2.62,2.94,7.76]],cut:x=>x>0},
 {top:[[1.04,2.419,-.79,-.687]],body:[[1.04,1.301,-.79,-.755],[2.289,2.55,-.79,-.755]],over:[[1.301,2.289,-.79,-.755,2.19]],holds:[[1.0,2.62,-.8,-.6]],cut:(x,z)=>z<0},
 {bath:'S',top:[[-1.053,.219,-1.794,-1.402],[.002,.219,-1.402,-.912],[.219,1.04,-1.012,-.912],[.002,.913,-.912,-.601]],lows:[[-1.053,.219,-1.794,-1.694],[.119,.219,-1.694,-.912],[.219,1.04,-1.012,-.912]],
  body:[[-1.053,.219,-1.794,-1.70],[.125,.219,-1.70,-.918],[.219,1.04,-1.012,-.918]],cut:(x,z)=>z<0},
 {bath:'E',top:[[.913,1.0755,-.912,.097],[.913,1.0755,.803,1.606]],body:[[.945,1.045,-.912,.090],[.945,1.045,.810,1.60]],over:[[.913,1.0755,.097,.803,2.30]],holds:[[.93,1.085,-.69,1.615]],cut:(x,z,room)=>x<0||room!=='hall'},
 {bath:'W',top:[[-1.053,-.913,-1.42,1.45]],body:[[-1.03,-.945,-1.42,1.45]],holds:[[-1.08,-1.02,-1.45,1.455]],cut:()=>true},
 {bath:'N',top:[[-1.053,1.0755,1.45,1.606]],body:[[-1.04,1.05,1.48,1.59]],holds:[[-1.08,1.085,1.44,1.95]],bend:true,cut:(x,z)=>z<0},
 // The wall of the sofa with the niche of the shelves at the window: the shelves go with it.
 {top:[[-3.673,-1.053,-1.5,-1.40],[-3.773,-3.673,-1.80,-1.40],[-4.98,-3.773,-1.80,-1.704]],body:[[-3.68,-1.053,-1.5,-1.425],[-3.75,-3.68,-1.79,-1.425],[-4.98,-3.75,-1.79,-1.725]],holds:[[-5.1,-1.03,-1.85,-1.35]],cut:(x,z)=>z<0},
 {top:[[-5.10,-4.98,-1.80,3.36]],holds:[[-5.2,-4.95,-1.85,3.36]],cut:x=>x<0},
 {top:[[-5.10,-3.59,3.24,3.36]],holds:[[-5.08,-3.58,3.2,3.36]],cut:(x,z)=>z>0},
 // The wall by the balcony, then the one between the hallway and the bedroom. The double wardrobe next to it never goes, see below.
 {top:[[-3.63,-2.032,2.897,3.2],[-1.182,-.996,2.897,3.2]],body:[[-3.6,-2.05,2.93,3.19],[-1.165,-1.0,2.93,3.19]],over:[[-2.032,-1.182,2.897,3.2,2.295]],holds:[[-3.64,-.99,2.66,3.35]],clad:[[-3.62,-2.032,3.2,3.222]],cut:(x,z)=>z>0},
 {top:[[-.996,-.735,2.897,3.0125],[.049,.24,2.897,3.0125]],body:[[-.99,-.75,2.93,2.999],[.065,.20,2.93,2.999]],over:[[-.743,.057,2.897,3.0125,2.284]],
  holds:[[-1.01,.245,2.85,3.62]],cut:(x,z,room)=>room==='bedroom'?z<0:z>0},
 {top:[[-1.182,-.823,3.2,3.575],[-1.182,-.823,4.416,6.419],[-1.182,-.996,6.419,7.76],[-.996,-.823,3.0125,3.2]],body:[[-1.182,-1.01,3.2,3.575],[-1.182,-1.01,4.416,7.76]],over:[[-1.182,-.823,3.575,4.416,2.30]],holds:[[-1.25,-.76,2.95,7.79]],clad:[[-1.207,-1.182,3.222,3.575],[-1.207,-1.182,4.416,7.78]],cut:x=>x<0},
 {top:[[-1.182,2.60,7.66,7.78]],holds:[[-1.1,2.6,7.62,7.78]],cut:(x,z)=>z>0}
]
// The double wardrobe: one box, its left half opens to the bedroom, the right one to the hallway. In the 3D plan the back that faces the camera
// is cut at this height, so both halves show what is in them from every side. The glass of the bedroom is clear there.
const backs=1.12,double={bedroom:[.24,1.319,2.897,2.945],hall:[1.319,2.419,3.51,3.535]}
const rims=[[.201,.237,2.945,3.60],[1.3,1.3245,2.945,3.535],[2.405,2.419,2.92,3.535]]
// root: the hallway and the bedroom, parts: the ids of their meshes. outside and cap: its two materials of the plan.
export function buildFlat({root,parts,outside,cap,shadow}){
 const group=new T.Group();group.visible=false;group.name='Срез стен'
 const add=(geometry,material,x=0,y=0,z=0)=>{const o=new T.Mesh(geometry,material);o.position.set(x,y,z);group.add(o);return o}
 const block=([x0,x1,z0,z1],y0,y1,material=outside)=>{
  const o=add(new T.BoxGeometry(x1-x0,y1-y0,z1-z0),material,(x0+x1)/2,(y0+y1)/2,(z0+z1)/2)
  if(material===outside)o.geometry.setAttribute('color',new T.Float32BufferAttribute([.84,.96,1,.6,.90,.78].flatMap(shade=>Array(12).fill(shade)),3))
  return o
 }
 // The black front of the balcony stays on the cut walls too.
 const front=root.getObjectByName('Алюкобонд').material
 const pieces=walls.map(({top,lows=top,body=[],over=[],clad=[],bend})=>{
  const high=[...top.map(at=>block(at,full,full+slab,cap)),...body.map(at=>block(at,under,full)),...over.flatMap(([a,b,c,d,y])=>[block([a,b,c,d],full,full+slab,cap),block([a+.02,b-.02,c+.03,d-.03],y,full)])]
  // The rounded corner of the wardrobe is a hollow column, its cut is closed too.
  if(bend){const o=new T.Shape();o.moveTo(.7455,-1.61);o.lineTo(1.0755,-1.61);o.absarc(.7455,-1.61,.33,0,-Math.PI/2,true);high.push(add(new T.ShapeGeometry(o,24).rotateX(-Math.PI/2),cap,0,full+slab,0))}
  return {high,sheet:top.map(at=>block(at,sight-.012,sight-.004,cap)),low:[...lows.flatMap(at=>[block(at,under,low),block(at,low,low+slab,cap)]),...clad.map(at=>block(at,under,low,front))]}
 })
 // Backs of the double wardrobe: whole and cut, then the light rims of its sides and two clear leaves in place of the tinted glass.
 const box=Object.fromEntries(Object.entries(double).map(([side,at])=>[side,{high:[block(at,full,full+slab,cap)],low:[block([at[0],at[1],at[2],side==='hall'?3.524:at[3]],under,backs),block(at,backs,backs+slab,cap)]}])),edges=rims.map(at=>block(at,full,full+slab,cap)),sheet=rims.concat(Object.values(double)).map(at=>block(at,sight-.012,sight-.004,cap))
 const clear=new T.MeshBasicMaterial({name:'Прозрачное стекло плана',color:0x4a4038,transparent:true,opacity:.13,depthWrite:false,side:T.DoubleSide})
 const leaves=[[.234,1.317,3.567],[1.322,2.403,3.602]].map(([a,b,z])=>{const o=add(new T.PlaneGeometry(b-a,full-.064),clear,(a+b)/2,full/2-.005,z);parts.set(o,'bed-wardrobe');return o})
 let pieceOf,facing // the parts of the wardrobe that make way, and the side of the camera: bedroom, hall or undefined from above
 function wardrobe(){
  if(!pieceOf||!pieceOf.glass){
   pieceOf={}
   root.traverse(o=>{
    if(o.name==='Рама полотна у двери')pieceOf.moving=o
    else if(o.name==='Ореховая панель')pieceOf.walnut=o
    else if(o.name==='Задняя стенка'&&parts.get(o)==='bed-wardrobe-inside')pieceOf.back=o
    else if(o.name==='Дымчатое стекло')pieceOf.glass=o
    else if(o.isMesh&&parts.get(o)==='hall-bedroom-wardrobe'){const {min,max}=part.setFromObject(o);if(min.z>3.5&&max.z<3.53&&max.x-min.x>1)pieceOf.board=o;else if(min.y>2.4&&max.x-min.x>1&&max.z-min.z>.3)pieceOf.lid=o}
    else if(o.name==='Крашеная стена'){const {min}=part.setFromObject(o);if(min.x>.2)pieceOf.paint=o}
   })
   // The walnut behind the glass is cut with the back of the hallway half.
   if(pieceOf.walnut&&!pieceOf.low){const o=pieceOf.low=new T.Mesh(pieceOf.walnut.geometry,pieceOf.walnut.material);o.position.copy(pieceOf.walnut.position);o.scale.y=backs/(full-.002);o.position.y=backs/2;parts.set(o,'bed-wardrobe-inside');group.add(o);box.hall.low.push(o)}
  }
  const gone=facing?[pieceOf.glass,pieceOf.lid,...facing==='bedroom'?[pieceOf.walnut,pieceOf.board]:[pieceOf.back,pieceOf.paint]]:[]
  for(const o of gone)if(o){hidden.add(o);o.visible=false}
  for(const [side,{high,low}] of Object.entries(box)){const cut=Boolean(facing)&&side!==facing;for(const o of high)o.visible=Boolean(facing)&&!cut;for(const o of low)o.visible=cut}
  for(const o of edges)o.visible=Boolean(facing);for(const o of sheet)o.visible=!facing;for(const o of leaves)o.visible=Boolean(facing)
  if(pieceOf.moving)leaves[0].position.x=.7755+pieceOf.moving.position.x
  closetOpen.value=1
 }
 shadow.position.y=under-.004;group.add(shadow)
 // Nobody sees these from above: ceilings, the view, the front of the house, the landing.
 const hidden=new Set(),place=new Map(),size=new T.Box3(),part=new T.Box3()
 function where(o){
  if(place.has(o))return place.get(o)
  size.makeEmpty();o.updateMatrixWorld(true)
  o.traverse(m=>{if(!m.isMesh)return;if(m.isInstancedMesh){m.computeBoundingBox();part.copy(m.boundingBox)}else{m.geometry.boundingBox??m.geometry.computeBoundingBox();part.copy(m.geometry.boundingBox)}size.union(part.applyMatrix4(m.matrixWorld))})
  const {min,max}=size
  let own=-1
  if(size.isEmpty())own=-2
  else if(min.y>2.55||max.y>2.9||max.z<-.7&&min.z<-1.5&&min.x>1||max.x>2.9)own=-3
  else if(max.y>.002)own=walls.findIndex(({holds=[]})=>holds.some(([a,b,c,d])=>min.x>=a&&max.x<=b&&min.z>=c&&max.z<=d))
  if(own!==-2)place.set(o,own)
  return own
 }
 // Wardrobes are seen inside: goods show whatever the doors do, the dark sheets behind the seams do not.
 const inner=o=>/^Внутри/.test(o.name)||o.name==='Одежда на штанге'||parts.get(o)==='bed-wardrobe-inside',goods=[],darks=[],high=[],lids=[]
 let known=0
 function collect(){
  if(known===root.children.length)return
  known=root.children.length;goods.length=darks.length=high.length=lids.length=0
  root.traverse(o=>{if(o.userData.above)high.push(o);if(o.userData.lid)lids.push(o);if(o.name==='Темнота за створками')darks.push(o);else if(inner(o)&&o!==root)goods.push(o)})
 }
 return {
  group,
  // x, z: the direction of the camera, undefined for the view from above. Returns the sides of the bathroom that go.
  cut(room,x,z){
   this.show();group.visible=true;facing=x===undefined?undefined:z>0?'bedroom':'hall'
   const gone=walls.map(wall=>x!==undefined&&wall.cut(x,z,room))
   const above=x===undefined
   pieces.forEach(({high,low,sheet},i)=>{for(const o of high)o.visible=!above&&!gone[i];for(const o of sheet)o.visible=above;for(const o of low)o.visible=gone[i]})
   for(const o of root.children){const own=where(o);if(own===-3||gone[own]){if(o.visible)hidden.add(o);o.visible=false}}
   // The wall units and the frame of the kitchen go for the view from above and from their back, the worktop stays in sight.
   collect();if(above||x>0)for(const o of high){if(o.visible)hidden.add(o);o.visible=false}
   for(const o of lids)o.visible=above||x>0
   this.inside()
   return walls.flatMap(({bath},i)=>bath&&gone[i]?[bath]:[])
  },
  // The doors of the hallway half stand open to their side in the plan, unless somebody closes them.
  open:['hall-bedroom-wardrobe'],
  // Doors show and hide things as they move, so this runs before every frame.
  inside(){for(const o of hidden)o.visible=false;collect();for(const o of goods){const own=o.parent===root?where(o):-1;if(own<0||!pieces[own].low[0].visible)o.visible=true}for(const o of darks)o.visible=false;wardrobe()},
  show(){for(const o of hidden)o.visible=true;hidden.clear();for(const o of lids)o.visible=false},
  leave(){this.show();group.visible=false}
 }
}
