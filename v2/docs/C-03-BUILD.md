# C-03 建造系统实现与验收

> 范围：在现有 V2 工程上接入等距建造、幽灵预览、校验、景致环境分、施工计时与撤销。
> 不改 A-02/A-04a 资产与共享盘；本轮美术仍为程序化占位。

## 1. 数据与 manifest

- 建筑清单：[`src/core/buildManifest.ts`](../src/core/buildManifest.ts) 的 `BUILDING_MANIFEST`，共 10 类：
  - A-02：客栈 / 兽舍 / 田圃 / 灯台（默认可用 4 类）；
  - A-04a：杂货铺 / 民居 / 谷仓 / 长摊 / 工坊 / 小祠（`setAssetPacks(['A-02','A-04a'])` 后出现）。
- `BUILDING_MANIFEST` 不在 UI 内写死：`BuildPanel` 只调用 `availableBuildings(packs)`；换真图时替换同名 `build-<id>-a/b` 精灵即可。
- 桥是基础设施，单独 `BRIDGE_DEF`（1×3 / 3×1），用于“两端接陆地”校验。
- 每条建筑带 `fw/fh`（占地）、`w/h`（精灵，含外挑）、`overhangPx`、`buildMs`、`cost`、`production`、`entrance`、`rotateFootprint`。
- 景致清单 `DECOR_MANIFEST` 5 套：夜竹听风 / 苔石听泉 / 晒秋 / 月下棋局 / 篱边花事。

### 1.1 资产引用校验（启动即失败）

`loadBuildManifestAssets()` 是 manifest 的唯一加载入口，在 `boot()` 里早于图集打包执行：

- 匾额底板 `plaque`、每栋建筑的 `build-<id>-a/b`（或条目里 `assets` 显式声明的 key）必须在启动资产中存在；
- 未预出的变体必须显式标 `lazy: true`，否则抛错并列出缺失 key，页面直接显示「资源清单校验失败」；
- 只校验 manifest 真正引用的 key，**不会隐式要求同名变体**。例：茶棚只引用 `build-tea-compact`，即使 `standard` 没预出也能通过；一旦引用未预出又没标 lazy 的 `build-tea-standard`，启动即失败并给出该 key（单测覆盖）；
- 桥的 `build-bridge-a/b` 也已纳入预出与校验，避免建造后引用到不存在的精灵。

## 2. 网格、朝向与幽灵

- 建造场景：[`src/core/buildScene.ts`](../src/core/buildScene.ts)
  - 60×60 地砖，初始 30×30 解锁；锁区压暗；
  - 预置 8 栋演示建筑、一条东西向道路（gy=14）、一条东西向河道（gy=22..24）；
  - 初始可建空地足够完成“5 分钟建成”验收。
- 朝向：`core/orientation.ts`
  - 只有 `dir=0/1` × `mirror=on/off` 共 4 个视觉态，不做 8 向；
  - 精灵镜像用 `scaleX=-1`；匾额 `plaqueTransform()` 恒 `flipX=1`，镜像/转向只重算锚点偏移，字不会被翻。
- 幽灵预览：`BuildSession.ghostItems()` 输出
  - 每个占地格的半透明绿色/红色菱形；
  - 半透明建筑/景致（含外挑）；
  - 入口箭头（入口未连路时黄色）；
  - 永不翻转的匾额占位块。
- 装饰半格吸附：`moveGhost()` 对景致按 0.5 格取整；`microRotate()` 循环 -15° / 0° / +15°。
- 拖动：建造模式单指拖动移动幽灵；双指仍缩放；轻点地面直接落位预览。
- 契兽/居民自由站位：面板「角色」页签选中后，点/拖地面调用 `moveActorFree()`，
  保留小数格坐标（不做整格/半格吸附），只夹在 30×30 解锁区内；移动后按深度重排角色数组，
  保证 `FrameBuilder` 三路归并仍有序；位置写入存档，刷新后保持。

## 3. 校验顺序

`BuildSession.validate()` 严格按以下顺序产出 `checks[]` 与 `failedAt`：

| 顺序 | 检查 | 行为 |
| --- | --- | --- |
| 1 | 地图内且解锁（30×30） | 阻断 |
| 2 | 不重叠（只按 footprint） | 阻断 |
| 3 | 生产类不压水 | 阻断 |
| 4 | 桥两端接陆地 | 阻断 |
| 5 | 入口未连路 | **只警告**，仍可建造 |
| 6 | 木材/石料不足 | 阻断 |
| 7 | 稀有材料不足 | `needsConfirm=true`，弹确认框，`force` 后可建 |

