// Open galleries over the pool walk. The facade is aligned to the original Annex wall.
export function poolGalleries({T,get,group,box,beam,round,textureBox,quartz,slate,white,cream,light,iron,steel,polished,glass,annex,lampWhite}){
 const wall=get('x_8floor')
 wall.updateWorldMatrix(true,false)
 const geom=wall.geometry.index?wall.geometry.toNonIndexed():wall.geometry
 const pts=geom.attributes.position,tw=wall.matrixWorld
 const read=i=>new T.Vector3().fromBufferAttribute(pts,i).applyMatrix4(tw)
 const front=[],keep=[]
 for(let i=0;i<pts.count;i+=3){
  const tri=[i,i+1,i+2],v=tri.map(read)
  if(v.every(p=>p.z>-156)&&Math.max(...v.map(p=>p.y))>29)front.push(...tri)
  else keep.push(...tri)
 }
 if(front.length!==6)throw new Error('Check Annex facade bounds')
 // Slice the original textured face at the soffit and floor line. Keep its UV coordinates above and below.
 const order=front.map(i=>({i,p:read(i)}))
 const [bl,br]=order.filter(v=>v.p.y<1).sort((a,b)=>a.p.x-b.p.x).filter((v,i,a)=>!i||v.p.x-a[i-1].p.x>2)
 const [tl,tr]=order.filter(v=>v.p.y>29).sort((a,b)=>a.p.x-b.p.x).filter((v,i,a)=>!i||v.p.x-a[i-1].p.x>2)
 const lo=y=>[bl.i,tl.i,y/30.4],hi=y=>[br.i,tr.i,y/30.4]
 const panels=keep.map(i=>[i,i,0])
 for(let [a,b] of [[0,3.82],[11.38,30.4]])panels.push(lo(a),hi(a),hi(b),lo(a),hi(b),lo(b))
 const cut=new T.BufferGeometry()
 for(let [attr,b] of Object.entries(geom.attributes)){
  let vals=[]
  for(let [s,e,t]of panels)for(let k=0;k<b.itemSize;k++)vals.push(b.getComponent(s,k)*(1-t)+b.getComponent(e,k)*t)
  cut.setAttribute(attr,new T.Float32BufferAttribute(vals,b.itemSize))
 }
 wall.geometry=cut
 get('bldg_annex_canopy_struts').removeFromParent()
 const g=group('Annex_pool_balconies',annex)
 g.position.set(bl.p.x,0,bl.p.z)
 g.rotation.y=-Math.atan2(br.p.z-bl.p.z,br.p.x-bl.p.x)
 const width=bl.p.distanceTo(br.p),edge=width+1.055
 const glazing=new T.MeshStandardMaterial({color:'#32545a',metalness:.19,roughness:.25})
 const rail='#203031',interior='#c8c6b8'
 for(let k=1;k<=2;k++){
  const floor=k*3.8
  const d=group('Annex_balcony_'+k,g)
  d.position.y=floor
  // Corridor, inset wall and individual recessed window bays.
  box(d,white,edge*.5,0,-1.108,edge,.301,3.157)
  textureBox(d,quartz,edge*.5,.16,-1.117,edge,.038,3.066,3.76)
  box(d,cream,edge*.5,.058,.382,edge,.309,.192)
  box(d,interior,width/2,1.908,-2.38,width,3.75,.193)
  for(let x of [.087,width-.086])box(d,interior,x,1.869,-1.199,.174,3.694,2.416)
  for(let j=0;j<20;j++){
   let x=(j+.5)*width/20,isDoor=j%5===2
   const cy=isDoor?1.402:1.967,h=isDoor?2.45:1.385,w=isDoor?1.533:2.372
   box(d,light,x,cy,-2.261,w+.155,h+.168,.16)
   box(d,glazing,x,cy,-2.157,w,h,.064)
   box(d,steel,x,cy,-2.114,.058,h,.085)
   box(d,light,x,cy+h*.191,-2.111,w,.057,.095)
   if(isDoor)for(let a of [-1,1])round(d,polished,x+a*.108,1.287,-2.018,.021,.411,8)
   else box(d,white,x,cy-h*.5-.037,-2.082,w+.24,.082,.254)
   if(j%2===1)box(d,lampWhite,x-1.44,3.608,-1.11,1.097,.054,.156)
  }
  // Keep the handrails clear of the windows, with a continuous turn onto the east gallery.
  for(let i=0;i<=40;i++){
   const x=.096+(edge-.194)*i/40
   box(d,rail,x,.772,.289,.063,1.238,.072)
   box(d,steel,x,.201,.289,.121,.08,.123)
  }
  for(let y of [.421,.677,.933,1.184,1.387])box(d,rail,edge*.5,y,.29,edge,.062,y===1.387?.097:.055)
  for(let i=0;i<=10;i++){
   let x=.133+(width-.274)*i/10
   box(d,white,x,1.915,-.078,.236,3.531,.341)
   box(d,light,x,3.524,-.976,.267,.211,2.54)
  }
  box(d,white,width+.436,.013,-9.947,1.23,.34,19.934)
  for(let j=0;j<13;j++)box(d,rail,edge-.095,.772,-1.242-j*1.547,.074,1.238,.064)
  for(let y of [.421,.677,.933,1.184,1.387])box(d,rail,edge-.096,y,-9.856,.066,.062,20.333)
 }
 box(g,white,width*.5,11.334,-1.115,width,.228,3.139)
 // Slim soffit rafters along the original corrugated roof, clear of the upper gallery.
 for(let j=0;j<=7;j++){
  const x=17.268+j*6
  beam(g,light,[x,10.958,.047],[x,11.583,5.338],.091,.091,4)
  beam(g,white,[x,10.132,-.085],[x,11.407,3.927],.077,.077,4)
 }
 // Follow both the pool edge and the skewed facade in plan.
 const sidewalk=group('Poolside_walk')
 const corner=[[-.104,-154.606],[41.583,-155.044],[41.621,-150.873],[5.175,-149.891],[-.052,-150.471]]
 const path=new T.Shape()
 corner.forEach(([x,z],j)=>path[j?'lineTo':'moveTo'](x,-z))
 path.closePath()
 const surface=new T.ShapeGeometry(path)
 const uv=surface.attributes.uv
 for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)/3.96,uv.getY(i)/3.96)
 const deck=new T.Mesh(surface.rotateX(-Math.PI*.5).translate(0,.669,0),quartz)
 deck.name='Poolside_tile';sidewalk.add(deck)
 const theta=Math.atan2(.971,35.99)
 box(sidewalk,cream,23.341,.666,-150.399,35.972,.045,.18,theta)
 box(sidewalk,steel,23.334,.671,-150.594,35.942,.024,.142,theta)
 for(let i=0;i<3;i++)box(sidewalk,iron,23.334,.686,-150.642+i*.048,35.948,.006,.018,theta)
}

