import * as T from 'three'
import {load,retry,unzip} from './src/retry.js'
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import {Reflector} from 'three/examples/jsm/objects/Reflector.js'
import {Callouts,css,drawn,flat,flowMark,halftone,inkOf,networks,panel as switchboard,paper,photo,setSheet,shade,shell,sign,signImage,signNames,slopeMark} from './src/engineering.js'
import {MeshoptDecoder} from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import {RoomLight,lit,loadLight,wideGloss} from './src/light.js'
import {views as stations} from './src/rooms/bathroom/stations.json'
// Addresses come from the build. Everything the first frame needs starts loading at once.
const files=/*FILES*/ {},texture=url=>retry(()=>new T.TextureLoader().loadAsync(url))
// The room opens with the first decor of wood-options.json.
const [defaultWood,...otherWoods]=/*WOOD_OPTIONS*/ []
const loading=Promise.all([files.tile,defaultWood.texture,files.washer,files.dryer,files.washerPrint,files.dryerPrint].map(texture)),loadingLight=loadLight(files.light)
const toiletData=load(files.toilet).then(unzip)
// Work the first frame does not show (inside of closed machines and cabinet) runs in idle time, a few milliseconds at a time.
const work=[]
function finish(){while(work.length)if(work[0].next().done)work.shift()}
function workWhenIdle(){
 const idle=window.requestIdleCallback??(run=>setTimeout(()=>run({timeRemaining:()=>8}),16))
 idle(function run(time){
  while(work.length&&time.timeRemaining()>3)if(work[0].next().done)work.shift()
  if(work.length)return idle(run)
  finish()
  // One frame with the insides puts them on the graphics card before the first opening.
  showInsides(true);R.render(scene,camera);showInsides();dirty=true;loadPhotos();openHallway().then(openAhead)
 })
}
const $=s=>document.querySelector(s), V=T.Vector3, pi=Math.PI, R=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true}), scene=new T.Scene(), camera=new T.PerspectiveCamera(72,1,.014,30)
// Reading shader logs costs about 100 ms at the start, only the checks need it.
R.debug.checkShaderErrors=location.search==='?check'
document.body.prepend(R.domElement)
// The colour table of the master scene stands in for the tone curve, see src/light.js.
R.toneMapping=T.CustomToneMapping
const roomBackground=new T.Color(0x39332f);scene.background=roomBackground
const lampPlaces=[[-.55,-.875],[-.55,.84],[.55,-.32],[.55,.84]]
const roomLight=new RoomLight(R,await loadingLight,{
 // They get light through their doors.
 shut:[
  {name:'Шкаф над унитазом',box:[[0,-1,-2],[1,3,-.58]],face:[9,9,-.58],hollow:[[.02,1.39,-2],[.925,2.61,-.60]]},
  {name:'Под столешницей',box:[[-1,-1,.80],[1,.853,2]],face:[9,9,.80],hollow:[[-.29,.30,.86],[.29,.853,1.45]]},
  {name:'Коридор',box:[[.95,-1,-2],[4,3,2]],face:[.88,9,9],hollow:[[.95,-1,-2],[4,3,2]],lamp:[1.75,2.5,.45,.2]}
 ],
 solid:[[[0,-1,-2],[1,3,-.6]],[[-1,-1,.85],[1,.916,2]]],lamps:lampPlaces.map(([x,z])=>[x,2.587,z]),strip:'Подсветка под тумбой'
})
scene.onBeforeRender=()=>roomLight.watch()
const [tileMap,startWood,...photoSet]=await loading
function tex(t){t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.MirroredRepeatWrapping;t.anisotropy=8;return t}
// A texture drawn by code; without draw it stays empty until idle work fills it.
function painted(w,h,draw,props){const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;draw?.(canvas.getContext('2d'),w,h);return Object.assign(new T.CanvasTexture(canvas),props)}
const tiled={wrapS:T.RepeatWrapping,wrapT:T.RepeatWrapping}
tex(tileMap)
// One physical scale across doors, cabinet and vanity, including their sides.
const originalWood={
 id:'woodeco',name:'Ambiente Noce Oak',code:'PS3143BW',manufacturer:'WOODECO',
 thumbnail:files.sample
}
const woodCatalog=[defaultWood,originalWood,...otherWoods]
const density=1800, atlasW=1536, atlasH=2048
function oakMap(image){
 const canvas=document.createElement('canvas');canvas.width=atlasW;canvas.height=atlasH
 const ctx=canvas.getContext('2d',{willReadFrequently:true})
 ctx.drawImage(image,0,0)
 const source=ctx.getImageData(0,0,514,684).data
 const pixels=ctx.createImageData(atlasW,atlasH),dst=pixels.data
 const smooth=t=>t*t*(3-2*t)
 const means=[0,0,0]
 for(let j=0;j<source.length;j+=4)for(let c=0;c<3;c++)means[c]+=source[j+c]/(514*684)
 // The photograph narrows towards its lower edge: straighten it once, then fit overlapping strips.
 const flat=new Float64Array(514*684*3)
 for(let row=0,at=0;row<684;row++)for(let x=0;x<514;x++){
  const u=267+(x-267)*(1.09-.00026*row)-row*.012,left=Math.floor(u),t=u-left,base=4*(row*514+left)
  for(let c=0;c<3;c++,at++)flat[at]=source[base+c]+(source[base+4+c]-source[base+c])*t
 }
 // Each of the 8 bands and 4 parts of the height takes its own cut of the photo.
 const start=(band,x,part,row)=>3*((row+(band*19+part*17)%62)%684*514+64+(band*67+33)%124+x+(band*5+part*13)%27)
 for(let y=0,to=0;y<atlasH;y++){
  const part=Math.floor(y/512),row=y%512,v=smooth(Math.min(1,row/104))
  for(let x=0;x<atlasW;x++,to+=4){
   const band=Math.floor(x/192),local=x%192,last=(band+7)%8,alpha=smooth(Math.min(1,local/45))
   const here=start(band,local,part,row),above=row<104?start(band,local,(part+3)%4,row+512):here
   const side=local<45?start(last,192+local,part,row):here,sideAbove=local<45&&row<104?start(last,192+local,(part+3)%4,row+512):side
   for(let c=0;c<3;c++){
    let value=flat[above+c]+(flat[here+c]-flat[above+c])*v
    if(local<45){const edge=flat[sideAbove+c]+(flat[side+c]-flat[sideAbove+c])*v;value=edge+(value-edge)*alpha}
    const d=value-means[c]
    dst[to+c]=means[c]+(d<0?d*.84:Math.min(11,d*.48))
   }
   dst[to+3]=255
  }
 }
 ctx.putImageData(pixels,0,0)
 const map=tex(new T.CanvasTexture(canvas));map.name='WOODECO PS3143BW'
 map.wrapS=T.MirroredRepeatWrapping;map.wrapT=T.RepeatWrapping // the pair of cabinet doors is a little wider than the sample
 return map
}
// The portrait catalogue image is approximately 2.311 m along the grain.
// Use its own aspect ratio for the width and preserve the mesh UV scale.
function catalogueMap(map){
 const height=2.311,width=height*map.image.width/map.image.height
 map.repeat.set(atlasW/density/width,atlasH/density/height)
 map.offset.set((1-map.repeat.x)/2,(1-map.repeat.y)/2)
 return tex(map)
}
const startMap=catalogueMap(startWood)
let oak // drawn from the photo of the sample when it is chosen for the first time
const woodMap=async option=>option===originalWood?oak??=oakMap((await texture(files.board)).image):catalogueMap(await texture(option.texture))
// Openings in the finish: the flush box in its wall and the drums of both machines (x, y, radius, front z).
const holeMin={value:new V(9,9,9)},holeMax={value:new V(9,9,9)},drums={value:[new T.Vector4(9,9,0,9),new T.Vector4(9,9,0,9)]}
function cutOpenings(s){
 lit(s);Object.assign(s.uniforms,{holeMin,holeMax,drums})
 s.fragmentShader='uniform vec3 holeMin,holeMax;uniform vec4 drums[2];\n'+s.fragmentShader.replace('#include <clipping_planes_fragment>',`
 if(all(greaterThan(roomPos,holeMin))&&all(lessThan(roomPos,holeMax)))discard;
 for(int i=0;i<2;i++)if(roomPos.z>drums[i].w&&roomPos.z<1.40&&distance(roomPos.xy,drums[i].xy)<drums[i].z)discard;`)
}
// Stone from one photo of a tile. A face longer than the tile meets lines where the photo is mirrored: there another place of the photo shows
// through spots of uneven shape. The darker the grain, the more it shines.
const specks={value:Object.assign(new T.Data3DTexture(new Uint8Array(32**3),32,32,32),{format:T.RedFormat,minFilter:T.LinearFilter,magFilter:T.LinearFilter,...tiled,wrapR:T.RepeatWrapping,unpackAlignment:1,needsUpdate:true})}
for(let i=0,seed=7;i<32**3;i++)specks.value.image.data[i]=(seed=seed*16807%2147483647)>>>23
function drawStone(s){
 cutOpenings(s);s.uniforms.specks=specks
 s.fragmentShader=s.fragmentShader.replace('#include <map_pars_fragment>',`#include <map_pars_fragment>
 uniform highp sampler3D specks;
 float spots(vec3 p){vec3 f=fract(p);return textureLod(specks,(floor(p)+f*f*(3.-2.*f)+.5)/32.,0.).r;}
 float cloud(vec3 p){return (spots(p)+.62*spots(p*2.+7.)+.38*spots(p*4.+13.)+.24*spots(p*8.+29.))/2.24;}`)
 .replace('#include <map_fragment>',`
 vec3 grain=texture2D(map,vMapUv).rgb;
 if(wide.x+wide.y>.5){
  vec2 far=wide*2.*abs(fract(vMapUv)-.5),other=vMapUv+.5*wide;if(wide.x<.5)other.x=1.-other.x;if(wide.y<.5)other.y=1.-other.y;
  grain=mix(grain,textureGrad(map,other,dFdx(vMapUv),dFdy(vMapUv)).rgb,smoothstep(.46,.56,max(far.x,far.y)+(cloud(roomPos*3.2)-.5)*.9));
 }
 diffuseColor.rgb*=grain;`)
 .replace('#include <roughnessmap_fragment>','float roughnessFactor=mix(.50,.60,smoothstep(.3,.7,cloud(roomPos*5.5)))+(.58-dot(grain,vec3(.2126,.7152,.0722)))*.35;')
}
function mat(color,roughness=.5,metalness=0,props={}){
 const m=new T.MeshStandardMaterial({color,roughness,metalness,...props});m.onBeforeCompile=cutOpenings;return m
}
// Laminate: a dark pore shines less than the board around it. Both numbers are measured on the frames of Cycles, where the relief of the pores takes some light.
function drawWood(s){
 lit(s)
 s.fragmentShader=s.fragmentShader.replace('#include <roughnessmap_fragment>','float roughnessFactor=mix(.62,.47,clamp((dot(diffuseColor.rgb,vec3(.2126,.7152,.0722))-.03)/.055,0.,1.));diffuseColor.rgb*=.88;')
  .replace('#include <lights_physical_fragment>','#include <lights_physical_fragment>\nmaterial.specularColorBlended*=.6;')
}
const wood=name=>{const m=wideGloss(Object.assign(new T.MeshStandardMaterial({map:startMap,bumpMap:startMap,bumpScale:.00175}),{name,onBeforeCompile:drawWood}));inFile.set(m,()=>Object.assign(new T.MeshBasicMaterial({map:m.map,color:m.color,toneMapped:false}),{name:m.name}));return m}
// Blender knows the materials of the exported file by their colour, roughness and name, so the file keeps them.
// On the screen the same things look as in its master scene: scripts/blender/bathroom.py, colours are linear.
const inFile=new Map()
function look(material,[r,g,b],roughness,metalness=0){
 const before={color:material.color.clone(),roughness:material.roughness,metalness:material.metalness}
 let built;inFile.set(material,()=>built??=Object.assign(material.clone(),before))
 if(roughness>.3&&r<.2)wideGloss(material)
 material.color.setRGB(r,g,b);return Object.assign(material,{roughness,metalness})
}
const stone=mat(0xffffff,.43,0,{map:tileMap,bumpMap:tileMap,bumpScale:.0015}),noce=wood('WOODECO PS3143BW • образец • фасады'),doorNoce=wood('WOODECO PS3143BW • образец • дверь'),shelfNoce=wood('WOODECO PS3143BW • полка'),black=mat(0x191817,.34,.37),jet=mat(0x111111,.22,.15),chrome=mat(0xeeeeee,.175,.96),dark=mat(0x302923,.65),grout=mat(0xb4a799),white=mat(0xfffaf2),amber=mat(0x38231a,.21,.18),mix=mat(0x59524a),led=new T.MeshBasicMaterial({color:0xffe4b4,colorWrite:false,depthWrite:false})
// The diodes of the strips are out of sight, as in the master scene: the eye meets only their light on the stone.
inFile.set(led,()=>new T.MeshBasicMaterial({color:led.color,toneMapped:false}))
// Opal glass of a ceiling lamp: it glows by day and is a plain pale disc when the lamp is off.
const lampGlass=new T.MeshStandardMaterial({roughness:.35,emissive:0xf6f9fb});lampGlass.color.setRGB(.62,.61,.59);inFile.set(lampGlass,()=>new T.MeshBasicMaterial({color:evening?0x5d5349:led.color,toneMapped:false}))
look(black,[.010,.010,.010],.38);look(chrome,[.80,.80,.80],.075,1);look(white,[.80,.80,.80],.9)
stone.onBeforeCompile=drawStone
const woods=[noce,doorNoce,shelfNoce]
const model=new T.Group();scene.add(model)
let g=model
// Every visible mesh belongs to an entry of objects.json.
const parts=new Map()
let part
function as(id,build){const outer=part;part=id;const result=build();part=outer;return result}
function group(name,x=0,y=0,z=0,a=0){let o=new T.Group();o.position.set(x,y,z);o.rotation.y=a;o.name=name;model.add(o);g=o;return o}
function mesh(geo,m,x,y,z){let a=new T.Mesh(geo,m);a.position.set(x,y,z);g.add(a);parts.set(a,m===led?'led-strip':part);return a}
// The share of light missing at a depth in a well, in widths of the well: its wall sees only the opening and the other walls.
const well=depth=>{const seen=(depth*depth+.5)/Math.hypot(depth,1)-depth;return 1-seen/(.6+.4*seen)}
// Things in thin gaps: little light gets there. where: only the faces turned that way or the points in that place.
function deep(mesh,share=.5,where){
 const {position,normal}=mesh.geometry.attributes,n=new V(),p=new V()
 roomLight.wear(mesh.geometry,'dim',new Float32Array(position.count).map((_,i)=>!where||where(n.fromBufferAttribute(normal,i),p.fromBufferAttribute(position,i))?share:0),1);return mesh
}
// A post on its round plate: light fades towards the corner where they meet.
function foot(plate,post){
 const radius=o=>o.geometry.parameters.radiusTop
 deep(plate,.6/(1-radius(post)/radius(plate)),(n,p)=>n.y>.7&&!p.x&&!p.z);deep(post,.6,(n,p)=>p.y<0)
}
let idx=0
function box(x,y,z,w,h,d,m=stone,r=0){
 let geo=r?new RoundedBoxGeometry(w,h,d,3,r):new T.BoxGeometry(w,h,d)
 if(m===stone){const a=geo.attributes,off=idx++*.37;for(let i=0;i<a.uv.count;i++){
 const nx=Math.abs(a.normal.getX(i)),ny=Math.abs(a.normal.getY(i))
 a.uv.setXY(i,off+(nx>.7?a.position.getZ(i):a.position.getX(i))/1.2,off*.79+(ny>.7?a.position.getZ(i):a.position.getY(i))/1.2)}}
 if(m===noce||m===doorNoce||m===shelfNoce){
  const door=m===doorNoce,vanity=m===shelfNoce,cabinet=g.name.startsWith('Инсталляция')
  const a=geo.attributes,sx=g.scale.x,sz=g.scale.z
  for(let i=0;i<a.uv.count;i++){
   const px=a.position.getX(i)*sx,py=a.position.getY(i),pz=a.position.getZ(i)*sz
   const side=Math.abs(a.normal.getX(i))>.7,cap=Math.abs(a.normal.getY(i))>.7
   const dx=side?Math.sign(a.normal.getX(i))*pz:px,dy=cap?pz:py
   const xx=dx+(cabinet&&!side?x-.4665:0), yy=dy+(cabinet?y-1.995:0)
   a.uv.setXY(i,.5+xx*density/atlasW,(door?.5:vanity?.19:.73)+yy*density/atlasH)
  }
 }
 return mesh(geo,m,x,y,z)}
