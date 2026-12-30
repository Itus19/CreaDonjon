import { PACTES_MAX } from "../../pactes";
import type { HistoryEvent } from "../simulate";
import { tirage } from "./couches";
import type { WorldSimState } from "./etat";
import type { Cause } from "./journal";
import { sceller, signer } from "./pactes";

/**
 * V4-279 (`specs/societes.md` §3.3) — ce qui se signe le jour de la paix : la
 * trêve jurée d'une guerre sans vainqueur, et le rachat des captifs.
 */

const TREVE_MIN = 5;
const TREVE_ECART = 16;
/** Il faut une demi-année de recette pour racheter les siens, et cela en coûte la moitié. */
const TRESOR_DU_RACHAT = 0.5;
const PRIX_DU_RACHAT = 0.25;

export function apresLaPaix(state: WorldSimState, a: number, b: number, sansVainqueur: boolean, year: number, graine: number, paixId: string, emit: (event: HistoryEvent, cause?: Cause) => void): void {
  const d = state.diplomatie;
  if (d === undefined || !state.states[a]!.founded || !state.states[b]!.founded) return;
  if (sansVainqueur && d.pactes.length < PACTES_MAX && !d.pactes.some((p) => p.genre === "truce" && p.membres.includes(a) && p.membres.includes(b))) {
    sceller(state, { genre: "truce", membres: [a, b], duree: TREVE_MIN + Math.floor(TREVE_ECART * tirage(graine, 9_000_000 + year, a * state.states.length + b)), because: [paixId] }, year, emit);
  }
  const s = state.servitude;
  if (s === undefined) return;
  for (const [siens, chez] of [[a, b], [b, a]] as const) {
    if (state.economie.tresor[siens]! < TRESOR_DU_RACHAT) continue;
    const villes = state.politique.maitre.flatMap((m, i) => (m === chez && s.origine[i] === siens && s.asservis[i]! > 0 ? [i] : []));
    if (villes.length === 0) continue;
    for (const i of villes) s.asservis[i]! /= 2;
    state.economie.tresor[siens]! -= PRIX_DU_RACHAT;
    state.economie.tresor[chez]! += PRIX_DU_RACHAT;
    signer(state, { genre: "ransom", membres: [siens, chez], contre: -1 }, null, year, { kind: "pacte", because: [paixId] }, emit);
  }
}
