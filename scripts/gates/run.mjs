#!/usr/bin/env node
/**
 * 开工／准出闸门：一次跑完，逐道输出 PASS/FAIL 与明细。
 * 退出码：0=全关，1=有未关闭项。
 * G7 体积门在无产物时软 SKIP（exit 0）；CI 用 `gates:g7 --strict` 复算并写 size-report.json。
 */
import { spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const GATES = [
  ['G1', 'g1-codex-targets.mjs', '图鉴分母 50 + codexTargets 单一来源 + 分子可达'],
  ['G2', 'g2-yard-tags.mjs', 'homestead.tags 写入链路 + 派生单一来源'],
  ['G3', 'g3-validate.mjs', 'validate 白名单 + artId/palette 唯一 + metric 白名单'],
  ['G4', 'g4-pick-beast.mjs', 'pickBeast 签名冻结 + debug 注入'],
  ['G5', 'g5-furniture-table.mjs', '24 件家具表 / artId / 标签 / 材料 / manifest 对账'],
  ['G6', 'g6-observations.mjs', 'P-12 观察笔记 30 段 / 字数 / 去重 / 禁用词'],
  ['G7', 'g7-size.mjs', '包体 UTF-8 字节双阈值（绝对 ≤1,992,294／净增 ≤40,960）'],
  ['G8', 'g8-copy.mjs', '文案扫描扩源 + 词表单一来源 + P-11 豁免'],
  ['S1a', 's1-tokens.mjs', '令牌层 13 token + 4/3/2 + 别名层（hex≤20 / rgba≤24 / 圆角 4 档 / 正文≥4.5:1）'],
  ['S1b', 's1b-kit.mjs', '原语层 5 构造 + 7/3/7 + 4 态（硬影只在可点 / 容器软影 / 数据无影）'],
  ['S1c', 's1c-pages.mjs', '三页接管 + U2：6 图标 / 气泡 / 获得框 / 2 动效（旧段已删 / 热区 ≥44）'],
];

const results = [];
for (const [id, file, title] of GATES) {
  console.log(`\n=== ${id} · ${title} ===`);
  const run = spawnSync(process.execPath, [resolve(HERE, file)], { stdio: 'inherit' });
  results.push({ id, title, ok: run.status === 0 });
}

const failed = results.filter((item) => !item.ok);
console.log('\n=== 汇总 ===');
for (const item of results) console.log(`${item.ok ? 'PASS' : 'FAIL'}  ${item.id}  ${item.title}`);
console.log(`\n${results.length - failed.length}/${results.length} 道关闭`);
process.exit(failed.length > 0 ? 1 : 0);
