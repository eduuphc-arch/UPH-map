"""
campus_osm.py - read an OpenStreetMap export (map.osm) of the UPH Karawaci campus
and turn it into clean layers for Blender and QGIS.

Pure Python standard library: runs in Blender's Python and in any Python 3.9+.

Command line (writes GeoJSON layers for QGIS and a heights.csv you can edit):
    python campus_osm.py ../data/map.osm ../data

Heights, in this order:
  1. heights.csv override (levels or height_m you typed in)   -> source "override"
  2. OSM height=* tag                                          -> source "osm height"
  3. OSM building:levels=* tag x LEVEL_HEIGHT_M (+ roof)       -> source "osm levels"
  4. a default by building type                                -> source "estimate"
A name typed in the heights.csv "name" column replaces the OSM name (use it for "Building C" etc.).
"""
import csv
import json
import math
import os
import sys
import xml.etree.ElementTree as ET

LEVEL_HEIGHT_M = 3.8        # one storey, floor to floor
DEFAULT_LEVELS = {          # used only when OSM has no height or levels
    "university": 4, "college": 4, "school": 4, "office": 6, "commercial": 4,
    "dormitory": 8, "apartments": 10, "residential": 3, "retail": 2,
    "sports_hall": 3, "sports_centre": 3, "stadium": 3, "grandstand": 2,
    "parking": 4, "garage": 1, "roof": 1, "church": 3, "chapel": 3,
    "service": 1, "kiosk": 1, "shed": 1, "toilets": 1, "hut": 1,
    "yes": 3,
}

# ---------------------------------------------------------------- parsing

def parse_osm(path):
    """Return dict with nodes {id:(lat,lon,tags)}, ways {id:(refs,tags)}, relations {id:(members,tags)}, bounds."""
    tree = ET.parse(path)
    root = tree.getroot()
    nodes, ways, rels, bounds = {}, {}, {}, None
    for el in root:
        if el.tag == "bounds":
            bounds = tuple(float(el.get(k)) for k in ("minlat", "minlon", "maxlat", "maxlon"))
        elif el.tag == "node":
            tags = {t.get("k"): t.get("v") for t in el.findall("tag")}
            nodes[el.get("id")] = (float(el.get("lat")), float(el.get("lon")), tags)
        elif el.tag == "way":
            refs = [nd.get("ref") for nd in el.findall("nd")]
            tags = {t.get("k"): t.get("v") for t in el.findall("tag")}
            ways[el.get("id")] = (refs, tags)
        elif el.tag == "relation":
            members = [(m.get("type"), m.get("ref"), m.get("role")) for m in el.findall("member")]
            tags = {t.get("k"): t.get("v") for t in el.findall("tag")}
            rels[el.get("id")] = (members, tags)
    if bounds is None and nodes:
        lats = [n[0] for n in nodes.values()]
        lons = [n[1] for n in nodes.values()]
        bounds = (min(lats), min(lons), max(lats), max(lons))
    return {"nodes": nodes, "ways": ways, "relations": rels, "bounds": bounds}


def _way_coords(osm, refs):
    out = []
    for r in refs:
        n = osm["nodes"].get(r)
        if n is None:
            return None          # way cut by the export box
        out.append((n[1], n[0]))  # (lon, lat)
    return out


def _join_rings(segments):
    """Join open way segments of a multipolygon into closed rings."""
    rings, segs = [], [list(s) for s in segments if s]
    while segs:
        ring = segs.pop(0)
        changed = True
        while ring[0] != ring[-1] and changed:
            changed = False
            for i, s in enumerate(segs):
                if s[0] == ring[-1]:
                    ring += s[1:]
                elif s[-1] == ring[-1]:
                    ring += list(reversed(s))[1:]
                elif s[-1] == ring[0]:
                    ring = s[:-1] + ring
                elif s[0] == ring[0]:
                    ring = list(reversed(s))[:-1] + ring
                else:
                    continue
                segs.pop(i)
                changed = True
                break
        if len(ring) >= 4 and ring[0] == ring[-1]:
            rings.append(ring)
    return rings


