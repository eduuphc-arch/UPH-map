// Plants. Trees grow by recursive branching (each branch splits into smaller copies of itself) and carry alpha-masked
// leaf sprays. Near trees are full geometry; the rest are view-dependent pictures of the same trees, taken at start-up.
import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {patch,U} from './render.js'
const V3=T.Vector3,UP=new V3(0,1,0)
const random=s=>()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}
const NEAR=78,BAND=10,HEROES=70,AZ=8,EL=4,CELL=192,HALF=.6

// ---------------------------------------------------------------- alpha-masked sprays: 0-2 twigs with leaflets, 3 palm frond
function sprays(){
 const n=512,N=n*2,colour=Object.assign(document.createElement('canvas'),{width:N,height:N}),mask=Object.assign(document.createElement('canvas'),{width:N,height:N}),c=colour.getContext('2d'),m=mask.getContext('2d'),r=random(5)
 c.fillStyle='#8a9a55';c.fillRect(0,0,N,N);m.fillStyle='#000';m.fillRect(0,0,N,N)
 const both=(fn,col)=>{c.fillStyle=c.strokeStyle=col;fn(c);m.fillStyle=m.strokeStyle='#fff';fn(m)}
 const leaf=(x,y,a,l,w)=>{const t=.72+r()*.5,q=r();both(g=>{g.save();g.translate(x,y);g.rotate(a);g.beginPath();g.moveTo(0,0);g.quadraticCurveTo(w,-l*.45,0,-l);g.quadraticCurveTo(-w,-l*.45,0,0);g.fill();g.restore()},`rgb(${(118+34*q)*t|0},${(142+14*q)*t|0},${(66+10*q)*t|0})`)
  c.save();c.translate(x,y);c.rotate(a);c.strokeStyle='rgba(222,232,160,.34)';c.lineWidth=1.1;c.beginPath();c.moveTo(0,0);c.lineTo(0,-l*.9);c.stroke();c.restore()}
 for(let k=0;k<3;k++){
  const ox=k%2*n,oy=(k>>1)*n;c.save();m.save();for(const g of [c,m]){g.beginPath();g.rect(ox+4,oy+4,n-8,n-8);g.clip()}
  const twig=(x,y,a,len,lev)=>{const s=9;for(let i=0;i<s;i++){const u=x+Math.sin(a)*len/s,v=y-Math.cos(a)*len/s;both(g=>{g.lineWidth=(4.6-lev*1.6)*(1-.6*i/s);g.beginPath();g.moveTo(x,y);g.lineTo(u,v);g.stroke()},'#6e5d42');x=u;y=v;a+=(r()-.5)*.24
   if(lev<2&&i>0&&(lev===0||i%2))for(const q of [-1,1])if(r()<(lev?.4:.8))twig(x,y,a+q*(.72+r()*.45),len*(lev?.40:.52-.034*i),lev+1)
   for(const q of [-1,1])if(r()<(lev?.72:.4))leaf(x,y,a+q*(.65+r()*.75),(k===1?36:29)*(.65+r()*.55),(k===1?9.5:7.5)*(.8+r()*.4))}
   leaf(x,y,a,32,10)}
  twig(ox+n/2,oy+n-8,0,n*.70,0);c.restore();m.restore()
 }
 for(let i=0;i<46;i++)for(const q of [-1,1]){const t=i/46,x=n*1.5,y=N-6-t*(n-20),l=205*Math.sin(Math.PI*Math.min(1,.16+t*.86))+16;leaf(x,y,q*(1.18-.75*t)+(r()-.5)*.1,l,9)}
 both(g=>{g.fillRect(n*1.5-3,n+14,6,n-18)},'#a7a55c')
 const a=c.getImageData(0,0,N,N),b=m.getImageData(0,0,N,N).data;for(let i=0;i<b.length;i+=4)a.data[i+3]=b[i]
 const t=new T.DataTexture(new Uint8Array(a.data.buffer),N,N);t.colorSpace=T.SRGBColorSpace;t.generateMipmaps=true;t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;t.anisotropy=4;t.needsUpdate=true;return t
}
function grassCard(){
 const W=256,H=128,mk=()=>Object.assign(document.createElement('canvas'),{width:W,height:H}),c=mk().getContext('2d'),m=mk().getContext('2d'),r=random(9)
 c.fillStyle='#b7b79a';c.fillRect(0,0,W,H);m.fillStyle='#000';m.fillRect(0,0,W,H)
 for(let i=0;i<64;i++){const x=10+r()*(W-20),h=H*(.35+r()*.6),b=(r()-.5)*56,w=2.6+r()*2.4,t=.62+r()*.5;for(const [g,f] of [[c,`rgb(${200*t|0},${205*t|0},${150*t|0})`],[m,'#fff']]){g.fillStyle=f;g.beginPath();g.moveTo(x-w,H);g.quadraticCurveTo(x-w*.4+b*.25,H-h*.6,x+b,H-h);g.quadraticCurveTo(x+w*.8+b*.25,H-h*.6,x+w,H);g.fill()}}
 const a=c.getImageData(0,0,W,H),b=m.getImageData(0,0,W,H).data;for(let i=0;i<b.length;i+=4)a.data[i+3]=b[i]
 const flip=new Uint8Array(a.data.length);for(let y=0;y<H;y++)flip.set(a.data.subarray(y*W*4,(y+1)*W*4),(H-1-y)*W*4)
 const t=new T.DataTexture(flip,W,H);t.colorSpace=T.SRGBColorSpace;t.generateMipmaps=true;t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;t.needsUpdate=true;return t
}

