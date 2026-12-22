import fs from 'node:fs'
import {grade,bridgeLift,ease} from './profile.mjs'
export function makeGround({T,root,group,surface,tile,fill,speckle,rnd,quartz,slate,fan,slabs,matCache}){
 // Canvas maps are generated in world metres so seams meet without stretching.
 function blocks(name,color,joint,n,kind){
  return tile(name,(ctx,w,h)=>{
   fill(ctx,joint,0,0,w,h)
   let u=w/n
   function piece(i,j,dx,dy){
    let t=.842+.267*rnd()
    ctx.fillStyle='rgb('+color.map(c=>Math.round(t*c)).join(',')+')'
    const a=i*u+1.4,b=j*u+1.4,c=dx*u-2.8,d=dy*u-2.8
    ctx.fillRect(a,b,c,d)
    ctx.fillStyle='rgba(252,234,206,.26)';ctx.fillRect(a,b,c,1.12);ctx.fillRect(a,b,1.1,d)
    ctx.fillStyle='rgba(52,43,35,.22)';ctx.fillRect(a,b+d-1.42,c,1.42)
   }
   for(let j=-2;j<n+2;j++)for(let i=-2;i<n+2;i++){
    if(kind==='herring'){
     let a=(i-j+12)%4
     if(a===0)piece(i,j,2,1)
     if(a===3)piece(i,j,1,2)
    }else if(kind==='brick'){if((i+j)%2===0)piece(i,j,2,1)}
    else piece(i,j,1,1)
   }
   speckle(ctx,w,h,.24,72000,1.8)
  },768)
 }
 let tar=tile('Tar • fine aggregate',(c,w,h)=>{
  fill(c,'#706f6b',0,0,w,h)
  for(let i=0;i<620;i++){
   c.fillStyle=rnd()>.5?'rgba(55,48,41,.019)':'rgba(217,217,204,.012)'
   c.beginPath();c.arc(rnd()*w,rnd()*h,11+rnd()*64,0,7);c.fill()
  }
  speckle(c,w,h,.33,120000,1.65)
 },768)
 let turf=tile('Mown lawn',(c,w,h)=>{
  fill(c,'#7fa259',0,0,w,h)
  for(let i=0;i<920;i++){
    c.fillStyle=rnd()>.5?'rgba(60,87,39,.026)':'rgba(209,201,99,.024)'
    c.beginPath();c.ellipse(rnd()*w,rnd()*w,3+rnd()*35,4+rnd()*20,rnd()*3,0,7);c.fill()
  }
  for(let i=0;i<67500;i++){
   let x=rnd()*w,y=rnd()*h;c.beginPath();c.moveTo(x,y);c.lineTo(x+3*rnd()-1.5,y-2-rnd()*3)
   c.strokeStyle=rnd()>.5?'rgba(38,72,26,.31)':'rgba(225,226,139,.24)';c.lineWidth=.7+rnd()*1.1;c.stroke()
  }
 },768)
 let mats={
   grass:[turf,5],ground:[matCache.ground,6],tar:[tar,3.6],bridge:[tar,3.6],
   basalt:[slate,1.06],granite:[slabs('Silver granite',[170,168,160],'#767368'),2.54],
   herring:[blocks('Tumbled herringbone',[158,123,103],'#69594f',20,'herring'),2.12],
   pavers:[blocks('Driveway setts',[149,144,134],'#6c6863',14),2.16],
   red:[blocks('B promenade • red brick',[172,99,76],'#735043',18,'brick'),1.94],
   umber:[blocks('Garden edge',[111,88,71],'#635044',16),1.89],fan:[fan,2.13],quartz:[quartz,2.48],
   kerb:[slabs('Concrete kerb',[177,175,165],'#767368',3),2.4],channel:[surface('#636360'),1],
   paint:[surface('#eee9d6'),1],bridgePaint:[surface('#f1ecdc'),1],blue:[surface('#498aba'),1],soil:[surface('#6c6352'),1]
 }
 let group3=group('Site_works'),input=fs.readFileSync('site.bin'),catalog=JSON.parse(fs.readFileSync('site.json'))
 for(let [label,k,start,len,y,h]of catalog){
  const edge=label.endsWith('_edge'),a=new Float32Array(input.buffer,input.byteOffset+start,len)
  const [m,scale]=mats[k],vertices=[],uv=[],idx=[],map=new Map()
  function vertex(i,bottom=false){
   let x=a[i],z=a[i+1]
   const key=x+'_'+z+(bottom?'b':'')
   if(map.has(key))return map.get(key)
   let height=y+grade(x,z)-(bottom?h:0)
   if((label.startsWith('Garden_paths')||label.startsWith('Garden_border'))&&x< -60&&x> -65.6&&z> -50.05&&z< -44.97)height+=(.223-y)*ease(-47.1,-45.18,z)
   if(k.startsWith('bridge'))height+=bridgeLift(x,z)
   if(label.startsWith('Garden_plinth'))height=y-(bottom?.71:0)
   if(label.startsWith('Campus_landscape')||label.startsWith('Sports_bank')){
    const amp=.032*ease(-104,-94,z)*ease(-39,-58,z)*ease(-165,-151,x)*ease(-2,-21,x)
    height+=amp*(1+Math.sin(x*.51+z*.129)*Math.cos(z*.43))
   }
   const j=vertices.length/3;vertices.push(x,height,z);uv.push(x/scale,(z+(bottom?h:0))/scale);map.set(key,j)
   return j
  }
  if(edge)for(let i=0;i<a.length;i+=4){
    let l=vertex(i),r=vertex(i+2),b=vertex(i,true),d=vertex(i+2,true)
    idx.push(l,b,r,r,b,d)
  }else for(let i=0;i<a.length;i+=2)idx.push(vertex(i))
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  if(m.map)g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(idx);g.computeVertexNormals()
  let material=m
  if(edge){material=surface(k==='grass'||k==='soil'?'#73644f':k==='kerb'||k==='granite'?'#98948a':'#68645e')}
  material.side=T.DoubleSide
  const o=new T.Mesh(g,material);o.name=label;group3.add(o)
 }
 return mats
}
