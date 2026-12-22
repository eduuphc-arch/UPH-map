"""Check the exported triangle elevations in the viewer frame, in local metres."""
from pathlib import Path
import struct,json,numpy as np,shapely as S
f=Path("Karawaci.glb").read_bytes()
def integer(o):return struct.unpack_from('<I',f,o)[0]
n=integer(12);m=json.loads(f[20:20+n]);offset=28+n
def fetch(i):
 a=m['accessors'][i];v=m['bufferViews'][a['bufferView']]
 return np.frombuffer(f,dtype={5126:'<f4',5123:'<u2',5125:'<u4',5121:'u1'}[a['componentType']],count=a['count']*(3 if a['type']=='VEC3' else 1),offset=offset+v.get('byteOffset',0)+a.get('byteOffset',0))
site=next(x for x in m['nodes']if x.get('name')=='Site_works')
pieces=[];labels=[]
for idx in site['children']:
 o=m['nodes'][idx];k=o['name']
 if k.endswith('_edge'):continue
 for p in m['meshes'][o['mesh']]['primitives']:
  v=fetch(p['attributes']['POSITION']).reshape(-1,3)
  tri=v[fetch(p['indices'])].reshape(-1,3,3)
  assert np.isfinite(tri).all()
  pieces.append(tri)
  labels.extend([k]*len(tri))
tris=np.concatenate(pieces).astype('float64')
tree=S.STRtree(S.polygons(tris[:,:,[0,2]]))
def y(x,z):
 ids=tree.query(S.Point(x,z),predicate="intersects")
 def level(i):
  a,b,c=tris[i];u,v,w=np.cross(b-a,c-a)
  return (a[1]+(u*(a[0]-x)+w*(a[2]-z))/v,labels[i])
 return max(map(level,ids),default=(None,None))
references={'Garden walk':(-76,-91.2),'Gate 1 inbound':(-201,-93),'Garden landing':(-163,-86.9),'B east promenade':(-71,-25),'Bazaar yard':(-45,-17),'Gate 2 left lane':(-177.9,31.3),'D west entrance':(-3,-94),'D parking':(24,-24),'Pool apron':(42.75,-141),'F approach':(51.4,-147),'G driveway':(195,-113.6),'Track edge':(74,-64),'South lot':(-50,95)}
routes={'B approach':[(-175.71,-70),(-176,-20),(-175.48,34),(-175.4,45)],'Gate 1':[(-228,-93.8),(-210,-93.8),(-184,-93.8)],'D service road':[(42,-47.9),(46,-50.5),(49.2,-54.6),(52.2,-61),(54.9,-72),(56.25,-85),(56.9,-105),(57.4,-121.6),(57.7,-128.9),(56.6,-135.8),(53.4,-143.3),(48.4,-153),(44.2,-161.4),(42.44,-169.9),(41.9,-179.5),(41.58,-189.4),(43,-199)],'G approach':[(57.7,-131),(62.6,-135.1),(75,-138.7),(91,-142),(109,-146.7),(117,-147.2),(128,-145.7),(142,-141.5),(153,-136.7),(164,-130.1),(173.6,-122.2),(183,-116),(192,-112.9),(218,-113.96),(233,-116.8)],'South road':[(-175,47.5),(-152,47.7),(-97,48),(-82,47.65),(-67,48.8),(-30,51.2),(-17,51.1),(-13,50.6),(-10.5,49),(-8.84,46.1),(-8.45,40)],'B to garden':[(-63,34),(-62.5,10),(-62.7,-35),(-63.6,-55),(-63,-72),(-62.7,-84.2)]}
for side in (-1,1):
 x=-175.6+1.87*side
 routes['C to Paddock '+str(side)]=[(x-.5,-101),(x-.35,-140),(x,-160),(x,-199.63)]
 routes['Portal '+str(side)]=[(-182,-199.63+1.9*side),(-203.7,-199.28+1.9*side),(-210,-196.12+1.9*side)]
references.update({'Underpass':(-173.73,-187.7),'C front walk':(-169,-114),'Paddock portal':(-203.7,-201.18)})
result={'units':'m','datum':'estimated garden walk = 0.00, surface mesh only','sampled_surfaces':{},'profiles':{}}
for k,p in references.items():
 h,label=y(*p)
 result['sampled_surfaces'][k]=[p,round(h-.195,3),label]
for k,route in routes.items():
 l=S.LineString(route)
 pts=l.interpolate(np.arange(0,l.length,.25));h,labels1=zip(*(y(t.x,t.y)for t in pts))
 delta=np.abs(np.diff(h))
 result['profiles'][k]=[len(h),round(np.max(delta),4),list(dict.fromkeys(labels1))]
 print(k,len(h),'max rise/25cm',round(max(delta),4),'near',pts[np.argmax(delta)],set(labels1))
print(result['sampled_surfaces'])
Path('levels_audit.json').write_text(json.dumps(result,indent=2))

