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

TREE_SPACING_M = 10.0         # average gap between scattered trees; bigger = fewer trees
TREE_SEED = 7                 # change for a different (but repeatable) scatter
TREE_CLEARANCE_M = 3.0        # keep trees this far from buildings and road edges
TREE_TRUNK_M = 6.5            # clear trunk height of the rain trees

LABEL_SIZE_M = 9.0            # text height for building labels; single letters (B, D, F) get 1.5x
LABEL_GAP_M = 8.0             # how far a label floats above its roof
LABEL_SKIP = set()           # building names left unlabelled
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
# Building D in detail, from the drone and ground photos (REFERENCE, 12 Dec) and the old isometric map.
# Positions are in metres on the campus grid, measured from the south-west corner of D's OSM footprint:
# t runs east (across D), s runs north (along D).
# D's footprint: main block t 2.9-31.1, s 0-66.9; west bay (facing the quad) t 0-2.9, s 29.7-53.4;
# east bay t 31.1-37.9, s 31.3-44.9. The walls come from OSM and heights.csv (levels); this adds what sits on them.
D_DETAIL = {
    "host": "w661054037",
    "roof_pitch_deg": 24,       # low green hips (drone photos)
    "overhang_m": 0.9,
    # hipped green roofs: (t0, t1, s0, s1); the ridge runs along the longer side
    "roofs": [(2.9, 31.1, 0.0, 66.9),        # main block
              (0.0, 15.0, 29.7, 44.5)],      # small cross hip over the arch bay, south of the tower
    # brick tower at the north end of the projecting west bay, flush with its front, rising two storeys
    # above the eaves, with twin arched windows and a steep dark spire (drone photo 0212, ground photo of the front)
    "tower": {"t": (-0.7, 8.9), "s": (44.5, 53.4), "above_eave_m": 8.0, "spire_m": 13.0},
    # big white arch on the west face (t = 0), "With God all things are possible"
    "entrance": {"s": 38.5, "width_m": 8.0, "height_m": 9.0, "depth_m": 1.2, "frame_m": 1.0},
    # flat-topped brick block on the east side (plant room on top), up to about the ridge (aerial photo from the track)
    "east_block": {"t": (28.0, 37.9), "s": (31.3, 44.9), "above_eave_m": 6.0},
    "top_storey_m": 3.8,       # the top floor is white all round
    "cornice_m": 0.7,          # white band under the eaves
    "windows": {"spacing_m": 4.4, "w": 2.6, "h": 2.0, "sill_m": 0.9, "floor_m": 3.8, "frame_m": 0.18,
                "ground_sill_m": 0.5, "ground_h": 2.9},   # wide white-framed windows, tall ones on the ground floor
}
TRIM_COLOUR = (244, 240, 232)      # white stone trim: cornice, entrance arch
WINDOW_COLOUR = (72, 84, 92)
PATH_COLOUR = (190, 128, 108)  # brick pavers on campus footpaths
# data/garden.geojson (paths, plazas, gazebos, monument, flags, sign walls; editable in QGIS)
GARDEN_COLOURS = {
    "paving":      (196, 150, 128),   # forecourt ring
    "herringbone": (186, 112, 92),    # bazaar plaza
    "promenade":   (200, 120, 100),   # red pavers with grey bands
    "parking":     (207, 207, 203),   # car park asphalt, same as the OSM car parks
    "wood":        (120, 84, 60),     # gazebo posts and deck
    "shingle":     (92, 70, 58),      # gazebo roofs
    "gold":        (210, 176, 104),   # monument columns
    "bronze":      (70, 62, 54),      # eagle
    "pebbles":     (240, 238, 232),
    "sign_black":  (40, 42, 44),
    "concrete":    (200, 198, 192),
    "flagpole":    (225, 225, 225),
    "thatch":      (122, 96, 70),     # thatched gazebo roof
    "brick_base":  (176, 96, 80),
    "lamp":        (34, 36, 38),      # black garden lamp posts
    "lamp_glass":  (250, 244, 220),
    "bench":       (150, 150, 146),
    "bed":         (96, 60, 110),     # purple planting
}
GARDEN_LAMP_SPACING_M = 16.0       # black lamp posts along garden paths (0 = none)
GARDEN_BENCH_SPACING_M = 30.0      # benches along garden paths (0 = none)
FLAG_COLOURS = [(200, 40, 50), (240, 200, 40), (30, 90, 170), (40, 140, 80), (240, 240, 240), (230, 120, 30)]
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


# The running track is drawn as an exact stadium (two straights joined by half circles) instead of the
# hand-traced OSM outline. Centre, direction and sizes fitted to the OSM track and checked on satellite.
TRACK = {"centre": (132.5, 3.0), "axis_deg": 71.0, "straight_m": 82.0, "outer_r": 47.8, "inner_r": 37.3, "seg": 48}


def _stadium(r, cfg=TRACK):
    cx, cy = cfg["centre"]
    a = math.radians(cfg["axis_deg"])
    u, v = (math.cos(a), math.sin(a)), (-math.sin(a), math.cos(a))
    h, n = cfg["straight_m"] / 2, cfg["seg"]
    pts = []
    for end, a0 in ((1, -90.0), (-1, 90.0)):
        for i in range(n + 1):
            ang = math.radians(a0 + 180.0 * i / n)
            du, dv = end * h + r * math.cos(ang), r * math.sin(ang)
            pts.append((cx + du * u[0] + dv * v[0], cy + du * u[1] + dv * v[1]))
    return pts


