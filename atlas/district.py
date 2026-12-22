"""Lippo Karawaci around the campus. Run from this folder after paving.py (numpy, Pillow, Shapely >=2.1).
Reads district_osm.json (OpenStreetMap extract, ODbL) and site.bin, writes district.bin + district.json for district.mjs.
Everything is metres in the campus working frame (x east, z south, +19 degrees), heights relative to grade()."""
import json, math
import numpy as np, shapely as S
from shapely import Point, LineString as L, Polygon as G, box as B
from shapely.ops import polygonize, linemerge
from grid import local, pts as OLD_NODES, features as old_features

rng = np.random.default_rng(19)
data = json.load(open('district_osm.json'))['elements']
EDGE = dict(e=-180, n=0, rx=1620, ry=1300)          # drawn ellipse: metres east/north of the campus centre
CA, SA = math.cos(math.radians(19)), math.sin(math.radians(19))
def en(e, n): return CA*e - SA*n, -SA*e - CA*n       # same transform as grid.local
def poly_en(p): return G([en(*q) for q in p])
def sat(p): return poly_en([((x-750)*2.4, (750-y)*2.4) for x, y in p])
a = np.linspace(0, 2*np.pi, 181)[:-1]
AREA = poly_en([(EDGE['e']+EDGE['rx']*math.cos(t), EDGE['n']+EDGE['ry']*math.sin(t)) for t in a])
NEAR = B(-344, -344, 344, 344)                       # grade() is zero outside this box
R = B(-442, -422, 443, 435)                          # extent of the hand-built road network in paving.py

# Woodland that OpenStreetMap leaves out, outlined by eye against satellite imagery (approximate).
WOODS = [sat(p) for p in [
    [(618,540),(870,562),(955,566),(932,684),(850,668),(790,652),(700,612),(640,585)],
    [(600,985),(655,1000),(706,1045),(712,1172),(640,1190),(588,1155)],
    [(977,412),(1042,422),(1040,520),(975,512)],
    [(215,498),(418,518),(418,600),(345,600),(338,548),(230,545)],
    [(530,750),(585,745),(600,870),(560,890),(530,860)]]]
# Heights where OpenStreetMap has none (estimates, metres)
HEIGHT = {'Supermall Karawaci': 20, 'Hypermart': 13, 'Siloam Hospital Lippo Village': 28}

def num(v):
    try: return float(str(v).split(';')[0].split(',')[-1].strip('> m'))
    except ValueError: return None
def union(items): return S.union_all(list(items), grid_size=.01) if items else G()
def polys(g):
    p = np.atleast_1d(g)
    for _ in range(3): p = S.get_parts(p)            # nested collections
    return p[(S.get_type_id(p) == 3) & (S.area(p) > .02)]
def area(el):
    out, inn = [], []
    for role, g in el['g']: (inn if role == 'inner' else out).append([local(*q) for q in g])
    def rings(ls):
        r = [G(l) for l in ls if len(l) > 3 and l[0] == l[-1]]
        o = [L(l) for l in ls if len(l) > 1 and l[0] != l[-1]]
        return r + list(polygonize(linemerge(o) if len(o) > 1 else o))
    g = S.union_all([S.make_valid(p) for p in rings(out)]) if rings(out) else G()
    for h in rings(inn): g = g - S.make_valid(h)
    return S.make_valid(g)
def tagged(**kw): return [e for e in data if any(e['t'].get(k) in v for k, v in kw.items())]

# ---- what the campus model already covers
raw = open('site.bin', 'rb').read(); tris = []
for name, m, start, n, y, d in json.load(open('site.json')):
    if name.endswith('_edge') or name.startswith(('Context_landscape', 'Road_markings', 'Block_paving', 'Elevated', 'Link_line')): continue
    tris.append(np.frombuffer(raw, '<f4', n, start).reshape(-1, 3, 2))
t = np.concatenate(tris).astype(float)
COVER = S.union_all(S.polygons(np.concatenate([t, t[:, :1]], 1)), grid_size=.01).buffer(.03).buffer(-.03)
old = list(old_features())
old_ids = {'w'+i for i, p, tg in old}
campus = next(G(p) for i, p, tg in old if tg.get('amenity') == 'university' and len(p) > 10)
# outer buildings kept from the base model; the plain boxes around them are redrawn here (see REDRAWN in district.mjs)
KEEP = {'661054038', '661054039', '878047881', '878047882'}
kept = [G(p).buffer(1) for i, p, tg in old if 'building' in tg and len(p) > 3
        and (i in KEEP or tg.get('name', '').startswith(('Menara Mat', 'Menara Dyn', 'Benton', 'Masjid')))]
