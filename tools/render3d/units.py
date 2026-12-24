"""Near-future unit models (Iron Division sample: rifleman, battle tank, combat drone), posed per frame and
pre-rendered to sprite strips in public/units/. Usage: python3 tools/render3d/units.py [unitId ...] [--quick]
"""
import json
import math
import os
import sys

import bpy

sys.path.insert(0, os.path.dirname(__file__))
from kit import (ELEV, TEAM, PX_PER_M, ball, box, camera, clear_mats, cyl, empty, loft, mat, poly_prism, render, reset,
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
        'paint': mat('tankpaint%d' % side, (0.1, 0.105, 0.11), metal=0.45, rough=0.35, coat=0.7, noise=0.5, seams=1.3),
        'paintD': mat('tankpaintD', (0.04, 0.042, 0.048), metal=0.5, rough=0.4, coat=0.4, noise=0.4, seams=2),
        'team': mat('team%d' % side, t, emit=t, strength=10.0),
        'teamS': mat('teamS%d' % side, t, emit=t, strength=6.0),
        'flash': mat('flash', (1, 0.85, 0.5), emit=(1.0, 0.7, 0.35), strength=9.0),
        'lamp': mat('lamp', (1, 1, 0.9), emit=(1.0, 0.95, 0.85), strength=12.0),
    }


# ───────────────────────────── rifleman ─────────────────────────────

def rifle(P, parent, flash=False):
    g = empty('rifle', (0, 0, 0), parent)
    box((0.05, 0.36, 0.09), (0, 0.0, 0), P['gun'], g, 0.008)            # receiver
    box((0.055, 0.26, 0.07), (0, 0.3, 0.005), P['poly'], g, 0.012)       # handguard
    cyl(0.012, 0.22, (0, 0.53, 0.01), P['gun'], g, rot=(90, 0, 0), verts=12)
    cyl(0.02, 0.06, (0, 0.65, 0.01), P['gun'], g, rot=(90, 0, 0), verts=12)  # suppressor/brake
    box((0.045, 0.2, 0.11), (0, -0.27, -0.02), P['poly'], g, 0.015)      # stock
    box((0.035, 0.07, 0.14), (0, 0.06, -0.1), P['poly'], g, 0.008, rot=(-12, 0, 0))  # magazine
    box((0.03, 0.05, 0.1), (0, -0.1, -0.08), P['poly'], g, 0.008, rot=(15, 0, 0))   # grip
    cyl(0.022, 0.16, (0, 0.06, 0.08), P['gun'], g, rot=(90, 0, 0), verts=16)  # optic
    box((0.008, 0.1, 0.008), (0.024, 0.06, 0.08), P['team'], g, 0.002)   # optic light
    box((0.006, 0.12, 0.006), (-0.03, 0.3, 0.02), P['teamS'], g, 0.002)  # rail light
    if flash:
        cyl(0.05, 0.22, (0, 0.8, 0.01), P['flash'], g, rot=(90, 0, 0), verts=12, r2=0.005, bevel=0)
        ld = bpy.data.lights.new('mf', 'POINT')
        ld.energy = 40
        ld.color = (1, 0.8, 0.5)
        lo = bpy.data.objects.new('mf', ld)
        bpy.context.scene.collection.objects.link(lo)
        lo.parent = g
        lo.location = (0, 0.8, 0.05)
    return g


def limb(P, parent, upper_len, upper_r, lower_len, lower_r, armour_upper, armour_lower, m_upper, m_lower, end):
    """Two-segment limb hanging down -Z from its joint; returns (joint, mid joint)."""
    ball(1, (0, 0, -upper_len * 0.5), m_upper, parent, scale=(upper_r, upper_r * 1.05, upper_len * 0.55))
    if armour_upper:
        box((upper_r * 2.3, upper_r * 1.4, upper_len * 0.45), (0, upper_r * 0.5, -upper_len * 0.45), P['armour'], parent, 0.02)
    mid = empty('mid', (0, 0, -upper_len), parent)
    ball(upper_r * 0.9, (0, 0, 0), m_lower, mid)
    ball(1, (0, 0, -lower_len * 0.5), m_lower, mid, scale=(lower_r, lower_r * 1.1, lower_len * 0.55))
    if armour_lower:
        box((lower_r * 2.2, lower_r * 1.2, lower_len * 0.6), (0, lower_r * 0.6, -lower_len * 0.45), P['armour'], mid, 0.02)
    tip = empty('tip', (0, 0, -lower_len), mid)
    end(tip)
    return mid


