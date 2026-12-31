import { arrondies, somme, type CompteDeSaison } from "./comptes";
import { PART_DE_QUI_GERE, rapportAttendu } from "./deleguer";
import type { Delegue, FonctionTenue, GenreDeFonction } from "./fonction";
import type { VilleDesFonctions } from "./ville";

/**
 * V4-299 (`specs/societes.md` §12.15) — ce que montre le volet « Mes charges » :
 * quel écran pour quelle fonction, ce qui attend une décision, et la saison en
 * cours telle qu'elle finira si rien n'arrive. L'écran n'a rien à calculer, et
 * rien ici n'annonce un incident à venir. Module PUR.
 */

export const ECRANS = ["property", "trade", "people", "company", "body", "office", "house"] as const;
export type Ecran = (typeof ECRANS)[number];
const ECRAN: Readonly<Record<GenreDeFonction, Ecran>> = { household: "house", owner: "property", keeper: "trade", employer: "people", company: "company", master: "body", office: "office", lord: "office", ruler: "office" };
export const ecranDe = (t: Pick<FonctionTenue, "fonction">): Ecran => ECRAN[t.fonction.genre];

/** La même ville, où cette saison-là rien n'arrive et où la clientèle vient comme d'habitude. */
export const villeSansRisque = (v: VilleDesFonctions): VilleDesFonctions => ({ ...v, calme: true });

/** Le compte rendu par qui gère à sa place, sa part déduite, si rien ne manque dans les livres. */
export function compteConfie(c: CompteDeSaison, d: Pick<Delegue, "talent" | "consigne">): CompteDeSaison {
  const [r, m] = rapportAttendu(d);
  const recettes = arrondies(c.recettes.map((l) => ({ ...l, cp: l.cp * r })));
  const touche = somme(recettes);
  const couts = arrondies([...c.couts.map((l) => ({ ...l, cp: l.cp * m })), { quoi: "managed", cp: touche * PART_DE_QUI_GERE }]);
  return { ...c, recettes, couts, soldeCp: touche - somme(couts) };
}

export const RAISONS_DE_VOIR = ["taken", "missing", "due", "rent_due", "squatters", "claims", "anger"] as const;
export type RaisonDeVoir = (typeof RAISONS_DE_VOIR)[number];

/** Ce qui attend une décision de qui la tient. Ce qui manque sans qu'on le sache ne se dit pas (règle 5). */
export function aVoirDe(t: FonctionTenue, colere: boolean): RaisonDeVoir[] {
  if (t.usurpee) return ["taken"];
  const oui: Readonly<Record<Exclude<RaisonDeVoir, "taken">, boolean>> = {
    missing: Boolean(t.delegue?.su && t.delegue.pris),
    due: t.duCp > 0,
    rent_due: (t.locataire?.duCp ?? 0) > 0,
    squatters: t.occupee === true,
    claims: t.employes?.some((e) => e.demande) ?? false,
    anger: colere,
  };
  return RAISONS_DE_VOIR.filter((r) => r !== "taken" && oui[r]);
}
