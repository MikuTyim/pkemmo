#!/usr/bin/env python3
"""把 A-02 / A-04a 的分层建筑真图合成为 C-03 运行时可用的 1x 精灵与四态元数据。

口径（与交付 manifest 一致）：
- 只合成 L10..L13（wall/roof/doorwin/deco），跳过 shadow：渲染层已有统一软投影；
- @2x 是 @1x 的整数最近邻放大，因此先按图层合成 @2x，再 NEAREST 降到 1x，无损；
- 裁掉全透明边（trim），锚点换算为「pivot - trim 偏移」，镜像态单独算锚点；
- 匾额/竖幌单独出 1x PNG，锚点换算为「pivot * 画布 - trim 偏移」；
- 四态 pivot 与 sign_anchor 一律取 manifest 的 per-state 值，不按 flip_x 反推。

用法：
    python3 scripts/import-build-assets.py \
        --a04a /trae/shared/<id>/v2-buildings-a04a \
        --a02  /trae/shared/<id>/v2-buildings-a02

不传参数时用 TRAE_USER_SHARED_PATH（默认 /trae/shared）自动发现两批目录。
只写本仓库：v2/public/assets/buildings/ 与 v2/src/core/buildArt.generated.ts。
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
OUT_PUBLIC = ROOT / "public" / "assets" / "buildings"
OUT_TS = ROOT / "src" / "core" / "buildArt.generated.ts"

STATE_ORDER = ("nw", "ne", "nw_m", "ne_m")
SKIP_PARTS = {"shadow"}


def discover(batch: str) -> Path:
    candidates = glob.glob(os.path.join(os.environ.get("TRAE_USER_SHARED_PATH", "/trae/shared"), "*", batch))
    if not candidates:
        raise SystemExit(f"找不到 {batch} 目录，请用 --a04a/--a02 显式指定共享盘路径")
    candidates.sort(key=lambda p: os.path.getmtime(p), reverse=True)
    return Path(candidates[0])


def load_manifest(root: Path) -> dict:
    with open(root / "buildings.json", "r", encoding="utf-8") as fh:
        return json.load(fh)


def compose_view(root: Path, building: dict, view: str) -> Image.Image:
    """按 z_index 合成单视图（不含 shadow），返回 1x RGBA。"""
    c1 = building["canvas_1x"]
    c2 = building["canvas_2x"]
    if c2["w"] != c1["w"] * 2 or c2["h"] != c1["h"] * 2:
        raise SystemExit(f"{building['id']}: canvas_2x 不是 canvas_1x 的 2 倍")
    canvas = Image.new("RGBA", (c2["w"], c2["h"]), (0, 0, 0, 0))
    layers = sorted(building["layers"], key=lambda l: l["z_index"])
    for layer in layers:
        if layer["part"] in SKIP_PARTS:
            continue
        src = layer["png_source"].get(view)
        if not src:
            continue
        with Image.open(root / src) as part:
            part = part.convert("RGBA")
            if part.size != (c2["w"], c2["h"]):
                raise SystemExit(
                    f"{building['id']}/{view}/{layer['part']}: 图层尺寸 {part.size} != 画布 {tuple(c2.values())}"
                )
            canvas = Image.alpha_composite(canvas, part)
    out = canvas.resize((c1["w"], c1["h"]), Image.NEAREST)
    if out.getbbox() is None:
        raise SystemExit(f"{building['id']}/{view}: 合成结果全透明")
    return out


def trim(img: Image.Image) -> tuple[Image.Image, int, int]:
    box = img.getbbox()
    if box is None:
        raise SystemExit("trim 空图")
    min_x, min_y, max_x, max_y = box
    return img.crop(box), min_x, min_y


def r2(v: float) -> float:
    return round(float(v) + 0.0, 2)


def state_pivot(building: dict, state: dict) -> dict:
    """per-state pivot：manifest 显式值优先，否则按画布宽度镜像。"""
    if "pivot_px_1x" in state:
        return state["pivot_px_1x"]
    base = building["pivot_px_1x"]
    width = building["canvas_1x"]["w"]
    x = width - base["x"] if state["flip_x"] else base["x"]
    return {"x": x, "y": base["y"]}


def import_batch(root: Path, pack: str, out: dict, report: list[str]) -> None:
    manifest = load_manifest(root)
    for building in manifest["buildings"]:
        bid = building["id"]
        trimmed: dict[str, tuple[Image.Image, int, int]] = {}
        for view in ("nw", "ne"):
            composed = compose_view(root, building, view)
            img, min_x, min_y = trim(composed)
            trimmed[view] = (img, min_x, min_y)
            filename = f"build-{bid}-{view}.png"
            img.save(OUT_PUBLIC / filename, "PNG", optimize=True)

        states: dict[str, dict] = {}
        for state in building["states"]:
            name = state["state"]
            view = state["asset_view"]
            img, min_x, min_y = trimmed[view]
            pivot = state_pivot(building, state)
            ax = pivot["x"] - min_x
            ay = pivot["y"] - min_y
            # 锚点允许落在裁剪图外的少量透明留白里（pivot 是占地菱形最下顶点），
            # 偏移过大才是坐标错位。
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
                img.save(OUT_PUBLIC / f"{key}.png", "PNG", optimize=True)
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
        report.append(f"  {pack:6s} {bid:8s} {width:3d}×{height:<3d} overhang {out[bid]['overhangPx']:>2}{diff}")


def write_ts(out: dict) -> None:
    keys: list[str] = []
    for art in out.values():
        keys.extend(view["file"] for view in art["views"].values())
        if art["sign"]:
            keys.append(art["sign"]["file"])
    body = json.dumps(out, ensure_ascii=False, indent=2)
    keys_literal = json.dumps(sorted(keys), ensure_ascii=False, indent=2)
    OUT_TS.write_text(
        "// 由 scripts/import-build-assets.py 生成，勿手改。\n"
        "// 数据源：A-02 / A-04a buildings.json；锚点均为 1x 裁剪图内的像素偏移。\n\n"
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
        f"export const BUILD_ART: Record<string, BuildArt> = {body};\n\n"
        "export const BUILD_ART_ASSET_KEYS: readonly string[] = "
        f"{keys_literal};\n",
        encoding="utf-8",
    )


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--a04a", type=Path, help="A-04a 目录（含 buildings.json）")
    ap.add_argument("--a02", type=Path, help="A-02 目录（含 buildings.json）")
    args = ap.parse_args()

    a04a = args.a04a or discover("v2-buildings-a04a")
    a02 = args.a02 or discover("v2-buildings-a02")
    OUT_PUBLIC.mkdir(parents=True, exist_ok=True)

    out: dict[str, dict] = {}
    report: list[str] = []
    import_batch(a02, "A-02", out, report)
    import_batch(a04a, "A-04a", out, report)
    write_ts(out)

    px = sum(a["w"] * a["h"] for a in out.values())
    sign_px = sum(a["sign"]["w"] * a["sign"]["h"] for a in out.values() if a["sign"])
    report.append(f"合计 {len(out)} 类，建筑裁剪像素 {px}，匾额/竖幌像素 {sign_px}，文件写入 {OUT_PUBLIC}")
    print("\n".join(report))
    print(f"元数据写入 {OUT_TS}")
    print(f"A-02 根：{a02}\nA-04a 根：{a04a}")


if __name__ == "__main__":
    sys.exit(main())
