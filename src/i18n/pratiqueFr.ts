import type { ProvenanceDHeures } from "@/src/core/rules/pratique";

/** V5-27 — la fiche sans classe, en français. Une famille que le ruleset invente garde son nom. */
const FAMILLE_FR: Readonly<Record<string, string>> = {
  fond: "Fond", "armes-melee": "Armes de mêlée", "armes-distance": "Armes à distance", corps: "Corps", sens: "Sens", parole: "Parole",
  savoirs: "Savoirs", metiers: "Métiers", canalisation: "Canalisation", "magie-elements": "Éléments", "magie-intentions": "Intentions", langues: "Langues",
};
export const familleFr = (cle: string): string => FAMILLE_FR[cle] ?? (cle.charAt(0).toUpperCase() + cle.slice(1)).replaceAll("-", " ");

export const PROVENANCE_FR: Readonly<Record<ProvenanceDHeures, string>> = {
  stake: "en s'en servant", near: "de justesse, en s'en servant", teacher: "auprès de quelqu'un qui enseigne", book: "dans un livre", alone: "en s'exerçant à part soi", gm: "accordées par le MJ",
};

/** 7,5 h ; 1 240 h ; 12 millions d'heures ne servent à personne : « 12 000 000 h ». */
export const heuresFr = (h: number): string => `${h.toLocaleString("fr-FR", { maximumFractionDigits: h < 100 ? 1 : 0 })} h`;

const CATEGORIE_DE_DON_FR: Readonly<Record<string, string>> = { apprendre: "Apprendre", corps: "Corps", "esprit-et-presence": "Esprit et présence", magie: "Magie", "liens-et-passe": "Liens et passé" };
/** V5-26 — le rayon d'un don ou d'une tare ; celui qu'un ruleset invente garde son nom. */
export const categorieDeDonFr = (cle: string): string => CATEGORIE_DE_DON_FR[cle] ?? familleFr(cle);