function rod(x,y,z,r,h,m=black,axis='y',rt=r){let o=mesh(new T.CylinderGeometry(rt,r,h,48),m,x,y,z);if(axis==='z')o.rotation.x=pi/2;if(axis==='x')o.rotation.z=pi/2;return o}
function pipe(points,r,m=black,segments=48){return mesh(new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p=>new V(...p))),segments,r,14,false),m,0,0,0)}
// Moving things: t runs 0..1 towards target, apply(eased t) poses them.
const mechanisms={}
function mechanism(id,apply,seconds=.9,inside){mechanisms[id]={t:0,target:0,apply,seconds,inside}}
// What stands behind a closed door is not drawn. The parts from this index on move into one group.
function behind(parent,from){const o=new T.Group();o.add(...parent.children.slice(from));o.visible=false;parent.add(o);return o}
function showInsides(all=shownLayers.size>0||planView){for(const {inside,t} of Object.values(mechanisms))if(inside)inside.visible=all||t>0}
function hinge(x,y,z,meshes){
 const o=new T.Group();o.position.set(x,y,z);meshes[0].parent.add(o)
 for(const mesh of meshes){mesh.position.sub(o.position);o.add(mesh)}
 return o
}
// Surfaces inside openings use plain materials, the shared finish shader would cut them away.
const plain=(color,roughness=.6,metalness=0,props={})=>new T.MeshStandardMaterial({color,roughness,metalness,...props})
function pin(x,y,z,r=.035,lever=.071){foot(rod(x,y,z+.004,r+.013,.008,black,'z'),rod(x,y,z+.033,r,.058,black,'z'));if(lever)rod(x,y-lever*.53,z+.054,.005,lever)}
// The grout goes 5 mm on behind the corner of the room, so the gap between two walls has no pinholes.
// first: the width of the first tile of a row, whole tiles and the rest follow.
function wall(w,h,x,y,z,first=1.2){deep(box(x,y,z-.013,w+.01,h,.02,grout))
 for(let u=0,a;u<w-.002;u+=a)for(let v=a=0;v<h-.002;v+=.6){a=Math.min(u?1.2:first,w-u);let b=Math.min(.6,h-v);deep(box(x-w/2+u+a/2,y-h/2+v+b/2,z-.004,a-.0016,b-.0016,.008),.57,n=>!n.z)}}
