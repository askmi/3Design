// The whole flat as a model without its ceiling: which walls stand, which are cut low, and the light caps on their cuts.
// The camera, turning and zoom are those of the 3D plan of the bathroom in scene.js. Metres: x to the west wall, y up, z to the window of the bedroom.
import * as T from 'three'
// From above everything over sight is cut away.
export const sight=2.2
const full=2.6,low=.10,under=-.10,slab=.004
// The middle of a room and of the whole flat: where the first frame looks.
export const centres={hall:[.95,1.9],bedroom:[.85,5.3],flat:[-1.25,3.0]}
export const limits=[-5,2.5,-1.7,7.8]
// top: footprints of the cut, up to the faces of the finish. body: what closes the wall from outside. over: the wall above a door, from this height.
// holds: everything of the rooms that stands in this area belongs to the wall and goes with it. bath: the side of the bathroom.
// cut: is the wall in the way? x and z: where the camera is, room: the room one looks at.
const walls=[
 {top:[[2.419,2.60,-.79,7.83]],body:[[2.55,2.60,-.79,7.83]],holds:[[2.05,2.62,-.69,2.9],[2.05,2.62,3.6,7.66],[2.41,2.62,2.94,7.76]],cut:x=>x>0},
 {top:[[1.04,2.419,-.79,-.687]],body:[[1.04,1.301,-.79,-.755],[2.289,2.55,-.79,-.755]],over:[[1.301,2.289,-.79,-.755,2.19]],holds:[[1.0,2.62,-.8,-.6]],cut:(x,z)=>z<0},
 {bath:'S',top:[[-1.053,.219,-1.794,-1.402],[.002,.219,-1.402,-.912],[.219,1.04,-1.012,-.912],[.002,.913,-.912,-.601]],lows:[[-1.053,.219,-1.794,-1.694],[.119,.219,-1.694,-.912],[.219,1.04,-1.012,-.912]],
  body:[[-1.053,.219,-1.794,-1.70],[.125,.219,-1.70,-.918],[.219,1.04,-1.012,-.918]],cut:(x,z)=>z<0},
 {bath:'E',top:[[.913,1.0755,-.912,.097],[.913,1.0755,.803,1.606]],body:[[.945,1.045,-.912,.090],[.945,1.045,.810,1.60]],over:[[.913,1.0755,.097,.803,2.30]],holds:[[.93,1.085,-.69,1.615]],cut:(x,z,room)=>x<0||room!=='hall'},
 {bath:'W',top:[[-1.053,-.913,-1.42,1.45]],body:[[-1.03,-.945,-1.42,1.45]],holds:[[-1.08,-1.02,-1.45,1.455]],cut:()=>true},
 {bath:'N',top:[[-1.053,1.0755,1.45,1.606]],body:[[-1.04,1.05,1.48,1.59]],holds:[[-1.08,1.085,1.44,1.95]],bend:true,cut:(x,z)=>z<0},
 {top:[[-5.1,-1.053,-1.5,-1.40]],body:[[-5.1,-1.053,-1.5,-1.425]],holds:[[-5.1,-1.03,-1.5,-1.35]],cut:(x,z)=>z<0},
 {top:[[-5.10,-4.98,-1.5,3.36]],holds:[[-5.2,-4.95,-1.5,3.36]],cut:x=>x<0},
 {top:[[-5.10,-3.59,3.24,3.36]],holds:[[-5.08,-3.58,3.2,3.36]],cut:(x,z)=>z>0},
 // The wall by the balcony, then the one between the hallway and the bedroom with the wardrobes of both.
 {top:[[-3.63,-2.032,2.897,3.2],[-1.182,-.996,2.897,3.2]],body:[[-3.6,-2.05,2.93,3.19],[-1.165,-1.0,2.93,3.19]],over:[[-2.032,-1.182,2.897,3.2,2.295]],holds:[[-3.64,-.99,2.85,3.35]],cut:(x,z)=>z>0},
 {top:[[-.996,-.735,2.897,3.0125],[.049,.24,2.897,3.0125],[.215,1.325,2.897,2.945]],lows:[[-.996,-.735,2.897,3.0125],[.049,2.419,2.897,3.0125]],body:[[-.99,-.75,2.93,2.999],[.065,.20,2.93,2.999]],over:[[-.743,.057,2.897,3.0125,2.284]],
  holds:[[-1.01,2.45,2.85,3.62]],cut:(x,z,room)=>room==='bedroom'?z<0:z>0},
 {top:[[-1.182,-.823,3.2,3.575],[-1.182,-.823,4.416,6.419],[-1.182,-.996,6.419,7.76],[-.996,-.823,3.0125,3.2]],body:[[-1.182,-1.01,3.2,3.575],[-1.182,-1.01,4.416,7.76]],over:[[-1.182,-.823,3.575,4.416,2.30]],holds:[[-1.25,-.76,2.95,7.76]],cut:x=>x<0},
 {top:[[-1.182,2.60,7.66,7.78]],holds:[[-1.1,2.6,7.62,7.78]],cut:(x,z)=>z>0}
]
// root: the hallway and the bedroom, parts: the ids of their meshes. outside and cap: its two materials of the plan.
export function buildFlat({root,parts,outside,cap,shadow}){
 const group=new T.Group();group.visible=false;group.name='Срез стен'
 const add=(geometry,material,x=0,y=0,z=0)=>{const o=new T.Mesh(geometry,material);o.position.set(x,y,z);group.add(o);return o}
 const block=([x0,x1,z0,z1],y0,y1,material=outside)=>{
  const o=add(new T.BoxGeometry(x1-x0,y1-y0,z1-z0),material,(x0+x1)/2,(y0+y1)/2,(z0+z1)/2)
  if(material===outside)o.geometry.setAttribute('color',new T.Float32BufferAttribute([.84,.96,1,.6,.90,.78].flatMap(shade=>Array(12).fill(shade)),3))
  return o
 }
 const pieces=walls.map(({top,lows=top,body=[],over=[],bend})=>{
  const high=[...top.map(at=>block(at,full,full+slab,cap)),...body.map(at=>block(at,under,full)),...over.flatMap(([a,b,c,d,y])=>[block([a,b,c,d],full,full+slab,cap),block([a+.02,b-.02,c+.03,d-.03],y,full)])]
  // The rounded corner of the wardrobe is a hollow column, its cut is closed too.
  if(bend){const o=new T.Shape();o.moveTo(.7455,-1.61);o.lineTo(1.0755,-1.61);o.absarc(.7455,-1.61,.33,0,-Math.PI/2,true);high.push(add(new T.ShapeGeometry(o,24).rotateX(-Math.PI/2),cap,0,full+slab,0))}
  return {high,sheet:top.map(at=>block(at,sight-.012,sight-.004,cap)),low:lows.flatMap(at=>[block(at,under,low),block(at,low,low+slab,cap)])}
 })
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
 const inner=o=>/^Внутри/.test(o.name)||o.name==='Одежда на штанге'||parts.get(o)==='bed-wardrobe-inside',goods=[],darks=[]
 let known=0
 function collect(){
  if(known===root.children.length)return
  known=root.children.length;goods.length=darks.length=0
  root.traverse(o=>{if(o.name==='Темнота за створками')darks.push(o);else if(inner(o)&&o!==root)goods.push(o)})
 }
 return {
  group,
  // x, z: the direction of the camera, undefined for the view from above. Returns the sides of the bathroom that go.
  cut(room,x,z){
   this.show();group.visible=true
   const gone=walls.map(wall=>x!==undefined&&wall.cut(x,z,room))
   const above=x===undefined
   pieces.forEach(({high,low,sheet},i)=>{for(const o of high)o.visible=!above&&!gone[i];for(const o of sheet)o.visible=above;for(const o of low)o.visible=gone[i]})
   for(const o of root.children){const own=where(o);if(own===-3||gone[own]){if(o.visible)hidden.add(o);o.visible=false}}
   this.inside()
   return walls.flatMap(({bath},i)=>bath&&gone[i]?[bath]:[])
  },
  // Doors show and hide things as they move, so this runs before every frame.
  inside(){for(const o of hidden)o.visible=false;collect();for(const o of goods){const own=o.parent===root?where(o):-1;if(own<0||!pieces[own].low[0].visible)o.visible=true}for(const o of darks)o.visible=false},
  show(){for(const o of hidden)o.visible=true;hidden.clear()},
  leave(){this.show();group.visible=false}
 }
}
