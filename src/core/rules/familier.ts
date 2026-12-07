import type { CampsDuCombat } from "./combatCamps";

/**
 * V3.2-220 — Appel de familier (SRD 2024), compagnon complet (décision de
 * l'auteur, 7 décembre) : la forme et le type se lisent dans la phrase du
 * joueur, le familier suit le personnage, aide en combat sans attaquer,
 * disparaît à 0 PV, et sert d'éclaireur dans une pièce voisine : il y file,
 * le moteur dit ce qu'il perçoit, et il revient dans le même tour. Pur.
 */

function sansAccents(texte: string): string {
  return texte.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/** Les formes du SRD 2024 (« Find Familiar »), la clé de la fiche de créature et ses mots français. */
export const FORMES_DU_FAMILIER: readonly { key: string; nom: string; mots: readonly string[] }[] = [
  { key: "owl", nom: "Chouette", mots: ["chouette", "hibou"] },
  { key: "bat", nom: "Chauve-souris", mots: ["chauve-souris", "chauve souris"] },
  { key: "cat", nom: "Chat", mots: ["chat", "chatte"] },
  { key: "frog", nom: "Grenouille", mots: ["grenouille", "crapaud"] },
  { key: "hawk", nom: "Faucon", mots: ["faucon", "epervier"] },
  { key: "lizard", nom: "Lézard", mots: ["lezard"] },
  { key: "octopus", nom: "Pieuvre", mots: ["pieuvre", "poulpe"] },
  { key: "rat", nom: "Rat", mots: ["rat"] },
  { key: "raven", nom: "Corbeau", mots: ["corbeau", "corneille"] },
  { key: "spider", nom: "Araignée", mots: ["araignee"] },
  { key: "weasel", nom: "Belette", mots: ["belette", "furet"] },
];

export type TypeDeFamilier = "celestial" | "fey" | "fiend";

export const TYPES_DE_FAMILIER: Readonly<Record<TypeDeFamilier, string>> = { celestial: "Céleste", fey: "Fée", fiend: "Fiélon" };

/** La forme nommée dans la phrase ; une chouette quand rien n'est dit (le familier le plus courant). */
export function formeDemandee(texte: string): (typeof FORMES_DU_FAMILIER)[number] {
  const t = sansAccents(texte);
  return FORMES_DU_FAMILIER.find((f) => f.mots.some((m) => new RegExp(`\\b${m}s?\\b`).test(t))) ?? FORMES_DU_FAMILIER[0]!;
}

/** Le type nommé dans la phrase (« céleste », « fée », « fiélon », « démoniaque ») ; une fée par défaut. */
export function typeDemande(texte: string): TypeDeFamilier {
  const t = sansAccents(texte);
  if (/\bcelest/.test(t)) return "celestial";
  if (/\bfielon|\bdemoniaque|\binfernal/.test(t)) return "fiend";
  return "fey";
}

/** La clé du sort, telle que le SRD la donne. */
export const APPEL_DE_FAMILIER = "find-familiar";

/**
 * « J'envoie mon familier dans la cuisine », « mon corbeau va voir la cave »,
 * « je regarde par les yeux de ma chouette » : la pièce visée (texte libre,
 * rapproché des pièces voisines par `pieceVisee`), ou `""` pour regarder là
 * où il se trouve déjà. `null` : la phrase ne parle pas d'éclairer.
 */
export function eclaireurDemande(texte: string, motsDuFamilier: readonly string[]): string | null {
  const t = sansAccents(texte);
  const qui = ["familier", ...motsDuFamilier.map(sansAccents)].join("|");
  const cible = (morceau: string) => /(?:dans|vers|jusqu'?a|explorer|voir) (?:la |le |l'|les )?([^.,!?]+)/.exec(morceau)?.[1]?.trim() ?? null;
  if (new RegExp(`(?:par|a travers) les (?:yeux|sens) d[eu] (?:mon |ma )?(?:${qui})`).test(t)) return cible(t.replace(/(?:par|a travers) les (?:yeux|sens) d[eu] (?:mon |ma )?\S+/, "")) ?? "";
  const envoi = new RegExp(`(?:envoie|lache|fais (?:aller|voler|entrer)) (?:mon |ma )?(?:${qui})\\b(.*)`).exec(t);
  if (envoi) return cible(envoi[1] ?? "");
  const va = new RegExp(`(?:mon|ma) (?:${qui}) (?:va|part|vole|file|entre)\\b(.*)`).exec(t);
  return va ? cible(va[1] ?? "") : null;
}

/** La pièce voisine que désigne le texte, par son nom (sans accents ni casse) ; `null` si aucune ne correspond. */
export function pieceVisee(demande: string, pieces: readonly string[]): string | null {
  const d = sansAccents(demande);
  if (d === "") return null;
  return pieces.find((p) => sansAccents(p) === d) ?? pieces.find((p) => d.includes(sansAccents(p)) || sansAccents(p).includes(d)) ?? null;
}

/** Ce que le familier perçoit dans la pièce : les noms tels que la personne qui joue les connaît. */
export function faitDEclaireur(p: { familier: string; piece: string; vus: readonly string[] }): string {
  if (p.vus.length === 0) return `Par les sens de ${p.familier}, tu perçois ${p.piece} : personne n'y est.`;
  return `Par les sens de ${p.familier}, tu perçois ${p.piece} : ${p.vus.join(", ")}.`;
}

/** Le familier suit le personnage d'une pièce ou d'un lieu à l'autre, sauf s'il a disparu (0 PV). */
export function suiveursAvecFamilier(suiveurs: readonly string[], familier: { entityId: string; absent?: boolean } | undefined): string[] {
  if (!familier || familier.absent) return [...suiveurs];
  return suiveurs.includes(familier.entityId) ? [...suiveurs] : [...suiveurs, familier.entityId];
}

/** En combat, le familier ne peut pas attaquer : il prend l'action Aider au profit de son maître. */
export function faitDAide(familier: string, maitre: string): string {
  return `${familier} prend l'action Aider : ${maitre} a l'avantage à sa prochaine attaque.`;
}

/**
 * À l'ouverture d'un combat, le familier présent entre dans le camp de son
 * maître, quoi que disent ses liens (il n'en a pas) : il n'est ni dehors, ni
 * « plus tard ». Un familier dont le maître n'est pas au combat n'y entre pas.
 */
export function rangerLesFamiliers(camps: CampsDuCombat, familiers: readonly { familierId: string; maitreId: string }[]): CampsDuCombat {
  let { agresseurs, defenseurs, horsCombat, plusTard } = camps;
  for (const { familierId, maitreId } of familiers) {
    const camp = agresseurs.includes(maitreId) ? "agresseurs" : defenseurs.includes(maitreId) ? "defenseurs" : null;
    if (camp === null || maitreId === familierId) continue;
    agresseurs = agresseurs.filter((id) => id !== familierId);
    defenseurs = defenseurs.filter((id) => id !== familierId);
    horsCombat = horsCombat.filter((h) => h.id !== familierId);
    plusTard = plusTard.filter((id) => id !== familierId);
    if (camp === "agresseurs") agresseurs = [...agresseurs, familierId];
    else defenseurs = [...defenseurs, familierId];
  }
  return { agresseurs, defenseurs, horsCombat, plusTard };
}
