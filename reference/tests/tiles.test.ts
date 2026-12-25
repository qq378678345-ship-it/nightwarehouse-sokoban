import { describe, expect, it } from 'vitest';
import { mkdirSync, readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { TILE_NAMES, TILE_SVGS, backgroundTileName, entityTileName, type TileName } from '../src/game/tiles';
import { svgDataUri } from '../src/game/render';

const tilesDir = fileURLToPath(new URL('../../inputs/tiles', import.meta.url));

describe('原创图块 · 20 枚 32×32 SVG', () => {
  it('恰好 20 枚且名称、内容全部唯一', () => {
    expect(TILE_NAMES).toHaveLength(20);
    expect(new Set(TILE_NAMES).size).toBe(20);
    expect(Object.keys(TILE_SVGS).sort()).toEqual([...TILE_NAMES].sort());
    const bodies = TILE_NAMES.map((n) => TILE_SVGS[n]);
    expect(new Set(bodies).size).toBe(20);
    expect(bodies.every((b) => typeof b === 'string' && b.length > 80)).toBe(true);
  });

  it('每枚都是自包含的 32×32 SVG：固定尺寸、无外链 / 字体 / image / 脚本', () => {
    for (const name of TILE_NAMES) {
      const svg = TILE_SVGS[name];
      expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">'), name).toBe(true);
      expect(svg.endsWith('</svg>'), name).toBe(true);
      expect(svg, name).not.toMatch(/<script|<image|<foreignObject|<style|@font-face|font-family/i);
      expect(svg, name).not.toMatch(/href=|xlink|url\(/i);
      // 只允许 xmlns 里出现一次 http
      expect(svg.match(/http/g) ?? [], name).toHaveLength(1);
      // 不开过滤器，保证 Canvas 栅格化在各浏览器一致
      expect(svg, name).not.toContain('<filter');
    }
  });

  it('inputs/tiles/ 下导出文件与 TS 源逐字节一致（20 个 .svg，无多余文件）', () => {
    if (!existsSync(tilesDir)) mkdirSync(tilesDir, { recursive: true });
    const files = readdirSync(tilesDir).filter((f) => f.endsWith('.svg')).sort();
    expect(files).toEqual([...TILE_NAMES].map((n) => `${n}.svg`).sort());
    for (const name of TILE_NAMES) {
      const disk = readFileSync(join(tilesDir, `${name}.svg`), 'utf8');
      expect(disk, name).toBe(`${TILE_SVGS[name]}\n`);
      // 测试期间写回的规范化内容（防止手工编辑漂移）
      writeFileSync(join(tilesDir, `${name}.svg`), `${TILE_SVGS[name]}\n`, 'utf8');
    }
  });

  it('玩家四个朝向互不相同；目标上的玩家与非目标上的玩家不同', () => {
    const dirs: TileName[] = ['player_up', 'player_down', 'player_left', 'player_right'];
    expect(new Set(dirs.map((d) => TILE_SVGS[d])).size).toBe(4);
    const goalDirs: TileName[] = ['player_on_goal_up', 'player_on_goal_down', 'player_on_goal_left', 'player_on_goal_right'];
    expect(new Set(goalDirs.map((d) => TILE_SVGS[d])).size).toBe(4);
    for (let i = 0; i < 4; i++) {
      expect(TILE_SVGS[goalDirs[i]]).not.toBe(TILE_SVGS[dirs[i]]);
      expect(TILE_SVGS[goalDirs[i]]).toContain('stroke="#ffd166"');
    }
  });

  it('箱子的三种状态互不相同：普通 / 在目标上 / 在冰面上', () => {
    expect(new Set([TILE_SVGS.box, TILE_SVGS.box_on_goal, TILE_SVGS.box_on_ice]).size).toBe(3);
    expect(TILE_SVGS.box_on_goal).toContain('#15803d'); // 绿色勾徽标
    expect(TILE_SVGS.box_on_ice).toContain('#e6f7ff'); // 冰霜高光
  });

  it('四向传送带互不相同，且箭头旋转角度各自正确', () => {
    expect(new Set([TILE_SVGS.conveyor_up, TILE_SVGS.conveyor_down, TILE_SVGS.conveyor_left, TILE_SVGS.conveyor_right]).size).toBe(4);
    expect(TILE_SVGS.conveyor_right).toContain('rotate(0 16 16)');
    expect(TILE_SVGS.conveyor_down).toContain('rotate(90 16 16)');
    expect(TILE_SVGS.conveyor_left).toContain('rotate(180 16 16)');
    expect(TILE_SVGS.conveyor_up).toContain('rotate(270 16 16)');
  });

  it('两块冰面是不同变体（交错铺设用于棋盘纹理）', () => {
    expect(TILE_SVGS.ice_a).not.toBe(TILE_SVGS.ice_b);
  });

  it('backgroundTileName：静态地块字符 → 背景图块', () => {
    expect(backgroundTileName('#', 0, 0)).toBe('wall');
    expect(backgroundTileName('.', 3, 3)).toBe('floor');
    expect(backgroundTileName('G', 0, 0)).toBe('goal');
    expect(backgroundTileName('~', 1, 1)).toBe('ice_a');
    expect(backgroundTileName('~', 1, 2)).toBe('ice_b');
    expect(backgroundTileName('^', 0, 0)).toBe('conveyor_up');
    expect(backgroundTileName('v', 0, 0)).toBe('conveyor_down');
    expect(backgroundTileName('<', 0, 0)).toBe('conveyor_left');
    expect(backgroundTileName('>', 0, 0)).toBe('conveyor_right');
  });

  it('entityTileName：玩家按朝向、箱子按底格切换叠加图块', () => {
    expect(entityTileName('player', 'U', '.')).toBe('player_up');
    expect(entityTileName('player', 'D', '.')).toBe('player_down');
    expect(entityTileName('player', 'L', '.')).toBe('player_left');
    expect(entityTileName('player', 'R', '.')).toBe('player_right');
    expect(entityTileName('player', 'U', 'G')).toBe('player_on_goal_up');
    expect(entityTileName('player', 'R', 'G')).toBe('player_on_goal_right');
    expect(entityTileName('player', 'L', '~')).toBe('player_left'); // 冰面上站立用普通玩家叠在冰背景上
    expect(entityTileName('box', 'U', '.')).toBe('box');
    expect(entityTileName('box', 'D', 'G')).toBe('box_on_goal');
    expect(entityTileName('box', 'D', '~')).toBe('box_on_ice');
    expect(entityTileName('box', 'D', '<')).toBe('box'); // 箱子在传送带上仍是普通箱
  });

  it('svgDataUri 生成纯本地 data URI（无网络请求）', () => {
    const uri = svgDataUri(TILE_SVGS.wall);
    expect(uri.startsWith('data:image/svg+xml;charset=utf-8,%3Csvg')).toBe(true);
    expect(uri).not.toContain('http://');
    expect(uri).not.toContain('https://');
    expect(uri).not.toContain('url(');
    expect(uri.length).toBeGreaterThan(200);
  });
});
