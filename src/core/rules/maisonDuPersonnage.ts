import { z } from "zod";
import { zTermesDeLUnion } from "../family/unionEnJeu";
import { ENFANTS_MAX, enfantsQuiArrivent, zEnfantDuPersonnage, type EnfantDuPersonnage } from "./enfantsDuPersonnage";
import { PARENTE, type Parente } from "../worldgen/parente";
import { PALIERS_DE_VIE, SERVICES_SRD, type PalierDeVie, type TablesDeServices } from "./servicesSrd";

/**
 * V4-331 (`specs/societes.md` §4.9) — ce que la parenté fait de la vie du
 * personnage : l'union qu'on lui a annoncée, le service qu'il doit, le toit
 * qui s'est ouvert et ce qu'on y attend de lui, les dettes entre maisons, ce
 * qui lui est revenu d'une mort, et ce qu'on lui propose.
 *
 * Des faits, jamais une jauge dérivée (règle 16). Gardé dans la scène, pour
 * qu'« Annuler ce tour » le défasse avec le reste. Module PUR.
 */

const zId = z.string().min(1).max(160);
const zNom = z.string().min(1).max(200);
const zJour = z.number().int().min(0);
const zCp = z.number().int().min(0);

export const zToit = z.object({
  cityId: zId,
  /** La personne par qui ce toit s'est ouvert : conjoint, ou parent d'adoption. */
  par: zId,
  nom: zNom,
  palier: z.enum(PALIERS_DE_VIE),
  residence: z.enum(PARENTE.residence),
  authority: z.enum(PARENTE.authority),
  /** Le jour de la prochaine demande de la maison. */
  prochaine: zJour,
  /** Ce que la maison attend : des jours de travail, ou leur prix. */
  demande: z.object({ montantCp: zCp, jours: z.number().int().min(1), faits: z.number().int().min(0), enCours: z.boolean() }).optional(),
  manquements: z.number().int().min(0),
  /** Jours de suite passés loin de la ville. */
  absent: z.number().int().min(0),
});
export type Toit = z.infer<typeof zToit>;

export const zDette = z.object({
  /** La maison à qui l'on doit, ou qui doit. */
  avec: zId,
  nom: zNom,
  cityId: zId,
  /** `reward` : une récompense promise au-delà de ce que son commanditaire pouvait payer (V4-351) ; `child` : ce qui reste dû à qui a porté un enfant ou donné pour lui (V4-387). */
  cause: z.enum(["dowry", "bridewealth", "reward", "child"]),
  /** `true` : c'est le personnage qui doit. */
  due: z.boolean(),
  resteCp: z.number().int().min(1),
  depuis: zJour,
  /** Ce qu'une maison qui doit rend chaque mois. */
  parMoisCp: zCp,
  reclamee: z.literal(true).optional(),
});
export type Dette = z.infer<typeof zDette>;

export const zProposition = z.object({
  /** V4-387 — `carry`, `give` : on demande au personnage de porter un enfant, ou de donner pour qu'il naisse. */
  genre: z.enum(["union", "adoption", "carry", "give"]),
  de: zId,
  nom: zNom,
  cityId: zId,
  jour: zJour,
  /** Une union : ce qui s'échange, vu de la personne qui demande. */
  termes: zTermesDeLUnion.optional(),
  /** On la ou le demande comme second conjoint. */
  seconde: z.literal(true).optional(),
  /** Une adoption : le toit qu'elle ouvre. */
  toit: zToit.optional(),
  /** Porter ou donner : ce que l'accord vaut (0 : un don), et quand l'enfant viendrait. */
  accord: z.object({ prixCp: zCp, attente: z.number().int().min(1), reconnu: z.boolean() }).optional(),
});
export type Proposition = z.infer<typeof zProposition>;

export const DROITS = ["all", "share", "place", "passed", "nothing"] as const;
export const zHeritageRecu = z.object({
  defunt: zId,
  nom: zNom,
  cityId: zId,
  jour: zJour,
  droit: z.enum(DROITS),
  recuCp: zCp,
  /** Ce que vaut la maison : ce qu'un partage contesté peut rendre. */
  domaineCp: zCp,
  /** Celles et ceux qui auraient une part si l'on partageait également. */
  enfants: z.number().int().min(1),
  conteste: z.literal(true).optional(),
});
export type HeritageRecu = z.infer<typeof zHeritageRecu>;

