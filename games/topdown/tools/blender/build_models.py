"""NEON HORDE — game-ready low-poly model generator (Blender 5.2).

Builds eight stylised low-poly assets, exports one GLB per model and renders
QC previews.  Conventions: 1 BU = 1 m, feet on Z=0, characters face -Y.
glTF export is Y-up, so -Y becomes +Z in three.js and a yaw of
`atan2(dx, dz)` makes a model face (dx, dz).

Run:  blender_run(kind="headless", script_file=".../build_models.py")
"""

import bpy
import bmesh
import json
import math
import os
from math import cos, sin, pi, radians
from mathutils import Vector, Euler

OUT_GLB = r"D:/Dev/threejs/topdown/public/models"
OUT_PNG = r"D:/Dev/threejs/topdown/tools/blender/out"

os.makedirs(OUT_GLB, exist_ok=True)
os.makedirs(OUT_PNG, exist_ok=True)


# --------------------------------------------------------------------------
# palette
# --------------------------------------------------------------------------
PAL = {
    "hero":    dict(body="#4b6191", plate="#7f9cc9", metal="#cfe0f5", glow="#3fe9ff", cloth="#28344f"),
    "crawler": dict(body="#6f1e3a", plate="#b43054", metal="#e090a8", glow="#ff2f6e", cloth="#3a1020"),
    "swarmer": dict(body="#6b4210", plate="#a8671c", metal="#e0b070", glow="#ffa520", cloth="#2e1c06"),
    "brute":   dict(body="#41235c", plate="#6d3291", metal="#a98ecb", glow="#b45cff", cloth="#1d0f2a"),
    "warden":  dict(body="#2a1f52", plate="#4f3f8c", metal="#a49ad8", glow="#ff54d8", cloth="#120d24"),
    "boss":    dict(body="#33121c", plate="#6e1c2e", metal="#c07070", glow="#ff3a1f", cloth="#180709"),
    "gem":     dict(body="#0a2a33", plate="#0d4d5c", metal="#7fe9ff", glow="#4ff8ff", cloth="#071a20"),
    "shard":   dict(body="#2b1a4e", plate="#463079", metal="#a99aff", glow="#7a4bff", cloth="#120a22"),
}

EMISSIVE_STRENGTH = {"glow": 3.2, "metal": 0.0}


def _srgb_to_linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hex_rgb(h, alpha=1.0):
    h = h.lstrip("#")
    return tuple(_srgb_to_linear(int(h[i:i + 2], 16) / 255.0) for i in (0, 2, 4)) + (alpha,)


