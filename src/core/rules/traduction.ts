import type { GroupeQuiTraduit } from "./languesEtat";
import type { Biais, Effet } from "../worldgen/voix";
import { effetSurLePouvoir } from "../worldgen/paroleEnVille";

/**
 * V4-379 (`specs/societes.md` §1.10 quater) — ce qu'un interprète fait d'une
 * nouvelle qui touche l'intérêt de son groupe : le biais de ce groupe, avec les
 * mots de V4-346 (`BIAIS`). Une vue calculée, jamais gardée. `versionPar` lit un
 * événement de l'histoire ; ici, c'est un genre d'événement du présent.
 * Module PUR. Les listes sont des choix maison.
 */

const MARCHANDS: Readonly<Record<string, Effet>> = {
  greve: "wounds", disette: "wounds", famine: "wounds", grenier_vide: "wounds", portes_closes: "wounds", emeute: "wounds", incendie: "wounds", levee: "wounds", vol_a_la_tire: "wounds", cambriolage: "wounds", marche_noir: "wounds", client_qui_ne_paie_pas: "wounds", epidemie: "wounds", prix: "wounds",
  foire: "serves", marchand_arrive: "serves", pacte: "serves",
};
const FOI: Readonly<Record<string, Effet>> = {
  epidemie: "wounds", incendie: "wounds", disette: "wounds", famine: "wounds", liaison_decouverte: "wounds", union_punie: "wounds", couple_au_grand_jour: "wounds",
  preche_de_rue: "serves", offrande_au_temple: "serves", noces: "serves",
};
const BIAIS_DU_GROUPE: Readonly<Record<GroupeQuiTraduit, Biais>> = { merchants: "official", power: "official", faith: "pious" };

export interface VersionTraduite {
  groupe: GroupeQuiTraduit;
  biais: Biais;
  effet: Exclude<Effet, "none">;
}

/** La version que rend un interprète de ce groupe ; `null` : il traduit tel quel. */
export function versionTraduite(groupe: GroupeQuiTraduit | null, genre: string | undefined): VersionTraduite | null {
  if (groupe === null || genre === undefined) return null;
  const effet = groupe === "merchants" ? (MARCHANDS[genre] ?? "none") : groupe === "faith" ? (FOI[genre] ?? "none") : effetSurLePouvoir(genre);
  return effet === "none" ? null : { groupe, biais: BIAIS_DU_GROUPE[groupe], effet };
}
