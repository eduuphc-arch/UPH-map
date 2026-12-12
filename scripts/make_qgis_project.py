"""
make_qgis_project.py - writes campus.qgs (QGIS project) and a .qml style next to each layer.

    python make_qgis_project.py ../data ../qgis

Run campus_osm.py first so the GeoJSON layers exist. Layers are linked with relative paths,
so keep the data/ and qgis/ folders side by side. Project CRS: WGS 84 / UTM zone 48S (EPSG:32748),
metres, which Qgis2threejs needs for correct building heights.
"""
import json
import math
import os
import sys
import uuid
from xml.sax.saxutils import escape, quoteattr

CRS_4326 = """<spatialrefsys nativeFormat="Wkt"><proj4>+proj=longlat +datum=WGS84 +no_defs</proj4><srsid>3452</srsid><srid>4326</srid><authid>EPSG:4326</authid><description>WGS 84</description><projectionacronym>longlat</projectionacronym><ellipsoidacronym>EPSG:7030</ellipsoidacronym><geographicflag>true</geographicflag></spatialrefsys>"""
CRS_UTM = """<spatialrefsys nativeFormat="Wkt"><proj4>+proj=utm +zone=48 +south +datum=WGS84 +units=m +no_defs</proj4><srid>32748</srid><authid>EPSG:32748</authid><description>WGS 84 / UTM zone 48S</description><projectionacronym>utm</projectionacronym><ellipsoidacronym>EPSG:7030</ellipsoidacronym><geographicflag>false</geographicflag></spatialrefsys>"""


def rgba(rgb, a=255):
    return f"{rgb[0]},{rgb[1]},{rgb[2]},{a}"


def opt(**kw):
    return "".join(f'<Option name="{k}" type="QString" value={quoteattr(str(v))}/>' for k, v in kw.items())


DD = '<data_defined_properties><Option type="Map"><Option name="name" type="QString" value=""/><Option name="properties"/><Option name="type" type="QString" value="collection"/></Option></data_defined_properties>'


def fill_symbol(name, color, outline=(150, 150, 145), width=0.26):
    return (f'<symbol type="fill" name="{name}" alpha="1" clip_to_extent="1" force_rhr="0">{DD}'
            f'<layer class="SimpleFill" enabled="1" locked="0" pass="0"><Option type="Map">'
            + opt(color=rgba(color), outline_color=rgba(outline), outline_style="solid",
                  outline_width=width, outline_width_unit="MM", style="solid", joinstyle="miter")
            + f'</Option>{DD}</layer></symbol>')


def line_symbol(name, color, width, style="solid"):
    return (f'<symbol type="line" name="{name}" alpha="1" clip_to_extent="1" force_rhr="0">{DD}'
            f'<layer class="SimpleLine" enabled="1" locked="0" pass="0"><Option type="Map">'
            + opt(line_color=rgba(color), line_width=width, line_width_unit="MM", line_style=style,
                  capstyle="round", joinstyle="round")
            + f'</Option>{DD}</layer></symbol>')


def marker_symbol(name, color, outline, size, shape="circle"):
    return (f'<symbol type="marker" name="{name}" alpha="1" clip_to_extent="1" force_rhr="0">{DD}'
            f'<layer class="SimpleMarker" enabled="1" locked="0" pass="0"><Option type="Map">'
            + opt(name=shape, color=rgba(color), outline_color=rgba(outline), outline_width=0.4,
                  outline_width_unit="MM", size=size, size_unit="MM", outline_style="solid")
            + f'</Option>{DD}</layer></symbol>')


TEAL, GOLD = (0, 95, 97), (254, 190, 0)
AREA_STYLE = [  # kind, label, colour
    ("campus", "Campus boundary", (229, 240, 236)), ("track", "Running track", (242, 193, 78)),
    ("pitch", "Pitch", (141, 187, 126)), ("parking", "Parking", (207, 207, 203)),
    ("grass", "Grass and trees", (191, 216, 176)), ("garden", "Garden", (176, 208, 160)),
    ("sports", "Sports area", (205, 222, 214)), ("pool", "Pool", (124, 195, 217)), ("water", "Water", (124, 195, 217)),
]


