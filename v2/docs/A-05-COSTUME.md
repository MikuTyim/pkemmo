# A-05 服饰回修与交付说明

| 项目 | 内容 |
| --- | --- |
| 任务 | A-05 服饰回修（R-WEAR） |
| 版本 | 1.1 |
| 日期 | 2026-12-18 |
| 基线 | 纹理冻结包 v1.0（正本 [FREEZE-PACKAGE-v1.0.md](../../v2-c02-evidence/FREEZE-PACKAGE-v1.0.md)，台账 [TEXTURE-BUDGET.md](./TEXTURE-BUDGET.md)）与 `v2/docs/shots/` 证据快照 |
| 结论 | 三条回修全部 **PASS**；领扣 VOID 口径已写入 [THRESHOLDS-A05.md](./THRESHOLDS-A05.md) |

> **接续说明**：上一轮回修指令未落盘，仓库内没有 A-05 历史产物可续。本轮按仓库现状从冻结包 v1.0 基线重建 A-05 交付物，不回改已通过的 A-02、A-03（20 PASS）、A-04a（QA 17 PASS）、C-03（已接 A-04a 真图）与冻结包条款。

---

## 1. 本轮范围

| 做 | 不做 |
| --- | --- |
| 外披、腰带、领口带、领扣（C1 面）、袖口 5 个 R-WEAR 部件 | 不改 A-03 的 19 层 Rig 与几何契约 |
| 8 个变体色板与图集索引 | 不改 `actorGeometry.ts` / `rig.ts` / 现有测试 |
| 三条回修测量与证据快照 | 不改冻结包 v1.0 的预算、倍率、条款 |
| 领扣 VOID 口径、四档状态、38px 窗口入阈值 | 不改 C-02 / C-03 的验收文档与截图 |

---

## 2. 交付物

| 类型 | 路径 | 说明 |
| --- | --- | --- |
| 图集 | [costume-atlas@2x.png](../public/assets/actor/costume/costume-atlas@2x.png) | 1024×960 RGBA8，8 变体 × 5 部件，40 帧 |
| 图集元数据 | [costume-atlas@2x.json](../public/assets/actor/costume/costume-atlas@2x.json) | 帧矩形、2x 支点、变体→`paletteIndex` 映射、图层顺序 |
| 变体联系表 | [a05-costume-variants.png](./shots/a05-costume-variants.png) | 8 变体穿着效果目视复核（4×2，2x） |
| 四档状态条 | [a05-collar-states.png](./shots/a05-collar-states.png) | S0 VOID / S1 素体 / S2 领口带 / S3 领扣，38px 窗口 ×4 |
| 测量证据 | [a05-costume.json](./shots/a05-costume.json) | 三条回修逐变体数据与领扣四档计数 |
| 生成/复测脚本 | [build-costume-assets.py](../scripts/build-costume-assets.py) | 纯 Python 生成 PNG 与测量 JSON，无外部依赖 |
| 阈值分册 | [THRESHOLDS-A05.md](./THRESHOLDS-A05.md) / [thresholds-a05.json](./thresholds-a05.json) | 领扣 VOID 口径与三条回修阈值登记 |

---

## 3. 资源规范

### 3.1 帧与锚点

| 项 | 值 |
| --- | --- |
| 逻辑帧 | 64 × 96 px |
| 脚底锚点 | (32, 92) |
| 交付倍率 | 2x（源页格 128 × 192） |
| 图集尺寸 | 1024 × 960（8 列 × 5 行） |
| 图集格式 | PNG RGBA8；运行时 ASTC 4×4 或 ETC2 RGB4 + EAC A8，8bpp，开 mipmap |
| 缩放 | 运行时 2x → 1x（0.5×），像素风用 nearest；mip 仅用于相机缩放防摩尔纹 |

### 3.2 命名与图层

帧名固定为 `<slot>_<variant>`，例如 `wear_outer_coat_v1`、`wear_collar_clasp_v8`。

绘制顺序（由后到前）：

