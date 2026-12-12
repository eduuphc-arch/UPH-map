"""
dress_campus.py - the styling pass for the UPH Karawaci campus scene.

build_campus_blender.py calls dress() after it has built the raw geometry and before it saves
campus.blend, so every rebuild from map.osm / heights.csv comes out styled the same way.

What it adds:
  - roof and wall colours per building type (academic, sports, residential, context)
  - campus grounds as lawn, a pool surface, scattered low-poly trees (OSM has no trees here)
  - floating name labels (from the heights.csv "name" column) that always face the iso camera
  - event pins from data/event_pins.geojson, in their own collection
  - both cameras re-framed on the campus instead of the whole OSM export

Everything you are likely to tweak is in the SETTINGS block below.
"""
import json
import math
import os
import random

import bpy
import bmesh
from mathutils import Matrix, Vector

# ------------------------------------------------------------------ SETTINGS
CAMERA_AZIMUTH_DEG = 242      # 242 lines the campus grid up with the iso axes, entrance bottom-left like the old map
CAMERA_ELEVATION_DEG = 35.264 # true isometric
FRAME_MARGIN = 1.08           # 1.0 = campus touches the frame edge

TREE_SPACING_M = 12.0         # average gap between scattered trees; bigger = fewer trees
TREE_SEED = 7                 # change for a different (but repeatable) scatter
TREE_CLEARANCE_M = 3.0        # keep trees this far from buildings and road edges

LABEL_SIZE_M = 9.0            # text height for building labels; single letters (B, D, F) get 1.5x
LABEL_GAP_M = 8.0             # how far a label floats above its roof
LABEL_SKIP = {"Grandstand"}
LABEL_OFFSETS = {"Basketball Court": (10, -24), "Pool": (-16, 6)}  # nudge a label (x, y metres) when labels collide  # named in heights.csv but left unlabelled on the render (crowds Futsal Court)
LIGHT_DIRECTION = (-0.55, 0.35, -0.76)  # Workbench sun; z must be negative or the whole scene renders in shadow

# pool: centre (x, y in scene metres), size, drawn on the roof of the pool block (w661054038)
POOL = {"host": "w661054038", "center": (68.0, 125.0), "size": (36.0, 20.0)}   # ground-level pool, from satellite

# labels for ground features: (text, osm_id of the area)
AREA_LABELS = [("Field & Track", "w661054030"), ("Parking", "w661054041")]

# building type -> (wall, roof) colours, sRGB 0-255
BUILDING_STYLES = {
    "academic":    ((206, 200, 187), (243, 240, 233)),
    "sports":      ((160, 199, 194), (214, 233, 230)),
    "residential": ((214, 192, 166), (240, 230, 214)),
    "context":     ((222, 221, 216), (238, 237, 233)),
}
SPORTS_IDS = {"w661054036", "w237654443", "w661054032"}   # basketball court, futsal court, grandstand