def make_mat(name, color, metallic, roughness, emission=None, strength=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = hex_rgb(color)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    if emission:
        bsdf.inputs["Emission Color"].default_value = hex_rgb(emission)
        bsdf.inputs["Emission Strength"].default_value = strength
    return mat


class Builder:
    """Accumulates primitive parts, then joins them into one mesh object."""

    def __init__(self, name, palette):
        self.name = name
        self.pal = PAL[palette]
        self.mats = {
            "body": make_mat(f"{name}_body", self.pal["body"], 0.25, 0.48),
            "plate": make_mat(f"{name}_plate", self.pal["plate"], 0.55, 0.35),
            "metal": make_mat(f"{name}_metal", self.pal["metal"], 0.85, 0.25),
            "cloth": make_mat(f"{name}_cloth", self.pal["cloth"], 0.0, 0.9),
            "glow": make_mat(f"{name}_glow", self.pal["glow"], 0.0, 0.3,
                             emission=self.pal["glow"], strength=EMISSIVE_STRENGTH["glow"]),
        }
        self.parts = []

    # -- low level ---------------------------------------------------------
    def _finish(self, bm, label, mat_key, loc, rot, smooth):
        bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Euler(rot, "XYZ").to_matrix())
        bmesh.ops.translate(bm, verts=bm.verts, vec=Vector(loc))
        me = bpy.data.meshes.new(label)
        bm.to_mesh(me)
        bm.free()
        me.materials.append(self.mats[mat_key])
        if smooth:
            for p in me.polygons:
                p.use_smooth = True
        ob = bpy.data.objects.new(label, me)
        bpy.context.scene.collection.objects.link(ob)
        self.parts.append(ob)
        return ob

    def box(self, size, loc, rot=(0, 0, 0), mat="plate", bevel=None, label="box"):
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1.0)
        bmesh.ops.scale(bm, vec=Vector(size), verts=bm.verts)
        return self._finish(bm, f"{self.name}_{label}", mat, loc, rot, False)

    def sphere(self, radius, loc, scale=(1, 1, 1), rot=(0, 0, 0), mat="body", sub=2, label="ball"):
        bm = bmesh.new()
        try:
            bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=radius)
        except TypeError:
            bmesh.ops.create_icosphere(bm, subdivisions=sub, diameter=radius)
        bmesh.ops.scale(bm, vec=Vector(scale), verts=bm.verts)
        return self._finish(bm, f"{self.name}_{label}", mat, loc, rot, True)

    def cyl(self, r1, r2, depth, loc, rot=(0, 0, 0), mat="plate", seg=10, smooth=True, label="cyl"):
        bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=seg,
                              radius1=r1, radius2=r2, depth=depth)
        return self._finish(bm, f"{self.name}_{label}", mat, loc, rot, smooth)

    def cone(self, r, depth, loc, rot=(0, 0, 0), mat="plate", seg=8, label="cone"):
        return self.cyl(r, 0.0, depth, loc, rot, mat, seg, False, label)

    def octa(self, sx, sy, sz, loc, rot=(0, 0, 0), mat="glow", label="octa"):
        bm = bmesh.new()
        pts = [(0, 0, 1), (0, 0, -1), (1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0)]
        v = [bm.verts.new(p) for p in pts]
        for f in [(0, 2, 4), (0, 4, 3), (0, 3, 5), (0, 5, 2),
                  (1, 4, 2), (1, 3, 4), (1, 5, 3), (1, 2, 5)]:
            bm.faces.new([v[i] for i in f])
        bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=bm.verts)
        return self._finish(bm, f"{self.name}_{label}", mat, loc, rot, False)

    def torus(self, R, r, loc, rot=(0, 0, 0), mat="glow", major=16, minor=5, label="torus"):
        bm = bmesh.new()
        rings = []
        for i in range(major):
            a = 2 * pi * i / major
            ring = []
            for j in range(minor):
                b = 2 * pi * j / minor
                rr = R + r * cos(b)
                ring.append(bm.verts.new((rr * cos(a), rr * sin(a), r * sin(b))))
            rings.append(ring)
        for i in range(major):
            a_ring, b_ring = rings[i], rings[(i + 1) % major]
            for j in range(minor):
                k = (j + 1) % minor
                bm.faces.new([a_ring[j], b_ring[j], b_ring[k], a_ring[k]])
        return self._finish(bm, f"{self.name}_{label}", mat, loc, rot, True)

    # -- finalise ----------------------------------------------------------
    def join(self, bevel_width=0.012):
        for ob in bpy.context.selected_objects:
            ob.select_set(False)
        for ob in self.parts:
            ob.select_set(True)
        bpy.context.view_layer.objects.active = self.parts[0]
        if len(self.parts) > 1:
            bpy.ops.object.join()
        ob = bpy.context.view_layer.objects.active
        ob.name = f"MODEL_{self.name}"
        ob.data.name = f"MODEL_{self.name}"
        if bevel_width > 0:
            bev = ob.modifiers.new("bevel", "BEVEL")
            bev.width = bevel_width
            bev.segments = 1
            bev.limit_method = "ANGLE"
            bev.angle_limit = radians(35)
            bpy.context.view_layer.objects.active = ob
            try:
                bpy.ops.object.modifier_apply(modifier=bev.name)
            except Exception as exc:  # pragma: no cover - headless quirk guard
                print("BEVEL_APPLY_FAILED", self.name, exc)
                ob.modifiers.remove(bev)
        bm = bmesh.new()
        bm.from_mesh(ob.data)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(ob.data)
        bm.free()
        ob.data.validate()
        for p in ob.data.polygons:
            p.use_smooth = False if p.use_smooth is None else p.use_smooth
        return ob

    def stats(self, ob):
        me = ob.data
        bb = [Vector(c) for c in ob.bound_box]
        xs = [c.x for c in bb]
        ys = [c.y for c in bb]
        zs = [c.z for c in bb]
        return {
            "name": self.name,
            "verts": len(me.vertices),
            "tris": sum(len(p.vertices) - 2 for p in me.polygons),
            "materials": [m.name for m in me.materials],
            "size": [round(max(xs) - min(xs), 3), round(max(ys) - min(ys), 3), round(max(zs) - min(zs), 3)],
            "zmin": round(min(zs), 3),
            "zmax": round(max(zs), 3),
        }


