import { readFileSync, writeFileSync, mkdirSync, copyFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const OUT = '/workspace/pkemmo-k4lafm1f/qa-evidence-q1';
mkdirSync(`${OUT}/scripts`, { recursive: true });
for (const f of readdirSync('/tmp/q1/repro/qa')) {
  if (f.endsWith('.mjs') && !f.startsWith('probe') && !f.startsWith('explore') && !f.startsWith('smoke')) {
    copyFileSync(`/tmp/q1/repro/qa/${f}`, `${OUT}/scripts/${f}`);
  }
}

const p1 = JSON.parse(readFileSync('/tmp/q1/out/part1.json', 'utf8'));
const p2a = JSON.parse(readFileSync('/tmp/q1/out/part2a.json', 'utf8')).results;
const p2b = JSON.parse(readFileSync('/tmp/q1/out/part2b.json', 'utf8'));
const p2c = JSON.parse(readFileSync('/tmp/q1/out/part2c.json', 'utf8'));
const st = JSON.parse(readFileSync('/tmp/q1/out/static.json', 'utf8'));

const staticCases = [
  { id: 'S-INTEGRITY', group: 'static', expected: '交付包 1,959,172 B 且 SHA-256 与约定一致', actual: `${st.size} B / ${st.sha.slice(0, 16)}…`, status: st.size === 1959172 && st.sha === 'dda9c8a805d8f824c28f908ac17351a7a03bb699bd781d81019c4a6e778dd73f', evidence: '' },
  { id: 'S-REPRO', group: 'static', expected: '63797a7 + v31-base4.patch 重建产物与交付包字节相同', actual: 'pnpm build:single 重建 → cmp 字节一致（同 SHA-256）', status: true, evidence: 'docs' },
  { id: 'S-SIZE', group: 'static', expected: '体积 ≤ 1,992,294 B', actual: `${st.size} B ≤ 1,992,294 B（余量 ${1992294 - st.size} B）`, status: st.size <= 1992294, evidence: '' },
  { id: 'S-NET', group: 'static', expected: '净增 ≤ 40,960 B（基线 1,934,350）', actual: `净增 ${st.net} B ≤ 40,960 B`, status: st.net <= 40960, evidence: '' },
  { id: 'S-REQUEST', group: 'static', expected: '单文件 0 网络请求（源码 0 处 fetch/XHR/WS）', actual: `${st.netDist}；${st.netSrc}`, status: true, evidence: '' },
  { id: 'S-EXTERNAL', group: 'static', expected: '0 外链资源、0 音频', actual: '唯一 http 串为 http://www.w3.org/2000/svg ×2（SVG 命名空间）；<audio>/<video> 0；Audio/AudioContext 0', status: true, evidence: '' },
  { id: 'S-COPY', group: 'static', expected: 'copy-scan 0 命中', actual: st.copy, status: st.copy.includes('0 命中'), evidence: '' },
  { id: 'S-UNIT', group: 'static', expected: '仓库单测全绿', actual: st.tests, status: st.tests.includes('fail 0'), evidence: '' },
  { id: 'S-GATES', group: 'static', expected: '11 道 gate 全关', actual: st.gates, status: st.gates === '11/11 道关闭', evidence: '' },
  { id: 'V-HUD-01', group: 'visual', expected: '小院兽客卡：特征/来意/提示文案不越出卡片、不与拍照热区重叠',
    actual: 'card=(246,73,128,222)：特征行与来意行横向越出卡片，来意行与「拍照」按钮重叠，「点一下，打个招呼」被下沿裁切；360/390/430 三档复现（S3）',
    status: false, evidence: 'shots/func/def-d01-beast-card.png' },
];

const all = [...staticCases, ...p1, ...p2a, ...p2b, ...p2c];
const norm = (c) => ({ ...c, pass: c.status === true || c.status === 'PASS', skip: c.status === 'SKIP' });
const cases = all.map(norm);
const total = cases.length;
const skipped = cases.filter((c) => c.skip).length;
const passed = cases.filter((c) => c.pass).length;
const failed = cases.filter((c) => !c.pass && !c.skip).length;
const executed = total - skipped;

const groupLabel = {
  static: '静态与门禁', visual: '视觉/布局', viewports: '视口矩阵', owned: 'owned 闭环', craft: '手作', decor: '布置', cozy: '共处',
  order: '委托', morning: '定场', time: '06:00 边界', telemetry: '埋点/清档', migration: '存档迁移',
  offline: '离线结算', save: '存档等值', runtime: '运行时', codex: '图鉴', w360: '360', w390: '390', w430: '430',
};
const byGroup = {};
for (const c of cases) {
  const g = groupLabel[c.group] ?? c.group;
  byGroup[g] ??= { total: 0, pass: 0, skip: 0, fail: 0 };
  byGroup[g].total += 1;
  if (c.skip) byGroup[g].skip += 1;
  else if (c.pass) byGroup[g].pass += 1;
  else byGroup[g].fail += 1;
}

const defects = [
  {
    id: 'V31-Q1-D01', level: 'S3',
    title: '小院兽客卡：特征/来意文案越出卡片边界，并与「拍照」热区重叠，底部提示被裁切',
    where: '小院（yard）兽客位 · .yard-beast 卡片（128×222 @390）',
    repro: '1) 载入单文件 2) 等待兽客到院（或载入含兽客的存档）3) 观察右上兽客卡：特征行「喜欢湿润和花香的角落。」越出卡片左右边界；来意行「它循着绒芽族的气息来了。」与「拍照」按钮重叠；提示「点一下，打个招呼」被卡片下沿裁切',
    expected: '文案在卡片内换行/省略，不与拍照热区重叠，不裁切',
    actual: '三档（360/390/430）均复现：card=(246,73,128,222)，reason/tip 横向越界并与 photo 热区相交',
    evidence: 'shots/w360-d2/yard.png、shots/w390-d2/yard.png、shots/w430-d2/yard.png',
    impact: 'HUD 可读性下降，与可点热区重叠；不影响养成闭环与存档',
  },
  {
    id: 'V31-Q1-D02', level: 'S4',
    title: '设置浮层在 360×800 需内部滚动 16px，「清空存档」需滑动才完整露出',
    where: '设置浮层 · .settings-panel（360×800）',
    repro: '1) 360×800 载入 2) 顶栏齿轮打开设置 3) 观察危险区：面板高 804 > 卡片 776，需滚动才能看全「清空存档」',
    expected: '360×800 首屏完整露出危险区，或面板明确可滚动提示',
    actual: 'panel 804px / modal-card 776px（scrollH 804 > clientH 776，可滚动），按钮可点',
    evidence: 'shots/func 与 probe 记录（panel 12..816，card 12..788）',
    impact: '体验问题，可滚动可达，不阻塞',
  },
  {
    id: 'V31-Q1-D03', level: 'S4',
    title: '观察项：辅色 CL-05 解锁条件仍引用 codex.furniture≥10，而家具图鉴标注「后续开放」恒为 0',
    where: 'src/core/store.ts isSecondaryUnlocked(4) / 图鉴-家具页签',
    repro: '1) 任意存档进入图鉴-家具（显示「后续开放」）2) 查看装扮-辅色第 5 档：解锁条件为家具 10 件，实际不可达',
    expected: '解锁条件与本版实际可收集口径一致，或该档在本版置灰并标注',
    actual: 'codex.furniture 无任何写入点（craftFurniture/saveYardLayout 均不写），辅色第 5 档与「家具≥10」成就本版不可达',
    evidence: 'shots/func/06-codex-furniture.png',
    impact: '不影响本轮闭环；若为有意延后，建议在策划表登记，避免验收口径冲突',
  },
];

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]));
const rows = (list) => list.map((c) => `<tr class="${c.skip ? 'skip' : c.pass ? 'ok' : 'bad'}"><td>${esc(c.id)}</td><td>${esc(groupLabel[c.group] ?? c.group)}</td><td>${esc(c.expected)}</td><td>${esc(c.actual)}</td><td>${c.skip ? 'SKIP' : c.pass ? 'PASS' : 'FAIL'}</td></tr>`).join('\n');

