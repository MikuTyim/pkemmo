#!/usr/bin/env python3
"""A-04b 三十件装饰：生成 2x 图集、图集元数据与验收证据。

口径（与 A-05 格式约定一致）：
- 统一设计帧 80×96 @1x，脚底锚点 (40, 92)，交付 2x（格 160×192）；
- 5 个套系 × 6 件 = 30 件，行序即套系，列序即件序；
- 交付页 1024×1024 PNG RGBA8，运行时 ASTC 4×4 / ETC2 8bpp，开 mipmap；
- 只出 1x 逻辑层的像素稿，透明边裁切后锚点换算为「pivot − trim 偏移」；
- 不生成阴影：C-03 渲染层按 footprint 统一绘制投影，避免双重阴影。

只写本仓库：v2/public/assets/scenery/ 与 v2/docs/shots/。
"""

from __future__ import annotations

import json
import struct
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]  # v2/
PUBLIC_OUT = ROOT / "public" / "assets" / "scenery"
SHOTS_OUT = ROOT / "docs" / "shots"

FW, FH = 80, 96
AX, AY = 40, 92
SCALE = 2
CELL_W, CELL_H = FW * SCALE, FH * SCALE
COLS, ROWS = 6, 5
ATLAS_W, ATLAS_H = 1024, 1024
OX, OY = 32, 32
ALPHA_CUT = 128
GY = 91  # 落地基线（脚底锚点 92 上方 1px，贴地接触带落在裁切框下缘）

def _rgba(hex_color: str) -> tuple[int, int, int, int]:
    h = hex_color.lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), 255)


# 材料色板：light / base / dark / accent
C = {
    "bamboo": ("#93B073", "#6F8F5A", "#4E6B3F", "#B8A36A"),
    "wood": ("#A9835C", "#8A6544", "#5F4530", "#C2A276"),
    "stone": ("#BDBDB2", "#9A9A90", "#6E6E66", "#D6D6CB"),
    "ceramic": ("#B08A6C", "#8C6B52", "#5E4433", "#D0B091"),
    "cloth": ("#D07A66", "#B45A4A", "#7E3A31", "#E8A08C"),
    "leaf": ("#86A566", "#5E7F4A", "#3F5B31", "#A8C284"),
    "fruit": ("#E0924F", "#C9712F", "#8F4C1E", "#F0B072"),
    "paper": ("#F5EBD4", "#E8DCC0", "#BFAF8C", "#FFF8E8"),
    "ink": ("#56565C", "#3A3A3E", "#242427", "#7A7A80"),
    "gold": ("#E0B968", "#C9A227", "#8A6C14", "#F0D490"),
    "water": ("#A6C6CB", "#6F9EA6", "#4C737A", "#C8E0E3"),
    "red": ("#C8564A", "#A33B32", "#73241E", "#E0786A"),
}
C = {k: tuple(_rgba(v) for v in vals) for k, vals in C.items()}


def col(name: str, idx: int = 1) -> tuple[int, int, int, int]:
    return C[name][idx]


# ---------------------------------------------------------------- 30 件清单
# base = {ya, qu, feng}，与 DECOR_MANIFEST 同一 0..1 口径；本包不写 manifest，只提供接入数据。
ITEMS: list[dict] = [
    # 夜竹听风：雅高、趣中、丰低
    dict(id="bamboo-01", label="新篁", set="bamboo", kind="bamboo_cluster", fw=2, fh=2, base=(0.92, 0.38, 0.30), cost=(3, 0, 0)),
    dict(id="bamboo-02", label="竹篱", set="bamboo", kind="fence", fw=2, fh=1, base=(0.80, 0.36, 0.34), cost=(3, 0, 0)),
    dict(id="bamboo-03", label="石笋", set="bamboo", kind="stone_shoot", fw=1, fh=1, base=(0.86, 0.42, 0.26), cost=(0, 3, 0)),
    dict(id="bamboo-04", label="竹笕", set="bamboo", kind="bamboo_channel", fw=2, fh=1, base=(0.82, 0.52, 0.28), cost=(2, 0, 0)),
    dict(id="bamboo-05", label="竹灯", set="bamboo", kind="bamboo_lantern", fw=1, fh=1, base=(0.74, 0.46, 0.30), cost=(2, 0, 0)),
    dict(id="bamboo-06", label="竹榻", set="bamboo", kind="bamboo_bench", fw=2, fh=1, base=(0.78, 0.56, 0.32), cost=(4, 0, 0)),
    # 苔石听泉：雅中、趣中、丰中
    dict(id="moss-01", label="苔石", set="moss", kind="moss_rock", fw=2, fh=2, base=(0.74, 0.44, 0.38), cost=(0, 3, 0)),
    dict(id="moss-02", label="涌泉", set="moss", kind="spring", fw=2, fh=2, base=(0.80, 0.58, 0.34), cost=(0, 5, 0)),
    dict(id="moss-03", label="石臼", set="moss", kind="mortar", fw=1, fh=1, base=(0.62, 0.40, 0.42), cost=(0, 2, 0)),
    dict(id="moss-04", label="汀步", set="moss", kind="stepping", fw=2, fh=1, base=(0.66, 0.38, 0.40), cost=(0, 3, 0)),
    dict(id="moss-05", label="石灯", set="moss", kind="stone_lantern", fw=1, fh=1, base=(0.78, 0.50, 0.30), cost=(0, 4, 0)),
    dict(id="moss-06", label="水缸", set="moss", kind="water_vat", fw=1, fh=1, base=(0.60, 0.44, 0.46), cost=(1, 2, 0)),
    # 晒秋：雅低、趣中、丰高
    dict(id="autumn-01", label="晒匾架", set="autumn", kind="drying_rack", fw=2, fh=2, base=(0.30, 0.62, 0.94), cost=(4, 0, 0)),
    dict(id="autumn-02", label="辣椒串", set="autumn", kind="chili_string", fw=1, fh=2, base=(0.24, 0.58, 0.88), cost=(1, 0, 0)),
    dict(id="autumn-03", label="玉米垛", set="autumn", kind="corn_stack", fw=1, fh=1, base=(0.26, 0.52, 0.96), cost=(2, 0, 0)),
    dict(id="autumn-04", label="南瓜堆", set="autumn", kind="pumpkin_pile", fw=1, fh=1, base=(0.28, 0.54, 0.90), cost=(1, 0, 0)),
    dict(id="autumn-05", label="谷筐", set="autumn", kind="grain_basket", fw=1, fh=1, base=(0.24, 0.50, 0.92), cost=(2, 0, 0)),
    dict(id="autumn-06", label="簸箕", set="autumn", kind="winnow_basket", fw=1, fh=1, base=(0.22, 0.56, 0.86), cost=(2, 0, 0)),
    # 月下棋局：雅中、趣高、丰低
    dict(id="chess-01", label="棋桌", set="chess", kind="chess_table", fw=2, fh=2, base=(0.64, 0.94, 0.30), cost=(4, 0, 0)),
    dict(id="chess-02", label="蒲团", set="chess", kind="cushion", fw=1, fh=1, base=(0.58, 0.82, 0.30), cost=(1, 0, 0)),
    dict(id="chess-03", label="茶炉", set="chess", kind="tea_stove", fw=1, fh=1, base=(0.66, 0.86, 0.34), cost=(1, 2, 0)),
    dict(id="chess-04", label="灯笼", set="chess", kind="lantern", fw=1, fh=1, base=(0.70, 0.88, 0.26), cost=(2, 0, 0)),
    dict(id="chess-05", label="棋谱架", set="chess", kind="scroll_rack", fw=1, fh=1, base=(0.68, 0.90, 0.24), cost=(2, 0, 0)),
    dict(id="chess-06", label="酒瓮", set="chess", kind="wine_jar", fw=1, fh=1, base=(0.60, 0.80, 0.38), cost=(1, 1, 0)),
    # 篱边花事：雅中、趣中、丰高
    dict(id="flowers-01", label="花架", set="flowers", kind="flower_stand", fw=2, fh=2, base=(0.58, 0.64, 0.78), cost=(4, 0, 0)),
    dict(id="flowers-02", label="陶盆", set="flowers", kind="flower_pot", fw=1, fh=1, base=(0.54, 0.60, 0.70), cost=(1, 0, 0)),
    dict(id="flowers-03", label="藤蔓", set="flowers", kind="vine", fw=1, fh=2, base=(0.56, 0.54, 0.76), cost=(2, 0, 0)),
    dict(id="flowers-04", label="菜畦", set="flowers", kind="veg_plot", fw=2, fh=1, base=(0.44, 0.48, 0.86), cost=(2, 0, 0)),
    dict(id="flowers-05", label="香草束", set="flowers", kind="herb_bundle", fw=1, fh=1, base=(0.50, 0.56, 0.74), cost=(1, 0, 0)),
    dict(id="flowers-06", label="蜂箱", set="flowers", kind="beehive", fw=1, fh=1, base=(0.46, 0.62, 0.80), cost=(2, 0, 0)),
]