# --------------------------------------------------------------------------
# models
# --------------------------------------------------------------------------
def build_hero():
    b = Builder("hero", "hero")
    # legs / boots
    for s in (-1, 1):
        b.box((0.17, 0.21, 0.66), (s * 0.15, 0, 0.42), mat="cloth", label="leg")
        b.box((0.19, 0.24, 0.14), (s * 0.15, 0, 0.72), mat="plate", label="knee")
        b.box((0.23, 0.36, 0.18), (s * 0.15, -0.03, 0.1), mat="plate", label="boot")
        b.box((0.2, 0.05, 0.05), (s * 0.15, -0.2, 0.06), mat="glow", label="boot_glow")
    # pelvis + belt
    b.box((0.44, 0.27, 0.24), (0, 0, 0.87), mat="cloth", label="pelvis")
    b.box((0.47, 0.29, 0.06), (0, 0, 0.98), mat="glow", label="belt")
    b.box((0.12, 0.06, 0.1), (0, -0.15, 0.95), mat="metal", label="buckle")
    # torso
    b.box((0.4, 0.28, 0.34), (0, 0, 1.16), mat="body", label="waist")
    b.box((0.62, 0.32, 0.36), (0, 0, 1.42), mat="body", label="chest")
    b.box((0.54, 0.1, 0.3), (0, -0.17, 1.44), mat="plate", label="chestplate")
    b.box((0.16, 0.05, 0.16), (0, -0.25, 1.44), mat="glow", label="core")
    b.box((0.34, 0.3, 0.1), (0, 0.01, 1.63), mat="metal", label="collar")
    # shoulder pauldrons + spikes
    for s in (-1, 1):
        b.box((0.24, 0.34, 0.2), (s * 0.37, 0, 1.55), (0, s * -0.25, 0), "plate", label="pauldron")
        b.box((0.18, 0.05, 0.05), (s * 0.4, -0.16, 1.53), (0, 0, 0), "glow", label="pauldron_glow")
        b.cone(0.07, 0.26, (s * 0.46, 0.05, 1.72), (0, s * -0.5, 0), "metal", 6, label="spike")
        # arms
        b.box((0.13, 0.15, 0.3), (s * 0.4, 0, 1.32), (0, 0, 0), "cloth", label="upperarm")
        b.box((0.16, 0.17, 0.09), (s * 0.4, 0, 1.15), (0, 0, 0), "plate", label="elbow")
        b.box((0.13, 0.14, 0.28), (s * 0.41, -0.03, 1.0), (0, 0, 0), "body", label="forearm")
        b.box((0.17, 0.19, 0.16), (s * 0.41, -0.03, 0.82), (0, 0, 0), "plate", label="fist")
        b.box((0.14, 0.03, 0.03), (s * 0.41, -0.13, 0.85), (0, 0, 0), "glow", label="knuckle")
    # head
    b.cyl(0.09, 0.09, 0.1, (0, 0, 1.7), mat="metal", seg=8, label="neck")
    b.box((0.26, 0.28, 0.26), (0, 0, 1.84), mat="body", label="head")
    b.box((0.22, 0.04, 0.07), (0, -0.15, 1.86), mat="glow", label="visor")
    b.box((0.28, 0.24, 0.06), (0, 0.02, 1.97), mat="plate", label="crown")
    b.cone(0.05, 0.22, (0, 0.04, 2.02), (0, 0, 0), "metal", 5, label="crest")
    for s in (-1, 1):
        b.box((0.05, 0.16, 0.1), (s * 0.14, -0.02, 1.98), (0, s * 0.2, 0), "plate", label="ear")
    # back blade: energy greatsword slung diagonally
    b.box((0.1, 0.09, 0.34), (0.12, 0.22, 1.12), (0.35, 0, 0), "metal", label="grip")
    b.box((0.16, 0.05, 0.78), (0.2, 0.24, 1.62), (0.35, 0, 0), "plate", label="blade")
    b.box((0.05, 0.03, 0.7), (0.2, 0.255, 1.64), (0.35, 0, 0), "glow", label="blade_glow")
    b.box((0.3, 0.08, 0.07), (0.12, 0.22, 1.3), (0.35, 0, 0), "metal", label="guard")
    # calf thrusters
    for s in (-1, 1):
        b.box((0.08, 0.1, 0.16), (s * 0.15, 0.14, 0.3), mat="metal", label="thruster")
        b.box((0.06, 0.04, 0.06), (s * 0.15, 0.2, 0.24), mat="glow", label="thruster_glow")
    return b


