import {grade} from './profile.mjs'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js'
const $=s=>document.getElementById(s),el=$('map'),V=T.Vector3,vec=(...x)=>new V(...x),deg=Math.PI/180,clamp=T.MathUtils.clamp
const shapes={
fly:'M21 3 3 11l8 2 2 8z M11 13 21 3',orbit:'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M6 7C2 5 1 8 4 12c4 6 14 10 17 7s-3-10-8-13L9 4',
plan:'M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2zM9 3v16m6-14v16',layers:'m2 7 10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',lens:'M3 6h18v12H3zM8 6l1-2h6l1 2M12 9a3 3 0 1 0 0 6 3 3 0 1 0 0-6',
plus:'M5 12h14M12 5v14',minus:'M5 12h14',reset:'M3 4v6h6M3 10a9 9 0 1 1 2 8',close:'M5 5l14 14M5 19 19 5',hide:'M3 9V3h6M15 3h6v6M21 15v6h-6M9 21H3v-6',
help:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M9 9a3 3 0 1 1 4.5 2.6Q12 12 12 14M12 17h.01',
sun:'M17 12a5 5 0 1 0-10 0 5 5 0 1 0 10 0M12 1v2M12 21v2M1 12h2M21 12h2M4 4l1.5 1.5m13 13L20 20M4 20l1.5-1.5m13-13L20 4',
pin:'M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 0 1 16 0M15 10a3 3 0 1 0-6 0 3 3 0 0 0 6 0',
up:'m6 14 6-6 6 6',save:'M5 4a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v17l-7-4-7 4zM9 10h6M12 7v6',
speed:'M3 18a10 10 0 1 1 18 0H3zM12 14l4-6M13 14a1 1 0 1 1-2 0 1 1 0 0 1 2 0',alt:'M2 19l7-13 4 7 3-4 6 10zM7 10h4',
focus:'M3 9V3h6M15 3h6v6M21 15v6h-6M9 21H3v-6M16 12a4 4 0 1 0-8 0 4 4 0 1 0 8 0',down:'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5'}
const ico=(key,size=18)=>'<svg aria-hidden="true" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+shapes[key]+'"/></svg>'
function button(id,key,text,title){return '<button id="'+id+'" class="'+(text?'':'square')+'" title="'+title+'" aria-label="'+title+'">'+ico(key)+(text?'<span>'+text+'</span>':'')+'</button>'}
const div='<div class="div"></div>',hr='<div class="hr"></div>'
$('nav').innerHTML=button('fly','fly','Free fly','Free fly · 1')+button('orbit','orbit','Orbit','Orbit · 2')+button('plan','plan','Plan','Top view · 3')
$('actions').innerHTML=button('layers','layers','Layers','Layers')+button('lens','sun','','Light and lens')+div+button('snap','lens','Capture','Export a PNG')+button('help','help','','Controls · ?')
$('rail').innerHTML='<button id="direction" title="Face north">N<svg id="needle" viewBox="0 0 32 32" width="30" height="30"><path fill="#9aafad" d="M16 30 9 16l7-4 7 4z"/><path fill="#00675c" d="M16 2 9 20l7-4 7 4z"/></svg></button>'+hr+button('in','plus','','Move closer')+button('out','minus','','Move back')+hr+button('reset','reset','','Campus overview · R')+button('hide','hide','','Hide interface · H to restore')
$('dock').innerHTML='<button id="places">'+ico('pin')+'<span id="location">Campus overview</span>'+ico('up',15)+'</button>'+div+button('bookmark','save','','Save this view · B')+button('focus','focus','','Focus on selection · F')
$('data').innerHTML='<div>'+ico('alt',16)+'<span id="height"></span></div>'+div+'<div>'+ico('speed',16)+'<span id="speed"></span></div>'
const renderer=new T.WebGLRenderer({canvas:el,antialias:true,powerPreference:'high-performance',alpha:false})
renderer.toneMapping=T.NeutralToneMapping;renderer.toneMappingExposure=1.02;renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.shadowMap.autoUpdate=false
const scene=new T.Scene(),cam=new T.PerspectiveCamera(37,1,.2,4000),ortho=new T.OrthographicCamera(-1,1,1,-1,.5,3000)
cam.rotation.order='YXZ'
const sun=new T.DirectionalLight(0xfff1d9,2.05),sky=new T.HemisphereLight(0xf6fdff,0xc4c2ab,1.33)
sun.castShadow=true;sun.target.position.set(0,0,-69);scene.add(sun,sun.target,sky)
Object.assign(sun.shadow.camera,{left:-310,right:310,top:285,bottom:-285,near:10,far:1120});sun.shadow.camera.updateProjectionMatrix()
sun.shadow.mapSize.setScalar(Math.min(4096,renderer.capabilities.maxTextureSize));sun.shadow.bias=-.000075;sun.shadow.normalBias=.12
const pm=new T.PMREMGenerator(renderer);scene.environment=pm.fromScene(new RoomEnvironment(),.04).texture;scene.environmentIntensity=.23;pm.dispose()
const bg=new T.Mesh(new T.SphereGeometry(2000,32,24),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,vertexShader:'varying vec3 n;void main(){n=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying vec3 n; void main(){gl_FragColor=vec4(mix(vec3(.799,.871,.863),vec3(.18,.51,.80),smoothstep(.0,.79,normalize(n).y)),1.);\n#include <colorspace_fragment>\n}'}))
scene.add(bg);scene.background=new T.Color('#e7f0ef');scene.fog=new T.Fog('#e7f0ef',460,1090)
const floor=new T.Mesh(new T.PlaneGeometry(9000,9000),new T.MeshStandardMaterial({color:'#b3bf94'}));floor.rotation.x=-Math.PI/2;floor.position.y=-1.9;floor.receiveShadow=true;scene.add(floor)
let camera=cam,model,controls,mode='fly',moving=false,dirty=true,focus=vec(0,5,-74),selected=null,anim=null,opened='',clean=false,hintTimer,views=[],targetName='Campus overview',ready=false
let cfg={groundOnly:false,openGate:false,openPaddock:true,labels:true,trees:true,context:true,vehicles:true,shadows:true,compare:false,mini:true,fov:37,speed:18,az:135,el:52}
const layers={trees:[],context:[],vehicles:[]},keys=new Set()
let places=[
 ['Campus overview',[-184,329,361],[-6,5,-75],37],
 ['Isometric',[-390,394,318],[0,4,-72],39,'iso'],
 ['Toll road frontage',[-36,74,-479],[-56,20,-175],39],
 ['Gate 1',[-250,2.7,-90.5],[-232,3.76,-89.4],56],
 ['Garden entrance',[-173.7,2.04,-88.9],[-161,2.05,-86.9],57],
 ['C & MYC',[-131,2.5,-96],[-122,3.3,-111],63],
 ['Court walkway',[-90.6,1.91,-115],[-89.5,2.23,-139],70],
 ['UPH College',[-92.31,1.92,-138.85],[-87.13,2.09,-146.34],70],
 ['Building D',[-31.5,9.2,-94.75],[13,14.8,-94.4],56],
 ['Flag garden',[-23,11,-76],[1,3,-66],59],
 ['Paddock',[-134,2.45,-186],[-78,2.6,-186],68],
 ['Annex & F',[84,52,-75],[28,20,-162],58],
 ['Pool deck',[37,7.8,-135],[3,2.2,-142],61],
 ['Field & stand',[62,44,-38],[160,3,-56],55],
 ['Gate 2 parking',[-70,55,122],[-76,3,7],59],
 ['Parking beside D',[-9.5,2.4,2],[-10,2.55,-52],66],
 ['Eagle garden',[-78.2,1.88,-84.1],[-70,2.16,-86.9],47],
 ['College lobby',[-93.34,1.82,-160.76],[-89.36,2.26,-162.84],67],
 ['Food Junction',[-89.4,1.87,-131],[-99,2.08,-127],67],
 ['Garden fork',[-87,2.04,-85.3],[-60,2.04,-85.4],60],
 ['Pedestrian gate',[-238.8,1.77,-98.4],[-231,2.18,-99.15],72],
 ['Gate 2',[-183,1.9,43.5],[-163,3,52.2],74],
 ['Basketball court',[-84.02,2.47,-121.27],[-69,3.47,-135.3],64],
 ['B promenade',[-154.6,1.9,38.9],[-172,2.2,38.6],72],
 ['Drive and garden steps',[-179.6,2.3,-91.6],[-164,1.02,-86.8],53],
 ['Gate 2 exit',[-131,2,61],[-150,2.9,59.6],62],
 ['D parking loop',[20,34,9],[20,0,-29],56],
 ['Pool to F', [53.92,2.54,-134.1],[46.87,2.12,-158.56],66],
 ['Bazaar terrace',[-47,1.52,-24.3],[-55,1.43,-48],59],
 ['B brick walk',[-70.64,1.95,-14.82],[-70.64,1.84,-43.6],62],
 ['G crossing',[140.85,2.04,-138.25],[165.4,1.45,-125.67],65],
 ['Track bank',[74,3.6,-62],[96,0,-85],66],
 ['South drive',[-89.1,2.3,47.87],[-126,2.55,47.52],58],
 ['D service road',[56.02,2.18,-75.68],[57.46,1.26,-104.8],68],
 ['D drive and flag terrace',[21.1,15.4,-33],[-6.1,2.4,-56],64],
 ['Paddock sign',[-48,6.5,-224],[-48,5.7,-197],46],
 ['Paddock underpass',[-175.25,1.82,-201.15],[-175.63,1.82,-183.2],58],
 ['Paddock portals',[-164.52,2.06,-200.34],[-194,1.78,-196.31],46],
 ['C drive to Paddock',[-175.93,2.55,-141],[-175.68,3.27,-185],46],
 ['C facing Paddock',[-174.69,2.16,-172.42],[-163.19,11.234,-150.64],61],
 ['C entrance canopy',[-173.57,2.14,-109.2],[-162.79,3.42,-115.26],61],
 ['C glass roof detail',[-169.49,1.94,-110.87],[-162.1,5.94,-113.57],74],
 ['Global Campus sign edge',[-63.6,10.23,-211.32],[-48.29,6.06,-197.42],37],
 ['Paddock gate lanes',[-192.44,1.87,-199.46],[-203.71,2.1,-199.28],47],
 ['C entrance and cross',[-168.16,2.69,-111.012],[-162.2,2.648,-116.358],53],
 ['C vestibule',[-162.321,2.02,-112.374],[-162.48,2.273,-118.56],57],
 ['Paddock parking barrier',[-181.131,3.76,-221.968],[-161.07,3.204,-198.399],48],
 ['Garden university sign',[-176.3,2.61,-86.9],[-161.93,1.74,-86.9],41],
 ['Basketball university signs',[-64.109,4.788,-144.149],[-64.174,5.572,-155.62],40],
 ['Pool walk and balconies',[50.34,3.11,-134.751],[18.971,4.512,-146.64],43],
 ['Poolside walkway',[39.619,2.499,-152.63],[10.1,2.944,-151.15],60],
 ['Annex lower balcony',[36.684,5.52,-156.08],[22,5.54,-154.64],72],
 ['Annex upper balcony',[35.378,9.292,-156.345],[22.647,9.077,-154.648],72],
 ['C square corner',[-178.672,9.91,-169.749],[-162.232,12.921,-150.57],61],
 ['Basketball court frontage',[-72.442,2.317,-130.06],[-64.231,4.965,-155.593],42],
 ['North-up plan',[0,600,-70],[0,0,-70],37,'plan'],
 ['Lippo Karawaci district',[-420,620,980],[-150,0,-120],46],
 ['Imperial Klub Golf and lakes',[-250,150,120],[-800,0,560],50],
 ['Supermall Karawaci',[-690,88,120],[-575,6,-75],54],
 ['Supermall north entrance',[-560,38,-290],[-558,12,-150],58],
 ['Supermall east lobby',[-316,3.2,-104],[-356,8.4,-122],64],
 ['MaxxBox Lippo Village',[-528,12,6],[-562,8,56],66],
 ['Ace Padel Club',[-672,19,68],[-648,1,122],56],
 ['Ace Padel courts',[-651.5,2.9,120],[-648,1.2,150],78],
 ['Rally Point Courts',[-478,9,70],[-500,5,112],56],
 ['Rally Point courts inside',[-503.8,5.2,97.6],[-498.5,1.5,130],72],
 ['Toll road and woods',[330,90,-330],[-120,0,-520],55],
 ['Situ Kelapa Dua',[250,120,180],[650,0,560],52],
 ['Dirt road and vegetable plots',[330,70,190],[215,0,10],55],
 ['District plan',[-120,600,-40],[-120,0,-40],37,'plan',.16],
 ['Gate 2 sign',[-168.4,1.9,38.6],[-162.8,1.8,32.3],56]
]
for(let v of places)if(v[1][1]<8){
 let d=grade(v[1][0],v[1][2]);v[1][1]+=d;v[2][1]+=d
}
let markers=[
 ['D',26,33,-94],['F',71,54,-165],['E',-54,23,-171],['C',-149,31,-152],['B',-121,23,-23],['A',-207,67,-55],['G · Dormitory',206,35,-136],['MYC',-110,20,-132],['Annex',9,32,-165],['Paddock',-94,11,-192],['Hope',-152,16,-62],['Gym',-10,14,-128],['Basketball',-57,14,-131],['Pool',21,1,-139,1],['Soccer field',124,1,-46,1],['Grandstand',176,13,-49],['Futsal',210,12,-72],['Flag garden',-4,2,-69,1],['Bazaar',-42,1,-20,1],['Parking D',20,1,-26,1],['Gate 1',-231,7,-90,1],['Gate 2',-165,6.2,48.2,1],['Menara Matahari',-206,115,0,2],['Dynaplast',-211,68,-123,2],['Golf Karawaci',-229,87,124,2],['UPH College',-87,3.5,-145,1],['Eagle',-70,4.5,-86.97,1],['Lobby',-89.6,3.61,-162.6,1],['Food Junction',-97,3.3,-127,1],
 // Landmarks beyond the campus. The last value is the viewing distance used when a label is clicked.
 ['Supermall Karawaci',-568,38,-120,2,330],['U Residence',-379,162,-88,2,330],['MaxxBox Lippo Village',-566,25,112,2,190],['Ace Padel Club',-651,15,138,2,110],['Rally Point Courts',-499,16,124,2,100],['Benton Junction',-319,17,-63,2,150],['Menara CIMB Niaga',-312,86,-180,2,230],['Imperial Klub Golf',-757,5,694,2,420],['Amartapura',-15,170,411,2,420],['Fairview & Hillcrest',-1144,170,-39,2,420],['Siloam Hospital',-1535,34,12,2,300],['Jakarta–Merak toll road',-172,9,-501,2,260],['Situ Kelapa Dua',679,4,544,2,380],['Universitas Gunadarma',559,38,73,2,220]]
