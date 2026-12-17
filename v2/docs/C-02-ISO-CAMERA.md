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

## 4. 只读总览与交叉淡入

- `Camera.isOverview = zoom < 0.55`，`canPlace = !isOverview`；总览态下建造/摆放入口关闭。
- 跨越 0.55 时 `LayerFade` 用 **150ms** 完成操作层与总览层的透明度互换（smoothstep，非 `display` 硬切）；中途反向跨越从当前 mix 折返，不跳变。
- 总览层包含只读遮罩、`总览` 徽标、以及三块文字占位墨块；建造按钮保留，点击后先平滑 zoom 回 0.80，再进入建造模式（占位）。
- 浏览器侧因为 headless SwiftShader 的 rAF 只有约 1–3fps，无法按 150ms 采样；时序由 `tests/discernibility.test.ts` 的确定性断言覆盖（0ms=0、75ms=0.5、150ms=1，反向折返同理）。浏览器采样只验证「目标先切换、最终态到 1」，见 `measurements.json` 的 `crossfade` / `buildEntry`。

建造入口实测：`requestBuild()` 后 `readOnly` 从 true 变 false、`zoom` 回到 0.80、`animating` 结束；headless 下完成时间约 0.8–1.3s，差异来自帧率，不是动画时长（动画本身 300ms）。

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

### 回归

- `pnpm test`：40 项全绿（原 29 项 + 相机/可辨/交叉淡入 11 项）。
- `pnpm build`：`tsc --noEmit` + Vite 构建通过。
- 单路径约束未变：运行时仍只有 `PixiRenderer`（PixiJS 8 / WebGL2），WebGL 能力检测失败展示「当前设备不支持」，无 Canvas 2D 降级。

## 6. 测量条件与局限

- 云沙箱无 GPU：Chrome 157 headless + `--use-angle=swiftshader`，`WebGL2 · SwiftShader 软件光栅`。
- 截图 780×1688（DPR2），逻辑分辨率 390×844；表中像素均为逻辑像素。
- 本轮 FPS 读数（17–24）不作判定，沿用 G1 结论：软件光栅封顶，FPS 数据作废；draw call 三档均为 **8**（items 2372 / 2850 / 3274）。
- 可辨像素由图集 trim 宽 × zoom 计算，与截图渲染同源；未做 OCR 或像素扫描，因为精灵边缘含抗锯齿与屋檐，按图集尺寸更稳定、可复现。
- 文字层为占位墨块，不是最终字体排版；总览徽标属于 UI chrome，不是文字层。

## 7. 复现

```bash
cd v2
pnpm install
pnpm test
pnpm dev                                   # http://localhost:5180/v2/
node scripts/shots-cdp.mjs                 # 三档截图 + measurements.json
```

页面内可用底部「总览」「建造」按钮验证总览只读与平滑回 0.80；`window.__v2` 暴露 `setZoom / cameraState / measure / firstScreen / boundaryProbe / sceneSummary / requestBuild / enterOverview`。