blocked = S.union_all([campus, *kept, COVER.buffer(-.5)])

# ---- roads
def width(t):
    k = t['highway']; n = num(t.get('lanes')) or (3 if k == 'motorway' else 2)
    if t.get('width') and num(t['width']): return num(t['width'])
    if k == 'service': return 4.2 if n == 1 else 5.45
    if k in ('living_street', 'track', 'unclassified'): return 4.8
    if k == 'residential': return max(5.6, n*2.8)
    return n*3.12 + .48
SKIP = {'footway', 'path', 'steps', 'pedestrian', 'cycleway', 'construction', 'proposed'}
ways = [(e['id'], L([local(*q) for q in e['g'][0][1]]), e['t']) for e in data
        if e['t'].get('highway') and e['t']['highway'] not in SKIP and len(e['g'][0][1]) > 1]
big = [(i, l, t) for i, l, t in ways if t['highway'] in ('motorway', 'primary', 'secondary')]
def crosses(i, l): return any(j != i and t2.get('bridge') is None and l.crosses(l2) for j, l2, t2 in big)
spans = [(i, l, t) for i, l, t in ways if t.get('bridge') == 'yes' and i != 'w192223151' and crosses(i, l)]
RAMP, LIFT = 115, 6.3
decks = S.union_all([l for i, l, t in spans]) if spans else L()
span_names = {t.get('name') for i, l, t in spans if t.get('name')}
ramp_ways, flat = [], []
ends = S.MultiPoint([p for i, l, t in spans for p in (l.coords[0], l.coords[-1])]) if spans else G()
for i, l, t in ways:
    up = any(i == j for j, _, _ in spans)
    linked = not up and t['highway'] not in ('motorway', 'service') and l.distance(decks) < RAMP and (
        t.get('name') in span_names or min(Point(l.coords[0]).distance(ends), Point(l.coords[-1]).distance(ends)) < .5)
    (ramp_ways if up or linked else flat).append((i, l, t))
def strips(ws): return union([l.buffer(width(t)/2, quad_segs=3) - (R if i in old_ids else G()) for i, l, t in ws])
raised = strips(ramp_ways) & decks.buffer(RAMP)
raised = (raised - COVER.buffer(.5) - campus) & AREA
road = strips(flat) | (strips(ramp_ways) - decks.buffer(RAMP))
road = (road.buffer(1.2, quad_segs=2).buffer(-1.2, quad_segs=2) - COVER) & AREA
road = ((road - campus).buffer(-.5).buffer(.5, quad_segs=2) - COVER).simplify(.04)
under = road                                          # the toll road continues below the decks
road = road - raised.difference(decks.buffer(9))
print('roads', round(road.area), 'raised', round(raised.area), [t.get('name', i) for i, l, t in spans], flush=True)

# ---- land. Lawn level sits just under the campus grass (.052) so the two meet without a step.
water = union([area(e) for e in tagged(natural=['water'], landuse=['reservoir'])])
golf = union([area(e) for e in tagged(leisure=['golf_course'])])
wood = union([area(e) for e in tagged(natural=['wood'], landuse=['forest', 'orchard'])] + WOODS)
park = union([area(e) for e in tagged(leisure=['park', 'garden'], landuse=['grass', 'greenery', 'cemetery', 'greenfield'], natural=['grassland'])])
pitch = union([area(e) for e in tagged(leisure=['pitch'])])
pools = union([area(e) for e in tagged(leisure=['swimming_pool'])])
lots = union([area(e) for e in tagged(amenity=['parking'])])

# ---- buildings
homes = []
for e in data:
    if 'building' not in e['t'] or e['t'].get('building') == 'roof': continue
    g = area(e)
    if g.is_empty or g.area < 14 or not AREA.contains(g.centroid): continue
    if g.intersection(blocked).area > .12*g.area: continue
    homes.append((max(polys(g), key=lambda p: p.area) if e['id'][0] == 'w' else g, e))
