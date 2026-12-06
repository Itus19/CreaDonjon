// Porté de TownGeneratorOS de Watabou (https://github.com/watabou/TownGeneratorOS),
// sous licence GPL-3.0 : `utils/ArrayExtender.hx` (sans les tirages, dans `alea.ts`). Voir NOTICE.md.

/** `Array.remove` de Haxe : retire la première occurrence, dit si elle y était. */
export function remove<T>(a: T[], el: T): boolean {
  const i = a.indexOf(el);
  if (i === -1) return false;
  a.splice(i, 1);
  return true;
}

export function last<T>(a: readonly T[]): T {
  return a[a.length - 1]!;
}

export function minBy<T>(a: readonly T[], f: (e: T) => number): T {
  let result = a[0]!;
  let min = f(result);
  for (let i = 1; i < a.length; i++) {
    const m = f(a[i]!);
    if (m < min) {
      result = a[i]!;
      min = m;
    }
  }
  return result;
}

export function maxBy<T>(a: readonly T[], f: (e: T) => number): T {
  let result = a[0]!;
  let max = f(result);
  for (let i = 1; i < a.length; i++) {
    const m = f(a[i]!);
    if (m > max) {
      result = a[i]!;
      max = m;
    }
  }
  return result;
}

export function count<T>(a: readonly T[], test: (e: T) => boolean): number {
  let n = 0;
  for (const e of a) if (test(e)) n++;
  return n;
}

/** Remplace `el` par `newEls`, à sa place. */
export function replace<T>(a: T[], el: T, newEls: readonly T[]): void {
  let index = a.indexOf(el);
  a[index++] = newEls[0]!;
  for (let i = 1; i < newEls.length; i++) a.splice(index++, 0, newEls[i]!);
}

/** Ajoute `el` s'il n'y est pas. */
export function addUnique<T>(a: T[], el: T): void {
  if (a.indexOf(el) === -1) a.push(el);
}

export function intersect<T>(a: readonly T[], b: readonly T[]): T[] {
  return a.filter((el) => b.indexOf(el) !== -1);
}

export function union<T>(a: readonly T[], b: readonly T[]): T[] {
  return a.concat(b.filter((el) => a.indexOf(el) === -1));
}

export function removeAll<T>(a: T[], b: readonly T[]): void {
  for (const el of b) remove(a, el);
}

export function difference<T>(a: readonly T[], b: readonly T[]): T[] {
  return a.filter((el) => b.indexOf(el) === -1);
}

export function sign(value: number): number {
  return value === 0 ? 0 : value < 0 ? -1 : 1;
}

export function gate(value: number, min: number, max: number): number {
  return value < min ? min : value < max ? value : max;
}
