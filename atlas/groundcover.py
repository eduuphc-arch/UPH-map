"""Interpret ground cover from aerial imagery into a small class map (numpy, scipy, Pillow).
Usage: python groundcover.py far|near <image.jpg>
The imagery itself is a reference only and is not part of this project; just the class maps are kept.
far.jpg : metres east -1810..1450, north -1310..1310 of the campus origin, .6 m/px
near.jpg: metres east -460..520,  north -460..520, .28 m/px
Writes groundcover_<which>.png: an indexed image in the campus working frame (see BOX)."""
import json, math, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as N
from grid import kx, ky, lon, lat, co, si
Image.MAX_IMAGE_PIXELS = None
CLASSES = ['none', 'canopy', 'lawn', 'drygrass', 'scrub', 'soil', 'tarmac', 'concrete', 'sand', 'roofred', 'roofpale', 'roofgrey']
PALETTE = [(0,0,0),(47,92,48),(127,170,92),(170,172,98),(92,130,66),(158,112,78),(112,110,106),(186,182,170),(226,208,164),(178,92,66),(222,218,208),(140,138,134)]
BOX = dict(far=(-1764, -1282, 1424, 1398, 3072), near=(-344, -344, 344, 344, 2048))   # x0 z0 x1 z1 width px
SRC = dict(far=(-1810, 1310, .6, 1.5), near=(-460, 520, .28, 1.25))                   # east0 north1 m/px, working shrink
SHIFT = -1.8                                          # imagery sits about 1.8 m east of the map

