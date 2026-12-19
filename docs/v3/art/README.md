# pkemmo v3 美术资源包 · 客户端接入说明

- 版本：v3.4（批 3 · 30 种收尾 + 24 件家具 + 24 张族识标 + A-2 识标第一批 8 张）
- 日期：2026-12-19
- 仓库提交：`954f04d`
- 适用范围：养成主线单只契兽（六族 × 5 只 = 30 种 × 三阶段）

本包是运行时资源与契约，不含预览图（`preview/` 已剔除，manifest 里的 preview 路径仅指仓库内验收图，不影响加载）。`manifest.json` 是**唯一数据源**；`puppet-layers.json` 锁定 13 层层序、槽位与挂点。两者冲突时以 manifest 的实际文件与 box 为准，层序以 puppet-layers 为准。

---

## 1. 目录结构

```
v3-art/
├─ README.md                 # 本文件
├─ manifest.json             # 唯一数据源：30 种 / 三阶段 / 六槽位 / 门禁 / 待机动作
├─ puppet-layers.json        # 13 层层序、槽位、锚点、表情组合、批帧索引
├─ OUTFITS-CLIENT.md         # 24 件装扮的客户端替换说明（槽位图层映射）
├─ FURNITURE-CLIENT.md       # A-12 家具契约：网格/锚点/前后景/染色分区 + 24 件清单
├─ IDENTITY-CLIENT.md        # A-13 族识标契约：族冠 18 挂点 + 名牌 6 九宫
├─ A-12-CO-001-ART-SIGNOFF.md # A-12 v1.1 变更单美术会签回执（同意·附备注）
├─ A2-IDENTITY-CLIENT.md     # A-2 识标第一批：门口双客 2 + 六族徽 6 + 图集
├─ A2-SIZE-OPTIONS.md        # A-2 图集体积三方案评估（准出线 1,992,294 B；降 q 触发线 1,966,080 B）
├─ furniture/                # 院子家具 24 件（528×528 @2x 帧，1×1 / 2×2 占格）
│  ├─ <category>/<artId>@2x.png    # 件层（seat/table/plant/lamp/decor）
│  ├─ shadow/<artId>-shadow@2x.png # 软阴影独立层
│  ├─ icon/<artId>-icon.png        # 布置页卡片缩略图 256×256
│  └─ manifest.furniture.json      # 家具段唯一数据源（24 件，可直接并入 manifest.json）
├─ identity/                 # 6 族识标 24 张
│  ├─ crown/crown-<family>-<s1|s2|s3>@2x.png   # 族冠（按体型出图）
│  ├─ nameplate/nameplate-<family>@2x.png      # 名牌边饰（9-slice）
│  └─ manifest.identity.json                   # 挂点/九宫/体积
├─ a2/                       # A-2 识标第一批 8 张（门口双客 2 + 六族徽 6）
│  ├─ door/door-<human|beast>@2x.png           # 门口人客牌 / 院内兽客牌（256×256）
│  ├─ emblem/emblem-<family>@2x.png            # 六族徽（128×128，插槽 104）
│  ├─ atlas/atlas-guests-a2@2x.png             # 1024×256 图集（2 牌 + 6 徽）
│  ├─ preview/                                 # 8 张总览 + 12 组合
│  └─ manifest.a2-identity.json                # A-2 32 张登记（8 新 + 24 引用 A-1）
├─ outfits/                  # 商城 24 件部位装扮（每件一个独立件层，按体型组出图）
│  ├─ <drxx>/outfit-<drxx>-<s1|s2|s3>@2x.png
│  └─ thumbs/thumb-<drxx>.png      # 商城卡片缩略图 256×256
├─ actor/                    # 角色分层资源（512×640 @2x，RGBA）
│  └─ <family>/
│     └─ <s1|s2|s3>/
│        ├─ actor-<family>-<stage>-body@2x.png          # 族基线穿态立绘（验收/展示用）
│        ├─ body/actor-<family>-<stage>-body-base[-<token>]@2x.png
│        ├─ face/face-<family>-<stage>-{brow|eye|mouth}-<key>@2x.png
│        └─ wear/<slot>/wear-<family>-<stage>-<slot>-<token>@2x.png
├─ fx/
│  ├─ idle/<family>/fx-idle-<family>-s2-01..30@2x.png    # 待机 30 帧
│  └─ action/<family>/fx-action-<family>-s2-01..06@2x.png# 开心 6 帧
├─ wear/
│  ├─ pattern/*.png          # 可平铺花纹（wear_pattern，multiply）
│  └─ palette.json           # 染色预设索引（可选）
└─ docs/
   ├─ A-06-STYLE-GUIDE.md    # 风格、头身、描边、光照、资源规格
   ├─ ART-SCALE-PLAN-30.md   # 30 种复用与排期口径
   ├─ BATCH-3-PLAN.md        # 批 3 结果、最终门禁、问题清单（含 box 修正影响）
   ├─ BATCH-1-PLAN.md        # 批 1 模板冻结记录
   └─ BATCH-2-PLAN.md        # 批 2 拼装放量记录
```

