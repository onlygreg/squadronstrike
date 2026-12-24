"""Near-future unit models (Iron Division sample: rifleman, battle tank, combat drone), posed per frame and
pre-rendered to sprite strips in public/units/. Usage: python3 tools/render3d/units.py [unitId ...] [--quick]
"""
import json
import math
import os
import sys

import bpy

sys.path.insert(0, os.path.dirname(__file__))
from kit import (ELEV, TEAM, PX_PER_M, ball, box, camera, capsule, clear_mats, cyl, empty, loft, mat, poly_prism, render, reset,
                 torus)

FRAMES = ['w0', 'w1', 'w2', 'w3', 'w4', 'w5', 'a0', 'a1', 'a2']
OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'public', 'units')
TMP = '/tmp/r3d'


def R(a):
    return math.radians(a)


def palette(side):
    t = TEAM[side]
    return {
        'fabric': mat('fabric', (0.045, 0.05, 0.04), rough=0.85, noise=0.4),
        'armour': mat('armour', (0.09, 0.095, 0.1), metal=0.45, rough=0.32, coat=0.8, noise=0.3, seams=9),
        'armourD': mat('armourD', (0.035, 0.037, 0.042), metal=0.6, rough=0.35, coat=0.5),
        'gun': mat('gun', (0.03, 0.03, 0.035), metal=0.85, rough=0.3),
        'poly': mat('polymer', (0.05, 0.05, 0.055), rough=0.55),
        'rubber': mat('rubber', (0.025, 0.025, 0.028), rough=0.8),
        'glass': mat('visor', (0.01, 0.012, 0.02), metal=0.2, rough=0.04, coat=1.0),
        'chrome': mat('chrome', (0.6, 0.62, 0.66), metal=1.0, rough=0.18),
        'paint': mat('tankpaint%d' % side, (0.17, 0.18, 0.18), metal=0.45, rough=0.35, coat=0.7, noise=0.5, seams=1.3),
        'paintD': mat('tankpaintD', (0.04, 0.042, 0.048), metal=0.5, rough=0.4, coat=0.4, noise=0.4, seams=2),
        'team': mat('team%d' % side, t, emit=t, strength=2.2),
        'teamS': mat('teamS%d' % side, t, emit=t, strength=1.4),
        'teamP': mat('teamP%d' % side, tuple(c * 0.75 for c in t), rough=0.4, coat=0.5),
        'cloth': mat('cloth', (0.2, 0.21, 0.18), rough=0.92, noise=0.75),
        'plate': mat('plate', (0.36, 0.38, 0.39), metal=0.25, rough=0.42, coat=0.35, noise=0.3),
        'kit': mat('kit', (0.42, 0.33, 0.2), rough=0.88, noise=0.5),
        'glove': mat('glove', (0.06, 0.05, 0.045), rough=0.7),
        'rifle': mat('rifle', (0.07, 0.075, 0.08), metal=0.6, rough=0.35),
        'rifleL': mat('rifleL', (0.25, 0.24, 0.2), rough=0.6),
        'dbody': mat('dbody', (0.32, 0.34, 0.36), metal=0.35, rough=0.36, coat=0.5, noise=0.3, seams=6),
        'flash': mat('flash', (1, 0.75, 0.4), emit=(1.0, 0.62, 0.28), strength=3.5),
        'lamp': mat('lamp', (1, 1, 0.9), emit=(1.0, 0.95, 0.85), strength=12.0),
    }


# ───────────────────────────── rifleman ─────────────────────────────

def rifle(P, parent, flash=False, kind='rifle'):
    """Near-future assault rifle: long rail handguard, tan furniture, big optic with a lit lens.
    kind: rifle | smg (short) | shotgun (thick tube, no optic) | pistol (small) | none."""
    g = empty('rifle', (0, 0, 0), parent)
    if kind == 'none':
        return g
    if kind == 'pistol':
        box((0.03, 0.16, 0.05), (0, 0.06, 0), P['rifle'], g, 0.008)
        box((0.028, 0.04, 0.08), (0, -0.0, -0.05), P['rifle'], g, 0.008, rot=(15, 0, 0))
        box((0.006, 0.05, 0.006), (0.017, 0.08, 0.02), P['team'], g, 0.002)
        if flash:
            cyl(0.03, 0.12, (0, 0.2, 0), P['flash'], g, rot=(90, 0, 0), verts=10, r2=0.004, bevel=0)
        return g
    if kind in ('smg', 'shotgun'):
        L = 0.3 if kind == 'smg' else 0.46
        box((0.055, 0.28, 0.1), (0, 0.0, 0), P['rifle'], g, 0.01)
        if kind == 'shotgun':
            cyl(0.026, L, (0, 0.14 + L / 2, 0.015), P['rifle'], g, rot=(90, 0, 0), verts=14)
            cyl(0.022, L * 0.6, (0, 0.14 + L * 0.35, -0.035), P['rifleL'], g, rot=(90, 0, 0), verts=12)
            box((0.04, 0.1, 0.12), (0, 0.03, -0.1), P['rifle'], g, 0.01)   # drum mag
        else:
            box((0.05, 0.14, 0.07), (0, 0.2, 0.005), P['rifleL'], g, 0.012)
            cyl(0.022, 0.18, (0, 0.36, 0.01), P['rifle'], g, rot=(90, 0, 0), verts=12)  # suppressor
            box((0.034, 0.06, 0.14), (0, 0.06, -0.1), P['rifle'], g, 0.01)
        box((0.045, 0.18, 0.1), (0, -0.22, -0.025), P['rifleL'], g, 0.02)
        box((0.034, 0.05, 0.1), (0, -0.08, -0.08), P['rifleL'], g, 0.01, rot=(16, 0, 0))
        box((0.008, 0.14, 0.008), (0.03, 0.1, 0.05), P['team'], g, 0.002)
        if flash:
            tip = 0.14 + L + 0.08 if kind == 'shotgun' else 0.5
            cyl(0.07 if kind == 'shotgun' else 0.04, 0.22, (0, tip, 0.012), P['flash'], g, rot=(90, 0, 0), verts=12, r2=0.005, bevel=0)
        return g
    box((0.055, 0.34, 0.1), (0, 0.0, 0), P['rifle'], g, 0.01)              # receiver
    box((0.06, 0.32, 0.075), (0, 0.33, 0.006), P['rifleL'], g, 0.015)       # handguard
    for k in range(5):
        box((0.064, 0.025, 0.012), (0, 0.2 + k * 0.06, 0.047), P['rifle'], g, 0.003)  # rail slots
    cyl(0.013, 0.2, (0, 0.58, 0.012), P['rifle'], g, rot=(90, 0, 0), verts=12)
    cyl(0.024, 0.08, (0, 0.7, 0.012), P['rifle'], g, rot=(90, 0, 0), verts=14)  # brake
    box((0.05, 0.22, 0.12), (0, -0.28, -0.025), P['rifleL'], g, 0.02)      # stock
    box((0.038, 0.08, 0.16), (0, 0.07, -0.11), P['rifle'], g, 0.01, rot=(-14, 0, 0))  # magazine
    box((0.034, 0.05, 0.1), (0, -0.1, -0.08), P['rifleL'], g, 0.01, rot=(16, 0, 0))  # grip
    box((0.05, 0.16, 0.065), (0, 0.05, 0.09), P['rifle'], g, 0.015)        # optic body
    cyl(0.026, 0.02, (0, 0.135, 0.095), P['team'], g, rot=(90, 0, 0), verts=14)  # lit lens
    box((0.008, 0.15, 0.008), (0.033, 0.33, 0.02), P['team'], g, 0.002)    # rail light
    box((0.012, 0.5, 0.012), (-0.034, 0.05, -0.02), P['kit'], g, 0.004)    # sling
    if flash:
        cyl(0.055, 0.24, (0, 0.86, 0.012), P['flash'], g, rot=(90, 0, 0), verts=12, r2=0.005, bevel=0)
        ld = bpy.data.lights.new('mf', 'POINT')
        ld.energy = 40
        ld.color = (1, 0.8, 0.5)
        lo = bpy.data.objects.new('mf', ld)
        bpy.context.scene.collection.objects.link(lo)
        lo.parent = g
        lo.location = (0, 0.86, 0.06)
    return g


