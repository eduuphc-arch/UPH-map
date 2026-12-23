// Daylight renderer: sky, sun with contact-hardening shadows, sky-visibility volume and ground bounce (indirect light),
// ambient occlusion with near bounce, light shafts, planar water reflections. The picture refines while the camera rests.
import * as T from 'three'
import {LightProbeGenerator} from 'three/addons/lights/LightProbeGenerator.js'
const V3=T.Vector3,V4=T.Vector4,deg=Math.PI/180
const seeded=s=>()=>((s=Math.imul(s^s>>>15,1|s))^(s=s+Math.imul(s^s>>>7,61|s)^s)^s>>>14)>>>0

// ---------------------------------------------------------------- shared uniforms
export const U={
 uFrame:{value:0},uSun:{value:new V3(.5,.7,.3)},uSunCol:{value:new T.Color()},uEye:{value:new V3()},uShadowOn:{value:1},uTaps:{value:1},
 uCasc:{value:[new V4(1,1,1,0),new V4(1,1,1,0)]},
 uVis:{value:null},uVolMin:{value:new V3(-345,-3,-350)},uVolSize:{value:new V3(690,66,610)},uVisN:{value:0},
 uSH:{value:Array.from({length:9},()=>new V3())},
 uGround:{value:null},uGroundBox:{value:new V4(-850,-760,1400,1)},uGroundAvg:{value:new T.Color(.2,.2,.13)},
 uNoise:{value:null},uHaze:{value:new T.Color(.56,.70,.88)},uZen:{value:new T.Color(.055,.17,.47)},uFog:{value:new T.Vector3(420,1700,.00026)},
 uRefl:{value:null},uReflM:{value:new T.Matrix4()},uReflY:{value:-99},uDetail:{value:1}
}
// Tileable noise: r soft clouds, g fine grain, b blotches, a streak seeds. Mip levels average to 0.5, so detail fades out cleanly.
function noiseTexture(n=512){
 const rnd=seeded(77),f=()=>rnd()/4294967296,a=new Uint8Array(n*n*4)
 const layer=cells=>{const g=new Float32Array(cells*cells).map(f);return(x,y)=>{const u=x*cells/n,v=y*cells/n,i=u|0,j=v|0;let s=u-i,t=v-j;s=s*s*(3-2*s);t=t*t*(3-2*t)
  const q=(p,r)=>g[(p%cells)+(r%cells)*cells];return(q(i,j)*(1-s)+q(i+1,j)*s)*(1-t)+(q(i,j+1)*(1-s)+q(i+1,j+1)*s)*t}}
 const L=[4,8,16,32,64,128].map(layer),B=[6,13,29].map(layer),pts=Array.from({length:90},()=>[f()*n,f()*n,8+f()*30])
 const blot=new Float32Array(n*n)
 for(const [x,y,r] of pts)for(let j=-r|0;j<=r;j++)for(let i=-r|0;i<=r;i++){const d=Math.hypot(i,j)/r;if(d<1)blot[((x+i+n|0)%n)+((y+j+n|0)%n)*n]+=(1-d*d)*.5}
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){const k=4*(x+y*n);let s=0,w=.5,t=0;for(const l of L){s+=l(x,y)*w;t+=w;w*=.6}s=(s/t-.5)*2.1+.5
  a[k]=255*Math.max(0,Math.min(1,s));a[k+1]=255*(.5+(f()+f()+f()-1.5)*.42);a[k+2]=255*Math.min(1,.25+.5*((B[0](x,y)+B[1](x,y)+B[2](x,y))/3-.25)+blot[x+y*n]*.5);a[k+3]=255*f()}
 const t=new T.DataTexture(a,n,n);t.wrapS=t.wrapT=T.RepeatWrapping;t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true;t.anisotropy=8;t.needsUpdate=true;return t
}
const black=(()=>{const t=new T.DataTexture(new Uint8Array([0,0,0,255]),1,1);t.needsUpdate=true;return t})()

