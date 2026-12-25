// The look of the finished pictures: one place for the exposure and the colours of day and evening.
// Blender develops its frames with AgX. AgX bleaches bright warm light, so by evening the lit niches turned white and the stone turned orange.
// Here a frame goes back to the light of the scene and is developed again. No render is repeated, and the live scene gets the same table.
// node scripts/look.mjs <day|evening> <from.png> <to.png>  node scripts/look.mjs tables <folder>
import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'
// Day: AgX Punchy as in the master scene, brighter by 0.4 stops, the pink of the light bounced by the stone taken away.
// Evening: a curve of the brightness only, the hue of the scene stays. At the tape itself it is the colour of the tape, #ffe4b4.
// calm: the eye gets used to warm light, so away from the tape the stone keeps this share of the warmth and looks like stone.
export const looks={
 day:{stops:.4,balance:[1,1.025,1.02]},
 evening:{balance:[1.03,.963,.87],power:1.1,half:.68,white:.935,toe:.019,tape:[1,.775,.456],calm:.72}
}
const from=['.preview/blender/bake/','../blender/bake/'].find(folder=>fs.existsSync(folder+'light.json'))
const low=-10,high=6.5,brightness=v=>.2126*v[0]+.7152*v[1]+.0722*v[2]
const place=v=>(Math.log2(Math.max(v,2**low))-low)/(high-low),light=x=>2**(low+x*(high-low))
const screen=v=>{v=Math.min(1,Math.max(0,v));return v<=.0031308?12.92*v:1.055*v**(1/2.4)-.055}
const rise=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t)}
// A table of size³ colours, red changes first.
function read(table,x,y,z,out){
 const {size:n,data}=table,at=v=>Math.min(n-1,Math.max(0,v*(n-1)));x=at(x);y=at(y);z=at(z)
 const i=Math.min(n-2,x|0),j=Math.min(n-2,y|0),k=Math.min(n-2,z|0),u=x-i,v=y-j,w=z-k,first=(i+n*(j+n*k))*3,row=n*3,sheet=n*n*3
 for(let c=0;c<3;c++){
  const o=first+c,a=data[o]*(1-u)+data[o+3]*u,b=data[o+row]*(1-u)+data[o+row+3]*u,d=data[o+sheet]*(1-u)+data[o+sheet+3]*u,e=data[o+sheet+row]*(1-u)+data[o+sheet+row+3]*u
  out[c]=(a*(1-v)+b*v)*(1-w)+(d*(1-v)+e*v)*w
 }
 return out
}
const agx=Object.fromEntries(Object.keys(looks).map(name=>[name,once(()=>{
 if(!from)throw new Error('Нет .preview/blender/bake/light.json, сначала запусти scripts/blender/bake.py')
 const rows=fs.readFileSync(`${from}agx-${name}.cube`,'utf8').split('\n').filter(line=>/^[-\d.]/.test(line))
 return {size:Math.round(Math.cbrt(rows.length)),data:Float64Array.from(rows.flatMap(row=>row.split(' ').map(Number)))}
})]))
function once(make){let made;return()=>made??=make()}
// Light of the scene after the exposure of the master scene → the screen.
const develop={
 day:rgb=>{const {stops,balance}=looks.day;return read(agx.day(),...rgb.map((v,c)=>place(v*2**stops*balance[c])),[0,0,0])},
 evening:rgb=>{
  const {balance,power,half,white,toe,tape,calm}=looks.evening,v=rgb.map((x,c)=>x*balance[c]),was=brightness(v),bright=.18*(was/.18)**power
  let now=white*bright/(bright+half);now*=now/(now+toe)*(1+toe)
  const near=rise(2,7,was),warm=calm+(1-calm)*rise(.25,1.6,was),out=v.map((x,c)=>now*(1+(x/was*(1-near)+tape[c]/brightness(tape)*near-1)*warm)),over=Math.max(...out)
  return out.map(x=>screen(over>1?x+(now-x)*(over-1)/(over-now):x))
 }
}
// For the live scene: the same places as in agx-*.cube, log2 of the light.
export const table=name=>{
 const {size}=agx[name](),data=new Float64Array(size**3*3),at=i=>light(i/(size-1))
 for(let k=0,o=0;k<size;k++)for(let j=0;j<size;j++)for(let i=0;i<size;i++,o+=3)data.set(develop[name]([at(i),at(j),at(k)]),o)
 return {size,data}
}
// The way back through AgX, Newton's method from the nearest colour of a rough table.
function back(name){
 const forward=agx[name](),n=17,rough=[],a=[0,0,0],b=[0,0,0],apart=(p,q)=>(p[0]-q[0])**2+(p[1]-q[1])**2+(p[2]-q[2])**2
 for(let k=0;k<n;k++)for(let j=0;j<n;j++)for(let i=0;i<n;i++){const x=[i,j,k].map(v=>v/(n-1));rough.push([x,[...read(forward,...x,a)]])}
 const det=m=>m[0][0]*(m[1][1]*m[2][2]-m[1][2]*m[2][1])-m[0][1]*(m[1][0]*m[2][2]-m[1][2]*m[2][0])+m[0][2]*(m[1][0]*m[2][1]-m[1][1]*m[2][0])
 return (want,start)=>{
  let x=start??rough[0][0],error=apart(read(forward,...x,a),want)
  for(const [place,colour] of rough){const e=apart(colour,want);if(e<error){error=e;x=place}}
  for(let round=0;round<60&&error>1e-11;round++){
   read(forward,...x,a);const miss=want.map((v,c)=>v-a[c]),slope=[[],[],[]]
   for(let c=0;c<3;c++){const step=x[c]>.998?-.002:.002,y=[...x];y[c]+=step;read(forward,...y,b);for(let r=0;r<3;r++)slope[r][c]=(b[r]-a[r])/step}
   const m=[0,1,2].map(r=>[0,1,2].map(c=>slope[0][r]*slope[0][c]+slope[1][r]*slope[1][c]+slope[2][r]*slope[2][c]+(r===c?1e-7:0))),v=[0,1,2].map(r=>slope[0][r]*miss[0]+slope[1][r]*miss[1]+slope[2][r]*miss[2])
   const whole=det(m),move=[0,1,2].map(c=>det(m.map((row,r)=>row.map((x,i)=>i===c?v[r]:x)))/whole);let better=false
   for(let part=1;part>.001&&!better;part/=2){const y=x.map((v,c)=>Math.min(1,Math.max(0,v+part*move[c]))),e=apart(read(forward,...y,b),want);if(e<error){x=y;error=e;better=true}}
   if(!better)break
  }
  return x
 }
}
// Screen → screen. The steps of the table are finer near black and near white, there AgX is almost flat.
const fine=v=>Math.acos(1-2*Math.min(1,Math.max(0,v)))/Math.PI
const again=Object.fromEntries(Object.keys(looks).map(name=>[name,once(()=>{
 const size=41,data=new Float64Array(size**3*3),solve=back(name),at=i=>(1-Math.cos(Math.PI*i/(size-1)))/2
 for(let k=0,o=0;k<size;k++)for(let j=0;j<size;j++){let x;for(let i=0;i<size;i++,o+=3){x=solve([at(i),at(j),at(k)],x);data.set(develop[name](x.map(light)),o)}}
 return {size,data}
})]))
const steps=once(()=>Float64Array.from({length:65536},(_,i)=>fine(i/65535)))
// A frame of Blender, 8 or 16 bits per channel, developed again. Returns sharp, ready for a resize or a file.
// ignoreIcc: Blender adds an sRGB profile, and sharp moves 16-bit frames with a profile to Display P3.
export async function shown(input,name){
 const image=sharp(input,{limitInputPixels:false,ignoreIcc:true}).removeAlpha(),deep=(await image.metadata()).depth==='ushort',depth=deep?'ushort':'uchar'
 const {data,info:{width,height}}=await image.toColourspace(deep?'rgb16':'srgb').raw({depth}).toBuffer({resolveWithObject:true})
 const pixels=deep?new Uint16Array(data.buffer,data.byteOffset,data.length/2):data,to=again[name](),at=steps(),k=deep?1:257,max=deep?65535:255,out=[0,0,0]
 for(let i=0;i<pixels.length;i+=3){read(to,at[pixels[i]*k],at[pixels[i+1]*k],at[pixels[i+2]*k],out);for(let c=0;c<3;c++)pixels[i+c]=out[c]*max+.5}
 const ready=sharp(pixels,{raw:{width,height,channels:3},limitInputPixels:false});return deep?ready.toColourspace('rgb16'):ready
}
if(process.argv[1]&&path.basename(process.argv[1])==='look.mjs'){
 const [what,input,output]=process.argv.slice(2)
 if(what==='tables')for(const name of Object.keys(looks)){
  const {size,data}=table(name),rows=Array.from({length:size**3},(_,i)=>[...data.subarray(i*3,i*3+3)].map(v=>v.toFixed(6)).join(' '))
  fs.writeFileSync(path.join(input,name+'.cube'),[`TITLE "${name}"`,`LUT_3D_SIZE ${size}`,'DOMAIN_MIN 0 0 0','DOMAIN_MAX 1 1 1',...rows].join('\n')+'\n')
 }
 else if(looks[what]&&output)await (await shown(input,what)).toFile(output)
 else throw new Error('node scripts/look.mjs <day|evening> <кадр> <файл> или node scripts/look.mjs tables <папка>')
}
