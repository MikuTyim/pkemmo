# P-11 布置气质与来院判定规则表

| 项目 | 内容 |
| --- | --- |
| 文档编号 | P-11 |
| 版本 | V1.1（口径确认：四时段各 3） |
| 日期 | 2026-12-19 |
| 上游 | `PM-A-FINAL.md` §4.2 批次 7／`P-10-MEETING-CONCLUSION.md` R-03／`P-08` 名册 |
| 主责 | 策划-系统 |
| 冻结签名 | `pickBeast(dayKey, seed, period, tags, pool, missStreak) → { id, reason }` |
| 生效范围 | A-2 批次 7 起；A-1 只落 `recomputeYardTags` 派生值，不落来院判定 |
| 单值来源 | 标签 §2／30 只字段 §4／概率 §7／保底 §10；其他文档只引用，不复制 |

---

## 0. 常量表

| 常量 | 值 | 类型 | 用途 |
| --- | --- | --- | --- |
| `ARRIVAL_BASE_P` | 0.30 | number | 无标签候选时的当日来院概率 |
| `ARRIVAL_TAG_P` | 0.55 | number | 存在标签候选时的当日来院概率 |
| `PITY_THRESHOLD` | 3 | int | 连续无客天数达到该值后，下一次判定必出 |
| `TAG_WEIGHT_CAP` | 6 | int | 单标签计数参与权重的上限 |
| `FRESH_MULT` | 2 | int | `visits == 0` 的候选权重倍数 |
| `YESTERDAY_MULT` | 0 | int | 昨日同一只在有其他候选时的权重 |
| `MATERIAL_MIN` | 1 | int | 单次来院材料下限 |
| `MATERIAL_MAX` | 2 | int | 单次来院材料上限 |
| `BOND_MAX` | 1 | int | 单次来院首次互动羁绊上限 |
| `PANEL_CANDIDATES` | 3 | int | 气质面板候选展示数 |
| `DAILY_BEAST_CAP` | 1 | int | 每日兽客上限 |
| `POOL_NEW_SAVE` | 6 | int | 新档候选池大小 |
| `BEAST_ONLY_COUNT` | 3 | int | 来院专属数量 |
| `DAY_START_MINUTE` | 360 | int | 逻辑日边界 06:00（当日第 360 分钟） |

---

## 1. 时段表

| `period` | 名称 | 本地时间窗口（Asia/Shanghai） | 覆盖分钟 | 跨 06:00 |
| --- | --- | --- | --- | --- |
| `dawn` | 清晨 | `[05:00, 09:00)` | 05:00–08:59 | 否 |
| `day` | 白天 | `[09:00, 17:00)` | 09:00–16:59 | 否 |
| `dusk` | 黄昏 | `[17:00, 21:00)` | 17:00–20:59 | 否 |
| `night` | 夜晚 | `[21:00, 24:00) ∪ [00:00, 05:00)` | 21:00–04:59 | 是 |

| 规则项 | 值 |
| --- | --- |
| 时区 | 固定 `Asia/Shanghai`（UTC+8），不读取设备时区 |
| `dayKey` | `YYYY-MM-DD`，以 06:00 为界；05:59 仍属前一日 |
| `period` 取值时点 | 每日 06:00 后首次进入时取一次，写入当日判定缓存，当日不再变 |
| 时段边界 | 05:00、09:00、17:00、21:00 整点归入新时段 |
| 时段为空 | 回退到全池（见 §11 边界 6） |

---

## 2. 标签定义表

| `tagId` | 中文 | 家具侧来源 | 计数规则 | 未亮 | 微亮 | 明亮 | 气质词并列排序 |
| --- | --- | --- | --- | --- | --- | --- | ---: |
| `flower` | 花香 | `FURNITURE_CATALOG[].tags` 含「花香」 | 每件已摆放家具计 1 次 | 0 | 1–2 | ≥3 | 2 |
| `warm` | 温暖 | 同上 | 每件已摆放家具计 1 次 | 0 | 1–2 | ≥3 | 5 |
| `quiet` | 安静 | 同上 | 每件已摆放家具计 1 次 | 0 | 1–2 | ≥3 | 3 |
| `sun` | 向阳 | 同上 | 每件已摆放家具计 1 次 | 0 | 1–2 | ≥3 | 1 |
| `shade` | 阴凉 | 同上 | 每件已摆放家具计 1 次 | 0 | 1–2 | ≥3 | 6 |
| `damp` | 湿润 | 同上 | 每件已摆放家具计 1 次 | 0 | 1–2 | ≥3 | 4 |