part='ceiling'
const roof=group('Потолок')
const gun=look(mat(0x776f68,.36,.67),[.155,.149,.142],.34,1);gun.name='DeRicci • Dark Gun Metal'
// The ceiling stops 150 mm before the mirror. The mirror runs 115 mm up into the recess.
// It also stops 45 mm before the towel-rail wall and the shower wall: a floating profile with a strip hidden above its edge.
const gap=.045,westEdge=-.913+gap,showerEdge=-1.402+gap
box((westEdge+.94)/2,2.635,(1.3+showerEdge)/2,.94-westEdge,.07,1.3-showerEdge,white).name='Парящий потолок'
{
 const west=[westEdge+.005,(1.2995+showerEdge)/2,.010,1.2995-showerEdge],shower=[westEdge/2+.005,showerEdge+.005,-westEdge-.010,.010]
 for(const [x,z,w,d] of [west,shower])box(x,2.6875,z,w,.035,d,white).name='Парящий профиль'
 // The tile runs on up into the gap, half a millimetre behind the wall face and overlapping it, so the seam has no pinholes.
 const kept=idx // the slab pattern follows the order of creation, so the new pieces must not shift the others
 box(-.9185,2.6475,(1.2995-1.402)/2,.010,.115,1.2995+1.402,stone);box(-.4565,2.6475,-1.4075,.913,.115,.010,stone)
 idx=kept
 box((-.94+westEdge+.012)/2,2.710,(1.2995-1.42)/2,.94+westEdge+.012,.010,1.2995+1.42,white);box((westEdge+.025)/2,2.710,-1.379,.001-westEdge,.010,.082,white)
 box(.0055,2.6525,-1.3795,.011,.105,.045,white)
 box(westEdge-.004,2.657,(1.294+showerEdge)/2,.007,.009,1.294-showerEdge,led).name='Парящий профиль • подсветка стены с полотенцесушителем'
 box((westEdge-.007)/2,2.657,showerEdge-.004,-.007-westEdge,.009,.007,led).name='Парящий профиль • подсветка стены душа'
}
for(const side of [-1,1])box(side*.7765,2.66,1.387,.327,.12,.174,white)
box(0,2.6608,1.29,1.226,.1184,.02,white).name='Край ниши над зеркалом'
box(0,2.725,1.375,1.226,.01,.15,white).name='Верх ниши над зеркалом'
// A 40 mm lip hides the strip from the room and from the mirror.
box(0,2.603,1.315,1.2256,.006,.03,white);box(0,2.62,1.327,1.226,.04,.006,white)
box(0,2.612,1.312,1.212,.008,.012,led).name='Скрытая подсветка над зеркалом'
for(const [x,z] of lampPlaces)as('ceiling-light',()=>{rod(x,2.595,z,.057,.01,white);rod(x,2.588,z,.043,.005,lampGlass)})
part='floor-tile'
group('Пол • Erding Pearl')
deep(box(0,-.036,.425,1.826,.04,2.05,grout));deep(box(-.4565,-.036,-1.001,.913,.04,.802,grout))
// Tiles 1200 × 600 (owner): the long side runs from the towel-rail wall to the door, whole tiles start at the shower drain.
// One lengthwise joint, 287 mm to the right of the middle: the shower is 913 wide, so there is no joint in it beside the wall.
{
 const kept=idx,joint=-.913+1.2,line=.0015
 for(const [x0,x1] of [[-.913,joint],[joint,.913]])for(let from=-1.3385;from<1.45;from+=.6){
  // Beside the shower the floor ends under the WC unit.
  const shower=from<-1.3,right=shower?Math.min(x1,0):x1,to=Math.min(1.45,from+.6),start=x0<0?from:Math.max(from,-.62)
  if(right>x0&&to>start)deep(box((x0+right)/2,-.011,(start+to)/2,right-x0-line,.022,to-start-line),.65,n=>!n.y).name='Плитка пола'
 }
 idx=kept+10 // the slab pattern of everything below follows the order of creation
}
part='wall-tile'
box(.4575,1.3,-.869,.911,2.6,.038,stone)
box(.905,1.2385,-.676,.012,.300,.159,stone)
group('Боковая стена душа и колонна ≈290 мм')
box(.0485,1.3,-1.279,.093,2.6,.782)
as('wc-cabinet',()=>box(.0055,1.994,-.738,.007,1.208,.220,noce))
box(.001,1.3,-1.0014,.002,2.6,.8012,stone).name='Торец инсталляции • перепад 802 мм'
box(.016,1.24,-.672,.030,.300,.144,stone,.0009).name='Перегородка между нишами • 30 мм'
box(-.768,1.3,-1.536,.290,2.6,.268)
// Origin of the fittings. The wall with the niche runs from the column to the WC unit.
group('Душ • 913 мм',.0535,0,-1.534)
box(-.365,1.3,-.068,.623,2.6,.136)
box(-.365,.545,.065,.623,1.09,.134);box(-.365,1.995,.065,.623,1.21,.134)
box(-.365,1.384,.11,.610,.009,.012,led)
part='shower-drain'
// Alca APZ16-850: the trough is 850 × 60 mm, its flange of 910 mm lies under the tile. The grate holds a strip of the floor tile.
{
 const steel=look(mat(0xbdbcb8,.42,.45),[.58,.57,.55],.28,1),x=-.510,z=.165
 steel.name='Alca • нержавеющая сталь'
 deep(box(x,-.009,z,.847,.012,.057,black),.93).name='Пристенный трап Alca • 850 × 60 мм'
 for(const side of [-1,1]){deep(box(x,-.007,z+side*.02925,.850,.0145,.0015,steel),.8,n=>!n.y);deep(box(x+side*.42425,-.007,z,.0015,.0145,.057,steel),.8,n=>!n.y)}
 deep(box(x,-.0045,z,.839,.007,.048,steel),.8,n=>!n.y).name='Решётка под плитку'
 box(x,-.0035,z,.837,.007,.046,stone).name='Вставка трапа • Erding Pearl'
 const kept=idx
 part='floor-tile'
 for(const side of [-1,1])box(x+side*.4412,-.011,.164,.0298,.022,.0625).name='Подрезка пола у трапа'
 idx=kept
}
const startShower=g.children.length
part='overhead-shower'
// DeRicci DE-80003-MG on the arm DE-530L-SH-MG: a straight tube, a mitred corner, a thin disc. Sizes are taken from the photos.
{
 const x=-.51,y=2.295,z=.54,r=.0115
 rod(x,y,.134,.031,.004,black,'z').name='Верхний душ • розетка'
 // Both tubes end in the plane of the mitre.
 const tube=(length,m)=>{const geometry=new T.CylinderGeometry(r,r,length,48,1,true),p=geometry.attributes.position;return {geometry,p,length}}
 const across=tube(z-.134),down=tube(.058)
 across.geometry.rotateX(pi/2).translate(x,y,(z+.134)/2);down.geometry.translate(x,y-.029,z)
 for(let i=0;i<across.p.count;i++)if(across.p.getZ(i)>z-.01)across.p.setZ(i,z+across.p.getY(i)-y)
 for(let i=0;i<down.p.count;i++)if(down.p.getY(i)>y-.01)down.p.setY(i,y+down.p.getZ(i)-z)
 mesh(across.geometry,black,0,0,0).name='Верхний душ • кронштейн';mesh(down.geometry,black,0,0,0)
 rod(x,2.228,z,.0155,.022);rod(x,2.202,z,.164,.018).name='Верхний душ • лейка'
}
for(let j=1;j<7;j++)for(let i=0;i<j*6;i++)rod(-.51+.022*j*Math.sin(i*pi/3/j),2.185,.54+.022*j*Math.cos(i*pi/3/j),.0022,.003)
// DeRicci DE-530: 70 mm plates, 42 mm knobs, 100 mm pitch. Other sizes are scaled from the maker's drawing and photo.
const showerPitch=.1,centerControl=-.469,showerY=.946,showerZ=.132
function showerKnob(x,length,name,turn,id){
 const parts=[rod(x,showerY,showerZ+.00225,.035,.0045,black,'z'),rod(x,showerY,showerZ+.0205,.021,.032,black,'z'),rod(x,showerY-.020-length/2,showerZ+.0262,.004,length)]
 for(const o of parts)o.name=name
 foot(...parts)
 const lever=hinge(x,showerY,0,[parts[2]]);mechanism(id,t=>{lever.rotation.z=turn*t},.3)
}
part='shower-mixer'
// Owner: the mixer with the long lever is in the middle, the switch between the overhead and the hand shower is on the left.
showerKnob(centerControl-showerPitch,.021,'Переключатель • верхний или ручной душ',-pi/2,'shower-mode');showerKnob(centerControl,.050,'Смеситель • вода и температура',pi/4,'shower-lever')
part='hand-shower'
{
 const x=centerControl+showerPitch,y=showerY,z=showerZ,axis=z+.0525,bottom=y+.012,top=bottom+.208
 const plate=rod(x,y,z+.00225,.035,.0045,black,'z');plate.name='Ручной душ • вывод и держатель'
 foot(plate,rod(x,y,z+.0235,.0155,.038,black,'z'));rod(x,y,axis,.010,.024,black,'z');rod(x,y,z+.0665,.0155,.005,black,'z')
 rod(x,y-.0235,z+.031,.0105,.023)
 rod(x,(bottom+top)/2,axis,.012,top-bottom).name='Ручной душ • цилиндрическая лейка'
 rod(x,bottom-.010,axis,.0085,.022)
 for(let row=0;row<12;row++)for(let i=-2;i<=2;i++){
  const a=i*.27,o=rod(x+.0128*Math.sin(a),top-.022-row*.0052,axis+.0128*Math.cos(a),.0009,.0032,jet,'z')
  o.rotation.set(pi/2,0,-a)
 }
 pipe([[x,bottom-.018,axis],[x+.004,y-.07,axis+.002],[x+.036,y-.32,z+.056],[x+.042,y-.50,z+.055],[x+.030,y-.565,z+.051],[x,y-.59,z+.046],[x-.030,y-.565,z+.040],[x-.042,y-.50,z+.036],[x-.036,y-.32,z+.031],[x-.004,y-.09,z+.031],[x,y-.034,z+.031]],.0068,black,140).name='Ручной душ • шланг'
}
for(let o of g.children.slice(startShower))o.traverse(o=>{if(o.isMesh)o.material=gun})
part='wall-tile'
group('Инсталляция и шкаф • фасад 913 мм',-.01,0,-.91)
box(.4675,.545,.185,.911,1.09,.25);box(.4675,1.239,.113,.911,.298,.106)
part='wc-cabinet'
box(.4675,2.598,.17,.8825,.004,.22,dark);box(.4675,1.393,.17,.8825,.006,.22,dark)
for(const [x,w] of [[.0225,.007],[.916,.014]])box(x,1.994,.17,w,1.208,.22,dark)
{
 const [left,right]=[.23825,.69475].map(x=>box(x,1.995,.295,.4535,1.202,.03,noce,.0015))
 left.name=right.name='МДФ • фасад до угла'
 const a=hinge(.0115,0,.310,[left,box(.4665,1.995,.295,.003,1.202,.029,black)]),b=hinge(.9215,0,.310,[right])
 mechanism('wc-cabinet',t=>{a.rotation.y=-1.75*t;b.rotation.y=1.52*t})
}
box(.4665,1.382,.27,.861,.008,.011,led)
part='flush-plate'
deep(box(.4665,.95,.309,.233,.112,.006,mix),.42).name='Кнопка смыва • ось GSI'
for(const [x,w,name] of [[.4255,.145,'Большой смыв'],[.5405,.079,'Малый смыв']]){
 const button=deep(box(x,.95,.3142,w,.106,.007,stone,.0008),.8,n=>n.y>.7||(w>.1?n.x>.7:n.x<-.7)),out=button.position.z;button.name=name
 button.userData.key='key: '+name;button.userData.springs=true
 mechanism(button.userData.key,t=>{button.position.z=out-.0050*t},.10)
}
part='hygienic-shower'
// Bochmann CK-P07B by the owner's photos: the body stands 82 mm out of the wall, the holder is screwed into its side.
{
 const x=.1845,y=.728,z=.31,hx=x+.048,hz=z+.040,head=y+.100,title='Гигиенический душ'
 const matt=look(mat(0x1b1b1a,.5,.22),[.011,.011,.011],.36);matt.name='Bochmann • чёрный матовый'
 const plate=rod(x,y,z+.002,.0325,.004,matt,'z'),body=rod(x,y,z+.034,.018,.060,matt,'z')
 plate.name=title+' • розетка';body.name=title+' • корпус';foot(plate,body)
 rod(x,y,z+.0645,.0168,.002,jet,'z');rod(x,y,z+.074,.0187,.017,matt,'z').name=title+' • ручка'
 rod(x,y-.034,z+.074,.003,.036,matt)
 rod(x+.0365,y,hz,.0125,.043,matt,'x').name=title+' • держатель'
 const hand=[rod(hx,y+.039,hz,.0105,.102,matt),rod(hx,y+.0155,hz,.0128,.005,matt),
  rod(hx-.0015,head,hz,.0117,.047,matt,'x'),rod(hx-.0255,head,hz,.0128,.003,matt,'x'),rod(hx-.0272,head,hz,.0098,.0008,jet,'x')]
 hand[0].name=title+' • лейка'
 const lever=box(hx+.0265,head-.019,hz,.0035,.044,.017,matt,.0016);lever.rotation.z=.10;lever.name=title+' • рычаг'
 hand.push(rod(hx+.0235,head,hz,.0121,.004,matt,'x'),lever)
 rod(hx,y-.024,hz,.0098,.024,matt);rod(x,y-.028,z+.022,.0098,.022,matt)
 const mid=(x+hx)/2,hose=pipe([[hx,y-.034,hz],[hx,y-.12,hz],[hx-.001,y-.33,hz-.003],[mid+.016,y-.412,hz-.006],[mid,y-.430,hz-.009],[mid-.016,y-.412,hz-.012],[x+.001,y-.33,z+.025],[x,y-.12,z+.022],[x,y-.037,z+.022]],.0076,matt,800)
 hose.name=title+' • шланг'
 // The hose is corrugated, a rib every 4 mm.
 const at=hose.geometry.attributes.position,centre=new V(),v=new V()
 for(let ring=0;ring<=800;ring+=4){
  centre.set(0,0,0);for(let i=0;i<14;i++)centre.add(v.fromBufferAttribute(at,ring*15+i))
  centre.divideScalar(14)
  for(let i=0;i<15;i++){v.fromBufferAttribute(at,ring*15+i).lerp(centre,.13);at.setXYZ(ring*15+i,v.x,v.y,v.z)}
 }
 hose.geometry.computeVertexNormals()
 const swivel=hinge(hx,0,hz,hand);mechanism('hygienic-shower',t=>{swivel.rotation.y=2.42*t},.6)
}
// Factory geometry of the Pura 50, with the Ardesia colour from GSI's material selector.
const ardesia=look(mat(0x3c3c3b,.42,.035),[.017,.017,.0168],.42),seat=look(mat(0x373736,.39,.04),[.017,.017,.0168],.42)
ardesia.name='GSI • Ardesia Matt 881626';seat.name='Pura • Ardesia'
const [wcBuf]=await Promise.all([toiletData,MeshoptDecoder.ready]),wcView=new DataView(wcBuf)
part='toilet'
group('GSI Pura 881626 • 500 × 360 мм',.4565,.40,-.60)
const wcMeshes=[],wcLooks=[chrome,seat,jet,ardesia,look(mat(0x242424,.14,.06),[.034,.042,.050],.62,.5)],wcNames=['Петли','Сиденье и крышка','Буфер','Чаша Pura','Глазурь']
for(let i=4,left=wcView.getUint32(0,true);left--;){
 const [id,n,k,vertexBytes,indexBytes]=[0,4,8,12,16].map(at=>wcView.getUint32(i+at,true)),[x,y,z,scale]=[20,24,28,32].map(at=>wcView.getFloat32(i+at,true));i+=36
 const packed=new Uint8Array(n*12),index=new Uint8Array(k*4)
 MeshoptDecoder.decodeVertexBuffer(packed,n,12,new Uint8Array(wcBuf,i,vertexBytes));i+=vertexBytes
 MeshoptDecoder.decodeIndexBuffer(index,k,4,new Uint8Array(wcBuf,i,indexBytes));i+=indexBytes
 const p=new Uint16Array(packed.buffer),q=new Int16Array(packed.buffer),position=new Float32Array(3*n),normal=new Float32Array(3*n),from=[x,y,z]
 for(let v=0;v<n;v++)for(let c=0;c<3;c++){position[3*v+c]=p[6*v+c]*scale+from[c];normal[3*v+c]=q[6*v+3+c]/32767}
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.BufferAttribute(position,3));geo.setAttribute('normal',new T.BufferAttribute(normal,3))
 geo.setIndex(new T.BufferAttribute(new Uint32Array(index.buffer),1))
 wcMeshes.push(mesh(geo,wcLooks[id],0,0,0))
 wcMeshes.at(-1).name=wcNames[id]
}
{
 // The light was baked with the lid down. Under an open lid the bowl gets the light of the room above it.
 // The glaze is a little cool, so warm light does not turn its dark bottom brown.
 const {geometry,material}=wcMeshes.find(o=>o.name==='Глазурь'),{position}=geometry.attributes,{max}=new T.Box3().setFromBufferAttribute(position)
 roomLight.wear(geometry,'dim',Float32Array.from({length:position.count},(_,i)=>well((max.y-position.getY(i))/.36)),1)
 material.onBeforeCompile=s=>{cutOpenings(s);s.fragmentShader=s.fragmentShader.replace('air=openAir(roomPos)','air=openAir(roomPos+vec3(0.,.3,0.))')}
}
{
 const lid=hinge(0,.024,.063,[wcMeshes[1],wcMeshes[2]]);wcMeshes[1].name='Крышка'
 mechanism('toilet',t=>{lid.rotation.x=-1.72*t},1.1)
}
part='paper-holder'
// 155 × 560 mm flush box: paper at 700 mm, within reach when seated; the brush part starts 190 mm above the floor.
const paperHolder=group('Гигиенический бокс • 155 × 560 мм')
for(const x of [-.0765,.0765])box(x,.470,.0008,.002,.56,.0024,black)
for(const y of [.191,.6175,.749])box(0,y,.0008,.151,.002,.0024,black)
{
 const steel=plain(0x4a4744,.45,.35,{side:T.DoubleSide}),paper=plain(0xf6f1e8,.95),deep=.098
 for(const x of [-.0745,.0745])box(x,.470,-deep/2-.0003,.0015,.553,deep,steel)
 for(const y of [.1935,.6175,.7465])box(0,y,-deep/2-.0003,.1475,.0015,deep,steel)
 box(0,.470,-deep,.149,.553,.0015,steel)
 rod(0,.684,-.050,.045,.095,paper,'x').name='Рулон';rod(0,.684,-.050,.018,.097,plain(0xb9a88f),'x');rod(0,.684,-.050,.007,.146,plain(0x191817,.35,.4),'x')
 const ink=plain(0x191817,.4,.3)
 // The brush hangs on the door and swings out with it, its handle ends at the free edge of the door.
 const axis=-.041,brush=[box(0,.404,.002,.151,.424,.003,stone,.0014),
  rod(0,.254,axis,.036,.112,ink),rod(0,.3115,axis,.0375,.004,ink),rod(0,.395,axis,.0055,.17,steel),rod(0,.533,axis,.0105,.112,ink),rod(0,.590,axis,.0085,.003,steel),
  box(0,.262,-.0032,.046,.070,.0075,steel,.002),box(0,.462,-.0175,.012,.012,.036,steel,.002),box(0,.462,axis,.022,.012,.020,steel,.004)]
 for(const [i,name] of [[1,'Стакан ёршика'],[4,'Ручка ёршика'],[6,'Крепление стакана к дверце'],[8,'Держатель ручки']])brush[i].name=name
 const lower=hinge(0,.192,.002,brush)
 box(0,.6835,.002,.151,.129,.003,stone,.0014).name='Дверца бумаги • 129 мм';box(0,.734,.004,.118,.009,.006,dark,.002)
 lower.children[0].name='Дверца ёршика • 424 мм'
 box(0,.694,.009,.104,.078,.002,white).rotation.x=-.09
 // Hinged along the bottom edge, tilts towards the user by 30 degrees.
 mechanism('paper-holder',t=>{lower.rotation.x=30*pi/180*t},.7)
}
const paperHolderPlaces={toilet:[.814,-.6,0],side:[.913,-.047,-pi/2]} // the side place is under the fan switch, on its axis
function placePaperHolder(place){
 const [x,z,angle]=paperHolderPlaces[place]
 paperHolder.position.set(x,0,z);paperHolder.rotation.y=angle
 const w=.0755,deep=.1,skin=.0002
 if(angle){holeMin.value.set(x-skin,.192,z-w);holeMax.value.set(x+deep,.748,z+w)}
 else{holeMin.value.set(x-w,.192,z-deep);holeMax.value.set(x+w,.748,z+skin)}
}
placePaperHolder('side')
// A rounded plate standing on the door between z0 and z1.
function plateShape(w,h,z0,z1,corner,edge=.0008){
 const x=w/2-edge,y=h/2-edge,shape=new T.Shape()
 shape.moveTo(-x+corner,-y)
 for(const [cx,cy,from] of [[x-corner,-y+corner,-.5],[x-corner,y-corner,0],[-x+corner,y-corner,.5],[-x+corner,-y+corner,1]])shape.absarc(cx,cy,corner,from*pi,(from+.5)*pi)
 return new T.ExtrudeGeometry(shape,{depth:z1-z0-2*edge,bevelThickness:edge,bevelSize:edge,bevelSegments:3,curveSegments:6}).translate(0,0,z0+edge)
}
part='wall-tile'
const doorGroup=group('Дверь 700 и встроенный держатель',.913,0,0,-pi/2)
wall(.7,2.6,-.25,1.3,0);wall(.65,2.6,1.125,1.3,0);wall(.7,.32,.45,2.44,0)
const doorFrame=[.10,.80].map(x=>box(x,1.141,-.068,.012,2.278,.14))
doorFrame.push(box(.45,2.276,-.068,.688,.015,.14))
const oldSill=box(.45,-.01,-.0692,.70,.02,.1376)
part='door'
const doorLevers=[]
{
 const leaf=[box(.45,1.133,-.14,.70,2.28,.04,dark),box(.45,1.137,-.122,.680,2.26,.04,doorNoce,.003)]
 leaf[0].name='Скрытая дверь • основа';leaf[1].name='Скрытая дверь • ProfilDoors Invisible'
 // Morelli NEW ENGLAND MH-63-S50 BL by the maker's drawing: a fixed neck 50 × 44 mm, a lever 157 × 30 × 12 mm that turns on it.
 // The black strip on the lever snaps off: the spare key lies under it. The lock slider is on the bathroom side only.
 const metal=look(mat(0x56565a,.30,.88),[.012,.012,.012],.35),strip=mat(0x0c0c0d,.13,.2)
 const levers=as('door-handle',()=>[[-.102,1],[-.160,-1]].flatMap(([z,out])=>{
  const at=(w,h,from,to,corner)=>plateShape(w,h,Math.min(out*from,out*to),Math.max(out*from,out*to),corner)
  const neck=mesh(at(.050,.028,0,.0438,.006),metal,.745,1.012,z),lever=mesh(at(.157,.030,.044,.056,.0065).translate(-.0535,0,0),metal,.745,1.012,z)
  lever.add(mesh(at(.1532,.0262,.054,.0563,.005).translate(-.0535,0,0),strip,0,0,0))
  if(out>0)lever.add(mesh(at(.004,.007,.0415,.0445,.001).translate(-.0415,0,0),metal,0,0,0))
  return [neck,lever]
 }))
 leaf.push(...levers)
 doorLevers.push(levers[1],levers[3])
 // Hinges at the WC side, the leaf opens into the hallway: sheet 3 of the technical project.
 const door=hinge(.10,0,-.16,leaf)
 // The lever goes down first and lets the leaf go, then springs back. A closing door just snaps shut.
 const axis=new V(0,0,1),rest=[1,3].map(i=>levers[i].quaternion.clone()),press=36*pi/180
 mechanism('door',(t,opening)=>{
  const down=opening?T.MathUtils.smoothstep(t,0,.16)*(1-T.MathUtils.smoothstep(t,.34,.58)):0
  rest.forEach((q,i)=>levers[i*2+1].quaternion.setFromAxisAngle(axis,press*down).multiply(q))
  const swing=opening?T.MathUtils.clamp((t-.17)/.83,0,1):t
  door.rotation.y=1.62*swing;hall.visible=t>0&&!planView&&!hallway
 },1.45)
}
const trim=mat(0x64574d,.54)
// Keys only click: a rocker stays tilted one way or the other, a push button sinks and comes back. Nothing else reacts.
const tilt=4.6*pi/180
function rocker(key){
 const id=key.userData.key='key: '+key.name
 key.rotation.x=tilt;mechanism(id,t=>{key.rotation.x=tilt*(1-2*t)},.11)
}
// One outline around the whole block. Inside it only seams separate the plates.
function electricBlock(w,plates){
 const seam=.0012
 box(0,0,.001,w,.084,.003,trim,.001).name='Рамка'
 for(const [x,width,name] of plates){
  const key=name.startsWith('Клавиша'),plate=box(x,0,key?.0031:.0023,width-seam,.084-2*seam,key?.007:.004,stone,.0005);plate.name=name
  if(key)rocker(plate)
 }
}
part='switches'
group('Электрика • справа от двери',.913,1.091,1.016,-pi/2)
electricBlock(.221,[[-.0912,.0364,'Клавиша • основной свет'],[-.0548,.0364,'Клавиша • подсветка'],[0,.0732,'Розетка 1'],[.0732,.0732,'Розетка 2']])
for(const x of [0,.0732])for(const dx of [-.0095,.0095])rod(x+dx,0,.0043,.0026,.0006,jet,'z')
part='vent-switch'
group('Вентиляция • слева от двери',.913,1.091,-.047,-pi/2)
electricBlock(.084,[[0,.0828,'Клавиша • вентиляция']])
part='wall-tile'
const worktopHeight=.916, worktopUnderside=.852, shelfBottom=.30
group('Полотенцесушитель • 1200 мм',-.913,0,.024,pi/2)
wall(2.852,2.6,0,1.3,0)
part='heated-rail'
// Owner: the lower mounts are level with the worktop, the bars are short and close together.
const railLength=1.20,railPitch=.075,railEnd=.10,railMiddle=worktopHeight-railEnd+railLength/2
for(let x of [-1,0,1].map(i=>.006+i*railPitch)){
 for(let y of [worktopHeight,worktopHeight+railLength-2*railEnd]){rod(x,y,.035,.012,.07,chrome,'z');rod(x,y,.005,.032,.01,chrome,'z')}
 rod(x,railMiddle,.082,.019,railLength,chrome).name='Штанга 1200 мм';const hook=railMiddle+railLength/2-.193;rod(x,hook,.125,.006,.065,chrome,'z');rod(x,hook,.158,.011,.005,chrome,'z')
}
// Hand-made unglazed ceramics on the shelves: clay, desert sand and terracotta, all warm.
function drawClay(s){
 drawStone(s)
 s.fragmentShader=s.fragmentShader.replace(/vec3 grain=[^]*?diffuseColor.rgb\*=grain;/,`
 float near=1.-smoothstep(.5,1.6,length(fwidth(roomPos))*430.),speck=mix(.5,smoothstep(.26,.74,cloud(roomPos*430.)),near);
 diffuseColor.rgb*=mix(mix(.50,.70,speck),.45,.25*smoothstep(.3,.7,cloud(roomPos*26.)));`).replace(/float roughnessFactor=mix[^;]*;/,'float roughnessFactor=roughness;')
}
const clays=[0xc09a80,0xd8b698,0xa98068].map(color=>{const m=mat(color,.97,0,{map:tileMap,bumpMap:tileMap,bumpScale:.006,side:T.DoubleSide});look(m,m.color.toArray(),.88).onBeforeCompile=drawClay;return m})
const bronze=mat(0x6f5a48,.45,.7),straw=mat(0xc9a673,.9)
// shade: how much of the light its neighbours and the shelf take from it.
function vessel(x,y,z,profile,m,shade=0){
 const curve=new T.SplineCurve(profile.map(([r,h])=>new T.Vector2(r,h)))
 const points=[new T.Vector2(0,0),...curve.getPoints(profile.length*8)].map(p=>new T.Vector2(Math.max(0,p.x),Math.max(0,p.y)))
 const geometry=new T.LatheGeometry(points,64),rim=points.reduce((best,p,i)=>p.y>points[best].y?i:best,0)
 // Less light comes to the foot of a vessel.
 const dim=points.map((p,i)=>i>rim?well((points[rim].y-p.y)/points[rim].x/2):.6*Math.exp(-p.y/.006))
 roomLight.wear(geometry,'dim',Float32Array.from({length:65*points.length},(_,i)=>1-(1-dim[i%points.length])*(1-shade)),1)
 return mesh(geometry,m,x,y,z)
}
// The mirror and both shelving bays share the finished wall plane z=1.450.
const shelfDepth=.150, worktopDepth=.600, tileThickness=.0105, halfMirror=.613
const bayWidth=.913-halfMirror-tileThickness
part='wall-tile'
group('Умывальник • стена зеркала',0,0,1.45,pi)
const sill=1.1175,ceiling=2.600,shelfT=.018,pitchShelf=(ceiling-sill)/3
const mirrorTop=2.715,mirrorH=mirrorTop-sill,mirrorY=(mirrorTop+sill)/2
// Owner: one whole tile in the middle and a cut at each edge, so the joints fall under the side shelves and none is under the mirror.
{const kept=idx;wall(1.826,ceiling,0,ceiling/2,0,.313);idx=kept+10}
part='mirror'
box(0,mirrorY,.0035,1.224,mirrorH,.007,black)
const mirror=new Reflector(new T.PlaneGeometry(1.216,mirrorH-.008),{color:0x777673,textureWidth:1536,textureHeight:1536,clipBias:.001,multisample:4})
mirror.material.fragmentShader=mirror.material.fragmentShader.replace("blendOverlay( base.rgb, color )","base.rgb * 0.90")
mirror.position.set(0,mirrorY,.0076);g.add(mirror);parts.set(mirror,part)
{
 // Only the part of the room that is seen in the glass now is drawn, pixel for pixel: the reflected picture is cut to the edges of the glass on the screen.
 const draw=mirror.onBeforeRender,target=mirror.getRenderTarget(),eye=new T.PerspectiveCamera(),cut=new T.Matrix4(),corner=new V(),screen=new T.Vector4(),place=mirror.material.uniforms.textureMatrix.value
 const {width,height}=mirror.geometry.parameters
 mirror.onBeforeRender=(renderer,scene,camera)=>{
  const low=new T.Vector2(1,1),high=new T.Vector2(-1,-1),{elements}=camera.projectionMatrix;renderer.getCurrentViewport(screen)
  for(const x of [-.5,.5])for(const y of [-.5,.5]){
   corner.set(x*width,y*height,0).applyMatrix4(mirror.matrixWorld).applyMatrix4(camera.matrixWorldInverse)
   if(corner.z>-.05){low.set(-1,-1);high.set(1,1)}else{corner.applyMatrix4(camera.projectionMatrix);low.min(corner);high.max(corner)}
  }
  const [x0,x1,y0,y1]=[low.x-6/screen.z,high.x+6/screen.z,low.y-6/screen.w,high.y+6/screen.w].map(v=>T.MathUtils.clamp(v,-1,1))
  if(x1<=x0||y1<=y0)return
  // Left and right change places in the reflection, a shifted frame stays shifted the same way.
  const from=-x1-2*elements[8],to=-x0-2*elements[8],w=Math.min(target.width,Math.ceil((x1-x0)/2*screen.z)),h=Math.min(target.height,Math.ceil((y1-y0)/2*screen.w))
  eye.matrixWorld.copy(camera.matrixWorld);eye.far=camera.far
  eye.projectionMatrix.multiplyMatrices(cut.set(2/(to-from),0,0,-(to+from)/(to-from),0,2/(y1-y0),0,-(y1+y0)/(y1-y0),0,0,1,0,0,0,0,1),camera.projectionMatrix)
  target.viewport.set(0,0,w,h)
  draw.call(mirror,renderer,scene,eye)
  place.premultiply(cut.makeScale(w/target.width,h/target.height,1))
 }
}
const mirrorBackup=box(0,mirrorY,.0076,1.216,mirrorH-.008,.001,mat(0xd7d8d6,.08,.94));mirrorBackup.visible=false
const startTap=g.children.length
const tapHeight=1.026
part='basin-faucet'
foot(rod(0,tapHeight,.006,.029,.012,black,'z'),rod(0,tapHeight,.094,.011,.174,black,'z'));rod(0,tapHeight-.011,.170,.008,.003,jet);pin(.104,tapHeight,0,.024,.064)
for(const o of g.children.slice(startTap))o.material=gun
for(const sign of [-1,1]){
 const which=sign<0?'Слева':'Справа'
 group(which+' от зеркала • полки 150 мм',0,0,1.45,pi)
 const x=(.913-bayWidth/2)*sign
 part='side-shelves'
 box(sign*(halfMirror+tileThickness/2),(ceiling+sill)/2,shelfDepth/2,tileThickness,ceiling-sill,shelfDepth,stone,.0005).name=which+' • подвесная перегородка 10,5 × 150 мм'
 for(let j=1;j<=3;j++){
 const base=sill+(j-1)*pitchShelf
 box(x,base+shelfT/2,shelfDepth/2,bayWidth,shelfT,shelfDepth,stone,.0007).name=which+' • полка '+j+' • 150 мм'
 box(x,base+pitchShelf-.002,.115,bayWidth-.012,.004,.008,led).name=j===3?'Свет в потолке':'Подсветка полки'
 const a=base+shelfT
 as('shelf-decor',()=>{
  const z=.075
  if(j===1){
   // Planter with soil on the left, an open rounded bowl on the right.
   if(sign<0){
    vessel(x,a,z,[[.044,0],[.053,.012],[.060,.050],[.0625,.086],[.0615,.0885],[.0575,.086],[.055,.070]],clays[0]);rod(x,a+.070,z,.055,.004,mat(0x4a3426,1))
    for(let i=0;i<14;i++){let t=i*2.4;let o=mesh(new T.SphereGeometry(1,16,10),mat(i%2?0x536029:0x384224),x+Math.sin(t)*.027,a+.093+i*.002,z+Math.cos(t)*.027);o.scale.set(.018,.048,.012);o.rotation.set(Math.cos(t)*.93,t,.82)}
   }else vessel(x,a,z,[[.030,0],[.046,.010],[.062,.040],[.064,.062],[.056,.088],[.050,.096],[.046,.094],[.052,.080],[.058,.058],[.050,.022],[0,.012]],clays[1])
  }else{
   const b=x-.047*sign
   if(j===2){
    vessel(b,a,z,[[.036,0],[.043,.008],[.0445,.060],[.043,.125],[.034,.148],[.019,.158],[.018,.166],[0,.166]],clays[1])
    rod(b,a+.173,z,.013,.014,bronze);rod(b,a+.195,z,.0045,.034,bronze);box(b+.013,a+.212,z,.048,.008,.012,bronze,.003)
    vessel(x+.061*sign,a,z,[[.036,0],[.041,.006],[.0435,.050],[.0425,.092],[.0405,.093],[.0395,.088],[.040,.050],[.034,.010],[0,.008]],clays[2])
   }else{
    // Tall narrow-necked vase and a low round one.
    vessel(b,a,z,[[.028,0],[.040,.014],[.048,.056],[.043,.104],[.024,.150],[.0155,.180],[.0185,.200],[.0165,.200],[.0135,.180],[.014,.150],[0,.120]],sign>0?clays[0]:clays[2],.25)
    if(sign>0)for(let k=-3;k<=3;k++)rod(b+k*.0125,a+.262,z,.0014,.200,straw).rotation.z=-k*.115
    vessel(x+.061*sign,a,z,[[.024,0],[.038,.012],[.045,.040],[.038,.068],[.024,.080],[.021,.079],[.030,.066],[.036,.040],[0,.014]],sign>0?clays[2]:clays[1],.36)
   }
  }
 })}
}
part='worktop'
group('Столешница • 600 мм',0,0,1.45,pi)
// A single slab with a continuous front and a recess sloping to the wall.
const slabVertices=[],slabUVs=[]
function slabFace(points){
 const normal=new V().subVectors(new V(...points[1]),new V(...points[0]))
 normal.cross(new V().subVectors(new V(...points[2]),new V(...points[0])))
 const plane=Math.abs(normal.y)>1e-7?'top':Math.abs(normal.z)>1e-7?'front':'side'
 for(let i=1;i<points.length-1;i++)for(const [x,y,z] of [points[0],points[i],points[i+1]]){
  slabVertices.push(x,y,z)
  slabUVs.push((plane==='side'?z:x)/1.2,(plane==='top'?z:y)/1.2)
 }
}
const edge=.913,basin=.304,front=worktopDepth,back=.010
const top=worktopHeight,base=worktopUnderside,drain=top-.040
for(const [lo,hi,rear,height] of [[-edge,-basin,0,top],[-basin,basin,back,drain],[basin,edge,0,top]]){
 slabFace([[lo,height,rear],[lo,top,front],[hi,top,front],[hi,height,rear]])
 slabFace([[lo,base,rear],[lo,height,rear],[hi,height,rear],[hi,base,rear]])
}
slabFace([[-basin,drain,back],[-basin,top,back],[-basin,top,front]])
slabFace([[basin,top,front],[basin,top,back],[basin,drain,back]])
slabFace([[-edge,base,front],[edge,base,front],[edge,top,front],[-edge,top,front]])
slabFace([[-edge,base,0],[-edge,base,front],[-edge,top,front],[-edge,top,0]])
slabFace([[edge,top,0],[edge,top,front],[edge,base,front],[edge,base,0]])
slabFace([[-edge,base,0],[edge,base,0],[edge,base,front],[-edge,base,front]])
const slab=new T.BufferGeometry()
slab.setAttribute('position',new T.Float32BufferAttribute(slabVertices,3))
slab.setAttribute('uv',new T.Float32BufferAttribute(slabUVs,2))
slab.computeVertexNormals()
mesh(slab,stone,0,0,0).name='Сплошная столешница'
box(0,.875,.005,.608,.006,.010,black)
part='vanity-shelf'
group('Подвесная полка',0,0,1.45,pi).scale.set(.913,1,.7752)
const frontHeight=worktopUnderside-shelfBottom
{
 const y=shelfBottom+frontHeight/2,H=frontHeight,t=.018,linen=plain(0xb8a894,.9),inside=plain(0x8b7866,.7)
 for(const x of [-1,1])box(x*(.653-t)/2,y,.386,t,H,.718,shelfNoce,.002).name='Подвесная полка • просвет 300 мм'
 box(0,shelfBottom+t/2,.386,.653-2*t,t,.718,shelfNoce);box(0,y,.036,.62,H-.01,.016,inside)
 box(0,shelfBottom-.003,.655,.570,.006,.010,led).name='Подсветка под тумбой'
 const drawer=[box(0,y,.757,.655,H,.024,shelfNoce,.002)];drawer[0].name='МДФ • фасад под умывальником'
 drawer.push(box(0,shelfBottom+.041,.40,.588,.012,.678,inside),box(0,shelfBottom+.13,.066,.588,.189,.012,inside))
 for(const x of [-1,1])drawer.push(box(x*.300,shelfBottom+.13,.40,.012,.19,.68,inside))
 for(let i=0;i<3;i++)drawer.push(box(-.16,shelfBottom+.064+i*.05,.52,.23,.044,.36,i%2?linen:plain(0xe9e1d6,.95),.018))
 for(const [x,z,h,m] of [[.08,.60,.17,plain(0xa88a74,.9)],[.17,.62,.20,amber],[.24,.55,.14,plain(0xb99c82,.9)],[.12,.44,.15,plain(0xe6ddd0,.6)]])drawer.push(rod(x,shelfBottom+.04+h/2,z,.034,h,m),rod(x,shelfBottom+.052+h,z,.016,.026,black))
 const slide=hinge(0,0,0,drawer)
 mechanism('vanity-shelf',e=>{slide.position.z=e*.5},.8)
}
// Product photos supply the shapes and markings of the controls.
const machinePaint=[[.185,.179,.172],.40,.8]
const applianceBody=look(mat(0x646267,.94),...machinePaint)
const applianceRim=look(mat(0x38373a,.78),[.010,.010,.010],.42)
// Subtle reflected light on the opaque pane, with no image of the drum.
const reflectionMap=tex(painted(128,128,c=>{
 const light=c.createRadialGradient(38,31,0,38,31,80)
 light.addColorStop(0,'#9c9b99');light.addColorStop(.48,'#393d41');light.addColorStop(1,'#07090c')
 c.fillStyle=light;c.fillRect(0,0,128,128)
}))
const applianceGlass=new T.MeshPhysicalMaterial({
 color:0x171b20,roughness:.34,clearcoat:.45,clearcoatRoughness:.28,
 emissive:0xb5bdc5,emissiveMap:reflectionMap,emissiveIntensity:.18
})
applianceBody.name='Тёмный матовый корпус'
// On the screen the pane is black glass that mirrors the room, inside a thin bright ring.
const hatchGlass=new T.MeshStandardMaterial({roughness:.03});hatchGlass.color.setRGB(.006,.006,.0065);inFile.set(hatchGlass,()=>applianceGlass)
const hatchRing=new T.MeshStandardMaterial({roughness:.24,metalness:1});hatchRing.color.setRGB(.62,.61,.60);inFile.set(hatchRing,inFile.get(applianceRim))
const hatchRim=look(plain(0x38373a,.78),[.010,.010,.010],.42)
// Drums follow the maker's pictures: dreame-l9-washer-drum-*, dreame-l9-dryer-*.
// Slopes of a height field become its normal map, a few rows at a time.
function* slopes(texture,at,kx,ky){
 const {width:w,height:h}=texture.image,data=new ImageData(w,h)
 for(let j=0;j<h;j++){
  for(let i=0;i<w;i++){
   const dx=(at(i-1,j)-at(i+1,j))*kx,dy=(at(i,j+1)-at(i,j-1))*ky,l=Math.hypot(dx,dy,1)
   data.data.set([(dx/l*.5+.5)*255,(dy/l*.5+.5)*255,(1/l*.5+.5)*255,255],4*(j*w+i))
  }
  if(j%8===7)yield
 }
 texture.image.getContext('2d').putImageData(data,0,0);texture.needsUpdate=true
}
// Height (metres) and shade come from one function, the slope goes to the normal map.
function relief(w,h,sizeX,sizeY,at){
 const look={...tiled,anisotropy:16},map=painted(w,h,null,{...look,colorSpace:T.SRGBColorSpace}),normalMap=painted(w,h,null,look)
 work.push(function*(){
  const height=new Float32Array(w*h),image=new ImageData(w,h)
  for(let j=0;j<h;j++){
   for(let i=0;i<w;i++){
    const k=j*w+i,[up,shade]=at((i+.5)/w*sizeX,(1-(j+.5)/h)*sizeY),c=255*shade
    height[k]=up;image.data.set([c,c,c,255],4*k)
   }
   if(j%8===7)yield
  }
  const H=(i,j)=>height[Math.min(h-1,Math.max(0,j))*w+(i+w)%w]
  yield*slopes(normalMap,H,w/sizeX/2,h/sizeY/2)
  map.image.getContext('2d').putImageData(image,0,0);map.needsUpdate=true
 }())
 return {map,normalMap}
}
const step=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t)}
const smax=(a,b,k)=>{const h=Math.max(k-Math.abs(a-b),0)/k;return Math.max(a,b)+h*h*k/4}
const dot2=(x,y,pitch,r)=>{ // a staggered grid of round holes
 const row=Math.round(y/(pitch*.866)),u=x/pitch-(row&1)*.5;return Math.hypot((u-Math.round(u))*pitch,y-row*pitch*.866)<r
}
// Polished steel lives from what it reflects: soft bright fields next to dark ones, like in the maker's pictures.
const steelRoom=painted(512,256,c=>{
 const sky=c.createLinearGradient(0,0,0,256)
 for(const [at,colour] of [[0,'#d9dbdc'],[.38,'#a9acae'],[.56,'#6d7073'],[1,'#3a3c3e']])sky.addColorStop(at,colour)
 c.fillStyle=sky;c.fillRect(0,0,512,256);c.filter='blur(14px)'
 for(let i=0;i<8;i++){c.fillStyle=i%2?'#ffffff':'#17191a';c.fillRect(i*64+14,40,30,150)}
},{mapping:T.EquirectangularReflectionMapping,colorSpace:T.SRGBColorSpace})
const drumSteel=(maps={},props={})=>plain(0xdcdfe1,.19,.95,{side:T.DoubleSide,vertexColors:true,envMap:steelRoom,envMapIntensity:1.05,...maps,...props})
// Less light reaches the front lip and the far corners: the shade is baked into vertex colours.
function shaded(geo,light){
 const p=geo.attributes.position,c=[];for(let i=0;i<p.count;i++){const l=light(p.getX(i),p.getY(i),p.getZ(i));c.push(l,l,l)}
 geo.setAttribute('color',new T.Float32BufferAttribute(c,3));return geo
}
function barrel(r,from,to,ax,ay,m,light){
 const geo=new T.CylinderGeometry(r,r,from-to,120,12,true);geo.rotateX(pi/2)
 return mesh(shaded(geo,(x,y,z)=>light((from-to)/2-z)),m,ax,ay,(from+to)/2)
}
function turned(points,ax,ay,z,m,light=()=>1){
 const geo=new T.LatheGeometry(points.map(p=>new T.Vector2(...p)),120);geo.rotateX(pi/2)
 return mesh(shaded(geo,light),m,ax,ay,z)
}
// A pressed lifter on the wall of the drum. Angle 0 is the bottom.
function lifter(ax,ay,z,r,angle,length,height,width,m){
 const geo=new T.PlaneGeometry(width,length,36,60),p=geo.attributes.position
 for(let i=0;i<p.count;i++){
  // A soft bell across with a wide round crest, both ends slope down smoothly.
  const u=Math.abs(p.getX(i))/width*2,v=p.getY(i)/length+.5,ends=step(0,.30,1-v)*step(0,.22,v),bell=.5+.5*Math.cos(pi*Math.pow(u,1.15))
  p.setXYZ(i,p.getX(i)*(.80+.20*ends),height*ends*bell-.0008,p.getY(i))
 }
 geo.computeVertexNormals()
 const o=mesh(shaded(geo,(x,y)=>.55+.45*step(0,.7,y/height)),m,ax+r*Math.sin(angle),ay-r*Math.cos(angle),z);o.rotation.z=angle;return o
}
const washerR=.262,washerDepth=.314,rubberGrey=plain(0x55585b,.62,0,{side:T.DoubleSide,vertexColors:true})
function washerDrum(ax,ay,face){
 // Door gasket with a fold, then the rolled front lip of the drum.
 turned([[.186,.001],[.184,-.010],[.179,-.018],[.181,-.026],[.196,-.036],[.198,-.050],[.187,-.058],[.177,-.062],[.176,-.070],[.182,-.078]],ax,ay,face,rubberGrey,(x,y,z)=>.45+.55*step(-.075,0,z)).name='Манжета люка'
 turned([[.186,-.080],[.188,-.076],[.193,-.077],[.215,-.086],[washerR,-.094]],ax,ay,face,drumSteel(),()=>.5)
 const arc=2*pi*washerR/3,pitch=.0262
 // Palm-shaped ribs on both sides of every lifter, holes sit in the creases.
 const wall=relief(1152,660,arc,washerDepth,(x,z)=>{
  const a=Math.abs(x-arc/2),b=Math.min(step(.006,.024,z),step(.006,.024,washerDepth-z))*step(.030,.044,a)
  const p=(z+.150*Math.pow(a/(arc/2),.72))/pitch,f=p-Math.floor(p),rib=f<.8?Math.sin(pi*f/.8):0
  const hole=b>.9&&Math.hypot((f-.9)*pitch,(a/.034+(Math.floor(p)&1)*.5-Math.round(a/.034+(Math.floor(p)&1)*.5))*.034)<.0021
  return [.0036*rib*b-(hole?.002:0),hole?.10:1-.34*b*(f>.8?1:0)]
 })
 for(const t of [wall.map,wall.normalMap])t.repeat.set(3,1)
 const front=face-.094,back=front-washerDepth
 barrel(washerR,front,back,ax,ay,drumSteel(wall),d=>.50+.42*step(0,.12,d)-.22*step(.24,.314,d)).name='Барабан • нержавеющая сталь 540 мм'
 const size=washerR*2
 const plate=relief(1024,1024,size,size,(X,Y)=>{
  const x=X-washerR,y=Y-washerR,r=Math.hypot(x,y),turn=(Math.atan2(y,x)/pi*180+270+720)%120-60
  const u=r*Math.cos(turn*pi/180),v=Math.sqrt((r*Math.sin(turn*pi/180))**2+.0006)
  const d=smax(r-.202,.036-(u*.866-v*.5),.045),inside=step(0,-.016,d),groove=step(-.007,-.002,d)*step(.005,.0005,d)
  const hole=d<-.014&&r>.150&&r<.192&&dot2(Math.atan2(y,x)*.172,r,.0098,.0021)
  const rim=step(.206,.212,r)*.004+step(.236,.242,r)*.004
  return [-.011*inside+.006*step(-.03,-.10,d)+.008*Math.cos(Math.min(r/.2,1)*pi/2)*(1-inside)+rim-.004*groove,(hole?.06:1)*(1-.80*groove)*(1-.25*step(.225,.262,r))]
 })
 mesh(shaded(new T.CircleGeometry(washerR,96),()=>.80),drumSteel(plate,{roughness:.17}),ax,ay,back+.001).name='Задняя стенка барабана'
 turned([[0,.016],[.012,.0155],[.022,.012],[.030,.005],[.034,0]],ax,ay,back+.002,drumSteel({},{roughness:.2}),()=>.85)
 const holes=relief(256,1024,.095,washerDepth-.012,(x,z)=>{const u=x-.0475,hole=z>.075&&z<.235&&Math.hypot(Math.abs(u)-.021,(z/.016-Math.round(z/.016))*.016)<.0026;return [hole?-.002:0,hole?.06:1]})
 const small=drumSteel({},{roughness:.26,envMapIntensity:.9}),paddle=drumSteel(holes,{roughness:.26,envMapIntensity:.9})
 for(let k=0;k<3;k++){
  lifter(ax,ay,(front+back)/2,washerR,(2*k+1)*pi/3,washerDepth-.012,.058,.095,paddle).name='Лопасть барабана'
  lifter(ax,ay,front-.075,washerR,2*k*pi/3,.130,.024,.062,small).name='Малая лопасть'
 }
}
const dryerR=.276,dryerDepth=.455,dryerPlastic=plain(0x25272a,.58,0,{side:T.DoubleSide})
function dryerDrum(ax,ay,face){
 mesh(new T.CylinderGeometry(.1865,.1865,.043,96,1,true),dryerPlastic,ax,ay,face-.021).rotation.x=pi/2
 // The front bulkhead with the arched opening, flat at the bottom where the filter stands.
 const outline=Array.from({length:160},(_,i)=>{const a=i*pi/80;return new T.Vector2(.177*Math.cos(a),smax(.166*Math.sin(a),-.114,.03))})
 const shape=new T.Shape().absarc(0,0,.187,0,2*pi);shape.holes.push(new T.Path(outline))
 const bulkhead=new T.ExtrudeGeometry(shape,{depth:.045,bevelEnabled:true,bevelSize:.004,bevelThickness:.004,bevelSegments:4,curveSegments:96})
 mesh(bulkhead,dryerPlastic,ax,ay,face-.092).name='Передняя стенка камеры сушки'
 // Lint filter: a perforated bar along the bottom of the opening.
 const grille=relief(1024,256,.25,.0625,(x,y)=>{
  const u=x-.125,v=y-.031,handle=Math.abs(u)<.030&&Math.abs(v)<.012,rim=Math.hypot(Math.max(Math.abs(u)-.022,0),v)<.017
  const hole=!rim&&Math.abs(v)<.026-.3*u*u&&Math.abs(u)<.118&&dot2(u,v,.0068,.0026)
  return [hole?-.002:handle?-.003:0,hole?.05:handle?.35:1]
 })
 const filter=mesh(new T.PlaneGeometry(.25,.0625),plain(0x4b4e52,.5,.1,grille),ax,ay-.1065,face-.070);filter.rotation.x=-pi/2+.42;filter.name='Фильтр для ворса'
 const front=face-.092,back=front-dryerDepth
 turned([[.178,0],[.205,-.004],[dryerR,-.010]],ax,ay,front,dryerPlastic)
 const pitch=.034,count=Math.round(2*pi*dryerR/pitch),hexDepth=pitch*.866*10
 const comb=relief(256,444,pitch,pitch*1.732,(x,y)=>{
  let best=9,second=9
  for(let j=-1;j<=3;j++)for(let i=-1;i<=2;i++){const d=Math.hypot(x-(i+(j&1)*.5)*pitch,y-j*pitch*.866);if(d<best){second=best;best=d}else if(d<second)second=d}
  const edge=(second-best)/2;return [.0042*Math.sqrt(step(0,.015,edge)),.72+.28*step(0,.0035,edge)]
 })
 for(const t of [comb.map,comb.normalMap])t.repeat.set(count,5)
 const light=(from,d)=>.46+.46*step(0,.14,from+d)-.18*step(.36,.455,from+d),smooth=(dryerDepth-hexDepth)/2
 const zinc={color:0xc6cacc,roughness:.24}
 const plainSteel=drumSteel({},zinc)
 barrel(dryerR,front,front-smooth,ax,ay,plainSteel,d=>light(0,d))
 barrel(dryerR,front-smooth,back+smooth,ax,ay,drumSteel(comb,zinc),d=>light(smooth,d)).name='Барабан сушилки • рельеф «соты»'
 barrel(dryerR,back+smooth,back,ax,ay,plainSteel,d=>light(smooth+hexDepth,d))
 const size=dryerR*2
 const plate=relief(1024,1024,size,size,(X,Y)=>{
  const x=X-dryerR,y=Y-dryerR,r=Math.hypot(x,y),turn=(Math.atan2(y,x)/pi*180+720)%60-30,spoke=r*Math.sin((30-Math.abs(turn))*pi/180)
  const hole=r>.128&&r<.224&&spoke>.013&&dot2(x,y,.0142,.0044)
  const centre=step(.104,.094,r),ring=step(.112,.118,r)*step(.240,.232,r)
  return [.010*centre-.004*ring-(hole?.003:0)+.006*step(.250,.262,r),(hole?.05:1)*(1-.4*step(.006,.0,Math.abs(r-.108)))*(1-.3*step(.240,.276,r))]
 })
 mesh(shaded(new T.CircleGeometry(dryerR,96),()=>.78),drumSteel(plate,zinc),ax,ay,back+.001).name='Задняя стенка с отверстиями для воздуха'
 const paddle=drumSteel({},{...zinc,roughness:.28,envMapIntensity:.9})
 for(let k=0;k<3;k++)lifter(ax,ay,(front+back)/2,dryerR,(2*k+1)*pi/3+.35,dryerDepth-.03,.050,.105,paddle).name='Лопасть сушилки'
}
const screens={}
applianceRim.name=hatchRim.name='Матовое обрамление люка'
const button=applianceBody.clone();inFile.set(button,inFile.get(applianceRim))
// The flap of the filter is painted like the body, a thin dark gap goes around it. The mesh keeps its place on the product photo: `at` is that place in pixels.
function filterFlap([x1,y1,x2,y2]){
 const map=painted(512,256,(c,w,h)=>{c.fillStyle='#0b0b0b';c.fillRect(0,0,w,h);c.fillStyle='#fff';c.fillRect(5,5,w-10,h-10)},{colorSpace:T.SRGBColorSpace,anisotropy:8})
 map.repeat.set(700/(x2-x1),700/(y2-y1));map.offset.set(-x1/(x2-x1),(y2-700)/(y2-y1))
 return wideGloss(Object.assign(applianceBody.clone(),{map}))
}
applianceGlass.name='Непрозрачное тёмное стекло люка'
for(let i=0;i<2;i++){
 const dr=i===1,sku=dr?'DWD09L90TAEU':'DWF11L90TAEU'
 part=dr?'dryer':'washer'
 const depth=dr?.695:.615, height=worktopUnderside,face=depth-.046,low=.012,H=height-low
 group((dr?'Сушильная машина':'Стиральная машина')+' • Dreame L9 '+sku,dr?-.607:.607,0,1.45,pi)
 const map=tex(photoSet[i])
 const controls=mat(0xaca9a6,.92,0,{map})
 controls.name=sku+' • матовая панель управления'
 // On the screen the print of the photo lies on the paint of the body, the round display glows by itself.
 const printed=mat(0,...machinePaint.slice(1),{map:tex(photoSet[i+2])});printed.color.setRGB(...machinePaint[0].map(v=>v*2))
 const dial=mat(0,.08,0,{emissive:0xffffff,emissiveMap:map,emissiveIntensity:.05});dial.color.setRGB(.008,.008,.009)
 for(const material of [printed,dial])inFile.set(material,()=>controls)
 const [left,top,w,h,mid,cy]=dr?[159,78,382,536,349.7,326.9]:[157,75,386,541,350,327]
 const X=x=>.596*((x-left)/w-.5), Y=y=>height-.002-(y-top)*(H-.004)/h
 function panel(geo,x,y,z,m){
  const {position:p,uv}=geo.attributes
  for(let j=0;j<p.count;j++)uv.setXY(j,(left+((x+p.getX(j))/.596+.5)*w)/700,1-(top+(height-.002-y-p.getY(j))/(H-.004)*h)/700)
  return mesh(geo,m,x,y,z)
 }
 box(0,low+H/2,face/2,.6,H,face,applianceBody,.004).name='Корпус машины под столешницей'
 for(let xx of [-.26,.26])for(let zz of [.04,face-.04])rod(xx,.006,zz,.019,.012,black)
 function disk(x,y,r,d,m,material){
  rod(x,y,face+.00045+d/2,r,d,material,'z')
  panel(new T.CircleGeometry(r,96),x,y,face+.0010+d,m)
 }
 const ax=X(mid),ay=Y(cy)
 disk(ax,ay,.273,.018,applianceRim,applianceRim)
 const hatchFrom=g.children.length
 disk(ax,ay,.264,.032,hatchRim,hatchRim)
 const lens=new T.CircleGeometry(.2592,96)
 lens.attributes.position.setZ(0,.006)
 lens.computeVertexNormals()
 mesh(lens,hatchGlass,ax,ay,depth-.0002)
 rod(ax,ay,depth-.007,.2592,.013,hatchRim,'z')
 mesh(new T.LatheGeometry([[.2592,-.008],[.2626,-.008],[.2626,-.0042],[.2620,-.0036],[.2598,-.0036],[.2592,-.0042]].map(p=>new T.Vector2(...p)),128).rotateX(pi/2),hatchRing,ax,ay,depth)
 rod(ax,ay,face-.022,.165,.046,hatchGlass,'z',.150)
 const wallSide=dr?1:-1 // both hatches are hung next to the side walls
 const hatch=hinge(ax+.264*wallSide,ay,face+.004,g.children.slice(hatchFrom))
 drums.value[i].set((dr?-.607:.607)-ax,ay,.185,1.45-face-.0195)
 const drumFrom=g.children.length
 ;(dr?dryerDrum:washerDrum)(ax,ay,face)
 const drum=behind(g,drumFrom)
 const controlBottom=Y(dr?151:147)
 panel(new T.PlaneGeometry(.596,height-.002-controlBottom),0,(height-.002+controlBottom)/2,face+.00035,printed)
 disk(X(350),Y(dr?112:109),.042,.018,dial,hatchRing)
 for(let px of [404,436])disk(X(px),Y(dr?112:109),.011,.003,printed,button)
 const [x1,y1,x2,y2]=dr?[168,513,365,604]:[419,547,528,607]
 const flap=filterFlap([x1,y1,x2,y2]);inFile.set(flap,inFile.get(applianceRim))
 panel(new T.PlaneGeometry(X(x2)-X(x1),Y(y1)-Y(y2)),X((x1+x2)/2),Y((y1+y2)/2),face+.0017,flap)
 const display=mesh(new T.CircleGeometry(.037,48),screen(dr?'1:15':'0:58',true),X(350),Y(dr?112:109),face+.0194)
 const strip=mesh(new T.PlaneGeometry(.118,.030),screen(dr?'Сушка  40°':'Хлопок  40°',false),X(484),Y(dr?112:109),face+.0045)
 screens[part]=[display,strip]
 display.visible=strip.visible=false
 mechanism(part,t=>{
  hatch.rotation.y=1.45*wallSide*t
  display.visible=strip.visible=t>0
 },1,drum)
}
function screen(text,dial){
 const map=painted(dial?256:512,dial?256:130,(c,w,h)=>{
  c.fillStyle='#07090c';if(dial){c.beginPath();c.arc(128,128,128,0,7);c.fill()}else c.fillRect(0,0,w,h)
  c.textAlign='center';c.textBaseline='middle';c.fillStyle='#eaf6ff'
  c.font=(dial?'600 84px':'500 62px')+' system-ui';c.fillText(text,w/2,h/2+4)
  if(dial){
   c.lineWidth=10;c.strokeStyle='#24414f';c.beginPath();c.arc(128,128,112,0,7);c.stroke()
   c.strokeStyle='#6fd6ff';c.beginPath();c.arc(128,128,112,-pi/2,pi*.8);c.stroke()
  }
 })
 return new T.MeshBasicMaterial({map:tex(map),toneMapped:false})
}
// What the open door shows: a plain stretch of the hallway in the colours of the owner's samples, Loom Natural on the walls and Bergen Maple 074 on the floor.
part='hallway'
const hall=group('Коридор за дверью',1.09,0,.45);hall.visible=false
{
 const loom=plain(0xbaa89a,.85),floor=plain(0xb3a08f,.8),light=plain(0xe9e2d8,.95)
 box(.68,-.012,0,1.36,.02,3.2,floor);box(1.37,1.3,0,.02,2.6,3.2,loom);box(.68,2.61,0,1.36,.02,3.2,light)
 for(const z of [-1.6,1.6])box(.68,1.3,z,1.36,2.6,.02,loom)
}
/*SYSTEMS*/
// Where the camera stands, what it looks at, the angle of view up and down. `straight`: the frame slides over an upright camera however low it looks,
// `square`: it also slides sideways over a camera that stands square to the wall. So the lines of the room stay parallel to the frame.
const positions={'3D-план':[0,0,0,0,0,0,29],'Сверху':[0,19.4,-.11,0,0,-.111,11.42],'Умывальник':[],'Полки у зеркала':[],'Глубина':[],'Полка':[],'Душ':[],'Лейка':[],'Трап':[],'Унитаз':[],'Щиток':[.4565,1.98,.50,.4565,1.98,-.85,52],'Раковина':[],'Дверь':[],'Полотенцесушитель':[]}
// The other views share their cameras with «Реализм»: both modes show one and the same frame.
for(const [name,{at,to,angle,square,straight}] of Object.entries(stations))positions[name]=[...at,...to,angle,square?'square':straight?'straight':'']
// Gallery pictures only, not in the menu.
const stills={'Выступ':[-.564,1.271,.69,.07,1.236,-.96,87],'Разделение':[-.155,1.244,.61,-.040,1.24,-.89,40],'Электрика':[-.063,1.19,.712,.913,1.11,.848,40],'Текстура':[.30,1.41,.45,.913,1.41,.45,55]}
const can=R.domElement,keys=new Set()
function cutOpening(s){
 lit(s);Object.assign(s.uniforms,{holeMin,holeMax})
 if(!s.vertexShader.includes('roomPos')){
  s.vertexShader='varying vec3 roomPos;\n'+s.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\nroomPos=(modelMatrix*vec4(transformed,1.)).xyz;')
  s.fragmentShader='varying vec3 roomPos;\n'+s.fragmentShader
 }
 s.fragmentShader='uniform vec3 holeMin,holeMax;\n'+s.fragmentShader.replace('#include <clipping_planes_fragment>','if(all(greaterThan(roomPos,holeMin))&&all(lessThan(roomPos,holeMax)))discard;')
}
// Cutaway 3D plan: the two walls next to the camera are cut low, the other two stay full height.
// The real hallway takes the place of the stub: src/rooms/hallway/. It loads after the first frame, a click on its button waits for it.
let hallway,hallwayComing,hallViews={}
// The whole flat as a 3D plan and from above, see flat.js: {room: where one came from, at: the middle of the frame}. The flat uses the camera of the plan of the bathroom.
let whole,flatShell
const flatPlan='Квартира • 3D-план',flatTop='Квартира • Сверху',flatViews={[flatPlan]:[0,0,0,0,0,0,14],[flatTop]:[0,70,-.4,0,0,-.401,8]}
const hallSystems=$('#hall-systems')
const away=[] // groups of the bathroom hidden while one stands in the hallway behind the closed door
const inHallway=()=>Boolean(hallway)&&(Boolean(whole)||!hallway.inBathroom(camera.position)&&!planView&&!topView)
// Pictures go to the graphics card one per pause, otherwise the first look at a room stands still while all of them go at once.
async function upload(root){
 const all=new Set();root.traverse(o=>{for(const m of [o.material].flat())if(m)for(const value of [...Object.values(m),...Object.values(m.uniforms??{}).map(u=>u?.value)])if(value?.isTexture&&!value.isRenderTargetTexture&&value.image)all.add(value)})
 for(const map of all){await new Promise(done=>setTimeout(done,8));R.initTexture(map)}
}
// The bedroom is built with the hallway, its furniture loads when somebody goes there: src/rooms/bedroom/.
// The kitchen and living room load the same way: src/rooms/living/. The room one stands in comes first.
let bedroom,bedroomComing,living,livingComing
// The shaders of a room go to the graphics card a few at a time. All at once they hold up every frame, the click on another room too.
async function compiled(root){
 const meshes=new Map();root.traverse(o=>{for(const m of [o.material].flat())if(m&&!meshes.has(m))meshes.set(m,o)})
 const list=[...new Set(meshes.values())]
 for(let i=0;i<list.length;i+=6){const some=list.slice(i,i+6);await R.compileAsync({traverse:run=>some.forEach(run),traverseVisible(){}},camera,scene);await new Promise(requestAnimationFrame)}
}
// Mirrors draw with their own variant of every shader: both are ready before the room is seen.
async function reflected(root){const small=new T.WebGLRenderTarget(4,4),now=R.getRenderTarget();R.setRenderTarget(small);const ready=R.compileAsync(root,camera,scene);R.setRenderTarget(now);await ready;small.dispose()}
async function furnishRoom(load){
 await openHallway()
 const {furnish}=await load(),built=await furnish()
 allParts.push(...[...parts.keys()].slice(allParts.length));hallway.root.updateMatrixWorld(true)
 if(built.wood){woods.push(built.wood);originalNames.push(built.wood.name);applyWood(selectedWood,selectedMap)}
 await compiled(hallway.root);await reflected(hallway.root);await upload(hallway.root)
 built.show();return built
}
// With a mouse at hand the other rooms come while one still looks at the bathroom, in the moments nobody moves: then the way there takes no waiting.
// A phone keeps its memory and its traffic until somebody goes there. The checks look at every step apart.
let movedAt=0
async function openAhead(){
 if(!matchMedia('(pointer:fine)').matches||navigator.connection?.saveData||location.search==='?check')return
 const quiet=async()=>{while(performance.now()-movedAt<900||document.hidden)await new Promise(done=>setTimeout(done,150))}
 await quiet();await openBedroom();await quiet();await openLiving()
}
const furnished=()=>{dirty=true;if(whole)cutWalls(planNear);loadPhotos()}
const openBedroom=()=>bedroomComing??=(async()=>{bedroom=await furnishRoom(()=>import('./src/rooms/bedroom/bedroom.js'));furnished();window.bedroomReady=true})().catch(error=>{bedroomComing=undefined;throw error})
const openLiving=()=>livingComing??=(async()=>{living=await furnishRoom(()=>import('./src/rooms/living/living.js'));living.corner(cornerChoice);furnished();window.livingReady=true})().catch(error=>{livingComing=undefined;throw error})
const inLivingRoom=()=>camera.position.x<-1.15&&camera.position.z<3
const openHallway=()=>hallwayComing??=(async()=>{
 const [{buildHallway,views},{setup,views:bedViews},room,plan]=await Promise.all([import('./src/rooms/hallway/hallway.js'),import('./src/rooms/bedroom/bedroom.js'),import('./src/rooms/living/living.js'),import('./src/rooms/bathroom/flat.js')])
 const given={texture,parts,changed:()=>{dirty=true;if(whole)cutWalls(planNear)},card:id=>{pointer??=[innerWidth/2,innerHeight/2];if(closed!==id)pinCard(id)}}
 setup({...given,files:files.bedroom});room.setup({...given,faucet,files:{...files.living,laptop:files.bedroom.laptop,linen:files.bedroom.linen}})
 const built=await buildHallway({renderer:R,scene,files:{...files.hall,clothes:files.bedroom.clothes},texture,parts,mechanism,mechanisms,actions,toggle,bathDoor:doorLevers[0].parent,wood:doorNoce,bathroomMirror:mirror})
 allParts.push(...[...parts.keys()].slice(allParts.length));hallViews={...views,...bedViews,...room.views};woods.push(built.oak);originalNames.push(built.oak.name);applyWood(selectedWood,selectedMap)
 built.update(false,lampLevel.value);built.root.updateMatrixWorld(true);await compiled(built.root);await reflected(built.root);await upload(built.root)
 flatShell={...plan,...plan.buildFlat({root:built.root,parts,outside:planOutside,cap:planCut,shadow:flatShadow()})};scene.add(flatShell.group)
 hallway=built;hall.visible=false;watchHallway();dirty=true;window.hallReady=true
})().catch(error=>{hallwayComing=undefined;throw error})
function comeBack(){for(const o of away.splice(0))o.visible=true}
function watchHallway(){
 if(!hallway)return
 const here=inHallway(),open=mechanisms.door.t>0
 if(here&&!(bedroomComing&&livingComing)){const [first,then]=inLivingRoom()?[openLiving,openBedroom]:[openBedroom,openLiving];first().then(then).catch(error=>console.error(error))}
 hallway.update(Boolean(whole)||!planView&&!topView&&!shownLayers.size&&(here||open),lampLevel.value,whole?.10*lampLevel.value+.012:0)
 if(whole){flatShell.inside();for(const mesh of planHidden)mesh.visible=false}
 if(!here||open||whole)comeBack()
 else if(!away.length)for(const o of model.children)if(o.visible&&o!==doorGroup){o.visible=false;away.push(o)}
 if(document.body.classList.contains('hallway')!==here){
  if(!here&&hallSystems.matches(':popover-open'))hallSystems.hidePopover()
  document.body.classList.toggle('hallway',here)
  $('#views').hidden=here;$('#hall-views').hidden=!here
 }
 showRoom(whole?whole.menu:roomNow())
 const [place,finish]=whole?['КВАРТИРА','Bergen Maple']:!here?['ВАННАЯ','Erding Pearl']:camera.position.z>3&&camera.position.x>-1.1?['СПАЛЬНЯ','Bergen Maple']:camera.position.z>3.2?['БАЛКОН','Bergen Maple']:inLivingRoom()?['КУХНЯ-ГОСТИНАЯ','Bergen Maple']:['КОРИДОР','Loom Natural'],title=$('header b')
 if(title.textContent!==finish||!$('header small').firstChild.data.startsWith(place)){$('header small').firstChild.data=place+' \u00a0 / \u00a0 3D';title.textContent=finish}
}
// The list of rooms in the bottom menu and the views of the room one stands in beside it. Both plans of the flat are at hand in every room.
const rooms={bath:['Умывальник'],hall:['Коридор • Коридор'],bedroom:['Спальня • Кровать',()=>openBedroom()],living:['Гостиная • Гостиная',()=>openLiving()],balcony:['Балкон • Балкон',()=>openBedroom()]}
const roomOf={'Коридор':'hall','Спальня':'bedroom','Гостиная':'living','Балкон':'balcony'}
const roomNow=()=>{const {x,z}=camera.position;return !inHallway()?'bath':z>3&&x>-1.1?'bedroom':z>3.2?'balcony':inLivingRoom()?'living':'hall'}
let roomShown='bath',roomWanted=0
function showRoom(id){
 if(id===roomShown)return
 roomShown=id
 for(const button of document.querySelectorAll('[data-room]')){const on=button.dataset.room===id;button.setAttribute('aria-pressed',String(on));if(on)$('#room-name').textContent=button.textContent}
 for(const button of document.querySelectorAll('#hall-views button')){const own=roomOf[button.dataset.view.split(' • ')[0]];button.hidden=Boolean(own)&&own!==id}
 showActive()
}
// A room still on its way opens when its furniture is there. The last choice counts.
async function goTo(id){
 const button=$('#room-toggle'),[name,load]=rooms[id],mine=++roomWanted
 if(id==='bath'){button.removeAttribute('aria-busy');return view(name)}
 button.setAttribute('aria-busy','true')
 try{await openHallway();await load?.();if(mine===roomWanted)view(name)}
 catch(error){console.error(error);if(mine===roomWanted)fail('Помещение не загрузилось. Проверьте связь и попробуйте ещё раз.',()=>goTo(id))}
 finally{if(mine===roomWanted)button.removeAttribute('aria-busy')}
}
const planName='3D-план',planTarget=new V(0,.74,-.12)
// The plan stands like a model on a seamless backdrop: light by day, dark in the evening.
const planOutside=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false}),planCut=new T.MeshBasicMaterial({toneMapped:false})
function backdrop(top,bottom){
 return painted(4,1024,x=>{
  const fill=x.createLinearGradient(0,0,0,1024);fill.addColorStop(0,top);fill.addColorStop(1,bottom);x.fillStyle=fill;x.fillRect(0,0,4,1024)
 },{colorSpace:T.SRGBColorSpace})
}
const planLooks={day:{background:backdrop('#f3efe8','#e2dacf'),cut:0xfbf8f2,outside:0xe9e4dc,shadow:.34,studio:[.012,.10]},evening:{background:backdrop('#2b2826','#171514'),cut:0x4b443d,outside:0x453f39,shadow:.75,studio:[.004,.009]}}
let planBackground,planStudio
// Without its roof the model has a soft light of its own.
const fillLight=()=>roomLight.studio(...planView||topView?planStudio:[])
const planSides={W:[],N:[],E:[],S:[]},planFull=2.72,planHidden=[]
const planShell=new T.Group();planShell.visible=false;scene.add(planShell)
// The soft shadow under the slab follows the outline of the room.
const softShadow=(outline,wide=8,[u,v]=[0,0])=>new T.Mesh(new T.PlaneGeometry(wide,wide),new T.MeshBasicMaterial({map:painted(1024,1024,(x,n)=>{
 const at=([a,b])=>[n/2+(a-u)*n/wide-2*n,n/2+(b-v)*n/wide];x.shadowOffsetX=2*n
 for(const [blur,alpha] of [[140,.55],[52,.5],[16,.55]]){
  x.shadowBlur=blur;x.shadowColor=`rgba(0,0,0,${alpha})`;x.beginPath()
  for(const p of outline)x.lineTo(...at(p))
  x.fill()
 }
}),color:0,transparent:true,depthWrite:false,toneMapped:false}))
const planShadow=softShadow([[-1.04,-1.8],[.22,-1.8],[.22,-1.02],[1.04,-1.02],[1.04,1.57],[-1.04,1.57]])
function flatShadow(){
 const o=softShadow([[-5.1,-1.8],[.22,-1.8],[.22,-1.02],[1.04,-1.02],[1.04,-.79],[2.6,-.79],[2.6,7.78],[-2.7,7.78],[-2.7,3.36],[-5.1,3.36]],16,[-1.25,3])
 o.rotation.x=-pi/2;o.position.set(-1.25,0,3);o.renderOrder=-5;o.material.opacity=planShadow.material.opacity;return o
}
planShadow.rotation.x=-pi/2;planShadow.position.y=-.104;planShadow.renderOrder=-5;planShell.add(planShadow)
function setPlanLook(name){
 const look=planLooks[name]
 planBackground=look.background;planStudio=look.studio;planCut.color.set(look.cut);planOutside.color.set(look.outside);planShadow.material.opacity=look.shadow;flatShell?.group.traverse(o=>{if(o.renderOrder===-5)o.material.opacity=look.shadow})
}
{
 planOutside.onBeforeCompile=cutOpening
 const saved=g;g=planShell;part='wall-tile'
 function piece(side,tall,[x0,x1,z0,z1],y0,y1,material,capped=true){
  const x=(x0+x1)/2,z=(z0+z1)/2,w=x1-x0,d=z1-z0,meshes=[box(x,(y0+y1)/2,z,w,y1-y0,d,material)]
  // Every side of the model has its own shade, like paper in the light of a window: +x, -x, up, down, +z, -z.
  if(material===planOutside)meshes[0].geometry.setAttribute('color',new T.Float32BufferAttribute([.84,.96,1,.6,.90,.78].flatMap(shade=>Array(12).fill(shade)),3))
  if(capped)meshes.push(box(x,y1+.004,z,w,.008,d,planCut))
  for(const mesh of meshes)planSides[side].push([mesh,tall])
 }
 const t=.10,low=.004,under=-.10
 // [side, low height, outer footprints, tiled inner footprints]
 for(const [side,height,outer,inner] of [
  ['W',low,[[-.937-t,-.937,-1.694-t,1.474+t]],[[-.937,-.913,-1.694,1.474]]],
  ['N',.86,[[-.937,.937,1.474,1.474+t]],[[-.937,.937,1.450,1.474]]],
  ['E',low,[[.937,.937+t,-.912-t,.094],[.937,.937+t,.806,1.474+t]],[[.913,.937,-.912,.094],[.913,.937,.806,1.474]]],
  ['S',low,[[-.937,.119+t,-1.694-t,-1.694],[.119,.119+t,-1.694,-.912],[.119+t,.937,-.912-t,-.912]],
   [[-.937,.119,-1.694,-1.402],[.002,.119,-1.402,-.888],[.002,.937,-.912,-.601]]]
 ]){
  for(const area of outer){piece(side,false,area,under,height,planOutside);piece(side,true,area,under,planFull,planOutside)}
  for(const area of inner){piece(side,false,area,0,height,stone);piece(side,true,side==='E'?[area[0],area[1],Math.max(area[2],-.601),area[3]]:area,2.6,planFull,stone)}
 }
 piece('E',true,[.937,.937+t,.094,.806],2.29,planFull,planOutside)
 piece('E',false,[.913,.937+t,.094,.806],under,low,planOutside) // the cut wall runs on under the door
 piece('E',true,[.913,.937,.094,.806],2.6,planFull,stone)
 // The cabinet has no side of its own: in the room the wall hides it.
 piece('S',true,[.913,.916,-.85,-.60],1.39,2.6,noce,false)
 g=saved
}
const planFree=new Set(['floor-tile','toilet','washer','dryer','worktop','vanity-shelf','shower-drain'])
// Sides are fixed while everything is closed, so an open leaf still belongs to its wall.
const closedSide=new Map()
function planSide(mesh){
 const id=parts.get(mesh)
 if(planFree.has(id))return
 if(id==='paper-holder')return sideOf(mesh)
 if(!closedSide.has(mesh))closedSide.set(mesh,sideOf(mesh))
 return closedSide.get(mesh)
}
function sideOf(mesh){
 mesh.geometry.boundingBox??mesh.geometry.computeBoundingBox()
 const c=mesh.localToWorld(mesh.geometry.boundingBox.getCenter(new V()))
 if(c.z<-1.35&&c.x>-.86||c.z<-.6&&c.x>.88)return 'S'
 return c.z>1.27?'N':c.x<-.74?'W':c.x>.88?'E':c.z<-.5?'S':undefined
}
function showWalls(){for(const mesh of planHidden.splice(0))mesh.visible=true;flatShell?.show()}
let planAngle,planTilt,planNear
function cutWalls(near){
 planNear=near
 showWalls();model.updateMatrixWorld(true)
 if(whole)near=flatShell.cut(whole.room,...planView?[Math.sin(planAngle),Math.cos(planAngle)]:[])
 else if(shownLayers.size)return tintFrame(near)
 model.traverse(mesh=>{if(mesh.isMesh&&mesh.visible&&near.includes(planSide(mesh))){mesh.visible=false;planHidden.push(mesh)}})
 if(!whole)for(const side in planSides)for(const [mesh,tall] of planSides[side])mesh.visible=tall!==near.includes(side)
}
function placePlanCamera(){
 const flat=Math.cos(planTilt),x=Math.sin(planAngle),z=Math.cos(planAngle)
 camera.position.set(x*flat,Math.sin(planTilt),z*flat).multiplyScalar(whole?45:12).add(whole?.at??planTarget);camera.lookAt(whole?.at??planTarget)
 const near=(x>0?'E':'W')+(z>0?'N':'S')
 if(near!==planNear)cutWalls(near)
 dirty=true
}
const boardName='Щиток',systemsBackground=new T.Color(paper)
let boardView=false
const shownLayers=new Set()
// yaw and pitch: where the middle of the frame looks. side and rise: how far the frame has slid on top of the usual, see positions.
let topView=false,planView=false,dirty=true,pitch,yaw,side=0,rise=0,fov,viewname
const fovFor=aspect=>whole?flatFov(aspect):Math.min(108,Math.max(fov,2*Math.atan((planView?.19:topView?.06:.56)/aspect)*180/pi))
// On an upright screen the whole flat fits, on a wide one its height does and the room one came from is nearer to the middle.
const flatFov=aspect=>2*Math.atan(Math.max(planView?6.2/45:6.3/70,(planView?6.6/45:4.4/70)/aspect))*180/pi
function flatAt(room){
 const {centres}=flatShell,near=canWidth()>canHeight()?planView?.4:.15:0
 return new V(...[0,1].map(k=>centres.flat[k]+(centres[room][k]-centres.flat[k])*near).toSpliced(1,0,planView?-.1:0))
}
// The styles hold the canvas to the screen and it is measured there. innerWidth grows on a phone together with anything wider than the screen, the canvas itself included.
const canWidth=()=>can.clientWidth,canHeight=()=>can.clientHeight
function resize(){R.setPixelRatio(Math.min(2,devicePixelRatio));R.setSize(canWidth(),canHeight(),false);camera.aspect=canWidth()/canHeight();camera.fov=fovFor(camera.aspect);aim()}
// Up to a third of a radian the frame slides over an upright camera, so vertical lines stay vertical. Only beyond it the camera leans.
const upright=angle=>.32*Math.tanh(angle/.32)
function aim(){
 const flat=planView||topView,over=flat?0:side,up=flat?0:upright(pitch)+rise
 if(!flat)camera.rotation.set(pitch-up,yaw-over,0,'YXZ')
 camera.updateProjectionMatrix()
 const e=camera.projectionMatrix.elements;e[8]=-Math.tan(over)*e[0];e[9]=Math.tan(up)*e[5]
 camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();dirty=true
}
function view(name){
 if(realism?.view(name)){viewname=name;return}
 comeBack()
 if([boardName,planName,flatPlan,flatTop].includes(name))finish()
 const here=whole?.menu??roomNow(),room=whole?.room??(inLivingRoom()?'living':camera.position.z>3?'bedroom':'hall')
 if(whole){for(const [id,t] of whole.doors)Object.assign(mechanisms[id],{t,target:t});whole=undefined;showWalls();flatShell.leave();for(const m of Object.values(mechanisms))m.apply(m.t,m.target)}
 if(boardView!==(name===boardName))toggle('wc-cabinet',boardView=name===boardName)
 if(pinned)hideCard()
 viewname=name;const [x,y,z,a,b,c,f,lines]=positions[name]??stills[name]??hallViews[name]??flatViews[name];fov=f;topView=name==='Сверху'||name===flatTop;planView=name===planName||name===flatPlan
 if(name in flatViews){
  whole={room,menu:here,at:flatAt(room),doors:flatShell.open.map(id=>[id,mechanisms[id].target])}
  for(const id of flatShell.open){const m=mechanisms[id];m.t=m.target=1;m.apply(1,1)}
 }
 planShell.visible=planView&&!whole&&!shownLayers.size;document.body.classList.toggle('plan',planShell.visible||Boolean(whole));planNear=undefined;showWalls();showInsides()
 scene.background=shownLayers.size?systemsBackground:planView||whole?planBackground:roomBackground;camera.near=whole?planView?25:70-flatShell.sight:planView||topView?5:.014;camera.far=whole?90:30
 fillLight();roof.visible=!topView&&!planView;$('#cross').style.display=topView||planView?'none':'grid'
 camera.position.set(x,y,z);camera.rotation.order='YXZ';camera.lookAt(a,b,c);if(topView)camera.rotateZ(pi);pitch=camera.rotation.x;yaw=camera.rotation.y
 if(whole&&topView){camera.position.x+=whole.at.x;camera.position.z+=whole.at.z;cutWalls()}
 side=lines==='square'?yaw-Math.round(yaw/pi*2)*pi/2:0;rise=lines?pitch-upright(pitch):0
 if(planView){planAngle=-pi/4;planTilt=whole?.92:.72;placePlanCamera()}else if(!whole)tintFrame()
 hall.visible=mechanisms.door.t>0&&!planView&&!hallway;watchHallway()
 document.querySelectorAll('nav button').forEach(o=>o.classList.toggle('on',(o.dataset.view??o.textContent)===name));resize();showActive()
}
// The button of the view stands whole inside a bar that scrolls, in the middle where it can.
function showActive(){for(const bar of document.querySelectorAll('footer nav')){const on=bar.querySelector('.on');if(!on||bar.scrollWidth<=bar.clientWidth)continue;const a=on.getBoundingClientRect(),b=bar.getBoundingClientRect();bar.scrollLeft+=(a.left+a.right-b.left-b.right)/2}}
addEventListener('resize',()=>requestAnimationFrame(showActive))
// The build has already put a button for every view into the page.
for(const button of document.querySelectorAll('#views button'))button.onclick=()=>view(button.textContent)
for(const button of document.querySelectorAll('#hall-views button'))button.onclick=()=>view(button.dataset.view)
for(const button of document.querySelectorAll('[data-room]'))button.onclick=()=>{$('#room-picker').hidePopover();goTo(button.dataset.room)}
const picker=$('#wood-picker'), woodToggle=$('#wood-toggle'), woodStatus=$('#wood-status')
const woodButtons=new Map()
const originalNames=woods.map(material=>material.name)
let selectedWood=defaultWood, selectedMap=startMap, woodRequest=0
function applyWood(option,map){
 selectedWood=option
 selectedMap=map
 const original=option===originalWood
 woods.forEach((material,group)=>{
  material.map=material.bumpMap=map
  material.color.setHex(original?0xd0cecc:0xffffff)
  material.name=original?originalNames[group]:option.manufacturer+' '+option.code
 })
 for(const [id,button] of woodButtons)button.setAttribute('aria-pressed',String(id===option.id))
 $('#wood-thumbnail').src=option.thumbnail
 $('#wood-thumbnail').hidden=false
 woodToggle.title=option.manufacturer+' '+option.code+' · '+option.name
 dirty=true
}

