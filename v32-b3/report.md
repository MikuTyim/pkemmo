# V3.2 · B3（W2 需求与节奏）交付报告

基线：B2-hotfix 单文件包 `1,742,979 B` / `10eac4413d0c45652c2dee661577a46bb53284634065ec4ad6764ddc36938b69`
最终包体：`1,748,603 B` / `44ed3611841b4f43d6cfef8284a9d10bd3e1bedf06d6866898898ea5387ed8cf`
净增：**+5,624 B**（帽 6,950 B，余 1,326 B）
patch：`v32-b3.patch`，60,176 B，SHA-256 `3fb4191dc4f4fc1e2bf0635dd3df91bae9b0cf6275f1d3f9d90fa28efbe7c144`，18 文件（11 src + 7 tests）
只做 W2 八项（PM 口径）；未做音频、付费、后端。

## 1. 属性衰减（W2-01）

- 常量 `NEEDS_DECAY_HOURLY={fullness:2,mood:1.2,neat:0.8}`，`creature.needsAt` 记录上次结算时刻（旧档缺省 `lastSeenAt`）。
- 冷启动：`Store` 构造时按 `needsAt→now` 衰减，`OFFLINE_CAP_MS=12h` 封顶；运行中：`tick()` 每拍按同一函数衰减，5 秒落盘并刷新 UI。
- 真实页面（390×844，12h 离线，初值 100/100/100）：`75.998 / 85.599 / 90.399`，对应定稿 76/86/90（±2）。
- 单元：48h 与 12h 结果一致（封顶）；30 分钟在线 `29 / 59.4 / 69.6`；低值只到 0，`canAct('study')` 仍为 true（不锁玩法）。
- 运行中实测（真实页面，needsAt 回拨 1 小时后 tick）：`10→8 / 20→18.8 / 30→29.2`。
- 回访卡在饱食 <30 时附一句「它有点饿，心情也低了些。」，不逐条报数。

## 2. 三个出口真实生效（W2-01）

| 出口 | 公式 | 实测 |
| --- | --- | --- |
| 饱食→小游戏倍率 | ≥50 ×1；20–49 ×0.9；<20 ×0.75 | 饱食 10 时 `finishStudy(1)`：requested 15（20×0.75），结算面板「饱食不足 ×0.75」 |
| 心情→访客概率 | 概率 +0.05（≥75）/−0.05（<40） | 心情 80→**50%**，心情 20→**40%**（空院基础 45%） |
| 整洁→互动收益 | ≥70 ×1；40–69 ×0.85；<40 ×0.7 | 整洁 30 摸头：factor 0.7、心情 +1、羁绊 +1；toast「整洁 ×0.7」 |

- 数值文案同步在结果面板、点触 toast、日常底栏（`来客 50%`）与回访卡（`今日来客 50%`）。

## 3. 食物结构（W2-02）

- 正餐：每日 06:00 三种各补到 2（共 6），保持原规则。
- 干粮：`adventure.dryFood` 独立库存，新档 2，每日 +2、上限 6；派遣优先扣干粮，正餐只在干粮为 0 时扣 1。
- 真实派遣 T0：`干粮 4→3`，`moss` 仍为 2；确认面板显示「干粮 4」。
- 断粮兜底：跨日时正餐为 0 则在门口包裹塞 1 份正餐（同一逻辑日只 1 次），单测覆盖。

## 4. 委托奖励（W2-04 / D-A-012）

- `ORDER_COINS=30`，`orderCoinsFor(streak)`：≥3 天 40、≥7 天 50；`claimOrder` 先 `orderStreak += 1` 再按档发币，每天仍只结算 1 单。
- `ORDER_DAILY_COIN_CAP=50`；`ORDER_DAILY_TOTAL_CAP=COINS_GOAL_REWARD+ORDER_DAILY_COIN_CAP=80`，原「日总 45」作废。
- `DailyPage` 领取按钮用 `orderCoinsFor(orderStreak+1)` 显示当笔实发，不再是固定 30。
- 真触摸：streak=2 时按钮显示「领取 40 绒币」，点按后 `220→260`、streak 3、`orderDone=true`。

