"""N08, the "precision object" lane: a white Chinese-style paper cut. A fern fiddlehead follows the shared question
mark, with leaflets cut on both sides and a sawtooth-edged opening around it. The top sheet sits over a second
sheet; a low sun throws the cut edges' shadows onto it. The cut pattern itself (mask.png, white = paper) is drawn
by scripts/blender_shots.py from the guide curve, so the frond sits exactly on the guide.

  blender -b --factory-startup --python scripts/blender/n08_papercut.py -- <curve.json> <out frame folder> [frames]
  (mask.png must sit next to curve.json)
"""
import bpy, math, os, sys

argv = sys.argv[sys.argv.index("--") + 1:]
mask = os.path.join(os.path.dirname(argv[0]), "mask.png")
out = argv[1]
frames = int(argv[2]) if len(argv) > 2 else 24
W, H = 1920, 1080

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.engine = "BLENDER_EEVEE"
sc.render.resolution_x, sc.render.resolution_y = W, H
sc.render.fps = 24
sc.frame_start, sc.frame_end = 1, frames
sc.view_settings.view_transform = "AgX"
sc.view_settings.look = "AgX - Medium High Contrast"
sc.view_settings.exposure = 0.45
ee = sc.eevee
for k, v in (("taa_render_samples", 64), ("use_shadows", True), ("shadow_resolution_scale", 1.0)):
    if hasattr(ee, k):
        setattr(ee, k, v)

world = bpy.data.worlds.new("w")
sc.world = world
world.use_nodes = True
world.node_tree.nodes["Background"].inputs[0].default_value = (0.80, 0.80, 0.82, 1)
world.node_tree.nodes["Background"].inputs[1].default_value = 0.32

cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
sc.collection.objects.link(cam)
cam.data.type = "ORTHO"
cam.data.ortho_scale = W / 100
cam.location = (0, 0, 20)
sc.camera = cam


def paper_material(name, color, img=None):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bs = nt.nodes["Principled BSDF"]
    bs.inputs["Base Color"].default_value = color
    bs.inputs["Roughness"].default_value = 0.92
    tc = nt.nodes.new("ShaderNodeTexCoord")
    fib = nt.nodes.new("ShaderNodeTexNoise")  # paper fibre
    fib.inputs["Scale"].default_value = 90.0
    fib.inputs["Detail"].default_value = 8.0
    nt.links.new(tc.outputs["Object"], fib.inputs["Vector"])
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.06
    nt.links.new(fib.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bs.inputs["Normal"])
    if img:
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = bpy.data.images.load(img)
        tex.image.colorspace_settings.name = "Non-Color"
        tex.interpolation = "Cubic"
        nt.links.new(tc.outputs["UV"], tex.inputs["Vector"])
        nt.links.new(tex.outputs["Color"], bs.inputs["Alpha"])
        if hasattr(m, "surface_render_method"):
            m.surface_render_method = "DITHERED"
        else:
            m.blend_method = "CLIP"
        if hasattr(m, "use_transparent_shadow"):
            m.use_transparent_shadow = True
    return m


# under sheet: a little greyer, so the openings read
bpy.ops.mesh.primitive_plane_add(size=40, location=(0, 0, -0.26))
under = bpy.context.object
under.data.materials.append(paper_material("under", (0.66, 0.64, 0.60, 1)))

# top sheet: exactly the frame, cut by the mask
bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 0, 0))
top = bpy.context.object
top.scale = (W / 100, H / 100, 1)
top.data.materials.append(paper_material("top", (0.96, 0.95, 0.92, 1), mask))

# a low, soft sun from the upper left: the cut edges cast short shadows down and right
sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
sun.data.energy, sun.data.angle, sun.data.color = 6.5, math.radians(1.8), (1.0, 0.96, 0.90)
sc.collection.objects.link(sun)
sun.rotation_mode = "XYZ"
elev = math.radians(32)
for f, az in ((1, 128.0), (frames, 131.5)):  # the light drifts a few degrees: the shadows breathe
    a = math.radians(az)
    sun.rotation_euler = (math.pi / 2 - elev, 0, a - math.pi / 2)
    sun.keyframe_insert("rotation_euler", frame=f)

sc.render.image_settings.file_format = "PNG"
sc.render.filepath = out.rstrip("/\\") + "/f_"
bpy.ops.render.render(animation=True)
print("done")
