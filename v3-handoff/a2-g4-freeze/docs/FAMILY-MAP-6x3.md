# 六族代表 × 三体型 · 对应关系（A2-G4）

> 适用：12-20 QA 判读 A2-A-02（六族第一眼可指认）；12-21 包内图集哈希核对。
> 机读版：`FAMILY-MAP-6x3.csv`。美术件清单：`32-INVENTORY.csv`。

---

## 0. 先看结论

| 项 | 结果 |
| --- | --- |
| 六族代表（D-A-012 已确认） | CH-01 `bud`／CH-06 `crystal`／CH-11 `tide`／CH-18 `ember`／CH-21 `chime`／CH-26 `gloomcap` → **6/6 族** |
| 同族候补 | CH-04（`bud`）、CH-14（`tide`）；只作候补，不计入 6 族 |
| 覆盖 | 6 族 × 3 体型 = **18 个唯一族冠全覆盖** |
| 原派工名单 | CH-01／04／06／11／14／18 只覆盖 4/6 族；D-A-012 已校正 |
| 原 6 只身份 | `P-11` §5 `newSavePool` = 3 初始（CH-01／06／11）＋3 来院专属（CH-04／14／18） |
| 对 A2-A-02 的影响 | 可按 6 族判读；证据形式见 §5（院内单槽，6 族不同屏） |
| 本包处理 | 已确认 D-A-012；不改美术件，CH-04／CH-14 标为候补 |

---

## 1. 三个“三档”别混

| 说法 | 含义 | 本包对应 |
| --- | --- | --- |
| 体型三档 | `s1` 幼体／`s2` 成长体／`s3` 成熟体 | 族冠按 `crown-<family>-<stage>` 出图，18 张；**本文 §2–§3** |
| 截图三档 | 视口 360×800／390×844／430×932 | 每档 6 张单体图＋1 张固定顺序拼图（共 3 组）；**本文 §5** |
| 概率三档 | `tag 0.55／pool 0.30／pity 1.00` | 与美术无关，不在本包范围 |

- `family` 决定族冠／族徽／名牌；`artFamily` 只决定素体形状（ember→crystal、chime→tide、gloomcap→bud）。
- 族冠按阶段取图，**不缩放**；族徽／名牌按 `family` 取，单件跨阶段复用。
- 判族看“冠形＋族徽＋名牌端饰”，不要看个体配色：同族不同个体（如 CH-01／CH-04）palette 不同，颜色会变。

---

## 2. D-A-012 六族代表 × 三体型（18 行）

| 代表 | 名称 | family | 族名 | artFamily 素体 | palette | s1 幼体 | s2 成长体 | s3 成熟体 | 备注 |
| --- | --- | --- | --- | --- | ---: | --- | --- | --- | --- |
| CH-01 | 苔团 | `bud` | 绒芽族 | `bud` | 2 | `crown-bud-s1` | `crown-bud-s2` | `crown-bud-s3` | 绒芽族代表 |
| CH-06 | 棱晶 | `crystal` | 棱晶族 | `crystal` | 1 | `crown-crystal-s1` | `crown-crystal-s2` | `crown-crystal-s3` | 棱晶族代表 |
| CH-11 | 潮泡 | `tide` | 潮泡族 | `tide` | 0 | `crown-tide-s1` | `crown-tide-s2` | `crown-tide-s3` | 潮泡族代表 |
| CH-18 | 炭团 | `ember` | 焰穗族 | `crystal` | 5 | `crown-ember-s1` | `crown-ember-s2` | `crown-ember-s3` | 焰穗族代表；素体借用 crystal |
| CH-21 | 铃羽 | `chime` | 铃羽族 | `tide` | 10 | `crown-chime-s1` | `crown-chime-s2` | `crown-chime-s3` | 铃羽族代表；素体借用 tide |
| CH-26 | 夜蕈 | `gloomcap` | 夜蕈族 | `bud` | 7 | `crown-gloomcap-s1` | `crown-gloomcap-s2` | `crown-gloomcap-s3` | 夜蕈族代表；素体借用 bud |

**逐只文件对应**（每只每阶段同一套，替换 `<stage>` 即可）：

