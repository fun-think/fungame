export class MeleeAttackTokens {
  private readonly limit: number;
  private held = new Set<number>();

  constructor(limit: number) {
    this.limit = limit;
  }

  tryAcquire(id: number): boolean {
    if (this.held.has(id)) return true;
    if (this.held.size >= this.limit) return false;
    this.held.add(id);
    return true;
  }

  release(id: number): void {
    this.held.delete(id);
  }

  reset(): void {
    this.held.clear();
  }
}

export const meleeAttackTokens = new MeleeAttackTokens(3);