def _ring_area(ring):
    a = 0.0
    for (x1, y1), (x2, y2) in zip(ring, ring[1:]):
        a += x1 * y2 - x2 * y1
    return a / 2.0

# ---------------------------------------------------------------- clipping to the export box

def clip_polyline(coords, bounds):
    """Cut a lon/lat polyline to the export rectangle. Returns a list of pieces."""
    minlat, minlon, maxlat, maxlon = bounds
    pieces, cur = [], []
    for (xa, ya), (xb, yb) in zip(coords, coords[1:]):
        t0, t1, dx, dy = 0.0, 1.0, xb - xa, yb - ya
        ok = True
        for p, q in ((-dx, xa - minlon), (dx, maxlon - xa), (-dy, ya - minlat), (dy, maxlat - ya)):
            if p == 0:
                if q < 0:
                    ok = False
                    break
            else:
                r = q / p
                if p < 0:
                    t0 = max(t0, r)
                else:
                    t1 = min(t1, r)
        if not ok or t0 > t1:
            if len(cur) > 1:
                pieces.append(cur)
            cur = []
            continue
        a = (xa + t0 * dx, ya + t0 * dy)
        b = (xa + t1 * dx, ya + t1 * dy)
        if not cur or cur[-1] != a:
            if len(cur) > 1:
                pieces.append(cur)
            cur = [a]
        cur.append(b)
        if t1 < 1.0:
            pieces.append(cur)
            cur = []
    if len(cur) > 1:
        pieces.append(cur)
    return pieces


def clip_ring(ring, bounds):
    """Sutherland-Hodgman clip of a closed lon/lat ring to the export rectangle."""
    minlat, minlon, maxlat, maxlon = bounds
    pts = ring[:-1] if ring and ring[0] == ring[-1] else list(ring)
    edges = [(lambda p: p[0] >= minlon, lambda a, b: _ix(a, b, 0, minlon)),
             (lambda p: p[0] <= maxlon, lambda a, b: _ix(a, b, 0, maxlon)),
             (lambda p: p[1] >= minlat, lambda a, b: _ix(a, b, 1, minlat)),
             (lambda p: p[1] <= maxlat, lambda a, b: _ix(a, b, 1, maxlat))]
    for inside, cut in edges:
        if not pts:
            break
        out = []
        for i, cur in enumerate(pts):
            prev = pts[i - 1]
            if inside(cur):
                if not inside(prev):
                    out.append(cut(prev, cur))
                out.append(cur)
            elif inside(prev):
                out.append(cut(prev, cur))
        pts = out
    return pts + [pts[0]] if len(pts) >= 3 else None


def _ix(a, b, axis, v):
    t = (v - a[axis]) / (b[axis] - a[axis])
    return (a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1]))

# ---------------------------------------------------------------- classify

AREA_KINDS = [  # (tag, values or None for any, kind)
    ("leisure", {"track"}, "track"),
    ("leisure", {"pitch"}, "pitch"),
    ("leisure", {"stadium", "sports_centre"}, "sports"),
    ("leisure", {"swimming_pool"}, "pool"),
    ("leisure", {"park", "garden"}, "garden"),
    ("amenity", {"parking"}, "parking"),
    ("landuse", {"grass", "recreation_ground", "village_green"}, "grass"),
    ("natural", {"water"}, "water"),
    ("natural", {"wood", "scrub", "grassland"}, "grass"),
    ("landuse", {"forest"}, "grass"),
    ("amenity", {"university", "college", "school"}, "campus"),
    ("landuse", {"education"}, "campus"),
]
ROAD_CLASSES = {
    "motorway": 14, "trunk": 12, "primary": 11, "secondary": 9, "tertiary": 8,
    "unclassified": 6, "residential": 6, "service": 4.5, "living_street": 5,
    "motorway_link": 7, "trunk_link": 7, "primary_link": 6, "secondary_link": 6, "tertiary_link": 5,
}
PATH_CLASSES = {"footway": 2.0, "path": 1.8, "pedestrian": 4.0, "cycleway": 2.0, "steps": 2.0, "corridor": 2.0}
POI_KEYS = ("amenity", "emergency", "entrance", "barrier", "shop", "tourism", "leisure")


