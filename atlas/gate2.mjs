// Gate 2, from walkthrough 101028 (4:40-6:14). Working frame: x east, z south, metres.
// Two separate two-lane portals: entry (forward, by Matahari) and exit (set back, on the southern drive).
// Shared by the plan (paving.py) through the same constants. Distances are estimated from the video.
export const ENTRY={x:-164.6,z:48.2}, EXIT={x:-145.6,z:60}, LANE=2.15
// Ends of the angled corner that carries the UPH direction sign.
export const SIGN_CORNER=[[-166.07,28.9],[-159.6,35.365]]
export function addGate2({T,grade,group,part,box,bar,beam,round,oval,placard,pillar,fence,tree,foliage,planter,garden,vehicle,canvasTex,uphMark,fill,led,lampWhite,brickSurface,mortar,white,light,steel,iron,stone,gray,cream,detailing}){
 const ink='#1f2426',ink2='#2b3134',band='#a9aeb1',yellow='#eab53b',red=new T.MeshStandardMaterial({color:'#e2382c',emissive:'#ff2a1c'})
 red.name='Gate 2 closed lane'
 const at=(name,x,z)=>{const g=group(name);g.position.y=grade(x,z);return g}
 const kerbRun=(g,pts,w=.2,h=.24,y=.22)=>{let k=0;for(let i=1;i<pts.length;i++){
  const [a,b]=[pts[i-1],pts[i]],n=Math.max(1,Math.round(Math.hypot(b[0]-a[0],b[1]-a[1])/.95))
  for(let j=0;j<n;j++)bar(g,k++%2?yellow:ink2,[a[0]+(b[0]-a[0])*j/n,a[1]+(b[1]-a[1])*j/n],[a[0]+(b[0]-a[0])*(j+1)/n,a[1]+(b[1]-a[1])*(j+1)/n],w,h,y)
 }}
 // Lane signals on a face at x, looking along dir (-1 west, 1 east).
 const signal=(g,x,y,z,dir,open)=>{
  box(g,'#0c1011',x,y,z,.1,.86,.86)
  const f=x+dir*.075
  if(open){beam(g,led,[f,y+.3,z],[f,y-.3,z],.05);for(let j of [-1,1])beam(g,led,[f,y-.3,z],[f,y-.04,z+.25*j],.05)}
  else for(let j of [-1,1])beam(g,red,[f,y+.27,z+.27*j],[f,y-.27,z-.27*j],.05)
 }
 // The official UPH artwork in one colour, as on the real signs: navy and gold become white, the red ring stays clear.
 const logo=(()=>{const W=1280,H=410,c=canvasTex('UPH one-colour logo',W,H,(x,w,h)=>{
  x.drawImage(uphMark,0,150,W,H,0,0,W,H);const d=x.getImageData(0,0,W,H),p=d.data
  for(let i=0;i<p.length;i+=4){const n=i/4,X=n%W,Y=n/W|0,a=p[i+3]/255,R=p[i],G=p[i+1],B=p[i+2],r=Math.hypot(X-198,Y-206),cl=(v)=>Math.max(0,Math.min(1,v))
   const red=cl((R-Math.max(G,B)-60)/70),gold=cl((R-B-40)/60)*cl((G-90)/50);let v=X<400?a*(1-red*(1-gold)):a
   if(X<400&&r>150&&r<183&&a<.9)v=Math.max(v,1-a)   // ring lettering is cut out of the artwork
   p[i]=243;p[i+1]=242;p[i+2]=239;p[i+3]=v*255}
  x.putImageData(d,0,0)})
  return c.image})()
 const seal=(c,x,y,s)=>c.drawImage(logo,2,8,392,394,x,y,s,s*394/392),letters=(c,x,y,h)=>c.drawImage(logo,418,12,860,326,x,y,h*860/326,h)
 // ---- the two black portals
 const sign=canvasTex('Gate 2 fascia',2048,150,(c,w,h)=>{
  fill(c,'#1f2426',0,0,w,h);fill(c,'#a9aeb1',560,h*.36,1130,h*.27)
  c.fillStyle='#f3f4f2';c.font='bold '+h*.72+'px Arial';c.textBaseline='middle';c.textAlign='left'
  seal(c,34,h*.08,h*.84);letters(c,34+h*.96,h*.2,h*.6);c.textAlign='right';c.font='bold '+h*.6+'px Arial';c.fillText('Gate 2',w-46,h*.54)
 })
 sign.wrapS=sign.wrapT=T.ClampToEdgeWrapping
 const signMat=new T.MeshStandardMaterial({map:sign,roughness:.6});signMat.name='Gate_2_fascia'
 function portal(name,{x,z},inbound){
  const g=at(name,x,z),W=9.9,D=6.4,y=4.42,ch=.66
  box(g,ink,x,y+ch/2,z,D,ch,W)
  box(g,ink2,x,y-.02,z,D-.3,.05,W-.3)
  for(let s of [-1,1])box(g,band,x,y+.36,z+s*(W/2+.008),D+.01,.2,.02)
  box(g,band,x+(D/2+.008),y+.36,z,.02,.2,W)
  if(inbound)part(g,new T.PlaneGeometry(W,W*150/2048),signMat,x-D/2-.03,y+.34,z,-Math.PI/2)
  else box(g,band,x-D/2-.008,y+.36,z,.02,.2,W)
  // downlights
  for(let dx of [-1.9,1.9])for(let dz of [-3.1,0,3.1])part(g,new T.CylinderGeometry(.13,.13,.03,14),lampWhite,x+dx,y-.055,z+dz)
  for(let dx of [-2.55,2.55])for(let dz of [-4.55,0,4.55]){
   box(g,ink,x+dx,2.24,z+dz,.44,4.42,.44);box(g,band,x+dx,.2,z+dz,.5,.16,.5)
  }
  // Street side of the entry and campus side of the exit are open.
  const open=inbound?-1:1
  for(let s of [-1,1]){signal(g,x-D/2-.1,y+.33,z+s*2.3,-1,open<0);signal(g,x+D/2+.1,y+.33,z+s*2.3,1,open>0)}
  // Lane island, ticket machines and lift arms. Cars keep left in both directions.
  box(g,'#8d8b84',x,.2,z,D+1.4,.3,1.02)
  const e=D/2+.72;kerbRun(g,[[x-e,z-.54],[x+e,z-.54],[x+e,z+.54],[x-e,z+.54],[x-e,z-.54]],.09,.3,.21)
  for(let s of [-1,1]){
   const mx=x-open*0+open*(-1.2),mz=z+s*.12
   box(g,'#15191a',mx+s*.55,1.12,mz,.42,1.6,.5);box(g,'#f0a526',mx+s*.55,.52,mz,.46,.26,.54)
   box(g,'#6f98a0',mx+s*.55-.0,1.55,z+s*.38,.26,.3,.02)
   const bz=z+s*.34,bx=x+open*-1*0+(inbound?1.35:-1.35)
   box(g,'#15191a',bx,.92,bz,.34,1.2,.32);box(g,yellow,bx,1.44,bz,.36,.16,.34)
   const arm=group('Gate2_boom_'+(inbound?'in':'out')+(s<0?'_A':'_B'),g)
   arm.position.set(bx,1.24,bz)
   for(let j=0;j<10;j++)box(arm,j%2?'#e7e8df':'#cc4933',0,0,s*(j+.5)*.36,.07,.1,.36)
  }
  return g
 }
 const entry=portal('Gate_2_entry',ENTRY,true),exit=portal('Gate_2_exit',EXIT,false)
 // ---- signs on the street side of the entry
 const front=at('Gate_2_signs',-170,47)
 const round_=(tx,draw)=>{const t=canvasTex('road_'+tx,256,256,(c,w,h)=>{c.clearRect(0,0,w,h);draw(c,w,h)});const m=new T.MeshStandardMaterial({map:t,alphaTest:.4,side:T.DoubleSide,roughness:.6});m.name='Gate 2 '+tx;return m}
 const disc=(c,col,r=126)=>{c.fillStyle=col;c.beginPath();c.arc(128,128,r,0,7);c.fill()}
 const noTurn=round_('no left turn',c=>{disc(c,'#cf2631');disc(c,'#f6f5f1',98);c.strokeStyle='#15191a';c.lineWidth=26;c.beginPath();c.moveTo(158,190);c.lineTo(158,112);c.lineTo(100,112);c.stroke();c.fillStyle='#15191a';c.beginPath();c.moveTo(62,112);c.lineTo(108,76);c.lineTo(108,148);c.fill();c.strokeStyle='#cf2631';c.lineWidth=20;c.beginPath();c.moveTo(58,58);c.lineTo(198,198);c.stroke()})
 const goRight=round_('public parking arrow',c=>{disc(c,'#f6f5f1');disc(c,'#1d4fa5',119);c.fillStyle='#f6f5f1';c.fillRect(46,106,96,44);c.beginPath();c.moveTo(136,62);c.lineTo(214,128);c.lineTo(136,194);c.fill()})
 const evRound=round_('EV chevrons',c=>{disc(c,'#f6f5f1');disc(c,'#1b9bd0',112);c.strokeStyle='#f6f5f1';c.lineWidth=22;for(let d of [0,54]){c.beginPath();c.moveTo(70+d,72);c.lineTo(122+d,128);c.lineTo(70+d,184);c.stroke()}})
 const ten=round_('10 km/h',c=>{disc(c,'#cf2631');disc(c,'#f6f5f1',96);c.fillStyle='#15191a';c.font='bold 118px Arial';c.textAlign='center';c.textBaseline='middle';c.fillText('10',128,134)})
 const W=-Math.PI/2
 // They face the approaching traffic, west-south-west.
 const r=W+.42
 for(let [m,x,z] of [[noTurn,-172.35,40.3],[goRight,-171.85,41.5]])part(front,new T.PlaneGeometry(1.06,1.06),m,x-.09,2.55,z,r)
 round(front,gray,-172.05,1.5,40.9,.045,2.9);bar(front,gray,[-172.35,40.2],[-171.8,41.6],.05,.05,2.2)
 placard(front,'KECUALI PENGHUNI',-172.45,1.78,40.32,1.06,.32,r,'#f6f5f1','#15191a');placard(front,'PARKIR UMUM',-171.94,1.78,41.52,.96,.32,r,'#f6f5f1','#15191a')
 const evTex=canvasTex('EV charging station',420,820,(c,w,h)=>{fill(c,'#f4f8fa',0,0,w,h);fill(c,'#1b9bd0',18,190,w-36,h-208);c.textAlign='center';c.fillStyle='#1b7fb0';c.font='bold 74px Arial';c.fillText('SPKLU',w/2,92);c.font='bold 48px Arial';c.fillText('PLN',w/2,156);c.fillStyle='#fff';c.font='bold 58px Arial';['ELECTRIC','VEHICLE','CHARGING','STATION'].forEach((t,i)=>c.fillText(t,w/2,268+i*66,w-60));c.fillRect(170,540,84,190);c.fillRect(150,730,124,20)})
 evTex.wrapS=evTex.wrapT=T.ClampToEdgeWrapping
 const evMat=new T.MeshStandardMaterial({map:evTex,side:T.DoubleSide,roughness:.6});evMat.name='EV charging sign'
 const ev=[-169.6,44.15]
 round(front,light,ev[0],1.75,ev[1],.055,3.4);box(front,stone,ev[0],.2,ev[1],.7,.16,.7)
 part(front,new T.PlaneGeometry(1.06,2.07),evMat,ev[0]-.08,3.35,ev[1],r);part(front,new T.PlaneGeometry(.92,.92),evRound,ev[0]-.08,1.82,ev[1],r)
 // ---- low cream wall with the black fence round B's corner
 const wall=at('Gate_2_corner_wall',-168,42),arc=[]
 for(let i=0;i<=12;i++){const a=Math.PI-i*Math.PI/24;arc.push([-166.4+5*Math.cos(a),38.6+5*Math.sin(a)])}
 const run=[...arc,[-162,43.6],[-157.2,43.6],[-152,43.6]]
 for(let i=1;i<run.length;i++){
  const [a,b]=[run[i-1],run[i]]
  bar(wall,'#eee4c8',a,b,.34,.92,.5);bar(wall,'#f7f0dc',a,b,.46,.1,.98)
  // fence stands on the wall
  const n=Math.max(1,Math.round(Math.hypot(b[0]-a[0],b[1]-a[1])/.17))
  for(let y of [1.12,1.3,2.42,2.62])bar(wall,iron,a,b,.045,.045,y)
  for(let j=0;j<n;j++){const x=a[0]+(b[0]-a[0])*j/n,z=a[1]+(b[1]-a[1])*j/n;box(wall,iron,x,1.88,z,.03,1.72,.03);round(wall,iron,x,2.82,z,.05,.17,4,.005)}
 }
 kerbRun(wall,[[-171.75,38.3],...arc.map(([x,z])=>[-166.4+(x+166.4)*1.07,38.6+(z-38.6)*1.07]),[-162,43.93],[-152,43.93]],.18,.24,.2)
 for(let [x,z] of [[-171.4,38.4],[-159.6,43.6],[-151.7,43.6]])pillar(wall,x,z,2.75,.74)
 pillar(wall,-171.4,34.1,2.75,.74)
 // B's lane side: wall and fence continue north from the pedestrian opening
 for(let z of [34.1,29,23.9,18.8,13.7])if(z<34)pillar(wall,-171.4,z,2.75,.6)
 for(let z of [34.1,29,23.9,18.8]){bar(wall,'#eee4c8',[-171.4,z],[-171.4,z-5.1],.34,.7,.42);fence(wall,-171.4,z,-171.4,z-5.1,2.45)}
 planter(wall,-167.6,41.4,.2,.42);planter(wall,-163.6,42.6,.2,.42)
 // The UPH panel (video 5:50-5:54): set into the cream wall across the corner, on a brick base, facing people who walk in.
 // A = end of the lane-side hedge, B = start of the street-side hedge (model.mjs keeps the same points).
 const panelTex=canvasTex('UPH campus directions',1600,760,(c,w,h)=>{
  fill(c,'#302f3e',0,0,w,h);seal(c,96,72,350);letters(c,494,150,214)
  c.fillStyle='#f1f0ee';c.textAlign='left';c.textBaseline='alphabetic';c.font='64px Arial';['Universitas','Pelita','Harapan'].forEach((t,i)=>c.fillText(t,1094,194+i*82))
  c.fillRect(100,552,1400,4);c.font='54px Arial';c.fillText('←  Main Campus',100,654);c.textAlign='right';c.fillText('Parking  →',1500,642)
 })
 panelTex.wrapS=panelTex.wrapT=T.ClampToEdgeWrapping
 const panelMat=new T.MeshStandardMaterial({map:panelTex,roughness:.6});panelMat.name='UPH_directions'
 {const [A,B]=SIGN_CORNER,L=Math.hypot(B[0]-A[0],B[1]-A[1]),d=[(B[0]-A[0])/L,(B[1]-A[1])/L],n=[-d[1],d[0]],m=[(A[0]+B[0])/2,(A[1]+B[1])/2],pa=Math.atan2(n[0],n[1]),r=-Math.atan2(d[1],d[0]),P=(s,o)=>[m[0]+d[0]*s+n[0]*o,m[1]+d[1]*s+n[1]*o]
  for(const s of [-1,1]){const a=P(s*2.2,0),b=P(s*L/2,0);bar(wall,'#eee4c8',a,b,.34,.95,.5);bar(wall,'#f6eed6',a,b,.42,.07,.99)
   const p=P(s*2.45,-.75),q=P(s*(L/2+.1),-.75);bar(garden,'#57773a',p,q,.95,1.2,.75)}
  // brick courses wrap the base, so its texture runs along the wall
  const base=new T.BoxGeometry(4.4,.98,.46),uv=base.attributes.uv,at=base.attributes.position,no=base.attributes.normal
  for(let i=0;i<uv.count;i++)uv.setXY(i,(Math.abs(no.getX(i))>.5?at.getZ(i):at.getX(i))/1.88,(Math.abs(no.getY(i))>.5?at.getZ(i):at.getY(i))/1.53)
  part(wall,base,brickSurface('Campus sign brick',[140,62,44],'#d2b9a2'),...[P(0,.02)].map(([x,z])=>[x,.51,z])[0],r)
  const [x,z]=P(0,.02),[u,v]=P(0,.152);part(wall,new T.BoxGeometry(3.86,1.84,.26),'#302f3e',x,1.92,z,r);part(wall,new T.PlaneGeometry(3.86,1.834),panelMat,u,1.92,v,pa)}
 // ---- curved shelter over the Matahari lane
 const lane=at('Matahari_lane_shelter',-176,28),tan=new T.MeshStandardMaterial({color:'#b3a288',roughness:.5,transparent:true,opacity:.86,side:T.DoubleSide});tan.name='Tan polycarbonate'
 const x0=-181.1,x1=-171.95,zs=[22.6,26.4,30.2,33.6],py=u=>3.75+1.2*Math.sin(Math.PI*u)
 for(let z of zs){
  for(let j=0;j<14;j++)beam(lane,white,[x0+(x1-x0)*j/14,py(j/14),z],[x0+(x1-x0)*(j+1)/14,py((j+1)/14),z],.07)
  for(let [x,s] of [[x0+.35,1],[x1-.35,-1]]){round(lane,white,x,1.95,z,.085,3.9);beam(lane,white,[x,2.2,z],[x+s*1.5,py(.2),z],.06)}
 }
 for(let j=0;j<14;j++){const a=j/14,b=(j+1)/14,X=x1-x0,dy=py(b)-py(a),dx=X/14;part(lane,new T.BoxGeometry(Math.hypot(dx,dy)+.01,.05,12.4).rotateZ(Math.atan2(dy,dx)),tan,x0+X*(a+b)/2,(py(a)+py(b))/2+.1,28.1)}
 for(let j of [0,3,7,11,14])beam(lane,white,[x0+(x1-x0)*j/14,py(j/14)+.03,21.9],[x0+(x1-x0)*j/14,py(j/14)+.03,34.3],.045)
 box(lane,'#0c1011',-176.5,4.62,34.42,.7,.7,.1)
 beam(lane,led,[-176.5,4.86,34.5],[-176.5,4.4,34.5],.045);for(let j of [-1,1])beam(lane,led,[-176.5,4.4,34.5],[-176.5+.2*j,4.6,34.5],.045)
 for(let x of [-180.95,-172.1]){box(lane,'#15191a',x,.8,35.2,.45,1.35,.45);box(lane,'#f0a526',x,.24,35.2,.5,.26,.5)}
 // Menara Matahari's black name post, left of the lane
 const nx=-183.6,nz=38.6
 box(lane,'#15181a',nx,1.35,nz,1.15,2.5,.22);box(lane,'#15181a',nx+.5,1.15,nz-.12,.7,2.1,.2)
 placard(lane,'MENARA MATAHARI',nx,1.35,nz+.13,.96,.13,0,'#15181a','#eceae4')
 for(let [x,z] of [[-183.7,31.5],[-184.2,34],[-185.3,30.2],[-183.6,28.4],[-185.6,33.4]])foliage(garden,x,.15,z,1.15)
 // ---- Matahari's street arcade: battered grey stone piers, louvres and a dark plinth
 const pod=at('Matahari_arcade',-198,34),tile=new T.MeshStandardMaterial({map:canvasTex('Matahari stone',256,256,(c,w,h)=>{fill(c,'#b9bbbd',0,0,w,h);c.strokeStyle='#8a8d90';c.lineWidth=5;c.strokeRect(0,0,w,h)}),roughness:.7})
 tile.name='Matahari grey stone'
 const pier=(x,z,ox,oz)=>{ // leans outward at the head by (ox,oz)
  const geo=new T.BoxGeometry(1.35,9.7,1.35,1,1,1),p=geo.attributes.position,uv=geo.attributes.uv
  for(let i=0;i<p.count;i++){const top=p.getY(i)>0;p.setX(i,p.getX(i)+(top?-ox*.0:ox*.55));p.setZ(i,p.getZ(i)+(top?0:oz*.55))}
  for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*1.2,uv.getY(i)*8.6)
  geo.computeVertexNormals();part(pod,geo,tile,x,5.95,z)
  box(pod,'#26292b',x+ox*.55,.62,z+oz*.55,1.5,1.05,1.5)
  part(pod,new T.CylinderGeometry(.52,.52,1.7,14).rotateX(ox?0:Math.PI/2).rotateZ(ox?Math.PI/2:0),'#8d9194',x,11,z)
 }
 const px=[-208.2,-203.9,-199.6,-195.3,-191,-187.4],pz0=40.2
 for(let x of px)pier(x,pz0,0,1)
 for(let z of [36,31.8])pier(-187.4,z,1,0)
 box(pod,'#c6c8c9',-198.2,7.3,31.6,20.6,6.4,15.4);box(pod,'#aeb1b3',-198.2,10.7,31.6,21.2,.5,16)
 box(pod,'#313638',-198.2,2.1,30.4,20.2,4,12.6)
 for(let i=1;i<px.length;i++){const c=(px[i]+px[i-1])/2,w=px[i]-px[i-1]-1.3
  for(let k=0;k<7;k++)box(pod,'#5d6366',c,7.1+k*.46,pz0-.4,w,.1,.5)
  box(pod,'#3f4548',c,8.4,pz0-.8,w,3.3,.1);part(pod,new T.BoxGeometry(w,.1,2.1).rotateX(.5),'#9ea2a4',c,5.5,pz0+.35)
 }
 for(let [z,w] of [[38.1,2.8],[33.9,2.8]]){for(let k=0;k<7;k++)box(pod,'#5d6366',-187.75,7.1+k*.46,z,.5,.1,w);part(pod,new T.BoxGeometry(2.1,.1,w).rotateZ(-.5),'#9ea2a4',-187.1,5.5,z)}
 for(let x of [-201.7,-193.2])part(pod,new T.PlaneGeometry(2.4,1.5),'#e5a62c',x,8.3,pz0+.75)
 // ---- teardrop island, lamp and the little kerbed triangle in front of the portals
 const isl=at('Gate_2_forecourt',-185,55)
 box(isl,'#b06a55',-198.4,.24,53.9,6.6,.26,1.7);kerbRun(isl,[[-201.7,53],[-195.1,53],[-195.1,54.8],[-201.7,54.8],[-201.7,53]],.16,.3,.24)
 round(isl,light,-198.6,4.6,53.9,.09,8.8);for(let s of [-1,1]){beam(isl,light,[-198.6,8.8,53.9],[-198.6+s*1.7,9.5,53.9],.05);box(isl,light,-198.6+s*2.1,9.5,53.9,1,.12,.34)}
 const tri=[[-163.2,62.6],[-157.4,59.6],[-157.4,64]].map(([x,z])=>[x-7.4,z])
 {const s=new T.Shape();tri.forEach(([x,z],i)=>i?s.lineTo(x,-z):s.moveTo(x,-z));s.closePath();part(isl,new T.ExtrudeGeometry(s,{depth:.2,bevelEnabled:false}).rotateX(-Math.PI/2),'#85837d',0,.13,0)}
 kerbRun(isl,[...tri,tri[0]],.18,.3,.24)
 round(isl,light,-166.5,1.6,62.2,.045,3);part(isl,new T.PlaneGeometry(.95,.95),ten,-166.57,2.9,62.2,W)
 // ---- car-park wall, its two-arch gate and the blue container office
 const south=at('Car_park_gate',-155,72),az=78.2,ax=-152.9,half=2.8
 const wx=[-191,-185.6,-180.2,-174.8,-169.4,-164,-159.4]
 for(let i=0;i<wx.length;i++){pillar(south,wx[i],66.9,2.6,.66);if(i){bar(south,'#cfc7b2',[wx[i-1],66.9],[wx[i],66.9],.36,.82,.47);fence(south,wx[i-1],66.9,wx[i],66.9,2.35)}}
 bar(south,'#cfc7b2',[-159.4,66.9],[-159.4,az],.36,.6,.36);fence(south,-159.4,66.9,-159.4,az,2.1)
 for(let s of [-1,1]){const c=ax+s*half
  for(let a of [c-half+.1,c+half-.1])round(south,light,a,2.05,az,.085,3.9)
  for(let [o,rr] of [[0,.065],[.34,.05]])for(let j=0;j<16;j++){const q=u=>[c-half+2*half*u,3.75+o+.85*Math.sin(Math.PI*u),az];beam(south,'#b9744f',q(j/16),q((j+1)/16),rr)}
  for(let j=1;j<16;j++){const u=j/16,x=c-half+2*half*u,y=3.75+.85*Math.sin(Math.PI*u);beam(south,'#b9744f',[x,y,az],[x,y+.34,az],.028)}
  // Drivers keep left: heading south, the way in is the eastern arch.
  for(let k of [-1,1]){const x=c+k*1.35,y=4.62;box(south,'#0c1011',x,y,az-.1,.74,.74,.09)
   if(s>0){beam(south,led,[x,y+.26,az-.18],[x,y-.26,az-.18],.045);for(let j of [-1,1])beam(south,led,[x,y-.26,az-.18],[x+.22*j,y-.03,az-.18],.045)}
   else for(let j of [-1,1])beam(south,red,[x+.23*j,y+.23,az-.18],[x-.23*j,y-.23,az-.18],.045)}
 }
 box(south,'#8d8b84',ax,.22,az+.4,1.1,.26,4);box(south,'#e9e6db',ax,1.1,az+1.1,.5,1.6,.6);box(south,'#f0a526',ax,.55,az+1.1,.54,.26,.64)
 // pedestrian gate and container, between the apron and the exit portal
 for(let x of [-146.4,-143.9])pillar(south,x,66.2,2.6,.66)
 const blue=new T.MeshStandardMaterial({color:'#2d6b98',roughness:.7});blue.name='Container blue'
 box(south,blue,-139.2,1.5,67,6.1,2.55,2.44);for(let j=0;j<30;j++)box(south,'#275d85',-142.15+j*.203,1.5,65.76,.07,2.4,.05)
 box(south,'#1b2225',-138.6,1.85,65.74,3.3,1,.06);box(south,'#8b8f90',-139.2,2.98,66.6,6.7,.1,3.5)
 // guard booth on the paved strip between the two portals
 const b=at('Gate_2_guard_booth',-154,53.6),bx=-157.2,bz=54
 mortar(b,bx,.95,bz,2.1,1.55,1.9);box(b,cream,bx,.42,bz,2.2,.5,2);box(b,'#7ea7a4',bx,2.12,bz,1.98,.85,1.78)
 for(let s of [-1,1])for(let q of [-1,1])box(b,cream,bx+s*.98,2.12,bz+q*.88,.16,.9,.16)
 for(let [w,y,h] of [[2.35,2.66,.24],[2.75,2.88,.2],[2.3,3.05,.16]])box(b,cream,bx,y,bz,w,h,w-.2)
 // ---- parking along B's south wing, palms against the facade
 for(let i=0;i<11;i++){const x=-136.4+i*2.62;box(detailing,'#e9e4d2',x,.146,38.4,.09,.02,4.7);if(i<10&&![3,8].includes(i))vehicle(x+1.31,38.3,Math.PI)}
 for(let x of [-133,-127,-121,-115,-110]){
  round(garden,'#8b8172',x,4.1,34.4,.17,8.2,9,.12);round(garden,'#7f9a55',x,8.6,34.4,.16,1.1,8)
  for(let k=0;k<9;k++){const a=k*.698+x;for(let q=0;q<3;q++){const r0=q*.82,h=t=>9.1+.75*t-.42*t*t;const A=[x+Math.sin(a)*r0,h(r0),34.4+Math.cos(a)*r0],E=[x+Math.sin(a)*(r0+.82),h(r0+.82),34.4+Math.cos(a)*(r0+.82)]
   const len=Math.hypot(.82,E[1]-A[1]);part(garden,new T.BoxGeometry(.5-q*.13,.05,len+.05).rotateX(-Math.atan2(E[1]-A[1],.82)),['#4f7a37','#5d8a41'][k%2],(A[0]+E[0])/2,(A[1]+E[1])/2,(A[2]+E[2])/2,a)}}
 }
 for(let i=0;i<9;i++)if(i!==4)vehicle(-128+i*2.75,67.6,i%2?0:Math.PI)
}