| 项 | 路径／artId |
| --- | --- |
| 族冠 | `identity/crown/crown-<family>-<stage>@2x.png`（WebP 同名） |
| 族徽 | `a2/emblem/emblem-<family>@2x.png`；图集格见 `a2/manifest.a2-identity.json` |
| 名牌 | `identity/nameplate/nameplate-<family>@2x.png`；`artId = plate-<family>` |
| 素体 | `public/art/v3/actor/<artFamily>/<stage>/body.webp` |

**覆盖核对**：

| family | 代表（D-A-012） | 同族候补 | 三体型齐 | 备注 |
| --- | --- | --- | :---: | --- |
| `bud` | CH-01 | CH-04 | 是 | 候补不计入 6 族 |
| `crystal` | CH-06 | — | 是 | — |
| `tide` | CH-11 | CH-14 | 是 | 候补不计入 6 族 |
| `ember` | CH-18 | — | 是 | 素体是 crystal，靠冠／徽／牌识别 |
| `chime` | CH-21 | — | 是 | 素体是 tide |
| `gloomcap` | CH-26 | — | 是 | 素体是 bud |

---

## 3. 同族候补 2 只（D-A-012）

| 代表 | 名称 | family | 族名 | artFamily 素体 | palette | s1 | s2 | s3 | 作用 |
| --- | --- | --- | --- | --- | ---: | --- | --- | --- | --- |
| CH-04 | 露团 | `bud` | 绒芽族 | `bud` | 5 | `crown-bud-s1` | `crown-bud-s2` | `crown-bud-s3` | CH-01 同族候补 |
| CH-14 | 汐汐 | `tide` | 潮泡族 | `tide` | 3 | `crown-tide-s1` | `crown-tide-s2` | `crown-tide-s3` | CH-11 同族候补 |

- CH-04／CH-14 只换 palette，族冠／族徽／名牌与 CH-01／CH-11 完全相同；**不计入 6 族**，也不能用来顶替 chime／gloomcap。
- D-A-012 已确认 `CH-21`／`CH-26` 为铃羽族／夜蕈族正式代表；两只都是 `unlock.kind = adventure`，不在 `debugForceBeast` 原白名单内，客户端需放行白名单或由 QA 用存档注入。
- D-A-012 已确认代表名单，不再有“待 PM 确认”的口径；美术件不变。

---

## 4. 六族识别锚点（判读优先级从高到低）

| family | 美术族名 | 名册族名 | 主色 | 族冠形制 | 族徽图形 | 名牌端饰 | 最易混 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `bud` | 绒芽族 | 绒芽族 | `#6F8F6A` 苔绿 | 交叉藤枝环＋中央花苞＋三片叶 | 嫩芽 | 叶 | gloomcap（同圆团素体） |
| `crystal` | 晶簇族 | 棱晶族 | `#688290` 冰蓝 | 金冠座＋5 根高低晶柱 | 晶簇 | 晶 | ember（同棱面素体） |
| `tide` | 潮涌族 | 潮泡族 | `#374551` 海蓝 | 浪脊弧冠＋中央珍珠＋浪花 | 浪＋珠 | 浪 | chime（同流线素体） |
| `ember` | 焰穗族 | 焰穗族 | `#C0703F` 橙红 | 金冠座＋三簇火舌＋火晶 | 火焰 | 焰 | crystal（同棱面素体） |
| `chime` | 铃羽族 | 铃羽族 | `#D8C6B0` 雾蓝／米 | 双羽＋中央金铃＋羽尖金珠 | 铃＋羽 | 羽 | tide（同流线素体） |
| `gloomcap` | 夜蕈族 | 夜蕈族 | `#43555F` 深紫 | 小菌盖冠＋菌褶＋两侧小菇 | 蘑菇 | 蕈 | bud（同圆团素体） |

> 命名差异：美术 manifest 用“晶簇／潮涌”，名册用“棱晶族／潮泡族”，`family` id 相同。判读以 `family` id 与图形为准，不要因中文名不同判缺陷。

**判读顺序建议**：