def build_crawler():
    b = Builder("crawler", "crawler")
    b.sphere(0.34, (0, 0, 0.36), scale=(1.0, 1.35, 0.72), mat="body", sub=2, label="carapace")
    b.sphere(0.22, (0, -0.36, 0.32), scale=(1.0, 1.0, 0.9), mat="plate", sub=1, label="head")
    b.box((0.34, 0.3, 0.1), (0, -0.02, 0.55), (0.05, 0, 0), "plate", label="backplate")
    for s in (-1, 1):
        b.sphere(0.07, (s * 0.11, -0.5, 0.36), scale=(1, 1, 1), mat="glow", sub=1, label="eye")
        b.cone(0.05, 0.22, (s * 0.14, -0.56, 0.24), (radians(70), 0, s * -0.3), "metal", 5, label="mandible")
        # legs: hip -> knee -> foot, three per side
        for i, y in enumerate((-0.22, 0.0, 0.22)):
            out = 0.42 + i * 0.02
            b.box((0.26, 0.09, 0.09), (s * 0.3, y, 0.32), (0, 0, s * 0.5), "body", label="thigh")
            b.box((0.09, 0.09, 0.3), (s * out, y + 0.02, 0.17), (0.2, 0, s * -0.15), "plate", label="shin")
            b.box((0.14, 0.1, 0.06), (s * (out + 0.05), y + 0.06, 0.04), (0, 0, 0), "metal", label="foot")
    for i, y in enumerate((-0.2, -0.02, 0.16)):
        b.cone(0.06, 0.26 - i * 0.04, (0, y, 0.62), (radians(-12), 0, 0), "metal", 5, label="spine")
    b.sphere(0.1, (0, 0.3, 0.5), scale=(1, 1.3, 0.8), mat="glow", sub=1, label="tail_glow")
    b.cone(0.09, 0.3, (0, 0.44, 0.42), (radians(-100), 0, 0), "metal", 5, label="tail")
    return b


