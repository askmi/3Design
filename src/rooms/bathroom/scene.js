import * as T from 'three'
import {RoundedBoxGeometry} from 'round'
import {RoomEnvironment} from 'room'
import {Reflector} from 'mirror'
import {GLTFExporter} from 'glb'
const $=s=>document.querySelector(s), V=T.Vector3, pi=Math.PI, R=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true}), scene=new T.Scene(), camera=new T.PerspectiveCamera(72,1,.014,30)
document.body.prepend(R.domElement)
R.toneMapping=T.ACESFilmicToneMapping
R.toneMappingExposure=.89
scene.background=new T.Color(0x39332f)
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
const mode={value:1}
function mat(color,roughness=.5,metalness=0,props={}){
 const m=new T.MeshStandardMaterial({color,roughness,metalness,...props})
 m.onBeforeCompile=s=>{
 s.uniforms.ledLevel=mode
 s.vertexShader='varying vec3 roomPos;\n'+s.vertexShader.replace('#include <worldpos_vertex>','#include <worldpos_vertex>\nroomPos=(modelMatrix*vec4(transformed,1.)).xyz;')
 s.fragmentShader=`varying vec3 roomPos;
 uniform float ledLevel;
 float sq(float a){return a*a;}
 float fade(float d,float r){return exp(-abs(d)/r);}
 float pool(vec2 p,vec2 sz){vec2 u=max(abs(p)-sz,0.);return exp(-dot(u,u));}
 `+s.fragmentShader.replace('#include <opaque_fragment>',`
 vec3 p=roomPos;float x=p.x,y=p.y,z=p.z;
 float side=.913-abs(x), rear=min(1.45-z,abs(z+(x>.087?.600:1.402))), top=2.6-y;
 float ao=1.-.36*fade(y,.08)-.21*fade(top,.11)-.21*fade(side,.085)-.18*fade(rear,.09);
 if(y<.02){ao*=1.-.77*fade(max(.80-z,0.),.075)*smoothstep(.25,.37,abs(x));ao*=1.-.58*exp(-sq((x-.512)/.242)-sq((z+.35)/.34));}
 if(z>.85 && y<.30)ao*=1.-(.59-.46*fade(z-.85,.29))*(1.-smoothstep(.306,.35,abs(x)));
 bool niche=(z< -1.401 && x<.084 && x>-.622)||(z<-.6001 && x>.1186 && x<.8985);
 if(z<-.58 && x>.087)ao*=1.-.33*exp(-sq((x-.512)/.23)-sq((y-.31)/.21));
 if(z>1.25 && y>1.1165)ao*=1.-.18*fade(abs(x)-.619,.032)*smoothstep(1.26,1.315,z);
 if(niche)ao*=1.-.34*smoothstep(1.08,1.11,y)*(1.-smoothstep(1.37,1.39,y));
 if(z<-.5999 && x<.09)ao*=1.-.20*fade(x-.087,.09)-.15*fade(1.402+z,.06);
 if(abs(x-.087)<.0003 && z<-.599)ao*=.86-.25*smoothstep(.6,1.403,-z);
 if(z< -1.399 && x<.085)ao*=1.-.29*fade(x-.085,.083);
 if(abs(x)>.91)ao*=1.-.23*fade(z+.60,.14)-.19*fade(z-1.447,.12);







 if(y<.03)ao*=1.-.53*exp(-sq((x-.512)/.20)-sq((z+.40)/.26));
 if(z>.74 && z<.90 && y<.852)ao*=1.-.61*fade(y-.852,.038);
 if(z>1.24 && y>1.12 && abs(x)<.613)ao*=1.-.22*fade(y-1.12,.085)*smoothstep(1.26,1.45,z);
 if(z< -1.23 && y>.7 && y<1.07)ao*=1.-.34*exp(-sq((x+.513)/.051)-sq((y-.914)/.067))-.34*exp(-sq((x+.372)/.051)-sq((y-.914)/.067));
 if(z>1.3 && abs(x)>.624 && y>1.1165)ao*=1.-.26*smoothstep(1.30,1.43,z);
 if(z>1.2 && y>.78 && y<1.115)ao*=1.-.25*fade(y-.92,.038)*smoothstep(1.24,1.45,z);
 if(y<.011)ao*=1.-.32*fade(z+.6,.051)*smoothstep(.0,.06,x);
 if(x<-.91)ao*=1.-.41*exp(-sq((z-.025)/.19)-pow(abs(y-1.224)/.77,10.));
 float gl=0.;
 if(z>1.4499 && y>=2.5399 && abs(x)<.613)gl+=1.5*fade(y-2.583,.036);
 if(y>2.596 && z>1.10)gl+=.5*fade(z-1.45,.087)*(1.-smoothstep(.59,.64,abs(x)));
 if(niche)gl+=1.72*fade(1.39-y,.102)*smoothstep(1.065,1.095,y)*(1.-smoothstep(1.385,1.393,y));
 if(z>1.3005 && abs(x)>.624 && y>1.1165){float h=mod(2.608-y,.4941666667);gl+=fade(h,.155)*smoothstep(1.30,1.365,z);}
 if(abs(x)>.91)gl+=.46*fade(top,.53)*(fade(z-.82,.38)+fade(z+.85,.38));
 if(y<.02)gl+=.09*fade(abs(z)-.96,.6);
 outgoingLight=outgoingLight*clamp(ao,.22,1.)+diffuseColor.rgb*vec3(1.,.46,.15)*gl*ledLevel*1.5;
 #include <opaque_fragment>`)
 };return m}
