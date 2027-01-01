// The appliances of the kitchen as models of real ones: Teka, Midea, Smeg, Ninja, Bosch. Shapes and sizes: scripts/blender/appliances.py, links: materials.json.
// A group stands with its front to -x: what is right for the person in front of it goes along z, what comes towards the person goes along -x.
import * as T from 'three'
const pi=Math.PI
// Colour, roughness, metalness of every material of the models.
const looks={
 white:['Пластик белый',0xd6d5d1,.42],trim:['Матовый металл',0xa3a09b,.30,.9],chrome:['Хром',0xb8b6b2,.14,1],steel:['Нержавеющая сталь',0x77797c,.30,.95],brushed:['Шлифованная сталь',0x7b7d80,.33,.92],black:['Чёрное стекло техники',0x060607,.06],gloss:['Чёрный глянец',0x08080a,.10],dark:['Чёрный пластик',0x151516,.58],enamel:['Чёрная эмаль',0x1a1a1c,.34,.1],
 gun:['Тёмный металл',0x29292b,.34,.8],handle:['Торец ручки',0x4b4a49,.3,.9],shell:['Матовый корпус',0x131314,.46],slate:['Серо-синий пластик',0x59636c,.44],head:['Серый корпус',0x3b3b3d,.42],grey:['Серый пластик',0x6d6c6a,.5],coat:['Покрытие корзины',0x84837f,.42],rubber:['Резина',0x0c0c0c,.85],seal:['Уплотнитель',0x8d8b87,.7],pan:['Чаша',0x121213,.42,.2],mop:['Салфетка робота',0xa9a298,1],
 print:['Знаки',0xb9b8b5,.6],ink:['Надпись',0x3a3a3a,.6],blue:['Голубая полоса',0x4aa3bd,.5],red:['Красная метка',0xa01812,.4],seam:['Шов техники',0x020202,1],hole:['Отверстия',0x020202,1],display:['Экран',0x08080a,.12],coffeein:['Кофе',0x160a05,.25],crema:['Пенка',0x8a5a2c,.7]}
const raised=new Set(['print','ink','glow','blue','red','seam','hole','display','handle']),bright={glow:['Цифры',0xfff3e0],lamp:['Лампа техники',0xfff0dc]}

// gear: the unpacked list of meshes «group.material»; inner: a material in the light that gets into a cabinet; make: a material in the light of the room.
export function appliances({mesh,inside,make,inner,pure,gear}){
 const made=new Map(),groups={}
 for(const {name,geometry} of gear){const [group,look]=name.split('.');(groups[group]??=[]).push([look,geometry])}
 const clear={clear:pure(.03,.30,.55),glass:pure(.03,.30,.9),tint:[0x050505,.05,0,{transparent:true,opacity:.62,depthWrite:false}]}
 const material=(look,closed)=>{
  const key=look+closed;if(made.has(key))return made.get(key)
  let m;const first=closed?inner:make
  if(bright[look])m=new T.MeshBasicMaterial({name:bright[look][0],color:bright[look][1],toneMapped:false})
  else if(clear[look]){const [color,rough,metal,more,extra]=clear[look];m=first('Стекло техники',color,rough,metal,more,extra)}
  else{const [name,color,rough,metal=0]=looks[look];m=first(name,color,rough,metal,{vertexColors:!raised.has(look)})}
  if(raised.has(look))Object.assign(m,{polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2})
  // Letters are bodies of a fifth of a millimetre, some of them lie inside out.
  if(raised.has(look)||look==='chrome')m.side=T.DoubleSide
  made.set(key,m);return m}
 // x: the plane of its front, y: its foot, z: its middle. open: materials that the light of the room reaches.
 return (group,x,y,z,title,{open=()=>false}={})=>inside(title,()=>{for(const [look,geometry] of groups[group]){const o=mesh(geometry,material(look,!open(look)),0,0,0,title);o.userData.model=title;if(look==='clear'||look==='glass'||look==='tint')o.renderOrder=2}}).translateX(x).translateY(y).translateZ(z).rotateY(-pi/2)
}