# Real-material looks, from the 12 Dec drone photos: (wall, roof) sRGB. Softened so the map stays calm.
LOOKS = {
    "brick_green": ((168, 96, 76), (104, 164, 142)),    # D: red brick, green hipped roof
    "brick_spire": ((168, 96, 76), (112, 78, 64)),      # D's tower: brick, brown shingle spire
    "glass_terra": ((126, 188, 178), (200, 128, 96)),   # F: teal glass, terracotta frame
    "white_box":   ((240, 238, 233), (226, 226, 222)),  # G. Chapel: white box
    "brick_white": ((214, 172, 152), (232, 232, 228)),  # brick + white bands, grey-white roofs
    "court_hall":  ((178, 206, 204), (206, 208, 204)),  # Basketball Court: glass sides, grey curved roof
    "grandstand":  ((176, 104, 84), (246, 246, 242)),   # brick base, white membrane canopy
    "sports_hall": ((176, 96, 82), (196, 198, 196)),    # Futsal Court: red gable ends, grey roof
    "deck":        ((222, 219, 211), (226, 223, 215)),  # pool deck
    "red_roof":    ((236, 232, 222), (184, 92, 76)),    # low buildings with red roofs
    "beige":       ((222, 210, 186), (236, 231, 220)),  # B: beige concrete (HOPE curve gets "hope_glass")
    "dark_glass":  ((104, 128, 132), (150, 160, 160)),  # Building A octagon: dark glass
    "hope_glass":  ((120, 196, 190), (236, 231, 220)),  # HOPE: curved teal glass
}
LOOK_BY_ID = {
    "w661054037": "brick_green", "w632857051": "glass_terra", "w661054034": "white_box",
    "w661054033": "brick_white", "w661054035": "brick_white", "w632857054": "brick_white",
    "w661054036": "court_hall", "w661054032": "grandstand", "w237654443": "sports_hall", "w661054038": "deck",
    "w173551666": "beige", "w173551665": "dark_glass", "w661054039": "dark_glass",
}
GRID_ANGLE_DEG = -18.4        # campus grid direction; B wall faces off this grid are the HOPE curve
HOPE_IDS = {"w173551666"}
# neighbouring landmarks outside the campus: labelled in grey so people can orient themselves
CONTEXT_LABELS = {"w661054040": "Dynaplast", "w173551663": "Menara Matahari"}
# Building D in detail (from the 12 Dec drone photos and the old isometric map). Positions are in metres on the
# campus grid, measured from the south-west corner of D's OSM footprint: t runs east (across D), s runs north (along D).
# D's footprint: main block t 2.9-31.1, s 0-66.9; west bay (entrance side, facing the quad) t 0-2.9, s 29.7-53.4;
# east bay t 31.1-37.9, s 31.3-44.9. The walls come from OSM and heights.csv (levels); this adds what sits on them.
D_DETAIL = {
    "host": "w661054037",
    "roof_pitch_deg": 30,
    "overhang_m": 0.9,
    # hipped roofs: (t0, t1, s0, s1); ridge runs along the longer side
    "roofs": [(2.9, 31.1, 0.0, 66.9),        # main block
              (0.0, 17.0, 29.7, 53.4),       # west cross wing over the entrance bay
              (17.0, 37.9, 31.3, 44.9)],     # east cross wing
    # corner tower with a spire, at the south end of the west bay
    "tower": {"t": (-2.0, 8.0), "s": (25.5, 35.5), "above_eave_m": 5.0, "spire_m": 12.0},
    # arched entrance on the west face (t = 0), facing the quad
    "entrance": {"s": 44.0, "width_m": 6.5, "height_m": 8.0, "depth_m": 1.6, "frame_m": 1.0, "plaza_m": 12.0},
    "cornice_m": 0.7,          # white band under the eaves
    "windows": {"spacing_m": 3.4, "w": 1.3, "h": 1.9, "sill_m": 1.0, "floor_m": 3.8},
}
TRIM_COLOUR = (244, 240, 232)      # white stone trim: cornice, entrance arch
WINDOW_COLOUR = (72, 84, 92)
PATH_COLOUR = (190, 128, 108)  # brick pavers on campus footpaths
COLOURS = {
    "lawn":   (207, 224, 192),
    "track":  (217, 146, 94),
    "pool":   (124, 195, 217),
    "crown_a": (111, 163, 95),
    "crown_b": (94, 148, 82),
    "trunk":  (140, 110, 80),
    "label_text": (0, 95, 97),     # Edutech teal
    "label_plate": (255, 255, 255),
    "label_context": (120, 124, 124),
}
PIN_COLOURS = {                    # event pin category -> colour
    "toilet": (64, 140, 200), "first_aid": (214, 64, 64), "security": (60, 60, 70),
    "stage": (254, 190, 0), "registration": (0, 95, 97), "info": (254, 190, 0),
}

# ------------------------------------------------------------------ helpers

def _lin(c):
    c = c / 255.0
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def _mat(name, rgb):
    mat = bpy.data.materials.get("MAT_" + name)
    if not mat:
        mat = bpy.data.materials.new("MAT_" + name)
        mat.use_nodes = True
    lin = tuple(_lin(v) for v in rgb) + (1.0,)
    mat.diffuse_color = lin
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = lin
        bsdf.inputs["Roughness"].default_value = 0.9
    return mat


def _col(name):
    col = bpy.data.collections.get(name)
    if not col:
        col = bpy.data.collections.new(name)
        bpy.context.scene.collection.children.link(col)
    return col


def _pip(pt, ring):
    x, y = pt
    inside = False
    n = len(ring)
    for i in range(n):
        x1, y1 = ring[i]
        x2, y2 = ring[(i + 1) % n]
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
            inside = not inside
    return inside


def _seg_dist(p, a, b):
    ax, ay = a
    bx, by = b
    dx, dy = bx - ax, by - ay
    L = dx * dx + dy * dy
    t = 0.0 if L == 0 else max(0.0, min(1.0, ((p[0] - ax) * dx + (p[1] - ay) * dy) / L))
    qx, qy = ax + t * dx, ay + t * dy
    return math.hypot(p[0] - qx, p[1] - qy)


class _SegIndex:
    """Grid hash of line segments with a per-segment clearance, for fast 'too close?' tests."""
    def __init__(self, cell=20.0):
        self.cell, self.grid = cell, {}

    def add(self, a, b, clear):
        c = self.cell
        x0, x1 = sorted((a[0], b[0]))
        y0, y1 = sorted((a[1], b[1]))
        for i in range(int(math.floor((x0 - clear) / c)), int(math.floor((x1 + clear) / c)) + 1):
            for j in range(int(math.floor((y0 - clear) / c)), int(math.floor((y1 + clear) / c)) + 1):
                self.grid.setdefault((i, j), []).append((a, b, clear))

    def near(self, p):
        for a, b, clear in self.grid.get((int(math.floor(p[0] / self.cell)), int(math.floor(p[1] / self.cell))), ()):
            if _seg_dist(p, a, b) < clear:
                return True
        return False