| 派生规则 | 值 |
| --- | --- |
| 输入 | `homestead.placed[]`（36 格上限，含重复家具） |
| 单件多标签 | 按 `tags` 数组逐项各计 1 次 |
| 单件重复标签 | 同一件内重复标签只计 1 次；`validate` 直接报错 |
| 未登记标签 | `validate` 抛 `DataValidationError`，运行时不静默丢弃 |
| 输出 `tags` | `{ [tagId]: count }`，只含 `count > 0` 的键 |
| 空院 | 输出 `{}`；气质面板显示 6 个未亮；**不回退默认标签** |
| 输出排序 | 展示用：`count DESC → 排序号 ASC`；判定用：不排序，按 §8 计分 |
| 唯一写入点 | `recomputeYardTags(placed)`，`store` 只调用一次并写 `homestead.tags` |
| 重算时点 | 摆放／收纳／切换预设／载入存档／旧档回填后 |

---

## 3. 布置气质派生表

| 场景 | `placed` | `tags` | 面板表现 | 判定使用 |
| --- | --- | --- | --- | --- |
| 新档／空院 | `[]` | `{}` | 6 标签未亮；文案为空态 | 池内兜底，`ARRIVAL_BASE_P` |
| 1 件单标签 | 1 件 | 该标签 `1` | 该标签微亮 | 可命中 1 标签 |
| 2 件同标签 | 2 件 | 该标签 `2` | 该标签微亮 | 可命中 1 标签 |
| 3 件同标签及以上 | ≥3 件 | 该标签 `≥3` | 该标签明亮 | 可命中 1–2 标签 |
| 两标签各 ≥1 | ≥2 件 | 两个键 | 两标签分别微亮 | 可命中 2 标签 |
| 旧档无 `tags` | 原样 | 先回填 `{}` 再重算 | 以重算值为准 | 以重算值为准 |

| 字段 | 类型 | 写入方 | 读取方 |
| --- | --- | --- | --- |
| `homestead.tags` | `Record<TagId, number>` | `store`（唯一） | 气质面板、`pickBeast`、手帐快照 |
| `homestead.beast` | `{ lastJudgeDayKey, lastId, lastReason, missStreak, lastBeastId, visits: Record<string,int> }` | `store` | `pickBeast` 入参、图鉴二级、保底 |

---

## 4. 30 只来客字段表