const woods=[]
function wood(map){
 const material=new T.MeshBasicMaterial({map,color:0xd0cecc,toneMapped:false})
 material.name=map.name
 woods.push(material)
 return material
}
const stone=mat(0xffffff,.43,0,{map:tileMap,bumpMap:tileMap,bumpScale:.0015}),noce=wood(wide),doorNoce=wood(tall),shelfNoce=wood(short),black=mat(0x191817,.34,.37),jet=mat(0x111111,.22,.15),chrome=mat(0xeeeeee,.175,.96,{envMapIntensity:2.5}),dark=mat(0x302923,.65),grout=mat(0xb4a799),white=mat(0xfffaf2),metal=mat(0x8a8179,.34,.65),glass=mat(0x151519,.105,.48,{envMapIntensity:1.6}),amber=mat(0x38231a,.21,.18),mix=mat(0x59524a),led=new T.MeshBasicMaterial({color:0xffe4b4,toneMapped:false})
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
function pipe(points,r,m=black){return mesh(new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p=>new V(...p))),48,r,14,false),m,0,0,0)}
function pin(x,y,z,r=.035,lever=.071){rod(x,y,z+.004,r+.013,.008,black,'z');rod(x,y,z+.033,r,.058,black,'z');if(lever)rod(x,y-lever*.53,z+.054,.005,lever)}
function wall(w,h,x,y,z){box(x,y,z-.013,w,h,.02,grout)
 for(let u=0;u<w-.002;u+=1.2)for(let v=0;v<h-.002;v+=.6){let a=Math.min(1.2,w-u),b=Math.min(.6,h-v);box(x-w/2+u+a/2,y-h/2+v+b/2,z-.004,a-.0016,b-.0016,.008)}}
