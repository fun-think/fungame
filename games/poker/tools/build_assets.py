"""Build the 3D assets for the Dou Dizhu table in Blender.

Run headless:  blender -b --factory-startup --python tools/build_assets.py
Exports (into assets/models/):
  table.glb   round card table, felt, brass rim, chairs, chip stacks, card shoe
  card.glb    one beveled playing card (63 x 88 x 1.6 mm), origin at its centre-bottom

Conventions: 1 Blender unit = 1 m, Z up, the human seat faces -Y.
Card faces are textured at runtime in Three.js, so the card body only ships a white material.
Everything is built with bmesh / bpy.data (no edit-mode operators), which is what runs reliably headless.
"""
import math
import os
import sys

import bmesh
import bpy
from mathutils import Vector

ROOT = r"D:\Dev\threejs\poker"
OUT_DIR = os.path.join(ROOT, "public", "game-assets", "models")
PREVIEW_DIR = os.path.join(ROOT, "tools", "preview")

# ---------------------------------------------------------------- scene helpers


def reset_scene():
    """Empty the file without touching Blender's factory settings."""
    for obj in list(bpy.data.objects):
        bpy.data.objects.remove(obj, do_unlink=True)
    for coll in list(bpy.data.collections):
        bpy.data.collections.remove(coll)
    for block in (bpy.data.meshes, bpy.data.materials, bpy.data.cameras, bpy.data.lights):
        for item in list(block):
            if item.users == 0:
                block.remove(item)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0
    scene.unit_settings.length_unit = "METERS"
    return scene


def make_material(name, color, roughness=0.5, metallic=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    return mat


def new_object(name, bm, material, smooth=False):
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    if smooth:
        for poly in mesh.polygons:
            poly.use_smooth = True
    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(material)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def bevel_bm(bm, width, segments=2):
    if width <= 0:
        return
    bmesh.ops.bevel(
        bm,
        geom=list(bm.edges),
        offset=width,
        offset_type="OFFSET",
        segments=segments,
        profile=0.5,
        affect="EDGES",
        clamp_overlap=True,
    )


def add_box(name, size, loc, material, rot_z=0.0, bevel=0.0):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(size), verts=bm.verts)
    bevel_bm(bm, bevel, 2)
    bm.normal_update()
    obj = new_object(name, bm, material)
    obj.location = loc
    obj.rotation_euler = (0.0, 0.0, rot_z)
    return obj


def add_cylinder(name, radius, depth, loc, material, segments=64, radius_top=None, smooth=True):
    bm = bmesh.new()
    r_top = radius if radius_top is None else radius_top
    bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        cap_tris=False,
        segments=segments,
        radius1=radius,
        radius2=r_top,
        depth=depth,
    )
    bm.normal_update()
    obj = new_object(name, bm, material, smooth=smooth)
    obj.location = loc
    return obj


