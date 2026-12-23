
const volumes=[['Menara Matahari',-205,0,36,38,101],['A',-208,-55,28,27,54],['Dynaplast',-211,-123,28,27,54],['D',29,-90,28,64,21],['C',-146,-142,38,54,27],['MYC',-110,-142,31,62,19],['E',-54,-171,66,14,21],['Annex',9,-165,60,20,30],['B',-122,-23,92,42,15],['Paddock',-77,-187,221,14,9],['G · Dormitory',205,-137,60,17,33],['Basketball',-55,-133,56,47,10],['Golf Karawaci',-229,97,33,28,78]]
const blocks=volumes.map(([name,x,z,w,d,h])=>[name,new T.Box3(vec(x-w/2,0,z-d/2),vec(x+w/2,h,z+d/2))])
let mini=document.createElement('canvas');mini.width=580;mini.height=324
function planArt(){
 let c=mini.getContext('2d');c.fillStyle='#e2e8df';c.fillRect(0,0,580,324);c.translate(290,223)
 c.lineWidth=1.35
 for(const reg of [/^Campus_landscape$/,/^area_(track|pool|pitch)/,/^(Asphalt_roads|D_parking_and_sports_link|Garden_paths|D_forecourt|Bazaar_yard|B_promenade|South_parking|D_and_G_footways|Paddock_concourse|West_walkways)$/,/^bldg_/]){
 for(let o of [...model.getObjectByName('OSM_base').children,...model.getObjectByName('Site_works').children]){
 if(!reg.test(o.name))continue
 let n=o.name
 c.fillStyle=n.startsWith('Campus_landscape')?'#bed1ae':n.startsWith('area_track')?'#cf8e69':n.startsWith('area_pitch')?'#92b37b':n.startsWith('area_pool')?'#6fa5ad':n.startsWith('bldg')?'#607d78':n.startsWith('Garden')?'#ede7ce':'#a6b4ae'
 o.traverse(m=>{
 if(!m.isMesh)return
 let a=m.geometry.attributes.position,i=m.geometry.index,p=vec()
 if(a.count>3500&&n.startsWith('bldg'))return
 c.beginPath()
 for(let j=0;j<(i?i.count:a.count);j+=3){
 for(let k=0;k<3;k++){p.fromBufferAttribute(a,i?i.getX(j+k):j+k).applyMatrix4(m.matrixWorld);if(k===0)c.moveTo(p.x,p.z);else c.lineTo(p.x,p.z)}c.closePath()
 }
 c.fill();c.strokeStyle=c.fillStyle;c.stroke()
 })
 }}
}
function locator(){
 const c=$('loc').getContext('2d'),d=camera.getWorldDirection(vec())
 c.drawImage(mini,0,0);c.save();let center=camera===ortho?focus:camera.position;let x=center.x+290,z=center.z+223
 c.translate(clamp(x,14,566),clamp(z,15,309))
 c.rotate(mode==='plan'?-19*deg:Math.atan2(d.x,-d.z))
 c.fillStyle='#e76732';c.strokeStyle='white';c.lineWidth=4;c.beginPath();c.moveTo(0,-23);c.lineTo(15,15);c.lineTo(0,9);c.lineTo(-15,15);c.closePath();c.fill();c.stroke();c.restore()
}
$('loc').onclick=e=>{
 let b=$('loc').getBoundingClientRect(),x=(e.clientX-b.left)*580/b.width-290,z=(e.clientY-b.top)*324/b.height-223
 if(camera===ortho){ortho.position.sub(controls.target).add(vec(x,0,z));controls.target.set(x,0,z);controls.update();dirty=true;return}
 go(['Custom view',[x,104,z+56],[x,0,z],45])
}
function labels(show){
 let locations=[],rects=[]
 let v=vec()
 for(let s of [...spots].sort((a,b)=>Number(b===selected)-Number(a===selected))){
 let {pos,b,w}=s;b.hidden=true
 if(!show||(s.type===2&&!cfg.context)||(s.far&&mode!=='plan'&&mode!=='iso'&&pos.distanceTo(camera.position)>1500)||(cfg.groundOnly&&s.type!==1))continue
 if(mode!=='plan'){
  let origin=camera===ortho?pos.clone().addScaledVector(camera.getWorldDirection(vec()),-850):camera.position
  const testRay=new T.Ray(origin,pos.clone().sub(origin).normalize())
  if(blocks.some(([id,bb])=>{
    if(id===s.name||!cfg.context&&['Dynaplast','Menara Matahari','Golf Karawaci'].includes(id))return false
    const hit=testRay.intersectBox(bb,vec())
    return hit&&origin.distanceTo(hit)+1.4<origin.distanceTo(pos)
  }))continue
 }
 v.copy(pos).project(camera)
 if(v.z>=1||v.z< -1||Math.abs(v.x)>1||Math.abs(v.y)>1)continue
 let x=(v.x+1)*innerWidth/2,y=(1-v.y)*innerHeight/2-10
 if((y<108&&Math.abs(x-innerWidth/2)<170)||(y<108&&(x<240||x>innerWidth-300))||y<36||y>innerHeight-10||x<w/2+6||x>innerWidth-w/2-6||rects.some(r=>Math.abs(r.x-x)<(r.w+w)/2+5&&Math.abs(r.y-y)<33))continue
 if(['Lobby','Eagle','Food Junction'].includes(s.name)&&pos.distanceTo(camera.position)>112&&s!==selected)continue
 if(mode!=='plan'&&camera.position.y<45&&pos.distanceTo(camera.position)>50)continue
 if(innerWidth<810&&s!==selected&&s.type!==0&&mode!=='plan')continue
 b.style.left=x+'px';b.style.top=y+'px';b.hidden=false;b.classList.toggle('selected',s===selected)
 rects.push({x,y,w});locations.push({x,y,w,s})
 }
 return locations
}
function savePNG(){
 let W=+$('pixels').value,H=Math.round(W*innerHeight/innerWidth),incl=$('printLabels').checked
 closePanel()
 if(H>Math.min(8000,renderer.capabilities.maxTextureSize))return note('Select a smaller image width.')
 try{
 const c=document.createElement('canvas');c.width=W;c.height=H;let g=c.getContext('2d')
 const keep=pipe.q.samples;pipe.q.samples=0;pipe.resize(W,H,1);try{for(let i=Math.max(4,Math.min(24,pipe.q.frames));i>0;i--)pipe.frame(camera,focus,false);g.drawImage(el,0,0)}finally{pipe.q.samples=keep;pipe.trim()}
 let k=W/innerWidth;g.scale(k,k);g.font='600 12px Segoe UI, Arial';g.textBaseline='middle';g.textAlign='center'
 if(incl)for(let {x,y,w,s} of labels(true)){
  w=Math.max(w,g.measureText(s.name).width+16)
  g.fillStyle='white';g.fillRect(x-1,y,2,9);g.beginPath();g.roundRect(x-w/2,y-24,w,24,6);g.fillStyle=['#124949','#fff0cb','#fffdf9'][s.type];g.fill();g.fillStyle=s.type?'#142f35':'white';g.fillText(s.name,x,y-12)
 }
 g.setTransform(1,0,0,1,0,0);let f=Math.max(14,Math.round(W*.0065));g.font=f+'px Arial';g.textAlign='left';g.fillStyle='#ffffffdb';g.fillRect(f,H-f*2.6,f*14,f*1.6);g.fillStyle='#244144';g.fillText('© OpenStreetMap contributors',f*1.32,H-f*1.8)
 c.toBlob(blob=>{if(!blob)return note('PNG export failed. Try a smaller size.');let a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='UPH-'+targetName.replace(/[^a-z0-9]+/gi,'-')+'-'+W+'.png';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),40000);note('PNG ready · '+W+' × '+H)},'image/png')
 }catch(err){note('Try a smaller size. '+err.message)}finally{size();dirty=true}
}
// ---- when the graphics card gives up: say so, rebuild, and get simpler each time
let lost=false,resets=0,shaderError='',waiting=0
renderer.debug.onShaderError=(gl,prog,vs,fs)=>{shaderError||=(gl.getShaderInfoLog(fs)||gl.getShaderInfoLog(vs)||gl.getProgramInfoLog(prog)||'program not linked').trim().slice(0,160);console.error('Shader:',shaderError)}
const gpuName=(()=>{const g=renderer.getContext(),e=g.getExtension('WEBGL_debug_renderer_info');return String(e?g.getParameter(e.UNMASKED_RENDERER_WEBGL):g.getParameter(g.RENDERER)||'unknown')})()
function trouble(text,detail=true){const t=$('trouble');t.hidden=!text;if(text){t.querySelector('p').textContent=text;t.querySelector('small').textContent=detail?'Graphics: '+gpuName+(resets?' · resets: '+resets:'')+(shaderError?' · '+shaderError:''):''}}
$('trouble').querySelector('button').onclick=()=>trouble('')
function verify(){
 if(lost||!pipe.blank())return
 if(pipe.ok){console.warn('Blank picture, switching to simple rendering. '+gpuName);simple();pipe.frame(camera,focus,true);if(!pipe.blank())return}
 trouble('The 3D picture could not be drawn on this device. Check that hardware acceleration is on in the browser settings, update the graphics driver, or try another browser.')
}
function simple(){pipe.simplify();flora?.plain();pipe.sun(cfg.az,cfg.el);dirty=true}
el.addEventListener('webglcontextlost',()=>{lost=true;resets++;trouble('The graphics card stopped responding. Rebuilding the picture…');clearTimeout(waiting);waiting=setTimeout(()=>{if(lost)trouble('The graphics card stopped responding and the browser has not restarted it. Reload the page to try again.')},8000)})
el.addEventListener('webglcontextrestored',()=>{
 clearTimeout(waiting);lost=false;pipe.revive();flora?.photograph()
 if(resets>1)simple();else{pipe.level('fast',true);pipe.sun(cfg.az,cfg.el)}
 size();dirty=true;unseen=true;trouble('');note('Picture restored at a lower quality')
})
let unseen=true
let prev=performance.now(),stirred=-1e9,wasMoving=false
function loop(t){
 const gap=(t-prev)/1000;let dt=Math.min(.09,gap);prev=t
 if(anim){
 const a=anim,u=clamp((t-a.t)/840,0,1),f=u*u*(3-2*u)
 cam.position.lerpVectors(a.start,a.end,f);cam.quaternion.slerpQuaternions(a.q,a.qe,f);cfg.fov=cam.fov=T.MathUtils.lerp(a.f,a.fov,f);cam.updateProjectionMatrix();if(u===1)anim=null;dirty=true
 }
 if(mode==='fly'&&keys.size){move(dt);if(targetName!=='Custom view')title('Custom view')}
 if(lost){requestAnimationFrame(loop);return}
 if(dirty){
 const dist=camera.position.y,near=Math.max(420,dist*1.9);U.uFog.value.set(near,near+1700,.00024/(1+dist/120))
 cam.near=clamp(dist*.008,.1,3);cam.updateProjectionMatrix();camera.updateMatrixWorld()
 if(flora&&flora.update(camera))sunNear.shadow.needsUpdate=true
 if(wasMoving)pipe.pace(gap)
 pipe.reset();pipe.frame(camera,focus,true);if(unseen){unseen=false;verify()}stirred=t;wasMoving=true;labels(cfg.labels&&!clean)
 if(!clean){
 let dir=camera.getWorldDirection(vec())
 $('needle').style.transform='rotate('+(mode==='plan'?0:-Math.atan2(dir.x,-dir.z)/deg-19)+'deg)'
 $('height').textContent=mode==='iso'?'ISO':mode==='plan'?'Plan':(dist-grade(camera.position.x,camera.position.z)).toFixed(dist<10?1:0)+' m'
 $('speed').textContent=mode==='fly'?cfg.speed+' m/s':camera===ortho?ortho.zoom.toFixed(1)+'×':'Orbit'
 if(cfg.mini&&!$('loc').hidden)locator()
 }
 dirty=false
 }else{wasMoving=false;if(t-stirred>110&&pipe.pending()&&(t-stirred<pipe.patience||pipe.progress()<2))pipe.frame(camera,focus,false)}
 requestAnimationFrame(loop)
}
let flora=null
// Every surface goes through render.js: daylight, indirect light, detail and weathering.
const dressed=new Set()
function dress(m){
 if(dressed.has(m))return;dressed.add(m)
 if(m.name.startsWith('District_ground'))patch(m,{GROUND_PAINT:m.name.endsWith('near')?'vec2(688.,688.)':'vec2(3188.,2680.)'})
 else if(/^(water|District_water|District_pool)$/.test(m.name)){m.transparent=false;m.opacity=1;m.roughness=.9;m.metalness=0;patch(m,{WATER:1,WAVE:m.name==='District_water'?'.6':'.10'})}
 else if(m.name.startsWith('Eagle '))patch(m,/pillar/.test(m.name)?{RELIEF:1}:{SIGN:1,FINE:1,RELIEF:1})
 else patch(m,/sign|logo|text|label|eagle|decal|arrow/i.test(m.name)?{SIGN:1}:{})
}
async function load(){
 // Standalone page: the model is embedded. Web build: it sits beside the page in model.txt (see build.cjs).
 const packed='__PACKED__'
 let str=atob(packed==='FETCH'?await fetch('model.txt').then(r=>{if(!r.ok)throw Error('model.txt '+r.status);return r.text()}):packed),buf=new Uint8Array(str.length);for(let i=0;i<str.length;i++)buf[i]=str.charCodeAt(i)
 const raw=await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
 // Without createImageBitmap, GLTFLoader reads textures through <img>, not fetch(blob:), which strict hosts block.
 const bitmap=self.createImageBitmap;self.createImageBitmap=undefined
 try{model=(await new GLTFLoader().parseAsync(raw,'')).scene}finally{self.createImageBitmap=bitmap}
 model.rotation.y=19*deg;scene.add(model);model.updateMatrixWorld(true)
 model.traverse(n=>{
 if(n.isMesh){
 if(n.material.map)n.material.map.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy())
 if(!n.material.isMeshStandardMaterial)throw Error('Unexpected material '+n.material.name)
 const w=/^(water|District_water|District_pool)$/.test(n.material.name);dress(n.material)
 n.castShadow=n.parent.name!=='Site_works'&&!n.name.startsWith('District_ground')&&!n.material.transparent&&!/^(road|pitch|paving|herring|asphalt|ground|track|grass|pavers)$/.test(n.material.name);n.receiveShadow=true;if(w)n.castShadow=false
 }
 if(/^tree_|^Planting$/.test(n.name))layers.trees.push(n)
 if(/^(bldg_(w(?!66105403)|menara|benton|masjid)|Context_planting)/.test(n.name)&&n.parent?.name==='OSM_base'||/^(Context_planting|bldg_w87804788[12]_crown)$/.test(n.name))layers.context.push(n)
 if(n.name==='Vehicles')layers.vehicles.push(n)
 if(n.name.startsWith('District_buildings'))layers.context.push(n)
 })
 flora=plantFlora({renderer,scene,model,smooth:pipe.ok});layers.trees.push(flora.group)
 pipe.setSolids([model,...flora.solids])
 model.traverse(n=>{if(n.isMesh&&/^(water|District_water|District_pool)$/.test(n.material.name)){const b=new T.Box3().setFromObject(n);pipe.addWater(n,(b.min.y+b.max.y)/2)}})
 const site=model.getObjectByName('UPH')
 reviewNodes=site.children.filter(n=>!['Site_works','OSM_base','Site_steps','Roadside_detail','Diponegoro_overpass','District'].includes(n.name)&&!layers.context.includes(n)&&!layers.vehicles.includes(n)&&!layers.trees.includes(n))
 for(const n of model.getObjectByName('OSM_base').children)if(!/^(area_|field_|pool_deck|garden_lawn|ground)/.test(n.name)&&!layers.context.includes(n)&&!layers.trees.includes(n))reviewNodes.push(n)
 paddockArms=['Paddock_arm_south','Paddock_arm_north'].map(n=>model.getObjectByName(n))
 booms=['in_A','in_B','out_A','out_B'].map(n=>'Gate2_boom_'+n).map(n=>model.getObjectByName(n))
 try{const v=localStorage.getItem('uph-quality');if(pipe.levels[v])pipe.level(v);else if(matchMedia('(pointer:coarse)').matches)pipe.level('fast',true)}catch{}
 planArt();apply();go(places[0],false);$('progress').textContent='Preparing the picture…';await pipe.warm(camera);ready=true;loop(performance.now());$('loading').remove()
}
load().catch(e=>{$('progress').textContent='Unable to load the model. '+e.message;console.error(e)})
