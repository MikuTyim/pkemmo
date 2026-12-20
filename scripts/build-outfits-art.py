#!/usr/bin/env python3
"""把 v3 美术包裁成客户端 1x WebP，并生成 src/data/outfits.ts。

用法：
  python3 scripts/build-outfits-art.py /tmp/outfits/v3-art
"""

from __future__ import annotations

import hashlib
import json
import shutil
import sys
from pathlib import Path

from PIL import Image

FAMILIES = ("bud", "crystal", "tide")
STAGES = ("s1", "s2", "s3")
WEAR_SLOTS = ("head", "body", "hand", "foot", "back", "acc")
FACE_PARTS = {
    "brow": ("calm", "happy", "sleepy", "hungry"),
    "eye": ("open", "half", "closed", "happy", "sleepy", "hungry"),
    "mouth": ("calm", "happy", "sleepy", "hungry"),
}

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "public" / "art" / "v3"
DATA_FILE = ROOT / "src" / "data" / "outfits.ts"


CANON: dict[str, str] = {}


def webp(src: Path, dst: Path, size: tuple[int, int] | None, quality: int = 84) -> None:
    dst.parent.mkdir(parents=True, exist_ok=True)
    with Image.open(src) as raw:
        img = raw.convert("RGBA")
        if size is not None:
            img = img.resize(size, Image.LANCZOS)
        img.save(dst, "WEBP", quality=quality, method=6)


def emit(src: Path, dst: Path, size: tuple[int, int] | None, quality: int, rel: str) -> str:
    """写出 WebP；内容与已写文件完全一致时只保留首份，返回实际引用路径（S0 去重）。"""
    webp(src, dst, size, quality)
    digest = hashlib.sha256(dst.read_bytes()).hexdigest()
    if digest in CANON:
        dst.unlink()
        return CANON[digest]
    CANON[digest] = rel
    return rel


