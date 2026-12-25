// 把 src/game/tiles.ts 里的 20 枚原创 SVG 图块导出为 inputs/tiles/*.svg（单一事实来源在 TS 里，导出物用于审阅与复用）。
// 用法：npm run tiles（esbuild 打包本文件后由 node 执行）
import { mkdirSync, readFileSync, writeFileSync, existsSync, readdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TILE_NAMES, TILE_SVGS } from '../src/game/tiles';

function resolveOutDir(): string {
  // 打包后在 reference/scripts/.tiles.mjs 执行；src 直跑时在 reference/scripts/export-tiles.ts
  const here = dirname(fileURLToPath(import.meta.url));
  return join(here, '..', '..', 'inputs', 'tiles');
}

const outDir = resolveOutDir();
if (!existsSync(outDir)) mkdirSync(outDir, { recursive: true });

let written = 0;
let unchanged = 0;
for (const name of TILE_NAMES) {
  const file = join(outDir, `${name}.svg`);
  const body = `${TILE_SVGS[name]}\n`;
  if (existsSync(file) && readFileSync(file, 'utf8') === body) {
    unchanged++;
    continue;
  }
  writeFileSync(file, body, 'utf8');
  written++;
}
// 清理不再存在的旧图块
for (const f of readdirSync(outDir)) {
  if (!f.endsWith('.svg')) continue;
  const name = f.replace(/\.svg$/, '');
  if (!(TILE_NAMES as readonly string[]).includes(name)) rmSync(join(outDir, f));
}

let totalBytes = 0;
for (const name of TILE_NAMES) totalBytes += Buffer.byteLength(TILE_SVGS[name] ?? '', 'utf8');
console.log(`导出图块 ${TILE_NAMES.length} 枚 → ${outDir}（写入 ${written}，未变 ${unchanged}，SVG 总计 ${totalBytes} B）`);