`<family>`：`bud` 绒芽 / `crystal` 晶簇 / `tide` 潮涌 / `ember` 焰穗 / `chime` 铃羽 / `gloomcap` 夜蕈。
`<stage>`：`s1` 幼体 / `s2` 成长体 / `s3` 成熟体。
`<token>`：族基线为 `v1`；变体为 `ch02`…`ch30`（与角色 ID 对应，小写）。
`<key>`：brow `calm|happy|sleepy|hungry`；eye `open|half|closed|happy|sleepy|hungry`；mouth `calm|happy|sleepy|hungry`。

## 2. 帧与坐标契约

| 项 | 逻辑 @1x | 导出 @2x |
| --- | --- | --- |
| 画布 | 256×320 | **512×640** |
| 脚底接触点 | (128, 300) | **(256, 600)** |
| 像素格式 | — | PNG-8，RGBA，straight alpha（非预乘），sRGB |

- 所有**整帧层**（`body_base`、`head_base`、`face_*`、`rim`）都是 512×640 全画布，像素已按同一帧注册，直接叠放即可，不需要再按 pivot 对齐。
- 所有**件层**（`wear_*`）是 trim 后的小图；加载后按该件的 `box` 贴回 512×640 帧，再按 `layerOrder` 合成。`box` 为 `[x0,y0,x1,y1]`，单位 @2x 像素。
- `pivot` / `pivotLocal` 只用于运行时挂接、换装、旋转与特效定位，不参与静态合成：
  - `pivot` = 该槽位在帧内的挂点（@2x）；
  - `pivotLocal` = `pivot − box` 的件内坐标；
  - 换装时按 `pivot` 对齐，视觉位置由 `box` 保证。
- 脚底锚点固定 (256,600)。`CH-08` 的沙堆、`CH-12` 的泡沫属于脚边地面装饰，最低可到 y≈622，不要把装饰最低点当脚底。

## 3. 层序（layerOrder）

严格按 `puppet-layers.json.layerOrder`，底 → 顶：

```
wear_back → body_base → wear_foot → wear_body → wear_pattern → head_base
→ face_brow → face_eye → face_mouth → wear_head → wear_hand → wear_acc → rim
```

- 当前交付中 `head_base`、`rim` 无独立文件：族征（叶冠/晶角/伞盖等）已烘进 `body_base` 或落在 `wear_head`，`rim` 由引擎按主光左上统一加轮廓光。
- `wear_pattern` 为可平铺花纹，`multiply` 叠加，作用于 `wear_body` 之上。
- `tint`（`wear_palette`）只作用于 `wear_*`，不染 `body_base` / `head_base` / `face_*`。

## 4. 六槽位与挂点

| 槽位 | 层 | 挂点 pivot @2x | 逻辑挂点 | 说明 |
| --- | --- | --- | --- | --- |
| head | wear_head | (256, 60) | (128, 30) | 头饰/族征件，压在面部之上 |
| back | wear_back | (256, 344) | (128, 172) | 背饰/尾/翼，最底层 |
| hand | wear_hand | (408, 392) | (204, 196) | 手持物，压在身体与头饰之上 |
| body | wear_body | (256, 320) | (128, 160) | 袍/衣，介于脚与头之间 |
| foot | wear_foot | (256, 600) | (128, 300) | 靴/履，脚底锚点 |
| acc | wear_acc | (256, 344) | (128, 172) | 小挂饰，最上层（rim 之前） |
| pattern | wear_pattern | (256, 392) | (128, 196) | 花纹，可平铺、multiply |
| palette | — | — | — | 不单独出层，只染色 |

每个 species 的 `stages[s].wear[slot]` 都带 `file / size / box / pivot / pivotLocal / anchor / z`。`anchor` 与上表一致（A-06 §2.3）。变体的 `body / foot / acc` 已经是“基线件 + 体型变形 + 调色”后的成品，直接用该 species 的文件，不要再去取族基线件。

## 5. 变体素体与拼装

1. 取该 species 的 `stages[s].bodyBase` 作为底（30 种每种都有自己的素体路径；族基线回落到 `families[].stages[s].bodyBase`）。
2. 按 `layerOrder` 依次贴 `wear[slot].file` 到 `wear[slot].box`；六槽位全上即穿态。
3. 面部：`stages[s].face` 存在则用该 species 的面层；批 1 的 10 种没有 `face` 字段，回落到 `families[family].stages[s].face`。
4. 变体识别：`species.variant` 为 `null` 是族基线，否则是 `chXX` 变体；变体的差异件在 `wear.head/back/hand`，`body/foot/acc` 为变形复用件。`puppet-layers.json.batchFrames` 给了三批 30 种的 bodyBase 与三件索引，便于快速查表。
5. `tint` 当前为 `null`（颜色已烘进资源）；若后续开放染色，只作用于 `wear_*`。

## 6. 待机与动作帧

`families[].idle`（六族均有）：

