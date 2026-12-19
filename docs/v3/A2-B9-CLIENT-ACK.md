# A2-B9 客户端回执（图鉴二级＋相册＋族识标）

| 项目 | 内容 |
| --- | --- |
| 批次 | 9（A2-G3） |
| 日期 | 2026-12-19 |
| 分支 | `feat/p09-batch-a` |
| 顺序 | 先 P-12 30 段入库并按 P12-01～08／11／12 验，再动图鉴二级 UI 与相册 |
| 文案版本 | P-12 **V1.1**（观察文 `beastVisits ≥ 1` 定稿＋9 段逗号润色） |
| 体积口径 | 准出线 **1,992,294 B**（1.90 MiB）／预警线 **1,966,080 B**（1.875 MiB）／平台线 6 MB |
| 结论 | P12-01～08／11／12 全绿；A2-B-01～16 全绿（B-14 截图待人工判读）；13/13 验收 PASS；体积 **PASS 且低于预警线**，未启用图集降 q，无需 A-12 变更单 |

---

## 1. P-12 入库（先做）

新增 [observations.ts](file:///workspace/pkemmo-t0eyho40/src/data/observations.ts)：30 段逐字取自 `v3-design/P-12-observations.md` **V1.1** §2，字段 `id／name／family／personality／anchor／text`；同时导出 `observationFor()`、`OBSERVATION_UNLOCK_VISITS=1`、`observationUnlocked()`。

V1.1 相对 V1.0 只改 9 段标点（CH-01/02/05/11/17/20/22/27/30，逗号 7–8 → 4–6），字义、汉字数与动作锚点均未变；已重新逐字入库并复核。

门禁：[g6-observations.mjs](file:///workspace/pkemmo-t0eyho40/scripts/gates/g6-observations.mjs)（已挂进 `scripts/gates/run.mjs`，`pnpm gates:g6` 可单跑）。

| 门禁 | 检查 | 结果 | 实测 |
| --- | --- | --- | --- |
| P12-01 | 30 个 ID 各一次，且与名册一致 | PASS | 30 条 / unique 30 |
| P12-02 | 每段 60–90 汉字 | PASS | 30/30，汉字 61–72（V1.1 未变） |
| P12-03 | 含标点总字符 ≤90 | PASS | 30/30，最长 80 |
| P12-04 | 全表去重 | PASS | unique 30 |
| P12-05 | 动作锚点不重复 | PASS | unique 30（V1.1 未变） |
| P12-06 | 禁用词命中 0 | PASS | 0 命中（颜色/换色/稀有/概率/捕捉/失败/错过/来不及/明信片/信箱/联机等） |
| P12-07 | 无数字与版本/概率词 | PASS | 0 命中 |
| P12-08 | 族／名／性格对齐 P-08 修订稿 | PASS | 30/30（族、名、性格三列逐条比对 P-08 §2） |
| P12-11 | 单段逗号 ≤6 | PASS | 30/30，逗号 4–6 |
| P12-12 | `beastVisits==0` 不显示、≥1 显示、不重复叠加 | PASS | 门槛 =1；0 锁定、1/2/9 解锁 |

文案已纳入 `scripts/copy-scan.mjs`，扫描 0 命中。单测 [observations.test.ts](file:///workspace/pkemmo-t0eyho40/tests/observations.test.ts) 覆盖 A2-B-06、P12-11 与 P12-12 解锁门槛。

### 1.1 解锁口径（V1.1 已定稿，实现未改）

P-12 V1.1 明确：**首次来院后解锁（`beastVisits ≥ 1`）**；入册只展示名字、族名、族徽、族冠、名牌；0 次只出占位句、不泄露文案。与本批实现一致，`codex.ts`／`store.ts` 未做改动：

- 入册即出：名字、族名、族徽、族冠、名牌；
- 观察文：`beastVisits ≥ 1` 才显示，0 次出占位句；重复到访只升不降、不重复叠加；
- 来院专属 CH-04／14／18 新档未入册，`visits=0`，图鉴只出剪影与「？？？」。

---

## 2. A2-B-01～16 结果

| 用例 | 结果 | 证据／实测 |
| --- | --- | --- |
| A2-B-01 相册 ≤30，第 31 条淘汰最旧 | PASS | `docs/v3/a2-g3-report.json#A2-B-01`；30 条封顶，同 at 时 id 小者先淘汰 |
| A2-B-02 无 `data:image` | PASS | `#A2-B-02`；单条 590 B，8 槽含 furnitureId/cx/cy/rot/color |
| A2-B-03 8 槽元数据完整、顺序稳定 | PASS | `#A2-B-03`；FU-01@0,0/0/0 … 8 项逐项列出 |
| A2-B-04 开页 ≤250ms | PASS | `docs/v3/a2-g3-browser.json`；360/390/430 = 3.4／2.8／2.7 ms（30 条整页重绘） |
| A2-B-05 缩略图独立尺寸 | PASS | 三档均 96×64 逻辑 px；按元数据重绘，不加载全尺寸位图 |
| A2-B-06 30 段观察校验 | PASS | `#A2-B-06`；见 §1 P12-01～08 |
| A2-B-07 visits=0 只出剪影 | PASS | `a2-g3-silhouette-360/390/430.png`；标题「？？？」，无观察文、无名牌 |
| A2-B-08 按来访次数解锁、不重复计数 | PASS | `#A2-B-08`；visits 1→2，解锁态保持，不叠加文案 |
| A2-B-09 二级不计 50 分母 | PASS | `#A2-B-09`；分母恒 50，拍照前后已记录数不变 |
| A2-B-10 30 组 `(artFamily,palette)` 唯一 | PASS | `#A2-B-10`；unique 30/30 |
| A2-B-11 合影幂等 | PASS | `#A2-B-11`；连点 5 次 → added 1、entries 1 |
| A2-B-12 合影不改布置、不结束停留 | PASS | `#A2-B-12`；`placed` 字节一致，兽客仍在院且未结算 |
| A2-B-13 族冠 6 族×3 体型 | PASS | `a2-g3-browser.json`；18/18 解码成功；三阶截图见 detail 图 |
| A2-B-14 名牌边饰对应族、不遮脸 | PASS（截图待人工签字） | `a2-g3-detail-360/390/430.png`；牌宽 160px，位于标题区，不覆盖纸偶 |
| A2-B-15 相册／图鉴 visits 同源 | PASS | `#A2-B-15`；`albumVisits == beast.visits == 2`，条目不另存计数 |
| A2-B-16 满 30 后新增不损坏旧条目 | PASS | `#A2-B-16`；长度仍 30，最新/中间旧条目均在，无位图 |

实现要点：

- 相册存档从「固定 8 槽」迁移为 `album.entries: AlbumEntry[]`（≤30，按 at 倒序；同 at 按 id 倒序，末尾即最旧）；旧档 `slots` 读档时逐槽转条目，不丢 `dayKey/at`。
- 每条合影只存家具元数据（`furnitureId/cx/cy/rot/color`），最多 8 件，按 layer→cy→cx→id 稳定排序。
- 幂等键 `subjectKind:subjectId:dayKey`；合影不碰布置、不结束停留、不加羁绊/绒币。
- 相册页从手帐页右上「相册」进入（不占底栏），缩略图独立 96×64，`data-render-ms` 暴露首屏渲染耗时供 QA 抓取。
- 图鉴二级新增：族徽（`emblemFor(family)`，64 逻辑 px）、名牌（整张 320×88 @2x 边饰）、三阶族冠（按 `family+stage` 独立 webp，锚点 512×640 帧）、观察文与「来院 N 次」。
- 小院新增「合影」按钮，仅在有客时出现；与「打招呼」分开，不结束停留。

---

## 3. 体积与 B-A-007 构成拆分

| 项 | 数值 |
| --- | ---: |
| prod 单文件 | **1,930,590 B** |
| 准出线 | 1,992,294 B |
| 预警线 | 1,966,080 B |
| 判定 | **PASS**（距预警线 −35,490 B，距准出线 −61,704 B） |
| dev 单文件 | 1,933,449 B |
| 批次 8 → 9 增量 | +22,191 B（图集 0，代码/文本 +22,191） |

> P-12 V1.1 为等长标点替换（`，`→`。`，均 3 B），重建后单文件字节数与 V1.0 一致：prod 1,930,590 B、dev 1,933,449 B；构成三项不变。

构成拆分（口径写在 `docs/v3/a2-b9-size.json`，三项相加 == 文件字节）：

| 类别 | 字节 | 占比 | 口径 |
| --- | ---: | ---: | --- |
| 图集 | 1,491,555 | 77.26% | `window.__ART_INLINE__` 图片段（385 张，base64 后含 JSON 键与引号） |
| 代码 | 438,151 | 22.69% | CSS 72,437 B ＋ 模块 JS 365,714 B（UTF-8） |
| 文本 | 884 | 0.05% | 单文件 HTML 骨架（head/meta/title/挂载点/脚本标签） |
| 合计 | 1,930,590 | 100% | 与文件字节一致（sumCheck=true） |

另列（代码段内子集，不重复计入总账）：玩家可见文案字面量 **21,369 B**（strings.ts＋observations.ts＋roster.ts），其中 P-12 30 段约 7.1 KB。

图集降 q：**未启用**。当前低于预警线，不触发「降 q 不降分辨率」，无需 A-12 变更单。

---

## 4. 验证命令与结果

| 命令 | 结果 |
| --- | --- |
| `pnpm check` | tsc 0 error；**196/196** 单测通过；copy-scan 0 命中 |
| `node scripts/gates/run.mjs` | **6/6** 关闭（G6 覆盖 P12-01～08／11／12） |
| `pnpm accept:b6` | **13 PASS / 0 FAIL**（A1 已按 D-A-011 新线判，其余 12 项未改动） |
| `node scripts/qa-a2-b9.mjs` | 12/12 PASS（A2-G3 数据层） |
| `node scripts/shots-b9.mjs` | 5/5 PASS（B-04/05/07/13/14） |

新增/改动文件：

- 数据：`src/data/observations.ts`（新增）
- 存档/逻辑：`src/core/save.ts`、`src/core/placement.ts`、`src/core/store.ts`、`src/core/events.ts`
- UI：`src/ui/pages/codex.ts`、`src/ui/pages/album.ts`（新增）、`src/ui/pages/journal.ts`、`src/ui/pages/yard.ts`、`src/ui/router.ts`、`src/ui/shell.ts`、`src/app.ts`、`src/style.css`
- 渲染：`src/render/guestSign.ts`（`paintEmblem`）、`src/render/identityMarks.ts`（新增）
- 文案：`src/core/strings.ts`（`CODEX.observation*`、`ALBUM`）
- 门禁/验收：`scripts/gates/g6-observations.mjs`（新增）、`scripts/gates/run.mjs`、`scripts/copy-scan.mjs`、`scripts/acceptance/b6.mjs`（新体积线＋相册迁移断言）、`scripts/qa-a2-b9.mjs`（新增）、`scripts/shots-b9.mjs`（新增）
- 测试：`tests/observations.test.ts`（新增）、`tests/album.test.ts`（新增）、`tests/placement.test.ts`、`tests/migration.test.ts`

开发调试钩子（仅 `?debug=1` 且 dev 构建）：`debugPhoto / debugAlbum / debugVisits / debugOpenAlbum`；正式单文件 grep 不到属预期。

---

## 5. 产物位置

- 回执：`docs/v3/A2-B9-CLIENT-ACK.md`；共享 `v3-handoff/A2-B9-CLIENT-ACK.md`
- dev 单文件：`v3-handoff/a2-b9-dev/index.html`（1,933,449 B）
- 截图：`v3-handoff/a2-b9/`（detail／silhouette／album 各三档，共 9 张）
- 证据 JSON：`docs/v3/a2-g3-report.json`、`docs/v3/a2-g3-browser.json`、`docs/v3/a2-b9-size.json`

## 6. 待办去向

1. QA 对 B-14 三档截图做人工判读签字；B-13 已用 18 张解码＋截图双证。
2. P-12 V1.1 已定稿并复跑：P12-01～08／11／12 全绿，单文件与 dev 包已重建；本批可直接进 QA 签字。