const DETTES_MAX = 8;
const PROPOSITIONS_MAX = 3;
const HERITAGES_MAX = 6;
const TOITS_MAX = 4;

export const zMaisonDuPersonnage = z.object({
  /** Tout est compté jusqu'à ce jour (exclu : la journée en cours). */
  jour: zJour,
  /** L'union dont on a dit les termes, et que rien n'a encore conclue. */
  annonce: z.object({ avec: zId, jour: zJour, termes: zTermesDeLUnion }).optional(),
  service: z.object({ avec: zId, nom: zNom, cityId: zId, jours: z.number().int().min(1), faits: z.number().int().min(0) }).optional(),
  toits: z.array(zToit).max(TOITS_MAX),
  dettes: z.array(zDette).max(DETTES_MAX),
  propositions: z.array(zProposition).max(PROPOSITIONS_MAX),
  heritages: z.array(zHeritageRecu).max(HERITAGES_MAX),
  /** Les morts des siens déjà réglées. */
  deuils: z.array(zId).max(40),
  /** Qui a déjà proposé, et la semaine : une réponse vaut pour un an. */
  sollicitee: z.record(zId, zJour),
  /** V4-387 — les enfants attendus et venus, et ceux que le personnage a portés ou aidés à naître. */
  enfants: z.array(zEnfantDuPersonnage).max(ENFANTS_MAX).optional(),
});
export type MaisonDuPersonnage = z.infer<typeof zMaisonDuPersonnage>;

export const maisonVide = (jour: number): MaisonDuPersonnage => ({ jour, toits: [], dettes: [], propositions: [], heritages: [], deuils: [], sollicitee: {} });

// ——— Écrire ———————————————————————————————————————————————————————————————————

export const JOURS_PAR_MOIS = 30;
/** Trois jours de travail par mois, ou le prix d'une semaine : ce que la maison attend de qui vit sous son toit. */
export const JOURS_DE_CORVEE = 3;
const SEMAINE = 7;
/** Au troisième manquement, la porte se ferme. */
export const MANQUEMENTS_MAX = 3;

export const ouvrirUnToit = (p: { cityId: string; par: string; nom: string; palier: PalierDeVie; parente: Pick<Parente, "residence" | "authority">; jour: number }): Toit => ({
  cityId: p.cityId,
  par: p.par,
  nom: p.nom,
  palier: p.palier,
  residence: p.parente.residence,
  authority: p.parente.authority,
  prochaine: p.jour + JOURS_PAR_MOIS,
  manquements: 0,
  absent: 0,
});

/** Un toit de plus ; celui de la même personne est remplacé, le plus ancien s'oublie au-delà de quatre. */
export const avecLeToit = (m: MaisonDuPersonnage, toit: Toit): MaisonDuPersonnage => ({ ...m, toits: [...m.toits.filter((t) => t.par !== toit.par), toit].slice(-TOITS_MAX) });
export const avecLaDette = (m: MaisonDuPersonnage, dette: Dette): MaisonDuPersonnage => ({ ...m, dettes: [...m.dettes, dette].slice(-DETTES_MAX) });
export const avecLaProposition = (m: MaisonDuPersonnage, p: Proposition): MaisonDuPersonnage => ({
  ...m,
  propositions: [...m.propositions.filter((x) => x.de !== p.de), p].slice(-PROPOSITIONS_MAX),
  sollicitee: { ...m.sollicitee, [p.de]: p.jour },
});
export const avecLHeritage = (m: MaisonDuPersonnage, h: HeritageRecu): MaisonDuPersonnage => ({ ...m, heritages: [...m.heritages, h].slice(-HERITAGES_MAX) });
/** Un enfant de plus ; au-delà de la borne, on oublie d'abord ceux que le personnage a portés ou aidés à naître pour d'autres. */
export function avecLEnfant(m: MaisonDuPersonnage, e: EnfantDuPersonnage): MaisonDuPersonnage {
  const tous = [...(m.enfants ?? []), e];
  if (tous.length <= ENFANTS_MAX) return { ...m, enfants: tous };
  const oublie = tous.find((x) => x.role !== "parent" && x.arrive) ?? tous[0];
  return { ...m, enfants: tous.filter((x) => x !== oublie) };
}
export const avecLeDeuil = (m: MaisonDuPersonnage, id: string): MaisonDuPersonnage => ({ ...m, deuils: [...m.deuils.filter((x) => x !== id), id].slice(-40) });

