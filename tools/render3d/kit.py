"""Shared Blender (bpy) helpers for pre-rendering 3D unit sprites.

Run with plain python3 after `pip install bpy`. Units are modelled in metres, Z up, facing +Y (toward the enemy).
The camera is orthographic at the game's tilt; side 0 (you) is seen from behind, side 1 from the front.
"""
import math
import bpy
from mathutils import Vector

# game projection: ground depth is drawn at TV/T = 28/46 of its width -> camera elevation asin(0.61)
ELEV = math.degrees(math.asin(28 / 46))
PX_PER_M = 84  # 28 world px per metre, rendered at 3x for sharpness

TEAM = {0: (0.15, 0.93, 1.0), 1: (1.0, 0.18, 0.48)}


def reset(side=0):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.samples = 64
    sc.cycles.use_denoising = True
    sc.render.film_transparent = True
    sc.render.filter_size = 1.2
    sc.view_settings.view_transform = 'Standard'
    sc.view_settings.look = 'None'
    sc.render.image_settings.file_format = 'PNG'
    sc.render.image_settings.color_mode = 'RGBA'
    world()
    lights(side)
    catcher()
    return sc


def world():
    w = bpy.data.worlds.new('W')
    bpy.context.scene.world = w
    w.use_nodes = True
    nt = w.node_tree
    bg = nt.nodes['Background']
    # synthwave environment for reflections: dark violet sky, hot magenta/cyan band at the horizon
    tc = nt.nodes.new('ShaderNodeTexCoord')
    sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    nt.links.new(tc.outputs['Generated'], sep.inputs[0])
    nt.links.new(sep.outputs['Z'], ramp.inputs['Fac'])
    cr = ramp.color_ramp
    cr.elements[0].position = 0.4
    cr.elements[0].color = (0.02, 0.01, 0.04, 1)
    cr.elements[1].position = 0.75
    cr.elements[1].color = (0.08, 0.1, 0.2, 1)
    e = cr.elements.new(0.5)
    e.color = (0.9, 0.15, 0.6, 1)
    e = cr.elements.new(0.56)
    e.color = (0.1, 0.6, 0.9, 1)
    nt.links.new(ramp.outputs['Color'], bg.inputs['Color'])
    bg.inputs['Strength'].default_value = 0.7


def light(name, kind, loc, rot, energy, color=(1, 1, 1), size=1.0):
    ld = bpy.data.lights.new(name, kind)
    ld.energy = energy
    ld.color = color
    if kind == 'AREA':
        ld.size = size
    if kind == 'SUN':
        ld.angle = math.radians(6)
    ob = bpy.data.objects.new(name, ld)
    ob.location = loc
    ob.rotation_euler = [math.radians(a) for a in rot]
    bpy.context.scene.collection.objects.link(ob)
    return ob


def lights(side=0):
    # key: high sun from the front-left of the camera, casting a short clear shadow
    light('key', 'SUN', (0, 0, 10), (30, 0, -40), 4.5, (1.0, 0.94, 0.86))
    # soft sky light from straight above lifts the tops the camera mostly sees
    light('top', 'AREA', (0, 0, 6), (0, 0, 0), 350, (0.9, 0.9, 1.0), 6)
    light('fill', 'SUN', (0, 0, 10), (60, 0, 140), 0.8, (0.6, 0.7, 1.0))
    # rim lights in the unit's own team colour, from both far corners, so the side reads on the body
    t = TEAM[side]
    light('rimA', 'AREA', (3, 4, 2.5), (-60, 0, 140), 260, t, 1.5)
    light('rimB', 'AREA', (-3, 4, 2.5), (-60, 0, -140), 260, t, 1.5)
    light('rimC', 'AREA', (0, -4, 2.5), (60, 0, 0), 60, t, 3)


def catcher():
    bpy.ops.mesh.primitive_plane_add(size=20)
    p = bpy.context.object
    p.name = 'ground'
    p.is_shadow_catcher = True


def camera(width_m, height_px, width_px, oy):
    """Orthographic camera at the game's tilt; ground origin lands at (0.5, oy) of the image."""
    sc = bpy.context.scene
    cd = bpy.data.cameras.new('cam')
    cd.type = 'ORTHO'
    cd.ortho_scale = width_m
    cd.sensor_fit = 'HORIZONTAL'
    cam = bpy.data.objects.new('cam', cd)
    sc.collection.objects.link(cam)
    el = math.radians(ELEV)
    d = 30
    cam.location = (0, -d * math.cos(el), d * math.sin(el))
    cam.rotation_euler = (math.radians(90 - ELEV), 0, 0)
    cd.shift_y = (oy - 0.5) * height_px / width_px
    sc.camera = cam
    sc.render.resolution_x = width_px
    sc.render.resolution_y = height_px
    sc.render.resolution_percentage = 100
    return cam