def _rings(feature_rings, proj):
    out = []
    for ring, _outer in feature_rings:
        pts = [proj(lon, lat) for lon, lat in ring]
        if len(pts) > 1 and pts[0] == pts[-1]:
            pts = pts[:-1]
        if len(pts) >= 3:
            out.append(pts)
    return out


def _bbox(points):
    xs = [p[0] for p in points]
    ys = [p[1] for p in points]
    return min(xs), min(ys), max(xs), max(ys)

# ------------------------------------------------------------------ steps

def _style_buildings():
    for col_name, default_style in (("Buildings", "academic"), ("Context buildings", "context")):
        col = bpy.data.collections.get(col_name)
        if not col:
            continue
        for ob in col.objects:
            oid = ob.get("osm_id", "")
            style = default_style
            if col_name == "Buildings":
                if oid in SPORTS_IDS:
                    style = "sports"
                elif ob.data.get("building") == "dormitory" or "Dormitory" in ob.get("name", ""):
                    style = "residential"
            if style in BUILDING_STYLES:
                wall, roof = BUILDING_STYLES[style]
            look = LOOK_BY_ID.get(oid) or ob.get("look")
            if look in LOOKS:
                style = look
                wall, roof = LOOKS[look]
            me = ob.data
            me.materials.clear()
            me.materials.append(_mat(f"{style}_wall", wall))
            me.materials.append(_mat(f"{style}_roof", roof))
            hope = oid in HOPE_IDS
            if hope:
                me.materials.append(_mat("hope_glass_wall", LOOKS["hope_glass"][0]))
            for poly in me.polygons:
                poly.material_index = 1 if poly.normal.z > 0.3 else 0
                if hope and poly.material_index == 0:
                    ang = math.degrees(math.atan2(poly.normal.y, poly.normal.x)) - GRID_ANGLE_DEG
                    off = abs((ang + 45) % 90 - 45)      # 0 when the wall is on the campus grid
                    if off > 8:
                        poly.material_index = 2
            ob["style"] = style


def _lawn():
    for ob in bpy.data.collections["Areas"].objects:
        if ob.get("kind") == "campus":
            ob.data.materials[0] = _mat("lawn", COLOURS["lawn"])
        if ob.get("kind") == "track":
            ob.data.materials[0] = _mat("track_run", COLOURS["track"])


def _paths():
    col = bpy.data.collections.get("Paths")
    if col:
        m = _mat("path_brick", PATH_COLOUR)
        for ob in col.objects:
            ob.data.materials[0] = m


def _pool():
    host = next((o for o in bpy.data.collections["Buildings"].objects if o.get("osm_id") == POOL["host"]), None)
    if not host:
        return
    # orientation from the host's longest top edge
    zt = max(v.co.z for v in host.data.vertices)
    top = [v.co for v in host.data.vertices if abs(v.co.z - zt) < 0.01]
    best, ang = 0, 0.0
    for e in host.data.edges:
        a, b = host.data.vertices[e.vertices[0]].co, host.data.vertices[e.vertices[1]].co
        if abs(a.z - zt) < 0.01 and abs(b.z - zt) < 0.01 and (a - b).length > best:
            best, ang = (a - b).length, math.atan2(b.y - a.y, b.x - a.x)
    w, h = POOL["size"]
    cx, cy = POOL["center"]
    ca, sa = math.cos(ang), math.sin(ang)
    corners = [(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)]
    verts = [(cx + x * ca - y * sa, cy + x * sa + y * ca, zt + 0.05) for x, y in corners]
    me = bpy.data.meshes.new("pool")
    me.from_pydata(verts, [], [(0, 1, 2, 3)])
    me.materials.append(_mat("pool", COLOURS["pool"]))
    ob = bpy.data.objects.new("area_pool", me)
    ob["kind"] = "pool"
    bpy.data.collections["Areas"].objects.link(ob)
    return ob, zt


