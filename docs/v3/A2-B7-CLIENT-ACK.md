# A-2 批次 7 客户端交付回执：判定纯函数＋来院数据

| 项 | 内容 |
| --- | --- |
| 批次 | A-2 批次 7（PM-A-FINAL §4.3「判定纯函数＋来院数据」） |
| 主责 | 客户端（客户端程序） |
| 日期 | 2026-12-19 |
| 结论 | **交付完成，门禁 A2-G1 全绿**；批次 8 可开工 |
| 依赖 | A1-G5 已过；P-11 V1.0；`recomputeYardTags`（批次 2） |
| 关联 | `A-12-CO-001-CLIENT-SIGNOFF.md`（同批会签页）、`A1-S2-CLOSURE.md` |

---

## 1. 交付物

| # | 文件 | 内容 |
| ---: | --- | --- |
| 1 | `src/core/beast.ts` | `pickBeast` 冻结签名＋`reason` 联合＋三级回退＋保底＋`rng01`；复用 `data/arrival.ts` 的常量与权重，不复制规则 |
| 2 | `tests/beast.test.ts` | A2-G1 用例 11 条（含五分支、池 6、四时段 3、10 轮不连续、三时区） |
| 3 | `src/core/store.ts` | `debugPlace`／`debugForceBeast`／`debugSetDay`／`debugPickBeast`（只改内存，不写存档） |
| 4 | `src/app.ts` | `?debug=1` 下的 window 调试入口（仅 dev 构建挂载） |
| 5 | `src/core/time.ts` | `dayKey` 固定 UTC+8、06:00 边界，不再读设备时区 |
| 6 | `scripts/gates/g4-pick-beast.mjs` | 候选模块加入 `src/core/beast.ts`（原清单漏列） |
| 7 | `scripts/copy-scan.mjs` | 并入 A1-CNT-04 的 12 词，防 S3 回归 |

### 1.1 冻结签名

```ts
pickBeast(
  dayKey: string,
  seed: number,
  period: 'dawn' | 'day' | 'dusk' | 'night',
  tags: Partial<Record<TagId, number>>,
  pool: readonly string[],
  missStreak: number,
  context?: { visits?; lastVisitDay?; lastBeastId?; unlocked? }
): { id: string | null; reason: 'tag2' | 'tag1' | 'pool' | 'pity' | 'none' }
```

- 前六个入参与 P-11 §6 完全一致；第 7 个为可选只读上下文，只参与 §8 排序键与 §10 保底顺位，不传时按新档处理；
- 纯函数：不读存档、不写存档、不读系统时间；`period` 非法抛 `TypeError`（§11-24）。

---

## 2. 门禁 A2-G1 实测

| 断言 | 用例 | 结果 |
| --- | --- | --- |
| ① 同 `dayKey` 重开 10 次同 id、同 reason | `A2-G1-01` | PASS（10 次 `deepEqual`） |
| ② `reason` 五分支各 1 条 | `A2-G1-02` | PASS：`tag2`／`tag1`／`pool`／`pity`／`none` 各有固定 tags+seed 用例 |
| ③ 新档候选池 == 6 | `A2-G1-03` | PASS：`{CH-01,CH-06,CH-11} ∪ {CH-04,CH-14,CH-18}`，唯一 6 |
| ④ 新档四时段候选各 3 | `A2-G1-04` | PASS：dawn/day/dusk/night 均 3 |
| ⑤ 固定 seed 前 5 天不连续同只，10 轮 | `A2-G1-05` | PASS：50 个判定日无相邻同只 |
| ⑥ 三时区 `dayKey` 一致 | `A2-G1-06` | PASS：TZ=UTC／America/New_York／Asia/Shanghai 三个子进程输出均为 `2026-12-19` |
| ⑦ `missStreak=3` 必出且优先未入册 | `A2-G1-08` | PASS：`reason=pity`，id ∈ {CH-04,CH-14,CH-18} |
| ⑧ 空院 `tags={}` 不报错走 `pool` | `A2-G1-09` | PASS |
| ⑨ 全解锁池 == 30 | `A2-G1-10` | PASS |
| ⑩ 非法时段／未知 ID／空池 | `A2-G1-11` | PASS：抛 `TypeError`、过滤未知、返回 `none` |

- 全量单测：**165/165 PASS**（原 155 + 本批 10 条）；
- `pnpm gates`：**5/5 关闭**，其中 G4 由红转绿（`pickBeast` 独立模块、六入参、五值 reason、三注入、`?debug=1` 门控均 PASS）。

---

## 3. Debug 入口（QA 跑 A1-CNT-03 用）

### 3.1 入口地址

| 形态 | 地址／路径 | 说明 |
| --- | --- | --- |
| dev 服务 | `pnpm dev` → `http://127.0.0.1:5173/?debug=1` | 本机已启动，改代码热更新 |
| dev 构建文件 | 共享盘 `v3-handoff/a2-b7-dev/index.html`（1,845,846 B） | 单文件、自带全部图；**必须带 `?debug=1`** |
| 正式单文件 | `v3-build/index.html`（1,844,641 B） | **不挂载**任何 debug 入口（P-11 §13） |

> 正式构建里 `import.meta.env.MODE === 'production'`，即使手工加 `?debug=1` 也不会挂 `window.__pkemmo` 或 `window.debugPlace`。

### 3.2 调用方式

打开带 `?debug=1` 的页面后，在控制台直接调用（均在 `window` 上）：

