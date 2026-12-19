# A2 批次 11 · 分段回归与准出判定（r2）

| 项目 | 内容 |
| --- | --- |
| 批次 | 11（A2-G5 整版回归与准出） |
| 日期 | 2026-12-19 |
| 被测 dev | `v3-handoff/a2-b10-r2/index.html` · **1,937,631 B** · SHA-256 `0a92ecca91854f4b8f099de9d9f5146da9c980143f73d28dd8b5f92d8297b99b` |
| 被测 prod | `v3-handoff/a2-b10-r2/prod.html` · **1,934,302 B** · SHA-256 `e80f541b9cf8d3fb82bf8db155083785ba2820eaf51ea681e294d99962640563` |
| 旧包对照 | `v3-handoff/a2-b10-dev/index.html` · 1,937,631 B · `ec903001…656d5028` |
| 包差异 | 与旧包字节级仅 **4 B 不同**（偏移 1548530/1548894 两段）：`crown-gloomcap-s1` anchor.y 175→194、`crown-gloomcap-s3` 31→65；32 张美术 PNG/WebP 与图集哈希未变 |
| 结论 | **A2-G4 5/5（批次 10 可收口）**；**A2-G5 5/6，不准出**：R-01 因 A2-L-08 回拨锁定回归判 FAIL（S2），R-02／R-03／R-04／R-05／R-06 全 PASS |

---

## 1. 分段执行结果

| 段 | 用例 | 结果 | 关键实测 |
| --- | --- | --- | --- |
| R-01 | 全量准入 | **FAIL** | A-1：67 PASS／1 SKIP（DEC-10，T-A-009 书面作废）／0 FAIL；A-2：**56 PASS／1 FAIL**（A2-L-08）。唯一阻断见 §3 |
| R-02 | 人工 30–33 屏三档 | **PASS** | 11 状态 × 360/390/430 = **33 张**；页面横向滚动 0、非滚动容器溢出 0；768×1024 单点：无横向滚动、36 格最小 **120 px** |
| R-03 | 三时区 | **PASS** | Asia/Shanghai／UTC／America/New_York 各 `tsc --noEmit` 0 错、单测 **196/196**；A2-J-16 三时区同参同结果、`dayKey` 固定 Asia/Shanghai、无重复跨日判定 |
| R-04 | §6.1 十二条硬阻断 | **PASS（12/12 留证）** | 逐条映射见 §2 |
| R-05 | 体积／网络 | **PASS（预警口径）** | dev 1,937,631 B、prod 1,934,302 B，均低于预警线 1,966,080 B；prod 发布形态总请求 2（含 document）、非文档请求 **0**、无第三方域 |
| R-06 | 存档兼容 | **PASS** | A1-MIG-01～07 全 PASS：V1 `ver=2`＋坐标折算、V2 坐标/角度保留、V3 缺字段回填、未知件丢弃、越界回折叠、升级件回背包不丢件、往返 2,618 B 无位图 |

> 口径说明：R-01 的 A-1 段在旧包全量执行（A1 66 PASS／1 UNIMPL／1 SKIP），r2 上补跑 `CNT-03` 与 `MIG` 使 `UNIMPL` 清零 → 67 PASS／1 SKIP。A-2 唯一 FAIL 为 L-08；其余段按 PM 口径只判断是否受两处 anchor 影响，均不受影响。

---

## 2. R-04 · 十二条硬阻断逐条落点