def _extra_blocks(proj, data_dir):
    """Masses OSM doesn't have (data/extra_blocks.geojson, editable in QGIS): prisms, optional pyramid roof."""
    path = os.path.join(data_dir, "extra_blocks.geojson")
    out = []
    if not os.path.exists(path):
        return out
    with open(path, encoding="utf-8") as f:
        fc = json.load(f)
    col = bpy.data.collections["Buildings"]
    for feat in fc.get("features", []):
        g = feat.get("geometry") or {}
        if g.get("type") != "Polygon":
            continue
        pr = feat.get("properties") or {}
        ring = [proj(lon, lat) for lon, lat in g["coordinates"][0]]
        if ring[0] == ring[-1]:
            ring = ring[:-1]
        if _ring_area(ring) < 0:
            ring = ring[::-1]
        h = float(pr.get("height_m") or 10)
        z0 = float(pr.get("min_height_m") or 0)
        peak = pr.get("roof_peak_m")
        n = len(ring)
        verts = [(x, y, z0) for x, y in ring] + [(x, y, h) for x, y in ring]
        faces = [tuple(range(n - 1, -1, -1))]
        faces += [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
        if peak:
            cx, cy = sum(p[0] for p in ring) / n, sum(p[1] for p in ring) / n
            verts.append((cx, cy, float(peak)))
            faces += [(n + i, n + (i + 1) % n, 2 * n) for i in range(n)]
        else:
            faces.append(tuple(range(n, 2 * n)))
        me = bpy.data.meshes.new(pr.get("id", "extra"))
        me.from_pydata(verts, [], faces)
        me.validate()
        ob = bpy.data.objects.new("bldg_" + pr.get("id", "extra"), me)
        col.objects.link(ob)
        ob["osm_id"] = pr.get("id", "")
        ob["name"] = pr.get("name", "") or ""
        ob["height_m"] = float(peak or h)
        ob["height_source"] = "extra_blocks.geojson"
        ob["in_campus"] = True
        ob["look"] = pr.get("style", "")
        out.append(ring)
    return out


# ------------------------------------------------------------------ building D detail

def _grid_axes():
    a = math.radians(GRID_ANGLE_DEG)
    vt = Vector((math.cos(a), math.sin(a), 0.0))     # across D, roughly east
    vs = Vector((-math.sin(a), math.cos(a), 0.0))    # along D, roughly north
    return vt, vs


def _part(name, verts, faces, mat, host):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], faces)
    me.validate()
    me.materials.append(mat)
    ob = bpy.data.objects.new(name, me)
    _col("Building details").objects.link(ob)
    ob.parent = host                    # selecting D in a viewer selects all its parts
    return ob


def _hip(t0, t1, s0, s1, z, pitch, P):
    """Hipped roof over a grid rectangle; P(t, s, z) gives a world point. Returns verts, faces."""
    along_s = (s1 - s0) >= (t1 - t0)
    half = ((t1 - t0) if along_s else (s1 - s0)) / 2
    rise = half * math.tan(math.radians(pitch))
    if along_s:
        tm = (t0 + t1) / 2
        r0, r1 = (tm, s0 + half), (tm, s1 - half)
    else:
        sm = (s0 + s1) / 2
        r0, r1 = (t0 + half, sm), (t1 - half, sm)
    v = [P(t0, s0, z), P(t1, s0, z), P(t1, s1, z), P(t0, s1, z), P(*r0, z + rise), P(*r1, z + rise)]
    if along_s:
        faces = [(0, 1, 4), (1, 2, 5, 4), (2, 3, 5), (3, 0, 4, 5), (3, 2, 1, 0)]
    else:
        faces = [(0, 1, 5, 4), (1, 2, 5), (2, 3, 4, 5), (3, 0, 4), (3, 2, 1, 0)]
    return v, faces


