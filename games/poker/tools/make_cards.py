"""Generate the 54 playing-card face textures + one card back with Pillow.

Output: assets/cards/*.png  (256 x 358, same 63:88 ratio as the Blender card mesh)
Naming: <rank><suit>.png  e.g. 3S.png, 10H.png, AS.png, 2C.png
        joker_small.png / joker_big.png / back.png
"""
import math
import os

from PIL import Image, ImageDraw, ImageFont

ROOT = r"D:\Dev\threejs\poker"
OUT = os.path.join(ROOT, "public", "game-assets", "cards")
W, H = 256, 358

SUITS = {
    "S": ("\u2660", (20, 22, 28)),  # spade
    "H": ("\u2665", (186, 28, 40)),  # heart
    "C": ("\u2663", (20, 22, 28)),  # club
    "D": ("\u2666", (186, 28, 40)),  # diamond
}
RANKS = {
    3: "3", 4: "4", 5: "5", 6: "6", 7: "7", 8: "8", 9: "9", 10: "10",
    11: "J", 12: "Q", 13: "K", 14: "A", 15: "2",
}

FONT_CANDIDATES = [
    r"C:\Windows\Fonts\msyhbd.ttc",
    r"C:\Windows\Fonts\msyh.ttc",
    r"C:\Windows\Fonts\arialbd.ttf",
]
# ♠♥♣♦ 需要 Symbol 字体，微软雅黑里没有这些字形（会画成豆腐块）
SUIT_FONT_CANDIDATES = [
    r"C:\Windows\Fonts\seguisym.ttf",
    r"C:\Windows\Fonts\SEGUISYM.TTF",
    r"C:\Windows\Fonts\DejaVuSans.ttf",
]


def load_font(size, candidates=None):
    for path in candidates or FONT_CANDIDATES:
        if os.path.exists(path):
            try:
                return ImageFont.truetype(path, size)
            except OSError:
                continue
    return ImageFont.load_default()


def suit_font(size):
    return load_font(size, SUIT_FONT_CANDIDATES)


def rounded_mask(w, h, radius):
    mask = Image.new("L", (w, h), 0)
    d = ImageDraw.Draw(mask)
    d.rounded_rectangle((0, 0, w - 1, h - 1), radius=radius, fill=255)
    return mask


CORNER_W = 112
CORNER_H = 196
CORNER_SIZE = 92


def draw_corner(img, text, suit_glyph, color, x, y):
    """角标：点数在上、花色在下，整体在 CORNER_W 宽的一列里居中。"""
    draw = ImageDraw.Draw(img)
    rank_font = load_font(CORNER_SIZE)
    glyph_font = suit_font(int(CORNER_SIZE * 0.92))
    tw = draw.textlength(text, font=rank_font)
    draw.text((x + (CORNER_W - tw) / 2, y), text, font=rank_font, fill=color)
    gw = draw.textlength(suit_glyph, font=glyph_font)
    draw.text((x + (CORNER_W - gw) / 2, y + CORNER_SIZE * 1.02), suit_glyph, font=glyph_font, fill=color)


def draw_watermark(img, suit, color):
    """牌心一个大号淡花色，避免两张角标之间太空。"""
    glyph = SUITS[suit][0]
    layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw = ImageDraw.Draw(layer)
    big = suit_font(196)
    gw = draw.textlength(glyph, font=big)
    draw.text(((W - gw) / 2, 76), glyph, font=big, fill=(*color[:3], 16))
    img.alpha_composite(layer)


def draw_frame(img):
    draw = ImageDraw.Draw(img)
    draw.rounded_rectangle((3, 3, W - 4, H - 4), radius=16, outline=(214, 214, 220), width=3)
    draw.rounded_rectangle((10, 10, W - 11, H - 11), radius=12, outline=(236, 236, 240), width=1)


def make_face(suit, rank):
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    face = Image.new("RGBA", (W, H), (252, 251, 248, 255))
    img.paste(face, (0, 0), rounded_mask(W, H, 18))
    draw_frame(img)

    glyph, color = SUITS[suit]
    draw_watermark(img, suit, color)
    draw_corner(img, RANKS[rank], glyph, color, 12, 6)

    # 右下角：同样放大的角标，旋转 180°
    corner = Image.new("RGBA", (CORNER_W, CORNER_H), (0, 0, 0, 0))
    draw_corner(corner, RANKS[rank], glyph, color, 0, 0)
    corner = corner.rotate(180)
    img.alpha_composite(corner, (W - 12 - CORNER_W, H - 6 - CORNER_H))

    return img