## 5. 访客保底（W2-05 / D12）

- `VISITOR_BASE_CHANCE=0.45`、`VISITOR_FAVOR_CHANCE=0.65`、`VISITOR_GUARANTEE_DAYS=2`。
- 首日固定 VS-01 的 welcome 链路未改；`judgeVisitor` 仍只在 `dayIndex>1` 判定。
- 空院 + 心情 80 时真实页面显示「今日来客 50%」，与公式一致。

## 6. 小游戏收益（W2-06）

- 学习：`0 对 0`；`1–4 对 = 20 + 5×(pairs−1)`，满对且剩 >10s 再 +10 → **20/25/30/35/45**。
- 玩闹：0 命中 **0**；有命中 `min(40, 15+hits)` → **16–40**。
- 日常卡片实测文案：「+20~45 共鸣 · 聪慧」「0 或 +15~40 共鸣 · 活力」，与公式同源。

## 7. 回访卡 + 今日小结 + 明日预告（W2-11）

- 回访条件：离线 ≥5 分钟或跨天；真实页面回访卡内容：
  「回访卡｜你不在的时候｜离线小事×2｜今日目标 还差 100 共鸣值｜今日来客 50%｜门口包裹 0 · 干粮 4｜明日预告：明天它会带回什么？」
  → 30 秒内可见三件新事（目标/来客/包裹）＋明日预告。
- 今日小结：领完纪念后弹一次（`ui.summaryDay` 幂等），实测「共鸣 100｜家具 0｜访客 1｜照片 0｜明天它会带回什么？」。
- 均复用现有 modal 基建，390×844 不溢出；新增按钮均为真实触摸点按。

## 8. 埋点六漏斗与 D1/D7（W2-08）

- `FUNNEL` 扩到 10 步：`open/create/shop/feed/minigame/adventure/level/touch/action/order`；新增 `days: {dayKey: 事件数}` 与 `telemetrySummary().d1/.d7`（首日 +1 / +6）。
- 真实页面触发后计数：`open 1 / shop 1 / feed 1 / minigame 2 / adventure 1 / level 1`，`days={2026-12-20:7}`。
- 单测：六条漏斗首次时间齐全、D1 与 D7 按活跃日正确翻转。

## 门禁

| 项 | 结果 |
| --- | --- |
| `pnpm check` | 265/265 通过（253 + 新增 12）；copy-scan 0 命中；g7-net --src 70 文件 0 请求 |
| `pnpm gates` | 11/11 PASS（G1–G8、S1a–S1c） |
| `pnpm build:single` | `dist-single/index.html` 1,748,603 B；369 图 1,719,438 B |
| `g7-size --strict` | PASS：1,748,603 ≤ 1,992,294（余 243,691）；净增 −185,747 ≤ 40,960 |
| `g7-net --dist` | PASS：1 个文件，0 请求命中 |
| 体积帽 | +5,624 B ≤ 6,950 B |

## 真实触摸与证据（390×844，CDP 9223，`Input.dispatchTouchEvent`）

- `evidence/b3-return-card.png`：回访卡三件新事＋明日预告
- `evidence/b3-daily.png`：活动文案、来客概率、干粮库存
- `evidence/b3-dispatch-confirm.png` / `b3-dispatch-dry.png`：干粮 4、派遣后 3、moss 不变
- `evidence/b3-day-summary.png`：今日小结 4 数字
- `evidence/b3-order-claim.png`：连续 2 天领取 40 绒币
- `evidence/b3-built-single.png`：**构建产物**（5191 静态服务，非 dev）启动、回访卡、日常页与文案
- 明细：`report-b3.json`（`/tmp/b2h/report-b3.json`，含衰减、出口、漏斗、委托数值）

## 变更文件

src：`app.ts`、`core/constants.ts`、`core/logic.ts`、`core/orders.ts`、`core/save.ts`、`core/store.ts`、`core/strings.ts`、`core/telemetry.ts`、`core/visitors.ts`、`ui/adventure.ts`、`ui/overlays.ts`、`ui/pages/daily.ts`
tests：`b3.test.ts`（新增 11）、`adventure`、`orders`、`qa-fixes`、`telemetry`、`visitors`