def add_torus(name, major_r, minor_r, loc, material, major_seg=96, minor_seg=12):
    bm = bmesh.new()
    rings = []
    for i in range(major_seg):
        a = 2 * math.pi * i / major_seg
        ring = []
        for j in range(minor_seg):
            b = 2 * math.pi * j / minor_seg
            x = (major_r + minor_r * math.cos(b)) * math.cos(a)
            y = (major_r + minor_r * math.cos(b)) * math.sin(a)
            z = minor_r * math.sin(b)
            ring.append(bm.verts.new((x, y, z)))
        rings.append(ring)
    for i in range(major_seg):
        ring = rings[i]
        nxt = rings[(i + 1) % major_seg]
        for j in range(minor_seg):
            k = (j + 1) % minor_seg
            bm.faces.new((ring[j], ring[k], nxt[k], nxt[j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    obj = new_object(name, bm, material, smooth=True)
    obj.location = loc
    return obj


def petal_points(angle, r0, r1, half_width, steps=12):
    """水滴形花瓣（局部坐标，沿 angle 方向从 r0 长到 r1）。"""
    ca, sa = math.cos(angle), math.sin(angle)
    pts = []
    for side in (1, -1):
        rng = range(steps + 1) if side == 1 else range(steps, -1, -1)
        for i in rng:
            s = i / steps
            w = half_width * math.sin(math.pi * s) ** 0.75
            lx, ly = side * w, r0 + s * (r1 - r0)
            pts.append((lx * ca - ly * sa, lx * sa + ly * ca))
    return pts


def add_flat_shape(name, points, z, material, height=0.0012):
    """把一组 2D 点挤出成薄片，摆到 z 高度（做桌心嵌花用）。"""
    bm = bmesh.new()
    verts = [bm.verts.new((x, y, 0.0)) for (x, y) in points]
    face = bm.faces.new(verts)
    bm.normal_update()
    ret = bmesh.ops.extrude_face_region(bm, geom=[face])
    lifted = [el for el in ret["geom"] if isinstance(el, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, vec=Vector((0, 0, height)), verts=lifted)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    obj = new_object(name, bm, material)
    obj.location = (0.0, 0.0, z)
    return obj


def build_center_ornament(mats):
    """桌心花纹：和牌背同款的花徽——外圈 12 瓣 + 内圈 8 瓣 + 双环 + 圆心。"""
    objs = []
    z = 0.7786
    for i in range(12):
        pts = petal_points(2 * math.pi * i / 12, 0.135, 0.30, 0.045)
        objs.append(add_flat_shape(f"GEO-felt-petal-out-{i}", pts, z, mats["gold_inlay"], 0.0012))
    for i in range(8):
        pts = petal_points(2 * math.pi * i / 8 + math.pi / 8, 0.062, 0.185, 0.033)
        objs.append(add_flat_shape(f"GEO-felt-petal-in-{i}", pts, z + 0.0002, mats["gold_inlay"], 0.0012))
    objs.append(add_torus("GEO-felt-medallion-ring", 0.315, 0.005, (0, 0, z), mats["gold_inlay"], major_seg=96, minor_seg=8))
    objs.append(add_cylinder("GEO-felt-medallion-dot", 0.042, 0.0025, (0, 0, z + 0.001), mats["gold_inlay"], segments=32))
    return objs


def add_rounded_card(name, width=0.063, height=0.088, thickness=0.0016, radius=0.0045, seg=8):
    """A rounded-rectangle card body, origin at the centre of its bottom face."""
    bm = bmesh.new()
    hw, hh = width / 2.0, height / 2.0

    def corner(cx, cy, start_deg):
        pts = []
        for s in range(seg + 1):
            a = math.radians(start_deg + 90.0 * s / seg)
            pts.append((cx + radius * math.cos(a), cy + radius * math.sin(a)))
        return pts

    outline = []
    outline += corner(hw - radius, -(hh - radius), -90.0)  # bottom right
    outline += corner(hw - radius, hh - radius, 0.0)  # top right
    outline += corner(-(hw - radius), hh - radius, 90.0)  # top left
    outline += corner(-(hw - radius), -(hh - radius), 180.0)  # bottom left

    verts = [bm.verts.new((x, y, 0.0)) for (x, y) in outline]
    bm.faces.new(verts)
    bm.normal_update()
    ret = bmesh.ops.extrude_face_region(bm, geom=list(bm.faces))
    lifted = [el for el in ret["geom"] if isinstance(el, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, vec=Vector((0, 0, thickness)), verts=lifted)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bevel_bm(bm, 0.00035, 1)
    bm.normal_update()
    return bm


# ---------------------------------------------------------------- materials


def build_materials():
    return {
        "wood": make_material("M-wood", (0.115, 0.052, 0.024), roughness=0.42),
        "wood_dark": make_material("M-wood-dark", (0.062, 0.028, 0.013), roughness=0.5),
        "felt": make_material("M-felt", (0.016, 0.105, 0.055), roughness=0.96),
        "brass": make_material("M-brass", (0.72, 0.53, 0.22), roughness=0.3, metallic=1.0),
        "gold_inlay": make_material("M-gold-inlay", (0.26, 0.16, 0.05), roughness=0.45, metallic=0.25),
        "chip_red": make_material("M-chip-red", (0.62, 0.07, 0.07), roughness=0.55),
        "chip_blue": make_material("M-chip-blue", (0.07, 0.16, 0.52), roughness=0.55),
        "chip_black": make_material("M-chip-black", (0.035, 0.035, 0.04), roughness=0.6),
        "card": make_material("M-card", (0.93, 0.93, 0.9), roughness=0.48),
    }


# ---------------------------------------------------------------- table


def build_table(mats):
    objs = []

    # table top: wooden disc with a felt inset
    objs.append(add_cylinder("GEO-table-top", 1.15, 0.07, (0, 0, 0.72), mats["wood"], segments=128))
    objs.append(add_cylinder("GEO-table-felt", 1.06, 0.022, (0, 0, 0.766), mats["felt"], segments=128))
    objs.append(add_torus("GEO-table-rim", 1.15, 0.035, (0, 0, 0.755), mats["brass"]))
    objs.append(add_cylinder("GEO-table-skirt", 1.16, 0.055, (0, 0, 0.688), mats["wood_dark"], segments=128))

    # inlay rings on the felt
    objs.append(add_torus("GEO-felt-ring-outer", 0.92, 0.004, (0, 0, 0.7785), mats["brass"], major_seg=128, minor_seg=8))
    objs.append(add_torus("GEO-felt-ring-inner", 0.34, 0.004, (0, 0, 0.7785), mats["brass"], major_seg=96, minor_seg=8))

    # 桌心花纹：黄铜嵌花（8 瓣花 + 圆环 + 花间小点），填满中心那个圆
    objs += build_center_ornament(mats)

    # pedestal
    objs.append(add_cylinder("GEO-pedestal", 0.2, 0.62, (0, 0, 0.33), mats["wood_dark"], segments=64, radius_top=0.13))
    objs.append(add_cylinder("GEO-pedestal-base", 0.44, 0.045, (0, 0, 0.0225), mats["wood_dark"], segments=96))

    # 筹码堆放在上方的左右两侧，避开 12/3/6/9 点钟的牌区
    stack_specs = [
        ((-0.6, 0.6), 7, mats["chip_red"]),
        ((-0.5, 0.52), 5, mats["chip_blue"]),
        ((-0.66, 0.5), 4, mats["chip_black"]),
        ((0.6, 0.6), 6, mats["chip_red"]),
        ((0.5, 0.52), 3, mats["chip_blue"]),
    ]
    for si, ((x, y), count, mat) in enumerate(stack_specs):
        for c in range(count):
            objs.append(add_cylinder(f"GEO-chip-{si}-{c}", 0.032, 0.0068, (x, y, 0.781 + c * 0.0072), mat, segments=32))

    # 发牌盒（12 点钟位置，尺寸按放大后的底牌来）
    objs.append(add_box("GEO-shoe", (0.38, 0.3, 0.03), (0.0, 0.88, 0.79), mats["wood_dark"], bevel=0.008))
    objs.append(add_box("GEO-shoe-inlay", (0.34, 0.26, 0.004), (0.0, 0.88, 0.806), mats["felt"], bevel=0.005))

    return objs


# ---------------------------------------------------------------- export


def export_glb(objects, path):
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_yup=True,
        export_materials="EXPORT",
    )
    size = os.path.getsize(path)
    print(f"[export] {os.path.basename(path)}  {size} bytes  objects={len(objects)}")
    return size


def tri_count():
    total = 0
    for obj in bpy.context.scene.objects:
        if obj.type == "MESH":
            obj.data.calc_loop_triangles()
            total += len(obj.data.loop_triangles)
    return total


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    os.makedirs(PREVIEW_DIR, exist_ok=True)

    # ---- table
    reset_scene()
    mats = build_materials()
    table_objs = build_table(mats)
    bpy.context.view_layer.update()
    export_glb(table_objs, os.path.join(OUT_DIR, "table.glb"))
    print(f"[stats] table meshes={len(table_objs)} tris={tri_count()}")
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(PREVIEW_DIR, "table.blend"))

    # ---- card
    reset_scene()
    mats = build_materials()
    bm = add_rounded_card("GEO-card")
    card = new_object("GEO-card", bm, mats["card"])
    bpy.context.view_layer.update()
    export_glb([card], os.path.join(OUT_DIR, "card.glb"))
    print(f"[stats] card tris={tri_count()}")

    print("[done] assets written to", OUT_DIR)


if __name__ == "__main__":
    main()
    sys.stdout.flush()


