# UPH Karawaci 3D campus map

Built from your OpenStreetMap export (`data/map.osm`). One data folder feeds two outputs:
a Blender scene for print and screen renders, and a QGIS project for the interactive web map.

```
campus-3d-map/
  data/      map.osm, heights.csv, the GeoJSON layers and their QGIS styles (.qml)
  scripts/   campus_osm.py, build_campus_blender.py, dress_campus.py, make_qgis_project.py
  output/    campus.blend, campus.glb, preview_iso.png, preview_top.png
  qgis/      campus.qgs
```

## V5 (`atlas/`) is the current version

`atlas/` holds the V5 project (17 December 2026) and is where new work happens. It takes the finished Blender model
(`atlas/campus.glb`, the same file as `output/campus.glb`) and adds terrain levels, both gates, C's entrance,
the Annex balconies, parking, signs and its own viewer. `atlas/START-HERE.md` explains the views, levels and files.
The rest of this README describes the earlier Blender and QGIS pipeline that produced that base model.

The Lippo Karawaci district around the campus comes from `atlas/district.py` and `atlas/district_osm.json`.

To rebuild (Node.js, about 20 seconds):
```
cd atlas
npm ci
node model.mjs
node validate.cjs
node build.cjs
```
This writes `Karawaci.glb`, `UPH-Campus.html` (one file, works offline) and `web/` (for hosting: a small page with
the model beside it). They are left out of git because they are large and can be rebuilt. The 14 view exports in the original
zip are not in the repo either.

Keep the folders together. The Blender script and the QGIS project find the data by relative path.

## What is real and what is estimated

- Footprints, roads, the track, the pitch, parking and the campus boundary come straight from OSM.
- 13 buildings sit inside the campus boundary. Only 2 have a real height in OSM (13 and 11 floors).
  The other 11 are estimates: 4 floors for `building=university`, 8 for the dormitory, 3 for the sports hall,
  at 3.8 m per floor. `heights.csv` marks each one in the `height_source` column.
- OSM does not name the UPH buildings (B, C, D, E/UPH College, F, G, HOPE and so on), and has no toilets,
  first aid or security points. Those come from you (see "Filling the gaps").
- Towers outside campus (U Residence and others) are capped at 30 m in Blender so they don't
  hide the campus. Change `CONTEXT_HEIGHT_CAP_M` in the Blender script to show them full height.
  A height typed into `heights.csv` (`levels` or `height_m`) is never capped.

## Web viewer (`index.html`)

`index.html` at the repo root shows `output/campus.glb` in 3D in any browser: drag to orbit, right-drag to pan,
scroll or pinch to zoom. Buttons switch between the isometric view (azimuth 242, like `Cam_Iso`) and a north-up plan,
and turn labels, trees and auto-spin on or off. Click a building to see its name, floors, height and where the height
comes from (read live from `data/heights.csv`). Each panel shows the building's model id (`bldg_...`), and
"Copy reference" copies it so you can point to an exact building when asking for changes.

Labels come from the label anchors in the model; the label meshes themselves are hidden in the browser.
After a rebuild in Blender, just replace `output/campus.glb` and reload.

To run it locally (browsers won't load the model from a plain file):
```
python -m http.server 8000
```
then open http://localhost:8000. To put it online, turn on GitHub Pages for the repo (Settings > Pages,
deploy from branch, root folder).

## 1. Fix heights and names: `data/heights.csv`

Open it in Excel or Google Sheets. Campus buildings are listed first. For any row, fill in either
`levels` (floors) or `height_m`, and optionally a `name` such as "Building C". Save as CSV.
Your values beat OSM and the estimates. Check floor counts against your drone footage and Google Earth's 3D view,
or ask facilities staff.

## 2. Regenerate the layers (Python 3, no extra packages)

```
cd scripts
python campus_osm.py ../data/map.osm ../data
```

This rewrites the GeoJSON layers and keeps your edits in `heights.csv`.
If you download a fresh `map.osm` later, run the same command.

