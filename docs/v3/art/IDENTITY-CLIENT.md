# A-13 族识标契约 · 客户端接入口径

- 版本：v1.1（24 张交付；A-13-CO-001 挂点修订）
- 日期：2026-12-19
- 范围：族冠 6 族 × 3 体型 = 18 张；名牌边饰 6 张。**族徽 6 枚复用门口标识图集，本包不出图。**
- 数据源：`identity/manifest.identity.json`
- 上游：`PM-A-FINAL.md`（A-13 / 批次 10）、`P-10-MEETING-CONCLUSION.md`（R-07）
- 风格：与家具/纸偶同语言（厚涂、弱描边 1.4px @2x、左上主光），不新增素体

---

## 1. 族冠（18 张）

| 项 | 口径 |
| --- | --- |
| 画布 | 与纸偶同帧 512×640 @2x（逻辑 256×320） |
| 层级 | `wear_head`：`head_base` 之后、`wear_hand` 之前（沿用 13 层层序） |
| 锚点 | 每族每体型一个 `anchor = [256, y]`，见 §1.2；`pivot` 为锚点在图内的像素位置 |
| 命名 | `crown-<family>-<stage>@2x.png`；`artId = crown-<family>-<stage>` |
| 互斥 | 与 v1 头部装扮（`wear.head`）同一槽位，同一时刻只戴一件；客户端切换时先卸旧件 |
| 出图 | 裁切 RGBA PNG，含 1.4px 弱描边与左上主光；不加纸纹 |

### 1.1 六族形制

| 族 | 形制 | 主色 |
| --- | --- | --- |
| bud 绒芽 | 交叉藤枝环 + 中央花苞 + 三片叶 | 苔绿 / 金 / 粉 |
| crystal 晶簇 | 金冠座 + 5 根高低晶柱 | 冰蓝 / 淡紫 / 金 |
| tide 潮涌 | 浪脊弧冠 + 中央珍珠 + 浪花 | 海蓝 / 银白 |
| ember 焰穗 | 金冠座 + 三簇火舌 + 火晶 | 橙红 / 金 |
| chime 铃羽 | 双羽 + 中央金铃 + 羽尖金珠 | 雾蓝 / 金 |
| gloomcap 夜蕈 | 小菌盖冠 + 菌褶 + 两侧小菇 | 深紫 / 米白 / 金 |

### 1.2 挂点表（@2x，直接抄 `anchor.y`）

| artId | 体 | 尺寸 | anchor.y | pivot | 体积 |
| --- | --- | --- | --- | --- | --- |
| crown-bud-s1 | s1 | 86×68 | 229 | 43.2, 65.0 | 8.3 KB |
| crown-bud-s2 | s2 | 93×74 | 156 | 46.8, 70.8 | 9.2 KB |
| crown-bud-s3 | s3 | 96×50 | 52 | 48.2, 47.5 | 7.3 KB |
| crown-crystal-s1 | s1 | 86×68 | 218 | 43.2, 65.2 | 10.2 KB |
| crown-crystal-s2 | s2 | 94×74 | 197 | 46.8, 71.2 | 11.6 KB |
| crown-crystal-s3 | s3 | 100×64 | 73 | 50.2, 61.5 | 11.1 KB |
| crown-tide-s1 | s1 | 92×56 | 229 | 46.0, 53.5 | 7.5 KB |
| crown-tide-s2 | s2 | 99×61 | 135 | 49.8, 58.2 | 8.4 KB |
| crown-tide-s3 | s3 | 106×53 | 94 | 53.2, 50.5 | 7.9 KB |
| crown-ember-s1 | s1 | 86×68 | 226 | 43.2, 65.2 | 9.1 KB |
| crown-ember-s2 | s2 | 93×74 | 173 | 46.8, 71.2 | 10.1 KB |
| crown-ember-s3 | s3 | 94×52 | 79 | 47.5, 49.8 | 8.0 KB |
| crown-chime-s1 | s1 | 86×68 | 230 | 43.2, 65.8 | 7.6 KB |
| crown-chime-s2 | s2 | 93×74 | 173 | 46.8, 71.5 | 8.5 KB |
| crown-chime-s3 | s3 | 94×54 | 79 | 47.5, 50.8 | 6.9 KB |
| crown-gloomcap-s1 | s1 | 105×44 | 194 | 52.5, 41.8 | 6.7 KB |
| crown-gloomcap-s2 | s2 | 112×49 | 122 | 56.0, 46.0 | 7.6 KB |
| crown-gloomcap-s3 | s3 | 96×26 | 65 | 48.2, 23.5 | 4.2 KB |

