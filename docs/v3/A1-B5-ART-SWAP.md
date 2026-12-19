# A-1 批次 5：占位色块 → manifest 真图替换清单

原则：一次性替换，不边到边改。本清单同时是「已替换记录」和「后续资源替换点」，家具包升级时重跑 `node scripts/sync-art.mjs` 即可整体换图。

## 1. 输入与校验

| 项 | 值 |
| --- | --- |
| 包目录 | `/trae/shared/agv2_2c0f9d043c5bd9dab3eed7fd1d945351dfdd94e4/v3-art/a1-furniture-24/` |
| 包文件 | `a1-furniture-24.tar.gz`，3.48 MB |
| SHA-256 | `9171698fb40a97816ad75f82a7140c10bf9b240dee1e55c9a3236f0a3baf45d9`（已核对一致） |
| manifest | `furniture/manifest.furniture.json`、`identity/manifest.identity.json` |
| 契约 | `FURNITURE-CLIENT.md`、`IDENTITY-CLIENT.md` |

## 2. 运行时落盘（脚本一次完成）

| 运行时路径 | 数量 | 来源 | 体积 |
| --- | --- | --- | --- |
| `public/art/v3/furniture/<category>/<artId>@2x.webp` | 24 | `webp` 字段，原样复制 | 95.9 KB |
| `public/art/v3/furniture/shadow/<artId>-shadow@2x.png` | 24 | `shadowFile` | 15.9 KB |
| `public/art/v3/furniture/icon/<artId>-icon.webp` | 24 | `icon` 转 128² WebP q82 | 100.9 KB |
| `public/art/v3/identity/crown/<crown>.webp` | 18 | `crowns[].webp` | 73 KB |
| `public/art/v3/identity/nameplate/<nameplate>.webp` | 6 | `nameplates[].webp` | 含上行 |
| `docs/v3/art/furniture/manifest.furniture.json` | 1 | 源头清单存档 | — |
| `docs/v3/art/identity/manifest.identity.json` | 1 | 源头清单存档 | — |
| `src/data/furnitureArt.ts` | 1 | 生成表，运行时消费 | — |
| `src/data/identityArt.ts` | 1 | 生成表，A-2 消费 | — |

命令：

```bash
node scripts/sync-art.mjs          # 默认读共享包；--src 可换包；--no-icons 跳过缩略图
```

## 3. 代码替换点

| 位置 | 替换内容 | 状态 |
| --- | --- | --- |
| `src/data/furnitureArt.ts` | 24 件 `box/shadowBox/pivot/pivotLocal/size/layer/rot` 全量数据 | 已由脚本生成 |
| `src/render/yard.ts` `buildFurnitureManifest()` | 改为消费生成表，不再拼旧路径 | 已替换 |
| `src/render/yard.ts` `paintItem()` | 按 `pivotLocal` 定位、按 `box` 裁切、按 44 逻辑格缩放；本体与影子同一 pivot | 已替换 |
| `src/render/yard.ts` 影子 | 独立影子层，走 `shadowBox`，不再用椭圆占位（缺图时才回退） | 已替换 |
| `src/render/yard.ts` 排序 | back/front 两组内按 `cy → artId` | 已替换 |
| `src/ui/pages/decor.ts` 列表 | 缩略图改 `<img>` 消费 `icon`；空列表显示「还没有家具」 | 已替换 |
| `src/ui/pages/decor.ts` 拖拽浮层 | 真图缩略图；`draggable=false` 防止原生图片拖拽抢 pointer | 已替换 |
| `src/render/yard.ts` 占位画布 | 仅作为缺图/404 回退保留，正常不再触发 | 保留回退 |
| `scripts/inline-single.mjs` | 自动内联 `dist/art` 下全部图片，无需改脚本 | 无需改 |
| `src/core/save.ts` 小院归一化 | 摆放中的家具补进 `owned`，旧档列表不为空 | 已替换 |

替换后不再逐件改代码：家具图升级只需重跑 `sync-art.mjs`，再跑 `pnpm check` 与 `node scripts/acceptance/b6.mjs`。

## 4. 24 件逐件对照表

`@2x` 图片按 1 格 = 44 逻辑 px 出图；`pivotLocal` 为 1×1 `[44,88]`、2×2 `[88,176]`。表中 box/shadowBox 单位为 @2x 像素。

