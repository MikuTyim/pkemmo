# A2-G4 美术冻结包 · 批次 10（r2 · A-13-CO-001 挂点修订）

| 项 | 内容 |
| --- | --- |
| 冻结编号 | `A2-G4-FREEZE-20261219`（**r2**；r1 已被 A-13-CO-001 取代） |
| 冻结日期 | 2026-12-19（Asia/Shanghai；r2 同日重发） |
| 变更单 | `A-13-CO-001`（`gloomcap` s1／s3 族冠挂点；PM 附条件签） |
| 上游依据 | `PM-A-DECISION-LOG.md` §3.7.1（批次 10 派工）、`PM-A-FINAL.md` §4.3、`A2-IDENTITY-CLIENT.md` v1.0、`IDENTITY-CLIENT.md` A-13 §1.2 |
| 数据源 | `a2/manifest.a2-identity.json`（`qishou-a2-identity-v1`）＋ `identity/manifest.identity.json`（`qishou-identity-v1`，A-1 原件） |
| 状态 | **FROZEN r2**：32 张像素与图集字节未变；本 r2 只改两个 manifest 的 `anchor.y` 与说明／哈希清单 |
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
- **r2 变更范围**：仅 `crown-gloomcap-s1` 的 `anchor.y` 175→**194**、`crown-gloomcap-s3` 31→**65**（均 @2x，A-13-CO-001 钉值）；`pivot`／`size`／`box`／PNG／WebP 字节全部不变，s2=122 原样。32 张 PNG／WebP 与图集哈希 **32/32 未变**。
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

> 冻结判据只看 32 张美术 PNG 与图集两哈希；文档增补不算变更。r2 全包共**79 文件 / 2,060,159 B**，改后 SHA 即判读依据；32 张像素与图集字节同 r1。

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
| `a2/manifest.a2-identity.json`（r2） | 18,581 | `060537af1373c69a560e5a59198f31c0ae9c5137122781daae7b753b78188fb6` |
| `identity/manifest.identity.json`（A-1 共享盘原件，r2） | 11,576 | `b134c1f0d717687aa68d00ce41845d4b8d2300e11fa3f98bc5990344f0dd9beb` |

> r1 旧值仅作对照：`a2/manifest.a2-identity.json` = `bf301044…d9749b9976`；`identity/manifest.identity.json` = `3db20365…d9b61f8c`。图集两哈希 r1／r2 相同。
>
> 仓库内 `docs/v3/art/identity/manifest.identity.json` 与 A-1 原件语义相同，但数字被重新序列化（`65.0`→`65`）；r2 同步为 194／65 后哈希为 `86305912eb067fbe563092078a1b2b790b85c727ba7459a97da86234ff50c8c0`。**美术件字节不受影响**；核图请以本包/共享盘 A-1 原件为准。

---

## 4. 12-21 包内图集哈希核对（客户端／美术）

**目标**：确认 12-21 构建包内的图集与运行版 WebP 未被替换或重压，与冻结版一致。

1. 取包内 `public/art/v3/a2/atlas-guests-a2@2x.webp`，SHA-256 应为：
   `1ef4fb1c12bc4a387ff9eea4e8a6f236e0830c156e9c202792df23151dd7b319`（38,794 B）。
2. 取包内 24 个 A-1 WebP（`public/art/v3/identity/crown/*.webp`、`.../nameplate/*.webp`），逐个对上 `docs/32-INVENTORY.csv` 的 `WebP_SHA256`；`12-21包内路径` 列已给出对应关系。
3. 8 张新出图在包内**只以图集形式存在**，不单独比对 PNG；PNG 母版哈希用于美术侧溯源与重出图核对。
4. 两份 manifest 不进包；其哈希用于文档核对，不参与包内资源比对。r2 起 `identity/manifest.identity.json` 应为 `b134c1f0…f0dd9beb`、`a2/manifest.a2-identity.json` 应为 `060537af…b78188fb6`。
5. **差异处理**：任一不等，先确认是否走过 A-13-CO-001（仅 `anchor.y`）或后续变更单（降 q／改图／换尺寸）。未走变更单即视为阻断，停止核对并回报 PM-A 与美术统筹。`anchor.y` 变更不影响 32 张像素与图集哈希；像素资产仍须逐张对上 `docs/32-INVENTORY.csv`。

> 已预检：仓库 `public/art/v3/a2/atlas-guests-a2@2x.webp`、`dist-dev/art/v3/a2/...` 与冻结版同哈希；24 个 A-1 WebP 在 `public/art/v3/identity/` 下与 A-1 交付原件同哈希。

---

## 5. 12-20 判读材料（A2-A-02／A2-A-03）

