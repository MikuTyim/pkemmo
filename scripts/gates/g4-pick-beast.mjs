#!/usr/bin/env node
/**
 * G4 · 判定纯函数签名冻结 + debug 注入清单
 * 判定：①pickBeast(dayKey, seed, period, tags, pool, missStreak) → {id, reason} 独立模块导出；
 *      ②reason 为字符串联合 tag2|tag1|pool|pity|none；③三个 debug 注入存在且只在 dev 生效、不写存档。
 */
import { read, report } from './_util.mjs';

const r = report();
const candidates = ['src/core/beasts.ts', 'src/core/pick.ts', 'src/core/visitors.ts'];
let source = '';
let sourceFile = '';
for (const file of candidates) {
  try {
    const text = read(file);
    if (/pickBeast/.test(text)) {
      source = text;
      sourceFile = file;
      break;
    }
  } catch {
    // 文件还不存在
  }
}

r.check('G4-①', 'pickBeast 落在独立模块并导出', /export function pickBeast\(/.test(source), sourceFile || '未找到');
r.check(
  'G4-①',
  '签名含六个入参（dayKey/seed/period/tags/pool/missStreak）',
  /export function pickBeast\(\s*dayKey[\s\S]{0,160}?seed[\s\S]{0,160}?period[\s\S]{0,160}?tags[\s\S]{0,160}?pool[\s\S]{0,160}?missStreak/.test(source)
);
r.check('G4-②', 'reason 为字符串联合 tag2|tag1|pool|pity|none', ['tag2', 'tag1', 'pool', 'pity', 'none'].every((key) => source.includes(`'${key}'`)));

const app = read('src/app.ts');
const store = read('src/core/store.ts');
const debugAll = /debugPlace/.test(app + store) && /debugForceBeast/.test(app + store) && /debugSetDay/.test(app + store);
r.check('G4-③', 'debugPlace / debugForceBeast / debugSetDay 三个注入存在', debugAll);
r.check('G4-③', '调试注入仅在 ?debug=1 暴露', /get\('debug'\) !== '1'/.test(app));

const failed = r.done('G4 属 A-2 前置，本批只冻结验收方式');
process.exit(failed > 0 ? 1 : 0);
