"""N01, the "precision object" lane: a forged square-bar steel hook, its curled end still glowing, lying on a dark
machined steel plate. Built and rendered by Blender from the shared question-mark curve, so it sits exactly on the
guide (no calibration). Top-down orthographic camera, locked: 1 Blender unit = 100 output pixels.

  blender -b --factory-startup --python scripts/blender/n01_hook.py -- <curve.json> <out frame folder> [frames]

curve.json: [[x, y], ...] in output pixels, from the stem's bottom (below the frame) to the hook's free end,
written by scripts/blender_shots.py.
"""
import bpy, json, math, os, sys
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1:]
pts_px = json.load(open(argv[0]))
out = argv[1]
frames = int(argv[2]) if len(argv) > 2 else 24
W, H = 1920, 1080


def to_world(p, z=0.0):
    return Vector(((p[0] - W / 2) / 100, -(p[1] - H / 2) / 100, z))


# ---------- scene ----------
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.engine = "BLENDER_EEVEE"
sc.render.resolution_x, sc.render.resolution_y = W, H
sc.render.fps = 24
sc.frame_start, sc.frame_end = 1, frames
sc.view_settings.view_transform = "AgX"
sc.view_settings.look = "AgX - Medium High Contrast"
ee = sc.eevee
for k, v in (("taa_render_samples", 64), ("use_shadows", True), ("use_raytracing", True)):
    if hasattr(ee, k):
        setattr(ee, k, v)

world = bpy.data.worlds.new("w")
sc.world = world
world.use_nodes = True
world.node_tree.nodes["Background"].inputs[0].default_value = (0.02, 0.02, 0.022, 1)
world.node_tree.nodes["Background"].inputs[1].default_value = 1.0

cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
sc.collection.objects.link(cam)
cam.data.type = "ORTHO"
cam.data.ortho_scale = W / 100
cam.data.sensor_fit = "HORIZONTAL"
cam.location = (0, 0, 20)
sc.camera = cam

# ---------- the steel plate ----------
bpy.ops.mesh.primitive_plane_add(size=40, location=(0, 0, -0.3))
plate = bpy.context.object
m = bpy.data.materials.new("plate")
m.use_nodes = True
nt = m.node_tree
bs = nt.nodes["Principled BSDF"]
bs.inputs["Metallic"].default_value = 0.85
tc = nt.nodes.new("ShaderNodeTexCoord")
noise = nt.nodes.new("ShaderNodeTexNoise")
noise.inputs["Scale"].default_value = 14.0
noise.inputs["Detail"].default_value = 6.0
nt.links.new(tc.outputs["Object"], noise.inputs["Vector"])
ramp = nt.nodes.new("ShaderNodeValToRGB")
ramp.color_ramp.elements[0].color = (0.010, 0.010, 0.011, 1)
ramp.color_ramp.elements[0].color = (0.022, 0.021, 0.021, 1)
ramp.color_ramp.elements[1].color = (0.034, 0.033, 0.032, 1)
nt.links.new(noise.outputs["Fac"], ramp.inputs["Fac"])
nt.links.new(ramp.outputs["Color"], bs.inputs["Base Color"])
rr = nt.nodes.new("ShaderNodeMapRange")
rr.inputs[3].default_value, rr.inputs[4].default_value = 0.35, 0.7
nt.links.new(noise.outputs["Fac"], rr.inputs[0])
nt.links.new(rr.outputs[0], bs.inputs["Roughness"])
# fine machining scratches as bump
wave = nt.nodes.new("ShaderNodeTexWave")
wave.inputs["Scale"].default_value = 60.0
wave.inputs["Distortion"].default_value = 6.0
nt.links.new(tc.outputs["Object"], wave.inputs["Vector"])
bump = nt.nodes.new("ShaderNodeBump")
bump.inputs["Strength"].default_value = 0.08
nt.links.new(wave.outputs["Fac"], bump.inputs["Height"])
nt.links.new(bump.outputs["Normal"], bs.inputs["Normal"])
plate.data.materials.append(m)

