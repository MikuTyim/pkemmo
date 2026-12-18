#!/usr/bin/env python3
"""把 A-02 / A-04a 交付图集合成为 C-03 运行时可用的 1x 精灵与四态元数据。

数据源是交付图集本身（不是 parts 目录）：
- A-04a world 2048²（78 帧）：6 类建筑分层 + 景致单件；
- A-04a scenery 1024²（10 帧）：5 套景致组合；
- A-02 atlas 2048²（43 帧）：4 类建筑分层；
- 匾额/竖幌：signs/sign_*@1x.png（图集外的独立文字层资产）。

口径：
- 只合成 L10..L13（wall/roof/doorwin/deco），跳过 shadow：渲染层已有统一软投影；
- @2x 是 @1x 的整数最近邻放大，因此先按 @2x 合成，再 NEAREST 降到 1x，无损；
- 裁掉全透明边（trim），锚点换算为「pivot - trim 偏移」，镜像态按 manifest 的 per-state pivot；
- 匾额层单独出 1x PNG、独立锚点，永不随建筑翻转。

只写本仓库：v2/public/assets/buildings/、v2/public/assets/scenery/ 与
v2/src/core/buildArt.generated.ts。
"""

from __future__ import annotations

import argparse
import glob
import json
import os
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
OUT_BUILDINGS = ROOT / "public" / "assets" / "buildings"
OUT_SCENERY = ROOT / "public" / "assets" / "scenery"
OUT_TS = ROOT / "src" / "core" / "buildArt.generated.ts"

STATE_ORDER = ("nw", "ne", "nw_m", "ne_m")
SKIP_PARTS = {"shadow"}
# 交付套系 id → C-03 DecorSetId
SET_MAP = {
    "night_bamboo": "bamboo",
    "moss_spring": "moss",
    "autumn": "autumn",
    "chess_moon": "chess",
    "fence_flower": "flowers",
}


def discover(batch: str) -> Path:
    candidates = glob.glob(
        os.path.join(os.environ.get("TRAE_USER_SHARED_PATH", "/trae/shared"), "*", batch)
    )
    if not candidates:
        raise SystemExit(f"找不到 {batch} 目录，请用 --a04a/--a02 显式指定共享盘路径")
    candidates.sort(key=lambda p: os.path.getmtime(p), reverse=True)
    return Path(candidates[0])


def load_json(path: Path) -> dict:
    with open(path, "r", encoding="utf-8") as fh:
        return json.load(fh)


class Atlas:
    """交付图集：帧可能是 4 元（整幅）或 8 元（trim + ox/oy 还原）。"""

    def __init__(self, root: Path, meta: dict) -> None:
        self.meta = meta
        self.frames: dict[str, list] = meta["frames"]
        self.image = Image.open(root / "atlas" / meta["atlas"]).convert("RGBA")

    def paste_into(self, canvas: Image.Image, name: str) -> None:
        rect = self.frames.get(name)
        if rect is None:
            raise SystemExit(f"图集缺帧：{name}")
        if len(rect) == 8:
            x, y, w, h, ox, oy = rect[:6]
        else:
            x, y, w, h = rect
            ox = oy = 0
        canvas.alpha_composite(self.image.crop((x, y, x + w, y + h)), (int(ox), int(oy)))


def trim(img: Image.Image) -> tuple[Image.Image, int, int]:
    box = img.getbbox()
    if box is None:
        raise SystemExit("trim 空图")
    min_x, min_y, max_x, max_y = box
    return img.crop(box), min_x, min_y


def r2(v: float) -> float:
    return round(float(v) + 0.0, 2)


def compose_building(atlas: Atlas, building: dict, view: str) -> Image.Image:
    c1 = building["canvas_1x"]
    c2 = building["canvas_2x"]
    if c2["w"] != c1["w"] * 2 or c2["h"] != c1["h"] * 2:
        raise SystemExit(f"{building['id']}: canvas_2x 不是 canvas_1x 的 2 倍")
    canvas = Image.new("RGBA", (c2["w"], c2["h"]), (0, 0, 0, 0))
    for layer in sorted(building["layers"], key=lambda l: l["z_index"]):
        if layer["part"] in SKIP_PARTS:
            continue
        atlas.paste_into(canvas, f"{building['id']}_{view}_{layer['part']}")
    out = canvas.resize((c1["w"], c1["h"]), Image.NEAREST)
    if out.getbbox() is None:
        raise SystemExit(f"{building['id']}/{view}: 合成结果全透明")
    return out


