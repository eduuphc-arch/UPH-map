import {poolGalleries} from './annex-pool.mjs'
import {addPaddock} from './paddock.mjs'
import {addGate2,ENTRY,EXIT,SIGN_CORNER} from './gate2.mjs'
import {addMalls} from './malls.mjs'
import {addBuildingC} from './building-c.mjs'
import {makeGround} from './ground.mjs'
import {addDistrict} from './district.mjs'
import {grade,levels,bridgeLift} from './profile.mjs'
// Bake the repository's procedural materials into an editable, self-contained glTF.
import * as THREE from 'three'
import fs from 'node:fs'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {createCanvas,Canvas,loadImage} from '@napi-rs/canvas'
globalThis.HTMLCanvasElement=Canvas; Object.defineProperty(Object.getPrototypeOf(createCanvas(1,1)),"data",{value:undefined,configurable:true})
globalThis.document={createElement:()=>createCanvas(1,1)}
globalThis.FileReader=class {async readAsArrayBuffer(b){this.result=await b.arrayBuffer();this.onloadend?.({target:this})}}
const renderer={capabilities:{getMaxAnisotropy:()=>8}}
const T=THREE
const input=fs.readFileSync('campus.glb')
const {scene:base}=await new GLTFLoader().parseAsync(input.buffer.slice(input.byteOffset,input.byteOffset+input.length),'')


const TRACK = {cx:132.5, cy:3.0, axis:71.0};     // same as TRACK in dress_campus.py
let seed = 12345;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const texCache = {}, matCache = {};
// Window panes drawn with glassGrad are also recorded in a mask (G = roughness, B = metalness), so that glass
// mirrors the sky while the wall around it stays matt. Small tiles are drawn at twice their nominal size.
const maskCtx = new WeakMap(), glassMask = new WeakMap();
function canvasTex(key, w, h, draw){
  if (texCache[key]) return texCache[key];
  const k = w <= 256 ? 2 : 1, c = document.createElement('canvas'), mc = document.createElement('canvas');
  c.width = w * k; c.height = h * k; mc.width = Math.min(512, w * k); mc.height = Math.max(1, Math.round(h * mc.width / w));
  const g = c.getContext('2d'), mg = mc.getContext('2d'), rec = {g:mg, used:false};
  g.scale(k, k); mg.scale(mc.width / w, mc.height / h); mg.fillStyle = '#00ff00'; mg.fillRect(0, 0, w, h); maskCtx.set(g, rec);
  seed = 12345; draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  if (rec.used){ const mt = new THREE.CanvasTexture(mc); mt.wrapS = mt.wrapT = THREE.RepeatWrapping; glassMask.set(t, mt); }
  return texCache[key] = t;
}
// Grain is added by the viewer's shader at every scale, so the stored textures stay clean and small.
function speckle(){}
const fill = (g, c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); const m = maskCtx.get(g); if (m){ m.g.fillStyle = '#00ff00'; m.g.fillRect(x, y, w, h); } };
function glassGrad(g, x, y, w, h, top, bot){
  const gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, top); gr.addColorStop(1, bot);
  g.fillStyle = gr; g.fillRect(x, y, w, h);
  const m = maskCtx.get(g); if (m){ m.used = true; m.g.fillStyle = '#001200'; m.g.fillRect(x, y, w, h); }
}
function brickCourses(g, x0, y0, w, h, base, rows, cols){
  fill(g, '#d9d2c6', x0, y0, w, h);
  const bh = h / rows, bw = w / cols;
  for (let r = 0; r < rows; r++) for (let c = -1; c < cols + 1; c++){
    const x = x0 + c * bw + (r % 2 ? bw / 2 : 0), y = y0 + r * bh;
    const k = 0.86 + rnd() * 0.22;
    g.fillStyle = `rgb(${base[0]*k|0},${base[1]*k|0},${base[2]*k|0})`;
    g.fillRect(Math.max(x0, x + 1), y + 1, Math.min(bw - 2, x0 + w - x - 1), bh - 2);
  }
}
// One tile = one bay wide and one storey high (canvas top = top of the storey).
const FACADES = {
  glass_f:   {bay:1.6, floor:3.8, draw(g, w, h){ glassGrad(g, 0, 0, w, h, '#7fc4bb', '#3f8f86'); fill(g, 'rgba(20,60,60,.35)', 0, h*.78, w, h*.22); fill(g, '#eef1ee', 0, 0, w, 5); fill(g, '#eef1ee', 0, 0, 5, h); g.fillStyle='rgba(255,255,255,.18)'; g.beginPath(); g.moveTo(w*.15,0); g.lineTo(w*.55,0); g.lineTo(w*.2,h*.7); g.lineTo(0,h*.7); g.fill(); }},
  dark_glass:{bay:1.6, floor:3.6, draw(g, w, h){ glassGrad(g, 0, 0, w, h, '#3d5a5c', '#1c2e31'); fill(g, '#8a9898', 0, 0, w, 4); fill(g, '#8a9898', 0, 0, 4, h); g.fillStyle='rgba(255,255,255,.12)'; g.fillRect(w*.1,0,w*.25,h*.6); }},
  hope_glass:{bay:1.8, floor:3.8, draw(g, w, h){ glassGrad(g, 0, 0, w, h, '#78b8ae', '#3c7f77'); fill(g, '#dfe6e2', 0, 0, w, 5); fill(g, '#dfe6e2', 0, 0, 5, h); }},
  // whole-height facades: one tile = one bay wide and the full building height, floor 0 at the bottom of the canvas
  e_bldg:    {bay:3.4, floors:6, full:true, draw(g, w, h){ const fh = h/6;
      // drone 13 Dec: brick lower floors with white bands, a white floor with windows, white breeze-block screen on the top two
      for (let f=0; f<6; f++){ const y = h - (f+1)*fh;
        if (f >= 4){ fill(g, '#f1efe9', 0, y, w, fh); const n = 4, cw = w/n; for (let i=0;i<n;i++) for (let j=0;j<3;j++){ fill(g, '#8a8f8c', i*cw+cw*.2, y + j*fh/3 + fh/3*.2, cw*.6, fh/3*.6); fill(g, '#b4b8b4', i*cw+cw*.2, y + j*fh/3 + fh/3*.2, cw*.6, fh/3*.15); } }
        else if (f === 3){ fill(g, '#f4f2ed', 0, y, w, fh); fill(g, '#5d6a70', w*.3, y+fh*.28, w*.4, fh*.42); fill(g, '#f4f2ed', w*.49, y+fh*.28, w*.02, fh*.42); }
        else { brickCourses(g, 0, y, w, fh, [158,74,52], 9, 5); fill(g, '#f3f1ec', 0, y+fh*.88, w, fh*.12); fill(g, '#f3f1ec', w*.3, y+fh*.22, w*.4, fh*.5); glassGrad(g, w*.33, y+fh*.26, w*.34, fh*.42, '#8fc7b4', '#4f8a78'); } }
      fill(g, '#dedad2', 0, 0, w, 5); }},
  c_bldg:    {bay:1.6, floors:7, full:true, draw(g, w, h){ const fh = h/7;
      for (let f=0; f<7; f++){ const y = h - (f+1)*fh;
        if (f === 6){ fill(g, '#f2f2ee', 0, y, w, fh); fill(g, '#d9d9d3', 0, y+fh-4, w, 4); }
        else if (f >= 2){ glassGrad(g, 0, y, w, fh, '#8fd0bb', '#4f9a86'); fill(g, 'rgba(20,70,60,.35)', 0, y+fh*.78, w, fh*.22); fill(g, '#eef2ef', w*.44, y, w*.12, fh); }
        else { brickCourses(g, 0, y, w, fh, [160,76,52], 9, 3); fill(g, '#f3f1ec', 0, y, w, fh*.14); glassGrad(g, w*.1, y+fh*.3, w*.8, fh*.42, '#7fb6aa', '#456f68'); } } }},
  blue_glass:{bay:1.6, floor:3.6, draw(g, w, h){ glassGrad(g, 0, 0, w, h, '#a9c6dc', '#4f7597'); fill(g, 'rgba(30,50,80,.35)', 0, h*.8, w, h*.2); fill(g, '#c9d6df', 0, h*.8, w, 4); fill(g, '#9fb2c0', 0, 0, 3, h); g.fillStyle='rgba(255,255,255,.2)'; g.fillRect(w*.1,0,w*.3,h*.75); }},
  matahari:  {bay:3.0, floor:3.2, draw(g, w, h){ fill(g, '#e8e7e2', 0, 0, w, h); fill(g, '#c9c8c3', 0, 0, w*.12, h); glassGrad(g, w*.18, h*.18, w*.32, h*.56, '#5c6870', '#2f383e'); glassGrad(g, w*.58, h*.18, w*.32, h*.56, '#5c6870', '#2f383e'); fill(g, '#d6d5cf', 0, h*.84, w, h*.16); speckle(g, w, h, .05, 200); }},
  annex:     {bay:3.2, floors:8, full:true, draw(g, w, h){ const fh = h/8;
      // tour photo 8 (from the pool): white ground floor, two open corridor floors with railings, brick floors with white bands, white top
      for (let f=0; f<8; f++){ const y = h - (f+1)*fh;
        if (f === 0){ fill(g, '#f3f2ee', 0, y, w, fh); brickCourses(g, 0, y + fh*.8, w, fh*.2, [158,78,56], 2, 5); fill(g, '#55646a', w*.3, y + fh*.25, w*.3, fh*.4); }
        else if (f <= 2){ fill(g, '#3a4446', 0, y, w, fh); fill(g, '#cfd3cf', 0, y + fh*.3, w, fh*.5); fill(g, '#f3f2ee', 0, y + fh*.86, w, fh*.14); fill(g, '#1c2222', 0, y + fh*.55, w, 3); fill(g, '#1c2222', 0, y + fh*.7, w, 2); for (let k=0;k<4;k++) fill(g, '#1c2222', k*w/4, y + fh*.55, 2, fh*.31); fill(g, '#f3f2ee', 0, y, w*.06, fh); }
        else if (f <= 4){ brickCourses(g, 0, y, w, fh, [158,78,56], 9, 5); fill(g, '#f3f2ee', 0, y + fh*.86, w, fh*.14); fill(g, '#f3f2ee', w*.2, y + fh*.22, w*.6, fh*.46); glassGrad(g, w*.24, y + fh*.26, w*.52, fh*.38, '#8fc7b4', '#4f8a78'); fill(g, '#f3f2ee', w*.49, y + fh*.26, w*.02, fh*.38); }
        else { fill(g, '#f3f2ee', 0, y, w, fh); fill(g, '#f3f2ee', w*.2, y + fh*.22, w*.6, fh*.46); glassGrad(g, w*.24, y + fh*.26, w*.52, fh*.38, '#6f7f86', '#47565c'); fill(g, '#f3f2ee', w*.49, y + fh*.26, w*.02, fh*.38); fill(g, '#dcdad3', 0, y + fh - 3, w, 3); } } }},
  paddock:   {bay:3.0, floors:3, full:true, draw(g, w, h){ const fh = h/3;
      fill(g, '#f1efe8', 0, 0, w, fh*.55); fill(g, '#d4d4ce', 0, fh*.5, w, 4);
      glassGrad(g, 0, fh*.55, w, fh*1.05, '#79c2a8', '#3f8c75'); fill(g, 'rgba(255,255,255,.18)', w*.1, fh*.6, w*.3, fh*.7); fill(g, '#cfd8d3', w*.98, fh*.55, w*.02, fh*1.05);
      fill(g, '#e9e6dc', 0, fh*1.6, w, 6); fill(g, '#e2dccb', 0, fh*1.65, w, fh*1.35);
      fill(g, '#f7f5ef', 0, fh*1.65, w*.07, fh*1.35); fill(g, '#ffffff', w*.2, fh*2.0, w*.6, fh*.62); glassGrad(g, w*.23, fh*2.05, w*.54, fh*.52, '#7d8a90', '#4a565c'); fill(g, '#ffffff', w*.49, fh*2.05, w*.02, fh*.52); fill(g, '#ffffff', w*.23, fh*2.25, w*.54, 3); }},
  screen:    {bay:2.0, floor:2.0, draw(g, w, h){ fill(g, '#f1efe9', 0, 0, w, h); const n = 5, cw = w/n; for (let i=0;i<n;i++) for (let j=0;j<n;j++){ fill(g, '#6d726f', i*cw+cw*.22, j*cw+cw*.22, cw*.56, cw*.56); fill(g, '#9aa09c', i*cw+cw*.22, j*cw+cw*.22, cw*.56, cw*.12); } speckle(g, w, h, .06, 300); }},
  myc:       {bay:4.2, floors:5, full:true, draw(g, w, h){ const fh = h/5;
      // drone + tour: open arcade with brick piers, a glass floor, a brick floor, then two white floors with windows
      fill(g, '#2f3a3a', 0, h - fh, w, fh); fill(g, '#5b6a68', 0, h - fh*.35, w, fh*.35); brickCourses(g, w*.38, h - fh, w*.24, fh, [160,76,52], 8, 2); fill(g, '#f3f1ec', w*.36, h - fh*.12, w*.28, fh*.12);
      fill(g, '#f3f1ec', 0, h - fh - 6, w, 8); glassGrad(g, 0, h - 2*fh, w, fh - 6, '#4f8f84', '#22524b'); fill(g, 'rgba(255,255,255,.15)', w*.1, h - 2*fh + 6, w*.3, fh*.6);
      { const y = h - 3*fh; brickCourses(g, 0, y, w, fh, [162,80,58], 9, 5); fill(g, '#f3f1ec', 0, y + fh*.86, w, fh*.14); fill(g, '#f3f1ec', w*.22, y + fh*.24, w*.56, fh*.46); glassGrad(g, w*.26, y + fh*.28, w*.48, fh*.38, '#9fd0c6', '#5d958b'); }
      for (let f = 3; f < 5; f++){ const y = h - (f+1)*fh; fill(g, '#f3f1ec', 0, y, w, fh); fill(g, '#dedbd3', 0, y + fh - 3, w, 3); glassGrad(g, w*.28, y + fh*.3, w*.44, fh*.38, '#8fbfb6', '#557f78'); fill(g, '#f3f1ec', w*.49, y + fh*.3, w*.02, fh*.38); } }},
  gym:       {bay:3.0, floor:4.8, draw(g, w, h){ brickCourses(g, 0, 0, w, h, [160,76,52], 12, 5); fill(g, '#f5f4f0', w*.12, h*.18, w*.76, h*.62); glassGrad(g, w*.17, h*.23, w*.66, h*.52, '#3c4a4c', '#1f2a2c'); g.fillStyle='rgba(255,255,255,.12)'; g.fillRect(w*.2, h*.25, w*.2, h*.45); }},
  white_box: {bay:3.0, floor:3.8, draw(g, w, h){ fill(g, '#eceae4', 0, 0, w, h); fill(g, '#cfccc4', 0, 0, w, 3); fill(g, '#cfccc4', 0, 0, 3, h); glassGrad(g, w*.1, h*.35, w*.8, h*.3, '#8fb9b4', '#4f7f7a'); speckle(g, w, h, .05, 300); }},
  dorm:      {bay:3.4, floor:3.2, draw(g, w, h){ brickCourses(g, 0, 0, w, h, [140,72,54], 10, 5); fill(g, '#f4f3ef', 0, h*.84, w, h*.16); fill(g, '#f4f3ef', w*.2, h*.18, w*.6, h*.56); glassGrad(g, w*.24, h*.22, w*.52, h*.48, '#b9e0d6', '#6fa79c'); fill(g, '#f4f3ef', w*.49, h*.22, w*.02, h*.48); }},
  beige:     {bay:3.6, floor:3.8, draw(g, w, h){ fill(g, '#d9ccb0', 0, 0, w, h); speckle(g, w, h, .06, 400); fill(g, '#f1ece0', 0, h*.7, w, h*.05); glassGrad(g, w*.08, h*.3, w*.84, h*.38, '#59656a', '#2c3438'); fill(g, '#cbbd9f', w*.49, h*.3, w*.02, h*.38); }},
  court_glass:{bay:2.4, floor:7.0, draw(g, w, h){ glassGrad(g, 0, 0, w, h, '#9ccfc4', '#3f7c72'); g.fillStyle='rgba(255,255,255,.16)'; g.fillRect(w*.1, h*.1, w*.35, h*.55); fill(g, '#e9ece8', 0, h*.48, w, 5); fill(g, '#dfe3df', 0, 0, 5, h); fill(g, '#f2f2ee', 0, h*.92, w, h*.08); }},
  hall:      {bay:1.0, floor:4.0, draw(g, w, h){ fill(g, '#c4cbc8', 0, 0, w, h); for (let i=0;i<4;i++) fill(g, 'rgba(0,0,0,.08)', i*w/4, 0, w/8, h); glassGrad(g, 0, 0, w, h*.25, '#8fc3bb', '#5f9a93'); }},
  brick:     {bay:2.0, floor:1.0, draw(g, w, h){ brickCourses(g, 0, 0, w, h, [150,70,50], 12, 8); }},
  brick_d:   {bay:2.0, floor:1.0, draw(g, w, h){ brickCourses(g, 0, 0, w, h, [148,62,42], 12, 8); }},
  cream:     {bay:3.2, floor:3.4, draw(g, w, h){ fill(g, '#e9e1cf', 0, 0, w, h); glassGrad(g, w*.2, h*.25, w*.6, h*.45, '#6e7f86', '#3a464b'); fill(g, '#fbf8f0', w*.18, h*.7, w*.64, h*.05); }},
  context:   {bay:3.0, floor:3.4, draw(g, w, h){ fill(g, '#dcdad3', 0, 0, w, h); speckle(g, w, h, .07, 300); glassGrad(g, w*.15, h*.25, w*.7, h*.45, '#8197a0', '#4d5f67'); }},
  concrete:  {bay:4.0, floor:4.0, draw(g, w, h){ fill(g, '#cfcbc2', 0, 0, w, h); speckle(g, w, h, .08, 900); }},
};
const SURFACES = {
  roof_concrete: {tile:10, draw(g, w, h){ fill(g, '#cfccc4', 0, 0, w, h); for (let i=0;i<14;i++){ g.fillStyle=`rgba(90,85,75,${.04+rnd()*.06})`; g.beginPath(); g.arc(rnd()*w, rnd()*h, 15+rnd()*45, 0, 7); g.fill(); } speckle(g, w, h, .10, 4000); g.strokeStyle='rgba(60,55,50,.22)'; g.lineWidth=3; g.strokeRect(0,0,w,h); g.beginPath(); g.moveTo(w/2,0); g.lineTo(w/2,h); g.moveTo(0,h/2); g.lineTo(w,h/2); g.lineWidth=1.5; g.stroke(); }},
  roof_metal:    {tile:4, draw(g, w, h){ fill(g, '#bfc4c3', 0, 0, w, h); for (let i=0;i<16;i++){ fill(g, 'rgba(255,255,255,.35)', i*w/16, 0, w/40, h); fill(g, 'rgba(0,0,0,.16)', i*w/16+w/32, 0, w/48, h); } fill(g,'rgba(0,0,0,.12)',0,h-3,w,3); }},
  leaves:        {tile:3, draw(g, w, h){ fill(g, '#7a7a7a', 0, 0, w, h); for (let i=0;i<1400;i++){ const k=rnd(); g.fillStyle=`rgb(${120+k*135|0},${120+k*135|0},${120+k*135|0})`; g.beginPath(); g.ellipse(rnd()*w, rnd()*h, 4+rnd()*7, 2+rnd()*4, rnd()*3, 0, 7); g.fill(); } }},
  roof_green:    {tile:3, draw(g, w, h){ fill(g, '#5f9e86', 0, 0, w, h); for (let i=0;i<12;i++){ fill(g, 'rgba(255,255,255,.14)', i*w/12, 0, w/40, h); fill(g, 'rgba(0,0,0,.10)', i*w/12+w/24, 0, w/60, h); } }},
  roof_terra:    {tile:6, draw(g, w, h){ fill(g, '#b9765a', 0, 0, w, h); speckle(g, w, h, .08, 1500); }},
  roof_tiles:    {tile:3, draw(g, w, h){ fill(g, '#8e3a2b', 0, 0, w, h); for (let r=0;r<10;r++) for (let c=0;c<10;c++){ const k=.85+rnd()*.3; g.fillStyle=`rgb(${160*k|0},${68*k|0},${50*k|0})`; g.beginPath(); g.arc(c*w/10+(r%2?w/20:0), r*h/10+h/10, w/20, Math.PI, 0); g.fill(); } }},
  roof_glass:    {tile:3, draw(g, w, h){ glassGrad(g, 0, 0, w, h, '#b9cfdf', '#7f9fb8'); fill(g, '#dfe7ec', 0, 0, w, 3); fill(g, '#dfe7ec', 0, 0, 3, h); }},
  roof_dark:     {tile:6, draw(g, w, h){ fill(g, '#5c6567', 0, 0, w, h); speckle(g, w, h, .06, 1200); }},
  grass:   {tile:14, draw(g, w, h){ fill(g, '#9cbf7f', 0, 0, w, h); for (let i=0;i<60;i++){ const k=rnd(); g.fillStyle=`rgba(${70+k*40|0},${120+k*40|0},${50},.10)`; g.beginPath(); g.arc(rnd()*w, rnd()*h, 20+rnd()*60, 0, 7); g.fill(); } speckle(g, w, h, .12, 9000, 2); }},
  ground:  {tile:16, draw(g, w, h){ fill(g, '#dcd9cf', 0, 0, w, h); speckle(g, w, h, .06, 5000); }},
  asphalt: {tile:10, draw(g, w, h){ fill(g, '#a6a7a3', 0, 0, w, h); speckle(g, w, h, .12, 12000, 1.5); }},
  road:    {tile:10, draw(g, w, h){ fill(g, '#8d8f8d', 0, 0, w, h); speckle(g, w, h, .12, 12000, 1.5); }},
  track:   {tile:4, draw(g, w, h){ fill(g, '#c0603d', 0, 0, w, h); speckle(g, w, h, .14, 6000, 1.5); }},
  pavers:  {tile:1.8, draw(g, w, h){ fill(g, '#8a6458', 0, 0, w, h);
      // fan (segmental arc) cobbles, as on the garden paths in the tour
      const R = w/4;
      for (let row = -1; row < 5; row++) for (let col = -1; col < 5; col++){
        const cx = col*R + (row % 2 ? R/2 : 0), cy = row*R*.5 + R;
        for (let ring = 4; ring >= 1; ring--){ const r = R*ring/4, nseg = 2 + ring*2;
          for (let k = 0; k < nseg; k++){ const a0 = Math.PI + Math.PI*k/nseg, a1 = Math.PI + Math.PI*(k+1)/nseg, q = .82 + rnd()*.3;
            g.fillStyle = `rgb(${176*q|0},${98*q|0},${80*q|0})`; g.beginPath(); g.arc(cx, cy, r - 1.2, a0 + .02, a1 - .02); g.arc(cx, cy, Math.max(0, r - R/4 + 1.2), a1 - .02, a0 + .02, true); g.closePath(); g.fill(); } } } }},
  paving:  {tile:2, draw(g, w, h){ fill(g, '#cbbcae', 0, 0, w, h); const n=4; for (let r=0;r<n;r++) for (let c=0;c<n;c++){ const k=.88+rnd()*.2; g.fillStyle=`rgb(${200*k|0},${160*k|0},${136*k|0})`; g.fillRect(c*w/n+2, r*h/n+2, w/n-4, h/n-4); } }},
  herring: {tile:2.4, draw(g, w, h){ fill(g, '#b9a79a', 0, 0, w, h); const s=w/8; for (let i=-8;i<16;i++) for (let j=-8;j<16;j++){ const k=.82+rnd()*.3; g.fillStyle=`rgb(${176*k|0},${92*k|0},${70*k|0})`; g.save(); g.translate((i+j)*s, (j-i)*s); if ((i+j)%2){ g.fillRect(1,1,2*s-2,s-2);} else { g.fillRect(1,1,s-2,2*s-2);} g.restore(); } }},
  water:   {tile:6, draw(g, w, h){ glassGrad(g, 0, 0, w, h, '#5fb8d6', '#3d93b8'); for (let i=0;i<40;i++){ g.strokeStyle='rgba(255,255,255,.18)'; g.lineWidth=2; g.beginPath(); const x=rnd()*w,y=rnd()*h; g.moveTo(x,y); g.quadraticCurveTo(x+20,y-6,x+40,y); g.stroke(); } for (let i=0;i<8;i++) fill(g,'rgba(255,255,255,.5)',0,i*h/8,w,2); }},
  pitch:   {tile:10, draw(g, w, h){ fill(g, '#5f9a4a', 0, 0, w/2, h); fill(g, '#6fab57', w/2, 0, w/2, h); speckle(g, w, h, .1, 5000, 1.5); }},
};
const FACADE_BY_NODE = {bldg_f:'glass_f', bldg_a:'blue_glass', bldg_menara_dynaplast:'blue_glass', bldg_menara_matahari:'matahari', bldg_menara_cimb_niaga:'dark_glass', bldg_x_8floor:'annex', bldg_e:'e_bldg',
  bldg_paddock:'paddock', bldg_myc:'myc', bldg_gym:'gym', bldg_c:'c_bldg', bldg_g:'dorm', bldg_b:'beige', bldg_basketball_court:'court_glass', bldg_basketball_court_bay:'court_glass',
  bldg_futsal_court:'brick', bldg_soccer_stand:'brick', bldg_x_red_roofs:'cream', bldg_w661054038:'concrete'};
