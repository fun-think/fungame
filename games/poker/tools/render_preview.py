"""Render a preview of the exported table so the model can be eyeballed.

blender -b --factory-startup --python tools/render_preview.py
"""
import math
import os

import bpy
from mathutils import Vector

ROOT = r"D:\Dev\threejs\poker"
BLEND = os.path.join(ROOT, "tools", "preview", "table.blend")
OUT = os.path.join(ROOT, "tools", "preview", "table_preview.png")


def add_light(name, kind, loc, energy, size=1.0, color=(1, 1, 1)):
    data = bpy.data.lights.new(name, kind)
    data.energy = energy
    data.color = color
    if kind == "AREA":
        data.size = size
    obj = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(obj)
    obj.location = loc
    direction = Vector((0, 0, 0.75)) - Vector(loc)
    obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    return obj


def main():
    bpy.ops.wm.open_mainfile(filepath=BLEND)
    scene = bpy.context.scene

    cam_data = bpy.data.cameras.new("PreviewCam")
    cam_data.lens = 30
    cam = bpy.data.objects.new("PreviewCam", cam_data)
    scene.collection.objects.link(cam)
    cam.location = (1.05, -2.55, 1.9)
    look = Vector((0, 0, 0.62)) - cam.location
    cam.rotation_euler = look.to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam

    add_light("KeyLight", "AREA", (2.6, -2.4, 3.6), 420, size=3.0, color=(1.0, 0.95, 0.88))
    add_light("FillLight", "AREA", (-2.8, -1.6, 2.4), 120, size=3.0, color=(0.72, 0.82, 1.0))
    add_light("RimLight", "AREA", (0.0, 3.0, 2.4), 260, size=2.5, color=(1.0, 0.85, 0.65))

    world = bpy.data.worlds.new("PreviewWorld")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (0.015, 0.02, 0.035, 1)
    world.node_tree.nodes["Background"].inputs[1].default_value = 1.0
    scene.world = world

    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 24
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 960
    scene.render.resolution_y = 540
    scene.render.film_transparent = False
    scene.render.image_settings.file_format = "PNG"
    scene.render.filepath = OUT
    try:
        scene.view_settings.view_transform = "AgX"
    except TypeError:
        scene.view_settings.view_transform = "Standard"

    bpy.ops.render.render(write_still=True)
    print("[preview] written", OUT, os.path.getsize(OUT), "bytes")


if __name__ == "__main__":
    main()
