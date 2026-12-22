"""UPH Karawaci | V4 plan. Run from source with numpy, Pillow, Shapely >=2.1.
All coordinates are metres in the original +19 degree site frame, x east, z south.
Only the projection and OSM parsing parts of grid.py are used."""
from grid import *
import shapely as S, json
from shapely import box as B,Point as P,LineString as L,Polygon as G
from shapely.ops import substring
def union(*polys):return S.union_all(polys,grid_size=.001)
def strip(a,w):return L(a).buffer(w/2,quad_segs=6)
def rect(x,z,w,h,r=.0):
 a=B(x-w/2+r,z-h/2+r,x+w/2-r,z+h/2-r)
 return a.buffer(r,quad_segs=6) if r else a
def rounded(a,r):return a.buffer(r,quad_segs=5).buffer(-r,quad_segs=5)
def clean(a):return S.set_precision(S.make_valid(a),.001)
def ring(a,w):return a-a.buffer(-w)
def spans(a):
 p=S.get_parts(a)
 for _ in range(3):
  if (S.get_type_id(p)<=3).all():break
  p=S.get_parts(p)
 return p[(S.get_type_id(p)==3)&(S.area(p)>.000005)]
def dashes(pts,step,w,length,off=0):
 l=L(pts);l=l.offset_curve(off) if off else l
 if l.geom_type!='LineString':return G()
 return union(*[substring(l,x,min(l.length,x+length)).buffer(w/2,cap_style=2)for x in np.arange(.8,l.length-.25,step)])
ways={int(i):(p,t) for i,p,t in features()}
campus=next(G(p) for p,t in ways.values() if t.get('amenity')=='university' and len(p)>10)
# Vehicle circulation. Reconstruct each crossing as a single joined footprint.
roads=[];mark=[];aprons=[];brick=[];bridge=G()
internal={564205975,564205976,569517819,569517821,569517822,569517831,569517832,569517931,661054042,819019951,819019952,973007797,973007798,973007799,973007800,979960819,1090558418,1353741336,1353741341,1433955858}
for i,(p,t) in ways.items():
 k=t.get('highway')
 if not k or k in ('footway','crossing','steps','path') or i in internal:continue
 if not L(p).intersects(B(-420,-370,420,362)):continue
 n=int(t.get('lanes','2').split(';')[0])
 w=float(t.get('width',max(4.4,n*3.12+.48) if k!='service' else (4.2 if n==1 else 5.45)))
 if i==773084816:w=7.3;n=2
 if i==192223151:
  bridge=strip(p,w+.7)
  continue
 roads.append(strip(p,w))
 if k not in ['service','living_street','residential'] and L(p).length>16:
  mark.extend(dashes(p,6,.105,2.65,j*w/n-w*.5)for j in range(1,n))
 if i==1433955857:mark.append(dashes([(-182,-199.63),(-203.7,-199.28),(-220.1,-190.9)],5,.105,2.1))
