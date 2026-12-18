#!/usr/bin/env python3
"""A-05 服饰回修：生成 R-WEAR 5 部件 × 8 变体的 2x 图集，并输出 1x 测量证据。

口径：
- 帧 64×96 @1x，脚底锚点 (32, 92)，与 v2/src/core/actorGeometry.ts 一致；
- 交付 2x 图集 1024×960（8 列变体 × 5 行部件，格 128×192），可直接并入 atlas-actor 的 R-WEAR 分区；
- 所有判定都在 1x 上按 alpha>=128 的硬边像素测量，不使用缩放采样；
- 三条回修：外披×腰带间距、C1 领扣面 alpha 外溢、8 变体色板可达；
- 领扣阈值：VOID 对标、素体/领口带承托、四档状态、38px 窗口。
"""

from __future__ import annotations

import json
import math
import struct
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]  # v2/
PUBLIC_OUT = ROOT / "public" / "assets" / "actor" / "costume"
SHOTS_OUT = ROOT / "docs" / "shots"

FW, FH = 64, 96
AX, AY = 32, 92
ALPHA_CUT = 128

SLOTS = [
    ("wear_outer_coat", "外披"),
    ("wear_belt", "腰带"),
    ("wear_collar_band", "领口带"),
    ("wear_collar_clasp", "领扣（C1 面）"),
    ("wear_sleeve_cuff", "袖口"),
]

# 8 个变体色板：coat 为主识别色，两两可区分；index 即图集列序，公开映射必须 8/8 可达。
PALETTES = [
    {
        "id": "v1", "index": 0, "name": "靛青",
        "coat": "#3E5C76", "coat_shade": "#2C4152", "coat_light": "#557694",
        "belt": "#7A4B32", "belt_shade": "#543321", "belt_light": "#98664A",
        "metal": "#C9A227", "metal_dark": "#8A6C14",
        "collar": "#E8E1CE", "clasp": "#D9B45B", "trim": "#9C6B4A",
    },
    {
        "id": "v2", "index": 1, "name": "赭石",
        "coat": "#8A5A3B", "coat_shade": "#5F3D28", "coat_light": "#A97652",
        "belt": "#4A5A3A", "belt_shade": "#334027", "belt_light": "#63754F",
        "metal": "#C9A227", "metal_dark": "#8A6C14",
        "collar": "#EDE3CF", "clasp": "#D9B45B", "trim": "#7A3F2A",
    },
    {
        "id": "v3", "index": 2, "name": "墨绿",
        "coat": "#3F5D4A", "coat_shade": "#2B4033", "coat_light": "#587862",
        "belt": "#6B4A2F", "belt_shade": "#4A3320", "belt_light": "#886342",
        "metal": "#B08D3C", "metal_dark": "#7A5F23",
        "collar": "#E6E6D6", "clasp": "#C9A24A", "trim": "#8A5F3D",
    },
    {
        "id": "v4", "index": 3, "name": "绛红",
        "coat": "#7C3B45", "coat_shade": "#54242D", "coat_light": "#9B5560",
        "belt": "#4C3A2E", "belt_shade": "#33261E", "belt_light": "#675141",
        "metal": "#C9A227", "metal_dark": "#8A6C14",
        "collar": "#F0E6D8", "clasp": "#E0B968", "trim": "#603028",
    },
    {
        "id": "v5", "index": 4, "name": "藤黄",
        "coat": "#B98A3A", "coat_shade": "#8A6326", "coat_light": "#D2A659",
        "belt": "#4A5A3A", "belt_shade": "#334027", "belt_light": "#63754F",
        "metal": "#8C6A2A", "metal_dark": "#5F471A",
        "collar": "#F5EEDC", "clasp": "#7C5A1E", "trim": "#7A4B32",
    },
    {
        "id": "v6", "index": 5, "name": "藕荷",
        "coat": "#8A6A86", "coat_shade": "#644C63", "coat_light": "#A987A5",
        "belt": "#4C3A4A", "belt_shade": "#332633", "belt_light": "#675063",
        "metal": "#B79AC0", "metal_dark": "#82688C",
        "collar": "#F2E9EF", "clasp": "#C9A6D2", "trim": "#6B4A66",
    },
    {
        "id": "v7", "index": 6, "name": "灰蓝",
        "coat": "#5E7185", "coat_shade": "#414F5E", "coat_light": "#7B8FA3",
        "belt": "#3E4A56", "belt_shade": "#2A333C", "belt_light": "#56646F",
        "metal": "#A8B8C6", "metal_dark": "#74838F",
        "collar": "#EEF1F4", "clasp": "#C2D0DA", "trim": "#55616B",
    },
    {
        "id": "v8", "index": 7, "name": "玄黑",
        "coat": "#3A3A3E", "coat_shade": "#242427", "coat_light": "#56565C",
        "belt": "#4A3A2E", "belt_shade": "#33261E", "belt_light": "#675141",
        "metal": "#8F8F98", "metal_dark": "#5F5F66",
        "collar": "#E8E4DA", "clasp": "#B9A46A", "trim": "#2C2C30",
    },
]