def trooper(P, frame):
    root = empty('root')
    walk = frame.startswith('w')
    ph = int(frame[1]) / 6 if walk else 0
    s = math.sin(ph * 2 * math.pi) if walk else 0
    bob = abs(math.cos(ph * 2 * math.pi)) * 0.03 if walk else 0
    fire = frame in ('a1', 'a2')
    kick = 0.035 if frame == 'a2' else 0.015 if frame == 'a1' else 0
    pelvis = empty('pelvis', (0, 0, 0.93 + bob - (0.02 if not walk else 0)), root)
    box((0.3, 0.2, 0.14), (0, 0, 0.02), P['fabric'], pelvis, 0.04)
    box((0.32, 0.05, 0.05), (0, 0.0, 0.08), P['rubber'], pelvis, 0.01)  # belt
    for k in (-1, 1):
        box((0.06, 0.08, 0.1), (k * 0.16, 0.02, 0.02), P['poly'], pelvis, 0.01)  # hip pouches
    # legs
    for k in (-1, 1):
        sw = (s * k) if walk else (0.12 * k if not walk else 0)
        hip = empty('hip', (k * 0.1, 0, -0.02), pelvis)
        if walk:
            hip.rotation_euler = (R(28 * sw), 0, 0)
        else:
            hip.rotation_euler = (R(10 if k > 0 else -12), 0, R(-4 * k))
        boot = lambda tip: (box((0.11, 0.27, 0.1), (0, 0.06, -0.02), P['rubber'], tip, 0.03),
                            box((0.115, 0.12, 0.06), (0, -0.03, 0.04), P['armourD'], tip, 0.015))
        knee = limb(P, hip, 0.45, 0.085, 0.43, 0.065, False, True, P['fabric'], P['fabric'], boot)
        bend = max(0, -sw) * 45 + 8 if walk else (14 if k > 0 else 6)
        knee.rotation_euler = (R(-bend), 0, 0)
        # ankle keeps the boot flat-ish
        knee.children[-1].rotation_euler = (R(bend - (28 * sw if walk else (10 if k > 0 else -12))), 0, 0)
        box((0.12, 0.05, 0.1), (0, 0.075, 0.0), P['armour'], knee, 0.02)  # knee pad
    # torso
    torso = empty('torso', (0, 0, 0.1), pelvis)
    torso.rotation_euler = (R(6 if not walk else 8) - (R(3) if frame == 'a2' else 0), 0, R(-6 if not walk else 0))
    ball(1, (0, 0, 0.2), P['fabric'], torso, scale=(0.19, 0.13, 0.24))
    box((0.36, 0.25, 0.36), (0, 0.0, 0.22), P['armour'], torso, 0.04)       # plate carrier
    for i, x in enumerate((-0.11, 0, 0.11)):
        box((0.09, 0.06, 0.11), (x, 0.15, 0.14), P['poly'], torso, 0.012)    # magazine pouches
    box((0.2, 0.02, 0.03), (0, 0.135, 0.31), P['teamS'], torso, 0.004)      # chest light
    # back: power pack and radio with antenna
    box((0.3, 0.16, 0.32), (0, -0.2, 0.22), P['armourD'], torso, 0.035)
    for z in (0.14, 0.2, 0.26):
        box((0.22, 0.012, 0.018), (0, -0.285, z), P['team'], torso, 0.004)
    box((0.08, 0.08, 0.16), (0.12, -0.24, 0.42), P['poly'], torso, 0.01)
    cyl(0.005, 0.38, (0.14, -0.25, 0.65), P['gun'], torso, verts=6, bevel=0)
    ball(0.012, (0.14, -0.25, 0.84), P['team'], torso)
    # neck and head
    neck = empty('neck', (0, 0.0, 0.43), torso)
    cyl(0.055, 0.08, (0, 0, 0.02), P['fabric'], neck)
    head = empty('head', (0, 0.01, 0.13), neck)
    head.rotation_euler = (R(-6 if not walk else 0), 0, 0)
    ball(0.115, (0, 0, 0), P['fabric'], head, scale=(0.95, 1.0, 1.05))      # balaclava
    ball(0.125, (0, -0.012, 0.035), P['armour'], head, scale=(1.0, 1.1, 0.78))  # helmet shell
    box((0.2, 0.25, 0.03), (0, -0.01, 0.115), P['armour'], head, 0.012)          # flat crown plate
    box((0.025, 0.2, 0.01), (0, -0.01, 0.132), P['team'], head, 0.004)          # crown light
    for k in (-1, 1):
        box((0.02, 0.12, 0.025), (k * 0.125, 0.0, 0.035), P['armourD'], head, 0.006)  # side rails
    box((0.2, 0.1, 0.07), (0, 0.075, -0.015), P['glass'], head, 0.03)        # visor
    box((0.18, 0.022, 0.03), (0, 0.124, -0.01), P['team'], head, 0.006)    # visor light
    box((0.07, 0.06, 0.05), (0, -0.13, 0.03), P['armourD'], head, 0.012)     # helmet battery
    for k in (-1, 1):
        cyl(0.03, 0.03, (k * 0.135, 0.0, 0.0), P['armourD'], head, rot=(0, 90, 0), verts=14)
    # shoulders and arms
    aim = not walk
    for k in (-1, 1):
        sh = empty('sh', (k * 0.2, 0.0, 0.37), torso)
        ball(0.075, (0, 0, -0.02), P['armour'], sh, scale=(1.1, 1.1, 0.8))   # shoulder pad
        box((0.02, 0.1, 0.015), (k * 0.07, 0, 0.035), P['team'], sh, 0.004)  # shoulder light
        if aim:
            # right arm: elbow out, hand at the grip; left arm: forward under the handguard
            sh.rotation_euler = (R(80), R(-20), R(18)) if k > 0 else (R(82), R(15), R(-38))
        else:
            sh.rotation_euler = (R(40 + 6 * s * k), 0, R(20)) if k > 0 else (R(55), 0, R(-35))
        glove = lambda tip: ball(0.045, (0, 0, -0.02), P['poly'], tip, scale=(1, 1.2, 1.1))
        el = limb(P, sh, 0.29, 0.058, 0.27, 0.05, True, False, P['fabric'], P['fabric'], glove)
        el.rotation_euler = (R(65 if aim and k > 0 else 20 if aim else 55 if k > 0 else 45), 0, 0)
    # weapon
    if aim:
        g = rifle(P, torso, flash=frame == 'a1')
        g.location = (0.1, 0.32 - kick, 0.36)
        g.rotation_euler = (R(-3 + (5 if frame == 'a2' else 0)), 0, R(4))
    else:
        g = rifle(P, torso)
        g.location = (0.03, 0.27, 0.24 + bob * 0.3)
        g.rotation_euler = (R(-28), R(-10), R(32))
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
    ], mat('turretpaint%d' % 0, (0.16, 0.17, 0.18), metal=0.45, rough=0.33, coat=0.8, noise=0.45, seams=1.5), tur, 0.04)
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
    root = empty('root', (0, 0, 0.0))
    bpy.data.objects['ground'].hide_render = True
    walk = frame.startswith('w')
    ph = int(frame[1]) / 6 if walk else (int(frame[1]) + 1) / 3
    body = empty('body', (0, 0, 0.0), root)
    body.rotation_euler = (R(-8 if walk else -3), 0, 0)  # leans into flight
    # fuselage: armoured pod with sensor ball and gun underneath
    loft([
        [(-0.16, -0.42, -0.05), (0.16, -0.42, -0.05), (0.16, -0.42, 0.1), (-0.16, -0.42, 0.1)],
        [(-0.22, 0.0, -0.1), (0.22, 0.0, -0.1), (0.22, 0.0, 0.14), (-0.22, 0.0, 0.14)],
        [(-0.14, 0.42, -0.06), (0.14, 0.42, -0.06), (0.12, 0.42, 0.08), (-0.12, 0.42, 0.08)],
    ], P['armour'], body, 0.04)
    box((0.2, 0.3, 0.03), (0, -0.05, 0.15), P['armourD'], body, 0.01)
    box((0.12, 0.012, 0.012), (0, -0.425, 0.04), P['team'], body, 0.003)
    ball(0.09, (0, 0.36, -0.1), P['armourD'], body)
    ball(0.045, (0, 0.43, -0.11), P['glass'], body)
    box((0.03, 0.01, 0.01), (0, 0.475, -0.1), P['team'], body, 0.002)
    cyl(0.018, 0.35, (0, 0.3, -0.2), P['gun'], body, rot=(90, 0, 0), verts=10)
    if frame == 'a1':
        cyl(0.07, 0.3, (0, 0.62, -0.2), P['flash'], body, rot=(-90, 0, 0), verts=10, r2=0.005, bevel=0)
    # four arms with ducted rotors
    for kx in (-1, 1):
        for ky in (-1, 1):
            ax, ay = kx * 0.55, ky * 0.45
            arm = box((0.06, 0.06, 0.04), (ax / 2, ay / 2, 0.02), P['armourD'], body, 0.01)
            arm.scale = (abs(ax) / 0.06 * 0.95, 1, 1) if False else (1, 1, 1)
            loft([[(0, -0.03, 0), (0, 0.03, 0), (0, 0.03, 0.04), (0, -0.03, 0.04)],
                  [(ax, ay - 0.03, 0), (ax, ay + 0.03, 0), (ax, ay + 0.03, 0.04), (ax, ay - 0.03, 0.04)]], P['armourD'], body, 0.005)
            torus(0.26, 0.035, (ax, ay, 0.03), P['armour'], body)
            cyl(0.04, 0.08, (ax, ay, 0.04), P['gun'], body, verts=14)
            # spinning blades: a faint disc plus two blades at a phase angle
            disc = cyl(0.24, 0.004, (ax, ay, 0.06), mat('blur', (0.6, 0.65, 0.7), rough=0.4, alpha=0.08), body, verts=32, bevel=0)
            a = (ph * 360 * 2 + kx * 40 + ky * 70)
            box((0.46, 0.035, 0.006), (ax, ay, 0.07), P['poly'], body, 0.003, rot=(0, 0, a))
            ball(0.012, (ax + kx * 0.27, ay, 0.04), P['team'], body)
    return root