def _prism(ring, z0, z1):
    n = len(ring)
    verts = [(x, y, z0) for x, y in ring] + [(x, y, z1) for x, y in ring]
    faces = [tuple(range(n - 1, -1, -1)), tuple(range(n, 2 * n))]
    faces += [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    return verts, faces


def _detail_d(feats, proj):
    """Roofs, tower, entrance, cornice and windows for D. Returns footprints of new parts (kept clear of trees)."""
    cfg = D_DETAIL
    host = next((o for o in bpy.data.collections["Buildings"].objects if o.get("osm_id") == cfg["host"]), None)
    if not host:
        return []
    me = host.data
    b = next((b for b in feats["buildings"] if b["osm_id"] == cfg["host"]), None)
    rings = _rings(b["rings"], proj) if b else None
    if not rings:
        return []
    ring = [Vector((x, y, 0.0)) for x, y in rings[0]]
    if (ring[0] - ring[-1]).length < 1e-6:
        ring = ring[:-1]
    if _ring_area([(v.x, v.y) for v in ring]) < 0:
        ring = ring[::-1]
    eave = max(v.z for v in (host.matrix_world @ w.co for w in me.vertices))
    vt, vs = _grid_axes()
    t_min = min(v.dot(vt) for v in ring)
    s_min = min(v.dot(vs) for v in ring)
    origin = vt * t_min + vs * s_min

    def P(t, s, z):
        p = origin + vt * t + vs * s
        return Vector((p.x, p.y, z))

    wall, roof = LOOKS["brick_green"]
    m_wall, m_roof = _mat("brick_green_wall", wall), _mat("brick_green_roof", roof)
    m_spire = _mat("brick_spire_roof", LOOKS["brick_spire"][1])
    m_trim, m_win = _mat("trim_white", TRIM_COLOUR), _mat("window_dark", WINDOW_COLOUR)
    o, pitch = cfg["overhang_m"], cfg["roof_pitch_deg"]
    cleared = []

    # cornice: the footprint pushed out a little, as a white band under the roof
    c = cfg["cornice_m"]
    n = len(ring)
    out = []
    for i in range(n):
        a, b, d = ring[i - 1], ring[i], ring[(i + 1) % n]
        e1, e2 = (b - a).normalized(), (d - b).normalized()
        n1, n2 = Vector((e1.y, -e1.x, 0)), Vector((e2.y, -e2.x, 0))
        m = (n1 + n2)
        m = m / max(m.length, 1e-6)
        k = 0.4 / max(m.dot(n1), 0.3)
        q = b + m * k
        out.append((q.x, q.y))
    v, f = _prism(out, eave - c, eave)
    _part("bldg_d_cornice", v, f, m_trim, host)

    # hipped roofs
    verts, faces = [], []
    for t0, t1, s0, s1 in cfg["roofs"]:
        v, f = _hip(t0 - o, t1 + o, s0 - o, s1 + o, eave, pitch, P)
        k = len(verts)
        verts += v
        faces += [tuple(i + k for i in face) for face in f]
    _part("bldg_d_roof", verts, faces, m_roof, host)

    # tower and spire
    tw = cfg["tower"]
    (t0, t1), (s0, s1) = tw["t"], tw["s"]
    top = eave + tw["above_eave_m"]
    base = [P(t0, s0, 0), P(t1, s0, 0), P(t1, s1, 0), P(t0, s1, 0)]
    v, f = _prism([(p.x, p.y) for p in base], 0, top)
    _part("bldg_d_tower", v, f, m_wall, host)
    v, f = _prism([(p.x, p.y) for p in (P(t0 - .4, s0 - .4, 0), P(t1 + .4, s0 - .4, 0), P(t1 + .4, s1 + .4, 0), P(t0 - .4, s1 + .4, 0))], top - .6, top)
    _part("bldg_d_tower_band", v, f, m_trim, host)
    tc, sc = (t0 + t1) / 2, (s0 + s1) / 2
    v = [P(t0 - .5, s0 - .5, top), P(t1 + .5, s0 - .5, top), P(t1 + .5, s1 + .5, top), P(t0 - .5, s1 + .5, top),
         P(tc, sc, top + tw["spire_m"])]
    _part("bldg_d_spire", v, [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4), (3, 2, 1, 0)], m_spire, host)
    cleared.append([(p.x, p.y) for p in base])

    # arched entrance: white frame standing out of the west face, dark arch opening on its front
    en = cfg["entrance"]
    sm, hw, h, fr, dp = en["s"], en["width_m"] / 2, en["height_m"], en["frame_m"], en["depth_m"]

    def arch(half, height, seg=10):
        spring = height - half
        pts = [(sm - half, 0.0), (sm + half, 0.0), (sm + half, spring)]
        pts += [(sm + half * math.cos(math.pi * i / seg), spring + half * math.sin(math.pi * i / seg)) for i in range(1, seg)]
        pts.append((sm - half, spring))
        return pts

    outer = arch(hw + fr, h + fr)
    k = len(outer)
    v = [P(0.0, s_, z_) for s_, z_ in outer] + [P(-dp, s_, z_) for s_, z_ in outer]
    f = [tuple(range(k)), tuple(range(2 * k - 1, k - 1, -1))] + [(i, (i + 1) % k, k + (i + 1) % k, k + i) for i in range(k)]
    _part("bldg_d_entrance", v, f, m_trim, host)
    inner = arch(hw, h)
    v = [P(-dp - 0.04, s_, z_ + 0.02) for s_, z_ in inner]
    _part("bldg_d_entrance_door", v, [tuple(range(len(inner) - 1, -1, -1))], m_win, host)
    pz = en.get("plaza_m", 12.0)   # keep trees off the approach to the arch
    cleared.append([(p.x, p.y) for p in (P(-dp - pz, sm - hw - fr, 0), P(0, sm - hw - fr, 0), P(0, sm + hw + fr, 0), P(-dp - pz, sm + hw + fr, 0))])

    # window rows on every wall long enough to hold them
    w = cfg["windows"]
    floors = max(1, round(eave / w["floor_m"]))
    verts, faces = [], []
    for i in range(n):
        a, b = ring[i], ring[(i + 1) % n]
        edge = b - a
        L = edge.length
        cnt = int((L - 1.5) // w["spacing_m"])
        if cnt < 1:
            continue
        e = edge / L
        nrm = Vector((e.y, -e.x, 0)) * 0.06          # outward (ring is counter-clockwise)
        start = (L - (cnt - 1) * w["spacing_m"]) / 2
        for fl in range(floors):
            z0 = fl * w["floor_m"] + w["sill_m"]
            for j in range(cnt):
                mid = a + e * (start + j * w["spacing_m"]) + nrm
                p0, p1 = mid - e * (w["w"] / 2), mid + e * (w["w"] / 2)
                kk = len(verts)
                verts += [Vector((p0.x, p0.y, z0)), Vector((p1.x, p1.y, z0)),
                          Vector((p1.x, p1.y, z0 + w["h"])), Vector((p0.x, p0.y, z0 + w["h"]))]
                faces.append((kk, kk + 1, kk + 2, kk + 3))
    if faces:
        _part("bldg_d_windows", verts, faces, m_win, host)

    ridge = eave + (cfg["roofs"][0][1] - cfg["roofs"][0][0]) / 2 * math.tan(math.radians(pitch))
    host["detail_top"] = ridge
    return cleared


def _ring_area(r):
    return sum(r[i][0] * r[(i + 1) % len(r)][1] - r[(i + 1) % len(r)][0] * r[i][1] for i in range(len(r))) / 2


def _trees(feats, proj, extra_rings=()):
    c_trees = _col("Trees")
    for ob in list(c_trees.objects):
        bpy.data.objects.remove(ob, do_unlink=True)

    allowed, blocked = [], []
    for a in feats["areas"]:
        if "rings" not in a:
            continue
        rings = _rings(a["rings"], proj)
        if not rings:
            continue
        if a["kind"] in ("campus", "grass", "garden"):
            allowed.append(rings[0])
        elif a["kind"] in ("parking", "track", "pitch", "sports", "pool", "water"):
            blocked.append(rings[0])

    segs = _SegIndex()
    foot = []
    for b in feats["buildings"]:
        rings = _rings(b["rings"], proj)
        if rings:
            foot.append((rings[0], _bbox(rings[0])))
            r = rings[0]
            for i in range(len(r)):
                segs.add(r[i], r[(i + 1) % len(r)], TREE_CLEARANCE_M)
    for r in extra_rings:
        foot.append((r, _bbox(r)))
        for i in range(len(r)):
            segs.add(r[i], r[(i + 1) % len(r)], TREE_CLEARANCE_M)
    for coll, key in ((feats["roads"], "width_m"), (feats["paths"], "width_m")):
        for r in coll:
            pts = [proj(*p) for p in r["coords"]]
            for a, b in zip(pts, pts[1:]):
                segs.add(a, b, r[key] / 2 + TREE_CLEARANCE_M * 0.6)
    pool = bpy.data.objects.get("area_pool")
    if pool:
        blocked.append([(v.co.x, v.co.y) for v in pool.data.vertices])

    # two crown shapes so the scatter doesn't look stamped
    meshes = []
    # rain trees: tall trunk, wide flattened canopy (the quad is shaded by these)
    for i, (crown_col, r) in enumerate((("crown_a", 6.5), ("crown_b", 5.2))):
        bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=True, segments=6, radius1=0.5, radius2=0.35, depth=5.5,
                              matrix=Matrix.Translation((0, 0, 2.75)))
        bmesh.ops.create_icosphere(bm, subdivisions=2, radius=r,
                                   matrix=Matrix.Translation((0, 0, 5.5 + r * 0.3)) @ Matrix.Diagonal((1, 1, 0.42, 1)))
        me = bpy.data.meshes.new(f"tree_{i}")
        bm.to_mesh(me)
        bm.free()
        me.materials.append(_mat("trunk", COLOURS["trunk"]))
        me.materials.append(_mat(crown_col, COLOURS[crown_col]))
        for p in me.polygons:
            p.material_index = 1 if p.center.z > 5.0 else 0
        meshes.append(me)

    rnd = random.Random(TREE_SEED)
    pts = [p for ring in allowed for p in ring]
    x0, y0, x1, y1 = _bbox(pts)
    s = TREE_SPACING_M
    n = 0
    y = y0
    while y < y1:
        x = x0
        while x < x1:
            p = (x + rnd.uniform(-0.45, 0.45) * s, y + rnd.uniform(-0.45, 0.45) * s)
            x += s
            if rnd.random() < 0.18:          # leave natural gaps
                continue
            if not any(_pip(p, r) for r in allowed) or any(_pip(p, r) for r in blocked):
                continue
            if any(bb[0] <= p[0] <= bb[2] and bb[1] <= p[1] <= bb[3] and _pip(p, r) for r, bb in foot):
                continue
            if segs.near(p):
                continue
            ob = bpy.data.objects.new(f"tree_{n:04d}", meshes[n % 2])
            ob.location = (p[0], p[1], 0)
            sc = rnd.uniform(0.8, 1.3)
            ob.scale = (sc, sc, sc)
            ob.rotation_euler.z = rnd.uniform(0, math.tau)
            c_trees.objects.link(ob)
            n += 1
        y += s
    return n


