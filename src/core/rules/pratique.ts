import type { PratiqueGardee } from "../schemas/runtimeState";

/**
 * V5-20 (`specs/regles-sans-classes.md` §2.2 et §3.1, ADR 0221) — la pratique :
 * on garde des heures par compétence, le niveau s'en déduit et ne se garde
 * jamais (règle 16). Module PUR, sans hasard.
 */

/** Ce qu'une entité garde de sa pratique : ses heures, et celles déjà comptées dans la journée en cours. */
export type { PratiqueGardee };

/** La clé de pratique d'une langue du monde ; elle ne vient d'aucune fiche du ruleset. */
const LANGUE = "language:";
export const cleDeLangue = (parler: string): string => `${LANGUE}${parler}`;
export const langueDeLaCle = (cle: string): string | null => (cle.startsWith(LANGUE) ? cle.slice(LANGUE.length) : null);
/** Les heures de chaque langue, sous la clé de la langue. */
export const heuresDesLangues = (heures: Readonly<Record<string, number>>): Record<string, number> => Object.fromEntries(Object.entries(heures).flatMap(([k, h]) => (langueDeLaCle(k) !== null ? [[langueDeLaCle(k)!, h]] : [])));
/** La famille des langues, pour les dons qui aident à les apprendre. */
export const FAMILLE_DES_LANGUES = "langues";

export const HEURES_PAR_JOUR = 8;
/** La part des heures créditées qui va à la compétence de fond. */
export const PART_DU_FOND = 0.25;
export const NIVEAU_MAX_EN_SOLITAIRE = 5;
/** À cet écart du DD, un jet apprend double. */
const ECART_SERRE = 2;

/** Les heures cumulées pour atteindre un niveau : `30 × (1,5ᴺ − 1)`, arrondies à deux chiffres significatifs (480, pas 482,6). */
export function heuresPour(niveau: number): number {
  if (!(niveau > 0)) return 0;
  return niveau === Infinity ? Infinity : Number((30 * (1.5 ** niveau - 1)).toPrecision(2));
}

export function niveauDe(heures: number): number {
  if (!(heures > 0)) return 0;
  // Le logarithme place à un niveau près ; l'arrondi des seuils se règle en les relisant.
  let n = Math.max(0, Math.floor(Math.log(heures / 30 + 1) / Math.log(1.5)) - 1);
  while (heuresPour(n + 1) <= heures) n += 1;
  return n;
}

export type SourceDHeures = { kind: "teacher"; level: number } | { kind: "book"; level: number } | { kind: "stake"; near?: true } | { kind: "alone" };

/** Ce que la fiche de la compétence dit de son apprentissage : son fond, et jusqu'où un livre l'enseigne. */
export interface CompetenceApprise {
  key: string;
  trains?: string | undefined;
  bookMax?: number | undefined;
}

/** Un jet est un usage réel ; joué de justesse, il apprend double. */
export const sourceDuJet = (total: number, dc: number | null): SourceDHeures => (dc !== null && Math.abs(total - dc) <= ECART_SERRE ? { kind: "stake", near: true } : { kind: "stake" });

/** Ce que les dons et les tares d'une personne changent à l'apprentissage d'une compétence (V5-25). */
export interface PratiqueSousDons {
  /** Le multiplicateur, appliqué une seule fois, après la source. */
  facteur?: number;
  /** Ce que rend une source à cette personne ; `upTo` : jusqu'à quel niveau. */
  sources?: Partial<Record<"teacher" | "book" | "alone", { rate: number; upTo?: number | undefined }>>;
  /** Le niveau que cette compétence ne dépasse pas. */
  plafond?: number;
  heuresParJour?: number;
}

/** Ce que rend une heure de cette source, et le niveau où elle n'apprend plus rien. */
function rendement(s: SourceDHeures, c: CompetenceApprise, dons: PratiqueSousDons): { parHeure: number; plafond: number } {
  if (s.kind === "stake") return { parHeure: s.near ? 2 : 1, plafond: Infinity };
  const sien = dons.sources?.[s.kind];
  switch (s.kind) {
    case "teacher":
      return { parHeure: sien?.rate ?? 2, plafond: heuresPour(Math.min(s.level, sien?.upTo ?? Infinity)) };
    case "book":
      return { parHeure: sien?.rate ?? 1.5, plafond: heuresPour(Math.min(s.level, c.bookMax ?? Infinity, sien?.upTo ?? Infinity)) };
    case "alone":
      return { parHeure: sien?.rate ?? 0.5, plafond: heuresPour(sien?.upTo ?? NIVEAU_MAX_EN_SOLITAIRE) };
  }
}

/** Au centième d'heure : les quarts et les demis tombent juste, les additions ne dérivent pas. */
const rond = (h: number): number => Math.round(h * 100) / 100;

const avecDesHeures = (p: PratiqueGardee, cle: string, ajout: number): PratiqueGardee => {
  const total = rond((p.hours[cle] ?? 0) + ajout);
  const { [cle]: _avant, ...autres } = p.hours;
  void _avant;
  return { ...p, hours: total > 0 ? { ...autres, [cle]: total } : autres };
};