// ——— Les jours qui passent ————————————————————————————————————————————————————

/** Ce qu'une nuit sous ce toit épargne au personnage quand il est dans la ville : le train de vie de la maison. */
export function toitDIci(m: MaisonDuPersonnage | undefined, cityId: string | null): Toit | null {
  const ici = (m?.toits ?? []).filter((t) => t.cityId === cityId);
  return ici.sort((a, b) => PALIERS_DE_VIE.indexOf(b.palier) - PALIERS_DE_VIE.indexOf(a.palier))[0] ?? null;
}
export const nourriSousCeToit = (toit: Toit | null, tables: TablesDeServices = SERVICES_SRD): number => (toit ? tables.trainDeVieCp[toit.palier] : 0);

/** Ce qui arrive à une maison quand les jours passent, à dire au personnage. */
export type SuiteDeMaison =
  | { sorte: "service_fini"; nom: string }
  | { sorte: "demande"; toit: Toit; montantCp: number }
  | { sorte: "corvee_finie"; toit: Toit }
  | { sorte: "manquement"; toit: Toit }
  | { sorte: "porte_fermee"; toit: Toit; cause: "manquements" | "absence" | "dette" }
  | { sorte: "dette_reclamee"; dette: Dette }
  | { sorte: "enfant_arrive"; enfant: EnfantDuPersonnage }
  | { sorte: "dette_rendue"; dette: Dette; recuCp: number; finie: boolean };

/**
 * Chaque minuit passé depuis `m.jour`. Le personnage est à `cityId` : ces
 * jours-là comptent pour le service promis et pour la corvée, et les maisons
 * qui lui doivent le paient ; ailleurs, les maisons ne demandent rien, mais
 * une grande maison finit par donner la place de qui ne revient pas.
 */
