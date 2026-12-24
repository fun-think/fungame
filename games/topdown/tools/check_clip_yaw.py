"""Print the yaw of the pelvis/root at the first frame of each directional clip."""
import json
import math
import struct
import sys

GLB = sys.argv[1] if len(sys.argv) > 1 else r"D:/Dev/threejs/topdown/public/models/anim/hero.glb"
CLIPS = [
    "UnarmedRunForward",
    "UnarmedRunBackward",
    "UnarmedRunLeft",
    "UnarmedRunRight",
    "UnarmedRunForwardLeft",
    "UnarmedRunForwardRight",
    "UnarmedRunBackwardLeft",
    "UnarmedRunBackwardRight",
]

data = open(GLB, "rb").read()
off = 12
js = None
binc = None
while off < len(data):
    clen, ctype = struct.unpack("<II", data[off:off + 8])
    off += 8
    chunk = data[off:off + clen]
    off += clen
    if ctype == 0x4E4F534A:
        js = json.loads(chunk.decode("utf-8"))
    elif ctype == 0x004E4942:
        binc = chunk

nodes = js["nodes"]
name_to_idx = {n.get("name"): i for i, n in enumerate(nodes)}
roots = {name_to_idx.get("B_Pelvis"), name_to_idx.get("Root"), name_to_idx.get("Motion")}
counts = {"VEC3": 3, "VEC4": 4, "SCALAR": 1}


def read_acc(idx):
    acc = js["accessors"][idx]
    bv = js["bufferViews"][acc["bufferView"]]
    start = bv.get("byteOffset", 0) + acc.get("byteOffset", 0)
    n = counts[acc["type"]]
    fmt = "<" + ("f" * n) * acc["count"]
    return struct.unpack_from(fmt, binc, start)


for clip_name in CLIPS:
    anim = next((x for x in js["animations"] if x["name"] == clip_name), None)
    if not anim:
        print("missing", clip_name)
        continue
    rows = []
    for ch in anim["channels"]:
        tgt = ch["target"]
        if tgt["path"] != "rotation" or tgt["node"] not in roots:
            continue
        out = read_acc(anim["samplers"][ch["sampler"]]["output"])
        q = out[:4]
        yaw = math.degrees(2 * math.atan2(q[1], q[3]))
        rows.append((nodes[tgt["node"]].get("name"), [round(v, 3) for v in q], round(yaw, 1)))
    print(clip_name, rows)