# drop mapped duplicates that sit on top of a larger outline
tree = S.STRtree([g for g, e in homes]); drop = set()
for i, (g, e) in enumerate(homes):
    for j in tree.query(g):
        if j != i and j not in drop and homes[j][0].area > g.area and g.intersection(homes[j][0]).area > .5*g.area and not num(e['t'].get('building:levels')): drop.add(i)
homes = [h for i, h in enumerate(homes) if i not in drop]
foot = S.union_all([g for g, e in homes])
road_free = road.buffer(-.4)

taken = COVER; layers = []
def add(name, mat, g, y):
    global taken
    g = S.make_valid(S.set_precision(((g & AREA) - taken), .01))
    g = S.union_all(polys(g)) if len(polys(g)) else G()
    taken = S.union_all([taken, g]); layers.append((name, mat, g, y))
add('District_roads', 'road', road, .126)
add('District_pools', 'pool', pools, .08)
add('District_water', 'water', water, -.55)
add('District_parking', 'lot', lots, .1)
add('District_pitches', 'pitch', pitch, .07)
add('District_golf', 'golf', golf, .05)
add('District_woods_floor', 'wood', wood, .045)
add('District_parks', 'park', park, .05)
# paved ground close to buildings, open grass elsewhere
urban = foot.buffer(13, quad_segs=2).buffer(-5, quad_segs=2)
add('District_built_ground', 'urban', urban, .05)
add('District_open_ground', 'open', AREA, .048)

# ---- mesh packing
buf = bytearray(); meshes = []
def pack(name, mat, v, idx, uv=None):
    v = (np.round(np.asarray(v, float).reshape(-1, 3)*[32, 200, 32])/[32, 200, 32]).astype('<f4');   # rounded so the packed page stays small
    idx = np.asarray(idx, '<u4').ravel()
    if not len(idx): return
    m = dict(name=name, mat=mat, v=[len(buf), v.size]); buf.extend(v.tobytes())
    m['i'] = [len(buf), idx.size]; buf.extend(idx.tobytes())
    if uv is not None:
        uv = np.asarray(uv, '<f4'); m['uv'] = [len(buf), uv.size]; buf.extend(uv.tobytes())
    meshes.append(m)
def triangles(g, step):
    ps = polys(g)
    if not len(ps): return np.zeros((0, 3, 2))
    x0, z0, x1, z1 = S.total_bounds(ps)
    xx, zz = np.meshgrid(np.arange(math.floor(x0/step)*step, x1, step), np.arange(math.floor(z0/step)*step, z1, step))
    cells = S.box(xx.ravel(), zz.ravel(), xx.ravel()+step, zz.ravel()+step)
    ia, ib = S.STRtree(ps).query(cells, predicate='intersects')
    pc = polys(S.intersection(cells[ia], ps[ib], grid_size=.01))
    t = S.get_parts(S.constrained_delaunay_triangles(pc))
    xy = S.get_coordinates(t).reshape(-1, 4, 2)[:, :3]
    u, v = xy[:, 1]-xy[:, 0], xy[:, 2]-xy[:, 0]; c = u[:, 0]*v[:, 1]-u[:, 1]*v[:, 0]
    xy[c > 0] = xy[c > 0][:, [0, 2, 1]]
    return xy[abs(c) > 1e-4]
def lift(xy):
    if not spans: return np.zeros(len(xy))
    d = S.distance(S.points(xy), decks); u = np.clip(1-(d-4)/(RAMP-4), 0, 1)
    return LIFT*u*u*(3-2*u)
def flatmesh(name, mat, t, y, lifted=False):
    if not len(t): return
    q, inv = np.unique(np.round(t.reshape(-1, 2), 2), axis=0, return_inverse=True)
    h = y + (lift(q) if lifted else 0)
    pack(name, mat, np.column_stack([q[:, 0], np.broadcast_to(h, len(q)), q[:, 1]]), inv.ravel())
def skirt(name, mat, g, y, low, step=30, lifted=False):
    v, idx = [], []
    for p in polys(g):
        for r in [p.exterior, *p.interiors]:
            c = np.asarray(r.segmentize(step).coords); n = len(c); o = len(v)
            top = y + (lift(c) if lifted else np.zeros(n))
            bot = np.where(top > LIFT-.9, top-1.1, low) if lifted else np.full(n, low)
            v += [(c[k, 0], h[k], c[k, 1]) for h in (top, bot) for k in range(n)]
            for k in range(n-1): idx += [(o+k, o+n+k, o+k+1), (o+k+1, o+n+k, o+n+k+1)]
    pack(name, mat, v, idx)