| ID | 名称 | 族 | `artFamily` | `favTags` | `periods` | `unlock.kind` | `unlock.value` |
| --- | --- | --- | --- | --- | --- | --- | --- |
| CH-01 | 苔团 | 绒芽族 | `bud` | 湿润、安静 | `dawn`、`day` | `starter` | — |
| CH-02 | 苔球 | 绒芽族 | `bud` | 阴凉、湿润 | `dawn`、`day` | `adventure` | 1 |
| CH-03 | 芽芽 | 绒芽族 | `bud` | 向阳、花香 | `day` | `visitor` | 2 |
| CH-04 | 露团 | 绒芽族 | `bud` | 湿润、花香 | `dawn`、`dusk` | `beast` | — |
| CH-05 | 绒尾 | 绒芽族 | `bud` | 温暖、安静 | `day`、`dusk` | `level` | 8 |
| CH-06 | 棱晶 | 棱晶族 | `crystal` | 向阳、安静 | `day`、`night` | `starter` | — |
| CH-07 | 碎光 | 棱晶族 | `crystal` | 向阳、花香 | `day` | `adventure` | 2 |
| CH-08 | 霜棱 | 棱晶族 | `crystal` | 阴凉、安静 | `dawn`、`night` | `visitor` | 4 |
| CH-09 | 星簇 | 棱晶族 | `crystal` | 阴凉、安静 | `night` | `codex` | 8 |
| CH-10 | 镜晶 | 棱晶族 | `crystal` | 向阳、温暖 | `day` | `level` | 9 |
| CH-11 | 潮泡 | 潮泡族 | `tide` | 湿润、向阳 | `dawn`、`day` | `starter` | — |
| CH-12 | 水母 | 潮泡族 | `tide` | 湿润、安静 | `night` | `adventure` | 3 |
| CH-13 | 泡芙 | 潮泡族 | `tide` | 湿润、花香 | `dawn`、`day` | `visitor` | 5 |
| CH-14 | 汐汐 | 潮泡族 | `tide` | 湿润、阴凉 | `dusk`、`night` | `beast` | — |
| CH-15 | 浪团 | 潮泡族 | `tide` | 湿润、向阳 | `day`、`dusk` | `level` | 10 |
| CH-16 | 焰穗 | 焰穗族 | `crystal` | 温暖、向阳 | `day`、`dusk` | `adventure` | 4 |
| CH-17 | 小火 | 焰穗族 | `crystal` | 温暖、向阳 | `dusk`、`night` | `visitor` | 6 |
| CH-18 | 炭团 | 焰穗族 | `crystal` | 温暖、安静 | `dusk`、`night` | `beast` | — |
| CH-19 | 暖焰 | 焰穗族 | `crystal` | 温暖、花香 | `dusk` | `level` | 7 |
| CH-20 | 余烬 | 焰穗族 | `crystal` | 温暖、安静 | `night` | `shop` | 120 |
| CH-21 | 铃羽 | 铃羽族 | `tide` | 花香、向阳 | `dawn`、`day` | `adventure` | 5 |
| CH-22 | 风铃 | 铃羽族 | `tide` | 花香、安静 | `day`、`dusk` | `visitor` | 7 |
| CH-23 | 羽铃 | 铃羽族 | `tide` | 花香、阴凉 | `dawn`、`night` | `codex` | 16 |
| CH-24 | 清响 | 铃羽族 | `tide` | 安静、向阳 | `day`、`dusk` | `level` | 6 |
| CH-25 | 铃兰 | 铃羽族 | `tide` | 花香、湿润 | `dawn`、`day` | `shop` | 120 |
| CH-26 | 夜蕈 | 夜蕈族 | `bud` | 阴凉、湿润 | `dusk`、`night` | `adventure` | 6 |
| CH-27 | 菌灯 | 夜蕈族 | `bud` | 阴凉、安静 | `night` | `visitor` | 8 |
| CH-28 | 伞伞 | 夜蕈族 | `bud` | 阴凉、湿润 | `dawn`、`night` | `codex` | 24 |
| CH-29 | 幽菇 | 夜蕈族 | `bud` | 阴凉、安静 | `day`、`night` | `level` | 5 |
| CH-30 | 夜露 | 夜蕈族 | `bud` | 湿润、安静 | `dawn`、`night` | `shop` | 120 |

| 汇总项 | 值 |
| --- | --- |
| 条数 | 30 |
| 每只 `favTags` 数 | 2 |
| `favTags` 出现次数 | 花香 9／温暖 7／安静 13／向阳 10／阴凉 9／湿润 12，合计 60 |
| 每只 `periods` 数 | 1–2 |
| `periods` 出现次数 | `dawn` 11／`day` 16／`dusk` 11／`night` 14，合计 52 |
| 新档各时段候选数 | `dawn` 3／`day` 3／`dusk` 3／`night` 3 |
| 全解锁各时段候选数 | `dawn` 11／`day` 16／`dusk` 11／`night` 14 |
| 来院专属 | CH-04、CH-14、CH-18（`unlock.kind = beast`） |

### 4.1 来院专属专项

