# pkemmo 美术资源盘点与联系表

| 项 | 内容 |
| --- | --- |
| 盘点范围 | 仓库 `main` 分支工作区全量图片（`.git` 除外），含根目录、`v2/public/assets`、`v2/docs/shots`、`qa-evidence-1aed421` |
| 图片总数 | **74** 张（运行时素材 33 + 文档证据 32 + 根目录 QA 9） |
| 盘点日期 | 2026-12-18 |
| 总览图 | [art-contact-sheet.png](art-contact-sheet.png)（2800×6896，全部 74 张缩略 + 图集局部放大） |
| 是否改动仓库 | 否，只读盘点，未改代码、未删除或移动任何文件 |

## 一、结论先说

1. **真正在跑的美术资源只有 33 张，全部在 `v2/public/assets/`**，且逐张能被代码路径命中：建筑 20 + 匾额竖幌 6 + 景致 5 + 两张 2x 图集（服饰、装饰）。
2. **V1（根目录「契兽·共鸣」Demo）没有任何美术源文件**。README 明确「无任何外部图片、字体或音频资源，全部程序化生成」，本次盘点也确认根目录 `src/` 下零图片。
3. **根目录 `qa-evidence-1aed421/` 的 9 张截图不属于 V1**。画面是 V2 客栈玩法（同 390×844@DPR2、同 HUD），来自 PR #15 的 QA 回归，放在仓库根而未归档。
4. **A-06-STYLE-GUIDE.md 不存在**：全仓文件检索与 1 个历史提交的全量文件列表里都没有该文件，也没有任何文档引用它。清单中按「缺失」登记，未代为补写。
5. 文档证据 32 张中，**5 张是历史/过程对比图**（`a05a04b-before`、`-costume`、`-decor`、`-decor-off`、`g01-live-preview`），仍有存档价值但已不在验收链路上。

## 二、批次口径

| 批次 | 内容 | 张数 | 落盘位置 |
| --- | --- | ---: | --- |
| A-02 | 建筑原图（田圃 / 歇山客栈 / 兽舍 / 灯台）+ 对应匾额 | 10 | `v2/public/assets/buildings/` |
| A-04a | 建筑真图（面坊 / 木作坊 / 仓房 / 茶棚 / 石灯 / 门楼）+ 匾额竖幌 + 5 套景致 | 21 | `v2/public/assets/buildings/`、`/scenery/` |
| A-04b | 30 件装饰 2x 交付页 | 1 | `v2/public/assets/scenery/` |
| A-05 | 服饰 8 变体 × 5 部件图集 | 1 | `v2/public/assets/actor/costume/` |
| C-02 | 等距相机 4 档验收截图 | 4 | `v2/docs/shots/` |
| C-03 | 建造流程 + 匾额四态截图 | 13 | `v2/docs/shots/` |
| G-01 | 客栈循环截图 | 7 | `v2/docs/shots/` |
| A-04b / A-05 / BENCH | 联系表与性能对照截图 | 8 | `v2/docs/shots/` |
| QA | PR #15 playtest 回归截图 | 9 | `qa-evidence-1aed421/` |

## 三、运行时素材（33 张，全部在用）