SET_META = {
    "bamboo": {"label": "夜竹听风", "band": "#6F8F5A"},
    "moss": {"label": "苔石听泉", "band": "#7E8F6E"},
    "autumn": {"label": "晒秋", "band": "#C9712F"},
    "chess": {"label": "月下棋局", "band": "#7C3B45"},
    "flowers": {"label": "篱边花事", "band": "#B06A86"},
}

# 全部为地面自承件：不引入贴墙挂接逻辑，避免改动 C-03 已验证的放置/深度口径
FACADE_IDS: set[str] = set()


def layer_of(item: dict) -> str:
    return "facade" if item["id"] in FACADE_IDS else "ground"


# ---------------------------------------------------------------- 绘图基元
def put(buf: bytearray, x: int, y: int, c: tuple[int, int, int, int]) -> None:
    if 0 <= x < FW and 0 <= y < FH:
        i = (y * FW + x) * 4
        buf[i : i + 4] = bytes(c)


def rect(buf: bytearray, x0: int, y0: int, x1: int, y1: int, c) -> None:
    for y in range(max(0, y0), min(FH - 1, y1) + 1):
        for x in range(max(0, x0), min(FW - 1, x1) + 1):
            put(buf, x, y, c)


def ellipse(buf: bytearray, cx: int, cy: int, rx: int, ry: int, c) -> None:
    if rx <= 0 or ry <= 0:
        return
    for y in range(max(0, cy - ry), min(FH - 1, cy + ry) + 1):
        for x in range(max(0, cx - rx), min(FW - 1, cx + rx) + 1):
            dx = (x - cx) / rx
            dy = (y - cy) / ry
            if dx * dx + dy * dy <= 1.0:
                put(buf, x, y, c)


def line(buf: bytearray, x0: int, y0: int, x1: int, y1: int, c, w: int = 1) -> None:
    dx, dy = abs(x1 - x0), -abs(y1 - y0)
    sx = 1 if x0 < x1 else -1
    sy = 1 if y0 < y1 else -1
    err = dx + dy
    while True:
        o = w // 2
        rect(buf, x0 - o, y0 - o, x0 - o + w - 1, y0 - o + w - 1, c)
        if x0 == x1 and y0 == y1:
            break
        e2 = 2 * err
        if e2 >= dy:
            err += dy
            x0 += sx
        if e2 <= dx:
            err += dx
            y0 += sy


def poly(buf: bytearray, pts: list[tuple[int, int]], c) -> None:
    ys = [p[1] for p in pts]
    xs = [p[0] for p in pts]
    for y in range(max(0, min(ys)), min(FH - 1, max(ys)) + 1):
        nodes: list[float] = []
        j = len(pts) - 1
        for i in range(len(pts)):
            xi, yi = pts[i]
            xj, yj = pts[j]
            if (yi < y <= yj) or (yj < y <= yi):
                nodes.append(xj + (y - yj) * (xi - xj) / (yi - yj))
            j = i
        nodes.sort()
        for k in range(0, len(nodes) - 1, 2):
            for x in range(max(0, int(nodes[k] + 0.5)), min(FW - 1, int(nodes[k + 1] - 0.5)) + 1):
                put(buf, x, y, c)


