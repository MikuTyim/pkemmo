# V3.2 · B2 链路批次报告

基线：`main` @ `428e7a6` + `v32-base7.patch`（官方 7 文件）
基线复现：`1,739,551 B` / `9e335fa6cfa86eb361c2169887b7d5201580a16717249fe55bd7ddbef1c95854`（与本批次给定值逐字节一致）
本批次产出：`1,742,276 B` / `9f631b77bf0426e0e779e49663ff59859aca26efd3b4f007d64b86b940ad8e06`，净增 **2,725 B**（帽 6,000 B）
patch：`v32-b2.patch`，25,878 B，SHA-256 `bd48b96fadcdeb5a500248a2f82563efa0b7f4e4f6ba0ccbd0015516b519c99f`，16 文件（14 改 + 2 测试，含新增 `tests/b2.test.ts`）
适用范围：仅客户端表现与本地逻辑，无音频、无付费、无后端改动。

## 1. T0「院门口的小径」3 分钟短远行

- 数据：`AD-T0`，`minutes:3`、`unlockLevel:1`、`resonance:4`、`eventCount:0`、`risk:0`、`fixedMaterials:{wood:2,fiber:2}`；`AdventureTierDef` 新增 `fixedMaterials`，`rollBase` 命中固定产出即跳过权重 roll。
- 解锁：移除 `src/ui/adventure.ts` 与 `src/ui/pages/yard.ts`、`src/ui/pages/daily.ts` 中 `level < 3` 的整页锁定/入口锁定分支，首日可派。
- 卡片文案：有 `fixedMaterials` 时显示「材料 木 2 · 纤维 2 · 共鸣 4」，不再出现 `2–2` 区间。
- 真实触摸：小院木牌 → 面板 `AD-T0 院门口的小径 / 3 分钟 / 材料 木 2 · 纤维 2 · 共鸣 4 / 风险 0%` → 出发 → 倒计时 `3:00` → 归来收取，仓库 `wood 0→2`、`fiber 0→2`。
- 证据：`evidence/travel-panel.png`、`evidence/travel-away.png`、`evidence/travel-claim.png`、`evidence/static-travel-away.png`（单文件包同链路）

## 2. 首日访客固定 VS-01

- 触发源改为「首次手作或布置」：`store.craftFurniture` 成功、`saveYardLayout` 由空转非空时调用 `armWelcome(now)`，仅首日（`dayIndex(createdAt,now) <= 1`）且未排期/未完成时置 `welcomeDueAt = now + 60_000`。
- `visitorTick` 到点且无客：固定取 `VS-01`，置 `welcomeDone=true`、`welcomeDueAt=0`、`judgeDay=dayKey(now)` 后 `arriveVisitor`，不再走概率池。
- 单测卡边界：`NOW+59_999` 不到访，`NOW+60_000` 到访 VS-01。
- 真实触摸：首日布置家具后约 59.1 s 到访「苔苔」。
- 证据：`evidence/decor-placed.png`、`evidence/visitor-vs01.png`

## 3. 相册链路

- 合影进册沿用 `takePhoto`；条目 key 例：`visitor:VS-01:2026-12-20`，30 卡上限由既有 `ALBUM.cap` 生效。
- 来访次数改为按主体类型取源：`albumVisits(subjectId, kind)`；人客读 `visitors.affinity`，兽客读 `beast.visits`，条目展示 `Math.max(1, …)`，消除「来过 0 次」。
- 证据：`evidence/album-visitor.png`（条目 VS-01，显示「来过 1 次」）

## 4. 远行状态一致

- `App.refreshLook()` 计算 `away = active && !completed`，远行中 `scene.setPuppet(null)`，院里不再渲染活跃契兽；归来到点 `refreshLook()` 复位。
- `YardPage.syncHint()` 首判 `away`，提示固定为「它正在远行，院子里暂时安静」；四枚互动 chip 显示「远行中」并加 `is-off`，不出现「做自己的事」文案。
- 真实触摸：派遣后页面 `hint=它正在远行，院子里暂时安静`，chip 文本 `远行中`，无活跃契兽。
- 证据：`evidence/travel-away.png`、`evidence/static-travel-away.png`