## 3. Blender (tested with Blender 5.3; should work on 4.2 or newer)

Either open `output/campus.blend` as it is, or rebuild it:

- In Blender: Scripting tab, Open `scripts/build_campus_blender.py`, Run Script.
  Note: it clears the open scene first, so run it in a new file.
- Or from a terminal:

```
blender -b -P scripts/build_campus_blender.py -- data/map.osm output data/heights.csv
```

It saves `campus.blend` and `campus.glb` and renders two previews.
Colours, camera angle and render size are in the `SETTINGS` block at the top of the script.
The scene has collections for Ground, Areas, Roads, Paths, Buildings, Context buildings and Trees,
and two cameras: `Cam_Iso` (isometric) and `Cam_Top` (plan view). Every building object is named with its OSM id,
so you can find it in `heights.csv`.

Blosm is still useful on top of this if you want terrain or a satellite ground image: import those with Blosm
into the same file and leave its buildings off, since the script already made them.

`campus.glb` opens in any glTF viewer and works with `<model-viewer>` on a web page.

## Styling pass (dress_campus.py) - added 12 Dec 2026

`build_campus_blender.py` now calls `scripts/dress_campus.py` before it saves, so every rebuild comes out styled:

- Building names come from the `name` column in `heights.csv`. Matched so far from the old isometric map and the
  satellite view: B, D, F, G. Chapel, MYC, Basketball Court, Futsal Court, Grandstand, Dormitory.
  Rows marked "check:" in the `note` column are matches to confirm on site (especially G. Chapel vs MYC).
  Still unnamed: the long block along the toll road (w661054033), the octagonal 11-floor tower (w173551665)
  and its annex (w661054039).
- The pool block (w661054038) is set to 1 floor because the pool is open-air on the satellite view; a pool surface
  sits on it. Move or resize the pool with `POOL` in the script.
- Colours by type: academic (cream), sports (light teal), residential (sand), surroundings (pale grey).
  Campus grounds are lawn; the track is terracotta.
- About 600 low-poly trees are scattered over the lawn (OSM has none here), clear of buildings, roads, parking and the track.
  `TREE_SPACING_M` and `TREE_SEED` control density and layout.
- Labels (collection "Labels") float above each named building and face whichever camera renders.
  `LABEL_SKIP` hides a name from the render without deleting it (Grandstand is hidden because it crowds Futsal Court).
  Labels are left out of `campus.glb`; a web viewer draws its own.
- Event pins from `data/event_pins.geojson` appear in collection "Event pins", coloured by category.
  The sample pin is still there; delete it in the GeoJSON (or QGIS) and rebuild.
- `Cam_Iso` is framed on the campus at azimuth 242, which lines the campus grid up with the isometric axes and puts
  the entrance bottom-left, like the old map. `Cam_Top` is a north-up plan.
- Renders: `preview_iso.png` 3840x2160 and `preview_top.png` 2400x1800, transparent background, Workbench engine.
- Towers outside the campus are now capped at 30 m (`CONTEXT_HEIGHT_CAP_M`) so they don't hide B.

### Update 12 Dec 2026 (afternoon): drone photos

Checked against six drone shots and two ground photos (D:\[EDUTECH PILOT PROJECTS]\DENAH KAMPUS UPH\REFERENCE),
with the satellite view aligned to the model to about 2-3 m.

- Confirmed: D (brick, green hipped roof, spire, arched entrance facing the quad), F (13-floor teal glass tower,
  terracotta frame), Grandstand, Futsal Court, Dormitory (now 9 floors), Basketball Court (now a 10 m hall).
