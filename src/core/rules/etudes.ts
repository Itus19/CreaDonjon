import { estGarde, SECTEUR_DU_SAVOIR, SAVOIRS, type Keeper, type Savoir } from "../worldgen/savoirs";
import type { Secteur } from "../worldgen/travail";
import type { Etudes, LangueEcrite, Lecon, QuiEnseigne } from "./etudesEtat";

/**
 * V4-345 (`specs/societes.md` §8.8) — apprendre ce qu'une ville sait : qui
 * l'enseigne et à qui, en combien de temps, à quel prix ; lire un livre ancien ;
 * porter un savoir ailleurs. Les mêmes règles pour le personnage et pour un PNJ.
 *
 * Le SRD ne donne ni durée ni prix à un apprentissage : les nombres d'ici sont
 * des choix maison. Ce qu'on y gagne se lit sur les règles : une maîtrise
 * d'outil, une langue. L'état va dans la scène : « Annuler ce tour » le défait.
 * Module PUR.
 */

/** Un métier ou une langue s'apprend en dix semaines de cinq jours. */
export const JOURS_D_UN_SAVOIR = 50;
export const JOURS_D_UNE_LANGUE = 50;
/** Ce que coûte une journée de leçon, en journées de train de vie modeste. Les voisins et les siens n'en demandent rien. */
const PRIX_EN_JOURNEES: Readonly<Record<QuiEnseigne, number>> = { guild: 1, temple: 1, people: 0, master: 1, school: 2, neighbours: 0 };
/** Ce qu'une ville donne à qui lui apporte un savoir : tant de journées d'une personne de métier ; le double s'il était gardé ailleurs. */
const JOURS_DE_LA_PRIME = 50;
/** Rendre un livre dans une autre langue : tant de journées d'un scribe. */
export const JOURS_DU_SCRIBE = 5;
/** Ce qu'une ville qui lit donne d'un livre ancien, lu ou non : tant de journées d'un scribe. */
export const JOURS_D_UN_LIVRE = 20;
/** La chance, en centièmes, que ceux qui gardaient un savoir apprennent qui l'a livré. */
const S_EBRUITE = 60;

/** L'outil du SRD dont on gagne la maîtrise avec le savoir. Absent : on en gagne le savoir seul, à porter ailleurs. Choix maison. */
export const OUTIL_DU_SAVOIR: Readonly<Partial<Record<Savoir, string>>> = {
  medicine: "herbalism-kit",
  sturdy_building: "masons-tools",
  fortification: "masons-tools",
  road_building: "masons-tools",
  terraces: "masons-tools",
  new_trades: "tinkers-tools",
  shipwrights: "carpenters-tools",
  fine_metal: "smiths-tools",
  writing: "calligraphers-supplies",
  accounts: "calligraphers-supplies",
};
/** Ces savoirs sont ceux de mages : on en apprend l'usage, jamais le sort. */
export const DE_LA_MAGIE: ReadonlySet<Savoir> = new Set(["healing_circle", "conjured_bread", "called_rain", "magic_school"]);

// ——— Qui enseigne ———————————————————————————————————————————————————————————

/** Ce que la personne est ici. */
export interface QuiApprend {
  /** Les secteurs dont la guilde l'a reçue, ou dont elle a le permis. */
  recu: ReadonlySet<Secteur>;
  /** Elle est de la commune, ou d'une maison d'ici. */
  desNotres: boolean;
  /** Elle est du temple : clerc, ou d'une foi qu'on suit ici et qui en connaît les rites. */
  duTemple: boolean;
}

export interface Enseignant {
  par: QuiEnseigne;
  /** Pourquoi il ne prend pas cette personne ; `null` : il la prend. */
  refus: "guild" | "temple" | "people" | null;
}

const DU_KEEPER: Readonly<Record<Exclude<Keeper, "state">, QuiEnseigne>> = { guild_secret: "guild", clergy: "temple", people: "people", trade: "master", everyone: "neighbours" };

/** Qui peut enseigner ce savoir ici, d'après qui le tient ; personne pour un savoir d'État, qui ne se donne que par un pacte. */
export function enseignantsDe(v: { keeper: Keeper; ecole: boolean }, savoir: Savoir, qui: QuiApprend): Enseignant[] {
  if (v.keeper === "state") return [];
  const secteur = SECTEUR_DU_SAVOIR[savoir];
  const par = DU_KEEPER[v.keeper];
  const refus = par === "guild" && !(secteur && qui.recu.has(secteur)) ? "guild" : par === "temple" && !qui.duTemple ? "temple" : par === "people" && !qui.desNotres ? "people" : null;
  return [{ par, refus }, ...(v.ecole && !estGarde(v.keeper) ? [{ par: "school" as const, refus: null }] : [])];
}

