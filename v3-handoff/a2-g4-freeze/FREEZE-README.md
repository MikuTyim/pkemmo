# A2-G4 美术冻结包 · 批次 10

| 项 | 内容 |
| --- | --- |
| 冻结编号 | `A2-G4-FREEZE-20261219` |
| 冻结日期 | 2026-12-19（Asia/Shanghai） |
| 上游依据 | `PM-A-DECISION-LOG.md` §3.7.1（批次 10 派工）、`PM-A-FINAL.md` §4.3、`A2-IDENTITY-CLIENT.md` v1.0、`IDENTITY-CLIENT.md` v1 |
| 数据源 | `a2/manifest.a2-identity.json`（`qishou-a2-identity-v1`）＋ `identity/manifest.identity.json`（`qishou-identity-v1`，A-1 原件） |
| 状态 | **FROZEN**：本批不再改图；任何改图须走 A-12 变更单并重发本包 |
| 用途 | 12-20 QA 判读 A2-A-02／A2-A-03；12-21 包内图集哈希核对 |

---

## 1. 冻结账：32/32

| 区块 | 类型 | 张数 | 来源 | 路径 |
| --- | --- | ---: | --- | --- |
| 本包新出 | 门口人客标识 `door-human` | 1 | `v3-art/a2-identity-8` | `a2/door/` |
| 本包新出 | 院内兽客标识 `door-beast` | 1 | 同上 | `a2/door/` |
| 本包新出 | 六族徽 `emblem-*` | 6 | 同上 | `a2/emblem/` |
| A-1 复用 | 族冠 `crown-<family>-<s1/s2/s3>` | 18 | `v3-art/a1-furniture-24/identity` | `identity/crown/` |
| A-1 复用 | 名牌边饰 `plate-<family>` | 6 | 同上 | `identity/nameplate/` |
| **合计** | | **32** | 8 新＋24 复用（`redraw:false`） | |

- 32 个 `artId` 唯一；32 张 PNG 哈希两两不同（自检 `uniquePng=32`）。
- 族徽全包只出一次，门口牌是底牌，运行时按 `socket.emblemRect` 叠族徽，不另出 12 张组合图。
- 同源 WebP 32 个一并冻结，供客户端运行版与 12-21 包内哈希核对；PNG 为母版，仅美术侧溯源。

### 1.1 尺寸与体积

| 项 | 数量 | 字节 | 说明 |
| --- | ---: | ---: | --- |
| 32 张 PNG（母版） | 32 | **459,608** | 新出 147,739＋A-1 311,869 |
| 32 个 WebP（运行版） | 32 | **128,200** | 新出 53,872＋A-1 74,328 |
| 图集 PNG `atlas-guests-a2@2x.png` | 1 | **131,354** | 1024×256 @2x，8 槽 |
| 图集 WebP `atlas-guests-a2@2x.webp` | 1 | **38,794** | q88，与包内运行版同源 |
| 两份 manifest | 2 | **30,157** | A-2 18,581＋A-1 11,576 |
| 预览图 | 3 | **1,192,033** | `preview/` |
| 判读说明与清单 | 5 | 见 `checksums.sha256.json` | `docs/` |
| 哈希清单 | 2 | 见 `checksums.sha256.json` | `SHA256SUMS.txt`、`checksums.sha256.json` |

> 全包文件数与总字节以 `checksums.sha256.json` 的 `totals` 字段为准；该 JSON 覆盖除 `SHA256SUMS.txt` 与自身以外的全部文件。

---

## 2. 目录结构

