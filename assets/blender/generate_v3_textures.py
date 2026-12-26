"""
Generates cohesive, high-craft Granblue Fantasy: Relink PBR texture maps
for AETHER-01 V3 (porcelain ceramic with panel seams, metallic sapphire
with gold scrollwork, brushed antique champagne gold, lacquered mahogany
woodgrain, Relink iridescent energy balloon, Astral rune bargeboard, and
racing slick rubber).
"""

import math
import os
import random
from PIL import Image, ImageDraw, ImageFilter

OUT_DIR = "/home/antigravity/aether-gp/assets/blender/textures"
os.makedirs(OUT_DIR, exist_ok=True)
random.seed(42)


def clamp(v, lo=0, hi=255):
    return max(lo, min(hi, int(v)))


def gen_porcelain():
    """Warm pearlescent ivory porcelain with subtle ceramic variation & crisp dark panel seams."""
    sz = 512
    alb = Image.new("RGB", (sz, sz), (228, 222, 211))
    rgh = Image.new("L", (sz, sz), 68)
    ad = ImageDraw.Draw(alb)
    rd = ImageDraw.Draw(rgh)

    # Subtle vertical pearl sheen gradient + fine ceramic micro-variation
    px_a = alb.load()
    px_r = rgh.load()
    for y in range(sz):
        v_grad = math.sin(y / sz * math.pi) * 6.0
        for x in range(sz):
            n = (math.sin(x * 0.08 + y * 0.05) + math.cos(x * 0.03 - y * 0.09)) * 2.2
            r = clamp(224 + v_grad + n)
            g = clamp(218 + v_grad + n * 0.9)
            b = clamp(206 + v_grad * 0.7 + n * 0.8)
            px_a[x, y] = (r, g, b)
            px_r[x, y] = clamp(62 + n * 3.5, 42, 92)

    # Crisp aerospace panel break lines (subtle recessed slate grooves + micro gold accent dots)
    for pos in (128, 256, 384):
        ad.line([(0, pos), (sz, pos)], fill=(176, 170, 162), width=2)
        ad.line([(0, pos + 2), (sz, pos + 2)], fill=(238, 233, 224), width=1)
        rd.line([(0, pos), (sz, pos)], fill=170, width=2)

    for pos in (170, 342):
        ad.line([(pos, 0), (pos, sz)], fill=(182, 176, 168), width=2)
        rd.line([(pos, 0), (pos, sz)], fill=165, width=2)

    # Delicate champagne-gold diamond compass micro-inlays at panel corners
    for cx in (170, 342):
        for cy in (128, 256, 384):
            ad.polygon([(cx, cy - 7), (cx + 5, cy), (cx, cy + 7), (cx - 5, cy)], fill=(196, 154, 72))
            rd.polygon([(cx, cy - 7), (cx + 5, cy), (cx, cy + 7), (cx - 5, cy)], fill=58)

    alb.save(os.path.join(OUT_DIR, "tex_porcelain_albedo.png"), optimize=True)
    rgh.save(os.path.join(OUT_DIR, "tex_porcelain_rough.png"), optimize=True)


def gen_cerulean():
    """Deep Granblue royal sapphire metallic enamel with engraved antique-gold scrollwork & stars."""
    sz = 512
    alb = Image.new("RGB", (sz, sz), (24, 68, 148))
    rgh = Image.new("L", (sz, sz), 56)
    px_a = alb.load()
    px_r = rgh.load()

    for y in range(sz):
        grad = math.sin(y / sz * math.pi) * 18.0
        for x in range(sz):
            flake = (random.random() - 0.5) * 7.0
            wave = math.sin(x * 0.049 + y * 0.025) * 6.0
            r = clamp(22 + grad * 0.45 + wave * 0.3 + flake * 0.5)
            g = clamp(68 + grad * 0.85 + wave * 0.6 + flake * 0.7)
            b = clamp(152 + grad * 1.15 + wave * 0.9 + flake)
            px_a[x, y] = (r, g, b)
            px_r[x, y] = clamp(54 + flake * 2.5, 36, 86)

    ad = ImageDraw.Draw(alb)
    rd = ImageDraw.Draw(rgh)

    # Subtle diagonal celestial compass lines + engraved filigree curves
    for k in range(4):
        y0 = 64 + k * 128
        pts = [(x, y0 + int(math.sin(x / sz * math.pi * 4) * 14)) for x in range(0, sz + 1, 8)]
        ad.line(pts, fill=(198, 154, 72), width=3)
        rd.line(pts, fill=48, width=3)
        pts2 = [(x, y0 + 8 + int(math.sin(x / sz * math.pi * 4) * 14)) for x in range(0, sz + 1, 8)]
        ad.line(pts2, fill=(16, 44, 102), width=2)

    # 4-point Granblue Astral gold stars
    for sx in (64, 192, 320, 448):
        for sy in (64, 192, 320, 448):
            star = [
                (sx, sy - 11), (sx + 3, sy - 3), (sx + 11, sy), (sx + 3, sy + 3),
                (sx, sy + 11), (sx - 3, sy + 3), (sx - 11, sy), (sx - 3, sy - 3),
            ]
            ad.polygon(star, fill=(214, 174, 88))
            rd.polygon(star, fill=42)

    alb.save(os.path.join(OUT_DIR, "tex_cerulean_albedo.png"), optimize=True)
    rgh.save(os.path.join(OUT_DIR, "tex_cerulean_rough.png"), optimize=True)