def half(size: list[int]) -> tuple[int, int]:
    return (max(1, size[0] // 2), max(1, size[1] // 2))


def piece(entry: dict, path: str) -> dict:
    box = entry["box"]
    return {
        "file": path,
        "box": [box[0], box[1], box[2], box[3]],
    }


def main() -> None:
    if len(sys.argv) < 2:
        raise SystemExit("缺少美术包路径")
    pack = Path(sys.argv[1])
    manifest = json.loads((pack / "manifest.json").read_text(encoding="utf-8"))
    if OUT_DIR.exists():
        shutil.rmtree(OUT_DIR)
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    families = {fam["id"]: fam for fam in manifest["families"]}

    body: dict[str, dict[str, dict]] = {}
    for family in FAMILIES:
        fam = families[family]
        body[family] = {}
        for stage in STAGES:
            stage_def = next(item for item in fam["stages"] if item["id"] == stage)
            prefix = f"art/v3/actor/{family}/{stage}"
            webp(pack / stage_def["bodyBase"], OUT_DIR / f"actor/{family}/{stage}/body.webp", (256, 320))
            face: dict[str, dict[str, str]] = {}
            for part, keys in FACE_PARTS.items():
                face[part] = {}
                for key in keys:
                    src = pack / stage_def["face"][part][key]
                    rel = f"{prefix}/face/{part}-{key}.webp"
                    webp(src, OUT_DIR / f"actor/{family}/{stage}/face/{part}-{key}.webp", (256, 320))
                    face[part][key] = rel
            wear: dict[str, dict] = {}
            for slot in WEAR_SLOTS:
                entry = stage_def["wear"][slot]
                src = pack / entry["file"]
                rel = f"{prefix}/wear/{slot}.webp"
                rel = emit(src, OUT_DIR / f"actor/{family}/{stage}/wear/{slot}.webp", half(entry["size"]), 84, rel)
                wear[slot] = piece(entry, rel)
            body[family][stage] = {
                "body": f"{prefix}/body.webp",
                "face": face,
                "wear": wear,
            }

    patterns: dict[str, str] = {}
    for family in FAMILIES:
        src = pack / manifest["wear"]["pattern"][family]
        rel = f"art/v3/pattern/{family}.webp"
        webp(src, OUT_DIR / f"pattern/{family}.webp", (256, 256), 80)
        patterns[family] = rel

    outfits: dict[str, dict] = {}
    for item in manifest["outfits"]["items"]:
        oid = item["id"]
        folder = oid.lower()
        thumbs_rel = f"art/v3/thumbs/{folder}.webp"
        webp(pack / item["thumb"], OUT_DIR / f"thumbs/{folder}.webp", (160, 160), 86)
        pieces: dict[str, dict] = {}
        for stage in STAGES:
            entry = item["pieces"][stage]
            src = pack / entry["file"]
            rel = f"art/v3/outfits/{folder}-{stage}.webp"
            rel = emit(src, OUT_DIR / f"outfits/{folder}-{stage}.webp", half(entry["size"]), 84, rel)
            pieces[stage] = piece(entry, rel)
        outfits[oid] = {
            "id": oid,
            "slot": item["slot"],
            "layer": item["layer"],
            "z": item["z"],
            "price": item["price"],
            "thumb": thumbs_rel,
            "gate": {
                "holes": item["gate"]["holes"],
                "inFrame": item["gate"]["inFrame"],
                "coverMin": item["gate"]["coverMin"],
            },
            "pieces": pieces,
        }

    payload = {
        "frame": {
            "width": 512,
            "height": 640,
            "footX": 256,
            "footY": 600,
            "scale": 2,
        },
        "layerOrder": manifest["layersContract"]["layerOrder"]
        if isinstance(manifest["layersContract"], dict)
        else [
            "wear_back",
            "body_base",
            "wear_foot",
            "wear_body",
            "wear_pattern",
            "head_base",
            "face_brow",
            "face_eye",
            "face_mouth",
            "wear_head",
            "wear_hand",
            "wear_acc",
            "rim",
        ],
        "slotLayer": {
            "head": "wear_head",
            "body": "wear_body",
            "hand": "wear_hand",
            "foot": "wear_foot",
            "back": "wear_back",
            "acc": "wear_acc",
        },
        "patterns": patterns,
        "body": body,
        "outfits": outfits,
    }

    DATA_FILE.write_text(
        "// 由 scripts/build-outfits-art.py 从 manifest.json 生成，请勿手改。\n"
        "// 画布 512×640 @2x；box 为件层在帧内的落点，file 指向 1x WebP（绘制时按 box 拉伸回 @2x）。\n\n"
        "export type BodyGroup = 's1' | 's2' | 's3';\n"
        "export type FamilyId = 'bud' | 'crystal' | 'tide';\n"
        "export type WearSlot = 'head' | 'body' | 'hand' | 'foot' | 'back' | 'acc';\n\n"
        "export interface ArtPiece {\n"
        "  file: string;\n"
        "  box: [number, number, number, number];\n"
        "}\n\n"
        "export interface OutfitArtDef {\n"
        "  id: string;\n"
        "  slot: WearSlot;\n"
        "  layer: string;\n"
        "  z: number;\n"
        "  price: number;\n"
        "  thumb: string;\n"
        "  gate: { holes: number; inFrame: boolean; coverMin: number | null };\n"
        "  pieces: Record<BodyGroup, ArtPiece>;\n"
        "}\n\n"
        "export interface BodyArtDef {\n"
        "  body: string;\n"
        "  face: Record<'brow' | 'eye' | 'mouth', Record<string, string>>;\n"
        "  wear: Record<WearSlot, ArtPiece>;\n"
        "}\n\n"
        "export const ART_FRAME = "
        + json.dumps(payload["frame"], ensure_ascii=False)
        + " as const;\n\n"
        "export const ART_LAYER_ORDER = "
        + json.dumps(payload["layerOrder"], ensure_ascii=False)
        + " as const;\n\n"
        "export const OUTFIT_SLOT_LAYER = "
        + json.dumps(payload["slotLayer"], ensure_ascii=False)
        + " as const;\n\n"
        "export const PATTERN_ART: Record<FamilyId, string> = "
        + json.dumps(payload["patterns"], ensure_ascii=False, indent=2)
        + ";\n\n"
        "export const BODY_ART: Record<FamilyId, Record<BodyGroup, BodyArtDef>> = "
        + json.dumps(payload["body"], ensure_ascii=False, indent=2)
        + ";\n\n"
        "export const OUTFIT_ART: Record<string, OutfitArtDef> = "
        + json.dumps(payload["outfits"], ensure_ascii=False, indent=2)
        + ";\n\n"
        "export function findOutfitArt(id: string | null | undefined): OutfitArtDef | null {\n"
        "  if (!id) return null;\n"
        "  return OUTFIT_ART[id] ?? null;\n"
        "}\n\n"
        "/** 等级 → 体型组：1–4 幼体、5–9 成长体、10 成熟体 */\n"
        "export function stageForLevel(level: number): BodyGroup {\n"
        "  if (level >= 10) return 's3';\n"
        "  if (level >= 5) return 's2';\n"
        "  return 's1';\n"
        "}\n",
        encoding="utf-8",
    )
    total = sum(1 for _ in OUT_DIR.rglob("*.webp"))
    print(f"生成 {total} 张 WebP（去重 {len(CANON)} 份内容），数据写入 {DATA_FILE}")


if __name__ == "__main__":
    main()
