"""
render_angles.py - render the campus from several angles in one go.

  blender -b output/campus.blend -P scripts/render_angles.py -- 242 152 62 332
  (numbers = azimuths: where the camera stands, 0 = north, 90 = east, 180 = south, 270 = west)
  add  el=50  for a steeper view (35.264 = isometric, 90 = plan).

Saves output/angles/iso_<azimuth>.png. The .blend itself is not changed.
In the Blender window you don't need this: select Camera_Orbit and rotate it (R Z), and the labels follow.
"""
import os
import sys

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import dress_campus  # noqa: E402

args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
el = None
azimuths = []
for a in args:
    if a.startswith("el="):
        el = float(a[3:])
    else:
        azimuths.append(float(a))
azimuths = azimuths or [242, 152, 62, 332]

sc = bpy.context.scene
out = os.path.join(os.path.dirname(bpy.data.filepath), "angles")
os.makedirs(out, exist_ok=True)
sc.camera = bpy.data.objects["Cam_Iso"]
dress_campus.orient_labels(sc.camera)
for az in azimuths:
    dress_campus.set_view(az, el)
    sc.render.filepath = os.path.join(out, f"iso_{int(az):03d}" + (f"_el{int(el)}" if el else "") + ".png")
    bpy.ops.render.render(write_still=True)
    print("saved", sc.render.filepath)
