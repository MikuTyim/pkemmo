# A-13-CO-001 变更单：gloomcap 族冠 s1／s3 挂点修订

| 项 | 内容 |
| --- | --- |
| 单据编号 | **A-13-CO-001**（A-13 族识标契约，非 A-12 家具契约） |
| 变更对象 | `IDENTITY-CLIENT.md` A-13 §1.2 族冠挂点表 |
| 关联缺陷 | `A2-B10-QA-01`／`A2-B10-QA-02`（A2-A-03 FAIL：gloomcap s1／s3 悬浮） |
| 关联冻结包 | `v3-art/a2-g4-freeze/`（`A2-G4-FREEZE-20261219` r2） |
| 起草 | 美术统筹 |
| 日期 | 2026-12-19 |
| 状态 | **PM 已附条件签；待 QA 复验后关闭** |
| 变更性质 | L1 数据变更：只改挂点 `anchor.y`，不改任何像素资产 |

---

## 1. PM 附条件签署（钉值）

PM 已按本单附条件签，条件如下，**不得自选其他数值**：

| artId | 旧 `anchor.y`（@2x） | 新 `anchor.y`（@2x） | 要求 |
| --- | ---: | ---: | --- |
| `crown-gloomcap-s1` | 175 | **194** | 只改 `anchor.y`；`pivot`／`size`／`box`／PNG／WebP 字节全部不变 |
| `crown-gloomcap-s3` | 31 | **65** | 同上 |
| `crown-gloomcap-s2` | 122 | **122** | 原样保留，作贴合对照 |

- 复验由 QA 重跑 A2-A-03 与 78 条 SHA 清单；重打冻结包后回报新 SHA-256、字节数、32/32 与 78/78 校验。

---

## 2. 变更结论（before／after）

`gap` = 冠座下沿到颅顶的间距（逻辑 px；负值＝压入，0＝接触）。阈值 0–8 逻辑 px（0–16 @2x）。

| artId | 旧 anchor.y | 新 anchor.y | Δ @2x | Δ 逻辑 px | gap before | gap after | 判定 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| `crown-gloomcap-s1` | 175 | **194** | +19 | +9.5 | +9.5（19 @2x） | **0（0 @2x）** | 由悬浮改为接触，进阈值 |
| `crown-gloomcap-s2` | 122 | 122 | 0 | 0 | +3.5（7 @2x） | +3.5（7 @2x） | 原样，对照 |
| `crown-gloomcap-s3` | 31 | **65** | +34 | +17 | +17（34 @2x） | **0（0 @2x）** | 由悬浮改为接触，进阈值 |

- 绘制公式不变：`dx = 256 - pivot.x`，`dy = anchor.y - pivot.y`；冠按原尺寸贴图，不缩放。
- 两处 `anchor.y` 各增加「原 gap 的 @2x 值」，因此新 gap 归零；s2 保持 3.5 逻辑 px，仍在新旧阈值内。
- `pivot`／`size`／`box` 逐字段未动，PNG／WebP 字节与哈希未动。

---

## 3. 根因

- `crown-gloomcap` 原挂点按夜蕈本体头型（大菌盖）估算；进入游戏后 `gloomcap` 借用 `bud` 素体（圆团头＋头顶叶芽），头型不同。
- 美术对照图 `preview/family-badges-24.png` 同样叠在夜蕈本体头型上，导致 s1／s3 在对照图看似贴合、运行期悬浮；s2 恰好落在 3.5 px，未暴露问题。
- 不是贴图缺失、不是分辨率问题，也不是缩放兼容问题；只改挂点即可，无需新增或重出美术件。

---

## 4. 影响面

| 维度 | 影响 | 处理 |
| --- | --- | --- |
| 18 张族冠 | 仅 2 张挂点变化：gloomcap s1／s3；其余 16 张不动 | 不改图 |
| 6 张名牌 | 不动 | 不改图 |
| 32 张 PNG／WebP | 字节与 SHA-256 **32/32 未变**（PNG 459,608 B、WebP 128,200 B） | 不重出 |
| 图集 | PNG `c429da10…8091dfc`（131,354 B）／WebP `1ef4fb1c…dd7b319`（38,794 B）未变 | 不重出 |
| 两份 manifest | `identity/manifest.identity.json`、`a2/manifest.a2-identity.json` 的 gloomcap s1／s3 `anchor.y` 改为 194／65；字节数不变 | 重算哈希 |
| 运行时表 | `src/data/identityArt.ts` 两处 `anchor` 改为 194／65；`pivot`／`size`／`box` 不变 | 客户端重出 dev 包 |
| 契约文档 | `IDENTITY-CLIENT.md` A-13 §1.2 表与 §4 备注改为新值，版本 v1→v1.1 | 已同步 |
| 判读文档 | 冻结包 `docs/A2-A-02-A03-JUDGE.md` §2.2 表改为 194／65，并注明旧值仅作对照 | 已同步 |
| 存档／schema | 不改存档结构、不改 `CROWN_ART` 字段、不加迁移 | 无 |
| 预览图 | `preview/family-badges-24.png` 的 gloomcap s1／s3 仍为旧头型示意，不重出 | 判读以运行期与 manifest 为准 |
| 其他族 | bud／crystal／tide／ember／chime 的 s1／s2／s3 与 6 名牌结论不变 | 沿用批次 10 证据 |