| 函数 | 参数 | 返回 | 行为 |
| --- | --- | --- | --- |
| `debugPlace(furnitureId, cx, cy, rot?)` | `furnitureId`：`FU-01`…`FU-24`；`cx`／`cy`：格坐标 `0..5`；`rot`：`0/90/180/270`，缺省 `0` | `true` 成功／`false` 被拒（未知家具、越界、同格冲突、超 36 件） | 直接摆放 1 件，重算 `homestead.tags` 并刷新面板；**不写存档** |
| `debugForceBeast(id)` | 名册 ID（如 `CH-04`），传 `null` 清除 | 生效的 ID／`null` | 下一次 `debugPickBeast()` 强制返回该 ID，优先于保底 |
| `debugSetDay(key)` | `YYYY-MM-DD`，传 `null` 恢复 | 生效的 key／`null` | 只覆盖判定入参，不改 `visitors.judgeDay` |
| `debugPickBeast()` | — | `{ id, reason }` | 用当前气质、`missStreak`、当日时段跑一次判定（不落档） |

等价的旧入口保留：`window.__pkemmo.place(...)`、`.forceBeast(...)`、`.setDay(...)`、`.pickBeast(...)`、`.state()`。

### 3.3 实测（headless Chrome，dev 构建文件 + `?debug=1`）

```text
hasDebugPlace: "function"
placed before: 0
debugPlace('FU-11', 2, 2, 0) → true
placed after: 1
homestead.tags: {"sun":1,"quiet":1}
debugPickBeast() → {"id":"CH-06","reason":"tag2"}
debugForceBeast('CH-04') → "CH-04"
debugPickBeast() → {"id":"CH-04","reason":"pity"}
```

- dev 服务同一套代码同样返回上述结果；
- `debugPlace` 只改内存 `placed` 与 `tags`，不触发 `persist`，调用后存档字节不变。

---

## 4. S3 文案清零与复跑（B-A-003）

| 位置 | 旧 | 新 |
| --- | --- | --- |
| `src/core/strings.ts` `ADVENTURE.rare` | 稀有掉落 | 特别掉落 |
| `src/core/strings.ts` `SETTINGS.importFail` | 导入失败： | 导入未完成： |
| `src/data/content.ts` IT-11／IT-12 | 明信片边框·暖纸／夜灯 | 留影边框·暖纸／夜灯 |

复跑：

- `node scripts/copy-scan.mjs` → **0 命中**（词表已并入 CNT-04 的「错过／来不及／失败／没了／捕捉／稀有／概率／明信片／联机／好友／串门／排行榜」）；
- 单文件产物扫描 → **0 命中**，且无「24 件全部可摆／全部可合成可摆」旧口径。

---

## 5. 同批回归证据

| 项 | 结果 |
| --- | --- |
| `pnpm check` | **165/165 PASS**；`copy-scan: 0 命中` |
| `pnpm accept:b6` | **13 PASS / 0 FAIL** |
| `pnpm gates` | **5/5 关闭**（G1–G5） |
| 单文件 | `v3-build/index.html` **1,844,641 B**，SHA-256 `ef4428ff9ff85f81480ca20979a26761b93fbe76a9eb9e45402497477866b3a3` |
| 迁移（A1-MIG-07） | 迁移前 placed 5 → 迁移后 placed 2（FU-01/FU-03）、owned 5（FU-01/02/03/11/99），总件数 5→5 |
| 占格（G5-⑦） | content 12／图纸 12／furnitureArt 12，FU-11=2×2 |
| 7 件 `pivotLocal` | FU-02／03／07／11／13／16／19 全部 `[88,176]`；`pivot` 逐件不同（FU-11 `60.5,183.2`） |
| 36 格账 | 全 2×2 9 件填满 36 格、第 10 件被拒；混摆 18 件、第 19 件被拒 |
| 气质面板 | `.decor-tag[data-tag][data-level]` 六标签三档＋候选 3 只，无数字／概率 |

---

## 6. 与批次 8／9 的接口备注

1. **未接入存档判定**：`pickBeast` 只落纯函数与 debug 演示，`visitors`／`beast` 状态字段、到院链路、材料入账属批次 8，本批未改动存档 schema。
2. **`visits`／`lastBeastId`**：批次 8 落 `beast.visits` 与 `lastBeastId` 后，作为可选 `context` 传入即可获得新鲜度 ×2 与昨日降权；不传时行为等同新档。
3. **A-2 美术第一批（批次 8／9 输入，已收）**：
   - 包 `v3-art/a2-identity-8.tar.gz`（904 KB，SHA-256 `5e81fa1c…9c2b9c4f`），说明 `A2-IDENTITY-CLIENT.md`，数据 `manifest.a2-identity.json`（32 条，24 条引用 A-1，`redraw:false`）；
   - 牌按 **128 逻辑 px** 展示（最低 96）；图集 **关 mipmap**、可线性采样；
   - 族徽查表用 **`family`** 键（不是 `artFamily`）；
   - 门口位 `gate` 与兽客位 `yardBeast` **分开挂载**，保证同日同屏不遮挡；
   - 图集 `atlas-guests-a2@2x.png` 1024×256，牌徽同心留 2px 缝，族徽按 `emblemRect [64,52,128,128]` 叠入，不另出组合图。
   - 批次 8 接入时按以上五条执行，不在批次 7 预置资源。
