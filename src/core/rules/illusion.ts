import { z } from "zod";

/**
 * V4-116 (brique G2, `docs/briques-de-regles.md`) — l'illusion à percer :
 * une image ou un son posé dans la scène (Illusion mineure, Image silencieuse,
 * Image majeure), avec le DD de sauvegarde des sorts de qui l'a créée.
 * Fonctions PURES ; les dés viennent du serveur (règle 8).
 *
 * SRD 5.2.1 : une créature qui entreprend l'action Étude pour examiner
 * l'illusion la perce sur un test d'Intelligence (Investigation) contre ce DD ;
 * toute interaction physique avec une image la perce, car elle n'est pas
 * tangible. Qui l'a percée voit à travers (Image silencieuse) ou la perçoit
 * amoindrie (Illusion mineure).
 *
 * Règle 5 : ce que perçoit une créature (`ceQuePercoit`) ne dit jamais
 * « illusion » avant qu'elle l'ait percée. Seul le lanceur le sait d'emblée.
 */

/** Le sens d'une illusion ; `image_or_sound` (Illusion mineure) : la brique laisse le choix, la phrase le fait. */
export const SENS_D_ILLUSION = ["image", "sound", "image_sound", "image_or_sound"] as const;
export type SensDIllusion = (typeof SENS_D_ILLUSION)[number];
/** Le sens d'une illusion posée : le choix est fait. */
export const SENS_POSES = ["image", "sound", "image_sound"] as const;

export const zIllusion = z.object({
  id: z.string().min(1).max(80),
  lanceurId: z.string().min(1),
  /** Le sort qui la tient (pour la concentration et la relance d'Illusion mineure). */
  sortCle: z.string().min(1).max(80),
  sortNom: z.string().min(1).max(80),
  /** Ce qu'elle représente, dans les mots de qui l'a créée (« un mur de pierre », « des pas dans le couloir »). */
  apparence: z.string().min(1).max(200),
  sens: z.enum(SENS_POSES),
  /** Le côté du Cube qu'elle occupe au plus, en mètres. */
  tailleM: z.number().positive().max(60),
  dd: z.number().int().min(1).max(40),
  locationId: z.string().min(1).max(64),
  piece: z.string().min(1).max(80).nullable(),
  /** Fin, en minutes absolues (`minutesAbsolues`). */
  jusquA: z.number().int().nonnegative(),
  concentration: z.boolean(),
  /** Percée : on voit à travers (Image silencieuse) ; sinon on la perçoit amoindrie (Illusion mineure). */
  transparenteUneFoisPercee: z.boolean(),
  /** Qui l'a percée. */
  percee: z.array(z.string().min(1)).max(60),
  /** Qui l'a déjà examinée (une Étude par créature, pour un PNJ que le moteur fait examiner). */
  examinee: z.array(z.string().min(1)).max(60),
  /** V4-196 : une mimique sous sa forme d'objet (Engluage) : qui la touche lui adhère, Agrippé avec ce DD d'évasion. */
  engluage: z.number().int().min(1).max(30).optional(),
  /**
   * V4-198 : l'appât d'un PNJ hostile (un bruit d'Illusion mineure) ; `vers` : la pièce voisine d'où vient la voix,
   * où il attend caché (le suivre y emmène le personnage), `null` : la pièce même.
   */
  appat: z.object({ vers: z.object({ name: z.string().min(1).max(80), description: z.string().max(600) }).nullable() }).optional(),
});
export type Illusion = z.infer<typeof zIllusion>;

export const ILLUSIONS_GARDEES = 12;

/** L'effet `create_illusion` tel que l'exécuteur le rend. */
export interface EffetDIllusion {
  sense: SensDIllusion;
  size_m: number;
  dc: number;
  see_through: boolean;
}

/**
 * Poser une illusion. Le même lanceur qui relance le même sort remplace la
 * précédente (Illusion mineure : « L'illusion prend fin si vous relancez ce
 * sort » ; Image silencieuse : la concentration ne tient qu'un sort).
 */
export function poserIllusion(illusions: readonly Illusion[] | undefined, nouvelle: Illusion): Illusion[] {
  const autres = (illusions ?? []).filter((i) => !(i.lanceurId === nouvelle.lanceurId && i.sortCle === nouvelle.sortCle));
  return [...autres.slice(Math.max(0, autres.length - (ILLUSIONS_GARDEES - 1))), nouvelle];
}

/** Les illusions qui tiennent encore à ce moment (la concentration rompue se retire à part : `illusionsSansConcentration`). */
export function illusionsQuiTiennent(illusions: readonly Illusion[] | undefined, maintenant: number): Illusion[] {
  return (illusions ?? []).filter((i) => maintenant < i.jusquA);
}

/** Retire les illusions tenues par concentration d'un lanceur qui ne se concentre plus sur ce sort. */
export function illusionsSansConcentration(illusions: readonly Illusion[] | undefined, lanceurId: string, sortConcentre: string | null): Illusion[] {
  return (illusions ?? []).filter((i) => !(i.concentration && i.lanceurId === lanceurId && i.sortCle !== sortConcentre));
}

