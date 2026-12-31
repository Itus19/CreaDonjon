import type { RuntimeState } from "../schemas/runtimeState";

/**
 * V5-20 (`specs/regles-sans-classes.md` §2.2 et §3.1, ADR 0221) — la pratique :
 * on garde des heures par compétence, le niveau s'en déduit et ne se garde
 * jamais (règle 16). Module PUR, sans hasard.
 */

/** Ce qu'une entité garde de sa pratique : ses heures, et celles déjà comptées dans la journée en cours. */
export type PratiqueGardee = NonNullable<RuntimeState["practice"]>;

export const HEURES_PAR_JOUR = 8;
/** La part des heures créditées qui va à la compétence de fond. */
const PART_DU_FOND = 0.25;
const NIVEAU_MAX_EN_SOLITAIRE = 5;
/** À cet écart du DD, un jet apprend double. */
const ECART_SERRE = 2;

/** Les heures cumulées pour atteindre un niveau : `30 × (1,5ᴺ − 1)`, arrondies à deux chiffres significatifs (480, pas 482,6). */
export function heuresPour(niveau: number): number {
  if (!(niveau > 0)) return 0;
  return Number((30 * (1.5 ** niveau - 1)).toPrecision(2));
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

/** Ce que rend une heure de cette source, et le niveau où elle n'apprend plus rien. */
function rendement(s: SourceDHeures, c: CompetenceApprise): { parHeure: number; plafond: number } {
  switch (s.kind) {
    case "teacher":
      return { parHeure: 2, plafond: heuresPour(s.level) };
    case "book":
      return { parHeure: 1.5, plafond: heuresPour(Math.min(s.level, c.bookMax ?? Infinity)) };
    case "stake":
      return { parHeure: s.near ? 2 : 1, plafond: Infinity };
    case "alone":
      return { parHeure: 0.5, plafond: heuresPour(NIVEAU_MAX_EN_SOLITAIRE) };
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
  geste: { competence: CompetenceApprise; heures: number; jour: string; sources: readonly SourceDHeures[]; /** Multiplicateur d'un don (V5-25), appliqué après la source. */ don?: number },
): { pratique: PratiqueGardee; credite: number } {
  const { competence, jour } = geste;
  const dejaComptees = p.day?.key === jour ? p.day.hours : 0;
  const permises = Math.max(0, Math.min(geste.heures, HEURES_PAR_JOUR - dejaComptees));
  const avant = p.hours[competence.key] ?? 0;
  let reste = permises;
  let acquis = avant;
  const meilleures = geste.sources.map((s) => rendement(s, competence)).sort((a, b) => b.parHeure - a.parHeure);
  for (const { parHeure, plafond } of meilleures) {
    if (reste <= 0) break;
    if (acquis >= plafond) continue;
    const parHeureEnTout = parHeure * (geste.don ?? 1);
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

/** Ce que le MJ accorde ou corrige : des heures (en moins, elles se retirent) ou un niveau, hors de tout plafond. */
export type Octroi = { key: string; hours: number } | { key: string; level: number };
export const accorder = (p: PratiqueGardee, o: Octroi): PratiqueGardee => avecDesHeures(p, o.key, "level" in o ? heuresPour(o.level) - (p.hours[o.key] ?? 0) : o.hours);
