const fs=require('fs'),z=require('zlib'),esbuild=require('esbuild')
const s=['app.js','move.js','draw.js'].map(n=>fs.readFileSync(n,'utf8')).join('\n')
let js=esbuild.buildSync({stdin:{contents:s,resolveDir:process.cwd()},target:'es2022',minify:true,bundle:true,write:false}).outputFiles[0].text
let data=z.gzipSync(fs.readFileSync('Karawaci.glb'),{level:9}).toString('base64')
if(!js.includes('__PACKED__'))throw Error('no model slot')
const page=data=>fs.readFileSync('viewer.html','utf8').replace('/*BUNDLE*/',()=>js.replace('__PACKED__',data).replace(/<\/script/gi,'<\\/script'))+'\n<!--\n'+fs.readFileSync(require('path').join(require.resolve('three'),'../../LICENSE'),'utf8')+ '\n'+fs.readFileSync(require('path').join(require.resolve('three'),'../../examples/fonts/LICENSE'),'utf8')+'\n-->'
let html=page(data)
fs.writeFileSync('UPH-Campus.html',html);console.log('Standalone length',html.length)
// Hosted copy: small page plus the packed model beside it.
fs.mkdirSync('web',{recursive:true});fs.writeFileSync('web/index.html',page('FETCH'));fs.writeFileSync('web/model.txt',data)