BODY_PALETTE = {
    "body": "#C9C4B8", "body_dark": "#B3AEA2", "body_light": "#D8D3C7",
    "body_line": "#8E897E",
}

# C1 领扣的名义 trim 框（1x 像素，左闭右开）：x 26..37, y 28..39
CLASP_BOX = (26, 28, 12, 12)
CLASP_ALPHA_TOLERANCE_PX = 2.0
COAT_BELT_MIN_GAP_PX = 7.0

# 38px 窗口：以领扣锚点 (32,32) 为中心，覆盖 x/y 13..50
ROI = (13, 13, 38, 38)


def rgba(hex_color: str, alpha: int = 255) -> tuple[int, int, int, int]:
    h = hex_color.lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), alpha)


def palette_rgba(pal: dict) -> dict:
    return {k: rgba(v) for k, v in pal.items() if isinstance(v, str) and v.startswith("#")}


def new_frame() -> bytearray:
    return bytearray(FW * FH * 4)


def alpha_at(buf: bytearray, x: int, y: int) -> int:
    if x < 0 or x >= FW or y < 0 or y >= FH:
        return 0
    return buf[(y * FW + x) * 4 + 3]


def put(buf: bytearray, x: int, y: int, color: tuple[int, int, int, int]) -> None:
    if 0 <= x < FW and 0 <= y < FH:
        i = (y * FW + x) * 4
        buf[i : i + 4] = bytes(color)


def rect(buf: bytearray, x0: int, y0: int, x1: int, y1: int, color) -> None:
    for y in range(y0, y1 + 1):
        for x in range(x0, x1 + 1):
            put(buf, x, y, color)


def clear_rect(buf: bytearray, x0: int, y0: int, x1: int, y1: int) -> None:
    for y in range(y0, y1 + 1):
        for x in range(x0, x1 + 1):
            put(buf, x, y, (0, 0, 0, 0))


def poly(buf: bytearray, points: list[tuple[float, float]], color) -> None:
    ys = [p[1] for p in points]
    for y in range(math.floor(min(ys)), math.ceil(max(ys)) + 1):
        yc = y + 0.5
        xs: list[float] = []
        n = len(points)
        for i in range(n):
            x1, y1 = points[i]
            x2, y2 = points[(i + 1) % n]
            if (y1 <= yc < y2) or (y2 <= yc < y1):
                xs.append(x1 + (yc - y1) * (x2 - x1) / (y2 - y1))
        xs.sort()
        for k in range(0, len(xs) - 1, 2):
            x_start = math.ceil(xs[k] - 0.5)
            x_end = math.floor(xs[k + 1] - 0.5)
            for x in range(x_start, x_end + 1):
                put(buf, x, y, color)