---

## 5. 冻结包 r2 关键哈希（重打后）

| 文件 | 字节 | r1 SHA-256 | r2 SHA-256 |
| --- | ---: | --- | --- |
| `identity/manifest.identity.json` | 11,576 | `3db20365…d9b61f8c` | `b134c1f0d717687aa68d00ce41845d4b8d2300e11fa3f98bc5990344f0dd9beb` |
| `a2/manifest.a2-identity.json` | 18,581 | `bf301044…d9749b9976` | `060537af1373c69a560e5a59198f31c0ae9c5137122781daae7b753b78188fb6` |
| `a2/atlas/atlas-guests-a2@2x.png` | 131,354 | `c429da10…8091dfc` | 未变（同上） |
| `a2/atlas/atlas-guests-a2@2x.webp` | 38,794 | `1ef4fb1c…dd7b319` | 未变（同上） |

- 冻结包 r2：**79 文件 / 2,060,159 B**；`SHA256SUMS.txt` 78 条，`sha256sum -c` **78/78 OK**。
- 32 张 PNG／WebP 逐张对上 `docs/32-INVENTORY.csv`：64/64 文件哈希一致，32/32 artId 未变。
- 仓库内 `docs/v3/art/identity/manifest.identity.json`（重新序列化版）r2 哈希：`86305912eb067fbe563092078a1b2b790b85c727ba7459a97da86234ff50c8c0`；`docs/v3/art/a2/manifest.a2-identity.json` 与冻结包 A-2 manifest 同字节同哈希。

---

## 6. 复验点（QA／客户端）

| # | 复验项 | 通过标准 |
| ---: | --- | --- |
| 1 | A2-A-03 · CH-26 s1 | 360／390／430 三档 gap = **0 逻辑 px**（接触，不悬浮），不遮眼线／嘴、不穿入头部 |
| 2 | A2-A-03 · CH-26 s2 | gap 保持 **+3.5 逻辑 px**，与批次 10 一致 |
| 3 | A2-A-03 · CH-26 s3 | 三档 gap = **0 逻辑 px**（接触，不悬浮），不遮眼线／嘴、不穿入头部 |
| 4 | 其余 16 冠＋6 名牌 | 沿用批次 10 的 PASS 证据，无回归 |
| 5 | 像素账 | 32 张 PNG／WebP 哈希对 `32-INVENTORY.csv` **32/32 未变**；图集两哈希未变 |
| 6 | 冻结包哈希 | `sha256sum -c SHA256SUMS.txt` **78/78 OK**；文件数 79、总字节 2,060,159 |
| 7 | 客户端接入 | dev 包从 `identityArt.ts` 读到 s1=194、s3=65、s2=122；`pivot`／`size`／`box` 未变，无需改绘制公式 |
| 8 | 预览图口径 | 不以 `preview/family-badges-24.png` 的 gloomcap s1／s3 两格判 FAIL；该两格为旧头型示意 |

---

## 7. 风险与回退

| 项 | 说明 |
| --- | --- |
| gap=0 的解释 | 0 为「冠座下沿与颅顶接触」，在 A2-A-03 的 0–8 px 内；若运行期测得极轻微叠压，仍属接触，不按悬浮判 FAIL |
| 主要风险 | 冠下沿可能碰到头顶叶芽；需 QA 目视确认不遮眼线／嘴、不穿入头部（按 A2-A-03 §2.1，bud 叶芽露出属预期） |
| 回退 | 将两处 `anchor.y` 改回 175／31，按 r1 重算 `SHA256SUMS.txt` / `checksums.sha256.json` 即可；不涉及像素资产与存档 |
| 外包／版权 | 无新增素材、无外包交付变化 |

---

## 8. 签署

| 角色 | 姓名 | 结论 | 日期 |
| --- | --- | --- | --- |
| 项目经理（PM） |  | **附条件签**：s1 175→194、s3 31→65；其余不动；重打后回报哈希与 32/32、78/78 | 2026-12-19 |
| 美术统筹 |  | 已按钉值落地并重打冻结包 r2 | 2026-12-19 |
| 客户端 |  | 待重出 dev 包并确认读到 194／65 |  |
| QA |  | 待复跑 A2-A-03 与 78 条 SHA 清单 |  |

---

## 9. 附件与引用

- 冻结包 r2：共享盘 `v3-art/a2-g4-freeze/`（`FREEZE-README.md` §9 修订记录）。
- 判读依据：`docs/A2-A-02-A03-JUDGE.md` §2.2／§2.5；批次 10 签字页 `A2-B10-QA-SIGNOFF.md`。
- 契约：`docs/v3/art/IDENTITY-CLIENT.md` A-13 §1.2（v1.1）。
- 运行时：`src/data/identityArt.ts`（gloomcap s1/s3 anchor 194／65）。