# The main through road and the two approaches match the recorded Gate 1 arch and the gate node by B.
# The Paddock passage carries the C drive to the frontage, with the gate to the west.
north=[(-178,-89.4),(-176.1,-101),(-175.95,-140),(-175.6,-160),(-175.6,-199.73)]
roads.extend([strip([(-215,-193.54),(-209,-196.51),(-203.7,-199.28),(-194,-199.45),(-175.6,-199.73),(-158,-200.4)],7.6),strip([(-186,-167.05),(-175.6,-167.05)],5.31)])
west=[(-175.6,-89.4),(-175.97,-74),(-175.98,-44),(-176,18),(-175.3,40),(-175.2,48),(-174.5,55),(-171,58),(-164,59)]
south=[(-175,47.5),(-152,47.7),(-97,48),(-82,47.65),(-67,48.8),(-30,51.2),(-17,51.1),(-13,50.6),(-10.5,49),(-8.84,46.1),(-8.45,40)]
roads.extend([strip(north,7.5),strip(west,9.26),strip([(-249,-93),(-240,-89.4),(-176,-89.4)],15.27),strip([(-177,-89),(-171,-89)],14.62),strip(south,6.95),strip([(-175,58),(-153,58.8),(-96,59),(-90,58),(-83,54),(-82,48)],7.8),strip([(-97,48),(-96,59)],6.1),strip([(-199,-199),(-175,-200.4),(-36,-200.5),(38,-200),(43,-199)],6.6)])
roads.extend(strip(ways[i][0],5.25)for i in [569517821,819019952,569517822])
roads.extend([rect(-152.1,18.8,29.4,33.2,2),rect(-91.37,25.7,20.3,31.5,2),rect(-201.3,-159.4,41.5,33.3,5)])
# Gate 2 forecourt: open tarmac from B's corner to the car-park wall, seen in 101028 at 5:20 and in the aerial photo.
corner=B(-171.6,38.6,-166.4,44.4)-P(-166.4,38.6).buffer(5.2,quad_segs=24)
bpark=rect(-128.6,39.9,45.2,8.8)
roads.extend([B(-203,44.2,-160,65.2),B(-172.6,43.95,-156.8,52.9),B(-161,55.2,-137,65.2),corner,bpark,rect(-145.3,37,11.8,9)])
mark.extend([dashes(north[1:-1]+[(-175.6,-195.1)],5,.108,2.35),dashes([(-152,47.7),*south[2:]],6,.10,2.6),dashes([(-136,61.9),(-98,61.9)],3,.12,3),dashes([(-175.8,-68),(-176,-42),(-176,24)],5.5,.09,2.45)])
# The B approach crosses the frontage at the portal and links to the inside loop.
for j in range(10):mark.append(rect(-179.5+.91*j,-73.9,.44,2.5))
tear=union(P(-180.9,54.3).buffer(4.4,quad_segs=24),P(-201.5,54).buffer(1.7)).convex_hull
mark.append(ring(tear,.16))
hatch=G([(-194,52.3),(-183.4,51.8),(-180.8,54),(-183.4,56.4),(-194,55.6)])
mark.append(ring(hatch,.13))
mark.append(union(*(L([(-194.5+j*1.35,57),(-192.2+j*1.35,51)]).buffer(.16) for j in range(11)))&hatch)
mark.extend([strip([(-175.2,46.6),(-174.2,47.8),(-173.8,49.3)],.3),strip([(-174,58),(-169.5,56.6)],.16)])
for j in range(9):mark.append(rect(-183.3,-95.85+j*1.61,3.27,.75))
for side in [-1,1]:
 for j in range(5):mark.append(rect(-205.6+5.5*j,-89.4+side*4.8,2.5,.117))
for i in [569517831,569517832,819019951,661054042,973007797,973007798,973007799,973007800,979960819]:
 brick.append(strip(ways[i][0],5.57))
gateapron=rect(-153.1,73.6,11.9,17)# D parking, two parking court surfaces and access via the pool, F and G.
loop=[(-9.15,1),(-9.55,-31),(-9.1,-40.6),(-8.35,-42.6),(-5,-44.7),(9,-45.4),(37,-47.2),(42,-47.9),(46,-50.5),(49.2,-54.6),(52.2,-61),(54.9,-72),(56.25,-85),(56.9,-105),(57.4,-121.6),(57.7,-128.9),(56.6,-135.8),(53.4,-143.3),(48.4,-153),(44.2,-161.4),(42.44,-169.9),(41.9,-179.5),(41.58,-189.4),(43,-199)]
groute=[(57.7,-131),(62.6,-135.1),(75,-138.7),(91,-142),(109,-146.7),(117,-147.2),(128,-145.7),(142,-141.5),(153,-136.7),(164,-130.1),(173.6,-122.2),(183,-116),(192,-112.9),(218,-113.96),(233,-116.8)]
brick.extend([strip(loop,6.23),strip(groute,5.87),rect(23.05,-22.14,58.8,44.75,3.2),rect(23.72,26.25,50.5,43.7,3.4),strip([(52,-31.5),(52,-44),(50,-48),(46,-49)],5.6),rect(51,-23,6.9,35,1.75)])
brick.extend([G([(40.6,-181),(43.8,-181),(75,-140),(66,-136),(55,-124),(43,-129),(40.9,-154)]),rect(51.4,-74.5,10,19,1.9)])
brick.append(G([(-15,-53),(43,-53),(43,-46),(-15,-46)]))
# Three south-facing painted bays and end stripes, verified against the D drone view.
blue=rect(40,-41.4,3.68,4.7)
# Road markings follow the approach tangent. Crosswalk at G follows the drone photograph.
for j in range(8):
 x=133.74-.25*j
 z=-146.8+.782*j
 mark.append(L([(x-.985,z-.289),(x+.985,z+.289)]).buffer(.211,cap_style=2))