def fit_iso(cam, ring=None, margin=None):
    """Fit an orthographic camera around the campus (boundary + tallest building) at its current angle."""
    ring = ring or json.loads(bpy.context.scene.get("campus_ring", "[]"))
    margin = margin or FRAME_MARGIN
    bpy.context.view_layer.update()
    cam.data.shift_x = cam.data.shift_y = 0
    inv = cam.matrix_world.inverted()
    hmax = max((o.dimensions.z for o in bpy.data.collections["Buildings"].objects), default=20)
    xs, ys = [], []
    for (x, y) in ring:
        for z in (0, hmax):
            v = inv @ Vector((x, y, z))
            xs.append(v.x)
            ys.append(v.y)
    sc = bpy.context.scene
    aspect = sc.render.resolution_x / sc.render.resolution_y
    w, h = max(xs) - min(xs), max(ys) - min(ys)
    cam.data.ortho_scale = max(w, h * aspect) * margin
    cam.data.shift_x = ((max(xs) + min(xs)) / 2) / cam.data.ortho_scale
    cam.data.shift_y = ((max(ys) + min(ys)) / 2) / cam.data.ortho_scale


def set_view(azimuth_deg, elevation_deg=None):
    """Point Cam_Iso from `azimuth_deg` (0 = from north, 90 = from east, 180 = from south, 270 = from west)
    and optionally a new elevation (35.264 = true isometric, 90 = straight down), then refit the frame.
    By hand: rotate the Camera_Orbit empty. Z spins the view (Z = 180 - azimuth), X tilts it (X = 35.264 - elevation)."""
    orbit = bpy.data.objects["Camera_Orbit"]
    el = CAMERA_ELEVATION_DEG if elevation_deg is None else elevation_deg
    orbit.rotation_mode = "XYZ"
    orbit.rotation_euler = (math.radians(CAMERA_ELEVATION_DEG - el), 0.0, math.radians(180 - azimuth_deg))
    orbit["azimuth"], orbit["elevation"] = float(azimuth_deg), float(el)
    fit_iso(bpy.data.objects["Cam_Iso"])