```text
a2-g4-freeze/
├─ FREEZE-README.md                  # 本文件
├─ SHA256SUMS.txt                    # sha256sum -c 可直接校验
├─ checksums.sha256.json             # 结构化哈希清单（含角色/字节/artId）
├─ a2/
│  ├─ manifest.a2-identity.json      # 8 新出唯一数据源
│  ├─ atlas/atlas-guests-a2@2x.png|webp
│  ├─ door/door-human@2x.png|webp
│  ├─ door/door-beast@2x.png|webp
│  └─ emblem/emblem-{bud,crystal,tide,ember,chime,gloomcap}@2x.png|webp
├─ identity/
│  ├─ manifest.identity.json         # A-1 18 族冠＋6 名牌
│  ├─ crown/crown-<family>-<s1|s2|s3>@2x.png|webp   # 18×2
│  └─ nameplate/nameplate-<family>@2x.png|webp      # 6×2
├─ preview/
│  ├─ a2-identity-8.png              # 8 新出总览
│  ├─ door-signs-12.png              # 双客×六族徽 12 组合
│  └─ family-badges-24.png           # 六族×三体型族冠＋六名牌（A2-A-02/03 对照）
└─ docs/
   ├─ 32-INVENTORY.csv               # 32 张逐张尺寸/字节/双哈希/包内路径
   ├─ FAMILY-MAP-6x3.md              # 六族代表×三体型对应与覆盖缺口
   ├─ FAMILY-MAP-6x3.csv             # 同上的机读版
   ├─ A2-A-02-A03-JUDGE.md           # 12-20 判读依据与记录表
   └─ a2-art-check-freeze.json       # 美术侧复跑 qa-a2-art.mjs 的结果（A-01/04/05 PASS，A-02/03 BLOCKED）
```

---

## 3. 哈希口径

1. 逐个文件：`sha256sum -c SHA256SUMS.txt`（在包根执行）。
2. 机读：`checksums.sha256.json.files[]`，字段 `path / role / bytes / sha256 / artId?`。
3. 32 张 PNG 哈希互异；图集、预览、manifest 均单独计哈希。
4. 关键锚点：

| 文件 | 字节 | SHA-256 |
| --- | ---: | --- |
| `a2/atlas/atlas-guests-a2@2x.png` | 131,354 | `c429da10bd1cbdd02e79b5de9c1d8651869ab74829cc3372d4221f8af8091dfc` |
| `a2/atlas/atlas-guests-a2@2x.webp` | 38,794 | `1ef4fb1c12bc4a387ff9eea4e8a6f236e0830c156e9c202792df23151dd7b319` |
| `a2/manifest.a2-identity.json` | 18,581 | `bf30104413d7e66cdb8a362af464288d6919067a65101102943841d9749b9976` |
| `identity/manifest.identity.json`（A-1 共享盘原件） | 11,576 | `3db20365f790af0e779f44887bb495b65b08218cb68d2e142c8cf86cd9b61f8c` |

> 仓库内 `docs/v3/art/identity/manifest.identity.json` 与 A-1 原件语义相同，但数字被重新序列化（`65.0`→`65`），哈希为 `6339fdf1408185095c535a3c20cf651ffde7020c7442ff7e41c1d9a6e6447448`。**美术件字节不受影响**；核图请以本包/共享盘 A-1 原件为准。

---

## 4. 12-21 包内图集哈希核对（客户端／美术）

**目标**：确认 12-21 构建包内的图集与运行版 WebP 未被替换或重压，与冻结版一致。

1. 取包内 `public/art/v3/a2/atlas-guests-a2@2x.webp`，SHA-256 应为：
   `1ef4fb1c12bc4a387ff9eea4e8a6f236e0830c156e9c202792df23151dd7b319`（38,794 B）。
2. 取包内 24 个 A-1 WebP（`public/art/v3/identity/crown/*.webp`、`.../nameplate/*.webp`），逐个对上 `docs/32-INVENTORY.csv` 的 `WebP_SHA256`；`12-21包内路径` 列已给出对应关系。
3. 8 张新出图在包内**只以图集形式存在**，不单独比对 PNG；PNG 母版哈希用于美术侧溯源与重出图核对。
4. 两份 manifest 不进包；其哈希用于文档核对，不参与包内资源比对。
5. **差异处理**：任一不等，先确认是否走过 A-12 变更单（降 q／改图／换尺寸）。未走变更单即视为阻断，停止核对并回报 PM-A 与美术统筹。

> 已预检：仓库 `public/art/v3/a2/atlas-guests-a2@2x.webp`、`dist-dev/art/v3/a2/...` 与冻结版同哈希；24 个 A-1 WebP 在 `public/art/v3/identity/` 下与 A-1 交付原件同哈希。