## 4. 外挑与深度

- `PropData.w/h` 使用 manifest 的精灵尺寸（含 `overhangPx`），视锥裁剪按 `w/h`；碰撞与占用只按 `fw×fh`。
- `FrameBuilder` 按 footprint 中心计算深度，外挑部分不参与裁切、不因越界报错。
- 阴影宽度按 footprint 等距宽计算，不随外挑膨胀。

## 5. 景致环境分

- 正交连通簇：同套系的上下左右连通片；按放置序号，第 1/2/3/4+ 个系数 `1.0 / 0.6 / 0.36 / 0.2`。
- 每套基础属性 `雅/趣/丰`，总分：
  `E = 0.4×Σ雅 + 0.35×Σ趣 + 0.25×Σ丰`。
- 增量判定：放置/撤销只重算受影响格 +2 邻域内的景致（`recomputeNear`）。
- 面板与 `lastPlaceMs` 同步刷新；本轮浏览器实测放置判定 **0.10ms**，远低于 50ms。

## 6. 施工与撤销

- 确认后写入 `Placement`，`endsAt = now + buildMs`；施工中精灵 `alpha=0.55`。
- `tick(now)` 按绝对时间完工，不依赖帧数；页面刷新后从 `localStorage` 恢复并 `tick`，即离线计时。
- 撤销最多保留 5 步：
  - 施工中：100%；
  - 完工 15s 内：80%；
  - 超时拆解：50%。

## 7. 验收数据

采集：`node scripts/build-cdp.mjs`（Chrome headless + SwiftShader，390×844 @DPR2）。原始数据 [`docs/shots/c03-acceptance.json`](shots/c03-acceptance.json)。

| 项目 | 结果 | 证据 |
| --- | --- | --- |
| 幽灵预览 | `ok=true`，12 个绘制项（9 占地格 + 建筑 + 箭头 + 匾额） | `c03-01-ghost-inn.png` |
| 确认 → 施工 | 300ms 时 `constructing=1`；到点 `done=1` | `c03-02-constructing.png` |
| 环境 +X | 4 个夜竹：雅 1.944 / 趣 0.864 / 丰 0.648 → **E=1.242**，UI `环境 +1.24` | `c03-03-env.png` |
| 入口未连路 | `warning=入口未连路（仅提示，不阻止建造）`，仍确认成功 | `c03-04-entrance-warning.png` |
| 角色自由站位 | 角色 0 移到 `(9.37, 13.62)`，小数坐标原样保留 | `c03-06-actor-free.png` |
| manifest 资产 | 启动预出 **64** 帧，缺失 **0**；茶棚 compact/standard 规则单测覆盖 | `c03-acceptance.json → manifestAssets` |
| 撤销 100% | 施工中灯台撤销 `rate=1` | `c03-acceptance.json → undoConstructing` |
| 撤销 80% | 完工客栈撤销 `rate=0.8` | `c03-acceptance.json → undoDone` |
| 撤销 50% | 单测覆盖（完工后 >15s） | `tests/build.test.ts` |
| 60 建筑场景 | 8 初始 + 52 建造 = **60 栋**（另 4 个景致），draw call **8**，items 2368 | `c03-05-stress60.png` |
| A-05 + A-04b 接入后复测 | 60 栋 + 30 装饰，draw call **7.97 均 / 9 峰**；均值 ≤8 收口，峰值 9 沿用 C-02 既有基线 | `a05-a04b-runtime.json` |
| 单测 | **53 pass / 0 fail**（含 13 项建造/资产校验） | `pnpm test` |
| 构建 | `tsc --noEmit` + Vite 成功 | `pnpm build` |

> 60 栋场景的 headless SwiftShader 帧率约 15fps，**仅记录，不作结论**；真机 ≥30fps 待验。
>
> A-05 + A-04b 接入后按同口径复测：**7.97 均 / 9 峰**；均值 ≤8 收口，峰值 9 沿用 C-02 既有基线；未新增纹理或 blend 批次，未改渲染层。证据见 `docs/shots/a05-a04b-runtime.json`。

## 8. 未完成 / 待接

