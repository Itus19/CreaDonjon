import { z } from "zod";

/**
 * V3.2-193 (spec §7.2) — le résumé compact de l'histoire simulée, gardé dans
 * le bloc `generated_world` (MJ seulement). En tableaux plutôt qu'en objets,
 * pour tenir en peu d'octets : chaque partie copie son monde (ADR 0126). Le
 * détail complet n'est pas stocké : il se recalcule depuis la graine.
 *
 * Les positions de chaque tuple sont nommées dans les types ci-dessous ; le
 * code qui les lit passe par ces noms (`villeDuResume`, `etatDuResume`).
 */

const zId = z.string().min(1).max(120);
const zAnnee = z.number().int();

/** `[année, État]` : un maître successif ; `null` : la ville est libre. */
const zMaitre = z.tuple([zAnnee, zId.nullable()]);

/**
 * Les genres de fléau, par leur rang : le résumé écrit le rang, pas le nom,
 * pour peser moins (V3.2-193 : 110 Ko de fléaux sur 229 avec les noms, pour
 * Anteau à 2 000 ans). Un genre nouveau s'ajoute à la fin, jamais au milieu.
 */
export const GENRES_DE_FLEAU = ["epidemic", "famine", "flood", "storm", "earthquake", "fire", "locusts", "eruption", "ruin"] as const;

/**
 * Une ville qui a existé : `[ville, fondation, maîtres successifs, population
 * la plus haute, son année, abandon, refondation, fléaux (à plat : année,
 * rang dans `GENRES_DE_FLEAU`, année, rang…, les huit plus graves, sans
 * doublon), peuples au présent ([peuple, part], dès 5 %)]`.
 */
export const zResumeVille = z.tuple([
  zId,
  zAnnee.nullable(),
  z.array(zMaitre).max(400),
  z.number().int().nonnegative(),
  zAnnee.nullable(),
  zAnnee.nullable(),
  zAnnee.nullable(),
  z.array(z.number().int()).max(16),
  z.array(z.tuple([zId, z.number().min(0).max(1)])).max(20),
]);

/**
 * Un État, présent ou disparu : `[État, nom, naissance, mort, cause,
 * capitales successives ([année, ville]), plus grande étendue ([année,
 * villes]), villes à son sommet (seulement pour un royaume disparu)]`.
 */
export const zResumeEtat = z.tuple([
  zId,
  z.string().min(1).max(160),
  zAnnee.nullable(),
  zAnnee.nullable(),
  z.string().max(40).nullable(),
  z.array(z.tuple([zAnnee, zId])).max(200),
  z.tuple([zAnnee.nullable(), z.number().int().nonnegative()]),
  z.array(zId).max(2_000),
]);

/**
 * Une ruine au présent : `[ville, nom, emplacement ([ville de la carte la
 * plus proche, km], `null` pour une ville de la carte), fondation, abandon,
 * cause, dernier maître]`.
 */
export const zResumeRuine = z.tuple([
  zId,
  z.string().min(1).max(120),
  z.tuple([zId, z.number().nonnegative()]).nullable(),
  zAnnee.nullable(),
  zAnnee,
  z.string().max(40).nullable(),
  zId.nullable(),
]);

/** Une rancune d'État au présent (V3.2-191) : `[qui la garde, contre qui, la ville en cause ou null, poids, l'événement qui l'a fait naître]`. */
export const zResumeRancune = z.tuple([zId, zId, zId.nullable(), z.number().nonnegative(), z.string().max(200)]);

/**
 * V3.2-195 (spec §7.5) — le présent d'une ville que l'histoire a frappée
 * récemment : `[ville, famine ([début, fin ou null si elle dure, force de 0
 * à 1, événement]) ou null, épidémie ([début, fin ou null, événement]) ou
 * null, réfugiés arrivés depuis dix ans]`. Une ville épargnée n'y est pas.
 */
const zFleauPresent = z.tuple([zAnnee, zAnnee.nullable(), z.number().min(0).max(1), z.string().max(200)]);
const zEpidemiePresente = z.tuple([zAnnee, zAnnee.nullable(), z.string().max(200)]);
export const zPresentVille = z.tuple([zId, zFleauPresent.nullable(), zEpidemiePresente.nullable(), z.number().int().nonnegative()]);

/** V3.2-195 — un État vivant au présent : `[État, stabilité de 0 à 1, la guerre qu'il mène (événement) ou null]`. */
export const zPresentEtat = z.tuple([zId, z.number().min(0).max(1), z.string().max(400).nullable()]);

/** V3.2-195 — une région au présent : `[région, écart de température de l'année en °C, sécheresse en cours (0 ou 1)]`. */
export const zPresentRegion = z.tuple([zId, z.number(), z.union([z.literal(0), z.literal(1)])]);

export const zHistoryPresent = z.object({
  towns: z.array(zPresentVille).max(5_000),
  states: z.array(zPresentEtat).max(2_000),
  regions: z.array(zPresentRegion).max(5_000),
});
export type HistoryPresent = z.infer<typeof zHistoryPresent>;

export const zHistorySummary = z.object({
  __v: z.literal(1),
  startYear: zAnnee,
  presentYear: zAnnee,
  climate: z.object({ globalAnomalyC: z.number(), centuryTrendC: z.number() }),
  towns: z.array(zResumeVille).max(5_000),
  states: z.array(zResumeEtat).max(2_000),
  ruins: z.array(zResumeRuine).max(5_000),
  grudges: z.array(zResumeRancune).max(5_000),
  /** V3.2-195 — absent d'un résumé écrit avant ce ticket : le jeu garde alors son comportement d'avant. */
  present: zHistoryPresent.optional(),
});
export type HistorySummary = z.infer<typeof zHistorySummary>;
export type ResumeVille = z.infer<typeof zResumeVille>;
export type ResumeEtat = z.infer<typeof zResumeEtat>;

/** Une ville du résumé, par ses noms. */
export function villeDuResume(v: ResumeVille) {
  const [siteId, foundedYear, masters, peakPopulation, peakYear, ruinedYear, refoundedYear, scourges, peoples] = v;
  const fleaux: Array<{ year: number; kind: string }> = [];
  for (let k = 0; k + 1 < scourges.length; k += 2) fleaux.push({ year: scourges[k], kind: GENRES_DE_FLEAU[scourges[k + 1]] ?? "inconnu" });
  return { siteId, foundedYear, masters, peakPopulation, peakYear, ruinedYear, refoundedYear, scourges: fleaux, peoples };
}

/** Un État du résumé, par ses noms. */
export function etatDuResume(e: ResumeEtat) {
  const [stateId, name, bornYear, endYear, endCause, capitals, peak, peakSiteIds] = e;
  return { stateId, name, bornYear, endYear, endCause, capitals, peakYear: peak[0], peakTowns: peak[1], peakSiteIds };
}