for name, mat, g, y in layers:
    flatmesh(name, mat, np.concatenate([triangles(g & NEAR, 8), triangles(g - NEAR, 90)]), y)
close = Point(0, -60).buffer(750)
edge_road = layers[0][2].simplify(.06)
skirt('District_road_edges', 'edge', edge_road & NEAR, .126, -.3, 8)
skirt('District_road_edges_far', 'edge', (edge_road & close) - NEAR, .126, -.3, 200)
skirt('District_banks', 'bank', layers[2][2], .05, -.6)
flatmesh('District_bridges', 'road', triangles(raised, 6), .16, True)
skirt('District_bridge_sides', 'deck', raised, .16, -.1, 6, True)
def rails():                                          # parapets along the raised part
    g = raised.boundary & decks.buffer(60); v, idx = [], []
    for l in S.get_parts(S.line_merge(g)):
        if l.length < 4: continue
        c = np.asarray(l.segmentize(6).coords); h = lift(c)+.16
        for k in range(len(c)-1):
            if min(h[k], h[k+1]) < 1.5: continue
            o = len(v); v += [(*c[k], 0)]*0 + [(c[k, 0], h[k], c[k, 1]), (c[k, 0], h[k]+1, c[k, 1]), (c[k+1, 0], h[k+1], c[k+1, 1]), (c[k+1, 0], h[k+1]+1, c[k+1, 1])]
            idx += [(o, o+2, o+1), (o+1, o+2, o+3)]
    pack('District_parapets', 'deck', v, idx)
rails()
# lane lines on the main roads
marks = []
for i, l, t in flat:
    if t['highway'] not in ('motorway', 'primary', 'secondary', 'tertiary', 'motorway_link'): continue
    n = int(num(t.get('lanes')) or (3 if t['highway'] == 'motorway' else 2)); w = width(t)
    for j in range(1, n):
        o = l.offset_curve(j*w/n-w/2) if abs(j*w/n-w/2) > .01 else l
        for part in S.get_parts(o):
            for s in np.arange(2, part.length-4, 12):
                p, q = np.array(part.interpolate(s).coords[0]), np.array(part.interpolate(s+4).coords[0])
                d = (q-p)/max(np.hypot(*(q-p)), .01)*.09; e = np.array([-d[1], d[0]])
                marks.append([p-e, q-e, q+e, p+e])
marks = np.array(marks); lanes = road_free & AREA; S.prepare(lanes); ok = S.contains(lanes, S.points(marks.mean(1)))
marks = marks[ok]; k = len(marks)
pack('District_lane_lines', 'paint', np.column_stack([marks.reshape(-1, 2)[:, 0], np.full(4*k, .165), marks.reshape(-1, 2)[:, 1]]),
     (np.arange(k)[:, None]*4+np.array([0, 2, 1, 0, 3, 2])).ravel())

# buildings
W = {}                                                 # material -> [verts, idx, uv]
def mesh(m): return W.setdefault(m, ([], [], []))
def wall(ring, h, mat, textured, y0=-.4):
    v, idx, uv = mesh(mat); c = np.asarray(ring)[:-1]; n = len(c); u = 0
    if not textured:
        o = len(v); v += [(x, y, z) for y in (y0, h) for x, z in c]
        for k in range(n):
            j = (k+1) % n; idx += [(o+k, o+j, o+n+k), (o+n+k, o+j, o+n+j)]
        return
    for k in range(n):
        p, q = c[k], c[(k+1) % n]; s = float(np.hypot(*(q-p))); bays = max(1, round(s/3.2)); o = len(v)
        v += [(p[0], y0, p[1]), (q[0], y0, q[1]), (p[0], h, p[1]), (q[0], h, q[1])]
        fl = max(1, round(h/3.4)); uv += [(0, 0), (bays, 0), (0, fl), (bays, fl)]
        idx += [(o, o+1, o+2), (o+2, o+1, o+3)]
def flat_roof(g, h, mat):
    v, idx, uv = mesh(mat); t = triangles(g, 4000)
    o = len(v); v += [(x, h, z) for x, z in t.reshape(-1, 2)]; idx += [tuple(o+3*k+np.arange(3)) for k in range(len(t))]
