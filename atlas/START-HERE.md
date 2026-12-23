# UPH Campus Atlas V5

Lippo Karawaci · 17 December 2026

Open **UPH-Campus-V5.html** in desktop Chrome or Edge. The entire model is embedded for offline use. Click the current view name at the bottom to search 72 camera presets. The numbers printed on **UPH-V5-Review.jpg** match the list. The **Views** folder contains individual 1920 × 1080 exports.

## Daylight, plants and water (22 December 2026)

The viewer draws the scene in `render.js` and grows the plants in `flora.js`. The GLB holds no trees or hedges, only their positions and sizes (`Flora_plants`, `Flora_hedges`), so other glTF editors show points there.

- **Trees:** four shapes grown by repeated branching (two wide rain trees, two rounder crowns) with alpha-masked leaf sprays, plus a palm and a shrub. Trees within about 78 m are full geometry. Farther ones are pictures of the same trees, taken at start-up. Species are illustrative.
- **Shadows:** two shadow maps, one for the district and one that follows the view. Edges are sharp near the object and soften with distance.
- **Indirect light:** a grid of 5 m cells over the campus stores how much sky each spot sees. Sunlit ground adds a coloured bounce, and a screen pass adds contact shading. This is an approximation, not a lighting study.
- **Light shafts:** sunlight scattered in thin haze, in perspective views only.
- **Water:** the nearest visible water surface mirrors the scene. Other water in the same view mirrors the sky.
- **Surfaces:** fine grain, stains, rain streaks, grass tufts near the camera, and window panes that differ from each other. These are decorative and do not record real wear.
- **Picture quality:** in **Light & camera**. Automatic starts high (fast on touch devices) and steps down if movement is slow. The picture sharpens while the camera rests.
- **Bazaar:** two trees, on the garden side, as marked by the site owner.

## The district around the campus (22 December 2026)

The ground beyond the campus is now drawn out to about 1.3–1.8 km: Supermall Karawaci, Benton Junction, the Imperial Klub Golf course and its lakes, Amartapura, Fairview and Hillcrest, Siloam Hospital, Situ Kelapa Dua, the Jakarta–Merak toll road and the housing clusters. Views 57–70 cover it (71 is the Gate 2 sign), and **Layers → Surrounding buildings** hides the buildings.

- Building outlines, roads, water and the golf course come from an OpenStreetMap extract (`district_osm.json`, 22 December 2026).
- Heights are mapped for most of the towers. Houses, shops and Siloam (28 m) are estimates. Roof shapes, roof colours, tree positions and the bridge heights are illustrative.
- The ground is painted from a cover map: lawn, dry grass, scrub, tree canopy, bare soil, paving, sand and rooftops. `groundcover.py` works that map out from Esri World Imagery (Esri, Maxar, Earthstar Geographics and others). The photo itself is not in this project, only the class maps (`groundcover_far.png`, `groundcover_near.png`) and the drawn result (`ground_far.jpg`, about 1 m per pixel; `ground_near.jpg`, about 0.34 m per pixel around the campus).
- Trees stand where the map shows canopy. Their exact trunk positions and sizes are not surveyed.
- The vegetable plots, pond, marsh and helipads are traced by eye in `features.py`. The imagery is undated here and may be a few years old.
- Red and pale patches in some housing areas are rooftops that OpenStreetMap has no building outline for. They are painted flat, not modelled.
- To change it, edit the settings at the top of `district.py` (`EDGE` for the extent, `HEIGHT` for heights) or trace features in `features.py`. Run `python ground_paint.py far`, `python ground_paint.py near` and `python district.py`, then `node model.mjs`, `node validate.cjs` and `node build.cjs`.

### Supermall Karawaci, MaxxBox and the padel clubs

Built in `malls.mjs` from the footprints in `malls.json`. `district.py` reads the same file to keep mapped roads, houses and trees clear of them.