def leg(P, parent, k):
    """Thigh, knee, shin, boot; returns (knee joint, ankle joint)."""
    capsule(0.078, 0.062, 0.45, (0, 0, 0.02), P['cloth'], parent)
    if k > 0:
        box((0.07, 0.09, 0.12), (0.06, 0.01, -0.18), P['kit'], parent, 0.02)   # thigh pouch
        box((0.075, 0.012, 0.03), (0.06, 0.0, -0.1), P['kit'], parent, 0.004)
    knee = empty('knee', (0, 0, -0.44), parent)
    box((0.11, 0.07, 0.11), (0, 0.06, 0.0), P['plate'], knee, 0.03)          # knee pad
    box((0.112, 0.02, 0.02), (0, 0.06, -0.03), P['glove'], knee, 0.005)
    capsule(0.06, 0.047, 0.42, (0, 0, 0.0), P['cloth'], knee)
    ankle = empty('ankle', (0, 0, -0.42), knee)
    box((0.105, 0.26, 0.09), (0, 0.05, -0.035), P['glove'], ankle, 0.03)      # boot
    box((0.11, 0.27, 0.025), (0, 0.05, -0.075), mat('sole', (0.02, 0.02, 0.02), rough=0.9), ankle, 0.008)
    box((0.1, 0.12, 0.09), (0, -0.01, 0.04), P['glove'], ankle, 0.025)        # boot top
    return knee, ankle


def arm(P, parent, k):
    capsule(0.056, 0.048, 0.28, (0, 0, 0.0), P['cloth'], parent)
    box((0.06, 0.012, 0.06), (k * 0.045, 0.0, -0.08), P['teamP'], parent, 0.005, rot=(0, 0, 90))  # sleeve patch
    el = empty('el', (0, 0, -0.28), parent)
    box((0.07, 0.06, 0.07), (0, -0.03, 0.0), P['plate'], el, 0.02)           # elbow pad
    capsule(0.046, 0.04, 0.25, (0, 0, 0.0), P['cloth'], el)
    hand = empty('hand', (0, 0, -0.26), el)
    box((0.06, 0.05, 0.1), (0, 0.0, -0.03), P['glove'], hand, 0.02)
    box((0.07, 0.06, 0.07), (0, 0, 0.03), P['glove'], hand, 0.02)             # cuff
    return el


def trooper(P, frame, o=None):
    o = o or {}
    root = empty('root')
    walk = frame.startswith('w')
    ph = int(frame[1]) / 6 if walk else 0
    s = math.sin(ph * 2 * math.pi) if walk else 0
    bob = abs(math.cos(ph * 2 * math.pi)) * 0.03 if walk else 0
    kick = 0.035 if frame == 'a2' else 0.015 if frame == 'a1' else 0
    pelvis = empty('pelvis', (0, 0, 0.93 + bob - (0.03 if not walk else 0)), root)
    ball(1, (0, 0, 0.0), P['cloth'], pelvis, scale=(0.16, 0.11, 0.1))
    box((0.33, 0.22, 0.05), (0, 0, 0.07), P['kit'], pelvis, 0.015)             # battle belt
    for x in (-0.15, 0.15):
        box((0.06, 0.08, 0.09), (x, 0.03, 0.02), P['kit'], pelvis, 0.015)
    box((0.12, 0.07, 0.09), (0, -0.12, 0.03), P['kit'], pelvis, 0.015)         # dump pouch
    for k in (-1, 1):
        hip = empty('hip', (k * 0.095, 0, -0.03), pelvis)
        if walk:
            sw = s * k
            hip.rotation_euler = (R(28 * sw), 0, R(-2 * k))
            bend = max(0, -sw) * 50 + 8
        else:
            hip.rotation_euler = (R(14 if k > 0 else -10), 0, R(-5 * k))
            bend = 18 if k > 0 else 8
        knee, ankle = leg(P, hip, k)
        knee.rotation_euler = (R(-bend), 0, 0)
        ankle.rotation_euler = (R(bend - math.degrees(hip.rotation_euler[0])), 0, 0)
    torso = empty('torso', (0, 0, 0.09), pelvis)
    torso.rotation_euler = (R(8 if walk else 7) - (R(3) if frame == 'a2' else 0), 0, R(0 if walk else -8))
    capsule(0.16, 0.18, 0.42, (0, 0, 0.44), P['cloth'], torso, verts=14)     # body
    # plate carrier: front and back plates, tan cummerbund, pouches
    box((0.36, 0.26, 0.2), (0, 0, 0.16), P['kit'], torso, 0.04)
    box((0.31, 0.07, 0.31), (0, 0.13, 0.27), P['plate'], torso, 0.035)
    box((0.31, 0.07, 0.31), (0, -0.13, 0.27), P['plate'], torso, 0.035)
    for x in (-0.1, 0, 0.1):
        box((0.085, 0.06, 0.11), (x, 0.19, 0.16), P['kit'], torso, 0.015)    # magazine pouches
        box((0.087, 0.062, 0.02), (x, 0.19, 0.215), P['kit'], torso, 0.004)
    box((0.1, 0.05, 0.08), (0.09, 0.18, 0.33), P['kit'], torso, 0.012)       # radio pouch
    box((0.1, 0.012, 0.05), (-0.08, 0.17, 0.36), P['teamP'], torso, 0.004)   # chest ID patch
    box((0.06, 0.012, 0.012), (-0.08, 0.177, 0.36), P['team'], torso, 0.002)
    pack = o.get('pack', 'assault')
    if pack == 'charges':
        # demolition charges: stacked blocks with det cord, strapped on the back
        for i, (x, z) in enumerate(((-0.08, 0.16), (0.08, 0.16), (-0.08, 0.3), (0.08, 0.3))):
            box((0.14, 0.12, 0.12), (x, -0.25, z), mat('c4', (0.55, 0.5, 0.36), rough=0.8), torso, 0.012)
            box((0.15, 0.02, 0.02), (x, -0.31, z), mat('cord', (0.8, 0.15, 0.1), rough=0.6), torso, 0.004)
        box((0.05, 0.04, 0.04), (0.1, -0.33, 0.38), P['team'], torso, 0.006)
    elif pack == 'medic':
        box((0.3, 0.15, 0.32), (0, -0.24, 0.26), mat('medpack', (0.8, 0.8, 0.78), rough=0.6), torso, 0.04)
        box((0.14, 0.01, 0.04), (0, -0.318, 0.3), mat('redx', (0.85, 0.1, 0.1), rough=0.5), torso, 0.003)
        box((0.04, 0.01, 0.14), (0, -0.318, 0.3), mat('redx', (0.85, 0.1, 0.1), rough=0.5), torso, 0.003)
        box((0.24, 0.012, 0.015), (0, -0.322, 0.16), P['team'], torso, 0.003)
    if pack in ('assault', 'radio'):
        # assault pack with radio, antenna and team markings
        box((0.27, 0.13, 0.3), (0, -0.23, 0.26), P['kit'], torso, 0.04)
        box((0.27, 0.02, 0.06), (0, -0.3, 0.36), P['teamP'], torso, 0.008)
        box((0.2, 0.012, 0.015), (0, -0.305, 0.3), P['team'], torso, 0.003)
        box((0.08, 0.06, 0.14), (0.13, -0.22, 0.45), P['rifle'], torso, 0.01)
        cyl(0.005, 0.34, (0.14, -0.23, 0.68), P['rifle'], torso, verts=6, bevel=0)
        ball(0.012, (0.14, -0.23, 0.85), P['team'], torso)
    # shoulders: pads with team stripe
    shs = []
    for k in (-1, 1):
        sh = empty('sh', (k * 0.21, 0.0, 0.4), torso)
        ball(0.07, (0, 0, 0.0), P['cloth'], sh)
        box((0.12, 0.15, 0.04), (k * 0.015, 0, 0.055), P['plate'], sh, 0.02, rot=(0, k * 20, 0))
        box((0.122, 0.035, 0.042), (k * 0.015, 0.0, 0.058), P['teamP'], sh, 0.008, rot=(0, k * 20, 0))
        shs.append(sh)
    # head: neck, balaclava, helmet with cover, rails, ear pro, NVG mount, face mask with a lit eye slit
    neck = empty('neck', (0, 0.0, 0.47), torso)
    capsule(0.05, 0.055, 0.08, (0, 0, 0.08), P['cloth'], neck)
    head = empty('head', (0, 0.015, 0.14), neck)
    head.rotation_euler = (R(-8 if not walk else -2), 0, 0)
    ball(0.1, (0, 0, -0.01), P['cloth'], head, scale=(0.95, 1.05, 1.1))
    hd = o.get('head', 'helmet')
    if hd == 'boonie':
        cyl(0.2, 0.015, (0, 0, 0.06), P['cloth'], head, verts=24)               # brim
        ball(0.11, (0, -0.005, 0.07), P['cloth'], head, scale=(1, 1.05, 0.75))
        box((0.23, 0.03, 0.02), (0, 0.0, 0.08), P['teamP'], head, 0.006, rot=(0, 0, 0)).scale = (1, 1, 1)
        box((0.15, 0.06, 0.04), (0, 0.095, -0.0), mat('shades', (0.02, 0.02, 0.025), metal=0.5, rough=0.1), head, 0.015)
        box((0.11, 0.008, 0.01), (0, 0.126, 0.0), P['team'], head, 0.002)
        return_head = True
    elif hd == 'hood':
        ball(0.115, (0, -0.01, 0.02), P['cloth'], head, scale=(1.0, 1.1, 1.0))
        box((0.17, 0.06, 0.06), (0, 0.09, 0.0), mat('hvis', (0.01, 0.01, 0.015), metal=0.3, rough=0.05, coat=1), head, 0.025)
        box((0.15, 0.012, 0.016), (0, 0.122, 0.005), P['team'], head, 0.003)
        cyl(0.02, 0.05, (0.07, 0.1, 0.05), P['rifle'], head, rot=(90, 0, 0), verts=10)
        return_head = True
    else:
        return_head = False
    if not return_head:
        ball(0.12, (0, -0.012, 0.035), P['plate'], head, scale=(1.0, 1.08, 0.8))  # helmet shell
        box((0.2, 0.2, 0.02), (0, -0.015, 0.1), P['plate'], head, 0.03)
        box((0.03, 0.22, 0.012), (0, -0.01, 0.125), P['teamP'], head, 0.004)    # helmet stripe
        box((0.016, 0.16, 0.006), (0, -0.01, 0.132), P['team'], head, 0.002)
        for k in (-1, 1):
            box((0.02, 0.12, 0.03), (k * 0.118, 0.0, 0.04), P['rifle'], head, 0.006)   # rails
            cyl(0.04, 0.04, (k * 0.112, -0.005, -0.01), P['glove'], head, rot=(0, 90, 0), verts=16)  # ear pro
        box((0.06, 0.04, 0.05), (0, 0.12, 0.07), P['rifle'], head, 0.01)          # NVG mount
        box((0.1, 0.05, 0.04), (0, 0.125, 0.115), P['rifle'], head, 0.01)          # flipped-up goggles
        box((0.17, 0.08, 0.07), (0, 0.085, -0.045), P['glove'], head, 0.025)       # face mask
        box((0.13, 0.012, 0.018), (0, 0.125, -0.02), P['team'], head, 0.004)       # eye slit
        box((0.08, 0.05, 0.06), (0, -0.115, 0.03), P['rifle'], head, 0.012)        # battery pack
    # arms and rifle
    aim = not walk
    for k, sh in zip((-1, 1), shs):
        if aim:
            sh.rotation_euler = (R(80), R(-20), R(18)) if k > 0 else (R(82), R(15), R(-38))
        else:
            sh.rotation_euler = (R(40 + 6 * s * k), 0, R(20)) if k > 0 else (R(55), 0, R(-35))
        el = arm(P, sh, k)
        el.rotation_euler = (R(65 if aim and k > 0 else 20 if aim else 55 if k > 0 else 45), 0, 0)
    if aim:
        g = rifle(P, torso, flash=frame == 'a1', kind=o.get('weapon', 'rifle'))
        g.location = (0.1, 0.34 - kick, 0.38)
        g.rotation_euler = (R(-3 + (5 if frame == 'a2' else 0)), 0, R(4))
    else:
        g = rifle(P, torso, kind=o.get('weapon', 'rifle'))
        g.location = (0.03, 0.29, 0.26 + bob * 0.3)
        g.rotation_euler = (R(-28), R(-10), R(32))
    if o.get('shield'):
        # ballistic shield carried in front, with a viewport and team light bar
        sg = empty('shield', (-0.05, 0.36 - (kick if not walk else 0), 0.12 - bob * 0.3), torso)
        sg.rotation_euler = (R(-6), 0, R(6))
        box((0.5, 0.06, 0.9), (0, 0, 0.12), mat('shieldm', (0.18, 0.19, 0.2), metal=0.5, rough=0.35, coat=0.6, seams=4), sg, 0.04)
        box((0.22, 0.065, 0.06), (0, 0.005, 0.44), P['glass'], sg, 0.015)
        box((0.4, 0.07, 0.03), (0, 0.0, -0.2), P['teamP'], sg, 0.008)
        box((0.36, 0.072, 0.012), (0, 0.0, -0.2), P['team'], sg, 0.003)
    return root