| 路径 | 尺寸 | 格式 | 用途 | 是否在用 | 批次 |
| --- | --- | --- | --- | --- | --- |
| `v2/public/assets/buildings/build-field-nw.png` | 97×53 | PNG / RGBA8 | 田圃 · nw 视角精灵（1x 裁切） | 是（buildArt 启动合图） | A-02 |
| `v2/public/assets/buildings/build-field-ne.png` | 97×53 | PNG / RGBA8 | 田圃 · ne 视角精灵（1x 裁切） | 是（buildArt 启动合图） | A-02 |
| `v2/public/assets/buildings/build-inn-nw.png` | 169×156 | PNG / RGBA8 | 歇山客栈 · nw 视角精灵（1x 裁切） | 是（buildArt 启动合图） | A-02 |
| `v2/public/assets/buildings/build-inn-ne.png` | 169×156 | PNG / RGBA8 | 歇山客栈 · ne 视角精灵（1x 裁切） | 是（buildArt 启动合图） | A-02 |
| `v2/public/assets/buildings/build-pen-nw.png` | 117×96 | PNG / RGBA8 | 兽舍 · nw 视角精灵（1x 裁切） | 是（buildArt 启动合图） | A-02 |
| `v2/public/assets/buildings/build-pen-ne.png` | 116×96 | PNG / RGBA8 | 兽舍 · ne 视角精灵（1x 裁切） | 是（buildArt 启动合图） | A-02 |
| `v2/public/assets/buildings/build-lamp-nw.png` | 33×67 | PNG / RGBA8 | 灯台 · nw 视角精灵（1x 裁切） | 是（buildArt 启动合图） | A-02 |
| `v2/public/assets/buildings/build-lamp-ne.png` | 33×67 | PNG / RGBA8 | 灯台 · ne 视角精灵（1x 裁切） | 是（buildArt 启动合图） | A-02 |
| `v2/public/assets/buildings/build-noodle-nw.png` | 93×109 | PNG / RGBA8 | 面坊 · nw 视角精灵（1x 裁切） | 是（buildArt 启动合图） | A-04a |
| `v2/public/assets/buildings/build-noodle-ne.png` | 93×109 | PNG / RGBA8 | 面坊 · ne 视角精灵（1x 裁切） | 是（buildArt 启动合图） | A-04a |
| `v2/public/assets/buildings/build-wood-nw.png` | 85×100 | PNG / RGBA8 | 木作坊 · nw 视角精灵（1x 裁切） | 是（buildArt 启动合图） | A-04a |
| `v2/public/assets/buildings/build-wood-ne.png` | 85×100 | PNG / RGBA8 | 木作坊 · ne 视角精灵（1x 裁切） | 是（buildArt 启动合图） | A-04a |
| `v2/public/assets/buildings/build-granary-nw.png` | 97×126 | PNG / RGBA8 | 仓房 · nw 视角精灵（1x 裁切） | 是（buildArt 启动合图） | A-04a |
| `v2/public/assets/buildings/build-granary-ne.png` | 97×126 | PNG / RGBA8 | 仓房 · ne 视角精灵（1x 裁切） | 是（buildArt 启动合图） | A-04a |
| `v2/public/assets/buildings/build-tea-nw.png` | 106×127 | PNG / RGBA8 | 茶棚 · nw 视角精灵（1x 裁切） | 是（buildArt 启动合图） | A-04a |
| `v2/public/assets/buildings/build-tea-ne.png` | 106×127 | PNG / RGBA8 | 茶棚 · ne 视角精灵（1x 裁切） | 是（buildArt 启动合图） | A-04a |
| `v2/public/assets/buildings/build-lantern-nw.png` | 29×63 | PNG / RGBA8 | 石灯 · nw 视角精灵（1x 裁切） | 是（buildArt 启动合图） | A-04a |
| `v2/public/assets/buildings/build-lantern-ne.png` | 29×63 | PNG / RGBA8 | 石灯 · ne 视角精灵（1x 裁切） | 是（buildArt 启动合图） | A-04a |
| `v2/public/assets/buildings/build-gate-nw.png` | 79×125 | PNG / RGBA8 | 门楼 · nw 视角精灵（1x 裁切） | 是（buildArt 启动合图） | A-04a |
| `v2/public/assets/buildings/build-gate-ne.png` | 79×125 | PNG / RGBA8 | 门楼 · ne 视角精灵（1x 裁切） | 是（buildArt 启动合图） | A-04a |
| `v2/public/assets/buildings/sign-xieshan.png` | 72×36 | PNG / RGBA8 | 匾额「歇山」 · 歇山客栈墙面横匾 | 是（独立匾额图层） | A-02 |
| `v2/public/assets/buildings/sign-shoushe.png` | 72×36 | PNG / RGBA8 | 匾额「兽舍」 · 兽舍墙面横匾 | 是（独立匾额图层） | A-02 |
| `v2/public/assets/buildings/sign-mian.png` | 60×32 | PNG / RGBA8 | 匾额「面」 · 面坊墙面横匾 | 是（独立匾额图层） | A-04a |
| `v2/public/assets/buildings/sign-cang.png` | 60×32 | PNG / RGBA8 | 匾额「仓」 · 仓房墙面横匾 | 是（独立匾额图层） | A-04a |
| `v2/public/assets/buildings/sign-cha-compact.png` | 31×61 | PNG / RGBA8 | 竖幌「茶」 · 茶棚 compact 竖幌 | 是（独立匾额图层） | A-04a |
| `v2/public/assets/buildings/sign-xianshan-compact.png` | 31×61 | PNG / RGBA8 | 竖幌「闲山」 · 歇山客栈 compact 竖幌 | 是（独立匾额图层） | A-04a |
| `v2/public/assets/scenery/deco-bamboo.png` | 58×99 | PNG / RGBA8 | 夜竹听风（景致套系合成图） | 是（DECOR_ART 合图） | A-04a |
| `v2/public/assets/scenery/deco-moss.png` | 62×37 | PNG / RGBA8 | 苔石听泉（景致套系合成图） | 是（DECOR_ART 合图） | A-04a |
| `v2/public/assets/scenery/deco-autumn.png` | 71×70 | PNG / RGBA8 | 晒秋（景致套系合成图） | 是（DECOR_ART 合图） | A-04a |
| `v2/public/assets/scenery/deco-chess.png` | 71×73 | PNG / RGBA8 | 月下棋局（景致套系合成图） | 是（DECOR_ART 合图） | A-04a |
| `v2/public/assets/scenery/deco-flowers.png` | 49×59 | PNG / RGBA8 | 篱边花事（景致套系合成图） | 是（DECOR_ART 合图） | A-04a |
| `v2/public/assets/scenery/deco-a04b-atlas@2x.png` | 1024×1024 | PNG / RGBA8 | A-04b 30 件装饰 2x 交付页（6 套 × 5 件） | 是（decorArt 读 JSON 切 30 帧） | A-04b |
| `v2/public/assets/actor/costume/costume-atlas@2x.png` | 1024×960 | PNG / RGBA8 | A-05 服饰图集（8 变体 × 5 部件 = 40 帧） | 是（costumeArt 降 1x） | A-05 |