| 项 | CH-04 露团 | CH-14 汐汐 | CH-18 炭团 |
| --- | --- | --- | --- |
| 族 | 绒芽族 | 潮泡族 | 焰穗族 |
| `artFamily` | `bud` | `tide` | `crystal` |
| 候选池 | 未解锁也恒入池 | 未解锁也恒入池 | 未解锁也恒入池 |
| 结契条件 | 到院 ＋ 完成首次互动 | 到院 ＋ 完成首次互动 | 到院 ＋ 完成首次互动 |
| 写入 `source` | `beast` | `beast` | `beast` |
| 其他获取途径 | 无 | 无 | 无 |
| 商城 SKU | 无 | 无 | 无 |
| 图鉴阈值 | 无 | 无 | 无 |
| 保底顺位 | 未入册时第 1 顺位 | 未入册时第 1 顺位 | 未入册时第 1 顺位 |
| 重复到院 | 正常来访，不再结契 | 正常来访，不再结契 | 正常来访，不再结契 |
| 图鉴分母 | 计入契兽 30，不新增 | 计入契兽 30，不新增 | 计入契兽 30，不新增 |

### 4.2 新档四时段候选（冻结）

| `period` | 候选 ID | 数量 | 其中来院专属 |
| --- | --- | ---: | --- |
| `dawn` | CH-01、CH-04、CH-11 | 3 | CH-04 |
| `day` | CH-01、CH-06、CH-11 | 3 | 无 |
| `dusk` | CH-04、CH-14、CH-18 | 3 | CH-04、CH-14、CH-18 |
| `night` | CH-06、CH-14、CH-18 | 3 | CH-14、CH-18 |

| 判定 | 值 |
| --- | --- |
| CH-04 时段 | **`dawn`、`dusk`**（不是 `day`） |
| `day` 无来院专属 | 允许；门禁只要求四时段各 3，不要求每时段都有 `beast` |
| 分布口径 | **3／3／3／3 优先**；不采用 3／4／3／2 |
| 单值来源 | 本表与 §4 明细行；两者不一致时以本表为准并立即修订明细 |

> 本表关闭 `A2-B7-CLIENT-ACK` §7 待确认项：以「四时段各 3」为准，CH-04 固定 `dawn`／`dusk`；客户端 `BEAST_TRAITS` 按此一行落地，不改 `debugPool`。

---

## 5. 候选池定义表

| 序号 | 条件 | 集合名 | 计入候选池 | 新档数量 | 全解锁数量 |
| --- | --- | --- | --- | ---: | ---: |
| 1 | `roster.unlocked` 中存在该 ID | 已解锁 | 是 | 3 | 30 |
| 2 | `unlock.kind == 'beast'` | 来院专属 | 是（未解锁也计入） | 3 | 3 |
| 3 | 未解锁且 `kind != 'beast'` | 未解锁 | 否 | 0 | 0 |

```text
pool = { id | id ∈ roster.unlocked } ∪ { id | BEASTS[id].unlock.kind == 'beast' }
newSavePool = {CH-01, CH-06, CH-11} ∪ {CH-04, CH-14, CH-18} = 6
```

| 校验项 | 断言 |
| --- | --- |
| 新档池大小 | `pool.length == 6` |
| 全解锁池大小 | `pool.length == 30` |
| 池内 ID 唯一 | `new Set(pool).size == pool.length` |
| 池内 ID 存在 | 每个 ID 均能在 §4 找到 |
| 未解锁非 beast | 不出现在池内 |

---

## 6. 判定流程表

| 步骤 | 输入 | 动作 | 输出 | 失败／空值 |
| --- | --- | --- | --- | --- |
| S0 | 本地时间 | 取 `dayKey`、`period` | 两个键 | 时钟回拨锁定 → 不判定 |
| S1 | `dayKey`、`beast.lastJudgeDayKey` | 若相等，直接返回缓存 | `{ id, reason }` | 缓存缺失 → 进入 S2 |
| S2 | `pool`、`period` | 过滤 `periods` 含当前时段 | `inPeriod` | 空 → 回退 `pool`（§11-6） |
| S3 | `tags`、`inPeriod` | 计算每只命中标签数 | `hit ∈ {0,1,2}` | 无 `tags` → 全部 `hit = 0` |
| S4 | `hit` | 分出 `tag2`、`tag1` | 两个候选集 | 任一可空 |
| S5 | `missStreak` | `>= 3` → 走保底，跳过 S6 | `reason = pity` | 保底优先规则见 §10 |
| S6 | `tag2`、`tag1` | 有任一非空取 `P=0.55`，否则 `P=0.30` | `P` | — |
| S7 | `P`、`rng01(dayKey,seed,'arrive')` | `roll < P` 成功，否则失败 | `ok / none` | 失败 → `{null,'none'}` |
| S8 | 候选集 | 按 §8 排序并加权抽取 | `id` | 唯一候选直接返回 |
| S9 | 结果 | 写 `visits++`、`lastBeastId`、`missStreak` | 存档 | 来院专属未解锁 → 结契 |