def build_swarmer():
    b = Builder("swarmer", "swarmer")
    b.sphere(0.19, (0, 0, 0.44), scale=(1, 1, 0.85), mat="body", sub=2, label="hull")
    b.sphere(0.1, (0, 0, 0.44), mat="glow", sub=1, label="core")
    b.torus(0.26, 0.03, (0, 0, 0.44), (radians(90), 0, 0), "plate", 14, 4, label="ring")
    b.torus(0.34, 0.018, (0, 0, 0.44), (radians(90), 0, radians(45)), "metal", 14, 3, label="ring2")
    for i in range(3):
        a = 2 * pi * i / 3
        b.box((0.1, 0.02, 0.14), (0.24 * cos(a), 0.24 * sin(a), 0.44), (0, 0, a), "metal", label="fin")
        b.sphere(0.035, (0.3 * cos(a), 0.3 * sin(a), 0.44), mat="glow", sub=1, label="tip")
    b.box((0.1, 0.06, 0.05), (0, -0.16, 0.42), mat="plate", label="lens")
    b.box((0.05, 0.03, 0.04), (0, -0.185, 0.42), mat="glow", label="lens_glow")
    b.cone(0.03, 0.14, (0, 0.02, 0.62), (0, 0, 0), "metal", 5, label="antenna")
    return b


def build_brute():
    b = Builder("brute", "brute")
    for s in (-1, 1):
        b.box((0.26, 0.3, 0.5), (s * 0.3, 0, 0.34), mat="cloth", label="leg")
        b.box((0.3, 0.36, 0.18), (s * 0.3, -0.02, 0.1), mat="plate", label="foot")
        b.box((0.32, 0.34, 0.2), (s * 0.3, 0, 0.6), mat="plate", label="knee")
    b.box((0.78, 0.5, 0.36), (0, 0, 0.86), mat="cloth", label="hips")
    b.box((0.96, 0.58, 0.62), (0, 0, 1.3), mat="body", label="torso")
    b.box((0.72, 0.12, 0.5), (0, -0.33, 1.32), mat="plate", label="chestplate")
    b.box((0.22, 0.06, 0.26), (0, -0.4, 1.3), mat="glow", label="chest_crack")
    for s in (-1, 1):
        b.box((0.34, 0.42, 0.34), (s * 0.6, 0, 1.56), (0, s * -0.3, 0), "plate", label="shoulder")
        b.cone(0.09, 0.34, (s * 0.68, 0.02, 1.82), (0, s * -0.7, 0), "metal", 5, label="shoulder_spike")
        b.box((0.26, 0.28, 0.34), (s * 0.62, -0.02, 1.24), mat="cloth", label="upperarm")
        b.box((0.3, 0.32, 0.36), (s * 0.64, -0.05, 0.86), mat="body", label="forearm")
        b.box((0.38, 0.38, 0.3), (s * 0.64, -0.08, 0.6), mat="plate", label="fist")
        b.box((0.3, 0.04, 0.05), (s * 0.64, -0.27, 0.66), mat="glow", label="knuckle")
        b.box((0.14, 0.1, 0.12), (s * 0.35, 0.32, 1.0), mat="metal", label="vent")
    b.box((0.3, 0.3, 0.26), (0, -0.06, 1.72), mat="body", label="head")
    b.box((0.34, 0.1, 0.1), (0, -0.2, 1.74), mat="plate", label="jaw")
    b.box((0.26, 0.04, 0.05), (0, -0.22, 1.82), mat="glow", label="eyes")
    for s in (-1, 1):
        b.cone(0.06, 0.4, (s * 0.16, 0.04, 1.98), (0, s * 0.5, 0), "metal", 5, label="horn")
    return b


