# C-02 · 等距场景与相机（竖屏）

> 在 G1（PixiJS 8 单路径）通过后的第二批实现。范围：60×60 全图网格、30×30 初始解锁、z∈[0.40, 1.40] 相机、只读总览与 150ms 交叉淡入、建筑可辨像素实测。未新增依赖，未改动 V1.1 代码。

## 1. 网格与边界

| 项 | 实现 |
| --- | --- |
| 整图 | 60×60 = 3600 块地砖，全部渲染 |
| 初始解锁 | 30×30 = 900 块（正常着色，可建造） |
| 锁定区 | 2700 块，同图集 + `tint 0x9ba295` 压暗，只可看不可建 |
| 相机边界 | `fullMapWorldBounds(60)`：x∈[-960, 960]，y∈[-8, 952]，精确到瓦片外沿 |
| 解锁区校验 | `checkSceneLimits` 统计 `locked=false` 的地砖 = 900；越界即断言失败 |

锁定区不是空白画布：地砖照常绘制，只做压暗，因此相机推到地图边缘时仍能看到地块外沿，不会露出 `#stage-host` 底色。垂直方向在 z≤0.80 时地图高度（960）小于视口高度（≥1055），该轴按边界居中，上下由天空层填满——这是设计内的地平线，不是空白。

边界自测由 `window.__v2.boundaryProbe()` 与 `tests/camera.test.ts` 双重覆盖：4 档 z（0.40 / 0.55 / 0.80 / 1.40）× 4 个方向推到极限，16/16 全部 `coverage.ok = true`。原始结果见 [measurements.json](shots/measurements.json)。

## 2. 相机

| 参数 | 值 |
| --- | --- |
| 可操作区间 | z ∈ [0.55, 1.40] |
| 总览区间 | z ∈ [0.40, 0.55)，只读 |
| 默认 | z = 0.80，中心 (0, 472) |
| 手势 | 单指拖拽平移；双指捏合缩放（屏幕锚点不变）；滚轮缩放 |
| 双击 | 300ms 内两次、位移 ≤32 逻辑像素，平滑回中并回到 0.80（260ms） |
| 总览回 0.80 | 建造入口触发 `moveZoomTo(0.80, 300ms)`，结束后才开放建造 |
| 压力驱动 | 60s 基准的相机 Lissajous 保持在 z 0.62–1.38，不反复穿越总览阈值 |

`Camera` 的移动/缩放动画由 `advance(nowMs)` 推进，不依赖 `requestAnimationFrame`，因此可以在 Node 里用时间戳单测；渲染层只读 `x / y / zoom`。

### 三档截图（780×1688，DPR2）

| z | 截图 | 状态 |
| --- | --- | --- |
| 0.55 | [iso-z055.png](shots/iso-z055.png) | 可操作下限，操作层不透明 |
| 0.80 | [iso-z080.png](shots/iso-z080.png) | 默认视角，首屏 13 栋可辨建筑 |
| 0.40 | [iso-z040.png](shots/iso-z040.png) | 只读总览，建造/摆放禁用 |
| 0.40 + 夜间 | [iso-z040-night.png](shots/iso-z040-night.png) | **D2 验收图**：最远视野 + 夜间，背景为三态美术层 |

## 3. 建筑可辨像素实测（z = 0.80）

理论值来源：等距投影宽度 = `(fw + fh) × 16`，再乘 z。
3×3 → 96 × 0.8 = **76.8px**；3×1 → 64 × 0.8 = **51.2px**。
5% 容差下限：**73.0 / 48.6px**，低于即判 FAIL 并回查 `iso.ts` 的 `TILE_W / TILE_H` 与 `footprintWidth`。

| 建筑 | 占地 | 图集 trim 宽（世界px） | z=0.80 屏幕px | 理论阈值 | 5% 下限 | 余量 | 判定 |
| --- | --- | ---: | ---: | ---: | ---: | ---: | --- |
| 客栈 | 3×3 | 104 | **83.2** | 76.8 | 73.0 | +8.33% | **PASS** |
| 长摊 | 3×1 | 69 | **55.2** | 51.2 | 48.6 | +7.81% | **PASS** |
| 杂货铺 | 2×2 | 69 | 55.2 | — | — | — | 不参与 |
| 民居甲 | 2×2 | 69 | 55.2 | — | — | — | 不参与 |
| 民居乙 | 2×2 | 69 | 55.2 | — | — | — | 不参与 |
| 谷仓 | 3×2 | 87 | 69.6 | — | — | — | 不参与 |
| 鼓楼 | 2×2 | 69 | 55.2 | — | — | — | 不参与 |
| 柴房 | 2×1 | 52 | 41.6 | — | — | — | 不参与 |

说明：

