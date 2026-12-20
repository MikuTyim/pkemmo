# V3.2 · B1 止血批次 · 客户端证据

- 日期：2026-12-20
- 基线：V3.1 准出包 `1,959,533 B` / `sha256 20680204d9ecf7e735c585689efbf46899b8b39df7c93e0c9dd489abf9abae71`
- 基线复现：`63797a7` + `v31-base5.patch`
- 本批产物：`1,960,522 B` / `sha256 98422cd8f0211f9b2f623b70feb07b93c6ab9d2a387c15a7a795430b50bcff53`
- 相对 V3.1：`+989 B`（六项帽合计 3,650 B，占用 27.1%）
- 真实触摸：Chrome 157 headless + CDP `Emulation.setDeviceMetricsOverride(390×844, mobile)` + `Input.dispatchTouchEvent`；合影/梳毛/委托/布置均未用 `HTMLElement.click()` 代验。
- 范围：仅客户端；未做音频、付费、后端。

## 1. 六项验收

### W1-01 小游戏结算即时入账

| 项 | 修复前 | 修复后 |
| --- | --- | --- |
| 结算落盘 | 基线包节奏结算弹窗出现时 `localStorage.dailyExp = 0`，0.5 s 后才变 15（1 s 防抖） | 最终包结算弹窗出现即 `localStorage.dailyExp = 15`，0.5 s 后仍 15 |
| 刷新 | 依赖 `beforeunload` 兜底；崩溃/杀进程会丢防抖窗口内奖励 | `finishStudy/finishPlay` 走 `award()` 立即 `persistImmediate` |
| 10 局幂等 | — | Store 同结算入口连续 10 局：`[40,40,40,40,20,0,0,0,0,0]`，逐局入账和 = 180 = 存档 `dailyExp`；写盘 10 次，无重发 |

证据：`final-result.png`；单测 `tests/b1.test.ts`（立即落盘、十局逐局入账）。

### W1-02 升级奖励独立链路

| 项 | 修复前（基线包 Lv2 面板） | 修复后（最终包 Lv2 面板） |
| --- | --- | --- |
| 面板 | `共鸣提升 Lv2 心情 +10` | `共鸣提升 Lv2 心情 +10 饱食度 +30 羁绊 +2` |
| 饱食/羁绊 | `30 / 20` 未变 | `60 / 22`（+30 / +2） |
| `feedCount` | 0 | 0 |
| 食物库存 | `{moss:2,candy:2,jelly:2}` | `{moss:2,candy:2,jelly:2}` |
| 手帐 | 仅 1 条陪玩 | 仅 1 条陪玩，无新增喂食手帐 |

`grantLevelReward()` 只写 `needs.fullness` 与 `creature.bond`；单测断言 `feedCount / inventory / journal.length / touch.counts` 均不变。

证据：`base-levelup.png`、`final-levelup.png`、`final-result.png`；单测 `tests/b1.test.ts`。

### W1-04 合影真实触摸命中

| 项 | 修复前 | 修复后 |
| --- | --- | --- |
| `pointer-events` | `none`（继承 `.page-yard`） | `auto` |
| 触摸落点 | `elementFromPoint` = `CANVAS` | `elementFromPoint` = 按钮内 `SPAN` |
| 5 次真实触摸 | 0/5，相册 `0/30` | 5/5，5 位不同访客各入册 1 条 |
| 同客当日重复 | 无法验证（按钮不可点） | 相册保持 5→5，不重复入册 |

证据：`base-photo.png`、`final-photo.png`。

### W1-05 梳毛交互统一

| 项 | 修复前 | 修复后 |
| --- | --- | --- |
| 背部点击 | `brush=0`、`head=1`（被判定为摸头） | `brush=1`、`head=0` |
| 背部热区 | `30.6×60.0`（宽 <44） | `44×60.0`（≥44×44） |
| 5 次真实触摸 | 0/5 | 5/5（每次 `brush=1`，整洁 `70→75`） |
| 提示 | “按住背部拖动可以梳毛”，常驻 | “点一下背部就可以梳毛”，3 s 后自动隐藏 |

