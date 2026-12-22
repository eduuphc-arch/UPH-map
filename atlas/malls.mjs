// Supermall Karawaci with the U Residence towers, MaxxBox Lippo Village, Ace Padel Club and Rally Point Courts.
// Footprints: malls.json. Layout from satellite tracing and OpenStreetMap; the mall's east side and the towers from the
// campus drone photos; the padel clubs from the photos and court plan on their public booking pages.
// Heights, Maxxbox's facade and the exact spot of Rally Point's hall are estimates.
import fs from 'node:fs'
export const MALLS=JSON.parse(fs.readFileSync('malls.json'))
export function addMalls({T,group,part,box,bar,beam,round,canvasTex,fill,speckle,glassGrad,vehicle,foliage}){
 const named=(name,o)=>{const m=new T.MeshStandardMaterial(o);m.name=name;return m}
 const tex=(name,w,h,fn,o={})=>named(name,{map:canvasTex(name,w,h,fn),roughness:.8,...o})
 const clear=(name,color,opacity)=>named(name,{color,transparent:true,opacity,roughness:.12,metalness:.05,side:T.DoubleSide,depthWrite:false})
 // ---- geometry helpers: walls carry UVs in bays and floors, plan points are [x,z]
 const raw=(g,m,pos,uv)=>{const o=new T.BufferGeometry();o.setAttribute('position',new T.Float32BufferAttribute(pos,3));o.setAttribute('uv',new T.Float32BufferAttribute(uv||new Array(pos.length/3*2).fill(0),2));o.computeVertexNormals();part(g,o,m,0,0,0)}
 const area=p=>p.reduce((s,a,i)=>{const b=p[(i+1)%p.length];return s+a[0]*b[1]-b[0]*a[1]},0)/2
 function walls(g,m,pts,y0,y1,bay=4,floor=y1-y0,skip=()=>false){
  const p=area(pts)>0?pts:[...pts].reverse(),pos=[],uv=[]
  p.forEach((a,i)=>{const b=p[(i+1)%p.length];if(skip(a,b))return
   const L=Math.hypot(b[0]-a[0],b[1]-a[1]),u=Math.max(1,Math.round(L/bay)),v=(y1-y0)/floor
   pos.push(a[0],y0,a[1],a[0],y1,a[1],b[0],y1,b[1],a[0],y0,a[1],b[0],y1,b[1],b[0],y0,b[1]);uv.push(0,0,0,v,u,v,0,0,u,v,u,0)})
  if(pos.length)raw(g,m,pos,uv)
 }
 function lid(g,m,pts,y,s=8){
  const p=area(pts)>0?[...pts].reverse():pts,v=p.map(a=>new T.Vector2(a[0],a[1])),pos=[],uv=[]
  for(const t of T.ShapeUtils.triangulateShape(v,[])){let q=t.map(i=>p[i]);if((q[1][0]-q[0][0])*(q[2][1]-q[0][1])-(q[1][1]-q[0][1])*(q[2][0]-q[0][0])>0)q.reverse();for(const a of q){pos.push(a[0],y,a[1]);uv.push(a[0]/s,a[1]/s)}}
  raw(g,m,pos,uv)
 }
 const prism=(g,w,r,pts,y0,y1,bay,floor,skip)=>{walls(g,w,pts,y0,y1,bay,floor,skip);lid(g,r,pts,y1)}
 const parapet=(g,m,pts,y,h=.9,w=.4)=>pts.forEach((a,i)=>bar(g,m,a,pts[(i+1)%pts.length],w,h,y+h/2))
 // rows of points -> smooth sheet, facing up; `s` is the texture size in metres along each row
 function sheet(g,m,rows,s=6){
  const pos=[],uv=[];let l=0
  for(let i=0;i<rows.length-1;i++){const A=rows[i],B=rows[i+1],dl=Math.hypot(...A[0].map((v,k)=>v-B[0][k]));
   for(let j=0;j<A.length-1;j++){const q=[A[j],A[j+1],B[j+1],B[j]],ny=(q[1][2]-q[0][2])*(q[3][0]-q[0][0])-(q[1][0]-q[0][0])*(q[3][2]-q[0][2]),o=ny>=0?[0,1,2,0,2,3]:[0,2,1,0,3,2],t=[[l,j],[l,j+1],[l+dl,j+1],[l+dl,j]]
    for(const k of o){pos.push(...q[k]);uv.push(t[k][0]/s,t[k][1]/(A.length-1))}}
   l+=dl}
  raw(g,m,pos,uv)
 }
 const smooth=(pts,n)=>{const c=new T.CatmullRomCurve3(pts.map(p=>new T.Vector3(p[0],0,p[1])));return c.getSpacedPoints(n).map(p=>[p.x,p.z])}
 // a local frame: u along east side, v along south side
 const frame=({c,deg})=>{const a=deg*Math.PI/180,C=Math.cos(a),S=Math.sin(a),P=(u,v)=>[c[0]+u*C-v*S,c[1]+u*S+v*C];return{P,r:-a,box:(g,m,u,y,v,w,h,d)=>{const [x,z]=P(u,v);box(g,m,x,y,z,w,h,d,-a)},R:(u0,v0,u1,v1)=>[P(u0,v0),P(u1,v0),P(u1,v1),P(u0,v1)]}}
 const signTex=(name,w,h,fn,o)=>{const m=tex(name,w,h,fn,o);m.map.wrapS=m.map.wrapT=T.ClampToEdgeWrapping;return m}
 const panel=(g,m,x,y,z,w,h,r)=>part(g,new T.PlaneGeometry(w,h),m,x,y,z,r)

 // ---- materials
 const white='#eceae2',pale='#dcdcd6',roofBeige='#cbbf9f',roofPale='#dad3c6',roofGrey='#aeb1ab',deck='#8c8478',steelW='#e9ebe8',dark='#23282a',terra=tex('Mall terracotta tile',256,256,(c,w,h)=>{fill(c,'#b4552f',0,0,w,h);speckle(c,w,h,.07,700);c.strokeStyle='rgba(60,20,8,.5)';c.lineWidth=2;for(let i=0;i<4;i++){c.strokeRect(0,i*h/4,w/2,h/4);c.strokeRect(w/2,i*h/4,w/2,h/4)}})
 const ribbed=(name,a,b)=>tex(name,128,128,(c,w,h)=>{fill(c,a,0,0,w,h);for(let i=0;i<8;i++)fill(c,b,i*w/8,0,3,h);speckle(c,w,h,.05,200)},{roughness:.6,side:T.DoubleSide})
 const standing=ribbed('Mall seam roof','#cfc4a5','#b9ad8d'),metalPale=ribbed('Mall metal roof','#dbd5c9','#c6bfb1'),metalGrey=ribbed('Hall metal roof','#b9bfc0','#9fa6a8')
 const south=tex('Supermall boulevard wall',512,512,(c,w,h)=>{fill(c,'#dfe2df',0,0,w,h);speckle(c,w,h,.03,900);fill(c,'#c9cecb',0,h*.27,w,3);fill(c,'#c9cecb',0,h*.52,w,3);for(let i=0;i<4;i++)fill(c,'#ced2cf',i*w/4,0,2,h*.76);fill(c,'#b9bdb9',0,h*.75,w,h*.035);glassGrad(c,0,h*.785,w,h*.215,'#5f7376','#2d3a3d');for(let i=0;i<4;i++)fill(c,'#dfe2df',i*w/4,h*.785,w*.045,h*.215)})
 const plain=tex('Supermall wall',256,256,(c,w,h)=>{fill(c,'#d8d6cc',0,0,w,h);speckle(c,w,h,.04,500);fill(c,'#b86a49',0,h*.28,w,h*.07);fill(c,'#c4c1b5',0,h*.62,w,3);fill(c,'#c4c1b5',0,0,3,h)})
 const decks=tex('Supermall parking decks',512,128,(c,w,h)=>{fill(c,'#30332f',0,0,w,h);speckle(c,w,h,.12,300);for(let i=0;i<5;i++)fill(c,['#7c8486','#4a5054','#8d8f8c','#5d3a34','#666d70'][i],w*(.06+i*.19),h*.36,w*.11,h*.16)
  fill(c,'#e6e7e2',0,h*.54,w,h*.46);fill(c,'#c8cac4',0,h*.96,w,h*.04);for(let i=0;i<46;i++)fill(c,['#4c6b3a','#5d7c45','#3d5a33'][i%3],(i*.0217+.003*(i%5))*w,h*(.47+.03*(i%4)),w*.02,h*(.08+.035*(i%5)))})
 // one bay (about 7.5 m) by one floor of the U Residence front: white frame, dark glass, thin white glazing bars
 const front=tex('U Residence front',256,128,(c,w,h)=>{glassGrad(c,0,0,w,h,'#46555c','#1f292d');for(let i=1;i<8;i++)fill(c,'#dfe3e3',i*w/8-1.5,h*.12,3,h*.8);fill(c,'#dfe3e3',0,h*.36,w,3);fill(c,'#dfe3e3',w*.25,h*.7,w*.5,3);fill(c,'#f0f1ef',0,0,w*.06,h);fill(c,'#f0f1ef',w*.94,0,w*.06,h);fill(c,'#f0f1ef',0,h*.9,w,h*.1)},{roughness:.42})
 const side=tex('U Residence side',256,128,(c,w,h)=>{fill(c,'#eceeed',0,0,w,h);for(const [x,q] of [[.1,.24],[.44,.12],[.66,.24]]){glassGrad(c,w*x,h*.1,w*q,h*.8,'#46555c','#1f292d');fill(c,'#dfe3e3',w*(x+q/2)-1,h*.1,3,h*.8);fill(c,'#dfe3e3',w*x,h*.42,w*q,3)}fill(c,'#cfd3d2',0,h*.95,w,h*.05)},{roughness:.5})
 const glassDark=tex('Mall shopfront',256,256,(c,w,h)=>{glassGrad(c,0,0,w,h,'#4b5c60','#232d30');fill(c,'#15191a',0,h*.3,w,4);for(let i=0;i<4;i++)fill(c,'#15191a',i*w/4,0,5,h)},{roughness:.3})

 // ---- Supermall Karawaci
 const sm=group('District_buildings_supermall'),M=MALLS,inPod=([x,z])=>x>-468&&z<-37&&(x>-401||z>-91)
 const east=(a,b)=>inPod(a)&&inPod(b)
 prism(sm,plain,deck,M.supermall,-.3,16.5,8,16.8,(a,b)=>east(a,b)||(a[1]>-36&&b[1]>-36))
 prism(sm,decks,deck,M.podium,5.1,21.9,8.4,2.8);walls(sm,glassDark,M.podium,-.3,5.1,5.4)
 parapet(sm,'#e6e7e2',M.podium,21.9,1.1,.35)
 prism(sm,south,metalPale,M.south,-.3,24.5,12,24.8);parapet(sm,pale,M.south,24.5,.8)
 // raised roofs, north-west and north-east wings (rotated 10.4 degrees with the building)
 const wing=frame({c:[-705.5,-210],deg:10.4})
 for(const [u0,v0,u1,v1,y,m] of [[-24,-52,2,-32,19.5,metalGrey],[-26,-30,30,3,21.5,metalGrey],[-33,3,34,26,20.2,standing]])prism(sm,plain,m,wing.R(u0,v0,u1,v1),16.3,y,8,16.8)
 const cone=(x,z,r,h,y,m,n=4,rot=0)=>part(sm,new T.ConeGeometry(r,h,n).rotateY(rot),m,x,y+h/2,z)
 const sky=named('Mall skylight',{color:'#7e9395',roughness:.2,metalness:.15,flatShading:true})
 cone(-664,-243,9,5,16.5,sky,4,.6)
 const ne=frame({c:[-428,-186],deg:10.4})
 ;[[-36,-20,20.4],[-20,-2,19.4],[-2,17,20.4],[17,34,19.4]].forEach(([a,b,y])=>prism(sm,plain,standing,ne.R(-34,a,33,b),16.3,y,8,16.8))
 // the long crescent roof over the main mall street
 const out=smooth([[-684,-181],[-681,-156],[-667,-133],[-645,-111],[-615,-94],[-580,-83],[-545,-82],[-510,-89],[-480,-103],[-455,-123],[-441,-139]],64),inn=smooth([[-673,-189],[-660,-176],[-645,-157],[-629,-139],[-611,-123],[-585,-113],[-550,-108],[-525,-111],[-500,-122],[-475,-135],[-452,-148]],64)
 const prof=[[0,20.6],[.1,23.2],[.28,25.4],[.5,26.4],[.75,26],[1,24.6]]
 sheet(sm,standing,out.map((a,i)=>{const b=inn[i],k=Math.min(1,.45+Math.min(i,64-i)*.14);return prof.map(([t,y])=>[a[0]+(b[0]-a[0])*t,16+(y-16)*k,a[1]+(b[1]-a[1])*t])}),5)
 for(const [ln,y] of [[out,20.6],[inn,24.6]])raw(sm,surfaceOf('#a9a48f'),ln.slice(0,-1).flatMap((a,i)=>{const b=ln[i+1],k=j=>16+(y-16)*Math.min(1,.45+Math.min(j,64-j)*.14);return[a[0],16,a[1],a[0],k(i),a[1],b[0],k(i+1),b[1],a[0],16,a[1],b[0],k(i+1),b[1],b[0],16,b[1]]}))
 for(let i=5;i<60;i+=2){if(i>27&&i<38)continue;const a=inn[i],b=inn[i+1],o=out[i],L=Math.hypot(a[0]-o[0],a[1]-o[1]),x=a[0]+(a[0]-o[0])/L*1.3,z=a[1]+(a[1]-o[1])/L*1.3;box(sm,white,x,17.6,z,1.9,2.2,1.9,-Math.atan2(b[1]-a[1],b[0]-a[0]))}
 // central barrel with its arched window to the boulevard
 const cb=frame({c:[-568,-131],deg:3}),arch=[];for(let i=0;i<=12;i++){const t=i/12;arch.push([-19+38*t,26.5+5.4*Math.sin(Math.PI*t)])}
 walls(sm,plain,cb.R(-19,-25,19,25),16.3,26.5,8,16.8)
 sheet(sm,standing,[-26,26].map(v=>arch.map(([u,y])=>{const p=cb.P(u,v);return[p[0],y,p[1]]})),5)
 for(const s of [-1,1]){const pos=[];for(let i=0;i<12;i++){const q=[[arch[i][0],26.5],arch[i],arch[i+1],[arch[i][0],26.5],arch[i+1],[arch[i+1][0],26.5]];if(s<0)q.reverse();for(const [u,y] of q){const p=cb.P(u,s*25.2);pos.push(p[0],y,p[1])}}
  raw(sm,sky,pos);for(let i=1;i<12;i++){const p=cb.P(arch[i][0],s*25.35);beam(sm,white,[p[0],26.5,p[1]],[p[0],arch[i][1],p[1]],.14,.14,4)}}
 // roofs stepping down to the north entrance, its white glazed strip, arched porch and two round lanterns
 lid(sm,standing,[[-641,-168],[-611,-125],[-592,-117],[-592,-160],[-622,-194]],17.6);lid(sm,standing,[[-546,-111],[-520,-114],[-478,-136],[-492,-176],[-545,-160]],17.9)
 prism(sm,plain,metalPale,[[-618,-190],[-596,-160],[-540,-156],[-496,-177],[-522,-182],[-556,-193],[-592,-196]],16.3,18.6,8,16.8)
 const nIn=smooth([[-592,-191],[-572,-196],[-552,-193],[-532,-186],[-522,-180]],20),nOut=smooth([[-592,-198],[-570,-206],[-549,-203],[-528,-194],[-517,-183]],20)
 sheet(sm,white,nIn.map((a,i)=>[0,.33,.66,1].map(t=>[a[0]+(nOut[i][0]-a[0])*t,9.4-1.7*t*t,a[1]+(nOut[i][1]-a[1])*t])),6)
 for(let i=1;i<20;i+=3)round(sm,white,nOut[i][0],3.8,nOut[i][1]+.6,.28,7.7,10)
 {const N=[[-593,-197.4],[-587.3,-200.4],[-568,-204.1],[-548.4,-201.3],[-533.4,-192.9],[-521.9,-183.6]];for(let i=1;i<N.length;i++)bar(sm,glassDark,N[i-1],N[i],.5,6.8,3.4)}
 for(const [x,z] of [[-625,-194],[-489,-169]]){round(sm,plainOf('#d8d2bf'),x,10,z,7,20.5,8);round(sm,roofBeige,x,21,z,7.5,1.4,8,6.2);round(sm,sky,x,22.4,z,4.6,1.5,8,2.4)}
 // green glass dome on the boulevard block
 const dx=-583,dz=-48;round(sm,white,dx,25.3,dz,10.2,1.6,28)
 part(sm,new T.SphereGeometry(9.6,28,9,0,Math.PI*2,0,Math.PI/2).scale(1,.72,1),named('Supermall dome',{color:'#2f6b66',roughness:.22,metalness:.2}),dx,26,dz)
 for(let i=0;i<14;i++){const a=i*Math.PI/7;let q=null;for(let j=0;j<=6;j++){const t=j/6*Math.PI/2,p=[dx+9.68*Math.cos(t)*Math.cos(a),26+7*Math.sin(t),dz+9.68*Math.cos(t)*Math.sin(a)];if(q)beam(sm,'#9fc0b8',q,p,.07,.07,4);q=p}}
 round(sm,white,dx,33.3,dz,.9,.9,10)
 for(const u of [-1,1])box(sm,'#b9b3a5',dx+u*11,25.2,dz+u*2,3,1.1,1.1)
 // boulevard side: recessed porches at the east end and the small white gatehouse canopy to the west
 const bl=(t,o)=>{const a=M.south[3],b=M.south[2],L=Math.hypot(b[0]-a[0],b[1]-a[1]),d=[(b[0]-a[0])/L,(b[1]-a[1])/L];return[a[0]+d[0]*t*L-d[1]*o,a[1]+d[1]*t*L+d[0]*o]},br=-Math.atan2(M.south[2][1]-M.south[3][1],M.south[2][0]-M.south[3][0])
 {const [x,z]=bl(.8,1.6);box(sm,pale,x,8.6,z,68,1.1,3.4,br);for(const t of [.63,.72,.81,.9,.975]){const [u,v]=bl(t,2.2);box(sm,white,u,4,v,1.7,8.4,1.7,br)}
  const [cx,cz]=bl(.09,6);box(sm,white,cx,5.1,cz,12.5,.55,8,br);cone(cx,cz,3.4,2.2,5.4,sky,4,br+Math.PI/4);for(const s of [-1,1])for(const e of [-1,1])round(sm,white,cx+s*5.2,2.5,cz+e*2.6+s*.9,.3,5,10)}
 // East Lobby: slatted terracotta canopy, white letters and a run of tiled piers under the parking decks
 {const a=M.podium[1],b=M.podium[2],L=Math.hypot(b[0]-a[0],b[1]-a[1]),d=[(b[0]-a[0])/L,(b[1]-a[1])/L],o=[-d[1],d[0]],q=(s,w)=>[a[0]+d[0]*s+o[0]*w,a[1]+d[1]*s+o[1]*w],r=-Math.atan2(d[1],d[0]),face=Math.atan2(o[0],o[1]),mid=88
  for(let s=10;s<L-6;s+=8.4){const [x,z]=q(s,.9);if(Math.abs(s-mid)>9.5)box(sm,terra,x,2.5,z,2,5.1,1.8,r)}
  const [x,z]=q(mid,4.6);box(sm,'#b4552f',x,6.15,z,20,.5,9.6,r);for(let i=0;i<26;i++){const [u,v]=q(mid-9.6+i*.768,4.8);box(sm,'#6d3a22',u,5.55,v,.2,.75,9.2,r)}
  for(const s of [-9.2,9.2]){const [u,v]=q(mid+s,7.6);box(sm,terra,u,2.95,v,1.7,5.9,1.7,r)}
  const name=signTex('Supermal Karawaci letters',1024,96,(c,w,h)=>{fill(c,'#5a2f1c',0,0,w,h);for(let i=0;i<64;i++)fill(c,'#7d452a',i*16,0,6,h);c.fillStyle='#fbfaf4';c.font='bold 74px Arial';c.textAlign='center';c.textBaseline='middle';c.fillText('SUPERMAL KARAWACI',w/2,h*.54,w*.92)},{emissive:'#ffffff',emissiveIntensity:.05})
  const [u,v]=q(mid,9.5);panel(sm,name,u,5.75,v,18.6,1.74,face)
  for(let s=14;s<L-8;s+=16.8){const [c,e]=q(s,5);if(Math.abs(s-mid)>16)box(sm,'#4b4f4d',c,5,e,15.6,.22,6.6,r)}}
 // covered footbridge over the boulevard, with stairs at both ends
 {const a=[-563.6,0],b=[-570.5,36.8],y=5.7;bar(sm,'#c9cac4',a,b,3,.35,y);bar(sm,white,a,b,3.5,.14,y+3);const L=Math.hypot(b[0]-a[0],b[1]-a[1]),d=[(b[0]-a[0])/L,(b[1]-a[1])/L]
  for(const s of [-1,1]){const O=p=>[p[0]-d[1]*s*1.45,p[1]+d[0]*s*1.45];bar(sm,white,O(a),O(b),.08,.9,y+.7);for(let i=0;i<=8;i++){const p=O([a[0]+d[0]*L*i/8,a[1]+d[1]*L*i/8]);beam(sm,white,[p[0],y,p[1]],[p[0],y+3,p[1]],.06,.06,5)}}
  for(const t of [.03,.5,.97])box(sm,'#aeb0aa',a[0]+d[0]*L*t,y/2,a[1]+d[1]*L*t,.7,y,1.4,-Math.atan2(d[1],d[0]))
  for(const [p,q] of [[a,[-581.8,-8]],[b,[-589,33.6]]])for(let i=0;i<20;i++){const t=(i+.5)/20;box(sm,'#bfc0ba',p[0]+(q[0]-p[0])*t,y*(1-t)+.02,p[1]+(q[1]-p[1])*t,1.02,.3,2.1,-Math.atan2(q[1]-p[1],q[0]-p[0]))}}

 // ---- U Residence: four slabs around the mall
 const ur=group('District_buildings_u_residence')
 M.towers.forEach(({p,h,floors},n)=>{
  const f=h/floors,long=(a,b)=>Math.hypot(b[0]-a[0],b[1]-a[1])>30
  walls(ur,front,p,-.3,h,7.6,f,(a,b)=>!long(a,b));walls(ur,side,p,-.3,h,9,f,long);lid(ur,'#c4b8a2',p,h);parapet(ur,white,p,h,1.5,.5)
  const cx=p.reduce((s,a)=>s+a[0],0)/p.length,cz=p.reduce((s,a)=>s+a[1],0)/p.length,a=p[n===2?1:n===3?3:0],b=p[n===2?2:n===3?0:1]
  const r=n===3?-Math.atan2(7,-34)-Math.PI/2*0:-Math.atan2(b[1]-a[1],b[0]-a[0]),L=n===3?34:Math.hypot(b[0]-a[0],b[1]-a[1]),X=n===3?-377:cx,Z=n===3?-194:cz
  const ang=n===3?-Math.atan2(39,-10):r
  box(ur,'#cfd2cf',X,h+2.4,Z,L*.62,4.8,7,ang);box(ur,'#8fb4cf',X,h+5,Z,L*.2,.5,5.4,ang)
  // white open frame around the roof plant
  for(const s of [-1,1])for(let i=-3;i<=3;i++){const u=i*L*.14,v=s*5.6;round(ur,white,X+u*Math.cos(ang)+v*Math.sin(ang),h+3.3,Z-u*Math.sin(ang)+v*Math.cos(ang),.2,6.4,5)}
  for(const s of [-1,1])box(ur,white,X+s*5.6*Math.sin(ang),h+6.6,Z+s*5.6*Math.cos(ang),L*.86,.4,.4,ang)
 })
 // rounded white balconies on both ends of the tower facing the campus
 {const {p,h,floors}=M.towers[2],f=h/floors;for(const q of [p[1],p[2]])for(let i=8;i<floors;i++)part(ur,new T.CylinderGeometry(2.5,2.5,1.15,10,1),white,q[0]-.9,i*f+.55,q[1]+(q===p[1]?1.2:-1.2))}

 // ---- MaxxBox Lippo Village
 const mb=group('District_buildings_maxxbox'),mx=M.maxxbox
 const clad=tex('MaxxBox cladding',256,256,(c,w,h)=>{fill(c,'#cfcbc1',0,0,w,h);speckle(c,w,h,.04,500);for(let i=1;i<5;i++)fill(c,'#b9b4a8',0,i*h/5,w,2);fill(c,'#b9b4a8',0,0,3,h);fill(c,'#8f8a80',0,h*.93,w,h*.07)})
 const shop=tex('MaxxBox shopfronts',256,256,(c,w,h)=>{fill(c,'#d6d2c8',0,0,w,h);speckle(c,w,h,.03,300);fill(c,'#5a5650',0,h*.36,w,h*.09);glassGrad(c,w*.03,h*.46,w*.94,h*.5,'#6b7d80','#2d3a3d');for(let i=1;i<4;i++)fill(c,'#d6d2c8',w*i/4-2,h*.46,4,h*.5)})
 const logo=signTex('MaxxBox sign',512,384,(c,w,h)=>{fill(c,'#b3232b',0,0,w,h*.6);c.fillStyle='#fff';c.textAlign='center';c.textBaseline='middle';c.font='bold 190px Arial';c.fillText('MAXX',w/2,h*.33,w*.86);fill(c,'#26282a',0,h*.6,w,h*.4);c.fillStyle='#fff';c.font='bold 104px Arial';c.fillText('B O X',w*.5,h*.75,w*.8);c.font='30px Arial';c.fillText('LIPPO VILLAGE',w*.5,h*.925)})
 prism(mb,shop,metalPale,mx.strip,-.3,11,7,11.3);prism(mb,clad,deck,mx.link,-.3,8,7,8.3);prism(mb,shop,metalPale,mx.front,-.3,14,7,14.3);prism(mb,clad,metalGrey,mx.hall,-.3,19,9,19.3)
 for(const [p,y] of [[mx.strip,11],[mx.front,14],[mx.hall,19]])parapet(mb,pale,p,y,.8)
 // wavy canopy and round columns along the drop-off
 {const A=smooth([[-577,46],[-566,49.5],[-552,53],[-538,55],[-516,55]],24),B=smooth([[-581,38.6],[-567,41],[-548,43.2],[-531,45],[-513,44.6]],24);sheet(mb,white,A.map((a,i)=>[0,.5,1].map(t=>[a[0]+(B[i][0]-a[0])*t,9.4+.5*Math.sin(t*Math.PI),a[1]+(B[i][1]-a[1])*t])),6)
  sheet(mb,'#e4e1d8',A.map((a,i)=>[0,1].map(t=>[a[0]+(B[i][0]-a[0])*t,9.05,a[1]+(B[i][1]-a[1])*t])),6)
  for(let i=1;i<24;i+=3)round(mb,'#cfc9bb',B[i][0]*.8+A[i][0]*.2,4.6,B[i][1]*.8+A[i][1]*.2,.62,9.3,18)}
 {const a=mx.strip[0],b=mx.strip[1];for(let i=0;i<=11;i++){const t=(i+.3)/11.6;round(mb,'#cfc9bb',a[0]+(b[0]-a[0])*t+.4,3.3,a[1]+(b[1]-a[1])*t-2.4,.5,6.6,16)}bar(mb,white,[a[0]+.4,a[1]-1.6],[b[0]+.4,b[1]-1.6],3.6,.4,6.7)}
 const north=Math.atan2(.17,-.985);panel(mb,logo,-549.05,17.7,48.6,6.6,4.95,north);box(mb,dark,-549.1,17.65,48.86,6.9,5.2,.4,north)
 panel(mb,logo,-626.6,9.4,34.3,3.6,2.7,north)
 // west lobby porch, facing Ace
 {const f=frame({c:[-608.3,113],deg:9.9});f.box(mb,white,-3.4,5.6,0,7,.45,17);for(const v of [-7,0,7])f.box(mb,'#cfc9bb',-6,2.7,v,.6,5.5,.6);f.box(mb,glassDark,.05,2.6,0,.5,5.2,15);const [x,z]=f.P(-.75,0);panel(mb,logo,x,11,z,5,3.75,-Math.PI/2-9.9*Math.PI/180)}
 // steel ribs along the east service lane
 for(let i=0;i<9;i++){const t=(i+.4)/9,a=mx.hall[2],b=mx.hall[3],x=a[0]+(b[0]-a[0])*t,z=a[1]+(b[1]-a[1])*t;beam(mb,'#b9b2a4',[x,7,z],[x+9,7,z+1.6],.2,.2,5);beam(mb,'#b9b2a4',[x+9,0,z+1.6],[x+9,7,z+1.6],.18,.18,5)}
 for(let i=0;i<7;i++)box(mb,'#a5a8a4',-590+i*8.2,20.2,108+i*1.4+(i%2)*14,3.4,2,2.6,-.17)

 // ---- a padel court: 20 x 10 m, glass and mesh cage. `along` is the axis of the long side in the frame.
 const cage=clear('Padel glass','#cfe4e2',.2)
 const mesh=n=>{const m=signTex('Padel mesh '+n,64,64,(c,w,h)=>{c.clearRect(0,0,w,h);c.strokeStyle=n==='white'?'#f2f4f1':'#1b1f21';c.lineWidth=5;c.strokeRect(0,0,w,h)},{transparent:true,alphaTest:.3,side:T.DoubleSide});m.map.wrapS=m.map.wrapT=T.RepeatWrapping;return m}
 function court(g,f,u,v,long,{turf,post,net,mesh}){
  const Q=(l,s)=>long==='v'?f.P(u+s,v+l):f.P(u+l,v+s),B=(m,l,y,s,dl,h,ds)=>{const [x,z]=Q(l,s);box(g,m,x,y,z,long==='v'?ds:dl,h,long==='v'?dl:ds,f.r)}
  const y0=.2;B(turf,0,y0-.02,0,20.1,.06,10.1)
  for(const s of [-1,1])B('#f4f6f1',s*6.95,y0+.015,0,.07,.012,10);B('#f4f6f1',0,y0+.015,0,13.9,.012,.07)
  B(mesh==='x'?net:'#22282a',0,y0+.46,0,.04,.8,10);B('#f7f7f2',0,y0+.9,0,.06,.08,10);for(const s of [-1,1])B(net,0,y0+.5,s*5.05,.16,1,.16)
  const pane=(a,b,h0,h1,m)=>{const p=Q(...a),q=Q(...b),L=Math.hypot(q[0]-p[0],q[1]-p[1])/.35,H=(h1-h0)/.35;raw(g,m,[p[0],h0,p[1],q[0],h1,q[1],p[0],h1,p[1],p[0],h0,p[1],q[0],h0,q[1],q[0],h1,q[1]],[0,0,L,H,0,H,0,0,L,0,L,H])}
  for(const e of [-1,1]){
   pane([e*10,-5],[e*10,5],y0,3.2,cage);pane([e*10,-5],[e*10,5],3.2,4.2,mesh)
   for(const s of [-1,1]){pane([e*10,s*5],[e*8,s*5],y0,3.2,cage);pane([e*8,s*5],[e*6,s*5],y0,2.2,cage);pane([e*10,s*5],[e*8,s*5],3.2,4.2,mesh);pane([e*6,s*5],[e*1.1,s*5],y0,3.2,mesh)
    for(const [l,h] of [[10,4.2],[8,4.2],[6,3.2],[3.5,3.2],[1.1,3.2]])B(post,e*l,h/2,s*5,.09,h,.09)
    B(post,e*9,4.2,s*5,2,.08,.08);B(post,e*4.55,3.2,s*5,6.9,.08,.08)}
   for(const s of [-2.5,0,2.5])B(post,e*10,2.1,s,.08,4.2,.08);B(post,e*10,4.2,0,.08,.08,10);B(post,e*10,3.2,0,.06,.06,10)}
 }

 // ---- Ace Padel Club. Plan from the club's published court layout, turned so its entrance faces the KFC car park.
 {const g=group('District_buildings_ace_padel'),f=frame(M.ace),px=(x,y)=>[(552-x)/21.35,(719-y)/21.35],at=(x,y)=>f.P(...px(x,y)),ring=a=>a.map(q=>at(...q)),grn='#14523f'
  const breeze=tex('Ace breeze block',256,256,(c,w,h)=>{fill(c,'#e6e3d8',0,0,w,h);for(let i=0;i<8;i++)for(let j=0;j<8;j++){fill(c,'#a9ada2',(i+.2)*w/8,(j+.3)*h/8,w*.075,h*.05);fill(c,'#6f776e',(i+.2)*w/8,(j+.3)*h/8,w*.075,h*.014)}})
  const clad=ribbed('Ace white cladding','#eef0ed','#d6dad6'),screen=clear('Ace clerestory','#a9cfd6',.55)
  lid(g,'#9b978d',f.R(-28,-36,27,35),.09,8);lid(g,'#dfddd4',ring([[57,120],[1048,120],[1048,1388],[57,1388]]),.13)
  const hall=[[70,328],[1035,328],[1035,1290],[70,1290]]
  walls(g,breeze,ring(hall),0,3.4,3.2,3.2,(a,b)=>Math.abs(a[1]-b[1])<14&&a[1]<130);walls(g,clad,ring(hall),3.4,6.4,3,3);walls(g,screen,ring(hall),6.4,7.8,3,1.4);
  // shallow gable, ridge running from the entrance to the pickleball end
  const [uE,v0]=px(70,1290),[uW,v1]=px(1035,328),pt=(u,v,y)=>{const p=f.P(u,v);return[p[0],y,p[1]]}
  for(const y of [0,-.18])sheet(g,y?'#e9ebe7':metalPale,[v0-1.2,v1+1.2].map(v=>[pt(uE+1.2,v,7.7+y),pt((uE+uW)/2,v,11.4+y),pt(uW-1.2,v,7.7+y)]),4)
  for(const v of [v0,v1]){const a=pt(uE,v,7.8),b=pt((uE+uW)/2,v,11.3),c=pt(uW,v,7.8);raw(g,clad,[...a,...b,...c,...a,...c,...b],[0,0,7,1,14,0,0,0,14,0,7,1])}
  for(let i=0;i<=6;i++){const v=v0+(v1-v0)*i/6;for(const u of [uE-.3,uW+.3]){const p=f.P(u,v);round(g,steelW,p[0],3.9,p[1],.16,7.8,8)}
   const L=pt(uE,v,7.4),R=pt(uW,v,7.4),C=pt((uE+uW)/2,v,11);beam(g,steelW,L,C,.11,.11,5);beam(g,steelW,C,R,.11,.11,5);beam(g,steelW,L,R,.08,.08,5)}
  const look={turf:'#2f8f3f',post:steelW,net:grn,mesh:mesh('white')}
  for(const [x,y] of [[250,573],[552,612],[855,573],[250,1043],[855,1043]])court(g,f,...px(x,y),'v',look)
  // pickleball terrace behind, under a lower roof
  const pick=[[57,225],[70,225],[305,125],[1048,125],[1048,345],[57,345]];for(const [x,y] of [[457,220],[847,220]]){const [u,v]=px(x,y);f.box(g,'#2f8f3f',u,.17,v,15.2,.06,7.6);f.box(g,'#3f7fa6',u,.2,v,13.4,.02,6.1);for(const s of [-1,1]){f.box(g,'#f4f6f1',u+s*2.13,.215,v,.06,.01,6.1);f.box(g,'#f4f6f1',u+s*6.7,.215,v,.06,.01,6.1);f.box(g,'#f4f6f1',u,.215,v+s*3.05,13.4,.01,.06);f.box(g,'#f4f6f1',u+s*4.4,.215,v,4.6,.01,.06)};f.box(g,'#22282a',u,.62,v,.05,.85,6.5)}
  walls(g,breeze,ring(pick),0,2.6,3.2,3.2);lid(g,metalPale,ring(pick),5.2);lid(g,'#e9ebe7',ring(pick),5.05);for(const p of ring(pick))round(g,steelW,p[0],2.6,p[1],.14,5.2,8)
  // dark green entrance: curved wall, deep canopy, steps
  walls(g,grn,ring([[229,1388],[229,1290],[330,1298],[400,1270],[445,1205],[445,1180],[470,1180],[470,1240],[495,1300],[265,1388]]),0,4.6);lid(g,grn,ring([[229,1392],[229,1285],[660,1285],[660,1392]]),4.6);lid(g,'#0f4031',ring([[229,1392],[229,1285],[660,1285],[660,1392]]),4.0)
  walls(g,grn,ring([[229,1392],[229,1285],[660,1285],[660,1392]]),4.0,4.62);prism(g,grn,grn,ring([[600,1388],[600,1290],[1045,1290],[1045,1388]]),0,4.6)
  const st=(y,h)=>{const [u,v]=px(430,y);f.box(g,'#8d8a83',u,h/2+.09,v,7.6,h,.45)};st(1395,.16);st(1385,.1)
  {const [u,v]=px(545,1296);f.box(g,glassDark,u+3.6,2,v,6.4,3.9,.15)}
  const wordmark=signTex('Ace Padel Club sign',512,384,(c,w,h)=>{fill(c,grn,0,0,w,h);c.save();c.translate(w/2,h/2);c.transform(1,-.12,-.08,1,0,0);c.fillStyle='#eadccd';c.textAlign='center';c.textBaseline='middle';c.font='bold 112px Arial';['ACE','PADEL','CLUB'].forEach((t,i)=>c.fillText(t,[20,0,14][i],(i-1)*104,360));c.restore()})
  {const [u,v]=px(820,1390),[x,z]=f.P(u,v-.12);panel(g,wordmark,x,2.45,z,4.8,3.6,Math.PI-9.9*Math.PI/180);const [a,b]=px(552,1290),[X,Z]=f.P(a,b-.12);panel(g,wordmark,X,6.9,Z,4.6,3.45,Math.PI-9.9*Math.PI/180)}
  // cafe seating by the entrance
  for(const [x,y] of [[515,990],[612,990],[510,1040],[563,1040],[617,1040],[452,1015]]){const [u,v]=px(x,y),p=f.P(u,v);f.box(g,'#b98a56',u,.86,v,1.1,.06,.8);round(g,'#5d4a36',p[0],.5,p[1],.05,.72,6);for(const s of [-1,1])f.box(g,'#3c5b43',u+s*.95,.5,v,.42,.7,.45)}
  {const [u,v]=px(552,908);f.box(g,'#5a7a4b',u,.45,v,9.6,.6,1);for(const s of [-1,1]){const p=f.P(u+s*6,v);round(g,'#e9e6dc',p[0],.55,p[1],.4,.85,12,.5);foliage(g,p[0],1,p[1],.9)}}
  for(let i=0;i<9;i++)if(i!==5){const [x,z]=f.P(-20+i*3.1,-41);vehicle(x,z,f.r)}
 }

 // ---- Rally Point Courts: glazed hall, orange gables, four blue courts in a row
 {const g=group('District_buildings_rally_point'),f=frame(M.rally),W=M.rally.w/2,L=M.rally.l/2,or='#c4552b',steel='#4a5257',bays=7,E=8.6,Rg=12.6
  lid(g,'#a19d93',f.R(-W-5,-L-14,W+5,L+4),.09,8);lid(g,'#d3d0c6',f.R(-W,-L,W,L),.13)
  const glaze=clear('Rally side glazing','#eef4f3',.5),low=clear('Rally lower mesh','#3a4144',.42)
  const orange=tex('Rally orange cladding',256,256,(c,w,h)=>{fill(c,or,0,0,w,h);for(let i=0;i<8;i++)fill(c,'#a8431f',0,i*h/8,w,3);speckle(c,w,h,.05,300)},{side:T.DoubleSide})
  const band=signTex('Rally blue band',512,64,(c,w,h)=>{fill(c,'#1a5fa8',0,0,w,h);c.fillStyle='#fff';c.font='bold 34px Arial';c.textAlign='center';c.textBaseline='middle';c.fillText('RALLY / POINT',w*.5,h*.53)},{side:T.DoubleSide})
  const q=2*L/bays
  for(const s of [-1,1]){const u=s*W;f.box(g,or,u,.45,0,.3,.7,2*L)
   for(let i=0;i<bays;i++){const v=-L+q*(i+.5),pane=(m,y,h,w=.06)=>f.box(g,m,u,y,v,w,h,q-.3);pane(low,2,2.4);pane(glaze,4.25,2);pane(glaze,7.35,2.1)
    if(s>0||i%2===0){const [x,z]=f.P(u+s*.09,v);panel(g,band,x,5.75,z,q-.3,.95,s*Math.PI/2+f.r);const [X,Z]=f.P(u-s*.09,v);panel(g,band,X,5.75,Z,q-.3,.95,-s*Math.PI/2+f.r)}f.box(g,s>0?'#1a5fa8':'#5d6569',u,5.75,v,.1,.95,q-.3)
    for(const d of [-q/6,q/6])f.box(g,steel,u,5.9,v+d,.08,5.2,.07);for(const y of [3.22,5.2,6.28,8.42])f.box(g,steel,u,y,v,.12,.1,q)}}
  for(let i=0;i<=bays;i++){const v=-L+q*i;for(const s of [-1,1])f.box(g,steel,s*W,E/2,v,.32,E,.3);const pt=(u,y)=>{const p=f.P(u,v);return[p[0],y,p[1]]};for(const s of [-1,1])beam(g,steel,pt(s*W,E-.1),pt(0,Rg-.25),.16,.16,5)}
  for(const y of [0,-.14])sheet(g,y?'#8f9799':metalGrey,[-L-1,L+1].map(v=>[[W+1.4,E-.25],[0,Rg],[-W-1.4,E-.25]].map(([u,h])=>{const p=f.P(u,v);return[p[0],h+y,p[1]]})),4)
  const pane=named('Rally gable window',{color:'#dfe9ea',roughness:.2,metalness:.05})
  for(const s of [-1,1]){const v=s*L,p=(u,y)=>{const a=f.P(u,v);return[a[0],y,a[1]]},a=p(-W,.1),b=p(-W,E),c=p(0,Rg-.1),d=p(W,E),e=p(W,.1),uv=(u,y)=>[(u+W)/4,y/4]
   raw(g,orange,[...a,...b,...d,...a,...d,...e,...b,...c,...d],[uv(-W,0),uv(-W,E),uv(W,E),uv(-W,0),uv(W,E),uv(W,0),uv(-W,E),uv(0,Rg),uv(W,E)].flat())
   for(const o of [-9,-3,3,9]){for(const [y,h] of [[1.65,2.5],[5.3,1.7]]){f.box(g,pane,o,y,v,3.6,h,.16);for(const k of [-.9,0,.9])f.box(g,steel,o+k,y,v,.07,h,.2);f.box(g,steel,o,y,v,3.7,.07,.2)}}
   for(const o of [-6,0,6])f.box(g,steel,o,E/2+.6,v,.24,E+1.2,.26)}
  const look={turf:'#1486d4',post:'#1d2224',net:'#1d2224',mesh:mesh('black')};for(let i=0;i<4;i++)court(g,f,0,(i-1.5)*12.6,'u',look)
  const name=signTex('Rally Point Courts sign',1024,256,(c,w,h)=>{fill(c,'#1a5fa8',0,0,w,h);c.fillStyle='#fff';c.textAlign='center';c.textBaseline='middle';c.font='italic bold 138px Arial';c.fillText('RALLY / POINT',w/2,h*.42,w*.9);c.font='44px Arial';c.fillText('C  O  U  R  T  S',w/2,h*.82)})
  {const [x,z]=f.P(0,-L-.2);panel(g,name,x,9.1,z,7.6,1.9,Math.PI+f.r)}
  for(let i=0;i<7;i++)if(i!==3){const [x,z]=f.P(-9.6+i*3.2,-L-8);vehicle(x,z,f.r)}
 }
 function surfaceOf(c){return named('Mall '+c,{color:c,roughness:.8,side:T.DoubleSide})}
 function plainOf(c){return c}
}