export function passerLesJours(m: MaisonDuPersonnage, p: { jour: number; cityId: string | null; joursParAn: number; tables?: TablesDeServices }): { maison: MaisonDuPersonnage; recuCp: number; suites: SuiteDeMaison[] } {
  const passes = p.jour - m.jour;
  if (passes <= 0) return { maison: m, recuCp: 0, suites: [] };
  const tables = p.tables ?? SERVICES_SRD;
  const suites: SuiteDeMaison[] = [];
  let { service } = m;
  let recuCp = 0;
  if (service && service.cityId === p.cityId && service.faits < service.jours) {
    service = { ...service, faits: Math.min(service.jours, service.faits + passes) };
    if (service.faits === service.jours) suites.push({ sorte: "service_fini", nom: service.nom });
  }

  const dettes = m.dettes.flatMap((d): Dette[] => {
    if (d.due) {
      if (d.reclamee || p.jour - d.depuis < p.joursParAn) return [d];
      suites.push({ sorte: "dette_reclamee", dette: d });
      return [{ ...d, reclamee: true }];
    }
    if (d.cityId !== p.cityId) return [d];
    // Elle rend mois par mois ce qu'elle peut, quand le personnage est là pour le recevoir.
    const mois = Math.floor((p.jour - d.depuis) / JOURS_PAR_MOIS);
    if (mois === 0) return [d];
    const rendu = Math.min(d.resteCp, mois * d.parMoisCp);
    if (rendu > 0) suites.push({ sorte: "dette_rendue", dette: d, recuCp: rendu, finie: rendu === d.resteCp });
    recuCp += rendu;
    return rendu === d.resteCp ? [] : [{ ...d, resteCp: d.resteCp - rendu, depuis: d.depuis + mois * JOURS_PAR_MOIS }];
  });
  const enDette = new Set(dettes.filter((d) => d.due && d.reclamee).map((d) => d.avec));

  const toits = m.toits.flatMap((avant): Toit[] => {
    let t = avant;
    if (enDette.has(t.par) && !m.dettes.some((d) => d.avec === t.par && d.reclamee)) {
      suites.push({ sorte: "porte_fermee", toit: t, cause: "dette" });
      return [];
    }
    if (t.cityId !== p.cityId) {
      t = { ...t, absent: t.absent + passes, prochaine: Math.max(t.prochaine, p.jour + 1) };
      if (t.residence !== "longhouse" || t.absent < p.joursParAn) return [t];
      suites.push({ sorte: "porte_fermee", toit: t, cause: "absence" });
      return [];
    }
    t = { ...t, absent: 0 };
    if (t.demande?.enCours) {
      const faits = t.demande.faits + passes;
      if (faits >= t.demande.jours) {
        const { demande: _finie, ...reste } = t;
        void _finie;
        t = reste;
        suites.push({ sorte: "corvee_finie", toit: t });
      } else t = { ...t, demande: { ...t.demande, faits } };
    }
    if (p.jour < t.prochaine) return [t];
    // Un long séjour ne fait pas pleuvoir les demandes : une seule attend, et une seule compte comme manquée.
    if (t.demande && !t.demande.enCours) {
      t = { ...t, manquements: t.manquements + 1, prochaine: p.jour + JOURS_PAR_MOIS };
      const ferme = t.manquements >= MANQUEMENTS_MAX;
      suites.push(ferme ? { sorte: "porte_fermee", toit: t, cause: "manquements" } : { sorte: "manquement", toit: t });
      return ferme ? [] : [t];
    }
    if (t.demande) return [t];
    const montantCp = tables.trainDeVieCp[t.palier] * SEMAINE;
    t = { ...t, prochaine: p.jour + JOURS_PAR_MOIS, demande: { montantCp, jours: JOURS_DE_CORVEE, faits: 0, enCours: false } };
    suites.push({ sorte: "demande", toit: t, montantCp });
    return [t];
  });
  // V4-387 : l'enfant attendu arrive ; ce qui restait dû de l'accord se doit à partir de ce jour.
  const venus = enfantsQuiArrivent(m.enfants ?? [], p.jour);
  for (const e of venus.arrives) {
    suites.push({ sorte: "enfant_arrive", enfant: e });
    if (e.soldeCp > 0 && e.avec) dettes.push({ avec: e.avec.id, nom: e.avec.nom, cityId: e.cityId, cause: "child", due: e.role === "parent", resteCp: e.soldeCp, depuis: p.jour, parMoisCp: e.role === "parent" ? 0 : e.soldeCp });
  }
  // Une proposition attend un mois, pas davantage.
  const propositions = m.propositions.filter((x) => p.jour - x.jour < JOURS_PAR_MOIS);
  const { service: _ancien, ...reste } = m;
  void _ancien;
  return { maison: { ...reste, ...(service ? { service } : {}), jour: p.jour, toits, dettes: dettes.slice(-DETTES_MAX), propositions, ...(m.enfants ? { enfants: venus.enfants } : {}) }, recuCp, suites };
}

/** Ce que le personnage doit encore à ses beaux-parents avant ses noces avec cette personne. */
export const serviceQuiReste = (m: MaisonDuPersonnage | undefined, avec: string): number => (m?.service?.avec === avec ? m.service.jours - m.service.faits : 0);