for j in range(8):mark.append(rect(-63.05,46.41+j*.827,2.47,.396))
for j in range(6):mark.append(rect(54.3+j*.94,-118,.45,2.45))
brick=rounded(union(*brick),1.25)
median=union(rect(-131.8,53.95,57.8,2.5,1.2),rect(-128,53.2,54,3.6,1.7))
roads=rounded(union(*roads),1.7)&B(-442,-422,443,435)
roads=roads-median
# Diagonal tower setback. Keep the base of the F stair clear and follow the wall of the annex.
fp=G([(42.1,-185.7),(69.2,-186.6),(99.9,-144.8),(70.4,-145.6)])
brick=brick-fp
# Garden and plazas. Keep an unbroken fan bond through each curved junction.
walks=json.load(open('walks.json'))
walk=rounded(union(*(strip(pts,w)for j,(pts,w)in enumerate(walks)if j!=3),strip([(-125,-81),(-123,-76.2)],3.6),strip([(-160.4,-93.2),(-164.2,-94.1),(-166,-95.3),(-169,-95.4)],2.43),strip([(-160.4,-80.1),(-165,-79.25),(-169,-79.3)],2.38)),.58).simplify(.033)
foodwalk=strip(*walks[3])
garden=rect(-1.45,-93.58,26.02,37.95,4.65)
circle=P(-4.45,-68.4).buffer(13.17,quad_segs=36)
lawn=P(-4.45,-68.4).buffer(7.93,quad_segs=36)
# Lower event yard, raised pedestrian margins, and a red brick promenade beside B.
baz=union(rect(-42.8,-21.5,39.06,55.34,2.31),strip([(-43,-44),(-43,-48),(-31,-50),(-15,-49),(-10,-53)],9.2))
pits=union(*(rect(x,z,2.38,2.38,.14)for x in [-51.8,-42.16,-32.56]for z in [-33.64,-19.55,-5.55]))
bside=union(rect(-70,-22,11.8,52,1.25),rect(-146,-47,59,4.54),rect(-119,-76.5,31,4.23,.6),rect(-169,20.41,4.56,40.1,.57),rect(-137.7,38.5,62.97,3.95,.48),rect(-122,34.22,28.2,6.6),rect(-106,1.38,65,3.6),rect(-105,21,3.6,33.3),rect(-137.7,19,3.14,35),strip([(-79,-47),(-70,-47),(-51,-47)],3.65),strip([(-138.6,-76),(-145.1,-73.8),(-152.9,-68.2),(-159,-61),(-162.5,-54.3),(-163,-46.9)],3.48),strip([(-108,-74),(-95,-73.3),(-78,-73.8),(-63,-74)],2.16))
bside=union(bside-B(-151.3,33.4,-105,45),rect(-161.6,40.6,20.2,5.9),G([(-166.8,28.6),(-166.8,37.8),(-157.6,37.8)]))-(B(-174,38.5,-166.4,47)-P(-166.4,38.6).buffer(4.95,quad_segs=24))
bgrid=union(*(rect(-70,z,12,.34)for z in range(-46,4,5)),*(rect(x,-21,.32,52)for x in [-74.8,-71,-66]),*(rect(-169,2+j*3.15,4.57,.16)for j in range(13)),*(rect(-168.52+j*4.05,40,.16,8)for j in range(5)),ring(bside,.22))
# B east frontage, gym edge, G steps, pool deck plinth and the path around the field.
foot=union(strip(ways[1082413859][0],2.96),strip([(158.86,-122.37),(161.1,-127.5),(164,-132)],2.45),strip([(174.5,-119.3),(197,-117.6),(230,-118.6)],3.15),rect(200,-118.5,31.6,4.17),strip([(169.3,-112),(171.7,-100),(173.4,-7.4),(171.1,6)],2.72))
gatewalk=union(*[rect(-205.36,-89.4+i*9.85,79.78,4.59,.24)for i in (-1,1)],rect(-169.15,-129.57,5.05,66.6,1.4),rect(-169.44,-102.95,6.98,18.1,1.8),rect(-169.8,-65.3,3.5,27.5),rect(-162.8,-118.5,14.69,10.52,.7),rect(-161.7,-129.4,17.61,8.36,.78))
gatewalk=gatewalk-rect(-175.58,-110.9,8.17,102)
eastwalk=union(strip([(50.2,-62),(51.65,-82),(52,-101),(52.68,-119),(51.94,-127.2),(48.58,-134.6),(44.44,-142),(40.35,-152.8)],2.02),strip([(46.9,-61),(45.3,-55.8),(40.1,-52.76),(11,-52.61),(-6,-51.26)],2.54),rect(-13.88,-23,2.5,52),strip([(-14,-5),(-14,36),(-11,46)],2.5))
pool=union(rect(21.05,-139,43.75,33.1,.48),rect(37,-146,10.4,34.6))
plinth=union(rect(20,-117,43,14.55,.42),rect(45.3,-135,9.6,18.5),strip([(-23,-106),(-17,-109),(-11,-111)],3.23))
northwalk=union(strip([(-170.3,-118.4),(-169.1,-143),(-169.1,-171.8),(-167,-178),(-152,-179)],2.98),rect(-136,-178.16,100,3.6),rect(-23,-178.2,126,4.4),rect(-90.6,-178.2,7,5.3))
sidewalk=union(foot,eastwalk,northwalk,plinth)
# Trim both walks to the carriageway. Zebra paint shares the surface of the lane.
# C arcade and foyer. Keep the roadway, both mouths and turning path continuous.
apron=union(rect(-167.85,-142,7.84,52,1),rect(-157.12,-169.68,28.75,17.8,1),rect(-150,-115.03,37.04,15.5,.6))
gatewalk=union(gatewalk,apron,B(-191.4,65.2,-159,66.9),B(-147.2,65.3,-126,69.2))-roads-gateapron
sidewalk=sidewalk-strip(groute,5.87)-roads
walk=walk-strip(south,6.95)
# Delineate the actual carriageway edges. Omit curb runs across intersections and zebra crossings.
veh=union(roads,brick)
skip=union(rect(-183,-89,4,22),rect(-175,-74,15,3.4),rect(-175,46,13,4),rect(57,-118,14,3),rect(133,-144,5,11),rect(-63,49,3.3,12),rect(-175.5,40,15,5.5),rect(-176,-90,19,29),rect(42,-197,11,7))
skip=union(skip,rect(-175.6,-188.5,8.4,19.43),B(-172.8,36,-151,45),B(-152,33,-105,46),B(-173,60.8,-136,66.5))
curb=((veh.buffer(.192)-veh)&B(-253,-205,237,61))-skip
outer=((veh.buffer(1.82)-veh)&union(B(-251,-171,-232,-33),B(-208,41,-26,64),B(-195,-205,41,-194),B(-181,-154,-167,-97),B(45,-136,62,-64)))-skip
gully=((ring(veh,.235)&B(-248,-200,238,64))-skip)
# Order is descending priority. All finish layers meet at a common plan boundary.
layers=[];taken=G()
def add(name,material,a,y,depth=.21,mask=True):
 global taken
 a=clean(a)
 if mask:
  a=clean(a-taken)
  taken=clean(union(taken,a))
 if a.area>.0001:layers.append((name,material,a,y,depth))