export const prixDeLaLecon = (par: QuiEnseigne, modesteCp: number): number => PRIX_EN_JOURNEES[par] * modesteCp;

// ——— La leçon, jour après jour ————————————————————————————————————————————————

export const nouvellesEtudes = (jour: number): Etudes => ({ jour, savoirs: [], langues: [], outils: [], portes: [] });
const sansLecon = ({ lecon: _finie, ...reste }: Etudes): Etudes => (void _finie, reste);

export const commencer = (e: Etudes, lecon: Omit<Lecon, "faits">): Etudes => ({ ...e, lecon: { ...lecon, faits: 0 } });
export const abandonner = sansLecon;

export type SuiteDeLaLecon = { quoi: "avance"; jours: number; reste: number; cp: number } | { quoi: "bourse"; prixCp: number } | { quoi: "appris"; lecon: Lecon; cp: number; outil: string | null };

/**
 * Les minuits passés depuis le dernier compte : une journée de leçon par nuit
 * passée dans la ville, tant que la bourse la paie. `pris` : il devait ses
 * journées ailleurs. Rien ne se perd à s'absenter, rien n'avance non plus.
 */
export function passerLesLecons(e: Etudes, p: { jour: number; cityId: string | null; pris: boolean; bourseCp: number }): { etudes: Etudes; payeCp: number; suite: SuiteDeLaLecon | null } {
  const nuits = p.jour - e.jour;
  const compte: Etudes = { ...e, jour: Math.max(e.jour, p.jour) };
  const l = e.lecon;
  if (!l || nuits <= 0 || p.cityId !== l.cityId || p.pris) return { etudes: compte, payeCp: 0, suite: null };
  const voulu = Math.min(nuits, l.jours - l.faits);
  const jours = l.prixCp === 0 ? voulu : Math.min(voulu, Math.floor(p.bourseCp / l.prixCp));
  if (jours === 0) return { etudes: compte, payeCp: 0, suite: { quoi: "bourse", prixCp: l.prixCp } };
  const cp = jours * l.prixCp;
  const faits = l.faits + jours;
  if (faits < l.jours) return { etudes: { ...compte, lecon: { ...l, faits } }, payeCp: cp, suite: { quoi: "avance", jours, reste: l.jours - faits, cp } };
  const { etudes, outil } = retenir(sansLecon(compte), { ...l, faits }, p.jour);
  return { etudes, payeCp: cp, suite: { quoi: "appris", lecon: { ...l, faits }, cp, outil } };
}

function retenir(e: Etudes, l: Lecon, jour: number): { etudes: Etudes; outil: string | null } {
  if (l.quoi.genre === "langue") return { etudes: apprendreLaLangue(e, l.quoi.langue), outil: null };
  const { savoir, garde } = l.quoi;
  const outil = OUTIL_DU_SAVOIR[savoir] ?? null;
  const neuf = outil !== null && !e.outils.includes(outil);
  return { etudes: { ...apprendreLeSavoir(e, { savoir, garde, jour, cityId: l.cityId }), ...(neuf ? { outils: [...e.outils, outil] } : {}) }, outil };
}

export const apprendreLeSavoir = (e: Etudes, s: Etudes["savoirs"][number]): Etudes => (e.savoirs.some((x) => x.savoir === s.savoir) ? e : { ...e, savoirs: [...e.savoirs, s] });
const apprendreLaLangue = (e: Etudes, l: LangueEcrite): Etudes => (e.langues.some((x) => x.key === l.key) ? e : { ...e, langues: [...e.langues, l] });

// ——— Lire ———————————————————————————————————————————————————————————————————

/** Sait-il lire ce livre ? Une langue apprise, celle qu'on parle ici tous les jours, ou un sort qui fait tout comprendre. */
export const saitLire = (e: Etudes | undefined, langue: LangueEcrite, p: { peupleDIci: string | null; comprendTout: boolean }): boolean =>
  p.comprendTout || p.peupleDIci === langue.key || (e?.langues.some((x) => x.key === langue.key) ?? false);

// ——— Porter un savoir ————————————————————————————————————————————————————————

/** Ce que la ville donne en échange. `gageCp` : la journée d'une personne de métier d'ici. */
export const primeDuSavoir = (gageCp: number, garde: boolean): number => gageCp * JOURS_DE_LA_PRIME * (garde ? 2 : 1);
/** Ceux qui le gardaient l'apprennent-ils ? `tirage` : de 0 à 99, à graine fixe. */
export const lApprennent = (garde: boolean, tirage: number): boolean => garde && tirage < S_EBRUITE;