## 5. 装扮槽位选择器

- `revealPicker()`：`requestAnimationFrame` + `scrollIntoView({block:'nearest',behavior:'smooth'})`，三个选择器（部件/花纹/配色）在 `force` 打开时调用。
- `closePicker()` 统一三处关闭逻辑；部件与花纹头部补「收起」按钮（配色原有）。
- CSS：`.picker { scroll-margin-bottom: calc(76px + var(--safe-bottom)) }`、`.picker-list { max-height:min(52vh,420px); overflow-y:auto; overscroll-behavior:contain }`。
- 真实触摸（360×800）：点击后 picker `top 401 / bottom 668.5` 在视口内，`scrollTop 422→563` 可滚，点「收起」关闭。
- 证据：`evidence/dress-picker-360.png`

## 6. 时钟回拨锁定恢复出口

- `Store.recoverClock(now)`：清 `locked`、重设 `lastSeenAt`、补一次 `rolloverIfNeeded`、`syncYardTags`、立即落盘并 `emit`。
- 小院 banner 改为按钮：左侧「设备时间异常，请校准系统时间」+ 右侧胶囊「按当前时间继续」；点击成功 toast「时间已校正，可以继续玩了」。
- 真实触摸：注入未来 `lastSeenAt` 后 banner `is-visible`，点按后 `locked=false`，恢复可玩。
- 证据：`evidence/clock-locked.png`、`evidence/clock-recovered.png`

## 7. 收口四项

- 图鉴第 6 档「成就」：`.kit-segmented.codex-tabs` 加 `width/max-width:100%; min-width:0; gap:4px; -webkit-overflow-scrolling:touch`，chip padding 收至 `4px 8px`；360 下 `scrollWidth=clientWidth=328`，六档全可见，「成就」rect `294–340`（<360）可点，标题切为「已达成」。证据：`evidence/codex-360-achievement.png`
- 升级弹窗合并：`App.showReward()` 在 `reward.levels.length > 0` 时不再先弹 result，直接 `showLevelUp`；`afterLevelReward()` 承接目标判定。升级面板补「成长 +N」。实测仅 1 个 `levelup-panel`，含「成长 +12 / 饱食度 +60 / 羁绊 +4」，无重复「共鸣提升」。证据：`evidence/levelup-merged.png`
- 版本号统一：`APP_VERSION='V3.2'`，内容 `revision='v3.2-content'`（`tests/data.test.ts` 同步）。设置页显示 `V3.2`。证据：`evidence/settings-version.png`
- 安全区：`.page:not(.page-yard) { left: var(--safe-left); right: var(--safe-right) }`；装扮/商城/相册加 `padding-bottom: calc(16px + var(--safe-bottom))`；选择器与 banner 均吃 `--safe-bottom`。

## 门禁与体积

| 项 | 结果 |
| --- | --- |
| `pnpm check` | 253/253 通过；copy-scan 0 命中（豁免 4/4）；g7-net --src 70 文件 0 请求 |
| `pnpm gates` | 11/11 关闭（G1–G8、S1a–S1c 全 PASS） |
| `pnpm build:single` | `dist-single/index.html` 1,742,276 B（图片 369 张 / 1.63 MB） |
| `g7-size --strict` | PASS：绝对值 1,742,276 ≤ 1,992,294（余 250,018 B）；净增 −192,074 ≤ 40,960 |
| `g7-net --dist` | PASS：1 个文件，0 请求命中 |
| 体积帽 | 相对 base7 净增 2,725 B ≤ 6,000 B |

## 真实触摸环境

Chrome headless（CDP `Emulation.setDeviceMetricsOverride` + `Input.dispatchTouchEvent`），视口 390×844 与 360×800；运行时态走 `http://127.0.0.1:5173`（dev，存档 `qishou.save.v3`），单文件包走 `http://127.0.0.1:5191`（`dist-single` 静态）。截图均为 touchStart/touchEnd 后实拍，未使用脚本调用内部方法代替点击。