def state_pivot(building: dict, state: dict) -> dict:
    """per-state pivot：manifest 显式值优先，否则按画布宽度镜像。"""
    if "pivot_px_1x" in state:
        return state["pivot_px_1x"]
    base = building["pivot_px_1x"]
    width = building["canvas_1x"]["w"]
    x = width - base["x"] if state["flip_x"] else base["x"]
    return {"x": x, "y": base["y"]}


def import_buildings(root: Path, pack: str, out: dict, report: list[str]) -> None:
    manifest = load_json(root / "buildings.json")
    atlas_name = "atlas_a04_world@2x.json" if pack == "A-04a" else "atlas_buildings_a02.json"
    atlas = Atlas(root, load_json(root / "atlas" / atlas_name))
    for building in manifest["buildings"]:
        bid = building["id"]
        trimmed: dict[str, tuple[Image.Image, int, int]] = {}
        for view in ("nw", "ne"):
            img, min_x, min_y = trim(compose_building(atlas, building, view))
            trimmed[view] = (img, min_x, min_y)
            img.save(OUT_BUILDINGS / f"build-{bid}-{view}.png", "PNG", optimize=True)

        states: dict[str, dict] = {}
        for state in building["states"]:
            name = state["state"]
            view = state["asset_view"]
            img, min_x, min_y = trimmed[view]
            pivot = state_pivot(building, state)
            ax = pivot["x"] - min_x
            ay = pivot["y"] - min_y
            if not (-16 <= ax <= img.width + 16 and -16 <= ay <= img.height + 16):
                raise SystemExit(f"{bid}/{name}: 锚点 ({ax},{ay}) 偏离裁剪图 {img.size} 过远")
            anchor = state.get("sign_anchor_px_1x")
            states[name] = {
                "view": view,
                "flipX": bool(state["flip_x"]),
                "ax": r2(ax),
                "ay": r2(ay),
                "signDx": None if anchor is None else r2(anchor["x"] - pivot["x"]),
                "signDy": None if anchor is None else r2(anchor["y"] - pivot["y"]),
            }
        missing = [s for s in STATE_ORDER if s not in states]
        if missing:
            raise SystemExit(f"{bid}: manifest 缺状态 {missing}")

        sign = None
        raw_sign = building.get("sign")
        if raw_sign:
            asset = raw_sign["asset_1x"]
            key = Path(asset).stem.replace("@1x", "").replace("_", "-")
            with Image.open(root / asset) as raw:
                raw = raw.convert("RGBA")
                img, min_x, min_y = trim(raw)
                img.save(OUT_BUILDINGS / f"{key}.png", "PNG", optimize=True)
                kind = "banner" if "banner" in (raw_sign.get("signType") or "") else "plaque"
                sign = {
                    "key": key,
                    "file": f"{key}.png",
                    "w": img.width,
                    "h": img.height,
                    "ax": r2(raw_sign["pivot"]["x"] * raw.width - min_x),
                    "ay": r2(raw_sign["pivot"]["y"] * raw.height - min_y),
                    "text": raw_sign.get("text") or "",
                    "kind": kind,
                }

        width = max(trimmed["nw"][0].width, trimmed["ne"][0].width)
        height = max(trimmed["nw"][0].height, trimmed["ne"][0].height)
        out[bid] = {
            "id": bid,
            "name": building["name"],
            "pack": pack,
            "w": width,
            "h": height,
            "overhangPx": building.get("overhangPx", 0),
            "views": {
                view: {
                    "file": f"build-{bid}-{view}.png",
                    "w": trimmed[view][0].width,
                    "h": trimmed[view][0].height,
                }
                for view in ("nw", "ne")
            },
            "states": states,
            "sign": sign,
        }
        max_w = building.get("maxSpriteWidthPx")
        diff = "" if max_w is None else f" 实测宽 {width} / manifest maxW {max_w}"
        report.append(
            f"  {pack:6s} {bid:8s} {width:3d}×{height:<3d} overhang {out[bid]['overhangPx']:>2}{diff}"
        )


def import_scenery(root: Path, report: list[str]) -> dict:
    manifest = load_json(root / "buildings.json")
    atlas = Atlas(root, load_json(root / "atlas" / "atlas_a04_scenery@2x.json"))
    sets = {s["id"]: s for s in manifest["scenery"]["sets"]}
    out: dict[str, dict] = {}
    for set_id, ours in SET_MAP.items():
        s = sets[set_id]
        c1 = s["canvas_1x"]
        canvas = Image.new("RGBA", (c1["w"] * 2, c1["h"] * 2), (0, 0, 0, 0))
        atlas.paste_into(canvas, f"scn_{set_id}_nw")
        img, min_x, min_y = trim(canvas.resize((c1["w"], c1["h"]), Image.NEAREST))
        img.save(OUT_SCENERY / f"deco-{ours}.png", "PNG", optimize=True)
        out[ours] = {
            "set": ours,
            "name": s["name"],
            "file": f"deco-{ours}.png",
            "fw": s["footprint"]["w"],
            "fh": s["footprint"]["h"],
            "w": img.width,
            "h": img.height,
            "ax": r2(s["pivot_px_1x"]["x"] - min_x),
            "ay": r2(s["pivot_px_1x"]["y"] - min_y),
        }
        report.append(
            f"  A-04a  {ours:8s} {img.width:3d}×{img.height:<3d} {s['footprint']['w']}×{s['footprint']['h']} 格（{s['name']}）"
        )
    return out


