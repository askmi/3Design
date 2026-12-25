// A phone on a mobile network loses requests: every one gets three tries.
export async function retry(job,times=3){
 for(let n=1;;n++)try{return await job()}catch(error){
  if(n===times)throw error
  await new Promise(done=>setTimeout(done,600*n*n))
 }
}
// The body is read inside the try: a connection also breaks in the middle of a file.
export const load=(url,as='arrayBuffer')=>retry(async()=>{
 const answer=await fetch(url)
 if(!answer.ok)throw new Error(answer.status+' '+url)
 return answer[as]()
})
export const unzip=data=>new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
