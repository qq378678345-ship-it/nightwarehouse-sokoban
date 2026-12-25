import { describe, expect, it } from 'vitest';
import { DIR_GLYPH, commandFromKey, dirFromKey, dirFromSwipe } from '../src/game/input';

describe('输入映射 · 键盘', () => {
  it('方向键映射到 U/D/L/R', () => {
    expect(dirFromKey('ArrowUp')).toBe('U');
    expect(dirFromKey('ArrowDown')).toBe('D');
    expect(dirFromKey('ArrowLeft')).toBe('L');
    expect(dirFromKey('ArrowRight')).toBe('R');
  });

  it('WASD 大小写都可用', () => {
    for (const k of ['w', 'W']) expect(dirFromKey(k)).toBe('U');
    for (const k of ['s', 'S']) expect(dirFromKey(k)).toBe('D');
    for (const k of ['a', 'A']) expect(dirFromKey(k)).toBe('L');
    for (const k of ['d', 'D']) expect(dirFromKey(k)).toBe('R');
  });

  it('其他按键不误判为方向', () => {
    for (const k of ['q', 'e', 'Enter', ' ', 'Tab', 'Shift', 'ArrowUpLeft', '1', '']) {
      expect(dirFromKey(k)).toBeNull();
    }
  });

  it('Z / Y / R 与修饰键组合', () => {
    expect(commandFromKey({ key: 'z' })).toBe('undo');
    expect(commandFromKey({ key: 'Z', shiftKey: true })).toBe('undo');
    expect(commandFromKey({ key: 'z', ctrlKey: true })).toBe('undo');
    expect(commandFromKey({ key: 'z', metaKey: true })).toBe('undo');
    expect(commandFromKey({ key: 'y' })).toBe('redo');
    expect(commandFromKey({ key: 'Y', ctrlKey: true })).toBe('redo');
    expect(commandFromKey({ key: 'z', ctrlKey: true, shiftKey: true })).toBe('redo');
    expect(commandFromKey({ key: 'z', metaKey: true, shiftKey: true })).toBe('redo');
    expect(commandFromKey({ key: 'r' })).toBe('reset');
    expect(commandFromKey({ key: 'R' })).toBe('reset');
  });

  it('带 Alt 或无关组合不拦截；Ctrl+R（刷新）不当作重开', () => {
    expect(commandFromKey({ key: 'z', altKey: true })).toBeNull();
    expect(commandFromKey({ key: 'r', ctrlKey: true })).toBeNull();
    expect(commandFromKey({ key: 'r', metaKey: true })).toBeNull();
    expect(commandFromKey({ key: 'd', ctrlKey: true })).toBeNull();
    expect(commandFromKey({ key: 'x' })).toBeNull();
    expect(commandFromKey({ key: 'Enter' })).toBeNull();
  });

  it('键盘展示字符', () => {
    expect(DIR_GLYPH).toEqual({ U: '↑', D: '↓', L: '←', R: '→' });
  });
});

describe('输入映射 · 触屏 / 指针滑动', () => {
  it('四向识别', () => {
    expect(dirFromSwipe(40, 0)).toBe('R');
    expect(dirFromSwipe(-40, 0)).toBe('L');
    expect(dirFromSwipe(0, 40)).toBe('D');
    expect(dirFromSwipe(0, -40)).toBe('U');
  });

  it('小于阈值（默认 24px）视为点击，不移动', () => {
    expect(dirFromSwipe(10, 10)).toBeNull();
    expect(dirFromSwipe(23, 0)).toBeNull();
    expect(dirFromSwipe(0, -23)).toBeNull();
    expect(dirFromSwipe(24, 0)).toBe('R');
    expect(dirFromSwipe(0, -24)).toBe('U');
  });

  it('斜向滑动取位移更大的轴；相等时取水平轴', () => {
    expect(dirFromSwipe(60, 30)).toBe('R');
    expect(dirFromSwipe(30, 60)).toBe('D');
    expect(dirFromSwipe(-30, -60)).toBe('U');
    expect(dirFromSwipe(-60, 30)).toBe('L');
    expect(dirFromSwipe(30, 30)).toBe('R');
    expect(dirFromSwipe(-30, 30)).toBe('L');
  });

  it('可自定义阈值（触屏大手指 / 鼠标微拖）', () => {
    expect(dirFromSwipe(12, 0, 10)).toBe('R');
    expect(dirFromSwipe(12, 0, 48)).toBeNull();
    expect(dirFromSwipe(-200, 0, 48)).toBe('L');
  });
});