def area_kind(tags):
    if tags.get("leisure") == "pitch" and tags.get("sport") == "athletics":
        return "track"          # UPH's running track is mapped as an athletics pitch ring
    for key, values, kind in AREA_KINDS:
        v = tags.get(key)
        if v is not None and (values is None or v in values):
            return kind
    return None


def _num(s):
    if s is None or not str(s).strip():
        return None
    try:
        return float(str(s).replace(",", ".").split()[0].rstrip("m"))
    except (ValueError, IndexError):
        return None


def load_overrides(path):
    out = {}
    if path and os.path.exists(path):
        with open(path, newline="", encoding="utf-8") as f:
            for row in csv.DictReader(f):
                out[row["osm_id"]] = row
    return out


def footprint_m2(ring):
    """Area in square metres of a lon/lat ring."""
    if not ring:
        return 0.0
    lat0 = sum(p[1] for p in ring) / len(ring)
    kx, ky = 111320.0 * math.cos(math.radians(lat0)), 110574.0
    return abs(_ring_area([(x * kx, y * ky) for x, y in ring]))


def point_in_ring(pt, ring):
    x, y = pt
    inside = False
    for (x1, y1), (x2, y2) in zip(ring, ring[1:]):
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
            inside = not inside
    return inside


def building_height(tags, osm_id, overrides, area_m2=None):
    o = overrides.get(osm_id)
    if o:
        if _num(o.get("height_m")):
            return _num(o["height_m"]), "override"
        if _num(o.get("levels")):
            return _num(o["levels"]) * LEVEL_HEIGHT_M, "override"
    h = _num(tags.get("height"))
    if h:
        return h, "osm height"
    lv = _num(tags.get("building:levels"))
    if lv:
        roof = _num(tags.get("roof:levels")) or 0
        return (lv + roof) * LEVEL_HEIGHT_M, "osm levels"
    btype = tags.get("building") or tags.get("building:part") or "yes"
    if btype == "yes" and area_m2 is not None and area_m2 < 150:
        return 2 * LEVEL_HEIGHT_M, "estimate"      # small footprint: house, kiosk or guard post
    return DEFAULT_LEVELS.get(btype, DEFAULT_LEVELS["yes"]) * LEVEL_HEIGHT_M, "estimate"