- **Supermall Karawaci:** outline from OpenStreetMap, roofs traced from satellite (boulevard block with the green dome, crescent roof, central barrel, north entrance). The east side with planted parking decks and the terracotta East Lobby canopy follows campus drone photos 0207 and 0211. The architect's website also shows a faceted panel facade for the boulevard side. The satellite image shows a plain pale wall, so that is what is modelled. Roof heights are estimates.
- **U Residence:** four towers that OpenStreetMap lacks. Positions and the height of about 150 m come from their lean in the satellite image. Floor lines counted there: about 44, 44 and 51. The fourth (48) is a guess.
- **MaxxBox Lippo Village:** outline and roof parts from OpenStreetMap and satellite. No usable exterior photo was found, so wall colours, columns, sign positions and heights are placeholders.
- **Ace Padel Club:** west of MaxxBox, on the site that is cleared ground in the satellite image. Five padel and two pickleball courts follow the club's published court layout. Materials follow its published interior photos. The roof shape and outer walls are estimates.
- **Rally Point Courts:** four courts in a glazed hall with orange gables, from its published interior photos. It stands at the map pin on its booking page, on the plot east of MaxxBox. The hall's direction, its size (26 x 56 m) and the outside sign are estimates.

## Where to look

| View | What to inspect |
| --- | --- |
| 40 and 54 | The vertical UPH sign and red crest face Paddock on a square brick return between the two glazed elevations. |
| 41 and 45 | The entrance landing is open. The cross and inscription are on the wall facing Food Junction. The outer handrails remain beside the steps. |
| 46 | Use free flight to enter C through the opening beside the cross. The short vestibule ends at an interior door. |
| 47 | The barrier runs along Paddock parking to the existing hedge. Views 37–39 and 44 show the underpass and gates. Toggle **Raise Paddock arms** in Layers. |
| 48 | The garden sign carries the red university seal and full name. The freestanding Grab sign has been removed. |
| 49 and 55 | The seven basketball signs use the university artwork with the full name. The separate UPH College identity is retained on the College buildings. |
| 50 and 51 | The pool deck is open along the Annex. Follow the tiled walkway where the blue stands used to be. |
| 52 and 53 | Stand on each of the two modeled balconies to inspect floor depth, columns, recessed windows, doors and railings overlooking the pool. |

## Dimensions and references

The seven marked images supplied for V5 guide the cross, opening, square return, parking barrier, signage and poolside work. The **UPH_LOGO.svg.webp** asset supplied with the project contains the red circular seal with the university name. The model uses this artwork on C, the garden monument, the basketball signs and the Paddock sign.

The C entrance has a modeled clear height of **2.05 m** and a width of **1.24 m**. Its vestibule, the wall setback, balcony depths, door and window spacing and end conditions are estimated from the marked views. The interior beyond the vestibule is outside the model. Existing terrain and campus-wide elevation controls carry over from V4.

## Viewer controls and site levels

1. Open **Layers → Ground & roads only** and select **North-up plan** to inspect the circulation network without buildings and trees. Turn the layer off before reviewing the entrances.
2. Select **Drive and garden steps**, **B brick walk**, **Bazaar terrace**, **D drive and flag terrace**, **D service road**, **Pool to F**, **G crossing** and **Track bank** to follow the surface changes. Use **Gate 2** and **Gate 2 exit** for the two vehicle portals. Toggle **Raise Gate 2 arms** under Layers.
3. Hold Shift and click a visible surface to read the model elevation in metres. The main garden walk is 0.00 m. A click on a tree, roof, car, raised curb or painted line measures that item. Hide obstructing layers for a clearer reading. The lower-right readout tracks camera height over the approximate underlying grade.
4. In Free fly, drag to look, use WASD to move, Q/E to descend/ascend, and the wheel for speed. Hold Space for precision and Shift for faster travel. Keys 1, 2 and 3 choose flight, orbit and plan. Press 3 again for the isometric view. R returns to the overview. L toggles labels. B saves a local view. P opens image export. H hides the controls and Esc restores them. The viewer allows travel through walls.

## What the levels mean