# ───────────────────────────── materials ─────────────────────────────

_mats = {}


def mat(name, color, metal=0.0, rough=0.5, emit=None, strength=0.0, noise=0.0, coat=0.0, alpha=1.0, transmission=0.0, seams=0.0, seam_glow=None):
    key = (name, color, emit, seam_glow)
    if key in _mats:
        return _mats[key]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Metallic'].default_value = metal
    b.inputs['Roughness'].default_value = rough
    if coat:
        b.inputs['Coat Weight'].default_value = coat
    if transmission:
        b.inputs['Transmission Weight'].default_value = transmission
    if alpha < 1:
        b.inputs['Alpha'].default_value = alpha
    if emit:
        b.inputs['Emission Color'].default_value = (*emit, 1)
        b.inputs['Emission Strength'].default_value = strength
    if noise:
        # grime and wear: noise varies colour and roughness a little
        n = nt.nodes.new('ShaderNodeTexNoise')
        n.inputs['Scale'].default_value = 18
        n.inputs['Detail'].default_value = 6
        mix = nt.nodes.new('ShaderNodeMix')
        mix.data_type = 'RGBA'
        mix.inputs['Factor'].default_value = noise
        mix.inputs[6].default_value = (*color, 1)
        mix.inputs[7].default_value = (color[0] * 0.55, color[1] * 0.55, color[2] * 0.55, 1)
        nt.links.new(n.outputs['Fac'], mix.inputs['Factor'])
        nt.links.new(mix.outputs[2], b.inputs['Base Color'])
        mr = nt.nodes.new('ShaderNodeMapRange')
        mr.inputs['To Min'].default_value = rough * 0.75
        mr.inputs['To Max'].default_value = min(1, rough * 1.3)
        nt.links.new(n.outputs['Fac'], mr.inputs['Value'])
        nt.links.new(mr.outputs['Result'], b.inputs['Roughness'])
    if seams:
        # armour panelling: a Voronoi cell pattern in object space gives panel seams (dark grooves via bump),
        # optionally with a faint glow in the seams
        tc = nt.nodes.new('ShaderNodeTexCoord')
        vo = nt.nodes.new('ShaderNodeTexBrick')
        vo.inputs['Scale'].default_value = seams
        vo.inputs['Mortar Size'].default_value = 0.007
        vo.inputs['Brick Width'].default_value = 0.9
        vo.inputs['Row Height'].default_value = 0.45
        vo.offset = 0.35
        vo.inputs['Color1'].default_value = (1, 1, 1, 1)
        vo.inputs['Color2'].default_value = (1, 1, 1, 1)
        vo.inputs['Mortar'].default_value = (0, 0, 0, 1)
        nt.links.new(tc.outputs['Object'], vo.inputs['Vector'])
        mr = nt.nodes.new('ShaderNodeMapRange')
        mr.inputs['From Min'].default_value = 0.0
        mr.inputs['From Max'].default_value = 1.0
        nt.links.new(vo.outputs['Fac'], mr.inputs['Value'])
        mul = nt.nodes.new('ShaderNodeMix')
        mul.data_type = 'RGBA'
        mul.blend_type = 'MULTIPLY'
        mul.inputs['Factor'].default_value = 0.7
        src = b.inputs['Base Color'].links[0].from_socket if b.inputs['Base Color'].links else None
        if src is not None:
            nt.links.new(src, mul.inputs[6])
        else:
            mul.inputs[6].default_value = (*color, 1)
        mi = nt.nodes.new('ShaderNodeMath')
        mi.operation = 'MAXIMUM'
        mi.inputs[1].default_value = 0.35
        nt.links.new(vo.outputs['Fac'], mi.inputs[0])
        nt.links.new(mi.outputs[0], mul.inputs[7])
        nt.links.new(mul.outputs[2], b.inputs['Base Color'])
        bump = nt.nodes.new('ShaderNodeBump')
        bump.inputs['Strength'].default_value = 0.6
        bump.inputs['Distance'].default_value = 0.004
        nt.links.new(mr.outputs['Result'], bump.inputs['Height'])
        nt.links.new(bump.outputs['Normal'], b.inputs['Normal'])
        if seam_glow:
            inv = nt.nodes.new('ShaderNodeMath')
            inv.operation = 'SUBTRACT'
            inv.inputs[0].default_value = 1.0
            nt.links.new(mr.outputs['Result'], inv.inputs[1])
            pw = nt.nodes.new('ShaderNodeMath')
            pw.operation = 'POWER'
            pw.inputs[1].default_value = 6.0
            nt.links.new(inv.outputs[0], pw.inputs[0])
            b.inputs['Emission Color'].default_value = (*seam_glow, 1)
            nt.links.new(pw.outputs[0], b.inputs['Emission Strength'])
    _mats[key] = m
    return m


