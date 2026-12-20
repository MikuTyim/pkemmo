#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""W3 场景层概念稿生成器（Pillow + numpy，无新增运行时依赖）。

坐标口径：390×676 逻辑舞台，@2x 输出；所有层共用一个舞台坐标系。
分层：天光 / 远景 / 草地 / 土 / 石径 / 围栏 / 5 件道具。
"""

from __future__ import annotations

import base64
import hashlib
import json
import math
import random
from pathlib import Path

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageEnhance, ImageFilter, ImageFont

# ---------------- 基本口径 ----------------

STAGE_W, STAGE_H = 390, 772
CORE_H = 676
SS = 4  # 每 CSS 像素 4 采样，输出 2x
OUT_SCALE = 2

ROOT = Path(__file__).resolve().parents[1]
CONCEPT = ROOT / "concept"
EXPORTS = ROOT / "exports"
for folder in (CONCEPT, EXPORTS):
    folder.mkdir(parents=True, exist_ok=True)

# A-06 执行色板（17 色）中的场景子集；不新开色相
PAPER = (237, 228, 211)
PAPER_LIGHT = (245, 239, 228)
PAPER_DARK = (220, 205, 180)
INK = (43, 42, 40)
INK_SOFT = (94, 88, 78)
MOSS = (111, 143, 106)
MOSS_DEEP = (94, 127, 74)
WOOD = (110, 82, 70)
WOOD_LIGHT = (166, 127, 107)
SAND = (194, 160, 99)
GOLD = (201, 162, 39)
STONE = (150, 157, 150)
BLUE = (104, 130, 144)
SLATE = (55, 69, 81)
SAKURA = (192, 62, 76)


def mix(a, b, t: float):
    t = max(0.0, min(1.0, t))
    return tuple(int(round(a[i] + (b[i] - a[i]) * t)) for i in range(3))


def C(color, a: int = 255):
    return (color[0], color[1], color[2], int(a))


def vgrad(w: int, h: int, stops, ss: int = SS) -> Image.Image:
    """竖直渐变；stops = [(t, (r,g,b,a)), ...]，t 以 0–1 计。"""
    W, H = int(w * ss), int(h * ss)
    ys = np.linspace(0.0, 1.0, H)
    arr = np.zeros((H, W, 4), dtype=np.uint8)
    for i in range(len(stops) - 1):
        t0, c0 = stops[i]
        t1, c1 = stops[i + 1]
        band = (ys >= t0) & (ys <= t1)
        if not band.any():
            continue
        f = (ys[band] - t0) / max(1e-9, (t1 - t0))
        for ch in range(4):
            arr[band, :, ch] = np.clip(
                c0[ch] + (c1[ch] - c0[ch]) * f[:, None], 0, 255
            ).astype(np.uint8)
    return Image.fromarray(arr, "RGBA")


def radial(
    w: int,
    h: int,
    cx: float,
    cy: float,
    r: float,
    color,
    max_alpha: int,
    power: float = 2.0,
    ss: int = SS,
) -> Image.Image:
    """径向柔光；cx/cy/r 为 CSS 坐标。"""
    W, H = int(w * ss), int(h * ss)
    yy, xx = np.mgrid[0:H, 0:W]
    d = np.sqrt((xx - cx * ss) ** 2 + (yy - cy * ss) ** 2) / max(1e-6, r * ss)
    a = np.clip(1.0 - d, 0.0, 1.0) ** power * max_alpha
    arr = np.zeros((H, W, 4), dtype=np.uint8)
    arr[..., 0] = color[0]
    arr[..., 1] = color[1]
    arr[..., 2] = color[2]
    arr[..., 3] = a.astype(np.uint8)
    return Image.fromarray(arr, "RGBA")


class Layer:
    """以舞台 CSS 坐标绘制，内部按 SS 放大。"""

    def __init__(self, name: str, x: float, y: float, w: float, h: float):
        self.name = name
        self.x, self.y, self.w, self.h = x, y, w, h
        self.im = Image.new("RGBA", (int(w * SS), int(h * SS)), (0, 0, 0, 0))
        self.d = ImageDraw.Draw(self.im)

    def X(self, v: float) -> float:
        return (v - self.x) * SS

    def Y(self, v: float) -> float:
        return (v - self.y) * SS

    def pt(self, p):
        return (self.X(p[0]), self.Y(p[1]))

    def sub(self) -> "Layer":
        layer = Layer.__new__(Layer)
        layer.name = self.name
        layer.x, layer.y, layer.w, layer.h = self.x, self.y, self.w, self.h
        layer.im = Image.new("RGBA", self.im.size, (0, 0, 0, 0))
        layer.d = ImageDraw.Draw(layer.im)
        return layer

    def merge(self, sub: "Layer", blur: float = 0.0):
        img = sub.im
        if blur > 0:
            img = img.filter(ImageFilter.GaussianBlur(blur * SS))
        self.im.alpha_composite(img)

    def poly(self, pts, fill=None, outline=None, width: float = 1.0):
        pp = [self.pt(p) for p in pts]
        if fill is not None:
            self.d.polygon(pp, fill=fill)
        if outline is not None:
            self.d.line(
                pp + [pp[0]],
                fill=outline,
                width=max(1, int(round(width * SS))),
                joint="curve",
            )

    def line(self, pts, fill, width: float = 1.0):
        self.d.line(
            [self.pt(p) for p in pts],
            fill=fill,
            width=max(1, int(round(width * SS))),
            joint="curve",
        )

    def ellipse(self, cx, cy, rx, ry, fill=None, outline=None, width: float = 1.0):
        box = [
            self.X(cx - rx),
            self.Y(cy - ry),
            self.X(cx + rx),
            self.Y(cy + ry),
        ]
        self.d.ellipse(
            box,
            fill=fill,
            outline=outline,
            width=max(1, int(round(width * SS))),
        )

    def rrect(self, x0, y0, x1, y1, r, fill=None, outline=None, width: float = 1.0):
        self.d.rounded_rectangle(
            [self.X(x0), self.Y(y0), self.X(x1), self.Y(y1)],
            radius=max(1, int(round(r * SS))),
            fill=fill,
            outline=outline,
            width=max(1, int(round(width * SS))),
        )

    def rect(self, x0, y0, x1, y1, fill=None, outline=None, width: float = 1.0):
        self.d.rectangle(
            [self.X(x0), self.Y(y0), self.X(x1), self.Y(y1)],
            fill=fill,
            outline=outline,
            width=max(1, int(round(width * SS))),
        )

    def radial(self, cx, cy, r, color, max_alpha, power=2.0):
        return radial(self.w, self.h, cx - self.x, cy - self.y, r, color, max_alpha, power)

    def mask_sub(self) -> "Layer":
        layer = Layer.__new__(Layer)
        layer.name = self.name
        layer.x, layer.y, layer.w, layer.h = self.x, self.y, self.w, self.h
        layer.im = Image.new("L", self.im.size, 0)
        layer.d = ImageDraw.Draw(layer.im)
        return layer

    def soft_add(self, mask: "Layer", color, alpha: int = 255, blur: float = 0.0):
        """用灰度遮罩铺纯色，避免 RGBA 模糊时把透明区 RGB=0 混成灰边。"""
        m = mask.im
        if blur > 0:
            m = m.filter(ImageFilter.GaussianBlur(blur * SS))
        if alpha < 255:
            m = m.point(lambda v: int(v * alpha / 255))
        solid = Image.new("RGBA", self.im.size, C(color, 255))
        solid.putalpha(m)
        self.im.alpha_composite(solid)


def blob(cx, cy, rx, ry, rng: random.Random, n: int = 11, jitter: float = 0.10, rot: float = 0.0):
    """不规则圆角石块轮廓。"""
    pts = []
    for i in range(n):
        a = 2 * math.pi * i / n + rot
        k = 1.0 + rng.uniform(-jitter, jitter)
        pts.append((cx + math.cos(a) * rx * k, cy + math.sin(a) * ry * k))
    return pts


def paper_grain(im: Image.Image, sigma: float = 7.0, seed: int = 7) -> Image.Image:
    w, h = im.size
    rng = np.random.default_rng(seed)
    noise = np.clip(rng.normal(128, sigma, (h, w)), 0, 255).astype(np.uint8)
    grain = Image.fromarray(noise, "L").convert("RGB")
    rgb = ImageChops.overlay(im.convert("RGB"), grain)
    rgb.putalpha(im.getchannel("A"))
    return rgb


def downsample(layer: Layer) -> Image.Image:
    return layer.im.resize((int(layer.w * OUT_SCALE), int(layer.h * OUT_SCALE)), Image.LANCZOS)


def apply_contrast(im: Image.Image, factor: float = 1.08) -> Image.Image:
    """D-A-013：纸感 +8% 对比；只动明度对比，不换色相。"""
    rgb = ImageEnhance.Contrast(im.convert("RGB")).enhance(factor)
    rgb.putalpha(im.getchannel("A"))
    return rgb


def save_webp(im: Image.Image, path: Path, quality: int = 80):
    im.save(path, "WEBP", quality=quality, method=6, alpha_quality=100)


# ---------------- 天光 ----------------

def render_sky() -> Layer:
    L = Layer("bg-yard-sky", 0, 0, 390, 340)
    L.im.alpha_composite(
        vgrad(
            390,
            340,
            [
                (0.00, C((247, 241, 230))),
                (0.34, C((243, 236, 223))),
                (0.66, C((235, 229, 212))),
                (1.00, C((224, 221, 204))),
            ],
        )
    )
    # 左上暖光：与 A-06「光从左上来」一致
    L.im.alpha_composite(L.radial(74, 62, 150, (255, 246, 222), 78, power=2.2))
    # 日轮：纸感哑光，不烘光晕
    sub = L.sub()
    sub.ellipse(74, 62, 27, 27, fill=C((250, 238, 212), 225))
    sub.ellipse(74, 62, 18, 18, fill=C((255, 249, 233), 235))
    L.merge(sub)
    # 纸片云：平底、低对比
    clouds = L.mask_sub()
    for cx, cy, s in [
        (250, 58, 1.00),
        (322, 104, 0.72),
        (128, 132, 0.62),
        (206, 30, 0.54),
    ]:
        for dx, dy, rx, ry in [
            (-26, 4, 30, 12),
            (0, 0, 34, 16),
            (28, 5, 26, 11),
            (8, 10, 44, 8),
        ]:
            clouds.ellipse(cx + dx * s, cy + dy * s, rx * s, ry * s, fill=255)
    L.soft_add(clouds, PAPER_LIGHT, alpha=150, blur=5.0)
    # 水汽横带：把远景压进纸里
    L.im.alpha_composite(
        vgrad(390, 340, [(0.0, C(PAPER, 0)), (0.62, C(PAPER, 0)), (1.0, C(PAPER, 120))])
    )
    # 三只极轻的纸燕
    birds = L.sub()
    for x, y, s in [(292, 84, 1.0), (306, 92, 0.8), (280, 96, 0.7)]:
        birds.line([(x, y), (x + 4 * s, y - 3 * s), (x + 8 * s, y)], C(INK, 55), 0.9)
        birds.line([(x, y), (x + 4 * s, y + 1.5 * s), (x + 8 * s, y)], C(INK, 35), 0.7)
    L.merge(birds, blur=0.4)
    return L


# ---------------- 远景 ----------------

def render_far() -> Layer:
    L = Layer("bg-yard-far", 0, 90, 390, 250)
    rng = random.Random(21)
    # 远山：两层，降对比 30% 后再与纸混合
    hill_far = []
    for x in range(0, 391, 6):
        y = 238 + 10 * math.sin(x / 54 + 0.6) + 5 * math.sin(x / 23 + 2.0)
        hill_far.append((x, y))
    L.poly(hill_far + [(390, 380), (0, 380)], fill=C(mix(MOSS, PAPER, 0.78), 255))
    hill_mid = []
    for x in range(0, 391, 5):
        y = 266 + 7 * math.sin(x / 38 + 2.1) + 4 * math.sin(x / 17 + 0.4)
        hill_mid.append((x, y))
    L.poly(hill_mid + [(390, 380), (0, 380)], fill=C(mix(MOSS, PAPER, 0.64), 255))
    # 远处树冠：只压两侧，给角色留净空
    trees = L.mask_sub()
    for cx, cy, r in [
        (26, 258, 26), (58, 266, 20), (92, 272, 14),
        (338, 256, 24), (306, 266, 19), (276, 272, 12),
    ]:
        for i in range(7):
            a0 = 2 * math.pi * i / 7
            trees.ellipse(
                cx + math.cos(a0) * r * 0.45,
                cy + math.sin(a0) * r * 0.30,
                r * 0.52,
                r * 0.46,
                fill=255,
            )
    L.soft_add(trees, mix(MOSS_DEEP, PAPER, 0.52), alpha=180, blur=3.2)
    # 竹影：左侧密、右侧疏
    bamboo = L.sub()
    for cx, lean, top, a in [
        (14, -2, 128, 120), (26, 1, 108, 135), (39, -1, 140, 110),
        (54, 2, 118, 125), (70, -3, 148, 100),
        (376, 3, 118, 120), (364, -1, 136, 110), (350, 2, 152, 95),
    ]:
        pts = [(cx + lean * t / 10, top + t * 18) for t in range(8)]
        bamboo.line(pts, C(mix(MOSS_DEEP, PAPER, 0.42), a), 1.6)
        for k in range(3):
            ly = top + 20 + k * 26
            side = -1 if k % 2 == 0 else 1
            bamboo.line(
                [(cx + side * 1.5, ly), (cx + side * 10, ly - 5), (cx + side * 15, ly - 2)],
                C(mix(MOSS_DEEP, PAPER, 0.45), a - 30),
                1.2,
            )
    L.merge(bamboo)
    # 邻家屋檐：只露一角，交代院外
    roof = L.sub()
    roof.poly(
        [(292, 196), (390, 180), (390, 196), (300, 212)],
        fill=C(mix(WOOD, PAPER, 0.58), 220),
    )
    roof.poly(
        [(292, 196), (300, 212), (390, 196), (390, 204), (302, 222)],
        fill=C(mix(WOOD, PAPER, 0.42), 220),
    )
    for i in range(9):
        x = 300 + i * 10
        roof.line([(x, 212 - i * 1.3), (x - 4, 223 - i * 1.3)], C(mix(WOOD, PAPER, 0.65), 120), 1.0)
    L.merge(roof)
    # 远景整体压进纸里 18%
    veil = L.sub()
    veil.rect(0, 90, 390, 340, fill=C(PAPER, 46))
    veil.im.putalpha(
        ImageChops.multiply(veil.im.getchannel("A"), L.im.getchannel("A"))
    )
    L.merge(veil)
    return L


# ---------------- 围栏 ----------------

def render_fence() -> Layer:
    L = Layer("bg-yard-fence", 0, 200, 390, 145)
    rng = random.Random(33)
    wood = mix(WOOD, PAPER, 0.20)
    wood_hi = mix(WOOD_LIGHT, PAPER, 0.10)
    wood_dark = mix(WOOD, INK, 0.28)
    # 背侧横杆
    for y in (286, 312):
        L.rect(4, y, 386, y + 5.5, fill=C(mix(wood, PAPER, 0.16), 245))
        L.line([(4, y + 0.6), (386, y + 0.6)], C(wood_hi, 90), 1.0)
        L.line([(4, y + 5.2), (386, y + 5.2)], C(wood_dark, 70), 0.9)
    # 立柱
    posts = [10, 88, 150, 240, 312, 382]
    for i, x in enumerate(posts):
        top = 238 if x in (150, 240) else 244 + rng.uniform(-2, 2)
        bottom = 334
        w = 10 if x not in (150, 240) else 11
        L.rrect(x - w / 2, top, x + w / 2, bottom, 3.2, fill=C(mix(wood, PAPER, 0.10), 255))
        L.line([(x - w / 2 + 1.2, top + 3), (x - w / 2 + 1.2, bottom - 3)], C(wood_hi, 110), 1.1)
        L.line([(x + w / 2 - 1.2, top + 3), (x + w / 2 - 1.2, bottom - 3)], C(wood_dark, 90), 1.0)
        for _ in range(2):
            gx = x + rng.uniform(-2.2, 2.2)
            L.line([(gx, top + 12), (gx + rng.uniform(-1.5, 1.5), bottom - 8)], C(wood_dark, 45), 0.7)
        L.ellipse(x, top + 1.5, w / 2, 2.2, fill=C(mix(wood, PAPER, 0.26), 255))
        # 柱脚苔
        L.ellipse(x, bottom - 1.5, w * 0.8, 3.0, fill=C(mix(MOSS_DEEP, PAPER, 0.35), 90))
    # 前侧横杆：分左右两段，中间门洞
    for x0, x1 in [(12, 148), (242, 381)]:
        for y, h in [(276, 5.0), (306, 6.0)]:
            L.rect(x0, y, x1, y + h, fill=C(mix(wood, PAPER, 0.04), 255))
            L.line([(x0, y + 0.7), (x1, y + 0.7)], C(wood_hi, 120), 1.1)
            L.line([(x0, y + h - 0.5), (x1, y + h - 0.5)], C(wood_dark, 80), 0.9)
    # 左段斜撑
    L.line([(18, 312), (92, 278)], C(mix(wood, PAPER, 0.02), 240), 4.4)
    L.line([(18, 311), (92, 277)], C(wood_hi, 70), 1.2)
    # 门洞竹拱 + 纸符
    arch = []
    for i in range(19):
        t = i / 18
        x = 150 + t * 90
        y = 238 - math.sin(t * math.pi) * 12
        arch.append((x, y))
    L.line(arch, C(mix(SAND, PAPER, 0.22), 255), 4.6)
    L.line([(x, y - 1.2) for x, y in arch], C(mix(SAND, PAPER, 0.55), 130), 1.1)
    # 门符
    L.line([(195, 226), (195, 234)], C(GOLD, 190), 1.2)
    L.poly([(187, 234), (203, 234), (201, 254), (189, 254)], fill=C(PAPER_LIGHT, 245),
           outline=C(mix(SAKURA, PAPER, 0.25), 190), width=0.9)
    L.line([(191, 241), (199, 241)], C(SAKURA, 150), 1.0)
    L.line([(193, 247), (197, 247)], C(SAKURA, 120), 0.9)
    # 藤蔓与叶
    vine = L.sub()
    stem = []
    for i in range(36):
        t = i / 35
        x = 24 + t * 118
        y = 276 - 10 * math.sin(t * math.pi * 2.2) - 2
        stem.append((x, y))
    vine.line(stem, C(mix(MOSS_DEEP, PAPER, 0.22), 210), 1.3)
    for i in range(11):
        t = i / 10
        x = 24 + t * 118
        y = 276 - 10 * math.sin(t * math.pi * 2.2) - 2
        side = -1 if i % 2 == 0 else 1
        for k in range(3):
            vine.ellipse(
                x + side * (5 + k * 2),
                y - 4 - k * 3.5,
                3.4 - k * 0.4,
                2.1 - k * 0.2,
                fill=C(mix(MOSS, PAPER, 0.18 + k * 0.08), 200),
            )
    for x, y in [(52, 264), (96, 270), (128, 262)]:
        for k in range(5):
            a = 2 * math.pi * k / 5
            vine.ellipse(x + math.cos(a) * 2.6, y + math.sin(a) * 2.6, 2.2, 2.2,
                         fill=C(PAPER_LIGHT, 225))
        vine.ellipse(x, y, 1.4, 1.4, fill=C(GOLD, 210))
    L.merge(vine)
    # 钉子
    for x in posts:
        L.ellipse(x, 279, 1.4, 1.4, fill=C(INK_SOFT, 120))
        L.ellipse(x, 309, 1.4, 1.4, fill=C(INK_SOFT, 120))
    # 空气透视：围栏压进纸里 10%
    veil = L.sub()
    veil.rect(0, 200, 390, 345, fill=C(PAPER, 26))
    veil.im.putalpha(ImageChops.multiply(veil.im.getchannel("A"), L.im.getchannel("A")))
    L.merge(veil)
    return L


# ---------------- 草地 ----------------

def ground_top(x: float) -> float:
    return 330 - 14 * math.exp(-((x - 195) / 85) ** 2) + 1.6 * math.sin(x / 26.0)


def render_grass() -> Layer:
    L = Layer("bg-yard-ground-grass", 0, 305, 390, 467)
    rng = random.Random(51)
    top_pts = [(x, ground_top(x)) for x in np.arange(0, 390.1, 1.0)]
    ground_poly = top_pts + [(390, 772), (0, 772)]
    L.poly(ground_poly, fill=C(mix(MOSS, PAPER, 0.56), 255))
    # 大色块：左上受光、右下压深
    light = L.radial(142, 510, 178, (255, 243, 205), 34, power=1.6)
    light.putalpha(ImageChops.multiply(light.getchannel("A"), L.im.getchannel("A")))
    L.im.alpha_composite(light)
    shade = L.radial(320, 610, 160, mix(MOSS_DEEP, PAPER, 0.30), 42, power=1.8)
    shade.putalpha(ImageChops.multiply(shade.getchannel("A"), L.im.getchannel("A")))
    L.im.alpha_composite(shade)
    # 苔斑
    for _ in range(18):
        x = rng.uniform(-6, 396)
        y = rng.uniform(ground_top(x) + 8, 772)
        rx = rng.uniform(8, 30)
        ry = rx * rng.uniform(0.35, 0.62)
        moss = L.mask_sub()
        moss.poly(blob(x, y, rx, ry, rng, 10, 0.22), fill=255)
        L.soft_add(moss, mix(MOSS_DEEP, PAPER, rng.uniform(0.26, 0.48)),
                   alpha=rng.randint(28, 62), blur=5.0)
    # 草纹：角色净空区降低密度
    tex = L.sub()
    for _ in range(2000):
        x = rng.uniform(0, 390)
        y = rng.uniform(ground_top(x) + 2, 772)
        if 118 < x < 272 and 372 < y < 624 and rng.random() < 0.72:
            continue
        ln = rng.uniform(2.4, 6.5)
        ang = rng.uniform(1.35, 1.80) if rng.random() < 0.5 else rng.uniform(1.30, 1.75)
        dx = math.cos(ang) * ln
        dy = math.sin(ang) * ln
        col = mix(MOSS_DEEP, PAPER, rng.uniform(0.10, 0.55))
        tex.line([(x, y), (x + dx, y + dy)], C(col, rng.randint(26, 74)), rng.uniform(0.6, 1.25))
    tex.im.putalpha(ImageChops.multiply(tex.im.getchannel("A"), L.im.getchannel("A")))
    L.merge(tex)
    # 顶部草缘：亮边 + 外翻草叶
    L.line([(x, y + 0.8) for x, y in top_pts], C(mix(PAPER_LIGHT, MOSS, 0.28), 150), 1.6)
    fringe = L.sub()
    for x in np.arange(-2, 392, 2.1):
        h = rng.uniform(3.5, 11.5)
        lean = rng.uniform(-4.0, 4.0)
        base = ground_top(x) + 1.0
        col = mix(MOSS, PAPER, rng.uniform(0.18, 0.62))
        fringe.line(
            [(x, base), (x + lean * 0.45, base - h * 0.62), (x + lean, base - h)],
            C(col, rng.randint(150, 235)),
            rng.uniform(0.75, 1.35),
        )
    L.merge(fringe)
    # 围栏根部 AO（属于场景落影，不含角色/家具影子）
    ao = L.mask_sub()
    ao.poly(
        [(x, y + 1) for x, y in top_pts] + [(390, 352), (0, 352)],
        fill=255,
    )
    L.soft_add(ao, mix(MOSS_DEEP, INK, 0.18), alpha=58, blur=8.0)
    # 边缘小花与落叶
    deco = L.sub()
    for x, y in [(18, 352), (62, 344), (330, 356), (366, 366), (42, 640), (352, 638)]:
        for k in range(5):
            a = 2 * math.pi * k / 5
            deco.ellipse(x + math.cos(a) * 2.4, y + math.sin(a) * 2.4, 2.0, 2.0, fill=C(PAPER_LIGHT, 205))
        deco.ellipse(x, y, 1.3, 1.3, fill=C(GOLD, 200))
    for _ in range(9):
        x = rng.uniform(10, 380)
        y = rng.uniform(400, 660)
        if 130 < x < 260:
            continue
        ang = rng.uniform(0, math.pi)
        deco.ellipse(x, y, rng.uniform(2.4, 4.2), rng.uniform(1.1, 1.8),
                     fill=C(mix(SAND, PAPER, 0.18), rng.randint(110, 170)))
        deco.line([(x - 4, y), (x + 4, y - 1)], C(mix(WOOD, PAPER, 0.3), 90), 0.6)
    L.merge(deco)
    # 底部压深，避免与事件条抢
    L.im.alpha_composite(
        vgrad(390, 467, [(0.0, C(PAPER_DARK, 0)), (0.82, C(PAPER_DARK, 0)), (1.0, C(PAPER_DARK, 46))])
    )
    return L


# ---------------- 石径 ----------------

def path_center(y: float) -> float:
    return 195 + 8 * math.sin((y - 320) / 70)


def path_half(y: float) -> float:
    return 26 + max(0.0, (y - 320)) * 0.092


def render_path() -> Layer:
    L = Layer("bg-yard-ground-path", 106, 318, 178, 454)
    rng = random.Random(61)
    ys = np.arange(292, 773, 2.0)
    left = [(path_center(y) - path_half(y), y) for y in ys]
    right = [(path_center(y) + path_half(y), y) for y in reversed(ys)]
    path_poly = left + right
    mask = Image.new("L", L.im.size, 0)
    ImageDraw.Draw(mask).polygon([L.pt(p) for p in path_poly], fill=255)
    # 底层：湿土色，不是亮白
    base = L.mask_sub()
    base.poly(path_poly, fill=255)
    base.im = ImageChops.multiply(base.im, mask)
    L.soft_add(base, mix(STONE, PAPER, 0.46), alpha=238, blur=1.4)
    # 石板：大切面、错缝、留苔 joint；不做鱼鳞状小椭圆
    stones = L.sub()
    joint = C(mix(INK, MOSS_DEEP, 0.35), 92)
    y = 338.0
    row = 0
    while y < 766:
        h = rng.uniform(31, 41)
        half = path_half(y + h / 2)
        cx = path_center(y + h / 2)
        if half > 44 and row % 2 == 1:
            specs = [
                (-half * 0.44, half * rng.uniform(0.31, 0.37)),
                (half * 0.44, half * rng.uniform(0.31, 0.37)),
            ]
        else:
            specs = [(rng.uniform(-half * 0.08, half * 0.08), half * rng.uniform(0.64, 0.78))]
        for dx, rx in specs:
            scx = cx + dx
            cy = y + h / 2
            pts = blob(scx, cy, rx, h / 2 * rng.uniform(0.80, 0.92), rng, rng.randint(9, 11), 0.18, rot=rng.uniform(0, 2 * math.pi))
            tone = rng.choice([0.30, 0.38, 0.46, 0.54])
            stones.poly(pts, fill=C(mix(STONE, PAPER, tone), 244), outline=joint, width=1.0)
            top_arc = [pt for pt in pts if pt[1] < cy - h * 0.12]
            if len(top_arc) >= 2:
                stones.line(top_arc, C(PAPER_LIGHT, 105), 1.3)
            bot_arc = [pt for pt in pts if pt[1] > cy + h * 0.16]
            if len(bot_arc) >= 2:
                stones.line(bot_arc, C(mix(INK, STONE, 0.42), 48), 1.0)
            if rng.random() < 0.42:
                x0 = scx + rng.uniform(-rx * 0.25, rx * 0.15)
                y0 = cy - rng.uniform(2, 7)
                stones.line(
                    [(x0, y0), (x0 + rng.uniform(-4, 4), y0 + rng.uniform(4, 8)),
                     (x0 + rng.uniform(-2, 5), y0 + rng.uniform(9, 13))],
                    C(mix(INK, STONE, 0.50), 48), 0.7,
                )
            if rng.random() < 0.5:
                stones.ellipse(scx - rx * 0.34, cy - rng.uniform(4, 8), rx * 0.13, 1.1,
                               fill=C(mix(MOSS_DEEP, PAPER, 0.30), 70))
        y += h + rng.uniform(5.5, 8.0)
        row += 1
    stones.im.putalpha(ImageChops.multiply(stones.im.getchannel("A"), mask))
    L.merge(stones)
    # 缝隙暗部与边缘草
    edge = L.sub()
    for yy in np.arange(340, 766, 34):
        for side in (-1, 1):
            x = path_center(yy) + side * path_half(yy)
            for k in range(3):
                edge.line(
                    [(x, yy + k * 3), (x + side * rng.uniform(3, 8), yy - rng.uniform(3, 7))],
                    C(mix(MOSS, PAPER, 0.22), rng.randint(90, 150)),
                    rng.uniform(0.7, 1.1),
                )
    edge.im.putalpha(ImageChops.multiply(edge.im.getchannel("A"), L.im.getchannel("A")))
    L.merge(edge)
    # 路径整体压对比，避免抢家具
    veil = L.sub()
    veil.rect(106, 318, 284, 772, fill=C(PAPER, 24))
    veil.im.putalpha(ImageChops.multiply(veil.im.getchannel("A"), L.im.getchannel("A")))
    L.merge(veil)
    return L


# ---------------- 土斑 ----------------

def render_dirt() -> Layer:
    L = Layer("bg-yard-ground-dirt", 0, 500, 184, 176)
    rng = random.Random(71)
    pm = L.mask_sub()
    pm.poly(blob(82, 574, 60, 42, rng, 14, 0.14), fill=255)
    pm.poly(blob(126, 590, 34, 26, rng, 12, 0.18), fill=255)
    L.soft_add(pm, mix(SAND, PAPER, 0.40), alpha=180, blur=2.2)
    # 内圈压深 + 中心提亮
    inner = L.mask_sub()
    inner.poly(blob(84, 576, 48, 31, rng, 13, 0.12), fill=255)
    L.soft_add(inner, mix(SAND, PAPER, 0.18), alpha=55, blur=6.0)
    # 耙痕
    rake = L.sub()
    for i in range(4):
        y0 = 548 + i * 9
        pts = [(20 + i * 4, y0), (88, y0 - 4), (154 - i * 3, y0 + 2)]
        rake.line(pts, C(mix(WOOD, PAPER, 0.42), 35), 1.2)
    L.merge(rake)
    # 土块、小石与草芽
    deco = L.sub()
    for _ in range(30):
        x = rng.uniform(24, 160)
        y = rng.uniform(528, 618)
        deco.poly(blob(x, y, rng.uniform(1.0, 3.2), rng.uniform(0.8, 2.2), rng, 7, 0.25),
                  fill=C(mix(SAND, PAPER, rng.uniform(0.05, 0.35)), rng.randint(45, 110)))
    for _ in range(16):
        a = rng.uniform(0, 2 * math.pi)
        rr = rng.uniform(0.1, 0.85)
        x = 88 + math.cos(a) * 68 * rr
        y = 572 + math.sin(a) * 46 * rr
        deco.poly(blob(x, y, rng.uniform(2.2, 4.6), rng.uniform(1.5, 3.0), rng, 8, 0.2),
                  fill=C(mix(STONE, PAPER, rng.uniform(0.25, 0.5)), 210))
    for x, y in [(30, 604), (142, 590), (54, 540), (120, 620)]:
        for k in range(3):
            deco.line([(x + k * 2, y), (x + k * 2 - 2, y - rng.uniform(8, 14))],
                      C(mix(MOSS, PAPER, 0.20), 160), 0.9)
    deco.im.putalpha(ImageChops.multiply(deco.im.getchannel("A"), L.im.getchannel("A")))
    L.merge(deco)
    return L


# ---------------- 道具 ----------------

def render_sign() -> Layer:
    ax, ay = 264, 338
    L = Layer("prop-yard-sign", ax - 34, ay - 108, 68, 108)
    wood = mix(WOOD, PAPER, 0.14)
    # 立柱
    L.rrect(ax - 3.2, ay - 56, ax + 3.2, ay, 1.6, fill=C(wood, 255))
    # 板面（略倾斜）
    ang = math.radians(-5)
    bw, bh = 48, 27
    cx, cy = ax + 2, ay - 74

    def rp(dx, dy):
        return (cx + dx * math.cos(ang) - dy * math.sin(ang),
                cy + dx * math.sin(ang) + dy * math.cos(ang))

    L.poly([rp(-bw / 2, -bh / 2), rp(bw / 2, -bh / 2), rp(bw / 2, bh / 2), rp(-bw / 2, bh / 2)],
           fill=C(mix(WOOD_LIGHT, PAPER, 0.18), 255))
    det = L.sub()
    det.line([(ax - 2.2, ay - 52), (ax - 2.2, ay - 2)], C(mix(WOOD_LIGHT, PAPER, 0.1), 120), 0.9)
    det.line([rp(-bw / 2 + 2, -bh / 2 + 2), rp(bw / 2 - 2, -bh / 2 + 1)], C(PAPER_LIGHT, 95), 0.9)
    # 叶形刻痕
    det.poly([rp(-3, 3), rp(0, -6), rp(5, -1), rp(2, 6)], fill=C(mix(MOSS, PAPER, 0.10), 220))
    det.line([rp(0, 8), rp(0, -7)], C(mix(MOSS_DEEP, INK, 0.2), 120), 0.7)
    # 纸签 + 金绳
    det.line([(ax + 2, ay - 61), (ax + 2, ay - 55)], C(GOLD, 190), 1.0)
    det.poly([(ax - 4, ay - 55), (ax + 8, ay - 55), (ax + 7, ay - 36), (ax - 3, ay - 36)],
             fill=C(PAPER_LIGHT, 245), outline=C(mix(WOOD_LIGHT, PAPER, 0.25), 160), width=0.8)
    det.line([(ax, ay - 49), (ax + 4, ay - 45)], C(SAKURA, 130), 0.8)
    # 柱脚苔
    det.ellipse(ax, ay - 1.5, 7, 3.2, fill=C(mix(MOSS_DEEP, PAPER, 0.35), 95))
    L.merge(det)
    return L

def render_broom() -> Layer:
    ax, ay = 62, 382
    L = Layer("prop-yard-broom", ax - 38, ay - 122, 76, 126)
    # 竹柄：从草束斜靠到围栏，轮廓必须一眼读出
    hx0, hy0 = ax + 2, ay - 4
    hx1, hy1 = ax + 24, ay - 114
    L.line([(hx0, hy0), (hx1, hy1)], C(mix(SAND, PAPER, 0.18), 255), 4.4)
    det = L.sub()
    det.line([(hx0 - 1.2, hy0), (hx1 - 1.2, hy1)], C(mix(PAPER_LIGHT, SAND, 0.35), 110), 0.9)
    for t in np.arange(0.10, 0.96, 0.16):
        x = hx0 + (hx1 - hx0) * t
        y = hy0 + (hy1 - hy0) * t
        det.line([(x - 2.4, y + 1.6), (x + 2.4, y - 1.6)], C(mix(WOOD, INK, 0.12), 120), 0.8)
    L.merge(det)
    # 草束：以扎点为轴向下散开
    fan = L.sub()
    for i in range(21):
        t = i / 20
        x1 = ax - 20 + 46 * t + (i % 3 - 1) * 0.8
        y1 = ay + 1 - 3 * abs(t - 0.5)
        fan.line([(ax + 7, ay - 23), ((ax + 7 + x1) / 2, ay - 12), (x1, y1)],
                 C(mix(SAND, PAPER, 0.08 + 0.42 * ((i * 7) % 5) / 4), 225), 0.9)
    L.merge(fan)
    # 扎绳压在草束上
    tie = L.sub()
    tie.line([(ax + 1, ay - 27), (ax + 13, ay - 24)], C(GOLD, 230), 2.2)
    tie.line([(ax + 1, ay - 24), (ax + 13, ay - 21)], C(SAKURA, 190), 1.4)
    L.merge(tie)
    return L

def render_jar() -> Layer:
    ax, ay = 74, 646
    L = Layer("prop-yard-jar", ax - 32, ay - 80, 64, 82)
    clay = mix(SAND, PAPER, 0.20)
    # 罐身
    L.poly(
        [(ax - 17, ay - 7), (ax - 20, ay - 22), (ax - 17, ay - 42), (ax - 10, ay - 50),
         (ax + 10, ay - 50), (ax + 17, ay - 42), (ax + 20, ay - 22), (ax + 17, ay - 7)],
        fill=C(clay, 255),
    )
    L.ellipse(ax, ay - 7, 18, 4.5, fill=C(mix(clay, INK, 0.10), 255))
    # 颈口
    L.rrect(ax - 10, ay - 58, ax + 10, ay - 49, 2.2, fill=C(mix(clay, WOOD, 0.16), 255))
    L.ellipse(ax, ay - 58, 10, 2.8, fill=C(mix(clay, INK, 0.28), 255))
    # 半透明细节必须走子层，否则会把罐身 alpha 打穿
    det = L.sub()
    det.ellipse(ax, ay - 57.2, 7.2, 1.5, fill=C(mix(INK, PAPER, 0.30), 200))
    # 受光与暗部
    det.ellipse(ax - 7, ay - 30, 6, 13, fill=C(mix(PAPER_LIGHT, clay, 0.5), 65))
    det.ellipse(ax + 10, ay - 25, 4.4, 13, fill=C(mix(INK, clay, 0.55), 45))
    # 釉带
    det.line([(ax - 18, ay - 34), (ax - 10, ay - 31), (ax, ay - 35), (ax + 10, ay - 31), (ax + 18, ay - 34)],
             C(mix(BLUE, PAPER, 0.35), 115), 1.3)
    det.line([(ax - 17, ay - 30), (ax - 9, ay - 27), (ax + 2, ay - 31), (ax + 11, ay - 27), (ax + 17, ay - 30)],
             C(mix(BLUE, PAPER, 0.55), 65), 0.8)
    # 金绳
    det.line([(ax - 11, ay - 50), (ax + 11, ay - 50)], C(GOLD, 200), 1.5)
    # 缺口与苔
    det.line([(ax + 4, ay - 46), (ax + 6, ay - 41), (ax + 4, ay - 37)], C(mix(WOOD, INK, 0.25), 105), 0.7)
    det.ellipse(ax - 2, ay - 3, 13, 2.8, fill=C(mix(MOSS_DEEP, PAPER, 0.38), 80))
    L.merge(det)
    return L

def render_stones() -> Layer:
    ax, ay = 306, 486
    L = Layer("prop-yard-stones", ax - 60, ay - 68, 120, 70)
    rng = random.Random(81)

    def boulder(cx, cy, rx, ry, tone):
        pts = blob(cx, cy, rx, ry, rng, 11, 0.10, rot=rng.uniform(0, 2 * math.pi))
        sm = L.mask_sub()
        sm.poly(pts, fill=255)
        L.poly(pts, fill=C(mix(STONE, PAPER, tone), 255))
        # 上左受光面，裁在石头内
        cap = L.mask_sub()
        cap.poly(blob(cx - rx * 0.20, cy - ry * 0.32, rx * 0.72, ry * 0.46,
                      rng, 9, 0.12, rot=rng.uniform(0, 2 * math.pi)), fill=255)
        cap.im = ImageChops.multiply(cap.im, sm.im)
        L.soft_add(cap, mix(PAPER_LIGHT, STONE, 0.52), alpha=95, blur=0.7)
        # 底部暗面，给体积（不是投影）
        sh = L.mask_sub()
        sh.poly(blob(cx + rx * 0.10, cy + ry * 0.46, rx * 0.84, ry * 0.38,
                     rng, 9, 0.12, rot=rng.uniform(0, 2 * math.pi)), fill=255)
        sh.im = ImageChops.multiply(sh.im, sm.im)
        L.soft_add(sh, mix(INK, STONE, 0.55), alpha=50, blur=1.0)
        # 苔帽：只盖顶部 1/4
        mo = L.mask_sub()
        mo.poly(blob(cx - rx * 0.18, cy - ry * 0.56, rx * 0.38, ry * 0.24,
                     rng, 8, 0.20, rot=rng.uniform(0, 2 * math.pi)), fill=255)
        mo.im = ImageChops.multiply(mo.im, sm.im)
        L.soft_add(mo, mix(MOSS, PAPER, 0.18), alpha=115, blur=0.5)
        # 轮廓：深一档石色，不用黑；子层避免打穿石头 alpha
        ol = L.sub()
        ol.line(pts + [pts[0]], C(mix(INK, STONE, 0.55), 88), 1.0)
        L.merge(ol)

    boulder(ax - 4, ay - 25, 33, 18, 0.36)
    boulder(ax + 30, ay - 13, 19, 12, 0.48)
    boulder(ax - 44, ay - 10, 14, 9, 0.40)
    # 两颗小石
    for x, y, r in [(ax + 4, ay - 3, 3.6), (ax - 28, ay - 2, 2.8)]:
        L.poly(blob(x, y, r, r * 0.7, rng, 8, 0.18), fill=C(mix(STONE, PAPER, 0.32), 230))
    # 底部草：只从石缝里冒出短草
    for x, y in [(ax - 46, ay - 1), (ax - 10, ay - 1), (ax + 30, ay - 2)]:
        for k in range(3):
            L.line([(x + k * 2, y), (x + k * 2 - 2, y - rng.uniform(5, 9))],
                   C(mix(MOSS, PAPER, 0.24), 145), 0.85)
    return L
def render_grass_tuft() -> Layer:
    ax, ay = 334, 666
    L = Layer("prop-yard-grass-tuft", ax - 44, ay - 68, 88, 68)
    rng = random.Random(91)
    neutral = mix(MOSS, PAPER, 0.42)
    for i in range(11):
        spread = (i - 5) * 3.6
        h = rng.uniform(26, 58)
        lean = spread * 0.55 + rng.uniform(-3, 3)
        pts = [(ax + spread * 0.2, ay), (ax + spread * 0.55 + lean * 0.4, ay - h * 0.55),
               (ax + spread + lean, ay - h)]
        L.line(pts, C(mix(neutral, PAPER, rng.uniform(0.0, 0.22)), 235), rng.uniform(1.0, 1.7))
    # 两只纸籽穗
    for dx in (-12, 14):
        L.line([(ax + dx, ay - 8), (ax + dx + 2, ay - 44)], C(mix(neutral, WOOD, 0.18), 200), 0.8)
        L.ellipse(ax + dx + 2, ay - 47, 2.3, 4.2, fill=C(mix(GOLD, PAPER, 0.35), 190))
    return L


# ---------------- 合成与预览 ----------------

LAYER_SPECS = [
    # name, function, z, anchor mode, tintable, role
    ("bg-yard-sky", render_sky, 0, "top-left", False, "天光：纸感暖空、左上柔光、云与纸燕"),
    ("bg-yard-far", render_far, 10, "top-left", False, "远景：远山/竹影/邻家屋檐，降对比 30%"),
    ("bg-yard-ground-grass", render_grass, 20, "top-left", False, "地面：草地基底、苔斑、草缘、围栏 AO/落影"),
    ("bg-yard-ground-dirt", render_dirt, 22, "top-left", False, "地面：土斑、耙痕、碎石，可与种植位呼应"),
    ("bg-yard-ground-path", render_path, 24, "top-left", False, "地面：石径，自门洞通到前景"),
    ("bg-yard-fence", render_fence, 26, "top-left", False, "围栏：木栏 + 竹拱门洞 + 藤蔓"),
    ("prop-yard-sign", render_sign, 40, "bottom-center", False, "道具：门口木牌，交代入口"),
    ("prop-yard-stones", render_stones, 42, "bottom-center", False, "道具：苔石堆，可作路径/角落锚点"),
    ("prop-yard-broom", render_broom, 44, "bottom-center", False, "道具：竹扫帚，靠栏生活感"),
    ("prop-yard-jar", render_jar, 68, "bottom-center", False, "道具：陶罐，前景左侧压角"),
    ("prop-yard-grass-tuft", render_grass_tuft, 70, "bottom-center", True, "道具：前景草丛，可复用于左右压角"),
]


SAVE_CONFIG = {
    "bg-yard-sky": {"fmt": "webp", "q": 72, "aq": 80, "blur": 0.0},
    "bg-yard-far": {"fmt": "webp", "q": 66, "aq": 70, "blur": 0.8},
    "bg-yard-ground-grass": {"fmt": "webp", "q": 66, "aq": 70, "blur": 0.8},
    "bg-yard-ground-dirt": {"fmt": "webp", "q": 66, "aq": 70, "blur": 0.7},
    "bg-yard-ground-path": {"fmt": "webp", "q": 66, "aq": 70, "blur": 0.6},
    "bg-yard-fence": {"fmt": "webp", "q": 70, "aq": 70, "blur": 0.45},
    "prop-yard-sign": {"fmt": "webp", "q": 74, "aq": 85, "blur": 0.0},
    "prop-yard-stones": {"fmt": "webp", "q": 74, "aq": 85, "blur": 0.0},
    "prop-yard-broom": {"fmt": "webp", "q": 74, "aq": 85, "blur": 0.0},
    "prop-yard-jar": {"fmt": "webp", "q": 74, "aq": 85, "blur": 0.0},
    "prop-yard-grass-tuft": {"fmt": "webp", "q": 74, "aq": 85, "blur": 0.0},
}


def save_asset(img: Image.Image, stem: Path, cfg):
    if cfg["fmt"] == "webp":
        out = img
        if cfg.get("blur", 0) > 0:
            out = out.filter(ImageFilter.GaussianBlur(cfg["blur"]))
        path = stem.with_suffix(".webp")
        out.save(path, "WEBP", quality=cfg["q"], method=6, alpha_quality=cfg["aq"])
        return path
    qimg = img.quantize(colors=cfg.get("colors", 64), method=Image.FASTOCTREE)
    path = stem.with_suffix(".png")
    qimg.save(path, "PNG", optimize=True)
    return path


def build_layers():
    made = []
    for name, fn, z, anchor_mode, tintable, role in LAYER_SPECS:
        layer = fn()
        img2x = downsample(layer)
        img2x = apply_contrast(img2x, 1.08)
        cfg = SAVE_CONFIG[name]
        save_asset(img2x, EXPORTS / f"{name}@2x", cfg)
        # 供人工检查的无损母版
        img2x.save(EXPORTS / f"{name}@2x-master.png")
        made.append((name, layer, img2x, z, anchor_mode, tintable, role))
    return made


def stage_from_layers(made) -> Image.Image:
    stage = Image.new("RGBA", (STAGE_W * OUT_SCALE, STAGE_H * OUT_SCALE), C(PAPER, 255))
    stage = paper_grain(stage, sigma=5.0, seed=5)
    for name, layer, img2x, z, anchor_mode, tintable, role in sorted(made, key=lambda r: r[3]):
        canvas = layer
        stage.alpha_composite(
            img2x,
            (int(round(canvas.x * OUT_SCALE)), int(round(canvas.y * OUT_SCALE))),
        )
    return stage


# 字体
FONT_R = "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc"
FONT_B = "/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc"


def font(size: int, bold: bool = False):
    return ImageFont.truetype(FONT_B if bold else FONT_R, size)


def dashed_ellipse(draw, box, fill, width=2, dash=10, gap=8):
    # 简化：用弧段逼近
    x0, y0, x1, y1 = box
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    rx, ry = (x1 - x0) / 2, (y1 - y0) / 2
    total = 2 * math.pi * math.sqrt((rx ** 2 + ry ** 2) / 2)
    n = max(12, int(total / (dash + gap)))
    for i in range(n):
        a0 = 2 * math.pi * i / n
        a1 = a0 + 2 * math.pi / n * (dash / (dash + gap))
        draw.arc(box, math.degrees(a0), math.degrees(a1), fill=fill, width=width)


def draw_checker(im: Image.Image, cell=16):
    d = ImageDraw.Draw(im)
    w, h = im.size
    for y in range(0, h, cell):
        for x in range(0, w, cell):
            if (x // cell + y // cell) % 2 == 0:
                d.rectangle([x, y, x + cell, y + cell], fill=(246, 244, 240, 255))
            else:
                d.rectangle([x, y, x + cell, y + cell], fill=(231, 227, 220, 255))


def annotated_preview(made) -> Image.Image:
    W, H = STAGE_W * 2, 844 * 2
    im = Image.new("RGBA", (W, H), C(PAPER, 255))
    im = paper_grain(im, sigma=5.0, seed=11)
    stage = stage_from_layers(made)
    im.alpha_composite(stage, (0, 0))
    d = ImageDraw.Draw(im, "RGBA")
    # HUD 安全区
    d.rectangle([0, 0, W, 450], fill=(237, 228, 211, 232))
    d.line([(0, 450), (W, 450)], fill=C(INK, 70), width=2)
    d.text((24, 18), "第 4 天 · 12/19 周六", font=font(30), fill=C(INK, 220))
    d.rounded_rectangle([470, 14, 610, 62], radius=24, fill=(233, 219, 185, 255), outline=C(GOLD, 180), width=2)
    d.text((492, 24), "绒币 110", font=font(26), fill=C(INK, 230))
    d.rounded_rectangle([636, 12, 756, 64], radius=10, outline=C(INK, 70), width=2)
    d.text((664, 24), "设置", font=font(24), fill=C(INK, 190))
    d.ellipse([28, 84, 132, 188], outline=C(INK, 90), width=3)
    d.text((44, 116), "Lv 1", font=font(26, True), fill=C(INK, 210))
    d.text((150, 92), "苔团", font=font(38, True), fill=C(INK, 235))
    d.rounded_rectangle([150, 146, 742, 168], radius=10, outline=C(INK, 90), width=2)
    d.rounded_rectangle([150, 146, 214, 168], radius=10, fill=C(MOSS, 210))
    d.text((320, 178), "它刚醒，正在院子里伸懒腰。", font=font(22), fill=C(INK_SOFT, 210))
    for i, (label, val) in enumerate([("饱食", "30/100"), ("心情", "60%"), ("整洁", "70%")]):
        x = 24 + i * 246
        d.rounded_rectangle([x, 216, x + 226, 288], radius=26, outline=C(INK, 80), width=2)
        d.text((x + 20, 236), label, font=font(24), fill=C(INK_SOFT, 210))
        d.text((x + 92, 232), val, font=font(26, True), fill=C(INK, 230))
    # 6×6 网格
    left, top, cell, gap = 12, 313.2, 57, 4
    step = cell + gap
    for i in range(7):
        x = (left + i * step) * 2
        d.line([(x, top * 2), (x, (top + 6 * step - gap) * 2)], fill=C(INK, 26), width=2)
        y = (top + i * step) * 2
        d.line([(left * 2, y), ((left + 6 * step - gap) * 2, y)], fill=C(INK, 26), width=2)
    for i in range(6):
        d.text(((left + i * step + cell / 2) * 2 - 5, top * 2 + 6), str(i), font=font(16), fill=C(INK, 75))
        d.text((left * 2 - 16, (top + i * step + cell / 2) * 2 - 10), str(i), font=font(16), fill=C(INK, 75))
    # 网格说明 pill：避开围栏基线与角色净空
    d.rounded_rectangle([18 * 2, 338 * 2, 352 * 2, 364 * 2], radius=10,
                        fill=(237, 228, 211, 225), outline=C(INK, 35), width=1)
    d.text((24 * 2, 343 * 2), "6×6 网格：left 12 / top 313 / cell 57 / gap 4",
           font=font(18), fill=C(INK, 150))
    # 围栏基线、门洞
    d.line([(0, 330 * 2), (W, 330 * 2)], fill=C(BLUE, 80), width=2)
    d.rounded_rectangle([18 * 2, 288 * 2, 344 * 2, 312 * 2], radius=10,
                        fill=(237, 228, 211, 225), outline=C(BLUE, 45), width=1)
    d.text((24 * 2, 293 * 2), "围栏基线 y=330 · 门洞 150–240 · 拱顶 226",
           font=font(18), fill=C(BLUE, 165))
    # 角色净空
    dashed_ellipse(d, [(195 - 78) * 2, (500 - 120) * 2, (195 + 78) * 2, (500 + 120) * 2],
                   C(GOLD, 170), width=3, dash=18, gap=14)
    d.rounded_rectangle([248 * 2, 374 * 2, 356 * 2, 396 * 2], radius=9,
                        fill=(237, 228, 211, 225), outline=C(GOLD, 60), width=1)
    d.text((254 * 2, 378 * 2), "角色净空 1.5 头宽", font=font(18), fill=C(GOLD, 200))
    # 角色占位
    d.ellipse([(195 - 44) * 2, (430 - 20) * 2, (195 + 44) * 2, (430 + 68) * 2],
              fill=(43, 42, 40, 22), outline=C(INK, 60), width=2)
    d.rounded_rectangle([(195 - 32) * 2, (500) * 2, (195 + 32) * 2, (600) * 2], radius=44,
                        fill=(43, 42, 40, 20), outline=C(INK, 55), width=2)
    d.text((120 * 2, 628 * 2), "角色位 166px（脚底 y≈599）", font=font(18), fill=C(INK, 135))
    # 底栏
    d.rectangle([0, 772 * 2, W, H], fill=(237, 228, 211, 244))
    d.line([(0, 772 * 2), (W, 772 * 2)], fill=C(INK, 70), width=2)
    tabs = ["小院", "日常", "图鉴", "装扮", "手帐"]
    for i, t in enumerate(tabs):
        x = 39 + i * 78
        d.ellipse([(x - 12) * 2, 786 * 2, (x + 12) * 2, 810 * 2], outline=C(INK, 80), width=2)
        d.text(((x - 14) * 2, 816 * 2), t, font=font(20), fill=C(INK, 200))
    d.text((24, 1540), "底栏 72px 安全区：场景不承载信息，只做压角草", font=font(20), fill=C(INK, 130))
    # 事件条
    d.rounded_rectangle([20 * 2, 748 * 2, 370 * 2, 782 * 2], radius=14,
                        fill=(236, 243, 231, 244), outline=C(MOSS_DEEP, 120), width=2)
    d.text((120, 1510), "苔苔在院子里坐着", font=font(24, True), fill=C(INK, 210))
    # 层序图例：676–772 前景带，加纸底避免压在草上
    d.rounded_rectangle([14 * 2, 682 * 2, 376 * 2, 730 * 2], radius=10,
                        fill=(237, 228, 211, 225), outline=C(INK, 25), width=1)
    d.text((18 * 2, 688 * 2), "z 0 天光 · 10 远景 · 20 草 · 22 土 · 24 石径 · 26 围栏 · 28 网格",
           font=font(18), fill=C(INK, 150))
    d.text((18 * 2, 710 * 2), "40 / 42 / 44 后道具 · 50 / 60 家具与角色 · 68 / 70 前道具",
           font=font(18), fill=C(INK, 150))
    # 道具锚点
    anchors = {
        "sign": (264, 338), "stones": (306, 488), "broom": (62, 386),
        "jar": (74, 648), "tuft": (334, 666),
    }
    for name, (x, y) in anchors.items():
        d.line([(x * 2 - 10, y * 2), (x * 2 + 10, y * 2)], fill=C(SAKURA, 200), width=2)
        d.line([(x * 2, y * 2 - 10), (x * 2, y * 2 + 10)], fill=C(SAKURA, 200), width=2)
        tw = int(d.textlength(name, font=font(17))) + 12
        d.rounded_rectangle([x * 2 + 12, y * 2 + 2, x * 2 + 12 + tw, y * 2 + 22], radius=6,
                            fill=(237, 228, 211, 225), outline=C(SAKURA, 45), width=1)
        d.text((x * 2 + 18, y * 2 + 4), name, font=font(17), fill=C(SAKURA, 205))
    return im


def checker_sheet(made) -> Image.Image:
    cols, tile_w, tile_h = 4, 470, 520
    rows = math.ceil(len(made) / cols)
    W, H = cols * tile_w, rows * tile_h + 90
    sheet = Image.new("RGBA", (W, H), C(PAPER, 255))
    d = ImageDraw.Draw(sheet, "RGBA")
    d.text((28, 22), "W3 场景层 · 分层联系表（@2x 概念稿，棋盘=透明区）", font=font(30, True), fill=C(INK, 225))
    for i, (name, layer, img2x, z, anchor_mode, tintable, role) in enumerate(made):
        cx = (i % cols) * tile_w
        cy = 90 + (i // cols) * tile_h
        cell = Image.new("RGBA", (tile_w - 24, tile_h - 74), (0, 0, 0, 0))
        draw_checker(cell, 14)
        fit = img2x.copy()
        fit.thumbnail((tile_w - 44, tile_h - 96), Image.LANCZOS)
        cell.alpha_composite(fit, ((cell.width - fit.width) // 2, (cell.height - fit.height) // 2))
        sheet.alpha_composite(cell, (cx + 12, cy + 8))
        d = ImageDraw.Draw(sheet, "RGBA")
        d.rectangle([cx + 12, cy + 8, cx + tile_w - 12, cy + tile_h - 66], outline=C(INK, 60), width=1)
        d.text((cx + 18, cy + tile_h - 60), f"{name}  z={z}", font=font(20, True), fill=C(INK, 220))
        size_txt = f"{img2x.width}×{img2x.height} @2x · {anchor_mode} · 染色 {'可' if tintable else '否'}"
        d.text((cx + 18, cy + tile_h - 34), size_txt, font=font(18), fill=C(INK_SOFT, 200))
    return sheet


def fit_preview(made, vw: int, vh: int, label: str) -> Image.Image:
    W, H = vw * 2, vh * 2
    im = Image.new("RGBA", (W, H), C(PAPER, 255))
    im = paper_grain(im, sigma=5.0, seed=vw)
    # 与 yardGrid.ts 同口径
    cell = (vw - 12 * 2 - 4 * 5) // 6
    grid_w = cell * 6 + 4 * 5
    bottom = min(vh * 0.8, vh - 0.02 * vw)
    top = bottom - grid_w
    scale = grid_w / 362.0
    stage = stage_from_layers(made)
    sw, sh = int(round(390 * scale * 2)), int(round(STAGE_H * scale * 2))
    stage = stage.resize((sw, sh), Image.LANCZOS)
    im.alpha_composite(stage, (int(round((12 - 12 * scale) * 2)), int(round((bottom - CORE_H * scale) * 2))))
    d = ImageDraw.Draw(im, "RGBA")
    # 网格
    for i in range(7):
        x = (12 + i * (cell + 4)) * 2
        d.line([(x, top * 2), (x, (top + 6 * (cell + 4) - 4) * 2)], fill=C(INK, 24), width=2)
        y = (top + i * (cell + 4)) * 2
        d.line([(12 * 2, y), ((12 + 6 * (cell + 4) - 4) * 2, y)], fill=C(INK, 24), width=2)
    # 角色占位
    ground = min(vh * 0.71, vh - 0.06 * vw)
    r = 0.164 * vw
    d.ellipse([(vw / 2 - 44 * scale) * 2, (ground - 190 * scale) * 2,
               (vw / 2 + 44 * scale) * 2, (ground - 100 * scale) * 2],
              fill=(43, 42, 40, 22), outline=C(INK, 60), width=2)
    d.rounded_rectangle([(vw / 2 - 32 * scale) * 2, (ground - 100 * scale) * 2,
                         (vw / 2 + 32 * scale) * 2, ground * 2], radius=40,
                        fill=(43, 42, 40, 20), outline=C(INK, 55), width=2)
    # HUD/底栏遮挡
    d.rectangle([0, 0, W, 225 * 2], fill=(237, 228, 211, 216))
    d.text((20, 16), label, font=font(26, True), fill=C(INK, 225))
    d.text((20, 54), f"scene scale {scale:.3f} · 网格 {cell}px · 场景对齐网格左下", font=font(20), fill=C(INK, 160))
    d.rectangle([0, (vh - 72) * 2, W, H], fill=(237, 228, 211, 240))
    d.line([(0, (vh - 72) * 2), (W, (vh - 72) * 2)], fill=C(INK, 60), width=2)
    tabs = ["小院", "日常", "图鉴", "装扮", "手帐"]
    for i, t in enumerate(tabs):
        x = vw / 2 + (i - 2) * (vw / 5.6)
        d.text(((x - 14) * 2, (vh - 44) * 2), t, font=font(20), fill=C(INK, 195))
    # 事件条
    d.rounded_rectangle([18 * 2, (vh - 96) * 2, (vw - 18) * 2, (vh - 66) * 2], radius=12,
                        fill=(236, 243, 231, 240), outline=C(MOSS_DEEP, 110), width=2)
    d.text((vw / 2 - 70, (vh - 90) * 2), "苔苔在院子里坐着", font=font(21, True), fill=C(INK, 205))
    return im


def main():
    made = build_layers()
    stage = stage_from_layers(made)
    stage.save(CONCEPT / "concept-stage@2x.png")
    stage.save(CONCEPT / "concept-stage.webp", "WEBP", quality=88, method=6)
    stage.resize((390, 772), Image.LANCZOS).save(CONCEPT / "concept-stage-390x772.png")

    ann = annotated_preview(made)
    ann.save(CONCEPT / "concept-annotated@2x.png")
    ann.save(CONCEPT / "concept-annotated.webp", "WEBP", quality=88, method=6)

    sheet = checker_sheet(made)
    sheet.save(CONCEPT / "concept-layer-contact@2x.png")
    sheet.save(CONCEPT / "concept-layer-contact.webp", "WEBP", quality=86, method=6)

    for vw, vh in [(360, 800), (390, 844), (430, 932)]:
        fit = fit_preview(made, vw, vh, f"{vw}×{vh} 适配预览")
        fit.save(CONCEPT / f"concept-fit-{vw}x{vh}@2x.png")
        fit.save(CONCEPT / f"concept-fit-{vw}x{vh}.webp", "WEBP", quality=88, method=6)

    # manifest + 哈希
    entries = []
    total_bin = 0
    total_b64 = 0
    total_pkg = 0
    for name, layer, img2x, z, anchor_mode, tintable, role in made:
        cfg = SAVE_CONFIG[name]
        ext = "webp" if cfg["fmt"] == "webp" else "png"
        path = EXPORTS / f"{name}@2x.{ext}"
        data = path.read_bytes()
        b64 = base64.b64encode(data)
        pkg = len(f"data:image/{ext};base64,") + len(b64)
        total_bin += len(data)
        total_b64 += len(b64)
        total_pkg += pkg
        entries.append(
            {
                "id": name,
                "file": f"art/v3/scene/{name}@2x.{ext}",
                "role": role,
                "canvas": {
                    "x": round(layer.x, 2),
                    "y": round(layer.y, 2),
                    "w": round(layer.w, 2),
                    "h": round(layer.h, 2),
                },
                "frame2x": [img2x.width, img2x.height],
                "anchor": {
                    "mode": anchor_mode,
                    "x": 0 if anchor_mode == "top-left" else img2x.width // 2,
                    "y": 0 if anchor_mode == "top-left" else img2x.height,
                },
                "anchorCss": {
                    "x": layer.x if anchor_mode == "top-left" else layer.x + layer.w / 2,
                    "y": layer.y if anchor_mode == "top-left" else layer.y + layer.h,
                },
                "z": z,
                "tintable": tintable,
                "tintMode": "multiply" if tintable else None,
                "format": ext,
                "quality": cfg.get("q"),
                "alphaQuality": cfg.get("aq"),
                "colors": cfg.get("colors"),
                "binaryBytes": len(data),
                "base64Bytes": len(b64),
                "packageBytes": pkg,
                "sha256": hashlib.sha256(data).hexdigest(),
            }
        )
    manifest = {
        "pack": "qishou-w3-scene",
        "version": "1.0.0-final",
        "status": "final",
        "date": "2026-12-20",
        "decision": "D-A-013：A 口径只算场景 / 石径贯穿中轴 / 纸感 +8% 对比 / 前景三件全留 / 道具 WebP / 接触影运行时",
        "owner": "美术统筹（主美）",
        "design": {
            "stageCss": [390, 772],
            "coreStageCss": [390, 676],
            "foregroundBleedPx": 96,
            "viewportCss": [390, 844],
            "scale": 2,
            "grid": {
                "cols": 6,
                "rows": 6,
                "left": 12,
                "top": 313.2,
                "cell": 57,
                "gap": 4,
                "dpr1": True,
            },
            "characterGroundY": 599,
            "topHudBottom": 225,
            "bottomBarTop": 772,
            "gate": {"x0": 150, "x1": 240, "archTopY": 226},
        },
        "palette": {
            "source": "docs/v3/A-06-STYLE-GUIDE.md §1.5（17 色执行板）",
            "newHues": 0,
            "used": {
                "paper": "#EDE4D3",
                "paperLight": "#F5EFE4",
                "paperDark": "#DCCDB4",
                "ink": "#2B2A28",
                "moss": "#6F8F6A",
                "mossDeep": "#5E7F4A",
                "wood": "#6E5246",
                "woodLight": "#A67F6B",
                "sand": "#C2A063",
                "gold": "#C9A227",
                "stone": "#969D96",
                "blue": "#688290",
                "sakura": "#C03E4C",
            },
        },
        "stack": [
            {"z": 0, "id": "bg-yard-sky"},
            {"z": 10, "id": "bg-yard-far"},
            {"z": 20, "id": "bg-yard-ground-grass"},
            {"z": 22, "id": "bg-yard-ground-dirt"},
            {"z": 24, "id": "bg-yard-ground-path"},
            {"z": 26, "id": "bg-yard-fence"},
            {"z": 28, "id": "grid-overlay（运行时，8% 墨线）"},
            {"z": 40, "id": "prop-yard-sign"},
            {"z": 42, "id": "prop-yard-stones"},
            {"z": 44, "id": "prop-yard-broom"},
            {"z": 50, "id": "家具 layer=0（运行时）"},
            {"z": 60, "id": "角色（运行时）"},
            {"z": 62, "id": "家具 layer=1（运行时）"},
            {"z": 68, "id": "prop-yard-jar"},
            {"z": 70, "id": "prop-yard-grass-tuft"},
        ],
        "fitContract": {
            "formula": "scale = gridWidth/362; x = 12 - 12*scale; y = gridBottom - 676*scale",
            "gridBottom": "min(viewport.height*0.8, contentBottom - viewport.width*0.02)",
            "characterGroundCheck": {
                "360x800": 569.3,
                "390x844": 598.2,
                "430x932": 659.6,
                "runtime": {"360x800": 568.0, "390x844": 599.0, "430x932": 661.7},
            },
        },
        "contrast": 1.08,
        "fallbacks": [],
        "alphaCheck": "concept/prop-alpha-check@2x.png",
        "budget": {
            "capPackageBytes": 149644,
            "sceneCapBytes": 121644,
            "w3OtherBitmapBytes": 28000,
            "binaryBytes": total_bin,
            "base64Bytes": total_b64,
            "packageBytesWithDataUri": total_pkg,
            "w3BitmapTotalBytes": total_pkg + 28000,
            "headroomBytes": 149644 - (total_pkg + 28000),
            "sceneHeadroomBytes": 121644 - total_pkg,
            "method": "PNG 母版 -> WebP（背景 q66–72 / alpha 70–80；道具 q74 / alpha 85）；package = data-uri 前缀 + base64",
        },
        "layers": entries,
        "previews": [],
    }
    # 预览体积也记录，便于交付
    for p in sorted(CONCEPT.glob("concept-*")):
        data = p.read_bytes()
        manifest["previews"].append(
            {
                "file": f"concept/{p.name}",
                "bytes": len(data),
                "sha256": hashlib.sha256(data).hexdigest(),
            }
        )
    manifest["budget"]["manifestMinBytes"] = len(
        json.dumps(manifest, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    )
    manifest["budget"]["totalWithManifestBytes"] = (
        manifest["budget"]["packageBytesWithDataUri"] + manifest["budget"]["manifestMinBytes"]
    )
    manifest["budget"]["w3BitmapTotalWithManifestBytes"] = (
        manifest["budget"]["totalWithManifestBytes"] + 28000
    )
    manifest["budget"]["headroomWithManifestBytes"] = (
        manifest["budget"]["capPackageBytes"] - manifest["budget"]["w3BitmapTotalWithManifestBytes"]
    )
    manifest["budget"]["sceneHeadroomWithManifestBytes"] = (
        manifest["budget"]["sceneCapBytes"] - manifest["budget"]["totalWithManifestBytes"]
    )
    (ROOT / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps({
        "files": len(entries),
        "binaryBytes": total_bin,
        "base64Bytes": total_b64,
        "packageBytes": total_pkg,
        "headroom": 118000 - total_pkg,
    }, ensure_ascii=False))


if __name__ == "__main__":
    main()
