"""为横版玩法搜索合适的相机机位：满足构图约束的 (eye, target)。"""

import itertools
import math

import numpy as np

W, H = 1280, 720
FOV = 52
tanV = math.tan(math.radians(FOV) / 2)
tanH = tanV * W / H


def make(pos, tgt):
    pos = np.asarray(pos, float)
    f = np.asarray(tgt, float) - pos
    f /= np.linalg.norm(f)
    r = np.cross(f, [0, 1, 0])
    r /= np.linalg.norm(r)
    u = np.cross(r, f)

    def project(p):
        rel = np.asarray(p, float) - pos
        depth = f @ rel
        if depth <= 1e-6:
            return (9, 9)
        return (
            0.5 + 0.5 * (r @ rel) / (depth * tanH),
            0.5 - 0.5 * (u @ rel) / (depth * tanV),
        )

    # 视线偏离 -Z 轴的角度：0° = 正对游戏平面，越大越「顺着」飞行方向看
    oblique = math.degrees(math.atan2(abs(f[0]), abs(f[2])))
    return project, oblique


def inside(v, lo, hi):
    return lo <= v <= hi


best = []
for ax, hgt, dist, tx, ty in itertools.product(
    [2, 3, 4, 5], [5, 6, 7, 8], [13, 15, 17, 19, 21], [1.5, 2.5, 3.5, 4.5], [5.0, 6.0, 6.5, 7.0]
):
    pos = (-ax, hgt, dist)
    tgt = (tx, ty, 0)
    project, oblique = make(pos, tgt)
    vFloor = project((0, 0.7, 0))[1]
    vTop = project((0, 13.0, 0))[1]
    uBird = project((0, 3.2, 0))[0]
    uPipe18 = project((18, 6, 0))[0]
    uPipe26 = project((26, 6, 0))[0]
    ok = (
        inside(vFloor, 0.76, 0.93)
        and inside(vTop, 0.04, 0.20)
        and inside(uBird, 0.26, 0.42)
        and inside(uPipe18, 0.75, 0.98)
        and uPipe26 > 1.0
        and inside(oblique, 12, 30)
    )
    if ok:
        # 目标：小鸟 u 接近 0.33，地平面留一点边距
        score = abs(uBird - 0.33) * 4 + abs(vFloor - 0.85) + abs(vTop - 0.12)
        best.append((score, pos, tgt, oblique, vFloor, vTop, uBird, uPipe18, uPipe26))

best.sort()
print(f"满足约束的机位 {len(best)} 个，最好的 8 个：")
for s, pos, tgt, ob, vf, vt, ub, up18, up26 in best[:8]:
    print(
        f"  score={s:.3f} eye={pos} target={tgt} 斜视{ob:.0f}° "
        f"v(y0.7)={vf:.2f} v(y13)={vt:.2f} u(bird)={ub:.2f} u(pipe18)={up18:.2f} u(pipe26)={up26:.2f}"
    )

if best:
    _, pos, tgt, *_ = best[0]
    project, ob = make(pos, tgt)
    print(f"\n采用 eye={pos} target={tgt} 斜视{ob:.1f}°")
    for label, p in [
        ("小鸟 y=3.2", (0, 3.2, 0)),
        ("地面 y=0", (0, 0, 0)),
        ("天花板 y=13.5", (0, 13.5, 0)),
        ("小鸟正上方间隙 y=8", (0, 8, 0)),
        ("水管 x=8", (8, 6, 0)),
        ("水管 x=18", (18, 6, 0)),
        ("水管 x=30", (30, 6, 0)),
        ("左侧出画 x=-6", (-6, 3, 0)),
        ("近景灌木 z=-6", (0, 1, -6)),
        ("远山 z=-60", (0, 6, -60)),
    ]:
        u, v = project(p)
        print(f"  {label:18s} u={u:5.2f} v={v:5.2f} {'可见' if 0<=u<=1 and 0<=v<=1 else '画外'}")
