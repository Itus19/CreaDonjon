/**
 * V4-262 — `node:crypto` du banc : le hasard vient de la graine du banc, le
 * reste (hachages, chiffrement) de Node. Deux passages de même graine lancent
 * donc les mêmes dés. Branché par `scripts/apercu-partie.mjs`, jamais par l'app.
 */
import * as vrai from "crypto";
import { SeededRng } from "../../../src/core/dice/rng";

export * from "crypto";

let rng = new SeededRng(1);
export function semer(graine: number): void {
  rng = new SeededRng(graine);
}

export function randomInt(min: number, max?: number): number {
  return max === undefined ? rng.nextInt(min) : min + rng.nextInt(max - min);
}

/** Un identifiant v4 valable, tiré de la graine. */
export function randomUUID(): `${string}-${string}-${string}-${string}-${string}` {
  const h = Array.from({ length: 32 }, (_, i) => (i === 12 ? "4" : i === 16 ? "89ab"[rng.nextInt(4)]! : "0123456789abcdef"[rng.nextInt(16)]!)).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** Une bonne part de l'app tire par les globales, sans rien importer : elles suivent la même graine. */
globalThis.crypto.randomUUID = randomUUID;
Math.random = () => rng.nextInt(2 ** 30) / 2 ** 30;

const remplace = { ...vrai, randomInt, randomUUID };
export default remplace;
