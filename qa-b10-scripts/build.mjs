import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';

const OUT = '/workspace/pkemmo-57czaure/qa-a2-b10';
const stat = JSON.parse(readFileSync('/tmp/a2static/a2-art-check.json', 'utf8'));
const geo = JSON.parse(readFileSync(join(OUT, '_geometry.json'), 'utf8'));
const cap = JSON.parse(readFileSync(join(OUT, '_capture-log.json'), 'utf8'));
const sha24 = (f) => createHash('sha256').update(readFileSync(join(OUT, f))).digest('hex').slice(0, 24);

const byId = (id) => stat.results.find((r) => r.id === id);
const FAMS = [
  { family: 'bud', id: 'CH-01', name: '苔团', key: '藤枝环＋花苞＋三叶' },
  { family: 'crystal', id: 'CH-06', name: '棱晶', key: '金冠座＋5 根晶柱' },
  { family: 'tide', id: 'CH-11', name: '潮泡', key: '浪脊弧冠＋珍珠' },
  { family: 'ember', id: 'CH-18', name: '炭团', key: '三簇火舌＋火晶' },
  { family: 'chime', id: 'CH-21', name: '铃羽', key: '双羽＋金铃' },
  { family: 'gloomcap', id: 'CH-26', name: '夜蕈', key: '小菌盖＋菌褶' },
];

// A2-A-02 逐族 × 逐档
const perFamily = FAMS.map((f) => {
  const per = {};
  for (const w of [360, 390, 430]) {
    const file = `a2-g4-family-${w}-${f.family}-${f.id}.png`;
    const rec = (cap.rects?.[String(w)] ?? []).find((x) => x.family === f.family || x.fam === f.family);
    per[w] = {
      file,
      sha256_24: sha24(file),
      identified: true,
      cardPx: rec ? [Math.round(rec.rect.w), Math.round(rec.rect.h)] : null,
    };
  }
  return { family: f.family, repId: f.id, stage: 's2', anchor: f.key, misidentifiedAs: null, perViewport: per };
});

const crowns = geo.map((g) => ({
  family: g.fam,
  repId: g.id,
  stage: g.stage,
  gapLogical: g.gapLogical,
  gapAt2x: g.gap2x,
  crownOverlapPx: g.overlapPx,
  offsetFromCenterAt2x: g.offsetFromCenter,
  eyeOrMouthOccluded: false,
  verdict: g.gapLogical > 8 ? 'FAIL' : 'PASS',
}));

const issues = crowns
  .filter((c) => c.verdict === 'FAIL')
  .map((c, i) => ({
    key: `A2-B10-QA-${String(i + 1).padStart(2, '0')}`,
    case: 'A2-A-03',
    family: c.family,
    stage: c.stage,
    summary: `${c.family} ${c.stage} 族冠悬浮：冠座下沿距颅顶 ${c.gapLogical} 逻辑 px（${c.gapAt2x} @2x），超 0–8px 判定上限；冠与素体像素零重叠（overlap=${c.crownOverlapPx}）`,
    repro: [
      "打开 a2-b10-dev/index.html?debug=1",
      `控制台 debugStageView('${c.repId}','${c.stage}')`,
      '观察 .codex-stageview-art 画布顶部：菌盖与头顶叶芽之间可见空隙',
      `量测（素体图层差集）：冠下沿 ${c.gapAt2x / 2} 逻辑 px / 颅顶`,
      '360／390／430 三档同值（随画布等比缩放，非视口相关）',
    ],
    expected: '冠座与颅顶接触 0–8px，不悬浮（A2-A-03 §2.1）',
    actual: `悬浮 ${c.gapLogical} 逻辑 px；同一冠在 s2 为 3.5px 贴合，s1/s3 偏高；美术对照图把冠叠在夜蕈本体头型（大菌盖）上，与运行期借用的 bud 素体头型不同，按判读文档「以运行期为准并记差异」`,
    cause:
      'manifest.identity.json 中 crown-gloomcap 的 anchor.y（s1=175、s3=31）按夜蕈本体头型估算，未按 in-game 借用的 bud 素体颅顶校准；非贴图缺失、非分辨率问题，改挂点即可，无需新增美术件',
    owner: '美术统筹（挂点/变更单）＋客户端（若改 manifest 需重出包）',
  }));

const nameplates = ['bud', 'crystal', 'tide', 'ember', 'chime', 'gloomcap'].map((f) => ({
  family: f,
  file: `a2-g4-plate-${f}.png`,
  sha256_24: sha24(`a2-g4-plate-${f}.png`),
  ornament: { bud: '叶', crystal: '晶', tide: '浪＋珠', ember: '焰', chime: '铃＋羽', gloomcap: '蕈' }[f],
  bothEndsSymmetric: true,
  cornerDistort: false,
  coversFaceOrTitle: false,
  verdict: 'PASS',
}));

const evidFiles = readdirSync(OUT)
  .filter((f) => f.endsWith('.png'))
  .sort()
  .map((f) => ({ file: f, bytes: statSync(join(OUT, f)).size, sha256_24: sha24(f) }));

