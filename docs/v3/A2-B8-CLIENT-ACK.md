# A2-B8-CLIENT-ACK · 批次 8 来院链路 + A-2 美术第一批接入

- 批次：A-2 批次 8（第 8 批，接 Q-11 来院链路）
- 日期：2026-12-19
- 范围：A2-G2 共 14 条（QA-A2-CASES §2 A2-L-01…14）＋ A-2 第一批 8 张运行时接入
- 基线：P-11 V1.1（四时段各 3、CH-04 固定 dawn/dusk）、A2-IDENTITY-CLIENT v1.0、PM-A-FINAL §4.3

## 1. 交付结论

| 项 | 结果 |
| --- | --- |
| 来院判定与停留 | 完成（独立于 visitors 的一套 `beast` 状态） |
| 材料 / 羁绊 / 重复来访 | 完成（材料 1–2、羁绊 +1、`visits%3` 台词） |
| 兽客无门口包裹、绒币 Δ0 | 完成（单测 + 浏览器实测） |
| gate / yardBeast 双槽 | 完成（360／390／430 三档无重叠） |
| A-2 图集叠族徽 | 完成（`family` 键 + `emblemRect [64,52,128,128]`） |
| 单文件体积 | **超线，需 PM/QA 决策**（见 §8） |

## 2. 改动文件

| 文件 | 改动 |
| --- | --- |
| `scripts/sync-a2-art.mjs` | 新增：同步 A-2 图集 + manifest，生成运行时数据表 |
| `src/data/identityA2.ts` | 新增：`doorSigns` / `emblems` / `atlas.cells` / `emblemFor(family)` |
| `src/render/guestSign.ts` | 新增：图集裁切 + 族徽按 `emblemRect` 叠入，线性采样、不建 mipmap |
| `src/core/beastArrival.ts` | 新增：材料、归因句、特征句、重复来访台词纯函数 |
| `src/core/save.ts` | 新增根级 `beast` 块 + 默认值 + 归一化（脏 ID 过滤） |
| `src/core/store.ts` | `beastTick` / `interactBeast` / `currentBeastCard` / `debugArriveBeast`；`debugPool` 改真实池与真实上下文 |
| `src/ui/pages/yard.ts` | gate 与 yardBeast 两槽、来院卡三段、事件条优先级 |
| `src/style.css` | 两槽定位（128／小屏 112，最低 96）、提示互斥 |
| `src/core/strings.ts` | `BEAST` 文案组 |
| `src/core/time.ts` | `nextDayStart()`（次日 06:00 边界） |
| `src/data/arrival.ts` | `arrivalPeriodOf` 固定北京时间（§11-22） |
| `scripts/copy-scan.mjs` | 扫描范围补 `beastArrival.ts`（A2-L-14） |
| `tests/beast-arrival.test.ts` | 新增 14 条单测 |
| `public/art/v3/a2/atlas-guests-a2@2x.webp` | 图集（38,794 B，q88） |

## 3. 资源接入口径

- 只随包图集 `art/v3/a2/atlas-guests-a2@2x.webp`（1024×256），单件 PNG/WebP 未复制：牌与徽全部从图集裁切，避免单文件重复计体积；批次 9 若图鉴/相册要按 `file` 懒加载再单独加同步项。
- 牌：`door-human` → `gate`，`door-beast` → `yardBeast`；`displayLogical 128`，小屏 112，最低 96。
- 族徽：查表键 = `family`（`bud/crystal/tide/ember/chime/gloomcap`），**不用 `artFamily`**；按 `socket.emblemRect [64,52,128,128]` 叠入，2px 缝由美术像素保证。
- 采样：`imageSmoothingEnabled = true`；不生成 mipmap，画布按 2 倍像素绘制（256×256）避免 128 逻辑 px 下发软。
- 人客没有 `family` 字段，牌徽按访客 id 稳定取一枚装饰；不写存档、不影响判定。
- manifest 存档：`docs/v3/art/a2/manifest.a2-identity.json`。