async function chooseWood(option){
 const request=++woodRequest
 if(option===selectedWood){
  woodStatus.textContent=''
  $('#save').disabled=false
  picker.hidePopover()
  return
 }
 woodStatus.textContent='Загружаю '+option.name+'…'
 $('#save').disabled=true
 try{
  const map=await woodMap(option)
  if(request!==woodRequest){
   if(map!==oak)map.dispose()
   return
  }
  const previous=selectedMap
  applyWood(option,map)
  if(previous!==oak)previous.dispose()
  woodStatus.textContent=''
  picker.hidePopover()
 }catch(error){
  if(request===woodRequest)woodStatus.textContent='Декор не загрузился. Можно выбрать его снова.'
  console.error(error)
 }finally{
  if(request===woodRequest)$('#save').disabled=false
 }
}

for(const option of woodCatalog){
 const button=document.createElement('button')
 button.type='button'
 button.innerHTML=`<img loading="lazy" src="${option.thumbnail}" alt=""><span><strong>${option.name}</strong><span class="wood-code">${option===originalWood?'Твой образец · ':''}${option.manufacturer} · ${option.code}</span></span>`
 button.onclick=()=>chooseWood(option)
 woodButtons.set(option.id,button)
 $('#wood-options').append(button)
}
applyWood(defaultWood,startMap)
woodToggle.disabled=false