// ---------------------------------------------------------------- geometry
class Sheet{ // growing buffers for one material
 constructor(){this.p=[];this.n=[];this.uv=[];this.c=[];this.i=[]}
 v(p,n,u,v,ao,t=1){this.p.push(p.x,p.y,p.z);this.n.push(n.x,n.y,n.z);this.uv.push(u,v);this.c.push(t,t,ao);return this.p.length/3-1}
 geo(){const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(this.p,3));g.setAttribute('normal',new T.Float32BufferAttribute(this.n,3));g.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2));g.setAttribute('leaf',new T.Float32BufferAttribute(this.c,3));g.setIndex(this.i);return g}
}
const side=(d,r)=>{const a=new V3(r()-.5,r()-.5,r()-.5).cross(d);return a.lengthSq()<1e-6?new V3(1,0,0).cross(d).normalize():a.normalize()}
function card(s,p,dir,nrm,w,h,cell,sn,ao,tint){ // a spray that starts at p and points along dir
 const x=new V3().crossVectors(dir,nrm).normalize().multiplyScalar(w/2),y=dir.clone().multiplyScalar(h),u=(cell%2)/2,v=(cell>>1)/2,e=.004
 const a=[p.clone().sub(x),p.clone().add(x),p.clone().add(x).add(y),p.clone().sub(x).add(y)].map((q,k)=>s.v(q,sn(q),u+(k===1||k===2?.5-e:e),v+(k>1?e:.5-e),ao(q),tint));s.i.push(a[0],a[1],a[2],a[0],a[2],a[3])
}
function growTree(seed,o){
 const r=random(seed),wood=new Sheet,leaf=new Sheet,twigs=[]
 function tube(pts,rad,sides){let prev=null;pts.forEach((p,i)=>{const d=(pts[i+1]||p).clone().sub(pts[i-1]||p).normalize(),x=new V3(d.y,-d.x,.01).cross(d).normalize(),y=new V3().crossVectors(d,x),ring=[];for(let k=0;k<=sides;k++){const a=k/sides*6.2832,n=x.clone().multiplyScalar(Math.cos(a)).addScaledVector(y,Math.sin(a));ring.push(wood.v(p.clone().addScaledVector(n,rad[i]),n,k/sides,p.y*4,1))}
  if(prev)for(let k=0;k<sides;k++)wood.i.push(prev[k],ring[k],prev[k+1],prev[k+1],ring[k],ring[k+1]);prev=ring})}
 // The same rule applies at every level: bend a little, split, repeat at a smaller size.
 function branch(p,d,len,rad,lev){
  const seg=lev===4?2:lev?3:4,pts=[p.clone()],rs=[rad*(lev?1:1.5)];let q=p.clone(),v=d.clone()
  for(let i=1;i<=seg;i++){v.addScaledVector(side(v,r),.16+.05*lev).addScaledVector(UP,lev?o.lift[lev]:.1).normalize();if(lev&&v.y<o.min[lev]){v.y=o.min[lev]+.04*r();v.normalize()}q=q.clone().addScaledVector(v,len/seg);pts.push(q);rs.push(rad*(1-.42*i/seg))}
  tube(pts,rs,[9,7,5,4,3][lev])
  if(lev===4){twigs.push([pts,v.clone()]);return}
  if(lev===3)twigs.push([pts.slice(1),v.clone()])
  const n=o.split[lev],turn=r()*6.28,s=side(v,r)
  for(let i=0;i<n;i++){
   const lead=i===0&&lev>0,at=lead?seg:Math.min(seg,Math.max(1,Math.round(seg*(lev?.45+.55*i/(n-1||1):.72+.3*r())))),ax=s.clone().applyAxisAngle(v,turn+(lev?i*2.39996:(i+.35*(r()-.5))*6.2832/n)),w=lead?.24:o.angle[lev]*(.8+.4*r())
   branch(pts[at],v.clone().applyAxisAngle(ax,w).normalize(),len*o.shrink[lev]*(.82+.36*r()),rs[at]*(lead?.86:.70),lev+1)
  }
 }
 branch(new V3(),new V3((r()-.5)*.1,1,(r()-.5)*.1).normalize(),o.trunk,o.girth,0)
 // fit to unit height and unit crown width, then hang the leaves
 let top=0,wide=[];for(const [pts] of twigs)for(const p of pts){top=Math.max(top,p.y);wide.push(Math.hypot(p.x,p.z))}wide.sort((a,b)=>a-b)
 const sy=.965/top,sx=.465/wide[wide.length*.97|0],fit=p=>{p.x*=sx;p.z*=sx;p.y*=sy;const l=Math.hypot(p.x,p.z);if(l>.47){p.x*=.47/l;p.z*=.47/l}return p}
 for(let i=0;i<wood.p.length;i+=3){const p=fit(new V3(wood.p[i],wood.p[i+1],wood.p[i+2]));wood.p[i]=p.x;wood.p[i+1]=p.y;wood.p[i+2]=p.z}
 const mid=new V3(0,o.mid,0),shape=q=>{const d=q.clone().sub(mid);return Math.hypot(d.x/.5,d.z/.5,d.y/(d.y>0?1-o.mid:o.mid-o.low))}
 const sn=q=>{const d=q.clone().sub(mid);d.y=d.y*1.5+.12;return d.normalize()},ao=q=>Math.min(1,.30+.75*Math.pow(Math.min(1,shape(q)),1.8)*(.72+.28*Math.min(1,Math.max(0,(q.y-o.low)/(1-o.low)*1.6))))
 for(const [pts,d] of twigs){const P=pts.map(p=>fit(p.clone())),dir=new V3(d.x*sx,d.y*sy,d.z*sx).normalize()
  for(let i=0;i<o.leaves;i++){const t=r()*(P.length-1),k=Math.min(P.length-2,t|0),p=P[k].clone().lerp(P[k+1],t-k),a=dir.clone().multiplyScalar(.55).add(new V3(r()-.5,(r()-.42)*.8,r()-.5).multiplyScalar(1.7)).normalize()
   const nrm=new V3((r()-.5)*o.tilt,1,(r()-.5)*o.tilt).normalize(),z=o.size*(.75+.5*r());const own=new V3(r()-.5,r()-.35,r()-.5).multiplyScalar(1.25);card(leaf,p,a,nrm,z,z,r()*3|0,q=>sn(q).add(own).normalize(),ao,.78+.44*r())}}
 return{wood:wood.geo(),leaf:leaf.geo()}
}
function growPalm(){
 const wood=new Sheet,leaf=new Sheet,r=random(3),top=new V3(.03,.86,0);let prev=null
 for(let i=0;i<=8;i++){const t=i/8,p=new V3(.03*t*t,.86*t,0),rad=.017*(1-.35*t)+(i===0?.008:0),ring=[];for(let k=0;k<=8;k++){const a=k/8*6.2832,n=new V3(Math.cos(a),0,Math.sin(a));ring.push(wood.v(p.clone().addScaledVector(n,rad),n,k/8,t*9,1))}if(prev)for(let k=0;k<8;k++)wood.i.push(prev[k],ring[k],prev[k+1],prev[k+1],ring[k],ring[k+1]);prev=ring}
 for(let f=0;f<22;f++){const a=f*2.39996,rise=1.15-1.35*(f/22),out=new V3(Math.sin(a),0,Math.cos(a)),lat=new V3(out.z,0,-out.x);let p=top.clone(),an=rise,q=null;const L=.42+.06*r(),S=6
  for(let i=0;i<=S;i++){const t=i/S,n=UP.clone().multiplyScalar(.8).addScaledVector(out,.4).normalize(),w=.115,b=[-1,1].map(s=>leaf.v(p.clone().addScaledVector(lat,s*w).addScaledVector(UP,-.035*Math.sin(t*3.1)),n,.5+(s+1)/4*.99+.002,1-t*.496-.002,.72+.28*t,.9+.2*r()));if(q)leaf.i.push(q[0],q[1],b[1],q[0],b[1],b[0]);q=b
   p=p.clone().addScaledVector(out,Math.cos(an)*L/S).addScaledVector(UP,Math.sin(an)*L/S);an-=.34+.08*r()}}
 return{wood:wood.geo(),leaf:leaf.geo()}
}
function growBush(){
 const leaf=new Sheet,r=random(12),sn=q=>new V3(q.x,q.y*.9+.25,q.z).normalize(),ao=q=>Math.min(1,.35+.7*Math.hypot(q.x,q.y*.8,q.z))
 for(let i=0;i<78;i++){const y=r(),a=i*2.4,k=Math.sqrt(1-y*y*.8)*(.35+.4*r()),p=new V3(Math.sin(a)*k*.7,y*.55,Math.cos(a)*k*.7),d=new V3(Math.sin(a)*(.6+r()*.6),.45+r()*.8,Math.cos(a)*(.6+r()*.6)).normalize();card(leaf,p,d,side(d,r),.62,.62,r()*3|0,sn,ao,.8+.4*r())}
 return{leaf:leaf.geo()}
}
const FLAT=[0,.16,.02,-.12,-.3],TALL=[0,.34,.10,-.15,-.4],KINDS=[
 // rain tree (trembesi): short trunk, wide flat-bottomed umbrella
 {seed:11,o:{trunk:.25,girth:.027,split:[6,3,3,3],angle:[1.02,.70,.75,.85],shrink:[1.22,.66,.62,.62],lift:[0,.02,.07,.10,.1],min:FLAT,mid:.56,low:.40,leaves:12,size:.098,tilt:1.0}},
 {seed:29,o:{trunk:.28,girth:.026,split:[5,3,4,3],angle:[.92,.78,.72,.85],shrink:[1.10,.68,.62,.62],lift:[0,.05,.08,.09,.1],min:FLAT,mid:.56,low:.38,leaves:10,size:.10,tilt:1.1}},
 // denser round crown
 {seed:47,o:{trunk:.34,girth:.021,split:[6,3,3,3],angle:[.74,.64,.7,.8],shrink:[.86,.68,.64,.62],lift:[0,.09,.06,.04,.03],min:TALL,mid:.60,low:.30,leaves:12,size:.118,tilt:1.7}},
 {seed:83,o:{trunk:.38,girth:.020,split:[5,4,3,3],angle:[.66,.68,.7,.8],shrink:[.80,.70,.62,.62],lift:[0,.12,.06,.04,.03],min:TALL,mid:.62,low:.32,leaves:9,size:.122,tilt:1.7}}]