# Kerbed tree islands along the mapped long parking aisles, leaving the cross drives clear.
isles=union(*(rect(x,z,2.45,length,1.19) for x in [-171.8,-155.9,-137.77,-120.6,-103.66,-84.04,-68.61,-52.25,-36.18] for z,length in [(83,15),(117,29),(168,38)] if (x,z)!=(-155.9,83)))
add('Parking_island_kerbs','kerb',ring(isles,.146),.208)
add('Parking_tree_beds','grass',isles,.177)
# Separate surfaces for dropoffs, the Paddock concourse and narrow strips up to facades.
add('Gate_1_medallion','fan',P(-175,-88.6).buffer(4.19,quad_segs=32),.151)
add('B_promenade_inlay','basalt',bgrid&bside,.223)
add('B_promenade','red',bside,.223)
add('Accessible_bay','blue',blue,.154)
add('Garden_plinth','granite',rect(-163.8,-86.9,5.2,13.3),.205)
add('Flag_lawn','grass',lawn,.185)
add('Flag_terrace','granite',circle,.201)
add('D_forecourt_border','basalt',ring(garden,.287),.198)
add('D_forecourt','fan',garden,.198)
add('Bazaar_tree_beds','soil',pits,.151)
add('Bazaar_yard','herring',baz,.166)
add('Car_park_apron','herring',gateapron-roads,.128)
add('Food_Junction_path','red',foodwalk,.192)
add('Garden_border','umber',ring(walk,.129),.197)
add('Garden_paths','fan',walk,.195)
add('West_walkways','pavers',gatewalk,.234)
add('Pool_apron','granite',pool,.601,.75)
add('D_and_G_footways','quartz',sidewalk,.232)
add('Drain_channel','channel',gully,.118)
add('Roadside_kerbs','kerb',curb,.247)
add('D_parking_and_sports_link','herring',brick,.137)
add('Asphalt_roads','tar',roads,.126)
add('Outer_pavement','pavers',outer,.213)
mark=union(*mark)&veh
add('Road_markings','paint',mark-brick,.134,.005,False)
add('Block_paving_markings','paint',mark&brick,.145,.005,False)
add('Elevated_link','bridge',bridge,.162,.61,False)
add('Link_line','bridgePaint',dashes(ways[192223151][0],6,.12,2.62),.176,.008,False)
# Soften bare ground under the tree canopy. The field and its track retain their own flat base.
treesafe=union(veh,walk,gatewalk,circle,garden,sidewalk,bside,foodwalk,pool)
cover=union(campus,rect(-94,-84,278,243,8),rect(11,-56,360,226,5),rect(139,-142,180,119,8))
add('D_dropoff_apron','red',rect(48.3,-75.6,9.62,29.24,1),.172)
add('Paddock_concourse','pavers',rect(-75,-188,226,17.25),.174)
add('Hope_colonnade','quartz',strip([(-154,-75.6),(-144.1,-75.8),(-134,-77),(-105,-77.4)],2.25),.19)
add('College_and_MYC','quartz',union(rect(-90.08,-144.8,8.33,76.6),rect(-78,-106.6,64.4,3.59),rect(-124,-105,9,6.44),rect(-144,-120.48,30.88,8.42)),.14)
add('G_and_stand','pavers',union(rect(182,-59.6,5.68,101.4),rect(189,-105.94,18,8.27),rect(216.7,-106.99,40,7.4)),.175)
add('South_parking','tar',G(ways[1425487809][0]),.096,.16)
add('Other_parking','tar',G(ways[1312857803][0]),.096,.16)
pit=G(ways[661054030][0]).buffer(8.7)
add('Sports_bank','grass',(pit.buffer(10)-pit),.054,.14)
# Extend greenery as terrain underneath the site furniture, but keep it below playing surfaces.
add('Campus_landscape','grass',cover,.052,.24)
add('Context_landscape','ground',B(-450,-425,450,440),-.052,.17)
# Build constrained triangles inside small grid cells to keep sloped and curved features aligned.
meshes=[];buf=open('site.bin','wb')
def pack(k,m,v,y,depth):
 p=np.asarray(v,dtype='<f4')
 if not p.size:return
 meshes.append([k,m,buf.tell(),p.size,y,depth]);buf.write(p.tobytes())