def renderer(layer):
    if layer == "buildings":
        return ('<renderer-v2 type="RuleRenderer" symbollevels="0" enableorderby="0" forceraster="0"><rules key="root">'
                '<rule key="r_campus" symbol="0" filter="&quot;in_campus&quot;" label="Campus buildings"/>'
                '<rule key="r_other" symbol="1" filter="ELSE" label="Other buildings"/></rules><symbols>'
                + fill_symbol("0", (215, 212, 204), TEAL, 0.4) + fill_symbol("1", (232, 231, 227))
                + '</symbols></renderer-v2>')
    if layer == "areas":
        cats = "".join(f'<category value="{k}" symbol="{i}" label={quoteattr(lbl)} render="true"/>' for i, (k, lbl, _) in enumerate(AREA_STYLE))
        syms = "".join(fill_symbol(str(i), c, c, 0.1) for i, (_, _, c) in enumerate(AREA_STYLE))
        return (f'<renderer-v2 type="categorizedSymbol" attr="kind" symbollevels="0" enableorderby="0" forceraster="0">'
                f'<categories>{cats}</categories><symbols>{syms}</symbols></renderer-v2>')
    single = {
        "roads": line_symbol("0", (200, 200, 196), 1.2),
        "paths": line_symbol("0", (160, 160, 154), 0.5, "dash"),
        "pois": marker_symbol("0", GOLD, TEAL, 2.4),
        "event_pins": marker_symbol("0", TEAL, (255, 255, 255), 5.0),
    }[layer]
    return f'<renderer-v2 type="singleSymbol" symbollevels="0" enableorderby="0" forceraster="0"><symbols>{single}</symbols></renderer-v2>'


def labeling(field, size=9):
    return (f'<labeling type="simple"><settings calloutType="simple"><text-style fieldName="{field}" fontFamily="Poppins" '
            f'fontSize="{size}" fontSizeUnit="Point" textColor="0,95,97,255" fontWeight="50" isExpression="0">'
            f'<text-buffer bufferDraw="1" bufferSize="1" bufferSizeUnits="MM" bufferColor="255,255,255,255"/></text-style>'
            f'<placement placement="1" dist="1" distUnits="MM"/><rendering obstacle="1" drawLabels="1"/></settings></labeling>')


GEOM = {"buildings": "Polygon", "areas": "Polygon", "roads": "Line", "paths": "Line", "pois": "Point", "event_pins": "Point"}
TITLES = {"event_pins": "Event pins (edit per event)", "pois": "Points from OSM (gates, library, shops)",
          "buildings": "Buildings (height_m for 3D)", "paths": "Footpaths", "roads": "Roads", "areas": "Areas (track, pitch, parking)"}
ORDER = ["event_pins", "pois", "buildings", "paths", "roads", "areas"]


def utm48s(lon, lat):
    """WGS84 lon/lat to UTM zone 48S metres (standard transverse Mercator series)."""
    a, f, k0 = 6378137.0, 1 / 298.257223563, 0.9996
    e2 = f * (2 - f)
    ep2 = e2 / (1 - e2)
    lon0 = math.radians(105.0)
    phi, lam = math.radians(lat), math.radians(lon)
    n = a / math.sqrt(1 - e2 * math.sin(phi) ** 2)
    t, c = math.tan(phi) ** 2, ep2 * math.cos(phi) ** 2
    A = math.cos(phi) * (lam - lon0)
    m = a * ((1 - e2 / 4 - 3 * e2 ** 2 / 64 - 5 * e2 ** 3 / 256) * phi
             - (3 * e2 / 8 + 3 * e2 ** 2 / 32 + 45 * e2 ** 3 / 1024) * math.sin(2 * phi)
             + (15 * e2 ** 2 / 256 + 45 * e2 ** 3 / 1024) * math.sin(4 * phi)
             - (35 * e2 ** 3 / 3072) * math.sin(6 * phi))
    x = k0 * n * (A + (1 - t + c) * A ** 3 / 6 + (5 - 18 * t + t ** 2 + 72 * c - 58 * ep2) * A ** 5 / 120) + 500000
    y = k0 * (m + n * math.tan(phi) * (A ** 2 / 2 + (5 - t + 9 * c + 4 * c ** 2) * A ** 4 / 24
                                       + (61 - 58 * t + t ** 2 + 600 * c - 330 * ep2) * A ** 6 / 720)) + 10000000
    return x, y


def extent(data_dir):
    xs, ys = [], []
    with open(os.path.join(data_dir, "areas.geojson"), encoding="utf-8") as f:
        fc = json.load(f)
    feats = [ft for ft in fc["features"] if ft["properties"].get("kind") == "campus"] or fc["features"]
    for ft in feats:
        for ring in ft["geometry"]["coordinates"]:
            for lon, lat in ring:
                xs.append(lon)
                ys.append(lat)
    return min(xs), min(ys), max(xs), max(ys)