def _track():
    col = bpy.data.collections["Areas"]
    cx, cy = TRACK["centre"]
    outer, inner = _stadium(TRACK["outer_r"]), _stadium(TRACK["inner_r"])
    n = len(outer)
    for ob in col.objects:
        kind = ob.get("kind")
        if kind not in ("track", "pitch"):
            continue
        ws = [ob.matrix_world @ w.co for w in ob.data.vertices]
        mx, my = sum(w.x for w in ws) / len(ws), sum(w.y for w in ws) / len(ws)
        if math.hypot(mx - cx, my - cy) > TRACK["inner_r"]:
            continue                      # another court or pitch
        z = max(w.z for w in ws)
        if kind == "track":
            verts = [(x, y, 0) for x, y in outer] + [(x, y, z) for x, y in outer] + [(x, y, z) for x, y in inner]
            faces = [(n + i, n + (i + 1) % n, 2 * n + (i + 1) % n, 2 * n + i) for i in range(n)]
            faces += [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
        else:
            verts, faces = _prism(inner, 0, z)
        mats = list(ob.data.materials)
        me = bpy.data.meshes.new(ob.data.name + "_stadium")
        me.from_pydata([(x - ob.location.x, y - ob.location.y, zz - ob.location.z) for x, y, zz in verts], [], faces)
        for m in mats:
            me.materials.append(m)
        ob.data = me
    return [_stadium(TRACK["outer_r"] + 2.0)]      # keep trees off the track


def _ribbon(pts, w, z, closed=False):
    """Flat strip of width w along a polyline (x, y) at height z."""
    n = len(pts)
    verts, faces = [], []
    for i, (x, y) in enumerate(pts):
        a = pts[i - 1] if (i > 0 or closed) else pts[i]
        b = pts[(i + 1) % n] if (i < n - 1 or closed) else pts[i]
        dx, dy = b[0] - a[0], b[1] - a[1]
        L = math.hypot(dx, dy) or 1.0
        nx, ny = -dy / L * w / 2, dx / L * w / 2
        verts += [(x + nx, y + ny, z), (x - nx, y - ny, z)]
    for i in range(n if closed else n - 1):
        j = (i + 1) % n
        faces.append((2 * i, 2 * j, 2 * j + 1, 2 * i + 1))
    return verts, faces


def _field_markings():
    """Lane lines on the track, football pitch lines and goals on the field (white)."""
    col = _col("Sports details")
    for ob in list(col.objects):
        bpy.data.objects.remove(ob, do_unlink=True)
    white = _mat("line_white", (246, 246, 240))
    verts, faces = [], []

    def add(v, f):
        k = len(verts)
        verts.extend(v)
        faces.extend(tuple(i + k for i in face) for face in f)

    z_track, z_field = 0.10, 0.12
    lanes = 6
    for i in range(lanes + 1):
        r = TRACK["inner_r"] + 0.3 + i * (TRACK["outer_r"] - TRACK["inner_r"] - 0.6) / lanes
        add(*_ribbon(_stadium(r), 0.18, z_track, closed=True))
    cx, cy = TRACK["centre"]
    a = math.radians(TRACK["axis_deg"])
    u, v = (math.cos(a), math.sin(a)), (-math.sin(a), math.cos(a))
    P = lambda s, t: (cx + s * u[0] + t * v[0], cy + s * u[1] + t * v[1])
    L, W = 100.0, 64.0
    def rect(s0, s1, t0, t1):
        add(*_ribbon([P(s0, t0), P(s1, t0), P(s1, t1), P(s0, t1)], 0.2, z_field, closed=True))
    rect(-L / 2, L / 2, -W / 2, W / 2)
    add(*_ribbon([P(0, -W / 2), P(0, W / 2)], 0.2, z_field))
    add(*_ribbon([P(9.15 * math.cos(math.tau * i / 40), 9.15 * math.sin(math.tau * i / 40)) for i in range(40)], 0.2, z_field, closed=True))
    for e in (-1, 1):
        rect(e * L / 2, e * (L / 2 - 16.5), -20.15, 20.15)
        rect(e * L / 2, e * (L / 2 - 5.5), -9.16, 9.16)
    me = bpy.data.meshes.new("field_lines")
    me.from_pydata(verts, [], faces)
    me.materials.append(white)
    ob = bpy.data.objects.new("field_lines", me)
    col.objects.link(ob)
    # goals: two posts and a crossbar at each end
    gv, gf = [], []
    for e in (-1, 1):
        for t in (-3.66, 3.66):
            x, y = P(e * L / 2, t)
            v_, f_ = _prism([(x - .08, y - .08), (x + .08, y - .08), (x + .08, y + .08), (x - .08, y + .08)], 0, 2.44)
            k = len(gv); gv += v_; gf += [tuple(i + k for i in f) for f in f_]
        (x0, y0), (x1, y1) = P(e * L / 2, -3.66), P(e * L / 2, 3.66)
        k = len(gv)
        gv += [(x0, y0, 2.36), (x1, y1, 2.36), (x1, y1, 2.52), (x0, y0, 2.52)]
        gf += [(k, k + 1, k + 2, k + 3)]
    me = bpy.data.meshes.new("field_goals")
    me.from_pydata(gv, [], gf)
    me.materials.append(white)
    ob = bpy.data.objects.new("field_goals", me)
    col.objects.link(ob)


def _stand_canopy():
    """Row of white membrane barrel vaults on top of the Soccer Stand (drone photo of the stand)."""
    host = next((o for o in bpy.data.collections["Buildings"].objects if o.get("osm_id") == "w661054032"), None)
    if not host:
        return
    ws = [host.matrix_world @ v.co for v in host.data.vertices]
    top = max(w.z for w in ws)
    pts = [(w.x, w.y) for w in ws if abs(w.z - top) < 0.01]
    best = None
    for i in range(len(pts)):
        for j in range(i + 1, len(pts)):
            ang = math.atan2(pts[j][1] - pts[i][1], pts[j][0] - pts[i][0])
            ca, sa = math.cos(ang), math.sin(ang)
            ss = [x * ca + y * sa for x, y in pts]
            ts = [-x * sa + y * ca for x, y in pts]
            area = (max(ss) - min(ss)) * (max(ts) - min(ts))
            if best is None or area < best[0]:
                best = (area, ang, min(ss), max(ss), min(ts), max(ts))
    _, ang, s0, s1, t0, t1 = best
    if s1 - s0 < t1 - t0:
        ang += math.pi / 2
        ca, sa = math.cos(ang), math.sin(ang)
        ss = [x * ca + y * sa for x, y in pts]; ts = [-x * sa + y * ca for x, y in pts]
        s0, s1, t0, t1 = min(ss), max(ss), min(ts), max(ts)
    ca, sa = math.cos(ang), math.sin(ang)
    W = lambda s, t, z: (s * ca - t * sa, s * sa + t * ca, z)
    n_bays = max(1, round((s1 - s0) / 8.5))
    bay = (s1 - s0) / n_bays
    rise, seg = 1.8, 10
    verts, faces = [], []
    for b in range(n_bays):
        k0 = len(verts)
        for k in range(seg + 1):
            s = s0 + b * bay + bay * k / seg
            z = top + 0.6 + rise * math.sin(math.pi * k / seg)
            verts += [W(s, t0 - 1.0, z), W(s, t1 + 1.0, z)]
        for k in range(seg):
            i = k0 + 2 * k
            faces.append((i, i + 2, i + 3, i + 1))
        # masts between bays
    for b in range(n_bays + 1):
        s = s0 + b * bay
        for t in (t0 - 1.0, t1 + 1.0):
            x, y, _ = W(s, t, 0)
            v_, f_ = _prism([(x - .15, y - .15), (x + .15, y - .15), (x + .15, y + .15), (x - .15, y + .15)], top, top + rise + 1.6)
            k = len(verts); verts += v_; faces += [tuple(i + k for i in f) for f in f_]
    _part("bldg_stand_canopy", verts, faces, _mat("membrane_white", (248, 248, 244)), host)
    host["detail_top"] = top + rise + 1.6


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
    # "replaces": an OSM building id whose outline is wrong (e.g. two buildings drawn as one); it is removed
    gone = {(f.get("properties") or {}).get("replaces") for f in fc.get("features", [])} - {None, ""}
    for ob in list(col.objects):
        if ob.get("osm_id") in gone:
            bpy.data.objects.remove(ob, do_unlink=True)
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


PADDOCK_SLAB = {"id": "paddock", "overhang_m": 1.8, "thick_m": 1.3}   # white roof slab overhanging the glass band
PADDOCK_SIGN = {"id": "paddock", "near": "e", "width_m": 15.0, "z0_m": 3.4, "z1_m": 8.6, "depth_m": 2.4}   # "UPH Global Campus" panel on the facade, between the ground floor and the roof slab (walk video 15 Dec)
E_SIGN = {"id": "e", "toward": "paddock", "from_end_m": 10.0, "width_m": 13.2, "height_m": 2.4, "post_m": 1.4}   # official logo, 5.5:1   # "UPH College" sign on E's roof


def _offset(ring, d):
    """Grow a counter-clockwise ring outwards by d metres (mitred corners)."""
    n, out = len(ring), []
    for i in range(n):
        a_, b_, c_ = (Vector((*ring[k], 0)) for k in (i - 1, i, (i + 1) % n))
        e1, e2 = (b_ - a_).normalized(), (c_ - b_).normalized()
        n1, n2 = Vector((e1.y, -e1.x, 0)), Vector((e2.y, -e2.x, 0))
        m = n1 + n2
        m = m / max(m.length, 1e-6)
        q = b_ + m * (d / max(m.dot(n1), 0.3))
        out.append((q.x, q.y))
    return out


def _street_details(proj, data_dir):
    """Paddock's overhanging roof slab and the sign on E, from the street-view photos."""
    with open(os.path.join(data_dir, "extra_blocks.geojson"), encoding="utf-8") as f:
        fc = json.load(f)
    rings, tops = {}, {}
    for feat in fc.get("features", []):
        pr = feat.get("properties") or {}
        g = feat.get("geometry") or {}
        if g.get("type") != "Polygon":
            continue
        r = [proj(lon, lat) for lon, lat in g["coordinates"][0]]
        if r[0] == r[-1]:
            r = r[:-1]
        rings[pr.get("id")] = r if _ring_area(r) > 0 else r[::-1]
        tops[pr.get("id")] = float(pr.get("height_m") or 10)
    white = _mat("trim_white", TRIM_COLOUR)
    cfg = PADDOCK_SLAB
    host = bpy.data.objects.get("bldg_" + cfg["id"])
    if host and cfg["id"] in rings:
        h = tops[cfg["id"]]
        v, f = _prism(_offset(rings[cfg["id"]], cfg["overhang_m"]), h - cfg["thick_m"], h + 0.2)
        _part("bldg_paddock_slab", v, f, white, host)
    cfg = PADDOCK_SIGN
    host = bpy.data.objects.get("bldg_" + cfg["id"])
    if host and cfg["id"] in rings and cfg["near"] in rings:
        r = rings[cfg["id"]]
        e = rings[cfg["near"]]
        ce = Vector((sum(x for x, _ in e) / len(e), sum(y for _, y in e) / len(e), 0))
        # the street side of Paddock: the longest edge facing grid-north (the toll road); the panel sits opposite E
        away = _grid_axes()[1]
        best = None
        for i in range(len(r)):
            a, b = Vector((*r[i], 0)), Vector((*r[(i + 1) % len(r)], 0))
            d = b - a
            if d.length < 1e-3 or Vector((d.y, -d.x, 0)).normalized().dot(away) < 0.5:
                continue
            t = max(0.1, min(0.9, (ce - a).dot(d) / d.length_squared))
            if best is None or d.length > best[0]:
                best = (d.length, a + d * t, d.normalized())
        if best:
            _, foot, along = best
            out = Vector((along.y, -along.x, 0))          # rings are counter-clockwise: right of the edge is outside
            half = along * (cfg["width_m"] / 2)
            q0, q1 = foot - out * 0.3, foot + out * cfg["depth_m"]
            quad = [(q0 - half).to_2d(), (q0 + half).to_2d(), (q1 + half).to_2d(), (q1 - half).to_2d()]
            quad = [tuple(q) for q in quad]
            if _ring_area(quad) < 0:
                quad = quad[::-1]
            v, f = _prism(quad, cfg["z0_m"], cfg["z1_m"])
            _part("bldg_paddock_sign", v, f, _mat("sign_global", (52, 50, 48)), host)
    cfg = E_SIGN
    host = bpy.data.objects.get("bldg_" + cfg["id"])
    if host and cfg["id"] in rings and cfg["toward"] in rings:
        r, h = rings[cfg["id"]], tops[cfg["id"]]
        vt, vs = _grid_axes()
        ts = [Vector((x, y, 0)).dot(vt) for x, y in r]
        ss = [Vector((x, y, 0)).dot(vs) for x, y in r]
        face = vs                                   # towards the toll road (drone photo 13 Dec)
        p = vt * (max(ts) - cfg["from_end_m"]) + vs * (max(ss) - 2.0)
        side = Vector((-face.y, face.x, 0)) * (cfg["width_m"] / 2)
        th = face * 0.15
        z0, z1 = h + cfg["post_m"], h + cfg["post_m"] + cfg["height_m"]
        quad = [(p - side - th).to_2d(), (p + side - th).to_2d(), (p + side + th).to_2d(), (p - side + th).to_2d()]
        quad = [tuple(q) for q in quad]
        if _ring_area(quad) < 0:
            quad = quad[::-1]
        v, f = _prism(quad, z0, z1)
        _part("bldg_e_sign", v, f, _mat("logo_e", (0, 94, 98)), host)
        for k in (-0.8, 0.8):
            q = p + side * k
            v, f = _prism([(q.x - .15, q.y - .15), (q.x + .15, q.y - .15), (q.x + .15, q.y + .15), (q.x - .15, q.y + .15)], h, z0)
            _part("bldg_e_sign_post", v, f, _mat("garden_flagpole", GARDEN_COLOURS["flagpole"]), host)


# Gym between the Basketball Court and the pool (walk video 15 Dec, 6:24-7:45; user sketch and court photo 15 Dec):
# two curved brick wings on white stilts, joined at a narrow waist, and a taller block joining them to the Annex.
# The open ground floor is the underpass from the pool to the court. Grid (t, s).
GYM = {"t_east": 1.2, "t_south_face": -0.5, "t_north_corner": 1.2, "t_north_end": -1.0, "t_block_face": -2.5,
       "t_west": -13.0, "bow_m": 3.0, "s0": 108.0, "s_joint": 127.5, "s_block": 141.0, "s1": 154.3,
       "waist": (-2.0, 3.0, 1.0),          # pool-side notch at the joint: depth t, half-width s, chamfer
       "t_block_west": -14.5, "stilts_m": 3.6, "top_m": 8.4, "block_top_m": 12.8, "bay_m": 6.0,
       "core": (-6.5, -1.0, 146.0, 153.5)}   # enclosed rooms at the north end (stairs, vending machines)


def _inside(pt, ring):
    x, y = pt
    c = False
    for i in range(len(ring)):
        (x1, y1), (x2, y2) = ring[i - 1], ring[i]
        if (y1 > y) != (y2 > y) and x < x1 + (y - y1) * (x2 - x1) / (y2 - y1):
            c = not c
    return c


COLLEGE_WALL = {"length_m": 13.0, "height_m": 3.2, "from_north_m": 4.5,   # along the court's west edge, facing MYC (user sketch 15 Dec)
                "stair_m": 7.4, "stair_w": 2.4, "rise_m": 4.0}                  # stairs to E1: rising north from the wall's end
LOBBY = {"depth_m": 4.4, "height_m": 3.3, "bays": 3}   # glass front under the top of the stairs and the landing (walk video 3:24-3:51)
CANOPIES = []   # free-standing glass canopies on white posts: {"pts": [(x, y), ...], "width_m", "z_m"}


def _gym():
    """UPH College's gym: brick wings on white stilts between the court and the pool, open underneath."""
    cfg = GYM
    vt, vs = _grid_axes()
    P = lambda t, s_: tuple((vt * t + vs * s_).to_2d())
    te, tw, bow, s0, sj, sb, s1 = cfg["t_east"], cfg["t_west"], cfg["bow_m"], cfg["s0"], cfg["s_joint"], cfg["s_block"], cfg["s1"]
    wd, wh, wc = cfg["waist"]
    tbw = cfg["t_block_west"]

    def wing_west(sa, sb_, n=8):            # court face of one wing: bowed out towards the court, from sb_ down to sa
        out = []
        for i in range(n + 1):
            s_ = sb_ - (sb_ - sa) * i / n
            u = (s_ - (sa + sb_) / 2) / ((sb_ - sa) / 2)
            out.append((tw - bow * (1 - u * u), s_))
        return out
    # pool side (pool photo 15 Dec): the south wing is straight; at the waist an angled face steps out to the
    # north wing's front corner, whose face then curves back; the block behind is set back again
    ts_, tn, tc, tblk = cfg["t_south_face"], cfg["t_north_corner"], cfg["t_north_end"], cfg["t_block_face"]
    east_low = [(ts_, s0), (ts_, sj - 1.0), (ts_ - 1.0, sj), (tn, sj + 2.5)]
    for i in range(1, 7):
        s_ = sj + 2.5 + (sb - sj - 2.5) * i / 6
        east_low.append((tn - (tn - tc) * ((s_ - sj - 2.5) / (sb - sj - 2.5)) ** 2, s_))
    low = east_low + [(tbw, sb)] + wing_west(sj, sb)[1:] + wing_west(s0, sj)[1:]
    block = [(tblk, sb), (tblk, s1), (tbw, s1), (tbw, sb)]
    rings = []
    for g in (low, block):
        r = [P(t, s_) for t, s_ in g]
        rings.append(r if _ring_area(r) > 0 else r[::-1])
    ring_low, ring_block = rings
    z0, z1, zb = cfg["stilts_m"], cfg["top_m"], cfg["block_top_m"]
    v1, f1 = _prism(ring_low, z0, z1)
    v2, f2 = _prism(ring_block, z0, zb)
    k = len(v1)
    me = bpy.data.meshes.new("bldg_gym")
    me.from_pydata(v1 + v2, [], f1 + [tuple(i + k for i in fc) for fc in f2])
    me.validate()
    me.materials.append(_mat("gym_wall", LOOKS["brick_green"][0]))
    ob = bpy.data.objects.new("bldg_gym", me)
    bpy.data.collections["Buildings"].objects.link(ob)
    ob["osm_id"], ob["name"], ob["height_m"], ob["in_campus"] = "gym", "Gym", zb, True
    ob["height_source"] = "estimate (walk video, court photo)"
    white = _mat("trim_white", TRIM_COLOUR)

    def merge(parts):
        V, F = [], []
        for v, f in parts:
            kk = len(V)
            V += list(v)
            F += [tuple(i + kk for i in fc) for fc in f]
        return V, F
    _part("bldg_gym_trim", *merge([_prism(_offset(ring_low, 0.35), z1 - 0.5, z1 + 0.3),
                                   _prism(_offset(ring_block, 0.35), zb - 0.5, zb + 0.3)]), white, ob)
    _part("bldg_gym_slab", *merge([_prism(_offset(r, 0.2), z0 - 0.5, z0) for r in rings]), white, ob)
    _part("bldg_gym_underpass_floor", *merge([_prism(r, 0.0, 0.08) for r in rings]), _mat("canopy_tiles", (176, 176, 170)), ob)

    # white columns: at the corners and on a grid inside
    cols = [p for p in low + block]
    kk = max(2, round((s1 - s0) / cfg["bay_m"]))
    for i in range(kk + 1):
        s_ = s0 + 0.7 + (s1 - s0 - 1.4) * i / kk
        for t in (ts_ - 0.7, -3.5, -8.5, -12.5, tbw + 0.7):
            q = P(t, s_)
            if any(_inside(q, r) for r in rings) and all(_inside(P(t + dt, s_ + ds), ring_low) or _inside(P(t + dt, s_ + ds), ring_block)
                                                          for dt, ds in ((0.5, 0), (-0.5, 0), (0, 0.5), (0, -0.5))):
                cols.append((t, s_))
    vv, ff = [], []
    for t, s_ in cols:
        x, y = P(t, s_)
        pv, pf = _prism([(x - .3, y - .3), (x + .3, y - .3), (x + .3, y + .3), (x - .3, y + .3)], 0, z0 - 0.5)
        n0 = len(vv)
        vv += pv
        ff += [tuple(j + n0 for j in face) for face in pf]
    _part("bldg_gym_stilts", vv, ff, white, ob)
    # low brick wall with a black railing along the pool side, open at the waist (the way through)
    bv, bf, rv, rf = [], [], [], []
    segs = [((ts_ - 0.1, s0 + 1.0), (ts_ - 0.1, sj - 1.5))]          # open at the waist (the way through)
    segs += [((a[0] - 0.1, a[1]), (b[0] - 0.1, b[1])) for a, b in zip(east_low[3:], east_low[4:])]
    for (ta_, sa), (tb_, sb_) in segs:
        a_, b_ = vt * ta_ + vs * sa, vt * tb_ + vs * sb_
        d = (b_ - a_).normalized()
        nrm = Vector((-d.y, d.x, 0)) * 0.12
        q = [tuple((a_ - nrm).to_2d()), tuple((b_ - nrm).to_2d()), tuple((b_ + nrm).to_2d()), tuple((a_ + nrm).to_2d())]
        if _ring_area(q) < 0:
            q = q[::-1]
        for lst_v, lst_f, (za, zb_) in ((bv, bf, (0, 0.6)), (rv, rf, (1.05, 1.12))):
            pv, pf = _prism(q, za, zb_)
            n0 = len(lst_v)
            lst_v += pv
            lst_f += [tuple(j + n0 for j in face) for face in pf]
    _part("bldg_gym_low_wall", bv, bf, _mat("brick_green_wall", LOOKS["brick_green"][0]), ob)
    _part("bldg_gym_railing", rv, rf, _mat("railing_black", (30, 30, 30)), ob)
    ta, tb, sa, sb_ = cfg["core"]
    q = [P(ta, sa), P(tb, sa), P(tb, sb_), P(ta, sb_)]
    if _ring_area(q) < 0:
        q = q[::-1]
    v, f = _prism(q, 0, z0 - 0.5)
    _part("bldg_gym_core", v, f, white, ob)
    return rings


ANNEX_CANOPY = {"id": "x_8floor", "z_wall_m": 11.6, "z_edge_m": 11.0, "out_m": 5.5, "from_t": -2.5, "bay_m": 6.0}
# metal canopy cantilevered from the Annex's pool face above its two open corridor floors (pool photos 15 Dec)


def _annex_canopy():
    cfg = ANNEX_CANOPY
    host = bpy.data.objects.get("bldg_" + cfg["id"])
    if not host:
        return []
    vt, vs = _grid_axes()
    pts = [host.matrix_world @ v.co for v in host.data.vertices]
    t0, t1 = max(min(p.dot(vt) for p in pts), cfg["from_t"]), max(p.dot(vt) for p in pts) - 0.5
    sw = min(p.dot(vs) for p in pts)
    se = sw - cfg["out_m"]
    P = lambda t, s_, z: tuple((vt * t + vs * s_).to_2d()) + (z,)
    zw, ze = cfg["z_wall_m"], cfg["z_edge_m"]
    v = [P(t0, sw, zw), P(t1, sw, zw), P(t1, se, ze), P(t0, se, ze)]
    v += [(x, y, z + 0.2) for x, y, z in v]
    f = [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    _part("bldg_annex_canopy", v, f, _mat("court_hall_roof", LOOKS["court_hall"][1]), host)
    # diagonal struts from the wall up to the roof edge
    sv, sf = [], []
    n = max(1, round((t1 - t0) / cfg["bay_m"]))
    for i in range(n + 1):
        t = t0 + 0.3 + (t1 - t0 - 0.6) * i / n
        a, b = Vector(P(t, sw, zw - 2.6)), Vector(P(t, se + 0.3, ze))
        d = (b - a).normalized()
        side = Vector(P(t + 0.12, sw, 0)) - Vector(P(t, sw, 0))
        up = d.cross(side).normalized() * 0.12
        k = len(sv)
        sv += [tuple(a - side - up), tuple(a + side - up), tuple(a + side + up), tuple(a - side + up),
               tuple(b - side - up), tuple(b + side - up), tuple(b + side + up), tuple(b - side + up)]
        sf += [tuple(k + j for j in fc) for fc in [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]]
    _part("bldg_annex_canopy_struts", sv, sf, _mat("trim_white", TRIM_COLOUR), host)
    return []


def _college_wall():
    """Brick wall with the UPH College logo on the court's west edge facing MYC, the stairs up to E1 beyond its
    north end and the lobby doors on E's south face (user sketch 15 Dec; walk video 3:06-3:51)."""
    cfg, host = COLLEGE_WALL, _host(COURT["host"])
    if not host:
        return []
    vt, vs = _grid_axes()
    pts = [Vector(((host.matrix_world @ v.co).x, (host.matrix_world @ v.co).y, 0)) for v in host.data.vertices]
    t0 = min(p.dot(vt) for p in pts)
    s1 = max(p.dot(vs) for p in pts)
    P = lambda tt, ss: tuple((vt * tt + vs * ss).to_2d())
    def rect(ta_, tb_, sa_, sb_):
        r = [P(ta_, sa_), P(tb_, sa_), P(tb_, sb_), P(ta_, sb_)]
        return r if _ring_area(r) > 0 else r[::-1]
    def add(lv, lf, vf):
        v_, f_ = vf; k = len(lv); lv.extend(v_); lf.extend(tuple(i + k for i in fc) for fc in f_)
    white, black = _mat("trim_white", TRIM_COLOUR), _mat("railing_black", (30, 30, 30))

    # the wall: along s on the court's west edge, the logo on its west face
    t = t0 - 0.6
    sb = s1 - cfg["from_north_m"]
    sa = sb - cfg["length_m"]
    ring = rect(t - 0.2, t + 0.2, sa, sb)
    v, f = _prism(ring, 0, cfg["height_m"])
    _part("bldg_college_wall", v, f, _mat("brick_green_wall", LOOKS["brick_green"][0]), host)
    v, f = _prism(_offset(ring, 0.1), cfg["height_m"], cfg["height_m"] + 0.25)
    _part("bldg_college_wall_cap", v, f, white, host)
    v, f = _prism(rect(t - 0.35, t - 0.2, sa + 1.0, sb - 1.0), 0.9, 2.9)   # 11 x 2 m: the logo's proportions
    _part("bldg_college_sign", v, f, _mat("logo_college", (0, 94, 98)), host)

    # stairs to E1 (walk video 3:24-3:48, user photos 15 Dec): just west of the wall line, rising north from the
    # wall's end; solid white side wall on the MYC side, black handrail on the court side; landing at E1 in front
    # of a wood-slat wall carrying the logo
    eo = bpy.data.objects.get("bldg_e")
    epts = [eo.matrix_world @ v.co for v in eo.data.vertices] if eo else []
    s_e = min(p.dot(vs) for p in epts) if epts else sb + cfg["stair_m"] + 3
    L, Wd, H, n = cfg["stair_m"], cfg["stair_w"], cfg["rise_m"], 22
    te_ = t - 0.2                                 # stair's east edge = the wall's west face
    tw_ = te_ - Wd
    s_a = sb + 0.2
    s_top = s_a + L
    lc = LOBBY
    zl = lc["height_m"]
    s_glass = s_a + L * (zl + 0.3) / H            # from here the stair is high enough for the lobby's glass front
    sv, sf, wv, wf, rv, rf = [], [], [], [], [], []
    for i in range(n):
        lo, hi = s_a + L * i / n, s_a + L * (i + 1) / n
        z = H * (i + 1) / n
        add(sv, sf, _prism(rect(tw_, te_, lo, hi), z - 0.12, z))
        # MYC side: a solid white wall, from the ground where the stair is low, above the lobby's fascia further up
        add(wv, wf, _prism(rect(tw_ - 0.15, tw_, lo, hi), 0 if hi <= s_glass else zl, z + 1.0))
        add(wv, wf, _prism(rect(tw_, te_, lo, hi), max(0.0, z - 0.45) if hi <= s_glass else max(zl, z - 0.45), z - 0.12))
    a_, b_ = Vector(P(te_ - 0.05, s_a)), Vector(P(te_ - 0.05, s_top))
    d = Vector(P(0.04, 0)) - Vector(P(0, 0))
    q = [(a_.x, a_.y, 1.0), (b_.x, b_.y, H + 1.0)]
    v_ = [(x - d.x, y - d.y, z) for x, y, z in q] + [(x + d.x, y + d.y, z) for x, y, z in q]
    v_ += [(x, y, z + 0.06) for x, y, z in v_]
    add(rv, rf, (v_, [(0, 2, 3, 1), (4, 5, 7, 6), (0, 1, 5, 4), (2, 6, 7, 3), (0, 4, 6, 2), (1, 3, 7, 5)]))
    for i in range(0, n + 1, 4):
        ss = s_a + L * i / n
        add(rv, rf, _prism(rect(te_ - 0.08, te_ - 0.02, ss - 0.03, ss + 0.03), H * i / n, H * i / n + 1.0))
    add(wv, wf, _prism(rect(tw_ - 0.15, te_ + 2.0, s_top, s_e), H - 0.3, H))                  # landing
    add(rv, rf, _prism(rect(te_ + 1.95, te_ + 2.0, s_top, s_e), H, H + 1.0))
    add(wv, wf, _prism(rect(tw_ - 0.15, tw_, s_top, s_e), H, H + 1.0))
    _part("bldg_college_stair_steps", sv, sf, _mat("stair_black", (40, 40, 42)), host)
    _part("bldg_college_stair", wv, wf, white, host)
    _part("bldg_college_stair_rail", rv, rf, black, host)
    v, f = _prism(rect(tw_, te_ + 2.0, s_e - 0.25, s_e - 0.02), H, H + 3.4)
    _part("bldg_college_wood_wall", v, f, _mat("wood_slats", (112, 74, 46)), host)
    m = (tw_ + te_ + 2.0) / 2
    v, f = _prism(rect(m - 1.65, m + 1.65, s_e - 0.33, s_e - 0.25), H + 2.2, H + 2.8)
    _part("bldg_college_lobby_logo", v, f, _mat("logo_lobby", (0, 94, 98)), host)

    # paving at the head of the strip, from MYC to the court, up to E
    v, f = _prism(rect(t0 - 7.3, t0 - 1.7, sb - 2.0, s_e + 16.0), 0, 0.07)   # on through the gap to the road side
    _part("bldg_college_paving", v, f, _mat("canopy_tiles", (176, 176, 170)), host)
    # the lobby: white box under the top of the stairs and the landing, glass front facing MYC
    t_front = tw_ - 0.15
    box = rect(t_front + 0.1, t_front + lc["depth_m"], s_glass, s_e)
    v, f = _prism(box, 0, zl)
    _part("bldg_college_lobby_frame", v, f, white, host)
    k = lc["bays"]
    for i in range(k):
        sa_ = s_glass + 0.45 + (s_e - s_glass - 0.9) * i / k + 0.12
        sb_ = s_glass + 0.45 + (s_e - s_glass - 0.9) * (i + 1) / k - 0.12
        v, f = _prism(rect(t_front + 0.02, t_front + 0.12, sa_, sb_), 0.05, zl - 0.7)
        _part("bldg_college_lobby_glass", v, f, _mat("lobby_glass", (34, 84, 66)), host)
    sm = (s_glass + s_e) / 2
    v, f = _prism(rect(t_front - 0.02, t_front + 0.1, sm - 1.5, sm + 1.5), zl - 0.62, zl - 0.08)
    _part("bldg_college_lobby_sign", v, f, _mat("sign_lobby", (236, 236, 232)), host)
    return [ring]


POOL_COURT = {   # covered walkways round the pool (walk video 15 Dec, 5:36-7:10)
    "roof_m": 4.2, "fall_m": 0.5, "pillar_m": 0.7, "bay_m": 6.0, "base_m": 0.7,
    "south_m": 5.6,        # walkway along D's side of the pool, out to D's wall
    "west_m": 4.6,         # walkway across the gym end of the pool
    "north_lane_m": 4.3,   # the lane under the Annex is left open: a clear paved path (user, 15 Dec)
    "gap_m": 0.9,          # pool edge to the line of pillars
}


def _pool_court():
    """Metal roofs on brick pillars along D's side and the gym end of the pool; the lane under the Annex stays open."""
    pool = bpy.data.objects.get("area_pool")
    if not pool:
        return []
    cfg = POOL_COURT
    vt, vs = _grid_axes()
    pts = [pool.matrix_world @ v.co for v in pool.data.vertices]
    z0 = min(p.z for p in pts) - 0.05
    ts, ss = [p.dot(vt) for p in pts], [p.dot(vs) for p in pts]
    t0, t1, s0, s1 = min(ts), max(ts), min(ss), max(ss)
    P = lambda t, s_, z=0.0: Vector((*(vt * t + vs * s_).to_2d(), z))
    brick = _mat("brick_green_wall", LOOKS["brick_green"][0])
    white = _mat("trim_white", TRIM_COLOUR)
    roof = _mat("court_hall_roof", LOOKS["court_hall"][1])
    tiles = _mat("canopy_tiles", (176, 176, 170))
    zr, fall, pm, g = z0 + cfg["roof_m"], cfg["fall_m"], cfg["pillar_m"], cfg["gap_m"]
    gym = bpy.data.objects.get("bldg_gym")
    t_gym = max((gym.matrix_world @ v.co).dot(vt) for v in gym.data.vertices) + 0.4 if gym else t0 - cfg["west_m"]

    def ring(a, b, c, d):          # grid rectangle t a..b, s c..d -> ccw plan ring
        r = [tuple(P(a, c).to_2d()), tuple(P(b, c).to_2d()), tuple(P(b, d).to_2d()), tuple(P(a, d).to_2d())]
        return r if _ring_area(r) > 0 else r[::-1]

    roofs, pillars, bases, floors, rings = [], [], [], [], []

    def walkway(name, a, b, c, d, line):
        """Roof over t a..b, s c..d, falling away from the pool; pillars along `line` (a list of plan points)."""
        r = ring(a, b, c, d)
        rings.append(r)
        fv, ff = _prism(r, z0, z0 + 0.06)
        floors.append((fv, ff))
        # mono-pitch roof: high at the pool, low at the far side
        def zt(x, y):
            q = Vector((x, y, 0))
            k = (q.dot(vt) - a) / (b - a) if name == "west" else (q.dot(vs) - c) / (d - c)
            return zr - fall * (1 - k) if name == "west" else zr - fall * (1 - k)
        v = [(x, y, zt(x, y)) for x, y in r] + [(x, y, zt(x, y) + 0.18) for x, y in r]
        f = [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)]
        roofs.append((v, f))
        for q in line:
            h = pm / 2
            pr = [(q.x - h, q.y - h), (q.x + h, q.y - h), (q.x + h, q.y + h), (q.x - h, q.y + h)]
            pillars.append(_prism(pr, z0, zt(q.x, q.y)))
            hb = h + 0.12
            bases.append(_prism([(q.x - hb, q.y - hb), (q.x + hb, q.y - hb), (q.x + hb, q.y + hb), (q.x - hb, q.y + hb)], z0, z0 + cfg["base_m"]))

    def along(a, b, fixed, axis):
        n = max(1, round((b - a) / cfg["bay_m"]))
        return [P(a + (b - a) * i / n, fixed) if axis == "t" else P(fixed, a + (b - a) * i / n) for i in range(n + 1)]

    # D's side: pillars at the pool edge, roof back to D's wall
    sp = s0 - g
    walkway("south", max(t_gym, t0 - cfg["west_m"]), t1, sp - cfg["south_m"], sp + 0.4, along(max(t_gym, t0 - cfg["west_m"]) + 0.5, t1 - 0.5, sp, "t"))
    # gym end: pillars at the pool's west edge, roof out to the gym wing
    tp = t0 - g
    walkway("west", tp - cfg["west_m"], tp + 0.4, s0 - g, s1, along(s0 + 4, s1 - 0.5, tp, "s"))
    # the lane under the Annex: paved, open, no roof
    fv, ff = _prism(ring(tp - cfg["west_m"], t1, s1, s1 + cfg["north_lane_m"]), z0, z0 + 0.06)
    floors.append((fv, ff))

    def merge(parts):
        V, F = [], []
        for v, f in parts:
            k = len(V)
            V += list(v)
            F += [tuple(i + k for i in face) for face in f]
        return V, F
    _part("pool_walkway_roof", *merge(roofs), roof, None)
    _part("pool_walkway_pillars", *merge(pillars), brick, None)
    _part("pool_walkway_bases", *merge(bases), white, None)
    _part("pool_deck_tiles", *merge(floors), tiles, None)
    return rings


COURT_CANOPIES = [   # glass roofs over the gaps between the Basketball Court and its neighbours (drone photo 13 Dec)
    {"to": "w661054035", "side": "west", "z_court_m": 7.4, "z_far_m": 6.4},    # MYC
    {"to": "e", "side": "north", "z_court_m": 7.4, "z_far_m": 6.4},            # E
    {"to": "x_8floor", "side": "east", "z_court_m": 7.4, "z_far_m": 6.4},     # Annex (only where they face each other)
]
ENTRANCE_CANOPY = {"host": "w661054035", "z_m": 7.2, "out_m": 7.0, "west_m": 4.0, "east_m": 9.0}   # canteen entrance at MYC / C


def _glass_roof(name, corners, zs, posts, host):
    """A glass roof (corners: 4 plan points, zs: their heights) with grey steel edge beams and posts."""
    floor = corners if _ring_area(corners) > 0 else corners[::-1]     # grey tiles under the canopy (walk video 15 Dec)
    v, f = _prism(floor, 0.0, 0.07)
    _part(f"{name}_floor", v, f, _mat("canopy_tiles", (176, 176, 170)), host)
    glass = _mat("canopy_glass", (200, 225, 226))
    steel = _mat("canopy_steel", (120, 128, 132))
    v = [(x, y, z) for (x, y), z in zip(corners, zs)]
    roof = _part(name, v, [(0, 1, 2, 3), (3, 2, 1, 0)], glass, host)
    pv, pf = [], []
    def box(a, b, t=0.14):
        a, b = Vector(a), Vector(b)
        d = (b - a).normalized()
        side = d.cross(Vector((0, 0, 1)))
        if side.length < 1e-3:
            side = Vector((1, 0, 0))
        side = side.normalized() * t
        upv = d.cross(side).normalized() * t
        q = [a - side - upv, a + side - upv, a + side + upv, a - side + upv, b - side - upv, b + side - upv, b + side + upv, b - side + upv]
        k = len(pv)
        pv.extend(tuple(x) for x in q)
        pf.extend(tuple(i + k for i in f) for f in [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)])
    for i in range(4):
        box(v[i], v[(i + 1) % 4])
    for (x, y), z in posts:
        box((x, y, 0), (x, y, z), 0.18)
    _part(name + "_steel", pv, pf, steel, roof)
    return roof