def mesh(name,material,a,y,depth):
 a=a
 step=2 if name not in ['Context_landscape','Asphalt_roads','Road_markings','South_parking','Other_parking','Campus_landscape','Sports_bank'] else (8 if name=='Context_landscape' else 4)
 geoms=spans(a)
 if not len(geoms):return
 xmin,ymin,xmax,ymax=a.bounds
 xx,zz=np.meshgrid(np.arange(int(xmin//step)*step,xmax,step),np.arange(int(ymin//step)*step,ymax,step))
 cells=S.box(xx.ravel(),zz.ravel(),xx.ravel()+step,zz.ravel()+step)
 ia,ib=S.STRtree(geoms).query(cells,predicate='intersects')
 pieces=spans(S.intersection(cells[ia],geoms[ib],grid_size=.001))
 tris=S.get_parts(S.constrained_delaunay_triangles(pieces))
 xy=S.get_coordinates(tris).reshape(-1,4,2)[:,:3,:]
 u=xy[:,1]-xy[:,0];v=xy[:,2]-xy[:,0];cross=u[:,0]*v[:,1]-u[:,1]*v[:,0]
 xy[cross>0]=xy[cross>0][:,[0,2,1]]
 pack(name,material,xy[abs(cross)>.000001],y,depth)
 if depth>.01:
  edges=[]
  for g in spans(a):
   for line in [g.exterior,*g.interiors]:
    p=np.asarray(line.segmentize(1.1).coords)
    edges.append(np.stack([p[:-1],p[1:]],axis=1))
  if edges:pack(name+'_edge',material,np.concatenate(edges),y,depth)
 print(name,round(a.area),len(xy),flush=True)
for layer in layers:mesh(*layer)
buf.close()
Path('site.json').write_text(json.dumps(meshes))
# Local plant clearance and raycast test data.
polys=spans(treesafe.buffer(.24))
Path('exclusions.json').write_text(json.dumps([[[[round(x,3),round(y,3)]for x,y in ring.coords]for ring in [g.exterior,*g.interiors]]for g in polys]))
Path('quantity.json').write_text(json.dumps({n:round(g.area,2) for n,m,g,y,h in layers},indent=2))

