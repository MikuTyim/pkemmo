# V3.2 · B1-hotfix · G-6 死控件证据

- 日期：2026-12-20
- 基线：B1 包 `1,960,522 B` / `sha256 98422cd8f0211f9b2f623b70feb07b93c6ab9d2a387c15a7a795430b50bcff53`
- 范围：仅 QA 点名的三组控件，不扩大
  1. 日常 · 委托主按钮
  2. 装扮 · 搭配预设「穿上 / 清空」
  3. 布置 · 「撤销 / 旋转 / 收起」
- 触摸：Chrome 157 headless + CDP `Emulation.setDeviceMetricsOverride(390×844, mobile)` + `Input.dispatchTouchEvent`

## 1. 修复前

| 控件 | 实际 | 玩家感受 |
| --- | --- | --- |
| 委托 `连续 0 天 · 未完成` | `disabled=true`，无 `is-disabled` | 实心主按钮，点按零反馈 |
| 装扮 `穿上 / 清空` | `disabled=true`，无 `is-disabled` | 实心按钮，点按零反馈 |
| 布置 `撤销 / 旋转 / 收起` | `disabled=true`，仅原生/透明度，无 `is-disabled` | 仍像可点，点按零反馈 |

## 2. 修复后

| 控件 | 视觉 | 真实触摸反馈 |
| --- | --- | --- |
| 委托主按钮 | `aria-disabled=true` + `is-disabled is-rejectable`，`opacity 0.45` | 点按 toast「还没完成」 |
| 装扮「穿上」 | `is-disabled is-rejectable`，`opacity 0.4` | 无预设：「先保存一套搭配，再穿上」；已是当前搭配：「这套已经穿在身上了」 |
| 装扮「清空」 | `is-disabled is-rejectable`，`opacity 0.4` | 无预设：「这个位置还没有搭配」 |
| 布置「撤销」 | `is-disabled is-rejectable`，`opacity 0.4` | 点按 toast「还没有可以撤销的布置」 |
| 布置「旋转 / 收起」 | `is-disabled is-rejectable`，`opacity 0.4` | 未选中：「先点选一件家具」 |

实现要点：禁用态不再使用原生 `disabled` 阻断命中，改 `aria-disabled` + `is-disabled`；新增 `.is-rejectable` 覆盖 `pointer-events`，保留点按以给出拒绝提示。文案在 `strings.ts` 统一登记，`copy-scan` / `g8-copy` 0 命中禁词。

证据：`evidence/hotfix-final-order.png`、`hotfix-final-dress.png`、`hotfix-final-decor.png`、`hotfix-dress-same.png`。

## 3. 门禁

```text
pnpm check            248 pass / 0 fail；copy-scan 0 命中；g7-net 0 请求
pnpm gates            11/11 PASS
pnpm build:single     dist-single 1,961,589 B
node scripts/gates/g7-size.mjs --strict
  [PASS] bytes 1,961,589 ≥ chars 1,932,728
  [PASS] 绝对 1,961,589 B ≤ release 1,992,294；距准出 30,705 B
  [PASS] 净增 +27,239 B ≤ 40,960
```

## 4. 体积

| 对比 | 字节 |
| --- | ---: |
| B1 包 | 1,960,522 |
| B1-hotfix 包 | 1,961,589 |
| 本 hotfix 新增 | **+1,067 B** |
| 相对 V3.1 基线累计 | +2,056 B |

## 5. 交付物

| 文件 | 字节 | SHA-256 |
| --- | ---: | --- |
| `v32-b1-hotfix.patch` | 6,975 | `06b7c4cedfbfa304cec000887181178a0893af04addf2a550a613791f31c0349` |
| `pkemmo-v3.2-b1-hotfix-single.html` | 1,961,589 | `725946f0df8e45d8b91fb9ab138d39f7d4a2da87b6b3f9c2f75a0a8a4f050da5` |
| `g7-size-report.json` | 623 | `01495495475136d0e444ab9c7a3a009ed289d04003dd32c755470d107129c8dc` |