def make_joker(big):
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    base = Image.new("RGBA", (W, H), (252, 251, 248, 255))
    img.paste(base, (0, 0), rounded_mask(W, H, 18))
    draw_frame(img)
    color = (186, 28, 40) if big else (32, 36, 48)
    draw = ImageDraw.Draw(img)
    title = "\u5927\u738b" if big else "\u5c0f\u738b"  # 大王 / 小王
    font = load_font(88)
    tw = draw.textlength(title, font=font)
    draw.text(((W - tw) / 2, 96), title, font=font, fill=color)
    tag = "JOKER"
    tf = load_font(30)
    tw2 = draw.textlength(tag, font=tf)
    draw.text(((W - tw2) / 2, 208), tag, font=tf, fill=color)
    star = "\u2605"
    sf = load_font(46)
    sw = draw.textlength(star, font=sf)
    draw.text(((W - sw) / 2, 20), star, font=sf, fill=color)
    draw.text(((W - sw) / 2, 276), star, font=sf, fill=color)
    return img


def petal_polygon(cx, cy, angle, r0, r1, half_width, steps=14):
    """水滴形花瓣：从半径 r0 长到 r1，宽 half_width（外轮廓点集）。"""
    ca, sa = math.cos(angle), math.sin(angle)
    pts = []
    for side in (1, -1):
        rng = range(steps + 1) if side == 1 else range(steps, -1, -1)
        for i in rng:
            s = i / steps
            w = half_width * math.sin(math.pi * s) ** 0.75
            lx, ly = side * w, r0 + s * (r1 - r0)
            pts.append((cx + lx * ca - ly * sa, cy + lx * sa + ly * ca))
    return pts


def draw_rosette(draw, cx, cy, r0, r1, petals, color, width=2, fill=None):
    for i in range(petals):
        pts = petal_polygon(cx, cy, 2 * math.pi * i / petals, r0, r1, (r1 - r0) * 0.42)
        if fill:
            draw.polygon(pts, fill=fill)
        draw.line(pts + [pts[0]], fill=color, width=width, joint="curve")


def make_back():
    """牌背：深蓝底 + 满铺小花暗纹 + 金色缠枝花徽 + 双线金边。"""
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    base = Image.new("RGBA", (W, H), (16, 30, 66, 255))
    img.paste(base, (0, 0), rounded_mask(W, H, 18))
    draw = ImageDraw.Draw(img)

    gold = (206, 168, 86, 255)
    gold_dim = (150, 120, 58, 255)
    pattern = (30, 52, 104, 255)

    # 满铺小花暗纹（交错网格）
    step = 44
    for row in range(-1, H // step + 2):
        for col in range(-1, W // step + 2):
            cx = col * step + (step // 2 if row % 2 else 0)
            cy = row * step
            draw_rosette(draw, cx, cy, 3, 15, 4, pattern, width=1)
            draw.ellipse((cx - 2, cy - 2, cx + 2, cy + 2), fill=pattern)

    # 外框：双线 + 内描边
    draw.rounded_rectangle((7, 7, W - 8, H - 8), radius=15, outline=gold, width=3)
    draw.rounded_rectangle((15, 15, W - 16, H - 16), radius=10, outline=gold_dim, width=1)
    draw.rounded_rectangle((21, 21, W - 22, H - 22), radius=8, outline=pattern, width=1)

    # 中央徽章：两圈花瓣 + 圆心
    cx, cy = W / 2, H / 2
    draw.ellipse((cx - 78, cy - 78, cx + 78, cy + 78), outline=gold, width=2)
    draw.ellipse((cx - 72, cy - 72, cx + 72, cy + 72), outline=gold_dim, width=1)
    draw_rosette(draw, cx, cy, 16, 68, 12, gold, width=2)
    draw_rosette(draw, cx, cy, 8, 42, 8, gold, width=2)
    draw.ellipse((cx - 13, cy - 13, cx + 13, cy + 13), outline=gold, width=2)
    draw.ellipse((cx - 5, cy - 5, cx + 5, cy + 5), fill=gold)

    # 四角缠枝小花
    for ox, oy, ang in ((34, 34, 0.8), (W - 34, 34, 2.4), (34, H - 34, -0.8), (W - 34, H - 34, -2.4)):
        draw_rosette(draw, ox, oy, 2, 20, 5, gold, width=1)
        draw.ellipse((ox - 3, oy - 3, ox + 3, oy + 3), fill=gold_dim)

    return img


def main():
    os.makedirs(OUT, exist_ok=True)
    count = 0
    for suit in "SHCD":
        for rank in RANKS:
            path = os.path.join(OUT, f"{RANKS[rank]}{suit}.png")
            make_face(suit, rank).save(path)
            count += 1
    make_joker(True).save(os.path.join(OUT, "joker_big.png"))
    make_joker(False).save(os.path.join(OUT, "joker_small.png"))
    make_back().save(os.path.join(OUT, "back.png"))
    count += 3
    total = sum(os.path.getsize(os.path.join(OUT, f)) for f in os.listdir(OUT))
    print(f"[cards] wrote {count} textures, {total / 1024:.0f} KiB")


if __name__ == "__main__":
    main()

