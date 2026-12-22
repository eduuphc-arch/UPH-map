"""Paint the ground textures from groundcover_*.png, OpenStreetMap areas and the traced features.
Run after groundcover.py: python ground_paint.py far | near  ->  ground_far.jpg / ground_near.jpg (drawn, no photo pixels)."""
import json, math, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as N
from grid import local
from groundcover import BOX, CLASSES
import features as F
which = sys.argv[1]; x0, z0, x1, z1, W = BOX[which]
cover = np.asarray(Image.open(f'groundcover_{which}.png')); H = cover.shape[0]; mp = (x1-x0)/W
rng = np.random.default_rng(7)
def noise(m):                                          # smooth random field with features about m metres wide, unit variance
    s = max(1, m/mp/2); q = max(1, int(s/2)); n = N.gaussian_filter(rng.standard_normal((H//q+8, W//q+8)).astype(np.float32), s/q)
    n = N.zoom(n, q, order=1)[:H, :W] if q > 1 else n[:H, :W]
    return (n-n.mean())/n.std()
n05, n2, n6, n20, n70 = noise(max(.7, mp*1.3)), noise(2), noise(6), noise(20), noise(70)
j = [N.gaussian_filter(rng.standard_normal((H, W)).astype(np.float32), 1.1/mp) for _ in range(2)]
yy, xx = np.mgrid[:H, :W]; amp = .55/mp
cover = cover[np.clip(yy+(j[0]/j[0].std()*amp).round().astype(int), 0, H-1), np.clip(xx+(j[1]/j[1].std()*amp).round().astype(int), 0, W-1)]
data = json.load(open('district_osm.json'))['elements']
def P(q): return ((q[0]-x0)/mp, (q[1]-z0)/mp)
def shapes(f):
    for e in data:
        if f(e['t']):
            for role, g in sorted(e['g'], key=lambda r: r[0] == 'inner'): yield e['t'], role, [P(local(*q)) for q in g]
def mask(f=None, wd=None, polys=()):
    m = Image.new('L', (W, H)); d = ImageDraw.Draw(m)
    for t, role, p in (shapes(f) if f else ()):
        if wd: len(p) > 1 and d.line(p, fill=255, width=max(1, round(wd/mp)), joint='curve')
        elif len(p) > 2: d.polygon(p, fill=0 if role == 'inner' else 255)
    for p in polys: d.polygon([P(q) for q in p], fill=255)
    return np.asarray(m).astype(np.float32)/255
soft = lambda m, r: N.gaussian_filter(m, max(.45, r/mp))
# class colour and how strongly each noise scale moves it: base, fine, 2 m, 6 m, 20 m
LOOK = {'none': ((120,130,90),.03,.02,.03,.04), 'canopy': ((94,116,64),.06,.06,.07,.05), 'lawn': ((126,161,88),.035,.02,.025,.045), 'drygrass': ((164,161,96),.04,.04,.06,.05),
        'scrub': ((102,130,68),.06,.08,.10,.06), 'soil': ((156,117,84),.05,.05,.07,.05), 'tarmac': ((160,152,137),.03,.02,.035,.035), 'concrete': ((188,181,166),.02,.02,.03,.03),
        'sand': ((226,209,168),.02,.015,.02,.01), 'roofred': ((164,104,80),.05,.03,.02,.02), 'roofpale': ((190,182,168),.03,.02,.02,.02), 'roofgrey': ((150,147,140),.05,.03,.02,.02)}
campus = next(e for e in data if e['t'].get('amenity') == 'university' and len(e['g'][0][1]) > 10 and 'Pelita' in e['t'].get('name', ''))
inside = mask(lambda t: t is campus['t']) > .5          # tended campus grounds: lawn in the open, shaded lawn under trees
cover = np.where(inside & np.isin(cover, (3, 4, 5)), 2, cover); cover = np.where(inside & np.isin(cover, (9, 10, 11)), 6, cover)
gx, gz = xx*mp+x0, yy*mp+z0                            # the modelled track is a little narrower than the photo's: grass bank, not red
cover = np.where((gx > 62) & (gx < 192) & (gz > -125) & (gz < 38) & np.isin(cover, (3, 5)), 2, cover)
img = np.zeros((H, W, 3), np.float32); shade = np.zeros((H, W), np.float32)
for k, name in enumerate(CLASSES):
    m = cover == k; base, a, b, c, d = LOOK[name]
    img[m] = base; shade[m] = (a*n05+b*n2+c*n6+d*n20)[m]
def over(m, col, a=.03, b=.02, c=.03):                 # lay a colour through a 0..1 mask
    global img, shade
    m = m[..., None]; img = img*(1-m)+np.array(col, np.float32)*m; m = m[..., 0]; shade = shade*(1-m)+(a*n05+b*n2+c*n6)*m
img = np.stack([N.gaussian_filter(img[..., c], max(.5, .28/mp)) for c in range(3)], 2)
img[inside & (cover == 1)] = .55*img[inside & (cover == 1)]+.45*np.array((126, 161, 88))
# colour drift inside the greens: leaf litter under trees, tired patches on lawns
can = (cover == 1).astype(np.float32); litter = soft(can*(n6+.6*n2 > .55), .8); over(litter*np.where(inside, .15, .38), (118,104,70), .05, .05, .04)
lawn = np.isin(cover, (2, 4)).astype(np.float32); over(soft(lawn*(n20*.7+n6*.6 > 1.2), 1.8)*.3, (168,160,96), .04, .04, .05)
golf = mask(lambda t: t.get('leisure') == 'golf_course')
mow = np.sign(np.sin((gx*.33+gz*.944+3*n70)*2*math.pi/14)); shade += .04*mow*golf*np.isin(cover, (2, 3))
# parks and sports ground
over(soft(mask(lambda t: t.get('leisure') == 'pitch' and not t.get('building')), .3)*np.where(np.isin(cover, (5, 6, 7)), .0, .5), (122,164,86))
# open tarmac and dirt roads away from buildings are darker and browner than house yards
homes = mask(lambda t: 'building' in t); yard = np.clip(soft(homes, 11)*7, 0, 1); toll = mask(lambda t: t.get('highway') == 'motorway', 16)
over(soft((cover == 6).astype(np.float32), .4)*(1-yard)*(1-toll)*.85, (131,119,104), .04, .04, .06)
# tarmac yards and mapped car parks
lots = soft(mask(lambda t: t.get('amenity') == 'parking'), .3)*(cover != 1); over(lots, (124,121,116), .03, .03, .045)
stain = soft((np.isin(cover, (6,)) & (n2+.8*n6 > 1.9)).astype(np.float32), .5); over(stain*.35, (92,88,82))
crack = np.isin(cover, (6, 7))*np.clip(1-np.abs(n6+.35*n2)*9, 0, 1); shade -= .05*crack
if which == 'near':                                    # painted bays on the car parks close to campus
    bay = Image.new('L', (W, H)); d = ImageDraw.Draw(bay)
    for t, role, p in shapes(lambda t: t.get('amenity') == 'parking'):
        p = np.array(p)*mp
        if len(p) < 4: continue
        s = np.diff(p, axis=0); u = s[np.hypot(*s.T).argmax()]; u = u/np.hypot(*u); v = np.array([-u[1], u[0]]); a, b = p@u, p@v
        for r0 in np.arange(b.min(), b.max(), 16):
            for q in np.arange(a.min(), a.max(), 2.5): d.line([tuple((u*q+v*r0)/mp), tuple((u*q+v*(r0+10))/mp)], fill=255, width=1)
    over(np.asarray(bay)/255.*lots*.55, (226,224,214))
# footpaths, cart paths and dirt tracks
over(soft(mask(lambda t: t.get('highway') in ('footway', 'pedestrian', 'steps', 'cycleway'), 2.2), .15)*.9, (190,176,156))
over(soft(mask(lambda t: t.get('golf') == 'cartpath' or (t.get('highway') == 'path'), 2.6), .2)*.9, (170,140,116))
over(soft(mask(lambda t: t.get('highway') == 'track', 3.4), .5)*.85, (150,116,84))
# grass verge worn along the road edges
rd = mask(lambda t: 'highway' in t and t['highway'] in ('residential', 'tertiary', 'service', 'unclassified', 'living_street'), 8)
over(soft(rd*np.isin(cover, (1, 2, 3, 4)), .8)*.55*(n2+n6 > -.4), (158,144,108), .05, .06, .06)
# traced features
marsh = soft(mask(polys=[F.MARSH]), 1.5); over(marsh*.8, (104,128,84), .06, .08, .1); over(marsh*soft((n6 > .5).astype(np.float32), .6)*.8, (112,136,134))
near_pond = soft(mask(polys=[F.POND]), 3); over(np.clip(near_pond*2, 0, 1)*.6, (128,122,82))
for p, kind in F.BEDS:
    q = np.array(p); s = np.roll(q, -1, 0)-q; u = s[np.hypot(*s.T).argmax()]; u = u/np.hypot(*u); m = soft(mask(polys=[p]), .2)
    row = .5+.5*np.sin((gx*u[0]+gz*u[1])*2*math.pi/(2.4 if mp < .5 else 5)); a, b = {'soil': ((148,98,68), (104,66,48)), 'green': ((122,166,78), (78,102,52)), 'dry': ((150,158,92), (132,142,80))}[kind]
    over(m, a, .05, .05, .04); over(m*np.clip(row*2-1, 0, 1)*.85, b, .05, .03, .02)
over(mask(polys=[F.HELI_YARD]), (122,118,112), .03, .03, .04)
for p in F.HELI_LAWN: over(soft(mask(polys=[p]), .3), (126,161,88), .035, .025, .04)
marks = Image.new('L', (W, H)); d = ImageDraw.Draw(marks)
for p, c, kind in F.HELI_PADS:
    over(soft(mask(polys=[p]), .15), (138,146,110) if kind == 'ring' else (150,142,116))
    q = [P(v) for v in p]; d.line(q+q[:1], fill=230, width=max(1, round(.5/mp))); cx, cy = P(c); r = 3.9/mp
    if kind == 'ring': d.ellipse([cx-r, cy-r, cx+r, cy+r], outline=230, width=max(1, round(.8/mp)))
    else: [d.line([tuple(np.array((cx, cy))+(np.array(q[i])-(cx, cy))*.8), tuple(np.array((cx, cy))+(np.array(q[i+2])-(cx, cy))*.8)], fill=230, width=max(1, round(.7/mp))) for i in (0, 1)]
q = np.array([P(v) for v in F.HELI_DASH])
for a, b in zip(q, np.roll(q, -1, 0)):
    for t in np.arange(0, 1, .1): d.line([tuple(a+(b-a)*t), tuple(a+(b-a)*(t+.06))], fill=230, width=max(1, round(.35/mp)))
over(np.asarray(marks)/255., (222,206,150))
# contact shade at the foot of buildings
b = mask(lambda t: 'building' in t and t['building'] != 'roof'); shade -= .16*np.clip(soft(b, 1.1)*1.6, 0, 1)
img *= (1+shade)[..., None]*(1+.03*n70)[..., None]
r = (xx*mp+x0+170.2), (yy*mp+z0-58.6); c19, s19 = math.cos(math.radians(19)), math.sin(math.radians(19))
e, n = c19*r[0]-s19*r[1], -(s19*r[0]+c19*r[1]); img[(e/1650)**2+(n/1330)**2 > 1] = (126,150,92)
Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)).save(f'ground_{which}.jpg', quality=78 if which == 'far' else 80, optimize=True, subsampling=2)