# ───────────────────────────── battle tank ─────────────────────────────

def track(P, parent, x, phase):
    g = empty('track', (x, 0, 0), parent)
    L = 4.9
    box((0.6, L, 0.62), (0, 0, 0.36), P['rubber'], g, 0.18, segs=4)
    # grousers on top run backwards as the tank rolls (phase 0..1 of one link pitch)
    pitch = 0.16
    n = int(L / pitch)
    for i in range(n):
        y = -L / 2 + 0.25 + ((i + phase) % n) * pitch
        if -L / 2 + 0.22 < y < L / 2 - 0.22:
            box((0.62, 0.07, 0.03), (0, y, 0.67), P['gun'], g, 0.008)
    # side skirt with panel seams and a thin light strip
    sx = 0.3 * (1 if x > 0 else -1)
    box((0.06, L - 0.3, 0.42), (sx, 0.05, 0.5), P['paint'], g, 0.02)
    for i in range(6):
        box((0.065, 0.02, 0.4), (sx, -L / 2 + 0.45 + i * 0.8, 0.5), P['paintD'], g, 0.004)
    box((0.07, L - 0.8, 0.02), (sx * 1.04, 0.05, 0.66), P['teamS'], g, 0.004)
    return g


def tank(P, frame, front):
    root = empty('root')
    root.scale = (0.74, 0.74, 0.74)
    walk = frame.startswith('w')
    ph = int(frame[1]) / 6 if walk else 0
    kick = 0.5 if frame == 'a1' else 0.28 if frame == 'a2' else 0
    for k in (-1, 1):
        track(P, root, k * 1.45, ph)
    hull = empty('hull', (0, 0, 0.0), root)
    hull.rotation_euler = (R(-1.2 if frame == 'a1' else 0), 0, 0)
    # lower hull and sloped upper hull / glacis
    w = 1.2
    loft([
        [(-w, -2.45, 0.35), (w, -2.45, 0.35), (w, -2.45, 1.05), (-w, -2.45, 1.05)],
        [(-w, 1.9, 0.35), (w, 1.9, 0.35), (w, 1.9, 1.12), (-w, 1.9, 1.12)],
        [(-w * 0.98, 2.55, 0.55), (w * 0.98, 2.55, 0.55), (w * 0.98, 2.55, 0.85), (-w * 0.98, 2.55, 0.85)],
    ], P['paint'], hull, 0.03)
    for k in (-1, 1):
        box((0.5, 4.5, 0.04), (k * 1.38, 0.0, 0.98), P['paintD'], hull, 0.008)   # track fenders
        box((0.03, 4.3, 0.03), (k * 1.62, 0.0, 0.99), P['teamS'], hull, 0.004)
        for i in range(3):
            box((0.36, 0.55, 0.2), (k * 1.36, -1.5 + i * 1.05, 1.1), P['armourD'], hull, 0.012)  # stowage bins
            box((0.37, 0.04, 0.02), (k * 1.36, -1.5 + i * 1.05 + 0.2, 1.2), P['gun'], hull, 0.004)
        cyl(0.025, 3.2, (k * 1.12, 0.2, 1.16), P['gun'], hull, rot=(90, 0, 0), verts=8, bevel=0)  # tow cable
    for i in range(5):  # spare track links on the glacis
        box((0.3, 0.12, 0.04), (-0.62 + i * 0.31, 2.1, 1.0), P['rubber'], hull, 0.01, rot=(-25, 0, 0))
    # engine deck grilles and exhausts at the back
    for i in range(5):
        box((1.7, 0.08, 0.03), (0, -1.6 - i * 0.16, 1.17), P['gun'], hull, 0.01)
    for k in (-1, 1):
        box((0.42, 0.12, 0.16), (k * 0.6, -2.5, 0.85), P['armourD'], hull, 0.02)
        box((0.32, 0.02, 0.05), (k * 0.6, -2.565, 0.86), P['team'], hull, 0.005)
    # front: driver periscopes and headlights
    for k in (-1, 1):
        box((0.16, 0.08, 0.06), (k * 1.0, 2.35, 0.95), P['armourD'], hull, 0.01)
        box((0.1, 0.02, 0.04), (k * 1.0, 2.395, 0.95), P['lamp'], hull, 0.004)
    box((0.5, 0.1, 0.06), (0, 1.95, 1.16), P['glass'], hull, 0.01)
    # turret: low wedge with bustle
    tur = empty('turret', (0, -0.15, 1.16), hull)
    tw = 1.05
    loft([
        [(-tw, -1.45, 0.0), (tw, -1.45, 0.0), (tw * 1.02, 0.7, 0.0), (0.55, 1.65, 0.0), (-0.55, 1.65, 0.0), (-tw * 1.02, 0.7, 0.0)],
        [(-tw * 0.95, -1.4, 0.55), (tw * 0.95, -1.4, 0.55), (tw * 0.95, 0.55, 0.62), (0.4, 1.2, 0.5), (-0.4, 1.2, 0.5), (-tw * 0.95, 0.55, 0.62)],
    ], mat('turretpaint%d' % 0, (0.24, 0.25, 0.26), metal=0.45, rough=0.33, coat=0.8, noise=0.45, seams=1.5), tur, 0.04)
    for k in (-1, 1):
        for i in range(4):
            for j in range(2):
                box((0.1, 0.32, 0.2), (k * (tw + 0.04), 0.5 - i * 0.36, 0.15 + j * 0.22), P['paintD'], tur, 0.015)  # reactive armour
    # roof details: commander sight, remote weapon station, hatches, sensor mast, light strips
    cyl(0.17, 0.25, (0.55, -0.25, 0.72), P['armourD'], tur, verts=20)
    box((0.22, 0.2, 0.18), (0.55, -0.15, 0.92), P['armourD'], tur, 0.03)
    box((0.16, 0.03, 0.1), (0.55, -0.04, 0.92), P['glass'], tur, 0.01)
    box((0.14, 0.4, 0.12), (-0.5, 0.2, 0.7), P['gun'], tur, 0.02)  # RWS
    cyl(0.02, 0.5, (-0.5, 0.6, 0.72), P['gun'], tur, rot=(90, 0, 0), verts=10)
    cyl(0.25, 0.05, (-0.45, -0.55, 0.6), P['armourD'], tur, verts=24)
    cyl(0.025, 0.7, (0.85, -1.2, 0.9), P['gun'], tur, verts=8, bevel=0)
    ball(0.035, (0.85, -1.2, 1.26), P['team'], tur)
    for k in (-1, 1):
        box((0.05, 2.2, 0.04), (k * 0.99, -0.35, 0.56), P['team'], tur, 0.008)
        for i in range(4):  # smoke dischargers
            cyl(0.045, 0.2, (k * 0.95, 0.9 - i * 0.12, 0.52), P['armourD'], tur, rot=(70, 0, -k * 40), verts=10)
    box((1.6, 0.6, 0.06), (0, -1.15, 0.58), P['paintD'], tur, 0.02)  # bustle rack
    box((1.7, 0.3, 0.02), (0, 0.4, 0.61), P['teamP'], tur, 0.006)  # roof recognition panel
    for k in (-1, 1):
        box((0.6, 0.35, 0.02), (k * 1.38, 1.6, 1.01), P['teamP'], hull, 0.006)
    # gun: mantlet, long barrel with fume extractor and muzzle brake
    gun = empty('gun', (0, 1.25 - kick * 0.5, 0.32), tur)
    box((0.7, 0.5, 0.42), (0, 0.15, 0), P['paintD'], gun, 0.05)
    cyl(0.085, 3.5, (0, 2.1, 0.0), P['gun'], gun, rot=(90, 0, 0), verts=20)
    cyl(0.13, 0.55, (0, 1.6, 0.0), P['paintD'], gun, rot=(90, 0, 0), verts=20)
    cyl(0.11, 0.25, (0, 3.85, 0.0), P['armourD'], gun, rot=(90, 0, 0), verts=16)
    box((0.02, 1.6, 0.02), (0, 2.0, 0.1), P['teamS'], gun, 0.004)
    if frame == 'a1':
        cyl(0.22, 0.9, (0, 4.4, 0), P['flash'], gun, rot=(-90, 0, 0), verts=16, r2=0.02, bevel=0)
        for k in (-1, 1):
            cyl(0.08, 0.4, (k * 0.25, 3.9, 0), P['flash'], gun, rot=(0, 0, 0), verts=10, r2=0.01, bevel=0).rotation_euler = (0, R(k * 90), 0)
        ld = bpy.data.lights.new('mf', 'POINT')
        ld.energy = 900
        ld.color = (1, 0.75, 0.45)
        lo = bpy.data.objects.new('mf', ld)
        bpy.context.scene.collection.objects.link(lo)
        lo.parent = gun
        lo.location = (0, 4.6, 0.3)
    return root