1. `wear_outer_coat` 外披
2. `wear_belt` 腰带
3. `wear_collar_band` 领口带
4. `wear_collar_clasp` 领扣（C1 面）
5. `wear_sleeve_cuff` 袖口

| slot | 中文 | 1x 设计框（x, y, w, h） | 说明 |
| --- | --- | --- | --- |
| `wear_outer_coat` | 外披 | 10, 27, 45, 13 | 下缘止于 y=39，是间距判定的上边界 |
| `wear_belt` | 腰带 | 18, 48, 29, 5 | 首行 y=48，是间距判定的下边界 |
| `wear_collar_band` | 领口带 | 23, 29, 19, 5 | 领扣承托方之一，中央留颈孔 |
| `wear_collar_clasp` | 领扣（C1 面） | 26, 28, 12, 12 | C1 正面；alpha 外溢按此框判定 |
| `wear_sleeve_cuff` | 袖口 | 8, 54, 49, 8 | 左右袖口同一帧 |

---

## 4. 8 个变体色板

`paletteIndex` 即图集列序（0–7），客户端只能通过 `variant → paletteIndex` 映射取色，禁止按列号硬编码。

| variant | paletteIndex | 名称 | 主识别色 coat | 可达 |
| --- | ---: | --- | --- | --- |
| v1 | 0 | 靛青 | `#3E5C76` | 是 |
| v2 | 1 | 赭石 | `#8A5A3B` | 是 |
| v3 | 2 | 墨绿 | `#3F5D4A` | 是 |
| v4 | 3 | 绛红 | `#7C3B45` | 是 |
| v5 | 4 | 藤黄 | `#B98A3A` | 是 |
| v6 | 5 | 藕荷 | `#8A6A86` | 是 |
| v7 | 6 | 灰蓝 | `#5E7185` | 是 |
| v8 | 7 | 玄黑 | `#3A3A3E` | 是 |

每套色板含 `coat / coat_shade / coat_light / belt / belt_shade / belt_light / metal / metal_dark / collar / clasp / trim` 共 11 个键；8 套主识别色两两最小 RGB 距离 35.45，无重复、无回退命中。

---

## 5. 三条回修闭环

| 编号 | 项 | 基线 | 回修做法 | 结果 | 判定 |
| --- | --- | --- | --- | ---: | --- |
| A-05-1 | 外披×腰带最小间距 | 不达标（< 7.0 px，历史值未落盘） | 外披下缘压到 y=39，腰带首行固定 y=48；8 变体同一几何 | **8.0 px** | **PASS** |
| A-05-2 | C1 面 alpha 超容差 | 超容差 **10.04 px** | 领扣正面按 12×12 名义 trim 框重裁，所有不透明像素收入框内 | **0.00 px**（容差 2.0） | **PASS** |
| A-05-3 | 8 个变体色板不可达 | 可达数未落盘；无 `paletteIndex` 映射 | 图集扩到 8 列，建立 `variant → paletteIndex` 公开映射，逐套写入 11 键色板 | **8 / 8 可达，8 个主识别色** | **PASS** |

测量条件：

1. 全部在 1x 图层按 `alpha ≥ 128` 的硬边像素测量，不缩放、不插值。
2. 间距取 8 个变体的最小值；本轮 8 个变体均为 8.0 px。
3. C1 外溢取 8 个变体的最大值；本轮均为 0.00 px。
4. 可达性同时校验 `defined = reachable = distinct = 8` 与 `fallbackHits = 0`。

原始数据见 [a05-costume.json](./shots/a05-costume.json)。

---

## 6. 领扣 VOID 口径

已写入 [THRESHOLDS-A05.md](./THRESHOLDS-A05.md) 与 [thresholds-a05.json](./thresholds-a05.json)，摘要如下：

1. **对标 VOID**：领扣层以 S0 VOID（全透明空层）为唯一基准测自身 alpha，不把承托层并入覆盖。
2. **承托方**：由外层服饰改为素体 / 领口带；外披、腰带、躯干袍不得作为领扣承托或测光底。
3. **四档状态**：S0 VOID = 0 px；S1 素体 900–1300 px；S2 领口带 60–220 px；S3 领扣 12–96 px。本轮实测 0 / 1145 / 68 / 27，四档全 PASS。
4. **38px 测量口径**：38 × 38 px @1x，左上角 `(13, 13)`，窗口中心 `(32, 32)`；只测 C1 正面，`alpha ≥ 128` 计入，窗口外与羽化像素不计。