> 两张图集都有同名 `.json` 索引（`deco-a04b-atlas@2x.json`、`costume-atlas@2x.json`）。JSON 不是图片，未计入 74 张，但属于交付物的一部分，改名或移动 .png 必须同步 .json。

## 四、V2 文档证据截图（32 张）

| 路径 | 尺寸 | 格式 | 用途 | 是否在用 | 批次 |
| --- | --- | --- | --- | --- | --- |
| `v2/docs/shots/a04b-decor-contact.png` | 1048×1040 | PNG / RGBA8 | A-04b 30 件装饰 6×5 目视复核联系表 | 是（A-04b §交付物） | A-04b |
| `v2/docs/shots/a05-collar-states.png` | 632×160 | PNG / RGBA8 | A-05 领扣四档状态条（S0–S3，38px 窗口） | 是（A-05 §2 / THRESHOLDS） | A-05 |
| `v2/docs/shots/a05-costume-variants.png` | 1024×768 | PNG / RGBA8 | A-05 8 变体穿着效果 4×2 联系表 | 是（A-05 §2 / THRESHOLDS） | A-05 |
| `v2/docs/shots/a05a04b-after.png` | 780×1688 | PNG / RGB8 | A-05 + A-04b 接入后全场景（draw call 7.97 均） | 是（BENCHMARK §证据） | BENCH |
| `v2/docs/shots/a05a04b-before.png` | 780×1688 | PNG / RGB8 | A-05 + A-04b 接入前全场景对照 | 否（历史对比图，BENCHMARK 只引 after） | BENCH |
| `v2/docs/shots/a05a04b-costume.png` | 780×1688 | PNG / RGB8 | A-05 服饰接入单项对照 | 否（分项过程图，未进验收文档） | BENCH |
| `v2/docs/shots/a05a04b-decor-off.png` | 780×1688 | PNG / RGB8 | A-04b 装饰关闭单项对照 | 否（分项过程图，未进验收文档） | BENCH |
| `v2/docs/shots/a05a04b-decor.png` | 780×1688 | PNG / RGB8 | A-04b 装饰开启单项对照 | 否（分项过程图，未进验收文档） | BENCH |
| `v2/docs/shots/c03-01-ghost-inn.png` | 780×1688 | PNG / RGB8 | C-03 幽灵预览（12 绘制项：占地格 + 建筑 + 箭头 + 匾额） | 是（C-03 §7） | C-03 |
| `v2/docs/shots/c03-02-constructing.png` | 780×1688 | PNG / RGB8 | C-03 确认后 300ms 施工态（constructing=1） | 是（C-03 §7） | C-03 |
| `v2/docs/shots/c03-03-env.png` | 780×1688 | PNG / RGB8 | C-03 环境值累计 +1.24（4 个夜竹） | 是（C-03 §7） | C-03 |
| `v2/docs/shots/c03-04-entrance-warning.png` | 780×1688 | PNG / RGB8 | C-03 入口未连路提示（仅提示不阻断） | 是（C-03 §7） | C-03 |
| `v2/docs/shots/c03-05-stress60.png` | 780×1688 | PNG / RGB8 | C-03 60 栋压力场景（draw call 8 / items 2368） | 是（C-03 §7） | C-03 |
| `v2/docs/shots/c03-06-actor-free.png` | 780×1688 | PNG / RGB8 | C-03 角色自由站位小数坐标 | 是（C-03 §7） | C-03 |
| `v2/docs/shots/c03-07-plaque-ne.png` | 780×1688 | PNG / RGB8 | C-03 匾额层翻转校验：ne 正视角 | 是（C-03 §10.3） | C-03 |
| `v2/docs/shots/c03-07-plaque-ne_m.png` | 780×1688 | PNG / RGB8 | C-03 匾额层翻转校验：ne 镜像态（flipX 恒为 1） | 是（C-03 §10.3） | C-03 |
| `v2/docs/shots/c03-07-state-ne.png` | 780×1688 | PNG / RGB8 | C-03 建筑四态校验：ne 正视角 | 是（C-03 §10.3） | C-03 |
| `v2/docs/shots/c03-07-state-ne_m.png` | 780×1688 | PNG / RGB8 | C-03 建筑四态校验：ne 镜像态 | 是（C-03 §10.3） | C-03 |
| `v2/docs/shots/c03-07-state-nw.png` | 780×1688 | PNG / RGB8 | C-03 建筑四态校验：nw 正视角 | 是（C-03 §10.3） | C-03 |
| `v2/docs/shots/c03-07-state-nw_m.png` | 780×1688 | PNG / RGB8 | C-03 建筑四态校验：nw 镜像态 | 是（C-03 §10.3） | C-03 |
| `v2/docs/shots/c03-07-states.png` | 780×1688 | PNG / RGB8 | C-03 建筑/匾额四态总览 | 是（C-03 §10.3） | C-03 |
| `v2/docs/shots/g01-arrive.png` | 780×1688 | PNG / RGB8 | G-01 客人到店状态 | 是（G-01 §12） | G-01 |
| `v2/docs/shots/g01-build-390.png` | 780×1688 | PNG / RGB8 | G-01 390 宽建造面板实拍（建造 + 入住同屏） | 是（G-01 复现记录） | G-01 |
| `v2/docs/shots/g01-checkout.png` | 780×1688 | PNG / RGB8 | G-01 退房结算状态 | 是（G-01 §12） | G-01 |
| `v2/docs/shots/g01-full.png` | 780×1688 | PNG / RGB8 | G-01 满房状态 | 是（G-01 §12） | G-01 |
| `v2/docs/shots/g01-leave.png` | 780×1688 | PNG / RGB8 | G-01 离店状态 | 是（G-01 §12） | G-01 |
| `v2/docs/shots/g01-live-preview.png` | 500×675 | PNG / RGB8 | G-01 实机预览小图（500×675，非标准 DPR2 截图） | 部分（仅预览用，非验收口径） | G-01 |
| `v2/docs/shots/g01-multi-inn.png` | 780×1688 | PNG / RGB8 | G-01 多客栈分房（第二栋有客在住） | 是（G-01 §12） | G-01 |
| `v2/docs/shots/iso-z040-night.png` | 780×1688 | PNG / RGB8 | C-02 D2 验收图：最远视野 + 夜间三态 | 是（C-02 D2 主证据） | C-02 |
| `v2/docs/shots/iso-z040.png` | 780×1688 | PNG / RGB8 | C-02 只读总览视角（z=0.40）验收图 | 是（C-02 §5 表格） | C-02 |
| `v2/docs/shots/iso-z055.png` | 780×1688 | PNG / RGB8 | C-02 可操作下限视角（z=0.55）验收图 | 是（C-02 §5 表格） | C-02 |
| `v2/docs/shots/iso-z080.png` | 780×1688 | PNG / RGB8 | C-02 默认视角（z=0.80，首屏 13 栋）验收图 | 是（C-02 §5 表格） | C-02 |