# ───────────────────────────── combat drone ─────────────────────────────

def drone(P, frame):
    """Armed quadcopter: armoured pod, four ducted rotors, chin gun turret, two missile pods, skids, lights."""
    root = empty('root')
    bpy.data.objects['ground'].hide_render = True
    walk = frame.startswith('w')
    ph = int(frame[1]) / 6 if walk else (int(frame[1]) + 1) / 3
    body = empty('body', (0, 0, 0.0), root)
    body.rotation_euler = (R(-8 if walk else -3), 0, 0)
    B = P['dbody']
    loft([
        [(-0.16, -0.45, -0.06), (0.16, -0.45, -0.06), (0.16, -0.45, 0.1), (-0.16, -0.45, 0.1)],
        [(-0.23, 0.0, -0.11), (0.23, 0.0, -0.11), (0.23, 0.0, 0.15), (-0.23, 0.0, 0.15)],
        [(-0.15, 0.45, -0.07), (0.15, 0.45, -0.07), (0.12, 0.45, 0.08), (-0.12, 0.45, 0.08)],
    ], B, body, 0.04)
    box((0.22, 0.34, 0.035), (0, -0.04, 0.16), P['armourD'], body, 0.012)       # top hatch
    box((0.04, 0.6, 0.02), (0, 0.0, 0.18), P['teamP'], body, 0.006)            # spine stripe
    box((0.14, 0.014, 0.02), (0, -0.452, 0.03), P['team'], body, 0.004)       # tail light
    cyl(0.006, 0.22, (0.1, -0.3, 0.27), P['rifle'], body, verts=6, bevel=0)  # antenna
    # chin turret: sensor ball plus a three-barrel rotary gun
    tur = empty('tur', (0, 0.3, -0.13), body)
    ball(0.085, (0, 0, 0), P['armourD'], tur)
    ball(0.04, (0, 0.07, 0.03), P['glass'], tur)
    box((0.03, 0.012, 0.012), (0, 0.11, 0.035), P['team'], tur, 0.002)
    cyl(0.04, 0.12, (0, 0.1, -0.05), P['rifle'], tur, rot=(90, 0, 0), verts=14)
    for a in (0, 120, 240):
        cyl(0.011, 0.3, (math.cos(math.radians(a)) * 0.02, 0.28, -0.05 + math.sin(math.radians(a)) * 0.02), P['rifle'], tur, rot=(90, 0, 0), verts=8)
    if frame == 'a1':
        cyl(0.07, 0.32, (0, 0.6, -0.05), P['flash'], tur, rot=(-90, 0, 0), verts=10, r2=0.005, bevel=0)
    # stub wings with missile pods
    for k in (-1, 1):
        box((0.26, 0.1, 0.03), (k * 0.33, 0.05, -0.04), B, body, 0.01)
        box((0.09, 0.34, 0.09), (k * 0.42, 0.06, -0.1), P['armourD'], body, 0.02)
        for dz in (-0.02, 0.02):
            for dx in (-0.02, 0.02):
                cyl(0.016, 0.02, (k * 0.42 + dx, 0.235, -0.1 + dz), mat('mtip', (0.7, 0.12, 0.08), rough=0.4), body, rot=(90, 0, 0), verts=10)
    # landing skids
    for k in (-1, 1):
        cyl(0.012, 0.7, (k * 0.14, 0.0, -0.24), P['rifle'], body, rot=(90, 0, 0), verts=8)
        for y in (-0.18, 0.18):
            cyl(0.01, 0.12, (k * 0.14, y, -0.18), P['rifle'], body, verts=6)
    # arms with ducted rotors
    for kx in (-1, 1):
        for ky in (-1, 1):
            ax, ay = kx * 0.58, ky * 0.48
            loft([[(0, -0.035, 0), (0, 0.035, 0), (0, 0.035, 0.05), (0, -0.035, 0.05)],
                  [(ax, ay - 0.035, 0), (ax, ay + 0.035, 0), (ax, ay + 0.035, 0.05), (ax, ay - 0.035, 0.05)]], P['armourD'], body, 0.006)
            torus(0.26, 0.04, (ax, ay, 0.03), B, body)
            torus(0.262, 0.012, (ax, ay, 0.07), P['teamP'], body)
            cyl(0.045, 0.09, (ax, ay, 0.04), P['rifle'], body, verts=14)
            cyl(0.24, 0.004, (ax, ay, 0.06), mat('blur', (0.6, 0.65, 0.7), rough=0.4, alpha=0.08), body, verts=32, bevel=0)
            a = (ph * 360 * 2 + kx * 40 + ky * 70)
            box((0.46, 0.035, 0.006), (ax, ay, 0.07), P['poly'], body, 0.003, rot=(0, 0, a))
            ball(0.014, (ax + kx * 0.3, ay, 0.04), P['team'], body)
    return root