```ts
type TagId = 'flower' | 'warm' | 'quiet' | 'sun' | 'shade' | 'damp';
type Period = 'dawn' | 'day' | 'dusk' | 'night';
type Reason = 'tag2' | 'tag1' | 'pool' | 'pity' | 'none';

// 冻结签名：纯函数，不读存档、不写存档、不读系统时间
function pickBeast(
  dayKey: string,
  seed: number,
  period: Period,
  tags: Partial<Record<TagId, number>>,
  pool: string[],
  missStreak: number,
): { id: string | null; reason: Reason } {
  const inPeriod = periodPool(pool, period);              // §11-6
  if (inPeriod.length === 0) return { id: null, reason: 'none' };

  const hit = (id: string) =>
    BEASTS[id].favTags.filter((t) => (tags[t] ?? 0) > 0).length;
  const tag2 = inPeriod.filter((id) => hit(id) === 2);
  const tag1 = inPeriod.filter((id) => hit(id) === 1);
  const pity = missStreak >= PITY_THRESHOLD;

  if (pity) {
    return { id: pityPick(inPeriod, dayKey, seed), reason: 'pity' };
  }

  const p = tag2.length > 0 || tag1.length > 0 ? ARRIVAL_TAG_P : ARRIVAL_BASE_P;
  if (rng01(`${dayKey}|${seed}|arrive`) >= p) return { id: null, reason: 'none' };

  if (tag2.length > 0) return { id: weightedPick(tag2, dayKey, seed, 'tag2'), reason: 'tag2' };
  if (tag1.length > 0) return { id: weightedPick(tag1, dayKey, seed, 'tag1'), reason: 'tag1' };
  return { id: weightedPick(inPeriod, dayKey, seed, 'pool'), reason: 'pool' };
}
```

---

## 7. 概率表

| 条件 | 成功概率 | `reason` | 备注 |
| --- | ---: | --- | --- |
| `missStreak >= 3` | 1.00 | `pity` | 必出，不再掷点 |
| 存在 `tag2` 或 `tag1` 候选 | 0.55 | `tag2` / `tag1` | 先走 `tag2`，空则 `tag1` |
| 只有 `pool` 级候选 | 0.30 | `pool` | 空院／标签全不命中 |
| 掷点失败 | 0 | `none` | 不计来客，`missStreak + 1` |
| 同一 `dayKey` 重开 | 不重掷 | 缓存值 | 与首次结果完全一致 |

| 展示约束 | 值 |
| --- | --- |
| UI 显示概率 | 否 |
| UI 显示 `missStreak` | 否 |
| UI 显示「今日无客」 | 否；`none` 只影响内部状态，不出文案 |
| 候选面板数字 | 否；只显示 3 个名字与族名 |

---

## 8. 命中权重与排序表

| 项 | 公式／值 |
| --- | --- |
| 单标签权重 | `w(t) = min(tags[t] ?? 0, 6)` |
| 命中 2 标签基础分 | `w(t1) + w(t2)` |
| 命中 1 标签基础分 | `w(t)` |
| 命中 0 标签基础分 | `1` |
| 新鲜度倍数 | `visits == 0 ? 2 : 1` |
| 昨日同只倍数 | `id == lastBeastId && candidates.length > 1 ? 0 : 1` |
| 最终权重 | `score = base × freshness × yesterday` |
| 权重下限 | `score >= 0`；全为 0 时全部按 1 计 |
| 抽取方式 | 按下列排序键走累计权重，`r = rng01(dayKey, seed, tier) × Σscore` |
| 排序键 1 | `hit` 高者在前（`tag2` 已按级分组） |
| 排序键 2 | `score` 高者在前 |
| 排序键 3 | `visits` 少者在前 |
| 排序键 4 | `lastVisitDay` 早者在前（无记录视为 `-∞`） |
| 排序键 5 | `id` 字典序小者在前（最终确定性） |
| 面板候选 | 取当前时段 `inPeriod`，按同一排序键取前 3；不足 3 只显示实有 |
| 面板刷新 | 每次进入 HOME 重算一次；摆放家具后立即重算 |

