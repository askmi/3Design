// A shirt, a jacket and a dress from the cloth simulation of the bedroom: assets/models/bedroom/clothes.bin. Layout: scripts/bedroom.mjs.
import * as T from 'three'
import {MeshoptDecoder} from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import {load,unzip} from '../../retry.js'
export async function loadClothes(url){
 const data=await load(url).then(unzip);await MeshoptDecoder.ready
 const size=new DataView(data).getUint32(0,true),list=JSON.parse(new TextDecoder().decode(new Uint8Array(data,4,size))),made={};let at=4+size
 for(const {name,vertices:n,indices:k,min,scale,bytes:[a,b]} of list){
  const packed=new Uint8Array(n*16),index=new Uint8Array(k*4);MeshoptDecoder.decodeVertexBuffer(packed,n,16,new Uint8Array(data,at,a));at+=a;MeshoptDecoder.decodeIndexBuffer(index,k,4,new Uint8Array(data,at,b));at+=b
  // Position and the light that gets into the folds, then the normal.
  const p=new Uint16Array(packed.buffer),q=new Int16Array(packed.buffer),position=new Float32Array(3*n),normal=new Float32Array(3*n),color=new Float32Array(3*n)
  for(let i=0;i<n;i++){const v=.24+.76*(p[8*i+3]/65280)**1.15;for(let c=0;c<3;c++){position[3*i+c]=p[8*i+c]*scale+min[c];normal[3*i+c]=q[8*i+4+c]/32736;color[3*i+c]=v**(1+.12*c)}}
  const geometry=made[name]=new T.BufferGeometry();for(const [key,values] of Object.entries({position,normal,color}))geometry.setAttribute(key,new T.BufferAttribute(values,3))
  geometry.setAttribute('uv',new T.BufferAttribute(new Float32Array(2*n),2));geometry.setIndex(new T.BufferAttribute(new Uint32Array(index.buffer),1))
 }
 return made
}
