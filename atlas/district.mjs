// Lippo Karawaci around the campus, from the plan in district.py (district.bin + district.json).
import fs from 'node:fs'
import {grade} from './profile.mjs'
// Base-model boxes that the district draws again with roofs and mapped heights.
const REDRAWN=/^bldg_(w(?!66105403|87804788)\d+|menara_cimb_niaga)$/
// Extent of the painted ground textures in metres: x0,z0,x1,z1 and pixel size (BOX in groundcover.py)
export const GROUND={near:[-344,-344,344,344,2048,2048],far:[-1764,-1282,1424,1398,3072,2582]}
export function addDistrict({T,root,base,group,surface,tile,fill,speckle,glassGrad}){
 for(const n of [...base.children])if(REDRAWN.test(n.name))n.removeFromParent()
 root.getObjectByName('Context_planting')?.removeFromParent()
 root.getObjectByName('Context_landscape')?.removeFromParent()
 root.getObjectByName('Context_landscape_edge')?.removeFromParent()
 const facade=(name,fn)=>tile('District '+name,fn,256)
 // The exporter would re-encode the paintings, so it is handed the finished JPEG files instead.
 const files={},proto=Object.getPrototypeOf(document.createElement('canvas')),encode=proto.toBlob
 proto.toBlob=function(done,type,q){let f=type==='image/jpeg'&&files[this.width+'x'+this.height];return f?done(new Blob([f],{type})):encode.call(this,done,type,q)}
 const painted=which=>{
  const [,,,,w,h]=GROUND[which],c=Object.assign(document.createElement('canvas'),{width:w,height:h});files[w+'x'+h]=fs.readFileSync('ground_'+which+'.jpg')
  const t=new T.CanvasTexture(c);t.flipY=false;t.colorSpace=T.SRGBColorSpace;t.userData.mimeType='image/jpeg'
  return new T.MeshStandardMaterial({name:'District_ground'+which,map:t,roughness:.95})
 }
 const groundUV=(pos,which)=>{const [x0,z0,x1,z1]=GROUND[which],uv=new Float32Array(pos.count*2);for(let i=0;i<pos.count;i++){uv[2*i]=(pos.getX(i)-x0)/(x1-x0);uv[2*i+1]=(pos.getZ(i)-z0)/(z1-z0)}return new T.BufferAttribute(uv,2)}
 const mats={
  groundnear:painted('near'),groundfar:painted('far'),
  road:'#74736f',edge:'#68645e',deck:'#b9b6ac',paint:'#e6e2d2',
  water:new T.MeshStandardMaterial({name:'District water',color:'#5f9197',roughness:.22,metalness:.1}),
  pool:'#6cb9cf',bank:'#8a8a66',
  cream:'#e4ddcb',pale:'#dedcd3',sand:'#d5c6a9',roofgrey:'#9b9a94',roofpale:'#cfccc3',
  tile1:'#a9583f',tile2:'#94493a',tile3:'#b86c4c',tile4:'#7f4a3d',
  house:facade('house',(c,w,h)=>{fill(c,'#e6dfcf',0,0,w,h);speckle(c,w,h,.05,500);fill(c,'#f6f2e8',w*.25,h*.24,w*.5,h*.46);glassGrad(c,w*.29,h*.28,w*.42,h*.38,'#7c9098','#47565c');fill(c,'#f6f2e8',w*.49,h*.28,w*.02,h*.38)}),
  shop:facade('shop',(c,w,h)=>{fill(c,'#dcd8cc',0,0,w,h);speckle(c,w,h,.05,500);glassGrad(c,w*.08,h*.26,w*.84,h*.42,'#7f969c','#4a5a60');fill(c,'#dcd8cc',w*.49,h*.26,w*.03,h*.42);fill(c,'#c3beb0',0,h*.9,w,h*.1)}),
  mall:facade('mall',(c,w,h)=>{fill(c,'#d9d3c5',0,0,w,h);speckle(c,w,h,.05,500);fill(c,'#c9c2b2',0,0,w,h*.05);fill(c,'#c9c2b2',0,0,w*.02,h)}),
  tower:facade('tower',(c,w,h)=>{fill(c,'#e2e0d9',0,0,w,h);fill(c,'#c9c7c0',0,h*.92,w,h*.08);glassGrad(c,w*.12,h*.2,w*.34,h*.54,'#6d7f88','#39454b');glassGrad(c,w*.56,h*.2,w*.34,h*.54,'#6d7f88','#39454b')})
 }
 const g=group('District'),bin=fs.readFileSync('district.bin')
 const view=(A,[at,n])=>new A(bin.buffer.slice(bin.byteOffset+at,bin.byteOffset+at+4*n))
 // the campus lawns share the near painting
 for(const o of root.getObjectByName('Site_works').children)if(/^(Campus_landscape|Sports_bank)$/.test(o.name)){o.geometry.setAttribute('uv',groundUV(o.geometry.attributes.position,'near'));o.material=mats.groundnear}
 let flora=[]
 let count=0
 for(const m of JSON.parse(fs.readFileSync('district.json'))){
  if(m.flora){const a=view(Float32Array,m.flora);for(let i=0;i<a.length;i+=4)flora.push([...a.subarray(i,i+4)]);continue}
  const v=view(Float32Array,m.v),idx=view(Uint32Array,m.i)
  for(let i=0;i<v.length;i+=3)v[i+1]+=grade(v[i],v[i+2])
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.BufferAttribute(v,3))
  const paint=m.mat.startsWith('ground')&&m.mat.slice(6);if(paint)geo.setAttribute('uv',groundUV(geo.attributes.position,paint))
  if(m.uv)geo.setAttribute('uv',new T.BufferAttribute(view(Float32Array,m.uv),2))
  geo.setIndex(new T.BufferAttribute(v.length<196605?new Uint16Array(idx):idx,1))
  // No normals on purpose: glTF viewers then shade each face flat, and the file stays small.
  const mat=paint?mats[m.mat]:surface(mats[m.mat]).clone();mat.name=m.mat.startsWith('District')?m.mat:'District_'+m.mat
  mat.side=T.DoubleSide;if(!m.uv&&!paint)mat.roughness=m.mat==='water'?.22:.92
  const o=new T.Mesh(geo,mat);o.name=m.name;g.add(o);count+=idx.length/3
 }
 console.log('District triangles',count)
 return{g,flora}
}