# ───────────────────────────── army palettes ─────────────────────────────

def army(P, race):
    """Override the infantry materials per army so each force has its own look."""
    P = dict(P)
    if race == 'bloom':   # Rapid Response: light multicam, olive plates, sand kit
        P['cloth'] = mat('clothB', (0.3, 0.29, 0.2), rough=0.92, noise=0.8)
        P['plate'] = mat('plateB', (0.3, 0.33, 0.22), metal=0.15, rough=0.5, coat=0.3, noise=0.35)
        P['kit'] = mat('kitB', (0.5, 0.43, 0.3), rough=0.88, noise=0.5)
        P['dbody'] = mat('dbodyB', (0.34, 0.36, 0.26), metal=0.3, rough=0.4, coat=0.5, noise=0.3, seams=5)
    elif race == 'gloam':  # Spectre Systems: graphite stealth suits, glossy blue-grey plates
        P['cloth'] = mat('clothG', (0.13, 0.13, 0.16), rough=0.8, noise=0.4)
        P['plate'] = mat('plateG', (0.24, 0.26, 0.32), metal=0.55, rough=0.25, coat=0.9, noise=0.2)
        P['kit'] = mat('kitG', (0.18, 0.18, 0.2), rough=0.8, noise=0.3)
        P['dbody'] = mat('dbodyG', (0.24, 0.26, 0.32), metal=0.55, rough=0.25, coat=0.9, seams=5)
    return P


def flash_at(P, parent, loc, r=0.1, length=0.4, rot=(-90, 0, 0)):
    cyl(r, length, loc, P['flash'], parent, rot=rot, verts=12, r2=0.005, bevel=0)


def wheel(P, parent, loc, r, w, spin):
    g = empty('wheel', loc, parent)
    g.rotation_euler = (R(spin), 0, 0)
    cyl(r, w, (0, 0, 0), P['rubber'], g, rot=(0, 90, 0), verts=20, bevel=0.03)
    cyl(r * 0.55, w * 1.04, (0, 0, 0), P['armourD'], g, rot=(0, 90, 0), verts=10)
    for a in range(0, 360, 60):
        box((w * 1.06, r * 0.18, r * 0.1), (0, math.cos(R(a)) * r * 0.9, math.sin(R(a)) * r * 0.9), P['rubber'], g, 0.01, rot=(a, 0, 0))
    return g


def ifv(P, frame, front):
    """8x8 wheeled infantry fighting vehicle with an autocannon turret."""
    root = empty('root')
    root.scale = (0.5, 0.5, 0.5)
    walk = frame.startswith('w')
    ph = int(frame[1]) / 6 if walk else 0
    kick = 0.25 if frame == 'a1' else 0.12 if frame == 'a2' else 0
    for k in (-1, 1):
        for i, y in enumerate((-2.2, -1.0, 0.9, 2.1)):
            wheel(P, root, (k * 1.25, y, 0.55), 0.55, 0.4, ph * 360)
    hull = empty('hull', (0, 0, 0), root)
    w = 1.35
    loft([[(-w * 0.85, -3.2, 0.5), (w * 0.85, -3.2, 0.5), (w, -3.2, 1.3), (w * 0.9, -3.2, 2.0), (-w * 0.9, -3.2, 2.0), (-w, -3.2, 1.3)],
          [(-w * 0.85, 2.6, 0.5), (w * 0.85, 2.6, 0.5), (w, 2.6, 1.3), (w * 0.9, 2.6, 2.0), (-w * 0.9, 2.6, 2.0), (-w, 2.6, 1.3)],
          [(-w * 0.7, 3.4, 0.9), (w * 0.7, 3.4, 0.9), (w * 0.8, 3.4, 1.3), (w * 0.7, 3.4, 1.6), (-w * 0.7, 3.4, 1.6), (-w * 0.8, 3.4, 1.3)]], P['paint'], hull, 0.04)
    for k in (-1, 1):
        box((0.06, 5.2, 0.08), (k * 1.37, -0.3, 1.3), P['team'], hull, 0.01)
        box((0.5, 0.9, 0.06), (k * 0.85, -2.3, 2.03), P['teamP'], hull, 0.01)
        for y in (-2.7, -1.6, 2.0):
            box((0.3, 0.5, 0.2), (k * 0.95, y, 2.1), P['armourD'], hull, 0.03)
        box((0.14, 0.06, 0.08), (k * 0.85, 3.42, 1.3), P['lamp'], hull, 0.01)
    box((1.6, 0.08, 0.6), (0, -3.22, 1.2), P['armourD'], hull, 0.02)   # rear ramp
    for i in range(4):
        box((1.4, 0.08, 0.03), (0, 1.5 + i * 0.18, 2.02), P['gun'], hull, 0.005)
    tur = empty('tur', (0, -0.2, 2.0), hull)
    loft([[(-0.9, -1.0, 0), (0.9, -1.0, 0), (1.0, 0.6, 0), (0.5, 1.2, 0), (-0.5, 1.2, 0), (-1.0, 0.6, 0)],
          [(-0.8, -0.9, 0.6), (0.8, -0.9, 0.6), (0.85, 0.5, 0.6), (0.4, 1.0, 0.5), (-0.4, 1.0, 0.5), (-0.85, 0.5, 0.6)]], mat('turretpaint0', (0.24, 0.25, 0.26), metal=0.45, rough=0.33, coat=0.8, noise=0.45, seams=1.5), tur, 0.04)
    cyl(0.07, 2.6, (0.15, 2.3 - kick, 0.3), P['gun'], tur, rot=(90, 0, 0), verts=14)
    cyl(0.1, 0.5, (0.15, 1.2 - kick, 0.3), P['armourD'], tur, rot=(90, 0, 0), verts=14)
    box((0.03, 1.8, 0.03), (0.15, 2.0 - kick, 0.4), P['teamS'], tur, 0.005)
    box((0.3, 0.4, 0.3), (-0.5, -0.2, 0.75), P['armourD'], tur, 0.03)
    box((0.2, 0.03, 0.1), (-0.5, 0.0, 0.8), P['glass'], tur, 0.01)
    if frame == 'a1':
        flash_at(P, tur, (0.15, 3.85 - kick, 0.3), 0.18, 0.7)
    return root


def mortar_team(P, frame, front):
    root = empty('root')
    a = trooper(P, 'a0' if not frame.startswith('w') else frame, {'weapon': 'none', 'pack': 'radio'})
    a.parent = root
    a.location = (-0.4, -0.1, 0)
    m = empty('mortar', (0.35, 0.1, 0), root)
    box((0.5, 0.5, 0.05), (0, -0.25, 0.025), P['gun'], m, 0.02)                 # base plate
    tube = empty('tube', (0, -0.25, 0.05), m)
    tube.rotation_euler = (R(-40), 0, 0)
    cyl(0.06, 1.1, (0, 0, 0.55), P['paintD'], tube, verts=16)
    cyl(0.07, 0.06, (0, 0, 1.1), P['gun'], tube, verts=16)
    box((0.04, 0.02, 0.6), (0.065, 0, 0.5), P['teamS'], tube, 0.004)
    for k in (-1, 1):
        cyl(0.018, 0.7, (k * 0.18, 0.25, 0.3), P['gun'], m, rot=(-30, k * 15, 0), verts=8)
    box((0.3, 0.35, 0.25), (-0.1, -0.7, 0.12), P['kit'], m, 0.03)                # ammo crate
    box((0.31, 0.04, 0.04), (-0.1, -0.52, 0.2), P['teamP'], m, 0.006)
    if frame == 'a1':
        flash_at(P, tube, (0, 0, 1.3), 0.14, 0.5, rot=(0, 0, 0))
    return root


def dog(P, parent, loc, frame):
    """Working dog in a team-coloured harness."""
    walk = frame.startswith('w')
    ph = int(frame[1]) / 6 if walk else 0
    g = empty('dog', loc, parent)
    fur = mat('fur', (0.32, 0.22, 0.12), rough=0.95, noise=0.6)
    furD = mat('furD', (0.08, 0.06, 0.05), rough=0.95)
    ball(1, (0, 0, 0.5), fur, g, scale=(0.13, 0.36, 0.14))
    ball(1, (0, -0.05, 0.6), furD, g, scale=(0.12, 0.26, 0.06))
    box((0.27, 0.3, 0.08), (0, 0.02, 0.6), P['kit'], g, 0.03)                   # harness
    box((0.28, 0.08, 0.085), (0, 0.02, 0.6), P['teamP'], g, 0.01)
    box((0.04, 0.05, 0.02), (0, 0.15, 0.66), P['team'], g, 0.005)
    head = empty('dh', (0, 0.36, 0.68), g)
    ball(0.1, (0, 0, 0), fur, head, scale=(1, 1.1, 1))
    ball(1, (0, 0.12, -0.03), furD, head, scale=(0.05, 0.1, 0.05))
    for k in (-1, 1):
        ball(1, (k * 0.06, -0.02, 0.1), furD, head, scale=(0.03, 0.02, 0.07))
    for i, (x, y) in enumerate(((-0.08, 0.25), (0.08, 0.25), (-0.08, -0.25), (0.08, -0.25))):
        lg = empty('lg', (x, y, 0.45), g)
        sw = math.sin((ph + (0.5 if i in (1, 2) else 0)) * 2 * math.pi) * 30 if walk else 0
        lg.rotation_euler = (R(sw), 0, 0)
        capsule(0.035, 0.03, 0.42, (0, 0, 0), fur, lg)
    tail = capsule(0.03, 0.015, 0.3, (0, -0.36, 0.58), furD, g, rot=(-50, 0, 0))
    return g