def hip(c, h, rise, mat):
    v, idx, uv = mesh(mat); a, b, cc, d = c
    if np.hypot(*(b-a)) < np.hypot(*(cc-b)): a, b, cc, d = b, cc, d, a      # a-b is the long side
    ln, wd = np.hypot(*(b-a)), np.hypot(*(cc-b)); f = min(.5, wd/2/ln)
    e, m1, m2 = h-.1, (a+d)/2, (b+cc)/2; r1, r2 = m1+(m2-m1)*f, m2+(m1-m2)*f
    o = len(v); v += [(p[0], y, p[1]) for p, y in ((a, e), (b, e), (cc, e), (d, e), (r1, h+rise), (r2, h+rise))]
    idx += [(o, o+1, o+5), (o, o+5, o+4), (o+1, o+2, o+5), (o+2, o+3, o+4), (o+2, o+4, o+5), (o+3, o, o+4)]
TILE = ['tile1', 'tile2', 'tile3', 'tile4']
towers = []
for g, e in homes:
    t = e['t']; A = g.area; name = t.get('name', ''); c = g.centroid; r = math.hypot(c.x, c.y+60)
    lv = num(t.get('building:levels')); h = num(t.get('height')) or HEIGHT.get(name) or (lv*3.5 if lv else None)
    if h is None: h = (4 + 3.3*rng.choice([0, 1, 1], p=[.3, .4, .3]) + rng.random()*.6) if A < 420 else 9.8 if A < 2500 else 11.5
    near = r < 520; q = S.oriented_envelope(g)
    if q.geom_type != 'Polygon': continue
    if h > 26:
        towers.append((name or e['id'], round(c.x), round(c.y), round(h)))
        for p in polys(g):
            p = p.simplify(.6); wall(p.exterior.coords, h, 'tower', True); flat_roof(p, h, 'roofpale')
            core = p.buffer(-.18*math.sqrt(p.area))
            for k in polys(core): wall(k.exterior.coords, h+5, 'pale', False, h-.1); flat_roof(k, h+5, 'roofpale')
        continue
    if A < 1100 and h < 13 and A > .74*q.area:
        k = np.asarray(q.exterior.coords)[:-1]; s = math.sqrt(A/q.area); m = k.mean(0); k = m+(k-m)*s
        ring = np.vstack([k, k[:1]]); wd = min(np.hypot(*(k[1]-k[0])), np.hypot(*(k[2]-k[1])))
        wall(ring, h, ('house' if near else ['cream', 'cream', 'pale', 'sand'][rng.integers(4)]), near)
        mat = TILE[rng.integers(4)] if rng.random() < (.72 if A < 420 else .4) else ['roofgrey', 'roofpale'][rng.integers(2)]
        hip(m+(k-m)*(1+1.1/max(wd, 5)), h, min(3.4, max(1.1, wd*.24)), mat); continue
    for p in polys(g):
        p = p.simplify(.4)
        if A > 5000 or name in HEIGHT: wall(p.exterior.coords, h, 'mall', True)
        else: wall(p.exterior.coords, h, 'shop' if near or A > 1500 else 'pale', near or A > 1500)
        for hole in p.interiors: wall(hole.coords, h, 'pale', False)
        flat_roof(p, h, ['roofgrey', 'roofpale', 'roofpale'][rng.integers(3)] if A < 5000 else 'roofpale')
for m, (v, i, uv) in W.items(): pack('District_buildings_'+m, m, v, i, uv or None)
print('buildings', len(homes), 'towers', towers, flush=True)

# trees
bad = S.union_all([taken_g for _, m, taken_g, _ in layers if m in ('road', 'water', 'pool', 'lot', 'pitch')] + [raised])
bad = S.union_all([bad.buffer(1.6, quad_segs=1), foot.buffer(1.8, quad_segs=1), COVER.buffer(1, quad_segs=1), campus, *kept]); S.prepare(bad)
def scatter(g, per):
    n = int(g.area/per)
    if not n: return np.zeros((0, 2))
    x0, z0, x1, z1 = g.bounds; S.prepare(g); out = np.zeros((0, 2))
    while len(out) < n:
        p = rng.random((n*3, 2))*[x1-x0, z1-z0]+[x0, z0]; out = np.vstack([out, p[S.contains(g, S.points(p))]])
    return out[:n]
