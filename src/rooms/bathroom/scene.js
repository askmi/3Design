import * as T from 'three'
import {RoundedBoxGeometry} from 'round'
import {RoomEnvironment} from 'room'
import {Reflector} from 'mirror'
import {GLTFExporter} from 'glb'
const $=s=>document.querySelector(s), V=T.Vector3, pi=Math.PI, R=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true}), scene=new T.Scene(), camera=new T.PerspectiveCamera(72,1,.014,30)
document.body.prepend(R.domElement)
R.toneMapping=T.ACESFilmicToneMapping
R.toneMappingExposure=.89
const roomBackground=new T.Color(0x39332f);scene.background=roomBackground
const env=new T.PMREMGenerator(R).fromScene(new RoomEnvironment(),.04)
scene.environment=env.texture;scene.environmentIntensity=.225
const tileMap=await new T.TextureLoader().loadAsync('data:image/jpeg;base64,TILE_DATA')
function tex(t){t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.MirroredRepeatWrapping;t.anisotropy=8;return t}
tex(tileMap)
// One physical scale across doors, cabinet and vanity, including their sides.
const board=await new T.TextureLoader().loadAsync('data:image/png;base64,DECOR_DATA')
const originalWood={
 id:'woodeco',name:'Ambiente Noce Oak',code:'PS3143BW',manufacturer:'WOODECO',
 thumbnail:board.image.src
}
const woodCatalog=[originalWood,...(/*WOOD_OPTIONS*/ [])]
const density=1800, atlasW=1536, atlasH=2048
function oakMap(){
 const canvas=document.createElement('canvas');canvas.width=atlasW;canvas.height=atlasH
 const ctx=canvas.getContext('2d',{willReadFrequently:true})
 ctx.drawImage(board.image,0,0)
 const source=ctx.getImageData(0,0,514,684).data
 const pixels=ctx.createImageData(atlasW,atlasH),dst=pixels.data
 // Project overlapping strips from the photographed board. The photograph
 // narrows towards its lower edge. Compensate before fitting the surface.
 const smooth=t=>t*t*(3-2*t)
 const mix=(a,b,t)=>a+(b-a)*t
 function sample(x,y,c){
   const row=y%684, u=267+(x-267)*(1.09-.00026*row)-row*.012
   const base=4*(row*514+Math.floor(u))
   return mix(source[base+c],source[base+4+c],u%1)
 }
 const means=[0,0,0]
 for(let j=0;j<source.length;j+=4)for(let c=0;c<3;c++)means[c]+=source[j+c]/(514*684)
 for(let x=0;x<atlasW;x++){
   const band=Math.floor(x/192),local=x%192,alpha=smooth(Math.min(1,local/45))
   const origin=k=>64+((k*67+33)%124)
   const u=origin(band)+local,prev=origin((band+7)%8)+192+local
   for(let y=0;y<atlasH;y++){
     const part=Math.floor(y/512),row=y%512,v=smooth(Math.min(1,row/104))
     for(let c=0;c<3;c++){
       const grain=(k,p)=>{
         const at=q=>sample(p+((k*5+q*13)%27),row+(q===part?0:512)+(k*19+q*17)%62,c)
         return row<104?mix(at((part+3)%4),at(part),v):at(part)
       }
       const cur=grain(band,u)
       const value=local<45?mix(grain((band+7)%8,prev),cur,alpha):cur
       const delta=value-means[c]
       dst[4*(y*atlasW+x)+c]=means[c]+(delta<0?delta*.84:Math.min(11,delta*.48))
     }
     dst[4*(y*atlasW+x)+3]=255
   }
 }
 ctx.putImageData(pixels,0,0)
 const map=tex(new T.CanvasTexture(canvas));map.name='WOODECO PS3143BW'
 map.wrapS=map.wrapT=T.RepeatWrapping
 return map
}
const tall=oakMap(),wide=tall,short=tall
const mode={value:1},lampLevel={value:1} // LED strips and ceiling lamps; the evening is strips only
// Openings in the finish: the flush box in its wall and the drums of both machines (x, y, radius, front z).
const holeMin={value:new V(9,9,9)},holeMax={value:new V(9,9,9)},drums={value:[new T.Vector4(9,9,0,9),new T.Vector4(9,9,0,9)]}
function mat(color,roughness=.5,metalness=0,props={}){
 const m=new T.MeshStandardMaterial({color,roughness,metalness,...props})
 m.onBeforeCompile=s=>{
 Object.assign(s.uniforms,{ledLevel:mode,lampLevel,holeMin,holeMax,drums})
 s.vertexShader='varying vec3 roomPos;\n'+s.vertexShader.replace('#include <worldpos_vertex>','#include <worldpos_vertex>\nroomPos=(modelMatrix*vec4(transformed,1.)).xyz;')
 s.fragmentShader=`varying vec3 roomPos;
 uniform float ledLevel,lampLevel;
 uniform vec3 holeMin,holeMax;
 uniform vec4 drums[2];
 float sq(float a){return a*a;}
 float fade(float d,float r){return exp(-abs(d)/r);}
 float pool(vec2 p,vec2 sz){vec2 u=max(abs(p)-sz,0.);return exp(-dot(u,u));}
 `+s.fragmentShader.replace('#include <clipping_planes_fragment>',`
 if(all(greaterThan(roomPos,holeMin))&&all(lessThan(roomPos,holeMax)))discard;
 for(int i=0;i<2;i++)if(roomPos.z>drums[i].w&&roomPos.z<1.40&&distance(roomPos.xy,drums[i].xy)<drums[i].z)discard;`).replace('#include <opaque_fragment>',`
 vec3 p=roomPos;float x=p.x,y=p.y,z=p.z;
 float side=.913-abs(x), rear=min(1.45-z,abs(z+(x>.087?.600:1.402))), top=2.6-y;
 // The ceiling floats off the towel-rail wall and the shower wall: light instead of a dark corner there.
 bool westWall=abs(x+.9133)<.0007 && z<1.30, showerWall=abs(z+1.4023)<.0007 && x<.0875, floating=westWall||showerWall, ceilingEdge=y>2.5995&&x<.0875&&z<1.2999;
 if(ceilingEdge){side=.913-x;rear=1.45-z;}
 float ao=1.-.36*fade(y,.08)-(floating?0.:.21*fade(top,.11))-.21*fade(side,.085)-.18*fade(rear,.09);
 if(y<.02){ao*=1.-.77*fade(max(.80-z,0.),.075)*smoothstep(.25,.37,abs(x));ao*=1.-.58*exp(-sq((x-.512)/.242)-sq((z+.35)/.34));}
 if(z>.85 && y<.30)ao*=1.-(.59-.46*fade(z-.85,.29))*(1.-smoothstep(.306,.35,abs(x)));
 bool niche=(z< -1.401 && x<.084 && x>-.622)||(z<-.6001 && x>.1186 && x<.8985);
 if(z<-.58 && x>.087)ao*=1.-.33*exp(-sq((x-.512)/.23)-sq((y-.31)/.21));
 if(z>1.25 && y>1.1165)ao*=1.-.18*fade(abs(x)-.619,.032)*smoothstep(1.26,1.315,z);
 if(niche)ao*=1.-.34*smoothstep(1.08,1.11,y)*(1.-smoothstep(1.37,1.39,y));
 if(z<-.5999 && x<.09)ao*=1.-.20*fade(x-.087,.09)-.15*fade(1.402+z,.06);
 if(abs(x-.087)<.0003 && z<-.599)ao*=.86-.25*smoothstep(.6,1.403,-z);
 if(z< -1.399 && x<.085)ao*=1.-.29*fade(x-.085,.083);
 if(abs(x)>.91)ao*=1.-.23*fade(z+.60,.14)*(x<0.?lampLevel:1.)-.19*fade(z-1.447,.12);







 if(y<.03)ao*=1.-.53*exp(-sq((x-.512)/.20)-sq((z+.40)/.26));
 if(z>.74 && z<.90 && y<.852 && abs(x)<.908)ao*=1.-.61*fade(y-.852,.038);
 if(z>1.24 && y>1.12 && abs(x)<.613)ao*=1.-.22*fade(y-1.12,.085)*smoothstep(1.26,1.45,z);
 if(z< -1.23 && y>.7 && y<1.07)ao*=1.-.34*exp(-sq((x+.513)/.051)-sq((y-.914)/.067))-.34*exp(-sq((x+.372)/.051)-sq((y-.914)/.067));
 if(z>1.3 && abs(x)>.624 && y>1.1165)ao*=1.-.26*smoothstep(1.30,1.43,z);
 if(z>1.2 && y>.78 && y<1.115)ao*=1.-.25*fade(y-.92,.038)*smoothstep(1.24,1.45,z);
 if(y<.011)ao*=1.-.32*fade(z+.6,.051)*smoothstep(.0,.06,x);
 if(x<-.91)ao*=1.-.41*exp(-sq((z-.025)/.19)-pow(abs(y-1.224)/.77,10.));
 float gl=0.;
 if(z>1.2995 && y>2.6005 && abs(x)<.6135)gl+=1.2*fade(2.72-y,.10);
 if(z>1.30 && y>1.1165 && y<2.6005 && abs(x)>.6125 && abs(x)<.6135)gl+=1.05*fade(2.72-y,.42);
 if(niche)gl+=1.72*fade(1.39-y,.102)*smoothstep(1.065,1.095,y)*(1.-smoothstep(1.385,1.393,y));
 if(z>1.3005 && abs(x)>.624 && y>1.1165){float h=mod(2.608-y,.4941666667);gl+=fade(h,.155)*smoothstep(1.30,1.365,z);}
 float cove=y>2.6?2.1:1.15*fade(2.6-y,.075)+.62*fade(2.6-y,.42);
 if(westWall||showerWall)gl+=cove;
 else if(y>2.6005&&x<.0871&&z<1.2995&&(x<-.86||z<-1.35))gl+=1.3;
 if(abs(x-.087)<.0006&&z<-.6)gl+=.75*fade(z+1.402,.13)*fade(2.6-y,.34);
 if(z>.62&&y<.2975&&abs(x)<.44){float under=exp(-sq((z-.94)/.17))*exp(-sq(max(abs(x)-.27,0.)/.07));
  gl+=y<.02?.85*under:abs(x)>.29&&abs(x)<.325&&z>.862?.55*exp(-sq((z-.94)/.17))*fade(.30-y,.16):0.;}
 float lampGlow=0.;
 if(abs(x)>.91)lampGlow+=.46*fade(top,.53)*(fade(z-.82,.38)+fade(z+.85,.38));
 if(y<.02)lampGlow+=.09*fade(abs(z)-.96,.6);
 outgoingLight=outgoingLight*clamp(ao,.22,1.)+diffuseColor.rgb*vec3(1.,.46,.15)*(gl*ledLevel+lampGlow*lampLevel)*1.5;
 #include <opaque_fragment>`)
 };return m}