The model has **no surveyed vertical datum**. All elevations below are relative values chosen for this visualization. The display rounds the mesh height to centimetres for comparisons within the model. That precision does not describe real-world accuracy.

| Sample location | Approximate model level | Evidence and interpretation |
| --- | ---: | --- |
| Garden walk at the eagle | 0.00 m | Reference plane for the other values. |
| Paddock passage and portal | -0.07 m | Local asphalt plane, excluding the speed hump and painted lines. |
| C front approach | -0.39 m | Paved area before the exterior steps. The upper landing is about +0.31 m. |
| Gate 1 inbound drive | −0.50 m | Three visible steps and a raised sidewalk at the garden sign. The step count is observed. Individual rises and the driveway grade are estimated. |
| Top landing at the sign | +0.01 m | Nearly level with the paths behind it. |
| Matahari lane beside Gate 2 | −0.35 m | Relative height is inferred. The mapped lift gate helps locate the approach. |
| B east promenade | −0.03 m | A broad brick walkway beside the building, with darker courses and raised edges. |
| Bazaar yard | −0.39 m | The retaining edge is visible in the ground photos. Its exact drop is unknown. |
| D west forecourt | 0.00 m | Connects to the main walk and entrance. |
| D parking | −0.12 m | Interlocking paving, estimated bay spacing and gentle transitions. |
| Pool apron | +0.40 m | Retains the raised pool deck from the prior model. |
| Lane at F | −0.06 m | Road and stair alignment follow the oblique drone views. |
| Grass beside the track | −1.44 m | The field is kept level with a graded bank alongside it. Its drop is the least certain large change on site. |

The most useful measurements for recalibration would be the vertical difference between the F drive and track, the risers at the garden sign and Bazaar, and the levels at both gates. The terrain, road widths, parking counts, gate spans and clearance values are unsuitable for construction, surveying, drainage calculations or accessibility decisions.

## Reference coverage

- Built on the V3 terrain revision, its V2 base model and supplied OpenStreetMap export. The campus working frame is rotated 19° from north. The GLB uses metres and Y up. The viewer restores the local site frame.
- Reviewed the six DJI images numbered 0207–0212, garden/B/HOPE/Bazaar stills and selected frames from the 101827 walkthrough. The 0208 and 0211 views inform the pool and D–F roadway. Image 0209 informs the G bend and the track edge. Ground photos 123521, 123526 and 123528 distinguish the brick walk, tree surrounds and recessed yard. The opening of 101827 shows the garden steps, road medallion and paving.
- Used the prior walkthrough notes for 100401, 101028. The UPH direction sign at Gate 2 (video 5:50-5:54) and the entry canopy use the official UPH artwork in one colour. Gate 2 (`gate2.mjs`) follows 101028 from 4:40 to 6:14 and the site owner's notes: the entry portal stands forward by Menara Matahari, the exit portal is set back on the southern drive, each has two lanes, and the tan curved shelter belongs to the separate Matahari lane. The two-arch gate leads to the south car park. B has six floors. Distances between these items, the lane islands and the Matahari arcade depth are estimated from the video and the aerial photo. The Paddock panel uses the supplied UPH mark.
- The earlier terrain pass compared road and building locations against Esri World Imagery. That pass used Mapzen Terrain Tiles and Copernicus GLO-30 (S07 E106) only to review broad changes. The coarse products respond to vegetation and building roofs, so the campus mesh uses editable estimated grades. The attempted DEMNAS samples returned unusable extreme values and were discarded. Source imagery, terrain rasters and personal videos are excluded from this archive.
- The south and rear parking courts, tree islands, surrounding development and overpass details have less photographic coverage. The bridge approaches follow OSM layer information with an estimated deck rise. White and yellow markings, tree spacing, vehicles and drainage covers are illustrative. 


## Eagle statue

The monument is built in `eagle.mjs`. Three photographs were solved for their camera positions against the brick pillar, and the bird's landmarks (bill, wing fingers, tail, talons, branch, rock) were measured from them, mostly to within about 5 cm of each other. View 72, **Eagle statue**, is a close look.