// The glass of Teka IZS 34700 MST: one field over the whole plate, arrows for a pan that slides, the touch control at the front. u to the right, v from the wall to the person, millimetres.
export function hobMarks(){
 const S=4,c=Object.assign(document.createElement('canvas'),{width:300*S,height:510*S}),g=c.getContext('2d');g.scale(S,S);g.fillStyle='#08080a';g.fillRect(0,0,300,510)
 const ink=a=>{g.strokeStyle=g.fillStyle=`rgba(205,205,202,${a})`},line=(w,...pts)=>{g.lineWidth=w;g.beginPath();pts.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.stroke()},word=(s,x,y,size,align='left',font='500')=>{g.font=`${font} ${size}px Helvetica, Arial, sans-serif`;g.textAlign=align;g.textBaseline='middle';g.fillText(s,x,y)}
 ink(.62)
 // Brackets of the field: four modules, one rectangle 256 × 408 mm.
 const [a,b,y0,y1]=[22,278,26,432],q=(y1-y0)/4;for(const [x,s] of [[a,1],[b,-1]])for(let i=0;i<4;i++){const from=y0+q*i+(i?1.6:0),to=y0+q*(i+1)-(i<3?1.6:0);line(.55,...(i===0?[[x+5*s,from],[x,from],[x,to]]:i===3?[[x,from],[x,to],[x+5*s,to]]:[[x,from],[x,to]]));if(i<3){line(.55,[x-2*s,to+.4],[x+2.5*s,to+.4])}}
 for(const y of [74,174,274,374]){line(.55,[146.5,y],[153.5,y]);line(.55,[150,y-3.5],[150,y+3.5])}
 // Arrows: from a dotted one at the wall to a solid one in front.
 ;[[120,2,.45],[224,4,.55],[325,6,.8]].forEach(([y,n,a],k)=>{ink(a);for(let i=0;i<n;i++)for(const s of [-1,1]){if(k<2)g.setLineDash([1.1,1.5]);line(.75,[150+s*.3,y-7+i*1.9],[150+s*11.5,y+4.5+i*1.9]);g.setLineDash([])}})
 ink(.70);line(.5,[7,444],[293,444]);['Grilling','Deep Frying','Pan Frying','Poaching','Confit','Simmering','Keep Warm','Slide Cooking'].forEach((s,i)=>word(s,34+i*33.5,439.5,3.9,'center'))
 const ring=(x,y,r,s)=>{g.lineWidth=.5;g.beginPath();g.arc(x,y,r,0,7);g.stroke();if(s)word(s,x,y+.3,r*1.5,'center')}
 ring(41,457,4,'I');ring(234,457,4,'');line(.5,[232.4,454.8],[232.4,459.2],[235.6,459.2],[235.6,454.8],[232.4,454.8]);ring(234,473,4,'P');ring(247.5,473,4,'–');ring(261,473,4,'+');line(.5,[252,466],[254,463.4],[256,466],[256,467.6],[252,467.6],[252,466])
 for(const x0 of [44,142]){for(let i=0;i<5;i++){const x=x0+39+i*8.6;line(.45,[x-2.4,458.6],[x+2.4,458.6]);line(.45,[x-2,456.8],[x-1,454.6],[x+1,454.6],[x+2,456.8])}for(let i=0;i<13;i++)line(1,[x0+i*5.5,473],[x0+i*5.5+(i%2?3.9:2.6),473]);word('P',x0+74,473.2,4.6);line(.5,[x0-6,470.5],[x0-6,475.5],[x0-2.6,475.5],[x0-2.6,470.5],[x0-6,470.5])}
 ink(.85);word('TEKA',7,487,9.5,'left','900');word('induction',293,488,5,'right');line(.5,[7,494.5],[293,494.5]);line(.5,[7,497.5],[293,497.5]);ink(.6);word('◠ QUARTZGRES',266,11,3.2)
 const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=16;return map
}