const leafVertex=s=>s.replace('#include <common>','#include <common>\nattribute vec3 leaf;varying float vLeafAO,vLeafT;varying vec3 vC;').replace('#include <begin_vertex>','#include <begin_vertex>\nvLeafAO=leaf.z;vLeafT=leaf.x;\n#ifdef USE_INSTANCING\nvC=(instanceMatrix*vec4(0.,0.,0.,1.)).xyz;\n#else\nvC=vec3(0.);\n#endif')
const fadeF=(hero)=>`{float fd=smoothstep(${(NEAR-BAND).toFixed(1)},${NEAR.toFixed(1)},distance(uEye,vC));if(ign(gl_FragCoord.xy+13.)${hero?'<fd':'>=fd'})discard;}`
const leafFragment=fade=>s=>s.replace('void main() {','varying float vLeafAO,vLeafT;varying vec3 vC;\nvoid main() {').replace('#include <map_fragment>',(fade?fadeF(true):'')+'\n#include <map_fragment>\ndiffuseColor.rgb*=vLeafT*mix(vec3(.80,.90,.70),vec3(1.),vLeafAO);\n#ifdef USE_MAP\n{float l=max(0.,log2(max(length(dFdx(vMapUv)),length(dFdy(vMapUv)))*1024.));diffuseColor.a=clamp(diffuseColor.a*(1.+l*.22),0.,1.);}\n#endif').replace('#include <normal_fragment_begin>','vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;')

