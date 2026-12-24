"""Pre-renders the whole static battlefield in 3D (high grounds, ramps, wet low ground, both command bases,
the city far below) to public/field.jpg, aligned pixel for pixel with the game's projection.
Writes src/render/field3d.json with the image placement and base turret muzzles.
Usage: python3 tools/render3d/field.py [--quick]
"""
import json
import math
import os
import random
import sys

import bpy
from mathutils import Vector

sys.path.insert(0, os.path.dirname(__file__))
from kit import TEAM, ELEV, box, cyl, loft, mat, light

ROOT = os.path.join(os.path.dirname(__file__), '..', '..')
T, TV = 46, 28
FIELD_W, FIELD_H, BD = 8, 44, 2
HG = 36                      # plateau height in world px (must match BattleScene)
U = T / 28                   # metres per tile / sim unit
EL = math.radians(ELEV)
H = HG / (math.cos(EL) * 28)  # plateau height in metres
RAMP0 = (BD + 10, BD + 12.5)
RAMP1 = (FIELD_H - BD - 12.5, FIELD_H - BD - 10)
G = 2                        # image px per world px
QUICK = '--quick' in sys.argv


def X(xs):
    return (xs - FIELD_W / 2) * U


def Y(ys):
    return ys * U


def world_px(p):
    """3D point (m) -> game world px."""
    return p[0] * 28, FIELD_H * TV - (p[1] * math.sin(EL) + p[2] * math.cos(EL)) * 28


def setup():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.samples = 6 if QUICK else 40
    sc.cycles.use_denoising = True
    sc.view_settings.view_transform = 'Standard'
    sc.render.film_transparent = False
    w = bpy.data.worlds.new('W')
    sc.world = w
    w.use_nodes = True
    nt = w.node_tree
    bg = nt.nodes['Background']
    tc = nt.nodes.new('ShaderNodeTexCoord')
    sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    nt.links.new(tc.outputs['Generated'], sep.inputs[0])
    nt.links.new(sep.outputs['Z'], ramp.inputs['Fac'])
    cr = ramp.color_ramp
    cr.elements[0].position = 0.5
    cr.elements[0].color = (0.45, 0.14, 0.5, 1)
    cr.elements[1].position = 1.0
    cr.elements[1].color = (0.1, 0.2, 0.34, 1)
    e = cr.elements.new(0.62)
    e.color = (0.32, 0.12, 0.42, 1)
    nt.links.new(ramp.outputs['Color'], bg.inputs['Color'])
    bg.inputs['Strength'].default_value = 0.75
    light('moon', 'SUN', (0, 0, 10), (35, 0, -40), 3.4, (0.95, 0.9, 1.0))
    light('skyfill', 'SUN', (0, 0, 10), (0, 0, 0), 1.2, (0.85, 0.75, 1.0))
    light('fill', 'SUN', (0, 0, 10), (60, 0, 140), 0.35, (0.9, 0.5, 1.0))
    return sc