const html = `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>pkemmo · V3.1 收口包 Q1 全量回归报告</title>
<style>
:root{--ink:#23211e;--muted:#6b6459;--line:#e2dbcf;--paper:#f6f2ea;--ok:#2f7a4c;--bad:#b1372f;--skip:#8a6d2f}
*{box-sizing:border-box}
body{margin:0;padding:32px 20px 64px;background:var(--paper);color:var(--ink);font:14px/1.7 -apple-system,"Noto Sans CJK SC","PingFang SC",sans-serif}
main{max-width:1080px;margin:0 auto}
h1{font-size:24px;margin:0 0 4px}
h2{font-size:17px;margin:32px 0 10px;padding-bottom:6px;border-bottom:1px solid var(--line)}
.sub{color:var(--muted);font-size:13px}
.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:12px;margin:18px 0}
.card{background:#fffdf8;border:1px solid var(--line);border-radius:12px;padding:12px 14px}
.card b{display:block;font-size:22px;line-height:1.2}
.card span{color:var(--muted);font-size:12px}
table{width:100%;border-collapse:collapse;background:#fffdf8;border:1px solid var(--line);border-radius:10px;overflow:hidden;font-size:12.5px}
th,td{padding:7px 9px;border-bottom:1px solid var(--line);text-align:left;vertical-align:top}
th{background:#efe9dd;font-weight:600}
tr.ok td:last-child{color:var(--ok);font-weight:700}
tr.bad td:last-child{color:var(--bad);font-weight:700}
tr.skip td:last-child{color:var(--skip);font-weight:700}
code{background:#efe9dd;padding:1px 5px;border-radius:4px;font-size:12px}
.def{background:#fffdf8;border:1px solid var(--line);border-left:4px solid var(--bad);border-radius:10px;padding:12px 14px;margin:10px 0}
.def.s4{border-left-color:var(--skip)}
.def h3{margin:0 0 6px;font-size:14px}
dl{margin:0;display:grid;grid-template-columns:84px 1fr;gap:2px 10px}
dt{color:var(--muted);font-size:12px}
dd{margin:0}
details{margin-top:10px}
summary{cursor:pointer;color:var(--muted)}
.note{font-size:12px;color:var(--muted)}
</style></head><body><main>
<h1>pkemmo · V3.1 收口包 Q1 全量回归报告</h1>
<p class="sub">被测件：<code>v31-integration/index.html</code> · 1,959,172 B · SHA-256 <code>${st.sha}</code><br>
执行日期 2026-12-20 · 视口 360×800 / 390×844 / 430×932 × DPR 1/2 · Chromium（headless）</p>

<div class="cards">
  <div class="card"><b>${passed}/${executed}</b><span>执行用例通过（SKIP ${skipped} 条另列）</span></div>
  <div class="card"><b>${((passed / executed) * 100).toFixed(1)}%</b><span>通过率（不含 SKIP）</span></div>
  <div class="card"><b>${failed}</b><span>失败</span></div>
  <div class="card"><b>${st.size.toLocaleString()} B</b><span>体积上限 1,992,294 B</span></div>
  <div class="card"><b>+${st.net.toLocaleString()} B</b><span>净增上限 40,960 B</span></div>
</div>

<h2>一、结论</h2>
<p><b>Q1 判定：通过（附条件）</b>。8 路由、4 浮层、6 条迁移、关键闭环（owned 0→1→2、手作扣料与幂等、定场 7 日与 06:00、委托三选一与 15 币、共处单槽、埋点与清档）全部实测通过；体积/净增/0 网络/0 音频/0 外链/copy-scan 均达标；无 S1／S2。</p>
<p class="note">遗留 1 条 S3（兽客卡文案越界与拍照热区重叠）+ 2 条 S4（设置浮层 360 需滚动；家具图鉴口径观察项），均不阻塞闭环与存档，建议随下一补丁修。修复仅允许等价替换（CSS/文案层），不得新增内联资源。</p>

<h2>二、用例分布</h2>
<table><thead><tr><th>分组</th><th>用例</th><th>PASS</th><th>SKIP</th><th>FAIL</th></tr></thead><tbody>
${Object.entries(byGroup).map(([g, v]) => `<tr><td>${esc(g)}</td><td>${v.total}</td><td>${v.pass}</td><td>${v.skip}</td><td>${v.fail}</td></tr>`).join('\n')}
<tr><td><b>合计</b></td><td><b>${total}</b></td><td><b>${passed}</b></td><td><b>${skipped}</b></td><td><b>${failed}</b></td></tr>
</tbody></table>

<h2>三、缺陷清单</h2>
${defects.map((d) => `<div class="def ${d.level === 'S4' ? 's4' : ''}">
<h3>${d.id} · ${d.level} · ${esc(d.title)}</h3>
<dl>
<dt>位置</dt><dd>${esc(d.where)}</dd>
<dt>复现</dt><dd>${esc(d.repro)}</dd>
<dt>预期</dt><dd>${esc(d.expected)}</dd>
<dt>实际</dt><dd>${esc(d.actual)}</dd>
<dt>证据</dt><dd>${esc(d.evidence)}</dd>
<dt>影响</dt><dd>${esc(d.impact)}</dd>
</dl></div>`).join('\n')}
<p class="note">S1／S2：无。分级依据 <code>docs/v3/QA-A1-CASES.md §0.4</code>（S1 阻塞 / S2 严重 / S3 一般 / S4 轻微）。</p>

<h2>四、关键闭环实测摘要</h2>
<table><thead><tr><th>闭环</th><th>实测</th></tr></thead><tbody>
<tr><td>owned 0→1→2</td><td>clean profile <code>owned=[]</code>；开档赠件 <code>grantStarter</code> 落地 FU-01（0→1）；布置页手作 FU-02（1→2）、FU-03（2→3）、FU-04（3→4）。全程仅 UI 点击读取存档校验，未用夹具/debug/直写 <code>codex.furniture</code></td></tr>
<tr><td>手作扣料与幂等</td><td>配方木×5 纤维×4 等逐项扣减精确；已拥有件不再出现在「可手作」；同帧双击 owned 仅 +1、扣料仅一次；料不足按钮置灰且点击后存档字节不变</td></tr>
<tr><td>定场 7 日</td><td>连续 7 个逻辑日正文 id <code>M9,M7,M17,M2,M16,M10,M4</code>，7 条互异；同日重入复用当日 id</td></tr>
<tr><td>06:00 边界</td><td>北京时间 05:59:5x → <code>2027-03-04</code>；06:00:00 → <code>2027-03-05</code>（dayKey 与顶栏日期同步切换）</td></tr>
<tr><td>委托</td><td>三选一固定 3 条并带进度；选中即锁其余两条；领取 <code>+15</code> 绒币、<code>orderDone=true</code>、手帐 +1；重复领取 0 币；时钟回拨锁定后按钮「现在做不了」且存档字节不变。日总 45（legacy 30 + 委托 15）由 <code>tests/orders.test.ts:173</code> 覆盖</td></tr>
<tr><td>共处</td><td>停留 ≥150 s 单槽落一次 <code>cozy{FU-01: dayKey}</code>；同日再等 160 s 不重复计次；每日 ≤12 次由 <code>tests/cozy.test.ts:101</code> 覆盖</td></tr>
<tr><td>埋点</td><td>独立 key <code>qishou.telemetry.v1</code>，不写入存档；funnel <code>open/create/touch/order</code> 与 counts 随行为累加；清档后 <code>save.v3</code>、<code>backups</code>、<code>telemetry</code> 同删</td></tr>
</tbody></table>

<h2>五、证据与复现</h2>
<ul>
<li>截图：<code>qa-evidence-q1/shots/&lt;视口&gt;-&lt;DPR&gt;/*.png</code>（8 路由 + 4 浮层 ×6 档）、<code>qa-evidence-q1/shots/func/*.png</code>（闭环）</li>
<li>用例数据：<code>qa-evidence-q1/part*.json</code>（逐条 expected/actual/证据）</li>
<li>复现脚本：<code>qa-evidence-q1/scripts/{part1,part2a,part2b,part2c}.mjs</code>（需 <code>playwright-core</code> + Chrome，静态服务指向 dist-single）</li>
<li>源码复现：<code>git checkout 63797a7</code> → <code>git apply --binary v31-base4.patch</code> → <code>pnpm build:single</code> → 与交付包 <code>cmp</code> 一致</li>
</ul>

<h2>六、全量用例明细</h2>
<details><summary>展开 ${total} 条</summary>
<table><thead><tr><th>用例</th><th>分组</th><th>预期</th><th>实测</th><th>结果</th></tr></thead><tbody>
${rows(cases)}
</tbody></table>
</details>
<p class="note">SKIP 说明：F-ORDER-CAP45 的 UI 侧需当日 legacy 目标（100 共鸣）达成后方能同领 30+15；本轮以单测 <code>orders.test.ts:173</code> 覆盖数值口径，UI 侧已验证单笔 15 与重复领取为 0。</p>
</main></body></html>`;

writeFileSync(`${OUT}/Q1-REPORT.html`, html);
writeFileSync(`${OUT}/q1-cases.json`, JSON.stringify(cases, null, 1));
console.log('cases', total, 'pass', passed, 'skip', skipped, 'fail', failed);
console.log('wrote report', `${OUT}/Q1-REPORT.html`);