def _frame_cameras(feats, proj, cam_iso, cam_top, target):
    campus = next((a for a in feats["areas"] if a["kind"] == "campus" and "rings" in a), None)
    ring = _rings(campus["rings"], proj)[0]
    x0, y0, x1, y1 = _bbox(ring)
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    target.location = (cx, cy, 0)

    az, el = math.radians(180), math.radians(CAMERA_ELEVATION_DEG)   # rig rest pose: due south
    dist = 1500
    cam_iso.location = (cx + dist * math.cos(el) * math.sin(az), cy + dist * math.cos(el) * math.cos(az), dist * math.sin(el))
    cam_iso.data.clip_end = dist * 3
    bpy.context.scene["campus_ring"] = json.dumps([list(p) for p in ring])
    # orbit rig: Cam_Iso is parented to the target empty, so rotating "Camera_Orbit" (Z) changes the angle
    target.name = "Camera_Orbit"
    target.empty_display_type, target.empty_display_size = "CIRCLE", 60
    bpy.context.view_layer.update()
    cam_iso.parent = target
    cam_iso.matrix_parent_inverse = target.matrix_world.inverted()
    bpy.context.scene.render.resolution_x, bpy.context.scene.render.resolution_y = 3840, 2160
    set_view(CAMERA_AZIMUTH_DEG)

    cam_top.location = (cx, cy, 500)
    cam_top.data.ortho_scale = max(x1 - x0, (y1 - y0) * 4 / 3) * FRAME_MARGIN
    return cx, cy


def _label(text, x, y, z, cam, col, size, name, colour="label_text"):
    cu = bpy.data.curves.new(name, "FONT")
    cu.body = text
    cu.size = size
    cu.align_x, cu.align_y = "CENTER", "CENTER"
    cu.extrude = 0.05
    cu.materials.append(_mat(colour, COLOURS[colour]))
    t = bpy.data.objects.new(name, cu)
    col.objects.link(t)
    con = t.constraints.new("COPY_ROTATION")   # keeps the label facing the camera at any angle
    con.target = cam
    bpy.context.view_layer.update()
    w, h = t.dimensions.x, size * 0.9
    pad = size * 0.45
    me = bpy.data.meshes.new(name + "_plate")
    hw, hh = w / 2 + pad, h / 2 + pad * 0.7
    me.from_pydata([(-hw, -hh, -0.3), (hw, -hh, -0.3), (hw, hh, -0.3), (-hw, hh, -0.3)], [], [(0, 1, 2, 3)])
    me.materials.append(_mat("label_plate", COLOURS["label_plate"]))
    plate = bpy.data.objects.new(name + "_plate", me)
    col.objects.link(plate)
    plate.parent = t
    t.visible_shadow = plate.visible_shadow = False   # labels float; they shouldn't cast shadows
    # lift along the camera's up axis so the label sits above the point, then place
    t.location = Vector((x, y, z))
    return t


