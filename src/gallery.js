const $=s=>document.querySelector(s)
let current,position
const num=n=>String(n).padStart(2,'0')
const go=(i,j)=>{location.hash=rooms[i][0]+'/'+rooms[i][3][j][0]}
rooms.forEach(([slug,name])=>{
 const a=document.createElement('a');a.href='#'+slug;a.textContent=name;$('nav').append(a)
})
function show(){
 const [slug,key]=location.hash.slice(1).split('/')
 const i=Math.max(0,rooms.findIndex(r=>r[0]===slug))
 const [room,name,note,views]=rooms[i]
 position=Math.max(0,views.findIndex(v=>v[0]===key))
 if(current!==i){
  current=i
  $('h1').textContent=name;$('#note').textContent=note
  $('#number').textContent='КВАРТИРА   /   '+num(i+1)
  Array.from($('nav').children).forEach((link,j)=>link.classList.toggle('active',i===j))
  $('#choices').replaceChildren()
  views.forEach(([k,title],j)=>{
    const b=document.createElement('button');b.textContent=num(j+1)+'　'+title
    b.onclick=()=>go(i,j);$('#choices').append(b)
  })
 }
 const [id,title]=views[position]
 const [small,medium,full]=images[room+'/'+id]
 $('#hero').srcset=`${small} 960w, ${medium} 1920w, ${full} 4096w`;$('#hero').src=medium;$('#full').href=full;$('#hero').alt=name+' · '+title
 $('#caption').textContent=title;$('#count').textContent=num(position+1)+' / '+num(views.length)
 $('#controls').hidden=views.length===1
 Array.from($('#choices').children).forEach((b,j)=>b.classList.toggle('active',j===position))
 $('#choices .active').scrollIntoView({block:'nearest',inline:'nearest'})
}
function step(n){const len=rooms[current][3].length;go(current,(position+n+len)%len)}
$('#prev').onclick=()=>step(-1);$('#next').onclick=()=>step(1)
onkeydown=e=>{if(e.key==='ArrowRight')step(1);if(e.key==='ArrowLeft')step(-1)}
onhashchange=show;show()