const woods=[]
// Wood keeps its catalogue colour by day. In the evening it dims with the room and picks up the strips next to it.
function dimWood(s){
 Object.assign(s.uniforms,{lampLevel})
 s.vertexShader='varying vec3 roomPos;\n'+s.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\nroomPos=(modelMatrix*vec4(transformed,1.)).xyz;')
 s.fragmentShader='varying vec3 roomPos;uniform float lampLevel;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
 float near=.30*exp(-abs(roomPos.z-1.3)/.55)+.12*exp(-max(roomPos.x+.9,0.)/.7)*smoothstep(.8,2.4,roomPos.y);
 outgoingLight*=mix(vec3(1.,.86,.70)*(.34+near),vec3(1.),lampLevel);
 #include <opaque_fragment>`)
}
function wood(map){
 const material=new T.MeshBasicMaterial({map,color:0xd0cecc,toneMapped:false});material.onBeforeCompile=dimWood
 material.name=map.name
 woods.push(material)
 return material
}
const stone=mat(0xffffff,.43,0,{map:tileMap,bumpMap:tileMap,bumpScale:.0015}),noce=wood(wide),doorNoce=wood(tall),shelfNoce=wood(short),black=mat(0x191817,.34,.37),jet=mat(0x111111,.22,.15),chrome=mat(0xeeeeee,.175,.96,{envMapIntensity:2.5}),dark=mat(0x302923,.65),grout=mat(0xb4a799),white=mat(0xfffaf2),metal=mat(0x8a8179,.34,.65),glass=mat(0x151519,.105,.48,{envMapIntensity:1.6}),amber=mat(0x38231a,.21,.18),mix=mat(0x59524a),led=new T.MeshBasicMaterial({color:0xffe4b4,toneMapped:false}),lampGlass=led.clone()
shelfNoce.name='WOODECO PS3143BW • полка';noce.name='WOODECO PS3143BW • образец • фасады';doorNoce.name='WOODECO PS3143BW • образец • дверь'
const model=new T.Group();scene.add(model)
let g=model
// Every visible mesh belongs to an entry of objects.json.
const parts=new Map()
let part
function as(id,build){const outer=part;part=id;const result=build();part=outer;return result}
function group(name,x=0,y=0,z=0,a=0){let o=new T.Group();o.position.set(x,y,z);o.rotation.y=a;o.name=name;model.add(o);g=o;return o}
function mesh(geo,m,x,y,z){let a=new T.Mesh(geo,m);a.position.set(x,y,z);g.add(a);parts.set(a,m===led?'led-strip':part);return a}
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
   const xx=dx+(cabinet&&!side?x-.51:0), yy=dy+(cabinet?y-1.995:0)
   a.uv.setXY(i,.5+xx*density/atlasW,(door?.5:vanity?.19:.73)+yy*density/atlasH)
  }
 }
 return mesh(geo,m,x,y,z)}
function rod(x,y,z,r,h,m=black,axis='y',rt=r){let o=mesh(new T.CylinderGeometry(rt,r,h,48),m,x,y,z);if(axis==='z')o.rotation.x=pi/2;if(axis==='x')o.rotation.z=pi/2;return o}
function pipe(points,r,m=black,segments=48){return mesh(new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p=>new V(...p))),segments,r,14,false),m,0,0,0)}
// Moving things: t runs 0..1 towards target, apply(eased t) poses them.
const mechanisms={}
function mechanism(id,apply,seconds=.9){mechanisms[id]={t:0,target:0,apply,seconds}}
function hinge(x,y,z,meshes){
 const o=new T.Group();o.position.set(x,y,z);meshes[0].parent.add(o)
 for(const mesh of meshes){mesh.position.sub(o.position);o.add(mesh)}
 return o
}
// Surfaces inside openings use plain materials, the shared finish shader would cut them away.
const plain=(color,roughness=.6,metalness=0,props={})=>new T.MeshStandardMaterial({color,roughness,metalness,...props})
function pin(x,y,z,r=.035,lever=.071){rod(x,y,z+.004,r+.013,.008,black,'z');rod(x,y,z+.033,r,.058,black,'z');if(lever)rod(x,y-lever*.53,z+.054,.005,lever)}
function wall(w,h,x,y,z){box(x,y,z-.013,w,h,.02,grout)
 for(let u=0;u<w-.002;u+=1.2)for(let v=0;v<h-.002;v+=.6){let a=Math.min(1.2,w-u),b=Math.min(.6,h-v);box(x-w/2+u+a/2,y-h/2+v+b/2,z-.004,a-.0016,b-.0016,.008)}}
