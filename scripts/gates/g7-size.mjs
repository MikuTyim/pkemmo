#!/usr/bin/env node
/**
 * G7 · 包体体积门禁（V31-D-001／V31-D-013／V31-D-014）
 *
 * 计量：statSync(artifact).size，UTF-8 字节；禁止用 String.length 当包体。
 * 判据：
 *   ①绝对 ≤ release（1,992,294 B），超则 exit 1；
 *   ②相对 r3 基线净增 ≤ p0Cap（40,960 B），超则 exit 1；
 *   ③净增 > p0Budget（40,700 B）只 WARN，exit 0（启动砍单评估，不设人工放行）；
 *   ④绝对 > warn（1,966,080 B）只 WARN，exit 0（越预警不越准出，每周体积日报）；
 *   ⑤口径自检 bytes ≥ chars，否则 exit 1。
 * 产物缺失：默认 [SKIP] exit 0；--strict 时 exit 2（与超限 exit 1 区分）。
 *
 * 用法：
 *   node scripts/gates/g7-size.mjs                 常规（无产物软跳过）
 *   node scripts/gates/g7-size.mjs --strict        CI：产物缺失 exit 2，并写 size-report.json
 *   node scripts/gates/g7-size.mjs --self-test     边界自测（含注入 1 KB → fail、缺产物 → exit 2）
 *   node scripts/gates/g7-size.mjs --artifact <p>  指定产物（复算／验证用）
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../..');
const BASELINE_PATH = join(HERE, 'baseline-size.json');

const NUM = new Intl.NumberFormat('en-US');

function loadBaseline() {
  return JSON.parse(readFileSync(BASELINE_PATH, 'utf8'));
}

function parseArgs(argv) {
  const arg = (name) => {
    const index = argv.indexOf(name);
    return index >= 0 ? argv[index + 1] : null;
  };
  return {
    strict: argv.includes('--strict'),
    selfTest: argv.includes('--self-test'),
    quiet: argv.includes('--quiet'),
    artifact: arg('--artifact'),
  };
}

/** 基线自身一致性：数字改动后仍能自洽，避免“改基线绕过门禁” */
function baselineIssues(baseline) {
  const issues = [];
  if (!(baseline.baseline > 0)) issues.push('baseline 应为正数');
  if (!(baseline.release > baseline.baseline)) issues.push('release 应大于 baseline');
  if (!(baseline.warn > baseline.baseline && baseline.warn < baseline.release)) {
    issues.push('warn 应位于 baseline 与 release 之间');
  }
  if (!(baseline.p0Budget > 0 && baseline.p0Budget < baseline.p0Cap)) {
    issues.push('p0Budget 应小于 p0Cap');
  }
  if (!(baseline.baseline + baseline.p0Cap <= baseline.release)) {
    issues.push('baseline + p0Cap 不应越过 release');
  }
  return issues;
}

/**
 * 对单个产物求值。
 * @returns {{ code: number, status: string, report: object|null, lines: string[] }}
 */
export function evaluate(artifact, options = {}) {
  const baseline = options.baseline ?? loadBaseline();
  const strict = options.strict ?? false;
  const quiet = options.quiet ?? false;
  const artifactPath = resolve(ROOT, artifact);
  const lines = [];

  const issues = baselineIssues(baseline);
  if (issues.length > 0) {
    return {
      code: 1,
      status: 'FAIL',
      report: null,
      lines: issues.map((issue) => `[FAIL] 基线自检：${issue}`),
    };
  }

  if (!existsSync(artifactPath) || !statSync(artifactPath).isFile()) {
    if (strict) {
      return {
        code: 2,
        status: 'MISSING',
        report: null,
        lines: [`[FAIL] 产物缺失：${artifact}（--strict 要求先 build:single；exit 2）`],
      };
    }
    return {
      code: 0,
      status: 'SKIP',
      report: null,
      lines: [`[SKIP] 产物缺失：${artifact}（非严格模式跳过；CI 用 --strict 复算）`],
    };
  }

  const bytes = statSync(artifactPath).size;
  const raw = readFileSync(artifactPath);
  const chars = Array.from(raw.toString('utf8')).length;
  const sha256 = createHash('sha256').update(raw).digest('hex');
  const net = bytes - baseline.baseline;
  const toRelease = baseline.release - bytes;
  const mib = (bytes / 1048576).toFixed(2);

  const checks = [];
  checks.push({
    pass: bytes >= chars,
    text: `口径自检：bytes ${NUM.format(bytes)} ≥ chars ${NUM.format(chars)}`,
  });
  checks.push({
    pass: bytes <= baseline.release,
    text: `绝对 ${NUM.format(bytes)} B（${mib} MiB）≤ release ${NUM.format(baseline.release)}；距准出 ${NUM.format(toRelease)} B`,
  });
  checks.push({
    pass: net <= baseline.p0Cap,
    text: `净增 ${net >= 0 ? '+' : ''}${NUM.format(net)} B ≤ 硬线 ${NUM.format(baseline.p0Cap)}；计划控制值 ${NUM.format(baseline.p0Budget)} B`,
  });

  const failed = checks.filter((check) => !check.pass);
  const warnings = [];
  if (net > baseline.p0Budget && net <= baseline.p0Cap) {
    warnings.push(`净增 ${NUM.format(net)} B 超控制值 ${NUM.format(baseline.p0Budget)} B，未超硬线；PM 备注并启动砍单评估`);
  }
  if (bytes > baseline.warn && bytes <= baseline.release) {
    warnings.push(`绝对 ${NUM.format(bytes)} B 越预警线 ${NUM.format(baseline.warn)} B，未越准出；记入每周体积日报`);
  }

  const status = failed.length > 0 ? 'FAIL' : warnings.length > 0 ? 'WARN' : 'PASS';
  for (const check of checks) lines.push(`[${check.pass ? 'PASS' : 'FAIL'}] ${check.text}`);
  for (const warning of warnings) lines.push(`[WARN] ${warning}`);

  const report = {
    label: baseline.label,
    status,
    artifact: artifactPath,
    absoluteBytes: bytes,
    absoluteMiB: Number(mib),
    chars,
    bytesMinusChars: bytes - chars,
    baselineBytes: baseline.baseline,
    netBytes: net,
    p0BudgetBytes: baseline.p0Budget,
    p0CapBytes: baseline.p0Cap,
    releaseBytes: baseline.release,
    warnBytes: baseline.warn,
    toReleaseBytes: toRelease,
    batchDeltaBytes: net,
    sha256,
    baselineSha256: baseline.sha256,
    generatedAt: new Date().toISOString(),
  };

  return { code: failed.length > 0 ? 1 : 0, status, report, lines };
}

