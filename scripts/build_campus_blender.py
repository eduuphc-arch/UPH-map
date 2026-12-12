"""
build_campus_blender.py - builds the UPH Karawaci campus in Blender from an OpenStreetMap export.

Run it in either way:
  A) Blender's Scripting tab: open this file, check the three paths under SETTINGS, press Run Script.
  B) Command line:  blender -b -P build_campus_blender.py -- ../data/map.osm ../output

It clears the scene, builds ground, campus areas, roads, paths, trees and extruded buildings
(heights from heights.csv overrides, then OSM tags, then estimates), adds two orthographic
cameras and saves campus.blend and campus.glb in the output folder.
Re-run it whenever map.osm or heights.csv changes; everything is rebuilt the same way.
Needs campus_osm.py in the same folder; dress_campus.py (styling) is used when present. Tested with Blender 5.3; uses only long-standing API.
"""
import math
import os
import sys

import bpy
import bmesh
from mathutils import Vector, geometry

# ------------------------------------------------------------------ SETTINGS
SCRIPT_DIR = None            # leave None; set to the scripts folder if Blender can't find campus_osm.py
OSM_PATH = "../data/map.osm"  # relative to the scripts folder
OUT_DIR = "../output"
HEIGHTS_CSV = "../data/heights.csv"
CAMERA_AZIMUTH_DEG = 200     # overridden by dress_campus.py when present (set it there)
CAMERA_ELEVATION_DEG = 35.264  # 35.264 = true isometric
RENDER_PREVIEW = True        # also save a quick PNG preview of each camera
CONTEXT_HEIGHT_CAP_M = 30    # towers outside the campus are cut to this height so they don't hide it (not if heights.csv sets one); None = real height

PALETTE = {                  # Edutech palette, RGB 0-255
    "ground":   (237, 237, 232),
    "campus":   (229, 240, 236),
    "building": (215, 212, 204),
    "context":  (232, 231, 227),  # buildings outside the campus boundary
    "highlight": (0, 95, 97),     # teal #005f61: assign to event venues by hand
    "accent":   (254, 190, 0),    # gold #febe00
    "grass":    (191, 216, 176),
    "garden":   (176, 208, 160),
    "pitch":    (141, 187, 126),
    "track":    (242, 193, 78),
    "sports":   (205, 222, 214),
    "parking":  (207, 207, 203),
    "pool":     (124, 195, 217),
    "water":    (124, 195, 217),
    "road":     (255, 255, 255),
    "path":     (250, 250, 247),
    "tree":     (120, 170, 110),
    "trunk":    (140, 110, 80),
}
AREA_Z = {"campus": 0.02, "grass": 0.04, "garden": 0.05, "parking": 0.06, "sports": 0.06,
          "track": 0.08, "pitch": 0.10, "pool": 0.10, "water": 0.10}
ROAD_Z, PATH_Z = 0.12, 0.14

# ------------------------------------------------------------------ setup

def _script_dir():
    if SCRIPT_DIR:
        return SCRIPT_DIR
    f = globals().get("__file__", "")
    if f and os.path.exists(f):
        return os.path.dirname(os.path.abspath(f))
    for t in bpy.data.texts:
        if t.filepath and os.path.basename(t.filepath) == "build_campus_blender.py":
            return os.path.dirname(bpy.path.abspath(t.filepath))
    return os.getcwd()


HERE = _script_dir()
if HERE not in sys.path:
    sys.path.insert(0, HERE)
import campus_osm  # noqa: E402
try:
    import dress_campus  # styling pass: colours, trees, labels, pins, camera framing
except ImportError:
    dress_campus = None

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
osm_path = os.path.abspath(argv[0] if len(argv) > 0 else os.path.join(HERE, OSM_PATH))
out_dir = os.path.abspath(argv[1] if len(argv) > 1 else os.path.join(HERE, OUT_DIR))
heights_csv = os.path.abspath(argv[2] if len(argv) > 2 else os.path.join(HERE, HEIGHTS_CSV))
os.makedirs(out_dir, exist_ok=True)


