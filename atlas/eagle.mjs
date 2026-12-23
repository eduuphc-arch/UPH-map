// The eagle monument. Positions were measured: three photographs were solved for their camera positions against the
// brick pillar (0.92 m wide, courses of 7 cm) and the landmarks of the bird were triangulated from them, mostly to
// within 5 cm. The far side comes from walkthrough 100401 (3:38-3:46).
// Bird frame: f forward (west, over the plaque), u up from the pillar top, r to the bird's right (north). Metres.
const H=2.52,HALF=.46,POST=.206
// Posts: east, south, height. 1-17 are from the photographs, the rest (far side) from the video.
const POSTS=[[.46,-.45,1.17],[.13,-.68,1.08],[.10,-.74,.61],[-.20,-.68,.62],[-.27,-.572,.83],[-.485,-.49,1.06],[-.59,-.36,.86],[-.76,-.25,.52],[-.575,-.03,1.03],[-.74,.18,.70],[-.572,.31,.90],[-.47,.47,1.10],[-.36,.60,.82],[-.51,.78,.61],[.19,.575,1.40],[.05,.70,.78],[-.15,.82,.70],
 [.56,.47,.86],[.74,.36,.59],[.575,.10,.69],[.735,-.10,.44],[.58,-.27,.84],[.34,-.70,.64],[.37,.72,.72],[-.03,.572,.95],[-.03,-.572,.93],[.40,-.575,.9]]