// ---------------------------------------------------------------- GLSL
export const skyGLSL=`
uniform vec3 uSun,uSunCol,uHaze,uZen;
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float cloudF(vec2 p){float s=0.,a=.5;for(int i=0;i<6;i++){s+=a*vn(p);p=mat2(1.6,1.2,-1.2,1.6)*p+7.3;a*=.5;}return s;}
vec3 hazeCol(vec3 d){float s=max(dot(d,uSun),0.);return uHaze*(1.+.28*pow(s,5.))+vec3(.10,.07,.03)*pow(s,14.);}
vec3 skyCol(vec3 d,float disc){
 float h=max(d.y,0.),s=max(dot(d,uSun),0.);
 vec3 c=mix(hazeCol(d),uZen,1.-exp(-h*3.1));
 c+=vec3(1.,.86,.62)*(.30*pow(s,60.)+.07*pow(s,7.));
 if(d.y>.015){
  vec2 p=d.xz/(d.y+.16)*1.25+vec2(3.1,1.7);
  float n=cloudF(p),k=smoothstep(.53,.74,n);
  float lit=clamp(.62+(n-cloudF(p+uSun.xz*.22))*3.2,.25,1.15);
  vec3 cc=mix(uHaze*.72,vec3(1.32,1.28,1.22),lit)+vec3(.5,.42,.3)*pow(s,10.)*(1.-k);
  c=mix(c,cc,k*.86*smoothstep(.02,.20,d.y));
 }
 return c+disc*vec3(1.,.93,.80)*38.*smoothstep(.99985,.99995,s);
}`
const headF=`
layout(location=1) out highp vec4 gInd;
varying vec3 vWPos;
uniform float uFrame,uShadowOn,uTaps,uVisN,uReflY,uDetail;uniform vec4 uCasc[2];uniform vec3 uSun,uSunCol,uEye,uVolMin,uVolSize,uHaze,uFog,uGroundAvg;uniform vec3 uSH[9];
uniform highp sampler3D uVis;uniform sampler2D uGround,uNoise,uRefl;uniform vec4 uGroundBox;uniform mat4 uReflM;
float ign(vec2 p){p+=5.588238*mod(uFrame,64.);return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
float hsh(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec3 hazeAt(vec3 d){float s=max(dot(d,uSun),0.);return uHaze*(1.+.28*pow(s,5.))+vec3(.10,.07,.03)*pow(s,14.);}
float glassy=0.;vec2 paneTilt=vec2(0.);
vec4 skyVis(vec3 p,vec3 n){
 vec4 open=vec4(.95,0.,.475,0.);if(uVisN<=0.)return open;
 vec3 q=(p+n*2.4+vec3(0.,.8,0.)-uVolMin)/uVolSize;vec2 e=abs(q.xz-.5);
 float k=smoothstep(.5,.45,max(e.x,e.y))*smoothstep(1.,.93,q.y);
 if(k<=0.)return open;
 return mix(open,texture(uVis,clamp(q,vec3(.002,.032,.002),vec3(.998)))*uVisN,k);
}
vec3 groundL(vec3 p,vec3 n){
 vec2 q=(p.xz+n.xz*5.-uGroundBox.xy)/uGroundBox.z;float a=ign(gl_FragCoord.xy)*6.283;q+=vec2(cos(a),sin(a))*.004;
 float k=smoothstep(0.,.04,min(min(q.x,1.-q.x),min(q.y,1.-q.y)));
 return mix(uGroundAvg,textureLod(uGround,q,3.4).rgb,k*uGroundBox.w);
}
#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 1
vec2 disk(float i,float n,float a){float r=sqrt((i+.5)/n),t=i*2.39996323+a;return r*vec2(cos(t),sin(t));}
// Percentage-closer soft shadows: average the occluder distance, then widen the filter with it.
float pcss(sampler2D m,vec3 c,vec4 k,vec2 dz,float rot,float nb,float nf){
 float search=max(1.7/k.x,3.*k.z),zb=0.,hit=0.;
 for(float i=0.;i<nb;i++){vec2 o=disk(i,nb,rot)*search;float d=unpackRGBAToDepth(textureLod(m,c.xy+o,0.));if(d<c.z+dot(o,dz)){zb+=d;hit++;}}
 if(hit<.5)return 1.;
#ifdef FINE
 float r=clamp((c.z-zb/hit)*k.y*.03/k.x,2.8*k.z,max(search,2.8*k.z)),s=0.;
#else
 float r=clamp((c.z-zb/hit)*k.y*.021/k.x,1.25*k.z,search),s=0.;
#endif
 for(float i=0.;i<nf;i++){vec2 o=disk(i,nf,rot+1.7)*r;s+=step(c.z+dot(o,dz),unpackRGBAToDepth(textureLod(m,c.xy+o,0.)));}
 return s/nf;
}
vec2 planeBias(vec3 c,vec4 k){
#if defined(FOLIAGE) || defined(FINE)
 return vec2(0.);
#else
 vec3 a=dFdx(c),b=dFdy(c);float det=a.x*b.y-a.y*b.x;if(abs(det)<1e-14)return vec2(0.);
 vec2 g=vec2(b.y*a.z-a.y*b.z,a.x*b.z-b.x*a.z)/det;float lim=3.*k.x/k.y;return clamp(g,-lim,lim);
#endif
}
// FINE: parts smaller than the shadow map's cells keep others' shade but do not shade themselves.
#ifdef FINE
#define NEAR_BIAS .34
#else
#define NEAR_BIAS .045
#endif
float sunShadow(){
 if(uShadowOn<.5)return 1.;
 vec3 n=vDirectionalShadowCoord[1].xyz,f=vDirectionalShadowCoord[0].xyz;
 vec2 gn=planeBias(n,uCasc[1]),gf=planeBias(f,uCasc[0]);
 float rnd=ign(gl_FragCoord.xy),rot=rnd*6.2831853,nb=uTaps>.5?12.:6.,nf=uTaps>.5?20.:9.;
 vec2 e=abs(n.xy-.5);float edge=max(e.x,e.y);
 if(uCasc[1].w>.5&&edge<mix(.42,.48,rnd)&&n.z<1.)return pcss(directionalShadowMap[1],n-vec3(0,0,NEAR_BIAS/uCasc[1].y),uCasc[1],gn,rot,nb,nf);
 e=abs(f.xy-.5);if(max(e.x,e.y)>.495||f.z>1.)return 1.;
 return pcss(directionalShadowMap[0],f-vec3(0,0,.30/uCasc[0].y),uCasc[0],gf,rot,nb,nf);
}
#else
float sunShadow(){return 1.;}
#endif
`
const lightF=`
 float sunVis=1.;
#if NUM_DIR_LIGHTS > 0
 getDirectionalLightInfo(directionalLights[0],directLight);
 sunVis=dot(geometryNormal,directLight.direction)<-.25&&FOLIAGE_ON<.5?0.:sunShadow();
 directLight.color*=sunVis;
 RE_Direct(directLight,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight);
 #ifdef FOLIAGE
 {float b=saturate(-dot(geometryNormal,directLight.direction)*.5+.35),v=pow(saturate(dot(-geometryViewDir,directLight.direction)),3.);
 reflectedLight.directDiffuse+=directLight.color*BRDF_Lambert(material.diffuseColor*vec3(1.25,1.3,.45))*(b*.55+v*.75)*vLeafAO;}
 #endif
#endif
`
const giF=`
#include <lights_fragment_maps>
{
 vec3 gN=inverseTransformDirection(geometryNormal,viewMatrix);
 vec4 sv=skyVis(vWPos,gN);
 float f=clamp((.5*sv.x+dot(sv.yzw,gN))/max(.5+.5*gN.y,.1),0.,1.1);f=.20+.86*f;
 vec3 gl=groundL(vWPos,gN);
 vec3 E=shGetIrradianceAt(gN,uSH)*f+PI*gl*((.5-.5*gN.y)*.9+(1.-sv.x)*.34);
 #ifdef FOLIAGE
 E=(E*.75+shGetIrradianceAt(vec3(0,1,0),uSH)*.22*sv.x)*vLeafAO;
 #endif
 iblIrradiance=E;
 vec3 gR=reflect(-inverseTransformDirection(geometryViewDir,viewMatrix),gN);
 radiance=mix(gl*.7,radiance,clamp(sv.x*.5+dot(sv.yzw,gR)*1.15+.08,0.,1.));
}
`
const fogF=`
{
 vec3 fd=vWPos-uEye;float dl=length(fd),fg=isOrthographic?0.:max(1.-exp(-dl*uFog.z),smoothstep(uFog.x,uFog.y,dl));
 gl_FragColor.rgb=mix(gl_FragColor.rgb,hazeAt(fd/max(dl,.001)),fg);
 gInd=vec4(min(reflectedLight.indirectDiffuse,vec3(8.))*(1.-fg),gl_FragColor.a);
}
`
// Surface detail. h collects a small height signal that is turned into a bump afterwards.
const detailF=`
#include <map_fragment>
float bumpH=0.,roughAdd=0.;
{
 vec3 fw=cross(dFdx(vWPos),dFdy(vWPos));vec3 fn=abs(normalize(fw+1e-9));
 vec2 tp=fn.y>.7?vWPos.xz:(fn.x>fn.z?vWPos.zy:vWPos.xy);
 vec4 a=texture2D(uNoise,tp*.93),b=texture2D(uNoise,tp*.131+.37),c=texture2D(uNoise,tp*.0173+.11);
#ifdef GROUND_PAINT
 vec4 w=texture2D(uNoise,vWPos.xz*.23),w2=texture2D(uNoise,vWPos.xz*.061+.5);
 vec2 off=((w.rb-.5)*1.5+(w2.br-.5)*2.6)/GROUND_PAINT;
 vec3 s0=texture2D(map,vMapUv+off).rgb,s1=texture2D(map,vMapUv+off,3.).rgb;
 vec3 g=max(s0+(s0-s1)*.9,s0*.35);
 float green=smoothstep(-.004,.05,g.g-max(g.r,g.b)),soil=(1.-green)*smoothstep(.02,.10,g.r-g.b);
 float clump=texture2D(uNoise,vWPos.xz*.41).r,tuft=texture2D(uNoise,vWPos.xz*vec2(2.3,1.9)+.2).g,blade=texture2D(uNoise,vWPos.zx*vec2(6.1,4.3)).g;
 vec3 grass=g*mix(vec3(.72,.80,.62),vec3(1.22,1.13,.92),clamp((clump-.5)*1.5+.5+(b.r-.5)*.5,0.,1.))*(1.+(tuft-.5)*1.1+(blade-.5)*1.3);
 float peb=smoothstep(.62,.80,texture2D(uNoise,vWPos.xz*1.7).g);
 vec3 dirt=g*(1.+(a.r-.5)*.5+(tuft-.5)*.7+peb*.35);
 vec3 hard=g*(1.+(a.g-.5)*.35+(b.b-.5)*.22);
 float mott=texture2D(uNoise,vWPos.xz*.92+.4).b,tone=texture2D(uNoise,vWPos.zx*.137).r;
 grass*=1.+(mott-.5)*.75+(tone-.5)*.45;grass=mix(grass,grass*vec3(1.16,1.02,.80),smoothstep(.45,.8,tone));dirt*=1.+(mott-.5)*.45;
 // patches of soil show through thin grass
 float bare=smoothstep(.66,.80,clump*.6+b.b*.45)*green*.45;
 vec3 col=mix(mix(hard,dirt,soil),mix(grass,dirt*vec3(1.12,.92,.74),bare),green);
 diffuseColor.rgb=mix(g,col,uDetail);
 bumpH=((tuft-.5)*.05+(blade-.5)*.03)*green+((a.r-.5)*.03+peb*.02)*soil+(a.g-.5)*.008;
 roughAdd=.05;
#elif defined(WATER)
#else
 float macro=(c.r-.5)*.30+(b.r-.5)*.17,grain=(a.g-.5)*.16+(texture2D(uNoise,tp*3.7).g-.5)*.13;
 #ifdef SIGN
 macro*=.2;grain*=.25;
 #endif
 #ifdef USE_ROUGHNESSMAP
 {
  glassy=step(texture2D(roughnessMap,vMapUv).g,.35);
  vec2 cell=floor(vMapUv*vec2(2.,1.)+.001);float r=hsh(cell+floor(vWPos.xz*.03)*7.),q=hsh(cell*1.7+3.1);
  // rooms behind the glass: some dark, some with blinds drawn part of the way
  vec3 room=diffuseColor.rgb*(.42+.62*r);float drop=.25+.7*hsh(cell+9.7),v=1.-fract(vMapUv.y);
  room=mix(room,vec3(.55,.53,.47)*(.8+.2*step(.5,fract(v*26.))),step(.74,q)*step(v,drop)*.62);
  diffuseColor.rgb=mix(diffuseColor.rgb,room,glassy);paneTilt=(vec2(hsh(cell+1.3),hsh(cell+5.9))-.5)*.035*glassy;
  macro*=1.-glassy;grain*=1.-glassy;
 }
 #endif
 if(fn.y<.5){float st=texture2D(uNoise,vec2(tp.x*.31,tp.y*.017)).r;macro+=(st-.58)*.26*(1.-glassy);}   // rain streaks on walls
 else{float stain=smoothstep(.55,.85,b.b+(c.b-.4)*.5);macro-=stain*.16;roughAdd-=stain*.12;}
 float lum=dot(diffuseColor.rgb,vec3(.3,.6,.1));
 diffuseColor.rgb*=max(0.,1.+(macro+grain)*uDetail);
 #ifndef RELIEF   // RELIEF: the surface brings its own normal map or sculpted detail
 bumpH=(lum*.05+(a.g-.5)*.006)*(1.-glassy);
 #endif
#endif
}
`
const bumpF=`
#include <normal_fragment_maps>
#ifndef FOLIAGE
#ifndef WATER
{
 float px=length(fwidth(vWPos)),amt=uDetail*(1.-smoothstep(.03,.22,px));
 vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition);vec2 dh=clamp(vec2(dFdx(bumpH),dFdy(bumpH)),-.04,.04)*amt;
 vec3 r1=cross(sy,normal),r2=cross(normal,sx);float det=dot(sx,r1);
 if(amt>0.&&abs(det)>1e-12)normal=normalize(abs(det)*normal-sign(det)*(dh.x*r1+dh.y*r2));
 if(glassy>.5){vec3 wn=inverseTransformDirection(normal,viewMatrix),t=normalize(cross(vec3(0,1,0),wn)+vec3(1e-4));normal=normalize((viewMatrix*vec4(wn+t*paneTilt.x+vec3(0,paneTilt.y,0),0.)).xyz);}
}
#endif
#endif
`
const waterF=`
{
 // ripples from two noise layers, flattened with distance
 float dW=length(vWPos-uEye);vec2 p=vWPos.xz;float e=.11;
 #define RIP(q) (texture2D(uNoise,(q)*.057).r*.62+texture2D(uNoise,(q).yx*.171+.3).r*.28+texture2D(uNoise,(q)*.47).r*.10)
 float r0=RIP(p),rx=RIP(p+vec2(e,0.)),rz=RIP(p+vec2(0.,e));
 vec3 wn=normalize(vec3((r0-rx)*WAVE,e,(r0-rz)*WAVE));wn=normalize(mix(wn,vec3(0,1,0),smoothstep(60.,700.,dW)*.75));
 vec3 vd=normalize(uEye-vWPos);if(isOrthographic)vd=vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2]);
 float F=.02+.98*pow(1.-clamp(dot(wn,vd),0.,1.),5.);
 vec3 rd=reflect(-vd,wn);rd.y=abs(rd.y);
 vec3 rc=mix(hazeAt(rd),vec3(.08,.22,.52),1.-exp(-rd.y*3.));
 if(abs(uReflY-vWPos.y)<.25){vec4 q=uReflM*vec4(vWPos,1.);vec2 s=q.xy/q.w+wn.xz*vec2(.16,.22);rc=texture2D(uRefl,clamp(s,.002,.998)).rgb;}
 vec3 hv=normalize(uSun+vd);float sp=pow(max(dot(hv,wn),0.),900.)*60.*sunVis;
 float depthTone=.75+.5*texture2D(uNoise,p*.011).r;
 gl_FragColor.rgb=mix(outgoingLight*depthTone,rc,clamp(F,0.,1.))+uSunCol*sp*F;
}
`
const lightsBegin=(()=>{const s=T.ShaderChunk.lights_fragment_begin,i=s.indexOf('#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )'),j=s.indexOf('#if ( NUM_RECT_AREA_LIGHTS > 0 )');return s.slice(0,i)+lightF+s.slice(j)})()
export function patch(m,defs={},{vertex,fragment,uniforms}={}){
 const key=JSON.stringify(defs)+(uniforms?Object.keys(uniforms).join():'')
 m.onBeforeCompile=s=>{
  Object.assign(s.uniforms,U,uniforms||{})
  const d=Object.entries(defs).map(([k,v])=>'#define '+k+' '+v+'\n').join('')+'#define FOLIAGE_ON '+('FOLIAGE'in defs?'1.':'0.')+'\n'
  s.vertexShader=d+'varying vec3 vWPos;\n'+s.vertexShader.replace('#include <fog_vertex>',`{vec4 q=vec4(transformed,1.);
#ifdef USE_INSTANCING
 q=instanceMatrix*q;
#endif
 vWPos=(modelMatrix*q).xyz;}`)
  s.fragmentShader=d+s.fragmentShader.replace('void main() {',headF+'void main() {')
   .replace('#include <map_fragment>','FOLIAGE'in defs?'#include <map_fragment>':detailF)
   .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n'+('FOLIAGE'in defs?'':'roughnessFactor=clamp(roughnessFactor+roughAdd,.04,1.);'))
   .replace('#include <normal_fragment_maps>',bumpF)
   .replace('#include <lights_physical_fragment>','#include <lights_physical_fragment>\nif(glassy>.5){material.specularColor=vec3(.15);}')
   .replace('#include <lights_fragment_begin>',lightsBegin)
   .replace('#include <lights_fragment_maps>',giF)
   .replace('#include <opaque_fragment>','#include <opaque_fragment>\n'+('WATER'in defs?waterF:''))
   .replace('#include <fog_fragment>',fogF)
  if(vertex)s.vertexShader=vertex(s.vertexShader);if(fragment)s.fragmentShader=fragment(s.fragmentShader)
 }
 m.customProgramCacheKey=()=>'uph '+key;return m
}