def build_warden():
    b = Builder("warden", "warden")
    b.cyl(0.62, 0.3, 1.3, (0, 0, 0.66), mat="cloth", seg=8, smooth=False, label="robe")
    b.cyl(0.66, 0.66, 0.08, (0, 0, 0.08), mat="metal", seg=8, label="hem")
    b.box((0.44, 0.3, 0.5), (0, 0, 1.55), mat="body", label="torso")
    b.box((0.4, 0.1, 0.4), (0, -0.18, 1.56), mat="plate", label="chestplate")
    b.octa(0.13, 0.06, 0.19, (0, -0.26, 1.58), mat="glow", label="core")
    b.box((0.5, 0.34, 0.12), (0, 0, 1.82), mat="metal", label="collar")
    b.cyl(0.1, 0.1, 0.14, (0, 0, 1.86), mat="metal", seg=8, label="neck")
    b.box((0.24, 0.24, 0.28), (0, 0, 2.0), mat="body", label="head")
    b.box((0.06, 0.04, 0.18), (0, -0.13, 1.99), mat="glow", label="mask")
    for s in (-1, 1):
        b.cone(0.055, 0.46, (s * 0.13, 0.05, 2.26), (radians(-8), s * 0.45, 0), "metal", 5, label="horn")
        b.box((0.2, 0.26, 0.16), (s * 0.3, 0, 1.74), (0, s * -0.3, 0), "plate", label="pauldron")
        # arms in a floating, robed pose
        b.box((0.14, 0.16, 0.3), (s * 0.34, -0.02, 1.44), (0, s * -0.18, 0), "cloth", label="upperarm")
        b.box((0.13, 0.15, 0.28), (s * 0.4, -0.12, 1.18), (radians(20), 0, 0), "body", label="forearm")
        b.sphere(0.1, (s * 0.41, -0.24, 1.02), mat="glow", sub=1, label="hand_orb")
    b.box((0.02, 0.2, 0.02), (0.01, -0.22, 1.28), (0, 0, 0), "metal", label="chain")
    b.torus(0.42, 0.022, (0, 0.02, 2.34), (0, 0, 0), "glow", 22, 4, label="halo")
    for s in (-1, 1):
        b.box((0.04, 0.02, 0.4), (s * 0.16, 0.24, 1.1), (0.1, 0, 0), "glow", label="sash")
    return b


def build_boss():
    b = Builder("boss", "boss")
    # four heavy legs
    for sx in (-1, 1):
        for sy, yy in ((-1, -0.7), (1, 0.55)):
            b.box((0.4, 0.44, 0.7), (sx * 0.78, yy, 0.42), (0, 0, 0), "cloth", label="leg")
            b.box((0.46, 0.5, 0.22), (sx * 0.8, yy - 0.06, 0.12), mat="plate", label="foot")
            b.cone(0.1, 0.42, (sx * 0.86, yy, 0.95), (0, sx * 0.5, 0), "metal", 5, label="legplate")
    # body mass
    b.sphere(0.95, (0, -0.05, 1.35), scale=(1.05, 1.15, 0.85), mat="body", sub=2, label="hull")
    b.box((1.5, 1.3, 0.55), (0, -0.1, 1.72), mat="plate", label="backplate")
    b.box((1.1, 0.9, 0.3), (0, -0.15, 2.0), mat="body", label="spineplate")
    for i in range(5):
        y = -0.6 + i * 0.32
        b.cone(0.11 - i * 0.008, 0.5 - i * 0.04, (0, y, 2.05), (radians(-8), 0, 0), "metal", 5, label="backspike")
    # head / maw
    b.box((0.8, 0.62, 0.5), (0, -1.05, 1.3), mat="plate", label="skull")
    b.box((0.56, 0.14, 0.22), (0, -1.38, 1.24), mat="glow", label="maw")
    for s in (-1, 1):
        b.box((0.62, 0.1, 0.1), (s * 0.16, -1.36, 1.4), (0, 0, s * 0.3), "metal", label="jawplate")
        b.sphere(0.09, (s * 0.28, -1.33, 1.5), mat="glow", sub=1, label="eye")
        b.cone(0.1, 0.9, (s * 0.42, -0.75, 1.85), (radians(-35), s * 0.55, 0), "metal", 5, label="horn")
        # shoulder cannons
        b.box((0.4, 0.7, 0.36), (s * 0.95, -0.25, 1.66), (0, s * -0.15, 0), "plate", label="cannon")
        b.cyl(0.13, 0.16, 0.55, (s * 0.98, -0.62, 1.66), (radians(90), 0, 0), "metal", 8, label="barrel")
        b.cyl(0.11, 0.11, 0.06, (s * 0.98, -0.9, 1.66), (radians(90), 0, 0), "glow", 8, label="muzzle")
    # glowing seams
    for s in (-1, 1):
        b.box((0.05, 1.0, 0.05), (s * 0.55, -0.1, 1.95), (0, 0, 0), "glow", label="seam")
    b.box((0.9, 0.06, 0.06), (0, -0.92, 1.62), (0, 0, 0), "glow", label="neckglow")
    b.torus(0.55, 0.04, (0, -1.0, 1.05), (radians(90), 0, 0), "glow", 18, 4, label="mawring")
    return b