part='ceiling'
const roof=group('Потолок')
const gun=mat(0x776f68,.36,.67,{envMapIntensity:1.65});gun.name='DeRicci • Dark Gun Metal'
// The ceiling stops 150 mm before the mirror. The mirror runs 115 mm up into the recess.
// It also stops 45 mm before the towel-rail wall and the shower wall: a floating profile with a strip hidden above its edge.
const gap=.045,westEdge=-.913+gap,showerEdge=-1.402+gap
box((westEdge+.94)/2,2.635,(1.3+showerEdge)/2,.94-westEdge,.07,1.3-showerEdge,white).name='Парящий потолок'
{
 const west=[westEdge+.005,(1.2995+showerEdge)/2,.010,1.2995-showerEdge],shower=[(.087+westEdge)/2+.005,showerEdge+.005,.087-westEdge-.010,.010]
 for(const [x,z,w,d] of [west,shower])box(x,2.6875,z,w,.035,d,white).name='Парящий профиль'
 // The tile runs on up into the gap, half a millimetre behind the wall face and overlapping it, so the seam has no pinholes.
 const kept=idx // the slab pattern follows the order of creation, so the new pieces must not shift the others
 box(-.9185,2.6475,(1.2995-1.402)/2,.010,.115,1.2995+1.402,stone);box((.087-.913)/2,2.6475,-1.4075,1,.115,.010,stone)
 idx=kept
 box((-.94+westEdge+.012)/2,2.710,(1.2995-1.42)/2,.94+westEdge+.012,.010,1.2995+1.42,white);box((westEdge+.012+.10)/2,2.710,-1.379,.10-westEdge-.012,.010,.082,white)
 box(.0925,2.6525,-1.3795,.011,.105,.045,white)
 box(westEdge-.004,2.657,(1.294+showerEdge)/2,.007,.009,1.294-showerEdge,led).name='Парящий профиль • подсветка стены с полотенцесушителем'
 box((.080+westEdge)/2,2.657,showerEdge-.004,.080-westEdge,.009,.007,led).name='Парящий профиль • подсветка стены душа'
}
for(const side of [-1,1])box(side*.7765,2.66,1.387,.327,.12,.174,white)
box(0,2.6608,1.29,1.226,.1184,.02,white).name='Край ниши над зеркалом'
box(0,2.725,1.375,1.226,.01,.15,white).name='Верх ниши над зеркалом'
// A 40 mm lip hides the strip from the room and from the mirror.
box(0,2.603,1.315,1.2256,.006,.03,white);box(0,2.62,1.327,1.226,.04,.006,white)
box(0,2.612,1.312,1.212,.008,.012,led).name='Скрытая подсветка над зеркалом'
for(let x of [-.55,.55])for(let z of [x<0?-.875:-.32,.84])as('ceiling-light',()=>{rod(x,2.595,z,.057,.01,white);rod(x,2.588,z,.043,.005,lampGlass)})
part='floor-tile'
group('Пол • Erding Pearl')
box(0,-.036,.425,1.826,.04,2.05,grout);box(-.413,-.036,-1.001,1,.04,.802,grout)
for(let i=0;i<2;i++)for(let j=0;j<5;j++){
 const end=1.45-.5704*j,start=Math.max(i===1?-.6:-1.357,end-.5704)
 if(end>start)box((i-.5)*.913,-.011,(start+end)/2,.9115,.022,end-start-.0015)
}
box(.0435,-.011,-.9785,.0855,.022,.7555)
part='wall-tile'
box(.501,1.3,-.869,.824,2.6,.038,stone)
box(.905,1.2385,-.676,.012,.300,.159,stone)
group('Боковая стена душа и колонна ≈290 мм')
box(.1355,1.3,-1.279,.093,2.6,.782)
as('wc-cabinet',()=>box(.0925,1.994,-.738,.007,1.208,.220,noce))
box(.088,1.3,-1.0014,.002,2.6,.8012,stone).name='Торец инсталляции • перепад 802 мм'
box(.103,1.24,-.672,.030,.300,.144,stone,.0009).name='Перегородка между нишами • 30 мм'
box(-.768,1.3,-1.536,.290,2.6,.268)
group('Душ • 1000 мм',.097,0,-1.534)
box(-.365,1.3,-.068,.710,2.6,.136)
box(-.365,.545,.065,.710,1.09,.134);box(-.365,1.995,.065,.71,1.21,.134)
box(-.365,1.384,.11,.697,.009,.012,led)
part='shower-drain'
// Full 1000 mm between the two returns. Grate level is flush with tile.
box(-.510,-.008,.1545,1,.014,.045,black).name='Пристенный трап • 1000 × 45 мм'
box(-.510,-.0035,.155, .994,.007,.031,stone,.0008).name='Вставка трапа • Erding Pearl'
const startShower=g.children.length