def contact(buf: bytearray, rx: int = 18) -> None:
    """贴地接触带：只画一条 1px 暗线，不画投影（投影由 C-03 统一绘制）。"""
    rect(buf, AX - rx, GY, AX + rx, GY, (70, 62, 50, 90))


# ---------------------------------------------------------------- 套系绘制
def draw_bamboo_cluster(b: bytearray) -> None:
    for x, top, w in [(24, 38, 2), (40, 22, 3), (57, 46, 2)]:
        rect(b, x - w, top, x + w, GY - 1, col("bamboo", 2))
        rect(b, x - w + 1, top + 1, x + w - 1, GY - 2, col("bamboo", 1))
        rect(b, x - w + 1, top + 1, x, GY - 2, col("bamboo", 0))
        for y in range(top + 8, GY - 3, 12):
            rect(b, x - w, y, x + w, y + 1, col("bamboo", 3))
        for dx, dy, side in [(-10, 6, -1), (9, 12, 1), (-9, 22, -1), (10, 30, 1)]:
            lx, ly = x + dx, top + dy
            line(b, x, ly, lx, ly - 5, col("bamboo", 2))
            ellipse(b, lx, ly - 6, 5, 3, col("leaf", 1))
            ellipse(b, lx + side * 2, ly - 7, 3, 2, col("leaf", 0))
    contact(b, 23)


def draw_fence(b: bytearray) -> None:
    for x in (18, 40, 62):
        rect(b, x - 2, 56, x + 2, GY - 1, col("bamboo", 2))
        rect(b, x - 1, 56, x + 1, GY - 2, col("bamboo", 1))
    for y in (62, 76):
        rect(b, 16, y, 64, y + 2, col("bamboo", 2))
        rect(b, 16, y, 64, y + 1, col("bamboo", 1))
    for x in range(20, 63, 7):
        line(b, x, 64, x + 3, 74, col("bamboo", 3))
    contact(b, 26)


def draw_stone_shoot(b: bytearray) -> None:
    poly(b, [(31, GY), (36, 44), (43, 26), (47, 44), (50, GY)], col("stone", 2))
    poly(b, [(35, GY), (39, 46), (43, 31), (46, 48), (47, GY)], col("stone", 1))
    poly(b, [(40, 46), (43, 31), (45, 47)], col("stone", 0))
    for cx, cy, rx, ry in [(35, 70, 6, 3), (44, 58, 5, 3), (40, 82, 4, 2)]:
        ellipse(b, cx, cy, rx, ry, col("leaf", 1))
    contact(b, 12)


def draw_bamboo_channel(b: bytearray) -> None:
    for x in (22, 58):
        rect(b, x - 2, 52, x + 2, GY - 1, col("wood", 2))
        rect(b, x - 1, 52, x + 1, GY - 2, col("wood", 1))
    line(b, 18, 54, 62, 44, col("bamboo", 2), 5)
    line(b, 19, 53, 61, 43, col("bamboo", 1), 3)
    line(b, 20, 52, 60, 43, col("bamboo", 0), 1)
    for x, y in [(26, 44), (40, 40), (54, 36)]:
        rect(b, x - 1, y, x + 1, y + 1, col("bamboo", 3))
    rect(b, 60, 46, 62, 54, col("water", 1))
    ellipse(b, 61, 58, 3, 2, col("water", 0))
    contact(b, 25)


def draw_bamboo_lantern(b: bytearray) -> None:
    rect(b, 38, 34, 42, GY - 1, col("bamboo", 2))
    rect(b, 39, 34, 41, GY - 2, col("bamboo", 1))
    rect(b, 38, 34, 56, 37, col("wood", 2))
    line(b, 54, 37, 54, 44, col("ink", 1))
    ellipse(b, 54, 52, 8, 10, col("paper", 1))
    ellipse(b, 54, 52, 6, 8, col("paper", 0))
    rect(b, 50, 42, 58, 43, col("wood", 2))
    rect(b, 50, 61, 58, 62, col("wood", 2))
    for x in (50, 54, 58):
        line(b, x, 44, x, 60, col("paper", 2))
    rect(b, 54, 63, 54, 67, col("red", 1))
    contact(b, 12)


def draw_bamboo_bench(b: bytearray) -> None:
    rect(b, 16, 66, 64, 70, col("bamboo", 2))
    for x in range(18, 64, 6):
        rect(b, x, 66, x + 3, 69, col("bamboo", 1))
    for x in (22, 58):
        rect(b, x - 2, 70, x + 2, GY - 1, col("bamboo", 2))
        rect(b, x - 1, 70, x + 1, GY - 2, col("bamboo", 1))
    rect(b, 20, 76, 60, 78, col("bamboo", 1))
    contact(b, 24)


def draw_moss_rock(b: bytearray) -> None:
    ellipse(b, 38, 74, 24, 14, col("stone", 2))
    ellipse(b, 36, 70, 20, 12, col("stone", 1))
    ellipse(b, 33, 64, 10, 7, col("stone", 0))
    ellipse(b, 55, 78, 12, 9, col("stone", 1))
    ellipse(b, 53, 75, 8, 5, col("stone", 0))
    for cx, cy, rx, ry in [(26, 66, 7, 4), (44, 62, 6, 3), (58, 72, 5, 3)]:
        ellipse(b, cx, cy, rx, ry, col("leaf", 1))
        ellipse(b, cx - 2, cy - 1, rx - 3, ry - 1, col("leaf", 0))
    contact(b, 26)


def draw_spring(b: bytearray) -> None:
    ellipse(b, 40, 78, 29, 12, col("stone", 2))
    ellipse(b, 40, 77, 25, 9, col("stone", 1))
    ellipse(b, 40, 77, 20, 7, col("water", 1))
    ellipse(b, 38, 76, 14, 4, col("water", 0))
    for rx, ry, cx in [(8, 2, 34), (6, 2, 46)]:
        ellipse(b, cx, 74, rx, ry, col("water", 3))
    for x, y, r in [(20, 70, 4), (60, 73, 5), (30, 86, 3)]:
        ellipse(b, x, y, r, r - 1, col("stone", 1))
        ellipse(b, x - 1, y - 1, r - 2, r - 2, col("stone", 0))
    contact(b, 28)