def k9(P, frame, front):
    root = empty('root')
    t = trooper(P, frame, {'weapon': 'smg'})
    t.parent = root
    t.location = (-0.3, -0.1, 0)
    dog(P, root, (0.42, 0.25, 0), frame)
    return root


def squad(P, frame, front, o):
    root = empty('root')
    for x, y, f in ((-0.32, 0.12, frame), (0.32, -0.12, frame[0] + str((int(frame[1]) + 3) % 6) if frame.startswith('w') else frame)):
        t = trooper(P, f, o)
        t.parent = root
        t.location = (x, y, 0)
    return root


def quad_pair(P, frame, front):
    root = empty('root')
    for x, y, z in ((-0.5, 0.2, 0.15), (0.5, -0.25, 0.0)):
        d = drone(P, frame)
        d.parent = root
        d.location = (x, y, z)
        d.scale = (0.62, 0.62, 0.62)
    return root


def scanner_bot(P, frame, front):
    """Small tracked recon robot with a sensor head on a mast and a coil gun."""
    root = empty('root')
    walk = frame.startswith('w')
    ph = int(frame[1]) / 6 if walk else 0
    B = P['dbody']
    for k in (-1, 1):
        box((0.18, 0.8, 0.22), (k * 0.3, 0, 0.13), P['rubber'], root, 0.08)
        for i in range(8):
            yy = -0.36 + ((i + ph * 2) % 8) * 0.1
            box((0.19, 0.03, 0.02), (k * 0.3, yy, 0.25), P['gun'], root, 0.004)
    loft([[(-0.25, -0.35, 0.18), (0.25, -0.35, 0.18), (0.25, -0.35, 0.4), (-0.25, -0.35, 0.4)],
          [(-0.25, 0.3, 0.18), (0.25, 0.3, 0.18), (0.22, 0.3, 0.42), (-0.22, 0.3, 0.42)],
          [(-0.2, 0.42, 0.22), (0.2, 0.42, 0.22), (0.18, 0.42, 0.34), (-0.18, 0.42, 0.34)]], B, root, 0.03)
    box((0.3, 0.04, 0.03), (0, -0.36, 0.33), P['team'], root, 0.006)
    mast = empty('mast', (0, -0.05, 0.4), root)
    cyl(0.03, 0.4, (0, 0, 0.2), P['gun'], mast, verts=10)
    hd = empty('hd', (0, 0, 0.45), mast)
    ball(0.13, (0, 0, 0), B, hd, scale=(1.2, 1, 0.8))
    box((0.2, 0.05, 0.06), (0, 0.12, 0.0), P['glass'], hd, 0.02)
    box((0.16, 0.012, 0.02), (0, 0.15, 0.0), P['team'], hd, 0.004)
    cyl(0.008, 0.25, (0.1, -0.05, 0.2), P['gun'], hd, verts=6, bevel=0)
    ball(0.015, (0.1, -0.05, 0.33), P['team'], hd)
    for k in (-1, 1):
        cyl(0.025, 0.35, (k * 0.17, 0.3, 0.02), P['gun'], hd, rot=(90, 0, 0), verts=10)
        for j in range(3):
            torus(0.035, 0.008, (k * 0.17, 0.2 + j * 0.08, 0.02), P['team'], hd, rot=(90, 0, 0))
        if frame == 'a1':
            flash_at(P, hd, (k * 0.17, 0.6, 0.02), 0.05, 0.25)
    return root


def strike_drone(P, frame, front):
    """Flying-wing combat drone with a glowing engine and wing hardpoints."""
    root = empty('root')
    bpy.data.objects['ground'].hide_render = True
    B = P['dbody']
    body = empty('b', (0, 0, 0), root)
    body.rotation_euler = (R(-4), R(math.sin(int(frame[1]) * 1.0) * 3 if frame.startswith('w') else 0), 0)
    loft([[(-1.25, -0.55, 0.0), (1.25, -0.55, 0.0), (1.25, -0.55, 0.05), (-1.25, -0.55, 0.05)],
          [(-0.45, 0.25, -0.06), (0.45, 0.25, -0.06), (0.45, 0.25, 0.14), (-0.45, 0.25, 0.14)],
          [(-0.08, 0.85, -0.02), (0.08, 0.85, -0.02), (0.06, 0.85, 0.08), (-0.06, 0.85, 0.08)]], B, body, 0.03)
    box((0.3, 0.7, 0.12), (0, 0.0, 0.12), P['armourD'], body, 0.05)
    box((0.22, 0.2, 0.06), (0, 0.45, 0.13), P['glass'], body, 0.03)
    for k in (-1, 1):
        box((0.9, 0.04, 0.02), (k * 0.75, -0.42, 0.05), P['team'], body, 0.006)
        box((0.4, 0.2, 0.02), (k * 0.85, -0.25, 0.055), P['teamP'], body, 0.006)
        cyl(0.04, 0.5, (k * 0.6, 0.05, -0.08), P['armourD'], body, rot=(90, 0, 0), verts=10)
        cyl(0.04, 0.05, (k * 0.6, 0.32, -0.08), mat('mtip', (0.7, 0.12, 0.08), rough=0.4), body, rot=(90, 0, 0), verts=10)
    cyl(0.09, 0.08, (0, -0.42, 0.08), mat('eng%d' % 0, (1, 0.6, 0.3), emit=(1.0, 0.55, 0.25), strength=4), body, rot=(90, 0, 0), verts=16)
    if frame == 'a1':
        flash_at(P, body, (0, 1.1, 0.0), 0.08, 0.4)
    return root


def jammer(P, frame, front):
    """6-wheel electronic warfare robot: radar dish, antenna arrays, pulsing emitters."""
    root = empty('root')
    root.scale = (0.75, 0.75, 0.75)
    walk = frame.startswith('w')
    ph = int(frame[1]) / 6 if walk else (int(frame[1]) + 1) / 3
    B = P['dbody']
    for k in (-1, 1):
        for y in (-0.8, 0.0, 0.8):
            wheel(P, root, (k * 0.72, y, 0.32), 0.32, 0.25, ph * 360)
    loft([[(-0.65, -1.15, 0.35), (0.65, -1.15, 0.35), (0.65, -1.15, 0.9), (-0.65, -1.15, 0.9)],
          [(-0.65, 1.0, 0.35), (0.65, 1.0, 0.35), (0.6, 1.0, 0.95), (-0.6, 1.0, 0.95)],
          [(-0.5, 1.3, 0.45), (0.5, 1.3, 0.45), (0.45, 1.3, 0.75), (-0.45, 1.3, 0.75)]], B, root, 0.04)
    for k in (-1, 1):
        box((0.04, 2.0, 0.04), (k * 0.66, 0.0, 0.7), P['team'], root, 0.006)
    # rotating dish
    d = empty('dish', (0, -0.35, 0.95), root)
    d.rotation_euler = (0, 0, R(ph * 360 * 0.5))
    cyl(0.06, 0.3, (0, 0, 0.15), P['gun'], d, verts=10)
    dish = cyl(0.42, 0.06, (0, 0.05, 0.42), B, d, rot=(70, 0, 0), verts=28, r2=0.3)
    ball(0.04, (0, 0.2, 0.47), P['team'], d)
    # antenna array and emitters
    for i, x in enumerate((-0.4, -0.2, 0.2, 0.4)):
        cyl(0.012, 0.6 + 0.15 * (i % 2), (x, 0.55, 1.25), P['gun'], root, verts=6, bevel=0)
        ball(0.025, (x, 0.55, 1.55 + 0.075 * (i % 2)), P['team'], root)
    pulse = 1.0 + 0.6 * math.sin(ph * 2 * math.pi)
    for r in (0.18, 0.28):
        torus(r * pulse, 0.01, (0, 0.55, 1.0), mat('ring%d' % 0, TEAM[0], emit=TEAM[0], strength=1.5) if False else P['team'], root)
    return root


