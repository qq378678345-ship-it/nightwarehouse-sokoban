// 进度存档：只保存每关最佳步数/推箱数与上次停留关卡；读取时做严格清洗（容错任何脏数据）。
const KEY = 'nightwarehouse:sokoban:v1';

export interface LevelBest {
  bestSteps: number;
  bestPushes: number;
}

export interface Progress {
  version: 1;
  cleared: Record<string, LevelBest>;
  lastLevelId: string | null;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export const emptyProgress = (): Progress => ({ version: 1, cleared: {}, lastLevelId: null });

const isPosInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 1 && v < 1_000_000;

/** 清洗任意输入为合法 Progress（非法字段直接丢弃，不抛异常） */
export function sanitizeProgress(input: unknown): Progress {
  const out = emptyProgress();
  if (!input || typeof input !== 'object' || Array.isArray(input)) return out;
  const raw = input as Record<string, unknown>;
  if (raw.lastLevelId !== undefined && typeof raw.lastLevelId === 'string') out.lastLevelId = raw.lastLevelId;
  const cleared = raw.cleared;
  if (cleared && typeof cleared === 'object' && !Array.isArray(cleared)) {
    for (const [id, v] of Object.entries(cleared as Record<string, unknown>)) {
      if (!/^L\d{2}$/.test(id)) continue;
      if (!v || typeof v !== 'object') continue;
      const rec = v as Record<string, unknown>;
      if (!isPosInt(rec.bestSteps)) continue;
      const pushes = isPosInt(rec.bestPushes) ? rec.bestPushes : 0;
      out.cleared[id] = { bestSteps: rec.bestSteps, bestPushes: pushes };
    }
  }
  return out;
}

export function loadProgress(storage: StorageLike | null | undefined): Progress {
  if (!storage) return emptyProgress();
  try {
    const raw = storage.getItem(KEY);
    if (!raw) return emptyProgress();
    return sanitizeProgress(JSON.parse(raw));
  } catch {
    return emptyProgress();
  }
}

export function saveProgress(storage: StorageLike | null | undefined, p: Progress): boolean {
  if (!storage) return false;
  try {
    storage.setItem(KEY, JSON.stringify(p));
    return true;
  } catch {
    return false;
  }
}

/**
 * 记录一次通关：只保留更优步数（步数相同则保留更少推箱）；不修改入参。
 */
export function recordClear(p: Progress, levelId: string, steps: number, pushes: number, cleared = true): Progress {
  if (!cleared || !Number.isInteger(steps) || steps < 1) return p;
  const prev = p.cleared[levelId];
  if (prev && (prev.bestSteps < steps || (prev.bestSteps === steps && prev.bestPushes <= pushes))) {
    return p;
  }
  return { ...p, cleared: { ...p.cleared, [levelId]: { bestSteps: steps, bestPushes: pushes } } };
}

export function withLastLevel(p: Progress, levelId: string): Progress {
  return p.lastLevelId === levelId ? p : { ...p, lastLevelId: levelId };
}

export const PROGRESS_KEY = KEY;
