import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

interface Tokens {
  color: Record<string, string>;
  tileColor: Record<string, string>;
  contrast: { minBody: number; minLarge: number; minFocus: number; pairs: Array<{ name: string; fg: string; bg: string; min: number }> };
  touch: { minTargetPx: number; swipeThresholdPx: number };
  tile: { designPx: number; minScale: number; maxScale: number; smoothing: boolean };
  font: { hudNumberPx: number; bodyPx: number };
}

const tokens = JSON.parse(readFileSync(fileURLToPath(new URL('../../inputs/design-tokens.json', import.meta.url)), 'utf8')) as Tokens;
const css = readFileSync(fileURLToPath(new URL('../src/styles.css', import.meta.url)), 'utf8').toLowerCase();
const tilesSrc = readFileSync(fileURLToPath(new URL('../src/game/tiles.ts', import.meta.url)), 'utf8').toLowerCase();
const layoutSrc = readFileSync(fileURLToPath(new URL('../src/game/layout.ts', import.meta.url)), 'utf8');
const renderSrc = readFileSync(fileURLToPath(new URL('../src/game/render.ts', import.meta.url)), 'utf8');

function luminance(hex: string): number {
  const ch = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const lin = ch.map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}

function contrast(a: string, b: string): number {
  const x = luminance(a);
  const y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

describe('设计令牌 · 对比度（WCAG AA）', () => {
  it('令牌文件声明了 26 组前景/背景，且每组色值合法、可解析', () => {
    expect(tokens.contrast.pairs).toHaveLength(26);
    for (const p of tokens.contrast.pairs) {
      expect(tokens.color[p.fg], `${p.name} 前景 ${p.fg}`).toMatch(/^#[0-9a-f]{6}$/);
      expect(tokens.color[p.bg], `${p.name} 背景 ${p.bg}`).toMatch(/^#[0-9a-f]{6}$/);
    }
  });

  it('全部声明组合满足阈值：正文 ≥ 4.5:1、大字与焦点环 ≥ 3:1', () => {
    for (const p of tokens.contrast.pairs) {
      const ratio = contrast(tokens.color[p.fg], tokens.color[p.bg]);
      expect(ratio, `${p.name}（${tokens.color[p.fg]} on ${tokens.color[p.bg]}）实测 ${ratio.toFixed(2)}`).toBeGreaterThanOrEqual(p.min);
    }
  });

  it('最低对比度不低于 4.5:1（实测最低为白字对入位绿徽标 5.02:1）', () => {
    const all = tokens.contrast.pairs.filter((p) => p.min >= 4.5).map((p) => contrast(tokens.color[p.fg], tokens.color[p.bg]));
    const min = Math.min(...all);
    expect(min).toBeGreaterThanOrEqual(4.5);
    // 白字 / 绿徽标确实是全场最低，防止后续调色时无声劣化
    expect(min).toBeCloseTo(contrast('#ffffff', '#15803d'), 6);
    expect(contrast('#ffffff', '#15803d')).toBeCloseTo(5.02, 1);
  });

  it('正文与 HUD 大字的最低对比度远高于门槛（正文类最低 ≥ 6.5:1）', () => {
    const textPairs = tokens.contrast.pairs.filter((p) => p.min === 4.5 && !p.name.startsWith('白色'));
    const worst = Math.min(...textPairs.map((p) => contrast(tokens.color[p.fg], tokens.color[p.bg])));
    expect(worst).toBeGreaterThanOrEqual(6.5);
  });

  it('死锁提示不只靠颜色：横幅含图形 ! 与文字说明（色盲安全双编码）', () => {
    const html = readFileSync(fileURLToPath(new URL('../index.html', import.meta.url)), 'utf8');
    expect(html).toContain('deadlock-icon');
    expect(html).toContain('>!</span>');
    expect(html).toContain('只是提示，不会锁死操作');
    const mainSrc = readFileSync(fileURLToPath(new URL('../src/main.ts', import.meta.url)), 'utf8');
    expect(mainSrc).toContain('角落死锁 ×');
    expect(mainSrc).toContain('2×2 冻结 ×');
    expect(mainSrc).toContain('被墙夹住，无法再推动');
  });
});

describe('设计令牌 · 与实现不漂移', () => {
  it('界面色值全部出现在样式表或图块源码里', () => {
    const haystack = `${css}\n${tilesSrc}`;
    for (const [k, v] of Object.entries(tokens.color)) {
      expect(haystack.includes(v.toLowerCase()), `颜色令牌 ${k}=${v} 未在样式/图块中使用`).toBe(true);
    }
  });

  it('图块配色令牌全部出现在 tiles.ts 中', () => {
    for (const [k, v] of Object.entries(tokens.tileColor)) {
      expect(tilesSrc.includes(v.toLowerCase()), `图块色 ${k}=${v} 未在 tiles.ts 中出现`).toBe(true);
    }
  });

  it('布局与交互常量与令牌一致：32px 图块、1–3x、关闭平滑、24px 滑动阈值、≥44px 触控目标', () => {
    expect(tokens.tile).toEqual({ designPx: 32, minScale: 1, maxScale: 3, smoothing: false });
    expect(layoutSrc).toContain('TILE_PX = 32');
    expect(renderSrc).toContain('imageSmoothingEnabled = false');
    expect(tokens.touch.swipeThresholdPx).toBe(24);
    expect(css).toContain('min-height: 44px'); // .btn 最小触控高度
    expect(css).toContain('outline: 3px solid var(--focus)'); // focus-visible 焦点环
    expect(tokens.contrast.minFocus).toBe(3);
  });

  it('焦点环、禁用态与 hover 规则在样式表中存在', () => {
    expect(css).toContain('.btn:focus-visible');
    expect(css).toContain('.btn:hover:not(:disabled)');
    expect(css).toContain('.btn:disabled');
    expect(css).toContain('cursor: not-allowed');
    expect(css).toContain('prefers-reduced-motion: reduce');
  });
});
