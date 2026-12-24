"""Inspect a GLB: list animation clips, node names, meshes, skins, images."""
import json
import struct
import sys


def load_glb_json(path: str) -> dict:
    with open(path, "rb") as fh:
        data = fh.read()
    magic, version, length = struct.unpack("<III", data[:12])
    assert magic == 0x46546C67, "not a glb"
    off = 12
    while off < length:
        clen, ctype = struct.unpack("<II", data[off:off + 8])
        off += 8
        chunk = data[off:off + clen]
        off += clen
        if ctype == 0x4E4F534A:
            return json.loads(chunk.decode("utf-8"))
    raise ValueError("no json chunk")


def main() -> None:
    path = sys.argv[1]
    js = load_glb_json(path)
    anims = js.get("animations", [])
    print(f"file: {path}")
    print(f"animations: {len(anims)}")
    for a in anims:
        print(f"  - {a.get('name')}  channels={len(a.get('channels', []))}")
    nodes = js.get("nodes", [])
    print(f"nodes: {len(nodes)}")
    names = [n.get("name", "?") for n in nodes]
    print("node names:", names[:60])
    print("meshes:", [(m.get("name"), len(m.get("primitives", []))) for m in js.get("meshes", [])])
    print("skins:", [(s.get("name"), len(s.get("joints", []))) for s in js.get("skins", [])])
    print("materials:", [m.get("name") for m in js.get("materials", [])])
    print("images:", len(js.get("images", [])), [i.get("mimeType") for i in js.get("images", [])])


if __name__ == "__main__":
    main()