1. 表中「屏幕px」= 图集 trim 后的实际精灵宽 × 0.80，是逻辑像素（390×844 坐标系）；截图为 DPR2，物理像素需 ×2（客栈 166.4、长摊 110.4）。
2. 图集 trim 宽包含屋檐出挑，因此略大于占地投影（96 / 64）；即使按不含出挑的占地理论值，3×3 与 3×1 也恰好等于 76.8 / 51.2，判定同样通过。
3. 首屏计数按「占地中心严格落在视口内」统计，不含视锥裁剪的 96px 外扩：z=0.80 时 **13 栋可辨（要求 ≥8）**，其中 3×3 与 3×1 全部达标。
4. 场景建筑总数 60，其中 3×3 共 6 栋、3×1 共 8 栋；z=0.80 的视口内命中 13 栋可辨样本。

原始数据：[measurements.json](shots/measurements.json)（`at080.measure` / `at080.firstScreen`）。

## 4. 只读总览、150ms 交叉淡入与背景

### 4.1 150ms 证据：tick(dt) 确定性时钟

`LayerFade` 不读 `performance.now()`、不读 rAF 时间戳，只暴露 `tick(zoom, dtMs)`：

```ts
tick(zoom: number, dtMs: number): void {
  const dt = Number.isFinite(dtMs) && dtMs > 0 ? dtMs : 0;
  const next = zoom < threshold ? 1 : 0;
  if (next !== this.target) {
    this.from = this.mix;
    this.elapsedMs = 0;   // 跨阈值这一 tick 只登记目标
    this.target = next;
  } else {
    this.elapsedMs += dt; // 之后按真实 elapsed 累计，与帧数无关
  }
  const t = Math.min(1, this.elapsedMs / durationMs);
  this.mix = from + (target - from) * smoothstep(t);
}
```

页面内确定性回放（`window.__v2.replayFade([0, 75, 150, 300])`，见 `measurements.json → fadeReplay`）：

| 注入时间 | mix | normal | overview | 说明 |
| ---: | ---: | ---: | ---: | --- |
| 0ms | **0** | 1 | 0 | 跨阈值，只登记目标 |
| 75ms | **0.5** | 0.5 | 0.5 | 150ms 的一半 |
| 150ms | **1** | 0 | 1 | 终态 |
| 300ms | **1** | 0 | 1 | 保持终态，无回跳 |

全程单调：0 → 0.5 → 1，没有跳变或回退。

现场实例使用同一 `tick`：主循环用 `performance.now()` 求真实帧间隔 `dt` 注入；`setZoom` 以 `dt=0` 只登记跨阈值。`measurements.json → liveFade` 显示 0ms 与 151ms 两次读取 `updates` 都是 **30**（`rafFrames=24`，这期间没有新帧），1202ms 时 `updates=31`（`rafFrames=25`）、注入 `dt=897.4ms`、`elapsedMs=897.4`、`mix=1`——即**首个真实 elapsed 帧直接到终态**，不是因为帧间隔被 clamp 或跳过。`__fadeDebug` 可实时读取 `target / mix / elapsedMs / lastDtMs / updates / rafFrames`。

### 4.2 只读总览

- `Camera.isOverview = zoom < 0.55`，`canPlace = !isOverview`；总览态关闭建造/摆放。
- 建造按钮保留：点击后先 `moveZoomTo(0.80, 300ms)`，动画结束才进入建造模式。
- 总览层包含只读遮罩、`总览` 徽标、三块文字占位墨块；操作层与总览层常驻 DOM，只改 opacity。

### 4.3 背景：三态美术层，不是兜底渐变

`buildSkySet()` 为 dawn / day / night 各绘制一张 **288×576** 背景，图层顺序：

1. 不透明天空渐变（三态色来自 `PALETTES`）；
2. 日/月 + 光晕（夜间为月亮 + 月面暗斑 + 110 颗确定性星点）；
3. 云带（三态颜色/透明度不同）；
4. 两层远山脊（夜间加月光勾边）；
5. 树线剪影；
6. 地平线雾带；
7. 水面波纹 + 日/月倒影（含地图下沿之外的低处倒影）；
8. 前景河岸 + 芦苇剪影；
9. 暗角。

地图边缘处理为 **世界坐标** 两层：

- `shore`：384×192 软汀线，缩放 1.18× 地图，绘制在地块下方并随昼夜 tint；
- `edgeFog`：384×192 菱形软雾环，缩放 1.08× 地图，绘制在地块上方、UI 下方，按昼夜 tint 与 ambient 调整 alpha。

因此 60×60 地块坐在浅滩/雾气上，外沿不会出现“半截瓦片直接切背景”的硬边。夜间背景使用深蓝天空、月亮、星点、月光勾边山脊与水面反光，不是把白天天空压暗。

**唯一硬 FAIL 项（未绘制/透明像素）自测**：4 张 780×1688 截图均为 RGB，`alpha_min = alpha_max = 255`，`alpha<255` 像素数 = **0**。

### 文字层接口