def _labels(cam_iso):
    col = _col("Labels")
    for ob in list(col.objects):
        bpy.data.objects.remove(ob, do_unlink=True)
    bpy.context.view_layer.update()
    for ob in bpy.data.collections["Buildings"].objects:
        name = ob.get("name", "")
        if not name or name in LABEL_SKIP:
            continue
        vs = [ob.matrix_world @ v.co for v in ob.data.vertices]
        top = max(v.z for v in vs)
        roof = [v for v in vs if abs(v.z - top) < 0.01]
        x = sum(v.x for v in roof) / len(roof)
        y = sum(v.y for v in roof) / len(roof)
        top = max(top, ob.get("detail_top", 0.0))     # roofs added by a detail pass (D)
        size = LABEL_SIZE_M * (1.5 if len(name) <= 2 else 1.0)
        dx, dy = LABEL_OFFSETS.get(name, (0, 0))
        x, y = x + dx, y + dy
        _label(name, x, y, top + LABEL_GAP_M + size / 2, cam_iso, col, size, "label_" + name.lower().replace(" ", "_").replace(".", ""))
    for text, oid in AREA_LABELS:
        ob = next((o for o in bpy.data.collections["Areas"].objects if o.get("osm_id") == oid), None)
        if ob:
            vs = [v.co for v in ob.data.vertices]
            x, y = sum(v.x for v in vs) / len(vs), sum(v.y for v in vs) / len(vs)
            _label(text, x, y, 6, cam_iso, col, LABEL_SIZE_M * 0.85, "label_" + text.lower().replace(" ", "_").replace("&", "and"))
    for oid, text in CONTEXT_LABELS.items():
        ob = next((o for o in bpy.data.collections["Context buildings"].objects if o.get("osm_id") == oid), None)
        if ob:
            vs = [ob.matrix_world @ v.co for v in ob.data.vertices]
            top = max(v.z for v in vs)
            x, y = sum(v.x for v in vs) / len(vs), sum(v.y for v in vs) / len(vs)
            _label(text, x, y, top + LABEL_GAP_M + 3, cam_iso, col, LABEL_SIZE_M * 0.75,
                   "label_ctx_" + text.lower().replace(" ", "_"), "label_context")
    pool = bpy.data.objects.get("area_pool")
    if pool:
        vs = [v.co for v in pool.data.vertices]
        dx, dy = LABEL_OFFSETS.get("Pool", (0, 0))
        _label("Pool", sum(v.x for v in vs) / 4 + dx, sum(v.y for v in vs) / 4 + dy, vs[0].z + 7, cam_iso, col,
               LABEL_SIZE_M * 0.75, "label_pool")


def _pins(proj, data_dir):
    path = os.path.join(data_dir, "event_pins.geojson")
    col = _col("Event pins")
    for ob in list(col.objects):
        bpy.data.objects.remove(ob, do_unlink=True)
    if not os.path.exists(path):
        return 0
    with open(path, encoding="utf-8") as f:
        fc = json.load(f)
    n = 0
    for i, feat in enumerate(fc.get("features", [])):
        if (feat.get("geometry") or {}).get("type") != "Point":
            continue
        lon, lat = feat["geometry"]["coordinates"][:2]
        x, y = proj(lon, lat)
        props = feat.get("properties") or {}
        cat = props.get("category") or "info"
        bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=True, segments=12, radius1=0.0, radius2=2.2, depth=6,
                              matrix=Matrix.Translation((0, 0, 3)))
        bmesh.ops.create_uvsphere(bm, u_segments=16, v_segments=8, radius=3.2, matrix=Matrix.Translation((0, 0, 8)))
        me = bpy.data.meshes.new(f"pin_{i}")
        bm.to_mesh(me)
        bm.free()
        me.materials.append(_mat("pin_" + cat, PIN_COLOURS.get(cat, PIN_COLOURS["info"])))
        ob = bpy.data.objects.new(f"pin_{i:02d}_{cat}", me)
        ob.location = (x, y, 0)
        for k in ("name", "category", "event", "note"):
            ob[k] = props.get(k, "")
        col.objects.link(ob)
        n += 1
    return n


def _render_settings():
    sc = bpy.context.scene
    sh = sc.display.shading
    sh.light, sh.color_type = "FLAT", "MATERIAL"
    sh.show_cavity, sh.show_object_outline, sh.show_shadows = True, True, True
    sh.object_outline_color = (0.25, 0.27, 0.27)
    sh.shadow_intensity = 0.3
    sc.display.light_direction = LIGHT_DIRECTION
    sc.render.film_transparent = True

# ------------------------------------------------------------------ entry point

def dress(feats, proj, cam_iso, cam_top, target, data_dir):
    extra = _extra_blocks(proj, data_dir)
    _style_buildings()
    extra += _detail_d(feats, proj)
    _lawn()
    _paths()
    _pool()
    n_trees = _trees(feats, proj, extra)
    _frame_cameras(feats, proj, cam_iso, cam_top, target)
    _labels(cam_iso)
    n_pins = _pins(proj, data_dir)
    _render_settings()
    print(f"dressed: {len(extra)} extra blocks, {n_trees} trees, {n_pins} event pins")


def orient_labels(cam):
    """Turn every label to face `cam`. Call it before rendering from a different camera
    (build_campus_blender.py does this for Cam_Iso and Cam_Top)."""
    col = bpy.data.collections.get("Labels")
    if not col:
        return
    for ob in col.objects:
        for con in ob.constraints:
            if con.type == "COPY_ROTATION":
                con.target = cam