/** L'illusion trompe-t-elle cette créature ? Le lanceur n'est jamais trompé ; qui l'a percée non plus. */
export function trompe(illusion: Illusion, quiId: string): boolean {
  return quiId !== illusion.lanceurId && !illusion.percee.includes(quiId);
}

/** Une Étude : un test d'Intelligence (Investigation) lancé par le serveur, contre le DD de l'illusion. */
export function examinerIllusion(illusion: Illusion, quiId: string, totalInvestigation: number): { illusion: Illusion; percee: boolean } {
  const examinee = illusion.examinee.includes(quiId) ? illusion.examinee : [...illusion.examinee, quiId];
  if (!trompe(illusion, quiId)) return { illusion: { ...illusion, examinee }, percee: true };
  const percee = totalInvestigation >= illusion.dd;
  return { illusion: { ...illusion, examinee, percee: percee ? [...illusion.percee, quiId] : illusion.percee }, percee };
}

/** Une interaction physique : une image la perce aussitôt (rien n'est tangible) ; un son seul ne se touche pas. */
export function toucherIllusion(illusion: Illusion, quiId: string): { illusion: Illusion; percee: boolean } {
  if (illusion.sens === "sound") return { illusion, percee: !trompe(illusion, quiId) };
  if (!trompe(illusion, quiId)) return { illusion, percee: true };
  return { illusion: { ...illusion, percee: [...illusion.percee, quiId] }, percee: true };
}

/**
 * Ce que perçoit une créature (règle 5) : l'apparence seule tant qu'elle est
 * trompée ; percée, elle sait que c'est une illusion et voit à travers (ou la
 * perçoit amoindrie). Le lanceur sait toujours.
 */
export function ceQuePercoit(illusion: Illusion, quiId: string): { apparence: string; illusion: boolean; voitAuTravers: boolean } {
  if (trompe(illusion, quiId)) return { apparence: illusion.apparence, illusion: false, voitAuTravers: false };
  return { apparence: illusion.apparence, illusion: true, voitAuTravers: illusion.transparenteUneFoisPercee };
}

/**
 * Le moteur décide quels PNJ examinent l'illusion (une Étude chacun, une seule
 * fois) : ceux qui se méfient, c'est-à-dire hostiles ou en combat ; les autres
 * y croient sans y penser, comme le dit le SRD (il faut une Étude pour la percer).
 */
export function pnjQuiExaminent(illusion: Illusion, pnjs: readonly { id: string; mefiant: boolean }[]): string[] {
  return pnjs.filter((p) => p.mefiant && trompe(illusion, p.id) && !illusion.examinee.includes(p.id)).map((p) => p.id);
}

/** La phrase d'une illusion pour le récit, vue par la personne qui joue (son personnage `pcId`). Jamais « illusion » si elle est trompée. */
export function phraseDIllusionPourLeJoueur(illusion: Illusion, pcId: string): string {
  const vu = ceQuePercoit(illusion, pcId);
  const sens = illusion.sens === "sound" ? "On entend" : "On voit";
  if (!vu.illusion) return `${sens} ici : ${illusion.apparence}.`;
  if (illusion.lanceurId === pcId) return `${illusion.sortNom} tient : ${illusion.apparence} (illusion de DD ${illusion.dd}).`;
  return vu.voitAuTravers ? `${illusion.apparence} : une illusion, percée ; on voit à travers.` : `${illusion.apparence} : une illusion, percée ; elle paraît amoindrie.`;
}

/** Le mot d'une phrase qui examine (action Étudier) ou qui touche ; `null` : la phrase ne vise pas l'illusion ainsi. */
export function gesteSurIllusion(texte: string): "examiner" | "toucher" | null {
  const t = texte.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  if (/\b(touche|touches|toucher|tate|tater|traverse|traverser|passe la main|frappe|pousse)\b/.test(t)) return "toucher";
  if (/\b(examine|examiner|etudie|etudier|scrute|scruter|inspecte|inspecter|observe de pres)\b/.test(t)) return "examiner";
  return null;
}

/** Des mots trop courants pour désigner une illusion. */
const MOTS_VIDES = new Set(["les", "des", "une", "qui", "que", "sur", "dans", "par", "pour", "avec", "son", "ses", "est", "pas", "plus", "tout", "cette", "elle", "lui", "leur", "mon", "ton"]);

/** L'illusion de la scène que la phrase vise : celle dont l'apparence partage un mot (trois lettres ou plus) avec la phrase. */
export function illusionVisee(illusions: readonly Illusion[], texte: string): Illusion | null {
  const norme = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const motsDe = (s: string) => norme(s).split(/[^a-z0-9]+/).filter((m) => m.length >= 3 && !MOTS_VIDES.has(m));
  const mots = new Set(motsDe(texte));
  return illusions.find((i) => motsDe(i.apparence).some((m) => mots.has(m))) ?? (/\billusion\b/.test(norme(texte)) ? illusions[illusions.length - 1] ?? null : null);
}