```text
weightedPick(candidates, dayKey, seed, tier):
  rows = candidates.map(id => ({ id, ...scoreOf(id) }))
  rows.sort(by hit DESC, score DESC, visits ASC, lastVisitDay ASC, id ASC)
  total = sum(max(row.score, 0)); if total == 0 → every row.score = 1; total = rows.length
  r = rng01(`${dayKey}|${seed}|${tier}`) × total
  for row in rows: r -= max(row.score, 0); if r < 0 return row.id
  return rows[rows.length - 1].id
```

| 哈希函数 | 定义 |
| --- | --- |
| `fnv1a(str)` | 32 位 FNV-1a，输出 `uint32` |
| `rng01(str)` | `fnv1a(str) / 2 ** 32`，返回 `[0,1)` |
| `seed` 来源 | 新档创建时写入的整数；旧档缺失 → `0` |

---

## 9. 三级回退表

| 级 | 条件 | 候选集 | `reason` | 可空 | 空时动作 |
| --- | --- | --- | --- | --- | --- |
| L1 | 两只 `favTags` 均命中 | `tag2` | `tag2` | 是 | 进入 L2 |
| L2 | 恰有 1 只 `favTags` 命中 | `tag1` | `tag1` | 是 | 进入 L3 |
| L3 | 无标签命中 | `inPeriod` | `pool` | 否（池 ≥ 1） | 掷点失败才 `none` |
| P | `missStreak >= 3` | 保底候选 | `pity` | 否 | 不进入 L1–L3 |

| 约束 | 值 |
| --- | --- |
| 每级可空 | 是；空只表示落到下一级 |
| 每级空 → 「今日无客」文案 | 不输出 |
| L3 空 | 仅当 `inPeriod` 为空或池为空；走 §11-6／§11-15 |
| `reason` 联合 | `tag2｜tag1｜pool｜pity｜none`，不进 `any`、不散落 store |

---

## 10. 保底表

| 字段 | 规则 |
| --- | --- |
| 计数名 | `beast.missStreak` |
| 初始值 | `0` |
| 增加条件 | 仅 `reason == 'none'` 时 `+1` |
| 增加上限 | 每日最多 `+1`；离线多日不补加 |
| 清零条件 | 任意 `reason != 'none'` 时归 `0` |
| 触发条件 | 判定前 `missStreak >= 3` |
| 触发结果 | 当次 `P = 1.00`，`reason = 'pity'` |
| 保底优先级 1 | 池内 `kind == 'beast'` 且未解锁 |
| 保底优先级 2 | 池内 `visits == 0` |
| 保底优先级 3 | 全池 |
| 时段处理 | 优先级 1／2 在当前时段为空时，放宽到全时段 |
| 保底是否保证新客 | 否；只保证有客，全部入册/到访后允许重复 |
| 保底是否清除昨日权重 | 否；仍按 §8 排序，仅候选集换成保底优先级集 |

```text
pityPick(inPeriod, dayKey, seed):
  a = pool.filter(id => BEASTS[id].unlock.kind == 'beast' && !unlocked(id))
  b = pool.filter(id => visits[id] == 0)
  c = pool
  candidates = firstNonEmpty(a, b, c)          // a/b 为空时放宽时段
  return weightedPick(candidates, dayKey, seed, 'pity')
```

---

## 11. 边界条件表

