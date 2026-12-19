# A2-B10 客户端回执（A2-G4 判读 dev 包）

| 项目 | 内容 |
| --- | --- |
| 批次 | 10（A2-G4 人工判读） |
| 日期 | 2026-12-19 |
| 交付物 | `v3-handoff/a2-b10-dev/index.html`（单文件，无外链、无额外请求） |
| 体积 | **1,937,631 B**（1.85 MiB）；准出线 1,992,294 B／预警线 1,966,080 B → **PASS** |
| SHA-256 | `ec903001ee054689db7646be4a7a9681701d50d348d44d77343064ee656d5028` |
| 改动范围 | 仅调试侧：`CodexPage` 新增判读大图（dev + `?debug=1` 才可达）、`App` 调试桥新增 3 个入口、对应 12 条 CSS；正式游玩零入口 |
| 门禁 | `tsc --noEmit` 干净；`pnpm test` **196/196**；`copy-scan` **0 命中** |
| 正式包体积（参考，未交付） | 同源 prod 单文件 1,934,302 B（+3,627 B），正式包带 `?debug=1` 仍**不暴露**任何调试钩子（已实测） |

---

## 1. 名单与覆盖

`debugForceBeast` **没有白名单**：入参只要在 30 只名册且 `beastTraits` 有档，就接受。因此 8 只不止在名单内，30 只都在；**未做收窄**，避免批次 7／8 已签字的 J-01 等用例（用其他 ID）失效，也保证 PM 最终定哪 8 只都不需重新出包。

| 代表 | `family`（族冠/族徽/名牌） | `artFamily`（体型） | 备注 |
| --- | --- | --- | --- |
| CH-01 | bud 绒芽族 | bud 圆团 | 初始 |
| CH-04 | bud 绒芽族 | bud 圆团 | 来院专属 |
| CH-06 | crystal 棱晶族 | crystal 棱面 | 初始 |
| CH-11 | tide 潮泡族 | tide 流线 | 初始 |
| CH-14 | tide 潮泡族 | tide 流线 | 来院专属 |
| CH-18 | ember 焰穗族 | crystal 棱面 | 来院专属 |
| **CH-21** | **chime 铃羽族** | **tide 流线** | 本次补入 |
| **CH-26** | **gloomcap 夜蕈族** | **bud 圆团** | 本次补入 |

- 六族齐：bud（01／04／26）、crystal（06）、tide（11／14／21）、ember（18）、chime（21）、gloomcap（26）。
- 三体型齐：bud（01／04／26）、crystal（06／18）、tide（11／14／21）。
- **补 CH-21／CH-26 后，「六族 × 三档」才凑得齐 18 张**；原 6 只只覆盖 4 族（bud 两只、tide 两只），A2-A-02 的「6 族第一眼可指认」用它判会缺铃羽、夜蕈两族。
- **族冠与体型无缺失**：CH-21 = `crown-chime-s1/s2/s3` ＋ tide 素体；CH-26 = `crown-gloomcap-s1/s2/s3` ＋ bud 素体；两只的族徽与名牌也在图集内。实测 8 只 × 3 档 = 24 张全部渲出族冠与名牌，无缺图、无裁切。

---

## 2. 调试用法

打开 `index.html?debug=1`（**必须带 `?debug=1`**；dev 构建内已开，正式包即使带也不挂）。

### 2.1 锁只（门口／院内兽客）

```js
debugForceBeast('CH-21');   // → 'CH-21'：只对「下一次判定」生效，优先于保底，用后自动清空
debugArriveBeast('CH-21');  // → 'CH-21'：直接到院，不落盘、不发包裹、不加绒币（QA 推荐）
// 或走一次真实判定：debugBeastTick(true)
__pkemmo.beastCard();       // 核对 { id, family, familyLabel, name, ... }
```

`debugArriveBeast` 会把来院专属（CH-04／14／18）写进图鉴；CH-21／26 不写图鉴，但判读大图不依赖图鉴解锁。

### 2.2 锁档（判读大图，单只 × 单档）

```js
debugStageView('CH-21', 's3');  // → true：出单张大图（族徽＋族冠＋名牌）
__pkemmo.stageState();          // → { id: 'CH-21', stage: 's3' }
debugStageClose();              // → true：关闭
// 等价入口：__pkemmo.stageView(id, stage) / __pkemmo.stageClose()
```

- 只接受 `'s1' | 's2' | 's3'`；未知 ID、`'s4'`、数字 `4` 一律返回 `false`（已实测），不会静默出一张错档图。
- 大图画布固定 600×780 物理 px（300×390 逻辑，DPR 2），同参数重复打开墨量差 **0**，可稳定截图。
- DOM 挂了断言字段：`.codex-stageview[data-beast-id][data-stage][data-family][data-art-family]`；360／390／430 三档均无横向溢出。

### 2.3 档位与等级的关系（需与派工口径对齐）

- 规格（P-02）：**1–4 级幼体、5–9 级成长体、10 级成熟体**。
- 派工写的「等级 1／4／10 对应三档」里的 **4 级仍是幼体**（`stageForLevel(4) === 's1'`），成长体从 **5 级**起；按 1／4／10 取会得到 s1／s1／s3，少一档、重一档。
- 因此本包**不按等级推断档位**，直接 `'s1' | 's2' | 's3'` 锁档：与等级解耦，不会因升级曲线或存档差异截错。若 QA 必须走等级口径，请用 **1／5／10**。

### 2.4 18 张（补入后 24 张）取图脚本片段

```js
const reps = ['CH-01','CH-04','CH-06','CH-11','CH-14','CH-18','CH-21','CH-26'];
for (const id of reps) {
  for (const stage of ['s1','s2','s3']) {
    debugStageView(id, stage);
    // 此处截图；六族判读取 CH-01/06/11/18/21/26 六只，18 张
    // 若按 8 只留证则 24 张
  }
}
debugStageClose();
```

---

## 3. 自检结果

| 项 | 结果 | 实测 |
| --- | --- | --- |
| 8 只锁只 | **8/8** | `debugForceBeast`／`debugPickBeast`／`debugArriveBeast` 三处回读均等于目标 ID，`beastCard.familyLabel` 与名册一致 |
| 8 只 × 3 档出图 | **24/24** | 画布非空（墨量 19.5%–37.3%）、族冠区有墨（0.55%–9.38%）、名牌 `naturalWidth=320` |
| 三档稳定 | PASS | 同参数两次打开墨量 43,570／43,570（差 0） |
| 三档布局 | **3/3** | 360／390／430 无横向溢出，画布物理尺寸恒 600×780 |
| 入参边界 | PASS | 未知 ID／非法档位／数字档位均 `false` |
| 正式包隔离 | PASS | prod 单文件带 `?debug=1`：`debugForceBeast`、`debugStageView` 均 `undefined` |

截图证据（本地，不入包）：`/tmp/a2-b10-shots/a2-g4-<ID>-<档>.png` 24 张 ＋ `a2-g4-family-360/390/430.png` 3 张 ＋ `result.json`。

---

## 4. 待 PM 确认

1. 代表只按 8 只（＋CH-21／CH-26）还是另有增补——本包 30 只全可锁，**名单改动不需要重新出包**。
2. A2-A-02 的 18 张按「六族 × 三档」出图时，六族请取 CH-01／06／11／18／21／26（原 6 只里 CH-04／14 与 CH-01／11 同族，只算两族的第二只）。
3. 「等级 4 = 成长体」与 P-02 不符，判读请用 1／5／10 或直接锁 s1／s2／s3。
