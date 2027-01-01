// Packs what scripts/blender/living_soft.py made for the living room and cuts the pictures of the stone and of the television.
// node scripts/living.mjs — reads .preview/living/work/, writes assets/models/living/ and assets/textures/living/.
import fs from 'node:fs'
import sharp from 'sharp'
import {packMesh} from './mesh.mjs'
const from='.preview/living/work/',models='assets/models/living/',textures='assets/textures/living/'
for(const folder of [models,textures])fs.mkdirSync(folder,{recursive:true})
const size=file=>console.log(file,Math.round(fs.statSync(file).size/1024)+' КБ')
if(fs.existsSync(from+'sofa.json')){fs.writeFileSync(models+'sofa.bin',packMesh(from+'sofa'));size(models+'sofa.bin')}
// The appliances of scripts/blender/appliances.py in one file, meshes are named «group.material».
{const groups=['fridge','fridgedoor','freezerdoor','dishwasher','rackbottom','racktop','racktray','dishdoor','oven','ovendoor','coffee','ninja','ninjalid','robot','station','waterbox'],list=[],data=[]
 if(groups.every(name=>fs.existsSync(from+name+'.json'))){for(const group of groups){list.push(...JSON.parse(fs.readFileSync(from+group+'.json')).map(q=>({...q,name:group+'.'+q.name})));data.push(fs.readFileSync(from+group+'.mesh'))}
  fs.writeFileSync(from+'appliances.json',JSON.stringify(list));fs.writeFileSync(from+'appliances.mesh',Buffer.concat(data));fs.writeFileSync(models+'appliances.bin',packMesh(from+'appliances'));size(models+'appliances.bin')}}
// The chair and the armchair of scripts/blender/chair.py and armchair.py.
if(fs.existsSync(from+'chair.json')){fs.writeFileSync(models+'chair.bin',packMesh(from+'chair'));size(models+'chair.bin')}
if(fs.existsSync(from+'armchair.json')){fs.writeFileSync(models+'armchair.bin',packMesh(from+'armchair'));size(models+'armchair.bin')}
if(process.argv[2]==='models')process.exit()
// The stone of the kitchen, Caesarstone 5003 Piatra Grey. The picture of the slab is only 660 px wide, so this is an own drawing after it: its tone, a still ground,
// rare hair veins that wander, break off and thicken into small light knots. 2.2 × 1.2 m unfolded, the worktop below, the splashback above.
{const w=3712,h=2032,mm=w/2200,{channels:tone}=await sharp('references/materials/caesarstone-5003-piatra-grey.jpg').stats()
 let seed=7;const rnd=()=>{seed=(seed*1664525+1013904223)%4294967296;return seed/4294967296},lines=[]
 // A vein: a line between two points in millimetres, every half pushed aside by a share of its length.
 const crack=(a,b,level)=>{if(!level)return [a];const l=Math.hypot(b[0]-a[0],b[1]-a[1]),k=(rnd()-.5)*l*.34,c=[(a[0]+b[0])/2-(b[1]-a[1])/l*k,(a[1]+b[1])/2+(b[0]-a[0])/l*k];return [...crack(a,c,level-1),...crack(c,b,level-1)]}
 const vein=(a,b,strong,twigs)=>{
  const path=[...crack(a,b,7),b];let ink=rnd();for(let i=1;i<path.length;i++){ink+=(rnd()-.5)*.55;ink=Math.max(-.25,Math.min(1,ink));if(ink<=.05)continue
   lines.push(`<path d="M${path[i-1].map(v=>(v*mm).toFixed(1))}L${path[i].map(v=>(v*mm).toFixed(1))}" stroke-width="${(mm*(.45+1.1*ink*ink*strong)).toFixed(2)}" stroke-opacity="${(ink*strong).toFixed(2)}"/>`)
   if(twigs&&rnd()<.05){const t=rnd()*6.3,l=25+rnd()*70;vein(path[i],[path[i][0]+Math.cos(t)*l,path[i][1]+Math.sin(t)*l],strong*.5,0)}}}
 for(const [x0,y0,x1,y1,k] of [[60,250,560,40,.62],[620,470,980,120,.75],[1180,60,1420,430,.6],[1650,380,2140,210,.7],[240,900,720,640,.62],[860,1130,1240,760,.75],[1420,700,1930,960,.68],[1880,560,2160,700,.4],[60,560,330,700,.35],[1010,520,1330,600,.35]])vein([x0,y0],[x1,y1],k,1)
 const noise=(u,v)=>{const g=(i,j)=>{const s=Math.sin(i*127.1+j*311.7)*43758.5453;return s-Math.floor(s)},i=Math.floor(u),j=Math.floor(v),f=u-i,q=v-j,a=f*f*(3-2*f),b=q*q*(3-2*q);return (g(i,j)*(1-a)+g(i+1,j)*a)*(1-b)+(g(i,j+1)*(1-a)+g(i+1,j+1)*a)*b}
 const ground=Buffer.alloc(w*h*3);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const u=x/mm,v=y/mm,k=1+.05*(noise(u/190,v/150)-.5)+.055*(noise(u/46,v/40)-.5)+.045*(noise(u/13+7,v/11)-.5)+.06*(noise(u/4.1,v/3.7+5)-.5)+.085*(noise(u/1.5,v/1.5)-.5);const grain=rnd()+rnd()-.5;for(let c=0;c<3;c++)ground[(y*w+x)*3+c]=Math.floor(tone[c].mean*k+grain)}
 await sharp(ground,{raw:{width:w,height:h,channels:3}}).composite([{input:Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><g fill="none" stroke="#c9c1b6" stroke-linecap="round">${lines.join('')}</g></svg>`)}]).webp({quality:93,effort:6,smartSubsample:true}).toFile(textures+'piatra-grey.webp');size(textures+'piatra-grey.webp')}
// Porcelain of the table: a CC0 scan of stone (ambientCG Marble020), 2.083 × 1.25 m, the open round table whole.
{const source='.legacy/table/acg/Marble020/Marble020_4K-JPG_Color.jpg',base=()=>sharp(source).extract({left:0,top:600,width:4096,height:2458}).resize(3072,1844).modulate({saturation:.55})
 const {channels}=await sharp(await base().toBuffer()).stats(),gain=.75,want=[122,111,97]
 await base().linear([gain,gain,gain],want.map((w,i)=>w-gain*channels[i].mean)).webp({quality:82,effort:5}).toFile(textures+'porcelain.webp');size(textures+'porcelain.webp')}