// Every option lives in the top right corner: a short name with a list under it.
for(const menu of document.querySelectorAll('.menu')){
 const toggle=$(`[popovertarget=${menu.id}]`)
 const place=()=>{
  const {left,top,bottom}=toggle.getBoundingClientRect()
  // The list of rooms stands over its button at the bottom of the screen.
  if(toggle.closest('footer'))menu.style.bottom=canHeight()-top+8+'px';else menu.style.top=bottom+8+'px'
  menu.style.left=Math.max(12,Math.min(left,canWidth()-(menu.offsetWidth||(menu===picker?350:210))-12))+'px'
 }
 // Placed before the first paint; the toggle event only refines the width.
 menu.addEventListener('beforetoggle',event=>{if(event.newState==='open')place()})
 menu.addEventListener('toggle',event=>{
  const open=event.newState==='open'
  toggle.setAttribute('aria-expanded',String(open))
  if(open){keys.clear();place();menu.querySelector('[aria-pressed=true]')?.focus()}
 })
 addEventListener('resize',()=>{if(menu.matches(':popover-open'))place()})
}
function options(name,apply){
 const buttons=[...document.querySelectorAll(`[data-${name}]`)]
 const choose=value=>{
  apply(value)
  for(const button of buttons)button.setAttribute('aria-pressed',String(button.dataset[name]===value))
  dirty=true
 }
 for(const button of buttons)button.onclick=()=>{choose(button.dataset[name]);button.closest('.menu').hidePopover()}
}
options('holder',place=>{
 placePaperHolder(place)
 // Show the result when the current view does not include the box.
 if(planView)cutWalls(planNear)
 else if(!['Унитаз','Дверь','Сверху'].includes(viewname))view('Унитаз')
})

