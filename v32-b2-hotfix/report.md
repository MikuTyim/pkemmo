# V3.2 · B2-hotfix 复验报告

基线：B2 批次产物（`v32-b2.patch` 应用后），单文件包 `1,742,276 B` / `9f631b77…`
补丁基线：`edad848`（B2 合并后状态），本补丁只含 7 个源码文件、无测试与资源改动
最终包体：`1,742,979 B` / `10eac4413d0c45652c2dee661577a46bb53284634065ec4ad6764ddc36938b69`
净增：相对 B2 **+703 B**；相对 base7 **+3,428 B**（B2 帽 6,000 B，余 2,572 B）
patch：`v32-b2-hotfix.patch`，8,091 B，SHA-256 `95959aaed458e59d87cb5792dfd24e313f67331707f0bb8aa401383caba152e7`，7 文件
只做 QA 点名六项；未做音频、付费、后端。

## 1. 远行中真正不画契兽（W1-11）

- 原因：`Scene.drawCreatureAt` 在 `puppet === null` 时会回退到 `drawCreature` 程序化绘制，所以只把 puppet 置空仍会画。
- 改法：`Scene` 新增 `setCreatureHidden()`，`drawHomeStage` 在隐藏时整体跳过（影子、共鸣环、本体都不画）；`creatureBounds()` 隐藏时返回零矩形，`YardPage.syncHitArea()` 同步把点触层 `display:none`，左上角不再留空热区；`App.refreshLook()` 写入远行判定，读档/刷新路径同一入口。
- 真触摸证据：390×844 派遣 T0 后 `hotfix-away-yard.png` 院中只有地面共鸣环、无本体；`Page.reload` 后 `hotfix-away-reload.png` 仍无本体（倒计时 2:56）；领取后 `hotfix-t0-claim.png` 本体回到院里。

## 2. 四个动作 chip 保留动作名

- 改法：删除 `update()` 里把 `.chip-label` 覆写成「远行中」、隐藏计数的分支；远行中只加 `is-off` 与 `aria-disabled="true"`。
- 实测（390×844，派遣中）：`摸头 1/3`、`逗玩 0/2`、`梳毛 0/2`、`喂食 0/3`，四枚 `off=true / aria=true`，禁用态视觉保留。
- 证据：`hotfix-away-yard.png`、`hotfix-away-reload.png` 及 `report-away.json` 的 `away.chips`、`afterReload.chips`。

## 3. 装扮选择器关闭还原滚动位（360/390）

- 原因：`.preview-card` 是 `position:sticky; z-index:3` 的吸附预览卡；关闭选择器后页面收起、滚动停在下方，槽位被预览卡压住，点按落到 `CANVAS.puppet-preview` 上。
- 改法：打开时记录 `scrollTop` 与槽位；`closePicker()` 先收起再在 rAF 还原滚动位，若吸附预览仍压住该槽位则继续上移到预览下沿之外 8px；同槽位再次点按走 `closePicker()` 同样还原。
- 360×800：打开前 `scrollTop=0` → 打开滚至 `563`（picker 402–670，可见可滚）→ 点「收起」后 `scrollTop=0`，槽位 624–697 位于 `previewBottom=465` 之下，`elementFromPoint` 命中 `SPAN.slot-value`；再点同槽位 `pickerOpen=true`。
- 390×844：打开前 `0` → 打开 `499`（picker 447–714）→ 关闭回 `0`，槽位 605–678、`previewBottom=446`，命中 `.slot-value`；再次点开成功。
- 证据：`hotfix-dress-open-360.png`、`hotfix-dress-close-360.png`、`hotfix-dress-reopen-360.png`、`hotfix-dress-open-390.png`、`hotfix-dress-close-390.png`、`hotfix-dress-reopen-390.png`、`report-dress.json`。

## 4. T0 不计入每日派遣次数

- 改法：`dispatchAdventure` 仅在 `tier.id !== 'AD-T0'` 时 `dailyCount += 1`；`canDispatch` 对 T0 不套用 2 次上限（既不计次也不被已满拦截），其余档位判定不变。
- 实测：出发前远行 chip `0/2`；派遣后 `dailyCount=0`、chip 显示「远行中 3:00」；领取后回到 `0/2`、`dailyCount=0`。
- 证据：`hotfix-away-yard.png`（`远行中 3:00`）、`hotfix-t0-claim.png`（`0/2`）、`report-away.json`。

## 5. T0 共鸣 +4 → +6

- 改法：`AD-T0.resonance` 由 4 改为 6；面板摘要与结算同源，无需另改文案。
- 实测：领取前 `dailyExp=0`，领取后 `dailyExp=6`；面板卡片显示「共鸣 6」，结算按钮为「收下 · 共鸣 +6」。
- 证据：`hotfix-t0-claim.png`、`report-away.json`（`resonanceGain: 6`）。

## 6. 访客停留 20 → 45 分钟（D2）

- 改法：`VISITOR_STAY_MS = 45 * 60 * 1000`（常量单一来源，人客与首日 VS-01 同源）。
- 实测：强制 VS-01 到访后 `leaveAt - now = 2,699,996 ms`（≈45 分钟，误差为读取耗时）。
- 证据：`report-away.json`（`visitor.leaveInMs`）。

## 门禁

| 项 | 结果 |
| --- | --- |
| `pnpm check` | 253/253 通过；copy-scan 0 命中（豁免 4/4）；g7-net --src 70 文件 0 请求 |
| `pnpm gates` | 11/11 关闭（G1–G8、S1a–S1c 全 PASS） |
| `pnpm build:single` | `dist-single/index.html` 1,742,979 B |
| `g7-size --strict` | PASS：1,742,979 ≤ 1,992,294（余 249,315 B）；净增 −191,371 ≤ 40,960 |
| `g7-net --dist` | PASS：1 个文件，0 请求命中 |
| 净增 | B2 +703 B；base7 +3,428 B ≤ 6,000 B |

## 复验方式

本地 headless Chrome（`/opt/google/chrome/chrome`，CDP 9223）+ `Emulation.setDeviceMetricsOverride` 390×844 / 360×800，所有关键操作走 `Input.dispatchTouchEvent` 触摸按下/抬起；存档用 `newSave` 生成后经 `Page.addScriptToEvaluateOnNewDocument` 注入 `qishou.save.v3`。仅跑六项 + 一次完整 T0 派遣（含刷新、归来、领取）。