| 编号 | 名称 | 类目 | 占格 | 层 | rot | 本体 | 影子 | 图标 | 图片尺寸 | box | shadowBox | pivot |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| FU-01 | 苔垫矮凳 | seat | 1×1 | back | 4 | `seat/fu-01-seat@2x.webp` | `shadow/fu-01-seat-shadow@2x.png` | `icon/fu-01-seat-icon.webp` | 78×72 | 5.5,18.2,83.8,90 | 9,72,80,96 | 38.5,69.8 |
| FU-02 | 藤编摇椅 | seat | 2×2 | back | 2 | `seat/fu-02-seat@2x.webp` | `shadow/fu-02-seat-shadow@2x.png` | `icon/fu-02-seat-icon.webp` | 150×146 | 13.2,26.8,163,172.2 | 19,145,160,184 | 74.8,149.2 |
| FU-03 | 原木长凳 | seat | 2×2 | back | 4 | `seat/fu-03-seat@2x.webp` | `shadow/fu-03-seat-shadow@2x.png` | `icon/fu-03-seat-icon.webp` | 159×102 | 8.8,71,167.5,172.8 | 11,147,166,184 | 79.2,105 |
| FU-04 | 蒲团 | seat | 1×1 | back | 4 | `seat/fu-04-seat@2x.webp` | `shadow/fu-04-seat-shadow@2x.png` | `icon/fu-04-seat-icon.webp` | 73×53 | 7.5,35.5,80.8,88.8 | 7,67,82,95 | 36.5,52.5 |
| FU-05 | 苔石小几 | table | 1×1 | front | 4 | `table/fu-05-table@2x.webp` | `shadow/fu-05-table-shadow@2x.png` | `icon/fu-05-table-icon.webp` | 78×62 | 5.5,25.5,83.2,87.5 | 10,71,79,96 | 38.5,62.5 |
| FU-06 | 木作茶台 | table | 2×2 | front | 4 | `table/fu-06-table@2x.webp` | `shadow/fu-06-table-shadow@2x.png` | `icon/fu-06-table-icon.webp` | 154×123 | 10.8,47.5,164.8,170.8 | 13,147,164,184 | 77.2,128.5 |
| FU-07 | 露台矮桌 | table | 2×2 | front | 4 | `table/fu-07-table@2x.webp` | `shadow/fu-07-table-shadow@2x.png` | `icon/fu-07-table-icon.webp` | 162×89 | 6.8,81.5,168.8,170.8 | 9,147,168,184 | 81.2,94.5 |
| FU-08 | 石砌灶台 | table | 2×2 | front | 2 | `table/fu-08-table@2x.webp` | `shadow/fu-08-table-shadow@2x.png` | `icon/fu-08-table-icon.webp` | 168×135 | 4.5,40.5,172.5,175.2 | 13,145,164,186 | 83.5,135.5 |
| FU-09 | 苔球盆栽 | plant | 1×1 | back | 4 | `plant/fu-09-plant@2x.webp` | `shadow/fu-09-plant-shadow@2x.png` | `icon/fu-09-plant-icon.webp` | 53×75 | 17.5,9.5,70.8,84.8 | 13,71,76,96 | 26.5,78.5 |
| FU-10 | 铃兰丛 | plant | 1×1 | back | 4 | `plant/fu-10-plant@2x.webp` | `shadow/fu-10-plant-shadow@2x.png` | `icon/fu-10-plant-icon.webp` | 74×80 | 7.2,9.5,80.8,89.8 | 20,73,72,97 | 36.8,78.5 |
| FU-11 | 小竹丛 | plant | 2×2 | back | 4 | `plant/fu-11-plant@2x.webp` | `shadow/fu-11-plant-shadow@2x.png` | `icon/fu-11-plant-icon.webp` | 127×186 | 27.5,-7.2,154.8,178.8 | 27,151,156,186 | 60.5,183.2 |
| FU-12 | 藤蔓架 | plant | 2×2 | back | 4 | `plant/fu-12-plant@2x.webp` | `shadow/fu-12-plant-shadow@2x.png` | `icon/fu-12-plant-icon.webp` | 133×147 | 21.5,27.5,154.8,174.8 | 19,151,162,186 | 66.5,148.5 |
| FU-13 | 星苔圃 | plant | 2×2 | back | 4 | `plant/fu-13-plant@2x.webp` | `shadow/fu-13-plant-shadow@2x.png` | `icon/fu-13-plant-icon.webp` | 149×66 | 13.5,109.2,162.8,174.8 | 19,149,160,184 | 74.5,66.8 |
| FU-14 | 萤石灯 | lamp | 1×1 | back | 4 | `lamp/fu-14-lamp@2x.webp` | `shadow/fu-14-lamp-shadow@2x.png` | `icon/fu-14-lamp-icon.webp` | 54×70 | 16.5,21.5,70.8,91.2 | 18,73,71,96 | 27.5,66.5 |
| FU-15 | 纸灯笼 | lamp | 1×1 | back | 4 | `lamp/fu-15-lamp@2x.webp` | `shadow/fu-15-lamp-shadow@2x.png` | `icon/fu-15-lamp-icon.webp` | 49×63 | 19.8,25.5,68.5,88.8 | 28,75,63,96 | 24.2,62.5 |
| FU-16 | 月光灯柱 | lamp | 2×2 | back | 4 | `lamp/fu-16-lamp@2x.webp` | `shadow/fu-16-lamp-shadow@2x.png` | `icon/fu-16-lamp-icon.webp` | 59×159 | 59.5,15.5,118.8,174.8 | 53,151,126,184 | 28.5,160.5 |
| FU-17 | 旧木信箱 | decor | 1×1 | back | 2 | `decor/fu-17-decor@2x.webp` | `shadow/fu-17-decor-shadow@2x.png` | `icon/fu-17-decor-icon.webp` | 56×70 | 19,18.8,74.8,88.8 | 20,73,73,96 | 25,69.2 |
| FU-18 | 石臼水景 | decor | 2×2 | back | 4 | `decor/fu-18-decor@2x.webp` | `shadow/fu-18-decor-shadow@2x.png` | `icon/fu-18-decor-icon.webp` | 146×109 | 11.5,61.5,158,170.5 | 17,149,162,186 | 76.5,114.5 |
| FU-19 | 风车小旗 | decor | 2×2 | back | 2 | `decor/fu-19-decor@2x.webp` | `shadow/fu-19-decor-shadow@2x.png` | `icon/fu-19-decor-icon.webp` | 93×157 | 49.5,21.5,142.8,178.2 | 55,153,128,186 | 38.5,154.5 |
| FU-20 | 陶土小兽 | decor | 1×1 | back | 4 | `decor/fu-20-decor@2x.webp` | `shadow/fu-20-decor-shadow@2x.png` | `icon/fu-20-decor-icon.webp` | 57×69 | 15.5,19.5,72.8,88.8 | 15,71,74,96 | 28.5,68.5 |
| FU-21 | 花枝挂架 | plant | 1×1 | back | 4 | `plant/fu-21-plant@2x.webp` | `shadow/fu-21-plant-shadow@2x.png` | `icon/fu-21-plant-icon.webp` | 68×55 | 9.5,33.5,77.8,88.8 | 12,73,79,96 | 34.5,54.5 |
| FU-22 | 湿苔石盆 | plant | 1×1 | back | 4 | `plant/fu-22-plant@2x.webp` | `shadow/fu-22-plant-shadow@2x.png` | `icon/fu-22-plant-icon.webp` | 73×41 | 7.2,43,80.2,83.8 | 8,71,81,96 | 36.8,45 |
| FU-23 | 香草晾台 | decor | 1×1 | back | 4 | `decor/fu-23-decor@2x.webp` | `shadow/fu-23-decor-shadow@2x.png` | `icon/fu-23-decor-icon.webp` | 65×68 | 11.5,20.8,76.8,88.8 | 12,73,79,96 | 32.5,67.2 |
| FU-24 | 干花小束 | decor | 2×2 | back | 4 | `decor/fu-24-decor@2x.webp` | `shadow/fu-24-decor-shadow@2x.png` | `icon/fu-24-decor-icon.webp` | 113×163 | 31.5,10,144.5,173 | 51,149,130,184 | 56.5,166 |