# ---------- the hook: a square bar along the curve ----------
prof = bpy.data.curves.new("prof", "CURVE")
prof.dimensions = "2D"
sp = prof.splines.new("POLY")
s = 0.27  # half width: about 54 px across, the guide's "mid" stroke
sp.points.add(3)
for i, (x, y) in enumerate(((-s, -s), (s, -s), (s, s), (-s, s))):
    sp.points[i].co = (x, y, 0, 1)
sp.use_cyclic_u = True
prof_obj = bpy.data.objects.new("prof", prof)
sc.collection.objects.link(prof_obj)
prof_obj.hide_render = True
prof_obj.location = (0, 0, -50)

cu = bpy.data.curves.new("hook", "CURVE")
cu.dimensions = "3D"
cu.bevel_mode = "OBJECT"
cu.bevel_object = prof_obj
cu.use_fill_caps = False
sp = cu.splines.new("POLY")
sp.points.add(len(pts_px) - 1)
bottom_y = max(p[1] for p in pts_px)
for i, p in enumerate(pts_px):
    v = to_world(p, 0.0)
    sp.points[i].co = (v.x, v.y, v.z, 1)
    # twisted handle: the part near and below the frame's bottom edge turns slowly
    twist = max(0.0, (p[1] - 860) / 400)
    sp.points[i].tilt = twist * math.pi
    k = i / (len(pts_px) - 1)
    sp.points[i].radius = 1.0 if k < 0.86 else 1.0 - 0.6 * ((k - 0.86) / 0.14) ** 1.4
hook = bpy.data.objects.new("hook", cu)
sc.collection.objects.link(hook)
hook.rotation_mode = "XYZ"

end = to_world(pts_px[-1])
hm = bpy.data.materials.new("steel")
hm.use_nodes = True
nt = hm.node_tree
bs = nt.nodes["Principled BSDF"]
bs.inputs["Metallic"].default_value = 1.0
bs.inputs["Roughness"].default_value = 0.42
bs.inputs["Base Color"].default_value = (0.09, 0.085, 0.08, 1)
tc = nt.nodes.new("ShaderNodeTexCoord")
dist = nt.nodes.new("ShaderNodeVectorMath")
dist.operation = "DISTANCE"
dist.inputs[1].default_value = (end.x, end.y, 0)
nt.links.new(tc.outputs["Object"], dist.inputs[0])
heat = nt.nodes.new("ShaderNodeMapRange")  # 1 at the hook's end, 0 at 2.7 units (270 px): short of the stem's bend, which is ~3.1 away
heat.inputs[1].default_value, heat.inputs[2].default_value = 0.0, 2.95
heat.inputs[3].default_value, heat.inputs[4].default_value = 1.0, 0.0
nt.links.new(dist.outputs["Value"], heat.inputs[0])
cr = nt.nodes.new("ShaderNodeValToRGB")  # black-body colours of cooling steel
els = cr.color_ramp.elements
els[0].position, els[0].color = 0.0, (0, 0, 0, 1)
els[1].position, els[1].color = 1.0, (1.0, 0.85, 0.45, 1)
for pos, col in ((0.30, (0.25, 0.02, 0.0, 1)), (0.55, (0.9, 0.18, 0.02, 1)), (0.8, (1.0, 0.45, 0.08, 1))):
    e = els.new(pos)
    e.color = col