def build_gem():
    b = Builder("gem", "gem")
    b.octa(0.16, 0.16, 0.26, (0, 0, 0.26), mat="glow", label="crystal")
    b.octa(0.1, 0.1, 0.16, (0, 0, 0.5), (0.3, 0.2, 0), mat="metal", label="shard")
    b.torus(0.24, 0.012, (0, 0, 0.26), (radians(90), 0, 0), "glow", 12, 3, label="ring")
    return b


def build_shard():
    b = Builder("shard", "shard")
    b.octa(0.34, 0.34, 0.85, (0, 0, 0.8), (0, 0, 0.2), "body", label="crystal_a")
    b.octa(0.2, 0.2, 0.5, (0.34, 0.1, 0.48), (0.2, 0, -0.3), "plate", label="crystal_b")
    b.octa(0.16, 0.16, 0.4, (-0.3, -0.14, 0.4), (-0.15, 0, 0.25), "plate", label="crystal_c")
    b.octa(0.1, 0.1, 0.22, (0.18, -0.26, 1.35), (0.4, 0.2, 0), "glow", label="crystal_glow")
    b.octa(0.06, 0.06, 0.14, (-0.16, 0.2, 1.1), (0.3, -0.2, 0), "glow", label="crystal_glow2")
    return b


BUILDERS = {
    "hero": build_hero,
    "crawler": build_crawler,
    "swarmer": build_swarmer,
    "brute": build_brute,
    "warden": build_warden,
    "boss": build_boss,
    "gem": build_gem,
    "shard": build_shard,
}

# lineup spacing in metres
SPACING = {"hero": 1.7, "crawler": 1.7, "swarmer": 1.2, "brute": 2.0,
           "warden": 1.7, "boss": 3.2, "gem": 1.0, "shard": 1.4}


# --------------------------------------------------------------------------
# scene / render
# --------------------------------------------------------------------------
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.unit_settings.system = "METRIC"
    sc.unit_settings.scale_length = 1.0
    for engine in ("BLENDER_EEVEE", "BLENDER_EEVEE_NEXT", "CYCLES"):
        try:
            sc.render.engine = engine
            break
        except TypeError:
            continue
    print("ENGINE", sc.render.engine)
    sc.render.resolution_x = 1600
    sc.render.resolution_y = 900
    sc.render.film_transparent = False
    sc.world = bpy.data.worlds.new("W")
    sc.world.use_nodes = True
    bg = sc.world.node_tree.nodes["Background"]
    bg.inputs[0].default_value = (0.008, 0.012, 0.024, 1.0)
    bg.inputs[1].default_value = 1.0
    try:
        sc.eevee.taa_render_samples = 48
    except Exception:
        pass
    return sc


def add_light(name, kind, loc, rot, energy, size=4.0, color=(1, 1, 1)):
    data = bpy.data.lights.new(name, kind)
    data.energy = energy
    data.color = color
    if kind == "AREA":
        data.size = size
    ob = bpy.data.objects.new(name, data)
    ob.location = loc
    ob.rotation_euler = rot
    bpy.context.scene.collection.objects.link(ob)
    return ob