```json
{
  "stage": "s2", "frames": 30, "fps": 10, "durationMs": 3000,
  "loop": true, "blink": true, "blinkFrames": [17, 18],
  "dir": "fx/idle/<family>",
  "pattern": "fx/idle/<family>/fx-idle-<family>-s2-%02d@2x.png",
  "preview": "preview/idle-<family>-s2-v3.gif"
}
```

- 帧号 **1 基**（01–30），按 `pattern` 顺序播放；`blinkFrames` 是 `[17,18]`，对应“半眼 / 闭眼”，单次 120–160 ms，间隔 2.8–5.2 s。
- 待机帧是**整帧合成图**（512×640，脚底 600），直接替换静态穿态绘制；不要再分层叠加。
- ⚠️ 待机/动作帧是**族基线 s2**（`v1`，即 CH-16/21/26 等）的成品；变体种的外形不同。变体请用分层资源做程序化呼吸/眨眼（缩放绕 256,600，眼层换 `half/closed`），或只在族基线角色上播放这套帧。
- `families[].actions`（焰穗/铃羽/夜蕈）：`happy` 6 帧 / 12 fps / 0.5 s / 不循环，同样是族基线 s2 成品；`loop=false`，播完回待机。

## 7. 命名与加载

- 件名：`wear-<family>-<stage>-<slot>-<token>@2x.png`
- 素体：`actor-<family>-<stage>-body-base[-<token>]@2x.png`
- 立绘：`actor-<family>-<stage>-body@2x.png`（仅展示/验收，不参与分层合成）
- 面部：`face-<family>-<stage>-<part>-<key>@2x.png`
- 动效：`fx-{idle|action}-<family>-s2-<NN>@2x.png`
- 文本编码 UTF-8；JSON 不含注释。路径均为包内相对路径，分隔符 `/`。
- 建议按 `(family, stage, slot, token)` 做键缓存；静态帧按整数像素贴图，避免半像素采样。透明像素已清理，0 空帧。

## 8. 校验与已知口径

- 30 种 × 3 阶段 × 6 槽位 = 540 项契约检查，0 失败；box 全部在 512×640 帧内。
- 同族剪影 60 对全部 ≥10%，全表最小 11.4%；潮涌三对 13.3 / 15.2 / 19.3%。
- manifest 引用 0 缺失、动效 0 空帧。
- 历史问题（box 局部坐标、脚底抹行、背饰超框、眨眼无效）与修复范围见 `docs/BATCH-3-PLAN.md` §4，接入前建议读一遍。

## 9. 24 件部位装扮（v3.3）

- 清单：P-06 §4 的 24 件（DR-01…DR-24），名称 / 槽位 / 价格逐条对齐，未改名未重编号。
- 数据：`manifest.json → outfits.items[]`，每件带 `pieces.s1/s2/s3`（file / size / box / pivot / pivotLocal / anchor / slot / layer / z）与 `gate`。
- 形态：**每件一个独立件层**，不再靠槽位底色/染色区分；仍走六槽位契约、13 层层序、512×640 帧、脚底 (256,600)。
- 体型：按 3 个体型组（s1 幼体 / s2 成长体 / s3 成熟体）各出一张，同件不按 30 种逐只重画；三组均做了不露洞、不穿模校验。
- 价格：合计 1910，条件免费 6 件合计 600，纯购买 18 件 1310（与 P-06 §4.1 一致）。
- 验收图：`preview/outfits-24-contrast.png`（24 件穿脱对照）、`preview/outfits-thumbnails.png`（商城卡面目录）。
- 接入：见 `docs/OUTFITS-CLIENT.md`（槽位 → 图层 → z 映射、加载与合成流程、验收自查）。

> ⚠️ 仓库内当前**没有** `src/render/sprite.ts`；角色仍是 `src/render/creature.ts` 的程序化绘制。接入需新建该模块或等价加载器，映射表见 `OUTFITS-CLIENT.md`。

## 10. A-2 识标第一批 8 张（v3.4）

- 口径：A-2 共 32 张 = **8 张新出**（门口人客标识 1／院内兽客标识 1／六族徽 6）＋ **24 张引用 A-1**（族冠 18／名牌 6），族徽与门口牌同图集，不重复出图。
- 数据：`a2/manifest.a2-identity.json`，含 `doorSigns[2]`、`emblems[6]`、`atlas`、`deliveredInA1[24]` 与 `counts { new 8, reusedA1 24, totalA2 32 }`。
- 规格：牌 256×256 @2x（逻辑 128，底边中点锚点，插槽 `[64,52,128,128]`）；徽 128×128 @2x（圆盘 104，中心锚点）；图集 1024×256。
- 槽位：`door-human → gate`（门口只给人客）、`door-beast → yardBeast`（兽客在院内，不占家具格）。
- 体积：8 张 PNG 144.3 KB／WebP 52.6 KB；图集 131.3 KB／WebP 38.8 KB。
- 验收图：`a2/preview/a2-identity-8.png`、`a2/preview/door-signs-12.png`。
- 接入：见 `A2-IDENTITY-CLIENT.md`（插槽合成、图集格位、三处场景与 24 张引用表）。