- G. Chapel is most likely the tall white box at the west end of the toll-road row (now 26 m). G. Chapel vs MYC still to confirm.
- The pool is at ground level with bleachers; the pool block is now a 0.6 m deck.
- Buildings are coloured after their real materials (`LOOKS` and `LOOK_BY_ID` in dress_campus.py).
- New layer `data/extra_blocks.geojson` for masses OSM doesn't have. It opens in QGIS like the other layers
  (add it as a vector layer). Properties: `height_m`, optional `min_height_m`, optional `roof_peak_m` (pyramid/hipped roof),
  `style` (a key from `LOOKS`), `name` (gives it a label), `note`. Currently:
  - the 8-floor white/brick block north of the pool (unnamed: what is it called?)
  - D's spire tower over the arched entrance
  - the red-roofed low buildings north of the dormitory (rough footprint)
- Not modelled yet: the blue court beside the red-roofed buildings, the glass canopies around the Basketball Court,
  B (no photos of it yet; HOPE is its round west wing).

### Update 12 Dec 2026 (v4): names, garden photos, any camera angle

- Names confirmed: A (octagon tower + square, in front of B), B (HOPE = curved glass west wing, now drawn in teal glass),
  C (Grand Chapel on floors 6-7), D, F, Paddock (long block along the toll road), Annex (8 floors, north of the pool).
  Neighbouring landmarks Dynaplast and Menara Matahari get grey labels (`CONTEXT_LABELS`).
  Menara Matahari is still cut at 30 m (`CONTEXT_HEIGHT_CAP_M`); its real height is about 160 m.
- B is beige concrete, as in the ground photos. Trees are now wide rain trees (`TREE_SPACING_M` = 12).
  Campus footpaths are brick (`PATH_COLOUR`); OSM only has two of them, so most garden paths are still missing.

Any angle, in the Blender window:
- `Camera_Orbit` (the circle at the campus centre) holds `Cam_Iso`. Select it and rotate on Z (R Z) to spin the view,
  on X (R X) to tilt it. Labels follow the camera on their own (Copy Rotation constraint), so no script is needed.
- Numpad 0 looks through the camera. F12 renders.
- Before rendering from `Cam_Top`, point the labels at it: in the Python console run
  `import sys; sys.path.insert(0, bpy.path.abspath("//../scripts")); import dress_campus; dress_campus.orient_labels(bpy.data.objects["Cam_Top"])`.

Any angle, in a batch from the command line (the .blend is not changed):
```
blender -b output/campus.blend -P scripts/render_angles.py -- 242 152 62 332
blender -b output/campus.blend -P scripts/render_angles.py -- 200 el=55
```
Azimuth = where the camera stands (0 north, 90 east, 180 south, 270 west); `el=` sets the elevation
(35.264 isometric, 90 plan). Renders go to `output/angles/`.

Working in the .blend by hand: anything you change by hand is lost when you re-run the build script, so put
lasting changes (names, floors) in `heights.csv` or the script settings. For one-off event maps, open `campus.blend`,
save a copy under the event's name, and add stages, tents and arrows in a new collection there.

The .blend was saved with Blender 5.3. If the office computer runs an older Blender and the file won't open
cleanly, rebuild it there from the script (section 3); the script uses long-standing API.

### Update 12 Dec 2026 (v5): building D in detail, garden layer, rain trees

Checked against the REFERENCE photos (6 drone shots, the D aerial and facade photos, 31 garden photos) and
Esri satellite imagery.

**Building D** is now modelled in detail (`D_DETAIL` in `dress_campus.py`): green hipped roofs over the main block and
the west cross wing, a white top storey and cornice, white-framed windows on every floor, the brick tower with twin
arched windows and a dark shingle spire just north of the big white arch on the west face, and the flat-topped brick
stair block on the east side. The parts are children of D's building object (collection "Building details"), so
clicking D in the web viewer selects all of it. The old spire block was taken out of `extra_blocks.geojson`.
Positions are in metres on the campus grid from D's south-west corner; the comment above `D_DETAIL` explains them.

**New layer `data/garden.geojson`** (opens in QGIS like the others; collection "Garden" in Blender). Each feature
has a `kind`:
- `path` (line, `width_m`): brick-paver garden paths
- `plaza` (polygon, `surface`: paving, herringbone or promenade): D's forecourt ring, the bazaar plaza, the red
  promenade along B's east side