/**
 * Créditer des heures passées à une compétence. Les sources ne se cumulent
 * pas : la meilleure l'emporte jusqu'à son plafond, la suivante prend la
 * suite. Huit heures passées comptent par jour, toutes compétences ensemble ;
 * une heure qui n'apprend rien ne prend pas sur la journée.
 */
export function crediter(
  p: PratiqueGardee,
  geste: { competence: CompetenceApprise; heures: number; jour: string; sources: readonly SourceDHeures[]; dons?: PratiqueSousDons },
): { pratique: PratiqueGardee; credite: number } {
  const { competence, jour, dons = {} } = geste;
  const dejaComptees = p.day?.key === jour ? p.day.hours : 0;
  const permises = Math.max(0, Math.min(geste.heures, (dons.heuresParJour ?? HEURES_PAR_JOUR) - dejaComptees));
  const avant = p.hours[competence.key] ?? 0;
  let reste = permises;
  let acquis = avant;
  const meilleures = geste.sources.map((s) => rendement(s, competence, dons)).map((r) => ({ ...r, plafond: Math.min(r.plafond, heuresPour(dons.plafond ?? Infinity)) })).sort((a, b) => b.parHeure - a.parHeure);
  for (const { parHeure, plafond } of meilleures) {
    if (reste <= 0) break;
    if (acquis >= plafond) continue;
    const parHeureEnTout = parHeure * (dons.facteur ?? 1);
    if (!(parHeureEnTout > 0)) continue;
    const passees = Math.min(reste, (plafond - acquis) / parHeureEnTout);
    acquis += passees * parHeureEnTout;
    reste -= passees;
  }
  const credite = rond(acquis - avant);
  if (credite <= 0) return { pratique: p, credite: 0 };
  let apres = avecDesHeures(p, competence.key, credite);
  if (competence.trains && competence.trains !== competence.key) apres = avecDesHeures(apres, competence.trains, credite * PART_DU_FOND);
  return { pratique: { ...apres, day: { key: jour, hours: rond(dejaComptees + permises - reste) } }, credite };
}

/** Les heures d'une vie passée avant le jeu (V5-25) : ni source ni journée, mais le même don, le même plafond et le même quart au fond. */
export function apprisAvantLeJeu(p: PratiqueGardee, competence: CompetenceApprise, heures: number, dons: PratiqueSousDons = {}): PratiqueGardee {
  const avant = p.hours[competence.key] ?? 0;
  const credite = rond(Math.max(0, Math.min(heures * (dons.facteur ?? 1), heuresPour(dons.plafond ?? Infinity) - avant)));
  if (credite <= 0) return p;
  const apres = avecDesHeures(p, competence.key, credite);
  return competence.trains && competence.trains !== competence.key ? avecDesHeures(apres, competence.trains, credite * PART_DU_FOND) : apres;
}

export type ProvenanceDHeures = NonNullable<PratiqueGardee["last"]>[number]["from"];
/** La source qui a le plus appris, parmi celles d'un geste. */
export const provenance = (sources: readonly SourceDHeures[]): ProvenanceDHeures =>
  sources.some((s) => s.kind === "teacher") ? "teacher" : sources.some((s) => s.kind === "stake" && s.near) ? "near" : sources.some((s) => s.kind === "book") ? "book" : sources.some((s) => s.kind === "stake") ? "stake" : "alone";
const DERNIERES_HEURES = 24;
/** V5-27 : retient d'où viennent les heures gagnées entre deux états ; le même usage dans la même journée tient sur une ligne. */
export function noterLesHeures(avant: PratiqueGardee | undefined, apres: PratiqueGardee, note: { key: string; from: ProvenanceDHeures; day: string }): PratiqueGardee {
  const gagnees = rond((apres.hours[note.key] ?? 0) - (avant?.hours[note.key] ?? 0));
  if (gagnees <= 0) return apres;
  const meme = (x: { key: string; from: string; day: string }) => x.key === note.key && x.from === note.from && x.day === note.day;
  const deja = apres.last ?? [];
  return { ...apres, last: [{ ...note, hours: rond(gagnees + (deja.find(meme)?.hours ?? 0)) }, ...deja.filter((x) => !meme(x))].slice(0, DERNIERES_HEURES) };
}

/** Ce que le MJ accorde ou corrige : des heures (en moins, elles se retirent) ou un niveau, hors de tout plafond. */
export type Octroi = { key: string; hours: number } | { key: string; level: number };
export const accorder = (p: PratiqueGardee, o: Octroi): PratiqueGardee => avecDesHeures(p, o.key, "level" in o ? heuresPour(o.level) - (p.hours[o.key] ?? 0) : o.hours);

/** Deux relevés d'heures d'une même personne (sa fiche, son état de jeu) : le plus haut de chaque compétence. */
export const plusDHeures = (a: Readonly<Record<string, number>>, b: Readonly<Record<string, number>> = {}): Record<string, number> => {
  const r = { ...a };
  for (const [cle, h] of Object.entries(b)) r[cle] = Math.max(r[cle] ?? 0, h);
  return r;
};