## 五、根目录 QA 截图（9 张）

| 路径 | 尺寸 | 格式 | 用途 | 是否在用 | 批次 |
| --- | --- | --- | --- | --- | --- |
| `qa-evidence-1aed421/01-default-view.png` | 780×1688 | PNG / RGB8 | V2 客栈玩法 QA 回归：默认主视图（HUD + 场景） | 否（无文档/代码引用，仅归档） | QA |
| `qa-evidence-1aed421/02-build-panel.png` | 780×1688 | PNG / RGB8 | V2 客栈玩法 QA 回归：建造面板展开 | 否（无文档/代码引用，仅归档） | QA |
| `qa-evidence-1aed421/03-placed-inn.png` | 780×1688 | PNG / RGB8 | V2 客栈玩法 QA 回归：客栈放置完成 | 否（无文档/代码引用，仅归档） | QA |
| `qa-evidence-1aed421/04-guest-waiting.png` | 780×1688 | PNG / RGB8 | V2 客栈玩法 QA 回归：客人在店外等待 | 否（无文档/代码引用，仅归档） | QA |
| `qa-evidence-1aed421/05-registering-behind-hud.png` | 780×1688 | PNG / RGB8 | V2 客栈玩法 QA 回归：入住流程被 HUD 遮挡检查 | 否（无文档/代码引用，仅归档） | QA |
| `qa-evidence-1aed421/06-checkout-behind-hud.png` | 780×1688 | PNG / RGB8 | V2 客栈玩法 QA 回归：退房流程被 HUD 遮挡检查 | 否（无文档/代码引用，仅归档） | QA |
| `qa-evidence-1aed421/07-three-guests.png` | 780×1688 | PNG / RGB8 | V2 客栈玩法 QA 回归：三客同屏压力 | 否（无文档/代码引用，仅归档） | QA |
| `qa-evidence-1aed421/08-build-block-warning.png` | 780×1688 | PNG / RGB8 | V2 客栈玩法 QA 回归：建造阻断提示 | 否（无文档/代码引用，仅归档） | QA |
| `qa-evidence-1aed421/09-freeze-resume-black.png` | 780×1688 | PNG / RGB8 | V2 客栈玩法 QA 回归：冻结恢复黑屏用例 | 否（无文档/代码引用，仅归档） | QA |

