// Site coordinates in metres. Passage and lane equipment follow the two approach photographs.
export function addPaddock({T,grade,group,box,part,bar,beam,round,oval,white,light,steel,iron,stone,glass,polished,lampWhite,tree,foliage,garden,vehicle,canvasTex,uphMark,fill,detailing}) {
 const p=group('Paddock_underpass'),g=group('Paddock_portals')
 const c=-175.6,mid=-187.7,paint='#eae7d9',deep='#383633',rubber='#333437',yellow='#e8ae38'
 const wall='#e7e6e0',soffit='#43403c'
 // North frontage sign is a solid aluminium cabinet. Artwork exists solely on its outward plane.
 const sign=group('Paddock_global_campus')
 box(sign,'#fcfcf8',-48,6,-196.98,15,5.2,2.62)
 const tex=canvasTex('UPH North sign',2048,710,(ctx,w,h)=>{
  fill(ctx,'#fcfcf8',0,0,w,h)
  ctx.drawImage(uphMark,0,159,1280,393,185,43,1678,515)
  ctx.fillStyle='#303153';ctx.font='bold 113px Arial';ctx.textAlign='center'
  ctx.fillText('GLOBAL CAMPUS',1291,657,1116)
 })
 tex.wrapS=tex.wrapT=T.ClampToEdgeWrapping
 const art=new T.MeshStandardMaterial({map:tex,roughness:.62})
 art.name='UPH_Global_front_only'
 part(sign,new T.PlaneGeometry(14.976,5.177),art,-48,6,-198.304,Math.PI)
 // Tie the infill and balcony into the original bay spacing, with no posts inside either lane.
 for(let [a,b] of [[-187,c-3.78],[c+3.78,-169]]){
  box(p,wall,(a+b)*.5,2.25,mid,b-a,4.38,16.81)
 }
 box(p,soffit,c,4.381,mid,7.57,.1,16.8)
 for(let z of [-196.055,-190.68,-184.74,-179.36]){
  box(p,z===-196.055||z===-179.36?wall:'#726f68',c,4.246,z,7.76,.411,.315)
 }
 box(p,'#a29f97',c,4.226,mid,.243,.288,16.63)
 for(let k of [-1,1]){
  for(let z of [-194.38,-190.99,-187.54,-184.15,-180.82]){
   const x=c+1.796*k
   box(p,steel,x,4.285,z,1.32,.091,.27)
   for(let u of [-.058,.058])box(p,lampWhite,x,4.223,z+u,1.197,.043,.036)
  }
  for(let i=0;i<3;i++)beam(p,i===0?light:steel,[c+k*(3.63-i*.113),3.94,-196.17],[c+k*(3.63-i*.113),3.94,-179.26],i===0?.057:.033)
  for(let z of [-195.2,-192.62,-188.9,-185.04,-180.32])box(p,iron,c+3.514*k,3.855,z,.54,.043,.106)
  for(let z of [-195.66,-179.71])box(p,white,c+k*3.765,2.084,z,.158,3.921,.37)
 }
 for(let z of [-195.43,-195.31,-181.41]){
  beam(p,light,[c-3.711,.13,z],[c-3.711,3.95,z],.036)
  box(p,stone,c-3.68,1.33,z,.09,.143,.131)
 }
 for(let k of [-1,1]){
  const x=c+3.745*k,z=k>0?-193.88:-182.89
  box(p,steel,x,1.872,z,.099,1.863,1.694)
  box(p,'#283634',x-k*.058,1.86,z,.011,1.743,1.6)
  for(let d of [-.831,0,.831])box(p,light,x-k*.085,1.847,z+d,.145,1.85,.066)
  for(let y of [.953,2.357,2.78])box(p,white,x-k*.094,y,z,.174,.072,1.705)
 }
 for(let x of [-171.264,-170.699]){
  round(p,'#54585a',x,.538,-196.564,.211,.83,12,.26)
  round(p,iron,x,.957,-196.564,.276,.096)
  oval(p,'#696c72',x,1.0,-196.564,.245,.208,.244)
  box(p,'#1b2223',x,.995,-196.78,.27,.094,.09)
 }

 // Open balcony rail and fascia above the west end.
 box(p,white,-180,4.518,-196.55,16.12,.358,1.21)
 for(let x=-187.92;x<-171.8;x+=1.61)box(p,iron,x,5.229,-197.11,.057,1.083,.087)
 for(let y of [4.832,5.051,5.282,5.505,5.761])box(p,iron,-179.87,y,-197.11,16.173,.047,.059)
 for(let x=-187.3;x<-170;x+=5.56)box(p,light,x,6.81,-196.18,.41,4.21,.479)
 // Two bevelled halves per speed bump block and flush direction paint.
 for(let j=0;j<11;j++){
  let x=c-3.175+j*.635
  for(let k of [-1,1])part(p,new T.BoxGeometry(.633,.058,.235).rotateX(k*.24),j%2?rubber:yellow,x,.163,-193.411+k*.112)
  for(let a of [-1,1])round(p,iron,x+a*.242,.224,-193.411,.019,.008,6)
 }
 function arrow(x,z,yaw,branch=false){
  const geo=new T.Shape()
  let pts=[[-.112,1.5],[.112,1.5],[.112,-.57],[.493,-.57],[0,-1.59],[-.493,-.57],[-.112,-.57]]
  pts.forEach(([u,v],i)=>geo[i?'lineTo':'moveTo'](u,-v))
  geo.closePath()
  part(detailing,new T.ShapeGeometry(geo).rotateX(-Math.PI/2),paint,x,.142,z,yaw)
  if(branch){
   bar(detailing,paint,[x+.298,z],[x-.064,z+.368],.21,.005,.144)
   bar(detailing,paint,[x-.064,z+.368],[x-.064,z+.9],.21,.005,.144)
   const sh=new T.Shape();sh.moveTo(-.46,0);sh.lineTo(.46,0);sh.lineTo(0,-.92);sh.closePath()
   part(detailing,new T.ShapeGeometry(sh).rotateX(-Math.PI*.5),paint,x-.064,.147,z+.89)
  }
 }
 arrow(c+1.87,-196.38,Math.PI);arrow(c-1.87,-196.38,0)
 arrow(-170.22,-198.458,Math.PI/2,true)
 arrow(c+1.87,-175.1,Math.PI);arrow(c-1.87,-175.1,0)
 // Westbound fork, centred on the lift gate in the supplied OSM extract.
 const gx=-203.7,gz=-199.28
 const open=new T.MeshStandardMaterial({color:'#49f791',emissive:'#19ec6e',emissiveIntensity:1.07})
 const stop=new T.MeshStandardMaterial({color:'#ff533a',emissive:'#de1a10',emissiveIntensity:1.23})
 const green=group('Paddock_green',g),red=group('Paddock_red',g)
 red.scale.setScalar(.00001)
 for(let k of [-1,0,1]){
  const z=gz+k*3.87
  box(g,stone,gx,.194,z,3.61,.188,.418)
  for(let u of [-1.38,1.38])box(g,'#22292a',gx+u,1.924,z,.148,3.602,.149)
  box(g,iron,gx,3.627,z,3.042,.197,.18)
  box(g,iron,gx+1.16,.789,z,.484,1.378,.371)
  box(g,'#1b2223',gx+1.431,1.186,z,.07,.316,.256)
  box(green,open,gx+1.475,1.195,z,.025,.055,.139)
 }
 for(let u of [-1.39,1.39])box(g,iron,gx+u,3.627,gz,.202,.223,7.988)
 box(g,steel,gx,3.787,gz,3.11,.105,8.136)
 for(let k of [-1,1]){
  const z=gz+1.935*k,x=gx+1.517
  box(g,'#151e21',x,3.422,z,.178,.86,.894)
  for(let side of [-1,1]){
   box(g,iron,gx+side*1.38,1.643,z+1.836*k,.137,3.003,.104)
   beam(green,open,[x+.114,3.487,z+.307*side],[x+.114,3.193,z],.052)
   beam(red,stop,[x+.113,3.668,z+.24*side],[x+.113,3.179,z-.24*side],.056)
  }
  beam(green,open,[x+.114,3.717,z],[x+.114,3.245,z],.052)
  let pivot=group(k===1?'Paddock_arm_south':'Paddock_arm_north',g)
  pivot.position.set(gx+2.01,1.079,gz+k*3.641);pivot.rotation.x=k*1.464
  box(g,iron,gx+2.01,.662,gz+k*3.641,.375,1.143,.359)
  box(pivot,white,0,0,-k*1.543,.075,.101,3.16)
  for(let j=0;j<6;j++)box(pivot,'#d13d35',0,0,-k*(.23+j*.515),.081,.108,.219)
 }
 function barricade(x,z,a){
  let u=group('Paddock_barricade_'+Math.abs(x),g)
  u.position.set(x,.127,z);u.rotation.y=a
  const orange='#db622c'
  box(u,orange,0,.432,0,.286,.597,1.32)
  box(u,orange,0,.127,0,.471,.194,1.392)
  box(u,orange,0,.741,0,.338,.097,1.376)
  box(u,yellow,.151,.543,0,.026,.196,.79)
  for(let i=-2;i<=2;i++)for(let side of [-1,1])part(u,new T.BoxGeometry(.024,.127,.055).rotateX(-.59*side),iron,.174,.542+side*.048,i*.146)
  for(let j of [-1,1])box(u,orange,0,.052,j*.419,.483,.104,.37)
 }
 barricade(-189.89,-195.395,.084);barricade(-182.5,-203.042,-.3)
 box(g,'#354d42',-190.43,.568,-204.056,28.33,.95,1.202)
 for(let i=0;i<25;i++)foliage(garden,-203.08+i*1.11,1.024,-204.06,.786)
 box(g,'#435949',-195.827,.531,-194.32,8.154,.877,1.162)
 for(let x of [-193.38,-200.34])tree(x,-193.23,x<-195?11.78:16.723)
 for(let [x,z,h] of [[-183,-174,12],[-186,-160,15],[-185,-147,16.4],[-186,-136,15.9],[-184,-121,13.8],[-186,-109,15.2]])tree(x,z,h)
 for(let [x,z,h] of [[-210.1,-191.2,12.2],[-218.7,-185.2,14.6],[-220.9,-196.12,16.37],[-224.42,-198.66,12.96],[-218.6,-201.06,16.75],[-233.34,-208.86,9.82]]){
  tree(x,z,h)
 }
 for(let [x,z] of [[-183,-174],[-186,-160],[-185,-147],[-186,-136],[-184,-121],[-186,-109]]){
  let y=grade(x,z)
  round(p,stone,x,y+.168,z,1.327,.169,16)
  round(p,'#687f46',x,y+.249,z,1.233,.028,16)
  for(let i=0;i<5;i++)foliage(garden,x+.784*Math.sin(i*1.257),.253,z+.784*Math.cos(i*1.257),.512)
 }

 for(let x of [-211,-207.7,-204.4,-201.1,-197.8,-194.5,-191.2])vehicle(x,-172.41,0)
}