def write_event_pins(data_dir, center):
    path = os.path.join(data_dir, "event_pins.geojson")
    if os.path.exists(path):
        return
    fc = {"type": "FeatureCollection", "name": "event_pins", "features": [{
        "type": "Feature", "geometry": {"type": "Point", "coordinates": list(center)},
        "properties": {"name": "Contoh pin (hapus)", "category": "info", "event": "", "note": "Sample pin, delete me"}}]}
    with open(path, "w", encoding="utf-8") as f:
        json.dump(fc, f, ensure_ascii=False)


def main(data_dir, out_dir):
    os.makedirs(out_dir, exist_ok=True)
    minlon, minlat, maxlon, maxlat = extent(data_dir)
    write_event_pins(data_dir, ((minlon + maxlon) / 2, (minlat + maxlat) / 2))
    rel = os.path.relpath(data_dir, out_dir).replace(os.sep, "/")
    ids = {name: f"{name}_{uuid.uuid5(uuid.NAMESPACE_URL, 'uph-campus-' + name).hex[:12]}" for name in ORDER}

    tree, layers = [], []
    for name in ORDER:
        src = f"{rel}/{name}.geojson"
        r = renderer(name)
        lab = labeling("name") if name in ("event_pins", "pois") else ""
        tree.append(f'<layer-tree-layer id="{ids[name]}" name={quoteattr(TITLES[name])} source="{src}" providerKey="ogr" checked="Qt::Checked" expanded="1"><customproperties/></layer-tree-layer>')
        layers.append(
            f'<maplayer type="vector" geometry="{GEOM[name]}" labelsEnabled="{1 if lab else 0}" autoRefreshEnabled="0" refreshOnNotifyEnabled="0" readOnly="0">'
            f'<id>{ids[name]}</id><datasource>{src}</datasource><layername>{escape(TITLES[name])}</layername>'
            f'<srs>{CRS_4326}</srs><provider encoding="UTF-8">ogr</provider>{r}{lab}</maplayer>')
        with open(os.path.join(data_dir, name + ".qml"), "w", encoding="utf-8") as f:
            f.write("<!DOCTYPE qgis PUBLIC 'http://mrcc.com/qgis.dtd' 'SYSTEM'>\n"
                    f'<qgis version="3.34.0" styleCategories="Symbology|Labeling" labelsEnabled="{1 if lab else 0}">{r}{lab}</qgis>\n')

    x0, y0 = utm48s(minlon, minlat)
    x1, y1 = utm48s(maxlon, maxlat)
    pad = 60
    qgs = f"""<!DOCTYPE qgis PUBLIC 'http://mrcc.com/qgis.dtd' 'SYSTEM'>
<qgis projectname="UPH Karawaci campus map" version="3.34.0-Prizren" saveUser="" saveDateTime="">
  <homePath path=""/>
  <title>UPH Karawaci campus map</title>
  <projectCrs>{CRS_UTM}</projectCrs>
  <layer-tree-group><customproperties/>{''.join(tree)}<custom-order enabled="0"/></layer-tree-group>
  <mapcanvas name="theMapCanvas" annotationsVisible="1">
    <units>meters</units>
    <extent><xmin>{x0 - pad:.2f}</xmin><ymin>{y0 - pad:.2f}</ymin><xmax>{x1 + pad:.2f}</xmax><ymax>{y1 + pad:.2f}</ymax></extent>
    <rotation>0</rotation>
    <destinationsrs>{CRS_UTM}</destinationsrs>
    <rendermaptile>0</rendermaptile>
  </mapcanvas>
  <projectlayers>{''.join(layers)}</projectlayers>
  <properties>
    <Paths><Absolute type="bool">false</Absolute></Paths>
    <Measurement><DistanceUnits type="QString">meters</DistanceUnits><AreaUnits type="QString">m2</AreaUnits></Measurement>
  </properties>
</qgis>
"""
    path = os.path.join(out_dir, "campus.qgs")
    with open(path, "w", encoding="utf-8") as f:
        f.write(qgs)
    print("wrote", path)


if __name__ == "__main__":
    if len(sys.argv) < 3:
        print(__doc__)
        sys.exit(1)
    main(sys.argv[1], sys.argv[2])
