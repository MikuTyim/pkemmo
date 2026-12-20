#!/usr/bin/env python3
"""S0 图集瘦身：WebP 重编码 + SSIM 记录（Pillow）。

用法：
  python3 scripts/s0-reencode.py --dry-run                 # 只统计，不写文件
  python3 scripts/s0-reencode.py --apply                   # 原地重编码
  python3 scripts/s0-reencode.py --apply --quality 78 --ssim 0.98 --csv out.csv

口径：
  - 只处理 --src 下的 .webp；
  - quality 起步值，单张 SSIM 不足时逐级 +2 升至 --max-quality；
  - SSIM 为 RGB 三通道、7×7 均匀窗，透明区按纸色 #EDE4D3 合成后取均值；
  - 编码后体积不小于原图时保留原图。
"""

from __future__ import annotations

import argparse
import csv
import io
import os
from pathlib import Path

import numpy as np
from PIL import Image

PAPER = (0xED, 0xE4, 0xD3)


def _mean_valid(a: np.ndarray, win: int) -> np.ndarray:
    c = np.cumsum(np.cumsum(a, axis=0), axis=1)
    c = np.pad(c, ((1, 0), (1, 0)))
    s = c[win:, win:] - c[:-win, win:] - c[win:, :-win] + c[:-win, :-win]
    return s / (win * win)


def _ssim_channel(x: np.ndarray, y: np.ndarray, win: int = 7) -> float | None:
    if x.shape[0] < win or x.shape[1] < win:
        return None
    x = x.astype(np.float64)
    y = y.astype(np.float64)
    mx, my = _mean_valid(x, win), _mean_valid(y, win)
    vx = _mean_valid(x * x, win) - mx * mx
    vy = _mean_valid(y * y, win) - my * my
    cxy = _mean_valid(x * y, win) - mx * my
    c1, c2 = (0.01 * 255) ** 2, (0.03 * 255) ** 2
    s = ((2 * mx * my + c1) * (2 * cxy + c2)) / ((mx * mx + my * my + c1) * (vx + vy + c2))
    return float(s.mean())


def ssim(a: Image.Image, b: Image.Image) -> float:
    ca = np.array(a.convert("RGBA")).astype(np.float64)
    cb = np.array(b.convert("RGBA")).astype(np.float64)
    out = []
    for i in range(3):
        al, bl = ca[:, :, 3] / 255.0, cb[:, :, 3] / 255.0
        pa = ca[:, :, i] * al + PAPER[i] * (1 - al)
        pb = cb[:, :, i] * bl + PAPER[i] * (1 - bl)
        v = _ssim_channel(pa, pb)
        if v is not None:
            out.append(v)
    return float(np.mean(out)) if out else 1.0


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--src", default="public/art/v3")
    ap.add_argument("--quality", type=int, default=78)
    ap.add_argument("--max-quality", type=int, default=88)
    ap.add_argument("--ssim", type=float, default=0.98)
    ap.add_argument("--csv", default="docs/v3/art/s0/S0-ssim-records.csv")
    ap.add_argument("--apply", action="store_true")
    args = ap.parse_args()

    src = Path(args.src)
    rows = []
    for path in sorted(src.rglob("*.webp")):
        raw = path.read_bytes()
        im = Image.open(io.BytesIO(raw)).convert("RGBA")
        q = args.quality
        best = None
        while q <= args.max_quality:
            buf = io.BytesIO()
            im.save(buf, "WEBP", quality=q, method=6, alpha_quality=100)
            data = buf.getvalue()
            score = ssim(im, Image.open(io.BytesIO(data)).convert("RGBA"))
            best = (q, data, score)
            if score >= args.ssim or len(data) >= len(raw):
                break
            q += 2
        q, data, score = best
        keep = len(data) >= len(raw)
        rows.append(
            {
                "path": path.relative_to(src).as_posix(),
                "before_bytes": len(raw),
                "after_bytes": len(raw) if keep else len(data),
                "quality": "original" if keep else q,
                "ssim": round(score, 5),
            }
        )
        if args.apply and not keep:
            path.write_bytes(data)

    before = sum(r["before_bytes"] for r in rows)
    after = sum(r["after_bytes"] for r in rows)
    print(f"webp {len(rows)} 张：{before} → {after}，释放 {before - after} B（{(before - after) / 1024:.1f} KiB）")
    print(f"SSIM 最低 {min(r['ssim'] for r in rows):.5f}；低于门槛 {sum(1 for r in rows if r['ssim'] < args.ssim)} 张")

    if args.csv:
        Path(args.csv).parent.mkdir(parents=True, exist_ok=True)
        with open(args.csv, "w", newline="", encoding="utf-8") as f:
            w = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
            w.writeheader()
            w.writerows(rows)


if __name__ == "__main__":
    main()