const ROOF_BY_MAT = {MAT_tower_glass_roof:'roof_glass', MAT_glass_terra_roof:'roof_terra', MAT_red_roof_roof:'roof_tiles', MAT_brick_green_roof:'roof_green',
  MAT_court_hall_roof:'roof_metal', MAT_sports_hall_roof:'roof_metal', MAT_brick_white_roof:'roof_metal', MAT_beige_roof:'roof_concrete',
  MAT_dark_glass_roof:'roof_dark', MAT_white_box_roof:'roof_concrete', MAT_context_roof:'roof_concrete', MAT_deck_roof:'roof_concrete'};
const GROUND_BY_MAT = {MAT_lawn:'grass', MAT_grass:'grass', MAT_ground:'ground', MAT_parking:'asphalt', MAT_garden_parking:'asphalt',
  MAT_road:'road', MAT_track_run:'track', MAT_path_brick:'pavers', MAT_garden_paving:'paving', MAT_garden_herringbone:'herring',
  MAT_pool:'water', MAT_pitch:'pitch'};

function texMat(key, spec, extra = {}){
  if (matCache[key]) return matCache[key];
  const map = canvasTex(key, 256, 256, spec.draw);
  if (spec.full) map.wrapT = THREE.ClampToEdgeWrapping;
  return matCache[key] = new THREE.MeshStandardMaterial({map, roughness:0.88, metalness:0, ...extra});
}
// Give the mesh UVs in world metres: walls run along the wall (u) and up (v); flat faces use plan x/y.
function worldUV(mesh, sx, sy, mode){
  let g = mesh.geometry;
  if (g.index) g = g.toNonIndexed();
  mesh.updateWorldMatrix(true, false);
  const pos = g.attributes.position, n = pos.count, uv = new Float32Array(n * 2), m = mesh.matrixWorld;
  const P = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), nr = new THREE.Vector3();
  const ca = Math.cos(THREE.MathUtils.degToRad(TRACK.axis)), sa = Math.sin(THREE.MathUtils.degToRad(TRACK.axis));
  for (let i = 0; i + 2 < n; i += 3){
    for (let k = 0; k < 3; k++) P[k].fromBufferAttribute(pos, i + k).applyMatrix4(m);
    nr.crossVectors(e1.subVectors(P[1], P[0]), e2.subVectors(P[2], P[0])).normalize();
    const wall = Math.abs(nr.y) < 0.6, L = Math.hypot(nr.x, nr.z) || 1;
    for (let k = 0; k < 3; k++){
      const p = P[k]; let u, v;
      if (mode === 'axis'){ const X = p.x - TRACK.cx, Y = -p.z - TRACK.cy; u = (X*ca + Y*sa) / sx; v = (-X*sa + Y*ca) / sy; }
      else if (wall && mode === 'facade'){ u = (p.x * -nr.z + p.z * nr.x) / L / sx; v = p.y / sy; }
      else if (mode === 'box'){ const ax = Math.abs(nr.x), ay = Math.abs(nr.y), az = Math.abs(nr.z);
        if (ay >= ax && ay >= az){ u = p.x / sx; v = -p.z / sy; } else if (ax > az){ u = p.z / sx; v = p.y / sy; } else { u = p.x / sx; v = p.y / sy; } }
      else { u = p.x / sx; v = -p.z / sy; }
      uv[(i + k) * 2] = u; uv[(i + k) * 2 + 1] = v;
    }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  mesh.geometry = g;
}
// Signs: drawn on a square canvas that is stretched over w x h metres, so text is squeezed by h/w first.
function signText(g, w, h, text, size, y, colour, k, weight = 'bold'){
  g.fillStyle = colour; g.font = `${weight} ${size}px Inter, Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.save(); g.scale(k, 1); g.fillText(text, w/2/k, y, w*.92/k); g.restore();
}
const uphMark=await loadImage('UPH_LOGO.svg.webp')
const SIGNS = {
};
SIGNS.MAT_wood_slats = {w:4.55, h:3.4, draw(g, w, h){ fill(g, '#6e4a2e', 0, 0, w, h); for (let x = 0; x < w; x += w/40){ fill(g, x % (w/20) < 1 ? '#8a5c38' : '#7a5132', x, 0, w/40 - 1.5, h); } }};   // wood-slat wall at the top of the stairs
SIGNS.MAT_sign_lobby = {w:3.0, h:0.6, draw(g, w, h){ fill(g, '#f2f2ef', 0, 0, w, h); signText(g, w, h, 'LOBBY', h*.72, h*.54, '#8a8c8e', 0.6/3, '600'); }};
// The official UPH College logo (img/uph_college_logo.webp, 5.5 : 1) on the College wall, the lobby and E's roof.
const LOGO_SIGNS = {MAT_logo_college:{w:11, h:2}, MAT_logo_e:{w:13.2, h:2.4}, MAT_logo_lobby:{w:3.3, h:0.6}};
const LOGO = await loadImage('uph_college_logo.webp')
function logoMat(){
  if (matCache.logo) return matCache.logo;
  const c = document.createElement('canvas'); c.width = 2048; c.height = 372;
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const m = new THREE.MeshStandardMaterial({map:t, transparent:true, alphaTest:0.4, roughness:0.45});
  const draw = () => { const g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height); g.drawImage(LOGO, 0, 0, c.width, c.height);g.clearRect(904,325,1144,47); t.needsUpdate = true; };
  draw();
  return matCache.logo = m;
}
// UVs for a sign board: each face shows the whole sign, reading left to right from in front of it.
function signUV(mesh, w, h){
  let g = mesh.geometry; if (g.index) g = g.toNonIndexed();
  mesh.updateWorldMatrix(true, false);
  const pos = g.attributes.position, n = pos.count, uv = new Float32Array(n * 2), m = mesh.matrixWorld;
  const box = new THREE.Box3().setFromObject(mesh), c = box.getCenter(new THREE.Vector3()), up = new THREE.Vector3(0, 1, 0);
  const P = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), nr = new THREE.Vector3(), r = new THREE.Vector3();
  for (let i = 0; i + 2 < n; i += 3){
    for (let k = 0; k < 3; k++) P[k].fromBufferAttribute(pos, i + k).applyMatrix4(m);
    nr.crossVectors(e1.subVectors(P[1], P[0]), e2.subVectors(P[2], P[0])).normalize();
    r.crossVectors(nr.clone().negate(), up).normalize();
    for (let k = 0; k < 3; k++){
      uv[(i + k) * 2] = P[k].clone().sub(c).dot(r) / w + 0.5;
      uv[(i + k) * 2 + 1] = (P[k].y - box.min.y) / h;
    }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); mesh.geometry = g;
}
const CROWNS = [];
function applyRealism(root){
  root.children.forEach(top => top.traverse(o => {
    if (!o.isMesh || Array.isArray(o.material)) return;
    const mn = o.material.name || '', node = top.name;
    if (mn.startsWith('MAT_crown')){
      if (!CROWNS.length) for (let i = 0; i < 6; i++){
        const c = o.material.clone(); const k = 0.82 + i * 0.07;
        c.color.setRGB(o.material.color.r * k * (1 + (i % 2) * .08), o.material.color.g * k, o.material.color.b * k * (1 - (i % 3) * .06));
        c.roughness = 0.95; c.flatShading = false; c.map=null; c.color.set(['#608b4c','#527e4a','#426e44','#73944c','#679150','#567e3f'][i]); CROWNS.push(c);
      }
      let hsh = 0; for (const ch of node) hsh = (hsh * 31 + ch.charCodeAt(0)) | 0;
                // keep the model's smooth crown normals
      o.material = CROWNS[Math.abs(hsh) % CROWNS.length];
      return;
    }
    if (mn === 'MAT_canopy_glass'){ // glass roofs: see-through
      o.material = matCache.canopy || (matCache.canopy = new THREE.MeshStandardMaterial({color:0xcfe8ea, transparent:true, opacity:0.6, roughness:0.1, metalness:0.2, side:THREE.DoubleSide}));
      o.castShadow = false; return;
    }
    if (GROUND_BY_MAT[mn]){
      const key = GROUND_BY_MAT[mn], spec = SURFACES[key];
      const extra = key === 'water' ? {roughness:0.15, metalness:0.1} : {};
      worldUV(o, spec.tile, spec.tile, key === 'pitch' ? 'axis' : 'plan');
      o.material = texMat(key, spec, extra);
      return;
    }
    if (LOGO_SIGNS[mn]){
      signUV(o, LOGO_SIGNS[mn].w, LOGO_SIGNS[mn].h);
      o.material = logoMat(); o.castShadow = false;
      return;
    }
    if (SIGNS[mn]){
      const sg = SIGNS[mn];
      signUV(o, sg.w, sg.h);
      o.material = texMat(mn, {draw:sg.draw}, {roughness:0.5});
      o.material.map.wrapS = o.material.map.wrapT = THREE.ClampToEdgeWrapping;
      return;
    }
    if (!node.startsWith('bldg_')) return;
    if (mn.endsWith('_roof')){
      const key = ROOF_BY_MAT[mn]; if (!key) return;
      const spec = SURFACES[key];
      worldUV(o, spec.tile, spec.tile, 'plan');
      o.material = texMat(key, spec, key === 'roof_dark' ? {roughness:0.4, metalness:0.2} : key === 'roof_glass' ? {roughness:0.1, metalness:0.08, envMapIntensity:1.6} : {});
      return;
    }
    if (mn.endsWith('_wall')){
      let key = FACADE_BY_NODE[node];
      if (mn === 'MAT_brick_green_wall') key = 'brick_d';
      else if (mn === 'MAT_hope_glass_wall') key = 'hope_glass';
      else if (!key) key = mn === 'MAT_context_wall' ? 'context' : 'concrete';
      const spec = FACADES[key];
      const glassy = /glass/.test(key);
      if (spec.full){ const bb = new THREE.Box3().setFromObject(o); worldUV(o, spec.bay, Math.max(1, bb.max.y - Math.max(0, bb.min.y)), 'facade'); }
      else worldUV(o, spec.bay, spec.floor, 'facade');
      if (spec.full) canvasTex('f_' + key, 256, 64 * spec.floors, spec.draw);
      o.material = texMat('f_' + key, spec, glassy ? {roughness:0.12, metalness:0.08, envMapIntensity:1.6} : {});
    }
  }));



}
// Refine surface contrast and simplify the diagram-like sport and roof textures.
const solid=(color,grain=0)=> (g,w,h)=>{fill(g,color,0,0,w,h);if(grain)speckle(g,w,h,grain,3000)}
SURFACES.grass.draw=(c,w,h)=>{fill(c,'#88ad6c',0,0,w,h);speckle(c,w,h,.064,41000,1.35)}
SURFACES.ground.draw=solid('#e1ddcf',.025)
SURFACES.asphalt.draw=solid('#898b88',.06)
SURFACES.road.draw=solid('#8f9390',.04)
SURFACES.track.draw=solid('#bb6843',.1)
SURFACES.roof_concrete.draw=(g,w,h)=>{fill(g,'#d0cfc8',0,0,w,h);g.strokeStyle='#babbb7';g.strokeRect(0,0,w,h);speckle(g,w,h,.045,2400)}
SURFACES.pitch.draw=(g,w,h)=>{fill(g,'#81aa5c',0,0,w,h);fill(g,'#89b161',0,0,w/2,h);speckle(g,w,h,.08,4000)}
FACADES.glass_f.floor=50.6/13
FACADES.glass_f.draw=(g,w,h)=>{glassGrad(g,0,0,w,h,'#6fada3','#326764');fill(g,'#24535b',0,h*.62,w,h*.35);for(let i=0;i<3;i++)fill(g,'#abc3c0',0,h*i/3,w,3);fill(g,'#b7cecb',0,0,6,h)}
FACADE_BY_NODE.bldg_w661054039='glass_f'
FACADES.blue_glass.draw=FACADES.dark_glass.draw
FACADES.blue_glass.floor=50.6/11
FACADE_BY_NODE.bldg_w878047881=FACADE_BY_NODE.bldg_w878047882='matahari'
const get=n=>base.getObjectByName(n)
// B has six floors, confirmed on site. Panelled beige walls, separate windows, a plain top storey with small openings.
const B_HEIGHT=21.6
get('bldg_b').scale.y=B_HEIGHT/15.2
FACADES.beige={bay:4.1,floors:6,full:true,draw(g,w,h){const fh=h/6
 for(let f=0;f<6;f++){const y=h-(f+1)*fh
  fill(g,f===5?'#e6dcc4':'#d5c8ab',0,y,w,fh);speckle(g,w,h,.012,120)
  g.fillStyle='rgba(120,104,78,.33)';g.fillRect(0,y+fh-1.5,w,1.5);g.fillRect(0,y+fh*.2,w,1);g.fillRect(w*.02,y,1.5,fh)
  if(f===5)for(let k of [.2,.62]){fill(g,'#efe8d8',w*k-3,y+fh*.32,w*.18+6,fh*.44);glassGrad(g,w*k,y+fh*.36,w*.18,fh*.36,'#6f8d86','#34464a')}
  else{fill(g,'#efe8d8',w*.15,y+fh*.27,w*.7,fh*.5);glassGrad(g,w*.17,y+fh*.3,w*.66,fh*.43,f%2?'#5b8b7d':'#59656a','#28383b');fill(g,'#e9e1d0',w*.49,y+fh*.3,w*.02,fh*.43);fill(g,'#e9e1d0',w*.28,y+fh*.3,w*.012,fh*.43)}
 }}}
for(const o of [...base.children]) if(/^(label|Camera)/.test(o.name))o.removeFromParent()
for(let n of ['bldg_w878047881','bldg_w878047882'])get(n).scale.y=77.8/30
// The source exports some decorative objects with the same material as their parent.
base.updateMatrixWorld(true)
get('bldg_paddock_sign').removeFromParent()
get('bldg_c').removeFromParent()
applyRealism(base)
for(let n of ['road','pavers','pitch','paving','herring','water','track','asphalt','grass','ground','roof_metal'])if(matCache[n])matCache[n].side=T.DoubleSide
for(let o of base.children.filter(o=>o.name.startsWith('road_')))o.traverse(m=>{if(m.isMesh)m.material.side=T.DoubleSide})
const root=new T.Scene();root.name='UPH Lippo Karawaci'
const angle=19*Math.PI/180, Y=new T.Vector3(0,1,0)
base.rotation.y=angle;base.name='OSM_base';root.add(base);root.updateMatrixWorld(true)
const group=(name,p=root)=>{let g=new T.Group();g.name=name;p.add(g);return g}
const mat=new Map(),cache=new Map()
function surface(c){if(c.isMaterial)return c;if(!mat.has(c)){let m=new T.MeshStandardMaterial({color:c,roughness:.78});m.name=c;mat.set(c,m)}return mat.get(c)}
// Plants are exported as positions and sizes (FLORA); the viewer grows them. Simple stand-ins take part in the clearance
// checks and are removed before the export.
const FLORA=[],HEDGES=[],HEDGE='#57773a',VEG=new T.MeshStandardMaterial({color:'#4e794b'});VEG.name='flora_proxy'
const KIND={rain:0,round:1,palm:2,bush:3}
let veg=false
const asVeg=fn=>{veg=true;try{fn()}finally{veg=false}}
function part(g,geo,c,x,y,z,rot=0){
 if(veg)c=VEG
 let m=surface(c);if(!cache.has(g))cache.set(g,new Map());let k=cache.get(g);if(!k.has(m))k.set(m,[])
 if(geo.index)geo=geo.toNonIndexed()
 k.get(m).push(geo.rotateY(rot).translate(x,y,z))
}
const box=(g,c,x,y,z,w,h,d,rot=0)=>part(g,new T.BoxGeometry(w,h,d),c,x,y,z,rot)
const round=(g,c,x,y,z,r,h,s=12,r2=r)=>part(g,new T.CylinderGeometry(r2,r,h,s),c,x,y,z)
function bar(g,c,a,b,width,height,y){if(c===HEDGE&&!veg){HEDGES.push({g,a,b,width,height,y});return asVeg(()=>bar(g,c,a,b,width,height,y))}let [x,z]=a,[u,v]=b;box(g,c,(x+u)/2,y,(z+v)/2,Math.hypot(u-x,v-z)+.02,height,width,-Math.atan2(v-z,u-x))}
function placard(g,text,x,y,z,w,h,r=0,bg='#144547',ink='#fffbea'){
 const t=canvasTex('text_'+text,1024,Math.max(50,1024*h/w|0),(c,W,H)=>{fill(c,bg,0,0,W,H);c.fillStyle=ink;c.font='bold '+(H*.64)+'px Arial';c.textAlign='center';c.textBaseline='middle';c.fillText(text,W/2,H*.53,W*.94)})
 part(g,new T.PlaneGeometry(w,h),new T.MeshStandardMaterial({map:t}),x,y,z,r)
}
const white='#efede3',stone='#bdbbb1',glass='#225859',steel='#526262',brown='#904e3e',black='#263437',gray='#797e7b',light='#d7ded9',gold='#d7ac59'
function edges(g,pts,c,w,h,y){pts.forEach((p,i)=>bar(g,c,p,pts[(i+1)%pts.length],w,h,y))}
function envelope(g,c,x,z,w,d,y,h=.4,th=.2){edges(g,[[x-w/2,z-d/2],[x+w/2,z-d/2],[x+w/2,z+d/2],[x-w/2,z+d/2]],c,th,h,y)}
// Frontage of Paddock. The open ground section is directly accessible by camera.
for(const n of ['paddock','paddock_1'])get(n).removeFromParent()
const p=group('Paddock_frontage')
box(p,white,-75,4.65,-187.7,226,.44,16.8)
box(p,glass,-75,6.87,-187.6,226,4.02,16.3)
box(p,white,-75,8.83,-187.6,226,.32,16.7)
box(p,white,-75,9.39,-187.6,225,.52,16.5)

for(let x=-187;x<38;x+=3){
 box(p,steel,x,6.86,-195.81,.087,4.02,.16)
 if(x<-181||x>=-169&&x<-149||x>-82){
  box(p,white,x+1.5,2.32,-192,3,4.33,7)
  box(p,glass,x+1.5,2.36,-195.54,1.92,2,.14)
  box(p,white,x+1.5,2.36,-195.65,.08,2,.1)
  box(p,white,x+1.5,2.8,-195.65,2,.08,.1)
 }
 if((x+187)%6===0&&x!==-175){
  for(let z of [-195.7,-180.5])box(p,white,x===-91&&z===-180.5?-93.44:x,2.31,z,.43,4.5,.43)
  box(p,light,x,4.19,-188,.33,.48,16.75)
 }
 if(x>-81||x>=-161&&x<-149)bar(p,white,[x,-196.6],[x-1,-200.4],.07,.02,.157)
}
box(p,light,-22.5,2.22,-188.5,119,4.35,1)
for(let x=-187;x<37;x+=4)box(p,white,x,9.9,-187.8,.08,.12,16.6)
const f=group('F_detail')
const fp=[[42.1,-185.7],[69.2,-186.6],[99.9,-144.8],[70.4,-145.6]]
edges(f,fp,white,.37,.6,15.4);edges(f,fp,light,.3,.45,50.6)
for(let i=0;i<4;i++){
 let [x,z]=fp[i],[a,b]=fp[(i+1)%4],l=Math.hypot(a-x,b-z),u=(a-x)/l,v=(b-z)/l,rot=-Math.atan2(v,u)
 function post(t,d,y,w,h,depth,col){box(f,col,x+u*t+v*d,y,z+v*t-u*d,w,h,depth,rot)}
 for(let j=0;j<Math.round(l/6);j++)post((j+.5)*l/Math.round(l/6),.12,7.8,.66,15.4,.7,white)
 if(i%2===0){
   post(l*.5,.15,26.8,6.8,53.6,.82,brown);post(l*.5,.63,25.5,3,51.1,.15,glass)
   for(let k=1;k<14;k++)post(l*.5,.69,k*50.6/13,6.9,.14,.13,light)
 }else{
   for(let k=0;k<6;k++)post(l*.5,2.25-k*.33,.08+k*.165,l*.81,.165,.38,gray)
   post(l*.5,1.78,5.65,l*.5,.22,3.7,'#8bb3b1')
 }
}
box(f,brown,71,51.9,-166,40,3.14,7.5,-.955)
box(f,stone,71,53.5,-166,40.2,.18,7.6,-.955)
for(let i=0;i<7;i++)box(f,steel,61+i*3,52.1,-174+i*4.24,2.6,1.9,7.64,-.955)
const annex=group('Annex_detail')
for(let k=1;k<=8;k++){
 if(k>=4)envelope(annex,white,8.8,-164.86,60.6,20.86,k*3.8,.34,.33)
 else{
  for(let x of [-21.414,39.052])box(annex,white,x,k*3.8,-164.86,.33,.34,20.86)
  box(annex,white,8.8,k*3.8,-175.29,60.6,.34,.33)
 }
}
box(annex,glass,35,20.58,-154.8,7.4,19.5,1)
for(let x=31.3;x<=39;x+=1.5)box(annex,light,x,20.58,-154.2,.11,19.5,.15)
box(annex,light,4.4,30.85,-165,49,1,17)
for(let i=0;i<10;i++)round(annex,'#5495ae',31+i%5*1.5,31.49,-166+Math.floor(i/5)*1.5,.68,2)
const roofs=group('Academic_rooflines')
for(const [x,z,w,d,y] of [[-110,-142,32,63,19],[-53.7,-171,67,14.7,20.9],[-124,-23,87,40,B_HEIGHT],[-123,-56,21,32,B_HEIGHT]]){
 if(y!==B_HEIGHT)envelope(roofs,white,x,z,w,d,y+.24,.5)
 for(let j=0;j<6;j++){
 let xx=x-w*.38+j*2.35,zz=z-d*.5+3
 box(roofs,light,xx,y+.6,zz,1.95,1.15,1.7);round(roofs,steel,xx,y+1.21,zz,.6,.08)
 }
}
// B's thin overhanging eaves follow the mapped outline, with the white lift tower in the western court.
{
 const seen=new Map(),v=new T.Vector3()
 get('bldg_b').traverse(k=>{if(!k.isMesh)return;const p=k.geometry.attributes.position,ix=k.geometry.index
  const at=i=>v.fromBufferAttribute(p,ix?ix.getX(i):i).applyMatrix4(k.matrixWorld).toArray().map(q=>+q.toFixed(2))
  for(let i=0;i<(ix?ix.count:p.count);i+=3){const t=[at(i),at(i+1),at(i+2)]
   for(let e=0;e<3;e++){const a=t[e],b=t[(e+1)%3];if(a[1]<B_HEIGHT-.05||b[1]<B_HEIGHT-.05||t.every(q=>q[1]>B_HEIGHT-.05))continue
    const key=[a,b].map(q=>q[0]+','+q[2]).sort().join('|');seen.set(key,[a,b])}}})
 for(const [a,b] of seen.values())bar(roofs,'#ece6d8',[a[0],a[2]],[b[0],b[2]],2.1,.42,B_HEIGHT+.12)
 if(!seen.size)throw Error('B eaves missing')
 box(roofs,'#eceeed',-145,11.4,3.1,5.4,22.8,4.4);for(let k=0;k<7;k++)box(roofs,'#c4cdce',-145,1.9+k*3.3,5.33,5.42,.1,.05);for(let k of [-1.5,0,1.5])box(roofs,'#9fb5b8',-145+k,11.4,5.33,.55,21.6,.05)
}
for(let j=0;j<6;j++){
 const col=j<3?brown:white
 box(roofs,col,-54,1.75+3.48*j,-179.28,66.8,3.48,1.05)
 box(roofs,white,-54,3.36+j*3.48,-179.89,67,.31,.24)
 for(let i=0;i<19;i++){
 let x=-84.6+i*3.4
 box(roofs,white,x,1.85+3.48*j,-179.84,1.55,1.82,.16)
 box(roofs,j<3?'#497f71':'#7c8e8e',x,1.85+3.48*j,-179.96,1.35,1.6,.1)
 }
}
box(roofs,white,-53,15.1,-180.52,6.84,12.33,1.25)
box(roofs,brown,-53,6.5,-180.52,6.84,6.1,1.25)
for(let j=0;j<4;j++)box(roofs,white,-53,3.44+j*3.48,-181.15,6.93,.24,.15)
for(let n of ['bldg_e_sign','bldg_e_sign_post','bldg_e_sign_post001'])get(n).position.add(new T.Vector3(-23,0,-3.6).applyAxisAngle(Y,-angle))
box(roofs,white,-54,21.29,-171.3,62,.82,13)

// Building D. Move the steeple above the entrance, open the bay and inset the lobby.
for(let name of ['bldg_d_entrance','bldg_d_entrance_door'])get(name).removeFromParent()
for(let node of [...get('bldg_d').children]){
 if(!/^bldg_d_(tower|spire)/.test(node.name))continue
 node.position.add(new T.Vector3(.16,0,10.5).applyAxisAngle(Y,-angle))
 if(node.name==='bldg_d_tower'){
 const pos=node.geometry.attributes.position
 for(let i=0;i<pos.count;i++)if(pos.getY(i)<18.4)pos.setY(i,18.4)
 pos.needsUpdate=true
 }
}
const face=get('bldg_d_1'),geo=face.geometry,point=geo.attributes.position,idx=[]
for(let i=0;i<point.count;i+=3){
 const pts=[0,1,2].map(j=>new T.Vector3().fromBufferAttribute(point,i+j).applyMatrix4(face.matrixWorld))
 if(pts.every(p=>p.x<12.35))continue
 idx.push(i,i+1,i+2)
}
geo.setIndex(idx)
get('bldg_d_windows').traverse(o=>{
 if(!o.isMesh)return
 const geom=o.geometry.index?o.geometry.toNonIndexed():o.geometry,pt=geom.attributes.position,indices=[]
 for(let i=0;i<pt.count;i+=3){
 let u=new T.Vector3().fromBufferAttribute(pt,i).applyMatrix4(o.matrixWorld)
 if(u.x<15.5&&u.z< -55.93&&u.z> -110.5)continue
 indices.push(i,i+1,i+2)
 }
 geom.setIndex(indices);o.geometry=geom
})
for(let [n,x,z] of [['0343',0,17],['0344',-3,-12],['0367',-5,8],['0376',0,10],['0377',-10,-10],['0381',-3,9],['0382',0,12],['0388',7,-13],['0390',-2,-10],['0391',7,-10]]){
 let o=get('tree_'+n);o.position.add(new T.Vector3(x,0,z).applyAxisAngle(Y,-angle))
}
const d=group('D_arch')
box(d,stone,9.2,.153,-94.45,6,.15,10)
let arch=new T.Shape()
arch.moveTo(-14.9,0);arch.lineTo(-4,0);arch.lineTo(-4,4.6);arch.absarc(0,4.6,4,Math.PI,0,true);arch.lineTo(4,0);arch.lineTo(8.7,0);arch.lineTo(8.7,18.45);arch.lineTo(-14.9,18.45);arch.closePath()
let brick=matCache.f_brick_d
const ar=new T.ExtrudeGeometry(arch,{depth:1.1,bevelEnabled:false}),uv=ar.attributes.uv
for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)/2,uv.getY(i))
part(d,ar,brick||brown,13.04,0,-94.4,-Math.PI/2-.011)
const trim=new T.Shape()
trim.moveTo(-5,0);trim.lineTo(-4,0);trim.lineTo(-4,4.6);trim.absarc(0,4.6,4,Math.PI,0,true);trim.lineTo(4,0);trim.lineTo(5,0);trim.lineTo(5,4.6);trim.absarc(0,4.6,5,0,Math.PI,false);trim.closePath()
part(d,new T.ExtrudeGeometry(trim,{depth:1.34,bevelEnabled:false}),white,12.1,0,-94.4,-Math.PI/2)
box(d,stone,16.3,.16,-94.4,12,.17,8)
for(let z of [-98.48,-90.32])box(d,light,17.67,4.6,z,10,9.2,.18)
box(d,white,17.67,8.87,-94.4,10,.32,8)
box(d,glass,22.55,4.5,-94.4,.24,9,8.3)
for(let z=-98.4;z<-90;z+=1.34)box(d,light,22.36,2.2,z,.16,4.4,.075)
for(let z of [-106.3,-101.9]){
 for(let y of [2,5.8,9.6,13.4,17.2]){
 box(d,white,11.56,y,z,.19,2.62,3.1)
 box(d,steel,11.43,y,z,.08,2.35,2.82)
 box(d,light,11.37,y,z,.09,2.4,.087)
 }
}
for(let i=0;i<6;i++){
 let z=-82.95+i*4.86
 for(let j=0;j<5;j++){
  const h=1.9+3.78*j,xx=14.92+(z+86)*.011
  box(d,white,xx,h,z,.32,3.13,3.39)
  box(d,'#566866',xx-.2,h,z,.12,2.93,3.12)
  for(let t of [-.52,.52])box(d,light,xx-.3,h,z+t,.085,3,.08)
  box(d,white,xx-.3,h+.58,z,.1,.085,3.22)
 }
}
for(let z of [-97.1,-94.4,-91.7]){
 box(d,white,11.73,13.43,z,.32,6.87,1.9)
 box(d,glass,11.54,13.43,z,.11,6.54,1.62)
 for(let h of [11,13.45,16])box(d,light,11.45,h,z,.09,.11,1.72)
 box(d,light,11.45,13.43,z,.09,6.54,.08)
}
const letters=canvasTex('arch_sign',1536,800,(c,w,h)=>{
 const str='WITH GOD ALL THINGS ARE POSSIBLE'
 c.font='bold 52px Arial';c.textAlign='center';c.textBaseline='middle';c.fillStyle='#293738'
 for(let i=0;i<str.length;i++){let a=(i/(str.length-1)-.5)*2.4;c.save();c.translate(w/2+Math.sin(a)*674,h-28-Math.cos(a)*674);c.rotate(a);c.fillText(str[i],0,0);c.restore()}
})
part(d,new T.PlaneGeometry(10.25,5.34),new T.MeshStandardMaterial({map:letters,transparent:true,depthWrite:false,alphaTest:.025}),10.73,7.13,-94.4,-Math.PI/2)
// Covered stand, stepped seating and posts.
const sport=group('Athletics')
for(let i=0;i<9;i++)box(sport,'#bcbcb2',166.1+i*.57,1.08+i*.42,-52.3,.64,.45,83)
for(let i=0;i<=10;i++)box(sport,white,168.2,5.5,-97+i*8.95,.32,9,.32)
for(let z of [-148,-145,-142,-139,-136,-133])box(sport,'#94e6ed',22.9,.734,z,34,.045,.084)
// The pool deck stays open. Only the athletics field retains its stepped stand.
const paving=group('Entry_and_parking'),garden=group('Planting'),cars=group('Vehicles')
let seed2=4958
const rand=()=> (seed2=seed2*16807%2147483647)/2147483647
function tree(x,z,h,ctx=false){
 const g=ctx?woods:garden
 veg=true;if(!ctx)FLORA.push({g,x,y:0,z,h:h*1.02,r:h*.52,kind:KIND.rain})
 round(g,'#655644',x,h*.3,z,h*.023,h*.6,7,h*.013)
 let col=['#4e794b','#466e48','#5f8648','#6d8d50','#416d56'][Math.floor(rand()*5)]
 let k=ctx?2:5
 for(let i=0;i<k;i++){
  let t=i*6.28/k,r=h*(ctx?.14:.27),s=h*(.26+rand()*.109)
  part(g,new T.IcosahedronGeometry(1,ctx?0:1).scale(s,h*(.18+rand()*.095),s*.92),col,x+Math.sin(t)*r,h*(.64+rand()*.15),z+Math.cos(t)*r)
 }
 veg=false
}
function palm(g,x,y,z,h){FLORA.push({g,x,y,z,h,r:Math.min(3.2,h*.42),kind:KIND.palm});asVeg(()=>round(g,'#8b8172',x,y+h*.45,z,.16,h*.9,7))}
function hedge(a,b){
 bar(garden,'#57773a',a,b,1,.87,.64);bar(garden,stone,a,b,1.25,.24,.24)
}
function vehicle(x,z,rot=0){
 let color=['#f0ece4','#4d5859','#244553','#a6aba6','#ecece6','#9f5744','#34383c'][Math.floor(rand()*7)]
 const car=(c,h,w,y,d,l=0)=>box(cars,c,x+Math.sin(rot)*l,y,z+Math.cos(rot)*l,w,h,d,rot)
 car(black,.34,1.86,.48,3.9);car(color,.58,1.86,.78,4.34);car('#344751',.57,1.69,1.32,2.88,-.27);car(color,.13,1.65,1.61,2.72,-.27)
 for(let sx of [-1,1])for(let sz of [-1,1]){
  let tx=x+Math.cos(rot)*sx*.868+Math.sin(rot)*sz*1.384
  let tz=z-Math.sin(rot)*sx*.868+Math.cos(rot)*sz*1.384
  part(cars,new T.CylinderGeometry(.309,.309,.194,10).rotateZ(Math.PI/2),'#292e30',tx,.421,tz,rot)
  part(cars,new T.CylinderGeometry(.164,.164,.207,10).rotateZ(Math.PI/2),'#929998',tx,.421,tz,rot)
 }
 for(let l of [-2.18,2.18])car(l>0?white:'#af4534',.12,1.65,.87,.04,l)
}

// Paved link between Gate 2 and the side of D, aligned to the OSM service road.
for(let x=-48;x<-10;x+=8)tree(x,42,12+rand()*4)
for(let z of [-39,-28,-17,-6,5])tree(-18,z,11+rand()*6)
for(let x=15;x<45;x+=10)tree(x,-54.6,10+rand()*6)
for(let x=-160;x<-137;x+=9)tree(x,-103,13+rand()*6)
for(let z of [-72,-60])tree(-69,z,12+rand()*7)
for(let x=-174;x<35;x+=12)if(rand()<.58)vehicle(x===-174?-164.8:x,-202,Math.PI/2)
for(let n of ['bldg_w878047881','bldg_w878047882']){
 const o=get(n),center=new T.Box3().setFromObject(o).getCenter(new T.Vector3())
 const g=group(n+'_crown')
 for(let i=0;i<3;i++)box(g,white,center.x,78+i*1.4,center.z,21-i*3,1.4,20-i*3)
 round(g,'#819b98',center.x,84,center.z,9.1,5,8,2.4)
}
const woods=group('Context_planting')
for(let i=0;i<520;i++){
 let x=rand()*780-395,z=rand()*76-350
 if(i>290){x=rand()*540-210;z=rand()*96+195}
 if(i>451){x=262+rand()*49;z=rand()*195-155}
 tree(x,z,9+rand()*16,true)
}
// Continuous solid frontage panels. The western end joins the existing hedge.
const fenceLine=group('Paddock_parking_barrier',paving)
const panelRun=[[-176.265,-204.056],[-171.2,-205],[-166.4,-205],[-161.6,-205],[-156.8,-205],[-152,-205],[-147.2,-205],[-142.4,-205]]
for(let j=0;j<37;j++)panelRun.push([-137.6+j*4.8,-205])
panelRun.push([38,-205])
for(let j=0;j<panelRun.length;j++){
 const [x,z]=panelRun[j]
 box(fenceLine,steel,x,1.20,z,.138,2.26,.141)
 if(j)bar(fenceLine,light,panelRun[j-1],[x,z],.084,1.5,1.47)
}

// V2. Ground-level reference pass, in metres in the campus working frame.
const west=-Math.PI/2, V3=T.Vector3, cream='#f4edda', iron='#293237', warm='#b8aea0', walnut='#644132'
const polished=new T.MeshStandardMaterial({color:'#dfddda',metalness:.52,roughness:.28})
const pane=new T.MeshStandardMaterial({color:'#367474',roughness:.14,metalness:.15,transparent:true,opacity:.42,side:T.DoubleSide,depthWrite:false})
const skyPane=new T.MeshStandardMaterial({color:'#94c8cb',roughness:.15,transparent:true,opacity:.39,side:T.DoubleSide,depthWrite:false})
function beam(g,c,a,b,r=.045,r2=r,n=7){
 let start=new V3(...a),end=new V3(...b),v=end.clone().sub(start),p=start.add(end).multiplyScalar(.5)
 let geo=new T.CylinderGeometry(r2,r,v.length()+.012,n)
 geo.applyQuaternion(new T.Quaternion().setFromUnitVectors(Y,v.normalize()))
 part(g,geo,c,...p.toArray())
}
function oval(g,c,x,y,z,a,b,d,rx=0,rz=0,detail=1){
 part(g,new T.IcosahedronGeometry(1,detail).scale(a,b,d).rotateX(rx).rotateZ(rz),c,x,y,z)
}
function tile(name,fn,size=512){let m=new T.MeshStandardMaterial({map:canvasTex(name,size,size,fn),roughness:.77});m.name=name;return m}
function textureBox(g,m,x,y,z,w,h,d,sx=2,sy=sx){
 let o=new T.Mesh(new T.BoxGeometry(w,h,d));o.position.set(x,y,z);worldUV(o,sx,sy,'box');part(g,o.geometry,m,x,y,z)
}
function brickSurface(name,co,grout){
 return tile(name,(ctx,w,h)=>{
  fill(ctx,grout,0,0,w,h)
  for(let j=0;j<16;j++)for(let i=-1;i<8;i++){
    let k=.88+rnd()*.22
    fill(ctx,'rgb('+co.map(v=>Math.round(v*k)).join(',')+')',(i+j%2*.5)*w/8+1.2,j*h/16+1.3,w/8-2.4,h/16-2.6)
  }
  speckle(ctx,w,h,.18,18000)
 })
}
const coursed=brickSurface('College brick',[145,78,52],'#bd967e'),fired=brickSurface('Gate brick',[158,87,58],'#e0c5a8')
const mortar=(g,x,y,z,w,h,d,m=coursed)=>textureBox(g,m,x,y,z,w,h,d,1.88,1.53)
function slabs(name,color,line,count=4){return tile(name,(ctx,w,h)=>{
 let u=w/count;fill(ctx,line,0,0,w,h)
 for(let i=0;i<count;i++)for(let j=0;j<count;j++){
 let k=.934+rnd()*.096
 fill(ctx,'rgb('+color.map(c=>c*k|0).join(',')+')',i*u+1,j*u+1,u-2,u-2)
 }
 speckle(ctx,w,h,.13,21000)
})}
const quartz=slabs('Walkway stone',[166,162,151],'#726e67'),ivory=slabs('Porcelain',[235,226,210],'#bcb3a2'),slate=slabs('Graphite tile',[87,86,79],'#4f4b42')
const lampWhite=new T.MeshStandardMaterial({color:0xfffceb,emissive:0xfffee6,emissiveIntensity:1.2})
function foliage(g,x,y,z,r){
 FLORA.push({g,x,y,z,h:r*.95,r:r*.95,kind:KIND.bush})
 return asVeg(()=>leafBalls(g,x,y,z,r))
}
function leafBalls(g,x,y,z,r){
 for(let j=0;j<9;j++){
 let a=j*2.4,t=r*Math.sqrt(j/10)*.58
 oval(g,['#456b38','#66863d','#7e9c48'][j%3],x+t*Math.sin(a),y+r*(.54-j*.045),z+t*Math.cos(a),r*.47,r*.39,r*.45,0,0,0)
 }
}
function planter(g,x,z,y=.2,r=.58){
 round(g,cream,x,y+r*.47,z,r*.43,r*.94,16,r)
 round(g,light,x,y+r*.88,z,r*1.04,r*.12,16);round(g,walnut,x,y+r*.96,z,r*.94,.05,16)
 foliage(g,x,y+r,z,r*1.13)
}
const {FontLoader}=await import('three/addons/loaders/FontLoader.js')
const {TextGeometry}=await import('three/addons/geometries/TextGeometry.js')
const font=new FontLoader().parse(JSON.parse(fs.readFileSync(new URL(import.meta.resolve('three/examples/fonts/helvetiker_regular.typeface.json')),'utf8')))
function raisedLetters(g,s,x,y,z,w,h,m,r=west){
 let geo=new TextGeometry(s,{font,size:1,depth:.065,curveSegments:5,bevelEnabled:true,bevelThickness:.007,bevelSize:.007,bevelSegments:1})
 geo.computeBoundingBox();let dim=geo.boundingBox.getSize(new V3())
 geo.center().scale(w/dim.x,h/dim.y,1)
 part(g,geo,m,x,y,z,r)
}


// Gate 1, based on 100401, 00:00 through 00:23.
const gate=group('Gate_1')
function archBox(g,x,z){
 const span=1.82
 function portal(a,h,d,w,y,peak,m){
  let shape=new T.Shape()
  shape.moveTo(-a,0);shape.lineTo(-w,0);shape.lineTo(-w,y)
  shape.quadraticCurveTo(0,y+peak*2,w,y);shape.lineTo(w,0);shape.lineTo(a,0);shape.lineTo(a,h);shape.lineTo(-a,h);shape.closePath()
  let o=new T.Mesh(new T.ExtrudeGeometry(shape,{bevelEnabled:false,depth:d,curveSegments:16}).translate(0,0,-d/2))
  worldUV(o,1.88,1.53,'box');part(g,o.geometry,m,x,0,z,west)
 }
 portal(span,3.7,3.42,.97,3.03,.25,fired)
 let surround=new T.Shape()
 surround.moveTo(-1.017,0);surround.lineTo(-.782,0);surround.lineTo(-.782,2.88)
 surround.quadraticCurveTo(0,3.32,.782,2.88);surround.lineTo(.782,0);surround.lineTo(1.017,0)
 surround.lineTo(1.017,3.079);surround.quadraticCurveTo(0,3.61,-1.017,3.079);surround.closePath()
 part(g,new T.ExtrudeGeometry(surround,{bevelEnabled:false,depth:3.6}).translate(0,0,-1.8),cream,x,0,z,west)
 for(let f of [-1,1])box(g,cream,x,.52,z+f*1.33,3.56,1.04,1.1)
 for(let [y,a,h] of [[3.64,3.91,.14],[3.78,4.03,.14],[4.19,3.76,.81],[4.65,4.04,.16],[4.77,4.22,.13]])box(g,cream,x,y,z,a,h,a)
 for(let f of [-1,1]){
 box(g,cream,x+f*1.91,4.185,z,.18,.76,1.84)
 for(let [r,c,dx] of [[.305,stone,2.005],[.268,cream,2.028]])part(g,new T.CylinderGeometry(r,r,.03,36).rotateZ(Math.PI/2),c,x+f*dx,4.19,z)
 let sh=new T.Shape();sh.moveTo(-1.23,0);sh.lineTo(0,.43);sh.lineTo(1.23,0);sh.closePath()
 part(g,new T.ExtrudeGeometry(sh,{bevelEnabled:false,depth:.16}),cream,x+f*1.81,4.8,z,f*1.5707963)
 for(let j of [-1,1])beam(g,white,[x+f*1.99,5.24,z],[x+f*1.99,4.82,z+j*1.3],.049)
 }
 round(g,cream,x,5.82,z,1.62,2.07,8)
 for(let y of [4.91,6.86,6.99])round(g,cream,x,y,z,1.72,.107,8)
 for(let j=0;j<8;j++){
 let a=(j+.5)*Math.PI/4
 const face=(c,dist,y,w,h,d)=>box(g,c,x+Math.sin(a)*dist,y,z+Math.cos(a)*dist,w,h,d,a)
 face('#afa99b',1.504,5.83,.839,1.43,.03)
 for(let i=0;i<10;i++)face(white,1.54,5.18+i*.145,i===9?.69:.87,.125,.105)
 }
 round(g,cream,x,7.35,z,1.395,.68,32);round(g,white,x,7.7,z,1.47,.12,32)
 for(let j=0;j<36;j++)round(g,cream,x+1.39*Math.sin(j*Math.PI/18),7.35,z+1.39*Math.cos(j*Math.PI/18),.044,.54,6)
 oval(g,'#496c70',x,7.77,z,1.32,1.29,1.32,0,0,2)
 round(g,gold,x,9.07,z,.054,.36,8)
 oval(g,gold,x,9.26,z,.093,.092,.093)
}
function pillar(g,x,z,h=2.67,w=.72){
 mortar(g,x,h*.5,z,w,h,w,fired);box(g,cream,x,.46,z,w+.05,.92,w+.05)
 for(let [i,k,d] of [[-.27,.03,.35],[0,.16,.13],[.1,.09,.08],[.189,-.12,.09]])box(g,cream,x,h+i,z,w+k,d,w+k)
 oval(g,cream,x,h+.38,z,.204,.23,.204)
}
function fence(g,x1,z1,x2,z2,h=2.25){
 let n=Math.round(Math.hypot(x1-x2,z1-z2)/.176)
 for(let y of [.39,.56,h-.34,h-.18])bar(g,iron,[x1,z1],[x2,z2],.05,.05,y)
 for(let j=0;j<=n;j++){
 let x=x1+(x2-x1)*j/n,z=z1+(z2-z1)*j/n
 box(g,iron,x,h*.5+.14,z,.031,h-.26,.031);round(g,iron,x,h+.072,z,.06,.16,4,.005)
 }
}
const tarmac=tile('Entry asphalt',solid('#767572',.13)),sand=tile('Sandstone',solid('#d7c6ab',.15))
for(let s of [-1,1]){
 let z=-89.4+s*9.75
 archBox(gate,-232,z)
 pillar(gate,-232,z-s*2.62,2.94,.62)
 for(let j=0;j<(s>0?1:3);j++){
 let b=z+s*(2.25+3.8*j);pillar(gate,-232,b)
 if(s<0){fence(gate,-232,b,-232,b+s*3.8);pillar(gate,-232,b+s*3.8)}
 }
 fence(gate,-232,z-s*2.62,-228.55,z-s*2.62,2.52)
 for(let x=-222;x<-180;x+=9)tree(x,z+s*2.8,11+rand()*5)
}
const booth=-227.4, mid=-89.4
box(gate,stone,booth,.18,mid,13.55,.25,3.93)
box(gate,cream,booth,.68,mid,11.84,1.12,3.28)
box(gate,cream,booth,1.19,mid,12.15,.16,3.58)
box(gate,'#17484a',booth,2.38,mid,11.78,2.24,3.29)
for(let s of [-1,1]){
 for(let x=booth-5.84;x<=booth+5.91;x+=.975)box(gate,light,x,2.36,mid+1.66*s,.073,2.26,.09)
 for(let z=-90.99;z<-87.68;z+=.8)box(gate,light,booth+s*5.9,2.36,z,.084,2.26,.069)
 mortar(gate,-227.3,2.26,mid+s*1.83,2.35,4.52,.43)
 for(let j=0;j<41;j++)box(gate,walnut,-227.3,.24+.104*j,mid+s*2.063,2.42,.062,.064)
 pillar(gate,-232.4,mid+s*2,2.69,.5)
 fence(gate,-232.4,mid+s*1.91,-228.5,mid+s*1.91)
}
box(gate,cream,booth,3.63,mid,13.35,.285,4.83);box(gate,iron,booth,3.91,mid,13.53,.29,4.96)
box(gate,steel,-215,4.28,mid,2.22,.145,17.7)
for(let x of [-216,-214]){
 box(gate,iron,x,4.15,mid,.16,.26,17.7)
 for(let s of [-1,1])box(gate,iron,x,2.12,mid+8.5*s,.15,4.24,.15)
}
const led=new T.MeshStandardMaterial({emissive:'#00fb92',color:'#20e892'})
for(let i=0;i<5;i++){
 let z=mid+(i-2)*2.96
 box(gate,iron,-216.09,4.14,z,.28,.74,.78)
 if(i<3){
 beam(gate,led,[-216.25,4.42,z],[-216.25,3.89,z],.042)
 for(let j of [-1,1])beam(gate,led,[-216.25,3.89,z],[-216.25,4.14,z+.208*j],.045)
 }else for(let j of [-1,1])beam(gate,'#fd6141',[-216.25,3.91,z-.214*j],[-216.25,4.37,z+.214*j],.042)
}
for(let z of [-95.9,-92.3,-89.4,-86.44,-83]){
 box(gate,stone,-210,.235,z,4.1,.22,.43)
 for(let x of [-211.8,-208.2]){
 round(gate,iron,x,.82,z,.088,1.03)
 for(let y of [1.05,1.22])round(gate,gold,x,y,z,.095,.076)
 }
 box(gate,steel,-210,1.1,z,.45,1.6,.43);box(gate,gold,-210,1.43,z,.48,.23,.46)
}
for(let z of [-97,-81.8])hedge([-205,z],[-188,z])
// Gate 2 is built in gate2.mjs.


// Garden approach and branching walks. Paths connect to the open bays under MYC.
const approach=group('Garden_entry'),paths=group('garden_paths_V2')
for(let n of ['garden_sign_wall_02','garden_plaza_05','garden_lamps_benches_01','garden_monument_01'])get(n)?.removeFromParent()
for(let j=1;j<=15;j++)get('garden_path_'+String(j).padStart(2,'0'))?.removeFromParent()
const fan=tile('Setts in fans',(c,w,h)=>{
 fill(c,'#a28a70',0,0,w,h)
 c.lineWidth=1.7;c.strokeStyle='#776658'
 const r=w/4
 for(let j=-2;j<6;j++)for(let i=-1;i<3;i++){
 let cx=i*r*2+(j%2)*r,cy=j*r
 for(let q=0;q<8;q++){
 let n=2+q*2,angle=Math.PI/2/n
 for(let k=0;k<n;k++){
 let a=-Math.PI*.75+angle*k,b=a+angle
 c.beginPath();c.arc(cx,cy,(q+1)*r*Math.SQRT2/8,a,b);c.arc(cx,cy,q*r*Math.SQRT2/8,b,a,true);c.closePath()
 let f=.876+rnd()*.202;c.fillStyle='rgb('+[163,138,110].map(t=>Math.round(t*f)).join(',')+')';c.fill();c.stroke()
 }
 }
 }
 speckle(c,w,h,.2,25000)
},768)
const walkEdges=[]
function walk(pts,width=2.4,m=fan){
 const curve=new T.CatmullRomCurve3(pts.map(([x,z])=>new V3(x,0,z)))
 const len=curve.getLength(),n=Math.ceil(len/.3),h=.187+walkEdges.length*.0016
 const mid=curve.getSpacedPoints(n)
 walkEdges.push({mid,w:width/2})
 let v=[],indices=[]
 for(let j=0;j<=n;j++){
 let dir=mid[Math.min(n,j+1)].clone().sub(mid[Math.max(0,j-1)]).normalize()
 for(let s of [-1,1])v.push(mid[j].x+dir.z*s*width/2,h,mid[j].z-dir.x*s*width/2)
 if(j){let a=2*j;indices.push(a-2,a,a-1,a-1,a,a+1)}
 }
 let geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(v,3));geo.setIndex(indices);geo.computeVertexNormals()
 let o=new T.Mesh(geo);worldUV(o,1.84,1.84,'plan');part(paths,o.geometry,m,0,0,0)
}
const junction=[-94.5,-92],end=[-62.7,-84.2]
walk([[-161.6,-93.5],[-156,-95.6],[-146,-91.5],[-140,-87.6],[-127,-81],[-116,-81.6],[-105,-85.5],junction],3.3)
walk([[-161.6,-80],[-156,-78.5],[-148,-82],[-140,-87.6],[-129,-92.7],[-118,-93.5],[-106,-92.8],junction],3.1)
walk([[-123,-78.5],[-122,-90],[-123,-97.5],[-123,-102.8]],2.45)
walk([[-107,-92.7],[-103.2,-96.7],[-102.7,-101.3],[-99,-108.1]],1.53)
walk([[-98,-89.9],junction,[-90.4,-99],[-90.2,-111.4]],2.7)
walk([[-91.2,-105.2],[-79,-105.1],[-64,-105.35],[-39,-105.54],[-16,-105.8],[-10.5,-103]],2.4)
walk([junction,[-84.1,-91.8],[-75,-91.2],[-69,-91.1],[-65,-88.8],end],2.32)
walk([junction,[-88,-86],[-81,-83.4],[-71,-82.6],end,[-53,-85.1],[-42,-88.5],[-26,-94.2],[-10,-94.5]],3.24)
walk([[-84.1,-91.8],[-72,-97.8],[-61,-99.6],[-51,-101.5],[-45,-105.4]],2.22)
walk([end,[-57.8,-92.4],[-51,-101.5],[-44,-102.2],[-35,-99.4],[-26,-94.2],[-16,-85],[-9,-79]],2.35)
walk([end,[-54,-80],[-49,-76],[-43,-71.8],[-36,-67],[-26,-63],[-15.5,-67]],2.34)
walk([end,[-63,-72],[-63.6,-55],[-62.7,-35],[-62.7,-14],[-62.3,17],[-63,34],[-63.1,51]],2.52)
walk([[-63.3,-65.7],[-60,-66.3],[-56,-66.9]],1.84)
walk([[-41.1,-70.4],[-39.7,-65.8],[-39,-58.2]],1.76)
walk([[-62.9,-37],[-58,-37],[-54,-35]],2.14)
walk([[-60,-99.7],[-64,-104.6],[-65,-106]],1.8)
function clearAt(x,z){
 let min=1e4
 for(let {mid,w} of walkEdges)for(let i=1;i<mid.length;i++){
 let a=mid[i-1],b=mid[i],dx=b.x-a.x,dz=b.z-a.z
 let t=T.MathUtils.clamp(((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz),0,1)
 min=Math.min(min,Math.hypot(x-a.x-dx*t,z-a.z-dz*t)-w)
 }
 return min
}
// Keep trees clear of walking lines, with allowance for trunks and tree openings.
base.updateMatrixWorld(true)
let moved=0
for(let o of base.children.filter(o=>/^tree_/.test(o.name))){
 let {x,z}=o.getWorldPosition(new V3())
 if(x<-173||x>4||z<-130||z>54)continue
 function available(u,v){return clearAt(u,v)>.85&&Math.hypot(u+70,v+86.97)>4.7&&!(u>-131&&u<-86&&v<-102)&&!(u>-158&&u<-128&&v<-116)&&!(u<-159&&v<-79&&v>-95)&&!(u>-48&&u<-10&&v<-88&&v>-100)}
 if(available(x,z))continue
 let done=false
 for(let d=.75;d<18&&!done;d+=.64)for(let j=0;j<26;j++){
 let u=d*Math.cos(j*2.4),v=d*Math.sin(j*2.4)
 if(!available(x+u,z+v))continue
 o.position.add(new V3(u,0,v).applyAxisAngle(Y,-angle));done=true;moved++;break
 }
}
console.log('Garden trees shifted',moved)
for(let [x,z,h] of [[-84,-98,15],[-84,-78,14],[-81,-95,17],[-54,-89,13],[-56,-76,16],[-76,-78,12],[-46,-82,14],[-38,-96,16],[-111,-89,15],[-130,-87,13],[-145,-99,16],[-145,-76,13]]){
 if(clearAt(x,z)<1)continue
 tree(x,z,h)
}
for(let [x,z] of [[-144,-85],[-134,-94],[-119,-90],[-114,-97],[-85,-89],[-77,-80],[-59,-88],[-41,-85],[-29,-98],[-45,-68],[-66,-56],[-66,-36],[-66,-17],[-66,8],[-66,30],[-104,-103]]){
 if(clearAt(x,z)<.68)continue
 round(garden,steel,x,2.17,z,.069,4.12,8,.046);round(garden,black,x,.45,z,.14,.62)
 round(garden,lampWhite,x,4.25,z,.13,.15,12,.31);round(garden,iron,x,4.38,z,.37,.125,12,.08)
 round(garden,'#525e59',x+.55,.57,z,.255,.86,12,.314);round(garden,iron,x+.55,1.018,z,.349,.082);round(garden,'#263232',x+.55,1.07,z,.18,.05)
}
textureBox(approach,sand,-161.38,1.403,-86.9,.94,2.414,10.85)
box(approach,cream,-161.38,.27,-86.9,1.064,.224,10.87)
box(approach,cream,-161.38,2.68,-86.9,1.1,.17,11.1)
for(let s of [-1,1]){
 mortar(approach,-161.47,1.51,-86.9+5.6*s,1.18,2.22,.86)
 box(approach,cream,-161.47,2.69,-86.9+5.6*s,1.28,.18,1.08)
 for(let i=0;i<3;i++){
 let x=-166.3+i*1.78,z=-86.9+6.44*s
 box(approach,steel,x,.391,z,1.1,1.29,1.16);planter(approach,x,z,1.035,.65)
 }
 tree(-159.35,-86.9+10.9*s,17.6)
}
raisedLetters(approach,'UNIVERSITAS PELITA HARAPAN',-161.91,1.38,-86.9,9.24,.446,iron)
raisedLetters(approach,'UPH',-161.91,2.048,-86.399,1.71,.61,iron)
// The red university seal comes from the university artwork. The separate
// UPH College lockup remains on the College buildings.
const crestMap=canvasTex('UPH red university seal',512,512,(c,w,h)=>{
 c.clearRect(0,0,w,h);c.beginPath();c.arc(256,263,228,0,Math.PI*2)
 c.fillStyle='#fffef9';c.fill();c.drawImage(uphMark,0,157,397,397,0,0,w,h)
})
crestMap.wrapS=crestMap.wrapT=T.ClampToEdgeWrapping
const emblem=new T.MeshStandardMaterial({map:crestMap,alphaTest:.38,roughness:.42})
emblem.name='UPH_Red_Seal'
part(approach,new T.PlaneGeometry(.918,.918),emblem,-161.938,2.07,-87.797,west)
const universityMap=canvasTex('Universitas Pelita Harapan',1280,400,(c,w,h)=>{
 c.clearRect(0,0,w,h);c.drawImage(uphMark,0,155,1280,400,0,0,w,h)
})
universityMap.wrapS=universityMap.wrapT=T.ClampToEdgeWrapping
const courtIdentity=new T.MeshStandardMaterial({map:universityMap,alphaTest:.36,roughness:.56})
courtIdentity.name='UPH_University_lockup'
// Eagle on the lawn. The comparison is conservative, using the entire bed's circumcircle.
const eagle=group('Eagle_garden'),ex=-70,ez=-86.97
const margin=clearAt(ex,ez)-Math.hypot(1.49,1.49)
if(margin<.25)throw Error('Paving too close to eagle bed: '+margin)
console.log('Eagle minimum clear grass in metres',margin)
box(eagle,'#eee8d9',ex,.175,ez,2.85,.12,2.85)
for(let i=-8;i<=8;i++)for(let j=-8;j<=8;j++){
 if((Math.abs(i)<3&&Math.abs(j)<3)||Math.abs(i)+Math.abs(j)>15)continue
 oval(eagle,['#e7e4d6','#d9d2bd','#f6f1e9'][Math.floor(rand()*3)],ex+i*.168+rand()*.038-.019,.222,ez+j*.168+rand()*.03-.015,.094+rand()*.021,.049+rand()*.054,.11,rand()*.55,0,0)
}
const brass=new T.MeshStandardMaterial({color:'#e9b347',roughness:.31,metalness:.5})
const patina=new T.MeshStandardMaterial({color:'#443b31',roughness:.39,metalness:.54})
const bronze=new T.MeshStandardMaterial({color:'#75583d',roughness:.43,metalness:.49})
for(let i=0;i<20;i++){
 let a=2*Math.PI*i/20,h=.43+.95*(Math.cos(a*5)*.28+rand()*.66+.1)
 let x=ex+.88*Math.cos(a),z=ez+.88*Math.sin(a)
 box(eagle,brass,x,.2+h*.5,z,.138,h,.134,a)
}
for(let a of [0,2.09,4.18]){
 let x=ex-1.246*Math.cos(a),z=ez+1.243*Math.sin(a)
 round(eagle,iron,x,.286,z,.134,.115);round(eagle,white,x,.352,z,.104,.026)
}
mortar(eagle,ex,1.4,ez,1.03,2.36,1.03)
for(let y of [.49,2.56]){box(eagle,brown,ex,y,ez,1.16,.112,1.16);box(eagle,walnut,ex,y+.073,ez,1.075,.05,1.075)}
box(eagle,polished,ex-.54,1.89,ez,.061,.72,.69)
for(let j=0;j<8;j++)box(eagle,steel,ex-.574,2.066-j*.052,ez,.009,.012,j%4===0?.265:.466)
for(let z of [-.28,.28])for(let y of [1.62,2.16])oval(eagle,bronze,ex-.581,y,ez+z,.014,.02,.02)
round(eagle,patina,ex,2.72,ez,.351,.147,10,.281)
let branch=new T.CatmullRomCurve3([[0,2.72,0],[.07,2.9,.14],[.05,3.12,-.12],[0,3.34,-.03]].map(p=>new V3(...p)))
part(eagle,new T.TubeGeometry(branch,14,.094,8,false),bronze,ex,0,ez)
oval(eagle,patina,ex,3.465,ez,.234,.388,.21,0,.42,2)
oval(eagle,bronze,ex-.197,3.76,ez,.162,.147,.132,0,0,2)
beam(eagle,bronze,[ex-.306,3.791,ez],[ex-.48,3.743,ez],.082,.032)
beam(eagle,bronze,[ex-.48,3.75,ez],[ex-.471,3.676,ez],.036,.01)
for(let s of [-1,1]){
 oval(eagle,iron,ex-.269,3.81,ez+s*.108,.027,.024,.027)
 beam(eagle,bronze,[ex-.061,3.33,ez+.11*s],[ex-.077,3.258,ez+.128*s],.041)
 let outline=new T.Shape()
 let pts=[[.07,3.49],[.28,3.82],[.68,3.99],[.91,4.2],[.86,3.88],[.62,3.57],[.22,3.41]]
 pts.forEach(([t,y],i)=>i?outline.lineTo(s*t,y):outline.moveTo(s*t,y));outline.closePath()
 part(eagle,new T.ExtrudeGeometry(outline,{depth:.085,bevelEnabled:false}),patina,ex+.067,0,ez,west)
 for(let j=0;j<10;j++){
 let u=j/9
 let a=[ex-.021,3.46+u*.38,ez+s*(.16+u*.37)]
 let b=[ex+.048,3.55+.748*u,ez+s*(.55+u*.52+.121*Math.sin(u*Math.PI))]
 beam(eagle,j%3===0?bronze:patina,a,b,.077,.015)
 }
}
for(let j=-2;j<=2;j++)beam(eagle,patina,[ex+.1,3.41,ez+.035*j],[ex+.44,3.042,ez+.116*j],.063,.027)


// 101827, 02:32 to 03:52. Keep a continuous pedestrian passage at ground level.
const college=group('College_wall'),hall=group('College_lobby'),stairs=group('College_stairs'),court=group('Court_roof_and_walk')
for(const o of [...get('bldg_basketball_court').children])if(o.name.startsWith('bldg_college_'))o.removeFromParent()
for(let n of ['canopy_court_1','canopy_court_1_floor','bldg_basketball_court_fence','bldg_basketball_court_bay'])get(n)?.removeFromParent()
textureBox(court,quartz,-89.81,.137,-142.18,8.16,.195,73.96,4.8)
for(let z of [-159.31,-162.28,-165.25,-168.22])for(let d of [-.036,.036])box(court,'#d6bf71',-91.49,.239,z+d,4.7,.01,.034)
for(let z=-105.96;z>-178;z-=1.46)box(court,light,-89.69,8.37,z,8.47,.097,.085)
for(let x=-93.57;x<-85.22;x+=1.03)box(court,light,x,8.37,-142,.085,.11,73.24)
box(court,skyPane,-89.72,8.48,-142,8.46,.091,73.49)
for(let z=-106.1;z>-178.5;z-=5.84){
 for(let y of [7.84,8.28])beam(court,white,[-93.76,y,z],[-85.77,y,z],.063)
 for(let i=0;i<12;i++){
 let x=-93.76+i*.667;beam(court,white,[x,i%2?7.84:8.28,z],[x+.667,i%2?8.28:7.84,z],.032)
 }
}
for(let x of [-93.45,-85.92]){
 box(court,white,x,7.82,-142,.26,.37,73)
 for(let z=-106.05;z>-171;z-=5.84){
 if(x<-93||z<-138)continue
 box(court,white,x,3.99,z,.23,7.72,.27);mortar(court,x,3.45,z,.475,6.68,.49)
 box(court,white,x,.733,z,.56,1.2,.59)
 }
}
for(let x=-86.25;x<-23.1;x+=5.65){
 let p=(i,h)=>[x,7.31+6.02*(1-Math.pow(1-i/20,2))-h,-104.43-i*1.327-(x+87)*.01048]
 for(let j=0;j<40;j++){
 for(let y of [0,.69])beam(court,light,p(j,y),p(j+1,y),.055)
 beam(court,light,p(j,j%2*.69),p(j+1,(1-j%2)*.69),.039)
 }
}
for(let j=0;j<=24;j++){
 let x=-55.39,z=-104.8-2.2*j,y=7.18+6.03*(1-(1-j/12)**2)
 box(court,steel,x,y,z,63.67,.11,.122,.01048)
 if(j>9&&j<15&&j%2===0)for(let k=0;k<6;k++)box(court,lampWhite,-83.7+10.88*k,y-.132,z,4.3,.037,.25,.01048)
}
for(let j=0;j<91;j++){
 let z=-114.75-.257*j
 box(court,iron,-85.89,.827,z,.047,1.304,.043)
 if(j%10===0)box(court,iron,-85.89,.848,z,.092,1.4,.083)
}
for(let h of [.253,.81,1.394,1.474])box(court,iron,-85.89,h,-126.32,.086,.067,23.31)
box(court,pane,-85.9,3.42,-110.33,.088,6.63,8.48)
for(let j=0;j<7;j++)box(court,'#307a6c',-85.96,3.44,-106.15-j*1.416,.15,6.68,.074)
for(let y of [.26,2.47,3.61,6.76])box(court,'#287f72',-85.96,y,-110.4,.15,.092,8.58)
// Wall and crest, separate from the staircase and glazed doors.
mortar(college,-86.59,1.945,-144.49,.55,3.47,11.94)
for(let y of [.414,3.59])box(college,white,-86.62,y,-144.49,.708,.34,12.21)
for(let z of [-138.55,-150.4])box(college,white,-86.62,1.98,z,.67,3.32,.19)
box(college,'#083844',-86.972,2.03,-144.42,.218,.94,7.99)
part(college,new T.PlaneGeometry(7.95,1.443),logoMat(),-87.097,2.04,-144.42,west)
box(college,'#797267',-88.25,.251,-140.54,.99,.044,.99)
for(let j=0;j<47;j++)oval(college,j%2?light:warm,-88.69+rand()*.89,.307,-140.97+rand()*.86,.089,.062,.098,0,0,0)
beam(garden,'#816349',[-88.26,.21,-140.6],[-88.43,4.25,-140.5],.124,.083)
for(let j=0;j<3;j++){
 beam(garden,'#816349',[-88.43,3.2,-140.5],[-88+.8*Math.cos(j*2),6.9,-140.5+Math.sin(j*2)],.071,.035)
 foliage(garden,-88+.75*Math.cos(j*2),6.51,-140.5+Math.sin(j*2),1.22)
}
function flight(x,width,z,n,step,top,dir=-1){
 const rise=(top-.235)/n
 for(let j=0;j<n;j++){
 let u=z+dir*step*(j+.5),y=.235+(j+1)*rise
 box(stairs,'#343439',x,y-.094,u,width,.188,step+.01)
 box(stairs,'#7e8180',x,y-.015,u-dir*(step*.5-.016),width,.029,.045)
 if(x>-90)for(let s of [-1,1])box(stairs,'#d9ad38',x+s*(width/2-.24),y-.082,u-dir*(step*.5+.008),.115,.132,.015)
 if(j%3===0||j===n-1)for(let s of [-1,1])box(stairs,iron,x+s*(width/2-.056),y+.493,u,.059,1.039,.054)
 }
 let l=step*n
 const angle=Math.atan2(top-.235,l)
 for(let s of [-1,1]){
 let side=x+s*(width/2-.056)
 for(let h of [.42,1.05])beam(stairs,iron,[side,.235+h,z],[side,top+h,z+dir*l],h===1.05?.05:.024)
 part(stairs,new T.BoxGeometry(.15,.361,Math.hypot(l,top-.235)+.12).rotateX(-dir*angle),white,side,(top+.235)*.5-.076,z+dir*l/2)
 }
 part(stairs,new T.BoxGeometry(width,.18,Math.hypot(l,top-.235)).rotateX(-dir*angle),white,x,(top+.235)*.5-.137,z+dir*l/2)
}
flight(-87.99,2.78,-150.5,22,.333,4.09)
flight(-92.63,1.93,-150.79,22,.32,4.09)
// Upper landing and bridge.
box(hall,white,-89.77,3.878,-159.09,8.38,.419,2.58)
textureBox(hall,slate,-89.8,4.089,-159.09,8.29,.037,2.57)
for(let x of [-89.315,-91.75]){
 for(let j=0;j<6;j++)box(stairs,iron,x,4.64,-157.9-j*.484,.069,1.136,.069)
 for(let h of [4.32,4.54,4.77,5.147])box(stairs,iron,x,h,-159.09,.062,.061,2.556)
}
for(let y of [4.32,4.54,4.77,5.147])box(stairs,iron,-90.52,y,-157.81,2.48,.05,.061)
box(hall,white,-87.48,3.878,-161.45,4.14,.423,2.2)
box(hall,walnut,-87.74,5.846,-162.46,3.99,3.61,.264)
for(let i=0;i<43;i++)box(hall,'#563628',-89.68+i*.092,5.86,-162.31,.022,3.6,.052)
part(hall,new T.PlaneGeometry(3.07,.56),logoMat(),-87.88,6.33,-162.245)
mortar(hall,-89.195,5.724,-167.915,.42,4.08,11.04)
box(hall,white,-89.2,7.78,-167.915,.59,.26,11.03)
box(hall,pane,-91.62,3.965,-154.78,.043,7.55,6.38)
for(let y of [.306,4.07,7.716])box(hall,polished,-91.62,y,-154.78,.094,.079,6.38)
for(let z of [-151.59,-153.14,-154.78,-156.35,-157.975])box(hall,polished,-91.62,3.97,z,.078,7.61,.064)
// Lift the solid base of E behind the lobby to leave a recessed room.
function openStorey(name,height,total){
 let m=get(name),g=m.geometry,pos=g.attributes.position,uv=g.attributes.uv
 for(let i=0;i<pos.count;i++)if(pos.getY(i)<.8){
 pos.setY(i,height/m.matrixWorld.elements[5])
 if(uv)uv.setY(i,height/total)
 }
 g.computeBoundingBox();g.computeBoundingSphere()
}
openStorey('e',4.04,20.9)
textureBox(hall,ivory,-82.35,.132,-168.86,14.14,.239,19.03,3.45)
box(hall,white,-53.11,3.94,-171.43,66.85,.29,15.58)
for(let x of [-75.5,-20.2])box(hall,white,x,2.05,-171.47,.39,4.1,14.54)
for(let x=-75;x<-20;x+=2.4){
 box(hall,glass,x,2.062,-163.84,2.43,4.01,.162)
 box(hall,white,x,2.062,-163.704,.18,4.01,.28)
}
for(let z of [-158.28,-177.95])box(hall,white,-82.52,2.065,z,13.32,3.92,.22)
box(hall,white,-89.18,3.258,-165.675,.53,.91,19.25)
box(hall,white,-89.27,3.424,-162.63,.57,1.263,4.78)
box(hall,white,-89.04,1.727,-176.83,.45,3.358,3.18)
for(let j=0;j<4;j++){
 let z=-156.23+j*1.38,h=2.93-j*.72
 box(hall,white,-89.255,.229+h*.5,z,.307,h,.18)
 box(hall,pane,-89.19,.245+(h-.345)/2,z+.69,.076,Math.max(.25,h-.345),1.38)
}
for(let [a,b] of [[-175.2,-165.047],[-164.28,-160.98],[-160.24,-156.19]]){
 let n=Math.round((b-a)/1.5)
 for(let j=0;j<n;j++){
 let z=a+(b-a)*(j+.5)/n
 box(hall,pane,-89.22,1.536,z,.057,2.57,(b-a)/n-.013)
 if(j===0||a!==-164.28)box(hall,polished,-89.25,1.538,a+j*(b-a)/n,.074,2.61,.049)
 }
}
for(let z of [-158.96,-157.6,-156.24,-171.98,-175.2])box(hall,white,-89.27,1.643,z,.34,2.89,.234)
for(let z of [-162.85,-162.41]){
 beam(hall,polished,[-89.45,.602,z],[-89.45,2.254,z],.033)
 for(let y of [.857,2.015])beam(hall,polished,[-89.455,y,z],[-89.24,y,z],.026)
}
raisedLetters(hall,'LOBBY',-89.616,3.391,-162.63,2.86,.527,polished)
for(let z of [-164.664,-160.6]){
 box(hall,'#e6ddc6',-89.294,1.538,z,.41,2.61,.772)
 // Plain seal and vertical lettering for the exchange programme panels.
 part(hall,new T.CylinderGeometry(.16,.16,.028,8).rotateZ(Math.PI/2),gold,-89.511,2.467,z)
 let panel=tile('Lobby panel '+z,(c,w,h)=>{
 fill(c,'#e6ddc6',0,0,w,h);c.fillStyle='#3e3930';c.textAlign='center';c.font='bold 27px Arial'
 if(z>-162){c.fillText('Chia Nan University',256,41,476);c.fillText('of Pharmacy & Science',256,71,476)}
 c.translate(259,296);c.rotate(Math.PI/2);c.font='bold 40px Arial';c.fillText(z<-162?'FU JEN OVERSEAS CENTER OF CHINESE':'OVERSEAS CENTER OF CHINESE',0,0,412);c.fillText('LANGUAGE AND CULTURE',0,46,400)
 })
 part(hall,new T.PlaneGeometry(.63,1.824),panel,-89.508,1.248,z,west)
}
for(let y of [4.67,6.27])box(hall,steel,-93.21,y,-159.81,.11,.114,3.52)
for(let z of [-158.94,-161.65,-164.39,-166.96,-169.52,-172.53,-175.28]){
 if(z>-160)box(hall,lampWhite,-90.18,3.644,z,.58,.045,.58)
 if(z<-164)for(let x of [-87.72,-85.22,-82.72,-80.22,-77.72])box(hall,lampWhite,x,3.754,z,.68,.069,.68)
}
box(hall,walnut,-78.9,2.04,-166.3,.37,3.78,7.42)
part(hall,new T.PlaneGeometry(3.66,.665),logoMat(),-79.113,2.46,-166.3,west)
box(hall,light,-80.35,.782,-166.27,1.04,1.076,5.715)
box(hall,walnut,-80.35,1.36,-166.27,1.17,.104,5.89)
for(let z of [-170.8,-173.1,-175.4]){
 box(hall,'#528882',-85.79,.48,z,1.221,.537,2.19)
 box(hall,glass,-85.37,.843,z,.342,.68,2.18)
}
for(let z of [-170.23,-175.94])planter(hall,-83.32,z,.25,.473)
for(let x of [-92.78,-91.51,-90.27,-88.94]){
 box(hall,white,x,5.51,-179.11,1.05,.859,.83)
 part(hall,new T.CylinderGeometry(.345,.345,.127,20).rotateX(1.571),gray,x,5.51,-178.68)
 for(let i=-3;i<=3;i++)box(hall,light,x,5.51+i*.08,-178.601,.68,.024,.021)
}
box(hall,steel,-90.8,4.96,-179.15,5.84,.185,1.037)

part(hall,new T.PlaneGeometry(5.19,.94),logoMat(),-89.441,4.637,-167.64,west)
box(hall,steel,-89.39,3.878,-169.97,.78,.107,9.98)
for(let y of [4.9,5.03])beam(hall,'#563734',[-89.58,y,-164.85],[-89.58,y,-161.01],.047)
beam(hall,'#563734',[-89.58,3.119,-160.79],[-89.58,5.03,-161.01],.058)
beam(hall,walnut,[-89.58,3.119,-160.79],[-89.41,3.119,-160.72],.058)
// The stair cheek encloses the triangular space underneath the lower treads.
let sideWall=new T.Shape()
sideWall.moveTo(0,0);sideWall.lineTo(4.6,0);sideWall.lineTo(0,2.48);sideWall.closePath()
part(stairs,new T.ExtrudeGeometry(sideWall,{depth:.146,bevelEnabled:false}),white,-89.246,.238,-155.016,west)
box(hall,'#39736b',-89.22,1.548,-169.84,.048,2.54,9.35)
box(hall,light,-89.2,2.07,-155.87,.242,.33,1.11)
box(hall,light,-89.2,2.647,-156.926,.27,.519,1.34)
box(hall,white,-89.18,3.123,-157.765,.32,.742,.942)
for(let j=0;j<3;j++){
 let z=-152.33-j*1.84
 box(hall,white,-91.773,3.97,z,.16,.158,.153)
}


// Food Junction. Remove the closed ground floor and introduce a colonnade instead.
const food=group('Food_Junction'),dining=group('MYC_seating'),link=group('C_MYC_link')
openStorey('bldg_myc_1',4.62,19)
textureBox(food,slate,-109.84,.142,-142.15,32.4,.207,63.84,2.45)
textureBox(food,ivory,-95.62,.167,-142.03,4.12,.182,63.82,2.42)
textureBox(food,ivory,-109.53,.183,-111,32.64,.166,4.29,2.42)
box(food,white,-109.87,4.556,-142.26,32.52,.27,63.38)
box(food,white,-109.72,4.632,-108.48,32.18,.32,5.28)
for(let x of [-125.54,-117.63,-109.75,-101.83,-94.02])box(food,light,x,4.199,-139.98,.43,.52,68.08)
function pier(x,z){
 mortar(food,x,2.296,z,.703,4.269,.743)
 box(food,white,x,.541,z,.795,.613,.85)
 box(food,white,x,4.051,z,.802,.19,.863)
}
for(let x of [-125.25,-117.5,-110.84,-104.62,-95.13])pier(x,-109.47)
for(let j=0;j<8;j++){
 let z=-111.32-j*5.69
 box(food,light,-109.8,4.191,z,32.49,.382,.284)
 for(let x of [-94.28,-102.3,-110.85,-125.3])pier(x,z)
 for(let x of [-96.22,-103.75,-112.62,-121.51])for(let dz of [-1.34,-3.66]){
 box(food,lampWhite,x,4.391,z+dz,.316,.051,.36)
 }
 if(j%2===0)for(let x of [-99.42,-108.22,-116.33]){
 round(food,steel,x,4.1,z-2.55,.052,.64)
 for(let k=0;k<3;k++){
 let a=2*Math.PI*k/3
 box(food,black,x+.46*Math.cos(a),3.78,z-2.55+.46*Math.sin(a),.953,.044,.154,-a)
 }
 }
}
for(let x of [-125.63,-119.76])box(food,glass,x,2.3,-133.11,.19,4.31,43.97)
box(food,light,-109.84,2.305,-154.6,32.1,4.36,.25)
for(let z=-157;z>-174;z-=4.15){
 box(food,white,-94,2.32,z,.446,4.33,.371)
 box(food,glass,-94.03,2.32,z+.06,.39,4.25,4.16)
}
for(let i=0;i<7;i++){
 let z=-114.72-i*5.72
 box(food,walnut,-118.994,.77,z,1.39,1.08,5.56)
 box(food,stone,-118.924,1.341,z,1.528,.092,5.591)
 box(food,'#3c3934',-119.18,3.47,z,1.61,.89,5.655)
 box(food,'#b5814b',-119.57,2.26,z-2.82,.57,3.94,.15)
 for(let j=-1;j<=1;j++){
 box(food,['#496359','#ac663d','#564b44'][(i+j+1)%3],-118.339,3.49,z+j*1.555,.067,.67,1.482)
 box(food,lampWhite,-118.637,2.984,z+j*1.555,.17,.043,1.433)
 }
}
const seatWhite='#d6d3c5',seatBrown='#523c30'
function table(x,z,style=0){
 let color=style?seatBrown:seatWhite
 box(dining,style?'#9b8067':'#c7c1b0',x,1.021,z,.88,.081,1.747)
 for(let s of [-1,1]){
 box(dining,iron,x,.636,z+s*.586,.075,.75,.08)
 box(dining,iron,x,.289,z+s*.586,.673,.066,.067)
 for(let t of [-1,1]){
 let a=x+s*.745,b=z+t*.446
 box(dining,color,a,.697,b,.445,.066,.45)
 box(dining,color,a+s*.205,.966,b,.042,.45,.439)
 for(let m of [-1,1])for(let k of [-1,1])box(dining,steel,a+m*.175,.478,b+k*.183,.035,.425,.035)
 }
 }
}
for(let x of [-114.4,-107.69,-104.47,-99.33,-95.82])for(let j=0;j<12;j++){
 let z=-113.98-j*3.37
 if((j===4||j===8)&&x!==-114.4)continue
 if(x>-97&&z<-149)continue
 table(x,z,x<-96?1:0)
}
for(let x of [-114,-110,-107,-96])table(x,-107.68,1)
for(let z of [-120,-136]){
 placard(food,'FOOD JUNCTION',-97.11,3.781,z-.084,2.176,.514,Math.PI,iron)
 box(food,steel,-97.11,3.782,z,2.264,.678,.155)
 placard(food,'FOOD JUNCTION',-97.11,3.781,z+.084,2.176,.514,0,iron)
 for(let x of [-98,-96.22])round(food,steel,x,4.207,z,.022,.609)
}
// Glass entrance, raised terrace, canopy and the narrow path through the planting.
get('canopy_myc_entrance').removeFromParent();get('canopy_myc_entrance_floor').removeFromParent()
textureBox(link,quartz,-109.61,.157,-106.08,32.48,.169,6.23,4.33)
box(link,iron,-99.01,.27,-108.79,3.4,.03,1.13)
for(let i=0;i<3;i++)textureBox(link,quartz,-123.3,.142+i*.047,-101.64-i*.423,12.28,.112+i*.091,.436,3.91)
textureBox(link,quartz,-123.39,.204,-106.87,12.39,.36,8.027,4.55)
textureBox(link,quartz,-129.52,.202,-117.76,6.74,.363,16.66,4.55)
for(let [x,z,w,d] of [[-123.27,-106.84,13.54,7.62]]){
 box(link,skyPane,x,5.308,z,w,.055,d)
 for(let j=0;j<=Math.ceil(w/1.63);j++)box(link,steel,x-w/2+j*w/Math.ceil(w/1.63),5.19,z,.098,.185,d)
 for(let j=0;j<=Math.ceil(d/1.68);j++)box(link,steel,x,5.19,z-d/2+j*d/Math.ceil(d/1.68),w,.184,.094)
 for(let t of [-1,1])box(link,steel,x+t*(w*.5-.12),2.689,z+d/2-.19,.182,5.14,.182)
}
for(let s of [-1,1])for(let k=0;k<3;k++){
 let x=-123.2+s*5.21,z=-101.64-k*.59
 round(link,polished,x,.736+k*.058,z,.035,1.115)
}
for(let x of [-128.41,-117.99])beam(link,polished,[x,1.217,-101.624],[x,1.452,-103.381],.049)
for(let x of [-128.31,-118.53])planter(link,x,-108.04,.388,.646)
for(let x=-116.2;x<-93.6;x+=.727)for(let z of [-101.97,-100.79]){
 if(clearAt(x,z)<.43)continue
 foliage(garden,x,.181,z,.647)
}
for(let x of [-114.47,-108.56,-96.19]){
 round(garden,'#795e46',x,3.58,-101.58,.132,6.72,8,.091)
 for(let j=0;j<11;j++){
 let a=j*Math.PI*2/11
 let blade=new T.SphereGeometry(1,5,4).scale(.29,.082,1.414).rotateX(.396).rotateY(a)
 part(garden,blade,j%2?'#467645':'#5e8535',x+1.259*Math.sin(a),6.667,-101.58+1.259*Math.cos(a))
 }
}


// Remove the solid "fascia" prism across the entire court, retaining post caps.
const trimMesh=get('bldg_basketball_court_trim')
{
 let a=trimMesh.geometry.index?trimMesh.geometry.toNonIndexed():trimMesh.geometry,idx=[],p=a.attributes.position
 for(let j=0;j<p.count;j+=3){
 let b=new T.Box3()
 for(let k=0;k<3;k++)b.expandByPoint(new V3().fromBufferAttribute(p,j+k))
 if(b.max.y<1||b.getSize(new V3()).length()<8)idx.push(j,j+1,j+2)
 }
 a.setIndex(idx);trimMesh.geometry=a
}
get('bldg_basketball_court').material=pane
for(let s of [-1,1]){
 let z=-131.25+s*25.23
 box(court,white,-55.43,6.99,z,61.53,.46,.41,.0105)
 for(let k=0;k<46;k++)box(court,'#75a295',-85.79+k*1.35,3.568,z+.319-k*.0142,.064,6.79,.22)
 for(let h of [2.91,5.94])box(court,'#639283',-55.43,h,z,60.99,.078,.235,.0105)
}
const games=group('Basketball_courts'),paint='#ede1c0'
function stripe(x,z,w,d,y=.188){box(games,paint,x,y,z,w,.008,d)}
function circle(x,z,r,from=0,length=2*Math.PI){
 part(games,new T.RingGeometry(r-.044,r+.044,72,1,from,length).rotateX(-Math.PI/2),paint,x,.204,z)
}
for(let [x,z] of [[-69.85,-131.1],[-40.91,-131.47]]){
 stripe(x,z,15.05,.088);circle(x,z,1.76)
 for(let s of [-1,1]){
 stripe(x+s*7.5,z,.089,28.07)
 stripe(x,z+s*14,15.02,.089)
 box(games,'#bb7a59',x,.172,z+s*11.11,4.9,.011,5.78)
 for(let d of [-1,1])stripe(x+d*2.451,z+s*11.08,.09,5.8)
 stripe(x,z+s*8.2,4.97,.089)
 circle(x,z+s*8.19,1.8)
 circle(x,z+s*12.38,6.72,s===1?0:Math.PI,Math.PI)
 for(let j of [-1,1])stripe(x+j*6.72,z+s*13.18,.075,1.61)
 let base=z+s*16.58,rim=z+s*12.51
 box(games,iron,x,.846,base,1.156,1.44,1.23)
 beam(games,steel,[x,1.32,base],[x,3.81,z+s*13.041],.125)
 beam(games,steel,[x,.96,base-.6*s],[x,2.918,z+s*14.05],.075)
 box(games,pane,x,3.611,z+s*12.94,1.85,1.107,.069)
 for(let v of [-1,1]){
 box(games,white,x,3.611+v*.545,z+s*12.94,1.89,.041,.088)
 box(games,white,x+.92*v,3.611,z+s*12.94,.043,1.127,.087)
 box(games,white,x,3.46+v*.21,z+s*12.904,.635,.03,.035)
 box(games,white,x+.303*v,3.46,z+s*12.904,.036,.437,.033)
 }
 box(games,'#d46436',x,3.206,z+s*12.801,.204,.065,.241)
 part(games,new T.TorusGeometry(.235,.023,6,24).rotateX(Math.PI/2),'#e66a30',x,3.206,rim)
 for(let j=0;j<10;j++){
 let a=j*Math.PI/5;beam(games,cream,[x+Math.sin(a)*.234,3.203,rim+.234*Math.cos(a)],[x+Math.sin(a+.32)*.143,2.842,rim+.143*Math.cos(a+.32)],.009,.008,4)
 }
 }
}
for(let i=0;i<6;i++)for(let x of [-78.47,-64.14,-49.75,-35.51]){
 box(games,'#babbb6',x,.32+.207*i,-150.48-i*.79,12.57,.358+.411*i,.791)
 box(games,white,x,.528+.412*i,-150.434-i*.79,12.61,.072,.868)
}
for(let i=0;i<7;i++){
 let x=-81.17+i*8.533
 box(games,white,x,6.028,-155.533,4.627,1.718,.081)
 part(games,new T.PlaneGeometry(4.215,1.317),courtIdentity,x,6.028,-155.468)
}
for(let j=0;j<6;j++){
 let z=-153.8+j*8
 box(games,white,-24.71,7.195,z,.64,.309,7.98)
}
// E's open railings and brick bands seen behind the bleachers.
for(let j=0;j<4;j++){
 const y=4.03+j*3.399
 for(let i=0;i<16;i++){
 let x=-84.9+i*4.056,z=-162.515-(x+87)*.03061
 mortar(hall,x,y+1.69,z,4.067,3.38,.27)
 box(hall,white,x,y+.07,z+.169,4.091,.214,.16)
 box(hall,iron,x,y+1.31,z+.15,1.391,2.364,.07)
 for(let h of [.36,.673,.999])box(hall,steel,x,y+h,z+.27,1.462,.057,.064)
 }
}
for(let i=0;i<4;i++){
 let z=-173.26+i*2.15
 box(hall,steel,-89.62,3.754,z,.437,.338,.073)
}
// Connect the AC units to the wall above Paddock. Keep the central passage open.
box(hall,white,-90.61,6.805,-179.404,6.725,4.801,.421)
for(let i=0;i<4;i++){
 let x=-93.23+i*1.64
 box(hall,glass,x,7.51,-179.151,.868,1.849,.145)
 box(hall,iron,x,6.833,-178.349,.047,1.076,.042)
 beam(hall,iron,[x,4.96,-178.68],[x,4.465,-179.47],.051)
}
for(let h of [6.39,6.68,6.974,7.289])box(hall,iron,-90.79,h,-178.345,6.035,.038,.048)
box(hall,white,-90.67,6.197,-178.746,6.581,.24,1.232)
box(hall,white,-87.851,3.972,-168.281,3.247,.226,10.822)
box(hall,white,-88.88,4.032,-175.224,2.28,.201,3.282)
textureBox(hall,quartz,-90.69,.161,-180.615,6.88,.143,5.959,4.2)
// Gate forecourts and verge. These follow the site alignment and approach photographs.
for(let z of [-106.12,-75.35]){
 textureBox(gate,matCache.grass,-230.33,.091,z,26.86,.103,6.713,6)
 for(let x of [-238.12,-234.51,-228,-221.36]){
 foliage(garden,x,.186,z+.261,1.293)
 }
}
for(let z of [-103.53,-76])tree(-235.78,z,16.64)
for(let z of [-97.67,-81.18])for(let x of [-244,-239.7,-234.4]){
 box(gate,stone,x,.238,z,.075,.071,4.1)
}
for(let x of [-194.3,-187.64,-179.33])for(let z of [-99.72,-78.844])foliage(garden,x,.27,z,1.76)
// Add an articulated grid to the glass at the base of A.
for(let i=0;i<14;i++){
 let x=-240.65+1.576*i
 box(gate,light,x,6.842,-73.372-(x+240.4)*.019,.088,13.2,.085)
}
for(let i=0;i<3;i++)box(gate,light,-230.2,1.26+5.85*i,-73.59,21.025,.28,.206,.019)

box(gate,light,-230.2,14.99,-73.575,21.1,.35,1,.019)
for(let x of [-240,-236,-232,-228,-224,-220])box(gate,white,x,3.14,-74.31,.39,6.07,.48)
for(let x of [-124,-119,-114,-109,-104,-99,-94.5])box(food,white,x,4.389,-106.397,.179,.221,1.3)
// The B-side road continues from the south junction towards Hope and the garden.
const south=group('B_and_Gate_2_approach'), terracotta=brickSurface('Red promenade',[181,109,87],'#92857b')
hedge([-166.07,6.19],SIGN_CORNER[0]);hedge(SIGN_CORNER[1],[-152.4,35.365])
for(let j=0;j<11;j++){
 let z=-38.55+j*5.1
 pillar(south,-181.272,z,2.64,.58)
 if(j===10)continue
 fence(south,-181.27,z,-181.27,z+5.1,2.2)
 box(south,cream,-181.264,.387,z+2.55,.349,.77,5.1)
}
for(let i=0;i<8;i++){
 let z=-42.8+i*5.22
 box(south,glass,-170.34,2.12,z,.983,3.687,4.805)
 mortar(south,-170.46,2.077,z+2.56,.853,4.082,.732)
 box(south,stone,-170.66,4.114,z,1.31,.306,5.31)
 if(z<-15)continue
 for(let j=0;j<6;j++)box(south,walnut,-171.118-.3*j,4.083,z,.134,.133,5.111)
}
for(let h of [5.35,8.95,12.55,16.15]){
 for(let j=0;j<11;j++){
 let z=-42.14+3.88*j
 box(south,light,-170.452,h-1.343,z,.9,.646,1.086)
 part(south,new T.CylinderGeometry(.234,.234,.064,14).rotateZ(1.571),gray,-170.919,h-1.35,z)
 }
 for(let k of [0,.305,.566])box(south,steel,-170.864,h-1.796+k,-21.007,.061,.043,43.84)
}
for(let z of [27,17,8,-26,-40,-52,-64]){
 tree(-183.676,z,13+rand()*3.8)
 foliage(garden,-182.707,.173,z+2.089,1.363)
}
for(let z of [-56,-61,-66,-71]){box(south,stone,-175.44,.194,z,.31,.169,.31);round(south,'#cf672f',-175.44,.61,z,.144,.717,10,.029);round(south,white,-175.44,.713,z,.083,.093,10,.074)}
for(let o of base.children.filter(o=>/^tree_/.test(o.name))){
 let {x,z}=o.getWorldPosition(new V3())
 if(x>-182&&x<-170.6&&z>-83&&z<33)o.position.add(new V3(-183.45-x,0,.44).applyAxisAngle(Y,-angle))
}


// Site revision | paths and carriageways are unioned in paving.py.
const finishes=makeGround({T,root,group,surface,tile,fill,speckle,rnd,quartz,slate,fan,slabs,matCache})
let obstructions=JSON.parse(fs.readFileSync('exclusions.json','utf8'))
function insideRing(x,z,r){
 let inRing=false
 for(let i=1;i<r.length;i++){
  const [a,b]=r[i-1],[c,d]=r[i]
  if((b>z)!=(d>z)&&x<(c-a)*(z-b)/(d-b)+a)inRing=!inRing
 }
 return inRing
}
function paved(x,z){return obstructions.some(r=>insideRing(x,z,r[0])&&!r.slice(1).some(h=>insideRing(x,z,h)))}
root.updateMatrixWorld(true)
for(let o of [...base.children]){
 let n=o.name
 if(/^(ground$|area_campus|area_parking|area_grass|garden_plaza|garden_lawn|garden_tree_pit|road_|path_w)/.test(n)){o.removeFromParent();continue}
 let {x,z}=o.getWorldPosition(new V3())
 if(/^tree_/.test(n)){
  if(paved(x,z)){o.removeFromParent();continue}
  o.position.y+=grade(x,z);continue
 }
 if(/^(area_track|area_pitch|field_|bldg_soccer_stand)/.test(n)){o.position.y+=levels.field;continue}
 if(/^(garden_flagpoles|garden_sign_wall_01)/.test(n)){o.position.y-=.023;continue}
 if(n==='bldg_g')o.position.y-=.03
 if(n==='bldg_futsal_court')o.position.y-=.035
 // Keep facades plumb. Extend only the foot of each outer wall to meet its graded pad.
 if(/^bldg_/.test(n))o.traverse(m=>{
  if(!m.isMesh)return
  const a=m.geometry.attributes.position;let v=new V3()
  for(let i=0;i<a.count;i++){
   v.fromBufferAttribute(a,i).applyMatrix4(m.matrixWorld)
   if(v.y<.011&&grade(v.x,v.z)<-.04)a.setY(i,a.getY(i)+grade(v.x,v.z)-.14)
  }
 })
}
const detailing=group('Roadside_detail'),fixed=group('Site_steps')
// Southern parking courts. Keep OSM intersecting drives open at the ends of the rows.
for(let x of [-171.8,-155.9,-137.77,-120.6,-103.66,-84.04,-68.61,-52.25,-36.18]){
 for(let z of [78.4,87.3,105,117,127,152,163,177,185]){
  const gx=x===-155.9&&z<90?-163.6:x
  tree(gx,z<79?z+1.6:z,8.6+rand()*6.2)
  if(gx===x&&z<90||rand()>.57)foliage(garden,x,.177,z+.71,.78)
 }
 for(let [z0,count]of [[75.2,6],[102.7,10],[149.4,14]])for(let j=0;j<=count;j++)for(let side of [-1,1]){
  const u=x+3.74*side,z=z0+j*2.63
  if(x===-155.9&&z<92||u < -183||u> -28||((x===-103.66||x===-120.6)&&z>119&&z<153))continue
  box(detailing,'#d0caba',u,.133,z,4.79,.022,.084)
  if(j<count&&rand()<.267)vehicle(u,z+1.315,side*Math.PI/2)
 }
}
for(let x of [-70,-55,-31])tree(x,58.3,10.1+rand()*5)
for(let x of [-160,-155,-150,-145,-140,-135,-130,-125,-120,-115,-110,-105]){
 if(x>=-150&&x<=-110)tree(x,53.1,13.4+rand()*3)
}
for(let z of [17,26,35,44])tree(54.5,z,11.4)


// Gardens at the F drop-off, inner curb on the D turn and visual drainage channels.
for(let j=0;j<20;j++){
 const t=j/19
 let x=41.3+12.7*Math.sin(t*1.57),z=-52-12*(1-Math.cos(t*1.57))
 box(detailing,'#88944e',x,.375,z,1.12,.5,.85,t*1.57)
}
for(let j=0;j<19;j++)box(detailing,stone,48.15,.237,-64.51-1.22*j,.123,.202,1.221)
for(let j=0;j<13;j++)box(detailing,white,54.8,.159,-124.05-1.61*j,.086,.015,.77)
for(let x of [63.2,66.3,69.4])box(detailing,'#89994c',x,.436,-140.08,2.96,.59,.95)
// Garden steps rise 3 x 14.5 cm between drive and sign landing.

for(let j=0;j<3;j++){
 const top=-.086+j*.145
 textureBox(fixed,quartz,-167.51+j*.45,top-.29,-86.9,.464,.58,13.29,2.7)
 box(fixed,gray,-167.72+j*.45,top-.019,-86.9,.045,.04,13.24)
}
// Tiled corner landings and the two sloped transitions flanking the sign.
for(const s of [-1,1]){
 const z=-86.9+s*7.18
 for(let i=0;i<7;i++){
  let x=-166.9+i*.83
  box(detailing,stone,x,.166,z+s*1.35,.839,.151,.123)
 }
}
// Retaining edge at the garden side of the Bazaar apron, with openings for paths.
for(let [a,b]of [[-42.1,-39.1],[-35.4,-23.1],[-18.5,-7.4],[-3.4,3.4]]){
 box(fixed,'#a49988',-62.14,-.054,(a+b)/2,.401,.46,b-a)
 box(fixed,'#d2c4aa',-62.14,.172,(a+b)/2,.47,.07,b-a)
}
for(let i=0;i<3;i++){
 const y=-.088+.123*i
 textureBox(fixed,quartz,-60.92-.402*i,y-.18,-37.3,.411,.36,3.57,1.8)
}
// The Bazaar keeps two trees, both at its garden end. The draw of the random heights stays as it was for nine.
for(let x of [-51.8,-42.16,-32.56])for(let z of [-33.64,-19.55,-5.55]){
 const h=10.8+rand()*3
 if(z>-30||x===-42.16){for(let i=0;i<16;i++)rand();continue}
 envelope(detailing,gray,x,z,2.4,2.4,.184,.128,.114);tree(x,z,h)
}
// Nine saplings of the older model stood under them.
for(const o of [...base.children])if(/^tree_/.test(o.name)&&o.scale.x<.5)o.removeFromParent()
for(let z of [-41.1,-28,-14.3,-.8]){
 const x=-69.8
 mortar(detailing,x,.407,z,1.02,.41,5.64)
 box(detailing,'#e2d5bd',x,.664,z,1.16,.14,5.75)
}
for(let z of [-34.17,-20.3,-6.92]){
 envelope(detailing,gray,-66.1,z,2.25,2.35,.218,.114,.18)
 tree(-66.1,z,13.65)
}
// G entrance and steps. Retain an uninterrupted vehicle lane along the side of the track.
for(let j=0;j<4;j++)textureBox(detailing,quartz,202.25,.244+j*.137,-117.45-j*.423,17.87,.299+j*.028,.444,2.3)
for(let j=0;j<4;j++)box(detailing,stone,45.44-j*.478,.129+j*.116,-138.43,.482,.268,10.5)
for(let x of [168.32,169.18])bar(detailing,gray,[x,-117.31],[x+.85,-111.35],.106,.086,.203)
// Drain covers meet the channel every few bays. Use thin inset slot geometry.
function inlet(x,z,rot=0){
 box(detailing,'#444b4b',x,.143,z,.476,.048,1.02,rot)
 for(let i=-5;i<=5;i++)box(detailing,'#818581',x+i*.088*Math.sin(rot),.171,z+i*.088*Math.cos(rot),.452,.028,.034,rot)
}
for(let z of [-65,-52,-32,-16,0,17,28])inlet(-180.38,z)
for(let x of [-221,-202,-190])inlet(x,-96.8,Math.PI/2)
for(let x of [1,14,27,37])inlet(x,-51.95,Math.PI/2)
for(let x of [-137,-104,-90,-74])inlet(x,44.7,Math.PI/2)
for(let z of [-109,-100,-87,-77])inlet(59.62,z)
for(let j=0;j<33;j++)box(detailing,j%2?'#ddad46':iron,-180.682,.196,-44.18+j*2.41,.183,.176,2.412)
for(let j=0;j<10;j++)box(detailing,j%2?'#e1b24e':iron,-180.68,.193,-47.16-2.18*j,.162,.158,2.179)
// D parking bays and a blue marked accessible stall.
for(let j=0;j<12;j++)for(let z of [-39.84,-24.81,-17.67,-5.57]){
 let x=-2.862+j*3.04;box(detailing,'#f0e5c9',x,.151,z,.087,.019,4.71)
 if(j<11&&rand()<.51)vehicle(x+1.52,z,rand()<.5?0:Math.PI)
}
for(let j=0;j<11;j++)box(detailing,'#ede2c8',49.19,.149,-39.49+j*2.65,4.67,.019,.093)
for(let j=0;j<8;j++)for(let x of [7.59,23.78,37.45]){
 let z=17.33+j*3.12
 box(detailing,'#ede2c8',x,.153,z,4.88,.016,.088)
 if(j<7&&!(x===7.59&&j===5)&&rand()<.38)vehicle(x,z+1.56,Math.PI/2)
}
for(let j=0;j<=7;j++)box(detailing,cream,-94.63,.144,14.2+j*3.38,5.11,.021,.089)
for(let j=0;j<10;j++)box(detailing,cream,-161.25+j*2.61,.144,29.56,.092,.022,4.37)
for(let x of [38.2,41.79])box(detailing,white,x,.163,-41.4,.1,.011,4.68)
part(detailing,new T.RingGeometry(.561,.64,32,1,.25,4.48).rotateX(-Math.PI/2),white,39.86,.174,-41.26)
round(detailing,white,39.83,.176,-42.31,.155,.012,16)
bar(detailing,white,[39.83,-42.08],[39.91,-41.29],.09,.017,.175)
bar(detailing,white,[39.88,-41.31],[40.49,-41.31],.09,.017,.175)
bar(detailing,white,[40.48,-41.31],[40.77,-40.73],.09,.017,.175)
function arrow(x,z,r,color){
 const a=new T.Shape()
 a.moveTo(0,-1.55);a.lineTo(-.52,.04);a.lineTo(-.117,-.29);a.lineTo(-.117,1.52);a.lineTo(.117,1.52);a.lineTo(.117,-.29);a.lineTo(.52,.04);a.closePath()
 part(detailing,new T.ShapeGeometry(a).rotateX(-Math.PI/2),color,x,.168,z,r+Math.PI)
}
arrow(52.9,-141.95,.411,white);arrow(56.03,-143.5,.411+Math.PI,white)
arrow(54.72,-93,0,white);arrow(57.95,-93,Math.PI,white)
arrow(20,-47,Math.PI/2,'#f2cd6e');for(let [E,k] of [[ENTRY,-1],[EXIT,1]])for(let s of [-1,1])arrow(E.x+(k<0?-5.4:9.5),E.z+s*2.3,k<0?-Math.PI/2:Math.PI/2,'#e7c25e')
arrow(-177.9,-14,0,cream);arrow(-173.97,-14,Math.PI,cream)
// Deck parapets and supports keep the mapped overpass distinct from the through lanes.
const bridgeGroup=group('Diponegoro_overpass')
const deckPath=new T.CatmullRomCurve3([[116.44,-288.92],[110,-273],[102,-251],[95,-239],[87,-235],[77,-228],[67,-224],[54,-222],[-30.9,-223.7]].map(([x,z])=>new V3(x,0,z))).getSpacedPoints(119)
for(let j=1;j<deckPath.length;j++){
 let a=deckPath[j-1],b=deckPath[j],d=b.clone().sub(a).normalize()
 for(let s of [-1,1]){
  let u=a.x+d.z*s*3.04,v=a.z-d.x*s*3.04
  let y=grade(u,v)+bridgeLift(u,v)+.46
  box(bridgeGroup,'#bbb8ae',u,y,v,1.69,.667,.194,-Math.atan2(d.z,d.x))
 }
}
for(let [x,z] of [[97,-242.8],[68,-224.5],[49,-222],[30,-222.5]]){
 let h=bridgeLift(x,z)-.32
 if(h>.5)box(bridgeGroup,'#a39e93',x,h/2+grade(x,z),z,1.061,h,3.98)
}
// Street and entrance details use the same frame as the site surfaces.
addGate2({T,grade,group,part,box,bar,beam,round,oval,placard,pillar,fence,tree,foliage,planter,garden,vehicle,palm,canvasTex,uphMark,fill,led,lampWhite,brickSurface,mortar,white,light,steel,iron,stone,gray,cream,detailing})
addPaddock({T,grade,group,box,part,bar,beam,round,oval,white,light,steel,iron,stone,glass,polished,lampWhite,tree,foliage,garden,vehicle,canvasTex,uphMark,fill,detailing})
addBuildingC({T,palm,group,box,bar,part,beam,round,oval,white,light,steel,iron,stone,polished,lampWhite,planter,textureBox,quartz,slate,ivory,mortar,raisedLetters,canvasTex,emblem,placard,foliage,garden,grade,vehicle,skyPane,walnut,brickSurface})
addMalls({T,group,part,box,bar,beam,round,canvasTex,fill,speckle,glassGrad,vehicle,foliage})
poolGalleries({T,get,group,box,beam,round,textureBox,quartz,slate,white,cream,light,iron,steel,polished,glass,annex,lampWhite})
// Slopes apply to ground detail only. Higher architectural elements retain level floors.
for(const [g,byMat]of cache){
 let offset=g.position
 if(g===gate){g.position.y+=grade(-230,-90);continue}
 if([paving,south,detailing,garden,cars,sport].includes(g))for(let [m,arr]of byMat)for(let geo of arr){
  geo.computeBoundingBox()
  const center=geo.boundingBox.getCenter(new V3()).add(offset)
  if(g===sport&&center.x<100)continue
  let pos=geo.attributes.position
  let rigid=g===cars||g===garden||g===sport||geo.boundingBox.max.y>1.5
  if(rigid)geo.translate(0,g===sport?levels.field:grade(center.x,center.z)+(g===cars&&center.z>68?-.015:0),0)
  else for(let i=0;i<pos.count;i++)pos.setY(i,pos.getY(i)+grade(pos.getX(i),pos.getZ(i)))
 }
}


cache.delete(paths);paths.removeFromParent()
for(const [g,list] of cache){
 let count=0
 for(let [material,geos] of list){
  const geom=mergeGeometries(geos)
  const o=new T.Mesh(geom,material);o.name=g.name+'_'+(++count);g.add(o)
 }
}

const district=addDistrict({T,root,base,group,surface,tile,fill,speckle,glassGrad})
// Checks are in the working frame immediately before reorientation for export.
root.updateMatrixWorld(true)
const checks=[]
function clearance(name,a,b,halfWidth,height,datum=grade(...a)){
 const dir=new V3(b[0]-a[0],0,b[1]-a[1]),length=dir.length()
 dir.normalize()
 let hits=new Set(),samples=0
 const r=new T.Raycaster()
 for(let offset of [-halfWidth,0,halfWidth]){
 for(let y of (name.includes("above barrier")?[1.68,2.15,height]:[.45,1.15,height])){
 r.set(new V3(a[0]+dir.z*offset,y+datum,a[1]-dir.x*offset),dir);r.far=length
 let list=r.intersectObject(root,true)
 for(let h of list)hits.add(h.object.name+' @ '+h.point.toArray().map(v=>v.toFixed(1)).join(','))
 samples++
 }
 }
 let result={name,a,b,halfWidth,height,datum,samples,hits:[...hits]}
 checks.push(result)
 console.log(name,'intersections',hits.size,[...hits].slice(0,5))
}
clearance('Gate 1 north arch',[-235.7,-99.15],[-227,-99.15],.59,2.24)
clearance('Gate 1 south arch',[-235.7,-79.65],[-227,-79.65],.59,2.24)
clearance('Court to Paddock',[-90.54,-106.6],[-90.54,-191.6],.54,2.22)
clearance('Court to Food Junction',[-90.54,-127.1],[-100.73,-127.1],.25,2.05)
for(let [n,E] of [['entry',ENTRY],['exit',EXIT]])for(let s of [-1,1])clearance('Gate 2 '+n+' lane '+(s<0?'north':'south')+' above barrier',[E.x-6.5,E.z+s*2.42],[E.x+6.5,E.z+s*2.42],1.06,3)
clearance('Matahari lane west',[-178.2,44],[-178.2,18],1.06,3)
clearance('Matahari lane east',[-174,44],[-174,18],1.06,3)
clearance('Walk in at B corner',[-174,36.3],[-168.4,36.3],.8,2.2)
clearance('Car park gate in',[-150.1,64],[-150.1,84],1.06,3)
clearance('Car park gate out',[-155.7,64],[-155.7,84],1.06,3)
clearance('Garden left branch',[-76.6,-91.1],[-68.5,-91.1],.42,2)
clearance('Garden right branch',[-76.5,-83.02],[-65.2,-83.02],.44,2)
for(let side of [-1,1]){
 const x=-175.6+1.87*side
 clearance('Paddock passage '+(side>0?'in':'out'),[x,-201.11],[x,-145.7],1.22,3.45)
 clearance('Return through Paddock '+side,[x,-145.7],[x,-201.11],1.22,3.45)
 clearance('West portal '+side,[-184,-199.46+1.91*side],[-205.01,-199.28+1.91*side],1.09,2.77)
}
// Sightlines above the highest stair landing. The drive below is 0.93 m lower.
clearance('C to Food Junction',[-170,-113.51],[-143,-113.51],.58,2.36,.505)
clearance('C covered walk',[-166.941,-117.89],[-166.941,-151.23],.595,2.29,.23)
// Doorway, pool promenade, recessed Annex galleries and the parking lane.
clearance('C door to inner vestibule',[-162.046,-115.714],[-162.046,-121.262],.52,2.014,.505)
clearance('C landing across the old obstruction',[-164.841,-112.957],[-157.284,-112.957],.62,2.1,.505)
clearance('Pool deck to east walk',[.26,-152.252],[41.391,-152.971],1.373,2.46,.669)
for(let k=1;k<=2;k++)clearance('Annex balcony '+k,[-20.462,-155.674],[38.374,-156.293],.614,2.36,k*3.8+.179)
clearance('Paddock parking aisle',[-175.4,-199.135],[38,-199.674],1.18,2.35,.126)
fs.writeFileSync('checks.json',JSON.stringify({minimumBedClearance:margin,checks},null,2))

// Swap the plant stand-ins for a list of positions: x, ground level, z, height, crown radius, kind, seed.
{
 const rows=[],hedges=[],v=new V3(),graded=[paving,south,detailing,garden,cars,sport]
 const place=(g,x,y,z)=>v.set(x,y+(graded.includes(g)?grade(x+g.position.x,z+g.position.z):0),z).applyMatrix4(g.matrixWorld)
 for(const f of FLORA){place(f.g,f.x,f.y,f.z);rows.push([v.x,v.y,v.z,f.h,f.r,f.kind])}
 for(const o of [...base.children])if(/^tree_/.test(o.name)){
  const b=new T.Box3().setFromObject(o),w=o.getWorldPosition(new V3());rows.push([w.x,b.min.y,w.z,b.max.y-b.min.y,(b.max.x-b.min.x+b.max.z-b.min.z)/4,KIND.rain]);o.removeFromParent()
 }
 const near=rows.length
 for(const [x,z,h,r] of district.flora)rows.push([x,grade(x,z),z,h,r,(x*7.3+z*3.1)%1>.35?KIND.round:KIND.rain])
 for(const {g,a,b,width,height,y} of HEDGES){place(g,a[0],y,a[1]);const p=v.toArray();place(g,b[0],y,b[1]);hedges.push([...p,v.x,v.y,v.z,width,height])}
 const q=n=>Math.round(n*50)/50
 const cloud=(name,list,cols)=>{const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(list.flatMap(r=>r.slice(0,3).map(q)),3))
  geo.setAttribute(cols,new T.Float32BufferAttribute(list.flatMap(r=>[...r.slice(3),0,0,0,0].slice(0,4).map(q)),4))
  if(cols==='_hedge')geo.setAttribute('_size',new T.Float32BufferAttribute(list.flatMap(r=>[r[7],0].map(q)),2))
  const o=new T.Points(geo,new T.PointsMaterial({color:'#4e794b'}));o.name=name;root.add(o)}
 cloud('Flora_plants',rows,'_plant');cloud('Flora_hedges',hedges,'_hedge')
 root.traverse(o=>{if(o.isMesh&&o.material===VEG)rows.dead=(rows.dead||[]).concat(o)});for(const o of rows.dead)o.removeFromParent()
 console.log('Plants on campus',near,'district',rows.length-near,'hedges',hedges.length)
 // Panes: hand the recorded mask to every material whose picture contains glass.
 root.traverse(o=>{const k=o.isMesh&&o.material,t=k&&k.map&&glassMask.get(k.map);if(t&&!k.roughnessMap){k.roughnessMap=k.metalnessMap=t;k.roughness=1;k.metalness=1}})
}
// Keep the original north alignment in the exported asset. Viewer applies +19 degrees.
const final=new T.Group();final.name='UPH';final.rotation.y=-angle
for(const c of [...root.children]) final.add(c)
root.add(final);root.updateMatrixWorld(true)
root.traverse(o=>{if(o.isMesh){let m=o.material;if(!m.name)m.name=Object.keys(matCache).find(k=>matCache[k]===m)||o.name;if(!m.map)o.geometry.deleteAttribute('uv');if(o.geometry.attributes.normal)o.geometry.normalizeNormals()}})
root.userData={credits:'UPH-map / eduuphc-arch, map data Ã‚Â© OpenStreetMap contributors, ODbL 1.0',units:'metres',note:'V5. Estimated relative levels, no survey datum. OSM centre lines and photographic observations.'}
console.log('Exporting')
let result=await new GLTFExporter().parseAsync(root,{binary:true,onlyVisible:true})
fs.writeFileSync('Karawaci.glb',Buffer.from(result))
console.log(result.byteLength)