本轮不接真实字形，`src/ui/textLayer.ts` 提供 `TextLayerApi`：

```ts
interface TextBlock {
  id: string;
  text: string;
  x: number; // 逻辑像素
  y: number;
  align?: 'center' | 'left' | 'right';
  tone?: 'ink' | 'paper';
  alpha?: number;
}

interface TextLayerApi {
  readonly el: HTMLElement;
  update(blocks: readonly TextBlock[]): void;
  clear(): void;
}
```

`InkTextLayer` 用墨块占位，文本写入 `data-text`；接入 BitmapText / Canvas Text 时只替换该实现，场景、相机、总览状态机无需改动。

## 5. 自测结论

### 60×60 边界

- 相机边界 `x∈[-960,960]`、`y∈[-8,952]` 与 60×60 地砖外沿完全一致；四角地砖均落在边界内（`tests/iso.test.ts`）。
- 4 档 z × 4 方向推极限，16/16 `coverage.ok`；z≤0.80 时垂直方向为 `centered`（地图比视口矮，天空填充），水平方向始终 `inside`；z=1.40 时水平/垂直均 `inside`。
- 锁定区 2700 块照常绘制并压暗，不存在「推到地图边缘看到画布空白」的情况。

### 解锁区

- 3600 块地砖中 900 块解锁，恰好 30×30；2700 块锁定。
- 60 栋建筑的占地左上角满足 `fx + fw ≤ 30`、`fy + fh ≤ 30`，不会压到锁定区（`tests/scene.test.ts`）。
- `checkSceneLimits` 对「解锁地砖 >900 / 总地砖 >3600 / 建筑 >60 / 契兽 >3」逐一拦截；`createScene` 末尾强制断言。

### 背景与地图边缘

- 三态背景各有独立的 288×576 美术层：天空、日/月、星/云、两层山脊、树线、雾带、水面、河岸、暗角；夜间为月亮 + 星点 + 月光勾边山脊，不是白天天空压暗。
- 地图边缘双层过渡：世界坐标 `shore`（软汀线，1.18×）在下、`edgeFog`（菱形雾环，1.08×）在上，均随昼夜 tint；不存在半截瓦片直接切背景的硬边。
- 4 张验收截图 alpha 审计：`alpha_min = alpha_max = 255`，未绘制/透明像素 **0**。
- D2 验收图：[iso-z040-night.png](shots/iso-z040-night.png)（z_min=0.40 + 夜间）。

### 回归

- `pnpm test`：40 项全绿（含 `tick(0/75/75)` → mix 0/0.5/1、1fps 单 tick 到终态、反向折返断言）。
- `pnpm build`：`tsc --noEmit` + Vite 构建通过。
- 单路径约束未变：运行时仍只有 `PixiRenderer`（PixiJS 8 / WebGL2），WebGL 能力检测失败展示「当前设备不支持」，无 Canvas 2D 降级。

## 6. 测量条件与局限

- 云沙箱无 GPU：Chrome 157 headless + `--use-angle=swiftshader`，`WebGL2 · SwiftShader 软件光栅`。
- 截图 780×1688（DPR2），逻辑分辨率 390×844；表中像素均为逻辑像素。
- 本轮 FPS 读数不作判定，沿用 G1 结论：软件光栅封顶，FPS 数据作废；draw call 三档为 **8**（夜间 D2 为 9），仍远低于 Canvas 2D 的 704–947。
- A-05 + A-04b 接入后复测（60 栋 + 30 装饰）：**7.97 均 / 9 峰**；与 BENCHMARK §3 的 C-02 基线 **7.8 均 / 9 峰** 并列。验收按均值 ≤8 收口，峰值 9 沿用接入前既有基线；本轮未新增纹理或 blend 批次，未改渲染层。
- 150ms 时序不再依赖墙钟采样：以 `tick(dt)` 注入 0/75/150ms 为准；`liveFade` 只用于记录现场实例的 `updates/rafFrames/dt`，证明首帧真实 elapsed 即可到终态。
- 可辨像素由图集 trim 宽 × zoom 计算，与截图渲染同源；未做 OCR 或像素扫描，因为精灵边缘含抗锯齿与屋檐，按图集尺寸更稳定、可复现。
- 文字层为占位墨块，不是最终字体排版；总览徽标属于 UI chrome，不是文字层。

## 7. 复现

```bash
cd v2
pnpm install
pnpm test
pnpm dev                                   # http://localhost:5180/v2/
node scripts/shots-cdp.mjs                 # 三档 + 夜景 D2 截图 + measurements.json
```

页面内可用底部「总览」「建造」按钮验证总览只读与平滑回 0.80；`window.__v2` 暴露 `setZoom / cameraState / measure / firstScreen / boundaryProbe / sceneSummary / requestBuild / enterOverview / replayFade / fadeDebug`，并可用 `window.__fadeDebug` 直接读取 `target / mix / elapsedMs / updates / rafFrames`。