路径前缀均为 `art/v3/furniture/`。

## 5. 逐件核对结论

- 24 件本体、影子、图标 72 个文件全部存在，尺寸与 manifest 一致（`tests/furniture-art.test.ts` + 验收 A2）。
- 前后景：4 件桌台为 front（FU-05～08），其余 20 件 back；绘制顺序按层分组，front 覆盖主宠。
- 占格：12 件 2×2、12 件 1×1；content / 图纸 / manifest 三方一致（G5-⑦ 与单测）。九件 2×2 填满 36 格，第 10 件被拒（`occupied`）。
- 七件改口径（FU-02/03/07/11/13/16/19）单测只断言 `pivotLocal = [88,176]`；`pivot` 是图内像素坐标，七件各不相同（FU-11 = 60.5,183.2），不断言 `pivot`。
- 朝向：rot:4 共 20 件，rot:2 共 4 件（FU-02/08/17/19）；按 P-11 裁定，rot:4 的 90 = 0 的水平镜像、270 = 180 的水平镜像，镜像轴为 `pivotLocal.x`，90/270 不再整帧旋转；rot:2 只出 0/180 且不镜像。存档仍存 0/90/180/270，不迁移。
- 影子：全部走独立 `shadowBox`，不再叠 0.35 alpha（美术已烘焙 0.22–0.28）。

## 6. 裁定结果（PM-A-DECISION-LOG）

1. 图标按 **128² WebP q82** 接受，256 只作母版；三档下若个别图标明显发虚，只对该件单独回退 256，不整批回退。256² 会让单文件从 1.73 MB 涨到约 1.95 MB，破 1.8 MB 上限。
2. `rot:4` 的 90/270 已改为水平镜像（90 = 0 的镜像、270 = 180 的镜像），镜像轴取 `pivotLocal.x`；`rot:2` 仍只允许 0/180 且禁止镜像；存档仍存 0/90/180/270，不迁移。
3. FU-11 允许溢出绘制，不按 footprint 裁切，只在小院画布或视口边界裁。
4. 件底溢出实测最大 3.2 @2x（FU-14）、FU-11 为 2.8；契约底边上限由 ≤2 放宽到 ≤4 @2x，只影响最底行约 1.6 逻辑像素，不重出图。
5. 旧档迁移：重叠／越界／已下架件不退档，统一退回 `owned`；合法件保留 `placed`，迁移前后总件数不减（`A1-MIG-07`）。

## 7. 验证命令

```bash
node scripts/sync-art.mjs                 # 换图（一次）
pnpm check                                # 145 tests
node scripts/acceptance/b6.mjs            # 10 项整刀验收
pnpm build && node scripts/inline-single.mjs
```