- `lawn` (polygon): the round lawn in the forecourt
- `gazebo` (point, `size_m`), `monument` (point: the eagle monument)
- `flagpoles` (line, `count`, `height_m`): poles spread evenly along the line
- `sign_wall` (line, `height_m`, optional `colour`: concrete): the Proverbs 3:5 wall, the UPH sign

The forecourt in front of D's arch is placed from satellite. The rest of the garden (path routes, gazebos,
monument, bazaar plaza) is laid out from the ground photos, because the tree canopy hides it on satellite.
Every feature has a `note`; "Position approximate" means move it in QGIS if it's off, then rebuild.
Trees keep clear of everything in this layer.

Garden fixes from the photo taken behind the eagle monument: the monument stands on the axis of D's arch, four paths
cross in an X at it, a north-south path runs between it and the forecourt, and the two gazebos are south of it (one
beside the promenade along B). The sample event pin is gone; `event_pins.geojson` keeps one row with no location so
QGIS still has the name, category and event fields when you add pins.

From the UPH virtual tour: black lamp posts and benches along every garden path (`GARDEN_LAMP_SPACING_M`,
`GARDEN_BENCH_SPACING_M`), purple planting beds round some trees (`kind` = `bed` in `garden.geojson`; each gets a
tree), and two gazebo styles (`style` = `thatch` or `shingle` with a red brick base).

**Paddock and E**: OSM draws them as one outline (w661054033). `extra_blocks.geojson` now has both as separate
blocks, footprints from satellite: Paddock is the long strip along the toll road, E the block between it and the
Basketball Court. A new property `replaces` on an extra block removes the OSM building with that id, so the old
outline is gone from the model. (The OSM row for w661054033 stays in `heights.csv` and `buildings.geojson`, which
come from OSM; edit Paddock's and E's heights in `extra_blocks.geojson`.) Both are 4 floors, an estimate.

**Trees** are now rain trees with a 6.5 m clear trunk, two leaning limbs and a wide flat crown (`TREE_TRUNK_M`),
planted a little denser (`TREE_SPACING_M` = 10).

## 4. QGIS (3.28 or newer) and Qgis2threejs

1. Open `qgis/campus.qgs`. The layers are already styled in Edutech teal and gold, in UTM 48S (metres).
2. Add event points to "Event pins": toggle editing, Add Point Feature, fill `name`, `category`
   (toilet, first_aid, security, stage, registration, info) and `event`. Delete the sample pin.
3. Install Qgis2threejs: Plugins > Manage and Install Plugins > search "Qgis2threejs".
4. Web > Qgis2threejs Exporter. In the layer panel tick Buildings, Areas, Roads and Event pins.
5. Buildings layer properties: Type "Extruded", Height = field `height_m`. Colour from the layer style.
   Tick "Attributes" so a click shows the building name.
6. Event pins: Type "Point" or "Icon", tick "Attributes" and add a label from `name`.
7. File > Export to Web. Template "Mobile" works best on phones (3DViewer is the desktop option).
   Export to a new folder.
8. That folder is a static site. Drag it into Netlify, or push it to your GitHub repo as usual.

The project was written by a script and checked as valid XML, but QGIS isn't available on this machine, so it
hasn't been opened in QGIS itself. If a layer shows a red warning, right click > Repair Data Source and point it at
the file in `data/`. Each layer's style also lives in a `.qml` file next to it, which QGIS loads on its own.

To rebuild the QGIS project after re-running step 2: `python scripts/make_qgis_project.py data qgis`.
It won't overwrite your event pins.

## Filling the gaps without a site walk