| # | 条件 | 证据 | 判定 |
| ---: | --- | --- | :---: |
| 1 | `pnpm check` 三时区全绿 | 3×`tsc` 0 错、3×`node --test` 196/196、`copy-scan` 0 | PASS |
| 2 | 196 条单测全绿、基线零弱化 | `tests/*.test.ts` 196/196（三时区一致） | PASS |
| 3 | 旧档三档不崩、不丢已购、坐标迁移 | A1-MIG-01/02/03/04/05/07（r2 复跑） | PASS |
| 4 | 同 `dayKey` 10 次同 id；跨 06:00 恰 1 次；保底 10 次 | A2-J-05＝10/10 同 `CH-01|pool`；A2-J-15；`beast.test.ts` 保底序列 | PASS |
| 5 | 来院 Δ绒币 0、材料 ∈{1,2}、bond ∈{0,1}、无 `caught` | A2-L-02 80→80→80→80；A2-L-03 fiber×2；A2-L-04 20→21；A2-L-14 `caught=0` | PASS |
| 6 | 相册 ≤30 且无位图；存档 ≤512 KB | A2-B-01/B-02/B-16；A1-MIG-06 2,618 B、`data:image=0` | PASS |
| 7 | 24 件逐件可摆；36 格上限 9／18；拥有 ≤44 | A1-CNT-01 24/24；A1-CNT-05 18 件；A1-CAP-05 9 件 | PASS |
| 8 | 六标签 6/7/7/6/6/6＝38；`codex.furniture≥10` | G5 校验 38；A1-TAG-03 材料 125；A1-CNT-03 dev `?debug=1` 10/10 落格 | PASS |
| 9 | 图鉴分母恒 50 | A1-CNT-02 24/50；A2-B-09 合影前后 3/50 | PASS |
| 10 | 30 段观察／30 组外观唯一 | A2-B-06 30 键、61–72 字、去重；A2-B-10 30/30 | PASS |
| 11 | `copy-scan` 0 命中 | `copy-scan: 0 命中` | PASS |
| 12 | 360/390/430 无横向滚动、格宽 ≥44、768 抽查、人兽不遮挡 | R-02 33 屏 0 溢出；768 格宽 120；A2-L-09 三档区间不重叠 | PASS |

---

## 3. 阻断缺陷 · A2-B11-QA-01（S2，阻塞准出）

| 项 | 内容 |
| --- | --- |
| 用例 | A2-L-08（回拨锁定期间不判，解除后同一天不重判） |
| 影响 | A2-G2 由 14/14 退化为 **13/14**；R-01 由全绿退化为 **56/57**；A2-G5 无法 6/6 |
| 复现 | ① 打开 r2 dev `?debug=1`；② 注入 `lastSeenAt=2026-12-19 12:00`、`beast.lastJudgeDayKey=2026-12-19`、`missStreak=2`；③ 运行中把 `Date.now` 回拨到 2026-12-18 12:00；④ 读 `.clock-banner` 与 `beastState()`；⑤ 恢复正常时间再读 |
| 预期 | 回拨期横幅 `clock-banner is-visible`；`lastJudgeDayKey` 仍 2026-12-19、`missStreak` 仍 2、`visits` 不变；恢复后横幅收起、不重判 |
| 实际 | 回拨期横幅无 `is-visible`；`lastJudgeDayKey` 变 **2026-12-18**、`missStreak` 0、`lastSeenAt` 被覆写为 **1797566400000**（回拨时刻）；恢复后横幅仍亮、`missStreak=1` |
| 根因 | 被测包 `persist/persistImmediate` 直接 `this.data.lastSeenAt=t`；b9 构建中的 `markSeen(t)=Math.max(lastSeenAt,t)` 单调修复**未进入本包**。当前 `src/core/store.ts` 亦无 `markSeen`，即 b9 的 L-08 修复未合并回主线 |
| 代码对照 | `qa-shots/v3a/b11/l08-build-diff.json`：r2 `persist(t){this.data.lastSeenAt=t…}`；b9 `persist(t){this.markSeen(t)…}`＋`markSeen(t){this.data.lastSeenAt=Math.max(…)}` |
| 定性 | 非本次 anchor 改动引入；是 **r2 构建基线与 b9 不一致**，把已关闭的 S2 缺陷重新带回 |
| 建议 | 客户端从含 `markSeen` 的分支重出包，同时保留两处 gloomcap anchor（194／65）；新包给出字节与 SHA；QA 只复跑 A2-L-08、R-01 受影响项与 R-05，其余沿用本报告 |

---

## 4. 脚本夹具修正（非产品缺陷，留痕）