- **From the photographs:** pose, heading (west, over the plaque), wing outline, the raised right foot, the branch and stepped base, the plaque text, and the posts on the west, north and south sides.
- **From walkthrough 100401 (3:38–3:46):** the posts on the east side and the shape of the pebble bed.
- **Estimated:** overall scale, from a pillar width of 0.92 m (about 4.7 m to the wing tips); the back of the bird, which no photograph shows closely; individual small feathers and pebbles.

## Model checks

The GLB passed Khronos glTF validation with zero errors and zero warnings. Its bytes match the model embedded in the HTML. All 29 selected clearance checks passed, with nine rays per check. These include the C entrance into the vestibule, the clear landing, both balcony corridors, the pool walkway, the Paddock parking aisle, portal lanes and underpass. The source includes **checks.json** and **validation.json**. The checks address selected paths in the model. They do not establish real-world safety or surveyed clearance.

The elevation audit in **levels_audit.json** records 4,216 samples along ten site surface profiles. It excludes added geometry such as the speed hump, balcony slabs and stairs.

## Edit and rebuild

Import **Karawaci-V5.glb** into Blender or another glTF editor. The site surfaces are named under **Site_works**. Rigid structures, steps, entrance details and the two sets of barrier arms are separate groups. Keep your edited file separate from generated builds.

Edit the Paddock passage, portal and sign in `paddock.mjs`. Edit the C façade, entrance, steps, roof and gallery in `building-c.mjs`. Both are called by `model.mjs`. The pool walkway, Annex wall opening and balcony construction are in `annex-pool.mjs`. The Paddock perimeter panels, university sign materials and clearance checks are in `model.mjs`. The lane alignment and paving are in `paving.py` and the grade controls in `profile.mjs`. The named cameras are in `app.js`. Keep the names of both Paddock arms and the signal groups for the viewer controls.

In the source folder, Node.js 24 can regenerate the scene using the bundled plan geometry.

```sh
npm ci
node model.mjs
node validate.cjs
node build.cjs
```

For a geometry change, adjust the estimated controls in `profile.mjs` and run the commands above. Update rigid stairs and landings in `model.mjs` when changing their endpoint levels. For a change to the footprint, edit `paving.py` or the garden path controls in `walks.mjs`. The optional plan rebuild requires Python 3.12 with NumPy, Pillow and Shapely 2.1 or newer. After installing dependencies run the following in order.

```sh
node walks.mjs
python paving.py
node model.mjs
node validate.cjs
python levels_audit.py
node build.cjs
```

The source build creates Karawaci.glb and UPH-Campus.html in that directory. To embed a separately edited GLB with compatible transforms and names, save it as Karawaci.glb there and run only the last command. The viewer expects the named groups from V5. The archive includes both precomputed plan data and the original V2 mesh input.

## Credits

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Original [UPH-map repository](https://github.com/eduuphc-arch/UPH-map/tree/0e59de190c97d29ecdcc04b2404b40e8f38344a1) and the supplied V2 project. Reference sources include [Esri World Imagery](https://www.arcgis.com/home/item.html?id=10df2279f9684e4a9f6a7f08febac2a9), [Mapzen Terrain Tiles](https://registry.opendata.aws/terrain-tiles/), and [Copernicus DEM](https://registry.opendata.aws/copernicus-dem/). Three.js and font notices are in the source folder. Retain map credits when sharing exports. This review package grants no additional rights in university marks or third-party materials.

## If the picture is blank

The viewer prepares its shaders before the first picture. If the graphics card is reset, it rebuilds the picture at **Fast** quality; after a second reset, or if the first picture comes out as one flat colour, it switches to a plain single-pass picture. If nothing works it shows a message naming the graphics hardware. Code: `verify`, `simple` and the `webglcontextlost` / `webglcontextrestored` handlers in `draw.js`; `warm`, `revive`, `simplify` and `blank` in `render.js`.