// Of a few seeds, keep the tree whose crown sits most evenly over its trunk.
function balanced(k){let best=null,low=9;for(let i=0;i<4;i++){const t=growTree(k.seed+i*101,k.o),p=t.leaf.attributes.position;let x=0,z=0,y=0;for(let j=0;j<p.count;j++){x+=p.getX(j);y+=p.getY(j);z+=p.getZ(j)}const s=Math.hypot(x,z)/p.count;if(s<low){low=s;best=t}}return best}

export function plantFlora({renderer,scene,model,smooth}){
 const group=new T.Group();group.name='Flora';scene.add(group)
 const map=sprays(),kinds=KINDS.map(balanced),palm=growPalm(),bush=growBush()
 const leafMat=(fade,side=T.DoubleSide)=>patch(new T.MeshStandardMaterial({map,alphaTest:.42,alphaToCoverage:smooth,side,roughness:.72,color:'#cfd8b4'}),{FOLIAGE:1,...(fade?{FADE:1}:{})},{vertex:leafVertex,fragment:leafFragment(fade)})
 const barkMat=fade=>patch(new T.MeshStandardMaterial({color:'#6f6353',roughness:.95}),{BARK:1,...(fade?{FADE:1}:{})},{vertex:leafVertex,fragment:s=>s.replace('void main() {','varying float vLeafAO,vLeafT;varying vec3 vC;\nvoid main() {').replace('#include <color_fragment>',(fade?fadeF(true):'')+'\n{float g=texture2D(uNoise,vec2(vWPos.x+vWPos.z,vWPos.y*.16)*.9).r;diffuseColor.rgb*=.55+.95*g;}')})
 const depth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,map,alphaTest:.42,side:T.DoubleSide})
 const LF=leafMat(true),BF=barkMat(true),L0=leafMat(false),B0=barkMat(false)
 const P=model.getObjectByName('Flora_plants'),H=model.getObjectByName('Flora_hedges')
 const pos=P.geometry.attributes.position,att=P.geometry.attributes.__plant,trees=[],palms=[],bushes=[]
 for(let i=0;i<pos.count;i++){const t={x:pos.getX(i),y:pos.getY(i),z:pos.getZ(i),h:att.getX(i),r:att.getY(i),k:att.getZ(i)},s=Math.abs(Math.sin(t.x*12.9898+t.z*78.233)*43758.5453)%1;t.s=s;t.rot=s*6.2832;(t.k===2?palms:t.k===3?bushes:trees).push(t);if(t.k<2)t.v=t.k*2+(s*17%1>.5?1:0)}
 const tint=(t,c)=>{const a=t.s*7.31%1,b=t.s*3.17%1;return c.setRGB(.58+.34*a,.74+.18*b+.05*a,.50+.24*b)}
 const M=new T.Matrix4(),Q=new T.Quaternion(),p=new V3,s=new V3,C=new T.Color
 const inst=(geo,mat,list,o)=>{const m=new T.InstancedMesh(geo,mat,Math.max(1,list.length));list.forEach((t,i)=>{m.setMatrixAt(i,M.compose(p.set(t.x,t.y,t.z),Q.setFromAxisAngle(UP,t.rot),s.set(...o(t))));m.setColorAt(i,tint(t,C))});m.count=list.length;m.frustumCulled=false;m.raycast=()=>{};m.castShadow=m.receiveShadow=true;group.add(m);return m}
 // ---- palms and shrubs stay geometry at every distance
 inst(palm.wood,B0,palms,t=>[t.r/.42,t.h,t.r/.42]);inst(palm.leaf,L0,palms,t=>[t.r/.42,t.h,t.r/.42]).customDepthMaterial=depth
 inst(bush.leaf,L0,bushes,t=>[t.r,t.h,t.r]).customDepthMaterial=depth
 // ---- clipped hedges: a dark core with sprays on its faces
 if(H){const h=new Sheet,r=random(21),hp=H.geometry.attributes.position,he=H.geometry.attributes.__hedge,hs=H.geometry.attributes.__size,cores=[]
  for(let i=0;i<hp.count;i++){const a=new V3().fromBufferAttribute(hp,i),b=new V3(he.getX(i),he.getY(i),he.getZ(i)),w=he.getW(i),t=hs.getX(i),L=a.distanceTo(b),d=b.clone().sub(a).normalize(),x=new V3().crossVectors(d,UP).normalize(),n0=L*(w+2*t)*30|0
   const g=new T.BoxGeometry(L,t*.86,w*.84);g.rotateY(-Math.atan2(d.z,d.x));g.translate((a.x+b.x)/2,(a.y+b.y)/2-t*.02,(a.z+b.z)/2);cores.push(g)
   for(let j=0;j<n0;j++){const f=r()*(w+2*t),o=a.clone().addScaledVector(d,r()*L);let nn;if(f<w){nn=UP;o.addScaledVector(x,(f/w-.5)*w*.9).y+=t*.40}else{const sg=f<w+t?1:-1;nn=x.clone().multiplyScalar(sg);o.addScaledVector(nn,w*.40).y+=(r()-.5)*t*.94}
    const dir=nn.clone().multiplyScalar(.6).add(new V3(r()-.5,r()-.2,r()-.5)).normalize();card(h,o,dir,side(dir,r),.27,.24,r()*3|0,()=>nn.clone().addScaledVector(UP,.35).normalize(),()=>.62+.38*r(),.7+.45*r())}}
  const core=new T.Mesh(mergeGeometries(cores),patch(new T.MeshStandardMaterial({color:'#2f4220',roughness:1}))),lv=new T.Mesh(h.geo(),leafMat(false));lv.material.color.set('#a9bd84');lv.customDepthMaterial=depth;for(const m of [core,lv]){m.castShadow=m.receiveShadow=true;m.raycast=()=>{};group.add(m)}}
 P.removeFromParent();H?.removeFromParent()

 // ---- photograph every tree shape from 8 sides and 4 heights
 const atlas=new T.WebGLRenderTarget(CELL*AZ,CELL*EL*kinds.length,{count:2,samples:4,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter,magFilter:T.LinearFilter,anisotropy:4})
 const photograph=()=>{const sc=new T.Scene,cam=new T.OrthographicCamera(-HALF,HALF,HALF,-HALF,.1,10)
  const mk=isLeaf=>new T.ShaderMaterial({side:T.DoubleSide,uniforms:{map:{value:map}},vertexShader:'attribute vec3 leaf;varying vec3 n,l;varying vec2 u;void main(){n=normal;l=leaf;u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
   fragmentShader:'layout(location=1) out highp vec4 o1;varying vec3 n,l;varying vec2 u;uniform sampler2D map;void main(){vec4 c='+(isLeaf?'texture2D(map,u,-.6);if(c.a<.4)discard;c.rgb*=vec3(.624,.687,.456)*l.x*mix(vec3(.80,.90,.70),vec3(1.),l.z)':'vec4(.157,.124,.087,1.)')+';gl_FragColor=vec4(sqrt(c.rgb),1.);o1=vec4(normalize(n)*.5+.5,1.);o1.a=l.z;}'})
  const lm=mk(true),wm=mk(false),col=renderer.getClearColor(new T.Color),al=renderer.getClearAlpha(),auto=renderer.autoClear
  renderer.setRenderTarget(atlas);renderer.setClearColor(0,0);renderer.clear();renderer.autoClear=false;atlas.scissorTest=true
  kinds.forEach((k,v)=>{sc.clear();sc.add(new T.Mesh(k.wood,wm),new T.Mesh(k.leaf,lm))
   for(let e=0;e<EL;e++)for(let a=0;a<AZ;a++){const az=a/AZ*Math.PI*2,el=e/(EL-1)*Math.PI/2,B=new V3(Math.sin(az)*Math.cos(el),Math.sin(el),Math.cos(az)*Math.cos(el)),R=new V3(Math.cos(az),0,-Math.sin(az)),W=new V3().crossVectors(B,R)
    cam.matrixAutoUpdate=false;cam.matrix.makeBasis(R,W,B).setPosition(B.clone().multiplyScalar(4).add(new V3(0,.5,0)));cam.matrixWorldNeedsUpdate=true
    atlas.viewport.set(a*CELL,(v*EL+e)*CELL,CELL,CELL);atlas.scissor.copy(atlas.viewport);renderer.setRenderTarget(atlas);renderer.render(sc,cam)}})
  atlas.scissorTest=false;atlas.viewport.set(0,0,atlas.width,atlas.height);renderer.autoClear=auto;renderer.setClearColor(col,al);renderer.setRenderTarget(null)}
 photograph()
 // ---- one quad per far tree, turned to whoever looks: the eye, the sun or the mirror
 const ig=new T.InstancedBufferGeometry;ig.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3));ig.setAttribute('normal',new T.Float32BufferAttribute([0,1,0,0,1,0,0,1,0,0,1,0],3));ig.setIndex([0,1,2,0,2,3])
 const iA=new Float32Array(trees.length*4),iB=new Float32Array(trees.length*4),iC=new Float32Array(trees.length*3)
 trees.forEach((t,i)=>{iA.set([t.x,t.y,t.z,t.h],4*i);iB.set([t.r,t.v,t.rot,t.s],4*i);tint(t,C).toArray(iC,3*i)})
 ig.setAttribute('iA',new T.InstancedBufferAttribute(iA,4));ig.setAttribute('iB',new T.InstancedBufferAttribute(iB,4));ig.setAttribute('iC',new T.InstancedBufferAttribute(iC,3));ig.instanceCount=trees.length
 const face=`
attribute vec4 iA,iB;attribute vec3 iC;varying vec2 vA,vB;varying float vE;varying vec3 vTone,vC;varying vec2 vSpin;
vec3 place(){
 vec3 c=vec3(iA.x,iA.y+iA.w*.5,iA.z),eye=-(transpose(mat3(viewMatrix))*viewMatrix[3].xyz);
 vec3 B=projectionMatrix[2][3]!=0.?normalize(eye-c):vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2]);
 float sE=clamp(B.y,0.,1.),el=asin(sE),cE=cos(el);vec2 hz=length(B.xz)>.002?normalize(B.xz):vec2(0.,1.);float az=atan(hz.x,hz.y);
 vec3 R=vec3(hz.y,0.,-hz.x),W=cross(vec3(hz.x*cE,sE,hz.y*cE),R);
 float f=mod(floor((az-iB.z)/6.2831853*${AZ}.+.5),${AZ}.),e=el/1.5707963*${EL-1}.,e0=min(floor(e),${EL-2}.);vE=smoothstep(.25,.75,e-e0);
 vec2 g=vec2(${AZ}.,${EL*kinds.length}.),q=position.xy*.5+.5;vA=(vec2(f,iB.y*${EL}.+e0)+q)/g;vB=(vec2(f,iB.y*${EL}.+e0+1.)+q)/g;
 float turn=az-f/${AZ}.*6.2831853;vSpin=vec2(cos(turn),sin(turn));vTone=iC;vC=iA.xyz;
 return c+R*position.x*${HALF}*2.*iB.x+W*position.y*${HALF}*length(vec2(iA.w*cE,2.*iB.x*sE));
}`
 const look=`varying vec2 vA,vB;varying float vE;varying vec3 vTone,vC;varying vec2 vSpin;uniform sampler2D tA,tN;
vec4 pick(sampler2D t){vec2 z=vec2(${CELL*AZ}.,${CELL*EL*kinds.length}.);float l=clamp(log2(max(length(dFdx(vA*z)),length(dFdy(vA*z)))),0.,4.);return vE<.001?textureLod(t,vA,l):vE>.999?textureLod(t,vB,l):mix(textureLod(t,vA,l),textureLod(t,vB,l),vE);}`
 const iu={tA:{value:atlas.textures[0]},tN:{value:atlas.textures[1]}}
 const im=patch(new T.MeshStandardMaterial({roughness:.8,alphaToCoverage:smooth}),{FOLIAGE:1,IMPOSTOR:1},{uniforms:iu,
  vertex:s=>s.replace('#include <common>','#include <common>\nuniform vec3 uSun;'+face).replace('#include <begin_vertex>','vec3 transformed=place();').replace('#include <shadowmap_vertex>',
   // Shadows on a flat picture: look them up beside the crown, towards the sun, so that the tree does not shade itself.
   'worldPosition=vec4(vec3(iA.x,iA.y+iA.w*.62,iA.z)+uSun*max(iB.x,iA.w*.4)*1.15+(transformed-vec3(iA.x,iA.y+iA.w*.5,iA.z))*.55,1.);\n#include <shadowmap_vertex>'),
  fragment:s=>s.replace('void main() {',look+'\nfloat vLeafAO=1.;\nvoid main() {').replace('#include <map_fragment>',fadeF(false)+`vec4 A=pick(tA),NN=pick(tN);if(A.a<.02)discard;
 float al=clamp((A.a-.42)/max(fwidth(A.a),.02)+.5,0.,1.);
#ifdef ALPHA_TO_COVERAGE
 if(al<.02)discard;
#else
 if(al<.5)discard;
#endif

 vec3 co=A.rgb/A.a;diffuseColor=vec4(co*co*vTone*vec3(.80,.84,.80),al);vLeafAO=NN.a/A.a;`).replace('#include <normal_fragment_begin>','vec3 wn=normalize(NN.rgb/A.a*2.-1.);wn=vec3(wn.x*vSpin.x+wn.z*vSpin.y,wn.y,wn.z*vSpin.x-wn.x*vSpin.y);vec3 normal=normalize((viewMatrix*vec4(wn,0.)).xyz);vec3 nonPerturbedNormal=normal;')})
 const far=new T.Mesh(ig,im);far.name='Trees_far';far.frustumCulled=false;far.raycast=()=>{};far.castShadow=far.receiveShadow=true
 // near trees cast their real shadow into the near map (its projection is narrower than the district one)
 far.customDepthMaterial=new T.ShaderMaterial({uniforms:{...iu,uEye:U.uEye},vertexShader:'uniform vec3 uEye;'+face+`void main(){vec3 p=place();gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);if(projectionMatrix[0][0]>.0026&&distance(uEye,iA.xyz)<${(NEAR-BAND/2).toFixed(1)})gl_Position=vec4(9.);}`,
  fragmentShader:'#include <packing>\n'+look+'void main(){if(pick(tA).a<.42)discard;gl_FragColor=packDepthToRGBA(gl_FragCoord.z);}'})
 group.add(far)
 const heroes=kinds.map(k=>[inst(k.wood,BF,[],0),inst(k.leaf,LF,[],0)].map((m,i)=>{const n=new T.InstancedMesh(m.geometry,m.material,HEROES);n.setColorAt(0,C.set('#fff'));n.count=0;n.frustumCulled=false;n.raycast=()=>{};n.castShadow=n.receiveShadow=true;if(i)n.customDepthMaterial=depth;m.removeFromParent();group.add(n);return n}))

 // ---- blades of grass around the camera, only where the painted ground is green
 const lawn=(()=>{
  const X0=-344,Z0=-344,N=1376,S=.5,hgt=new Float32Array(N*N).fill(-99)
  for(const name of ['Campus_landscape','Flag_lawn','Parking_tree_beds'])model.getObjectByName(name)?.traverse(o=>{if(!o.isMesh)return;const a=o.geometry.attributes.position,ix=o.geometry.index
   for(let i=0;i<ix.count;i+=3){const v=[0,1,2].map(k=>[(a.getX(ix.getX(i+k))-X0)/S,(a.getZ(ix.getX(i+k))-Z0)/S,a.getY(ix.getX(i+k))]),[A,B,D]=v,det=(B[0]-A[0])*(D[1]-A[1])-(D[0]-A[0])*(B[1]-A[1]);if(Math.abs(det)<1e-9)continue
    for(let z=Math.max(0,Math.ceil(Math.min(A[1],B[1],D[1])));z<=Math.min(N-1,Math.max(A[1],B[1],D[1]));z++)for(let x=Math.max(0,Math.ceil(Math.min(A[0],B[0],D[0])));x<=Math.min(N-1,Math.max(A[0],B[0],D[0]));x++){const s=((x-A[0])*(D[1]-A[1])-(D[0]-A[0])*(z-A[1]))/det,t=((B[0]-A[0])*(z-A[1])-(x-A[0])*(B[1]-A[1]))/det;if(s>=-.001&&t>=-.001&&s+t<=1.001)hgt[x+z*N]=A[2]+s*(B[2]-A[2])+t*(D[2]-A[2])}}})
  let px=null,pw=0;const gm=model.getObjectByName('Campus_landscape'),im=(gm.isMesh?gm:gm.children[0]).material.map?.image;if(im){const c=document.createElement('canvas');pw=c.width=c.height=1024;const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(im,0,0,pw,pw);px=g.getImageData(0,0,pw,pw).data}
  const MAX=15000,geo=new T.PlaneGeometry(1,1).translate(0,.5,0);geo.setAttribute('normal',new T.Float32BufferAttribute([0,1,0,0,1,0,0,1,0,0,1,0],3))
  const mat=patch(new T.MeshStandardMaterial({map:grassCard(),alphaTest:.35,alphaToCoverage:smooth,side:T.DoubleSide,roughness:.85}),{FOLIAGE:1,GRASS:1},{fragment:s=>s.replace('void main() {','float vLeafAO=.9;\nvoid main() {').replace('#include <normal_fragment_begin>','vec3 normal=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz);vec3 nonPerturbedNormal=normal;')})
  const m=new T.InstancedMesh(geo,mat,MAX);m.count=0;m.setColorAt(0,C);m.frustumCulled=false;m.raycast=()=>{};m.receiveShadow=true;group.add(m);let at=null
  return cam=>{
   const y=cam.isOrthographicCamera?999:cam.position.y;if(y>26){if(m.count){m.count=0;at=null;return true}return false}
   if(at&&at.distanceTo(cam.position)<3.5)return false;at=cam.position.clone();let n=0;const R=34,st=.36,h=(a,b)=>{let q=Math.sin(a*127.1+b*311.7)*43758.5453;return q-Math.floor(q)}
   for(let i=Math.ceil((at.x-R)/st);i*st<at.x+R&&n<MAX;i++)for(let j=Math.ceil((at.z-R)/st);j*st<at.z+R&&n<MAX;j++){const a=h(i,j),b=h(j+31,i-17),x=(i+a)*st,z=(j+b)*st,d=Math.hypot(x-at.x,z-at.z);if(d>R||h(i+7,j+3)>Math.min(1,1.35-d/R*1.25))continue
    const u=Math.round((x-X0)/S),v=Math.round((z-Z0)/S),q=u+v*N;if(u<1||v<1||u>=N-1||v>=N-1)continue;const g=hgt[q];if(g<-90||hgt[q-1]<-90||hgt[q+1]<-90||hgt[q-N]<-90||hgt[q+N]<-90)continue
    if(px){const k=4*((x-X0)/688*pw|0)+4*pw*((z-Z0)/688*pw|0),r=px[k],e=px[k+1],l=px[k+2];if(e<Math.max(r,l)+3)continue;C.setRGB(r/255,e/255,l/255,T.SRGBColorSpace).multiplyScalar(2.1)}else C.set('#a9c27a')
    const w=.42+.3*a,t=.10+.13*b*b+.04*a;m.setMatrixAt(n,M.compose(p.set(x,g-.01,z),Q.setFromAxisAngle(UP,h(i,j+5)*6.28),s.set(w,t,w)));m.setColorAt(n++,C)}
   m.count=n;m.instanceMatrix.needsUpdate=true;m.instanceColor.needsUpdate=true;return true}
 })()
 // ---- choose the near trees
 let seen=null
 return{group,solids:[far],trees,atlas,photograph,
  plain(){group.traverse(o=>{if(o.material?.alphaToCoverage){o.material.alphaToCoverage=false;o.material.needsUpdate=true}})},   // the canvas itself has no multisampling
  
  update(cam){
   let changed=false
   const e=cam.isOrthographicCamera?null:cam.position
   if(!e){if(seen!=='none'){heroes.flat().forEach(m=>m.count=0);seen='none';changed=true}}
   else if(!seen||seen==='none'||seen.distanceTo(e)>2){
    seen=e.clone();const near=[];for(const t of trees){const d=(t.x-e.x)**2+(t.y-e.y)**2+(t.z-e.z)**2;if(d<NEAR*NEAR)near.push([d,t])}near.sort((a,b)=>a[0]-b[0])
    const n=heroes.map(()=>0);for(const [,t] of near){const v=t.v;if(n[v]>=HEROES)continue;M.compose(p.set(t.x,t.y,t.z),Q.setFromAxisAngle(UP,t.rot),s.set(2*t.r,t.h,2*t.r));for(const m of heroes[v])m.setMatrixAt(n[v],M);heroes[v][1].setColorAt(n[v],tint(t,C));heroes[v][0].setColorAt(n[v],C.setScalar(.8+.4*t.s));n[v]++}
    heroes.forEach((h,v)=>h.forEach(m=>{m.count=n[v];m.instanceMatrix.needsUpdate=true;m.instanceColor.needsUpdate=true}));changed=near.length>0
   }
   lawn(cam);return changed
  }}
}