- Building names and floors: drone footage, Google Earth 3D, the UPH campus map pages, facilities staff.
- Toilets, first aid, security, entrances: ask the event organiser or building management, then add them as event pins.
- Do not trace from Google Earth into OpenStreetMap itself (its licence doesn't allow it).
  Using it to check your own local files is fine.

### Tower heights (12 Dec)

- Building A and Menara Dynaplast are now as tall as F (50.6 m), and Menara Matahari, an apartment
  tower, is 100 m (about twice F). These are set in the `height_m` column of `data/heights.csv`.
- `CONTEXT_HEIGHT_CAP_M` no longer cuts a building whose height you set in `heights.csv`, so Matahari
  and Dynaplast show at the heights above instead of 30 m.

### Garden layout from the sketch (12 Dec)

- The garden paths in `data/garden.geojson` were traced from a sketch drawn over the viewer and projected onto
  the ground plan: two entrance paths from the UPH sign near A, the arcs past MYC and the Basketball Court, and
  the paths meeting at the eagle monument.
- The horizontal Universitas Pelita Harapan sign now stands at the garden entrance near A (photo 123323), with
  paved steps in front.
- The forecourt circle in front of D is moved south of the arch axis, just north of the car park (photo 123551).
  The Proverbs wall curves round its east and south side, and the flags stand in a row on the strip between D and
  the car park.
- The eagle monument and both gazebos are at the positions marked on the sketch.
- The big herringbone field in front of B is the Bazaar area (photo 123528).

### Building D proportions and the Proverbs wall (12 Dec)

- D's west bay (the part that sticks out 2.8 m) now has the tower at its north end, standing slightly proud of the
  facade from the ground up and rising two storeys above the eaves to a 13 m spire. The arch sits just south of
  the tower under a small hip roof. Roof pitch lowered to 24°, the east block raised to about ridge height, and
  the windows are fewer and wider, with tall ones on the ground floor (drone and ground photos of the front).
- The Proverbs 3:5 wall now starts ("Trust in...") south-east of the forecourt circle near D's south-west corner
  and curves round the circle's south side, facing the garden. The flags stand in an arc on the lawn behind it.
  A lawn strip covers the north edge of the OSM car park outline, which reaches too far north there.

### E height, track shape, Google Earth check (12 Dec)

- E is 6 floors. Its 6th floor sits half a storey above the Annex's 5th floor, so its roof is at about 20.9 m;
  the Annex is 8 floors (30.4 m) and Paddock 15.2 m (`data/extra_blocks.geojson`).
- The running track and the field inside it are drawn as an exact stadium shape: two 82 m straights joined by
  half circles (outer radius 47.8 m, inner 37.3 m), fitted to the OSM outline. Change `TRACK` in
  `dress_campus.py` to adjust it.
- Checked against Google Earth: the car park south of D now runs about 60 m further south (a new "Car park
  (south part)" area in `data/garden.geojson`).

### Bazaar, garden path to B, eagle, more realistic viewer (13 Dec)

- The Bazaar area is a rectangle on the campus grid in front of B, with open grass (no trees) behind it.
- A straight garden path runs past the west side of the Bazaar and joins B's covered walkway (traced from a sketch).
- The eagle monument stands just off the path, north of the Bazaar, where the sketch marks it.
- Lawn areas in `garden.geojson` now keep trees off them.
- The football pitch has white markings (lanes, halfway line, centre circle, boxes, goals), and the Soccer Stand
  has its row of white arched canopies. The dormitory is labelled **G (Dormitory)**.
- The web viewer adds procedural textures when the model loads: facades per building (F's teal glass grid, the
  Annex's white, glass and brick bands, the white breeze-block screen on E and Paddock, brick for D, MYC and G),
  roofs (green metal on D, corrugated metal on the halls, concrete slabs), grass, asphalt, pavers, herringbone,
  water and a striped pitch, plus leafy tree crowns and soft reflections on glass. Nothing in `campus.glb` changes;
  the mapping is in `applyRealism()` in `index.html`. Labels that would overlap a nearer one are hidden until you
  move the view.

### Brick and white facades, the towers (13 Dec)

- Viewer facades: C (the chapel building), MYC, E and the Annex are red brick with white bands and window frames.
  E's top 2 floors are white with windows; C's top 2 floors (the Grand Chapel) are white.
- A and Menara Dynaplast are octagonal blue glass towers with a glass pyramid roof and a spire
  (`GLASS_TOWERS` in `dress_campus.py`).
- Menara Matahari has a podium to about 46 % of its height with a dark band, a set-back tower above it, a dark band
  near the top, a crown and masts (`MATAHARI` in `dress_campus.py`).

### Basketball Court (13 Dec)

- The Basketball Court is a semi-indoor hall: glass walls 7 m high between brick pillars every 8.5 m, with white
  bases, caps, fascia and plinth, under one arched metal roof that spans from the garden side to the back and
  overhangs 1.5 m (`COURT` in `dress_campus.py`).

### Annex, E, Paddock and C from street view (13 Dec)

- **Paddock** is about 10 m: a cream ground floor with white-framed windows, a band of green glass above it and a
  white roof slab that overhangs 1.8 m (`PADDOCK_SLAB` in `dress_campus.py`). Its height is in `extra_blocks.geojson`.
- **E** has the "UPH College" sign on its roof, at the edge facing the toll road (`E_SIGN`).
- **C** (viewer): two brick floors with white bands at the bottom, four floors of green glass with white vertical fins,
  and a solid white top floor.
- **Annex** (viewer): white, with brick bands under the windows on the lower five floors and plain white upper floors.

### Aerial photos (13 Dec)

- Paddock has the dark "UPH Global Campus" panel on its toll-road side, opposite E, rising above the roof slab
  (`PADDOCK_SIGN` in `dress_campus.py`; the viewer draws the logo and text).
- Viewer facades: E's brick floors have a white band at each floor line; the Annex has four brick floors with white
  bands under four white floors.

### Virtual-tour screenshots, flowing paths (13 Dec)

- Garden paths: the sketched lines are simplified (Douglas-Peucker, 2.5 m) and drawn as smooth curves through what
  is left, 3 m wide (`flowing()` in the garden generator). The viewer paves them with fan-pattern cobbles.
- **Gym**: the curved brick pavilion on white stilts between the garden, the pool and D; its upper floor is the
  UPH College gym (`GYM` in `dress_campus.py`).
- **UPH College sign wall**: brick wall with the blue sign beside the gate into the Basketball Court (`COLLEGE_WALL`).
- **Glass canopy** on white posts behind the UPH sign, from C / MYC towards B (`CANOPIES`; add more there).
- Viewer facades: MYC has an open ground-floor arcade with brick piers, a glass first floor and brick floors with
  white bands and window strips; the Annex (pool side) has a white ground floor, two open corridor floors with
  railings, brick floors and white upper floors.

### Drone shot over the court, canopies, trees (13 Dec)

- The glass canopy across HOPE and C is removed (`CANOPIES` is empty).
- **Basketball Court**: the OSM outline includes the glass-roofed gaps to MYC and E, so the hall is pulled in 8 m
  from both sides (`inset_west_m`, `inset_north_m` in `COURT`) and those strips are glass canopies on steel posts
  (`COURT_CANOPIES`). An Annex-side canopy is configured too, but is only built where the court and Annex face each other.
- **MYC / C entrance canopy** at MYC's south-west corner, from the canopy photo (`ENTRANCE_CANOPY`).
- **MYC** is 5 floors (19 m) from the drone shot; **E**'s top floors are a white breeze-block screen (viewer).
- The **UPH College** roof sign sits at E's east end, facing the toll road. The **gym** curve is flipped.
- **Trees**: no purple beds; crowns are clusters of smooth leaf clumps on forked limbs instead of one flat dome.

### Walk videos (15 Dec)

Four walk-around videos (about 25 minutes), read as stills every 3 seconds. Changes from them:

- **D forecourt**: a wide paved forecourt in front of D's arch, out to the ring (`D forecourt` in `garden.geojson`).
- **Bazaar area**: nine young trees in square pits across the brick field (`tree_pit` points; `scale` sizes the tree).
- **UPH College wall** stands in the glass-roofed strip between the court and E, at its west end, its sign facing
  the court; the stairs to E's first floor run beside it (`COLLEGE_WALL`).
- **Covered strips** between the court and MYC / E are paved with grey tiles (`_glass_roof` adds a floor).
- **Paddock**: the "UPH Global Campus" panel is on the facade, between the ground floor and the roof slab, not above
  the roof (`PADDOCK_SIGN`; the viewer draws it for the new 15 x 5.2 m panel).
- Checked and unchanged: D's tower left of the arch (seen from the garden), the gym on white stilts by the pool,
  the MYC food junction arcade, the court's arched roof on brick pillars.

### Pool courtyard (15 Dec)

- Covered walkways round the pool (`POOL_COURT`, `_pool_court()` in `dress_campus.py`): metal roofs on brick
  pillars with white bases, along D's side of the pool and across the gym end. The floors under them are tiled.
- The lane between the pool and the Annex is left open: a clear paved path, as it is normally.
- No spectator seating: the blue seats in the walk video belong to the Basketball Court and were only there for an event.

### Gym and the court's open side (15 Dec)
From the walk video (6:24–7:45) and the user's sketch on the viewer:
- **Gym:** two curved brick wings on white stilts, joined at a narrow waist, and a taller two-storey block joining them to the Annex (court photo, 15 Dec). It fills the strip between the Basketball Court and the pool, from near D's north end to the Annex. The wings' court faces bow out towards the court; the pool side has a chamfered notch at the waist. The open ground floor is the underpass from the pool to the court, with a low brick wall and black railing on the pool side and an enclosed core at the north end. Settings: `GYM` in `scripts/dress_campus.py`.
- **Basketball Court:** the side facing the gym is open (no glass, no glass gable), so the underpass opens onto the court. The court floor is drawn (red surround, two blue courts).
- **Gym, pool side (pool photo, 15 Dec):** the south wing's face is straight; at the waist an angled face steps out to the north wing's front corner, whose face curves back towards the Annex; the tall block is set back again.
- **Annex canopy:** a metal canopy on diagonal struts, cantilevered about 5.5 m from the Annex's pool face above its two open corridor floors, from the gym block to the east end. Settings: `ANNEX_CANOPY`.

### UPH College logo, stairs to E1 and the lobby (15 Dec)
- **Logo:** the official logo is `img/uph_college_logo.webp` (5.5 : 1). The viewer puts it on three boards: the College wall facing the court (11 × 2 m), above the lobby doors (4.4 × 0.8 m) and on E's roof facing the toll road (13.2 × 2.4 m). In Blender these boards are plain teal (`logo_college`, `logo_lobby`, `logo_e`).
- **College wall, stairs and lobby (user sketch, 15 Dec):** all three face MYC, in the glass-roofed strip between MYC and the Basketball Court. The wall stands on the court's west edge at its north end, the logo on its west face. The stairs to E's first floor rise north from the wall's end to a landing at E. The lobby doors (white frame, two green glass doors, "LOBBY" letters, logo above) are on E's south face at the MYC end of the strip. Settings: `COLLEGE_WALL`, `LOBBY` in `scripts/dress_campus.py`.
- **Basketball Court, MYC side:** no glass wall: a black fence runs along it up to the College wall. Only the bay nearest the garden keeps its glass and its two brick pillars. The glass gable above the west end is gone too.
- **Lobby, revised (user photos and walk video 3:24–3:51):** the logo wall now ends about 4.5 m short of the court's north end. From there the stairs (2.4 m wide, black treads) rise north just west of the wall line, with a solid white side wall towards MYC and a black handrail on the court side, to a landing at E's first floor in front of a wood-slat wall carrying the logo. The lobby is the white box under the top of the stairs and the landing: its glass front faces MYC, with "LOBBY" above the doors. The head of the strip is paved through to the road side.