def write_ts(buildings: dict, decors: dict) -> None:
    keys: list[str] = []
    for art in buildings.values():
        keys.extend(f"build-{art['id']}-{view}" for view in ("nw", "ne"))
        if art["sign"]:
            keys.append(art["sign"]["key"])
    deco_keys = [f"deco-{d['set']}" for d in decors.values()]
    OUT_TS.write_text(
        "// 由 scripts/import-build-assets.py 生成，勿手改。\n"
        "// 数据源：A-02 atlas / A-04a world+scenery atlas / signs@1x；锚点为 1x 裁剪图像素偏移。\n\n"
        "export interface BuildArtState {\n"
        "  view: 'nw' | 'ne';\n"
        "  flipX: boolean;\n"
        "  ax: number;\n"
        "  ay: number;\n"
        "  signDx: number | null;\n"
        "  signDy: number | null;\n"
        "}\n\n"
        "export interface BuildArtSign {\n"
        "  key: string;\n"
        "  file: string;\n"
        "  w: number;\n"
        "  h: number;\n"
        "  ax: number;\n"
        "  ay: number;\n"
        "  text: string;\n"
        "  kind: 'plaque' | 'banner';\n"
        "}\n\n"
        "export interface BuildArt {\n"
        "  id: string;\n"
        "  name: string;\n"
        "  pack: 'A-02' | 'A-04a';\n"
        "  w: number;\n"
        "  h: number;\n"
        "  overhangPx: number;\n"
        "  views: Record<'nw' | 'ne', { file: string; w: number; h: number }>;\n"
        "  states: Record<'nw' | 'ne' | 'nw_m' | 'ne_m', BuildArtState>;\n"
        "  sign: BuildArtSign | null;\n"
        "}\n\n"
        "export interface DecorArt {\n"
        "  set: string;\n"
        "  name: string;\n"
        "  file: string;\n"
        "  fw: number;\n"
        "  fh: number;\n"
        "  w: number;\n"
        "  h: number;\n"
        "  ax: number;\n"
        "  ay: number;\n"
        "}\n\n"
        f"export const BUILD_ART: Record<string, BuildArt> = {json.dumps(buildings, ensure_ascii=False, indent=2)};\n\n"
        f"export const DECOR_ART: Record<string, DecorArt> = {json.dumps(decors, ensure_ascii=False, indent=2)};\n\n"
        f"export const BUILD_ART_ASSET_KEYS: readonly string[] = {json.dumps(sorted(keys), ensure_ascii=False, indent=2)};\n\n"
        f"export const DECOR_ART_ASSET_KEYS: readonly string[] = {json.dumps(sorted(deco_keys), ensure_ascii=False, indent=2)};\n",
        encoding="utf-8",
    )


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--a04a", type=Path, help="A-04a 目录（含 buildings.json）")
    ap.add_argument("--a02", type=Path, help="A-02 目录（含 buildings.json）")
    args = ap.parse_args()

    a04a = args.a04a or discover("v2-buildings-a04a")
    a02 = args.a02 or discover("v2-buildings-a02")
    OUT_BUILDINGS.mkdir(parents=True, exist_ok=True)
    OUT_SCENERY.mkdir(parents=True, exist_ok=True)

    buildings: dict[str, dict] = {}
    report: list[str] = []
    import_buildings(a02, "A-02", buildings, report)
    import_buildings(a04a, "A-04a", buildings, report)
    decors = import_scenery(a04a, report)
    write_ts(buildings, decors)

    px = sum(a["w"] * a["h"] for a in buildings.values())
    sign_px = sum(a["sign"]["w"] * a["sign"]["h"] for a in buildings.values() if a["sign"])
    dpx = sum(d["w"] * d["h"] for d in decors.values())
    report.append(
        f"合计 建筑 {len(buildings)} 类 {px}px · 匾额 {sign_px}px · 景致 {len(decors)} 套 {dpx}px"
    )
    print("\n".join(report))
    print(f"元数据写入 {OUT_TS}")
    print(f"A-02 根：{a02}\nA-04a 根：{a04a}")


if __name__ == "__main__":
    sys.exit(main())