def gunship(P, frame, front):
    """Armed medevac helicopter: fuselage, stub wings with rocket pods, big rotor disc, red cross."""
    root = empty('root')
    root.scale = (0.3, 0.3, 0.3)
    bpy.data.objects['ground'].hide_render = True
    walk = frame.startswith('w')
    ph = int(frame[1]) / 6 if walk else (int(frame[1]) + 1) / 3
    B = P['dbody']
    body = empty('b', (0, 0, 0), root)
    body.rotation_euler = (R(-6 if walk else -2), 0, 0)
    loft([[(-0.9, -2.0, -0.7), (0.9, -2.0, -0.7), (0.95, -2.0, 0.7), (-0.95, -2.0, 0.7)],
          [(-1.1, 0.5, -0.9), (1.1, 0.5, -0.9), (1.1, 0.5, 0.95), (-1.1, 0.5, 0.95)],
          [(-0.6, 2.6, -0.5), (0.6, 2.6, -0.5), (0.5, 2.6, 0.3), (-0.5, 2.6, 0.3)]], B, body, 0.08)
    loft([[(-0.3, -2.0, -0.1), (0.3, -2.0, -0.1), (0.3, -2.0, 0.6), (-0.3, -2.0, 0.6)],
          [(-0.15, -6.0, 0.2), (0.15, -6.0, 0.2), (0.15, -6.0, 0.6), (-0.15, -6.0, 0.6)]], B, body, 0.05)  # tail boom
    box((0.1, 0.8, 1.3), (0, -5.8, 1.0), B, body, 0.05)
    cyl(0.55, 0.05, (0.15, -5.8, 0.9), mat('blur', (0.6, 0.65, 0.7), rough=0.4, alpha=0.08), body, rot=(0, 90, 0), verts=24, bevel=0)
    box((1.3, 1.4, 0.05), (0, 2.0, 0.35), P['glass'], body, 0.1, rot=(-25, 0, 0))   # canopy
    box((0.9, 0.9, 0.04), (0, -0.6, 0.97), mat('white', (0.85, 0.85, 0.83), rough=0.5), body, 0.02)
    box((0.6, 0.18, 0.02), (0, -0.6, 0.99), mat('redx', (0.85, 0.1, 0.1), rough=0.5), body, 0.005)
    box((0.18, 0.6, 0.02), (0, -0.6, 0.99), mat('redx', (0.85, 0.1, 0.1), rough=0.5), body, 0.005)
    for k in (-1, 1):
        box((1.5, 0.6, 0.08), (k * 1.7, 0.2, 0.0), B, body, 0.03)           # stub wing
        cyl(0.22, 1.2, (k * 2.1, 0.3, -0.25), P['armourD'], body, rot=(90, 0, 0), verts=12)  # rocket pod
        for j in range(4):
            cyl(0.05, 0.02, (k * 2.1 + math.cos(R(j * 90)) * 0.1, 0.91, -0.25 + math.sin(R(j * 90)) * 0.1), mat('mtip', (0.7, 0.12, 0.08), rough=0.4), body, rot=(90, 0, 0), verts=8)
        box((0.06, 3.5, 0.06), (k * 1.12, -0.3, 0.3), P['team'], body, 0.01)
        box((0.7, 0.9, 0.03), (k * 1.6, 0.2, 0.05), P['teamP'], body, 0.01)
    cyl(0.25, 0.5, (0, 0.0, 1.2), P['armourD'], body, verts=16)
    # main rotor: disc blur plus four blades at the frame's phase
    cyl(4.0, 0.02, (0, 0.0, 1.5), mat('blur', (0.6, 0.65, 0.7), rough=0.4, alpha=0.08), body, verts=48, bevel=0)
    for j in range(4):
        box((7.8, 0.3, 0.04), (0, 0.0, 1.52), P['poly'], body, 0.01, rot=(0, 0, ph * 360 * 0.5 + j * 45))
    torus(4.0, 0.015, (0, 0, 1.5), P['teamP'], body)
    if frame == 'a1':
        for k in (-1, 1):
            flash_at(P, body, (k * 2.1, 1.3, -0.25), 0.3, 1.0)
    return root


