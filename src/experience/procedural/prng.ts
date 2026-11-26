/**
 * Deterministic 32-bit FNV-1a hash for converting string or numeric seeds into uint32.
 */
export function hashSeed(input: string | number): number {
  if (typeof input === 'number' && Number.isFinite(input)) {
    const n = (Math.imul(input | 0, 0x45d9f3b) ^ 0x9e3779b9) >>> 0;
    return n === 0 ? 1 : n;
  }

  const str = String(input);
  let hash = 2166136261;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) || 1;
}

/**
 * Deterministic Mulberry32 PRNG.
 * Guarantees identical sequences across runs for the same seed.
 */
export class SeededRandom {
  private state: number;
  public readonly seed: number;

  constructor(seed: string | number) {
    this.seed = hashSeed(seed);
    this.state = this.seed;
  }

  /** Returns a float in [0, 1) */
  public next(): number {
    this.state = (this.state + 0x6d2b79f5) | 0;
    let t = Math.imul(this.state ^ (this.state >>> 15), 1 | this.state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  public range(min: number, max: number): number {
    return min + this.next() * (max - min);
  }

  public int(minInclusive: number, maxInclusive: number): number {
    return Math.floor(this.range(minInclusive, maxInclusive + 1));
  }

  public chance(probability: number): boolean {
    return this.next() < probability;
  }

  public pick<T>(items: readonly T[]): T {
    return items[Math.floor(this.next() * items.length)];
  }

  /** Uniformly samples a point within a spherical shell [minRadius, maxRadius]. */
  public spherePoint(minRadius: number, maxRadius: number): [number, number, number] {
    const u = this.next();
    const v = this.next();
    const theta = u * Math.PI * 2;
    const phi = Math.acos(2 * v - 1);
    const radius = this.range(minRadius, maxRadius);

    return [
      radius * Math.sin(phi) * Math.cos(theta),
      radius * Math.sin(phi) * Math.sin(theta),
      radius * Math.cos(phi),
    ];
  }

  /** Creates a deterministic child generator isolated from the parent stream. */
  public derive(salt: string | number): SeededRandom {
    return new SeededRandom(`${this.seed}:${salt}`);
  }
}