/** Payer : la plus ancienne dette, ou celle de la maison nommée ; autant que la bourse le permet, sans jamais la dépasser. */
export function payerUneDette(m: MaisonDuPersonnage, p: { bourseCp: number; avec?: string | null }): { maison: MaisonDuPersonnage; dette: Dette; payeCp: number; finie: boolean } | null {
  const dette = m.dettes.find((d) => d.due && d.avec === p.avec) ?? m.dettes.find((d) => d.due);
  if (!dette) return null;
  const payeCp = Math.min(dette.resteCp, Math.max(0, p.bourseCp));
  const finie = payeCp === dette.resteCp;
  return { maison: { ...m, dettes: m.dettes.flatMap((d) => (d !== dette ? [d] : finie ? [] : [{ ...d, resteCp: d.resteCp - payeCp }])) }, dette, payeCp, finie };
}

/** Répondre à la maison d'ici : s'y mettre, ou payer. */
export function repondreALaMaison(m: MaisonDuPersonnage, p: { cityId: string; comment: "travailler" | "payer"; bourseCp: number }): { maison: MaisonDuPersonnage; toit: Toit; payeCp: number; assez: boolean } | null {
  const toit = m.toits.find((t) => t.cityId === p.cityId && t.demande && !t.demande.enCours);
  if (!toit?.demande) return null;
  const { demande, ...sans } = toit;
  if (p.comment === "payer" && p.bourseCp < demande.montantCp) return { maison: m, toit, payeCp: 0, assez: false };
  const nouveau: Toit = p.comment === "payer" ? sans : { ...sans, demande: { ...demande, enCours: true } };
  return { maison: { ...m, toits: m.toits.map((t) => (t === toit ? nouveau : t)) }, toit, payeCp: p.comment === "payer" ? demande.montantCp : 0, assez: true };
}

// ——— Ce que dit le personnage ——————————————————————————————————————————————————

const normaliser = (t: string): string =>
  t
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/’/g, "'")
    .toLowerCase();

const ACCEPTE = /\b(?:j'accepte|nous acceptons|je dis oui)\b/;
const REFUSE = /\b(?:je refuse|je decline|je dis non|je n'accepte pas)\b/;
/** On n'accepte pas une union en acceptant une bière : la phrase nomme ce à quoi elle répond, ou ne dit que cela. */
const PROPOSITION = /\b(?:propos\w*|demande|main|mari\w*|epous\w*|union|noces|adopt\w*|maison|famille|enfant)\b/;
const MOTS_D_UNE_REPONSE_SEULE = 4;
const PAIE = /\b(?:pai(?:e|es|er|ement)|pay(?:e|es|er|ons)|regle[rs]?|rembours\w*|verse[rs]?|acquitt\w*|solder?)\b/;
const DETTE = /\b(?:ma|la|cette) dette\b|\b(?:prix|dot) (?:de l'union|de la fiancee|du mariage|promise?|due?)\b|\b(?:la|ma) dot\b|\bce que je (?:dois|leur dois|lui dois)\b/;
const MAISON = /\b(?:la|ma|cette|leur|sa) (?:maison|maisonnee|famille|belle-famille)\b|\b(?:beaux-parents|aines|anciens)\b/;
const SERT = /\b(?:travaill|aid|serv|sers|sert|met[st]? au travail|corvee|rends? (?:le |ce |un )?service)\w*\b/;
const CONTESTE = /\bcontest\w*\b.{0,60}\b(?:partage|heritage|succession|part|maison|testament)\b|\breclam\w* (?:ma|une) part\b/;

export type ParoleDeMaison = "accepte" | "refuse" | "paie_dette" | "paie_maison" | "travaille" | "conteste";

/** Ce que cette phrase veut dire pour la maison ; l'appelant ne la lit que si quelque chose l'attend. */
export function paroleDeMaison(texte: string): ParoleDeMaison | null {
  const t = normaliser(texte);
  if (CONTESTE.test(t)) return "conteste";
  if (PAIE.test(t) && DETTE.test(t)) return "paie_dette";
  if (PAIE.test(t) && (MAISON.test(t) || /\bma part\b/.test(t))) return "paie_maison";
  if (SERT.test(t) && MAISON.test(t)) return "travaille";
  if (!PROPOSITION.test(t) && t.trim().split(/\s+/).length > MOTS_D_UNE_REPONSE_SEULE) return null;
  if (REFUSE.test(t)) return "refuse";
  return ACCEPTE.test(t) ? "accepte" : null;
}