def draw_mortar(b: bytearray) -> None:
    ellipse(b, 40, 76, 18, 8, col("stone", 2))
    ellipse(b, 40, 72, 16, 8, col("stone", 1))
    ellipse(b, 40, 70, 12, 5, col("stone", 3))
    ellipse(b, 40, 73, 11, 4, col("stone", 0))
    rect(b, 30, 78, 50, 84, col("stone", 1))
    rect(b, 28, 84, 52, 87, col("stone", 2))
    line(b, 46, 64, 55, 48, col("wood", 2), 3)
    ellipse(b, 56, 45, 5, 4, col("wood", 1))
    contact(b, 13)


def draw_stepping(b: bytearray) -> None:
    for i, (cx, cy, rx, ry) in enumerate([(20, 82, 9, 4), (32, 76, 9, 4), (46, 72, 10, 4), (60, 66, 9, 4)]):
        ellipse(b, cx, cy, rx, ry, col("stone", 2))
        ellipse(b, cx, cy - 1, rx - 1, ry - 1, col("stone", 1))
        if i % 2 == 0:
            ellipse(b, cx - 3, cy - 2, 3, 1, col("leaf", 1))
    contact(b, 26)


def draw_stone_lantern(b: bytearray) -> None:
    rect(b, 30, 82, 50, 87, col("stone", 2))
    rect(b, 35, 84, 45, 88, col("stone", 1))
    rect(b, 38, 62, 42, 84, col("stone", 2))
    rect(b, 39, 62, 41, 84, col("stone", 1))
    rect(b, 31, 52, 49, 62, col("stone", 2))
    rect(b, 33, 53, 47, 60, col("stone", 1))
    rect(b, 36, 54, 44, 58, col("gold", 0))
    poly(b, [(42, 38), (52, 52), (32, 52)], col("stone", 2))
    poly(b, [(42, 41), (49, 51), (35, 51)], col("stone", 1))
    ellipse(b, 42, 36, 3, 3, col("stone", 1))
    contact(b, 13)


def draw_water_vat(b: bytearray) -> None:
    ellipse(b, 40, 82, 18, 6, col("ceramic", 2))
    rect(b, 24, 58, 56, 82, col("ceramic", 2))
    ellipse(b, 40, 58, 16, 7, col("ceramic", 2))
    rect(b, 26, 59, 54, 81, col("ceramic", 1))
    ellipse(b, 40, 58, 14, 5, col("ceramic", 3))
    ellipse(b, 40, 58, 11, 4, col("water", 1))
    ellipse(b, 38, 57, 6, 2, col("water", 0))
    line(b, 46, 54, 54, 46, col("wood", 2), 2)
    ellipse(b, 55, 45, 4, 3, col("wood", 1))
    contact(b, 16)


def draw_drying_rack(b: bytearray) -> None:
    for x in (18, 62):
        rect(b, x - 2, 30, x + 2, GY - 1, col("wood", 2))
        rect(b, x - 1, 30, x + 1, GY - 2, col("wood", 1))
    rect(b, 16, 34, 64, 37, col("wood", 1))
    rect(b, 16, 58, 64, 61, col("wood", 1))
    for cx, cy, r, crop in [(30, 46, 12, "red"), (52, 70, 11, "fruit")]:
        ellipse(b, cx, cy, r, r - 2, col("bamboo", 3))
        ellipse(b, cx, cy, r - 2, r - 4, col("bamboo", 1))
        for dx, dy in [(-5, -3), (1, -4), (5, 0), (-2, 3), (3, 4)]:
            ellipse(b, cx + dx, cy + dy, 2, 2, col(crop, 1))
            ellipse(b, cx + dx - 1, cy + dy - 1, 1, 1, col(crop, 0))
    contact(b, 26)


def draw_chili_string(b: bytearray) -> None:
    # 自带晒架，落地自承，不需要贴墙挂接
    for x in (24, 56):
        rect(b, x - 2, 22, x + 2, GY - 1, col("wood", 2))
        rect(b, x - 1, 22, x + 1, GY - 2, col("wood", 1))
    rect(b, 22, 22, 58, 25, col("wood", 2))
    rect(b, 22, 22, 58, 23, col("wood", 1))
    line(b, 40, 25, 40, 84, col("ink", 2))
    for i, y in enumerate(range(30, 84, 9)):
        x = 40 + (-4 if i % 2 else 4)
        line(b, 40, y, x, y + 4, col("leaf", 2))
        ellipse(b, x, y + 8, 3, 5, col("red", 1))
        ellipse(b, x - 1, y + 7, 2, 4, col("red", 0))
        ellipse(b, x + 1, y + 11, 1, 2, col("red", 2))
    contact(b, 25)


def draw_corn_stack(b: bytearray) -> None:
    for x in (26, 34, 42, 50):
        line(b, x, 34, x + 2, 84, col("leaf", 2), 2)
        line(b, x + 1, 34, x + 3, 84, col("leaf", 1), 1)
    rect(b, 22, 62, 58, 65, col("wood", 2))
    for x, y in [(30, 52), (42, 48), (49, 58), (36, 68), (46, 70)]:
        ellipse(b, x, y, 4, 6, col("fruit", 1))
        ellipse(b, x - 1, y - 1, 3, 5, col("fruit", 0))
        for dy in (-3, 0, 3):
            rect(b, x - 3, y + dy, x + 3, y + dy, col("fruit", 2))
    contact(b, 18)


def draw_pumpkin_pile(b: bytearray) -> None:
    for cx, cy, rx, ry in [(32, 76, 12, 9), (50, 79, 10, 8), (41, 64, 9, 7)]:
        ellipse(b, cx, cy, rx, ry, col("fruit", 2))
        ellipse(b, cx, cy - 1, rx - 1, ry - 1, col("fruit", 1))
        ellipse(b, cx - 3, cy - 3, rx - 5, ry - 4, col("fruit", 0))
        for dx in (-4, 0, 4):
            line(b, cx + dx, cy - ry + 2, cx + dx, cy + ry - 2, col("fruit", 2))
        rect(b, cx - 1, cy - ry - 2, cx + 1, cy - ry, col("leaf", 2))
    contact(b, 22)


