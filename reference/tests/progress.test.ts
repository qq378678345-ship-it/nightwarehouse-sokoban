import { describe, expect, it } from 'vitest';
import {
  PROGRESS_KEY,
  emptyProgress,
  loadProgress,
  recordClear,
  sanitizeProgress,
  saveProgress,
  withLastLevel,
  type Progress,
  type StorageLike,
} from '../src/game/progress';

function memStorage(initial: Record<string, string> = {}): StorageLike & { data: Record<string, string>; writes: number } {
  const data: Record<string, string> = { ...initial };
  return {
    data,
    writes: 0,
    getItem(k) {
      return Object.prototype.hasOwnProperty.call(data, k) ? data[k] : null;
    },
    setItem(k, v) {
      data[k] = v;
      this.writes++;
    },
  };
}

describe('进度存档 · 清洗任意脏数据', () => {
  it('null / 数组 / 字符串 / 数字 → 空进度', () => {
    for (const bad of [null, undefined, [], 'x', 42, true]) {
      expect(sanitizeProgress(bad)).toEqual(emptyProgress());
    }
  });

  it('非法关卡 id、非法步数（负 / 小数 / NaN / 字符串 / 过大）全部丢弃', () => {
    const dirty = {
      lastLevelId: 123,
      cleared: {
        L01: { bestSteps: 5, bestPushes: 2 },
        L02: { bestSteps: -3, bestPushes: 1 },
        L03: { bestSteps: 2.5, bestPushes: 1 },
        L04: { bestSteps: '9', bestPushes: 1 },
        L05: { bestSteps: 1_000_000, bestPushes: 1 },
        L06: { bestSteps: NaN, bestPushes: 1 },
        L07: { bestSteps: 22 },
        l08: { bestSteps: 10, bestPushes: 1 },
        L09: null,
        L10: 'nope',
      },
    };
    const p = sanitizeProgress(dirty);
    expect(p.lastLevelId).toBeNull();
    expect(p.cleared).toEqual({
      L01: { bestSteps: 5, bestPushes: 2 },
      L07: { bestSteps: 22, bestPushes: 0 },
    });
    expect(p.version).toBe(1);
  });

  it('lastLevelId 只接受字符串', () => {
    expect(sanitizeProgress({ lastLevelId: 'L07', cleared: {} }).lastLevelId).toBe('L07');
    expect(sanitizeProgress({ lastLevelId: {}, cleared: {} }).lastLevelId).toBeNull();
  });
});

describe('进度存档 · 读写', () => {
  it('无存储 / 存储抛错 / 非法 JSON 时均安全降级为空进度', () => {
    expect(loadProgress(null)).toEqual(emptyProgress());
    expect(loadProgress(undefined)).toEqual(emptyProgress());
    expect(loadProgress(memStorage())).toEqual(emptyProgress());
    expect(loadProgress(memStorage({ [PROGRESS_KEY]: '{not json' }))).toEqual(emptyProgress());
    const throwing: StorageLike = {
      getItem() {
        throw new Error('SecurityError');
      },
      setItem() {
        throw new Error('QuotaExceededError');
      },
    };
    expect(loadProgress(throwing)).toEqual(emptyProgress());
    expect(saveProgress(throwing, emptyProgress())).toBe(false);
    expect(saveProgress(null, emptyProgress())).toBe(false);
  });

  it('保存后可读回（roundtrip）', () => {
    const st = memStorage();
    const p: Progress = { version: 1, cleared: { L01: { bestSteps: 5, bestPushes: 2 }, L07: { bestSteps: 22, bestPushes: 9 } }, lastLevelId: 'L07' };
    expect(saveProgress(st, p)).toBe(true);
    expect(st.writes).toBe(1);
    expect(JSON.parse(st.data[PROGRESS_KEY])).toEqual(p);
    expect(loadProgress(st)).toEqual(p);
  });
});

describe('进度存档 · recordClear 只保留更优成绩', () => {
  it('首次通关写入步数与推箱数', () => {
    const p0 = emptyProgress();
    const p1 = recordClear(p0, 'L01', 7, 3);
    expect(p1.cleared.L01).toEqual({ bestSteps: 7, bestPushes: 3 });
    expect(p0.cleared).toEqual({}); // 不修改入参
  });

  it('更少步数会刷新最佳；步数相同推箱更少也会刷新', () => {
    const a = recordClear(emptyProgress(), 'L01', 7, 3);
    const b = recordClear(a, 'L01', 5, 2);
    expect(b.cleared.L01).toEqual({ bestSteps: 5, bestPushes: 2 });
    const c = recordClear(b, 'L01', 5, 1);
    expect(c.cleared.L01).toEqual({ bestSteps: 5, bestPushes: 1 });
    expect(c).not.toBe(b);
  });

  it('更差或相同的成绩不覆盖（返回原对象），不影响其他关卡', () => {
    const a = recordClear(recordClear(emptyProgress(), 'L01', 5, 2), 'L02', 9, 4);
    expect(recordClear(a, 'L01', 6, 1)).toBe(a);
    expect(recordClear(a, 'L01', 5, 2)).toBe(a);
    expect(recordClear(a, 'L01', 5, 3)).toBe(a);
    const d = recordClear(a, 'L03', 10, 3);
    expect(d.cleared.L01).toEqual({ bestSteps: 5, bestPushes: 2 });
    expect(d.cleared.L02).toEqual({ bestSteps: 9, bestPushes: 4 });
    expect(d.cleared.L03).toEqual({ bestSteps: 10, bestPushes: 3 });
  });

  it('非法成绩（0 / 负数 / 小数）与 cleared=false 被忽略', () => {
    const a = emptyProgress();
    expect(recordClear(a, 'L01', 0, 0)).toBe(a);
    expect(recordClear(a, 'L01', -1, 0)).toBe(a);
    expect(recordClear(a, 'L01', 2.5, 0)).toBe(a);
    expect(recordClear(a, 'L01', 5, 2, false)).toBe(a);
  });

  it('withLastLevel：相同关卡返回原对象，不同则生成新对象', () => {
    const a = emptyProgress();
    const b = withLastLevel(a, 'L07');
    expect(b.lastLevelId).toBe('L07');
    expect(a.lastLevelId).toBeNull();
    expect(withLastLevel(b, 'L07')).toBe(b);
    expect(withLastLevel(b, 'L08').lastLevelId).toBe('L08');
  });
});