def extract(osm, overrides=None):
    """Return lists of features in lon/lat: buildings, areas, roads, paths, pois."""
    overrides = overrides or {}
    feats = {"buildings": [], "areas": [], "roads": [], "paths": [], "pois": []}
    used_in_rel = set()

    def add_polygon(oid, tags, rings):
        outer = [r for r in rings if r[0]]
        if not outer:
            return
        if "building" in tags or "building:part" in tags:
            if tags.get("building") in ("no",):
                return
            outer_ring = rings[0][0]
            h, src = building_height(tags, oid, overrides, footprint_m2(outer_ring))
            cx = sum(p[0] for p in outer_ring[:-1]) / max(1, len(outer_ring) - 1)
            cy = sum(p[1] for p in outer_ring[:-1]) / max(1, len(outer_ring) - 1)
            minh = _num(tags.get("min_height")) or (_num(tags.get("building:min_level")) or 0) * LEVEL_HEIGHT_M
            feats["buildings"].append({
                "osm_id": oid, "name": (overrides.get(oid, {}).get("name") or "").strip() or tags.get("name", ""), "building": tags.get("building", tags.get("building:part", "")),
                "levels": tags.get("building:levels", ""), "height_m": round(h, 1), "min_height_m": round(minh, 1),
                "height_source": src, "footprint_m2": round(footprint_m2(outer_ring)),
                "centroid": (cx, cy), "rings": rings})
        else:
            kind = area_kind(tags)
            if kind:
                feats["areas"].append({"osm_id": oid, "name": tags.get("name", ""), "kind": kind, "rings": rings})

    # multipolygon relations
    for rid, (members, tags) in osm["relations"].items():
        if tags.get("type") not in ("multipolygon", "building"):
            continue
        outers, inners = [], []
        for mtype, ref, role in members:
            if mtype != "way" or ref not in osm["ways"]:
                continue
            coords = _way_coords(osm, osm["ways"][ref][0])
            if not coords:
                continue
            (inners if role == "inner" else outers).append(coords)
            if not osm["ways"][ref][1] or set(osm["ways"][ref][1]) <= {"source", "note"}:
                used_in_rel.add(ref)
        if tags.get("type") == "building":
            continue
        for outer in _join_rings(outers):
            holes = [r for r in _join_rings(inners)]
            add_polygon("r" + rid, tags, [(outer, True)] + [(h, False) for h in holes])

    for wid, (refs, tags) in osm["ways"].items():
        if wid in used_in_rel or not tags:
            continue
        coords = _way_coords(osm, refs)
        if not coords or len(coords) < 2:
            continue
        closed = coords[0] == coords[-1] and len(coords) >= 4
        hw = tags.get("highway")
        is_area = closed and tags.get("area") != "no" and (
            "building" in tags or "building:part" in tags
            or (area_kind(tags) and (not hw or "leisure" in tags or "amenity" in tags)))
        if is_area:
            add_polygon("w" + wid, tags, [(coords, True)])
        elif hw in ROAD_CLASSES:
            feats["roads"].append({"osm_id": "w" + wid, "name": tags.get("name", ""), "highway": hw,
                                   "width_m": _num(tags.get("width")) or ROAD_CLASSES[hw], "coords": coords})
        elif hw in PATH_CLASSES or (hw and tags.get("area") != "yes"):
            feats["paths"].append({"osm_id": "w" + wid, "name": tags.get("name", ""), "highway": hw,
                                   "width_m": _num(tags.get("width")) or PATH_CLASSES.get(hw, 2.0), "coords": coords})
        elif tags.get("leisure") == "track" and not closed:
            feats["areas"].append({"osm_id": "w" + wid, "name": tags.get("name", ""), "kind": "track_line", "coords": coords})

    bounds = osm["bounds"]
    minlat, minlon, maxlat, maxlon = bounds
    for key in ("roads", "paths"):
        clipped = []
        for f in feats[key]:
            for i, piece in enumerate(clip_polyline(f["coords"], bounds)):
                g = dict(f, coords=piece)
                if i:
                    g["osm_id"] = f"{f['osm_id']}_{i}"
                clipped.append(g)
        feats[key] = clipped
    kept = []
    for a in feats["areas"]:
        if "rings" in a:
            rings = [(clip_ring(r, bounds), o) for r, o in a["rings"]]
            rings = [(r, o) for r, o in rings if r]
            if not rings or not rings[0][1]:
                continue
            a["rings"] = rings
        kept.append(a)
    feats["areas"] = kept

    campus = [a for a in feats["areas"] if a["kind"] == "campus" and "rings" in a]
    for b in feats["buildings"]:
        c = b.pop("centroid")
        b["in_campus"] = any(point_in_ring(c, a["rings"][0][0]) for a in campus)
        b["_in_box"] = minlon <= c[0] <= maxlon and minlat <= c[1] <= maxlat
    feats["buildings"] = [b for b in feats["buildings"] if b.pop("_in_box")]

    for nid, (lat, lon, tags) in osm["nodes"].items():
        if not tags:
            continue
        key = next((k for k in POI_KEYS if k in tags), None)
        if key or "name" in tags:
            feats["pois"].append({"osm_id": "n" + nid, "name": tags.get("name", ""),
                                  "type": f"{key}={tags[key]}" if key else "named", "lon": lon, "lat": lat})
    return feats

