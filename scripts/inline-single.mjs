import { readFileSync, readdirSync, statSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = process.cwd();
const DIST = join(ROOT, process.argv[2] ?? 'dist');
const OUT = join(ROOT, process.argv[3] ?? 'dist-single');

const html = readFileSync(join(DIST, 'index.html'), 'utf8');
const jsMatch = html.match(/<script type="module" crossorigin src="([^"]+)"><\/script>/);
const cssMatch = html.match(/<link rel="stylesheet" crossorigin href="([^"]+)">/);
if (!jsMatch || !cssMatch) throw new Error('未找到构建产物引用');

const js = readFileSync(join(DIST, jsMatch[1]), 'utf8').replace(/<\/script>/g, '<\\/script>');
const css = readFileSync(join(DIST, cssMatch[1]), 'utf8');

const files = [];
function walk(dir) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full);
    else if (/\.(webp|png|jpg|jpeg|svg)$/i.test(name)) files.push(full);
  }
}
walk(join(DIST, 'art'));

const inline = {};
for (const file of files) {
  const key = relative(DIST, file).split('\\').join('/');
  const type = key.endsWith('.webp') ? 'image/webp' : key.endsWith('.png') ? 'image/png' : 'application/octet-stream';
  inline[key] = `data:${type};base64,${readFileSync(file).toString('base64')}`;
}

const out = html
  .replace(cssMatch[0], () => `<style>${css}</style>`)
  .replace(
    jsMatch[0],
    () =>
      `<script>window.__ART_INLINE__=${JSON.stringify(inline)};</script>\n<script type="module">${js}</script>`
  );

mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, 'index.html'), out);
console.log(JSON.stringify({ images: files.length, bytes: out.length, mb: (out.length / 1048576).toFixed(2) }));