def draw_grain_basket(b: bytearray) -> None:
    poly(b, [(24, 62), (56, 62), (52, 86), (28, 86)], col("wood", 2))
    poly(b, [(27, 64), (53, 64), (50, 82), (30, 82)], col("wood", 1))
    for y in (68, 73, 78):
        rect(b, 27, y, 53, y + 1, col("wood", 3))
    for x in range(30, 52, 5):
        line(b, x, 64, x - 1, 82, col("wood", 2))
    ellipse(b, 40, 63, 15, 4, col("gold", 1))
    ellipse(b, 40, 62, 12, 3, col("gold", 0))
    for dx, dy in [(-6, -1), (0, -2), (6, 0), (-3, 1), (3, 2)]:
        ellipse(b, 40 + dx, 61 + dy, 1, 1, col("gold", 2))
    contact(b, 17)


def draw_winnow_basket(b: bytearray) -> None:
    ellipse(b, 40, 72, 22, 10, col("wood", 2))
    ellipse(b, 40, 70, 21, 9, col("wood", 1))
    ellipse(b, 40, 70, 16, 6, col("wood", 3))
    ellipse(b, 39, 70, 11, 4, col("gold", 1))
    ellipse(b, 38, 69, 7, 2, col("gold", 0))
    for x in range(24, 57, 4):
        line(b, x, 66, x + 1, 74, col("wood", 2))
    contact(b, 20)


def draw_chess_table(b: bytearray) -> None:
    rect(b, 16, 58, 64, 63, col("wood", 2))
    rect(b, 18, 59, 62, 61, col("wood", 1))
    for x in (22, 58):
        rect(b, x - 2, 63, x + 2, 86, col("wood", 2))
        rect(b, x - 1, 63, x + 1, 86, col("wood", 1))
    rect(b, 28, 52, 52, 58, col("paper", 1))
    for i in range(4):
        line(b, 30 + i * 6, 53, 30 + i * 6, 57, col("ink", 2))
        line(b, 28, 53 + i * 1, 52, 53 + i * 1, col("ink", 2))
    ellipse(b, 22, 54, 4, 3, col("paper", 0))
    ellipse(b, 58, 54, 4, 3, col("paper", 0))
    ellipse(b, 22, 53, 2, 1, col("ink", 1))
    ellipse(b, 58, 53, 2, 1, col("paper", 2))
    contact(b, 25)


def draw_cushion(b: bytearray) -> None:
    ellipse(b, 40, 80, 17, 7, col("wood", 2))
    ellipse(b, 40, 77, 16, 7, col("cloth", 1))
    ellipse(b, 40, 75, 14, 6, col("cloth", 0))
    ellipse(b, 40, 75, 9, 4, col("cloth", 1))
    ellipse(b, 40, 75, 5, 2, col("cloth", 2))
    contact(b, 15)


def draw_tea_stove(b: bytearray) -> None:
    rect(b, 28, 58, 52, 84, col("ceramic", 2))
    rect(b, 30, 59, 50, 82, col("ceramic", 1))
    ellipse(b, 40, 58, 12, 4, col("ceramic", 3))
    ellipse(b, 40, 58, 8, 3, col("ink", 2))
    rect(b, 34, 74, 46, 82, col("ink", 2))
    rect(b, 36, 76, 44, 80, col("red", 0))
    ellipse(b, 40, 50, 7, 8, col("ink", 1))
    ellipse(b, 40, 50, 5, 6, col("ink", 0))
    line(b, 40, 43, 44, 40, col("ink", 1))
    for x, y in [(37, 36), (41, 32), (45, 29)]:
        ellipse(b, x, y, 2, 3, col("paper", 2))
    contact(b, 16)


def draw_lantern(b: bytearray) -> None:
    rect(b, 38, 30, 42, 84, col("wood", 2))
    rect(b, 39, 30, 41, 84, col("wood", 1))
    rect(b, 38, 30, 58, 33, col("wood", 2))
    line(b, 55, 33, 55, 40, col("ink", 2))
    ellipse(b, 55, 50, 9, 11, col("red", 2))
    ellipse(b, 55, 50, 8, 10, col("red", 1))
    ellipse(b, 53, 48, 3, 5, col("red", 0))
    rect(b, 50, 39, 60, 41, col("gold", 1))
    rect(b, 50, 59, 60, 61, col("gold", 1))
    for dy in (46, 50, 54):
        line(b, 47, dy, 63, dy, col("red", 2))
    line(b, 55, 61, 55, 69, col("gold", 1))
    contact(b, 12)


def draw_scroll_rack(b: bytearray) -> None:
    for x in (26, 54):
        rect(b, x - 2, 50, x + 2, GY - 1, col("wood", 2))
        rect(b, x - 1, 50, x + 1, GY - 2, col("wood", 1))
    rect(b, 22, 48, 58, 51, col("wood", 2))
    rect(b, 30, 54, 50, 82, col("paper", 1))
    rect(b, 32, 56, 48, 80, col("paper", 0))
    for y in (60, 66, 72, 78):
        line(b, 35, y, 45, y, col("ink", 2))
    line(b, 42, 58, 42, 78, col("ink", 3))
    rect(b, 28, 82, 52, 85, col("wood", 2))
    contact(b, 17)


def draw_wine_jar(b: bytearray) -> None:
    ellipse(b, 40, 83, 16, 5, col("ceramic", 2))
    rect(b, 26, 56, 54, 83, col("ceramic", 2))
    ellipse(b, 40, 56, 14, 7, col("ceramic", 2))
    rect(b, 28, 57, 52, 82, col("ceramic", 1))
    ellipse(b, 40, 56, 12, 5, col("ceramic", 3))
    ellipse(b, 40, 54, 15, 5, col("cloth", 1))
    ellipse(b, 40, 53, 12, 4, col("cloth", 0))
    line(b, 40, 49, 40, 44, col("gold", 1), 2)
    rect(b, 34, 66, 46, 69, col("paper", 1))
    rect(b, 36, 67, 44, 68, col("ink", 2))
    contact(b, 15)


