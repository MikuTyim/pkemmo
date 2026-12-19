# A2 准出签署页 · r3

| 项 | 内容 |
| --- | --- |
| 单据 | `A2-REL-SIGNOFF-20261220-r3` |
| 批次 | A2 批次 11（A2-G5 整版回归与准出） |
| 日期 | 2026-12-20 |
| 被测 dev | `v3-handoff/a2-b10-r3/index.html` · **1,937,679 B** · SHA-256 `1113a83a7693736ccda1ce582c5dc72f13b4c7bff6d2e38dc36317101ca309c5` |
| 被测 prod | `v3-handoff/a2-b10-r3/prod.html` · **1,934,350 B** · SHA-256 `b7cd05010470250547cbbd1789b5a05cc7b8a7a2bf5ce9a064fd3b5fd8f6127a` |
| 冻结包 | `A2-G4-FREEZE-20261219` r2 · 79 文件／2,060,159 B · 78/78 SHA OK |
| 门禁 | **A2-G4 5/5 PASS** · **A2-G5 6/6 PASS** |
| QA 结论 | **同意准出（GO）** |
| 签署状态 | QA 已签；客户端、PM 待签（PM 环境恢复后补签） |

---

## 1. 门禁结论

| 门禁 | 结果 | 说明 |
| --- | :---: | --- |
| A2-G4 | **5/5** | A2-A-01/02/03/04/05 全 PASS；r3 上 A2-A-03 三档复测 gap 0/0/0、A2-A-05 抽查 PASS |
| A2-G5 | **6/6** | R-01 全量 PASS（A-2 57/57）；R-02 33 屏 0 溢出；R-03 三时区 196/196×3；R-04 12/12；R-05 1,934,350 B／非文档请求 0；R-06 MIG 8/8 |
| S1／S2 | 0 未关闭 | A2-B11-QA-01（A2-L-08）已在 r3 关闭 |

> 复用口径：r3 与 r2 仅差 `store.ts` 的 48 B（markSeen），R-02／R-03／R-06 按 PM 口径沿用 r2 结论；R-02 美术与 CSS 逐字节未变，R-03 三时区单测在 r3 期间重跑 196/196×3，R-06 存档结构未触及。

---

## 2. 签署材料清单

| # | 材料 | 文件／路径（包内） | 校验／状态 |
| ---: | --- | --- | --- |
| 1 | **G4 判读** | `materials/g4/A2-B10-R2-SIGNOFF.md`、`materials/g4/A2-A-02-A03-JUDGE.md`；r3 抽查 `materials/g5/a2-a03-r3.json`＋`materials/shots-a03/`（9 张） | 5/5 PASS；CH-26 s1/s2/s3 三档 gap 0/0/0 |
| 2 | **G5 六条** | `materials/g5/A2-B11-R3-QA-REPORT.md` | 6/6 PASS；R-01～R-06 全绿 |
| 3 | **R-02 33 屏** | `materials/shots-r02/`（33 张 PNG）、`materials/g5/a2-r02-r3.json` | 33/33 截屏；页面溢出 0；768 单点格宽 120 px |
| 4 | **L-08 证据** | `materials/g5/a2-l-r3.json`（14/14）、`materials/g5/a2-l-r2-fail.json`（r2 13/14 对照）、`materials/size/r3-diff.json`（+48 B markSeen） | r3 回拨锁定 PASS；横幅/判定/missStreak/恢复四项全对 |
| 5 | **体积构成** | `materials/size/a2-r3-size.json` | prod 1,934,350 B：图集 1,491,538（77.11%）／代码 441,865（22.84%）／骨架 947（0.05%）；sumCheck=true；距预警线 31,730 B |
| 6 | **A-13-CO-001 变更单** | `materials/a13/A-13-CO-001-CROWN-GLOOMCAP-ANCHOR.md`、`materials/a13/A-13-CO-001-QA-COUNTERSIGN.md` | PM 附条件签、美术已落地；QA 复验 PASS（A2-A-03 3/3、32/32 artId、64/64 像素哈希） |
| 7 | **冻结包 r2 哈希** | `materials/freeze/SHA256SUMS-a2-g4-freeze-r2.txt`、`materials/freeze/FREEZE-README.md` | 79 文件／2,060,159 B；`sha256sum -c` 78/78 OK；两图集哈希未变 |
| 8 | **遗留清单** | `materials/g5/A2-B11-R3-QA-REPORT.md` §4 | P1 带版、C 类不验收、文档口径、观察项、体积监控；不阻塞本版 |

> 逐文件 SHA-256、字节数与数量见 `A2-RELEASE-MATERIALS-r3.json`（与本页同目录）。材料根目录：`v3-handoff/qa-a2/release-r3/`。

---

## 3. 关键数值备查

| 项 | 数值 |
| --- | ---: |
| dev 1,937,679 B vs 预警线 1,966,080 B | −28,401 B |
| prod 1,934,350 B vs 预警线／准出线 | −31,730 B／−57,944 B |
| prod 非文档请求 | 0（总请求 2，含 document） |
| A-2 用例 | 57/57 PASS |
| A-1 用例 | 67 PASS／1 SKIP（A1-DEC-10，T-A-009 书面作废）／0 FAIL |
| R-02 截屏 | 33 张（360/390/430 × 11 状态） |
| 冻结包 | 79 文件／2,060,159 B／78 条 SHA 全 OK |

---

## 4. 签署

| 角色 | 姓名 | 结论 | 日期 |
| --- | --- | --- | --- |
| QA（测试QA） |  | **同意准出（GO）**：G4 5/5、G5 6/6，无未关闭 S1/S2 | 2026-12-20 |
| 客户端 |  |  |  |
| 项目经理（PM） |  |  |  |

**备注**：
1. 客户端签署前请确认 r3 接入读到 `gloomcap s1=194／s2=122／s3=65`，并确认 `markSeen` 已合并回主线。
2. PM 因环境问题暂未签，恢复后补签；本页 QA 结论不因补签顺序改变。
3. `preview/family-badges-24.png` 的 gloomcap s1／s3 为旧头型示意，不用于判 FAIL。

---

## 5. 包校验

| 项 | 值 |
| --- | --- |
| 材料根 | `v3-handoff/qa-a2/release-r3/` |
| 主签署页 | `v3-handoff/qa-a2/A2-RELEASE-SIGNOFF-r3.md` |
| 材料清单 JSON | `v3-handoff/qa-a2/release-r3/A2-RELEASE-MATERIALS-r3.json` |
| 材料文件数 | 见清单 JSON（含 33＋9 张截图） |
| 校验方式 | 对清单内每个文件 `sha256sum` 比对 `sha256` 字段 |