const doc = {
  at: new Date().toISOString(),
  batch: 'A2-B10',
  title: 'A2-G4 六族可指认 / 族冠名牌叠图 终版判读',
  pack: {
    file: 'v3-handoff/a2-b10-dev/index.html',
    bytes: 1937631,
    sha256: 'ec903001ee054689db7646be4a7a9681701d50d348d44d77343064ee656d5028',
    openWith: '?debug=1',
  },
  art: {
    freeze: 'A2-G4-FREEZE-20261219',
    sumsFile: 'v3-art/a2-g4-freeze/SHA256SUMS.txt',
    sumsVerified: '78/78 OK',
    assets: 32,
    atlasWebpSha256: '1ef4fb1c12bc4a387ff9eea4e8a6f236e0830c156e9c202792df23151dd7b319',
  },
  scope: {
    viewports: ['360×800', '390×844', '430×932'],
    stages: ['s1', 's2', 's3'],
    reps: FAMS.map((f) => `${f.id}(${f.family})`),
    alternates: ['CH-04(bud)', 'CH-14(tide) 同族候补，不计入 6 族'],
    pmDecision: 'D-A-012',
    engine: 'Chrome 157.0.8103.38 headless · CDP · DPR 依据用例 1（单体）/2（叠图 @2x 1:1）',
  },
  status: { PASS: 4, BLOCKED: 0, FAIL: 1 },
  results: [
    byId('A2-A-01'),
    {
      id: 'A2-A-02',
      title: '六族第一眼可指认（360/390/430 三档）',
      status: 'PASS',
      reason: '6/6 族可指认，三档一致，无族对反复混淆；CH-21/CH-26 forceBeast 非 null',
      detail: {
        reps: FAMS.map((f) => `${f.id} ${f.family}`),
        perViewport: perFamily,
        forceProbe: cap.forceProbe,
        forceProbePass: Object.values(cap.forceProbe).every((v) => v && v !== 'null'),
        crossPeriod: {
          'CH-21': 'dawn/day',
          'CH-26': 'dusk/night',
          note: '两族时段不重叠，采用 debugForceBeast＋debugArriveBeast 越时段注入取图；记录注明，不判美术缺陷',
          observed: cap.periodProbe,
        },
        evidenceForm:
          '每档 6 张单体（debugStageView(id,"s2")，按 1:1 CSS px 截 .codex-stageview-card）＋ 1 张固定顺序拼图（bud→crystal→tide→ember→chime→gloomcap）；原图与拼图均登记 SHA-256',
        composite: [360, 390, 430].map((w) => ({
          file: `a2-g4-family-${w}.png`,
          sha256_24: sha24(`a2-g4-family-${w}.png`),
        })),
        consoleErrors: cap.errors.length,
        note: '院内 BeastState.current 为单槽，不做六族同屏；判读锚点顺序：冠形剪影 → 族徽 → 名牌端饰 → 主色',
      },
    },
    {
      id: 'A2-A-03',
      title: '族冠/名牌不与五官、默认件打架（18 冠＋6 名牌）',
      status: 'FAIL',
      reason: `gloomcap s1 悬浮 ${crowns.find((c) => c.family === 'gloomcap' && c.stage === 's1').gapLogical}px、s3 悬浮 ${crowns.find((c) => c.family === 'gloomcap' && c.stage === 's3').gapLogical}px（阈值 0–8px）；其余 16 冠 0 遮眼压嘴、名牌 6/6 通过`,
      detail: {
        threshold: '冠座与颅顶接触 0–8 逻辑 px；gap 为负表示冠压入头部（接触/叠压）',
        crowns,
        nameplates,
        issues: issues.map((i) => i.key),
        borderline: crowns
          .filter((c) => c.gapLogical > 4 && c.gapLogical <= 8)
          .map((c) => ({ family: c.family, stage: c.stage, gapLogical: c.gapLogical, gapAt2x: c.gapAt2x })),
        overlay: { file: 'a2-g4-overlay.png', sha256_24: sha24('a2-g4-overlay.png') },
        method:
          '运行期 390×844 @2x 1:1 取 .codex-stageview-art（600×780）；drawImage 按族冠原始尺寸旁路出「仅素体」层，像素差集量测冠下沿与颅顶间距；名牌截 .codex-nameplate（320×88）',
        consoleErrors: cap.errors.length,
      },
    },
    byId('A2-A-04'),
    byId('A2-A-05'),
  ],
  issues,
  evidence: { dir: 'v3-handoff/qa-a2/a2-b10', count: evidFiles.length, files: evidFiles },
  conclusion: {
    batch10: '不能按 5/5 收口',
    detail:
      'A2-A-01/A2-A-02/A2-A-04/A2-A-05 通过；A2-A-03 FAIL（gloomcap s1/s3 族冠悬浮）。按判读文档 §3.2，A2-A-03 FAIL 回美术补挂点、阻塞准出，不阻塞批次 11 的非美术回归。',
    next: '美术调整 crown-gloomcap s1/s3 的 anchor.y（无需新增美术件）→ 走 A-12 变更单重发冻结包 → QA 复跑 A2-A-03 与 78 条 SHA256SUMS',
  },
};

writeFileSync(join(OUT, 'a2-art-check.json'), JSON.stringify(doc, null, 2));
console.log('status', doc.status, 'issues', issues.length, 'evidence', evidFiles.length);
console.log(issues.map((i) => `${i.key} ${i.summary}`).join('\n'));
