/** 闸门脚本公用：读源码、抽取家具表、统一输出 PASS/FAIL/UNKNOWN */
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

export function read(rel) {
  return readFileSync(resolve(ROOT, rel), 'utf8');
}

export function count(text, needle) {
  if (needle instanceof RegExp) {
    const matches = text.match(new RegExp(needle.source, needle.flags.includes('g') ? needle.flags : `${needle.flags}g`));
    return matches ? matches.length : 0;
  }
  return text.split(needle).length - 1;
}

export function section(text, startMarker, endMarker) {
  const start = text.indexOf(startMarker);
  if (start < 0) return '';
  const end = text.indexOf(endMarker, start + startMarker.length);
  return end < 0 ? text.slice(start) : text.slice(start, end);
}

/** 抽取 FURNITURE_CATALOG 的 20+ 行（JSON 风格，逐条正则足够稳） */
export function furnitureRows() {
  const text = section(read('src/data/content.ts'), 'export const FURNITURE_CATALOG', 'export const RECIPE_CATALOG');
  const rows = [];
  const blocks = text.split(/\n  \{\n/).slice(1);
  for (const block of blocks) {
    const id = block.match(/"id": "([^"]+)"/);
    const name = block.match(/"name": "([^"]+)"/);
    const artId = block.match(/"artId": "([^"]+)"/);
    const artKey = block.match(/"artKey": "([^"]+)"/);
    const category = block.match(/"category": "([^"]+)"/);
    const tagsBlock = block.match(/"tags": \[([\s\S]*?)\]/);
    const tags = tagsBlock ? [...tagsBlock[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]) : [];
    const costs = [...block.matchAll(/"material": "([^"]+)",\s*"amount": (\d+)/g)].map((m) => ({
      material: m[1],
      amount: Number(m[2]),
    }));
    const footprint = block.match(/"footprint": (\d)/);
    const rot = block.match(/"rot": (\d)/);
    const layer = block.match(/"layer": (\d)/);
    if (!id) continue;
    rows.push({
      id: id[1],
      name: name ? name[1] : '',
      artId: artId ? artId[1] : null,
      artKey: artKey ? artKey[1] : null,
      category: category ? category[1] : null,
      footprint: footprint ? Number(footprint[1]) : null,
      rot: rot ? Number(rot[1]) : null,
      layer: layer ? Number(layer[1]) : null,
      tags,
      costs,
    });
  }
  return rows;
}

export function report() {
  const results = [];
  return {
    check(id, title, pass, detail) {
      results.push({ id, title, pass, detail });
      const mark = pass ? 'PASS' : 'FAIL';
      console.log(`  [${mark}] ${id} ${title}${detail ? ` — ${detail}` : ''}`);
    },
    done(summary) {
      const failed = results.filter((item) => !item.pass);
      console.log(`\n${failed.length === 0 ? '闸门关闭' : `未关闭：${failed.length} 项`}${summary ? `（${summary}）` : ''}`);
      return failed.length;
    },
  };
}
