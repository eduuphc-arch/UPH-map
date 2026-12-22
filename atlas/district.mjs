// Lippo Karawaci around the campus, from the plan in district.py (district.bin + district.json).
import fs from 'node:fs'
import {grade} from './profile.mjs'
// Base-model boxes that the district draws again with roofs and mapped heights.
const REDRAWN=/^bldg_(w(?!66105403|87804788)\d+|menara_cimb_niaga)$/
export function addDistrict({T,root,base,group,surface,tile,fill,speckle,glassGrad,turf}){
 for(const n of [...base.children])if(REDRAWN.test(n.name))n.removeFromParent()
 root.getObjectByName('Context_planting')?.removeFromParent()
 root.getObjectByName('Context_landscape')?.removeFromParent()
 root.getObjectByName('Context_landscape_edge')?.removeFromParent()
 const facade=(name,fn)=>tile('District '+name,fn,256)
 const mats={
  road:'#74736f',edge:'#68645e',deck:'#b9b6ac',paint:'#e6e2d2',lot:'#8b8a84',
  urban:'#c6c3b2',open:turf,wood:'#6f8a4c',golf:'#86b058',park:'#84a85a',pitch:'#7fae5c',
  water:new T.MeshStandardMaterial({name:'District water',color:'#5f9197',roughness:.22,metalness:.1}),
  pool:'#6cb9cf',bank:'#8a8a66',
  cream:'#e4ddcb',pale:'#dedcd3',sand:'#d5c6a9',roofgrey:'#9b9a94',roofpale:'#cfccc3',
  tile1:'#a9583f',tile2:'#94493a',tile3:'#b86c4c',tile4:'#7f4a3d',
  leaf1:'#4e794b',leaf2:'#5f8648',leaf3:'#6d8d50',leaf4:'#416d56',trunk:'#655644',
  house:facade('house',(c,w,h)=>{fill(c,'#e6dfcf',0,0,w,h);speckle(c,w,h,.05,500);fill(c,'#f6f2e8',w*.25,h*.24,w*.5,h*.46);glassGrad(c,w*.29,h*.28,w*.42,h*.38,'#7c9098','#47565c');fill(c,'#f6f2e8',w*.49,h*.28,w*.02,h*.38)}),
  shop:facade('shop',(c,w,h)=>{fill(c,'#dcd8cc',0,0,w,h);speckle(c,w,h,.05,500);glassGrad(c,w*.08,h*.26,w*.84,h*.42,'#7f969c','#4a5a60');fill(c,'#dcd8cc',w*.49,h*.26,w*.03,h*.42);fill(c,'#c3beb0',0,h*.9,w,h*.1)}),
  mall:facade('mall',(c,w,h)=>{fill(c,'#d9d3c5',0,0,w,h);speckle(c,w,h,.05,500);fill(c,'#c9c2b2',0,0,w,h*.05);fill(c,'#c9c2b2',0,0,w*.02,h)}),
  tower:facade('tower',(c,w,h)=>{fill(c,'#e2e0d9',0,0,w,h);fill(c,'#c9c7c0',0,h*.92,w,h*.08);glassGrad(c,w*.12,h*.2,w*.34,h*.54,'#6d7f88','#39454b');glassGrad(c,w*.56,h*.2,w*.34,h*.54,'#6d7f88','#39454b')})
 }
 const g=group('District'),bin=fs.readFileSync('district.bin')
 const view=(A,[at,n])=>new A(bin.buffer.slice(bin.byteOffset+at,bin.byteOffset+at+4*n))
 let count=0
 for(const m of JSON.parse(fs.readFileSync('district.json'))){
  const v=view(Float32Array,m.v),idx=view(Uint32Array,m.i)
  for(let i=0;i<v.length;i+=3)v[i+1]+=grade(v[i],v[i+2])
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.BufferAttribute(v,3))
  if(m.mat==='open'){let uv=new Float32Array(v.length/3*2);for(let i=0;i<uv.length/2;i++){uv[2*i]=v[3*i]/5;uv[2*i+1]=v[3*i+2]/5}geo.setAttribute('uv',new T.BufferAttribute(uv,2))}
  if(m.uv)geo.setAttribute('uv',new T.BufferAttribute(view(Float32Array,m.uv),2))
  geo.setIndex(new T.BufferAttribute(v.length<196605?new Uint16Array(idx):idx,1))
  // No normals on purpose: glTF viewers then shade each face flat, and the file stays small.
  const mat=surface(mats[m.mat]).clone();mat.name=m.mat.startsWith('District')?m.mat:'District_'+m.mat
  mat.side=T.DoubleSide;if(!m.uv)mat.roughness=m.mat==='water'?.22:.92
  const o=new T.Mesh(geo,mat);o.name=m.name;g.add(o);count+=idx.length/3
 }
 console.log('District triangles',count)
 return g
}
