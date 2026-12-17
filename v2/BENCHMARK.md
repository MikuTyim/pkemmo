# pkemmo V2 · 渲染基准（C 方案：PixiJS 8 单路径）

> 本版按项目经理裁定更新：① 只保留 PixiJS 8 / WebGL 一条运行时路径，WebGL 不可用时展示「当前设备不支持」页，不做自动降级；② 本轮 FPS 数据作废，G1-b 改判「结构性通过」；③ 规模上限锁死，D7 前后各跑一次 60s 基准，两次都达标才允许上调。

## 1. 锁定规模（`src/core/limits.ts`，运行时有断言）

| 项 | 上限 | 校验位置 |
| --- | --- | --- |
| 地图解锁 | 30×30（整图 60×60 全量渲染，锁定区压暗；C-02 起） | `checkSceneLimits` / `assertSceneLimits` |
| 同屏建筑 | ≤ 60 | 同上，`createScene` 末尾强制断言 |
| 同屏契兽 | ≤ 3（每只 19 层，共 57 层） | 同上 |
| 单帧绘制条目 | 实测 2003.5（均）/ 3274（总览态峰值） | HUD 实时 + 基准采样 |

单测 `tests/limits.test.ts` 覆盖：上限常量、默认场景顶满上限、建筑/契兽/解锁区域任一越界都会被断言拦下。

## 2. 测量条件

- Chrome 157（headless + 一次 headful 交叉验证），**云沙箱无 GPU**：`ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)))`。
- DPR 2（780×1688），逻辑分辨率 390×844，4 vCPU（Xeon 8582C）。
- 压力脚本：相机 Lissajous 平移 + 缩放 0.62–1.38（C-02 相机区间内，不穿越总览阈值）+ 每 8s 切换昼夜；2s 预热后连续 60s 采样。
- 环境能力校准（同 Chrome 同分辨率）：空白页 rAF 54.2fps；**单个全屏纹理四边形 31.5fps**；900 次 32×16 `drawImage` 20.5fps。

## 3. 实测数据（60s，DPR 2，单路径）

| 指标 | 实测值 | 备注 |
| --- | --- | --- |
| draw call | **7.8 均 / 9 峰** | 图集合并生效；对比 Canvas 2D 基准 704 均 / 947 峰 |
| 绘制条目/帧 | 2003.5 | C-02 全图 60×60 后：1855.7 地砖 + 47.1 建筑 + 57 角色层 + 投影 |
| 峰值 JS 堆 | **20.1 MB** | `performance.memory`，不含显存 |
| 首屏可交互 | **2402 ms** | 模块求值 → 首帧 + 输入绑定 |
| 昼夜切换 | 2.24 ms 均 / 5.3 ms 峰 | 调色板重算 + 一帧提交 |
| 帧率 | 1.11 均 / 0 最低 | **作废**，见下 |
| 帧间隔抖动 | 0.34 | — |

原始数据：[pixi-dpr2.json](file:///workspace/pkemmo-rfdqyg5x/v2/bench-results/pixi-dpr2.json)、[summary-dpr2.json](file:///workspace/pkemmo-rfdqyg5x/v2/bench-results/summary-dpr2.json)

## 4. G1-b 判定：结构性通过

| 判定项 | 结果 | 依据 |
| --- | --- | --- |
| FPS ≥ 30 | **不计入**（数据作废） | 沙箱无 GPU，SwiftShader 单次全屏填充即需 32ms（封顶 31.5fps），测到的是软光栅能力而非渲染架构 |
| draw call 数量级 | **通过** | 704–947 → 7–9，下降约两个数量级；按图集分组实装后预计 **20–50 次**，仍比 Canvas 2D 低一个数量级 |
| 峰值内存 < 300MB | **通过** | 20.1MB JS 堆 + 约 18MB 纹理/帧缓冲估算（见纹理预算），余量 6 倍以上 |
| 首屏可交互 < 5s | **通过** | 2402ms |

注：7 次是「全部精灵同图集、无滤镜打断批次」的理想值。正式资源按 world / actor / ui / fx 分组后，批次预计落在 20–50 次；该区间仍满足「低一个数量级」的结构性结论，真实数字以 C-02 接入正式图集后的实测为准。

## 5. 渲染器形态

- 运行时唯一路径：`PixiRenderer`（WebGL2）。`render/types.ts` 的 `Renderer` 接口与 `core/` 数据层保持渲染器无关，后续替换不需改数据层。
- 启动门禁：`detectWebGL()` 创建 8×8 WebGL2 上下文探测（随即 `loseContext` 释放配额），失败则整屏展示「当前设备不支持」提示页并附失败原因，不进入渲染循环、不降级到 Canvas 2D。
- 渲染器初始化异常（显存分配失败等）同样走「当前设备不支持」页。
- Canvas 2D 渲染实现、tint 缓存、渲染器切换 UI 与运行时切换 API 已全部移除（`src/render/canvas2d/`、`src/render/tint.ts` 删除）。

## 6. 纹理预算

见 [TEXTURE-BUDGET.md](file:///workspace/pkemmo-rfdqyg5x/v2/docs/TEXTURE-BUDGET.md)：图集尺寸、ASTC/ETC2 评估、mipmap 策略、常驻/按场景释放，以及总显存估算（ASTC 方案 ≈16MB @DPR2）。显存红线：常驻纹理 ≤ 8MB、单场景 ≤ 4MB、总显存（含帧缓冲）≤ 80MB。

## 7. 规模上调放行流程（D7）

1. D7 前：按当前锁定规模（30×30 / 60 建筑 / 3 契兽）跑一次 60s 基准，记录 draw call、峰值堆、首屏、昼夜切换；
2. D7 后：同条件再跑一次 60s 基准；
3. **两次都达标**（draw call ≤ 100 且不出现持续下跌、峰值内存 < 300MB、首屏 < 5s）才允许上调任一规模上限，只跑一次不算；
4. 上调后必须重跑本表并更新 `limits.ts` 与本文档。

## 8. 复现

```bash
cd v2
pnpm install
pnpm test          # 40 项 core 单测（node --test，零渲染依赖）
pnpm dev           # http://localhost:5180/v2/
pnpm bench -- --dpr 2 --seconds 60   # CDP 自动化，输出 bench-results/*.json
```

页面内：切换昼夜 / DPR、拖拽与双指缩放、「运行 60s 基准」、「导出 JSON」。HUD 表格判定列直接给出 G1-b 结构性结论。

C-02 的 60×60 网格、相机区间、总览态与建筑可辨实测见 [docs/C-02-ISO-CAMERA.md](file:///workspace/pkemmo-rfdqyg5x/v2/docs/C-02-ISO-CAMERA.md)。