// The corner between the two windows: free or the desk.
let cornerChoice='empty'
options('corner',value=>{cornerChoice=value;living?.corner(value);if(whole)cutWalls(planNear)})

// Hold Command or Control to identify the object under the cursor.
const objects=/*OBJECTS*/ {}, refs=/*REFS*/ {}
// Layer 3: behind a wall for the last frame, see src/rooms/hallway/sight.js. A click counts from where one stands now.
const card=$('#inspect'),raycaster=new T.Raycaster(),allParts=[...parts.keys()]
raycaster.layers.enable(3)
let pinned=false,closed,pointer,inspecting=false,inspected,inspectedWood,pending=false,lastGap=0
function setInspecting(on){
 if(on)pending=true
 if(on===inspecting)return
 inspecting=on
 if(!on)hideCard()
}
function hideCard(){card.hidden=true;pinned=false;inspected=undefined;can.style.cursor=''}
const shown=object=>{for(;object;object=object.parent)if(!object.visible)return false;return true}
function hitAt([x,y]){
 camera.updateMatrixWorld()
 raycaster.setFromCamera(new T.Vector2(x/canWidth()*2-1,1-y/canHeight()*2),camera)
 // From above the ceiling is cut away.
 raycaster.near=whole?camera.near:0
 // The X-ray shows through ghosts, so solid things win over them.
 const hits=raycaster.intersectObjects(allParts.filter(shown),false)
 return (hits.find(({object})=>!object.userData.ghost)??hits[0])?.object
}
function partAt(point){const object=hitAt(point);return object&&parts.get(object)}
function references(object){
 if(object.wood&&selectedWood!==originalWood)return [{
  description:selectedWood.manufacturer+' '+selectedWood.name+', образец из каталога',
  article:selectedWood.code,url:selectedWood.page,photo:selectedWood.thumbnail
 }]
 return object.refs.map(id=>refs[id])
}
// Photos of the cards come right after the scene and stay in the page, so a card opens at once and does not need the network.
const photos=new Map()
async function loadPhotos(){
 // Photos of the bedroom wait until somebody goes there.
 const idsOf=far=>Object.entries(objects).filter(([id])=>(/^bed(-|$)/.test(id)&&!bedroom||/^(kit|liv)-/.test(id)&&!living)===far).flatMap(([,o])=>o.refs??[]),here=new Set(idsOf(false)),later=new Set(idsOf(true).filter(id=>!here.has(id)))
 const queue=[...new Set([...Object.entries(refs).filter(([id])=>!later.has(id)).map(([,ref])=>ref),...woodCatalog.map(option=>({photo:option.thumbnail}))].map(ref=>ref.photo))].filter(url=>url&&!/^(data|blob):/.test(url)&&!photos.has(url))
 let missed=false
 await Promise.all([1,2,3,4].map(async()=>{
  for(let url;url=queue.shift();)try{
   const answer=await fetch(url);if(!answer.ok)throw Error(answer.status)
   photos.set(url,URL.createObjectURL(await answer.blob()))
   for(const image of card.querySelectorAll('img'))if(image.dataset.photo===url)image.src=photos.get(url)
  }catch{missed=true}
 }))
 if(missed)setTimeout(loadPhotos,5000);else window.photosReady=true
}
function element(tag,text,parent=card){
 const node=document.createElement(tag)
 node.textContent=text;parent.append(node)
 return node
}
function fillCard(id,anchor){
 const chosen=bedroom?.choices[id]??living?.choices?.[id],own=objects[id+'-'+chosen?.now()],object=own??objects[id],found=references(object)
 card.replaceChildren()
 card.dataset.part=id
 const close=element('button','✕');close.className='close';close.ariaLabel='Закрыть';close.onclick=hideCard
 element('h2',object.name)
 if(object.note)element('p',object.note)
 // Finishes of this very thing: a press changes it at once.
 if(chosen){
  const list=element('div','');list.className='choices'
  for(const [key,name,more,photo] of chosen.list){
   const button=element('button','',list),image=element('img','',button),text=element('span',name,button);image.src=photo;image.alt='';element('small',more,text)
   button.dataset.choice=key;button.setAttribute('aria-pressed',String(chosen.now()===key))
   button.onclick=async()=>{button.setAttribute('aria-busy','true');try{await chosen.set(key);dirty=true;if(card.dataset.part===id&&!card.hidden)fillCard(id,anchor)}catch(error){console.error(error);text.lastChild.textContent='Не загрузилось. Нажмите ещё раз'}finally{button.removeAttribute('aria-busy')}}
  }
 }
 if(!found.length&&!object.note)element('p','Образцов и ссылок нет')
 for(const ref of found){
  const block=element('section','')
  if(ref.photo){
   const image=element('img','',block)
   image.onload=()=>{image.hidden=false;if(image.isConnected){placeCard(anchor);lastGap=pointer?gapToCard(pointer):0}}
   // No broken picture: the space stays empty until the photo arrives.
   image.onerror=()=>{image.hidden=true}
   image.dataset.photo=ref.photo;image.src=photos.get(ref.photo)??ref.photo;image.alt='Фото образца: '+ref.description
  }
  element('p',ref.description,block)
  if(ref.article)element('small','Артикул '+ref.article,block)
  if(!ref.photo)element('small','Фото образца нет',block)
  if(ref.url){
   const link=element('a','Открыть каталог ↗',block)
   link.href=ref.url;link.target='_blank';link.rel='noopener'
   // Control+click on macOS opens a menu instead of the link.
   link.oncontextmenu=e=>{if(e.ctrlKey&&e.button===0){e.preventDefault();open(link.href,'_blank','noopener')}}
  }else element('small','Ссылки на каталог нет',block)
 }
}
// On a phone the card is a sheet at the bottom, the styles place it.
const bottomCard=matchMedia('(hover:none) and (max-width:700px),(hover:none) and (max-height:500px)')
function placeCard([x,y]){
 if(bottomCard.matches){card.style.left=card.style.top='';return}
 const {width,height}=card.getBoundingClientRect(),space=16,edge=8
 // The list of the switchboard lies above the card.
 const right=x+space+width+edge<=(hallSystems.matches(':popover-open')?hallSystems.getBoundingClientRect().left:canWidth())
 card.style.left=Math.max(edge,right?x+space:x-space-width)+'px'
 card.style.top=T.MathUtils.clamp(y-height/3,edge,Math.max(edge,canHeight()-height-edge))+'px'
}
function gapToCard([x,y]){
 const {left,right,top,bottom}=card.getBoundingClientRect()
 return Math.hypot(Math.max(left-x,0,x-right),Math.max(top-y,0,y-bottom))
}
function inspect(){
 if(!inspecting||!pending||!pointer)return
 pending=false
 if(drag)return hideCard()
 if(!card.hidden&&inspectedWood===selectedWood){
  // Let the cursor reach the link without switching to objects on the way.
  const gap=gapToCard(pointer),approaching=gap<lastGap&&gap<60
  lastGap=gap
  if(approaching)return
 }
 const id=partAt(pointer)
 if(!id)return hideCard()
 can.style.cursor='help'
 if(id===inspected&&inspectedWood===selectedWood)return
 fillCard(id,pointer)
 inspected=id;inspectedWood=selectedWood
 card.hidden=false
 placeCard(pointer);lastGap=gapToCard(pointer)
}
can.addEventListener('pointerleave',e=>{if(!pinned&&!card.contains(e.relatedTarget)){pointer=undefined;hideCard()}})
card.addEventListener('pointerleave',e=>{if(!pinned&&e.relatedTarget!==can){pointer=undefined;hideCard()}})
// Control+click on macOS and a held finger would open the browser menu over the popup.
can.addEventListener('contextmenu',e=>{if(e.ctrlKey||e.pointerType==='touch')e.preventDefault()})
function pinCard(id){fillCard(id,pointer);inspected=id;inspectedWood=selectedWood;pinned=true;card.hidden=false;placeCard(pointer)}
// A finger held on an object opens its card, in the live scene and in «Реализм». These listeners stay while the modes change the handlers below.
const slack=e=>e.pointerType==='touch'?10:6
let holding,heldFrom
can.addEventListener('pointerdown',e=>{
 clearTimeout(holding);if(e.metaKey||e.ctrlKey)return
 pointer=heldFrom=[e.clientX,e.clientY];closed=pinned&&inspected;if(pinned)hideCard()
 if(e.pointerType==='touch'&&e.isPrimary)holding=setTimeout(()=>{const id=partAt(pointer);pressed=null;if(id){drag=null;pinCard(id)}},450)
})
can.addEventListener('pointermove',e=>{if(heldFrom&&Math.hypot(e.clientX-heldFrom[0],e.clientY-heldFrom[1])>=slack(e))clearTimeout(holding)})
for(const end of ['pointerup','pointercancel'])can.addEventListener(end,()=>clearTimeout(holding))