1. ~~A-02/A-04a 真图未接入~~：已完成（10 类建筑 + 5 套景致改用交付图集，见 §10）；桥仍为程序化占位。
2. 契兽/居民自由站位已开放（角色页签、小数坐标、随存档恢复）；入住/寻路等玩法逻辑未接，规格见 [G-01-INN-LOOP.md](./G-01-INN-LOOP.md)。
3. ~~匾额/建筑名仍是占位层~~：已完成 A-02 歇山/兽舍 + A-04a 面/仓/茶/闲山匾额与竖幌；匾额层独立绘制、flipX 恒为 1。
4. 桥、田圃等为占位美术；桥两端校验与桥精灵预出已完成。
5. 刷新后恢复建造结果、施工计时与角色位置，但撤销历史不跨刷新保留。
6. 真机 FPS/发热/触控手感待验；桌面软件光栅数据不作验收结论。

## 9. 复现

```bash
cd v2
pnpm test
pnpm build
pnpm dev          # http://localhost:5180/v2/
node scripts/build-cdp.mjs
```

页面内点底部「建造」打开工坊；`window.__v2` 暴露
`buildState / buildSelect / buildMove / buildConfirm / buildUndo / buildTick / buildStress / buildGhostItems /
actorSelect / actorPlace / actorState / manifestAssets / setAssetPacks`。

## 10. A-04a / A-02 真图接入（本轮）

### 10.1 数据源与产物

| 来源 | 用途 | 产物 |
| --- | --- | --- |
| A-04a `atlas_a04_world@2x` 2048²（78 帧） | 6 类建筑分层 + 景致单件 | `public/assets/buildings/build-<id>-{nw,ne}.png`（1x 裁剪） |
| A-04a `atlas_a04_scenery@2x` 1024²（10 帧） | 5 套景致 2×2 | `public/assets/scenery/deco-<set>.png` |
| A-02 `atlas_buildings_a02` | 客栈/兽舍/田圃/灯台 | 同上 |
| A-04a/A-02 `signs/sign_*@1x.png` | 4 类匾额 + 2 类竖幌 | `public/assets/buildings/sign-*.png` |

导入脚本：`scripts/import-build-assets.py`（Pillow，只读共享盘，只写本仓库）。
先按 @2x 图层合成（跳过 shadow），再 NEAREST 降到 1x 并裁透明边；锚点 = per-state pivot − trim 偏移；
镜像态锚点与 `signDx/signDy` 一律取 `buildings.json` 的 per-state 值，不按 `flip_x` 反推。
生成元数据：`src/core/buildArt.generated.ts`（`BUILD_ART` / `DECOR_ART`）。

### 10.2 运行时口径

- 10 类建筑精灵 key = `build-<id>-{nw,ne}`，与 manifest 同名；匾额层 key = `sign-<词表>`；
- 匾额/竖幌是独立 DrawItem，`scaleX` 恒为 1，位置 = 建筑锚点 + per-state `(signDx, signDy)`；
- 四态锚点通过 `DrawItem.ax/ay` 逐项覆盖，PixiRenderer 只在锚点变化时 set，避免每帧写；
- 启动仍只有 **1 张 1024² 运行时图集**：真图 PNG 解码后与地砖/角色/桥占位一起打包，draw call 保持 **8**；
- manifest 资产校验：70 帧，`missing=[]`；茶棚只引用 `sign-cha-compact`，未预出的 standard 不会被隐式要求。

### 10.3 验收实测（`docs/shots/c03-acceptance.json`）

| 项 | 实测 |
| --- | --- |
| manifest 资产 | 70 帧，缺失 **0** |
| 运行时图集 | 307,268 px / 1,048,576 px = **29.3%**；RGBA8 4.0 MiB（ASTC 4×4+mip ≈ **1.33 MiB**） |
| 交付源页口径 | world 2048² 5.33 MiB + scenery 1024² 1.33 MiB = **6.67 MiB ≤ 12MB** |
| draw call | **8**（60 栋压力场景，与接入前一致） |
| 四态 | nw/ne/nw_m/ne_m 全部落位；茶棚竖幌 dx = −44/+44/+44/−44，noodle 匾额 dx = −21.12/+21.12/+21.12/−21.12 |
| 单测 | **54 pass / 0 fail** |
| 截图 | `c03-07-state-{nw,ne,nw_m,ne_m}.png`、`c03-07-plaque-{ne,ne_m}.png`、`c03-07-states.png`、`c03-05-stress60.png` |

> 截图时临时隐藏建造面板并把 3 个角色移到地图右下，避免「角色遮挡淡出」把目标建筑压到 0.35 alpha，影响匾额判读；这是既有遮挡淡出逻辑，不是渲染缺失。
> 60 栋总览的 headless SwiftShader 帧率约 17–19fps，仅记录，不作真机结论。
