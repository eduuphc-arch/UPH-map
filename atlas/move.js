
let drag=null
el.addEventListener('pointerdown',e=>{closePanel();if(mode!=='fly')return;drag=[e.clientX,e.clientY];anim=null;el.setPointerCapture(e.pointerId)})
el.addEventListener('lostpointercapture',()=>drag=null)
el.addEventListener('pointermove',e=>{
 if(!drag||mode!=='fly')return
 cam.rotation.y-=(e.clientX-drag[0])*cfg.fov*.000065
 cam.rotation.x=clamp(cam.rotation.x-(e.clientY-drag[1])*cfg.fov*.000065,-1.559,1.559);cam.rotation.z=0
 drag=[e.clientX,e.clientY];refocus()
})
function refocus(){let d=cam.getWorldDirection(vec());focus.copy(cam.position).addScaledVector(d,d.y<-.06?Math.min(600,cam.position.y/-d.y):40);dirty=true}
el.ondblclick=e=>choose(e.clientX,e.clientY)
el.addEventListener('wheel',e=>{if(mode!=='fly')return;e.preventDefault();cfg.speed=+clamp(cfg.speed*(e.deltaY<0?1.18:1/1.18),.5,120).toFixed(1);dirty=true},{passive:false})
function move(dt){
 let step=cfg.speed*dt*(keys.has('ShiftLeft')||keys.has('ShiftRight')?3.4:keys.has('ControlLeft')||keys.has('ControlRight')||keys.has('Space')?.18:1)
 let axis=(a,b)=>Number(keys.has(a))-Number(keys.has(b))
 let dir=vec(axis('KeyD','KeyA'),axis('KeyE','KeyQ'),axis('KeyS','KeyW')).normalize().applyAxisAngle(vec(0,1,0),cam.rotation.y)
 cam.position.addScaledVector(dir,step);cam.position.y=clamp(cam.position.y,grade(cam.position.x,cam.position.z)+.85,950)
 cam.rotation.y+=axis('ArrowLeft','ArrowRight')*dt;cam.rotation.x=clamp(cam.rotation.x+axis('ArrowUp','ArrowDown')*dt,-1.559,1.559);refocus()
}
function zoom(d){
 anim=null
 if(mode==='fly'){cam.translateZ(-d*Math.max(1,cam.position.y*.18));cam.position.y=Math.max(grade(cam.position.x,cam.position.z)+.85,cam.position.y);refocus()}
 else if(mode==='orbit'){cam.position.sub(focus).multiplyScalar(1-d*.17).add(focus);controls.update()}
 else{ortho.zoom=clamp(ortho.zoom*(d>0?1.3:1/1.3),.24,90);ortho.updateProjectionMatrix()}
 dirty=true
}
function toggleClean(){closePanel();clean=!clean;$('restore').hidden=true;$('hud').hidden=clean;dirty=true}
window.addEventListener('keydown',e=>{
 if(e.key==='Escape'){if(clean)toggleClean();else closePanel();return}
 if(!ready||e.target.matches('input,select,textarea')||e.metaKey||e.altKey)return
 if(mode==='fly'&&/^(Key[WASDEQ]|Arrow(Left|Right|Up|Down)|Space|Shift(Left|Right)|Control(Left|Right))$/.test(e.code)){
 if(e.ctrlKey&&e.code==='KeyW')return
 e.preventDefault();anim=null;keys.add(e.code);if(!e.repeat&&/^(Key|Arrow)/.test(e.code)){move(.021);title("Custom view")}return}
 if(e.repeat||e.ctrlKey)return
 let name={Digit1:'fly',Digit2:'orbit',Digit3:'plan',KeyB:'bookmark',KeyF:'focus',KeyH:'hide',KeyR:'reset',Slash:'help',KeyL:'toggleLabel',KeyP:'snap'}[e.code]
 if(name){if(clean&&!['hide','reset','toggleLabel'].includes(name))toggleClean();if(name==='toggleLabel'){cfg.labels=!cfg.labels;dirty=true;closePanel()}else $(name).click()}
})
window.addEventListener('keyup',e=>keys.delete(e.code));window.addEventListener('blur',()=>{keys.clear();drag=null})
for(let m of ['fly','orbit','plan'])$(m).onclick=()=>{closePanel();if(m==='plan')go(mode==='plan'?places[1]:places.find(p=>p[0]==='North-up plan'));else{setMode(m);title('Custom view')}}
$('in').onclick=()=>zoom(1);$('out').onclick=()=>zoom(-1);$('reset').onclick=()=>go(places[0]);$('focus').onclick=()=>selected?lookAt(selected):choose()
$('direction').onclick=()=>{
 if(camera===ortho){go(places.find(p=>p[0]==='North-up plan'));return}
 anim=null
 if(mode==='fly'){cam.rotation.y=19*deg;refocus()}else{let d=cam.position.distanceTo(focus),y=cam.position.y-focus.y,r=Math.sqrt(Math.max(0,d*d-y*y));cam.position.set(Math.sin(19*deg)*r,y,Math.cos(19*deg)*r).add(focus);controls.update()}
}
$('hide').onclick=()=>{toggleClean();if(clean){$('restore').hidden=false;setTimeout(()=>$('restore').hidden=true,2400)}}
$('fold').onclick=()=>{let a=$('loc');a.hidden=!a.hidden;$('fold').textContent=a.hidden?'+':'−';dirty=true}
const panel=$('panel')
function closePanel(){if(opened)$(opened).classList.remove('active');panel.hidden=true;opened=''}
function row(a,b){return '<div class="row">'+a+b+'</div>'}
const check=(key,t)=>row('<label for="ck'+key+'">'+t+'</label>','<input type="checkbox" id="ck'+key+'" data-key="'+key+'" '+(cfg[key]?'checked':'')+'>')
const slider=(key,t,lo,hi,unit='°')=>row('<label for="sl'+key+'">'+t+'</label>','<span id="val'+key+'">'+Math.round(cfg[key])+unit+'</span>')+'<input id="sl'+key+'" type="range" min="'+lo+'" max="'+hi+'" value="'+cfg[key]+'" data-key="'+key+'" data-unit="'+unit+'">'
const sub=t=>'<span class="title">'+t+'</span>'
function esc(s){let e=document.createElement('span');e.textContent=s;return e.innerHTML}
try{views=JSON.parse(localStorage.getItem('uph-atlas-v1')||'[]');if(!Array.isArray(views))views=[]}catch{}
function persist(){try{localStorage.setItem('uph-atlas-v1',JSON.stringify(views));return true}catch{return false}}
function current(name){return [name,camera.position.toArray(),focus.toArray(),cam.fov,mode,ortho.zoom]}
function openPanel(k){
 if(opened===k)return closePanel()
 closePanel();keys.clear();opened=k;$(k).classList.add('active')
 panel.classList.toggle('list',k==='places'||k==='bookmark')
 let head={places:'Viewpoints',layers:'Map layers',help:'Camera controls',snap:'Capture image',lens:'Light & camera',bookmark:'Save viewpoint'}[k]
 let html='<header class="row"><h2>'+head+'</h2>'+button('close','close','','Close')+'</header>'
 if(k==='layers')html+=Object.entries({groundOnly:'Ground & roads only',openGate:'Raise Gate 2 arms',openPaddock:'Raise Paddock arms',labels:'Place labels',trees:'Trees & hedges',vehicles:'Parked cars',context:'Surrounding buildings',shadows:'Sun shadows',mini:'Site plan'}).map(([v,t])=>check(v,t)).join('')+'<section><p>Shift-click a surface to check its model level relative to the garden walk. Grades are estimated from site references.</p></section><section>'+sub('Height comparison')+check('compare','Try F ≈ 20 and Annex 5')+'<p>Off uses F at 50.6 m and Annex at 30.4 m. On stretches F to 77.8 m and lowers Annex to 19 m for a silhouette check. Window rows stay fixed.</p></section>'
 if(k==='lens')html+=slider('az','Light direction',0,360)+slider('el','Sun elevation',12,85)+'<section>'+slider('fov','Field of view',20,89)+slider('speed','Flight speed',1,120,' m/s')+'<p>Field of view applies to perspective cameras. Light angles are artistic controls.</p><button class="primary" id="day">Restore daylight</button></section><section><label for="quality">Picture quality</label><select id="quality">'+[['auto','Automatic'],['high','High'],['balanced','Balanced'],['fast','Fast']].map(([v,t])=>'<option value="'+v+'"'+((pipe.auto()?'auto':pipe.q.level)===v?' selected':'')+'>'+t+'</option>').join('')+'</select><p>The picture sharpens while the camera rests. Choose Fast if movement stutters.</p></section>'
 if(k==='places'){
 html+='<input type="text" id="find" placeholder="Find a view or building" aria-label="Find a view or building">'
 if(views.length)html+=sub('Saved on this device')+views.map((v,i)=>row('<button class="item" data-v="'+i+'">'+ico('save',15)+esc(v[0])+'</button>','<button title="Remove" class="square" data-r="'+i+'">'+ico('close',15)+'</button>')).join('')
 html+=sub('Camera presets')+places.map((v,i)=>'<button class="item" data-p="'+i+'"><span>'+String(i+1).padStart(2,'0')+'</span>'+v[0]+'</button>').join('')+sub('Focus on a place')+spots.map((v,i)=>'<button class="item" data-s="'+i+'">'+ico('pin',14)+v.name+'</button>').join('')
 }
 if(k==='bookmark')html+='<form id="saveform"><label for="name">View name</label><input type="text" maxlength="26" id="name" required><p>Stores the current angle, lens and camera mode in this browser.</p><button class="primary">Save view</button></form>'
 if(k==='help')html+=[['Fly / orbit / plan','1 / 2 / 3'],['Plan ↔ isometric','3 again'],['Look around in flight','Drag'],['Move horizontally','W A S D'],['Descend / ascend','Q / E'],['Boost / precision','Shift / Space'],['Speed in flight','Scroll'],['Surface level','Shift + click'],['Focus nearest place','Double-click'],['Labels','L'],['Save view / capture','B / P'],['Hide / restore controls','H / Esc'],['Reset camera','R']].map(([a,b])=>row(a,'<kbd>'+b+'</kbd>')).join('')+'<section><p>Free flight passes through objects. Use the site plan to jump above a location. Use Layers to compare heights. Positions and heights are approximate.</p><small>UPH Campus Atlas · V3<br>Based on <a href="https://github.com/eduuphc-arch/UPH-map">UPH-map</a> and © OpenStreetMap contributors.</small></section>'
 if(k==='snap')html+='<label for="pixels">Image width</label><select id="pixels"><option value="3840">3,840 px</option><option value="1920">1,920 px</option><option value="5120">5,120 px</option></select>'+row('<label for="printLabels">Include visible labels</label>','<input type="checkbox" id="printLabels" '+(cfg.labels?'checked':'')+'>')+'<p>Preserves your screen proportions. Map controls are excluded. A small map credit is included.</p><button id="export" class="primary">'+ico('down')+'Save PNG</button>'
 panel.innerHTML=html;panel.hidden=false;panel.scrollTop=0;$('close').onclick=closePanel
 panel.querySelectorAll('[data-key]').forEach(n=>n.oninput=()=>{let key=n.dataset.key;cfg[key]=n.type==='checkbox'?n.checked:+n.value;if(n.type==='range')$('val'+key).textContent=n.value+n.dataset.unit;apply()})
 if(k==='lens')$('quality').onchange=e=>{const v=e.target.value;pipe.level(v==='auto'?'high':v,v==='auto');dirty=true;try{localStorage.setItem('uph-quality',v)}catch{}}
 if(k==='lens')$('day').onclick=()=>{cfg.az=135;cfg.el=52;apply();closePanel();openPanel(k)}
 if(k==='bookmark'){
 $('name').value=targetName==='Custom view'?'View '+(views.length+1):targetName;$('name').select()
 $('saveform').onsubmit=e=>{e.preventDefault();if(!$('name').value.trim())return;views.push(current($('name').value.trim()));closePanel();note(persist()?'View saved in Viewpoints':'Saved for this session only')}
 }
 if(k==='places'){
 $('find').oninput=()=>{panel.querySelectorAll('.item').forEach(b=>(b.dataset.v?b.parentElement:b).hidden=!b.textContent.toLowerCase().includes($('find').value.trim().toLowerCase()))}
 panel.querySelectorAll('[data-p]').forEach(b=>b.onclick=()=>go(places[b.dataset.p]))
 panel.querySelectorAll('[data-v]').forEach(b=>b.onclick=()=>go(views[b.dataset.v],false))
 panel.querySelectorAll('[data-s]').forEach(b=>b.onclick=()=>lookAt(spots[b.dataset.s]))
 panel.querySelectorAll('[data-r]').forEach(b=>b.onclick=()=>{if(b.textContent!=='Delete'){b.textContent='Delete';b.style.width='66px';return}views.splice(+b.dataset.r,1);persist();closePanel();openPanel(k)})
 }
 if(k==='snap')$('export').onclick=savePNG
}
for(let k of ['places','bookmark','help','layers','snap','lens'])$(k).onclick=()=>openPanel(k)
