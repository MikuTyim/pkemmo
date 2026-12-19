# A-1 复审 S2 闭环回执（客户端）

日期：2026-12-19；分支：`feat/p09-batch-a`；未人工提交 git（工作区由环境自动落提交，HEAD `24f761c`）。

## 1. D-A-007 · 12 件 2×2 / FU-11 2×2

| 项 | 结果 |
| --- | --- |
| `FURNITURE_FOOTPRINTS` | 12 件 2×2：FU-02/03/06/07/08/11/12/13/16/18/19/24；FU-11 `w=2,h=2` |
| `furnitureArt.ts` | 同 12 件 `footprint=2`，FU-11 `pivotLocal=[88,176]` |
| content | 同 12 件 `footprint=2` |
| G5-⑦ | PASS：图纸 12 / content 12 / furnitureArt 12，FU-11=2×2 |
| 36 格账 | 9 件 2×2 按 (0/2/4, 0/2/4) 正好覆盖 36 格；第 10 件 `occupied` 被拒 |
| 单测 | `tests/decor.test.ts`「9 件 2×2 填满 36 格，第 10 件被拒」PASS |
| 验收 | A6 PASS：`2×2 content 12／图纸 12／art 12；9 件覆盖 36 格；第 10 件 TENTH:occupied` |

## 2. D-A-008 · 气质三档面板

- 六标签固定顺序：花香 / 温暖 / 安静 / 向阳 / 阴凉 / 湿润；节点 `class="decor-tag"`，稳定钩子 `data-tag="flower|warm|quiet|sun|shade|damp"`、`data-level="0|1|2"`。
- 三档：未亮 0 / 微亮 1–2 / 明亮 ≥3；只做视觉亮度与 `title`/`aria-label`，不显示件数。
- 候选 3 只：当前时段 inPeriod，按 P-11 §8 `hit → score → id` 取前 3，显示「名字 · 族名」；不足显示实有。
- 面板文本无数字、无「概率/保底」；进入布置页与每次摆放/收起/撤销/保存都刷新。
- `homestead.tags` 改为 `Record<TagId, number>`（TagId=flower/warm/quiet/sun/shade/damp），只含 `count>0` 键，空院 `{}`；旧档（数组/缺失）载入时从 `placed` 重算。
- 验收 B6 PASS：空院全未亮、摆三件「花香=1/温暖=1/向阳=0」、三件花香 `level=2`、候选恒 3 只（名字·族名），面板文本无数字/概率。

三档截图（workspace `docs/v3/`）：
`a1b4-decor-360/390/430.png`、`a1b4-decor-reload-360/390/430.png`、`a1b4-decor-bright-360/390/430.png`。

## 3. A1-MIG-07 · 迁移 bug 修复

根因：归一化时 `owned` 只补了「被接纳」的 placed 件；被重叠/越界/已下架拦下的件直接消失。

修复：`normalizeHomestead` 遍历全部旧 `placed` 输入，先把 `furnitureId` 补进 `owned`，再交给 `acceptPlacements` 过滤；合法件留在 `placed`，非法件退回 `owned`，总件数不减。

迁移前后件数对比（`pnpm accept:b6` A7 实测）：

```text
迁移前 placed 5 件 → 迁移后 placed 2 件（FU-01/FU-03）、owned 5 件（FU-01/FU-02/FU-03/FU-11/FU-99），总件数 5→5
```

单测：`tests/migration.test.ts`「A1-MIG-07 旧档重叠/已下架件：非法件退回 owned，合法件保留 placed，总件数不减」PASS。

## 4. 美术会签备注对齐

- 七件（FU-02/03/07/11/13/16/19）单测断言 `pivotLocal=[88,176]`，不断言 `pivot`；实测：
  `FU-02 pivot=(74.8,149.2)`、`FU-03 (79.2,105)`、`FU-07 (81.2,94.5)`、`FU-11 (60.5,183.2)`、`FU-13 (74.5,66.8)`、`FU-16 (28.5,160.5)`、`FU-19 (38.5,154.5)`。
- 覆盖在 `tests/furniture-art.test.ts`「D-A-007 七件改口径家具：2×2 且 pivotLocal [88,176]」PASS。
- 件底溢出：FU-14 最大 3.2 @2x、FU-11 2.8；契约底边上限按会签放宽到 ≤4 @2x，不重出图。已记入 `docs/v3/A1-B5-ART-SWAP.md` §5/§6。

## 5. 验证汇总

| 命令 | 结果 |
| --- | --- |
| `pnpm check` | 155 tests / 155 pass；copy-scan 0 命中 |
| `pnpm accept:b6` | 13 PASS / 0 FAIL |
| `pnpm gates` | 4/5；G1/G2/G3/G5 关闭，G4 属 A-2 批次 7（pickBeast/debug 注入） |
| `pnpm build && node scripts/inline-single.mjs` | 单文件 1.74 MB（验收读 1.76 MB，上限 1.80 MB），0 外链 |
| `node scripts/shots-decor.mjs` | 三档 ×（布置 / 刷新 / 明亮）共 9 张，交互与存档断言全 PASS |

单文件产物：`/workspace/pkemmo-t0eyho40/dist-single/index.html`（未复制到共享盘，避免把构建产物当交接文件）。