## 六、风格规范文档（缺失）

| 路径 | 尺寸 | 格式 | 用途 | 是否在用 | 批次 |
| --- | --- | --- | --- | --- | --- |
| `A-06-STYLE-GUIDE.md` | — | Markdown | 预期为美术风格基调与规范（配色、笔触、命名、尺寸约定） | **文件不存在** | A-06（缺位） |

检索方式：全仓 `find` 文件名匹配 `A-06` / `STYLE-GUIDE`，以及 `git log --all --name-only` 全量历史文件名；均无结果，现有文档（A-04b / A-05 / C-02 / C-03 / G-01 / BENCHMARK / TEXTURE-BUDGET）也没有指向它的链接。

## 七、顺带发现（不改动，仅登记）

| 现象 | 说明 | 建议 |
| --- | --- | --- |
| QA 截图放在仓库根 | `qa-evidence-1aed421/` 与 `src/`、`v2/` 平级，容易被误认为 V1 素材 | 后续迁到 `v2/docs/qa/` 或加 `.gitignore` 不入库 |
| 截图命名不统一 | 有的带批次前缀（`c03-` / `g01-` / `iso-`），有的不带（`a05a04b-*`） | 下一批统一为 `<批次>-<序号>-<场景>.png` |
| A-04b 与 A-05 的 2x 页尺寸不一致 | 装饰 1024×1024，服饰 1024×960 | 已在各自文档登记，属有意为之，不用改 |
| 5 张过程图仍在库 | `a05a04b-before/-costume/-decor/-decor-off`、`g01-live-preview` | 保留作回归对照即可，不建议现在清理 |

## 八、资源规范速查（从现有文档归纳，供对齐用）

| 类别 | 逻辑尺寸 | 交付倍率 | 格式 | 锚点 / 裁切 |
| --- | --- | --- | --- | --- |
| 建筑精灵 | 按建筑包围盒（如客栈 169×156） | 1x | PNG RGBA8 | 按真实裁剪，锚点写在 `buildArt.generated.ts` |
| 匾额 / 竖幌 | 60×32 / 72×36 / 31×61 | 1x | PNG RGBA8 | 锚点 = manifest pivot × 画布 − trim |
| A-04b 装饰 | 80×96 设计格 | 2x | PNG RGBA8，alpha>0 裁切 | pivotTrimmed = pivot − trim × 2 |
| A-05 服饰 | 64×96 设计帧 | 2x | PNG RGBA8，开 mipmap、nearest | 脚底锚点 (32, 92) |
| 景致套系 | 1024² 源页合成 | 1x 输出 | PNG RGBA8 | 按套合成后取 DECOR_ART 锚点 |

双面（nw / ne）+ `flipX` 镜像共四态；匾额层独立绘制、`flipX` 恒为 1，不随建筑镜像。