def gen_gold():
    """Rich antique champagne-gold / gilded GBF bronze-gold with fine directional brushed grain."""
    sz = 512
    alb = Image.new("RGB", (sz, sz))
    rgh = Image.new("L", (sz, sz))
    px_a = alb.load()
    px_r = rgh.load()

    row_streaks = [(random.random() - 0.5) * 18.0 for _ in range(sz)]
    for y in range(sz):
        st = row_streaks[y]
        edge_patina = 1.0 - 0.16 * abs(math.sin(y / sz * math.pi * 2.0))
        for x in range(sz):
            fine = math.sin(x * 0.03 + y * 0.75) * 4.5 + (random.random() - 0.5) * 5.0
            # Warm antique bronze-gold in sRGB (~212, 166, 78) so linear doesn't look lemon yellow!
            r = clamp((214 + st * 0.6 + fine * 0.5) * edge_patina)
            g = clamp((165 + st * 0.48 + fine * 0.4) * edge_patina)
            b = clamp((76 + st * 0.25 + fine * 0.3) * edge_patina)
            px_a[x, y] = (r, g, b)
            px_r[x, y] = clamp(66 - st * 0.8 + fine * 1.4, 40, 108)

    # Fine engraved filigree border grooves
    ad = ImageDraw.Draw(alb)
    rd = ImageDraw.Draw(rgh)
    for pos in (20, 492):
        ad.line([(0, pos), (sz, pos)], fill=(128, 92, 34), width=3)
        rd.line([(0, pos), (sz, pos)], fill=150, width=3)

    alb.save(os.path.join(OUT_DIR, "tex_gold_albedo.png"), optimize=True)
    rgh.save(os.path.join(OUT_DIR, "tex_gold_rough.png"), optimize=True)


def gen_mahogany():
    """Lacquered rich reddish-brown mahogany airship woodgrain (~5% cockpit collar accent)."""
    sz = 512
    alb = Image.new("RGB", (sz, sz))
    rgh = Image.new("L", (sz, sz))
    px_a = alb.load()
    px_r = rgh.load()

    for y in range(sz):
        for x in range(sz):
            warp = math.sin(x * 0.025 + math.sin(y * 0.04) * 2.0) * 6.0
            grain = math.sin((y * 0.28 + warp) * 1.6) * 0.5 + 0.5
            pore = math.sin(x * 0.12 + y * 0.85) * 0.5 + 0.5
            t = grain * 0.78 + pore * 0.22
            r = clamp(76 + t * 68)
            g = clamp(28 + t * 32)
            b = clamp(12 + t * 16)
            px_a[x, y] = (r, g, b)
            px_r[x, y] = clamp(58 + (1.0 - t) * 44, 42, 112)

    alb = alb.filter(ImageFilter.GaussianBlur(radius=0.6))
    alb.save(os.path.join(OUT_DIR, "tex_mahogany_albedo.png"), optimize=True)
    rgh.save(os.path.join(OUT_DIR, "tex_mahogany_rough.png"), optimize=True)