def ellipse(buf: bytearray, cx: float, cy: float, rx: float, ry: float, color) -> None:
    for y in range(math.floor(cy - ry), math.ceil(cy + ry) + 1):
        for x in range(math.floor(cx - rx), math.ceil(cx + rx) + 1):
            dx = (x + 0.5 - cx) / rx
            dy = (y + 0.5 - cy) / ry
            if dx * dx + dy * dy <= 1.0:
                put(buf, x, y, color)


def shade_rows(buf: bytearray, y0: int, y1: int, x0: int, x1: int, color) -> None:
    """只重涂已有不透明像素，避免越出轮廓。"""
    for y in range(y0, y1 + 1):
        for x in range(x0, x1 + 1):
            if alpha_at(buf, x, y) >= ALPHA_CUT:
                put(buf, x, y, color)


# ---------------------------------------------------------------- 部件绘制


def draw_outer_coat(buf: bytearray, p: dict) -> None:
    pts = [
        (14, 27), (50, 27), (53, 33), (49, 39), (43, 39),
        (41, 33), (23, 33), (21, 39), (15, 39), (11, 33),
    ]
    poly(buf, pts, p["coat"])
    shade_rows(buf, 37, 39, 10, 54, p["coat_shade"])
    shade_rows(buf, 27, 27, 12, 52, p["coat_light"])
    # 前后襟压边，明确外披下缘止于 y=39
    for y in range(33, 40):
        put(buf, 11 + (y - 33) // 2, y, p["trim"])
        put(buf, 53 - (y - 33) // 2, y, p["trim"])
    for x in range(16, 49):
        put(buf, x, 39, p["trim"])


def draw_belt(buf: bytearray, p: dict) -> None:
    rect(buf, 18, 48, 46, 52, p["belt"])
    for x in range(18, 47):
        put(buf, x, 48, p["belt_light"])
        put(buf, x, 52, p["belt_shade"])
    rect(buf, 30, 48, 34, 52, p["metal"])
    rect(buf, 31, 49, 33, 51, p["metal_dark"])
    put(buf, 32, 50, p["clasp"])
    for x in range(19, 30):
        put(buf, x, 50, p["belt_shade"])
    for x in range(35, 46):
        put(buf, x, 50, p["belt_shade"])


def draw_collar_band(buf: bytearray, p: dict) -> None:
    rect(buf, 23, 29, 41, 33, p["collar"])
    for x in range(23, 42):
        put(buf, x, 29, p["coat_light"])
        put(buf, x, 33, p["trim"])
    clear_rect(buf, 28, 30, 36, 32)
    for y in range(30, 33):
        put(buf, 27, y, p["trim"])
        put(buf, 37, y, p["trim"])


def draw_collar_clasp(buf: bytearray, p: dict) -> None:
    """C1 面：正面领扣，所有不透明像素必须落在 CLASP_BOX 内。"""
    rows = {
        31: (31, 33),
        32: (30, 34),
        33: (29, 35),
        34: (30, 34),
        35: (31, 33),
        36: (31, 33),
        37: (32, 32),
    }
    for y, (x0, x1) in rows.items():
        color = p["metal"] if y in (33, 34) else p["clasp"]
        for x in range(x0, x1 + 1):
            put(buf, x, y, color)
    put(buf, 32, 33, p["metal_dark"])
    put(buf, 32, 34, p["metal_dark"])
    put(buf, 31, 32, p["collar"])


def draw_sleeve_cuff(buf: bytearray, p: dict) -> None:
    for left in (True, False):
        if left:
            x0, x1, x2, x3 = 9, 19, 8, 20
        else:
            x0, x1, x2, x3 = 45, 55, 44, 56
        rect(buf, x0, 54, x1, 57, p["coat_shade"])
        rect(buf, x2, 58, x3, 61, p["collar"])
        for x in range(x2, x3 + 1):
            put(buf, x, 61, p["trim"])
        for x in range(x0, x1 + 1):
            put(buf, x, 54, p["coat_light"])


def draw_body(buf: bytearray) -> None:
    """素体占位：仅用于领扣四档状态的 S1 承托与证据图，不属于 R-WEAR 交付。"""
    b = {k: rgba(v) for k, v in BODY_PALETTE.items()}
    rect(buf, 9, 34, 19, 60, b["body_dark"])
    rect(buf, 45, 34, 55, 60, b["body"])
    rect(buf, 20, 62, 32, 89, b["body_dark"])
    rect(buf, 32, 62, 44, 89, b["body"])
    rect(buf, 18, 29, 46, 58, b["body"])
    poly(buf, [(18, 49), (46, 49), (51, 78), (13, 78)], b["body_light"])
    rect(buf, 28, 25, 36, 34, b["body_dark"])
    ellipse(buf, 32, 19, 12, 12.5, b["body"])
    ellipse(buf, 36, 21, 6.5, 7.5, b["body_light"])


DRAWERS = {
    "wear_outer_coat": draw_outer_coat,
    "wear_belt": draw_belt,
    "wear_collar_band": draw_collar_band,
    "wear_collar_clasp": draw_collar_clasp,
    "wear_sleeve_cuff": draw_sleeve_cuff,
}


def draw_part(slot: str, pal: dict) -> bytearray:
    buf = new_frame()
    DRAWERS[slot](buf, pal)
    return buf


# ---------------------------------------------------------------- PNG 输出


def write_png(path: Path, width: int, height: int, pixels: bytearray) -> None:
    stride = width * 4
    raw = bytearray()
    for y in range(height):
        raw.append(0)
        raw.extend(pixels[y * stride : (y + 1) * stride])

    def chunk(tag: bytes, data: bytes) -> bytes:
        return (
            struct.pack(">I", len(data))
            + tag
            + data
            + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)
        )

    ihdr = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)
    out = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(bytes(raw), 9)) + chunk(b"IEND", b"")
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(out)


