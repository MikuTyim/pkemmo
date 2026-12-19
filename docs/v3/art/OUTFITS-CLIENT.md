# 24 件部位装扮 · 客户端替换说明

- 版本：v3.3（24 件独立件层）
- 日期：2026-12-18
- 适用：商城 / 衣柜，六槽位换装（head / body / hand / foot / back / acc）
- 数据源：`manifest.json → outfits`（唯一来源），层序：`puppet-layers.json → layerOrder`

> 口径变更：以前同一槽位只有「底色 + 染色」，靠颜色分辨；现在 **24 件每件一个独立件层**，按 `outfits.items[].pieces[stage]` 取图贴回，颜色已烘进资源，不再依赖染色区分。

---

## 1. 本仓库现状（接入前必读）

| 项 | 现状 |
| --- | --- |
| `src/render/sprite.ts` | **仓库内不存在**。当前运行时角色是 `src/render/creature.ts` 里的 Canvas 程序化绘制，没有图集/分层加载器 |
| `v2/src/render/sprites.ts` | v2 的绘制实现，同样是程序化绘制，不含槽位图层映射 |
| 本包提供 | 件层 PNG + `manifest.outfits` 的 `file/box/pivot/pivotLocal/layer/z`，以及下面的映射表 |

也就是说：**没有可直接替换的 `sprite.ts`**。接入方式是新建该模块（或等价加载器），按下表把槽位映射到 13 层的某一层。若客户端最终文件名不同（如 `sprites.ts`），映射内容完全一致。

---

## 2. 槽位 → 图层 → z 映射

| 槽位（P-06 中文） | 件层 `layer` | `z` | 贴回顺序 | 挂点 `anchor` @2x |
| --- | --- | --- | --- | --- |
| 背部 | `wear_back` | 1 | 素体之前（最底） | (256, 344) |
| 脚部 | `wear_foot` | 3 | 素体之后、身之前 | (256, 600) |
| 身体 | `wear_body` | 4 | 脚部之后 | (256, 320) |
| 头部 | `wear_head` | 10 | 五官之后 | (256, 60) |
| 手部 | `wear_hand` | 11 | 头部之后 | (408, 392) |
| 饰品 | `wear_acc` | 12 | 最上（`rim` 之前） | (256, 344) |

`z` 与 `puppet-layers.json.layerOrder` 一一对应：

```
wear_back → body_base → wear_foot → wear_body → wear_pattern → head_base
→ face_brow → face_eye → face_mouth → wear_head → wear_hand → wear_acc → rim
```

---

## 3. 与既有 30 种件层的关系

1. 同一槽位**二选一**：`species.stages[s].wear[slot]`（族基线/变体件）与 `outfits.items[i].pieces[s]`（商城件）不能同时叠加。
2. 商城件按**体型组**出图：`s1` 幼体 / `s2` 成长体 / `s3` 成熟体。取角色当前阶段直接选同名 key，不做逐只变形。
3. `pivotLocal` 只用于挂接、旋转与特效定位；**静态合成只看 `box`**。
4. 染色：24 件颜色已烘进 PNG。`tint`（`wear_palette`）如需保留，只作用于 `wear_*`，且不应改变件层明度关系；建议商城件不参与染色。

---

## 4. 建议的加载 / 合成流程

```ts
// src/render/sprite.ts（新建）
type Stage = 's1' | 's2' | 's3';
interface Piece { file: string; box: [number, number, number, number]; layer: string; z: number; }

const OUTFIT_SLOT_LAYER = {
  head: 'wear_head', body: 'wear_body', hand: 'wear_hand',
  foot: 'wear_foot', back: 'wear_back', acc: 'wear_acc',
} as const;

function loadPiece(manifest: Manifest, outfitId: string | null, slot: string, stage: Stage): Piece | null {
  // 1) 商城件优先
  const item = manifest.outfits.items.find((it) => it.id === outfitId);
  if (item && item.slot === slot) return item.pieces[stage];
  // 2) 回落到该种族的默认件
  return manifest.species[speciesKey].stages[stage].wear[slot] ?? null;
}

// 合成：按 z 升序贴图，box 为 [x0,y0,x1,y1]，直接 drawImage(png, x0, y0)
// 同一 stage 只贴该 stage 的件，不要跨体型组混用。
```

要点：

- 件层是 **trim 小图**，必须按 `box` 贴回 512×640 帧，不能按全画布直接叠。
- `wear_back`（z=1）要画在 `body_base` **之前**，否则会被身体盖住；`wear_head` / `wear_hand` / `wear_acc`（z≥10）画在五官之后。
- 商城卡片用 `outfits/thumbs/thumb-<id>.png`（256×256，RGBA 圆角，可直接当卡面）：
  `const thumb = manifest.outfits.items[i].thumb;`

## 5. 数据字段（每件 × 每组）

```json
{
  "id": "DR-06", "name": "苔纹斗篷", "slot": "body", "layer": "wear_body", "z": 4,
  "price": 90, "conditionFree": null,
  "pieces": {
    "s1": { "file": "outfits/dr06/outfit-dr06-s1@2x.png", "size": [287, 224],
            "box": [110, 330, 397, 554], "pivot": {"x": 256, "y": 378},
            "pivotLocal": {"x": 146, "y": 48}, "anchor": {"x": 256, "y": 320},
            "slot": "body", "layer": "wear_body", "z": 4 }
  },
  "gate": { "holes": 0, "inFrame": true, "pivotInBox": true, "coverMin": 0.981, "eyeCoverMax": 0 }
}
```

- `size` 是件层像素尺寸，`box` 是它在帧内的落点；`box[2]-box[0] === size[0]`。
- `price` 与 P-06 §4 一致；`conditionFree` 为 `null` 表示纯购买，否则是条件免费文案。
- 价格合计 1910，其中条件免费 6 件合计 600，纯购买 18 件 1310（与 P-06 §4.1 对齐）。

## 6. 验收自查

1. 24 件逐件穿/脱：`preview/outfits-24-contrast.png`（幼/成长/成熟 × 脱/穿 + 件层本体）。
2. 商城卡面：`preview/outfits-thumbnails.png`，单图在 `outfits/thumbs/`。
3. 程序化检查：`manifest.outfits.items[*].gate` 全为 `holes=0`、`inFrame=true`；整身衣 `coverMin ≥ 0.96`（30 种逐只实测）。
4. 六槽位不叠加：同一槽位要么默认件、要么商城件；同屏最多 6 件。
