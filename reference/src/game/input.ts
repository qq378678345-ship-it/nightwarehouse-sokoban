// 输入映射：键盘 / 触屏滑动 → 领域动作。纯函数，便于单测。
import type { Dir } from './types';

/** 方向键与 WASD → 方向（大小写均可） */
export function dirFromKey(key: string): Dir | null {
  switch (key) {
    case 'ArrowUp':
    case 'w':
    case 'W':
      return 'U';
    case 'ArrowDown':
    case 's':
    case 'S':
      return 'D';
    case 'ArrowLeft':
    case 'a':
    case 'A':
      return 'L';
    case 'ArrowRight':
    case 'd':
    case 'D':
      return 'R';
    default:
      return null;
  }
}

export type Command = 'undo' | 'redo' | 'reset';

export interface KeyLike {
  key: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  shiftKey?: boolean;
  altKey?: boolean;
}

/**
 * 非方向命令：
 *  - Z / Ctrl+Z / Cmd+Z → 撤销
 *  - Y / Ctrl+Y、Ctrl+Shift+Z / Cmd+Shift+Z → 重做
 *  - R → 重开本关
 * 带 Alt 的组合不拦截（留给浏览器菜单）。
 */
export function commandFromKey(e: KeyLike): Command | null {
  if (e.altKey) return null;
  const k = e.key.toLowerCase();
  const mod = Boolean(e.ctrlKey || e.metaKey);
  if (k === 'z') {
    if (mod && e.shiftKey) return 'redo';
    return 'undo';
  }
  if (k === 'y' && mod) return 'redo';
  if (k === 'y' && !mod) return 'redo';
  if (k === 'r' && !mod) return 'reset';
  return null;
}

/** 触屏 / 指针滑动 → 方向。阈值默认 24px；斜向取位移更大的轴；小于阈值返回 null（视为点击） */
export function dirFromSwipe(dx: number, dy: number, threshold = 24): Dir | null {
  const ax = Math.abs(dx);
  const ay = Math.abs(dy);
  if (Math.max(ax, ay) < threshold) return null;
  if (ax >= ay) return dx > 0 ? 'R' : 'L';
  return dy > 0 ? 'D' : 'U';
}

/** 方向 → 键盘展示用字符（屏幕方向键按钮文案） */
export const DIR_GLYPH: Record<Dir, string> = { U: '↑', D: '↓', L: '←', R: '→' };