---

## 5. 12-20 判读材料（A2-A-02／A2-A-03）

| 材料 | 用途 |
| --- | --- |
| `docs/A2-A-02-A03-JUDGE.md` | 判读口径、步骤、记录表、FAIL 处理 |
| `docs/FAMILY-MAP-6x3.md` | 六族代表×三体型对应；覆盖缺口与补位建议 |
| `preview/family-badges-24.png` | 六族×三体型族冠叠在角色上的 18 格对照＋6 名牌 |
| `preview/door-signs-12.png` | 双客×六族徽 12 组合，检查族徽入槽不打架 |
| `preview/a2-identity-8.png` | 8 张新出静态总览 |

**美术侧不代替 QA 判读**：A2-A-02 的 360／390／430 三档截图与 A2-A-03 的 `a2-g4-overlay.png` 必须在 12-20 的 dev 构建上出，且与 12-21 包同一构建。

---

## 6. 口径缺口（必须先看）

PM 派工名单 `CH-01／04／06／11／14／18` **不是六族各 1 只**：

| 代表 | family | 族名 | 同族重复 |
| --- | --- | --- | --- |
| CH-01 苔团 | `bud` | 绒芽族 | 与 CH-04 同族 |
| CH-04 露团 | `bud` | 绒芽族 | 与 CH-01 同族 |
| CH-06 棱晶 | `crystal` | 棱晶族 | — |
| CH-11 潮泡 | `tide` | 潮泡族 | 与 CH-14 同族 |
| CH-14 汐汐 | `tide` | 潮泡族 | 与 CH-11 同族 |
| CH-18 炭团 | `ember` | 焰穗族 | — |

- 实际覆盖 **4/6 族**：`chime`（铃羽族）、`gloomcap`（夜蕈族）没有代表。
- 18 个体型组合只对应 **12 个唯一族冠**（bud／crystal／tide／ember × 3）；A2-A-02 要求“6 族各 1 只”，按现名单**无法判满 6 族**。
- 这 6 只正是 `P-11` §5 的 `newSavePool`（3 初始＋3 来院专属），不是族代表抽样。
- 本包**不擅自替换派工名单**；已在 `docs/FAMILY-MAP-6x3.md` 附补位建议：加 `CH-21`（铃羽族）、`CH-26`（夜蕈族）即可 6/6 覆盖。需 PM-A 确认，并由客户端确认 `debugForceBeast` 白名单是否放行这两只。

---

## 7. 美术侧自检

用 `v3-handoff/qa-a2/qa-a2-art.mjs` 对本包复跑（`--dir` 与 `--a1` 均指向本包根）：

| 用例 | 结果 | 说明 |
| --- | --- | --- |
| A2-A-01 | **PASS** | 8/8 新图在位、24/24 引用在位、artId 唯一 32 |
| A2-A-04 | **PASS** | 8 张哈希互异；图集 1024×256、8 槽不越界 |
| A2-A-05 | **PASS** | 尺寸／字节／alpha／WebP 预算全符 |
| A2-A-02 | **BLOCKED** | 需 12-20 三档截图人工判读；且现名单只覆盖 4 族 |
| A2-A-03 | **BLOCKED** | 需 12-20 叠图人工判读 |

结果原件：`docs/a2-art-check-freeze.json`（美术侧复跑，不替代 QA 证据）。

---

## 8. 解冻与变更

- 冻结后不接受口头改图；任何字节变化须：PM-A 书面同意 → A-12 变更单 → 重出受影响的 PNG/WebP/图集 → 重算 `SHA256SUMS.txt` 与 `checksums.sha256.json` → 重发本包并通知 QA／客户端。
- 仅更新说明文档（不改美术件）时，也须重算哈希清单，避免 12-21 核对错位。
- 外包交付质量按本包 `32-INVENTORY.csv` 逐张验收：尺寸、字节、alpha、哈希四项对齐。

**美术统筹（冻结执行）**：________________　**日期**：2026-12-19