1. **冠形剪影**（最强）：藤环／晶柱／浪弧／火舌／双羽／菌盖。
2. **族徽**：门口牌插槽、来院卡、图鉴二级里的 64px 圆徽。
3. **名牌端饰**：标题区 320×88 名牌两端的叶／晶／浪／焰／羽／蕈。
4. **主色／纸色**（最弱）：同族个体 palette 不同，不能只靠颜色判族。

---

## 5. 视口三档证据形式（A2-A-02）

> **单槽限制**：院内 `BeastState.current` 是单槽（`BeastSession | null`，`src/core/save.ts`），6 族同屏不成立。因此每档证据 = **6 张单体图 + 1 张固定顺序拼图**；拼图由同一构建、同一场景、同一视口下的 6 张单体图按固定顺序拼成，不是现场 6 只同院。

| 视口 | 单体图（6 张） | 拼图（1 张，固定顺序） |
| --- | --- | --- |
| 360×800 | `a2-g4-family-360-<family>.png` × 6 | `a2-g4-family-360.png` |
| 390×844 | `a2-g4-family-390-<family>.png` × 6 | `a2-g4-family-390.png` |
| 430×932 | `a2-g4-family-430-<family>.png` × 6 | `a2-g4-family-430.png` |

- 拼图固定顺序：**bud → crystal → tide → ember → chime → gloomcap**；每格标 family 与代表 ID，便于判读对照。
- 合计证据：**18 张单体图 + 3 张拼图**。

判读记录表（建议 QA 直接复制）：

| family | 代表 ID | 360 可指认 | 390 可指认 | 430 可指认 | 判读 | 备注 |
| --- | --- | :---: | :---: | :---: | --- | --- |
| `bud` | CH-01（候补 CH-04） | ☐ | ☐ | ☐ | | 候补不计入 6 族 |
| `crystal` | CH-06 | ☐ | ☐ | ☐ | | |
| `tide` | CH-11（候补 CH-14） | ☐ | ☐ | ☐ | | 候补不计入 6 族 |
| `ember` | CH-18 | ☐ | ☐ | ☐ | | 素体 crystal |
| `chime` | CH-21 | ☐ | ☐ | ☐ | | 已确认 D-A-012 |
| `gloomcap` | CH-26 | ☐ | ☐ | ☐ | | 已确认 D-A-012 |

- 判读只看“能否一口叫出族别”，不看个体名；候补只用于复核同族稳定性，不计入 6 族。
- 若构建无法锁定 CH-21／CH-26，记 BLOCKED 并回报客户端；不得用 CH-04／CH-14 顶替 chime／gloomcap。

---

## 6. 与 manifest／图集的对应

| 资源 | manifest 字段 | 冻结文件 | 包内路径 |
| --- | --- | --- | --- |
| 8 张新出 PNG | `doorSigns[].file`、`emblems[].file` | `a2/door/*`、`a2/emblem/*` | 合并进 `public/art/v3/a2/atlas-guests-a2@2x.webp` |
| 图集格位 | `atlas.cells` | `a2/atlas/*` | 同上；格位 `[x,y,w,h]` @2x |
| 18 张族冠 | `deliveredInA1[type=crown]` | `identity/crown/*` | `public/art/v3/identity/crown/*.webp` |
| 6 张名牌 | `deliveredInA1[type=nameplate]` | `identity/nameplate/*` | `public/art/v3/identity/nameplate/*.webp` |

- 图集格位：`door-human [0,0,256,256]`、`door-beast [256,0,256,256]`、`emblem-bud [512,0,128,128]`、`emblem-crystal [640,0,128,128]`、`emblem-tide [768,0,128,128]`、`emblem-ember [896,0,128,128]`、`emblem-chime [512,128,128,128]`、`emblem-gloomcap [640,128,128,128]`。
- 插槽：中心 `[128,114]`、内径 108、族徽圆盘外径 104（2px 缝）；`emblemRect=[64,52,128,128]`（相对牌左上角 @2x）。

---

## 7. 变更与回报

- 本文只做“代表→资源”的对照，不改美术件。
- D-A-012 已确认六族代表与候补；A2-A-02 口径按本文件执行，客户端需同步 `debugForceBeast` 白名单（CH-21／CH-26）。
- 如后续名单变化，只需更新本文件与 `FAMILY-MAP-6x3.csv`；美术件与冻结哈希不变。