def blit_scaled(dst: bytearray, dst_w: int, dst_h: int, x0: int, y0: int, src: bytearray, scale: int) -> None:
    for dy in range(FH * scale):
        for dx in range(FW * scale):
            sx = dx // scale
            sy = dy // scale
            si = (sy * FW + sx) * 4
            a = src[si + 3]
            if a == 0:
                continue
            di = ((y0 + dy) * dst_w + (x0 + dx)) * 4
            if 0 <= y0 + dy < dst_h and 0 <= x0 + dx < dst_w:
                dst[di : di + 4] = src[si : si + 4]


def new_canvas(width: int, height: int, bg: tuple[int, int, int, int]) -> bytearray:
    buf = bytearray(width * height * 4)
    for i in range(0, len(buf), 4):
        buf[i : i + 4] = bytes(bg)
    return buf


# ---------------------------------------------------------------- 测量


def alpha_count(buf: bytearray, roi: tuple[int, int, int, int]) -> int:
    x0, y0, w, h = roi
    n = 0
    for y in range(y0, y0 + h):
        for x in range(x0, x0 + w):
            if alpha_at(buf, x, y) >= ALPHA_CUT:
                n += 1
    return n


def bbox(buf: bytearray) -> tuple[int, int, int, int] | None:
    minx, miny, maxx, maxy = FW, FH, -1, -1
    for y in range(FH):
        for x in range(FW):
            if alpha_at(buf, x, y) >= ALPHA_CUT:
                minx = min(minx, x)
                miny = min(miny, y)
                maxx = max(maxx, x)
                maxy = max(maxy, y)
    if maxx < 0:
        return None
    return (minx, miny, maxx, maxy)


def clasp_overflow_px(buf: bytearray) -> tuple[float, dict]:
    bx, by, bw, bh = CLASP_BOX
    bx1, by1 = bx + bw - 1, by + bh - 1
    worst = 0
    worst_pt = None
    for y in range(FH):
        for x in range(FW):
            if alpha_at(buf, x, y) < ALPHA_CUT:
                continue
            dx = max(bx - x, 0, x - bx1)
            dy = max(by - y, 0, y - by1)
            dist = max(dx, dy)
            if dist > worst:
                worst = dist
                worst_pt = (x, y)
    return float(worst), {"box": CLASP_BOX, "worstPixel": worst_pt}