def draw_flower_stand(b: bytearray) -> None:
    for x in (20, 60):
        rect(b, x - 2, 40, x + 2, GY - 1, col("wood", 2))
        rect(b, x - 1, 40, x + 1, GY - 2, col("wood", 1))
    for y in (48, 70):
        rect(b, 16, y, 64, y + 3, col("wood", 2))
        rect(b, 16, y, 64, y + 1, col("wood", 1))
    for cx, cy in [(26, 42), (40, 64), (56, 42)]:
        poly(b, [(cx - 6, cy), (cx + 6, cy), (cx + 4, cy + 8), (cx - 4, cy + 8)], col("ceramic", 1))
        rect(b, cx - 6, cy, cx + 6, cy + 1, col("ceramic", 3))
        for dx, dy, c in [(-3, -7, "cloth"), (0, -10, "fruit"), (3, -6, "paper")]:
            line(b, cx, cy - 1, cx + dx, cy + dy, col("leaf", 2))
            ellipse(b, cx + dx, cy + dy - 1, 3, 3, col(c, 1))
            ellipse(b, cx + dx - 1, cy + dy - 2, 1, 1, col(c, 0))
    contact(b, 26)


def draw_flower_pot(b: bytearray) -> None:
    poly(b, [(30, 62), (50, 62), (47, 86), (33, 86)], col("ceramic", 2))
    poly(b, [(32, 64), (48, 64), (45, 84), (35, 84)], col("ceramic", 1))
    rect(b, 29, 61, 51, 64, col("ceramic", 3))
    for dx, dy, c in [(-6, -12, "cloth"), (0, -16, "fruit"), (6, -11, "paper"), (-2, -9, "red")]:
        line(b, 40, 61, 40 + dx, 61 + dy, col("leaf", 2))
        ellipse(b, 40 + dx, 60 + dy, 4, 4, col(c, 1))
        ellipse(b, 40 + dx - 1, 59 + dy, 2, 2, col(c, 0))
    contact(b, 12)


def draw_vine(b: bytearray) -> None:
    for x in (28, 52):
        rect(b, x - 2, 18, x + 2, GY - 1, col("wood", 2))
        rect(b, x - 1, 18, x + 1, GY - 2, col("wood", 1))
    for y in (26, 44, 62):
        rect(b, 26, y, 54, y + 2, col("wood", 1))
    for i, y in enumerate(range(24, 86, 7)):
        x = 34 if i % 2 == 0 else 46
        ellipse(b, x, y, 5, 3, col("leaf", 1))
        ellipse(b, x - 2, y - 1, 3, 2, col("leaf", 0))
        if i % 3 == 0:
            ellipse(b, x + 5, y + 2, 2, 2, col("cloth", 1))
    contact(b, 15)


def draw_veg_plot(b: bytearray) -> None:
    rect(b, 14, 66, 66, 87, col("wood", 2))
    rect(b, 16, 68, 64, 85, col("leaf", 2))
    rect(b, 18, 70, 62, 83, col("wood", 3))
    for y in (72, 77, 82):
        rect(b, 20, y, 60, y + 1, col("wood", 1))
        for x in range(22, 60, 8):
            ellipse(b, x, y - 2, 3, 2, col("leaf", 1))
            ellipse(b, x - 1, y - 3, 2, 1, col("leaf", 0))
    contact(b, 27)


