// C. The north return faces Paddock. The two entrance roofs meet at the glazed SW corner.
export function addBuildingC({T,group,box,bar,part,beam,round,oval,white,light,steel,iron,stone,polished,lampWhite,planter,textureBox,quartz,slate,ivory,mortar,raisedLetters,canvasTex,emblem,placard,foliage,garden,grade,vehicle,skyPane,walnut,brickSurface}) {
 const C=group('bldg_c'),tower=group('C_Paddock_return',C),lobby=group('C_arcade',C)
 const alum='#bdc8c6',cool='#dfe4e0',charcoal='#2e3e41',dark='#172627',brass='#ddba5b'
 const brick=brickSurface('C red facing brick',[142,85,67],'#c5a091')
 const masonry=(g,...v)=>mortar(g,...v,brick)
 // Baked reflected sky and ground in a single-storey pane, with varied transom heights.
 function glazing(code,a,b,c,d) {
  let tex=canvasTex('C glazing '+code,256,256,(ctx,w,h)=>{
   let q=ctx.createLinearGradient(0,0,0,256)
   for(let [t,color]of [[0,a],[.4,b],[.75,c],[1,d]])q.addColorStop(t,color)
   ctx.fillStyle=q;ctx.fillRect(0,0,w,h)
   ctx.fillStyle='rgba(255,255,255,.06)';ctx.fillRect(0,0,w*.32,h)
   ctx.fillStyle='rgba(15,41,43,.1)';ctx.fillRect(w*.59,0,w*.41,h)
  })
  const m=new T.MeshStandardMaterial({map:tex,roughness:.23,metalness:.11})
  m.name='C glass '+code;return m
 }
 const aqua=glazing('aqua','#91b8b2','#679f92','#39675f','#234e4e')
 const mirror=glazing('smoke','#7eabae','#46797f','#2c525a','#183a40')
 const azure=glazing('blue','#669497','#3a798a','#316278','#254653')
 const dusk=glazing('lobby','#334950','#263b3e','#192d31','#15202a')
 const courses=[4.71,8.33,11.95,15.57,19.19,22.81,26.01]
 // The long southern gallery covers the Food Junction walk. The NE wing meets Paddock.
 masonry(C,-143.7,13,-141.14,33.32,26,43.66)
 // The C vestibule continues through the glazing return into the brick wing.
 masonry(C,-162.16,13,-136.627,3.73,26,30.125)
 masonry(C,-162.16,14.32,-120.401,3.73,23.36,2.323)
 masonry(C,-163.408,1.32,-120.401,1.234,2.64,2.323)
 masonry(C,-160.794,1.32,-120.401,.998,2.64,2.323)
 masonry(C,-134.89,13,-171,15.7,26,16.2)
 masonry(C,-144.06,15.317,-114.22,34.09,21.39,10.22)
 box(C,white,-144.14,4.68,-114.17,34.36,.41,10.58)
 box(C,white,-145.9,26.04,-135.43,37.11,.21,32.78)
 box(C,white,-143.6,26.04,-134.27,33.68,.21,50.7)
 box(C,white,-143.61,26.04,-161.04,33.57,.21,4.22)
 box(C,light,-134.94,26.02,-171,15.97,.21,16.26)
 box(C,'#e3e1d9',-144.6,28.41,-140.31,29.23,4.65,34.94)
 box(C,'#d8dcd9',-144.6,30.81,-140.31,30,.21,35.7)
 for(let i=0;i<6;i++){
  let x=-157+i*2.83
  box(C,light,x,26.74,-160.42,2.05,1.19,1.737);round(C,steel,x,27.37,-160.42,.58,.079)
 }
 for(let y of courses){
  box(C,white,-143.65,y,-162.99,33.59,.433,.373)
  box(C,white,-164.07,y,-135.44,.356,.404,32.62)
  box(C,white,-144.06,y,-109.04,34.31,.406,.414)
  box(C,white,-161.15,y,-114.29,.388,.394,10.846)
  box(C,white,-126.98,y,-143.94,.28,.406,69.7)
  box(C,white,-142.76,y,-171.03,.29,.406,16.367)
 }
 // Square plan return. The brick sign faces north toward Paddock. The
 // two adjoining glazed elevations run along the drive at different offsets.
 tower.position.set(-162.589,0,-151.658)
 tower.rotation.y=Math.PI
 masonry(tower,0,13,-.736,4.84,26,1.772)
 for(let y of courses)box(tower,white,0,y,.173,4.89,.385,.103)
 const channel=group('C_vertical_UPH',tower)
 channel.position.x=.579
 const silver=new T.MeshStandardMaterial({color:'#d1d1c8',roughness:.245,metalness:.43})
 const face=new T.MeshStandardMaterial({color:'#626564',roughness:.48,metalness:.13})
 for(let [i,s] of [...'UPH'].entries()){
  const y=17.38-i*3.62
  // Heavy channel letters with metal faces and darker returns.
  const sh=new T.Shape()
  if(s==='U'){
   sh.moveTo(-1.1,1.166);sh.lineTo(-1.1,-.287)
   sh.bezierCurveTo(-1.1,-1.554,1.1,-1.554,1.1,-.287)
   sh.lineTo(1.1,1.166);sh.lineTo(.543,1.166);sh.lineTo(.543,-.229)
   sh.bezierCurveTo(.543,-.912,-.543,-.912,-.543,-.229)
   sh.lineTo(-.543,1.166)
  }else if(s==='P'){
   sh.moveTo(-.952,-1.186);sh.lineTo(-.952,1.184);sh.lineTo(.198,1.184)
   sh.bezierCurveTo(1.336,1.184,1.336,-.413,.198,-.413)
   sh.lineTo(-.386,-.413);sh.lineTo(-.386,-1.186)
   let hole=new T.Path();hole.moveTo(-.386,.709);hole.lineTo(.145,.709)
   hole.bezierCurveTo(.622,.709,.622,.056,.145,.056);hole.lineTo(-.386,.056);hole.closePath();sh.holes.push(hole)
  }else{
   const pts=[[-1.089,1.181],[-.526,1.181],[-.526,.299],[.526,.299],[.526,1.181],[1.089,1.181],[1.089,-1.181],[.526,-1.181],[.526,-.213],[-.526,-.213],[-.526,-1.181],[-1.089,-1.181]]
   pts.forEach((v,i)=>sh[i?'lineTo':'moveTo'](...v))
  }
  sh.closePath()
  part(channel,new T.ExtrudeGeometry(sh,{depth:.182,bevelThickness:.009,bevelSize:.012,bevelSegments:2,curveSegments:18}),face,0,y,.201)
  part(channel,new T.ExtrudeGeometry(sh,{depth:.026,bevelThickness:.008,bevelSize:.012,bevelSegments:2,curveSegments:18}),silver,0,y,.398)
 }
 // Ground-level glazing wraps the corner to the lobby. Leave the right pier in brick.
 box(tower,aqua,-.659,2.379,.198,3.485,4.325,.134)
 for(let i=0;i<=4;i++)box(tower,alum,-2.394+i*.866,2.354,.305,.046,4.456,.081)
 for(let y of [2.393,2.99,4.412])box(tower,alum,-.66,y,.309,3.508,.05,.091)
 part(channel,new T.CylinderGeometry(1.292,1.292,.156,48).rotateX(Math.PI/2),charcoal,0,20.942,.283)
 part(channel,new T.PlaneGeometry(2.851,2.851),emblem,0,21.006,.383)
 // Dark lobby, blue spandrels and the projecting north curtain wall with extruded fins.
 for(let i=0;i<3;i++){
  const x=-157.14+5.719*i
  box(C,dusk,x,2.509,-163.211,5.565,4.16,.264)
  box(C,white,x-2.793,2.372,-163.36,.418,4.661,.421)
  for(let y of [2.433,3.066])box(C,alum,x,y,-163.379,5.567,.046,.091)
  for(let j=1;j<5;j++)box(C,alum,x-2.8+1.13*j,2.44,-163.369,.037,4.146,.074)
  for(let y of [6.52,10.14]){
   box(C,azure,x,y,-163.053,5.126,2.079,.154)
   for(let j=0;j<6;j++)box(C,alum,x-2.56+j*1.024,y,-163.17,.044,2.116,.096)
   for(let k of [-1,-.22,.42,1])box(C,alum,x,y+k,-163.159,5.15,.054,.08)
  }
 }
 box(C,white,-151.22,12.065,-163.61,17.305,.516,1.84)
 for(let i=0;i<4;i++)box(C,mirror,-151.25,13.84+i*3.485,-163.565,17.144,3.489,1.56)
 for(let j=0;j<=28;j++)box(C,alum,-159.796+j*.61,19.127,-164.381,.058,13.714,.124)
 // North lobby wing, set back from the sign. Stacked ribbon windows and the
 // projecting vertical fins meet the brick at right angles.
 for(let y of courses)box(C,white,-160.463,y,-157.413,.34,.385,11.508)
 box(C,dusk,-160.491,2.456,-157.408,.26,4.34,11.475)
 for(let y of [2.436,3.06])box(C,alum,-160.65,y,-157.408,.074,.046,11.475)
 for(let j=0;j<12;j++)box(C,alum,-160.65,2.414,-163.035+j*1.025,.081,4.347,.041)
 for(let j=0;j<3;j++){
   const z=-161.283+j*3.813
   box(C,cool,-160.654,2.374,z-1.777,.408,4.509,.296)
   for(let y of [6.52,10.14]){
    box(C,azure,-160.417,y,z,.198,2.13,3.427)
    for(let dy of [-1.023,-.229,.414,1.028])box(C,alum,-160.568,y+dy,z,.096,.047,3.465)
    for(let k=-2;k<=2;k++)box(C,alum,-160.568,y,z+k*.852,.092,2.089,.044)
   }
 }
 box(C,white,-160.842,12.034,-157.963,1.178,.447,12.761)
 for(let j=0;j<4;j++)box(C,mirror,-160.786,13.841+3.479*j,-157.973,1.043,3.47,12.763)
 for(let j=0;j<=21;j++)box(C,alum,-161.343,19.082,-164.297+j*.6,.123,13.726,.059)
 box(C,cool,-160.822,26.048,-157.953,1.169,.192,12.866)
 // Full-height corner glazing along C Drive, with three horizontal reveals at each slab.
 for(let i=0;i<7;i++){
  const y0=i===0?.258:courses[i-1],y1=courses[i]
  for(let j=0;j<7;j++){
   const z=-151.68+(j+.5)*4.76
   box(C,i===0?dusk:j%3===1?mirror:aqua,-164.439,(y0+y1)/2,z,.91,y1-y0-.032,4.759)
   for(let k=0;k<4;k++)box(C,alum,-164.942,(y0+y1)/2,z-2.38+k*1.19,.077,y1-y0,.041)
  }
  for(let k of [-.26,0,.26])box(C,alum,-164.995,y1+k,-135.02,.184,.068,33.32)
  if(i===0){
   box(C,aqua,-163.845,2.45,-118.85,2.08,4.414,1.094)
   box(C,aqua,-162.031,3.675,-118.85,1.574,2.045,1.094)
   for(let x of [-164.88,-163.81,-162.807])box(C,alum,x,2.45,-118.265,.046,4.415,.12)
  }else{
   box(C,aqua,-163.07,(y1+y0)/2,-118.85,3.656,y1-y0-.014,1.094)
   for(let k=0;k<4;k++)box(C,alum,-164.888+k*1.21,(y1+y0)/2,-118.265,.046,y1-y0,.12)
  }
  for(let k of [-.26,0,.26])box(C,alum,-163.043,y1+k,-118.239,3.864,.068,.182)
  if(i===0)continue
  const y=.5*(y0+y1)
  for(let j=0;j<5;j++){
   const x=-156.64+j*6.23
   box(C,aqua,x,y,-109.034,5.169,1.995,.34)
   for(let k=0;k<=5;k++)box(C,light,x-2.586+k*1.0344,y,-108.826,.058,2.057,.125)
   for(let d of [-1,.37,1])box(C,cool,x,y+d,-108.79,5.198,.063,.083)
  }
  box(C,iron,-161.165,y,-113.823,.146,.475,4.415)
  for(let j=0;j<6;j++)box(C,alum,-161.251,y-.21+j*.084,-113.823,.04,.025,4.452)
  for(let j=0;j<4;j++)box(C,light,-161.262,y,-116.03+j*1.47,.084,.47,.05)
  box(C,mirror,-142.823,y,-171.17,.18,2.455,13.85)
  for(let j=0;j<11;j++)box(C,alum,-142.968,y,-178.06+j*1.379,.091,2.489,.052)
  box(C,alum,-142.968,y+.46,-171.17,.098,.061,13.864)
  box(C,aqua,-134.95,y,-179.158,13.917,2.529,.19)
 }
 box(C,white,-161.159,15.243,-118.277,.71,21.433,1.63)
 // Steps and ramp rail on the north return. Paddock and C have separate ground floors.
 for(let i=0;i<3;i++){
  textureBox(lobby,quartz,-153.67,.141+i*.114,-165.838+i*.416,12.911,.393,.425,3.08)
 }
 textureBox(lobby,quartz,-154.91,.356,-163.975,15.532,.43,1.682,3.08)
 for(let x of [-164.78,-161.36,-146.36])planter(lobby,x,-164.58,.228,.574)
 for(let z of [-166.394,-165.193]){
  for(let j=0;j<5;j++)round(lobby,polished,-164.672+1.04*j,.688+.043*j,z,.036,.895)
  for(let y of [.594,1.151])beam(lobby,polished,[-164.672,y,z],[-160.512,y+.178,z],.042)
 }
 const ramp=new T.BoxGeometry(4.343,.291,1.229).rotateZ(.08)
 part(lobby,ramp,stone,-162.541,.252,-165.795)
 // The podium turns into the front of the lobby, keeping the parked lane clear.
 textureBox(lobby,quartz,-162.385,.274,-157.793,3.725,.534,11.798,3.08)
 for(let i=0;i<3;i++)textureBox(lobby,quartz,-165.003+i*.303,.111+i*.102,-157.797,.305,.245,11.825,3.08)
 // Slim palms at the glazed returns and the lobby stairs.
 for(let [x,z,h] of [[-162.27,-162.108,4.493],[-165.514,-152.65,4.405],[-150.1,-165.27,3.65],[-165.526,-137.78,4.88]]){
  planter(lobby,x,z,.228,.537);round(lobby,'#786748',x,h*.5+.45,z,.093,h-.67,9,.066)
  for(let i=0;i<11;i++){
   let a=i*2.399,b=i%4*.19
   let leaf=new T.SphereGeometry(1,7,4).scale(.286,.076,1.083).rotateX(.054+b).rotateY(a)
   part(lobby,leaf,i%2?'#4c753e':'#587f43',x+.864*Math.sin(a),h+.05-b*.799,z+.864*Math.cos(a))
  }
 }
 vehicle(-169.277,-146.88,Math.PI)
 // West walkway rises gently to the level entrance landing.
 textureBox(lobby,quartz,-166.345,-.035,-135.356,3.21,.531,33.195,3.84)
 for(let z=-151.38;z<-123;z+=1.587){
  round(lobby,polished,-167.93,.713,z,.029,1.004)
  for(let y of [.618,1.182])beam(lobby,polished,[-167.93,y,z],[-167.93,y,z+1.584],.034)
 }
 // Recessed ground-level food hall. The west end connects to the original MYC interior.
 textureBox(lobby,slate,-143.63,.219,-114.382,34.741,.099,10.132,3.15)
 textureBox(lobby,ivory,-143.51,.216,-110.182,34.7,.125,2.403,3.15)
 for(let j=0;j<5;j++){
  let x=-159.253+j*7.119
  box(lobby,steel,x,4.061,-114.17,.301,.457,10.347)
  for(let dz of [-117.11,-114.96,-112.822,-110.6])box(lobby,'#646969',x+3.56,4.383,dz,7.12,.161,2.132)
  for(let z of [-116.01,-113.73,-110.656])beam(lobby,charcoal,[x,4.094,z],[x+7.119,4.094,z],.043)
  for(let z of [-109.703,-118.773]){
   masonry(lobby,x,2.325,z,.63,4.258,.703)
   box(lobby,white,x,.447,z,.691,.347,.781)
  }
  for(let z of [-116.38,-111.01])box(lobby,lampWhite,x+2.58,4.262,z,.245,.056,.251)
  for(let z of [-111.63,-110.591]){
   box(lobby,'#e3dac4',x+2.91,1.014,z,3.456,.117,.591)
   for(let u of [-1,1])box(lobby,iron,x+2.91+u*1.37,.625,z,.106,.722,.439)
   box(lobby,walnut,x+2.91,.697,z-.459,3.218,.072,.302)
   for(let u of [-1,1])box(lobby,iron,x+2.91+u*1.282,.474,z-.459,.08,.41,.21)
  }
  for(let u of [-2.593,2.593])round(lobby,iron,x+2.92+u,3.663,-116.192,.034,1.17)
  box(lobby,walnut,x+2.92,.717,-116.72,5.71,.874,1.463)
  box(lobby,iron,x+2.92,1.193,-116.72,5.948,.107,1.501)
  box(lobby,'#45332c',x+2.92,2.796,-116.721,5.819,.837,1.482)
  for(let k=0;k<3;k++)box(lobby,k===2?'#d8a859':white,x+1.03+k*1.865,2.781,-115.966,1.625,.49,.058)
  for(let k=0;k<6;k++){
   let u=x+.622+k*.898
   round(lobby,iron,u,.645,-115.561,.045,.73)
   round(lobby,walnut,u,1.036,-115.561,.207,.084)
  }
 }
 // West-facing local axes. Right along the frontage is +u, out toward the road is +v.
 const porch=group('C_front_steps',C)
 porch.position.set(-161,0,-114.35);porch.rotation.y=-Math.PI/2
 const deck=(x,z,w,d,h)=>textureBox(porch,quartz,x,h-.385,z,w,.77,d,4.11)
 // Wrap each tread around the change of direction without overlapping the adjoining slab.
 for(let j=2;j>=0;j--){
  const split=-3.197+j*.456,vl=8.441+j*.467,vr=6.853+j*.467,y=.226-j*.141
  const left=-8.552,right=6.37,back=2.427
  deck((left+split)*.5,(vl+back)*.5,split-left,vl-back,y)
  deck((right+split)*.5,(vr+back)*.5,right-split,vr-back,y)
  for(let a of [-8.014,-4.461])box(porch,brass,a,y+.004,vl-.034,.794,.012,.049)
 }
 deck(.488,2.17,11.74,.52,.365)
 deck(.488,.832,11.74,2.168,.505)
 for(let [v,h] of [[2.414,.365],[1.899,.505]])box(porch,brass,.52,h+.005,v,11.69,.014,.039)
 // Floor transitions from the top step to the original dining room datum.
 part(porch,new T.BoxGeometry(9.614,.181,3.864).rotateX(-.063),stone,.49,.294,-2.143)
 // Local +u faces the food hall. The cross and the door are on this side
 // of the return, clear of the front awning. The opening is 1.24 by 2.05 m.
 const entry=group('C_entrance',porch)
 const faceX=-2.622, left=.426, right=1.666, lintel=2.555, back=-7.074
 const solid=(a,b,bottom,top)=>box(entry,cool,-3.989,(bottom+top)/2,(a+b)/2,2.734,top-bottom,b-a)
 solid(-.1115,left-.062,.215,4.555)
 solid(right+.062,4.0655,.215,4.555)
 solid(left-.062,right+.062,lintel+.055,4.555)
 box(entry,white,-4.278,4.682,1.734,3.293,.471,3.772)
 textureBox(entry,quartz,-6.223,.437,1.046,3.324,.138,1.377,2.697)
 box(entry,'#495557',back-.085,1.537,1.046,.175,2.094,1.38)
 box(entry,'#27393c',back+.01,1.509,1.046,.028,1.993,1.223)
 box(entry,dusk,back+.034,1.542,1.046,.031,1.824,1.058)
 for(let v of [left-.031,right+.031]){
  box(entry,steel,faceX,1.53,v,.148,2.053,.062)
  box(entry,'#696e6c',-4.861,1.53,v,4.384,2.054,.061)
 }
 box(entry,steel,faceX,lintel+.0275,1.046,.151,.055,1.37)
 box(entry,'#686f70',-4.861,lintel+.0275,1.046,4.384,.055,1.37)
 box(entry,lampWhite,-3.537,lintel-.009,1.046,.315,.017,.121)
 box(entry,lampWhite,-5.872,lintel-.009,1.046,.317,.017,.121)
 for(let v of [.49,1.594])box(entry,polished,back+.063,1.555,v,.06,2.022,.07)
 for(let h of [.563,2.507])box(entry,polished,back+.063,h,1.046,.06,.071,1.163)
 for(let h of [1.212,1.954])box(entry,light,back+.058,h,1.046,.034,.039,1.087)
 beam(entry,polished,[back+.09,1.318,1.423],[back+.09,1.783,1.423],.025)
 const sign=group('C_cross',entry)
 sign.position.set(faceX,0,2.798)
 sign.rotation.y=Math.PI*.5
 for(let [w,h,y] of [[.045,2.472,2.872],[1.154,.047,3.479]]){
  box(sign,'#968767',0,y,.019,w+.053,h+.052,.043)
  box(sign,lampWhite,0,y,.048,w,h,.029)
 }
 const quote=canvasTex('C entrance inscription',1024,256,(c,w,h)=>{
  c.clearRect(0,0,w,h);c.textAlign='center';c.fillStyle='#394543';c.font='bold italic 46px Arial'
  const verse=['I am the door.','If anyone enters by me, he will be saved and','will go in and out and find pasture.','John 10:9']
  verse.forEach((l,j)=>c.fillText(l,512,53+j*55,998))
 })
 part(sign,new T.PlaneGeometry(1.829,.457),new T.MeshStandardMaterial({map:quote,alphaTest:.34,roughness:.82}),0,1.124,.013)
 box(porch,'#264b38',-6.259,1.895,3.819,1.897,3.351,.677)
 for(let j=0;j<9;j++)for(let i=0;i<5;i++)oval(porch,['#446f3a','#39704a','#375d39'][(j+i)%3],-7.049+i*.403,.497+j*.368,4.187,.289,.309,.147,0,0,0)
 for(let [u,v,a,b,h]of [[-8.53,6.93,-8.53,8.39,.226],[6.306,2.21,6.306,7.32,.226],[-8.53,8.39,-8.53,9.359,-.086]]){
  let n=Math.ceil(Math.hypot(a-u,b-v)/1.27)
  for(let k=0;k<=n;k++)round(porch,polished,u+(a-u)*k/n,h+.516,v+(b-v)*k/n,.033,1.045)
  for(let y of [.52,1.032])beam(porch,polished,[u,y+h,v],[a,y+h,b],.038)
 }
 // Glass seams, perimeter beams, through-bolts and overhangs are separate geometry.
 const roof=group('C_two_glass_canopies',porch)
 // Joints close the glass edges without a second transparent underside.
 for(let j=0;j<=7;j++)box(roof,'#466e6c',-3.672+j*1.367,5.444,3.219,.018,.025,6.432)
 for(let j=0;j<=3;j++)box(roof,'#466e6c',1.109,5.444,j*2.147,9.576,.025,.018)
 for(let j=0;j<=7;j++)box(roof,'#466e6c',-5.242,3.746,.18+j*1.31,3.596,.027,.013)
 for(let i=0;i<=2;i++)box(roof,'#466e6c',-7.038+1.796*i,3.746,4.765,.015,.027,9.167)
 const sky=new T.MeshStandardMaterial({color:'#76b6b5',transparent:true,opacity:.4,side:T.DoubleSide,roughness:.17,depthWrite:false})
 sky.name='C laminated glass'
 function pane(u,h,v,w,d){
  part(roof,new T.PlaneGeometry(w-.014,d-.014).rotateX(-Math.PI/2),sky,u,h,v)
 }
 function bolt(u,y,v){
  round(roof,iron,u,y-.049,v,.027,.135,8)
  round(roof,polished,u,y+.028,v,.049,.022,10)
  round(roof,iron,u,y+.042,v,.022,.012,8)
 }
 const high=5.443,low=3.747
 for(let j=0;j<=7;j++){
  let u=-3.672+j*1.367
  box(roof,charcoal,u,high-.162,3.222,.106,.163,6.414)
  box(roof,iron,u,high-.247,3.222,.14,.027,6.426)
  if(j<7)for(let v of [1.073,3.22,5.367])pane(u+.6835,high,v,1.367,2.147)
  for(let v of [.239,2.098,4.291,6.275]){
   box(roof,iron,u,high-.107,v,.351,.036,.077)
   for(let k of [-1,1])bolt(u+k*.112,high,v)
  }
 }
 for(let v of [.55,4.88])box(roof,alum,1.12,high-.465,v,9.89,.427,.303)
 for(let v of [2.112,4.321,6.245])beam(roof,steel,[-3.658,high-.168,v],[5.91,high-.168,v],.071)
 for(let u of [5.784,-3.632]){
  box(roof,alum,u,high-.445,2.715,.24,.375,4.77)
  if(u>0){
   box(roof,alum,u,2.661,4.88,.34,4.87,.343)
   box(roof,light,u,.318,4.88,.522,.186,.509)
  }else{
   box(roof,cool,u,4.809,2.824,.603,.632,4.439)
   box(roof,alum,u,4.418,4.88,.282,1.659,.285)
  }
 }
 beam(roof,iron,[-1.723,4.847,4.88],[-1.723,4.316,4.88],.026)
 part(roof,new T.BoxGeometry(.349,.344,.096).rotateX(.49),iron,-1.723,4.161,4.88)
 for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)oval(roof,lampWhite,-1.723+i*.079,4.123+j*.067,4.941+j*.036,.023,.023,.023)
 for(let j=0;j<12;j++){
  const a=j/12,b=(j+1)/12
  beam(roof,charcoal,[-3+8.84*a,4.819-1.23*a*(1-a),.869],[-3+8.84*b,4.819-1.23*b*(1-b),.869],.013)
 }
 for(let j=0;j<=7;j++){
  const v=.18+j*1.31
  box(roof,steel,-5.242,low-.141,v,3.59,.161,.094)
  if(j<7)for(let u of [-6.14,-4.344])pane(u,low,v+.655,1.796,1.31)
  for(let u of [-6.86,-5.242,-3.632]){
   box(roof,iron,u,low-.081,v,.071,.034,.295)
   for(let k of [-1,1])bolt(u,low,v+.084*k)
  }
 }
 for(let u of [-6.942,-5.242,-3.542]){
  box(roof,steel,u,low-.228,4.747,.13,.194,9.317)
  if(u!==-5.242)for(let v of [4.737,8.201]){
   round(roof,alum,u,1.928,v,.096,3.391,16)
   box(roof,steel,u,.287,v,.351,.113,.357)
  }
 }
 for(let [u,v] of [[-7.791,7.948],[-3.054,5.21],[5.134,4.069]])planter(porch,u,v,.226,.588)
 // Keep the approach clear across the landing. The first counter remains in its bay.
 box(porch,walnut,-1.677,.837,-1.438,2.914,.689,1.114)
 box(porch,iron,-1.677,1.203,-1.438,3.041,.084,1.236)
 box(porch,walnut,-1.677,2.832,-1.438,3.041,.73,1.253)
 for(let i=0;i<3;i++)box(porch,i===2?'#ebbe67':white,-2.66+i*.979,2.818,-.794,.805,.44,.039)
 for(let u of [-2.798,-.528])round(porch,iron,u,3.671,-1.375,.023,1.111)

}