def gen_balloon_energy():
    """Relink Endless Ragnarok iridescent royal-indigo & glowing cyan-violet balloon energy core."""
    sz = 512
    alb = Image.new("RGB", (sz, sz))
    emi = Image.new("RGB", (sz, sz))
    px_a = alb.load()
    px_e = emi.load()

    for y in range(sz):
        v = y / sz
        band = math.sin(v * math.pi)  # brightest along center spine
        for x in range(sz):
            u = x / sz
            # Ribbed energy cells + flowing astral plasma currents
            rib = abs(math.sin(u * math.pi * 6.0))
            plasma = 0.5 + 0.5 * math.sin(u * 18.0 + math.sin(v * 10.0) * 1.8)
            glow = (0.35 + 0.65 * band) * (0.45 + 0.55 * rib)
            # Rich royal indigo base -> luminous periwinkle -> electric cyan veins
            r = clamp(42 + glow * 88 + plasma * 26)
            g = clamp(54 + glow * 104 + plasma * 46)
            b = clamp(168 + glow * 86)
            px_a[x, y] = (r, g, b)

            # Emissive glow focuses on ribs & center veins so it never looks like flat lavender!
            vein = max(0.0, math.sin(v * math.pi * 4.0 + math.sin(u * 12.0) * 0.9)) ** 4
            er = clamp(24 + glow * 70 + vein * 60)
            eg = clamp(46 + glow * 110 + vein * 155)
            eb = clamp(150 + glow * 95 + vein * 105)
            px_e[x, y] = (er, eg, eb)

    # Ornate gold filigree trim lines along upper/lower balloon edges
    ad = ImageDraw.Draw(alb)
    for y_line in (36, 476):
        ad.line([(0, y_line), (sz, y_line)], fill=(214, 172, 86), width=5)

    alb.save(os.path.join(OUT_DIR, "tex_balloon_albedo.png"), optimize=True)
    emi.save(os.path.join(OUT_DIR, "tex_balloon_emit.png"), optimize=True)


def gen_bargeboard_rune():
    """Dark navy-slate armored panel with crisp glowing cyan Astral rune carvings."""
    sz = 512
    alb = Image.new("RGB", (sz, sz), (24, 34, 58))
    emi = Image.new("RGB", (sz, sz), (0, 0, 0))
    ad = ImageDraw.Draw(alb)
    ed = ImageDraw.Draw(emi)

    # Subtle bevel border in antique gold
    ad.rectangle([10, 10, sz - 10, sz - 10], outline=(198, 156, 76), width=8)
    ad.rectangle([28, 28, sz - 28, sz - 28], outline=(38, 56, 92), width=3)

    # Crisp geometric Astral sky-runes (glowing cyan)
    cyan = (76, 224, 255)
    for cx in (110, 210, 310, 410):
        cy = 256
        # Diamond & vertical rune stem
        pts = [(cx, cy - 72), (cx + 32, cy), (cx, cy + 72), (cx - 32, cy)]
        ed.polygon(pts, outline=cyan, width=6)
        ad.polygon(pts, outline=cyan, width=6)
        ed.line([(cx, cy - 110), (cx, cy + 110)], fill=cyan, width=5)
        ad.line([(cx, cy - 110), (cx, cy + 110)], fill=cyan, width=5)
        ed.line([(cx - 38, cy - 42), (cx + 38, cy + 42)], fill=cyan, width=4)
        ad.line([(cx - 38, cy - 42), (cx + 38, cy + 42)], fill=cyan, width=4)

    # Connecting horizontal rune channel
    ed.line([(60, 256), (452, 256)], fill=(48, 188, 235), width=4)
    emi_glow = emi.filter(ImageFilter.GaussianBlur(radius=4))
    # Composite sharp rune over soft halo
    px_g = emi_glow.load()
    px_e = emi.load()
    for y in range(sz):
        for x in range(sz):
            gr, gg, gb = px_g[x, y]
            er, eg, eb = px_e[x, y]
            px_e[x, y] = (min(255, er + gr), min(255, eg + gg), min(255, eb + gb))

    alb.save(os.path.join(OUT_DIR, "tex_rune_albedo.png"), optimize=True)
    emi.save(os.path.join(OUT_DIR, "tex_rune_emit.png"), optimize=True)


def gen_tyre():
    """Deep charcoal-black racing slick rubber with subtle circumferential scrub grain."""
    sz = 512
    alb = Image.new("RGB", (sz, sz))
    rgh = Image.new("L", (sz, sz))
    px_a = alb.load()
    px_r = rgh.load()

    for y in range(sz):
        # Circumferential scrub bands
        band = math.sin(y * 0.35) * 4.0 + math.sin(y * 1.1) * 2.0
        for x in range(sz):
            grain = (random.random() - 0.5) * 7.0
            c = clamp(32 + band + grain, 18, 52)
            px_a[x, y] = (c, clamp(c + 2), clamp(c + 5))
            px_r[x, y] = clamp(188 + band * 2.5 + grain * 2.0, 145, 228)

    alb.save(os.path.join(OUT_DIR, "tex_tyre_albedo.png"), optimize=True)
    rgh.save(os.path.join(OUT_DIR, "tex_tyre_rough.png"), optimize=True)


if __name__ == "__main__":
    gen_porcelain()
    gen_cerulean()
    gen_gold()
    gen_mahogany()
    gen_balloon_energy()
    gen_bargeboard_rune()
    gen_tyre()
    print(f"[TEX] Generated all 13 PBR textures in {OUT_DIR}")