UNITS = {
    # id: (builder, cell width m, cell height px factor, origin y frac, top m above ground, lift m)
    'ticker': dict(build=lambda P, f, front: trooper(P, f), w=1.9, h=1.3, oy=0.8, top=1.9, lift=0),
    'anvil': dict(build=tank, w=4.2, h=1.5, oy=0.64, top=1.8, lift=0),
    'searchlight': dict(build=lambda P, f, front: drone(P, f), w=1.8, h=1.0, oy=0.62, top=0.4, lift=0),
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
            sc = reset()
            sc.cycles.samples = 32 if quick else 96
            camera(spec['w'], hpx, wpx, spec['oy'])
            P = palette(side)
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


def build_icon(uid, quick=False):
    """Shop button picture: the unit in its aim pose, seen three-quarters from the front, with a soft shadow."""
    spec = UNITS[uid]
    clear_mats()
    sc = reset()
    sc.cycles.samples = 32 if quick else 96
    cam = camera(spec['w'] * 0.95, 192, 192, 0.5)
    P = palette(0)
    root = spec['build'](P, 'a0', True)
    root.rotation_euler = (0, 0, math.radians(180 + 35))
    # centre the unit vertically: aim at a point at a third of its height
    import mathutils
    el = math.radians(28)
    tgt = mathutils.Vector((0, 0, spec['top'] * 0.45 + (0.6 if uid == 'searchlight' else 0)))
    cam.location = tgt + mathutils.Vector((0, -30 * math.cos(el), 30 * math.sin(el)))
    cam.rotation_euler = (math.radians(90 - 28), 0, 0)
    cam.data.shift_y = 0
    if uid == 'searchlight':
        root.location = (0, 0, 0.6)
    render(f'{OUT}/{uid}_icon.png')


if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    quick = '--quick' in sys.argv
    ids = args or list(UNITS)
    mp = os.path.join(os.path.dirname(__file__), '..', '..', 'src', 'render', 'units3d.json')
    allmeta = json.load(open(mp)) if os.path.exists(mp) else {}
    for uid in ids:
        if '--icons' not in sys.argv:
            allmeta[uid] = build_unit(uid, quick)
        build_icon(uid, quick)
        json.dump(allmeta, open(mp, 'w'), indent=1)