# ---------------------------------------------------------------- projection

class LocalProjection:
    """Flat metres around the centre of the export (good to a few cm at campus scale)."""
    def __init__(self, bounds):
        minlat, minlon, maxlat, maxlon = bounds
        self.lat0 = (minlat + maxlat) / 2
        self.lon0 = (minlon + maxlon) / 2
        self.kx = 111320.0 * math.cos(math.radians(self.lat0))
        self.ky = 110574.0

    def __call__(self, lon, lat):
        return ((lon - self.lon0) * self.kx, (lat - self.lat0) * self.ky)

# ---------------------------------------------------------------- outputs

def _ccw(ring, want_ccw):
    return ring if (_ring_area(ring) > 0) == want_ccw else list(reversed(ring))


def to_geojson(feats, outdir):
    os.makedirs(outdir, exist_ok=True)

    def poly(f):
        rings = [_ccw(r, outer) for r, outer in f["rings"]]
        return {"type": "Polygon", "coordinates": [[list(p) for p in r] for r in rings]}

    layers = {
        "buildings": [(poly(f), {k: v for k, v in f.items() if k != "rings"}) for f in feats["buildings"]],
        "areas": [(poly(f) if "rings" in f else {"type": "LineString", "coordinates": [list(p) for p in f["coords"]]},
                   {k: v for k, v in f.items() if k not in ("rings", "coords")}) for f in feats["areas"] if "rings" in f],
        "roads": [({"type": "LineString", "coordinates": [list(p) for p in f["coords"]]},
                   {k: v for k, v in f.items() if k != "coords"}) for f in feats["roads"]],
        "paths": [({"type": "LineString", "coordinates": [list(p) for p in f["coords"]]},
                   {k: v for k, v in f.items() if k != "coords"}) for f in feats["paths"]],
        "pois": [({"type": "Point", "coordinates": [f["lon"], f["lat"]]},
                  {k: v for k, v in f.items() if k not in ("lon", "lat")}) for f in feats["pois"]],
    }
    for name, items in layers.items():
        fc = {"type": "FeatureCollection", "name": name,
              "features": [{"type": "Feature", "properties": p, "geometry": g} for g, p in items]}
        with open(os.path.join(outdir, name + ".geojson"), "w", encoding="utf-8") as f:
            json.dump(fc, f, ensure_ascii=False)
    return {k: len(v) for k, v in layers.items()}


def write_heights_csv(feats, path):
    """List every building so heights can be corrected by hand. Keeps rows you already edited."""
    old = load_overrides(path)
    rows = []
    for b in sorted(feats["buildings"], key=lambda b: (not b["in_campus"], b["name"] == "", -b["footprint_m2"], b["osm_id"])):
        o = old.get(b["osm_id"], {})
        rows.append({"osm_id": b["osm_id"], "name": b["name"], "in_campus": "yes" if b["in_campus"] else "",
                     "building": b["building"], "footprint_m2": b["footprint_m2"],
                     "osm_levels": b["levels"], "current_height_m": b["height_m"], "height_source": b["height_source"],
                     "levels": o.get("levels", ""), "height_m": o.get("height_m", ""), "note": o.get("note", "")})
    with open(path, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0].keys()) if rows else ["osm_id", "levels", "height_m", "note"])
        w.writeheader()
        w.writerows(rows)


def main(argv):
    if len(argv) < 2:
        print(__doc__)
        return 1
    osm_path, outdir = argv[0], argv[1]
    heights = os.path.join(outdir, "heights.csv")
    osm = parse_osm(osm_path)
    feats = extract(osm, load_overrides(heights))
    counts = to_geojson(feats, outdir)
    write_heights_csv(feats, heights)
    est = sum(1 for b in feats["buildings"] if b["height_source"] == "estimate")
    print("layers:", counts)
    print(f"buildings with estimated height: {est} of {len(feats['buildings'])} (edit {heights})")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