export function eagleParts(T,canvasTex){
 let s0=77123;const rnd=()=>(s0=s0*16807%2147483647)/2147483647
 const V=(x,y,z)=>new T.Vector3(x,y,z),P=(f,u,r)=>V(-f,H+u,-r),clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)),mix=(a,b,t)=>a+(b-a)*t
 const smooth=(a,b,x)=>{x=clamp((x-a)/(b-a));return x*x*(3-2*x)}
 // Smooth value noise for casting marks, bark and rock.
 const hash=(x,y,z)=>{const s=Math.sin(x*127.1+y*311.7+z*74.7)*43758.5453;return s-Math.floor(s)}
 const noise=(x,y,z)=>{const i=Math.floor(x),j=Math.floor(y),k=Math.floor(z),f=x-i,g=y-j,h=z-k,s=t=>t*t*(3-2*t),a=s(f),b=s(g),c=s(h);let o=0
  for(let n=0;n<8;n++){const p=n&1,q=n>>1&1,r=n>>2;o+=hash(i+p,j+q,k+r)*(p?a:1-a)*(q?b:1-b)*(r?c:1-c)}return o*2-1}
 class Build{
  constructor(){this.p=[];this.t=[];this.c=[];this.i=[]}
  v(p,u,v,c){this.p.push(p.x,p.y,p.z);this.t.push(u,v);this.c.push(c[0],c[1],c[2]);return this.p.length/3-1}
  quad(a,b,c,d){this.i.push(a,b,c,a,c,d)}
  geo(){const g=new T.BufferGeometry(),r=n=>Math.round(n*8192)/8192;g.setAttribute('position',new T.Float32BufferAttribute(this.p.map(r),3))
   g.setAttribute('uv',new T.Float32BufferAttribute(this.t.map(r),2));g.setAttribute('color',new T.Uint8BufferAttribute(this.c.flatMap((n,i)=>i%3===2?[n*255,255]:[n*255]),4,true))
   g.setIndex(this.i);g.computeVertexNormals();return g}
 }
 // Linear colours of the bronze: nearly black, greenish in the hollows, rubbed golden brown on beak, brow and talons.
 const DARK=[.100,.090,.072],GREEN=[.086,.112,.094],WORN=[.420,.290,.140],BROWN=[.185,.140,.090],BASE=[.100,.128,.115]
 const tint=(a,b,t)=>a.map((v,i)=>mix(v,b[i],clamp(t))),patina=(p,k=.5,bias=0)=>{const n=noise(p.x*7,p.y*7,p.z*7)*.6+noise(p.x*23,p.y*23,p.z*23)*.4;const c=tint(DARK,GREEN,.5+n*.9+bias);return c.map(v=>v*(1+n*k*.55))}
 const plume=new Build(),cast=new Build()

 // One feather: a cambered blade from root a to tip b. n is the side it shows, bend lifts the middle, sweep curves it in plane.
 function feather(a,b,n,w,{bend=0,sweep=0,tip=.3,finger=0,rows=6,shade=1,col=null,roll=0,cup=.16}={}){
  const d=b.clone().sub(a),L=d.length();d.divideScalar(L);let s=V(0,0,0).crossVectors(d,n);if(s.lengthSq()<1e-6)return;s.normalize();let m=V(0,0,0).crossVectors(s,d).normalize()
  if(roll){s.applyAxisAngle(d,roll);m.applyAxisAngle(d,roll)}
  let prev=null;const tone=(.82+rnd()*.36)*shade
  for(let i=0;i<=rows;i++){
   const t=1-Math.pow(1-i/rows,1.55),arc=Math.sin(Math.PI*t)
   let k=t<.18?mix(.55,1,smooth(0,.18,t)):1
   if(finger)k*=mix(1,1-finger,smooth(.36,.60,t))*mix(1,.62,smooth(.55,1,t)*Math.min(1,finger*2))
   if(t>1-tip)k*=Math.sqrt(Math.max(0,1-((t-1+tip)/tip)**2))
   const c=a.clone().addScaledVector(d,L*t).addScaledVector(m,bend*L*arc).addScaledVector(s,sweep*L*arc),hw=w*.5*k+.0004,row=[]
   for(let j=0;j<3;j++){const e=j-1,p=c.clone().addScaledVector(s,e*hw).addScaledVector(m,(j===1?cup*hw:-cup*hw*.4))
    const q=col?col(p,t):patina(p);row.push(plume.v(p,j/2,t,q.map(v=>v*tone*(j===1?1.12:.93)*mix(.72,1.12,t))))}
   if(prev)for(let j=0;j<2;j++)plume.quad(prev[j],prev[j+1],row[j+1],row[j])
   prev=row
  }
 }
 // A tube through points with its own size at each: rings of n, sized [half width, half height], shape can bulge the ring.
 function loft(pts,size,{n=14,steps=24,up=V(0,1,0),shape=null,color=patina,cap=[true,true],to=cast,rough=0,uv=[2,4]}={}){
  const curve=new T.CatmullRomCurve3(pts,false,'centripetal'),rings=[],frames=[]
  const at=(t)=>{const x=t*(size.length-1),i=Math.min(size.length-2,Math.floor(x)),f=x-i,s=f*f*(3-2*f);return size[i].map((v,k)=>mix(v,size[i+1][k],s))}
  for(let i=0;i<=steps;i++){const t=i/steps,c=curve.getPoint(t),d=curve.getTangent(t).normalize(),s=V(0,0,0).crossVectors(d,up).normalize(),m=V(0,0,0).crossVectors(s,d),z=at(t),ring=[];frames.push({c,d,s,m,z,t})
   for(let j=0;j<=n;j++){const a=j/n*2*Math.PI,k=shape?shape(t,a):1,p=c.clone().addScaledVector(s,Math.cos(a)*z[0]*k).addScaledVector(m,Math.sin(a)*z[1]*k)
    if(rough){const q=rough*(noise(p.x*16,p.y*16,p.z*16)+.5*noise(p.x*41,p.y*41,p.z*41));p.addScaledVector(p.clone().sub(c).normalize(),q)}
    ring.push(p)}
   ring[n]=ring[0].clone();rings.push(ring.map((p,j)=>to.v(p,j/n*uv[0],t*uv[1],color(p,t,j/n*2*Math.PI))))}
  for(let i=0;i<steps;i++)for(let j=0;j<n;j++)to.quad(rings[i][j],rings[i][j+1],rings[i+1][j+1],rings[i+1][j])
  cap.forEach((on,e)=>{if(!on)return;const f=frames[e?steps:0],c=to.v(f.c,.5,.5,color(f.c,e,0));const r=rings[e?steps:0].map((v)=>to.v(V(to.p[v*3],to.p[v*3+1],to.p[v*3+2]),0,0,to.c.slice(v*3,v*3+3)))
   for(let j=0;j<n;j++)e?to.i.push(c,r[j],r[j+1]):to.i.push(c,r[j+1],r[j])})
  const ringAt=(t,a)=>{const x=clamp(t)*steps,i=Math.min(steps-1,Math.floor(x)),f=x-i,A=frames[i],B=frames[i+1],c=A.c.clone().lerp(B.c,f),s=A.s.clone().lerp(B.s,f).normalize(),m=A.m.clone().lerp(B.m,f).normalize(),z=A.z.map((v,k)=>mix(v,B.z[k],f)),k=shape?shape(t,a):1
   const p=c.clone().addScaledVector(s,Math.cos(a)*z[0]*k).addScaledVector(m,Math.sin(a)*z[1]*k),nn=s.clone().multiplyScalar(Math.cos(a)/z[0]).addScaledVector(m,Math.sin(a)/z[1]).normalize();return {p,n:nn,d:A.d.clone().lerp(B.d,f).normalize(),z}}
  return ringAt
 }
 // Overlapping small feathers over a lofted surface, pointing against (dir -1) or along the loft.
 function scales(at,t0,t1,rows,around,len,wid,{dir=-1,lift=.10,a0=0,a1=2*Math.PI,skip=null,shade=1,col=null,tip=.55}={}){
  for(let i=0;i<rows;i++)for(let j=0;j<around;j++){
   const t=mix(t0,t1,(dir<0?rows-1-i:i)/(rows-1)),a=mix(a0,a1,(j+(i%2)*.5)/around)+(rnd()-.5)*.12;if(skip&&skip(t,a))continue
   const q=at(t,a),l=(typeof len==='function'?len(t,a):len)*(.72+rnd()*.5),w=(typeof wid==='function'?wid(t,a):wid)
   const e=at(t+dir*.02,a),d=e.p.clone().sub(q.p).normalize(),b=q.p.clone().addScaledVector(d,l).addScaledVector(q.n,l*lift),r=q.p.clone().addScaledVector(q.n,-.002)
   feather(r,b,q.n,w,{rows:3,tip,bend:.05,shade,col,cup:.22})
  }
 }

 // --- body, neck and head: one loft from the tail root to the bill -----------------------------------------------
 const spine=[P(-.50,1.350,-.10),P(-.36,1.335,-.068),P(-.20,1.312,-.03),P(-.03,1.262,.025),P(.095,1.228,.062),P(.185,1.202,.080),P(.258,1.176,.068),P(.322,1.150,.044),P(.372,1.138,.034)]
 const girth=[[.055,.028],[.095,.075],[.128,.128],[.132,.150],[.104,.118],[.074,.084],[.060,.068],[.043,.048],[.012,.016]]
 const worn=(p,t)=>{const k=smooth(.70,.92,t);return tint(patina(p),BROWN,k*.75+smooth(.4,.75,t)*.2)}
 const body=loft(spine,girth,{n:18,steps:34,to:plume,color:worn,uv:[8,8]})
 scales(body,.10,.60,24,27,(t)=>mix(.100,.072,t),(t)=>mix(.046,.032,t),{col:worn,lift:.045,skip:(t,a)=>rnd()<.04})
 scales(body,.56,.850,19,22,(t)=>mix(.082,.036,(t-.56)/.3),(t)=>mix(.026,.012,(t-.56)/.3),{col:worn,lift:.035,tip:.8})
 // bill, cere, brow and eye; H2 places a point in the head's own frame: along, above, to its right
 const H2=(a,u,q)=>P(.322+a*.93+q*.36,1.150+u-a*.22,.044-a*.36+q*.93)
 const billCol=p=>tint(WORN,BROWN,.55+noise(p.x*40,p.y*40,p.z*40)*.35)
 loft([P(.322,1.150,.044),P(.362,1.150,.036),P(.396,1.137,.032),P(.412,1.108,.033),P(.413,1.080,.033),P(.408,1.064,.033)],[[.036,.042],[.029,.034],[.020,.025],[.013,.0145],[.0065,.0075],[.0015,.0015]],{n:10,steps:14,color:billCol})
 loft([P(.290,1.132,.056),P(.350,1.120,.037),P(.388,1.108,.032)],[[.025,.016],[.019,.012],[.007,.006]],{n:8,steps:5,color:billCol})
 for(const s of [-1,1]){
  loft([H2(-.100,.040,s*.040),H2(-.052,.035,s*.0445),H2(-.012,.024,s*.040),H2(.022,.012,s*.028)],[[.006,.004],[.013,.0085],[.012,.0075],[.004,.003]],{n:8,steps:10,color:p=>tint(patina(p),BROWN,.8)})
  loft([H2(-.065,-.026,s*.055),H2(-.018,-.024,s*.045),H2(.030,-.026,s*.026)],[[.002,.002],[.0045,.0035],[.002,.002]],{n:5,steps:6,color:()=>[.018,.016,.013]})
  const e=H2(-.032,.010,s*.0500);loft([e.clone().add(V(0,0,.010)),e,e.clone().add(V(0,0,-.010))],[[.003,.003],[.0115,.0115],[.003,.003]],{n:9,steps:6,color:()=>[.028,.022,.014]})
 }

 // --- tail: twelve feathers held flat, seen almost edge-on from the front ----------------------------------------
 {
  const root=P(-.38,1.300,-.080),axis=P(-1.035,1.552,-.185).sub(root),L=axis.length(),side=V(-.12,.84,.53).addScaledVector(axis,-V(-.12,.84,.53).dot(axis)/(L*L)).normalize(),up=V(0,0,0).crossVectors(side,axis).normalize();axis.normalize()
  for(const layer of [0,1])for(let i=0;i<(layer?9:12);i++){
   const m=layer?9:12,q=(i-(m-1)/2)/((m-1)/2),a=q*.075,d=axis.clone().multiplyScalar(Math.cos(a)).addScaledVector(side,Math.sin(a)),l=(layer?.36:L)*(1-.05*q*q)
   for(const f of layer?[-1,1]:[0]){const r=root.clone().addScaledVector(side,q*.040).addScaledVector(up,f*.016-Math.abs(q)*.006+i*.0009);feather(r,r.clone().addScaledVector(d,l).addScaledVector(up,-.02*q*q-f*.006),up,layer?.055:.060,{rows:7,tip:.14,bend:.012,roll:.10})}
  }
 }

 // --- wings ------------------------------------------------------------------------------------------------------
 // Leading edge from shoulder to hand, and the tips of the flight feathers from the longest primary to the body.
 const WINGS=[
  {side:1,edge:[[.02,1.30,.07],[-.02,1.47,.11],[.03,1.66,.20],[.05,1.82,.30],[.02,1.90,.42],[-.01,1.955,.55]],
   tips:[[-.03,2.08,.77],[-.08,2.075,.85],[-.13,2.05,.89],[-.23,2.08,.87],[-.35,2.075,.79],[-.48,2.045,.68],[-.57,2.02,.55],[-.62,1.995,.43],[-.60,1.95,.34],[-.61,1.91,.28],[-.64,1.85,.21],[-.67,1.79,.14],[-.69,1.73,.10],[-.695,1.67,.075],[-.69,1.61,.055],[-.68,1.555,.04],[-.66,1.50,.03],[-.60,1.46,.035],[-.52,1.40,.05],[-.44,1.33,.06],[-.37,1.27,.07]]},
  {side:-1,edge:[[.02,1.30,-.05],[.05,1.47,-.08],[.13,1.68,-.14],[.19,1.85,-.20],[.23,1.96,-.30],[.255,2.04,-.41]],
   tips:[[0.29,2.26,-0.6],[0.29,2.21,-0.69],[0.24,2.15,-0.75],[0.16,2.09,-0.79],[0.048,2.02,-0.779],[-0.054,1.95,-0.748],[-0.136,1.89,-0.697],[-0.208,1.83,-0.646],[-0.27,1.78,-0.605],[-0.32,1.73,-0.575],[-0.37,1.68,-0.545],[-0.42,1.63,-0.505],[-0.46,1.585,-0.465],[-0.49,1.54,-0.425],[-0.515,1.5,-0.385],[-0.53,1.46,-0.345],[-0.54,1.42,-0.3],[-0.53,1.385,-0.245],[-0.5,1.35,-0.195],[-0.47,1.31,-0.145],[-0.44,1.27,-0.095]]}]
 for(const W of WINGS){
  const edge=new T.CatmullRomCurve3(W.edge.map(p=>P(...p)),false,'centripetal'),tips=W.tips.map(p=>P(...p)),N=tips.length
  const arm=loft(W.edge.map(p=>P(...p)),[[.060,.075],[.046,.060],[.036,.046],[.031,.038],[.022,.026],[.010,.012]],{n:12,steps:26,up:P(-1,.25,0).sub(P(0,0,0)),to:plume,uv:[6,10]})
  // frame of the blade at s along the arm: d towards the trailing edge, n the outer (upper) face
  const rootAt=i=>{const q=i/(N-1);return i<=9?mix(.995,.62,i/9):mix(.62,.06,(i-9)/(N-10))}
  const info=tips.map((b,i)=>{const s=rootAt(i),a=edge.getPoint(s),t=edge.getTangent(s),d=b.clone().sub(a),n=V(0,0,0).crossVectors(d,t).normalize();if(n.z*-W.side<0)n.negate();return {a,b,d,n,s}})
  // The upper face looks away from the body's middle on the raised wing's back: outward and back.
  const face=(s)=>{let k=info.length-1;for(let i=1;i<info.length;i++)if(info[i].s<=s){k=i;break}const A=info[k-1],B=info[k]||A,f=clamp((A.s-s)/Math.max(1e-5,A.s-B.s));return {a:edge.getPoint(s),d:A.d.clone().lerp(B.d,f),n:A.n.clone().lerp(B.n,f).normalize()}}
  info.forEach((o,i)=>{
   const prim=i<10,r=o.a.clone().addScaledVector(o.d,.03).addScaledVector(o.n,(i%2?.0025:-.0025)),spread=i?tips[i].distanceTo(tips[i-1]):.09
   feather(r,o.b,o.n,prim?mix(.098,.120,i/9):clamp(spread*2.1,.115,.150),{rows:9,tip:prim?.34:.20,finger:prim?mix(.56,.10,i/9):0,bend:prim?-.035:-.05,sweep:(prim?mix(.05,.02,i/9):-.015)*W.side,roll:.13*W.side,cup:.12})
  })
  // coverts in layers over both faces: long ones first, small ones near the leading edge
  for(const f of [1,-1])for(const [k0,k1,count,w,off] of [[.10,.60,24,.092,.010],[.05,.42,28,.074,.017],[.0,.28,32,.056,.024],[-.02,.17,36,.042,.030]])for(let i=0;i<count;i++){
   const s=mix(.965,.03,(i+.5)/count),q=face(s),L=q.d.length(),hand=smooth(.70,1,s),e=mix(k1,k1*.62,hand)*(.95+rnd()*.1)
   const a=q.a.clone().addScaledVector(q.d,k0).addScaledVector(q.n,f*off),b=q.a.clone().addScaledVector(q.d,e).addScaledVector(q.n,f*off*.45)
   feather(a,b,q.n.clone().multiplyScalar(f),w,{rows:4,tip:.34,bend:.02,roll:.10*W.side*f,cup:.2})
  }
  scales(arm,.05,.97,34,11,(t)=>mix(.060,.034,t),(t)=>mix(.036,.022,t),{dir:-1,lift:.05})
 }

 // --- legs --------------------------------------------------------------------------------------------------------
 const claw=p=>tint(WORN,BROWN,.25+noise(p.x*50,p.y*50,p.z*50)*.4),toeCol=p=>tint(tint(DARK,BROWN,.45),WORN,.12+noise(p.x*60,p.y*60,p.z*60)*.35)
 const toe=(pts,nail,r=.0145)=>{const k=pts.length;loft(pts,pts.map((_,i)=>{const v=r*(i%2?1.12:.88)*(1-.16*i/k);return [v,v]}),{n:8,steps:k*4,color:toeCol,shape:(t)=>1+.07*Math.sin(t*k*14)})
  loft([pts[k-1],...nail],[[r*.80,r*.85],[r*.62,r*.7],[r*.38,r*.42],[.001,.001]],{n:7,steps:9,color:claw})}
 // standing (left) leg, on the branch
 const stand=loft([P(-.06,1.20,-.045),P(-.055,1.10,-.055),P(-.045,.99,-.063),P(-.045,.89,-.068),P(-.045,.815,-.07)],[[.062,.078],[.052,.062],[.040,.045],[.030,.032],[.025,.026]],{n:12,steps:16,up:V(-1,0,0),to:plume,uv:[5,5]})
 scales(stand,.12,.95,18,15,(t)=>mix(.085,.045,t),(t)=>mix(.030,.016,t),{dir:1,lift:.03,tip:.7})
 // toes: two spread along the branch, one straight over its front, one behind
 const grip=[[-1,.030,-.085],[0,.052,-.004],[1,.034,.070]]
 for(const [q,f,z] of grip){const y=.768-Math.abs(q)*.004;toe([P(-.042,.800,-.07+q*.012),P(-.042+f*.62,.798,-.07+z*.42),P(-.042+f*1.15,.784,-.07+z*.78),P(-.042+f*1.55,y-.012,-.07+z)],[P(-.040+f*1.72,y-.040,-.07+z*1.10),P(-.042+f*1.60,y-.066,-.07+z*1.13),P(-.044+f*1.25,y-.082,-.07+z*1.13)])}
 toe([P(-.050,.800,-.07),P(-.080,.794,-.069),P(-.100,.768,-.068)],[P(-.106,.740,-.067),P(-.096,.712,-.066),P(-.080,.698,-.066)],.0155)
 // raised (right) leg: thigh drawn up, foot reaching forward and out with open talons
 const lift=loft([P(-.13,1.28,.085),P(-.125,1.17,.120),P(-.095,1.075,.145),P(-.045,1.005,.162)],[[.070,.080],[.066,.074],[.047,.050],[.028,.029]],{n:12,steps:12,up:V(-1,0,0),to:plume,uv:[5,4]})
 scales(lift,.10,.98,16,16,(t)=>mix(.085,.055,t),(t)=>mix(.032,.018,t),{dir:1,lift:.04,tip:.7})
 loft([P(-.060,1.015,.158),P(-.005,.985,.175),P(.045,.972,.190)],[[.028,.030],[.022,.023],[.024,.022]],{n:9,steps:7,color:toeCol})
 toe([P(.045,.975,.190),P(.095,.965,.185),P(.135,.930,.180)],[P(.150,.895,.180),P(.142,.862,.182),P(.120,.840,.185)],.0145)
 toe([P(.045,.972,.195),P(.100,.945,.215),P(.140,.905,.232)],[P(.153,.870,.240),P(.146,.838,.246),P(.124,.816,.250)],.015)
 toe([P(.040,.965,.200),P(.080,.930,.235),P(.105,.885,.262)],[P(.110,.850,.274),P(.098,.822,.280),P(.076,.806,.282)],.0145)
 toe([P(.035,.965,.190),P(.020,.925,.200),P(.012,.890,.212)],[P(.018,.858,.220),P(.034,.834,.226),P(.055,.822,.230)],.0145)

 // --- branch, rock and stepped plinth ----------------------------------------------------------------------------
 const bark=p=>{const n=noise(p.x*9,p.y*30,p.z*9);return tint(tint(DARK,BASE,.6+n*.5),BROWN,smooth(.72,.78,p.y-H)*.35).map(v=>v*(1+n*.35))}
 loft([P(-.10,.22,-.03),P(-.155,.33,.015),P(-.19,.42,.10),P(-.205,.52,.180),P(-.185,.61,.205),P(-.13,.680,.155),P(-.075,.712,.06),P(-.045,.722,-.06),P(-.03,.722,-.17),P(-.015,.714,-.268)],[[.19,.11],[.120,.085],[.075,.070],[.060,.060],[.055,.056],[.050,.051],[.045,.045],[.043,.042],[.041,.040],[.039,.038]],{n:16,steps:46,up:V(1,.2,0),color:bark,rough:.0075,shape:(t,a)=>1+.05*Math.sin(a*5+t*9)+.03*Math.sin(a*9-t*21)})
 for(const [e,w] of [[[[-.19,.40,.09],[-.15,.345,-.02],[-.09,.325,-.12],[.0,.300,-.20],[.07,.26,-.245]],.050],[[[-.20,.42,.11],[-.13,.355,.06],[-.03,.335,.03],[.09,.315,.0],[.17,.27,-.04]],.045],[[[-.20,.43,.12],[-.17,.345,.17],[-.08,.310,.20],[.02,.285,.23]],.040]])loft(e.map(p=>P(...p)),[[w*1.2,w],[w,w*.8],[w*.8,w*.6],[w*.6,w*.5],[w*.3,w*.2]],{n:9,steps:18,color:bark,rough:.010})
 // a knot and a broken twig, as on the back of the bend
 loft([P(-.13,.60,.225),P(-.15,.625,.262),P(-.155,.66,.280)],[[.024,.022],[.017,.016],[.010,.010]],{n:8,steps:5,color:bark,rough:.003})
 {
  const n=52,rows=18,grid=[]
  for(let i=0;i<=rows;i++){const t=i/rows,ring=[];for(let j=0;j<=n;j++){const a=(j%n)/n*2*Math.PI,cx=Math.cos(a),cz=Math.sin(a)
   const crag=noise(cx*2.6+5,t*4.5,cz*2.6)*.5+noise(cx*6+2,t*10,cz*6)*.32,ledge=.5+.5*Math.sin(t*19+cx*2.3+cz*1.6)
   const r=(.300*(t<.55?1-t*.42:.769*Math.sqrt(Math.max(0,1-((t-.55)/.45)**1.7))))*(1+crag*.26*smooth(0,.2,t)+ledge*.07)*(i===rows?0:1),y=.165+.145*Math.pow(Math.min(1,t/.62),.9)*(1+.22*cx-.06*cz)+crag*.045*smooth(.05,.3,t)
   const p=P(-cx*r-.01,y,-cz*r+.0);const k=ledge*.6+noise(p.x*30,p.y*30,p.z*30)*.5;ring.push(cast.v(p,j/n*5,t*2,tint(DARK,BASE,.55+k*.5).map(v=>v*(.7+.5*k))))}
   grid.push(ring)}
  for(let i=0;i<rows;i++)for(let j=0;j<n;j++)cast.quad(grid[i][j+1],grid[i][j],grid[i+1][j],grid[i+1][j+1])
  const prof=[[.334,0],[.342,.018],[.340,.040],[.328,.058],[.306,.066],[.292,.078],[.284,.100],[.288,.120],[.306,.128],[.312,.142],[.308,.158],[.290,.170],[.2,.176]],m=44;let last=null
  for(const [r,y] of prof){const ring=[];for(let j=0;j<=m;j++){const a=j/m*2*Math.PI,p=P(Math.cos(a)*r-.0,y,Math.sin(a)*r);const k=noise(p.x*9,p.y*30,p.z*9);ring.push(cast.v(p,j/m*6,y*4,BASE.map(v=>v*(.85+k*.4)*(y>.07&&y<.125?.6:1.05))))}
   if(last)for(let j=0;j<m;j++)cast.quad(last[j],last[j+1],ring[j+1],ring[j]);last=ring}
 }

 // --- materials ---------------------------------------------------------------------------------------------------
 // Feather relief: a shaft and slanting barbs, once as shade and once as a normal map.
 const barb=(u,v)=>{const x=Math.abs(u-.5)*2,shaft=Math.exp(-((x/.075)**2)),b=Math.sin((v*46+x*7.5)*2*Math.PI),split=Math.max(0,Math.sin((v*5.3+x*1.1+1.7)*2*Math.PI)-.93)*9*x;return shaft*.9+b*.20*(1-shaft)-split-x*x*.25}
 const relief=(name,w,h,f,depth,tone)=>{
  const put=(key,fn)=>canvasTex(key,w,h,(c,W,Hh)=>{const d=c.createImageData(w,h);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const o=fn(x,y),i=(y*w+x)*4;d.data[i]=o[0];d.data[i+1]=o[1];d.data[i+2]=o[2];d.data[i+3]=255}
   const t=document.createElement('canvas');t.width=w;t.height=h;t.getContext('2d').putImageData(d,0,0);c.drawImage(t,0,0,W,Hh)}) // drawn, not put: small canvases are kept at double size
  const F=(x,y)=>f(((x+w)%w+.5)/w,1-((y+h)%h+.5)/h)
  const map=put(name,(x,y)=>{const k=clamp(tone+F(x,y)*.20)*255;return [k,k,k]})
  const nor=put(name+' relief',(x,y)=>{const a=(F(x-1,y)-F(x+1,y))*depth,b=(F(x,y+1)-F(x,y-1))*depth,l=Math.hypot(a,b,1);return [(a/l*.5+.5)*255,(b/l*.5+.5)*255,(1/l*.5+.5)*255]})
  nor.colorSpace=T.NoColorSpace;return {map,normalMap:nor}
 }
 const metal=(name,r)=>{const m=new T.MeshStandardMaterial({color:'#ffffff',vertexColors:true,side:T.DoubleSide,roughness:.50,metalness:.25,...r});m.name=name;return m}
 const feathers=metal('Eagle feathers',relief('Eagle feather',256,256,barb,.85,.80))
 const smoothCast=metal('Eagle bronze',relief('Eagle casting',256,256,(u,v)=>{const w=(k,z)=>{const f=(x,y)=>noise(x*k+50,y*k+50,z),a=clamp((u-.8)/.2),b=clamp((v-.8)/.2);return mix(mix(f(u,v),f(u-1,v),a),mix(f(u,v-1),f(u-1,v-1),a),b)};return w(9,1)*.9+w(24,5)*.6+w(60,9)*.4},.55,.84))
 return {bird:[[plume.geo(),feathers],[cast.geo(),smoothCast]],rnd,noise}
}

