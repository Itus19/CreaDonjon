// Porté de TownGeneratorOS de Watabou (https://github.com/watabou/TownGeneratorOS),
// sous licence GPL-3.0 : `utils/Random.hx` et les tirages de `utils/ArrayExtender.hx`. Voir NOTICE.md.

const G = 48271;
const N = 2147483647;

/**
 * Le générateur à congruence de Watabou (Park et Miller, 48271 modulo 2³¹−1),
 * en instance plutôt qu'en global : chaque ville a le sien, semé par
 * `deriveSeed`. La même graine rend toujours la même suite.
 */
export class Alea {
  private seed = 1;

  constructor(seed: number) {
    this.semer(seed);
  }

  /** V5-13 : reprend la suite à une autre graine, pour que le tirage d'un quartier ne dépende pas des autres. */
  semer(seed: number): void {
    // Une graine nulle figerait la suite à 0.
    const s = Math.trunc(Math.abs(seed)) % N;
    this.seed = s === 0 ? 1 : s;
  }

  private next(): number {
    this.seed = Math.trunc((this.seed * G) % N);
    return this.seed;
  }

  float(): number {
    return this.next() / N;
  }

  normal(): number {
    return (this.float() + this.float() + this.float()) / 3;
  }

  int(min: number, max: number): number {
    return Math.trunc(min + (this.next() / N) * (max - min));
  }

  bool(chance = 0.5): boolean {
    return this.float() < chance;
  }

  fuzzy(f = 1.0): number {
    return f === 0 ? 0.5 : (1 - f) / 2 + f * this.normal();
  }

  shuffle<T>(a: readonly T[]): T[] {
    const result: T[] = [];
    for (const e of a) result.splice(Math.trunc(this.float() * (result.length + 1)), 0, e);
    return result;
  }

  pick<T>(a: readonly T[]): T {
    return a[Math.trunc(this.float() * a.length)]!;
  }

  weighted<T>(a: readonly T[], weights: readonly number[]): T {
    let total = 0;
    for (const w of weights) total += w;
    const z = this.float() * total;
    let acc = 0;
    for (let i = 0; i < a.length; i++) if (z <= (acc += weights[i]!)) return a[i]!;
    return a[0]!;
  }
}
