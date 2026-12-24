"""
Build NEON LEAGUE game assets in Blender 5.2 (headless).

Outputs:
  public/models/player.glb  - stylised low-poly footballer, separate limb nodes
  public/models/ball.glb    - truncated icosahedron football (12 pentagons / 20 hexagons)
  blender/out/*.png         - QC preview renders
  blender/out/assets.json   - mesh stats + md5 manifest
"""
import bpy
import bmesh
import hashlib
import json
import math
import os
from mathutils import Vector

ROOT = r"D:/Dev/threejs/football"
OUT_MODELS = os.path.join(ROOT, "public", "models")
OUT_QC = os.path.join(ROOT, "blender", "out")
os.makedirs(OUT_MODELS, exist_ok=True)
os.makedirs(OUT_QC, exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = "METRIC"
scene.unit_settings.scale_length = 1.0

# --------------------------------------------------------------------------- materials
def make_mat(name, color, rough=0.6, metal=0.0, emission=None):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    if emission:
        bsdf.inputs["Emission Color"].default_value = (*emission[0], 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission[1]
    return mat


M = {
    "Kit": make_mat("Kit", (0.10, 0.72, 0.82), 0.62),
    "Trim": make_mat("Trim", (0.02, 0.06, 0.12), 0.58),
    "Shorts": make_mat("Shorts", (0.02, 0.05, 0.10), 0.72),
    "Socks": make_mat("Socks", (0.10, 0.72, 0.82), 0.75),
    "Skin": make_mat("Skin", (0.52, 0.33, 0.23), 0.66),
    "Hair": make_mat("Hair", (0.035, 0.022, 0.018), 0.82),
    "Boots": make_mat("Boots", (0.018, 0.018, 0.022), 0.38, 0.15),
    "Gloves": make_mat("Gloves", (0.88, 0.94, 0.96), 0.55),
    "Eyes": make_mat("Eyes", (0.01, 0.01, 0.012), 0.25),
    "BallWhite": make_mat("BallWhite", (0.92, 0.95, 0.93), 0.38),
    "BallBlack": make_mat("BallBlack", (0.018, 0.02, 0.024), 0.42),
}


# --------------------------------------------------------------------------- bmesh helpers
def new_bm():
    return bmesh.new()


def loft_rings(rings, segments=12, cap=True):
    """rings: list of (z, rx, ry); returns bmesh."""
    bm = new_bm()
    layers = []
    for (z, rx, ry) in rings:
        layer = []
        for i in range(segments):
            a = (i / segments) * math.tau
            v = bm.verts.new((math.cos(a) * rx, math.sin(a) * ry, z))
            layer.append(v)
        layers.append(layer)
    bm.verts.ensure_lookup_table()
    for j in range(len(layers) - 1):
        for i in range(segments):
            a = layers[j][i]
            b = layers[j][(i + 1) % segments]
            c = layers[j + 1][(i + 1) % segments]
            d = layers[j + 1][i]
            bm.faces.new((a, b, c, d))
    if cap:
        bm.faces.new(tuple(reversed(layers[0])))
        bm.faces.new(tuple(layers[-1]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


def uv_sphere(radius, center=(0, 0, 0), scale=(1, 1, 1), segments=16, rings=10):
    bm = new_bm()
    bmesh.ops.create_uvsphere(bm, u_segments=segments, v_segments=rings, radius=radius)
    for v in bm.verts:
        v.co.x *= scale[0]
        v.co.y *= scale[1]
        v.co.z *= scale[2]
        v.co += Vector(center)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


def rounded_box(size, center=(0, 0, 0), bevel=0.0):
    bm = new_bm()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co.x *= size[0]
        v.co.y *= size[1]
        v.co.z *= size[2]
        v.co += Vector(center)
    if bevel > 0:
        bmesh.ops.bevel(
            bm,
            geom=list(bm.edges),
            offset=bevel,
            segments=3,
            affect="EDGES",
            clamp_overlap=True,
        )
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


def cylinder(radius, depth, center=(0, 0, 0), segments=10, r2=None):
    bm = new_bm()
    bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        cap_tris=False,
        segments=segments,
        radius1=radius,
        radius2=radius if r2 is None else r2,
        depth=depth,
    )
    for v in bm.verts:
        v.co += Vector(center)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


def assign_material_by_z(bm, boundaries):
    """boundaries: list of (min_z, material_index) ordered high -> low."""
    for f in bm.faces:
        z = f.calc_center_median().z
        for limit, idx in boundaries:
            if z >= limit:
                f.material_index = idx
                break
        else:
            f.material_index = boundaries[-1][1]


def create_obj(name, bm, mats, parent=None, location=(0, 0, 0)):
    mesh = bpy.data.meshes.new(name + "Mesh")
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    for mat in mats:
        obj.data.materials.append(mat)
    if parent:
        obj.parent = parent
    obj.location = location
    return obj


# --------------------------------------------------------------------------- player
root = bpy.data.objects.new("PlayerRoot", None)
bpy.context.collection.objects.link(root)
root.empty_display_type = "PLAIN_AXES"
root.empty_display_size = 0.25

# torso: lofted athletic shirt
torso_bm = loft_rings(
    [
        (0.00, 0.145, 0.100),
        (0.10, 0.170, 0.110),
        (0.30, 0.200, 0.120),
        (0.44, 0.208, 0.112),
        (0.495, 0.150, 0.092),
    ],
    segments=12,
)
torso = create_obj("Torso", torso_bm, [M["Kit"]], root, (0, 0, 0.945))
for p in torso.data.polygons:
    p.use_smooth = True

# collar
collar = create_obj(
    "Collar",
    cylinder(0.108, 0.035, (0, 0, 0.485), segments=14),
    [M["Trim"]],
    torso,
)
for p in collar.data.polygons:
    p.use_smooth = True

# chest stripes
for sx in (-1, 1):
    stripe = create_obj(
        "ChestStripe" + ("L" if sx < 0 else "R"),
        rounded_box((0.018, 0.012, 0.19), (sx * 0.062, -0.108, 0.255), 0.004),
        [M["Trim"]],
        torso,
    )

# hips / shorts
hips_bm = loft_rings(
    [
        (0.00, 0.150, 0.104),
        (0.07, 0.172, 0.114),
        (0.175, 0.155, 0.104),
    ],
    segments=12,
)
hips = create_obj("Hips", hips_bm, [M["Shorts"]], root, (0, 0, 0.795))
for p in hips.data.polygons:
    p.use_smooth = True
# waistband
waist = create_obj("WaistBand", cylinder(0.158, 0.028, (0, 0, 0.168), segments=14), [M["Trim"]], hips)
for p in waist.data.polygons:
    p.use_smooth = True

# head
head = create_obj(
    "Head",
    uv_sphere(0.142, (0, -0.004, 0.148), (1.0, 0.96, 1.06), 18, 12),
    [M["Skin"]],
    root,
    (0, 0, 1.455),
)
for p in head.data.polygons:
    p.use_smooth = True

# neck
neck = create_obj(
    "Neck",
    cylinder(0.056, 0.12, (0, 0, -0.035), segments=10),
    [M["Skin"]],
    head,
)
for p in neck.data.polygons:
    p.use_smooth = True

# ears
for sx in (-1, 1):
    ear = create_obj(
        "Ear" + ("L" if sx < 0 else "R"),
        uv_sphere(0.032, (sx * 0.139, 0.006, 0.142), (0.55, 1.0, 1.15), 10, 8),
        [M["Skin"]],
        head,
    )
    for p in ear.data.polygons:
        p.use_smooth = True

# eyes
for sx in (-1, 1):
    eye = create_obj(
        "Eye" + ("L" if sx < 0 else "R"),
        uv_sphere(0.018, (sx * 0.052, -0.128, 0.158), (1, 0.55, 1), 10, 8),
        [M["Eyes"]],
        head,
    )
    for p in eye.data.polygons:
        p.use_smooth = True

# brows
for sx in (-1, 1):
    brow = create_obj(
        "Brow" + ("L" if sx < 0 else "R"),
        rounded_box((0.055, 0.012, 0.012), (sx * 0.058, -0.125, 0.196), 0.004),
        [M["Hair"]],
        head,
    )
    brow.rotation_euler[1] = sx * 0.12

# hair cap: a sphere clipped above the forehead, plus a back patch
hair_bm = uv_sphere(0.150, (0, 0.006, 0.150), (1.015, 1.0, 1.045), 18, 12)
doomed = [v for v in hair_bm.verts if v.co.z < 0.088]
bmesh.ops.delete(hair_bm, geom=doomed, context="VERTS")
hair = create_obj("Hair", hair_bm, [M["Hair"]], head)
for p in hair.data.polygons:
    p.use_smooth = True
fringe = create_obj(
    "Fringe",
    rounded_box((0.20, 0.052, 0.045), (0, -0.112, 0.238), 0.018),
    [M["Hair"]],
    head,
)
# sideburns / back
for sx in (-1, 1):
    side = create_obj(
        "HairSide" + ("L" if sx < 0 else "R"),
        uv_sphere(0.055, (sx * 0.118, 0.045, 0.105), (0.7, 1.0, 1.2), 10, 8),
        [M["Hair"]],
        head,
    )
    for p in side.data.polygons:
        p.use_smooth = True

# arms
for sx, side_name in ((-1, "L"), (1, "R")):
    arm_bm = loft_rings(
        [
            (0.00, 0.078, 0.078),
            (-0.055, 0.082, 0.082),
            (-0.155, 0.066, 0.066),
            (-0.180, 0.055, 0.055),
            (-0.420, 0.044, 0.044),
            (-0.475, 0.040, 0.040),
        ],
        segments=10,
    )
    assign_material_by_z(arm_bm, [(-0.158, 0), (-10.0, 1)])
    arm = create_obj(
        "Arm" + side_name,
        arm_bm,
        [M["Kit"], M["Skin"]],
        root,
        (sx * 0.232, 0, 1.405),
    )
    for p in arm.data.polygons:
        p.use_smooth = True
    arm.rotation_euler[1] = -sx * 0.16

    # sleeve trim ring
    trim = create_obj(
        "SleeveTrim" + side_name,
        cylinder(0.069, 0.018, (0, 0, -0.163), segments=10),
        [M["Trim"]],
        arm,
    )
    for p in trim.data.polygons:
        p.use_smooth = True

    # hand
    hand = create_obj(
        "Hand" + side_name,
        uv_sphere(0.052, (0, -0.004, -0.50), (0.9, 1.15, 1.1), 10, 8),
        [M["Skin"]],
        arm,
    )
    for p in hand.data.polygons:
        p.use_smooth = True

    # goalkeeper glove (hidden in-engine for outfield players)
    glove = create_obj(
        "Glove" + side_name,
        rounded_box((0.095, 0.13, 0.065), (0, -0.015, -0.505), 0.022),
        [M["Gloves"]],
        arm,
    )

# legs
for sx, side_name in ((-1, "L"), (1, "R")):
    leg_bm = loft_rings(
        [
            (0.00, 0.083, 0.090),
            (-0.15, 0.077, 0.082),
            (-0.33, 0.062, 0.067),
            (-0.43, 0.056, 0.060),
            (-0.72, 0.048, 0.052),
            (-0.82, 0.052, 0.056),
        ],
        segments=10,
    )
    assign_material_by_z(
        leg_bm,
        [
            (-0.145, 0),
            (-0.405, 1),
            (-0.815, 2),
            (-10.0, 3),
        ],
    )
    # keep the mesh above the turf; boots supply the lowest geometry
    leg = create_obj(
        "Leg" + side_name,
        leg_bm,
        [M["Shorts"], M["Skin"], M["Socks"], M["Boots"]],
        root,
        (sx * 0.105, 0, 0.815),
    )
    for p in leg.data.polygons:
        p.use_smooth = True
    leg.rotation_euler[1] = sx * 0.025

    # sock band
    sock_band = create_obj(
        "SockBand" + side_name,
        cylinder(0.060, 0.026, (0, 0, -0.72), segments=10),
        [M["Trim"]],
        leg,
    )
    for p in sock_band.data.polygons:
        p.use_smooth = True

    # boot: sole bottom sits at world z ~= 0.004
    boot = create_obj(
        "Boot" + side_name,
        rounded_box((0.112, 0.235, 0.095), (0, -0.055, -0.755), 0.025),
        [M["Boots"]],
        leg,
    )
    sole = create_obj(
        "Sole" + side_name,
        rounded_box((0.118, 0.245, 0.022), (0, -0.055, -0.812), 0.008),
        [M["Trim"]],
        leg,
    )

root["forward_axis"] = "-Y"
root["height_m"] = 1.84
root["asset"] = "neon-league-player"

# --------------------------------------------------------------------------- football
R = 0.115
phi = (1 + math.sqrt(5)) / 2
ico_v = [
    (-1, phi, 0), (1, phi, 0), (-1, -phi, 0), (1, -phi, 0),
    (0, -1, phi), (0, 1, phi), (0, -1, -phi), (0, 1, -phi),
    (phi, 0, -1), (phi, 0, 1), (-phi, 0, -1), (-phi, 0, 1),
]
ico_v = [Vector(v).normalized() for v in ico_v]
ico_f = [
    (0, 11, 5), (0, 5, 1), (0, 1, 7), (0, 7, 10), (0, 10, 11),
    (1, 5, 9), (5, 11, 4), (11, 10, 2), (10, 7, 6), (7, 1, 8),
    (3, 9, 4), (3, 4, 2), (3, 2, 6), (3, 6, 8), (3, 8, 9),
    (4, 9, 5), (2, 4, 11), (6, 2, 10), (8, 6, 7), (9, 8, 1),
]

point_cache = {}
bm = bmesh.new()


def sphere_point(v):
    p = v.normalized() * R
    key = (round(p.x, 7), round(p.y, 7), round(p.z, 7))
    if key not in point_cache:
        point_cache[key] = bm.verts.new(p)
    return point_cache[key]


# hexagons: one per icosahedron face
for (ia, ib, ic) in ico_f:
    a, b, c = ico_v[ia], ico_v[ib], ico_v[ic]
    pts = [
        sphere_point(a.lerp(b, 1 / 3)),
        sphere_point(a.lerp(b, 2 / 3)),
        sphere_point(b.lerp(c, 1 / 3)),
        sphere_point(b.lerp(c, 2 / 3)),
        sphere_point(c.lerp(a, 1 / 3)),
        sphere_point(c.lerp(a, 2 / 3)),
    ]
    f = bm.faces.new(pts)
    f.material_index = 0

# pentagons: one per icosahedron vertex
vertex_edges = {i: set() for i in range(12)}
for (ia, ib, ic) in ico_f:
    for a, b in ((ia, ib), (ib, ic), (ic, ia)):
        vertex_edges[a].add((a, b))
        vertex_edges[b].add((b, a))

for vi, edges in vertex_edges.items():
    v = ico_v[vi]
    pts = []
    for (a, b) in edges:
        pts.append(sphere_point(ico_v[a].lerp(ico_v[b], 1 / 3)))
    # order in the tangent plane around the vertex
    normal = v.normalized()
    up = Vector((0, 0, 1))
    if abs(normal.dot(up)) > 0.95:
        up = Vector((0, 1, 0))
    tangent = up.cross(normal).normalized()
    bitangent = normal.cross(tangent).normalized()
    pts.sort(key=lambda p: math.atan2(p.co.dot(bitangent), p.co.dot(tangent)))
    f = bm.faces.new(pts)
    f.material_index = 1

bmesh.ops.remove_doubles(bm, verts=list(bm.verts), dist=1e-6)
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
ball_mesh = bpy.data.meshes.new("BallMesh")
bm.to_mesh(ball_mesh)
bm.free()
ball = bpy.data.objects.new("Ball", ball_mesh)
bpy.context.collection.objects.link(ball)
ball.data.materials.append(M["BallWhite"])
ball.data.materials.append(M["BallBlack"])
ball["asset"] = "neon-league-ball"
ball["diameter_m"] = R * 2

mod = ball.modifiers.new("PanelSeams", "BEVEL")
mod.width = 0.0022
mod.segments = 1
mod.limit_method = "ANGLE"
mod.angle_limit = math.radians(15)

# --------------------------------------------------------------------------- QC scene
qc_floor_mat = make_mat("QC_Floor", (0.12, 0.13, 0.15), 0.72)
bpy.ops.mesh.primitive_plane_add(size=10, location=(0, 0, 0))
floor = bpy.context.object
floor.name = "QC_Floor"
floor.data.materials.append(qc_floor_mat)

world = bpy.data.worlds.new("QCWorld")
world.use_nodes = True
bg = world.node_tree.nodes["Background"]
bg.inputs[0].default_value = (0.025, 0.032, 0.05, 1)
bg.inputs[1].default_value = 0.55
scene.world = world

def add_area(name, loc, energy, size, color):
    light_data = bpy.data.lights.new(name, "AREA")
    light_data.energy = energy
    light_data.shape = "DISK"
    light_data.size = size
    light_data.color = color
    light = bpy.data.objects.new(name, light_data)
    bpy.context.collection.objects.link(light)
    light.location = loc
    direction = Vector((0, 0, 1.0)) - light.location
    light.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    return light


add_area("QC_Key", (2.8, -3.2, 4.2), 550, 2.2, (1.0, 0.96, 0.88))
add_area("QC_Fill", (-3.6, -1.4, 2.2), 220, 2.4, (0.55, 0.8, 1.0))
add_area("QC_Rim", (0.5, 3.6, 3.4), 420, 1.8, (0.6, 1.0, 0.95))

cam_data = bpy.data.cameras.new("QC_Cam")
cam = bpy.data.objects.new("QC_Cam", cam_data)
bpy.context.collection.objects.link(cam)
scene.camera = cam


def aim_camera(location, target, lens=62):
    cam.location = Vector(location)
    direction = Vector(target) - cam.location
    cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    cam.data.lens = lens


scene.render.engine = "CYCLES"
scene.cycles.samples = 48
scene.cycles.use_denoising = True
scene.render.resolution_x = 700
scene.render.resolution_y = 700
scene.render.resolution_percentage = 100
scene.render.film_transparent = False
scene.render.image_settings.file_format = "PNG"
try:
    scene.view_settings.look = "AgX - Medium High Contrast"
except Exception as exc:
    print("LOOK fallback:", exc)

aim_camera((2.65, -3.5, 1.65), (0, 0, 0.95), 65)
scene.render.filepath = os.path.join(OUT_QC, "player_preview.png")
bpy.ops.render.render(write_still=True)

# ball render
ball.location = (0, 0, 0.18)
ball.rotation_euler = (0.35, 0.2, 0.35)
aim_camera((0.55, -0.75, 0.55), (0, 0, 0.17), 85)
scene.render.resolution_x = 560
scene.render.resolution_y = 560
scene.cycles.samples = 64
scene.render.filepath = os.path.join(OUT_QC, "ball_preview.png")
bpy.ops.render.render(write_still=True)
ball.location = (0, 0, 0)


# --------------------------------------------------------------------------- stats
def mesh_stats(obj):
    me = obj.data
    me.calc_loop_triangles()
    bm2 = bmesh.new()
    bm2.from_mesh(me)
    boundary = sum(1 for e in bm2.edges if len(e.link_faces) == 1)
    nonmanifold = sum(1 for e in bm2.edges if len(e.link_faces) > 2)
    bm2.free()
    return {
        "verts": len(me.vertices),
        "tris": len(me.loop_triangles),
        "boundary_edges": boundary,
        "nonmanifold_edges": nonmanifold,
    }


player_objs = [root] + list(root.children_recursive)
player_stats = {o.name: mesh_stats(o) for o in player_objs if o.type == "MESH"}
ball_stats = mesh_stats(ball)
tri_total = sum(s["tris"] for s in player_stats.values())

# --------------------------------------------------------------------------- export
def select_tree(obj):
    bpy.ops.object.select_all(action="DESELECT")
    for o in [obj] + list(obj.children_recursive):
        o.select_set(True)
    bpy.context.view_layer.objects.active = obj


def export_glb(obj, path):
    select_tree(obj)
    kwargs = dict(
        filepath=path,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_yup=True,
        export_animations=False,
        export_cameras=False,
        export_lights=False,
        export_materials="EXPORT",
    )
    try:
        bpy.ops.export_scene.gltf(**kwargs)
    except TypeError as exc:
        print("EXPORT fallback:", exc)
        bpy.ops.export_scene.gltf(
            filepath=path,
            export_format="GLB",
            use_selection=True,
            export_apply=True,
            export_yup=True,
        )
    print("EXPORTED", path)


export_glb(root, os.path.join(OUT_MODELS, "player.glb"))
export_glb(ball, os.path.join(OUT_MODELS, "ball.glb"))

bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT, "blender", "neon_league_assets.blend"))


def md5(path):
    h = hashlib.md5()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


manifest = {
    "units": "m",
    "forward_axis_blender": "-Y",
    "up_axis_blender": "+Z",
    "player": {
        "objects": player_stats,
        "tris_total": tri_total,
        "height_m": 1.84,
        "nodes": [o.name for o in player_objs],
    },
    "ball": {
        "stats": ball_stats,
        "radius_m": R,
        "faces": len(ball.data.polygons),
    },
    "files": {},
}
for name in ("player.glb", "ball.glb"):
    p = os.path.join(OUT_MODELS, name)
    manifest["files"][name] = {"bytes": os.path.getsize(p), "md5": md5(p)}

with open(os.path.join(OUT_QC, "assets.json"), "w", encoding="utf-8") as f:
    json.dump(manifest, f, indent=2)

print("MANIFEST", json.dumps(manifest, indent=2))
print("BUILD_DONE")