let spots=markers.map(([name,x,y,z,type=0,far=0],i)=>{
 let b=document.createElement('button');b.className='pin '+(type===1?'area':!type?'main':'');b.textContent=name;b.title='Focus on '+name;b.hidden=true
 let item={name,pos:vec(x,y,z),type,far,b,w:Math.max(28,name.length*7.4+15)}
 b.onclick=()=>lookAt(item);$('pins').append(b);return item
})
function note(m){clearTimeout(hintTimer);$('toast').textContent=m;$('toast').hidden=false;hintTimer=setTimeout(()=>$('toast').hidden=true,2800)}
function title(s){targetName=s;$('location').textContent=s}
function size(){const a=innerWidth/innerHeight;renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.setSize(innerWidth,innerHeight,false);cam.aspect=a;ortho.left=-160*a;ortho.right=160*a;ortho.top=160;ortho.bottom=-160;cam.updateProjectionMatrix();ortho.updateProjectionMatrix();dirty=true}
window.addEventListener('resize',size);size()
function light(){
 let a=cfg.az*deg,b=cfg.el*deg;sun.position.set(590*Math.sin(a)*Math.cos(b),590*Math.sin(b),-69-590*Math.cos(a)*Math.cos(b))
 sun.intensity=1.05+Math.sin(b)*1.13;sun.color.set(cfg.el<29?0xffd6a0:0xffefd6)
 sun.castShadow=cfg.shadows;renderer.shadowMap.needsUpdate=true;dirty=true
}
let reviewNodes=[],booms=[],paddockArms=[]
function apply(){
 for(let [name,nodes] of Object.entries(layers))for(let n of nodes)n.visible=cfg[name]
 for(let n of reviewNodes)n.visible=!cfg.groundOnly
 if(cfg.groundOnly)for(let l of Object.values(layers))for(let n of l)n.visible=false
 paddockArms.forEach((g,i)=>g.rotation.x=cfg.openPaddock?(i===0?1:-1)*1.464:0)
 model.getObjectByName('Paddock_red').scale.setScalar(cfg.openPaddock?.00001:1)
 model.getObjectByName('Paddock_green').scale.setScalar(cfg.openPaddock?1:.00001)
 booms.forEach(g=>g.rotation.x=cfg.openGate?(g.name.endsWith('_A')?1:-1)*1.414:0)
 $('mini').hidden=!cfg.mini;cam.fov=cfg.fov;cam.updateProjectionMatrix()
 if(model){
 let node=n=>model.getObjectByName(n)
 for(let n of ['bldg_f','F_detail'])node(n).scale.y=cfg.compare?20/13:1
 for(let n of ['bldg_x_8floor','Annex_detail'])node(n).scale.y=cfg.compare?5/8:1
 spots[1].pos.y=cfg.compare?83:54;spots[8].pos.y=cfg.compare?21:32
 }
 light()
}
function setMode(m){
 if(controls){controls.dispose();controls=null}
 keys.clear();anim=null
 const old=mode;mode=m;camera=(m==='plan'||m==='iso')?ortho:cam
 if(m==='iso'){ortho.up.set(0,1,0);ortho.position.copy(focus).add(vec(-390,390,390));ortho.lookAt(focus);ortho.zoom=Math.min(.8,.505*cam.aspect);ortho.updateProjectionMatrix()}else if(m==='plan'){
 ortho.position.set(focus.x,600,focus.z);ortho.up.set(-Math.sin(19*deg),0,-Math.cos(19*deg));ortho.lookAt(focus.x,0,focus.z);focus.y=0;ortho.zoom=Math.min(.72,.57*cam.aspect);ortho.updateProjectionMatrix()
 }else if(old==='plan'||old==='iso'){
 cam.position.copy(focus).add(vec(-88,228,198));cam.lookAt(focus);cfg.fov=42;cam.fov=42;cam.updateProjectionMatrix()
 }
 if(m!=='fly'){
 controls=new OrbitControls(camera,el);controls.target.copy(focus);controls.minDistance=1;controls.maxDistance=1900;controls.maxPolarAngle=Math.PI*.493;controls.enableRotate=camera===cam
 controls.minZoom=.1;controls.maxZoom=90;controls.screenSpacePanning=camera===ortho
 if(camera===ortho)controls.mouseButtons.LEFT=T.MOUSE.PAN
 controls.update();controls.addEventListener('start',()=>{anim=null});controls.addEventListener('change',()=>{focus.copy(controls.target);dirty=true})
 }
 for(let k of ['fly','orbit','plan']){$(k).classList.toggle('active',m===k||m==='iso'&&k==='plan');$(k).setAttribute('aria-pressed',m===k)}
 document.body.classList.toggle('orbit',m!=='fly')
 $('guide').innerHTML=m==='fly'?'<span><b>Drag</b> Look</span><span><b>WASD</b> Move</span><span><b>Q E</b> Down / up</span><span><b>Shift</b> Boost</span><span><b>Wheel</b> Speed</span>':(camera===ortho?'Drag to pan':'Drag to orbit &nbsp; · &nbsp; Right-drag to pan')+' &nbsp; · &nbsp; Scroll to zoom'
 dirty=true
}
function go(row,smooth=true){
 let [name,from,to,fov,m='fly',zoom]=row
 closePanel();selected=null;title(name);let end=vec(...from),at=vec(...to)
 const prev=mode
 setMode(m)
 focus.copy(at)
 if(camera===ortho){ortho.position.copy(end);ortho.zoom=zoom||(m==='plan'?Math.min(.7,.57*cam.aspect):Math.min(.80,.505*cam.aspect));ortho.updateProjectionMatrix();controls.target.copy(at);controls.update();dirty=true;return}
 if(smooth&&prev!=='plan'&&m==='fly'){
 let dest=cam.clone();dest.position.copy(end);dest.lookAt(at)
 anim={t:performance.now(),start:cam.position.clone(),end,q:cam.quaternion.clone(),qe:dest.quaternion.clone(),f:cam.fov,fov}
 }else{
 cam.position.copy(end);cam.lookAt(at);cfg.fov=cam.fov=fov;cam.updateProjectionMatrix()
 if(controls){controls.target.copy(at);controls.update()}
 }
 dirty=true
}
function lookAt(item){
 const p=item.pos.clone();p.y*=.38
 if(camera===ortho){p.y=mode==='plan'?0:p.y;ortho.position.sub(controls.target).add(p);controls.target.copy(p);ortho.zoom=2.1;ortho.updateProjectionMatrix();controls.update();title(item.name);closePanel()}
 else{
 let offset=cam.position.clone().sub(p);offset.y=Math.max(offset.y,.37*offset.length(),6);offset.setLength(Math.max(62,item.pos.y*1.85, item.name==='Soccer field'?170:0,item.far))
 const matches={C:39,Paddock:36,D:8,'UPH College':7,'Gate 1':3,'Gate 2':21,Basketball:22,Eagle:16,Lobby:17,'Food Junction':18,'Flag garden':9,Pool:12,'Soccer field':13};if(matches[item.name])go(places[matches[item.name]]);else go([item.name,p.clone().add(offset).toArray(),p.toArray(),48,mode])
 }
 selected=item;dirty=true
}
const ray=new T.Raycaster()
function choose(x=innerWidth/2,y=innerHeight/2){
 ray.setFromCamera(new T.Vector2(2*x/innerWidth-1,1-2*y/innerHeight),camera)
 let hit=ray.intersectObjects(model.children,true).find(h=>{for(let n=h.object;n;n=n.parent)if(!n.visible||n.name.startsWith('tree'))return false;return true})
 if(!hit)return note('Point the camera at a building first.')
 const dist=s=>Math.hypot(s.pos.x-hit.point.x,s.pos.z-hit.point.z)
 lookAt(spots.filter(s=>cfg.context||s.type!==2).sort((a,b)=>dist(a)-dist(b))[0])
}

// Shift-click reports a local model height from the actual upper mesh, not an altitude estimate.
el.addEventListener('click',e=>{
 if(!e.shiftKey||!ready)return
 ray.setFromCamera(new T.Vector2(2*e.clientX/innerWidth-1,1-2*e.clientY/innerHeight),camera)
 let hit=ray.intersectObjects(model.children,true).find(h=>{
  for(let n=h.object;n;n=n.parent)if(!n.visible)return false
  return true
 })
 if(!hit)return note('Aim at a visible surface to check its level.')
 let y=hit.point.y-.195
 note('Model level   '+(y>=0?'+':'')+y.toFixed(2)+' m  ·  Garden walk = 0 m')
})
