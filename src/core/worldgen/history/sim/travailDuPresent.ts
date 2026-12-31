import { formeDeSociete } from "../../groupes";
import { BONDS, ENTRIES, OWNERS, regimeDeTravail, SECTEURS, WAGE_SETTERS } from "../../travail";
import type { WorldSimState } from "./etat";
import { formeLueDansLHistoire } from "./formeLue";
import type { MondeSim } from "./monde";
import { villeDuTravailDeLHistoire } from "./travail";

/**
 * V4-334 — au présent, comment on travaille dans chaque ville : `[ville, cinq
 * chiffres par secteur]` (le secteur, qui possède, le lien, qui fixe le prix,
 * qui a le droit d'exercer, en rangs), le secteur qui pèse le plus d'abord. La
 * page ne peut pas le redire seule : elle ne connaît ni ce que la terre porte,
 * ni les bras perdus depuis dix ans.
 */
export function travailDuPresent(state: WorldSimState, monde: MondeSim): [string, string][] {
  return monde.siteIds.flatMap((id, i): [string, string][] => {
    if (!state.sites[i]!.founded) return [];
    const v = formeLueDansLHistoire(state, monde, i, false);
    const t = villeDuTravailDeLHistoire(state, monde, i, v, formeDeSociete(v));
    if (t === null) return [];
    const secteurs = SECTEURS.filter((s) => t.poids[s] > 0).sort((a, b) => t.poids[b] - t.poids[a]);
    return [[id, secteurs.map((s) => ((r) => `${SECTEURS.indexOf(s)}${OWNERS.indexOf(r.owner)}${BONDS.indexOf(r.bond)}${WAGE_SETTERS.indexOf(r.wage_setter)}${ENTRIES.indexOf(r.entry)}`)(regimeDeTravail(t, s))).join("")]];
  });
}