| # | 场景 | 判定 | 结果 | 禁止 |
| --- | --- | --- | --- | --- |
| 1 | 空院、`tags = {}` | L1／L2 空，走 L3 | `P = 0.30`，`reason ∈ {pool, none}` | 回退「安静+温暖」 |
| 2 | `tags` 有值但全不命中 | 走 L3 | 同上 | 把未命中当错误 |
| 3 | 新档 | 池 = 6 | 每时段候选 3 只 | 判「今日无客」文案 |
| 4 | 30 只全解锁 | 池 = 30 | 正常判定 | 关闭来院 |
| 5 | 来院专属未解锁 | 已在池内 | 可来院；到院即结契 | 要求先解锁才可来 |
| 6 | 当前时段 `inPeriod` 为空 | 回退全池 | `reason = pool` | 返回 `none` |
| 7 | 05:59 进入 | `dayKey` 仍为前一日 | 不做新一天判定 | 跨日重复判定 |
| 8 | 06:00 后首次进入 | 新 `dayKey` | 判定 1 次 | 同一 06:00 判 2 次 |
| 9 | 同日多次进入／刷新 | `lastJudgeDayKey == dayKey` | 返回缓存 | 重掷、重复加 `visits` |
| 10 | 离线 N 天 | 只判当日 1 次 | `missStreak` 最多 `+1` | 补发 N 天来客 |
| 11 | 时钟回拨锁定 | 不判定 | 保持原状 | 重判、清保底 |
| 12 | 锁定解除后 | 同一 `dayKey` 已有结果 | 不重判 | 二次判定 |
| 13 | 昨日同一只 | 有其他候选时权重 0 | 换一只 | 连续两天同只（有替代时） |
| 14 | 重复来访 | `visits++` | 换台词、照发材料 | 白等、无产出 |
| 15 | 池为空（脏数据） | `pool.length == 0` | dev 抛 `DataValidationError`；prod 返回 `none` | 崩溃 |
| 16 | 未知 ID 入池 | 过滤 | 记日志，不参与 | 渲染空图 |
| 17 | 人客与兽客同日 | 两套独立判定 | 门口只给人客；兽客在院内 | 共用停留槽 |
| 18 | 兽客门口包裹 | 不生成 | 材料在互动时直接入账 | 动 `doorGift` 单槽 |
| 19 | 30 分钟倒计时 | 不存在 | 停留到次日 06:00 或首次互动 | 切后台即消失 |
| 20 | 首次互动 | 摸头／喂食 | 结算后离开 | 无限停留 |
| 21 | 合影 | 不计入首次互动 | 不结束停留 | 与摸头/喂食混算 |
| 22 | 时区 | 固定 Asia/Shanghai | 三时区 `dayKey` 一致 | 读设备时区 |
| 23 | 时段边界整点 | 05:00／09:00／17:00／21:00 归新时段 | 取新 `period` | 归旧时段 |
| 24 | `period` 入参非法 | 抛类型错误 | dev 直接失败 | 静默按 `day` |

---

## 12. 停留、产出与入账表

| 项 | 规则 | 边界 |
| --- | --- | --- |
| 到院时点 | 每日 06:00 后首次进入判定成功 | 同日只 1 只 |
| 停留结束 1 | 次日 06:00 | 跨 06:00 恰判 1 次 |
| 停留结束 2 | 首次「摸头」或「喂食」结算后 | 合影不算 |
| 绒币变化 | `0` | 任何来院链路都不加绒币 |
| 材料数量 | `1–2` | `1 + fnv1a(dayKey, seed, 'mat', id) % 2` |
| 材料种类 | 取命中标签中计数最高者；同分按 §2 排序号 | 无命中走族回退 |
| 材料入账 | 首次互动时直接进 `inventory` | 不生成门口包裹 |
| 羁绊 | 到院 `0`；当日首次互动 `+1` | 与 P-01 每日上限共用 |
| 食材／食物 | `0` | 不产出 |
| 重复来访 | 台词按 `visits % 3` 取模；材料照发 | 第 4 次回到第 1 条台词 |
| 结契 | 仅 `kind == 'beast'` 且未解锁时触发 | `source = 'beast'`，`marks.first = true` |
| 图鉴记录 | `beastVisits[id]++`、`lastVisitDay = dayKey` | 不计入 50 分母 |
| 站位 | 院内固定 1 个兽客位，不占家具格 | 与人客门口位分离 |

| 标签 → 材料 | `material` |
| --- | --- |
| 花香 `flower` | `fiber` |
| 温暖 `warm` | `wood` |
| 安静 `quiet` | `fiber` |
| 向阳 `sun` | `wood` |
| 阴凉 `shade` | `ore` |
| 湿润 `damp` | `dew` |