| 材料 | 用途 |
| --- | --- |
| `docs/A2-A-02-A03-JUDGE.md` | 判读口径、步骤、记录表、FAIL 处理 |
| `docs/FAMILY-MAP-6x3.md` | 六族代表×三体型对应；D-A-012 代表与同族候补 |
| `preview/family-badges-24.png` | 六族×三体型族冠叠在角色上的 18 格对照＋6 名牌（`gloomcap` s1／s3 仍为夜蕈本体头型旧示意，不用于 A2-A-03 判定；以 manifest 194／65 与运行期为准） |
| `preview/door-signs-12.png` | 双客×六族徽 12 组合，检查族徽入槽不打架 |
| `preview/a2-identity-8.png` | 8 张新出静态总览 |

**美术侧不代替 QA 判读**：A2-A-02 的 360／390／430 三档（每档 6 张单体＋1 张固定顺序拼图）与 A2-A-03 的 `a2-g4-overlay.png` 必须在 12-20 的 dev 构建上出，且与 12-21 包同一构建。

---

## 6. 代表口径（D-A-012 已确认）

六族代表：CH-01 `bud`／CH-06 `crystal`／CH-11 `tide`／CH-18 `ember`／CH-21 `chime`／CH-26 `gloomcap`；CH-04／CH-14 为同族候补。

| 项 | 结果 |
| --- | --- |
| 覆盖 | **6/6 族**；6 族×3 体型＝**18 个唯一族冠全覆盖** |
| 原派工名单 | CH-01／04／06／11／14／18 只覆盖 4/6 族；D-A-012 已校正 |
| 原 6 只身份 | `P-11` §5 `newSavePool`（3 初始＋3 来院专属），不是族代表抽样 |
| 证据形式 | 院内 `BeastState.current` 是单槽，6 族不同屏；每档 **6 张单体＋1 张固定顺序拼图**（bud→crystal→tide→ember→chime→gloomcap） |
| 客户端 | CH-21／CH-26 需 `debugForceBeast` 白名单或存档注入 |

详见 `docs/FAMILY-MAP-6x3.md` §0／§2–§3／§5。

---

## 7. 美术侧自检

用 `v3-handoff/qa-a2/qa-a2-art.mjs` 对本包复跑（`--dir` 与 `--a1` 均指向本包根）：

| 用例 | 结果 | 说明 |
| --- | --- | --- |
| A2-A-01 | **PASS** | 8/8 新图在位、24/24 引用在位、artId 唯一 32 |
| A2-A-04 | **PASS** | 8 张哈希互异；图集 1024×256、8 槽不越界 |
| A2-A-05 | **PASS** | 尺寸／字节／alpha／WebP 预算全符 |
| A2-A-02 | **BLOCKED** | 需 12-20 三档截图人工判读；代表口径已按 D-A-012 确认 |
| A2-A-03 | **BLOCKED** | 需 12-20 叠图人工判读 |

结果原件：`docs/a2-art-check-freeze.json`（美术侧复跑，不替代 QA 证据）。

---

## 8. 解冻与变更

- 冻结后不接受口头改图；任何字节变化须：PM-A 书面同意 → A-13 变更单（族识标契约；A-12 仅家具）→ 重出受影响的 PNG/WebP/图集 → 重算 `SHA256SUMS.txt` 与 `checksums.sha256.json` → 重发本包并通知 QA／客户端。
- 仅更新说明文档（不改美术件）时，也须重算哈希清单，避免 12-21 核对错位。
- 外包交付质量按本包 `32-INVENTORY.csv` 逐张验收：尺寸、字节、alpha、哈希四项对齐。

**美术统筹（冻结执行）**：________________　**日期**：2026-12-19

---

## 9. 修订记录（r1 → r2）

| 项 | r1 | r2（A-13-CO-001） |
| --- | --- | --- |
| `crown-gloomcap-s1` `anchor.y` | 175 | **194** |
| `crown-gloomcap-s3` `anchor.y` | 31 | **65** |
| `crown-gloomcap-s2` `anchor.y` | 122 | 122（对照，未动） |
| A2-A-03 gap（s1／s2／s3） | +9.5／+3.5／+17 逻辑 px | **0／+3.5／0** 逻辑 px |
| 32 张 PNG／WebP | — | 字节与哈希 **32/32 未变** |
| 图集 PNG／WebP | — | 哈希未变 |
| 改动文件 | — | 两份 manifest、`docs/A2-A-02-A03-JUDGE.md`、本 README、`SHA256SUMS.txt`、`checksums.sha256.json` |

- 复验：QA 重跑 A2-A-03（CH-26 s1／s2／s3 × 360／390／430）与 `sha256sum -c SHA256SUMS.txt`（78/78）。
- 回退：将两处 `anchor.y` 改回 175／31 并按 r1 重算哈希清单即可；不涉及像素资产。