def mech(P, frame, front):
    """Combat mech: reverse-joint legs, armoured cockpit body, twin arm cannons, shoulder launcher."""
    root = empty('root')
    root.scale = (0.85, 0.85, 0.85)
    walk = frame.startswith('w')
    ph = int(frame[1]) / 6 if walk else 0
    s = math.sin(ph * 2 * math.pi) if walk else 0
    kick = 0.15 if frame == 'a2' else 0.06 if frame == 'a1' else 0
    B = P['dbody']
    hips = empty('hips', (0, 0, 2.0 + (abs(math.cos(ph * 2 * math.pi)) * 0.08 if walk else 0)), root)
    box((0.9, 0.6, 0.4), (0, 0, 0), P['armourD'], hips, 0.06)
    for k in (-1, 1):
        th = empty('th', (k * 0.55, 0, 0), hips)
        th.rotation_euler = (R(-35 + 25 * s * k), 0, 0)
        box((0.35, 0.4, 1.1), (0, 0, -0.5), B, th, 0.06)
        box((0.36, 0.1, 0.6), (0, 0.2, -0.45), P['teamP'], th, 0.02)
        kn = empty('kn', (0, 0, -1.0), th)
        kn.rotation_euler = (R(75 - 20 * s * k), 0, 0)
        ball(0.2, (0, 0, 0), P['gun'], kn)
        box((0.28, 0.3, 1.0), (0, 0, -0.5), B, kn, 0.05)
        an = empty('an', (0, 0, -1.0), kn)
        an.rotation_euler = (R(-40 - 5 * s * k), 0, 0)
        box((0.45, 0.8, 0.15), (0, 0.15, -0.05), P['armourD'], an, 0.04)       # foot
        box((0.46, 0.06, 0.04), (0, 0.55, -0.05), P['team'], an, 0.006)
    torso = empty('torso', (0, 0, 0.25), hips)
    torso.rotation_euler = (R(-kick * 10), 0, R(4 * s))
    loft([[(-0.9, -0.7, 0), (0.9, -0.7, 0), (1.0, 0.5, 0), (0.6, 1.0, 0), (-0.6, 1.0, 0), (-1.0, 0.5, 0)],
          [(-0.85, -0.65, 1.0), (0.85, -0.65, 1.0), (0.9, 0.4, 1.0), (0.5, 0.85, 0.9), (-0.5, 0.85, 0.9), (-0.9, 0.4, 1.0)]], B, torso, 0.06)
    box((0.8, 0.12, 0.25), (0, 0.9, 0.6), P['glass'], torso, 0.04, rot=(-20, 0, 0))   # cockpit window
    box((0.7, 0.13, 0.04), (0, 0.93, 0.5), P['team'], torso, 0.008)
    box((1.2, 0.8, 0.06), (0, -0.1, 1.02), P['teamP'], torso, 0.01)
    for i in range(5):
        box((0.9, 0.06, 0.04), (0, -0.55 + i * 0.12, 1.04), P['gun'], torso, 0.005)
    box((0.7, 0.4, 0.5), (0, -0.85, 0.55), P['armourD'], torso, 0.05)                 # power pack
    box((0.5, 0.02, 0.06), (0, -1.06, 0.55), P['team'], torso, 0.006)
    for k in (-1, 1):
        sh = empty('sh', (k * 1.1, 0.1, 0.7), torso)
        ball(0.28, (0, 0, 0), B, sh)
        box((0.4, 1.6, 0.4), (k * 0.1, 0.6 - kick, -0.25), B, sh, 0.05)            # arm cannon housing
        cyl(0.11, 0.8, (k * 0.1, 1.7 - kick, -0.25), P['gun'], sh, rot=(90, 0, 0), verts=14)
        for j in range(3):
            torus(0.13, 0.025, (k * 0.1, 1.4 + j * 0.15 - kick, -0.25), P['team'], sh, rot=(90, 0, 0))
        if frame == 'a1':
            flash_at(P, sh, (k * 0.1, 2.3 - kick, -0.25), 0.2, 0.7)
    lp = box((0.6, 0.6, 0.35), (0.55, -0.2, 1.3), P['armourD'], torso, 0.04)          # missile pod
    for j in range(6):
        cyl(0.05, 0.02, (0.4 + (j % 3) * 0.15, 0.11, 1.25 + (j // 3) * 0.13), mat('mtip', (0.7, 0.12, 0.08), rough=0.4), torso, rot=(90, 0, 0), verts=8)
    cyl(0.015, 0.8, (-0.6, -0.5, 1.4), P['gun'], torso, verts=6, bevel=0)
    ball(0.03, (-0.6, -0.5, 1.8), P['team'], torso)
    return root


UNITS = {
    # id: builder, cell width m, cell height factor, origin y frac, top m above ground, army
    'ticker': dict(build=lambda P, f, front: trooper(P, f), w=1.9, h=1.3, oy=0.8, top=1.9, race='cog'),
    'anvil': dict(build=tank, w=4.2, h=1.5, oy=0.64, top=1.8, race='cog'),
    'searchlight': dict(build=lambda P, f, front: drone(P, f), w=1.8, h=1.0, oy=0.62, top=0.4, race='cog'),
    'rivetjack': dict(build=lambda P, f, front: trooper(P, f, {'shield': True, 'weapon': 'pistol', 'pack': 'none'}), w=1.9, h=1.3, oy=0.8, top=1.9, race='cog'),
    'sootSapper': dict(build=lambda P, f, front: trooper(P, f, {'pack': 'charges', 'weapon': 'smg'}), w=1.9, h=1.3, oy=0.8, top=1.9, race='cog'),
    'gatling': dict(build=ifv, w=3.0, h=1.45, oy=0.66, top=1.3, race='cog'),
    'mossling': dict(build=lambda P, f, front: squad(P, f, front, {'weapon': 'shotgun', 'pack': 'none'}), w=2.2, h=1.15, oy=0.8, top=1.9, race='bloom'),
    'thornspitter': dict(build=lambda P, f, front: trooper(P, f, {'head': 'boonie'}), w=1.9, h=1.3, oy=0.8, top=1.9, race='bloom'),
    'sapTender': dict(build=lambda P, f, front: trooper(P, f, {'pack': 'medic', 'weapon': 'pistol'}), w=1.9, h=1.3, oy=0.8, top=1.9, race='bloom'),
    'sporelobber': dict(build=mortar_team, w=2.4, h=1.15, oy=0.78, top=1.9, race='bloom'),
    'truffleHound': dict(build=k9, w=2.4, h=1.15, oy=0.78, top=1.9, race='bloom'),
    'canopyWhale': dict(build=gunship, w=3.6, h=1.35, oy=0.55, top=0.8, race='bloom'),
    'lantern': dict(build=scanner_bot, w=1.6, h=1.1, oy=0.72, top=1.1, race='gloam'),
    'ashmoth': dict(build=quad_pair, w=2.2, h=0.9, oy=0.6, top=0.4, race='gloam'),
    'hushblade': dict(build=lambda P, f, front: trooper(P, f, {'head': 'hood', 'weapon': 'smg', 'pack': 'none'}), w=1.9, h=1.3, oy=0.8, top=1.9, race='gloam'),
    'duskwing': dict(build=strike_drone, w=2.8, h=0.9, oy=0.55, top=0.4, race='gloam'),
    'lampSnuffer': dict(build=jammer, w=2.4, h=1.3, oy=0.7, top=1.4, race='gloam'),
    'mourningGiant': dict(build=mech, w=4.0, h=1.5, oy=0.7, top=3.4, race='gloam'),
}


def build_unit(uid, quick=False):
    from PIL import Image
    spec = UNITS[uid]
    os.makedirs(OUT, exist_ok=True)
    os.makedirs(TMP, exist_ok=True)
    wpx = int(round(spec['w'] * PX_PER_M))
    hpx = int(round(spec['w'] * spec['h'] * PX_PER_M))
    meta = {}
    for side in (0, 1):
        cells = []
        for f in FRAMES:
            clear_mats()
            sc = reset(side)
            sc.cycles.samples = 32 if quick else 96
            camera(spec['w'], hpx, wpx, spec['oy'])
            P = army(palette(side), spec['race'])
            root = spec['build'](P, f, side == 1)
            if side == 1:
                root.rotation_euler = (0, 0, math.pi)
            p = f'{TMP}/{uid}_{side}_{f}.png'
            render(p)
            im = Image.open(p).convert('RGBA')
            # the shadow catcher leaves a faint veil over the whole frame: drop near-transparent pixels
            r, g, b, al = im.split()
            al = al.point(lambda v: 0 if v < 40 else v)
            # and clear colour under fully transparent pixels so nothing bleeds through on the GPU
            blank = Image.new('RGBA', im.size, (0, 0, 0, 0))
            cells.append(Image.composite(Image.merge('RGBA', (r, g, b, al)), blank, al.point(lambda v: 255 if v else 0)))
            print(uid, side, f, flush=True)
        strip = Image.new('RGBA', (wpx * len(FRAMES), hpx))
        for i, c in enumerate(cells):
            strip.paste(c, (i * wpx, 0))
        strip.save(f'{OUT}/{uid}_{side}.png')
    meta = dict(cellW=wpx, cellH=hpx, ox=0.5, oy=spec['oy'], topPx=spec['top'] * PX_PER_M * math.cos(math.radians(ELEV)), res=PX_PER_M / 28)
    return meta


FLYERS = ('searchlight', 'ashmoth', 'duskwing', 'canopyWhale')

# [Phase 3c] units that fall when they die (people, dogs, the walking robots); vehicles become wrecks instead
FALLERS = ('ticker', 'rivetjack', 'sootSapper', 'mossling', 'thornspitter', 'sapTender', 'truffleHound',
           'sporelobber', 'hushblade', 'lantern')
DIE_ANGLES = (22, 52, 78, 88)


def build_die(uid, quick=False):
    """Death strip: the aim pose toppling over its feet, rendered in 3D so the fall is lit and foreshortened
    properly. The body always falls away from the camera (up the screen), where the cell has room."""
    from PIL import Image
    spec = UNITS[uid]
    wpx = int(round(spec['w'] * PX_PER_M))
    hpx = int(round(spec['w'] * spec['h'] * PX_PER_M))
    for side in (0, 1):
        cells = []
        for i, ang in enumerate(DIE_ANGLES):
            clear_mats()
            sc = reset(side)
            sc.cycles.samples = 32 if quick else 96
            camera(spec['w'], hpx, wpx, spec['oy'])
            P = army(palette(side), spec['race'])
            root = spec['build'](P, 'a0', side == 1)
            if side == 1:
                root.rotation_euler = (0, 0, math.pi)
            pivot = empty('pivot')
            root.parent = pivot
            # tip over the feet, away from the camera; lift a little so the body rests on the ground
            pivot.rotation_euler = (math.radians(-ang), 0, 0)
            pivot.location = (0, 0.08 * i, 0.1 * math.sin(math.radians(ang)) ** 4)
            p = f'{TMP}/{uid}_{side}_d{i}.png'
            render(p)
            im = Image.open(p).convert('RGBA')
            r, g, b, al = im.split()
            al = al.point(lambda v: 0 if v < 40 else v)
            blank = Image.new('RGBA', im.size, (0, 0, 0, 0))
            cells.append(Image.composite(Image.merge('RGBA', (r, g, b, al)), blank, al.point(lambda v: 255 if v else 0)))
            print(uid, side, 'd', i, flush=True)
        strip = Image.new('RGBA', (wpx * len(cells), hpx))
        for i, c in enumerate(cells):
            strip.paste(c, (i * wpx, 0))
        strip.save(f'{OUT}/{uid}_{side}_die.png')


def build_icon(uid, quick=False):
    """Shop button picture: the unit in its aim pose, seen three-quarters from the front, with a soft shadow."""
    spec = UNITS[uid]
    clear_mats()
    sc = reset()
    sc.cycles.samples = 32 if quick else 96
    cam = camera(spec['w'] * 0.95, 192, 192, 0.5)
    P = army(palette(0), spec['race'])
    root = spec['build'](P, 'a0', True)
    root.rotation_euler = (0, 0, math.radians(180 + 35))
    # centre the unit vertically: aim at a point at a third of its height
    import mathutils
    el = math.radians(28)
    tgt = mathutils.Vector((0, 0, spec['top'] * 0.45 + (0.6 if uid in FLYERS else 0)))
    cam.location = tgt + mathutils.Vector((0, -30 * math.cos(el), 30 * math.sin(el)))
    cam.rotation_euler = (math.radians(90 - 28), 0, 0)
    cam.data.shift_y = 0
    if uid in FLYERS:
        root.location = (0, 0, 0.6)
    render(f'{OUT}/{uid}_icon.png')


if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    quick = '--quick' in sys.argv
    ids = args or list(UNITS)
    mp = os.path.join(os.path.dirname(__file__), '..', '..', 'src', 'render', 'units3d.json')
    allmeta = json.load(open(mp)) if os.path.exists(mp) else {}
    if '--die' in sys.argv:
        for uid in (args or FALLERS):
            build_die(uid, quick)
            allmeta[uid]['die'] = len(DIE_ANGLES)
            json.dump(allmeta, open(mp, 'w'), indent=1)
        sys.exit(0)
    for uid in ids:
        if '--icons' not in sys.argv:
            allmeta[uid] = build_unit(uid, quick)
        build_icon(uid, quick)
        json.dump(allmeta, open(mp, 'w'), indent=1)
