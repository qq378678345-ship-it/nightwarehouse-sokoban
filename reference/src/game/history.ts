// 撤销 / 重做历史栈：保存不可变状态快照，撤销与重做都恢复「完整状态」。
// 不依赖规则细节，可单测。

export interface HistorySnapshot<T> {
  past: readonly T[];
  present: T;
  future: readonly T[];
}

export class History<T> {
  private past: T[] = [];
  private present: T;
  private future: T[] = [];

  constructor(initial: T) {
    this.present = initial;
  }

  get current(): T {
    return this.present;
  }

  get canUndo(): boolean {
    return this.past.length > 0;
  }

  get canRedo(): boolean {
    return this.future.length > 0;
  }

  get undoDepth(): number {
    return this.past.length;
  }

  get redoDepth(): number {
    return this.future.length;
  }

  /**
   * 推入新状态。若与当前引用相同（无效操作 / 已通关后的输入）则忽略，不产生历史。
   * 推入新状态会清空重做栈。
   */
  push(next: T): boolean {
    if (next === this.present) return false;
    this.past.push(this.present);
    this.present = next;
    this.future = [];
    return true;
  }

  undo(): boolean {
    const prev = this.past.pop();
    if (prev === undefined) return false;
    this.future.unshift(this.present);
    this.present = prev;
    return true;
  }

  redo(): boolean {
    const next = this.future.shift();
    if (next === undefined) return false;
    this.past.push(this.present);
    this.present = next;
    return true;
  }

  /** 清空两个栈并回到指定初始快照（重开 / 换关） */
  reset(initial: T): void {
    this.past = [];
    this.future = [];
    this.present = initial;
  }

  /** 只读快照，供测试与调试 */
  snapshot(): HistorySnapshot<T> {
    return { past: [...this.past], present: this.present, future: [...this.future] };
  }
}