---

## 7. 与冻结包 v1.0 的账目关系

1. **不新增图集张数**：本页 1024×960 作为 `atlas-actor`（1024×2048）的 R-WEAR 分区预排，客户端合入后按 `atlas-actor` 重排；最终体积以重排页复算。
2. **记账值不变**：R-WEAR 5 张 / 7.85 MB、角色池 31.95 MB、两池 58.70 MB、场景有效 24.05 MB、净余量 0.00 均不动；本页不另开预算科目。
3. **八变体不另占图集**：8 个变体是同一页内的列索引与色板映射，不是 8 张独立贴图。
4. **口径不变**：ASTC 4×4 / ETC2 均按 8bpp，DPR2 基准，不出现 4bpp 体积或 DPR3 算例。

> 本页自身体积按 ASTC 4×4 + mip 复算约 1.25 MiB，仅作交付页核对，不作为新增额度或记账依据。

---

## 8. 客户端接入

1. 读取 `costume-atlas@2x.json`：`frames` 给帧矩形与 2x 支点 `(64, 184)`，`variants` 给 `paletteIndex`，`layerOrder` 给绘制顺序。
2. 角色帧统一 64×96、锚点 (32, 92)，与现有 19 层 Rig 同一坐标框；R-WEAR 作为独立换装层叠加，不改 19 层数量与轨道。
3. 换装接口建议：`setCostumeVariant(v1–v8)` 与 `setCollarState('void' | 'body' | 'collarBand' | 'collarClasp')`；四档状态直接对应阈值分册的 S0–S3。
4. 领扣判定按 38px 窗口在 1x 逻辑层完成，不使用 DPR2 截图反推；渲染分辨率与判定分辨率解耦。
5. 已接入运行时（2026-12-18）：C-03 仍保留程序化 19 层素体，R-WEAR 以独立换装层叠加；运行时性能见 BENCHMARK §3.1。

---

## 9. 复现与验收

```bash
cd v2
python3 scripts/build-costume-assets.py
```

输出会覆盖：

- `public/assets/actor/costume/costume-atlas@2x.png` 与 `.json`
- `docs/shots/a05-costume.json`、`a05-costume-variants.png`、`a05-collar-states.png`

验收判据：

1. 脚本末行 `verdict = PASS`；
2. `a05-costume.json → items` 三条全部 PASS；
3. `a05-costume.json → collarThreshold.verdict = PASS`；
4. 目视联系表 8 个变体齐全、四档状态条顺序正确。

---

## 10. 风险与未完成

| 项 | 说明 | 处理 |
| --- | --- | --- |
| 运行时已接入 | 19 层素体保留，R-WEAR 独立叠加；60 栋 + 30 装饰 draw call 7.97 均 / 9 峰，均值 ≤8，峰值沿用 C-02 基线 | 已闭环，见 BENCHMARK §3.1 |
| 占位像素稿 | 本轮为程序化像素稿，用于锁定帧、锚点、图层、色板与阈值 | 正式原画替换时保持同帧同锚点同索引，不重开阈值 |
| 仅 C1 正面 | 领扣只交付正面；背面/侧面临时不做判定 | 若后续需要背面，另开 A-05b，不扩本分册 |
| 色板为换色 | 8 变体共用一套线稿，仅色板不同 | 符合 R-WEAR 换装口径；新增纹样属新资产，不并入本包 |

---

## 11. 变更记录

| 版本 | 日期 | 内容 |
| --- | --- | --- |
| 1.0 | 2026-12-18 | 首版：三条回修闭环、8 变体色板、领扣 VOID 口径入阈值 |
| 1.1 | 2026-12-18 | 运行时接入状态同步；draw call 7.97 均 / 9 峰，像素阈值不变 |