// Pillar, plaque, posts, pebble bed, slabs and floodlights.
export function eagleBase(T,canvasTex,rnd,reach){ // reach(a): how far the bed extends in direction a
 const out=[],tex=(key,w,h,draw,flat)=>{const t=canvasTex(key,w,h,draw);if(flat)t.colorSpace=T.NoColorSpace;return t}
 const mk=(name,o)=>{const m=new T.MeshStandardMaterial({roughness:.8,...o});m.name=name;return m}
 // brick: 7 cm courses, 4 stretchers to 0.94 m, half bond with an odd header, pale mortar
 const C=12,B=4,W=768,Hh=768,bricks=[];let q=9127;const r=()=>(q=q*16807%2147483647)/2147483647
 for(let i=0;i<C;i++)for(let j=0;j<B;j++){const k=r(),dark=k<.10,pale=k>.88;bricks.push({i,j,o:(i%2?.5:0)+(i%3===2?.18:0),c:(dark?[66,44,38]:pale?[142,80,54]:[112+r()*24,58+r()*14,43+r()*9]),d:r()})}
 const each=(c,fn)=>{const bw=W/B,bh=Hh/C;for(const b of bricks)for(const s of [-1,0,1]){const x=(b.j+b.o+s*B)*bw;if(x<W&&x+bw>0)fn(b,x+3,b.i*bh+3.5,bw-6,bh-7)}}
 const brickMap=tex('Eagle pillar brick',W,Hh,(c)=>{c.fillStyle='#b99a7e';c.fillRect(0,0,W,Hh);each(c,(b,x,y,w,h)=>{c.fillStyle='rgb('+b.c.map(v=>v|0).join(',')+')';c.fillRect(x,y,w,h)
  let z=b.i*977+b.j*131+7;const n=()=>(z=z*16807%2147483647)/2147483647;for(let k=0;k<26;k++){const a=n();c.fillStyle=a<.5?'rgba(40,18,12,.16)':a<.93?'rgba(196,112,74,.14)':'rgba(226,196,170,.34)';c.fillRect(x+n()*w*.9,y+n()*h*.85,Math.min(w*.1,3+n()*22),1+n()*5)}})})
 const brickNor=tex('Eagle pillar brick relief',W,Hh,(c)=>{c.fillStyle='rgb(128,128,255)';c.fillRect(0,0,W,Hh);each(c,(b,x,y,w,h)=>{const t=v=>128+v|0,a=(b.d-.5)*10;c.fillStyle=`rgb(${t(a)},${t(-a*.7)},252)`;c.fillRect(x,y,w,h);c.fillStyle='rgb(66,128,222)';c.fillRect(x-2,y,4,h);c.fillStyle='rgb(190,128,222)';c.fillRect(x+w-2,y,4,h);c.fillStyle='rgb(128,190,222)';c.fillRect(x,y-2,w,4);c.fillStyle='rgb(128,66,222)';c.fillRect(x,y+h-2,w,4)})},true)
 const brick=mk('Eagle pillar brickwork',{map:brickMap,normalMap:brickNor,roughness:.72})
 const pillar=new T.BoxGeometry(HALF*2,H,HALF*2);{const u=pillar.attributes.uv,p=pillar.attributes.position;for(let f=0;f<6;f++)for(let k=0;k<4;k++){const i=f*4+k;if(f===2||f===3)u.setXY(i,p.getX(i),p.getZ(i));else u.setXY(i,(u.getX(i)*.92+f*.235*3)/.94,(p.getY(i)+H/2)/.84)}}
 pillar.translate(0,H/2,0);out.push([pillar,brick])
 // plaque, on the west face
 const pw=.542,ph=.334,py=1.685
 const face=tex('Eagle plaque lettering',832,512,(c,w,h)=>{const g=c.createLinearGradient(0,0,w,h);g.addColorStop(0,'#aeb3b2');g.addColorStop(.5,'#c3c7c5');g.addColorStop(1,'#a3a9a8');c.fillStyle=g;c.fillRect(0,0,w,h)
  for(let i=0;i<260;i++){const y=(i*197.3)%h;c.fillStyle=i%2?'rgba(255,255,255,.05)':'rgba(60,70,70,.05)';c.fillRect((i*83)%w-120,y,360,1.4)}
  c.fillStyle='#3c4143';c.textAlign='center';c.textBaseline='middle';['They that wait upon the Lord','shall renew their strength','They shall mount up','with wings as eagles','Isaiah 40 : 31'].forEach((s,i)=>{c.font=(i<4?'bold 56px':'bold 44px')+' "Liberation Serif","Times New Roman",serif';c.fillText(s,w/2,[104,186,268,350,438][i],w*.92)})
  c.strokeStyle='rgba(70,76,76,.55)';c.lineWidth=5;c.strokeRect(4,4,w-8,h-8)})
 const plate=mk('Eagle plaque text',{map:face,roughness:.42,metalness:.35}),plain=mk('Eagle plaque edge',{color:'#8f9695',roughness:.45,metalness:.5})
 out.push([new T.PlaneGeometry(pw,ph).rotateY(-Math.PI/2).translate(-HALF-.0135,py,-.011),plate],[new T.BoxGeometry(.012,ph+.004,pw+.004).translate(-HALF-.006,py,-.011),plain])
 // posts: painted ochre, slightly uneven, tops a little dusty
 const paint=mk('Eagle posts ochre',{color:'#ffffff',vertexColors:true,roughness:.74}),pos=[],nor=[],col=[]
 for(const [x,z,h] of POSTS){const g=new T.BoxGeometry(POST,h+.12,POST).toNonIndexed().rotateY((rnd()-.5)*.05).translate(x,h/2-.06,z),t=.94+rnd()*.12
  pos.push(...g.attributes.position.array);nor.push(...g.attributes.normal.array);const y=g.attributes.position,n=g.attributes.normal;for(let i=0;i<y.count;i++){const top=n.getY(i)>.5?.80:1,low=y.getY(i)<.1?.78:1;col.push(...[.430,.285,.115].map(v=>Math.min(255,v*t*top*low*255)),255)}}
 {const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('normal',new T.Float32BufferAttribute(nor,3));g.setAttribute('color',new T.Uint8BufferAttribute(col,4,true));out.push([g,paint])}
 // bed: a rounded, uneven patch of white pebbles
 const n=64,ring=[],R=a=>reach(a),bed=new T.Shape();for(let i=0;i<n;i++){const a=i/n*2*Math.PI;ring.push([Math.cos(a)*R(a),Math.sin(a)*R(a)]);i?bed.lineTo(...ring[i]):bed.moveTo(...ring[i])}bed.closePath()
 const under=mk('Eagle bed gravel',{color:'#a59c89',roughness:.95});out.push([new T.ExtrudeGeometry(bed,{depth:.10,bevelEnabled:false}).rotateX(Math.PI/2).translate(0,-.030,0),under])
 const slabs=[[-1.17,-.62,.55],[-.62,1.27,-.2],[1.12,-.78,.95]],free=(x,z,m)=>Math.max(Math.abs(x),Math.abs(z))>HALF&&POSTS.every(p=>Math.max(Math.abs(p[0]-x),Math.abs(p[1]-z))>POST/2-m)&&slabs.every(([a,b])=>Math.hypot(a-x,b-z)>.21)
 const base=[[0,1,0]],tri=[],M=7;for(const [q,y] of [[.80,.62],[1,-.05]])for(let k=0;k<M;k++){const a=(k+(y<0?.5:0))/M*2*Math.PI;base.push([Math.cos(a)*q,y,Math.sin(a)*q])}for(let k=0;k<M;k++){const n=(k+1)%M;tri.push(0,1+n,1+k,1+k,1+n,1+M+k,1+n,1+M+n,1+M+k)}
 const pp=[],pn=[],pc=[],pi=[],e=new T.Euler,Q=new T.Quaternion,v=new T.Vector3
 const cell=.082;for(let i=-32;i<=32;i++)for(let j=-32;j<=32;j++){const x=(i+(j&1)*.5)*cell+(rnd()-.5)*.045,z=j*cell*.9+(rnd()-.5)*.045,a=Math.atan2(z,x);if(Math.hypot(x,z)>R(a<0?a+2*Math.PI:a)-.045||!free(x,z,.02))continue
  const sx=.036+rnd()*.024,sz=.027+rnd()*.016,sy=.017+rnd()*.011,t=rnd(),c=t<.68?[.74,.71,.64]:t<.9?[.66,.58,.45]:[.50,.48,.44],k=.9+rnd()*.16,o=pp.length/3;Q.setFromEuler(e.set((rnd()-.5)*.5,rnd()*Math.PI*2,(rnd()-.5)*.5))
  for(const b of base){v.set(b[0]*sx,b[1]*sy,b[2]*sz).applyQuaternion(Q);pp.push(x+v.x,-.014+v.y,z+v.z);v.set(b[0]/sx,b[1]/sy,b[2]/sz).applyQuaternion(Q).normalize();pn.push(v.x,v.y,v.z);pc.push(...c.map(w=>Math.min(255,w*k*(b[1]<0?.62:1)*255)),255)}
  for(let f=0;f<tri.length;f+=3)pi.push(o+tri[f],o+tri[f+1],o+tri[f+2])}
 {const g=new T.BufferGeometry(),f=x=>Math.round(x*4096)/4096;g.setAttribute('position',new T.Float32BufferAttribute(pp.map(f),3));g.setAttribute('normal',new T.Float32BufferAttribute(pn.map(x=>Math.round(x*256)/256),3));g.setAttribute('color',new T.Uint8BufferAttribute(pc,4,true));g.setIndex(pi);out.push([g,mk('Eagle bed pebbles',{color:'#ffffff',vertexColors:true,roughness:.62})])}
 // concrete slabs with small black floodlights aimed at the bird
 const conc=mk('Eagle lamp slabs',{color:'#8d8b85',roughness:.92}),black=mk('Eagle floodlights',{color:'#15171a',roughness:.5,metalness:.3}),lens=mk('Eagle floodlight glass',{color:'#59636a',roughness:.16,metalness:.2})
 for(const [x,z,a] of slabs){out.push([new T.BoxGeometry(.40,.07,.30).rotateY(a).translate(x,.012,z),conc])
  const yaw=Math.atan2(-x,-z),m=new T.Matrix4().makeRotationY(yaw).setPosition(x,.122,z),put=(g,t)=>out.push([g.applyMatrix4(m),t])
  put(new T.BoxGeometry(.17,.115,.05).rotateX(-.75),black);put(new T.PlaneGeometry(.145,.09).translate(0,0,.0265).rotateX(-.75),lens)
  for(const s of [-1,1])put(new T.BoxGeometry(.012,.10,.022).translate(s*.092,-.035,0),black)}
 return out
}