def _court_canopies():
    court = _host(COURT["host"])
    if not court:
        return
    vt, vs = _grid_axes()
    def ts(ob):
        pts = [ob.matrix_world @ v.co for v in ob.data.vertices]
        return [p.dot(vt) for p in pts], [p.dot(vs) for p in pts]
    ct, cs = ts(court)
    P = lambda t, s: tuple((vt * t + vs * s).to_2d())
    for k, cfg in enumerate(COURT_CANOPIES):
        nb = _host(cfg["to"]) or bpy.data.objects.get("bldg_" + cfg["to"])
        if not nb:
            continue
        nt, ns = ts(nb)
        if cfg["side"] == "east":
            a, b = max(ct), min(nt)                     # court's east face, neighbour's west face
            s0, s1 = max(min(cs), min(ns)), min(max(cs), max(ns))
            if not 0.5 < b - a < 25 or s1 - s0 < 5:
                continue
            corners = [P(a, s0), P(b, s0), P(b, s1), P(a, s1)]
            posts = [(P((a + b) / 2, s), (cfg["z_court_m"] + cfg["z_far_m"]) / 2) for s in (s0 + 1, (s0 + s1) / 2, s1 - 1)]
            zs = [cfg["z_court_m"], cfg["z_far_m"], cfg["z_far_m"], cfg["z_court_m"]]
            if _ring_area(corners) < 0:
                corners, zs = corners[::-1], zs[::-1]
            _glass_roof(f"canopy_court_{k + 1}", corners, zs, posts, None)
            continue
        if cfg["side"] == "west":
            a, b = max(nt), min(ct)                     # neighbour's east face, court's west face
            s0, s1 = max(min(cs), min(ns)), min(max(cs), max(ns))
            if not 0.5 < b - a < 25 or s1 - s0 < 5:
                continue
            corners = [P(b, s0), P(b, s1), P(a, s1), P(a, s0)]
            posts = [(P((a + b) / 2, s), (cfg["z_court_m"] + cfg["z_far_m"]) / 2) for s in (s0 + 1, (s0 + s1) / 2, s1 - 1)]
        else:
            a, b = min(ns), max(cs)                     # neighbour's south face, court's north face
            t0, t1 = max(min(ct), min(nt)), min(max(ct), max(nt))
            if not 0.5 < a - b < 25 or t1 - t0 < 5:
                continue
            corners = [P(t0, b), P(t1, b), P(t1, a), P(t0, a)]
            posts = [(P(t, (a + b) / 2), (cfg["z_court_m"] + cfg["z_far_m"]) / 2) for t in (t0 + 1, (t0 + t1) / 2, t1 - 1)]
        zs = [cfg["z_court_m"], cfg["z_court_m"], cfg["z_far_m"], cfg["z_far_m"]]
        if _ring_area(corners) < 0:
            corners, zs = corners[::-1], zs[::-1]
        _glass_roof(f"canopy_court_{k + 1}", corners, zs, posts, None)
    cfg = ENTRANCE_CANOPY
    host = _host(cfg["host"])
    if host:
        ht, hs = ts(host)
        t0, s0 = min(ht), min(hs)
        tw, te, so = t0 - cfg["west_m"], t0 + cfg["east_m"], s0 - cfg["out_m"]
        corners = [P(tw, so), P(te, so), P(te, s0), P(tw, s0)]
        z = cfg["z_m"]
        zs = [z - 0.4, z - 0.4, z, z]
        if _ring_area(corners) < 0:
            corners, zs = corners[::-1], zs[::-1]
        _glass_roof("canopy_myc_entrance", corners, zs, [(P(te - 0.3, so + 0.3), z - 0.4), (P(tw + 0.3, so + 0.3), z - 0.4)], host)