> 5 次采用 5 个独立新档会话；梳毛每日上限 2 次、冷却 30 s，不复用同档计数。

证据：`base-brush.png`、`final-brush.png`。

### W1-10 委托交互重做

| 项 | 修复前（基线包） | 修复后（最终包） |
| --- | --- | --- |
| 默认选中 | 无（`orderPicked=null`，按钮“选择”禁用） | 默认选中第一项 |
| 改选 | 点第一项后三张全部 `disabled`，锁死 | 未完成前可改选（第一项 → 第二项） |
| 进度 | `远行 1 次 2/1` | `远行 1 次 1/1`（`min(progress,target)`） |
| 3/3 完成 | 无法改选验证 | `摸摸 3 次 3/3` 可领取，绒币 `80→95`，连击 `1 天` |
| 池过滤 | Lv<3 仍可能抽到远行；无家具仍可能抽到摆家具 | 40 个 seed 单测：Lv1 无 `adventure`、无 `placed`，始终 3 项 |

证据：`base-order.png`、`base-order-41.png`、`final-order.png`。

### W1-07 引导赠送家具

| 项 | 修复前（基线包创建完成） | 修复后（最终包创建完成） |
| --- | --- | --- |
| `homestead.owned` | `[]` | `["FU-01"]` |
| 小院红点 | 隐藏 | 显示 |
| 布置页 | 无家具 | 列表含 `FU-01` |
| 可摆放 | — | 触摸选中 `FU-01` → 触摸格 `4,5` → 触摸保存：`placed=["FU-01"]`，红点隐藏 |

根因：创建完成路径 `confirmCreate()` 未调用 `grantStarter()`，只有读档路径调用。现两路径同判据，只赠一次。

证据：`base-create-yard.png`、`after-create-yard.png`、`final-decor.png`、`final-decor-placed.png`。

## 2. 门禁与构建

```text
pnpm check            248 tests / 248 pass / 0 fail
pnpm gates            11/11 PASS（G1–G8 + S1a/S1b/S1c）
pnpm build:single     images 385 / bytes 1,931,753 -> dist-single 1,960,522 B
node scripts/gates/g7-size.mjs --strict
  [PASS] 口径自检：bytes 1,960,522 ≥ chars 1,931,753
  [PASS] 绝对 1,960,522 B ≤ release 1,992,294；距准出 31,772 B
  [PASS] 净增 +26,172 B ≤ 硬线 40,960；计划控制值 40,700 B
```

- 绝对体积同时低于预警线 `1,966,080 B`（余 5,558 B）。
- patch 从 `63797a7 + v31-base5.patch` 应用后重建，产物字节与 SHA 完全一致。

## 3. 交付物

| 文件 | 字节 | SHA-256 |
| --- | ---: | --- |
| `v32-b1.patch` | 20,228 | `270499540ef0ac657bef71b8c736dbbdd14e8aae5198823a391bbb1172f40ad5` |
| `pkemmo-v3.2-b1-single.html` | 1,960,522 | `98422cd8f0211f9b2f623b70feb07b93c6ab9d2a387c15a7a795430b50bcff53` |
| `g7-size-report.json` | 623 | `6a2bf7663f5fbc33797eb97b432bb971c0960080a6a808d41e2c0652adf584ed` |

## 4. 改动文件

- `src/app.ts`：委托默认领取/拒绝 toast；创建完成赠件；小院布置红点。
- `src/core/constants.ts`：升级奖励常量。
- `src/core/store.ts`：结算立即落盘；`grantLevelReward()`；委托可改选/默认结算。
- `src/core/orders.ts`：Lv<3 与无家具的硬过滤。
- `src/core/strings.ts`：梳毛提示与行为一致。
- `src/ui/pages/daily.ts`：默认选中、可改选、进度封顶。
- `src/ui/pages/yard.ts`：背部点击即梳毛、44×44 热区、提示 3 s 消失。
- `src/style.css`：合影按钮 `pointer-events:auto`、点触热区最小 44×44。
- `tests/orders.test.ts`：改选与池过滤回归。
- `tests/b1.test.ts`：W1-01/W1-02 回归。
