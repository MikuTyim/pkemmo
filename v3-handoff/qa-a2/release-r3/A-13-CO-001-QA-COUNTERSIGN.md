# A-13-CO-001 · QA 复验会签

| 项 | 内容 |
| --- | --- |
| 变更单 | `A-13-CO-001`（A-13 族识标契约 · gloomcap 族冠 s1／s3 挂点修订） |
| 原件 | 美术统筹归档：`A-13-CO-001-CROWN-GLOOMCAP-ANCHOR.md`；本页为 QA 复验会签页 |
| 被测包 | r3 dev 1,937,679 B／`1113a83a…09c5`；r3 prod 1,934,350 B／`b7cd0501…127a` |
| 冻结包 | `A2-G4-FREEZE-20261219` r2 · 79 文件／2,060,159 B · 78/78 SHA OK |
| 复验日期 | 2026-12-20 |
| QA 结论 | **复验 PASS，同意关闭 A-13-CO-001**（客户端接入确认与 PM 补签另见准出签署页） |

## 1. 钉值核对

| artId | 要求 | r3 实测 | 判定 |
| --- | --- | --- | :---: |
| `crown-gloomcap-s1` | anchor.y 194 | 194 | PASS |
| `crown-gloomcap-s2` | anchor.y 122（不动） | 122 | PASS |
| `crown-gloomcap-s3` | anchor.y 65 | 65 | PASS |
| `pivot`／`size`／`box` | 不变 | 未变 | PASS |
| PNG／WebP | 32/32 字节与哈希不变 | 64/64 哈希对上 `32-INVENTORY.csv` | PASS |

## 2. 复验点（对照变更单 §6）

| # | 复验项 | 实测 | 判定 |
| ---: | --- | --- | :---: |
| 1 | CH-26 s1 三档 gap=0，不悬浮、不遮眼嘴 | 360／390／430 均 0 逻辑 px；目视无遮眼嘴 | PASS |
| 2 | CH-26 s2 gap 保持 +3.5 | 与 r2 同值；原判读 +3.5（0–8 内） | PASS |
| 3 | CH-26 s3 三档 gap=0 | 360／390／430 均 0 逻辑 px；冠坐于头顶花朵 | PASS |
| 4 | 其余 16 冠＋6 名牌无回归 | 美术字节与 r2 一致；沿用批次 10 PASS | PASS |
| 5 | 像素账 32/32 未变 | `32-INVENTORY.csv` 32 行、32 artId、64/64 哈希一致 | PASS |
| 6 | 冻结包 78/78 | `sha256sum -c SHA256SUMS.txt` 78/78 OK；79 文件／2,060,159 B | PASS |
| 7 | 客户端读到 194／65／122 | r3 包内三值在位；A2-A-03 运行期通过 | PASS |
| 8 | 预览图口径 | `family-badges-24.png` 两格旧头型示意，不用于判 FAIL | PASS |

## 3. 证据

- A2-A-03 r3：`release-r3/materials/a2-a03-r3.json`＋`shots-a03/`（9 张）
- 冻结包清单：`release-r3/materials/SHA256SUMS-a2-g4-freeze-r2.txt`
- r3 与 r2 差异：`release-r3/materials/r3-diff.json`（+48 B，markSeen；anchor 194／65 在）

## 4. 签署

| 角色 | 姓名 | 结论 | 日期 |
| --- | --- | --- | --- |
| QA（测试QA） |  | **复验 PASS，同意关闭** | 2026-12-20 |
| 客户端 |  | 待确认 r3 接入读到 194／65／122 |  |
| 项目经理（PM） |  | 已于 2026-12-19 附条件签；补签见准出页 |  |
| 美术统筹 |  | 已按钉值落地并重打 r2 | 2026-12-19 |