def _canopies():
    """Glass walkway canopies on white posts."""
    glass = _mat("canopy_glass", (200, 225, 226))
    white = _mat("trim_white", TRIM_COLOUR)
    for i, cfg in enumerate(CANOPIES):
        pts = [Vector((x, y, 0)) for x, y in cfg["pts"]]
        w, z = cfg["width_m"] / 2, cfg["z_m"]
        vv, ff, pv, pf = [], [], [], []
        for a, b in zip(pts, pts[1:]):
            d = (b - a).normalized()
            nrm = Vector((-d.y, d.x, 0)) * w
            k = len(vv)
            vv += [tuple(a - nrm + Vector((0, 0, z))), tuple(b - nrm + Vector((0, 0, z))), tuple(b + nrm + Vector((0, 0, z + 0.3))), tuple(a + nrm + Vector((0, 0, z + 0.3)))]
            ff += [(k, k + 1, k + 2, k + 3), (k + 3, k + 2, k + 1, k)]
            for e0, e1 in ((a - nrm, b - nrm), (a + nrm, b + nrm)):          # white edge beams
                kk = len(pv)
                dd = Vector((-d.y, d.x, 0)) * 0.12
                zz = z + (0.3 if e0 == a + nrm else 0)
                v = [tuple(e0 - dd + Vector((0, 0, zz - 0.25))), tuple(e1 - dd + Vector((0, 0, zz - 0.25))), tuple(e1 + dd + Vector((0, 0, zz - 0.25))), tuple(e0 + dd + Vector((0, 0, zz - 0.25))),
                     tuple(e0 - dd + Vector((0, 0, zz + 0.05))), tuple(e1 - dd + Vector((0, 0, zz + 0.05))), tuple(e1 + dd + Vector((0, 0, zz + 0.05))), tuple(e0 + dd + Vector((0, 0, zz + 0.05)))]
                pv += v
                pf += [tuple(x + kk for x in face) for face in [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]]
            L = (b - a).length
            for j in range(int(L // 5) + 1):
                q = a + d * min(L, j * 5)
                for side in (-0.8, 0.8):
                    r = q + nrm * side
                    kk = len(pv)
                    v, f = _prism([(r.x - .12, r.y - .12), (r.x + .12, r.y - .12), (r.x + .12, r.y + .12), (r.x - .12, r.y + .12)], 0, z)
                    pv += v
                    pf += [tuple(x + kk for x in face) for face in f]
        ob = _part(f"canopy_{i + 1:02d}", vv, ff, glass, None)
        _part(f"canopy_{i + 1:02d}_posts", pv, pf, white, ob)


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


GLASS_TOWERS = {"w173551665": "A", "w661054040": "Dynaplast"}   # octagonal blue glass towers: glass pyramid roof and spire
MATAHARI = {"host": "w173551663", "podium_frac": 0.46, "inset": 0.8, "crown_inset": 0.62, "crown_m": 6.0}


def _host(osm_id):
    return next((o for o in bpy.data.objects if o.type == "MESH" and o.get("osm_id") == osm_id
                 and o.name.startswith("bldg_")), None)


def _shrink(ring, k):
    cx = sum(x for x, _ in ring) / len(ring)
    cy = sum(y for _, y in ring) / len(ring)
    return [(cx + (x - cx) * k, cy + (y - cy) * k) for x, y in ring], (cx, cy)


def _foot(feats, proj, osm_id):
    b = next((b for b in feats["buildings"] if b["osm_id"] == osm_id), None)
    rings = _rings(b["rings"], proj) if b else None
    if not rings:
        return None
    r = [tuple(p) for p in rings[0]]
    if math.dist(r[0], r[-1]) < 1e-6:
        r = r[:-1]
    return r if _ring_area(r) > 0 else r[::-1]


def _pyramid(ring, z, rise, apex=None):
    cx = sum(x for x, _ in ring) / len(ring)
    cy = sum(y for _, y in ring) / len(ring)
    n = len(ring)
    verts = [(x, y, z) for x, y in ring] + [(cx, cy, z + rise)]
    faces = [(i, (i + 1) % n, n) for i in range(n)] + [tuple(range(n - 1, -1, -1))]
    return verts, faces


def _towers(feats, proj):
    """A and Dynaplast: glass pyramid roof with a spire. Menara Matahari: podium, set-back tower and crown."""
    glass_roof = _mat("tower_glass_roof", (150, 178, 196))
    steel = _mat("garden_flagpole", GARDEN_COLOURS.get("flagpole", (60, 60, 64)))
    for osm_id in GLASS_TOWERS:
        host, ring = _host(osm_id), _foot(feats, proj, osm_id)
        if not host or not ring:
            continue
        top = max((host.matrix_world @ v.co).z for v in host.data.vertices)
        span = max(math.dist(a, b) for a in ring for b in ring)
        rise = span * 0.22
        v, f = _pyramid(_shrink(ring, 0.97)[0], top, rise)
        _part(host.name + "_roof", v, f, glass_roof, host)
        sq, (cx, cy) = _shrink([(-0.35, -0.35), (0.35, -0.35), (0.35, 0.35), (-0.35, 0.35)], 1)
        v, f = _prism([(x + cx + sum(p[0] for p in ring) / len(ring), y + cy + sum(p[1] for p in ring) / len(ring)) for x, y in sq],
                      top + rise - 1, top + rise + 9)
        _part(host.name + "_spire", v, f, steel, host)
    cfg = MATAHARI
    host, ring = _host(cfg["host"]), _foot(feats, proj, cfg["host"])
    if host and ring:
        top = max((host.matrix_world @ v.co).z for v in host.data.vertices)
        pod = top * cfg["podium_frac"]
        for v in host.data.vertices:              # the full footprint stops at the podium
            if v.co.z > pod:
                v.co.z = pod
        host.data.update()
        wall, roof = host.data.materials[0], host.data.materials[-1]
        dark = _mat("window_dark", WINDOW_COLOUR)
        v, f = _prism(_shrink(ring, 1.01)[0], pod - 4, pod)
        _part(host.name + "_band", v, f, dark, host)
        inner = _shrink(ring, cfg["inset"])[0]
        v, f = _prism(inner, pod, top - cfg["crown_m"])
        _part(host.name + "_tower", v, f, wall, host)
        v, f = _prism(_shrink(ring, cfg["inset"] * 1.01)[0], top - cfg["crown_m"] - 5, top - cfg["crown_m"] - 2)
        _part(host.name + "_band_top", v, f, dark, host)
        crown = _shrink(ring, cfg["crown_inset"])[0]
        v, f = _pyramid(crown, top - cfg["crown_m"], cfg["crown_m"])
        _part(host.name + "_crown", v, f, roof, host)
        _, (cx, cy) = _shrink(ring, 1)
        for dx, dy, hgt in ((-3, 1, 14), (2.5, -2, 10), (4, 3, 8)):
            v, f = _prism([(cx + dx - .4, cy + dy - .4), (cx + dx + .4, cy + dy - .4), (cx + dx + .4, cy + dy + .4), (cx + dx - .4, cy + dy + .4)],
                          top - 2, top + hgt)
            _part(host.name + "_mast", v, f, steel, host)


COURT = {"host": "w661054036", "inset_west_m": 8.0, "inset_north_m": 8.0,   # OSM outline includes the glass-roofed gaps to MYC and E
         "eave_m": 7.0, "rise_m": 6.0, "overhang_m": 1.5, "bay_m": 8.5,
         "pillar_m": 1.0, "base_m": 1.1, "cap_m": 1.0, "fascia_m": 1.1, "seg": 20,
         "fence_gap_north_m": 17.8}   # the fence stops where the College wall takes over


def _court(feats, proj):
    """Basketball Court: semi-indoor hall with glass walls between brick pillars under one arched roof."""
    cfg = COURT
    host, ring = _host(cfg["host"]), _foot(feats, proj, cfg["host"])
    if not host or not ring:
        return []
    vt, vs = _grid_axes()
    ts = [Vector((x, y, 0)).dot(vt) for x, y in ring]
    ss = [Vector((x, y, 0)).dot(vs) for x, y in ring]
    t0, t1, s0, s1 = min(ts), max(ts), min(ss), max(ss)
    # pull the hall in from MYC (west) and E (north); the strips become glass canopies (_court_canopies)
    t0, s1 = t0 + cfg["inset_west_m"], s1 - cfg["inset_north_m"]
    inv = host.matrix_world.inverted()
    for v in host.data.vertices:
        w = host.matrix_world @ v.co
        t, sv = w.dot(vt), w.dot(vs)
        t, sv = max(t, t0), min(sv, s1)
        q = vt * t + vs * sv
        v.co = inv @ Vector((q.x, q.y, w.z))
    host.data.update()

    def P(t, s, z):
        p = vt * t + vs * s
        return (p.x, p.y, z)

    eave = cfg["eave_m"]
    for v in host.data.vertices:                  # glass walls stop at the eave; the arch sits on top
        if v.co.z > eave:
            v.co.z = eave
    host.data.update()
    white = _mat("trim_white", TRIM_COLOUR)
    brick = _mat("brick_green_wall", LOOKS["brick_green"][0])
    roof = _mat("court_hall_roof", LOOKS["court_hall"][1])
    glass = host.data.materials[0]
    # the side facing the gym is open (user, 15 Dec; walk video 7:30-7:45); no flat glass lid under the arch
    bm = bmesh.new()
    bm.from_mesh(host.data)
    mw = host.matrix_world
    kill = []
    for fc in bm.faces:
        ws = [mw @ v.co for v in fc.verts]
        nz = (mw.to_3x3() @ fc.normal).normalized()
        if abs(nz.z) > 0.9 and min(w.z for w in ws) > 1.0:
            kill.append(fc)
        elif abs(nz.z) < 0.3 and min(w.dot(vt) for w in ws) > t1 - 3.0 and nz.dot(vt) > 0.5:
            kill.append(fc)
        elif abs(nz.z) < 0.3 and max(w.dot(vt) for w in ws) < t0 + 3.0 and nz.dot(vt) < -0.5:
            kill.append(fc)       # the MYC side: only a black fence (user, 15 Dec); one glass bay is rebuilt below
    bmesh.ops.delete(bm, geom=kill, context="FACES")
    bm.to_mesh(host.data)
    bm.free()
    host.data.update()

    # arched roof: a vault across s (garden side to back), running along t, with thickness
    o, rise, n = cfg["overhang_m"], cfg["rise_m"], cfg["seg"]
    a0, a1 = s0 - o, s1 + o
    half = (a1 - a0) / 2
    R = (half * half + rise * rise) / (2 * rise)
    def arc(i, dz):
        x = a0 + (a1 - a0) * i / n
        return x, eave + 0.4 + (math.sqrt(max(R * R - (x - (a0 + half)) ** 2, 0)) - (R - rise)) + dz
    verts, faces = [], []
    for t in (t0 - o, t1 + o):
        for i in range(n + 1):
            x, z = arc(i, 0.35); verts.append(P(t, x, z))
        for i in range(n + 1):
            x, z = arc(i, 0.0); verts.append(P(t, x, z))
    m = n + 1
    A, B, C, D = 0, m, 2 * m, 3 * m                 # top/bottom at t0, top/bottom at t1
    for i in range(n):
        faces.append((A + i, C + i, C + i + 1, A + i + 1))       # top
        faces.append((B + i, B + i + 1, D + i + 1, D + i))       # underside
        faces.append((A + i, A + i + 1, B + i + 1, B + i))       # end at t0
        faces.append((C + i, D + i, D + i + 1, C + i + 1))       # end at t1
    faces.append((A, B, D, C)); faces.append((A + n, C + n, D + n, B + n))
    _part("bldg_basketball_court_roof", verts, faces, roof, host)
    # gable ends between the walls and the arch: glass
    verts, faces = [], []
    for t in ():                                   # both ends open above the walls
        base = len(verts)
        pts = [arc(i, 0.0) for i in range(n + 1) if s0 <= arc(i, 0)[0] <= s1]
        pts = [(s0, eave)] + pts + [(s1, eave)]
        for x, z in pts:
            verts.append(P(t, x, z))
        verts.append(P(t, (s0 + s1) / 2, eave))
        c = len(verts) - 1
        for i in range(len(pts) - 1):
            faces.append((base + i, base + i + 1, c))
    _part("bldg_basketball_court_gable", verts, faces, glass, host)

    # brick pillars with white bases and caps, a white fascia along the top and a white plinth
    pw = cfg["pillar_m"] / 2
    def block(tc, sc, w, z0, z1):
        return _prism([P(tc - w, sc - w, 0)[:2], P(tc + w, sc - w, 0)[:2], P(tc + w, sc + w, 0)[:2], P(tc - w, sc + w, 0)[:2]], z0, z1)
    bv, bf, wv, wf = [], [], [], []
    def add(lst_v, lst_f, vf):
        v, f = vf; k = len(lst_v); lst_v.extend(v); lst_f.extend(tuple(i + k for i in face) for face in f)
    def posts(a, b, fixed, along_t, upto=None):
        k = max(1, round((b - a) / cfg["bay_m"]))
        for i in range(k + 1 if upto is None else upto):
            x = a + (b - a) * i / k
            tc, sc = (x, fixed) if along_t else (fixed, x)
            add(bv, bf, block(tc, sc, pw, 0, eave))
            add(wv, wf, block(tc, sc, pw + 0.18, 0, cfg["base_m"]))
            add(wv, wf, block(tc, sc, pw + 0.15, eave - cfg["cap_m"], eave + 0.4))
    posts(t0, t1, s0, True); posts(t0, t1, s1, True); posts(s0, s1, t0, False, upto=2); posts(s0, s1, t1, False)
    # MYC side: the glass bay nearest the garden stays; the rest is a black fence
    bay = (s1 - s0) / max(1, round((s1 - s0) / cfg["bay_m"]))
    v, f = _prism([P(t0 - 0.05, s0, 0)[:2], P(t0 + 0.05, s0, 0)[:2], P(t0 + 0.05, s0 + bay, 0)[:2], P(t0 - 0.05, s0 + bay, 0)[:2]], 0, eave)
    _part("bldg_basketball_court_bay", v, f, glass, host)
    fv, ff = [], []
    fs0, fs1 = s0 + bay + pw, s1 - cfg["fence_gap_north_m"]
    npk = int((fs1 - fs0) / 0.14)
    for i in range(npk + 1):
        sc = fs0 + (fs1 - fs0) * i / npk
        add(fv, ff, _prism([P(t0 - .02, sc - .02, 0)[:2], P(t0 + .02, sc - .02, 0)[:2], P(t0 + .02, sc + .02, 0)[:2], P(t0 - .02, sc + .02, 0)[:2]], 0, 1.8))
    for z in (0.12, 1.75):
        add(fv, ff, _prism([P(t0 - .03, fs0, 0)[:2], P(t0 + .03, fs0, 0)[:2], P(t0 + .03, fs1, 0)[:2], P(t0 - .03, fs1, 0)[:2]], z, z + 0.06))
    _part("bldg_basketball_court_fence", fv, ff, _mat("railing_black", (30, 30, 30)), host)
    rect = lambda d: [P(t0 - d, s0 - d, 0)[:2], P(t1 + d, s0 - d, 0)[:2], P(t1 + d, s1 + d, 0)[:2], P(t0 - d, s1 + d, 0)[:2]]
    add(wv, wf, _prism(rect(0.12), eave - cfg["fascia_m"], eave + 0.4))
    add(wv, wf, _prism(rect(0.08), 0, 0.12))
    _part("bldg_basketball_court_pillars", bv, bf, brick, host)
    _part("bldg_basketball_court_trim", wv, wf, white, host)
    v, f = _prism(rect(-0.3), 0.12, 0.14)
    _part("bldg_basketball_court_floor", v, f, _mat("court_floor_red", (168, 72, 62)), host)
    sm, w = (s0 + s1) / 2, min(14.0, (s1 - s0) / 2 - 4)
    for a_, b_ in ((t0 + 3, (t0 + t1) / 2 - 1.5), ((t0 + t1) / 2 + 1.5, t1 - 3)):
        q = [P(a_, sm - w, 0)[:2], P(b_, sm - w, 0)[:2], P(b_, sm + w, 0)[:2], P(a_, sm + w, 0)[:2]]
        v, f = _prism(q if _ring_area(q) > 0 else q[::-1], 0.14, 0.16)
        _part("bldg_basketball_court_floor_blue", v, f, _mat("court_floor_blue", (44, 72, 112)), host)
    return [rect(o + 1)]


def _detail_d(feats, proj):
    """Roofs, tower, entrance, east block, white top storey and windows for D.
    Returns footprints of new parts (kept clear of trees)."""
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
    n = len(ring)

    def offset_ring(d):
        out = []
        for i in range(n):
            a_, b_, c_ = ring[i - 1], ring[i], ring[(i + 1) % n]
            e1, e2 = (b_ - a_).normalized(), (c_ - b_).normalized()
            n1, n2 = Vector((e1.y, -e1.x, 0)), Vector((e2.y, -e2.x, 0))
            m = n1 + n2
            m = m / max(m.length, 1e-6)
            q = b_ + m * (d / max(m.dot(n1), 0.3))
            out.append((q.x, q.y))
        return out

    # white top storey, then a white cornice band under the roof
    v, f = _prism(offset_ring(0.05), eave - cfg["top_storey_m"], eave)
    _part("bldg_d_top_storey", v, f, m_trim, host)
    c = cfg["cornice_m"]
    v, f = _prism(offset_ring(0.4), eave - c, eave)
    _part("bldg_d_cornice", v, f, m_trim, host)

    # hipped roofs
    verts, faces = [], []
    for t0, t1, s0, s1 in cfg["roofs"]:
        v, f = _hip(t0 - o, t1 + o, s0 - o, s1 + o, eave, pitch, P)
        k = len(verts)
        verts += v
        faces += [tuple(i + k for i in face) for face in f]
    _part("bldg_d_roof", verts, faces, m_roof, host)

    def box(name, t0, t1, s0, s1, z0, z1, mat):
        base = [P(t0, s0, 0), P(t1, s0, 0), P(t1, s1, 0), P(t0, s1, 0)]
        v, f = _prism([(p.x, p.y) for p in base], z0, z1)
        _part(name, v, f, mat, host)
        return [(p.x, p.y) for p in base]

    # east stair block: brick, flat top, white cap
    eb = cfg["east_block"]
    top_e = eave + eb["above_eave_m"]
    box("bldg_d_east_block", *eb["t"], *eb["s"], 0, top_e, m_wall)
    box("bldg_d_east_cap", eb["t"][0] - .3, eb["t"][1] + .3, eb["s"][0] - .3, eb["s"][1] + .3, top_e - .5, top_e + .2, m_trim)

    # arch outline in a wall plane: centre c (ground level), along = unit vector across the face, up = z
    def arch_pts(centre, along, half, height, seg=10):
        spring = height - half
        pts = [(-half, 0.0), (half, 0.0), (half, spring)]
        pts += [(half * math.cos(math.pi * i / seg), spring + half * math.sin(math.pi * i / seg)) for i in range(1, seg)]
        pts.append((-half, spring))
        return [centre + along * u + Vector((0, 0, z)) for u, z in pts]

    # tower and spire, with twin arched windows near the top of each face
    tw = cfg["tower"]
    (t0, t1), (s0, s1) = tw["t"], tw["s"]
    top = eave + tw["above_eave_m"]
    cleared.append(box("bldg_d_tower", t0, t1, s0, s1, 0, top, m_wall))
    box("bldg_d_tower_band", t0 - .4, t1 + .4, s0 - .4, s1 + .4, top - .6, top, m_trim)
    box("bldg_d_tower_band_low", t0 - .2, t1 + .2, s0 - .2, s1 + .2, eave - .7, eave, m_trim)
    tc, sc = (t0 + t1) / 2, (s0 + s1) / 2
    v = [P(t0 - .5, s0 - .5, top), P(t1 + .5, s0 - .5, top), P(t1 + .5, s1 + .5, top), P(t0 - .5, s1 + .5, top),
         P(tc, sc, top + tw["spire_m"])]
    _part("bldg_d_spire", v, [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4), (3, 2, 1, 0)], m_spire, host)
    verts, faces = [], []
    zw = top - 4.6
    faces_def = [(P(t0, sc, 0) - vt * .06, vs, ), (P(t1, sc, 0) + vt * .06, -vs), (P(tc, s0, 0) - vs * .06, -vt), (P(tc, s1, 0) + vs * .06, vt)]
    for centre, along in faces_def:
        for side in (-1, 1):
            cc = centre + along * (side * 1.15)
            for half, h, mat_i, push in ((0.9, 3.2, 0, 0.0), (0.6, 2.8, 1, 0.03)):
                pts = arch_pts(cc + Vector((0, 0, zw - (0.2 if mat_i == 0 else 0))), along, half, h)
                outward = (cc - P(tc, sc, 0))
                outward.z = 0
                outward.normalize()
                pts = [p + outward * push for p in pts]
                k = len(verts)
                verts += pts
                faces.append((tuple(range(k, k + len(pts))), mat_i))
    me_w = bpy.data.meshes.new("bldg_d_tower_windows")
    me_w.from_pydata([tuple(p) for p in verts], [], [f for f, _ in faces])
    me_w.materials.append(m_trim)
    me_w.materials.append(m_win)
    for poly, (_, mi) in zip(me_w.polygons, faces):
        poly.material_index = mi
    ob = bpy.data.objects.new("bldg_d_tower_windows", me_w)
    _col("Building details").objects.link(ob)
    ob.parent = host

    # arched entrance: white frame standing out of the west face, dark opening on its front
    en = cfg["entrance"]
    sm, hw, h, fr, dp = en["s"], en["width_m"] / 2, en["height_m"], en["frame_m"], en["depth_m"]
    outer = arch_pts(P(0.0, sm, 0), vs, hw + fr, h + fr)
    k = len(outer)
    v = outer + [p - vt * dp for p in outer]
    f = [tuple(range(k)), tuple(range(2 * k - 1, k - 1, -1))] + [(i, (i + 1) % k, k + (i + 1) % k, k + i) for i in range(k)]
    _part("bldg_d_entrance", v, f, m_trim, host)
    inner = arch_pts(P(-dp - 0.04, sm, 0.02), vs, hw, h)
    _part("bldg_d_entrance_door", inner, [tuple(range(len(inner) - 1, -1, -1))], m_win, host)
    cleared.append([(p.x, p.y) for p in (P(-dp, sm - hw - fr, 0), P(0, sm - hw - fr, 0), P(0, sm + hw + fr, 0), P(-dp, sm + hw + fr, 0))])

    # white-framed window rows on every wall long enough to hold them
    w = cfg["windows"]
    floors = max(1, round(eave / w["floor_m"]))
    verts, faces, mats = [], [], []
    for i in range(n):
        a_, b_ = ring[i], ring[(i + 1) % n]
        edge = b_ - a_
        L = edge.length
        cnt = int((L - 1.5) // w["spacing_m"])
        if cnt < 1:
            continue
        e = edge / L
        out_n = Vector((e.y, -e.x, 0))          # outward (ring is counter-clockwise)
        start = (L - (cnt - 1) * w["spacing_m"]) / 2
        for fl in range(floors):
            z0 = fl * w["floor_m"] + (w.get("ground_sill_m", w["sill_m"]) if fl == 0 else w["sill_m"])
            wh = w.get("ground_h", w["h"]) if fl == 0 else w["h"]
            for j in range(cnt):
                mid = a_ + e * (start + j * w["spacing_m"])
                for grow, push, mi in ((w["frame_m"], 0.08, 0), (0.0, 0.11, 1)):
                    p0 = mid - e * (w["w"] / 2 + grow) + out_n * push
                    p1 = mid + e * (w["w"] / 2 + grow) + out_n * push
                    kk = len(verts)
                    verts += [Vector((p0.x, p0.y, z0 - grow)), Vector((p1.x, p1.y, z0 - grow)),
                              Vector((p1.x, p1.y, z0 + wh + grow)), Vector((p0.x, p0.y, z0 + wh + grow))]
                    faces.append((kk, kk + 1, kk + 2, kk + 3))
                    mats.append(mi)
    if faces:
        me_w = bpy.data.meshes.new("bldg_d_windows")
        me_w.from_pydata([tuple(p) for p in verts], [], faces)
        me_w.materials.append(m_trim)
        me_w.materials.append(m_win)
        for poly, mi in zip(me_w.polygons, mats):
            poly.material_index = mi
        ob = bpy.data.objects.new("bldg_d_windows", me_w)
        _col("Building details").objects.link(ob)
        ob.parent = host

    ridge = eave + (cfg["roofs"][0][1] - cfg["roofs"][0][0]) / 2 * math.tan(math.radians(pitch))
    host["detail_top"] = ridge
    return cleared

# ------------------------------------------------------------------ garden layer

bed_trees = []      # tree positions the garden layer asks for (planting beds); filled by _garden()


def _garden(proj, data_dir):
    """Paths, plazas, gazebos, monument, flags and sign walls from data/garden.geojson.
    Returns (rings, segments) for the tree scatter to keep clear of."""
    path = os.path.join(data_dir, "garden.geojson")
    if not os.path.exists(path):
        return [], []
    with open(path, encoding="utf-8") as f:
        fc = json.load(f)
    col = _col("Garden")
    for ob in list(col.objects):
        bpy.data.objects.remove(ob, do_unlink=True)
    M = {k: _mat("garden_" + k, v) for k, v in GARDEN_COLOURS.items()}
    M["path"] = _mat("path_brick", PATH_COLOUR)
    M["lawn"] = _mat("lawn", COLOURS["lawn"])
    M["pit"] = _mat("tree_pit", (92, 92, 88))
    rings, segs = [], []
    counts = {}

    def add(name, verts, faces, mats, face_mats=None):
        counts[name] = counts.get(name, 0) + 1
        me = bpy.data.meshes.new(name)
        me.from_pydata([tuple(v) for v in verts], [], faces)
        me.validate()
        for m in mats:
            me.materials.append(m)
        if face_mats:
            for poly, mi in zip(me.polygons, face_mats):
                poly.material_index = mi
        ob = bpy.data.objects.new(f"garden_{name}_{counts[name]:02d}", me)
        col.objects.link(ob)
        return ob

    def flat(ring, z):
        if _ring_area(ring) < 0:
            ring = ring[::-1]
        return [(x, y, z) for x, y in ring], [tuple(range(len(ring)))]

    def ribbon(pts, w, z):
        verts, faces = [], []
        for i, (a, b) in enumerate(zip(pts, pts[1:])):
            dx, dy = b[0] - a[0], b[1] - a[1]
            L = math.hypot(dx, dy) or 1
            nx, ny = -dy / L * w / 2, dx / L * w / 2
            k = len(verts)
            verts += [(a[0] + nx, a[1] + ny, z), (a[0] - nx, a[1] - ny, z), (b[0] - nx, b[1] - ny, z), (b[0] + nx, b[1] + ny, z)]
            faces.append((k, k + 1, k + 2, k + 3))
        for p in pts:                      # round joints
            k = len(verts)
            verts += [(p[0] + w / 2 * math.cos(math.tau * j / 8), p[1] + w / 2 * math.sin(math.tau * j / 8), z) for j in range(8)]
            faces.append(tuple(range(k, k + 8)))
        return verts, faces

    def cuboid(cx, cy, sx, sy, z0, z1, rot=0.0):
        c, s_ = math.cos(rot), math.sin(rot)
        ring = [(cx + c * x - s_ * y, cy + s_ * x + c * y) for x, y in ((-sx / 2, -sy / 2), (sx / 2, -sy / 2), (sx / 2, sy / 2), (-sx / 2, sy / 2))]
        return _prism(ring, z0, z1)

    def merge(parts):
        verts, faces, fm = [], [], []
        for (v, f), mi in parts:
            k = len(verts)
            verts += list(v)
            faces += [tuple(i + k for i in face) for face in f]
            fm += [mi] * len(f)
        return verts, faces, fm

    rot = math.radians(GRID_ANGLE_DEG)
    street = []
    bed_trees.clear()
    for feat in fc.get("features", []):
        g = feat.get("geometry") or {}
        pr = feat.get("properties") or {}
        kind = pr.get("kind", "")
        if g.get("type") == "Polygon":
            ring = [proj(lon, lat) for lon, lat in g["coordinates"][0]]
            if ring[0] == ring[-1]:
                ring = ring[:-1]
            if kind == "plaza":
                v, f = flat(ring, 0.15)
                add("plaza", v, f, [M.get(pr.get("surface", "paving"), M["paving"])])
                rings.append(ring)
            elif kind == "lawn":
                v, f = flat(ring, 0.17)
                add("lawn", v, f, [M["lawn"]])
                rings.append(ring)          # open lawn: no trees
        elif g.get("type") == "LineString":
            pts = [proj(lon, lat) for lon, lat in g["coordinates"]]
            if kind == "path":
                w = float(pr.get("width_m") or 2.5)
                v, f = ribbon(pts, w, 0.16)
                add("path", v, f, [M["path"]])
                segs += [(a, b, w) for a, b in zip(pts, pts[1:])]
                street.append((pts, w))
            elif kind == "sign_wall":
                h = float(pr.get("height_m") or 1.2)
                parts = []
                for a, b in zip(pts, pts[1:]):
                    dx, dy = b[0] - a[0], b[1] - a[1]
                    L = math.hypot(dx, dy) or 1
                    nx, ny = -dy / L * 0.15, dx / L * 0.15
                    parts.append((_prism([(a[0] + nx, a[1] + ny), (a[0] - nx, a[1] - ny), (b[0] - nx, b[1] - ny), (b[0] + nx, b[1] + ny)], 0, h), 0))
                if pr.get("colour") == "concrete":      # brick piers at the ends
                    for p in (pts[0], pts[-1]):
                        parts.append((cuboid(p[0], p[1], 0.9, 0.9, 0, h + 0.3, rot), 1))
                v, f, fm = merge(parts)
                add("sign_wall", v, f, [M["concrete" if pr.get("colour") == "concrete" else "sign_black"], _mat("brick_green_wall", LOOKS["brick_green"][0])], fm)
                segs += [(a, b, 1.0) for a, b in zip(pts, pts[1:])]
            elif kind == "flagpoles":
                cnt = int(pr.get("count") or 8)
                h = float(pr.get("height_m") or 9)
                lens = [math.dist(a, b) for a, b in zip(pts, pts[1:])]
                total = sum(lens) or 1
                parts = []
                for i in range(cnt):           # evenly along the line
                    d = total * i / max(cnt - 1, 1)
                    j = 0
                    while j < len(lens) - 1 and d > lens[j]:
                        d -= lens[j]
                        j += 1
                    t = d / (lens[j] or 1)
                    a, b = pts[j], pts[j + 1]
                    x, y = a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t
                    parts.append((cuboid(x, y, 0.15, 0.15, 0, h), 0))
                    parts.append((cuboid(x + 0.9, y, 1.6, 0.05, h - 1.2, h - 0.2), 1 + i % len(FLAG_COLOURS)))
                v, f, fm = merge(parts)
                mats = [M["flagpole"]] + [_mat(f"flag_{i}", c) for i, c in enumerate(FLAG_COLOURS)]
                add("flagpoles", v, f, mats, fm)
                segs += [(a, b, 1.0) for a, b in zip(pts, pts[1:])]
        elif g.get("type") == "Point":
            x, y = proj(*g["coordinates"])
            if kind == "gazebo":
                sz = float(pr.get("size_m") or 4.5)
                thatch = pr.get("style") == "thatch"
                parts = [(cuboid(x, y, sz + 1.2, sz + 1.2, 0, 0.45, rot), 0 if thatch else 2)]
                for dx, dy in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                    c, s_ = math.cos(rot), math.sin(rot)
                    px, py = dx * sz / 2 * 0.85, dy * sz / 2 * 0.85
                    parts.append((cuboid(x + c * px - s_ * py, y + s_ * px + c * py, 0.25, 0.25, 0.45, 2.9, rot), 0))
                # pyramid roof
                ring = []
                for dx, dy in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                    c, s_ = math.cos(rot), math.sin(rot)
                    eave = 1.3 if thatch else 0.8
                    px, py = dx * (sz / 2 + eave), dy * (sz / 2 + eave)
                    ring.append((x + c * px - s_ * py, y + s_ * px + c * py, 2.7 if thatch else 2.9))
                parts.append(((ring + [(x, y, 5.6 if thatch else 5.0)], [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4), (3, 2, 1, 0)]), 1))
                v, f, fm = merge(parts)
                add("gazebo", v, f, [M["wood"], M["thatch" if thatch else "shingle"], M["brick_base"]], fm)
                h_ = sz / 2 + 1.0
                rings.append([(x - h_, y - h_), (x + h_, y - h_), (x + h_, y + h_), (x - h_, y + h_)])
            elif kind == "tree_pit":
                r = 0.9
                v, f = flat([(x - r, y - r), (x + r, y - r), (x + r, y + r), (x - r, y + r)], 0.06)
                add("tree_pit", v, f, [M["pit"]])
                bed_trees.append((x, y, float(pr.get("scale") or 0.55)))
            elif kind == "bed":
                r = float(pr.get("radius_m") or 1.8)
                v, f = flat([(x + r * math.cos(math.tau * i / 12), y + r * 0.8 * math.sin(math.tau * i / 12)) for i in range(12)], 0.25)
                add("bed", v, f, [M["bed"]])
                bed_trees.append((x, y))
                rings.append([(x + 4 * math.cos(math.tau * i / 8), y + 4 * math.sin(math.tau * i / 8)) for i in range(8)])
            elif kind == "monument":
                parts = [((flat([(x + 2.6 * math.cos(math.tau * i / 10), y + 2.2 * math.sin(math.tau * i / 10)) for i in range(10)], 0.18)), 0)]
                parts.append((cuboid(x, y, 1.3, 1.3, 0, 4.2, rot), 1))
                for i, (ox, oy, h) in enumerate(((-0.8, -0.8, 1.6), (0.0, -0.9, 2.1), (0.8, -0.7, 1.4), (0.9, 0.2, 1.9), (0.7, 0.9, 1.5), (-0.1, 0.95, 2.2), (-0.9, 0.6, 1.7), (-0.95, -0.1, 1.3))):
                    parts.append((cuboid(x + ox, y + oy, 0.45, 0.45, 0, h, rot), 2))
                parts.append(((
                    [(x - 1.6, y, 4.6), (x + 1.6, y, 4.6), (x, y + 0.5, 4.3), (x, y - 0.5, 4.3), (x, y, 5.4)],
                    [(0, 2, 4), (2, 1, 4), (1, 3, 4), (3, 0, 4), (0, 3, 1, 2)]), 3))     # eagle with spread wings
                v, f, fm = merge(parts)
                add("monument", v, f, [M["pebbles"], _mat("brick_green_wall", LOOKS["brick_green"][0]), M["gold"], M["bronze"]], fm)
                rings.append([(x - 3, y - 3), (x + 3, y - 3), (x + 3, y + 3), (x - 3, y + 3)])
    # lamp posts and benches, spaced along each path, alternating sides
    parts = []
    for spacing, kind_ in ((GARDEN_LAMP_SPACING_M, "lamp"), (GARDEN_BENCH_SPACING_M, "bench")):
        if not spacing:
            continue
        k = 0
        for pts, w in street:
            run = spacing * (0.5 if kind_ == "lamp" else 0.75)
            for a, b in zip(pts, pts[1:]):
                L = math.dist(a, b)
                if L < 1e-6:
                    continue
                ux, uy = (b[0] - a[0]) / L, (b[1] - a[1]) / L
                d = run
                while d < L:
                    side = 1 if k % 2 else -1
                    off = w / 2 + (0.9 if kind_ == "lamp" else 1.2)
                    px, py = a[0] + ux * d - uy * off * side, a[1] + uy * d + ux * off * side
                    if kind_ == "lamp":
                        parts.append((cuboid(px, py, 0.14, 0.14, 0, 3.4), 0))
                        parts.append((cuboid(px, py, 0.4, 0.4, 3.4, 3.95), 1))
                        parts.append((cuboid(px, py, 0.5, 0.5, 3.95, 4.1), 0))
                    else:
                        ang = math.atan2(uy, ux)
                        parts.append((cuboid(px, py, 1.8, 0.5, 0.0, 0.45, ang), 2))
                    k += 1
                    d += spacing
                run = d - L
    if parts:
        v, f, fm = merge(parts)
        add("lamps_benches", v, f, [M["lamp"], M["lamp_glass"], M["bench"]], fm)
    return rings, segs


def _ring_area(r):
    return sum(r[i][0] * r[(i + 1) % len(r)][1] - r[(i + 1) % len(r)][0] * r[i][1] for i in range(len(r))) / 2


def _trees(feats, proj, extra_rings=(), extra_segs=()):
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
    for a, b, w in extra_segs:              # garden paths, walls, flags: trunks may stand close, crowns overhang
        segs.add(a, b, w / 2 + 1.5)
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
    # (photos: trunks fork low and lean, canopies sit 8-14 m up and spread wide)
    # organic crowns: a few lumpy clumps of leaves at different heights instead of one flat dome
    crnd = random.Random(TREE_SEED + 1)
    for i, (crown_col, r) in enumerate((("crown_a", 6.8), ("crown_b", 5.6), ("crown_a", 6.0), ("crown_b", 7.2))):
        bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=True, segments=6, radius1=0.55, radius2=0.3, depth=TREE_TRUNK_M,
                              matrix=Matrix.Translation((0, 0, TREE_TRUNK_M / 2)))
        limbs = 3 + i % 2
        clumps = []
        for k in range(limbs):                # limbs fork from the trunk and lean out into the clumps
            a = math.tau * k / limbs + crnd.uniform(-0.4, 0.4)
            lean = crnd.uniform(28, 42)
            L = r * crnd.uniform(0.75, 1.0)
            bmesh.ops.create_cone(bm, cap_ends=True, segments=5, radius1=0.32, radius2=0.16, depth=L,
                                  matrix=Matrix.Rotation(a, 4, "Z") @ Matrix.Translation((L * 0.5 * math.sin(math.radians(lean)), 0,
                                         TREE_TRUNK_M - 0.6 + L * 0.5 * math.cos(math.radians(lean)))) @ Matrix.Rotation(math.radians(lean), 4, "Y"))
            d = L * math.sin(math.radians(lean)) * 1.05
            clumps.append((math.cos(a) * d, math.sin(a) * d, TREE_TRUNK_M + L * math.cos(math.radians(lean)) * 0.9))
        clumps = [(x, y, z, r * crnd.uniform(0.42, 0.55)) for x, y, z in clumps]
        clumps.append((crnd.uniform(-0.8, 0.8), crnd.uniform(-0.8, 0.8), TREE_TRUNK_M + r * 0.6, r * 0.55))   # crown top
        for k in range(5 + i % 3):            # smaller leaf clusters fill in between, at uneven heights
            a, d = crnd.uniform(0, math.tau), r * crnd.uniform(0.25, 0.85)
            clumps.append((math.cos(a) * d, math.sin(a) * d,
                           TREE_TRUNK_M + r * crnd.uniform(0.15, 0.7) - d * 0.25, r * crnd.uniform(0.3, 0.42)))
        first = len(bm.verts)
        for cx, cy, cz, cr in clumps:
            bmesh.ops.create_icosphere(bm, subdivisions=3, radius=cr,
                                       matrix=Matrix.Translation((cx, cy, cz)) @ Matrix.Diagonal((1, 1, crnd.uniform(0.7, 0.85), 1)))
        bm.verts.ensure_lookup_table()
        for v in bm.verts[first:]:            # soft bumps in the leaf mass, not facets
            v.co += Vector((crnd.uniform(-1, 1), crnd.uniform(-1, 1), crnd.uniform(-0.6, 0.6))) * r * 0.03
        me = bpy.data.meshes.new(f"tree_{i}")
        bm.to_mesh(me)
        bm.free()
        me.materials.append(_mat("trunk", COLOURS["trunk"]))
        me.materials.append(_mat(crown_col, COLOURS[crown_col]))
        for p in me.polygons:
            p.material_index = 1 if min(p.vertices) >= first else 0
            p.use_smooth = p.material_index == 1
        meshes.append(me)

    n = 0
    for p in bed_trees:                  # a tree in every planting bed
        ob = bpy.data.objects.new(f"tree_{n:04d}", meshes[n % len(meshes)])
        ob.location = (p[0], p[1], 0)
        if len(p) > 2:                   # young trees: smaller, and not too squat
            ob.scale = (p[2], p[2], p[2] * 1.15)
        c_trees.objects.link(ob)
        n += 1
    rnd = random.Random(TREE_SEED)
    pts = [p for ring in allowed for p in ring]
    x0, y0, x1, y1 = _bbox(pts)
    s = TREE_SPACING_M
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
            ob = bpy.data.objects.new(f"tree_{n:04d}", meshes[n % len(meshes)])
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
    _towers(feats, proj)
    extra += _court(feats, proj)
    _street_details(proj, data_dir)
    extra += _gym()
    _annex_canopy()
    extra += _college_wall()
    _canopies()
    _court_canopies()
    g_rings, g_segs = _garden(proj, data_dir)
    _lawn()
    track_rings = _track()
    _field_markings()
    _stand_canopy()
    _paths()
    _pool()
    extra += _pool_court()          # needs the pool
    n_trees = _trees(feats, proj, extra + g_rings + track_rings, g_segs)
    _frame_cameras(feats, proj, cam_iso, cam_top, target)
    _labels(cam_iso)
    n_pins = _pins(proj, data_dir)
    _render_settings()
    print(f"dressed: {len(extra)} extra blocks, {len(g_rings)} garden areas, {len(g_segs)} garden segments, {n_trees} trees, {n_pins} event pins")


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