part='overhead-shower'
rod(-.51,2.295,.14,.045,.018,black,'z');pipe([[-.51,2.295,.14],[-.51,2.295,.475],[-.51,2.28,.526],[-.51,2.21,.54]],.011)
rod(-.51,2.202,.54,.164,.018);rod(-.51,2.19,.54,.151,.008,mix)
for(let j=1;j<7;j++)for(let i=0;i<j*6;i++)rod(-.51+.022*j*Math.sin(i*pi/3/j),2.185,.54+.022*j*Math.cos(i*pi/3/j),.0022,.003)
// DeRicci DE-530: 70 mm plates, 42 mm knobs, 100 mm pitch. Other sizes are scaled from the maker's drawing and photo.
const showerPitch=.1,centerControl=-.469,showerY=.946,showerZ=.132
function showerKnob(x,lever){
 rod(x,showerY,showerZ+.00225,.035,.0045,black,'z');rod(x,showerY,showerZ+.0205,.021,.032,black,'z')
 rod(x,showerY-.020-lever/2,showerZ+.0262,.004,lever)
}
part='shower-mixer'
showerKnob(centerControl-showerPitch,.050);showerKnob(centerControl,.021)
part='hand-shower'
{
 const x=centerControl+showerPitch,y=showerY,z=showerZ,axis=z+.0525,bottom=y+.012,top=bottom+.208
 rod(x,y,z+.00225,.035,.0045,black,'z').name='Ручной душ • вывод и держатель'
 rod(x,y,z+.0235,.0155,.038,black,'z');rod(x,y,axis,.010,.024,black,'z');rod(x,y,z+.0665,.0155,.005,black,'z')
 rod(x,y-.0235,z+.031,.0105,.023)
 rod(x,(bottom+top)/2,axis,.012,top-bottom).name='Ручной душ • цилиндрическая лейка'
 rod(x,bottom-.010,axis,.0085,.022)
 for(let row=0;row<12;row++)for(let i=-2;i<=2;i++){
  const a=i*.27,o=rod(x+.0128*Math.sin(a),top-.022-row*.0052,axis+.0128*Math.cos(a),.0009,.0032,jet,'z')
  o.rotation.set(pi/2,0,-a)
 }
 pipe([[x,bottom-.018,axis],[x+.004,y-.07,axis+.002],[x+.036,y-.32,z+.056],[x+.042,y-.50,z+.055],[x+.030,y-.565,z+.051],[x,y-.59,z+.046],[x-.030,y-.565,z+.040],[x-.042,y-.50,z+.036],[x-.036,y-.32,z+.031],[x-.004,y-.09,z+.031],[x,y-.034,z+.031]],.0068,black,140).name='Ручной душ • шланг'
}
for(let o of g.children.slice(startShower))o.material=gun
part='wall-tile'
group('Инсталляция и шкаф • фасад 826 мм',-.01,0,-.91)
box(.511,.545,.185,.824,1.09,.25);box(.511,1.239,.113,.824,.298,.106)
part='wc-cabinet'
box(.511,2.598,.17,.7955,.004,.22,dark);box(.511,1.393,.17,.7955,.006,.22,dark)
for(const [x,w] of [[.1095,.007],[.916,.014]])box(x,1.994,.17,w,1.208,.22,dark)
{
 const [left,right]=[.3035,.7165].map(x=>box(x,1.995,.295,.410,1.202,.03,noce,.0015))
 left.name=right.name='PS3143BW • фасад до угла'
 const a=hinge(.0985,0,.310,[left,box(.51,1.995,.295,.003,1.202,.029,black)]),b=hinge(.9215,0,.310,[right])
 mechanism('wc-cabinet',t=>{a.rotation.y=-1.75*t;b.rotation.y=1.52*t})
}
box(.518,1.382,.27,.774,.008,.011,led)
part='flush-plate'
box(.522,.95,.309,.233,.112,.006,mix).name='Кнопка смыва • ось GSI'
for(const [x,w,name] of [[.481,.145,'Большой смыв'],[.596,.079,'Малый смыв']]){
 const button=box(x,.95,.3142,w,.106,.007,stone,.0008),out=button.position.z;button.name=name
 button.userData.key='key: '+name;button.userData.springs=true
 mechanism(button.userData.key,t=>{button.position.z=out-.0050*t},.10)
}
part='hygienic-shower'
function hygienicShower(x,y,z,h){
 const L=.468,title='Гигиенический душ'
 rod(x,y,z+.005,.031,.010,black,'z').name=title+' • единый вывод и держатель'
 rod(x,y,z+.042,.020,.072,black,'z')
 rod(x,y,z+.076,.019,.038)
 const hand=[rod(x,y+h*.31,z+.076,.013,h)]
 rod(x,y-h*.19-.010,z+.076,.011,.024,jet)
 rod(x,y-.028,z+.031,.011,.027,jet)
 const a=y-h*.19-.021
 pipe([[x,a,z+.076],[x+.003,a-.048,z+.078],[x+.041,y-L*.54,z+.108],[x+.050,y-L+.065,z+.113],[x,y-L,z+.094],[x-.052,y-L+.066,z+.07],[x-.044,y-L*.51,z+.039],[x-.002,y-.092,z+.032],[x,y-.04,z+.031]],.0058).name=title+' • шланг к держателю'
 hand.push(rod(x,y+h*.79,z+.089,.015,.049,black,'z'))
 box(x,y+.083,z+.060,.013,.068,.008,black,.002).rotation.x=-.13
 const swivel=hinge(x,0,z+.076,hand);mechanism('hygienic-shower',t=>{swivel.rotation.y=1.15*t},.45)
}
hygienicShower(.240,.728,.31,.157)
// Factory geometry of the Pura 50, with the Ardesia colour from GSI's material selector.
const ardesia=mat(0x3c3c3b,.42,.035),seat=mat(0x373736,.39,.04)
ardesia.name='GSI • Ardesia Matt 881626';seat.name='Pura • Ardesia'
const wcBytes=Uint8Array.from(atob('PURA_DATA'),c=>c.charCodeAt(0))
const wcBuf=await new Response(new Blob([wcBytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
part='toilet'
group('GSI Pura 881626 • 500 × 360 мм',.512,.40,-.60)
const wcMeshes=[]
for(let i=0;i<wcBuf.byteLength;){
 const [id,n,k]=new Uint32Array(wcBuf,i,3);i+=12
 const geo=new T.BufferGeometry()
 for(const name of ['position','normal']){geo.setAttribute(name,new T.BufferAttribute(new Float32Array(wcBuf,i,3*n),3));i+=12*n}
 geo.setIndex(new T.BufferAttribute(new Uint32Array(wcBuf,i,k),1));i+=4*k
 wcMeshes.push(mesh(geo,[chrome,seat,jet,ardesia,mat(0x242424,.14,.06)][id],0,0,0))
 wcMeshes.at(-1).name=['Петли','Сиденье и крышка','Буфер','Чаша Pura','Глазурь'][id]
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
 rod(0,.252,-.050,.036,.115,ink).name='Стакан ёршика';rod(0,.420,-.050,.006,.24,ink);rod(0,.548,-.050,.0095,.05,ink)
 const lower=hinge(0,.192,.002,[box(0,.404,.002,.151,.424,.003,stone,.0014)])
 box(0,.6835,.002,.151,.129,.003,stone,.0014).name='Дверца бумаги • 129 мм';box(0,.734,.004,.118,.009,.006,dark,.002)
 lower.children[0].name='Дверца ёршика • 424 мм'
 const sheet=box(0,.694,.009,.104,.078,.002,white);sheet.rotation.x=-.09
 // Hinged along the bottom edge, tilts towards the user by 40 degrees.
 mechanism('paper-holder',t=>{lower.rotation.x=40*pi/180*t},.7)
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
// Square neck at the door that flattens into a thin lever through a soft bend; y points away from the door.
function sputnik(){
 const rows=[],row=(ox,oy,ix,iy,h)=>rows.push([ox,oy,ix,iy,h])
 for(let k=0;k<=10;k++){const d=.031*k/10;row(0,d,.0214,d,.0114-.0060*T.MathUtils.smoothstep(d,-.004,.033))}
 for(let k=1;k<=16;k++){const a=k/16*pi/2;row(.030*(1-Math.cos(a)),.031+.031*Math.sin(a),.033-.0116*Math.cos(a),.031+.0104*Math.sin(a),.0045+.0009*(1-k/16)**2)}
 for(const x of [.05,.08,.11,.1285])row(x,.062,x,.0414,.0045)
 row(.1297,.0614,.1297,.0420,.0040);row(.1300,.0600,.1300,.0434,.0028)
 const around=[],corner=.0016,at=[],index=[]
 for(const [u,v] of [[1,1],[-1,1],[-1,-1],[1,-1]])for(let k=0;k<=4;k++){const a=(u>0?(v>0?0:1.5):(v>0?.5:1))*pi+k/4*pi/2;around.push([u,v,Math.cos(a)-u,Math.sin(a)-v])}
 const n=around.length
 for(const [ox,oy,ix,iy,h] of rows){
  const cx=(ox+ix)/2,cy=(oy+iy)/2,half=Math.hypot(ox-ix,oy-iy)/2,ux=(ox-ix)/2/half,uy=(oy-iy)/2/half
  for(const [u,v,du,dv] of around){const a=u*half+du*corner;at.push(cx+ux*a-.0107,cy+uy*a,v*h+dv*corner)}
 }
 for(let r=0;r<rows.length-1;r++)for(let k=0;k<n;k++){const a=r*n+k,b=r*n+(k+1)%n;index.push(a,b,a+n,b,b+n,a+n)}
 const last=(rows.length-1)*n;for(let k=1;k<n-1;k++)index.push(last,last+k,last+k+1)
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(at,3));geo.setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(at.length/3*2),2))
 geo.setIndex(index);geo.computeVertexNormals();return geo
}
part='wall-tile'
group('Дверь 700 и встроенный держатель',.913,0,0,-pi/2)
wall(.7,2.6,-.25,1.3,0);wall(.65,2.6,1.125,1.3,0);wall(.7,.32,.45,2.44,0)
for(let x of [.10,.80])box(x,1.141,-.068,.012,2.278,.14)
box(.45,2.276,-.068,.688,.015,.14)
box(.45,-.01,-.0692,.70,.02,.1376)
part='door'
{
 const leaf=[box(.45,1.133,-.14,.70,2.28,.04,dark),box(.45,1.137,-.122,.680,2.26,.04,doorNoce,.003)]
 leaf[1].name='Дверь • PS3143BW'
 // Morelli SPUTNIK-SM, black: lever 130 mm long and 9 mm thick, 25 × 25 × 2 mm plate, sizes by the maker's drawing.
 const metal=mat(0x56565a,.30,.88,{envMapIntensity:1.7}),leverShape=sputnik()
 leaf.push(...as('door-handle',()=>[[-.102,1],[-.160,-1]].flatMap(([z,out])=>{
  const plate=box(.745,1.012,z+out*.001,.025,.025,.002,metal,.0004),bar=mesh(leverShape,metal,.745,1.012,z+out*.0018)
  bar.rotation.set(out*pi/2,pi,0)
  return [plate,bar]
 })))
 // Hinges at the WC side, the leaf opens into the hallway: sheet 3 of the technical project.
 const door=hinge(.10,0,-.16,leaf)
 mechanism('door',t=>{door.rotation.y=1.62*t;hall.visible=t>0&&!planView},1.2)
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
group('Полотенцесушитель • 1500 мм',-.913,0,.024,pi/2)
wall(2.852,2.6,0,1.3,0)
part='heated-rail'
for(let x of [-.104,.006,.116]){
 for(let y of [.590,1.858]){rod(x,y,.035,.012,.07,chrome,'z');rod(x,y,.005,.032,.01,chrome,'z')}
 rod(x,1.224,.082,.019,1.50,chrome).name='Штанга 1500 мм';rod(x,1.781,.125,.006,.065,chrome,'z');rod(x,1.781,.158,.011,.005,chrome,'z')
}
// Hand-made unglazed ceramics on the shelves: clay, desert sand and terracotta, all warm.
const clays=[0xc09a80,0xd8b698,0xa98068].map(color=>mat(color,.97,0,{map:tileMap,bumpMap:tileMap,bumpScale:.006,side:T.DoubleSide}))
const bronze=mat(0x6f5a48,.45,.7),straw=mat(0xc9a673,.9)
function vessel(x,y,z,profile,m){
 const curve=new T.SplineCurve(profile.map(([r,h])=>new T.Vector2(r,h)))
 const points=[new T.Vector2(0,0),...curve.getPoints(profile.length*8)].map(p=>new T.Vector2(Math.max(0,p.x),Math.max(0,p.y)))
 return mesh(new T.LatheGeometry(points,64),m,x,y,z)
}
// The mirror and both shelving bays share the finished wall plane z=1.450.
const shelfDepth=.150, worktopDepth=.600, tileThickness=.0105, halfMirror=.613
const worktopHeight=.916, worktopUnderside=.852, shelfBottom=.30
const bayWidth=.913-halfMirror-tileThickness
part='wall-tile'
group('Умывальник • стена зеркала',0,0,1.45,pi)
const sill=1.1175,ceiling=2.600,shelfT=.018,pitchShelf=(ceiling-sill)/3
const mirrorTop=2.715,mirrorH=mirrorTop-sill,mirrorY=(mirrorTop+sill)/2
wall(1.826,ceiling,0,ceiling/2,0)
part='mirror'
box(0,mirrorY,.0035,1.224,mirrorH,.007,black)
const mirror=new Reflector(new T.PlaneGeometry(1.216,mirrorH-.008),{color:0x777673,textureWidth:1536,textureHeight:1536,clipBias:.001,multisample:0})
mirror.material.fragmentShader=mirror.material.fragmentShader.replace("blendOverlay( base.rgb, color )","base.rgb * 0.84")
mirror.position.set(0,mirrorY,.0076);g.add(mirror);parts.set(mirror,part)
const mirrorBackup=box(0,mirrorY,.0076,1.216,mirrorH-.008,.001,mat(0xd7d8d6,.08,.94));mirrorBackup.visible=false
const startTap=g.children.length
const tapHeight=1.026
part='basin-faucet'
rod(0,tapHeight,.006,.029,.012,black,'z');rod(0,tapHeight,.094,.011,.174,black,'z');rod(0,tapHeight-.011,.170,.008,.003,jet);pin(.104,tapHeight,0,.024,.064)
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
 vessel(b,a,z,[[.028,0],[.040,.014],[.048,.056],[.043,.104],[.024,.150],[.0155,.180],[.0185,.200],[.0165,.200],[.0135,.180],[.014,.150],[0,.120]],sign>0?clays[0]:clays[2])
 if(sign>0)for(let k=-3;k<=3;k++)rod(b+k*.0125,a+.262,z,.0014,.200,straw).rotation.z=-k*.115
 vessel(x+.061*sign,a,z,[[.024,0],[.038,.012],[.045,.040],[.038,.068],[.024,.080],[.021,.079],[.030,.066],[.036,.040],[0,.014]],sign>0?clays[2]:clays[1])
 }
 }})}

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
 const drawer=[box(0,y,.757,.655,H,.024,shelfNoce,.002)];drawer[0].name='PS3143BW • фасад под умывальником'
 drawer.push(box(0,shelfBottom+.041,.40,.588,.012,.678,inside),box(0,shelfBottom+.13,.066,.588,.189,.012,inside))
 for(const x of [-1,1])drawer.push(box(x*.300,shelfBottom+.13,.40,.012,.19,.68,inside))
 for(let i=0;i<3;i++)drawer.push(box(-.16,shelfBottom+.064+i*.05,.52,.23,.044,.36,i%2?linen:plain(0xe9e1d6,.95),.018))
 for(const [x,z,h,m] of [[.08,.60,.17,plain(0xa88a74,.9)],[.17,.62,.20,amber],[.24,.55,.14,plain(0xb99c82,.9)],[.12,.44,.15,plain(0xe6ddd0,.6)]])drawer.push(rod(x,shelfBottom+.04+h/2,z,.034,h,m),rod(x,shelfBottom+.052+h,z,.016,.026,black))
 const slide=hinge(0,0,0,drawer)
 mechanism('vanity-shelf',e=>{slide.position.z=e*.5},.8)
}
// Product photos supply the shapes and markings of the controls.
const photoSet=await Promise.all(['WASH_DATA','DRY_DATA'].map(data=>new T.TextureLoader().loadAsync('data:image/png;base64,'+data)))
const applianceBody=mat(0x646267,.94,0,{envMapIntensity:.14})
const applianceRim=mat(0x38373a,.78,0,{envMapIntensity:.14})
// Subtle reflected light on the opaque pane, with no image of the drum.
const reflection=document.createElement('canvas')
reflection.width=reflection.height=128
const reflectionContext=reflection.getContext('2d')
const softLight=reflectionContext.createRadialGradient(38,31,0,38,31,80)
softLight.addColorStop(0,'#9c9b99')
softLight.addColorStop(.48,'#393d41')
softLight.addColorStop(1,'#07090c')
reflectionContext.fillStyle=softLight
reflectionContext.fillRect(0,0,128,128)
const reflectionMap=tex(new T.CanvasTexture(reflection))
const applianceGlass=new T.MeshPhysicalMaterial({
 color:0x171b20,roughness:.34,envMapIntensity:.65,clearcoat:.45,clearcoatRoughness:.28,
 emissive:0xb5bdc5,emissiveMap:reflectionMap,emissiveIntensity:.18
})
applianceBody.name='Тёмный матовый корпус'
const hatchRim=plain(0x38373a,.78,0,{envMapIntensity:.14})
// Drums follow the maker's pictures: dreame-l9-washer-drum-*, dreame-l9-dryer-*.
// Height (metres) and shade come from one function, the slope goes to the normal map.
function relief(w,h,sizeX,sizeY,at){
 const height=new Float32Array(w*h),image=new ImageData(w,h),slope=new ImageData(w,h)
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){
  const k=j*w+i,[up,shade]=at((i+.5)/w*sizeX,(1-(j+.5)/h)*sizeY),c=255*shade
  height[k]=up;image.data.set([c,c,c,255],4*k)
 }
 const H=(i,j)=>height[Math.min(h-1,Math.max(0,j))*w+(i+w)%w]
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){
  const dx=(H(i-1,j)-H(i+1,j))*w/sizeX/2,dy=(H(i,j+1)-H(i,j-1))*h/sizeY/2,l=Math.hypot(dx,dy,1)
  slope.data.set([(dx/l*.5+.5)*255,(dy/l*.5+.5)*255,(1/l*.5+.5)*255,255],4*(j*w+i))
 }
 const [map,normalMap]=[image,slope].map(data=>{
  const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;canvas.getContext('2d').putImageData(data,0,0)
  const t=new T.CanvasTexture(canvas);t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=16;return t
 })
 map.colorSpace=T.SRGBColorSpace
 return {map,normalMap}
}
const step=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t)}
const smax=(a,b,k)=>{const h=Math.max(k-Math.abs(a-b),0)/k;return Math.max(a,b)+h*h*k/4}
const dot2=(x,y,pitch,r)=>{ // a staggered grid of round holes
 const row=Math.round(y/(pitch*.866)),u=x/pitch-(row&1)*.5;return Math.hypot((u-Math.round(u))*pitch,y-row*pitch*.866)<r
}
// Polished steel lives from what it reflects: soft bright fields next to dark ones, like in the maker's pictures.
const steelRoom=(()=>{
 const canvas=document.createElement('canvas');canvas.width=512;canvas.height=256
 const c=canvas.getContext('2d'),sky=c.createLinearGradient(0,0,0,256)
 for(const [at,colour] of [[0,'#d9dbdc'],[.38,'#a9acae'],[.56,'#6d7073'],[1,'#3a3c3e']])sky.addColorStop(at,colour)
 c.fillStyle=sky;c.fillRect(0,0,512,256);c.filter='blur(14px)'
 for(let i=0;i<8;i++){c.fillStyle=i%2?'#ffffff':'#17191a';c.fillRect(i*64+14,40,30,150)}
 const t=new T.CanvasTexture(canvas);t.mapping=T.EquirectangularReflectionMapping;t.colorSpace=T.SRGBColorSpace;return t
})()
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
const washerR=.262,washerDepth=.314,rubberGrey=plain(0x55585b,.62,0,{side:T.DoubleSide,vertexColors:true,envMapIntensity:.35})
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
 const holes=relief(256,1024,.095,washerDepth-.012,(x,z)=>{const u=x-.0475,hole=Math.abs(Math.abs(u)-.021)<.004&&z>.075&&z<.235&&Math.abs(z/.016-Math.round(z/.016))*.016<.0026&&Math.hypot(Math.abs(u)-.021,(z/.016-Math.round(z/.016))*.016)<.0026;return [hole?-.002:0,hole?.06:1]})
 const small=drumSteel({},{roughness:.26,envMapIntensity:.9}),paddle=drumSteel(holes,{roughness:.26,envMapIntensity:.9})
 for(let k=0;k<3;k++){
  lifter(ax,ay,(front+back)/2,washerR,(2*k+1)*pi/3,washerDepth-.012,.058,.095,paddle).name='Лопасть барабана'
  lifter(ax,ay,front-.075,washerR,2*k*pi/3,.130,.024,.062,small).name='Малая лопасть'
 }
}
const dryerR=.276,dryerDepth=.455,dryerPlastic=plain(0x25272a,.58,0,{side:T.DoubleSide,envMapIntensity:.45})
function dryerDrum(ax,ay,face){
 rod(ax,ay,face-.021,.1865,.043,dryerPlastic,'z').geometry=new T.CylinderGeometry(.1865,.1865,.043,96,1,true)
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
 const filter=mesh(new T.PlaneGeometry(.25,.0625),plain(0x4b4e52,.5,.1,{...grille,envMapIntensity:.6}),ax,ay-.1065,face-.070);filter.rotation.x=-pi/2+.42;filter.name='Фильтр для ворса'
 const front=face-.092,back=front-dryerDepth
 turned([[.178,0],[.205,-.004],[dryerR,-.010]],ax,ay,front,dryerPlastic)
 dryerPlastic.vertexColors=false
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
applianceGlass.name='Непрозрачное тёмное стекло люка'
for(let i=0;i<2;i++){
 const dr=i===1,sku=dr?'DWD09L90TAEU':'DWF11L90TAEU'
 part=dr?'dryer':'washer'
 const depth=dr?.695:.615, height=worktopUnderside,face=depth-.046,low=.012,H=height-low
 group((dr?'Сушильная машина':'Стиральная машина')+' • Dreame L9 '+sku,dr?-.607:.607,0,1.45,pi)
 const map=tex(photoSet[i])
 const controls=mat(0xaca9a6,.92,0,{map,envMapIntensity:.1})
 controls.name=sku+' • матовая панель управления'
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
 const lens=new T.CircleGeometry(.253,96)
 const lensPosition=lens.attributes.position
 lensPosition.setZ(0,.006)
 lens.computeVertexNormals()
 mesh(lens,applianceGlass,ax,ay,depth-.0002)
 rod(ax,ay,depth-.007,.253,.013,hatchRim,'z')
 rod(ax,ay,face-.022,.165,.046,applianceGlass,'z',.150)
 const wallSide=dr?1:-1 // both hatches are hung next to the side walls
 const hatch=hinge(ax+.264*wallSide,ay,face+.004,g.children.slice(hatchFrom))
 drums.value[i].set((dr?-.607:.607)-ax,ay,.185,1.45-face-.0195)
 ;(dr?dryerDrum:washerDrum)(ax,ay,face)
 const controlBottom=Y(dr?151:147)
 panel(new T.PlaneGeometry(.596,height-.002-controlBottom),0,(height-.002+controlBottom)/2,face+.00035,controls)
 disk(X(350),Y(dr?112:109),.042,.018,controls,applianceRim)
 for(let px of [404,436])disk(X(px),Y(dr?112:109),.011,.003,controls,applianceRim)
 const [x1,y1,x2,y2]=dr?[168,513,365,604]:[419,547,528,607]
 panel(new T.PlaneGeometry(X(x2)-X(x1),Y(y1)-Y(y2)),X((x1+x2)/2),Y((y1+y2)/2),face+.0017,applianceRim)
 const display=mesh(new T.CircleGeometry(.037,48),screen(dr?'1:15':'0:58',true),X(350),Y(dr?112:109),face+.0194)
 const strip=mesh(new T.PlaneGeometry(.118,.030),screen(dr?'Сушка  40°':'Хлопок  40°',false),X(484),Y(dr?112:109),face+.0045)
 screens[part]=[display,strip]
 display.visible=strip.visible=false
 const id=part
 mechanism(id,t=>{
  hatch.rotation.y=1.45*wallSide*t
  display.visible=strip.visible=t>0
 },1)
}
function screen(text,dial){
 const canvas=document.createElement('canvas');canvas.width=dial?256:512;canvas.height=dial?256:130
 const c=canvas.getContext('2d'),w=canvas.width,h=canvas.height
 c.fillStyle='#07090c';if(dial){c.beginPath();c.arc(128,128,128,0,7);c.fill()}else c.fillRect(0,0,w,h)
 c.textAlign='center';c.textBaseline='middle';c.fillStyle='#eaf6ff'
 c.font=(dial?'600 84px':'500 62px')+' system-ui';c.fillText(text,w/2,h/2+4)
 if(dial){
  c.lineWidth=10;c.strokeStyle='#24414f';c.beginPath();c.arc(128,128,112,0,7);c.stroke()
  c.strokeStyle='#6fd6ff';c.beginPath();c.arc(128,128,112,-pi/2,pi*.8);c.stroke()
 }
 return new T.MeshBasicMaterial({map:tex(new T.CanvasTexture(canvas)),toneMapped:false})
}
// What the open door shows: a plain stretch of the hallway.
part='hallway'
const hall=group('Коридор за дверью',1.09,0,.45);hall.visible=false
{
 const loom=plain(0xa8947d,.85),floor=plain(0x9c8b78,.8),light=plain(0xe9e2d8,.95)
 box(.68,-.012,0,1.36,.02,3.2,floor);box(1.37,1.3,0,.02,2.6,3.2,loom);box(.68,2.61,0,1.36,.02,3.2,light)
 for(const z of [-1.6,1.6])box(.68,1.3,z,1.36,2.6,.02,loom)
}
/*SYSTEMS*/
const lamps=[]
for(let z of [-.83,.68]){
 let l=new T.PointLight(0xffead4,1.58,4,1.65);l.position.set(0,2.31,z);scene.add(l);lamps.push(l)}
const coveLight=new T.PointLight(0xffc98a,.55,2.6,1.5);coveLight.position.set(0,2.69,1.36);scene.add(coveLight)
// Light the strips throw into the room in the evening, when the lamps are off. Paler than the strips: it is their light after the first bounce off the stone.
const stripLights=[[-.12,1.75,-.95,.34],[-.05,1.75,.05,.34],[.511,1.12,-.30,.10],[0,1.60,.85,.42]].map(([x,y,z,evening])=>{
 const l=new T.PointLight(0xffe0bd,0,4,1.2);l.position.set(x,y,z);l.userData.evening=evening;scene.add(l);return l
})
const sky=new T.HemisphereLight(0xfff3e5,0xf6e6da,.91);scene.add(sky)
const positions={'3D-план':[0,0,0,0,0,0,29],'Умывальник':[0,1.295,-.535,0,1.26,1.31,92],'Полки у зеркала':[.095,1.837,.245,-.626,1.845,1.385,66],'Глубина':[-.265,1.36,.696,-.66,1.12,1.315,56],'Полка':[0,.54,-.515,0,.51,1.16,54],'Душ':[-.283,1.205,.713,.04,1.142,-1.1,99],'Выступ':[-.564,1.271,.69,.07,1.236,-.96,87],'Разделение':[-.068,1.244,.61,.047,1.24,-.89,40],'Лейка':[-.372,.874,-.396,-.372,.804,-1.402,61],'Трап':[-.413,.925,-.35,-.413,0,-1.21,51],'Унитаз':[-.35,1.03,.62,.62,.47,-.45,64],'Щиток':[.511,1.98,.50,.511,1.98,-.85,52],'Электрика':[-.063,1.19,.712,.913,1.11,.848,40],'Раковина':[-.50,1.255,.592,.01,.97,1.312,51],'Дверь':[-.743,1.29,.451,1,1.24,.451,81],'Текстура':[.30,1.41,.45,.913,1.41,.45,55],'Полотенцесушитель':[.84,1.31,-.035,-1,1.24,-.04,78],'Сверху':[0,19.4,-.11,0,0,-.111,11.42]}
const can=R.domElement,keys=new Set()
function cutOpening(s){
 Object.assign(s.uniforms,{holeMin,holeMax})
 s.vertexShader='varying vec3 roomPos;\n'+s.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\nroomPos=(modelMatrix*vec4(transformed,1.)).xyz;')
 s.fragmentShader='varying vec3 roomPos;uniform vec3 holeMin,holeMax;\n'+s.fragmentShader.replace('#include <clipping_planes_fragment>','if(all(greaterThan(roomPos,holeMin))&&all(lessThan(roomPos,holeMax)))discard;')
}
// Cutaway 3D plan: the two walls next to the camera are cut low, the other two stay full height.
const planName='3D-план',planTarget=new V(0,.74,-.12),planBackground=new T.Color(0xaaa8a4)
const planSides={W:[],N:[],E:[],S:[]},planFull=2.72,planHidden=[]
const planShell=new T.Group();planShell.visible=false;scene.add(planShell)
{
 const outside=new T.MeshStandardMaterial({color:0x8d8b88,roughness:.9});outside.onBeforeCompile=cutOpening
 const cut=new T.MeshBasicMaterial({color:0x2b2927})
 const saved=g;g=planShell;part='wall-tile'
 function piece(side,tall,[x0,x1,z0,z1],y0,y1,material,capped=true){
  const x=(x0+x1)/2,z=(z0+z1)/2,w=x1-x0,d=z1-z0,meshes=[box(x,(y0+y1)/2,z,w,y1-y0,d,material)]
  if(capped)meshes.push(box(x,y1+.004,z,w,.008,d,cut))
  for(const mesh of meshes)planSides[side].push([mesh,tall])
 }
 const t=.14,low=.30,under=-.056
 // [side, low height, outer footprints, tiled inner footprints]
 for(const [side,height,outer,inner] of [
  ['W',low,[[-.937-t,-.937,-1.694-t,1.474+t]],[[-.937,-.913,-1.694,1.474]]],
  ['N',.93,[[-.937,.937,1.474,1.474+t]],[[-.937,.937,1.450,1.474]]],
  ['E',low,[[.937,.937+t,-.912-t,.094],[.937,.937+t,.806,1.474+t]],[[.913,.937,-.912,.094],[.913,.937,.806,1.474]]],
  ['S',low,[[-.937,.206+t,-1.694-t,-1.694],[.206,.206+t,-1.694,-.912],[.206+t,.937,-.912-t,-.912]],
   [[-.937,.206,-1.694,-1.402],[.089,.206,-1.402,-.888],[.089,.937,-.912,-.601]]]
 ]){
  for(const area of outer){piece(side,false,area,under,height,outside);piece(side,true,area,under,planFull,outside)}
  for(const area of inner){piece(side,false,area,0,height,stone);piece(side,true,side==='E'?[area[0],area[1],Math.max(area[2],-.601),area[3]]:area,2.6,planFull,stone)}
 }
 piece('E',true,[.937,.937+t,.094,.806],2.29,planFull,outside)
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
function showWalls(){for(const mesh of planHidden.splice(0))mesh.visible=true}
let planAngle,planTilt,planNear
function cutWalls(near){
 planNear=near
 showWalls();model.updateMatrixWorld(true)
 if(xray!=='off')return tintFrame(near)
 model.traverse(mesh=>{if(mesh.isMesh&&mesh.visible&&near.includes(planSide(mesh))){mesh.visible=false;planHidden.push(mesh)}})
 for(const side in planSides)for(const [mesh,tall] of planSides[side])mesh.visible=tall!==near.includes(side)
}
function placePlanCamera(){
 const flat=Math.cos(planTilt),x=Math.sin(planAngle),z=Math.cos(planAngle)
 camera.position.set(x*flat,Math.sin(planTilt),z*flat).multiplyScalar(12).add(planTarget);camera.lookAt(planTarget)
 const near=(x>0?'E':'W')+(z>0?'N':'S')
 if(near!==planNear)cutWalls(near)
 dirty=true
}
const boardName='Щиток',xrayBackground=new T.Color(0x12181e)
let boardView=false,xray='off'
let topView=false,planView=false,dirty=true,pitch,yaw,fov,viewname
function resize(){$('#cross').style.bottom=$('footer').offsetHeight+2+'px';R.setPixelRatio(Math.min(2,devicePixelRatio));R.setSize(innerWidth,innerHeight);camera.aspect=innerWidth/innerHeight;camera.fov=Math.min(108,Math.max(fov,2*Math.atan((planView?.19:topView?.06:.56)/camera.aspect)*180/pi));camera.updateProjectionMatrix();dirty=true}
function view(name){
 if(boardView!==(name===boardName))toggle('wc-cabinet',boardView=name===boardName)
 if(pinned)hideCard()
 viewname=name;const [x,y,z,a,b,c,f]=positions[name];fov=f;topView=name==='Сверху';planView=name===planName
 planShell.visible=planView&&xray==='off';planNear=undefined;showWalls()
 scene.background=xray!=='off'?xrayBackground:planView?planBackground:roomBackground;camera.near=planView||topView?5:.014
 roof.visible=!topView&&!planView;$('#cross').style.display=topView||planView?'none':'grid'
 camera.position.set(x,y,z);camera.rotation.order='YXZ';camera.lookAt(a,b,c);if(topView)camera.rotateZ(pi);pitch=camera.rotation.x;yaw=camera.rotation.y
 if(planView){planAngle=-pi/4;planTilt=.72;placePlanCamera()}
 if(!planView)tintFrame()
 hall.visible=mechanisms.door.t>0&&!planView
 document.querySelectorAll('nav button').forEach(o=>o.classList.toggle('on',o.textContent===name));resize()
}
for(let name in positions){let b=document.createElement('button');b.textContent=name;b.onclick=()=>view(name);$('#views').append(b)}
const picker=$('#wood-picker'), woodToggle=$('#wood-toggle'), woodStatus=$('#wood-status')
const woodButtons=new Map()
const originalNames=woods.map(material=>material.name)
let selectedWood=originalWood, selectedMap=tall, woodRequest=0
picker.addEventListener('toggle',event=>{
 if(event.newState==='open'){
  keys.clear()
  woodButtons.get(selectedWood.id)?.focus()
 }
})

function applyWood(option,map){
 selectedWood=option
 selectedMap=map
 const original=option===originalWood
 woods.forEach((material,group)=>{
  material.map=map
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
  if(picker.matches(':popover-open'))picker.hidePopover()
  return
 }
 woodStatus.textContent='Загружаю '+option.name+'…'
 $('#save').disabled=true
 try{
  const map=option===originalWood?tall:tex(await new T.TextureLoader().loadAsync(option.texture))
  if(option!==originalWood){
   // The portrait catalogue image is approximately 2.311 m along the grain.
   // Use its own aspect ratio for the width and preserve the mesh UV scale.
   const height=2.311,width=height*map.image.width/map.image.height
   map.repeat.set(atlasW/density/width,atlasH/density/height)
   map.offset.set((1-map.repeat.x)/2,(1-map.repeat.y)/2)
  }
  if(request!==woodRequest){
   if(map!==tall)map.dispose()
   return
  }
  const previous=selectedMap
  applyWood(option,map)
  if(previous!==tall)previous.dispose()
  woodStatus.textContent=''
  if(picker.matches(':popover-open'))picker.hidePopover()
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
 const image=new Image()
 image.src=option.thumbnail;image.alt=''
 const description=document.createElement('span')
 const name=document.createElement('strong')
 name.textContent=option.name
 const code=document.createElement('span')
 code.className='wood-code'
 code.textContent=(option===originalWood?'Твой образец · ':'')+option.manufacturer+' · '+option.code
 description.append(name,code)
 const mark=document.createElement('span')
 mark.textContent='✓';mark.className='wood-mark';mark.setAttribute('aria-hidden','true')
 button.append(image,description,mark)
 button.onclick=()=>chooseWood(option)
 woodButtons.set(option.id,button)
 $('#wood-options').append(button)
}
applyWood(originalWood,tall)
woodToggle.disabled=false

// Every option lives in the top right corner: a short name with a list under it.
for(const menu of document.querySelectorAll('.menu')){
 const toggle=$(`[popovertarget=${menu.id}]`)
 const place=()=>{
  const {left,bottom}=toggle.getBoundingClientRect()
  menu.style.top=bottom+8+'px';menu.style.left=Math.max(12,Math.min(left,innerWidth-(menu.offsetWidth||(menu===picker?350:210))-12))+'px'
 }
 // Placed before the first paint; the toggle event only refines the width.
 menu.addEventListener('beforetoggle',event=>{if(event.newState==='open')place()})
 menu.addEventListener('toggle',event=>{
  const open=event.newState==='open'
  toggle.setAttribute('aria-expanded',String(open))
  if(open){keys.clear();place();if(menu!==picker)menu.querySelector('[aria-pressed=true]').focus()}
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
 return choose
}
options('holder',place=>{
 placePaperHolder(place)
 // Show the result when the current view does not include the box.
 if(planView)cutWalls(planNear)
 else if(!['Унитаз','Дверь','Сверху'].includes(viewname))view('Унитаз')
})

// Hold Command or Control to identify the object under the cursor.
const objects=/*OBJECTS*/ {}, refs=/*REFS*/ {}
const card=$('#inspect'),raycaster=new T.Raycaster(),visibleParts=[...parts.keys()]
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
 raycaster.setFromCamera(new T.Vector2(x/innerWidth*2-1,1-y/innerHeight*2),camera)
 // The X-ray shows through ghosts, so solid things win over them.
 const hits=raycaster.intersectObjects(visibleParts.filter(shown),false)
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
function element(tag,text,parent=card){
 const node=document.createElement(tag)
 node.textContent=text;parent.append(node)
 return node
}
function fillCard(id,anchor){
 const object=objects[id],found=references(object)
 card.replaceChildren()
 card.dataset.part=id
 element('h2',object.name)
 if(!found.length)element('p','Образцов и ссылок нет')
 for(const ref of found){
  const block=element('section','')
  if(ref.photo){
   const image=element('img','',block)
   image.onload=()=>{if(image.isConnected){placeCard(anchor);lastGap=pointer?gapToCard(pointer):0}}
   image.src=ref.photo;image.alt='Фото образца: '+ref.description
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
function placeCard([x,y]){
 const {width,height}=card.getBoundingClientRect(),space=16,edge=8
 const right=x+space+width+edge<=innerWidth
 card.style.left=Math.max(edge,right?x+space:x-space-width)+'px'
 card.style.top=T.MathUtils.clamp(y-height/3,edge,Math.max(edge,innerHeight-height-edge))+'px'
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
// Control+click on macOS would open the browser menu over the popup.
can.addEventListener('contextmenu',e=>{if(e.ctrlKey)e.preventDefault()})

let drag,pressed,hovering=false
can.onpointerdown=e=>{if(e.metaKey||e.ctrlKey)return;pointer=[e.clientX,e.clientY];closed=pinned&&inspected;if(pinned)hideCard();can.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY];pressed=[...drag]}
can.onpointercancel=()=>drag=pressed=null
can.onpointerup=e=>{
 const click=drag&&pressed;drag=pressed=null
 if(click)act(hitAt(click))
}
can.onpointermove=e=>{pointer=[e.clientX,e.clientY];setInspecting(e.metaKey||e.ctrlKey);if(!drag){hovering=e.pointerType==='mouse';return}
 if(pressed&&Math.hypot(e.clientX-pressed[0],e.clientY-pressed[1])<6)return
 pressed=null
 let dx=e.clientX-drag[0],dy=e.clientY-drag[1];drag=[e.clientX,e.clientY]
 if(planView){planAngle-=dx*.007;planTilt=T.MathUtils.clamp(planTilt+dy*.005,.45,1.35);placePlanCamera()}
 else if(topView){camera.position.x+=dx*.003;camera.position.z+=dy*.003}
 else{yaw-=dx*.004;pitch=T.MathUtils.clamp(pitch-dy*.004,-1.52,1.52);camera.rotation.set(pitch,yaw,0,'YXZ')}
 dirty=true}
can.onwheel=e=>{if(e.ctrlKey)e.preventDefault();camera.fov=T.MathUtils.clamp(camera.fov+e.deltaY*(topView?.005:planView?.015:.035),topView?4:planView?7:25,planView?60:110);camera.updateProjectionMatrix();dirty=true}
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
$('#save').onclick=async()=>{
 const button=$('#save')
 button.disabled=true
 woodToggle.disabled=true
 const layer=xray;setXray('off')
 showWalls();mirror.visible=false;roof.visible=true;mirrorBackup.visible=true
 try{
  const data=await new GLTFExporter().parseAsync(model,{binary:true,maxTextureSize:4096})
  const link=document.createElement('a'),url=URL.createObjectURL(new Blob([data]))
  link.download='Erding-Pearl.glb';link.href=url;link.click()
  setTimeout(()=>URL.revokeObjectURL(url),30000)
 }catch(error){
  console.error(error)
  button.textContent='Повторить GLB'
 }finally{
  mirror.visible=true;mirrorBackup.visible=false;roof.visible=!topView&&!planView;if(planView)cutWalls(planNear);if(layer!=='off')setXray(layer);dirty=true
  button.disabled=false
  woodToggle.disabled=false
 }
}
let prev=0
function render(ms){
 const dt=Math.min(.05,(ms-prev)/1000);prev=ms
 if(keys.size&&!topView&&!planView){
 let u=(keys.has('d')-keys.has('a'))*dt,v=(keys.has('s')-keys.has('w'))*dt,p=camera.position
 p.x=T.MathUtils.clamp(p.x+Math.cos(yaw)*u+Math.sin(yaw)*v,-.79,p.z<-.54?-.015:.79)
 p.z=T.MathUtils.clamp(p.z+Math.cos(yaw)*v-Math.sin(yaw)*u,p.x>-.015?-.54:-1.26,.706);dirty=true}
 animate(dt)
 if(dirty){R.render(scene,camera);dirty=false;pending=true}
 inspect();hover()
 requestAnimationFrame(render)}
view('Умывальник');render(0);$('#load').hidden=true
// Hooks for the popup checks.
window.partNames=()=>[...parts.values()]
window.partAt=(x,y)=>document.elementFromPoint(x,y)===can?partAt([x,y]):undefined
window.capture=(name,w,h,layer='off')=>{setXray(layer);view(name);settle();R.setPixelRatio(1);R.setSize(w,h,false);camera.aspect=w/h;camera.fov=fov;camera.updateProjectionMatrix();R.render(scene,camera);return can.toDataURL()}

// Capture a close-up of each wood surface for render and regression checks.
window.setXray=setXray;window.act=(id,name='')=>act([...parts.keys()].find(mesh=>parts.get(mesh)===id&&mesh.name.includes(name)))
window.captureWood=id=>{
 const w=264,h=338
 const mesh=model.getObjectByName(['Дверь • PS3143BW','PS3143BW • фасад до угла','PS3143BW • фасад под умывальником'][id])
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
