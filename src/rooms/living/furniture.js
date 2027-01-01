// What stands in the kitchen and living room: living.js builds the walls and calls furnish() when somebody comes to the hallway. The kitchen itself: kitchen.js.
// Metres, coordinates of the flat. docs/rooms/living-kitchen.md tells where the sizes come from.
import * as T from 'three'
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import {load,unzip} from '../../retry.js'
import {level} from '../hallway/light.js'
import {meshes,suede} from '../soft.js'
import {inLiving,track} from './light.js'
import {buildKitchen} from './kitchen.js'
import {shelves} from './shelves.js'
import {sofa as buildSofa} from './sofa.js'
import {table} from './table.js'
import {tvwall} from './tvwall.js'
const pi=Math.PI,V=T.Vector3,top=2.6

export async function furnish({kit,files,changed}){
 const {root,mesh,box,as,inside,mechanism,mechanisms,actions,toggle,blocks,materials}=kit
 const make=(name,color,roughness,metalness=0,more={},extra)=>inLiving(Object.assign(new T.MeshStandardMaterial({color,roughness,metalness,...more}),{name}),extra)
 const ahead=(m,k)=>Object.assign(m,{polygonOffset:true,polygonOffsetFactor:-k,polygonOffsetUnits:-k})
 const model=async url=>meshes(await load(url).then(unzip)),[sofaMesh,neva,vera,gear,laptop,quartz,screenMap,creases,porcelain]=await Promise.all([model(files.sofa),model(files.chair),model(files.armchair),model(files.appliances),model(files.laptop),kit.texture(files.stone),kit.texture(files.screen),kit.texture(files.linen),kit.texture(files.porcelain)])
 for(const map of [quartz,screenMap,porcelain]){map.colorSpace=T.SRGBColorSpace;map.anisotropy=8}creases.wrapS=creases.wrapT=T.RepeatWrapping;creases.anisotropy=8
 // One part per frame, unseen until everything is ready.
 const unseen=[];let mark=root.children.length
 const pause=()=>{for(const o of root.children.slice(mark))if(o.visible){o.visible=false;unseen.push(o)}mark=root.children.length;return new Promise(done=>setTimeout(done,4))}
 await pause()
 // --- finishes ---
 // Clear glass adds what it reflects and dims what is behind it only along its edges. a: how much it dims, e: more of it at the edge, s: strength of the reflections.
 const pure=(a,e,s=1.5)=>[0x000000,.04,0,{transparent:true,premultipliedAlpha:true,depthWrite:false,side:T.DoubleSide},{key:'pure '+[a,e,s],fragment:[['#include <opaque_fragment>',`{float edge=pow(1.-abs(dot(normalize(vViewPosition),normal)),2.6);outgoingLight=(reflectedLight.directSpecular+reflectedLight.indirectSpecular)*${s.toFixed(2)};diffuseColor.a=${a.toFixed(3)}+${e.toFixed(3)}*edge;}
#include <opaque_fragment>`],['#include <premultiplied_alpha_fragment>','']]}]
 // Satin paint: a broad soft light lies on the fronts, moves a little with the eye and dies out to the ends and to the top of the niche.
 const satin={key:'satin',fragment:[['/*FACE*/','{float at=mix(-.05,cameraPosition.z,.30);livAir*=(.70+.55*exp(-pow((hallPos.z-at)/.62,2.)))*(.80+.26*smoothstep(2.27,1.75,hallPos.y));}']]}
 // Fired clay: a fine grit and a slightly uneven tone.
 const earth={key:'earth',head:suede.head,fragment:[['#include <normal_fragment_maps>','{float g=knot(hallPos*620.),s=knot(hallPos*60.);diffuseColor.rgb*=.86+.16*g+.14*s;normal=normalize(normal+(vec3(g,knot(hallPos*620.+9.),s)-.5)*.16);}']]}
 const wood=Object.assign(inLiving(new T.MeshStandardMaterial({map:materials.oak.map,bumpMap:materials.oak.map,bumpScale:.0012,roughness:.6,vertexColors:true}),{key:'wood',fragment:[['#include <map_fragment>','#include <map_fragment>\ndiffuseColor.rgb*=vec3(.80,.76,.69);']]}),{name:'Дерево кухни'})
 const bronze=make('Тёмная анодированная бронза',0x4a4038,.36,.80),arris=make('Кромка рамки',0xc4a98d,.24,.68),lining=make('Бронза ниши',0x372f29,.42,.62),seam=make('Тень гостиной',0x050505,.95),black=make('Чёрное стекло',0x08080a,.07),steel=make('Нержавейка гостиной',0x8f8b85,.30,.9)
 const paint=make('Крашеный МДФ мокко',0x624b3b,.36,.42,{},satin),stoneTop=make('Caesarstone 5003 Piatra Grey',0xffffff,.62,0,{map:quartz});stoneTop.color.setRGB(1.20,1.24,1.28)
 const gun=make('Вороненая сталь GM',0x3b3a3c,.24,.85),print=ahead(make('Разметка техники',0x8d8d8d,.6),2),dial=ahead(make('Дисплей',0x15181a,.1),1),glassPane=ahead(make('Окно духовки',0x121110,.05),1)
 const clear=make('Прозрачное стекло',...pure(.045,.46,.75)),tape=materials.tape
 const m={pure,arris,wood,bronze,lining,paint,seam,tape,steel,black,print,screen:dial,window:glassPane,gun,gun2:make('Мойка GM',0x4a4644,.36,.75,{side:T.DoubleSide}),knurl:make('Накатка GM',0x2f2e30,.42,.8),tray:make('Поднос',0x3a2d24,.55),traywood:make('Лоток из дуба',0x7d6248,.6,0,{},{inside:true,key:'inside'}),glass:clear,water:make('Вода в графине',...pure(.06,.20))}
 const {above}=buildKitchen({kit,m,make,quartz:stoneTop,gear})
 await pause()
 const lit=(o,material,day,night)=>{o.onBeforeRender=()=>material.color.setRGB(...day.map((v,i)=>night[i]+(v-night[i])*level.value));return o}
 const merged=list=>mergeGeometries(list.map(g=>{const q=g.index?g.toNonIndexed():g;for(const k of Object.keys(q.attributes))if(!['position','normal','uv'].includes(k))q.deleteAttribute(k);return q}))
 const cube=(x0,x1,y0,y1,z0,z1)=>new T.BoxGeometry(x1-x0,y1-y0,z1-z0).translate((x0+x1)/2,(y0+y1)/2,(z0+z1)/2)
 const lathe=(outline,n=48)=>new T.LatheGeometry(outline.map(q=>new T.Vector2(...q)),n)
 // A soft shadow on the floor: dark under the thing, gone at `far` metres from it.
 const shade=(x0,x1,z0,z1,far,alpha)=>{
  const n=64,data=new Uint8Array(n*n*4),W=x1-x0+2*far,D=z1-z0+2*far;for(let j=0;j<n;j++)for(let i=0;i<n;i++){const x=Math.max(far-(i+.5)/n*W,(i+.5)/n*W-(W-far),0),z=Math.max(far-(j+.5)/n*D,(j+.5)/n*D-(D-far),0),d=Math.min(Math.hypot(x,z)/far,1);data[(j*n+i)*4+3]=255*alpha*(1-d)**2.4}
  const map=Object.assign(new T.DataTexture(data,n,n),{magFilter:T.LinearFilter,minFilter:T.LinearFilter,needsUpdate:true}),o=mesh(new T.PlaneGeometry(W,D).rotateX(-pi/2),new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,toneMapped:false,name:'Тень на полу',polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}),(x0+x1)/2,.0012,(z0+z1)/2,'Тень на полу');o.renderOrder=-1;kit.parts.delete(o);return o}

 const shared={kit,files,changed,root,mesh,box,as,inside,mechanism,mechanisms,actions,toggle,blocks,materials,make,ahead,pure,satin,earth,wood,bronze,arris,lining,paint,seam,black,steel,gun,print,dial,glassPane,clear,tape,m,creases,lit,merged,cube,lathe,shade,sofa:sofaMesh,screenMap,porcelain,quartz,stoneTop}
 buildSofa(shared)
 await pause()
 shelves(shared)
 await pause()
 const {chair,legs,armchair}=table({...shared,neva,vera})
 await pause()

 // --- the corner between the two windows: free or the desk ---
 const corners={
  empty:as('liv-armchair',armchair),
  desk:as('liv-desk',()=>inside('Рабочий стол',()=>{
   const [a,b,c,d]=[-4.985,-4.285,1.62,3.02],l=[],o=mesh(new RoundedBoxGeometry(b-a,.026,d-c,3,.004),wood,(a+b)/2,.737,(c+d)/2,'Столешница рабочего стола');kit.grain(o.geometry,'z',.2,.4,.70)
   for(const u of [a+.05,b-.05])for(const v of [c+.05,d-.05])l.push(new T.CylinderGeometry(.015,.011,.724,20).translate(u,.362,v));l.push(cube(a+.05,b-.05,.700,.724,c+.04,c+.06),cube(a+.05,b-.05,.700,.724,d-.06,d-.04));mesh(merged(l),legs,0,0,0,'Каркас рабочего стола');shade(a+.06,b-.06,c+.06,d-.06,.34,.24)
   as('liv-laptop',()=>{const part=(name,color,rough,metal=0)=>make(name+' • гостиная',color,rough,metal,{vertexColors:true}),skin={'mac-body':part('Алюминий Space Black',0x25211e,.44,.8),'mac-well':part('Дно клавиатуры',0x0c0c0d,.6),'mac-dark':part('Чёрные части',0x070707,.6),'mac-pad':part('Трекпад',0x2c2825,.38,.7),'mac-bezel':part('Рамка экрана',0x070708,.3),'mac-keys':part('Клавиши',0x131315,.5),'mac-lens':part('Камера',0x050506,.2),'mac-logo':part('Логотип',0x4a4541,.3,.8),'mac-screen':make('Экран ноутбука гостиной',0x0b0d12,.08)}
    ;['mac-well','mac-dark','mac-pad','mac-bezel','mac-keys','mac-lens','mac-screen'].forEach((name,i)=>ahead(skin[name],i+1));ahead(skin['mac-logo'],1)
    const o=inside('MacBook Pro 16',()=>{for(const {name,geometry} of laptop)if(name!=='mac-print')mesh(geometry,skin[name]??skin['mac-dark'],0,0,0,'MacBook Pro 16')});o.position.set(-4.60,.7505,2.32);o.rotation.y=pi/2})
   as('liv-desk-chair',()=>chair(-4.10,2.32,pi/2-.10,'Стул у стола'))
  }))}
 corners.desk.removeFromParent();root.add(corners.empty);let shownCorner='empty'
 blocks.push(()=>shownCorner==='desk'?[-5.1,-3.72,1.42,3.4]:[-5.1,-3.85,2.15,3.4])
 await pause()

 await tvwall(shared)
 await pause()

 // --- the rectangle of the black track with its lit sections ---
 as('liv-track',()=>{
  const [a,b]=track.x,[c,d]=track.z,h=.017,y0=top-.0085,rail=make('Чёрный трек',0x0b0b0c,.42,.2),opal=new T.MeshBasicMaterial({name:'Матовый свет гостиной'}),body=[],lights=[]
  for(const z of [c,d])body.push(cube(a-h,b+h,y0,top-.0002,z-h,z+h));for(const x of [a,b])body.push(cube(x-h,x+h,y0,top-.0002,c+h,d-h));mesh(merged(body),rail,0,0,0,'Чёрный трек')
  const sections=(from,to,n)=>Array.from({length:n},(_,i)=>{const cell=(to-from)/n,at=from+cell*(i+.5);return [at-.30,at+.30]})
  for(const z of [c,d])for(const [p,q] of sections(a,b,2))lights.push(cube(p,q,y0-.0012,y0+.001,z-h+.004,z+h-.004));for(const x of [a,b])for(const [p,q] of sections(c,d,3))lights.push(cube(x-h+.004,x+h-.004,y0-.0012,y0+.001,p,q))
  lit(mesh(merged(lights),opal,0,0,0,'Световые секции'),opal,[1.75,1.62,1.42],[.0085,.008,.0075])
 })
 await pause()
 return {
  wood,above,choices:{},
  show(){for(const o of unseen.splice(0))o.visible=true;for(const id in mechanisms)if(/^(kit|liv)-/.test(id)&&!mechanisms[id].t)mechanisms[id].apply(0,0)},
  corner(id){if(id===shownCorner)return;corners[shownCorner].removeFromParent();shownCorner=id;root.add(corners[id]);root.updateMatrixWorld(true);changed()}
 }
}