## 4. 状态与规则落点

`SaveData.beast`：

```ts
{
  lastJudgeDayKey: string;                 // S1 缓存键
  lastPick: { id: string | null; reason: BeastReason } | null;
  missStreak: number;                      // 仅 none +1，每日最多 +1
  lastBeastId: string | null;              // §8 昨日同只降权
  visits: Record<string, number>;          // §12 beastVisits
  lastVisitDay: Record<string, string>;    // §12
  current: { id, arrivedAt, interacted } | null;
}
```

- 判定：`beastTick(now, allowJudge)` → 先处理次日 06:00 离开，再判 1 次；`lastJudgeDayKey == dayKey` 直接返回缓存。
- 保底：判定前 `missStreak >= 3` 走 `pity`，跳过掷点；顺序未被批次 8 改动（`pickBeast` 未改签名与内部顺序）。
- 到院：`visits++`、`lastVisitDay = dayKey`、`lastBeastId = id`、`current` 写入；来院专属未入册时 `codex.creatures.push`（source=beast）。
- 停留：到次日 06:00 或首次互动；无 30 分钟倒计时。
- 互动：首次结算材料（`1 + fnv1a(dayKey,seed,'mat',id) % 2`，种类按最高命中标签，同分按 §2 排序号）＋羁绊 +1，随后离开；第二次返回 `exhausted` 且 `bond 0`。
- 无门口包裹、无绒币、无食材；`doorQueue` 不变。
- 重复来访：台词 `(visits-1) % 3`（等价「到院前 visits % 3」），第 4 次回第 1 条；材料每次照发。
- 归因句：最高命中标签一句；无命中走族回退「它循着××族的气息来了。」。
- 族回退材料：份数 1 → 第一材料，份数 2 → 第二材料（P-11 §12 两列均落地）。

## 5. 四时段抽样输出（新档真实池）

```json
{
 "dawn":  { "pool": ["CH-01","CH-06","CH-11","CH-04","CH-14","CH-18"], "inPeriod": ["CH-01","CH-11","CH-04"], "count": 3, "p": 0.3, "fallback": false },
 "day":   { "pool": ["CH-01","CH-06","CH-11","CH-04","CH-14","CH-18"], "inPeriod": ["CH-01","CH-06","CH-11"], "count": 3, "p": 0.3, "fallback": false },
 "dusk":  { "pool": ["CH-01","CH-06","CH-11","CH-04","CH-14","CH-18"], "inPeriod": ["CH-04","CH-14","CH-18"], "count": 3, "p": 0.3, "fallback": false },
 "night": { "pool": ["CH-01","CH-06","CH-11","CH-04","CH-14","CH-18"], "inPeriod": ["CH-06","CH-14","CH-18"], "count": 3, "p": 0.3, "fallback": false }
}
```

命令：`node --input-type=module -e "...store.debugPool(now,{period,tags:{}})"`；与 A2-J-01 的 V1.1 名单一致。

## 6. Dev 入口与调试注入

- dev 服务（推荐）：`http://127.0.0.1:5173/?debug=1#yard`
- dev 单文件：`/trae/shared/agv2_2c0f9d043c5bd9dab3eed7fd1d945351dfdd94e4/v3-handoff/a2-b8-dev/index.html`（打开后 URL 追加 `?debug=1#yard`）
- 仅 dev 构建 + `?debug=1` 挂载；prod 单文件不暴露（P-11 §13）。

`window.debugPlace`（CNT-03）：

```js
debugPlace(furnitureId, cx, cy, rot) // 例：debugPlace('FU-11', 0, 0, 0)
```

- `furnitureId`：家具 id（`FU-01…FU-24`），未知 id 返回 `false`
- `cx` / `cy`：0–5 格坐标；2×2 家具占 `(cx,cy)` 起的 2×2
- `rot`：0/90/180/270，缺省 0；不合法由 `acceptPlacements` 退回
- 只改内存：不调用 persist，调用后存档字节不变；`tags` 立即重算