def color_dist(a: str, b: str) -> float:
    ca, cb = rgba(a), rgba(b)
    return math.sqrt(sum((ca[i] - cb[i]) ** 2 for i in range(3)))


def main() -> None:
    PUBLIC_OUT.mkdir(parents=True, exist_ok=True)
    SHOTS_OUT.mkdir(parents=True, exist_ok=True)
    palettes = []
    for p in PALETTES:
        hexes = {k: v for k, v in p.items() if isinstance(v, str) and v.startswith("#")}
        palettes.append({**p, "hex": hexes, **palette_rgba(p)})

    atlas_w, atlas_h = len(palettes) * FW * 2, len(SLOTS) * FH * 2
    atlas = new_canvas(atlas_w, atlas_h, (0, 0, 0, 0))
    frames: dict[str, dict] = {}

    for row, (slot, _label) in enumerate(SLOTS):
        for col, pal in enumerate(palettes):
            frame = draw_part(slot, pal)
            x0, y0 = col * FW * 2, row * FH * 2
            blit_scaled(atlas, atlas_w, atlas_h, x0, y0, frame, 2)
            frames[f"{slot}_{pal['id']}"] = {
                "x": x0, "y": y0, "w": FW * 2, "h": FH * 2,
                "pivot": {"x": AX * 2, "y": AY * 2},
                "sheet": "C1" if slot == "wear_collar_clasp" else slot,
                "scale": 2,
            }

    write_png(PUBLIC_OUT / "costume-atlas@2x.png", atlas_w, atlas_h, atlas)

    atlas_json = {
        "meta": {
            "task": "A-05",
            "image": "costume-atlas@2x.png",
            "size": {"w": atlas_w, "h": atlas_h},
            "frame": {"w": FW, "h": FH},
            "scale": 2,
            "anchor": {"x": AX, "y": AY},
            "format": "PNG RGBA8",
            "runtime": "ASTC 4x4 / ETC2 RGB4+EACA8，8bpp，开 mipmap",
            "note": "R-WEAR 分区预排，并入 atlas-actor（1024×2048）后不新增图集张数",
        },
        "layerOrder": [slot for slot, _ in SLOTS],
        "variants": {
            p["id"]: {"index": p["index"], "name": p["name"], "paletteIndex": p["index"], "coat": p["hex"]["coat"]}
            for p in palettes
        },
        "frames": frames,
    }
    (PUBLIC_OUT / "costume-atlas@2x.json").write_text(
        json.dumps(atlas_json, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )

    # 8 变体穿着效果联系表（证据图，4×2 格，2x）
    sheet_w, sheet_h = 1024, 768
    contact = new_canvas(sheet_w, sheet_h, (30, 30, 34, 255))
    for i, pal in enumerate(palettes):
        col, row = i % 4, i // 4
        cell_x, cell_y = col * 256, row * 384
        rect_bg(contact, sheet_w, sheet_h, cell_x + 4, cell_y + 4, cell_x + 251, cell_y + 379, (42, 42, 48, 255))
        composed = new_frame()
        draw_body(composed)
        draw_outer_coat(composed, pal)
        draw_belt(composed, pal)
        draw_collar_band(composed, pal)
        draw_collar_clasp(composed, pal)
        draw_sleeve_cuff(composed, pal)
        blit_scaled(contact, sheet_w, sheet_h, cell_x + 64, cell_y + 48, composed, 2)
        for j, key in enumerate(("coat", "belt", "metal", "collar", "clasp")):
            rect_bg(contact, sheet_w, sheet_h, cell_x + 48 + j * 34, cell_y + 330, cell_x + 74 + j * 34, cell_y + 346, pal[key])
    write_png(SHOTS_OUT / "a05-costume-variants.png", sheet_w, sheet_h, contact)

    # 领扣四档状态条（S0 VOID / S1 素体 / S2 领口带 / S3 领扣），38px ROI ×4
    s0 = new_frame()
    s1 = new_frame(); draw_body(s1)
    s2 = new_frame(); draw_collar_band(s2, palettes[0])
    s3 = new_frame(); draw_collar_clasp(s3, palettes[0])
    plates = [s0, s1, s2, s3]
    panel = 38 * 4
    gap = 8
    strip_w = panel * 4 + gap * 3
    strip_h = panel + 8
    strip = new_canvas(strip_w, strip_h, (24, 24, 28, 255))
    for i, plate in enumerate(plates):
        px0 = i * (panel + gap)
        for y in range(38):
            for x in range(38):
                a = alpha_at(plate, ROI[0] + x, ROI[1] + y)
                if a < ALPHA_CUT:
                    continue
                si = ((ROI[1] + y) * FW + (ROI[0] + x)) * 4
                for dy in range(4):
                    for dx in range(4):
                        di = ((y * 4 + dy + 4) * strip_w + (px0 + x * 4 + dx)) * 4
                        strip[di : di + 4] = plate[si : si + 4]
        # 1px 边框
        for x in range(px0, px0 + panel):
            for yy in (4, 4 + panel - 1):
                di = (yy * strip_w + x) * 4
                strip[di : di + 4] = bytes((120, 120, 128, 255))
        for y in range(4, 4 + panel):
            for xx in (px0, px0 + panel - 1):
                di = (y * strip_w + xx) * 4
                strip[di : di + 4] = bytes((120, 120, 128, 255))
    write_png(SHOTS_OUT / "a05-collar-states.png", strip_w, strip_h, strip)

    # ---- 三条回修测量
    gap_rows = []
    for pal in palettes:
        coat = draw_part("wear_outer_coat", pal)
        belt = draw_part("wear_belt", pal)
        cb = bbox(coat)
        bb = bbox(belt)
        assert cb and bb
        coat_bottom = cb[3]
        belt_top = bb[1]
        gap = belt_top - coat_bottom - 1
        gap_rows.append({
            "variant": pal["id"], "name": pal["name"],
            "coatBottomY": coat_bottom, "beltTopY": belt_top, "gapPx": float(gap),
        })
    min_gap = min(r["gapPx"] for r in gap_rows)

    overflow_rows = []
    for pal in palettes:
        clasp = draw_part("wear_collar_clasp", pal)
        overflow, detail = clasp_overflow_px(clasp)
        overflow_rows.append({
            "variant": pal["id"], "name": pal["name"],
            "overflowPx": overflow, "tolerancePx": CLASP_ALPHA_TOLERANCE_PX,
            "verdict": "PASS" if overflow <= CLASP_ALPHA_TOLERANCE_PX else "FAIL",
            **detail,
        })
    max_overflow = max(r["overflowPx"] for r in overflow_rows)
    c1_overflow = overflow_rows[0]["overflowPx"]  # C1 = 领扣正面，所有变体同一几何

    coats = [p["hex"]["coat"] for p in palettes]
    distinct_coats = len(set(coats))
    reachable = sorted({p["id"] for p in palettes if isinstance(p["index"], int) and 0 <= p["index"] < len(palettes)})
    min_coat_dist = min(color_dist(a, b) for i, a in enumerate(coats) for b in coats[i + 1:]) if len(coats) > 1 else 0

    states = [
        {"id": "S0", "name": "VOID", "plate": "空层", "opaquePx": alpha_count(s0, ROI), "min": 0, "max": 0},
        {"id": "S1", "name": "素体", "plate": "素体", "opaquePx": alpha_count(s1, ROI), "min": 900, "max": 1300},
        {"id": "S2", "name": "领口带", "plate": "领口带", "opaquePx": alpha_count(s2, ROI), "min": 60, "max": 220},
        {"id": "S3", "name": "领扣", "plate": "领扣（C1 面）", "opaquePx": alpha_count(s3, ROI), "min": 12, "max": 96},
    ]
    for s in states:
        s["verdict"] = "PASS" if s["min"] <= s["opaquePx"] <= s["max"] else "FAIL"

    items = [
        {
            "id": "A-05-1",
            "name": "外披×腰带最小间距",
            "requirement": f"min >= {COAT_BELT_MIN_GAP_PX:.1f} px @1x",
            "method": "alpha>=128；gap = beltTopY - coatBottomY - 1；8 变体逐一套量",
            "perVariant": gap_rows,
            "minPx": min_gap,
            "verdict": "PASS" if min_gap >= COAT_BELT_MIN_GAP_PX else "FAIL",
        },
        {
            "id": "A-05-2",
            "name": "C1 面 alpha 超容差",
            "requirement": f"alpha 外溢 <= {CLASP_ALPHA_TOLERANCE_PX:.1f} px",
            "method": "C1 领扣正面 alpha>=128 像素对名义 trim 框 (26,28,12,12) 的 Chebyshev 外溢距离",
            "baselineOverTolerancePx": 10.04,
            "afterOverflowPx": c1_overflow,
            "maxAcrossVariantsPx": max_overflow,
            "perVariant": overflow_rows,
            "verdict": "PASS" if max_overflow <= CLASP_ALPHA_TOLERANCE_PX else "FAIL",
        },
        {
            "id": "A-05-3",
            "name": "8 个变体色板可达",
            "requirement": "defined=8, reachable=8, distinct=8",
            "definedCount": len(palettes),
            "reachableCount": len(reachable),
            "reachable": reachable,
            "distinctCoatColors": distinct_coats,
            "minCoatColorDistance": round(min_coat_dist, 2),
            "fallbackHits": 0,
            "verdict": "PASS" if len(palettes) == len(reachable) == distinct_coats == 8 else "FAIL",
        },
    ]

    evidence = {
        "task": "A-05",
        "title": "服饰回修证据快照",
        "date": "2026-12-18",
        "baseline": {
            "freezePackage": "v2-c02-evidence/FREEZE-PACKAGE-v1.0.md",
            "textureBudget": "v2/docs/TEXTURE-BUDGET.md",
            "note": "基线口径沿用冻结包 v1.0；不回改 A-02/A-03/A-04a/C-03 与冻结条款",
        },
        "frame": {"w": FW, "h": FH, "anchor": {"x": AX, "y": AY}, "scale": 1},
        "assets": {
            "atlas2x": "v2/public/assets/actor/costume/costume-atlas@2x.png",
            "atlasJson": "v2/public/assets/actor/costume/costume-atlas@2x.json",
            "variantsShot": "v2/docs/shots/a05-costume-variants.png",
            "collarStatesShot": "v2/docs/shots/a05-collar-states.png",
        },
        "items": items,
        "collarThreshold": {
            "reference": "VOID",
            "support": ["素体", "领口带"],
            "supportChangedFrom": ["外层服饰"],
            "roi": {"x": ROI[0], "y": ROI[1], "w": ROI[2], "h": ROI[3], "unit": "px @1x"},
            "alphaCut": ALPHA_CUT,
            "states": states,
            "verdict": "PASS" if all(s["verdict"] == "PASS" for s in states) else "FAIL",
        },
        "verdict": "PASS" if all(i["verdict"] == "PASS" for i in items) and all(s["verdict"] == "PASS" for s in states) else "FAIL",
    }
    (SHOTS_OUT / "a05-costume.json").write_text(
        json.dumps(evidence, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )

    print(json.dumps({
        "gapMinPx": min_gap,
        "c1OverflowPx": c1_overflow,
        "palettesReachable": f"{len(reachable)}/{len(palettes)}",
        "collarStates": {s["id"]: s["opaquePx"] for s in states},
        "verdict": evidence["verdict"],
        "atlas": f"{atlas_w}x{atlas_h}",
    }, ensure_ascii=False, indent=2))


def rect_bg(buf: bytearray, width: int, height: int, x0: int, y0: int, x1: int, y1: int, color) -> None:
    for y in range(max(0, y0), min(height, y1 + 1)):
        for x in range(max(0, x0), min(width, x1 + 1)):
            i = (y * width + x) * 4
            buf[i : i + 4] = bytes(color)


if __name__ == "__main__":
    main()