def classify(which, path):
    e0, n1, mp, k = SRC[which]
    im = Image.open(path).convert('RGB'); im = im.resize((round(im.width/k), round(im.height/k)), Image.LANCZOS); mp *= k
    a = np.asarray(im).astype(np.float32); h, w, _ = a.shape
    s = lambda x, m: N.gaussian_filter(x, m/mp)
    P = lambda q: (((q[0]-lon)*kx-e0-SHIFT)/mp, (n1-(q[1]-lat)*ky)/mp)
    data = json.load(open('district_osm.json'))['elements']
    def mask(f, wd=None):
        m = Image.new('L', (w, h)); d = ImageDraw.Draw(m)
        for e in data:
            if not f(e['t']): continue
            for role, g in sorted(e['g'], key=lambda r: r[0] == 'inner'):
                p = [P(q) for q in g]
                if wd: len(p) > 1 and d.line(p, fill=1, width=max(1, round(wd(e['t'])/mp)), joint='curve')
                elif len(p) > 2: d.polygon(p, fill=int(role != 'inner'))
        return np.asarray(m) > 0
    bld = mask(lambda t: 'building' in t and t['building'] != 'roof')
    water = mask(lambda t: t.get('natural') == 'water' or t.get('landuse') == 'reservoir')
    golf = mask(lambda t: t.get('leisure') == 'golf_course')
    toll = mask(lambda t: t.get('highway') == 'motorway', lambda t: 9)
    road = mask(lambda t: 'highway' in t and t['highway'] not in ('footway', 'path', 'steps', 'pedestrian', 'track'),
                lambda t: {'motorway': 13, 'primary': 12, 'secondary': 12, 'tertiary': 9}.get(t['highway'], 5.5))
    # take the haze off (dark level per 100 m), then make the toll road neutral grey
    b = max(8, int(100/mp)); hh, ww = -(-h//b), -(-w//b)
    dk = np.zeros((hh, ww, 3), np.float32)
    for i in range(hh):
        for j in range(ww): dk[i, j] = np.percentile(a[i*b:(i+1)*b, j*b:(j+1)*b].reshape(-1, 3), 2, axis=0)
    for c in range(3):
        a[..., c] -= .85*np.asarray(Image.fromarray(N.gaussian_filter(dk[..., c], 1.2)).resize((w, h), Image.BICUBIC))
    a = np.clip(a, 0, 255); grey = np.median(a[toll & (a[..., 1] < a[..., 0]*1.02)], axis=0); a *= grey.mean()/grey
    print('toll road level', grey.round(), flush=True)
    r, g, bl = (s(a[..., c], .55) for c in range(3)); L = .3*r+.55*g+.15*bl; raw = a@np.array([.3, .55, .15], np.float32)
    sd = np.sqrt(np.maximum(s(raw*raw, 2.1)-s(raw, 2.1)**2, 0))/(s(raw, 2.1)+10)
    ex = (2*g-r-bl)/(r+g+bl+6)                        # excess green
    warm = (r-bl)/(r+g+bl+6)
    dark = L < 17
    veg = (ex > .055)
    c = np.full((h, w), 6, np.uint8)
    pale = ~veg & (L > 105); c[pale] = 7
    soil = ~veg & (warm > .10) & (ex < .055); c[soil] = 5
    c[~veg & (warm > .05) & (L > 128)] = 8
    c[veg] = 4
    smooth = sd < .17
    c[veg & smooth & (L > 44)] = 2
    c[veg & smooth & (L > 44) & (warm > .05)] = 3
    c[~veg & smooth & (ex > .012) & (warm > .055) & (L > 40) & golf] = 3
    c[veg & ((sd > .21) | (L < 36))] = 1
    bunk = golf & (L > 118) & (warm > .02) & ~bld
    sandy = c == 8; c[sandy & ~golf] = 7; c[bunk] = 8
    # dense housing: strong contrast, little green
    hard = (~veg & ~golf & ~road & ~water & (sd > .24)).astype(np.float32)
    built = (s(hard, 9) > .46) & ~water & ~golf
    mapped = s(bld.astype(np.float32), 9) > .10
    fresh = built & ~mapped                           # houses the map does not have
    c[built & np.isin(c, (5, 7, 8))] = 7; c[built & (c == 6)] = 6
    c[fresh & ~veg & ~road & (warm > .11) & (L > 45)] = 9
    c[fresh & ~veg & ~road & (warm <= .11) & (L > 105)] = 10
    c[fresh & ~veg & ~road & (warm <= .11) & (L <= 105) & (L > 58)] = 11
    c[toll | (road & ~veg)] = 6
    hide = (dark & (ex < .11)) | bld | water; c[hide] = 0
    # clean: majority filter, drop specks, fill what buildings and shadow hide from the nearest visible ground
    def majority(c, m):
        best = np.zeros((h, w), np.float32); out = c.copy()
        for k in range(1, len(CLASSES)):
            v = N.uniform_filter((c == k).astype(np.float32), max(3, round(m/mp)|1)); u = v > best; out[u] = k; best[u] = v[u]
        return out
    fine = (c == 8) | np.isin(c, (9, 10, 11))
    cc = majority(c, 2.6); cc[fine] = c[fine]
    cc[hide & (N.uniform_filter(hide.astype(np.float32), max(3, round(3/mp))) > .5)] = 0
    for k in range(1, len(CLASSES)):
        lab, n = N.label(cc == k); size = np.bincount(lab.ravel()); lim = (5 if k in (8, 9, 10, 11) else 14)/mp/mp
        cc[(size < lim)[lab] & (lab > 0)] = 0
    idx = N.distance_transform_edt(np.isin(cc, (0, 9, 10, 11)) if 0 else cc == 0, return_distances=False, return_indices=True)
    cc = cc[tuple(idx)]
    x0, z0, x1, z1, W = BOX[which]; H = round(W*(z1-z0)/(x1-x0)); st = (x1-x0)/W
    X, Z = np.meshgrid(x0+(np.arange(W)+.5)*st, z0+(np.arange(H)+.5)*st)
    e, n = co*X-si*Z, -(si*X+co*Z)
    px = np.clip(((e-e0-SHIFT)/mp).astype(int), 0, w-1); py = np.clip(((n1-n)/mp).astype(int), 0, h-1)
    out = Image.fromarray(cc[py, px]); out.putpalette([v for q in PALETTE for v in q])
    out.save(f'groundcover_{which}.png', optimize=True)
    print(which, W, H, {CLASSES[k]: round(float((cc == k).mean()), 3) for k in range(len(CLASSES))})
if __name__ == '__main__': classify(sys.argv[1], sys.argv[2])