其余注入（同为 dev only）：

| 全局 | 签名 | 说明 |
| --- | --- | --- |
| `debugForceBeast` | `(id \| null) => string \| null` | 下一次判定强制返回（优先于 pity），生效一次 |
| `debugSetDay` | `(key \| null) => string \| null` | 覆盖判定用 `dayKey`，不改缓存键 |
| `debugPickBeast` | `(options?) => {id,reason}` | 纯抽样，`options` 可传 `period/dayKey/seed/tags/missStreak/pool` |
| `debugPool` | `(options?) => BeastPoolReport` | 返回 `pool / dropped / inPeriod / rows / tag2 / tag1 / pity / p / pityActive` |
| `debugArriveBeast` | `(id? \| null) => string \| null` | 直接到院（内存），用于 L-01/04/05/10 观测 |
| `debugBeastTick` | `(allowJudge?) => boolean` | 手动心跳 |
| `debugInteractBeast` | `() => BeastInteract \| null` | 等价点一下兽客牌 |

`__pkemmo` 同步提供：`arriveBeast / beastTick / interactBeast / beastCard / beastState / place / forceBeast / setDay / pickBeast / pool / forceVisitor / leaveVisitor / claimGift / state / toast`。

`debugPool` 过滤行为：
- 未知 ID（不在 §4 30 只内）→ 进 `dropped`，不参与抽取、不渲染；
- 重复 ID → 只保留首次出现；
- 空池（脏数据）→ 纯函数返回 `{id:null,reason:'none'}`，不崩溃；
- `rows` 的 `visits/lastVisitDay` 来自真实 `beast.visits`，`unlocked` 来自 `codex.creatures`，`lastBeastId` 来自 `beast.lastBeastId`。

## 7. 验证

| 项 | 结果 |
| --- | --- |
| `node --test tests/*.test.ts` | 182/182 PASS（新增 `beast-arrival.test.ts` 14 条） |
| `node scripts/gates/run.mjs` | 5/5 PASS |
| `pnpm accept:b6` | 12 PASS / 1 FAIL（仅「单文件体积 ≤1.8MB」） |
| `node scripts/copy-scan.mjs` | 0 命中（已纳入 `beastArrival.ts`） |
| 浏览器点击兽客牌 | `bond 20→21`、`dew ×2` 入账、`coins 110→110`、`doorQueue 0`、`visits 1` |
| 两槽位置（三档） | 360：gate 16–128 / beast 232–344；390：16–144 / 246–374；430：16–144 / 286–414 |

截图与位置数据：`docs/v3/a2-b8/a2-g2-both-{360,390,430}.png`、`docs/v3/a2-b8/a2-g2-both.json`。

## 8. 阻塞项：单文件体积超线（需决策）

| 项 | 字节 |
| --- | ---: |
| 批次 7 基线 | 1,845,954 |
| 本批 prod 单文件 | **1,908,399** |
| 门禁上限（1.8 MB） | 1,887,437 |
| 超出 | **20,962** |

构成：图集 WebP 38,794 B → base64 51,725 B；新增 JS/CSS 约 10.7 KB。即使 JS/CSS 零增长，仅图集也让单文件到 1,897,679，仍超 10,242 B。

已排除的做法：不擅自重导图、不降图集分辨率、不改 1.8 MB 门禁、不把图集挪出单文件（会造成单文件缺图）。

请 PM/QA 二选一：
1. 复算 A2-R-05 / b6 单文件基线（1.8 MB → 建议 1.86 MB）；
2. 美术确认图集可给更小 q 或 1x 版本，客户端再接入（走变更单）。

## 9. 待确认

- 批次 8 无新增待确认；P-11 V1.1 §4.2 已按「四时段各 3、CH-04 dawn/dusk」落地。
- 批次 9 前需确认：族徽单件是否要按 `file` 懒加载（当前只随包图集）。