part='ceiling'
const roof=group('Потолок')
const gun=mat(0x776f68,.36,.67,{envMapIntensity:1.65});gun.name='DeRicci • Dark Gun Metal'
box(0,2.635,.024,1.88,.07,2.9,white)
for(let x of [-.55,.55])for(let z of [x<0?-.875:-.32,.84])as('ceiling-light',()=>{rod(x,2.595,z,.057,.01,white);parts.set(rod(x,2.588,z,.043,.005,led),'ceiling-light')})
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
box(.906,1.24,-.676,.014,.303,.159,stone)
group('Боковая стена душа и колонна ≈290 мм')
box(.1355,1.3,-1.279,.093,2.6,.782)
as('wc-cabinet',()=>box(.096,1.994,-.738,.014,1.208,.220,noce))
box(.088,1.3,-1.001,.002,2.6,.802,stone).name='Торец инсталляции • перепад 802 мм'
box(.103,1.24,-.672,.030,.300,.144,stone,.0009).name='Перегородка между нишами • 30 мм'
box(-.768,1.3,-1.536,.290,2.6,.268)
group('Душ • 1000 мм',.097,0,-1.534)
box(-.365,1.3,-.068,.710,2.6,.136)
box(-.365,.545,.066,.710,1.09,.132);box(-.365,1.995,.066,.71,1.21,.132)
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
const pitchControl=.141, centerControl=-.469
part='shower-mixer'
pin(centerControl-pitchControl,.946,.132,.033,0);pin(centerControl,.946,.132,.033,.047)
function wand(x,y,z,h){
 const small=h<.2, L=small?.468:.590, r=small?.0058:.0068
 const title=small?'Гигиенический душ':'Ручной душ'
 rod(x,y,z+.005,.031,.010,black,'z').name=title+' • единый вывод и держатель'
 rod(x,y,z+.042,.020,.072,black,'z')
 rod(x,y,z+.076,.019,.038)
 rod(x,y+h*.31,z+.076,.013,h)
 rod(x,y-h*.19-.010,z+.076,.011,.024,jet)
 rod(x,y-.028,z+.031,.011,.027,jet)
 const a=y-h*.19-.021
 pipe([[x,a,z+.076],[x+.003,a-.048,z+.078],[x+.041,y-L*.54,z+.108],[x+.050,y-L+.065,z+.113],[x,y-L,z+.094],[x-.052,y-L+.066,z+.07],[x-.044,y-L*.51,z+.039],[x-.002,y-.092,z+.032],[x,y-.04,z+.031]],r).name=title+' • шланг к держателю'
 if(small){
 rod(x,y+h*.79,z+.089,.015,.049,black,'z')
 box(x,y+.083,z+.060,.013,.068,.008,black,.002).rotation.x=-.13
 }else{
 for(let i=0;i<12;i++)for(let dx of [-.004,0,.004])rod(x+dx,y+.116+i*.005,z+.089,.0008,.0015,jet,'z')
 }
}
part='hand-shower'
wand(centerControl+pitchControl,.946,.132,.246)
for(let o of g.children.slice(startShower))o.material=gun
part='wall-tile'
group('Инсталляция и шкаф • фасад 826 мм',-.01,0,-.91)
box(.511,.545,.185,.824,1.09,.25);box(.511,1.239,.113,.824,.298,.106)
part='wc-cabinet'
box(.511,1.994,.17,.824,1.208,.22,dark);box(.511,2.598,.17,.824,.004,.22,noce)
for(let x of [.3035,.7165])box(x,1.995,.295,.410,1.202,.03,noce,.0015).name='PS3143BW • фасад до угла'
box(.51,1.995,.295,.003,1.202,.029,black)
box(.518,1.382,.27,.774,.008,.011,led)
part='flush-plate'
box(.522,.95,.309,.233,.112,.006,mix).name='Кнопка смыва • ось GSI'
box(.481,.95,.312,.145,.106,.005);box(.596,.95,.312,.079,.106,.005)
part='hygienic-shower'
wand(.240,.728,.31,.157)
// Factory geometry of the Pura 50, with the Ardesia colour from GSI's material selector.
const ardesia=mat(0x3c3c3b,.42,.035),seat=mat(0x373736,.39,.04)
ardesia.name='GSI • Ardesia Matt 881626';seat.name='Pura • Ardesia'
const wcBytes=Uint8Array.from(atob('PURA_DATA'),c=>c.charCodeAt(0))
const wcBuf=await new Response(new Blob([wcBytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
part='toilet'
group('GSI Pura 881626 • 500 × 360 мм',.512,.40,-.60)
for(let i=0;i<wcBuf.byteLength;){
 const [id,n,k]=new Uint32Array(wcBuf,i,3);i+=12
 const geo=new T.BufferGeometry()
 for(const name of ['position','normal']){geo.setAttribute(name,new T.BufferAttribute(new Float32Array(wcBuf,i,3*n),3));i+=12*n}
 geo.setIndex(new T.BufferAttribute(new Uint32Array(wcBuf,i,k),1));i+=4*k
 mesh(geo,[chrome,seat,jet,ardesia,mat(0x242424,.14,.06)][id],0,0,0).name=['Петли','Сиденье и крышка','Буфер','Чаша Pura','Глазурь'][id]
}
part='paper-holder'
group('Справа от GSI • бумага и ёршик',.814,0,-.6)
box(0,.516,.0003,.155,.837,.003,black,.0014)
box(0,.391,.002,.151,.583,.003,stone,.0014).name='Скрытый отсек ёршика'
box(0,.809,.002,.151,.245,.003,stone,.0014).name='Скрытый держатель бумаги'
box(0,.918,.004,.118,.009,.006,dark,.002)
box(0,.863,.012,.104,.11,.002,white).rotation.x=-.116
part='wall-tile'
group('Дверь 700 и встроенный держатель',.913,0,0,-pi/2)
wall(.7,2.6,-.25,1.3,0);wall(.65,2.6,1.125,1.3,0);wall(.7,.32,.45,2.44,0)
for(let x of [.10,.80])box(x,1.14,-.068,.012,2.28,.14)
box(.45,2.276,-.068,.7,.015,.14)
box(.45,-.01,-.068,.70,.02,.14)
part='door'
box(.45,1.133,-.14,.70,2.28,.04,dark);box(.45,1.137,-.122,.680,2.26,.04,doorNoce,.003).name='Дверь • PS3143BW'
part='door-handle'
box(.721,1.012,-.086,.035,.045,.031,black,.005);box(.669,1.012,-.054,.126,.016,.047,black,.005)






part='switches'
group('Электрика • справа от двери',.913,1.091,1.016,-pi/2)
const trim=mat(0x64574d,.54),ceramic=mat(0xd1bda7,.49)
box(0,0,.001,.221,.084,.003,trim,.001)
box(0,0,.0028,.218,.081,.003,stone,.001).name='Рамка из Erding Pearl'
for(let x of [-.071]){
 box(x,0,.0046,.064,.066,.002,trim,.001)
 box(x,0,.006,.061,.063,.003,stone,.001).rotation.x=-.04
}
for(let x of [0,.071]){
 rod(x,0,.005,.026,.002,trim,'z').name='Розетка '+(x===0?1:2);rod(x,0,.006,.024,.002,ceramic,'z')
 rod(x,0,.007,.020,.001,trim,'z');rod(x,0,.0079,.0185,.001,ceramic,'z')
 for(let dx of [-.0095,.0095])rod(x+dx,0,.0085,.0025,.001,jet,'z')
 for(let dy of [-.017,.017])box(x,dy,.009,.005,.003,.002,chrome)
}
part='wall-tile'
group('Полотенцесушитель • 1500 мм',-.913,0,.024,pi/2)
wall(2.852,2.6,0,1.3,0)
part='heated-rail'
for(let x of [-.104,.006,.116]){
 for(let y of [.590,1.858]){rod(x,y,.035,.012,.07,chrome,'z');rod(x,y,.005,.032,.01,chrome,'z')}
 rod(x,1.224,.082,.019,1.50,chrome).name='Штанга 1500 мм';rod(x,1.781,.125,.006,.065,chrome,'z');rod(x,1.781,.158,.011,.005,chrome,'z')
}
// The mirror and both shelving bays share the finished wall plane z=1.450.
const shelfDepth=.150, worktopDepth=.600, tileThickness=.0105, halfMirror=.613
const worktopHeight=.916, worktopUnderside=.852, shelfBottom=.30
const bayWidth=.913-halfMirror-tileThickness
part='wall-tile'
group('Умывальник • стена зеркала',0,0,1.45,pi)
const sill=1.1175,ceiling=2.600,cove=.060,shelfT=.018,pitchShelf=(ceiling-sill)/3
const mirrorTop=ceiling-cove,mirrorH=mirrorTop-sill,mirrorY=(mirrorTop+sill)/2
wall(1.826,mirrorTop,0,mirrorTop/2,0)
for(let side of [-1,1])box(side*(.913+halfMirror)/2,ceiling-cove/2,-.006,.913-halfMirror,cove,.012)
box(0,ceiling-cove/2,-.044,2*halfMirror,cove,.008,stone).name='Ниша над зеркалом • 60 мм'
box(0,mirrorTop+.001,-.020,2*halfMirror,.002,.04,stone)
box(0,2.597,-.020,2*halfMirror,.006,.041,white)
box(0,2.59,-.003,2*halfMirror,.020,.006,stone)
box(0,2.58,-.014,1.212,.005,.008,led).name='Скрытая подсветка над зеркалом'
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
 if(j===1){
 rod(x,a+.044,.075,.063,.088,black,'y',.058)
 if(sign===-1){for(let i=0;i<14;i++){let t=i*2.4;let o=mesh(new T.SphereGeometry(1,16,10),mat(i%2?0x536029:0x384224),x+Math.sin(t)*.027,a+.093+i*.002,.075+Math.cos(t)*.027);o.scale.set(.018,.048,.012);o.rotation.set(Math.cos(t)*.93,t,.82)}}else rod(x,a+.093,.075,.064,.012,jet)
 }else{
 let b=x-.047*sign
 rod(b,a+.079,.075,.043,.154,j==2?amber:black,'y',.042);rod(b,a+.16,.075,.04,.024,black,'y',.019);rod(b,a+.185,.075,.015,.035)
 if(j===2){rod(b,a+.21,.075,.006,.025);box(b+.015,a+.223,.075,.059,.008,.014,black,.003)}
 if(j===3&&sign>0)for(let k=-3;k<=3;k++)rod(b+k*.011,a+.273,.075,.0016,.183).rotation.z=-k*.115
 rod(x+.061*sign,a+.047,.075,.045,.094,black)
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
box(0,shelfBottom+frontHeight/2,.386,.653,frontHeight,.718,shelfNoce,.002).name='Подвесная полка • просвет 300 мм'
box(0,shelfBottom+frontHeight/2,.757,.655,frontHeight,.024,shelfNoce,.002).name='PS3143BW • фасад под умывальником'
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
applianceRim.name='Матовое обрамление люка'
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
  panel(new T.CircleGeometry(r,96),x,y,face+.0006+d,m)
 }
 const ax=X(mid),ay=Y(cy)
 disk(ax,ay,.273,.018,applianceRim,applianceRim)
 disk(ax,ay,.264,.032,applianceRim,applianceRim)
 const lens=new T.CircleGeometry(.253,96)
 const lensPosition=lens.attributes.position
 lensPosition.setZ(0,.006)
 lens.computeVertexNormals()
 mesh(lens,applianceGlass,ax,ay,depth-.0002)
 rod(ax,ay,depth-.007,.253,.013,applianceRim,'z')
 const controlBottom=Y(dr?151:147)
 panel(new T.PlaneGeometry(.596,height-.002-controlBottom),0,(height-.002+controlBottom)/2,face+.00035,controls)
 disk(X(350),Y(dr?112:109),.042,.018,controls,applianceRim)
 for(let px of [404,436])disk(X(px),Y(dr?112:109),.011,.003,controls,applianceRim)
 const [x1,y1,x2,y2]=dr?[168,513,365,604]:[419,547,528,607]
 panel(new T.PlaneGeometry(X(x2)-X(x1),Y(y1)-Y(y2)),X((x1+x2)/2),Y((y1+y2)/2),face+.0017,applianceRim)
}
const lamps=[]
for(let z of [-.83,.68]){
 let l=new T.PointLight(0xffead4,1.58,4,1.65);l.position.set(0,2.31,z);scene.add(l);lamps.push(l)}
const sky=new T.HemisphereLight(0xfff3e5,0xf6e6da,.91);scene.add(sky)
const positions={'Умывальник':[0,1.295,-.535,0,1.26,1.31,92],'Полки у зеркала':[.095,1.837,.245,-.626,1.845,1.385,66],'Глубина':[-.265,1.36,.696,-.66,1.12,1.315,56],'Полка':[0,.54,-.515,0,.51,1.16,54],'Душ':[-.283,1.205,.713,.04,1.142,-1.1,99],'Выступ':[-.564,1.271,.69,.07,1.236,-.96,87],'Разделение':[-.068,1.244,.61,.047,1.24,-.89,40],'Лейка':[-.372,.874,-.396,-.372,.804,-1.402,61],'Трап':[-.413,.925,-.35,-.413,0,-1.21,51],'Унитаз':[.21,.852,.50,.52,.554,-.387,64],'Электрика':[-.063,1.19,.712,.913,1.11,.848,40],'Раковина':[-.50,1.255,.592,.01,.97,1.312,51],'Дверь':[-.743,1.29,.451,1,1.24,.451,81],'Текстура':[.30,1.41,.45,.913,1.41,.45,55],'Полотенцесушитель':[.84,1.31,-.035,-1,1.24,-.04,78],'Сверху':[0,19.4,-.11,0,0,-.111,11.42]}
const can=R.domElement,keys=new Set()
let topView=false,dirty=true,pitch,yaw,fov,viewname
function resize(){R.setPixelRatio(Math.min(2,devicePixelRatio));R.setSize(innerWidth,innerHeight);camera.aspect=innerWidth/innerHeight;camera.fov=Math.min(108,Math.max(fov,2*Math.atan((topView?.06:.56)/camera.aspect)*180/pi));camera.updateProjectionMatrix();dirty=true}
function view(name){
 viewname=name;const [x,y,z,a,b,c,f]=positions[name];fov=f;topView=name==='Сверху'
 roof.visible=!topView;$('#cross').style.display=topView?'none':'grid'
 camera.position.set(x,y,z);camera.rotation.order='YXZ';camera.lookAt(a,b,c);if(topView)camera.rotateZ(pi);pitch=camera.rotation.x;yaw=camera.rotation.y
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

// Hold Command or Control to identify the object under the cursor.
const objects=/*OBJECTS*/ {}, refs=/*REFS*/ {}
const card=$('#inspect'),raycaster=new T.Raycaster(),visibleParts=[...parts.keys()]
let pointer,inspecting=false,inspected,inspectedWood,pending=false,lastGap=0
function setInspecting(on){
 if(on)pending=true
 if(on===inspecting)return
 inspecting=on
 if(!on)hideCard()
}
function hideCard(){card.hidden=true;inspected=undefined;can.style.cursor=''}
const shown=object=>{for(;object;object=object.parent)if(!object.visible)return false;return true}
function partAt([x,y]){
 camera.updateMatrixWorld()
 raycaster.setFromCamera(new T.Vector2(x/innerWidth*2-1,1-y/innerHeight*2),camera)
 const hit=raycaster.intersectObjects(visibleParts.filter(shown),false)[0]
 return hit&&parts.get(hit.object)
}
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
can.addEventListener('pointerleave',e=>{if(!card.contains(e.relatedTarget)){pointer=undefined;hideCard()}})
card.addEventListener('pointerleave',e=>{if(e.relatedTarget!==can){pointer=undefined;hideCard()}})
// Control+click on macOS would open the browser menu over the popup.
can.addEventListener('contextmenu',e=>{if(e.ctrlKey)e.preventDefault()})

let drag
can.onpointerdown=e=>{if(e.metaKey||e.ctrlKey)return;can.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY]}
can.onpointerup=can.onpointercancel=()=>drag=null
can.onpointermove=e=>{pointer=[e.clientX,e.clientY];setInspecting(e.metaKey||e.ctrlKey);if(!drag)return
 let dx=e.clientX-drag[0],dy=e.clientY-drag[1];drag=[e.clientX,e.clientY]
 if(topView){camera.position.x+=dx*.003;camera.position.z+=dy*.003}
 else{yaw-=dx*.004;pitch=T.MathUtils.clamp(pitch-dy*.004,-1.52,1.52);camera.rotation.set(pitch,yaw,0,'YXZ')}
 dirty=true}
can.onwheel=e=>{if(e.ctrlKey)e.preventDefault();camera.fov=T.MathUtils.clamp(camera.fov+e.deltaY*(topView?.005:.035),topView?4:25,110);camera.updateProjectionMatrix();dirty=true}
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
$('#light').onclick=()=>{
 const night=mode.value===1
 mode.value=night?1.15:1
 sky.intensity=night?.29:.91
 scene.environmentIntensity=night?.13:.225
 lamps.forEach(light=>{light.intensity=night?.74:1.58})
 $('#light').textContent=night?'День':'Вечер'
 dirty=true
}
$('#save').onclick=async()=>{
 const button=$('#save')
 button.disabled=true
 woodToggle.disabled=true
 mirror.visible=false;roof.visible=true;mirrorBackup.visible=true
 try{
  const data=await new GLTFExporter().parseAsync(model,{binary:true,maxTextureSize:4096})
  const link=document.createElement('a'),url=URL.createObjectURL(new Blob([data]))
  link.download='Erding-Pearl.glb';link.href=url;link.click()
  setTimeout(()=>URL.revokeObjectURL(url),30000)
 }catch(error){
  console.error(error)
  button.textContent='Повторить GLB'
 }finally{
  mirror.visible=true;mirrorBackup.visible=false;roof.visible=!topView;dirty=true
  button.disabled=false
  woodToggle.disabled=false
 }
}
let prev=0
function render(ms){
 const dt=Math.min(.05,(ms-prev)/1000);prev=ms
 if(keys.size&&!topView){
 let u=(keys.has('d')-keys.has('a'))*dt,v=(keys.has('s')-keys.has('w'))*dt,p=camera.position
 p.x=T.MathUtils.clamp(p.x+Math.cos(yaw)*u+Math.sin(yaw)*v,-.79,p.z<-.54?-.015:.79)
 p.z=T.MathUtils.clamp(p.z+Math.cos(yaw)*v-Math.sin(yaw)*u,p.x>-.015?-.54:-1.26,.706);dirty=true}
 if(dirty){R.render(scene,camera);dirty=false;pending=true}
 inspect()
 requestAnimationFrame(render)}
view('Умывальник');render(0);$('#load').hidden=true
// Hooks for the popup checks.
window.partNames=()=>[...parts.values()]
window.partAt=(x,y)=>document.elementFromPoint(x,y)===can?partAt([x,y]):undefined
window.capture=(name,w,h)=>{view(name);R.setPixelRatio(1);R.setSize(w,h,false);camera.aspect=w/h;camera.fov=fov;camera.updateProjectionMatrix();R.render(scene,camera);return can.toDataURL()}

// Capture a close-up of each wood surface for render and regression checks.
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