nt.links.new(heat.outputs[0], cr.inputs["Fac"])
nt.links.new(cr.outputs["Color"], bs.inputs["Emission Color"])
pw = nt.nodes.new("ShaderNodeMath")
pw.operation = "POWER"
pw.inputs[1].default_value = 1.25
nt.links.new(heat.outputs[0], pw.inputs[0])
amp = nt.nodes.new("ShaderNodeMath")  # emission strength, animated below for a slow breathing glow
amp.operation = "MULTIPLY"
amp.inputs[1].default_value = 14.0
nt.links.new(pw.outputs[0], amp.inputs[0])
nt.links.new(amp.outputs[0], bs.inputs["Emission Strength"])
# forge scale: darker, rougher patches on the cool part
n2 = nt.nodes.new("ShaderNodeTexNoise")
n2.inputs["Scale"].default_value = 9.0
n2.inputs["Detail"].default_value = 10.0
nt.links.new(tc.outputs["Object"], n2.inputs["Vector"])
rg = nt.nodes.new("ShaderNodeMapRange")
rg.inputs[3].default_value, rg.inputs[4].default_value = 0.25, 0.75
nt.links.new(n2.outputs["Fac"], rg.inputs[0])
nt.links.new(rg.outputs[0], bs.inputs["Roughness"])
b2 = nt.nodes.new("ShaderNodeBump")
b2.inputs["Strength"].default_value = 0.35
nt.links.new(n2.outputs["Fac"], b2.inputs["Height"])
nt.links.new(b2.outputs["Normal"], bs.inputs["Normal"])
hook.data.materials.append(hm)
for f, v in ((1, 13.0), (frames // 2, 15.0), (frames, 13.5)):
    amp.inputs[1].default_value = v
    amp.inputs[1].keyframe_insert("default_value", frame=f)

# ---------- light ----------
aim = bpy.data.objects.new("aim", None)
sc.collection.objects.link(aim)


def area(name, loc, energy, color, size, rot=None):
    L = bpy.data.objects.new(name, bpy.data.lights.new(name, "AREA"))
    L.data.energy, L.data.color, L.data.size = energy, color, size
    L.location = loc
    c = L.constraints.new("TRACK_TO")
    c.target, c.track_axis, c.up_axis = aim, "TRACK_NEGATIVE_Z", "UP_Y"
    sc.collection.objects.link(L)
    return L

area("key", (-10, 8, 12), 5000, (1.0, 0.86, 0.70), 9)
area("rim", (12, -6, 7), 1600, (0.60, 0.70, 1.0), 6)
glow = bpy.data.objects.new("glow", bpy.data.lights.new("glow", "POINT"))  # the hot end lights the plate
glow.data.energy, glow.data.color, glow.data.shadow_soft_size = 600, (1.0, 0.35, 0.08), 0.6
glow.location = (end.x + 0.6, end.y + 0.4, 2.5)
glow.data.use_shadow = False  # a shadowing point light this close throws a huge square shadow of the bar's end
sc.collection.objects.link(glow)

# ---------- bloom in the compositor ----------
BLOOM = os.environ.get("N01_BLOOM", "0") == "1"  # Blender's glare node left a dark box here; bloom is added afterwards by scripts/blender_shots.py
sc.use_nodes = BLOOM
ct = sc.node_tree if hasattr(sc, "node_tree") and sc.node_tree else None
if BLOOM and ct is None and hasattr(sc, "compositing_node_group"):
    ct = bpy.data.node_groups.new("comp", "CompositorNodeTree")
    sc.compositing_node_group = ct
try:
    if not BLOOM:
        raise RuntimeError("off")
    rl = ct.nodes.get("Render Layers") or ct.nodes.new("CompositorNodeRLayers")
    gl = ct.nodes.new("CompositorNodeGlare")
    for k, v in (("glare_type", "BLOOM"), ("quality", "HIGH"), ("threshold", 1.0), ("size", 7)):
        if hasattr(gl, k):
            try:
                setattr(gl, k, v)
            except Exception:
                pass
    outn = ct.nodes.get("Composite") or ct.nodes.new("CompositorNodeComposite") if hasattr(bpy.types, "CompositorNodeComposite") else None
    if outn is None:
        outn = ct.nodes.new("NodeGroupOutput")
        ct.interface.new_socket("Image", in_out="OUTPUT", socket_type="NodeSocketColor")
    ct.links.new(rl.outputs["Image"], gl.inputs["Image"])
    ct.links.new(gl.outputs["Image"], outn.inputs[0])
    print("bloom on")
except Exception as e:
    print("bloom skipped:", e)

sc.render.image_settings.file_format = "PNG"
sc.render.filepath = out.rstrip("/\\") + "/f_"
bpy.ops.render.render(animation=True)
print("done")
