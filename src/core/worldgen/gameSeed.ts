import type { SettlementBlockData } from "../schemas/blocks/settlement";
import { deriveSeed } from "./seed";

/**
 * V3.2-90 — La graine du monde, une par partie (`table_settings.world_seed`).
 *
 * Elle se mêle à toute graine tirée du wiki (celle d'une ville, d'une
 * entité, d'une esquisse) pour que deux parties jouées sur le même monde
 * source ne rencontrent pas les mêmes gens : même graine et même monde,
 * même monde vivant ; autre graine, autres gens sur la même carte.
 *
 * `0` veut dire « pas de graine » : c'est ce que lit une partie d'avant ce
 * ticket, et elle doit garder exactement ses PNJ. D'où le cas à part, plutôt
 * que `deriveSeed(0, graine)`, qui changerait tout.
 */
export const GAME_SEED_NONE = 0;

/** Une graine de partie valable : un entier de 1 à 2^32 - 1 (0 est réservé à « aucune »). */
export function isGameSeed(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 0xffffffff;
}

/** Mêle la graine de la partie à une graine du wiki. Sans graine de partie, rend la graine telle quelle. */
export function seedForGame(gameSeed: number, seed: number): number {
  return gameSeed === GAME_SEED_NONE ? seed : deriveSeed(gameSeed, "partie", seed);
}

/**
 * La ville en agrégat telle que cette partie la vit : seule sa graine change.
 * Tout ce qui se tire de la ville (occupants, routines, visiteurs, météo)
 * en découle sans autre retouche.
 */
export function settlementForGame(settlement: SettlementBlockData, gameSeed: number): SettlementBlockData {
  return gameSeed === GAME_SEED_NONE ? settlement : { ...settlement, seed: seedForGame(gameSeed, settlement.seed) };
}

/**
 * Tire une graine de partie au hasard (à la création, ou au bouton « retirer »
 * de l'écran de nouvelle partie). `crypto.getRandomValues` existe dans le
 * navigateur comme dans Node : rien de réseau. Le tirage d'un 0, qui veut
 * dire « aucune graine », est simplement refait.
 */
export function drawGameSeed(randomUint32: () => number = () => globalThis.crypto.getRandomValues(new Uint32Array(1))[0]): number {
  for (;;) {
    const seed = randomUint32() >>> 0;
    if (isGameSeed(seed)) return seed;
  }
}