- 绘制：`dx = 256 - pivot.x`，`dy = anchor.y - pivot.y`，按图片原始尺寸贴图，**不缩放**（18 张已按体型出图）。
- 三人组（s1/s2/s3）共用同一 `artId` 前缀，客户端按当前阶段取对应文件，不做缩放兼容。
- **A-13-CO-001（2026-12-19）**：`gloomcap` s1／s3 按 in-game 借用的 `bud` 素体颅顶重校，`anchor.y` 由 175→**194**、31→**65**（@2x）；gap 由 +9.5／+17 逻辑 px 压到 **0**（接触），`pivot`／`size`／`box`／PNG／WebP 字节均未变，s2=122 原样作对照。

## 2. 名牌边饰（6 张）

| 项 | 口径 |
| --- | --- |
| 尺寸 | 320×88 @2x（逻辑 160×44） |
| 九宫 | `slice = [28, 28, 20, 20]`（左 / 右 / 上 / 下），中心横向拉伸，四角不拉 |
| 内容 | 外框深木色 + 金色双线 + 两端族饰（叶 / 晶 / 浪 / 焰 / 羽 / 蕈）+ 四角铆钉；中心为米白纸面（已留出文字安全区 24px） |
| 命名 | `nameplate-<family>@2x.png`，`artId = plate-<family>` |
| 层级 | UI 覆盖层，不随纸偶烘焙 |

## 3. 消费方式

```ts
// 族冠：与 v1 head 装扮同槽位
const c = manifest.identity.crowns.find(x => x.family === beast.family && x.stage === beast.stage)!;
const dx = 256 - c.pivot[0];
const dy = c.anchor[1] - c.pivot[1];
ctx.drawImage(assets.get(c.file), dx, dy);

// 名牌：九宫拉伸
drawNineSlice(assets.get(plate.file), x, y, w, 44, [28, 28, 20, 20]);
```

- 体型按纸偶当前 `stage`（s1/s2/s3）取图，不按等级换算。
- 未解锁族冠时整层不绘制；不要用族徽图代替族冠。
- 族徽（6 枚）走门口标识图集，`identity` 包不含该资源。

## 4. 叠图检查

- 18 张族冠已逐张叠到对应 `actor-<family>-<stage>-body@2x.png` 上检查（`preview/family-badges-24.png`）。
- 结论：冠座均落在颅顶/菌盖上方 0–8px 内，不遮眼线、不压嘴；`bud` 的叶芽会从冠后露出，属预期。
- **注意**：`preview/family-badges-24.png` 中 `gloomcap` s1／s3 仍按夜蕈本体头型示意，非 in-game 借用的 `bud` 素体；该两格的挂点以 A-13-CO-001 后的 manifest（194／65）与运行期 A2-A-03 为准，预览图未重出。
- 与 v1 头部装扮互斥，未做同屏叠戴验证（设计上不允许）。

## 5. 体积

- 18 张族冠合计 150.4 KB（4.2–11.6 KB/张）；6 张名牌合计 154.2 KB（25–26 KB/张）。
- WebP 运行版：族冠合计 57.1 KB、名牌合计 15.5 KB（q90），manifest 里 `file`/`webp` 双字段。