def setup_lights():
    vs = bpy.context.scene.view_settings
    try:
        vs.view_transform = "AgX"
        vs.look = "AgX - Punchy"
    except Exception as exc:
        print("COLOR_MGMT_FALLBACK", exc)
    vs.exposure = 1.25
    add_light("key", "SUN", (-4, -6, 8), (radians(52), 0, radians(-32)), 5.5, color=(1.0, 0.95, 0.88))
    add_light("fill", "AREA", (6, -4, 3.2), (radians(78), 0, radians(58)), 900, size=6, color=(0.35, 0.55, 1.0))
    add_light("rim", "AREA", (0, 7, 4.5), (radians(-64), 0, 0), 1500, size=7, color=(0.55, 0.3, 1.0))
    add_light("front", "AREA", (0, -7, 2.6), (radians(96), 0, 0), 420, size=8, color=(0.55, 0.8, 1.0))


def add_camera(loc, look_at, ortho=None, lens=60):
    cam_data = bpy.data.cameras.new("cam")
    cam_data.lens = lens
    if ortho:
        cam_data.type = "ORTHO"
        cam_data.ortho_scale = ortho
    cam = bpy.data.objects.new("cam", cam_data)
    bpy.context.scene.collection.objects.link(cam)
    cam.location = loc
    d = Vector(look_at) - Vector(loc)
    cam.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.camera = cam
    return cam


def render_to(path):
    bpy.context.scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    print("RENDER", path)


def main():
    reset()
    setup_lights()

    models = {}
    stats = []
    for name, fn in BUILDERS.items():
        b = fn()
        ob = b.join()
        models[name] = ob
        st = b.stats(ob)
        stats.append(st)
        print("MODEL", json.dumps(st))

        for o in bpy.context.selected_objects:
            o.select_set(False)
        ob.select_set(True)
        bpy.context.view_layer.objects.active = ob
        path = os.path.join(OUT_GLB, f"{name}.glb").replace("\\", "/")
        bpy.ops.export_scene.gltf(
            filepath=path,
            export_format="GLB",
            use_selection=True,
            export_apply=True,
            export_yup=True,
            export_animations=False,
            export_materials="EXPORT",
        )
        print("EXPORT", path, os.path.getsize(path))

    # ---- lineup preview ---------------------------------------------------
    preview = []
    total = sum(SPACING.values()) + 0.35 * (len(SPACING) - 1)
    x = -total / 2
    for name in BUILDERS:
        x += SPACING[name] / 2
        src = models[name]
        dup = src.copy()
        dup.data = src.data.copy()
        bpy.context.scene.collection.objects.link(dup)
        dup.location = (x, 0, 0)
        dup.hide_render = False
        src.hide_render = True
        preview.append(dup)
        x += SPACING[name] / 2 + 0.35

    add_camera((0, -24, 2.0), (0, 0, 1.9), ortho=total * 1.06)
    render_to(os.path.join(OUT_PNG, "lineup.png"))

    # ---- game-camera angle (what the player actually sees) ----------------
    bpy.context.scene.render.resolution_x = 1600
    bpy.context.scene.render.resolution_y = 900
    add_camera((13, -20, 17), (0, 0, 1.1), lens=58)
    for dup in preview:
        dup.rotation_euler = (0, 0, radians(-28))
    render_to(os.path.join(OUT_PNG, "game_angle.png"))

    # ---- hero closeup -----------------------------------------------------
    for dup in preview:
        dup.hide_render = True
    models["hero"].hide_render = False
    models["crawler"].hide_render = False
    models["crawler"].location = (1.1, 0.5, 0)
    models["brute"].hide_render = False
    models["brute"].location = (-1.4, 0.6, 0)
    add_camera((2.6, -4.6, 2.1), (0, 0, 1.05), lens=62)
    bpy.context.scene.render.resolution_x = 1100
    bpy.context.scene.render.resolution_y = 1100
    render_to(os.path.join(OUT_PNG, "hero_closeup.png"))

    with open(os.path.join(OUT_PNG, "stats.json"), "w", encoding="utf-8") as fh:
        json.dump({"models": stats, "total_tris": sum(s["tris"] for s in stats)}, fh, indent=2)
    print("DONE")


main()
