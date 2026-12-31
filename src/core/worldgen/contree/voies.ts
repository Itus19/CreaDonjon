import { distances, rangDe, rectDe } from "./cadre";
import { EAU, LOIN, type Eaux } from "./eau";
import type { MondeDeLaContree } from "./monde";
import type { Terrain } from "./terrain";
import { casesDeLaLigne } from "./trace";

/**
 * V5-11, rang 3 (§12.3) — les voies : les routes et les sentiers de la carte,
 * au genre que l'histoire leur donne (V4-214), et ce qui les fait passer l'eau.
 */
export const VOIE = { aucune: 0, route: 1, sentier: 2, chemin: 3 } as const;
export const OUVRAGE = { aucun: 0, pont: 1, gue: 2 } as const;

export interface Voies {
  voie: Uint8Array;
  ouvrage: Uint8Array;
  /** La distance en cases à la voie la plus proche, plafonnée à `LOIN`. */
  pres: Uint8Array;
}

export function batirLesVoies(monde: MondeDeLaContree, t: Terrain, e: Eaux): Voies {
  const { cadre } = t;
  const n = cadre.l * cadre.h;
  const [voie, ouvrage] = [new Uint8Array(n), new Uint8Array(n)];
  for (const v of monde.voiesDans(rectDe(cadre))) for (const [i, j] of casesDeLaLigne(v.ligne)) {
    const k = rangDe(cadre, i, j);
    if (k < 0 || t.cellule[k]! < 0) continue;
    const large = e.eau[k] === EAU.mer || e.eau[k] === EAU.lac;
    if (large && v.sansTrace) continue;
    if (voie[k] !== VOIE.route) voie[k] = v.genre === "road" ? VOIE.route : VOIE.sentier;
    // Une route a son pont ; un sentier passe à gué s'il y en a un.
    if (large || (e.eau[k] === EAU.riviere && (voie[k] === VOIE.route || !e.gue[k]))) ouvrage[k] = OUVRAGE.pont;
    else if (e.eau[k] === EAU.riviere && ouvrage[k] === OUVRAGE.aucun) ouvrage[k] = OUVRAGE.gue;
  }
  return { voie, ouvrage, pres: distances(cadre, (k) => voie[k] !== VOIE.aucune, LOIN) };
}