// ---------------------------------------------------------------- full-screen passes
const tri=new T.BufferGeometry();tri.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3))
const quadCam=new T.Camera()
class Pass{
 constructor(frag,uniforms,o={}){this.m=new T.ShaderMaterial({uniforms,depthTest:false,depthWrite:false,toneMapped:false,...o,vertexShader:'varying vec2 vUv;void main(){vUv=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:'varying vec2 vUv;\n'+frag});this.s=new T.Scene();const q=new T.Mesh(tri,this.m);q.frustumCulled=false;this.s.add(q);this.s.matrixWorldAutoUpdate=false}
 draw(r,target,layer=0){r.setRenderTarget(target,layer);r.render(this.s,quadCam)}
}
const viewGLSL=`
uniform highp sampler2D tDepth;uniform mat4 uProjInv,uProj;uniform vec2 uRes;uniform float uSeed;
float ign(vec2 p){p+=5.588238*mod(uSeed,64.);return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
vec3 vpos(vec2 uv){vec4 q=uProjInv*vec4(vec3(uv,texture2D(tDepth,uv).r)*2.-1.,1.);return q.xyz/q.w;}
`
const rt=(w,h,o={})=>new T.WebGLRenderTarget(w,h,{type:T.HalfFloatType,depthBuffer:false,...o})

export function createRenderer({renderer,scene,sun,sunNear}){
 const gl=renderer.getContext();let ok=!!gl.getExtension('EXT_color_buffer_float')
 U.uNoise.value=noiseTexture();U.uGround.value=black
 const q={level:'high',scale:1,frames:40,samples:4,ao:true,shafts:true,reflect:.75}
 const LEVELS={high:{dpr:2,frames:40,samples:4,ao:true,shafts:true,reflect:.75,taps:1,near:4096},balanced:{dpr:1.5,frames:24,samples:4,ao:true,shafts:true,reflect:.5,taps:0,near:2048},fast:{dpr:1,frames:12,samples:2,ao:false,shafts:false,reflect:.35,taps:0,near:2048}}
 // ---- sky
 const skyU={uSun:U.uSun,uSunCol:U.uSunCol,uHaze:U.uHaze,uZen:U.uZen}
 const skyMat=new T.ShaderMaterial({side:T.BackSide,depthWrite:false,toneMapped:true,uniforms:skyU,vertexShader:'varying vec3 n;void main(){n=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:'layout(location=1) out highp vec4 gInd;varying vec3 n;'+skyGLSL+'void main(){gl_FragColor=vec4(skyCol(normalize(n),1.),1.);gInd=vec4(0.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}'})
 const sky=new T.Mesh(new T.SphereGeometry(2000,48,24),skyMat);sky.frustumCulled=false
 const envScene=new T.Scene(),envU={...skyU,uFloor:{value:new T.Color()}}
 envScene.add(new T.Mesh(new T.SphereGeometry(50,48,24),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,toneMapped:false,uniforms:envU,vertexShader:skyMat.vertexShader,
  fragmentShader:'varying vec3 n;uniform vec3 uFloor;'+skyGLSL+'void main(){vec3 d=normalize(n);vec3 c=skyCol(d,0.);gl_FragColor=vec4(mix(c,uFloor,smoothstep(.012,-.02,d.y)),1.);}'})))
 let pm=new T.PMREMGenerator(renderer);const cube=new T.WebGLCubeRenderTarget(64,{type:T.HalfFloatType}),cubeCam=new T.CubeCamera(.1,100,cube);let env=null
 const plainSky=()=>{const s=U.uSH.value;s[0].set(.62,.80,1.05);s[1].set(.22,.30,.42);api.reset()}
 async function relight(){
  const f=envU.uFloor.value
  f.setRGB(0,0,0);cubeCam.update(renderer,envScene);let probe;try{probe=await LightProbeGenerator.fromCubeRenderTarget(renderer,cube)}catch{plainSky();return}   // graphics reset while reading back
  if(!ok)return
  probe.sh.coefficients.forEach((c,i)=>U.uSH.value[i].copy(c))
  const el=U.uSun.value.y;f.setRGB(.16,.17,.10).multiplyScalar(.35+el*1.1);U.uGroundAvg.value.setRGB(.20,.20,.125).multiplyScalar(.3+el*.9)
  const old=env;env=pm.fromScene(envScene,0,.1,100);scene.environment=env.texture;scene.environmentIntensity=1;old?.dispose()
  groundDone=false;api.reset();api.onchange?.()
 }
 // ---- shadow cascades: 0 covers the district, 1 follows the view
 const setCascade=(light,i,cx,cz,half,texels)=>{
  const s=light.shadow,c=s.camera,d=U.uSun.value,range=i?620+half:2600,t=2*half/texels
  const right=new V3().crossVectors(new V3(0,1,0),d).normalize(),up=new V3().crossVectors(d,right)
  const p=new V3(cx,0,cz),a=Math.round(p.dot(right)/t)*t,b=Math.round(p.dot(up)/t)*t;p.copy(right).multiplyScalar(a).addScaledVector(up,b).addScaledVector(d,new V3(cx,0,cz).dot(d))
  light.target.position.copy(p);light.position.copy(p).addScaledVector(d,range*.55);light.target.updateMatrixWorld();light.updateMatrixWorld()
  Object.assign(c,{left:-half,right:half,top:half,bottom:-half,near:1,far:range});c.updateProjectionMatrix()
  if(s.mapSize.x!==texels){s.mapSize.setScalar(texels);s.map?.dispose();s.map=null}
  s.bias=0;s.normalBias=i?Math.max(.03,t*.7):.35;U.uCasc.value[i].set(2*half,range-1,1/texels,1);s.needsUpdate=true
 }
 let nearAt=null
 function fitNear(camera,focus){
  let half,x,z
  if(camera.isOrthographicCamera){half=Math.min(420,Math.hypot(camera.right,camera.top)/camera.zoom*1.05);x=focus.x;z=focus.z}
  else{const d=camera.getWorldDirection(new V3()),y=Math.max(2,camera.position.y),reach=d.y<-.05?Math.min(y/-d.y,900):y*2+45;half=Math.min(330,Math.max(72,y*1.05+25,reach*.62));const k=Math.min(half*.72,reach*Math.hypot(d.x,d.z)),n=Math.hypot(d.x,d.z)||1;x=camera.position.x+d.x/n*k;z=camera.position.z+d.z/n*k}
  half=72*Math.pow(1.3,Math.ceil(Math.log(half/72)/Math.log(1.3)-1e-6))
  if(nearAt&&nearAt[2]===half&&Math.hypot(nearAt[0]-x,nearAt[1]-z)<half*.11)return false
  nearAt=[x,z,half];setCascade(sunNear,1,x,z,half,LEVELS[q.level].near);return true
 }
 // ---- sky visibility volume: how much sky each 5 m cell sees, and from which side
 const VX=138,VY=17,VZ=122,vol=new T.WebGL3DRenderTarget(VX,VY,VZ,{type:T.HalfFloatType,depthBuffer:false,magFilter:T.LinearFilter,minFilter:T.LinearFilter})
 vol.texture.wrapS=vol.texture.wrapT=vol.texture.wrapR=T.ClampToEdgeWrapping
 const probe=new T.DirectionalLight(0xffffff,1),bake=new T.Scene(),tiny=rt(1,1),nowhere=new T.PerspectiveCamera(1,1,.1,.2);nowhere.position.set(0,9e4,0);nowhere.lookAt(0,1e5,1);nowhere.updateMatrixWorld()
 probe.castShadow=true;probe.shadow.autoUpdate=false;probe.shadow.mapSize.setScalar(1024);Object.assign(probe.shadow.camera,{left:-470,right:470,top:470,bottom:-470,near:1,far:1500});probe.shadow.camera.updateProjectionMatrix();bake.matrixWorldAutoUpdate=false
 const volPass=new Pass(`#include <packing>
uniform sampler2D tMap;uniform mat4 uM;uniform vec3 uDir,uMin,uSize;uniform float uLayer;
void main(){vec3 p=uMin+uSize*vec3(vUv,uLayer);vec4 c=uM*vec4(p,1.);float s=0.;for(int i=0;i<4;i++){vec2 o=vec2(i&1,i>>1)*2.-1.;s+=step(c.z-.0012,unpackRGBAToDepth(textureLod(tMap,c.xy+o*.0013,0.)));}s*=.25;
gl_FragColor=vec4(s,s*uDir);}`,{tMap:{value:null},uM:{value:null},uDir:{value:new V3()},uMin:U.uVolMin,uSize:U.uVolSize,uLayer:{value:0}},{blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneFactor,transparent:true})
 const NDIR=64,plain=new T.MeshBasicMaterial();let baked=0,solids=[]
 function bakeStep(){
  if(baked===0){for(let k=0;k<VZ;k++){renderer.setRenderTarget(vol,k);renderer.setClearColor(0,0);renderer.clear()}}
  const i=(baked*27)%NDIR,y=(i+.5)/NDIR,r=Math.sqrt(1-y*y),a=i*2.39996323,d=new V3(r*Math.cos(a),y,r*Math.sin(a))
  probe.target.position.set(0,10,-45);probe.position.copy(probe.target.position).addScaledVector(d,750);probe.updateMatrixWorld();probe.target.updateMatrixWorld()
  bake.children=[probe,...solids];const s0=sun.shadow.needsUpdate,keep=solids.map(o=>o.material);solids.forEach(o=>{if(o.isMesh)o.material=plain});probe.shadow.needsUpdate=true;renderer.shadowMap.needsUpdate=true
  renderer.setRenderTarget(tiny);renderer.render(bake,nowhere);solids.forEach((o,i)=>{if(o.isMesh)o.material=keep[i]});sun.shadow.needsUpdate=s0
  const u=volPass.m.uniforms;u.tMap.value=probe.shadow.map.texture;u.uM.value=probe.shadow.matrix;u.uDir.value.copy(d)
  const auto=renderer.autoClear;renderer.autoClear=false
  for(let k=0;k<VZ;k++){u.uLayer.value=(k+.5)/VZ;volPass.draw(renderer,vol,k)}
  renderer.autoClear=auto;baked++
 }
 // ---- light leaving the ground, seen from above with everything over 5.5 m cut away
 const ground=new T.WebGLRenderTarget(1024,1024,{type:T.HalfFloatType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter,magFilter:T.LinearFilter}),topCam=new T.OrthographicCamera(-700,700,700,-700,.1,30);let groundDone=false
 topCam.position.set(-150,5.5,-60);topCam.up.set(0,0,-1);topCam.lookAt(-150,0,-60);topCam.updateMatrixWorld()
 const gflip=new Pass('uniform sampler2D t;void main(){gl_FragColor=vec4(min(texture2D(t,vec2(vUv.x,1.-vUv.y)).rgb,vec3(3.)),1.);}',{t:{value:null}})
 const groundRaw=rt(1024,1024,{depthBuffer:true})
 function bakeGround(){
  const keep=U.uGround.value;U.uGround.value=black;const v=sky.visible;sky.visible=false
  renderer.setRenderTarget(groundRaw);renderer.setClearColor(0x4a4c33,1);renderer.clear();renderer.render(scene,topCam);sky.visible=v
  gflip.m.uniforms.t.value=groundRaw.texture;gflip.draw(renderer,ground);U.uGround.value=ground.texture;U.uGroundBox.value.set(-850,-760,1400,1);groundDone=true
 }
 // ---- planar reflection
 let reflRT=null;const mirror=new T.PerspectiveCamera(),waters=[]
 function reflect(camera){
  U.uReflY.value=-99;if(!q.reflect||camera.isOrthographicCamera||!waters.length)return
  const f=new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
  const w=waters.filter(w=>w.mesh.visible&&camera.position.y>w.y&&f.intersectsBox(w.box)).sort((a,b)=>a.box.distanceToPoint(camera.position)-b.box.distanceToPoint(camera.position))[0];if(!w)return
  const y=w.y,p=camera.position,d=camera.getWorldDirection(new V3()),up=new V3(0,1,0).applyQuaternion(camera.quaternion)
  mirror.position.set(p.x,2*y-p.y,p.z);mirror.up.set(up.x,-up.y,up.z).negate();mirror.up.set(-up.x,up.y,-up.z);mirror.lookAt(p.x+d.x,2*y-(p.y+d.y),p.z+d.z);mirror.near=camera.near;mirror.far=camera.far;mirror.updateMatrixWorld();mirror.projectionMatrix.copy(camera.projectionMatrix)
  U.uReflM.value.set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1).multiply(mirror.projectionMatrix).multiply(mirror.matrixWorldInverse)
  // clip everything below the surface (Lengyel's oblique near plane)
  const pl=new T.Plane(new V3(0,1,0),-(y-.02)).applyMatrix4(mirror.matrixWorldInverse),c=new V4(pl.normal.x,pl.normal.y,pl.normal.z,pl.constant),e=mirror.projectionMatrix.elements
  const h=new V4((Math.sign(c.x)+e[8])/e[0],(Math.sign(c.y)+e[9])/e[5],-1,(1+e[10])/e[14]);c.multiplyScalar(2/c.dot(h));e[2]=c.x;e[6]=c.y;e[10]=c.z+1;e[14]=c.w;mirror.projectionMatrixInverse.copy(mirror.projectionMatrix).invert()
  const W=Math.round(size.x*q.reflect),H=Math.round(size.y*q.reflect);if(!reflRT||reflRT.width!==W||reflRT.height!==H){reflRT?.dispose();reflRT=rt(W,H,{count:2,depthBuffer:true,samples:2})}
  const vis=waters.map(w=>w.mesh.visible);waters.forEach(w=>w.mesh.visible=false);sky.position.copy(mirror.position)
  renderer.setRenderTarget(reflRT);renderer.clear();renderer.render(scene,mirror);waters.forEach((w,i)=>w.mesh.visible=vis[i]);sky.position.copy(camera.position)
  U.uRefl.value=reflRT.textures[0];U.uReflY.value=y
 }
 // ---- screen-space passes
 const common={tDepth:{value:null},uProjInv:{value:new T.Matrix4()},uProj:{value:new T.Matrix4()},uRes:{value:new T.Vector2()},uSeed:{value:0}}
 const aoPass=new Pass(viewGLSL+`uniform sampler2D tColor;uniform float uOrtho,uPx;
void main(){
 float z=texture2D(tDepth,vUv).r;if(z>=1.){gl_FragColor=vec4(0,0,0,1);return;}
 vec3 P=vpos(vUv);vec2 t=1./uRes;
 vec3 a=vpos(vUv+vec2(t.x,0))-P,b=P-vpos(vUv-vec2(t.x,0)),c=vpos(vUv+vec2(0,t.y))-P,d=P-vpos(vUv-vec2(0,t.y));
 vec3 N=normalize(cross(abs(a.z)<abs(b.z)?a:b,abs(c.z)<abs(d.z)?c:d)),V=uOrtho>.5?vec3(0,0,1):normalize(-P);
 float dist=uOrtho>.5?1.:-P.z,R=clamp(dist*.06,1.1,5.),px=min(R*uPx/dist,uRes.y*.16);
 if(px<2.){gl_FragColor=vec4(0,0,0,1);return;}
 float n1=ign(gl_FragCoord.xy),n2=ign(gl_FragCoord.yx+31.7),ao=0.;vec3 gi=vec3(0.);
 for(int s=0;s<2;s++){
  float ph=(float(s)+n1)*1.5707963;vec2 w=vec2(cos(ph),sin(ph));vec3 D=vec3(w,0.),O=D-dot(D,V)*V,A=normalize(cross(D,V)),pn=N-A*dot(N,A);
  float pl=length(pn),cn=clamp(dot(pn,V)/max(pl,1e-4),0.,1.),n=sign(dot(O,pn))*acos(cn);
  for(int k=0;k<2;k++){
   float sg=k==0?-1.:1.,hc=cos(n+sg*1.5707963),lo=hc;
   for(int j=0;j<5;j++){
    float f=(float(j)+n2)/5.;f*=f;vec2 u=vUv+sg*w*max(f*px,1.4)*t;if(u.x<0.||u.y<0.||u.x>1.||u.y>1.)break;
    vec3 q=vpos(u)-P;float l=length(q),h=mix(lo,dot(q/l,V),clamp(1.6-1.6*l/R,0.,1.));
    if(h>hc){vec3 qn=q/l;gi+=min(texture2D(tColor,u).rgb,vec3(4.))*(h-hc)*max(dot(N,qn),0.)*pl;hc=h;}
   }
   float h=n+clamp(sg*acos(clamp(hc,-1.,1.))-n,-1.5707963,1.5707963);
   ao+=pl*.25*(cn+2.*h*sin(n)-cos(2.*h-n));
  }
 }
 gl_FragColor=vec4(gi*.5,clamp(ao*.5,0.,1.));
}`,{...common,tColor:{value:null},uOrtho:{value:0},uPx:{value:1}})
 const shaftPass=new Pass(`#include <packing>
`+viewGLSL+`uniform sampler2D tNear,tFar;uniform mat4 uNearM,uFarM,uCamW;uniform vec3 uSun,uSunCol,uEye;uniform vec4 uCasc[2];
float lit(vec3 p){vec3 c=(uNearM*vec4(p,1.)).xyz;if(all(lessThan(abs(c.xy-.5),vec2(.49)))&&c.z<1.)return step(c.z-.0002,unpackRGBAToDepth(textureLod(tNear,c.xy,0.)));c=(uFarM*vec4(p,1.)).xyz;if(any(greaterThan(abs(c.xy-.5),vec2(.49))))return 1.;return step(c.z-.0003,unpackRGBAToDepth(textureLod(tFar,c.xy,0.)));}
void main(){
 vec3 P=(uCamW*vec4(vpos(vUv),1.)).xyz,d=P-uEye;float L=length(d);d/=L;L=min(L,240.);
 float c=dot(d,uSun),g=.72,ph=(1.-g*g)/pow(1.+g*g-2.*g*c,1.5)*.0796+.018,s=0.,o=0.,n=ign(gl_FragCoord.xy);const int N=14;
 for(int i=0;i<N;i++){float t=(float(i)+n)/float(N);float w=2.*t/float(N)*L;vec3 p=uEye+d*L*t*t;float rho=.0022*exp(-max(p.y,0.)/38.)*w;s+=lit(p)*rho*exp(-o);o+=rho;}
 gl_FragColor=vec4(uSunCol*s*ph,exp(-o*.35));
}`,{...common,tNear:{value:null},tFar:{value:null},uNearM:{value:null},uFarM:{value:null},uCamW:{value:null},uSun:U.uSun,uSunCol:U.uSunCol,uEye:U.uEye,uCasc:U.uCasc})
 const mixPass=new Pass(viewGLSL+`uniform sampler2D tColor,tInd,tAO,tShaft;uniform float uW,uAO,uSh,uBlur;uniform vec3 uSkyL;
void main(){
 vec3 c=texture2D(tColor,vUv).rgb,ind=max(texture2D(tInd,vUv).rgb,0.);vec2 t=1./uRes;
 float z0=vpos(vUv).z;vec4 a=vec4(0.),s=vec4(0.);float w=0.,ws=0.;
 for(int j=-2;j<=2;j++)for(int i=-2;i<=2;i++){
  vec2 o=vec2(i,j);if(uBlur<.5&&(i!=0||j!=0))continue;
  vec2 u=vUv+o*t;float k=exp(-abs(vpos(u).z-z0)/(.02*abs(z0)+.05)*3.)+1e-4;a+=texture2D(tAO,u)*k;w+=k;
  vec2 v=vUv+o*t*2.;s+=texture2D(tShaft,v);ws+=1.;
 }
 a/=w;s/=ws;
 if(uAO>.5)c+=ind*(a.a*mix(1.,a.a,.35)-1.)+ind*min(a.rgb/uSkyL,vec3(1.6))*.55;
 if(uSh>.5)c=c*s.a+s.rgb;
 gl_FragColor=vec4(clamp(c,0.,14.),uW);
}`,{...common,tColor:{value:null},tInd:{value:null},tAO:{value:null},tShaft:{value:null},uW:{value:1},uAO:{value:1},uSh:{value:1},uBlur:{value:1},uSkyL:{value:new V3(.3,.36,.45)}},{transparent:true,blending:T.CustomBlending,blendSrc:T.SrcAlphaFactor,blendDst:T.OneMinusSrcAlphaFactor})
 const outPass=new Pass(`uniform sampler2D t;uniform vec2 uRes;uniform float uExp;
vec3 aces(vec3 v){v=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777)*v;v=(v*(v+.0245786)-.000090537)/(v*(.983729*v+.4329510)+.238081);return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*v,0.,1.);}
void main(){
 vec2 p=1./uRes;vec3 c=texture2D(t,vUv).rgb,b=(texture2D(t,vUv+vec2(p.x,0)).rgb+texture2D(t,vUv-vec2(p.x,0)).rgb+texture2D(t,vUv+vec2(0,p.y)).rgb+texture2D(t,vUv-vec2(0,p.y)).rgb)*.25;
 c=max(c+(c-b)*.22,0.)*uExp;c=aces(c);
 c=mix(vec3(dot(c,vec3(.2126,.7152,.0722))),c,1.17);c=mix(c,c*c*(3.-2.*c),.28);
 vec2 q=vUv-.5;c*=1.-.32*dot(q,q);
 c=mix(12.92*c,1.055*pow(max(c,1e-5),vec3(1./2.4))-.055,step(.0031308,c));
 c+=(fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5)/255.;
 gl_FragColor=vec4(c,1.);
}`,{t:{value:null},uRes:{value:new T.Vector2()},uExp:{value:1.42}})
 // ---- targets, one set for the resting picture and a smaller one for motion on slower machines
 const size=new T.Vector2(1,1),sets={}
 function targets(name,w,h){
  let s=sets[name];if(s&&s.w===w&&s.h===h&&s.n===q.samples)return s
  if(s)for(const t of [s.main,s.ao,s.shaft,s.sum])t.dispose()
  const main=rt(w,h,{count:2,depthBuffer:true,samples:q.samples});main.depthTexture=new T.DepthTexture(w,h,T.UnsignedIntType)
  return sets[name]={w,h,n:q.samples,main,ao:rt(w,h),shaft:rt(Math.ceil(w/2),Math.ceil(h/2)),sum:rt(w,h)}
 }
 let isFlat=false,n=0,motion=1,slow=0,fastRun=0,last=0,autoLevel=true
 const api={patience:8000,U,q,sky,get ok(){return ok},size,waters,levels:LEVELS,
  setSolids:l=>{solids=l},addWater(mesh,y){waters.push({mesh,y,box:new T.Box3().setFromObject(mesh)})},
  sun(az,el){
   const a=az*deg,b=el*deg;U.uSun.value.set(Math.sin(a)*Math.cos(b),Math.sin(b),-Math.cos(a)*Math.cos(b)).normalize()
   const k=Math.exp(-.16/Math.max(.12,Math.sin(b)));sun.color.setRGB(1,.80+.17*k,.60+.32*k);sun.intensity=5.4*k+.35;sunNear.color.copy(sun.color);sunNear.intensity=0
   U.uSunCol.value.copy(sun.color).multiplyScalar(sun.intensity);U.uHaze.value.setRGB(.50+.05*(1-k),.655,.86-.12*(1-k)).multiplyScalar(.55+.5*k);U.uZen.value.setRGB(.055,.17,.47).multiplyScalar(.5+.6*k)
   setCascade(sun,0,-150,-60,1050,Math.min(4096,renderer.capabilities.maxTextureSize));nearAt=null
   if(ok)return relight()
   plainSky()
  },
  level(name,auto=false){autoLevel=auto;q.level=name;Object.assign(q,LEVELS[name]);U.uTaps.value=q.taps;nearAt=null;motion=1;api.resize(size.cssW,size.cssH);api.onchange?.()},
  resize(w,h,ratio=Math.min(devicePixelRatio,q.dpr)){size.cssW=w;size.cssH=h;renderer.setPixelRatio(1);size.set(Math.round(w*ratio),Math.round(h*ratio));renderer.setSize(size.x,size.y,false);n=0},
  reset(){n=0},trim(){for(const k in sets){for(const t of ['main','ao','shaft','sum'])sets[k][t].dispose();delete sets[k]}},pending:()=>ok&&(n<q.frames||baked<NDIR||!groundDone),progress:()=>n,
  prebake(k){while(ok&&baked<Math.min(k,NDIR))bakeStep();U.uVis.value=vol.texture;api.flat(isFlat)},
  flat(on){isFlat=on;U.uVisN.value=on||!baked?0:1/baked},
  shadowsDirty(){sun.shadow.needsUpdate=true;sunNear.shadow.needsUpdate=true},
  // One picture. `moving` keeps it cheap; at rest each call adds a jittered sample to the average.
  frame(camera,focus,moving,out=null){
   renderer.info.autoReset=false
   if(!moving&&baked<NDIR){bakeStep();U.uVis.value=vol.texture;api.flat(isFlat);if(baked===NDIR||baked%16===0)n=0}
   if(n===0){camera.updateMatrixWorld();fitNear(camera,focus)}
   U.uEye.value.copy(camera.isOrthographicCamera?camera.getWorldDirection(new V3()).multiplyScalar(-4000).add(focus):camera.position)
   if(sun.shadow.needsUpdate||sunNear.shadow.needsUpdate)renderer.shadowMap.needsUpdate=true
   if(ok&&!groundDone)bakeGround()
   const k=moving?motion:1,s=targets(k<1?'move':'still',Math.round(size.x*k),Math.round(size.y*k)),rest=!moving
   if(!ok){sky.position.copy(camera.position);renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=.95;renderer.setRenderTarget(out);renderer.render(scene,camera);n=0;return}
   U.uFrame.value=n;if(n===0)reflect(camera)
   // sub-pixel jitter (Halton) while resting
   if(rest&&n){let h=(i,b)=>{let f=1,r=0;while(i){f/=b;r+=f*(i%b);i=i/b|0}return r};camera.setViewOffset(s.w,s.h,h(n,2)-.5,h(n,3)-.5,s.w,s.h)}
   sky.position.copy(camera.position);renderer.setRenderTarget(s.main);renderer.setClearColor(0xffffff,1);renderer.clear();renderer.render(scene,camera)
   if(camera.view)camera.clearViewOffset()
   const pr=camera.projectionMatrix;common.tDepth.value=s.main.depthTexture;common.uProj.value.copy(pr);common.uProjInv.value.copy(pr).invert();common.uRes.value.set(s.w,s.h);common.uSeed.value=n
   const [col,ind]=s.main.textures,au=aoPass.m.uniforms,persp=!camera.isOrthographicCamera
   if(q.ao){au.tColor.value=col;au.uOrtho.value=persp?0:1;au.uPx.value=pr.elements[5]*s.h/2;aoPass.draw(renderer,s.ao)}
   if(q.shafts&&persp&&U.uShadowOn.value){const u=shaftPass.m.uniforms;u.tNear.value=sunNear.shadow.map?.texture;u.tFar.value=sun.shadow.map?.texture;u.uNearM.value=sunNear.shadow.matrix;u.uFarM.value=sun.shadow.matrix;u.uCamW.value=camera.matrixWorld;shaftPass.draw(renderer,s.shaft)}
   const m=mixPass.m.uniforms;m.tColor.value=col;m.tInd.value=ind;m.tAO.value=s.ao.texture;m.tShaft.value=s.shaft.texture;m.uAO.value=q.ao?1:0;m.uSh.value=q.shafts&&persp&&U.uShadowOn.value?1:0;m.uBlur.value=n<6?1:0;m.uW.value=1/(n+1)
   const auto=renderer.autoClear;renderer.autoClear=false;mixPass.draw(renderer,s.sum);renderer.autoClear=auto
   outPass.m.uniforms.t.value=s.sum.texture;outPass.m.uniforms.uRes.value.set(s.w,s.h);outPass.draw(renderer,out);renderer.setRenderTarget(null)
   n=moving?0:n+1
  },
  // Prepare the shaders before the first picture, in parallel where the driver can, instead of all at once in it.
  async warm(camera){
   if(!ok)return
   const s=targets('still',size.x,size.y);let t;renderer.setRenderTarget(s.main);const jobs=renderer.compileAsync(scene,camera);renderer.setRenderTarget(null)
   await Promise.race([jobs,new Promise(r=>{t=setTimeout(r,45000)})]).catch(()=>{});clearTimeout(t)
  },
  // Everything drawn once and kept on the graphics card has to be drawn again after a reset.
  revive(){
   for(const k in sets)delete sets[k];reflRT=null;baked=0;groundDone=false;nearAt=null;n=0;U.uGround.value=black;U.uGroundBox.value.w=0;U.uVisN.value=0
   pm=new T.PMREMGenerator(renderer);env=null;scene.environment=null;api.shadowsDirty()
  },
  // Last resort: one plain pass straight to the canvas, without any of the steps above.
  simplify(){ok=false;api.trim();U.uReflY.value=-99;U.uVisN.value=0;U.uGround.value=black;U.uGroundBox.value.w=0;scene.environment=null;api.level('fast')},
  // True when the canvas holds one single colour. Only valid straight after frame().
  blank(){
   const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight,b=new Uint8Array(4);let first=null,same=true;renderer.setRenderTarget(null)
   const pack=gl.getParameter(gl.PIXEL_PACK_BUFFER_BINDING);gl.bindBuffer(gl.PIXEL_PACK_BUFFER,null)   // a sky read-back may still be under way
   for(let j=1;j<7;j++)for(let i=1;i<7;i++){gl.readPixels(w*i/7|0,h*j/7|0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,b);const v=b[0]<<16|b[1]<<8|b[2];if(first===null)first=v;else if(v!==first)same=false}
   gl.bindBuffer(gl.PIXEL_PACK_BUFFER,pack);return same
  },
  // Slower graphics hardware: first lower the resolution during motion, then step the quality down.
  pace(dt){
   if(!autoLevel||dt>.4)return;if(dt>.030){slow++;fastRun=0}else{fastRun++;if(fastRun>30)slow=0}
   if(slow>14){slow=0;if(motion>.55)motion=Math.round((motion-.2)*10)/10;else if(q.level!=='fast'){const a=q.level==='high'?'balanced':'fast';api.level(a,true);motion=.8}}
  },
  auto:()=>autoLevel
 }
 return api
}