def srgb_to_linear(c):
    c = c / 255.0
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def material(name):
    mat = bpy.data.materials.get("MAT_" + name)
    if mat:
        return mat
    rgb = PALETTE[name]
    lin = tuple(srgb_to_linear(v) for v in rgb) + (1.0,)
    mat = bpy.data.materials.new("MAT_" + name)
    mat.diffuse_color = lin              # used by Workbench and the viewport
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = lin
        bsdf.inputs["Roughness"].default_value = 0.9
    return mat


def collection(name):
    col = bpy.data.collections.get(name)
    if not col:
        col = bpy.data.collections.new(name)
        bpy.context.scene.collection.children.link(col)
    return col


def slug(s):
    out = "".join(ch.lower() if ch.isalnum() else "_" for ch in s).strip("_")
    while "__" in out:
        out = out.replace("__", "_")
    return out[:48]


def make_object(name, verts, faces, mat, col, props=None):
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    me.validate()
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.001)
    bmesh.ops.dissolve_limit(bm, angle_limit=math.radians(1), verts=bm.verts, edges=bm.edges)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(mat)
    ob = bpy.data.objects.new(name, me)
    col.objects.link(ob)
    for k, v in (props or {}).items():
        ob[k] = v
    return ob


def tessellate(rings_xy):
    """rings_xy: [outer, hole, hole...] each a list of (x, y) without the closing point."""
    flat = [p for r in rings_xy for p in r]
    tris = geometry.tessellate_polygon([[Vector((x, y, 0)) for x, y in r] for r in rings_xy])
    return flat, [tuple(t) for t in tris]


def prism(rings_xy, z0, z1):
    flat, tris = tessellate(rings_xy)
    n = len(flat)
    verts = [(x, y, z1) for x, y in flat]
    faces = [t for t in tris]
    if z1 - z0 > 0.001:
        verts += [(x, y, z0) for x, y in flat]
        i = 0
        for r in rings_xy:
            m = len(r)
            for k in range(m):
                a, b = i + k, i + (k + 1) % m
                faces.append((a, b, b + n, a + n))
            i += m
    return verts, faces


def strip(points, width, z):
    """A flat ribbon along a polyline."""
    pts = [Vector((x, y)) for x, y in points]
    clean = [pts[0]]
    for p in pts[1:]:
        if (p - clean[-1]).length > 0.01:
            clean.append(p)
    if len(clean) < 2:
        return [], []
    half = width / 2
    left, right = [], []
    for i, p in enumerate(clean):
        d_in = (p - clean[i - 1]).normalized() if i > 0 else None
        d_out = (clean[i + 1] - p).normalized() if i < len(clean) - 1 else None
        d = (d_in + d_out) if (d_in and d_out) else (d_in or d_out)
        if d.length < 1e-6:
            d = d_in
        d.normalize()
        nrm = Vector((-d.y, d.x))
        scale = 1.0
        if d_in and d_out:
            cosang = max(0.35, nrm.dot(Vector((-d_in.y, d_in.x))))
            scale = 1.0 / cosang
        left.append(p + nrm * half * scale)
        right.append(p - nrm * half * scale)
    verts = [(v.x, v.y, z) for v in left] + [(v.x, v.y, z) for v in right]
    m = len(left)
    faces = [(i, i + 1, m + i + 1, m + i) for i in range(m - 1)]
    return verts, faces


def project_rings(rings, proj):
    out = []
    for ring, _outer in rings:
        pts = [proj(lon, lat) for lon, lat in ring]
        if len(pts) > 1 and pts[0] == pts[-1]:
            pts = pts[:-1]
        if len(pts) >= 3:
            out.append(pts)
    return out

# ------------------------------------------------------------------ build