function writeReport(artifactPath, report) {
  if (!report) return null;
  const outPath = join(dirname(resolve(ROOT, artifactPath)), 'size-report.json');
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, `${JSON.stringify(report, null, 2)}\n`);
  return outPath;
}

function selfTest() {
  const cases = [];
  const dir = mkdtempSync(join(tmpdir(), 'g7-size-'));
  const baseline = loadBaseline();
  const make = (name, size) => {
    const path = join(dir, name);
    writeFileSync(path, 'a'.repeat(size));
    return path;
  };

  const run = (name, artifact, opts, expectedCode, expectedStatus) => {
    const result = evaluate(artifact, { baseline, quiet: true, ...opts });
    const okay = result.code === expectedCode && result.status === expectedStatus;
    cases.push({ name, okay, detail: `code=${result.code} status=${result.status}（期望 ${expectedCode}/${expectedStatus}）` });
  };

  try {
    run('基线值 → PASS', make('base.html', baseline.baseline), { strict: true }, 0, 'PASS');
    run('恰好硬线 → WARN', make('cap.html', baseline.baseline + baseline.p0Cap), { strict: true }, 0, 'WARN');
    run('硬线 +1 B → FAIL', make('cap+1.html', baseline.baseline + baseline.p0Cap + 1), { strict: true }, 1, 'FAIL');
    run(
      '硬线注入 1 KB → FAIL',
      make('cap+1024.html', baseline.baseline + baseline.p0Cap + 1024),
      { strict: true },
      1,
      'FAIL'
    );
    run(
      '绝对越 release → FAIL',
      make('release+1.html', baseline.release + 1),
      {
        strict: true,
        baseline: {
          ...baseline,
          baseline: baseline.release - 100,
          warn: baseline.release - 50,
          p0Budget: 500,
          p0Cap: 1000,
        },
      },
      1,
      'FAIL'
    );
    run('缺产物 + strict → exit 2', join(dir, 'missing.html'), { strict: true }, 2, 'MISSING');
    run('缺产物非 strict → SKIP exit 0', join(dir, 'missing.html'), { strict: false }, 0, 'SKIP');
    run('ASCII 口径 bytes == chars', make('ascii.html', 64), { strict: true }, 0, 'PASS');
    const chinese = join(dir, 'cn.html');
    writeFileSync(chinese, '契兽共鸣'.repeat(8));
    run('中文口径 bytes > chars', chinese, { strict: true }, 0, 'PASS');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }

  for (const item of cases) console.log(`  [${item.okay ? 'PASS' : 'FAIL'}] ${item.name} — ${item.detail}`);
  const failed = cases.filter((item) => !item.okay);
  console.log(`\n自测 ${cases.length - failed.length}/${cases.length} 通过`);
  return failed.length === 0 ? 0 : 1;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.selfTest) process.exit(selfTest());

  const baseline = loadBaseline();
  const artifact = args.artifact ?? baseline.artifact;
  const result = evaluate(artifact, { baseline, strict: args.strict, quiet: args.quiet });
  for (const line of result.lines) console.log(line);

  if (result.status === 'MISSING') {
    process.exit(result.code);
  }
  if (result.status === 'SKIP') {
    process.exit(0);
  }

  if (args.strict || process.argv.includes('--report')) {
    const outPath = writeReport(artifact, result.report);
    if (outPath && !args.quiet) console.log(`size-report: ${outPath}`);
  }
  if (result.status === 'FAIL') {
    console.log('\n体积门禁 FAIL：超硬线唯一出路是砍单重跑，不设人工放行（P-12）。');
  }
  process.exit(result.code);
}

main();