let drag,pressed,hovering=false
const fingers=new Map()
can.onpointerdown=e=>{
 if(e.metaKey||e.ctrlKey)return
 if(e.isPrimary)fingers.clear()
 can.setPointerCapture(e.pointerId);fingers.set(e.pointerId,[e.clientX,e.clientY])
 // The second finger turns the drag into a pinch.
 drag=fingers.size>1?null:[e.clientX,e.clientY];pressed=drag&&[...drag]
}
can.onpointerup=can.onpointercancel=e=>{
 const click=e.type==='pointerup'&&drag&&pressed;drag=pressed=null
 fingers.delete(e.pointerId)
 // The finger that stays goes on turning from where it is.
 if(fingers.size===1)drag=[...fingers.values()][0]
 if(!click)return
 const mesh=hitAt(click)
 // There is no Command key on a phone: a tap on an object that does nothing tells what it is.
 if(e.pointerType==='touch'&&mesh&&!reacts(mesh))showCatalogue(mesh);else act(mesh)
}
can.onpointermove=e=>{pointer=[e.clientX,e.clientY];setInspecting(e.metaKey||e.ctrlKey)
 const last=fingers.get(e.pointerId)
 if(last)fingers.set(e.pointerId,pointer)
 if(last&&fingers.size===2){
  const other=[...fingers].find(([id])=>id!==e.pointerId)[1],gap=p=>Math.max(1,Math.hypot(p[0]-other[0],p[1]-other[1]))
  return zoom(camera.fov*gap(last)/gap(pointer))
 }
 if(!drag){hovering=e.pointerType==='mouse';return}
 if(pressed&&Math.hypot(e.clientX-pressed[0],e.clientY-pressed[1])<slack(e))return
 pressed=null
 let dx=e.clientX-drag[0],dy=e.clientY-drag[1];drag=[e.clientX,e.clientY]
 if(planView){planAngle-=dx*.007;planTilt=T.MathUtils.clamp(planTilt+dy*.005,.45,1.35);placePlanCamera()}
 else if(whole){
  // The floor follows the finger.
  const step=2*70*Math.tan(camera.fov*pi/360)/canHeight(),[a,b,c,e]=flatShell.limits
  camera.position.x=T.MathUtils.clamp(camera.position.x+dx*step,a,b);camera.position.z=T.MathUtils.clamp(camera.position.z+dy*step,c,e)
 }
 else if(topView){camera.position.x+=dx*.003;camera.position.z+=dy*.003}
 // A camera turned by hand comes back to its own axis.
 else{const back=Math.exp(-.016*Math.hypot(dx,dy));side*=back;rise*=back;yaw-=dx*.004;pitch=T.MathUtils.clamp(pitch-dy*.004,-1.52,1.52);aim()}
 dirty=true}