| 用例 | 首跑现象 | 原因 | 处理 |
| --- | --- | --- | --- |
| A2-J-12／J-14 | 昨日同只 score=2、连续重复 | 夹具仍用 `visitors.current` 表达昨日兽客；P-11 §8／A2-B8 回执规定取 `beast.lastBeastId` | 改为注入 `beast.lastBeastId/visits/lastVisitDay` 后 16/16 PASS |
| A2-L-11／L-13 | 台词期望 `undefined`、归因期望 `undefined` | 包内压缩变量名由 `la/wo` 变为 `xs/Oo`，旧正则失效 | 改为按文本锚点解析数组/对象后 13/14 PASS（余 L-08 为真缺陷） |

---

## 5. G4 · 批次 10 r2 签字

| 用例 | 判定 | 依据 |
| --- | :---: | --- |
| A2-A-01 32 张齐 | PASS | 8/8 新图＋24/24 引用在位，artId 唯一 32 |
| A2-A-02 六族可指认 | PASS | 沿用批次 10 六族 × 三档判读；r2 美术像素与图集未变 |
| A2-A-03 族冠/名牌不打架 | **PASS** | CH-26 s1/s2/s3 × 360/390/430：冠→头透明间隙 **0／0／0** 逻辑 px；旧包同口径 5.5／0／11；s2 按原判读 +3.5（0–8 内）；三档无遮眼/遮嘴、无横向溢出 |
| A2-A-04 图集无重复 | PASS | 8 张哈希互异、atlas 1024×256、8 槽在框内 |
| A2-A-05 尺寸/体积/透明 | PASS | 8/8 尺寸与字节一致、alpha 齐、WebP ≤12 KB、atlas ≤160 KB |

> 结论：**A2-G4 5/5，批次 10 QA 侧收口**。`preview/family-badges-24.png` 的 gloomcap s1/s3 仍为旧头型示意，按 PM 口径不用于判 FAIL。签字页见 `A2-B10-R2-SIGNOFF.md`。

---

## 6. 准出判断与下一步

| 门禁 | 状态 | 说明 |
| --- | :---: | --- |
| A2-G4 | **5/5** | 批次 10 可收口（QA 已签，美术/客户端/PM 会签待补） |
| A2-G5 | **5/6** | R-01 FAIL（A2-L-08）；R-02/03/04/05/06 PASS |
| 准出 | **不准出** | 12-23 三方签署目标不变，但须先消除 A2-B11-QA-01 |

**下一步（按优先级）**：
1. 客户端重出包：保留 `crown-gloomcap-s1 anchor=194`、`s3 anchor=65`，补回 `markSeen` 单调 `lastSeenAt`；
2. 新包交付字节＋SHA；QA 复跑 **A2-L-08**、R-01 受影响项、R-05；
3. A2-L-08 转 PASS 后 R-01 全绿 → A2-G5 6/6 → PM／QA／客户端三方签署。

---

## 7. 证据索引（工作区）

| 内容 | 路径 |
| --- | --- |
| A-1 全量（旧包） | `qa-shots/v3a/b11/a1/qa-a1-report.json` |
| A-1 CNT-03（r2 dev） | `qa-shots/v3a/b11/cnt03-dev/` |
| A-2 J（r2，16/16） | `qa-shots/v3a/b11/r03-tz/a2-j-report.json` |
| A-2 L（r2，13/14） | `qa-shots/v3a/b11/a2-g2-r2r2/a2-l-report.json` |
| A-2 B（r2，19/19） | `qa-shots/v3a/b11/a2-g3-r2/a2-g3-report.json` |
| A2-A-03（r2） | `qa-shots/v3a/b11/a2-a03/a2-a03-report.json`＋9 张截图 |
| A2-A-01/04/05（r2） | `qa-shots/v3a/b11/a2-g4-r2/a2-art-check.json` |
| R-02 33 屏 | `qa-shots/v3a/b11/a2-g5-shots/a2-r02-report.json`＋33 张 PNG |
| R-04 768 抽查 | `qa-shots/v3a/b11/r04-768/r04-768.json` |
| R-05 | `qa-shots/v3a/b11/r05-prod/` |
| R-06 | `qa-shots/v3a/b11/r06-mig/` |
| L-08 构建对照 | `qa-shots/v3a/b11/l08-build-diff.json` |
| 三时区静态门禁 | `qa-shots/v3a/b11/logs/` |
