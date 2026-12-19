#!/usr/bin/env python3
"""把 A-02 / A-04a 真图交付合成成运行时 1024 单页图集与四态元数据。

数据源（共享盘，只作导入源，不入库）：
- A-02 atlas 2048²（4 类建筑分层） + signs/；
- A-04a world 2048²（6 类建筑分层） + scenery 1024²（5 套景致） + signs/。

产出（入库）：
- public/assets/atlas/buildings@1x.png   1024² 单页合成图集；
- public/assets/atlas/buildings@1x.json  帧表（x/y/w/h/ax/ay）；
- v2/src/core/buildArt.generated.ts      建筑/景致/四态/匾额元数据。

口径：
- 只合成 L10..L13（wall/roof/doorwin/deco），跳过 shadow：渲染层已有统一软投影；
- @2x 是 @1x 的整数最近邻放大，因此先按 @2x 合成，再 NEAREST 降到 1x，无损；
- 裁掉全透明边（trim），锚点换算为「pivot - trim 偏移」；
- 四态锚点优先取 manifest 的 per-state `pivot_px_1x`；缺省时镜像态只做 x' = W − x。
  运行时镜像用 `scaleX = -1`，因此镜像态锚点必须换回未翻转裁剪图坐标：
  `ax = (W − pivot_state.x) − trim_x`。绝不按 `flip_x` 再反推一次（上一批返工坑）。
- 匾额层独立成帧、永不随建筑翻转：`signDx = sign_anchor_state.x − pivot_state.x`，
  镜像态的 sign_anchor 已由 manifest 给出 x' = W − x。
- 只提交这一张 1024 运行页；2048² 交付源页与分层 parts 由 .gitignore 挡住。
"""

from __future__ import annotations

import argparse
import glob
import json
import os
import sys
from pathlib import Path

from PIL import Image

REPO_ROOT = Path(__file__).resolve().parents[2]
OUT_ATLAS = REPO_ROOT / "public" / "assets" / "atlas"
OUT_TS = REPO_ROOT / "v2" / "src" / "core" / "buildArt.generated.ts"

PAGE_SIZE = 1024
PADDING = 1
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
        raise SystemExit(f"找不到 {batch} 目录，请用 --a02/--a04a 显式指定共享盘路径")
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
    """per-state pivot：manifest 显式值优先；缺省时镜像态只做 x' = W − x。"""
    if state.get("pivot_px_1x"):
        return state["pivot_px_1x"]
    base = building["pivot_px_1x"]
    width = building["canvas_1x"]["w"]
    x = width - base["x"] if state["flip_x"] else base["x"]
    return {"x": x, "y": base["y"]}


def render_anchor(building: dict, state: dict, pivot: dict, min_x: float, min_y: float) -> tuple[float, float]:
    """把 per-state pivot 换算成「未翻转裁剪图」里的运行时锚点。

    运行时镜像 = sprite.scaleX = -1：翻转轴落在锚点内容处，所以镜像态的锚点必须
    回到未翻转图坐标，即 (W − pivot_state.x) − trim_x；这等价于 base pivot − trim_x。
    直接把 `pivot_state.x − trim_x` 当锚点会二次镜像，是上一批的返工原因。
    """
    width = building["canvas_1x"]["w"]
    x = width - pivot["x"] if state["flip_x"] else pivot["x"]
    return r2(x - min_x), r2(pivot["y"] - min_y)