def build():
    # clean scene
    for ob in list(bpy.data.objects):
        bpy.data.objects.remove(ob, do_unlink=True)
    for coll in list(bpy.data.collections):
        bpy.data.collections.remove(coll)
    for block in (bpy.data.meshes, bpy.data.materials, bpy.data.cameras, bpy.data.lights):
        for item in list(block):
            block.remove(item)

    osm = campus_osm.parse_osm(osm_path)
    feats = campus_osm.extract(osm, campus_osm.load_overrides(heights_csv))
    proj = campus_osm.LocalProjection(osm["bounds"])
    minlat, minlon, maxlat, maxlon = osm["bounds"]
    x0, y0 = proj(minlon, minlat)
    x1, y1 = proj(maxlon, maxlat)

    c_ground, c_areas = collection("Ground"), collection("Areas")
    c_roads, c_paths = collection("Roads"), collection("Paths")
    c_bldg, c_trees, c_cams = collection("Buildings"), collection("Trees"), collection("Cameras")
    c_ctx = collection("Context buildings")

    v, f = prism([[(x0, y0), (x1, y0), (x1, y1), (x0, y1)]], 0, 0)
    make_object("ground", v, f, material("ground"), c_ground)

    for a in feats["areas"]:
        if "rings" not in a:
            continue
        rings = project_rings(a["rings"], proj)
        if not rings:
            continue
        kind = a["kind"]
        v, f = prism(rings, 0, AREA_Z.get(kind, 0.03))
        make_object(f"area_{kind}_{slug(a['name']) or a['osm_id']}", v, f, material(kind if kind in PALETTE else "grass"),
                    c_areas, {"osm_id": a["osm_id"], "kind": kind, "name": a["name"]})

    for r in feats["roads"]:
        v, f = strip([proj(*p) for p in r["coords"]], r["width_m"], ROAD_Z)
        if v:
            make_object(f"road_{slug(r['name']) or r['osm_id']}", v, f, material("road"), c_roads,
                        {"osm_id": r["osm_id"], "highway": r["highway"]})
    for p in feats["paths"]:
        v, f = strip([proj(*q) for q in p["coords"]], p["width_m"], PATH_Z)
        if v:
            make_object(f"path_{p['osm_id']}", v, f, material("path"), c_paths, {"osm_id": p["osm_id"], "highway": p["highway"]})

    estimates = []
    for b in feats["buildings"]:
        rings = project_rings(b["rings"], proj)
        if not rings:
            continue
        top = b["height_m"]
        # a height you typed into heights.csv is never capped
        if not b["in_campus"] and CONTEXT_HEIGHT_CAP_M and b.get("height_source") != "override":
            top = min(top, CONTEXT_HEIGHT_CAP_M)
        v, f = prism(rings, b["min_height_m"], top)
        name = "bldg_" + (slug(b["name"]) or b["osm_id"])
        if bpy.data.objects.get(name):
            name += "_" + b["osm_id"]
        make_object(name, v, f, material("building" if b["in_campus"] else "context"), c_bldg if b["in_campus"] else c_ctx,
                    {"osm_id": b["osm_id"], "name": b["name"], "height_m": b["height_m"],
                     "height_source": b["height_source"], "in_campus": b["in_campus"]})
        if b["height_source"] == "estimate":
            estimates.append(name)

    # trees from natural=tree nodes: one shared low-poly mesh, instanced
    tree_nodes = [(lat, lon) for (lat, lon, tags) in osm["nodes"].values() if tags.get("natural") == "tree"]
    if tree_nodes:
        bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=True, segments=8, radius1=0.25, radius2=0.2, depth=2.0,
                              matrix=__import__("mathutils").Matrix.Translation((0, 0, 1.0)))
        crown = bmesh.ops.create_icosphere(bm, subdivisions=1, radius=2.2,
                                           matrix=__import__("mathutils").Matrix.Translation((0, 0, 3.6)))
        me = bpy.data.meshes.new("tree")
        bm.to_mesh(me)
        bm.free()
        me.materials.append(material("trunk"))
        me.materials.append(material("tree"))
        for poly in me.polygons:
            poly.material_index = 1 if poly.center.z > 2.0 else 0
        for i, (lat, lon) in enumerate(tree_nodes):
            ob = bpy.data.objects.new(f"tree_{i:03d}", me)
            x, y = proj(lon, lat)
            ob.location = (x, y, 0)
            c_trees.objects.link(ob)

    # cameras
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    w, h = x1 - x0, y1 - y0
    span = max(w, h)
    target = bpy.data.objects.new("camera_target", None)
    target.location = (cx, cy, 0)
    c_cams.objects.link(target)

    az, el = math.radians(CAMERA_AZIMUTH_DEG), math.radians(CAMERA_ELEVATION_DEG)
    dist = span * 2
    cam_iso = bpy.data.objects.new("Cam_Iso", bpy.data.cameras.new("Cam_Iso"))
    cam_iso.data.type = "ORTHO"
    cam_iso.data.ortho_scale = span * 1.15
    cam_iso.data.clip_end = dist * 4
    cam_iso.location = (cx + dist * math.cos(el) * math.sin(az),
                        cy + dist * math.cos(el) * math.cos(az),
                        dist * math.sin(el))
    con = cam_iso.constraints.new("TRACK_TO")
    con.target, con.track_axis, con.up_axis = target, "TRACK_NEGATIVE_Z", "UP_Y"
    c_cams.objects.link(cam_iso)

    cam_top = bpy.data.objects.new("Cam_Top", bpy.data.cameras.new("Cam_Top"))
    cam_top.data.type = "ORTHO"
    cam_top.data.ortho_scale = span * 1.02
    cam_top.data.clip_end = 2000
    cam_top.location = (cx, cy, 500)
    c_cams.objects.link(cam_top)

    sun = bpy.data.objects.new("Sun", bpy.data.lights.new("Sun", "SUN"))
    sun.data.energy = 3.0
    sun.rotation_euler = (math.radians(50), 0, math.radians(140))
    c_cams.objects.link(sun)

    sc = bpy.context.scene
    sc.camera = cam_iso
    sc.unit_settings.system = "METRIC"
    sc.render.resolution_x, sc.render.resolution_y = 3840, 2160
    sc.render.film_transparent = True
    sc.render.engine = "BLENDER_WORKBENCH"
    sh = sc.display.shading
    sh.light, sh.color_type = "FLAT", "MATERIAL"   # flat palette colours; cavity, outline and shadow give the form
    sh.show_cavity, sh.show_object_outline, sh.show_shadows = True, True, True
    sh.cavity_type = "BOTH"
    sh.shadow_intensity = 0.35
    sh.cavity_ridge_factor, sh.cavity_valley_factor = 1.0, 1.0
    sh.curvature_ridge_factor, sh.curvature_valley_factor = 1.0, 1.0
    sc.display.shadow_focus = 0.2
    sc.display.light_direction = (0.35, -0.45, 0.82)
    sc.view_settings.view_transform = "Standard"   # show palette colours as typed

    if dress_campus:
        dress_campus.dress(feats, proj, cam_iso, cam_top, target, os.path.dirname(heights_csv))

    # outputs
    blend_path = os.path.join(out_dir, "campus.blend")
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)
    glb_path = os.path.join(out_dir, "campus.glb")
    # labels are left out of the web model: a web viewer draws its own HTML labels
    lc = bpy.context.view_layer.layer_collection.children.get("Labels")
    if lc:
        lc.exclude = True
    bpy.ops.export_scene.gltf(filepath=glb_path, export_format="GLB", export_apply=True,
                              export_cameras=False, export_lights=False)
    if lc:
        lc.exclude = False
    if RENDER_PREVIEW:
        for cam, fname in ((cam_iso, "preview_iso.png"), (cam_top, "preview_top.png")):
            sc.camera = cam
            if dress_campus:
                dress_campus.orient_labels(cam)
            sc.render.resolution_x, sc.render.resolution_y = (3840, 2160) if cam is cam_iso else (2400, 1800)
            sc.render.filepath = os.path.join(out_dir, fname)
            try:
                bpy.ops.render.render(write_still=True)
            except Exception as e:  # headless machines without a GPU
                print("preview render skipped:", e)
        sc.camera = cam_iso
        if dress_campus:
            dress_campus.orient_labels(cam_iso)
        sc.render.resolution_x, sc.render.resolution_y = 3840, 2160
        bpy.ops.wm.save_as_mainfile(filepath=blend_path)

    print(f"buildings: {len(feats['buildings'])}, estimated heights: {len(estimates)}")
    print("saved", blend_path, "and", glb_path)


build()