// ——— Ce que dit la personne qui joue ——————————————————————————————————————————

export type ParoleDuSavoir = "demande" | "apprendre" | "arreter" | "lire" | "scribe" | "porter" | "remettre" | "vendre";
const simple = (t: string) => t.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().replace(/[’`]/g, "'");

const LIVRE = "(?:livre|traite|grimoire|manuscrit|codex)";
const PAROLES: readonly (readonly [ParoleDuSavoir, RegExp])[] = [
  ["vendre", new RegExp(`\\b(?:vend\\w*|ced\\w*) (?:le |ce |mon |un )${LIVRE}\\b`)],
  ["remettre", new RegExp(`\\b(?:remet\\w*|confi\\w*|laiss\\w*) (?:le |ce |mon |un )${LIVRE}\\b.{0,60}\\b(?:gens|ville|maitres|ecole|temple|guilde)\\b`)],
  ["porter", /\b(?:(?:enseigne|transmets|apprends) (?:aux (?:gens|maitres)|a la ville)|partage\w* (?:mon|ce) savoir)\b/],
  ["scribe", new RegExp(`\\b(?:(?:traduire|dechiffrer) (?:le |ce |mon )?${LIVRE}|(?:pai|paye|engag)\\w* (?:un |une |le |la )?scribe|lire (?:le |ce |mon )?${LIVRE}\\b.{0,40}\\b(?:a|au|par|chez) (?:un |une |le |la )?scribe|scribe de (?:me )?(?:lire|traduire|dechiffrer) (?:le |ce |mon )?${LIVRE})\\b`)],
  ["lire", new RegExp(`\\b(?:lis|lire|ouvre|parcours|etudie|feuillette)\\b (?:le |ce |mon |un )${LIVRE}\\b`)],
  ["arreter", /\b(?:abandonn\w*|arret\w*|laiss\w*|quitt\w*) (?:mon |mes |cet? |ces )(?:apprentissage|lecons?|etudes?)\b/],
  ["apprendre", /\b(?:me mets? en apprentissage|entre en apprentissage|prends? des lecons|suis (?:les|des) lecons|apprends? (?:le|la|les|l')|(?:veux|voudrais|souhaite) apprendre (?:le |la |les |l'))/],
  ["demande", /\b(?:qui (?:enseigne|peut m'(?:apprendre|enseigner))|(?:que|qu'est-ce qu'on|qu'est-ce que je) peu\w*(?:-on|-je)? apprendre|ou apprendre|ce qu'on sait faire ici|quels? savoirs?)\b/],
];
/** Ce que la phrase dit de ce qu'il apprend ou de ce qu'il sait ; `null` : rien. */
export function paroleDuSavoir(texte: string): ParoleDuSavoir | null {
  const t = simple(texte);
  return PAROLES.find(([, r]) => r.test(t))?.[0] ?? null;
}

const MOTS: Readonly<Record<Savoir, RegExp>> = {
  medicine: /\b(?:medecine|soigner)\b/,
  crop_rotation: /\b(?:rotation|assolement|cultures)\b/,
  irrigation: /\b(?:canaux|citernes|irrigation)\b/,
  sturdy_building: /\bbatir\b/,
  fortification: /\bremparts?\b/,
  new_trades: /\bmetiers nouveaux\b/,
  terraces: /\bterrasses?\b/,
  healing_circle: /\bcercle de guerison\b/,
  conjured_bread: /\bpain de magie\b/,
  called_rain: /\bpluies?\b/,
  magic_school: /\becole de magie\b/,
  shipwrights: /\b(?:charpente\w* (?:de marine|navale)|charpentiers? de marine|navires?|bateaux?)\b/,
  fine_metal: /\b(?:beau metal|acier)\b/,
  writing: /\b(?:l'ecrit|ecriture|lettres)\b/,
  accounts: /\bcomptes\b/,
  road_building: /\broutes?\b/,
};
/** Les savoirs que la phrase nomme, dans l'ordre de la liste. */
export const savoirsNommes = (texte: string): Savoir[] => SAVOIRS.filter((s) => MOTS[s].test(simple(texte)));
/** La phrase parle-t-elle d'une langue ? */
export const parleDUneLangue = (texte: string): boolean => /\blangue\b/.test(simple(texte));
/** Passe-t-il par l'école, plutôt que par qui tient le savoir ? */
export const parLEcole = (texte: string): boolean => /\bal? ?l'ecole\b|\blecons de l'ecole\b/.test(simple(texte));