L_ = {m: g for _, m, g, _ in layers}
groups = [(scatter(L_['wood'], 96), 12, 21), (scatter(L_['golf'], 620), 8, 15), (scatter(L_['park'], 330), 7, 13),
          (scatter(L_['open'], 520), 7, 15), (scatter(L_['urban'], 900), 5, 10)]
row = []                                               # street trees on the main local roads
for i, l, t in flat:
    if t['highway'] not in ('tertiary', 'primary', 'secondary', 'tertiary_link'): continue
    for s in (-1, 1):
        o = l.offset_curve(s*(width(t)/2+2.6))
        for part in S.get_parts(o): row += [part.interpolate(q).coords[0] for q in np.arange(4, part.length, 15) if rng.random() < .62]
groups.append((np.array(row), 8, 14))
P = np.vstack([np.column_stack([p, lo+(hi-lo)*rng.random(len(p))]) for p, lo, hi in groups if len(p)])
P = P[~S.intersects(bad, S.points(P[:, :2])) & S.contains(AREA, S.points(P[:, :2]))]
f = (1+5**.5)/2
ico = np.array([(-1, f, 0), (1, f, 0), (-1, -f, 0), (1, -f, 0), (0, -1, f), (0, 1, f), (0, -1, -f), (0, 1, -f), (f, 0, -1), (f, 0, 1), (-f, 0, -1), (-f, 0, 1)])/math.hypot(1, f)
ICO = np.array([(0, 11, 5), (0, 5, 1), (0, 1, 7), (0, 7, 10), (0, 10, 11), (1, 5, 9), (5, 11, 4), (11, 10, 2), (10, 7, 6), (7, 1, 8), (3, 9, 4), (3, 4, 2), (3, 2, 6), (3, 6, 8), (3, 8, 9), (4, 9, 5), (2, 4, 11), (6, 2, 10), (8, 6, 7), (9, 8, 1)])
crowns = [[], [], [], []]; trunks = []
for x, z, h in P:
    near = math.hypot(x, z+60) < 560
    for k in range(2 if near else 1):
        w = h*(.27+.1*rng.random())*(1 if not near else .86); a = rng.random()*6.28; o = h*.13 if near else 0; b = rng.random()*6.28
        q = ico*[w, h*(.25+.07*rng.random()), w*(.85+.3*rng.random())]
        q = np.column_stack([q[:, 0]*math.cos(b)-q[:, 2]*math.sin(b), q[:, 1], q[:, 0]*math.sin(b)+q[:, 2]*math.cos(b)])
        crowns[rng.integers(4)].append(q+[x+o*math.cos(a+k*3.1), h*(.68+.06*k), z+o*math.sin(a+k*3.1)])
    r = h*.022; 
    if near or not S.contains(L_['wood'], Point(x, z)): trunks.append(np.array([(x+r*math.cos(q), y, z+r*math.sin(q)) for y in (-.3, h*.55) for q in (0, 2.09, 4.19)]))
for k, c in enumerate(crowns): pack(f'District_trees_{k+1}', f'leaf{k+1}', np.concatenate(c), (np.arange(len(c))[:, None, None]*12+ICO).ravel())
TR = np.array([(0, 3, 1), (1, 3, 4), (1, 4, 2), (2, 4, 5), (2, 5, 0), (0, 5, 3)])
pack('District_trees_trunks', 'trunk', np.concatenate(trunks), (np.arange(len(trunks))[:, None, None]*6+TR).ravel())
print('trees', len(P), 'triangles', sum(m['i'][1] for m in meshes)//3, 'MB', round(len(buf)/1e6, 1))
open('district.bin', 'wb').write(buf); json.dump(meshes, open('district.json', 'w'))
for e in data:                                         # label anchors for app.js
    if e['t'].get('name') in ('Supermall Karawaci', 'Imperial Klub Golf', 'Siloam Hospital Lippo Village', 'Benton Junction', 'Masjid Lippo Karawaci', 'RS Qadr Islamic Village', 'Universitas Guna Dharma', 'SMA Islamic Village'):
        c = area(e).representative_point(); print(e['t']['name'], round(c.x), round(c.y), round(area(e).area))
big_water = sorted(polys(water & AREA), key=lambda p: -p.area)[:4]; print([(round(p.representative_point().x), round(p.representative_point().y), round(p.area)) for p in big_water])