def deck_mat(name, base=(0.2, 0.215, 0.23), team=None):
    """Steel deck plates the size of one grid tile, with wet patches and seams."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    b.inputs['Metallic'].default_value = 0.55
    geo = nt.nodes.new('ShaderNodeNewGeometry')
    br = nt.nodes.new('ShaderNodeTexBrick')
    br.offset = 0.0
    br.squash_frequency = 1
    br.inputs['Scale'].default_value = 1.0
    br.inputs['Brick Width'].default_value = U
    br.inputs['Row Height'].default_value = U
    br.inputs['Mortar Size'].default_value = 0.035
    br.inputs['Color1'].default_value = (*base, 1)
    br.inputs['Color2'].default_value = (base[0] * 1.35, base[1] * 1.35, base[2] * 1.35, 1)
    br.inputs['Mortar'].default_value = (0.006, 0.006, 0.01, 1)
    nt.links.new(geo.outputs['Position'], br.inputs['Vector'])
    nt.links.new(br.outputs['Color'], b.inputs['Base Color'])
    n = nt.nodes.new('ShaderNodeTexNoise')
    n.inputs['Scale'].default_value = 0.35
    n.inputs['Detail'].default_value = 8
    nt.links.new(geo.outputs['Position'], n.inputs['Vector'])
    mr = nt.nodes.new('ShaderNodeMapRange')
    mr.inputs['From Min'].default_value = 0.42
    mr.inputs['From Max'].default_value = 0.62
    mr.inputs['To Min'].default_value = 0.22
    mr.inputs['To Max'].default_value = 0.55
    nt.links.new(n.outputs['Fac'], mr.inputs['Value'])
    nt.links.new(mr.outputs['Result'], b.inputs['Roughness'])
    bump = nt.nodes.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = 0.5
    bump.inputs['Distance'].default_value = 0.01
    nt.links.new(br.outputs['Fac'], bump.inputs['Height'])
    nt.links.new(bump.outputs['Normal'], b.inputs['Normal'])
    return m


def asphalt_mat():
    m = bpy.data.materials.new('asphalt')
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    tc = nt.nodes.new('ShaderNodeTexCoord')
    n = nt.nodes.new('ShaderNodeTexNoise')
    n.inputs['Scale'].default_value = 0.25
    n.inputs['Detail'].default_value = 10
    nt.links.new(tc.outputs['Object'], n.inputs['Vector'])
    # puddles: low noise areas are mirror-wet
    mr = nt.nodes.new('ShaderNodeMapRange')
    mr.inputs['From Min'].default_value = 0.4
    mr.inputs['From Max'].default_value = 0.56
    mr.inputs['To Min'].default_value = 0.1
    mr.inputs['To Max'].default_value = 0.45
    nt.links.new(n.outputs['Fac'], mr.inputs['Value'])
    nt.links.new(mr.outputs['Result'], b.inputs['Roughness'])
    g = nt.nodes.new('ShaderNodeTexNoise')
    g.inputs['Scale'].default_value = 40
    g.inputs['Detail'].default_value = 4
    nt.links.new(tc.outputs['Object'], g.inputs['Vector'])
    cr = nt.nodes.new('ShaderNodeValToRGB')
    cr.color_ramp.elements[0].color = (0.045, 0.045, 0.055, 1)
    cr.color_ramp.elements[1].color = (0.1, 0.1, 0.115, 1)
    nt.links.new(g.outputs['Fac'], cr.inputs['Fac'])
    nt.links.new(cr.outputs['Color'], b.inputs['Base Color'])
    bump = nt.nodes.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = 0.25
    nt.links.new(g.outputs['Fac'], bump.inputs['Height'])
    nt.links.new(bump.outputs['Normal'], b.inputs['Normal'])
    return m


def city_mat():
    """Buildings far below: dark facades with random lit windows (magenta, cyan, amber)."""
    m = bpy.data.materials.new('city')
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (0.01, 0.01, 0.015, 1)
    b.inputs['Roughness'].default_value = 0.4
    tc = nt.nodes.new('ShaderNodeTexCoord')
    br = nt.nodes.new('ShaderNodeTexBrick')
    br.inputs['Scale'].default_value = 1.6
    br.inputs['Mortar Size'].default_value = 0.25
    br.inputs['Color1'].default_value = (1.0, 0.25, 0.7, 1)
    br.inputs['Color2'].default_value = (0.0, 0.0, 0.0, 1)
    br.inputs['Mortar'].default_value = (0, 0, 0, 1)
    br.inputs['Bias'].default_value = -0.45
    nt.links.new(tc.outputs['Object'], br.inputs['Vector'])
    b.inputs['Emission Strength'].default_value = 12.0
    nt.links.new(br.outputs['Color'], b.inputs['Emission Color'])
    return m


def neon(name, col, s=8.0):
    return mat(name, col, emit=col, strength=s)


def strip(p0, p1, col_m, w=0.08, h=0.05):
    a, b = Vector(p0), Vector(p1)
    c = (a + b) / 2
    d = b - a
    size = (max(abs(d.x), w), max(abs(d.y), w), h)
    return box(size, tuple(c), col_m, None, 0.01)


def point(loc, col, energy, r=0.3):
    ld = bpy.data.lights.new('p', 'POINT')
    ld.energy = energy
    ld.color = col
    ld.shadow_soft_size = r
    ob = bpy.data.objects.new('p', ld)
    ob.location = loc
    bpy.context.scene.collection.objects.link(ob)


def plateau(side):
    team = TEAM[side]
    tm = neon('edge%d' % side, team, 10)
    deck = deck_mat('deck%d' % side)
    concrete = mat('wall', (0.12, 0.12, 0.15), rough=0.7, noise=0.5)
    half = X(FIELD_W + 1)
    if side == 0:
        y0, y1 = Y(-12), Y(RAMP0[0])
    else:
        y0, y1 = Y(RAMP1[1]), Y(FIELD_H + 12)
    ob = box((half * 2, y1 - y0, H + 30), (0, (y0 + y1) / 2, H - (H + 30) / 2), deck, None, 0.0)
    # neon trims along the long edges, and along the front edge beside the ramp
    for k in (-1, 1):
        strip((k * (half - 0.05), y0, H + 0.02), (k * (half - 0.05), y1, H + 0.02), tm)
        strip((k * (half + 0.02), y0, H - 0.25), (k * (half + 0.02), y1, H - 0.25), tm, 0.04, 0.04)
        for yy in range(int(y0) + 2, int(y1), 6):
            point((k * (half - 0.5), yy, H + 0.5), team, 60)
    fy = y1 if side == 0 else y0
    for k in (-1, 1):
        strip((k * X(FIELD_W), fy, H + 0.02), (k * half, fy, H + 0.02), tm)
    # cliff face lights on the enemy side (it faces the camera)
    if side == 1:
        for k in (-1, 1):
            for i in range(3):
                xx = k * (X(FIELD_W) + 0.3 + i * 0.5)
                strip((xx, fy - 0.02, H - 0.4), (xx, fy - 0.02, 0.2), neon('cliff', (0.6, 0.2, 1.0), 4), 0.05, 0.05).scale = (1, 1, 1)
    # ramp down to the low ground
    if side == 0:
        ra, rb = Y(RAMP0[0]), Y(RAMP0[1])
        zA, zB = H, 0
    else:
        ra, rb = Y(RAMP1[0]), Y(RAMP1[1])
        zA, zB = 0, H
    w = X(FIELD_W)
    rm = deck_mat('ramp%d' % side, (0.07, 0.072, 0.08))
    loft([[(-w, ra, -2), (w, ra, -2), (w, ra, zA), (-w, ra, zA)],
          [(-w, rb, -2), (w, rb, -2), (w, rb, zB), (-w, rb, zB)]], rm, None, 0.0)
    cm = neon('chev%d' % side, team, 5)
    d = 1 if side == 0 else -1
    for cx in (-1.5, 0, 1.5):
        for j in (0, 1):
            yc = (ra + rb) / 2 + d * (j * 0.7 - 0.3)
            zc = (zA + zB) / 2 + 0.05
            for kk in (-1, 1):
                b = box((0.75, 0.14, 0.05), (X(FIELD_W / 2 + cx) + kk * 0.27, yc - d * 0.2, zc + 0.04), cm, None, 0.02)
                b.rotation_euler = (math.atan2(zB - zA, rb - ra), 0, math.radians(kk * d * -35))
    for k in (-1, 1):
        # ramp side walls with light strips
        loft([[(k * w, ra, -2), (k * (w + 0.35), ra, -2), (k * (w + 0.35), ra, zA + 0.3), (k * w, ra, zA + 0.3)],
              [(k * w, rb, -2), (k * (w + 0.35), rb, -2), (k * (w + 0.35), rb, zB + 0.3), (k * w, rb, zB + 0.3)]], concrete, None, 0.01)
        strip((k * (w + 0.17), ra, zA + 0.33), (k * (w + 0.17), rb, zB + 0.33), tm, 0.06, 0.03)


def low_ground():
    y0, y1 = Y(RAMP0[1]) - 0.5, Y(RAMP1[0]) + 0.5
    w = X(FIELD_W)
    box((w * 2, y1 - y0, 2), (0, (y0 + y1) / 2, -1), asphalt_mat(), None, 0.0)
    curb = mat('curb', (0.08, 0.08, 0.09), rough=0.6, noise=0.4)
    vio = neon('violet', (0.6, 0.25, 1.0), 6)
    for k in (-1, 1):
        box((0.4, y1 - y0, 0.25), (k * (w + 0.2), (y0 + y1) / 2, 0.12), curb, None, 0.03)
        strip((k * (w + 0.02), y0, 0.26), (k * (w + 0.02), y1, 0.26), vio, 0.05, 0.03)
        box((1.5, y1 - y0, 0.25), (k * (w + 1.15), (y0 + y1) / 2, -0.6), mat('dirt', (0.02, 0.018, 0.02), rough=0.9), None, 0.0)
    for i, (yy, c) in enumerate(((0.2, (1.0, 0.2, 0.6)), (0.5, (0.55, 0.25, 1.0)), (0.8, (0.1, 0.8, 1.0)))):
        ld = bpy.data.lights.new('wash', 'AREA')
        ld.energy = 900
        ld.color = c
        ld.shape = 'DISK'
        ld.size = 14
        wo = bpy.data.objects.new('wash', ld)
        wo.location = ((i - 1) * 2.5, y0 + (y1 - y0) * yy, 7)
        bpy.context.scene.collection.objects.link(wo)
    # worn road dashes down the middle
    paint = mat('paint', (0.55, 0.48, 0.25), rough=0.5, noise=0.6)
    yy = y0 + 0.5
    while yy < y1 - 1:
        box((0.12, 1.2, 0.01), (0, yy + 0.6, 0.005), paint, None, 0.0)
        yy += 2.6
    # scorch marks and debris near the edges
    rnd = random.Random(7)
    scorch = mat('scorch', (0.005, 0.004, 0.004), rough=0.95)
    pole = mat('pole', (0.03, 0.03, 0.035), metal=0.8, rough=0.35)
    cols = [(1.0, 0.2, 0.65), (0.15, 0.85, 1.0), (1.0, 0.6, 0.15), (0.6, 0.3, 1.0)]
    for i, yy in enumerate(range(int(y0) + 3, int(y1) - 1, 6)):
        for k in (-1, 1):
            c = cols[(i * 2 + (k > 0)) % len(cols)]
            x = k * (w + 0.9)
            cyl(0.06, 3.0, (x, yy, 1.5), pole, None, verts=10)
            box((0.9, 0.18, 0.1), (x - k * 0.4, yy, 3.0), pole, None, 0.02)
            box((0.5, 0.1, 0.04), (x - k * 0.55, yy, 2.94), neon('lamp%d' % i, c, 14), None, 0.01)
            ld = bpy.data.lights.new('sl', 'SPOT')
            ld.energy = 2400
            ld.color = c
            ld.spot_size = math.radians(95)
            ld.spot_blend = 0.6
            ld.shadow_soft_size = 0.3
            so = bpy.data.objects.new('sl', ld)
            so.location = (x - k * 0.55, yy, 2.9)
            bpy.context.scene.collection.objects.link(so)
    debris = mat('debris', (0.05, 0.05, 0.055), metal=0.5, rough=0.5)
    for i in range(14):
        k = rnd.choice((-1, 1))
        box((rnd.uniform(0.2, 0.6), rnd.uniform(0.2, 0.7), rnd.uniform(0.1, 0.35)),
            (k * rnd.uniform(w - 0.9, w - 0.25), rnd.uniform(y0 + 1, y1 - 1), 0.1), debris, None, 0.02,
            rot=(0, 0, rnd.uniform(0, 90)))
    # jersey barriers at the lane edges
    jb = mat('barrier', (0.3, 0.3, 0.32), rough=0.7, noise=0.6)
    for i in range(6):
        k = rnd.choice((-1, 1))
        yy = rnd.uniform(y0 + 2, y1 - 2)
        loft([[(-0.3, -1.0, 0), (0.3, -1.0, 0), (0.12, -1.0, 0.8), (-0.12, -1.0, 0.8)],
              [(-0.3, 1.0, 0), (0.3, 1.0, 0), (0.12, 1.0, 0.8), (-0.12, 1.0, 0.8)]], jb, None, 0.02, loc=(k * (w - 0.35), yy, 0))


def city():
    rnd = random.Random(3)
    cm = city_mat()
    for i in range(70):
        k = rnd.choice((-1, 1))
        x = k * rnd.uniform(X(FIELD_W + 1) + 2, X(FIELD_W + 1) + 16)
        y = rnd.uniform(Y(-14), Y(FIELD_H + 14))
        h = rnd.uniform(4, 20)
        box((rnd.uniform(2, 5), rnd.uniform(2, 6), h), (x, y, -26 + h / 2), cm, None, 0.0)
    box((200, 300, 0.1), (0, Y(FIELD_H / 2), -26), mat('pit', (0.005, 0.004, 0.01), rough=0.3), None, 0.0)


def base(side):
    """Command base: armoured bunker block, sensor tower, twin rail-gun turret, landing marks."""
    team = TEAM[side]
    tm = neon('bt%d' % side, team, 10)
    arm = mat('barm', (0.3, 0.31, 0.33), metal=0.5, rough=0.32, coat=0.7, noise=0.35, seams=1.2)
    armD = mat('barmD', (0.1, 0.105, 0.115), metal=0.6, rough=0.35, coat=0.5)
    glass = mat('bglass', (0.01, 0.012, 0.02), metal=0.2, rough=0.04, coat=1.0)
    gun = mat('bgun', (0.02, 0.02, 0.025), metal=0.9, rough=0.3)
    s = 1 if side == 0 else -1
    # front edge position (y) and the base centre behind it
    yF = Y(-1.0) if side == 0 else Y(FIELD_H + 1.0)
    cy = yF - s * 3.2
    from kit import empty
    root = empty('base%d' % side, (0, cy, H))
    if side == 1:
        root.rotation_euler = (0, 0, math.pi)
    # main block with sloped front
    loft([[(-4.2, -3.0, 0), (4.2, -3.0, 0), (4.2, 3.0, 0), (-4.2, 3.0, 0)],
          [(-4.0, -2.8, 1.6), (4.0, -2.8, 1.6), (4.0, 2.0, 1.6), (-4.0, 2.0, 1.6)],
          [(-3.6, -2.6, 2.2), (3.6, -2.6, 2.2), (3.6, 1.4, 2.2), (-3.6, 1.4, 2.2)]], arm, root, 0.05)
    box((8.6, 0.12, 0.08), (0, 3.02, 0.5), tm, root, 0.01)
    for k in (-1, 1):
        box((0.12, 5.4, 0.08), (k * 4.18, 0, 0.9), tm, root, 0.01)
        # side pylons with lights
        box((1.0, 1.0, 3.2), (k * 3.6, -2.2, 1.6), armD, root, 0.06)
        box((0.1, 0.1, 2.6), (k * 3.6, -1.68, 1.7), tm, root, 0.01)
        cyl(0.08, 0.1, (k * 3.6, -2.2, 3.25), tm, root, verts=12)
    # vents and hatches on the roof
    for i in range(6):
        box((0.9, 0.1, 0.05), (-2.2, -1.8 + i * 0.3, 2.22), gun, root, 0.01)
    box((1.6, 1.0, 0.25), (2.2, -1.5, 2.3), armD, root, 0.04)
    # windows band
    box((6.0, 0.06, 0.25), (0, 2.03 + 0.25, 1.75), glass, root, 0.02).rotation_euler = (math.radians(-35), 0, 0)
    box((5.6, 0.04, 0.05), (0, 2.25, 1.62), tm, root, 0.005)
    # turret: rotating hex block with twin rails pointing at the enemy
    tur = empty('tur', (0, 0.2, 2.2), root)
    loft([[(-1.3, -1.1, 0), (1.3, -1.1, 0), (1.6, 0.2, 0), (1.0, 1.3, 0), (-1.0, 1.3, 0), (-1.6, 0.2, 0)],
          [(-1.1, -0.9, 0.9), (1.1, -0.9, 0.9), (1.35, 0.2, 0.9), (0.85, 1.05, 0.8), (-0.85, 1.05, 0.8), (-1.35, 0.2, 0.9)]], arm, tur, 0.04)
    for k in (-1, 1):
        box((0.26, 3.2, 0.26), (k * 0.45, 2.3, 0.5), gun, tur, 0.03)
        box((0.05, 2.8, 0.05), (k * 0.45, 2.3, 0.65), tm, tur, 0.01)
        box((0.36, 0.4, 0.36), (k * 0.45, 3.9, 0.5), armD, tur, 0.04)
    cyl(0.18, 0.2, (0, -0.2, 0.95), tm, tur, verts=16)
    # mast
    cyl(0.04, 3.0, (2.8, -1.8, 3.5), gun, root, verts=8, bevel=0)
    cyl(0.07, 0.08, (2.8, -1.8, 5.0), tm, root, verts=10)
    point((0, cy + s * 4, H + 3), team, 300, 1.0)
    # muzzle point (world px) for the game's turret shots
    m = root.matrix_world.copy()
    bpy.context.view_layer.update()
    mw = root.matrix_world
    muzzle = mw @ Vector((0, 0.2 + 4.2, 2.2 + 0.5))
    body = mw @ Vector((0, 0.5, 1.2))
    return world_px(muzzle), world_px(body)


def main():
    sc = setup()
    for side in (0, 1):
        plateau(side)
    low_ground()
    city()
    m0, b0 = base(0)
    m1, b1 = base(1)
    # camera covering the world rectangle
    x0, x1 = -(FIELD_W / 2 + 4) * T, (FIELD_W / 2 + 4) * T
    y0, y1 = -9 * TV - HG - 40, (FIELD_H + 9) * TV + 40
    wpx, hpx = int((x1 - x0) * G), int((y1 - y0) * G)
    cd = bpy.data.cameras.new('cam')
    cd.type = 'ORTHO'
    cd.ortho_scale = (x1 - x0) / 28
    cd.sensor_fit = 'HORIZONTAL'
    cam = bpy.data.objects.new('cam', cd)
    sc.collection.objects.link(cam)
    yc = (y0 + y1) / 2
    # point on z=0 that projects to the rectangle centre
    Yc = (FIELD_H * TV - yc) / 28 / math.sin(EL)
    look = Vector((0, math.cos(EL), -math.sin(EL)))
    cam.location = Vector(((x0 + x1) / 2 / 28, Yc, 0)) - look * 120
    cd.clip_end = 400
    cam.rotation_euler = (math.radians(90 - ELEV), 0, 0)
    sc.camera = cam
    sc.render.resolution_x = wpx
    sc.render.resolution_y = hpx
    sc.render.resolution_percentage = 100
    try:
        sc.use_nodes = True
        nt = sc.node_tree
        rl = nt.nodes['Render Layers']
        comp = nt.nodes['Composite']
        gl = nt.nodes.new('CompositorNodeGlare')
        gl.glare_type = 'FOG_GLOW'
        gl.quality = 'MEDIUM'
        gl.threshold = 0.9
        gl.size = 7
        nt.links.new(rl.outputs['Image'], gl.inputs['Image'])
        nt.links.new(gl.outputs['Image'], comp.inputs['Image'])
    except Exception as ex:
        print('no glare', ex)
    out = os.path.join(ROOT, 'public', 'field.png')
    sc.render.filepath = out
    sc.render.image_settings.file_format = 'PNG'
    sc.render.image_settings.color_mode = 'RGB'
    bpy.ops.render.render(write_still=True)
    from PIL import Image
    Image.open(out).convert('RGB').save(os.path.join(ROOT, 'public', 'field.jpg'), quality=88)
    os.remove(out)
    json.dump({'x0': x0, 'y0': y0, 'w': x1 - x0, 'h': y1 - y0, 'g': G, 'hg': HG,
               'muzzle': [m0, m1], 'body': [b0, b1]},
              open(os.path.join(ROOT, 'src', 'render', 'field3d.json'), 'w'), indent=1)


main()
