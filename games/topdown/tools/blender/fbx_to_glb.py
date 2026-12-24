"""Convert Quaternius FBX monsters to GLB with **every** action preserved.

The FBX files carry 2 armatures (body + eyes); the default ACTIONS export mode
only picks up the active action, so we push each action onto its own NLA track
and export with NLA_TRACKS.

Run headless:
  blender_run(kind=headless, script_file="tools/blender/fbx_to_glb.py")
"""
import bpy
import glob
import os
import re

SRC = r"D:/Dev/threejs/topdown/assets-src/quat-monsters/quaternius-animated-monsters/FBX"
OUT = r"D:/Dev/threejs/topdown/public/models/anim"
os.makedirs(OUT, exist_ok=True)


def clear():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def assign_and_push(arms):
    """Give every action an NLA track on the armature its name points at."""
    made = []
    for act in list(bpy.data.actions):
        target = None
        for arm in arms:
            if arm.name and arm.name in act.name:
                target = arm
                break
        if target is None:
            continue
        if len(target.pose.bones) < 8:  # eye rigs etc.
            continue
        ad = target.animation_data_create()
        clean = act.name.split("|")[-1].strip()
        track = ad.nla_tracks.new()
        track.name = clean
        start = int(act.frame_range[0])
        strip = track.strips.new(clean, start, act)
        strip.name = clean
        track.mute = False
        ad.action = None
        made.append((target.name, clean, start, int(act.frame_range[1])))
    return made


def main():
    for path in sorted(glob.glob(os.path.join(SRC, "*.fbx"))):
        name = os.path.splitext(os.path.basename(path))[0].lower()
        clear()
        bpy.ops.import_scene.fbx(filepath=path)
        objs = list(bpy.context.scene.objects)
        arms = [o for o in objs if o.type == "ARMATURE"]
        meshes = [o for o in objs if o.type == "MESH"]
        made = assign_and_push(arms)
        print(f"MODEL {name} arms={len(arms)} meshes={len(meshes)} tracks={len(made)}")
        for m in made:
            print("   ", m)

        bpy.context.view_layer.update()
        bpy.ops.object.select_all(action="SELECT")
        if objs:
            bpy.context.view_layer.objects.active = objs[0]
        out = os.path.join(OUT, f"{name}.glb")
        bpy.ops.export_scene.gltf(
            filepath=out,
            export_format="GLB",
            use_selection=False,
            export_apply=False,
            export_yup=True,
            export_animations=True,
            export_animation_mode="NLA_TRACKS",
            export_nla_strips=True,
            export_bake_animation=True,
            export_optimize_animation_size=False,
            export_materials="EXPORT",
        )
        print("EXPORT", out, os.path.getsize(out))


main()