| 族回退（无标签命中） | 第一材料 | 第二材料 |
| --- | --- | --- |
| 绒芽族 `bud` | `fiber` | `dew` |
| 棱晶族 `crystal` | `ore` | `wood` |
| 潮泡族 `tide` | `dew` | `fiber` |
| 焰穗族 `ember` | `wood` | `ore` |
| 铃羽族 `chime` | `fiber` | `wood` |
| 夜蕈族 `gloomcap` | `dew` | `ore` |

---

## 13. Debug 注入表

| 注入 | 签名 | 作用 | 生效环境 | 写存档 |
| --- | --- | --- | --- | --- |
| `debugPlace` | `(furnitureId, cx, cy, rot) => void` | 直接摆放 1 件家具并重算 `tags` | dev only | 否 |
| `debugForceBeast` | `(id) => void` | 下一次判定强制返回该 ID | dev only | 否 |
| `debugSetDay` | `(dayKey) => void` | 覆盖判定用 `dayKey` | dev only | 否 |

| 约束 | 值 |
| --- | --- |
| prod 构建 | 三个注入被 tree-shake 或开关关闭，产物 `grep` 不到 |
| 调用后存档 | 字节不变 |
| `debugForceBeast` 与保底 | 强制 ID 优先于 `pity` |
| `debugSetDay` 与缓存 | 只改判定入参，不改 `lastJudgeDayKey` |

---

## 14. 验收断言表

| ID | 断言 | 方法 |
| --- | --- | --- |
| A2-G1-01 | 同 `dayKey` 重开 10 次同 `id`、同 `reason` | `tests/beast.test.ts` |
| A2-G1-02 | `tag2／tag1／pool／pity／none` 各 1 条用例 | 固定 tags/seed |
| A2-G1-03 | 新档 `pool.length == 6` | 单测 |
| A2-G1-04 | 新档四时段候选各 3：`dawn` CH-01/04/11、`day` CH-01/06/11、`dusk` CH-04/14/18、`night` CH-06/14/18 | 单测 |
| A2-G1-05 | 固定 seed 前 5 天不连续同只 | 10 轮 |
| A2-G1-06 | 三时区 `dayKey` 一致 | 改系统时区各跑 1 次 |
| A2-G1-07 | 来院专属到院即 `source='beast'` | 单测 |
| A2-G1-08 | `missStreak=3` 下一次必出 | 单测 |
| A2-G1-09 | 空院 `tags={}` 不报错，走 `pool` | 单测 |
| A2-G1-10 | 全解锁 `pool.length == 30` | 单测 |
| A2-G2-01 | 来院前后绒币变化 `0` | 存档 diff |
| A2-G2-02 | 材料 ∈ {1,2}、羁绊 ∈ {0,1} | 单测 |
| A2-G2-03 | 跨 06:00 判定次数 `== 1` | 时间 fixture |
| A2-G2-04 | 兽客不生成门口包裹 | 存档断言 |
| A2-G2-05 | 类型层无 `caught` 字段 | `tsc` + `grep` |
| A2-G2-06 | `copy-scan` 无「错过／来不及／失败／没了／捕捉／稀有／概率」 | `node scripts/copy-scan.mjs` |
| A2-G2-07 | 人客与兽客同日站位不重叠 | 360／390／430 截图 |
| A2-G2-08 | 合影不结束停留 | 交互用例 |

---

## 15. 变更记录

| 版本 | 日期 | 变更 |
| --- | --- | --- |
| V1.0 | 2026-12-19 | 首版冻结：标签定义、时段、30 只字段、候选池 6、三级回退、概率 0.30/0.55、新鲜度 ×2、4 天保底、停留与产出、24 条边界、10 条 Debug、18 条断言 |
| V1.1 | 2026-12-19 | 书面确认时段口径：**四时段各 3 优先**；CH-04 固定 `dawn`／`dusk`，`day` 不带 `beast`；新增 §4.2 新档四时段候选名单；A2-G1-04 锁到具体 ID；其余 29 只、候选池、概率、保底不变 |