def clear_mats():
    _mats.clear()


# ───────────────────────────── geometry ─────────────────────────────

def _finish(ob, m, parent, bevel=0.0, segs=2, smooth=True, sub=0):
    if m is not None:
        ob.data.materials.append(m)
    if bevel:
        md = ob.modifiers.new('bev', 'BEVEL')
        md.width = bevel
        md.segments = segs
        md.limit_method = 'ANGLE'
    if sub:
        md = ob.modifiers.new('sub', 'SUBSURF')
        md.levels = sub
        md.render_levels = sub
    if smooth:
        for p in ob.data.polygons:
            p.use_smooth = True
        try:
            ob.data.set_sharp_from_angle(angle=math.radians(35))
        except Exception:
            pass
    if parent is not None:
        ob.parent = parent
    return ob


def box(size, loc=(0, 0, 0), m=None, parent=None, bevel=0.01, rot=(0, 0, 0), segs=2):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=[math.radians(a) for a in rot])
    ob = bpy.context.object
    ob.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return _finish(ob, m, parent, bevel, segs)


def capsule(r0, r1, length, loc=(0, 0, 0), m=None, parent=None, rot=(0, 0, 0), verts=12):
    """Tapered rounded limb segment hanging down -Z from loc (smooth, subdivided)."""
    bpy.ops.mesh.primitive_cone_add(radius1=r1, radius2=r0, depth=length, vertices=verts,
                                    location=(loc[0], loc[1], loc[2] - length / 2), rotation=[math.radians(a) for a in rot])
    ob = bpy.context.object
    md = ob.modifiers.new('bev', 'BEVEL')
    md.width = min(r0, r1) * 0.6
    md.segments = 3
    return _finish(ob, m, parent, 0, sub=1)


def cyl(r, depth, loc=(0, 0, 0), m=None, parent=None, rot=(0, 0, 0), verts=24, bevel=0.005, r2=None):
    if r2 is None:
        bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=depth, vertices=verts, location=loc, rotation=[math.radians(a) for a in rot])
    else:
        bpy.ops.mesh.primitive_cone_add(radius1=r, radius2=r2, depth=depth, vertices=verts, location=loc, rotation=[math.radians(a) for a in rot])
    ob = bpy.context.object
    return _finish(ob, m, parent, bevel)


def ball(r, loc=(0, 0, 0), m=None, parent=None, scale=(1, 1, 1), rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r, location=loc, segments=24, ring_count=12, rotation=[math.radians(a) for a in rot])
    ob = bpy.context.object
    ob.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return _finish(ob, m, parent)


def torus(r, minor, loc=(0, 0, 0), m=None, parent=None, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_torus_add(major_radius=r, minor_radius=minor, location=loc, rotation=[math.radians(a) for a in rot], major_segments=32, minor_segments=10)
    return _finish(bpy.context.object, m, parent)


def poly_prism(pts, z0, z1, m=None, parent=None, bevel=0.01, loc=(0, 0, 0)):
    """Extrude a 2D outline (x, y) between heights z0..z1 (sloped shapes for hulls and turrets)."""
    me = bpy.data.meshes.new('pp')
    n = len(pts)
    verts = [(x, y, z0) for x, y in pts] + [(x, y, z1) for x, y in pts]
    faces = [list(range(n))[::-1], list(range(n, 2 * n))]
    for i in range(n):
        j = (i + 1) % n
        faces.append([i, j, n + j, n + i])
    me.from_pydata(verts, [], faces)
    me.update()
    ob = bpy.data.objects.new('pp', me)
    bpy.context.scene.collection.objects.link(ob)
    ob.location = loc
    return _finish(ob, m, parent, bevel)


def loft(rings, m=None, parent=None, bevel=0.01, loc=(0, 0, 0)):
    """Solid from a list of same-length outlines, each [(x, y, z), ...] (for wedge turrets and sloped hulls)."""
    me = bpy.data.meshes.new('loft')
    n = len(rings[0])
    verts = [v for r in rings for v in r]
    faces = [list(range(n))[::-1], [len(verts) - n + i for i in range(n)]]
    for k in range(len(rings) - 1):
        for i in range(n):
            j = (i + 1) % n
            faces.append([k * n + i, k * n + j, (k + 1) * n + j, (k + 1) * n + i])
    me.from_pydata(verts, [], faces)
    me.update()
    ob = bpy.data.objects.new('loft', me)
    bpy.context.scene.collection.objects.link(ob)
    ob.location = loc
    bpy.context.view_layer.objects.active = ob
    ob.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    return _finish(ob, m, parent, bevel)


def empty(name, loc=(0, 0, 0), parent=None):
    ob = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(ob)
    ob.location = loc
    if parent is not None:
        ob.parent = parent
    return ob


def render(path):
    sc = bpy.context.scene
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)