def import_buildings(root: Path, pack: str, out: dict, frames: list[dict], report: list[str]) -> None:
    manifest = load_json(root / "buildings.json")
    atlas_name = "atlas_a04_world@2x.json" if pack == "A-04a" else "atlas_buildings_a02.json"
    atlas = Atlas(root, load_json(root / "atlas" / atlas_name))
    for building in manifest["buildings"]:
        bid = building["id"]
        trimmed: dict[str, tuple[Image.Image, int, int]] = {}
        for view in ("nw", "ne"):
            img, min_x, min_y = trim(compose_building(atlas, building, view))
            trimmed[view] = (img, min_x, min_y)
            frames.append(
                {
                    "name": f"build-{bid}-{view}",
                    "image": img,
                    "ax": None,
                    "ay": None,
                }
            )

        states: dict[str, dict] = {}
        for state in building["states"]:
            name = state["state"]
            view = state["asset_view"]
            img, min_x, min_y = trimmed[view]
            pivot = state_pivot(building, state)
            ax, ay = render_anchor(building, state, pivot, min_x, min_y)
            if not (-16 <= ax <= img.width + 16 and -16 <= ay <= img.height + 16):
                raise SystemExit(f"{bid}/{name}: 锚点 ({ax},{ay}) 偏离裁剪图 {img.size} 过远")
            anchor = state.get("sign_anchor_px_1x")
            states[name] = {
                "view": view,
                "flipX": bool(state["flip_x"]),
                "ax": ax,
                "ay": ay,
                "pivotX": r2(pivot["x"]),
                "pivotY": r2(pivot["y"]),
                "signDx": None if anchor is None else r2(anchor["x"] - pivot["x"]),
                "signDy": None if anchor is None else r2(anchor["y"] - pivot["y"]),
            }
        missing = [s for s in STATE_ORDER if s not in states]
        if missing:
            raise SystemExit(f"{bid}: manifest 缺状态 {missing}")

        # 运行时镜像校验：镜像态锚点必须回到未翻转图，否则 scaleX=-1 会横移。
        for view in ("nw", "ne"):
            if states[f"{view}_m"]["ax"] != states[view]["ax"]:
                raise SystemExit(
                    f"{bid}/{view}_m: 镜像锚点 {states[f'{view}_m']['ax']} != 基准 {states[view]['ax']}"
                )
            if states[f"{view}_m"]["pivotX"] != r2(building["canvas_1x"]["w"] - states[view]["pivotX"]):
                raise SystemExit(f"{bid}/{view}_m: 镜像 pivot 不满足 x' = W − x")

        sign = None
        raw_sign = building.get("sign")
        if raw_sign:
            asset = raw_sign["asset_1x"]
            key = Path(asset).stem.replace("@1x", "").replace("_", "-")
            with Image.open(root / asset) as raw:
                raw = raw.convert("RGBA")
                img, min_x, min_y = trim(raw)
                kind = "banner" if "banner" in (raw_sign.get("signType") or "") else "plaque"
                sign = {
                    "key": key,
                    "w": img.width,
                    "h": img.height,
                    "ax": r2(raw_sign["pivot"]["x"] * raw.width - min_x),
                    "ay": r2(raw_sign["pivot"]["y"] * raw.height - min_y),
                    "text": raw_sign.get("text") or "",
                    "kind": kind,
                }
                frames.append({"name": key, "image": img, "ax": sign["ax"], "ay": sign["ay"]})

        width = max(trimmed["nw"][0].width, trimmed["ne"][0].width)
        height = max(trimmed["nw"][0].height, trimmed["ne"][0].height)
        out[bid] = {
            "id": bid,
            "name": building["name"],
            "pack": pack,
            "w": width,
            "h": height,
            "overhangPx": building.get("overhangPx", 0),
            "canvasW": building["canvas_1x"]["w"],
            "canvasH": building["canvas_1x"]["h"],
            "views": {
                view: {
                    "w": trimmed[view][0].width,
                    "h": trimmed[view][0].height,
                    "trimX": trimmed[view][1],
                    "trimY": trimmed[view][2],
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

    # 给建筑帧补上所属视图的锚点（默认取 nw 态；运行时四态会覆盖）
    for item in frames:
        if item["name"].startswith("build-") and item["ax"] is None:
            bid = item["name"][6:].rsplit("-", 1)[0]
            state = out[bid]["states"]["nw" if item["name"].endswith("-nw") else "ne"]
            item["ax"] = state["ax"]
            item["ay"] = state["ay"]


def import_scenery(root: Path, frames: list[dict], report: list[str]) -> dict:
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
        ax = r2(s["pivot_px_1x"]["x"] - min_x)
        ay = r2(s["pivot_px_1x"]["y"] - min_y)
        frames.append({"name": f"deco-{ours}", "image": img, "ax": ax, "ay": ay})
        out[ours] = {
            "set": ours,
            "name": s["name"],
            "fw": s["footprint"]["w"],
            "fh": s["footprint"]["h"],
            "w": img.width,
            "h": img.height,
            "ax": ax,
            "ay": ay,
        }
        report.append(
            f"  A-04a  {ours:8s} {img.width:3d}×{img.height:<3d} {s['footprint']['w']}×{s['footprint']['h']} 格（{s['name']}）"
        )
    return out


def pack_atlas(frames: list[dict]) -> tuple[Image.Image, dict[str, list], int, int]:
    """shelf packing，与运行时 packAtlas 同序（高→宽降序）。"""
    ordered = sorted(frames, key=lambda f: (-f["image"].height, -f["image"].width))
    page = Image.new("RGBA", (PAGE_SIZE, PAGE_SIZE), (0, 0, 0, 0))
    cursor_x = PADDING
    cursor_y = PADDING
    shelf_h = 0
    table: dict[str, list] = {}
    used_px = 0
    for item in ordered:
        img: Image.Image = item["image"]
        w, h = img.size
        if cursor_x + w + PADDING > PAGE_SIZE:
            cursor_x = PADDING
            cursor_y += shelf_h + PADDING
            shelf_h = 0
        if cursor_y + h + PADDING > PAGE_SIZE:
            raise SystemExit(f"1024 图集溢出：{item['name']} {w}×{h} 放不下")
        page.alpha_composite(img, (cursor_x, cursor_y))
        table[item["name"]] = [cursor_x, cursor_y, w, h, r2(item["ax"]), r2(item["ay"])]
        cursor_x += w + PADDING
        shelf_h = max(shelf_h, h)
        used_px += w * h
    used_height = cursor_y + shelf_h + PADDING
    return page, table, used_px, used_height


def write_ts(buildings: dict, decors: dict, atlas: dict) -> None:
    keys: list[str] = []
    for art in buildings.values():
        keys.extend(f"build-{art['id']}-{view}" for view in ("nw", "ne"))
        if art["sign"]:
            keys.append(art["sign"]["key"])
    deco_keys = [f"deco-{d['set']}" for d in decors.values()]
    OUT_TS.write_text(
        "// 由 scripts/import-build-assets.py 生成，勿手改。\n"
        "// 数据源：A-02 atlas / A-04a world+scenery atlas / signs@1x；只产出 1024 运行单页。\n"
        "// 锚点为 1x 裁剪图像素偏移；镜像态锚点已换回未翻转图坐标（运行时 scaleX=-1）。\n\n"
        "export interface BuildArtView {\n"
        "  w: number;\n"
        "  h: number;\n"
        "  trimX: number;\n"
        "  trimY: number;\n"
        "}\n\n"
        "export interface BuildArtState {\n"
        "  view: 'nw' | 'ne';\n"
        "  flipX: boolean;\n"
        "  /** 运行时锚点（未翻转裁剪图坐标） */\n"
        "  ax: number;\n"
        "  ay: number;\n"
        "  /** manifest per-state pivot（画布坐标）；镜像态满足 x' = W − x */\n"
        "  pivotX: number;\n"
        "  pivotY: number;\n"
        "  signDx: number | null;\n"
        "  signDy: number | null;\n"
        "}\n\n"
        "export interface BuildArtSign {\n"
        "  key: string;\n"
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
        "  canvasW: number;\n"
        "  canvasH: number;\n"
        "  views: Record<'nw' | 'ne', BuildArtView>;\n"
        "  states: Record<'nw' | 'ne' | 'nw_m' | 'ne_m', BuildArtState>;\n"
        "  sign: BuildArtSign | null;\n"
        "}\n\n"
        "export interface DecorArt {\n"
        "  set: string;\n"
        "  name: string;\n"
        "  fw: number;\n"
        "  fh: number;\n"
        "  w: number;\n"
        "  h: number;\n"
        "  ax: number;\n"
        "  ay: number;\n"
        "}\n\n"
        "export interface BuildArtAtlasMeta {\n"
        "  image: string;\n"
        "  size: number;\n"
        "  usedHeight: number;\n"
        "  usedPx: number;\n"
        "  pagePx: number;\n"
        "  frameCount: number;\n"
        "}\n\n"
        f"export const BUILD_ART: Record<string, BuildArt> = {json.dumps(buildings, ensure_ascii=False, indent=2)};\n\n"
        f"export const DECOR_ART: Record<string, DecorArt> = {json.dumps(decors, ensure_ascii=False, indent=2)};\n\n"
        f"export const BUILD_ART_ASSET_KEYS: readonly string[] = {json.dumps(sorted(keys), ensure_ascii=False, indent=2)};\n\n"
        f"export const DECOR_ART_ASSET_KEYS: readonly string[] = {json.dumps(sorted(deco_keys), ensure_ascii=False, indent=2)};\n\n"
        f"export const BUILD_ART_ATLAS: BuildArtAtlasMeta = {json.dumps(atlas, ensure_ascii=False, indent=2)};\n",
        encoding="utf-8",
    )


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--a04a", type=Path, help="A-04a 目录（含 buildings.json）")
    ap.add_argument("--a02", type=Path, help="A-02 目录（含 buildings.json）")
    args = ap.parse_args()

    a04a = args.a04a or discover("v2-buildings-a04a")
    a02 = args.a02 or discover("v2-buildings-a02")
    OUT_ATLAS.mkdir(parents=True, exist_ok=True)

    buildings: dict[str, dict] = {}
    frames: list[dict] = []
    report: list[str] = []
    import_buildings(a02, "A-02", buildings, frames, report)
    import_buildings(a04a, "A-04a", buildings, frames, report)
    decors = import_scenery(a04a, frames, report)

    page, table, used_px, used_height = pack_atlas(frames)
    image_name = "buildings@1x.png"
    page.save(OUT_ATLAS / image_name, "PNG", optimize=True)
    meta = {
        "image": image_name,
        "size": PAGE_SIZE,
        "usedHeight": used_height,
        "usedPx": used_px,
        "pagePx": PAGE_SIZE * PAGE_SIZE,
        "frameCount": len(table),
        "generator": "v2/scripts/import-build-assets.py",
        "frames": table,
    }
    (OUT_ATLAS / "buildings@1x.json").write_text(
        json.dumps(meta, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    write_ts(
        buildings,
        decors,
        {
            "image": image_name,
            "size": PAGE_SIZE,
            "usedHeight": used_height,
            "usedPx": used_px,
            "pagePx": PAGE_SIZE * PAGE_SIZE,
            "frameCount": len(table),
        },
    )

    sign_px = sum(a["sign"]["w"] * a["sign"]["h"] for a in buildings.values() if a["sign"])
    dpx = sum(d["w"] * d["h"] for d in decors.values())
    mib = used_px * 4 / (1024 * 1024)
    report.append(
        f"合计 建筑 {len(buildings)} 类 {sum(a['w'] * a['h'] for a in buildings.values())}px · "
        f"匾额 {sign_px}px · 景致 {len(decors)} 套 {dpx}px"
    )
    report.append(
        f"1024 单页：{used_px}px / {PAGE_SIZE * PAGE_SIZE}px = {used_px / (PAGE_SIZE * PAGE_SIZE) * 100:.1f}% · "
        f"usedHeight {used_height}px · RGBA8 {mib:.2f} MiB"
    )
    print("\n".join(report))
    print(f"元数据写入 {OUT_TS}")
    print(f"图集写入 {OUT_ATLAS / image_name}")
    print(f"A-02 根：{a02}\nA-04a 根：{a04a}")


if __name__ == "__main__":
    sys.exit(main())