function zoom(angle){camera.fov=whole?T.MathUtils.clamp(angle,1.5,28):T.MathUtils.clamp(angle,topView?4:planView?7:25,planView?60:110);aim()}
// A pinch on a trackpad comes as a wheel with Control and tiny steps.
can.onwheel=e=>{if(e.ctrlKey)e.preventDefault();zoom(e.ctrlKey?camera.fov*Math.exp(e.deltaY*.01):camera.fov+e.deltaY*(whole?.0012*camera.fov:topView?.005:planView?.015:.035))}
addEventListener('resize',resize)
const code=e=>({ArrowUp:'w',ArrowDown:'s',ArrowLeft:'a',ArrowRight:'d'})[e.code]||e.code.slice(3).toLowerCase()
onkeydown=e=>{
 if(e.key==='Meta'||e.key==='Control'){keys.clear();setInspecting(true)}
 // Browser shortcuts never move the camera. macOS sends no keyup for them.
 if(e.metaKey||e.ctrlKey)return
 if(picker.matches(':popover-open'))return
 if(e.code==='Escape')view(viewname)
 keys.add(code(e))
}
onkeyup=e=>{
 keys.delete(code(e))
 if(!e.metaKey&&!e.ctrlKey)setInspecting(false)
}
onblur=()=>{keys.clear();setInspecting(false)}
document.addEventListener('visibilitychange',()=>{if(document.hidden)setInspecting(false)})
document.querySelectorAll('[data-k]').forEach(b=>{b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);keys.add(b.dataset.k)};b.onlostpointercapture=()=>keys.delete(b.dataset.k)})
/*ACTIONS*/
applyLight()
// «Реализм» shows ready pictures instead of the scene and holds the camera while it is on. Its code and pictures load on the first click.
let realism
if(files.realism){
 const button=$('#realism-toggle')
 button.hidden=false
 button.onclick=async()=>{
  button.setAttribute('aria-busy','true')
  try{
   const {Realism}=await import('./src/rooms/bathroom/realism.js')
   realism??=new Realism({
    renderer:R,scene,camera,canvas:can,keys,positions,view,resize,
    viewname:()=>viewname,dirty:()=>dirty,touch(){dirty=true},drawn(){dirty=false},
    point(e){pointer=[e.clientX,e.clientY];setInspecting(e.metaKey||e.ctrlKey)},
    pose:()=>({name:viewname,x:camera.position.x,y:camera.position.y,z:camera.position.z,yaw,pitch,slide:1,side,rise,fov:camera.fov}),
    restore(pose){view(pose.name);camera.position.set(pose.x,pose.y,pose.z);({yaw,pitch,side,rise}=pose);camera.fov=pose.fov;aim()},
    // Everything open closes, the water stops: the pictures show the room at rest.
    calm(){
     if(systemsPicker.matches(':popover-open'))systemsPicker.hidePopover()
     for(const menu of document.querySelectorAll('.menu:popover-open'))menu.hidePopover()
     shower(null);for(const id of ['basin','hygienic',...water['kit-tap']?['kit-tap']:[]])pour(id,false)
     for(const id in mechanisms)if(id!=='shower-mode'&&!id.startsWith('key: '))Object.assign(mechanisms[id],{target:0,closeAt:undefined})
     hideCard();can.style.cursor='';dirty=true
    }
   },files.realism,button)
   realism.toggle()
  }catch(error){console.error(error);button.setAttribute('aria-busy','false');fail('«Реализм» не загрузился. Проверьте связь и попробуйте ещё раз.')}
 }
}
$('#save').onclick=async()=>{
 const button=$('#save')
 button.disabled=true
 woodToggle.disabled=true
 finish();comeBack();hallway?.update(false,lampLevel.value)
 const shownBefore=[...shownLayers];setSystems([])
 showWalls();mirror.visible=false;roof.visible=true;mirrorBackup.visible=true
 // The file gets the model as it was built, with its first materials.
 const worn=[],asFile=new Map([...inFile].map(([material,make])=>[material,make()]))
 model.traverse(o=>{if(asFile.has(o.material)){worn.push([o,o.material]);o.material=asFile.get(o.material)}})
 roomLight.dress(false)
 try{
  const {GLTFExporter}=await import('three/examples/jsm/exporters/GLTFExporter.js')
  showInsides(true)
  const data=await new GLTFExporter().parseAsync(model,{binary:true,maxTextureSize:4096})
  const link=document.createElement('a'),url=URL.createObjectURL(new Blob([data]))
  link.download='Erding-Pearl.glb';link.href=url;link.click()
  setTimeout(()=>URL.revokeObjectURL(url),30000)
 }catch(error){
  console.error(error)
  button.textContent='Повторить GLB'
 }finally{
  for(const [o,material] of worn)o.material=material
  roomLight.dress(true)
  mirror.visible=true;mirrorBackup.visible=false;roof.visible=!topView&&!planView;setSystems(shownBefore);dirty=true
  button.disabled=false
  woodToggle.disabled=false
 }
}
let prev=0
function render(ms){
 const dt=Math.min(.05,(ms-prev)/1000);prev=ms
 if(realism?.on){animate(dt);if(realism.frame(dt))pending=true;inspect();requestAnimationFrame(render);return}
 if(keys.size&&!topView&&!planView){
 let u=(keys.has('d')-keys.has('a'))*dt,v=(keys.has('s')-keys.has('w'))*dt,p=camera.position
 // Through the open door one walks out of the bathroom.
 if(hallway?.walk(p,Math.cos(yaw)*u+Math.sin(yaw)*v,Math.cos(yaw)*v-Math.sin(yaw)*u))dirty=true
 else{
 p.x=T.MathUtils.clamp(p.x+Math.cos(yaw)*u+Math.sin(yaw)*v,-.79,p.z<-.54?-.102:.79)
 // A view may stand above the worktop, further than one can walk: from there the way leads only back.
 p.z=T.MathUtils.clamp(p.z+Math.cos(yaw)*v-Math.sin(yaw)*u,p.x>-.102?-.54:-1.26,Math.max(.706,p.z));dirty=true}}
 animate(dt)
 if(dirty)watchHallway()
 if(drag||keys.size)movedAt=ms
 if(dirty){hallway?.sight.from(hallway.root.visible&&!whole&&!shownLayers.size?camera.position:null);R.render(scene,camera);if(shownLayers.size)callouts.draw(R,camera,shownLayers,[$('header').offsetHeight,$('footer').offsetHeight],takenByList());dirty=false;pending=true}
 inspect();hover()
 requestAnimationFrame(render)}
roomLight.fit(model)
// The floor in the doorway, made after the light is fitted: the maps still hold the old sill and the old leaf. At the next baking docs/live-light.md moves this into the model.
// The stone of the room runs on to the middle of the closed leaf and meets Bergen Maple there at one height, see src/rooms/hallway/hallway.js.
{
 const from=.9122,to=1.0440,end=1.0458,row=.4615,half=.00075,low=.10,high=.80
 // The leaf hangs 7 mm above the floor. Its base starts behind the frame, like a rebate, so it passes the frame when it opens.
 const base=model.getObjectByName('Скрытая дверь • основа'),p=base.geometry.attributes.position
 for(let i=0;i<p.count;i++){if(p.getY(i)<0)p.setY(i,p.getY(i)+.014);if(p.getZ(i)>0)p.setZ(i,p.getZ(i)-.0185)}
 base.geometry.computeBoundingBox();base.geometry.computeBoundingSphere()
 // A picture of the old top face: where a point of the floor lies in the light map.
 model.updateMatrixWorld(true)
 const at=new V(),up=new V(),corners=(o,name)=>{
  const {position,normal,[name]:data}=o.geometry.attributes,list=[]
  for(let i=0;i<position.count;i++)if(up.fromBufferAttribute(normal,i).transformDirection(o.matrixWorld).y>.9){at.fromBufferAttribute(position,i).applyMatrix4(o.matrixWorld);list.push([at.x,at.z,data.getX(i),data.getY(i),data.itemSize>2?data.getZ(i):0])}
  const [a]=list,x=list.find(c=>Math.abs(c[0]-a[0])>.01&&Math.abs(c[1]-a[1])<.001),z=list.find(c=>Math.abs(c[1]-a[1])>.01&&Math.abs(c[0]-a[0])<.001)
  return {code:a[4],where:(px,pz)=>[2,3].map(k=>a[k]+(x[k]-a[k])*(px-a[0])/(x[0]-a[0])+(z[k]-a[k])*(pz-a[1])/(z[1]-a[1]))}
 }
 const tiles=[];model.traverse(o=>{if(o.name==='Плитка пола')tiles.push([new T.Box3().setFromObject(o),o])})
 const light=corners(oldSill,'baked'),sheets=[]
 const sheet=(x0,x1,z0,z1,y,m,name,photo,dim)=>{
  const geometry=new T.PlaneGeometry(x1-x0,z1-z0).rotateX(-pi/2).translate((x0+x1)/2,y,(z0+z1)/2),{position,uv}=geometry.attributes,baked=new Float32Array(12)
  if(photo)for(let i=0;i<4;i++)uv.setXY(i,...photo.where(position.getX(i),position.getZ(i)))
  for(let i=0;i<4;i++)baked[i*3+2]=light.code-light.code%4+(photo?corners(photo.o,'baked').code%4:0)
  roomLight.wear(geometry,'baked',baked,3);roomLight.wear(geometry,'dim',new Float32Array(4).fill(dim),1)
  const o=new T.Mesh(geometry,m);o.name=name;model.add(o);parts.set(o,'floor-tile');allParts.push(o);sheets.push({position,baked:geometry.attributes.baked});return o
 }
 for(const [z0,z1] of [[low,row-half],[row+half,high]]){
  const [,o]=tiles.find(([b])=>Math.abs(b.max.x-.91225)<.001&&b.min.z<(z0+z1)/2&&b.max.z>(z0+z1)/2)
  sheet(from,to,z0,z1,-.00003,stone,'Плитка пола • проём двери',{o,...corners(o,'uv')},0)
 }
 sheet(from,end+.0005,low,high,-.003,grout,'Шов пола под дверью',undefined,.65)
 oldSill.visible=false;parts.delete(oldSill)
 // The map was baked with the leaf closed, its last centimetres lie in the shadow of the leaf. The open door shows them in the light of the floor before it.
 const lay=open=>{for(const {position,baked} of sheets){
  for(let i=0;i<4;i++){const x=position.getX(i),k=(x-from)/(to-from);baked.setXY(i,...light.where(T.MathUtils.lerp(Math.min(Math.max(x,.9142),1.0498),.9142+k*.0508,open),position.getZ(i)))}
  baked.needsUpdate=true
 }}
 // The frame had the leaf against its last centimetres: open, it shows the light of the part before them.
 const frames=doorFrame.map(({geometry:{attributes:{position,baked}}})=>{
  const shut=baked.array.slice(),pairs=[]
  for(let i=0;i<24;i++)if(shut[i*3]&&position.getZ(i)<0)for(let j=i-i%4;j<i-i%4+4;j++)if(position.getZ(j)>0&&Math.abs(position.getX(i)-position.getX(j))+Math.abs(position.getY(i)-position.getY(j))<.001)pairs.push([i,j])
  return {baked,shut,pairs}
 })
 const clear=open=>{for(const {baked,shut,pairs} of frames){for(const [i,j] of pairs)for(const k of [0,1])baked.array[i*3+k]=T.MathUtils.lerp(shut[i*3+k],shut[j*3+k],.52*open);baked.needsUpdate=true}}
 const {door}=mechanisms,{apply}=door
 door.apply=(t,opening)=>{apply(t,opening);const open=T.MathUtils.smoothstep(t,.17,.45);lay(open);clear(open)};lay(0)
}
view('Умывальник')
// Shaders for the mirror, then for the screen. The driver compiles each set in parallel, the page stays responsive meanwhile.
{
 scene.updateMatrixWorld(true)
 R.setRenderTarget(mirror.getRenderTarget());await R.compileAsync(scene,camera)
 R.setRenderTarget(null);await R.compileAsync(scene,camera)
}
render(0);$('#load').hidden=true;$('#poster')?.remove();performance.mark('scene')
workWhenIdle()
// Hooks for the popup checks.
window.partNames=()=>[...parts.values()]
window.cardImages=id=>{fillCard(id,[0,0]);return [...card.querySelectorAll('img')]}
window.realism=()=>realism
window.leverTips=()=>{model.updateMatrixWorld(true);return doorLevers.map(o=>new T.Box3().setFromObject(o).min.y)}
// Ends of a pipe on the drawing, by the start of its name.
window.pipeEnds=name=>{let path;systems.traverse(o=>{if(o.name.startsWith(name))path??=o.geometry?.parameters?.path});return [0,1].map(t=>path.getPointAt(t).toArray())}
window.callouts=()=>callouts.items.filter(item=>item.group?.visible).map(({title,rect})=>({title,rect:rect??[0,0,0,0]}))
window.partAt=(x,y)=>document.elementFromPoint(x,y)===can?partAt([x,y]):undefined
// A drawing keeps the size of its texts: a bigger picture is a sharper one.
window.capture=(name,w,h,systems=[])=>{setSystems(systems);view(name);settle();const sharp=systems.length?Math.max(1,w/900):1;R.setPixelRatio(sharp);R.setSize(w/sharp,h/sharp,false);camera.aspect=w/h;camera.fov=fovFor(camera.aspect);aim();R.render(scene,camera);if(shownLayers.size)callouts.draw(R,camera,shownLayers);return can.toDataURL()}
// The frame of a camera of the master scene: VIEWS in scripts/blender/bathroom.py. half: tangent of half the width, shift: of the way the frame slides up.
window.shoot=({from,to,half,shift=0,near=.02,width,height})=>{
 settle();showWalls();showInsides()
 const cam=new T.PerspectiveCamera(),tall=half*height/width
 cam.position.set(...from);cam.lookAt(to[0],from[1],to[2]);cam.updateMatrixWorld()
 cam.near=near;cam.far=30;cam.projectionMatrix.makePerspective(-half*near,half*near,(shift+tall)*near,(shift-tall)*near,near,30);cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()
 R.setPixelRatio(1);R.setSize(width,height,false);roof.visible=true;R.render(scene,cam);const image=can.toDataURL();resize();return image
}
// The hallway with the bathroom door as a GLB for scripts/blender/hallway.py, the named things stand open.
window.hallwayFile=async(ids=[])=>{
 await openHallway();finish();comeBack();const whole=ids.includes('door');for(const id in mechanisms)if(!/^(key: |hall-hook-)/.test(id))mechanisms[id].target=Number(ids.includes(id));settle();hallway.update(true,1);hallway.asFile(true);showInsides(true);mirror.visible=false;mirrorBackup.visible=true;hallway.root.visible=true
 const {GLTFExporter}=await import('three/examples/jsm/exporters/GLTFExporter.js'),data=await new GLTFExporter().parseAsync([hallway.root,whole?model:doorGroup],{binary:true,maxTextureSize:2048})
 mirror.visible=true;mirrorBackup.visible=false;hallway.asFile(false);for(const id of ids)mechanisms[id].target=0;settle();watchHallway()
 return new Promise(done=>{const reader=new FileReader();reader.onload=()=>done(reader.result);reader.readAsDataURL(new Blob([data]))})
}
window.stand=(x,y,z,a,b,c)=>{if(x!==undefined){camera.position.set(x,y,z);camera.rotation.order='YXZ';camera.lookAt(a,b,c);pitch=camera.rotation.x;yaw=camera.rotation.y;side=rise=0;resize();watchHallway()}return camera.position.toArray()}
window.hallwayRoot=()=>hallway.root
window.bedroomLoad=()=>openBedroom()
window.livingLoad=()=>openLiving()
window.choose=(id,key)=>{const wait=(bedroom?.choices[id]??living.choices[id]).set(key);dirty=true;return wait}
window.act=(id,name='')=>act([...parts.keys()].find(mesh=>parts.get(mesh)===id&&mesh.name.includes(name)))
// Capture a close-up of each wood surface for render and regression checks.
window.captureWood=id=>{
 const w=264,h=338
 settle()
 const mesh=model.getObjectByName(['Скрытая дверь • ProfilDoors Invisible','МДФ • фасад до угла','МДФ • фасад под умывальником'][id])
 const cam=new T.OrthographicCamera(-w/2/density,w/2/density,h/2/density,-h/2/density,.001,1)
 const point=mesh.localToWorld(new V(0,id===0?.23:0,0))
 cam.quaternion.copy(mesh.getWorldQuaternion(new T.Quaternion()))
 cam.position.copy(point).add(new V(0,0,.12).applyQuaternion(cam.quaternion))
 const ratio=R.getPixelRatio(),size=R.getSize(new T.Vector2())
 R.setPixelRatio(1);R.setSize(w,h,false);R.render(scene,cam)
 const image=can.toDataURL()
 R.setPixelRatio(ratio);R.setSize(size.x,size.y,false);dirty=true
 return image
}