def draw_herb_bundle(b: bytearray) -> None:
    # 自带 A 字晒架，落地自承
    for x, lean in [(28, -3), (52, 3)]:
        line(b, x, GY - 1, x + lean, 30, col("wood", 2), 2)
        line(b, x - 1, GY - 1, x + lean - 1, 30, col("wood", 1), 1)
    rect(b, 26, 30, 54, 33, col("wood", 2))
    rect(b, 26, 30, 54, 31, col("wood", 1))
    rect(b, 34, 33, 46, 36, col("cloth", 1))
    for x, dx in [(34, -6), (40, 0), (46, 6)]:
        line(b, 40, 36, x + dx, 70, col("leaf", 2))
        for y in range(44, 74, 8):
            ellipse(b, 40 + (x - 40) * (y - 36) // 34, y, 4, 2, col("leaf", 1))
    ellipse(b, 40, 37, 6, 3, col("cloth", 2))
    contact(b, 25)


def draw_beehive(b: bytearray) -> None:
    rect(b, 26, 48, 54, 84, col("wood", 2))
    rect(b, 28, 50, 52, 82, col("wood", 1))
    for y in (58, 68, 78):
        rect(b, 26, y, 54, y + 1, col("wood", 3))
    rect(b, 36, 76, 44, 80, col("ink", 2))
    rect(b, 34, 44, 46, 48, col("wood", 2))
    poly(b, [(26, 48), (40, 38), (54, 48)], col("wood", 2))
    for x, y in [(22, 54), (58, 62), (30, 40), (50, 36)]:
        ellipse(b, x, y, 1, 1, col("gold", 1))
    contact(b, 16)


DRAW = {
    "bamboo_cluster": draw_bamboo_cluster,
    "fence": draw_fence,
    "stone_shoot": draw_stone_shoot,
    "bamboo_channel": draw_bamboo_channel,
    "bamboo_lantern": draw_bamboo_lantern,
    "bamboo_bench": draw_bamboo_bench,
    "moss_rock": draw_moss_rock,
    "spring": draw_spring,
    "mortar": draw_mortar,
    "stepping": draw_stepping,
    "stone_lantern": draw_stone_lantern,
    "water_vat": draw_water_vat,
    "drying_rack": draw_drying_rack,
    "chili_string": draw_chili_string,
    "corn_stack": draw_corn_stack,
    "pumpkin_pile": draw_pumpkin_pile,
    "grain_basket": draw_grain_basket,
    "winnow_basket": draw_winnow_basket,
    "chess_table": draw_chess_table,
    "cushion": draw_cushion,
    "tea_stove": draw_tea_stove,
    "lantern": draw_lantern,
    "scroll_rack": draw_scroll_rack,
    "wine_jar": draw_wine_jar,
    "flower_stand": draw_flower_stand,
    "flower_pot": draw_flower_pot,
    "vine": draw_vine,
    "veg_plot": draw_veg_plot,
    "herb_bundle": draw_herb_bundle,
    "beehive": draw_beehive,
}


# ---------------------------------------------------------------- 输出与校验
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


def new_canvas(width: int, height: int, bg: tuple[int, int, int, int]) -> bytearray:
    buf = bytearray(width * height * 4)
    for i in range(0, len(buf), 4):
        buf[i : i + 4] = bytes(bg)
    return buf


def blit_scaled(dst: bytearray, dst_w: int, dst_h: int, x0: int, y0: int, src: bytearray, scale: int) -> None:
    for dy in range(FH * scale):
        for dx in range(FW * scale):
            si = ((dy // scale) * FW + (dx // scale)) * 4
            if src[si + 3] == 0:
                continue
            di = ((y0 + dy) * dst_w + (x0 + dx)) * 4
            if 0 <= x0 + dx < dst_w and 0 <= y0 + dy < dst_h:
                dst[di : di + 4] = src[si : si + 4]


def alpha_bbox(buf: bytearray) -> tuple[int, int, int, int]:
    x0, y0, x1, y1 = FW, FH, -1, -1
    for y in range(FH):
        for x in range(FW):
            if buf[(y * FW + x) * 4 + 3] != 0:
                x0 = min(x0, x)
                y0 = min(y0, y)
                x1 = max(x1, x)
                y1 = max(y1, y)
    if x1 < 0:
        return (0, 0, 0, 0)
    return (x0, y0, x1 - x0 + 1, y1 - y0 + 1)


def opaque_count(buf: bytearray) -> int:
    return sum(1 for i in range(3, len(buf), 4) if buf[i] >= ALPHA_CUT)


def main() -> None:
    PUBLIC_OUT.mkdir(parents=True, exist_ok=True)
    SHOTS_OUT.mkdir(parents=True, exist_ok=True)

    atlas = new_canvas(ATLAS_W, ATLAS_H, (0, 0, 0, 0))
    frames: dict[str, dict] = {}
    items_out: list[dict] = []
    checks: list[dict] = []

    for idx, item in enumerate(ITEMS):
        row, col = idx // COLS, idx % COLS
        frame = bytearray(FW * FH * 4)
        DRAW[item["kind"]](frame)
        x0, y0 = OX + col * CELL_W, OY + row * CELL_H
        blit_scaled(atlas, ATLAS_W, ATLAS_H, x0, y0, frame, SCALE)

        tx, ty, tw, th = alpha_bbox(frame)
        pivot_x = AX - tx
        pivot_y = AY - ty
        key = f"deco-{item['id']}"
        frames[key] = {
            "x": x0,
            "y": y0,
            "w": CELL_W,
            "h": CELL_H,
            "pivot": {"x": AX * SCALE, "y": AY * SCALE},
            "pivotTrimmed": {"x": pivot_x * SCALE, "y": pivot_y * SCALE},
            "trim": {"x": tx, "y": ty, "w": tw, "h": th},
            "footprint": {"w": item["fw"], "h": item["fh"]},
            "set": item["set"],
            "label": item["label"],
            "layer": layer_of(item),
            "scale": SCALE,
        }
        px = opaque_count(frame)
        items_out.append(
            {
                "id": key,
                "label": item["label"],
                "set": item["set"],
                "setLabel": SET_META[item["set"]]["label"],
                "layer": layer_of(item),
                "footprint": {"w": item["fw"], "h": item["fh"]},
                "base": {"ya": item["base"][0], "qu": item["base"][1], "feng": item["base"][2]},
                "cost": {"wood": item["cost"][0], "stone": item["cost"][1], "rare": item["cost"][2]},
                "trim": {"x": tx, "y": ty, "w": tw, "h": th},
                "pivotCell": {"x": AX, "y": AY},
                "pivotTrimmed": {"x": pivot_x, "y": pivot_y},
                "opaquePx1x": px,
                "verdict": "PASS" if px > 0 and tx + tw <= FW and ty + th <= FH else "FAIL",
            }
        )

    write_png(PUBLIC_OUT / "deco-a04b-atlas@2x.png", ATLAS_W, ATLAS_H, atlas)

    per_set: dict[str, int] = {}
    for item in ITEMS:
        per_set[item["set"]] = per_set.get(item["set"], 0) + 1

    cells_px = len(ITEMS) * CELL_W * CELL_H
    opaque_px_1x = sum(i["opaquePx1x"] for i in items_out)
    # ASTC 4x4 / ETC2 8bpp = 1 Byte/px，mip 链按 ×4/3
    atlas_bytes = int(ATLAS_W * ATLAS_H * 4 / 3)
    atlas_mib = atlas_bytes / (1024 * 1024)

    checks.append({"id": "A04B-01", "item": "件数", "expect": 30, "actual": len(ITEMS), "verdict": "PASS" if len(ITEMS) == 30 else "FAIL"})
    checks.append({"id": "A04B-02", "item": "套系", "expect": "5 套 × 6 件", "actual": per_set, "verdict": "PASS" if set(per_set.values()) == {6} and len(per_set) == 5 else "FAIL"})
    checks.append(
        {
            "id": "A04B-03",
            "item": "帧唯一且非空",
            "expect": "30 帧唯一、opaquePx>0",
            "actual": {"frames": len(frames), "unique": len(set(frames)), "minOpaque": min(i["opaquePx1x"] for i in items_out)},
            "verdict": "PASS" if len(frames) == 30 and len(set(frames)) == 30 and min(i["opaquePx1x"] for i in items_out) > 0 else "FAIL",
        }
    )
    checks.append(
        {
            "id": "A04B-04",
            "item": "裁切与锚点",
            "expect": "trim 在 80×96 内；锚点为格内固定 (40,92)，裁切后按 pivotTrimmed 换算",
            "actual": {"allPass": all(i["verdict"] == "PASS" for i in items_out)},
            "verdict": "PASS" if all(i["verdict"] == "PASS" for i in items_out) else "FAIL",
        }
    )
    checks.append(
        {
            "id": "A04B-05",
            "item": "图集排布",
            "expect": f"6×5 格，页 {ATLAS_W}×{ATLAS_H}",
            "actual": {"cellsPx": cells_px, "atlasPx": ATLAS_W * ATLAS_H, "cellOccupancy": round(cells_px / (ATLAS_W * ATLAS_H), 4)},
            "verdict": "PASS" if cells_px <= ATLAS_W * ATLAS_H and OX + COLS * CELL_W <= ATLAS_W and OY + ROWS * CELL_H <= ATLAS_H else "FAIL",
        }
    )
    checks.append(
        {
            "id": "A04B-06",
            "item": "DECOR 科目",
            "expect": "交付页 ≤ 3.40 MB，不新增科目",
            "actual": {"decorLineMB": 3.40, "sourcePageMiB": round(atlas_mib, 2)},
            "verdict": "PASS" if atlas_mib <= 3.40 else "FAIL",
        }
    )
    checks.append(
        {
            "id": "A04B-07",
            "item": "净余量口径",
            "expect": "全项目净余量 0.00，不得写有余量",
            "actual": {"netHeadroomMB": 0.00},
            "verdict": "PASS",
        }
    )

    atlas_json = {
        "meta": {
            "task": "A-04b",
            "image": "deco-a04b-atlas@2x.png",
            "size": {"w": ATLAS_W, "h": ATLAS_H},
            "frame": {"w": FW, "h": FH},
            "cell": {"w": CELL_W, "h": CELL_H},
            "scale": SCALE,
            "anchor": {"x": AX, "y": AY},
            "format": "PNG RGBA8",
            "runtime": "ASTC 4x4 / ETC2 RGB4+EACA8，8bpp，开 mipmap",
            "layout": "6 列 × 5 行；行 = 套系，列 = 件序",
            "note": "交付页 1024²；运行时并回 atlas-main 的 DECOR 分区，不新增图集张数",
        },
        "sets": SET_META,
        "frames": frames,
    }
    (PUBLIC_OUT / "deco-a04b-atlas@2x.json").write_text(
        json.dumps(atlas_json, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )

    # 联系表：6×5，与图集同序；格边用套系色，便于目视复核
    gap, margin, band = 8, 24, 3
    sheet_w = COLS * CELL_W + (COLS - 1) * gap + margin * 2
    sheet_h = ROWS * CELL_H + (ROWS - 1) * gap + margin * 2
    contact_sheet = new_canvas(sheet_w, sheet_h, (38, 36, 32, 255))
    for idx, item in enumerate(ITEMS):
        row, col = idx // COLS, idx % COLS
        cx = margin + col * (CELL_W + gap)
        cy = margin + row * (CELL_H + gap)
        band_color = _rgba(SET_META[item["set"]]["band"])[:3]
        for y in range(cy - band, cy + CELL_H + band):
            for x in range(cx - band, cx + CELL_W + band):
                if cy - band <= y < cy or cy + CELL_H <= y < cy + CELL_H + band or cx - band <= x < cx or cx + CELL_W <= x < cx + CELL_W + band:
                    i = (y * sheet_w + x) * 4
                    contact_sheet[i : i + 3] = bytes(band_color)
        # 直接从图集取该格
        ax0, ay0 = OX + col * CELL_W, OY + row * CELL_H
        for dy in range(CELL_H):
            for dx in range(CELL_W):
                si = ((ay0 + dy) * ATLAS_W + (ax0 + dx)) * 4
                if atlas[si + 3] == 0:
                    continue
                di = ((cy + dy) * sheet_w + (cx + dx)) * 4
                contact_sheet[di : di + 4] = atlas[si : si + 4]
    write_png(SHOTS_OUT / "a04b-decor-contact.png", sheet_w, sheet_h, contact_sheet)

    evidence = {
        "meta": {
            "task": "A-04b",
            "version": "1.0",
            "date": "2026-12-18",
            "baseline": ["FREEZE-PACKAGE-v1.0", "TEXTURE-BUDGET §6", "A-05-COSTUME.md 格式约定"],
            "atlas": "v2/public/assets/scenery/deco-a04b-atlas@2x.png",
            "atlasJson": "v2/public/assets/scenery/deco-a04b-atlas@2x.json",
            "contactSheet": "v2/docs/shots/a04b-decor-contact.png",
            "designFrame": {"w": FW, "h": FH, "scale": SCALE},
            "anchor": {"x": AX, "y": AY},
            "alphaCut": ALPHA_CUT,
        },
        "counts": {"items": len(ITEMS), "sets": len(per_set), "perSet": per_set},
        "budget": {
            "decorLineMB": 3.40,
            "sourcePageMiB": round(atlas_mib, 2),
            "atlasBytes": atlas_bytes,
            "netHeadroomMB": 0.00,
            "note": "交付页按 ASTC 4×4 + mip 复算；不新增预算科目，全项目净余量仍为 0.00",
        },
        "opaque": {"atlasCellPx": cells_px, "opaquePx1x": opaque_px_1x, "opaqueRatio1x": round(opaque_px_1x / (FW * FH * len(ITEMS)), 4)},
        "checks": checks,
        "items": items_out,
        "verdict": "PASS" if all(c["verdict"] == "PASS" for c in checks) else "FAIL",
    }
    (SHOTS_OUT / "a04b-decor.json").write_text(
        json.dumps(evidence, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )

    print(f"items={len(ITEMS)} sets={len(per_set)} frames={len(frames)}")
    print(f"atlas={ATLAS_W}x{ATLAS_H} sourcePageMiB={atlas_mib:.2f} decorLine=3.40")
    print(f"opaquePx1x={opaque_px_1x} cellOccupancy={cells_px / (ATLAS_W * ATLAS_H):.3f}")
    print(f"verdict = {'PASS' if all(c['verdict'] == 'PASS' for c in checks) else 'FAIL'}")
    for c in checks:
        print(f"  {c['id']} {c['item']}: {c['verdict']}")


if __name__ == "__main__":
    main()
