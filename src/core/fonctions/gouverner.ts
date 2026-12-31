import { SeededRng } from "../dice/rng";
import type { SettlementBlockData } from "../schemas/blocks/settlement";
import { FAMILLES_DE_DENREES, type FamilleDeDenree } from "../economie/familles";
import { POLITIQUES, politiqueDe } from "../economie/politiques";
import { humeurDeLaVille, type Humeur } from "../reputation/rue";
import { renommee, type RumeurDuPorteur } from "../reputation/rumeur";
import { agit, degreMax, degreSuivant, DEGRES, EMEUTE, griefContre, REVOLTE, type Grief, type MesuresDeContestation } from "../worldgen/contestation";
import { cleDeDemande, demandeDe, type Demande, type SituationDesDemandes } from "../worldgen/demandes";
import { formeDeSociete, groupesDe, villeDuPresent, type FormeDeSociete, type Groupe } from "../worldgen/groupes";
import { legitimiteDe, zeleDe } from "../worldgen/history/sim/contestations";
import { cleDeLoi, effetsSur, ECHELLES_DE_LOI, estUneTraceLoi, loiDeLaCle, type EffetsDeLoi, type Loi } from "../worldgen/lois";
import { MORES_AXES } from "../worldgen/moeurs";
import { LOIS_A_POSER } from "../worldgen/politiqueEnVille";
import { poidsDuGroupe, poigneDe, regimeDepuisRangs, type Regime } from "../worldgen/regimeAxes";
import { deriveSeed } from "../worldgen/seed";
import { zeleDuTrone } from "../worldgen/troneEnVille";
import type { Charge, Decret, Gouvernement } from "./gouvernement";
import { villeGouvernee } from "./gouvernement";

/**
 * V4-298 (`specs/societes.md` §12.5, §12.7, §12.10, ADR 0213) — gouverner. Le
 * personnage prend les lois de V4-277, sur les mêmes tables, devant les mêmes
 * groupes, et la colère monte par la même échelle. **L'effet annoncé et
 * l'effet subi sortent de la même fonction** (`effetDeLaLoi`). Un PNJ qui
 * règne décide dans l'histoire (V4-268) : rien ici ne la change.
 *
 * Les nombres sont des choix maison (§12.17). Module PUR.
 */

// ——— La ville, telle qu'on la gouverne ————————————————————————————————————————————

export interface VilleGouvernee {
  page: SettlementBlockData;
  regime: Regime;
  forme: FormeDeSociete;
  groupes: Groupe[];
  mesures: MesuresDeContestation;
}
const LIBERTE = MORES_AXES.indexOf("freedom");
const PIETE = MORES_AXES.indexOf("piety");
const ENTRAIDE = MORES_AXES.indexOf("mutual_aid");
const STABILITE_BASSE = 0.45;
const ZELE_D_UNE_GARNISON = 0.1;
export const cleDuGroupe = (g: Groupe): string => `${g.genre}:${g.cle}`;

/** `null` : un monde où la politique est restée simple. La page est lue avec ses lois à lui. */
export function villeAGouverner(brute: SettlementBlockData, g?: Gouvernement): VilleGouvernee | null {
  const page = villeGouvernee(brute, g);
  const h = page.history_present;
  if (!h?.politics) return null;
  const regime = regimeDepuisRangs(h.politics.axes);
  const liberte = (h.mores?.[LIBERTE] ?? 0) / 10;
  const stabilite = h.stability ?? 0.6;
  const poigne = poigneDe(liberte, stabilite);
  const v = villeDuPresent(page, 100 * (2 * poigne - 1));
  const forme = formeDeSociete(v);
  const trouble = zeleDuTrone(h.throne);
  return {
    page, regime, forme, groupes: groupesDe(v, forme),
    mesures: {
      valeurs: v.valeurs,
      legitimite: Math.max(0, legitimiteDe(stabilite, trouble, liberte, regime) - (g?.usure ?? 0) / 100),
      zele: Math.min(1, zeleDe(poigne, v.classes?.[3] ?? 0.03, v.traces.has("strong_rule")) + (h.finances?.garrison ? ZELE_D_UNE_GARNISON : 0)),
      declin: false,
      ouverture: h.famine?.end === null || h.war !== null || trouble > 0 || stabilite < STABILITE_BASSE,
      exemple: false,
    },
  };
}

/** Les lois en vigueur qu'une décision peut lever : les édits, et les traces qui sont des lois. */
export function loisEnVigueur(page: SettlementBlockData): Loi[] {
  const h = page.history_present;
  return [
    ...(page.policies ?? h?.edicts ?? []).map((x): Loi => ({ sorte: "edict", politique: x.policy, famille: x.family })),
    ...(h?.traces ?? []).flatMap((t): Loi[] => (estUneTraceLoi(t.key) ? [{ sorte: "trace", trace: t.key }] : [])),
  ];
}
/** Trois édits au plus par État, comme dans l'histoire (`sim/edits.ts`). */
const EDITS_MAX = 3;
/** Juger, garder et percevoir n'est pas faire la loi : ces charges n'ont que leurs réglages. */
export const FONT_LA_LOI: ReadonlySet<Charge> = new Set<Charge>(["council", "fief", "state"]);
/** Une charge de ville règle le commerce ; les lois sont au trône. */
export function loisAPrendre(v: VilleGouvernee, charge: Charge): Loi[] {
  if (!FONT_LA_LOI.has(charge)) return [];
  const la = new Set(loisEnVigueur(v.page).map(cleDeLoi));
  const edits = v.page.policies ?? v.page.history_present?.edicts ?? [];
  return [
    ...(edits.length >= EDITS_MAX ? [] : POLITIQUES.flatMap((politique) => FAMILLES_DE_DENREES.flatMap((famille: FamilleDeDenree): Loi[] => (politiqueDe(edits, famille) ? [] : [{ sorte: "edict", politique, famille }])))),
    ...(charge === "state" ? LOIS_A_POSER.map((trace): Loi => ({ sorte: "trace", trace })) : []),
  ].filter((l) => !la.has(cleDeLoi(l)));
}

// ——— L'effet attendu, et l'effet ————————————————————————————————————————————————————

export interface AvisDUnGroupe {
  groupe: Groupe;
  cle: string;
  effets: EffetsDeLoi;
  /** De −1 à 1 : ce qu'il gagne moins ce qu'il perd. */
  avis: number;
  /** Ce qu'il pèse là où l'on vote. */
  poids: number;
  /** Ce qu'il fera de son tort ; `null` : il n'y perd rien. */
  grief: Grief | null;
  /** Jusqu'où sa colère peut monter (rang dans `DEGRES`) ; −1 : il se taira. */
  jusqua: number;
}
const CRANS_D_UN_AVIS_ENTIER = 4;
const borner = (x: number, min = -1, max = 1): number => Math.min(max, Math.max(min, x));

/** Ce que cette loi, posée ou levée, fait à chaque groupe de la ville. */
export function effetDeLaLoi(v: VilleGouvernee, loi: Loi, posee: boolean): AvisDUnGroupe[] {
  return v.groupes.flatMap((g): AvisDUnGroupe[] => {
    const effets = effetsSur(loi, g);
    const total = ECHELLES_DE_LOI.reduce((n, k) => n + effets[k], 0);
    if (ECHELLES_DE_LOI.every((k) => effets[k] === 0)) return [];
    const grief = posee ? griefContre(loi, g, v.mesures) : null;
    return [{ groupe: g, cle: cleDuGroupe(g), effets, avis: borner(((posee ? 1 : -1) * total) / CRANS_D_UN_AVIS_ENTIER) || 0, poids: poidsDuGroupe(g, v.regime), grief, jusqua: grief && agit(grief) ? degreMax(v.forme, grief.tort) : -1 }];
  });
}

/** L'annonce, avant de trancher : la ville **sous** cette loi, lue par la même fonction. Une loi change parfois jusqu'à la garde qui la fait tenir. */
export function prevoir(brute: SettlementBlockData, g: Gouvernement, d: Decret): AvisDUnGroupe[] {
  const loi = loiDeLaCle(d.loi);
  const sous = loi && villeAGouverner(brute, avecLeDecret(g, d));
  return sous ? effetDeLaLoi(sous, loi, d.posee) : [];
}

// ——— Décider seul, ou faire passer ————————————————————————————————————————————————

/** Au trône, là où une seule personne fait la loi, on décrète ; partout ailleurs, on propose. */
export const decideSeul = (charge: Charge, r: Regime): boolean => (charge === "state" ? r.lawmaker === "one" || r.lawmaker === "revealed" : charge === "fief");

export interface Vote {
  /** De 0 à 1 : la part des voix pour, et celle qu'il faut. */
  pour: number;
  il_faut: number;
  passe: boolean;
  /** Qui a pesé contre, le plus lourd d'abord. */
  contre: string[];
}
/** Changer la coutume demande plus que la moitié ; plus il y a de mains, plus il en faut. */
export function voixQuIlFaut(r: Regime): number {
  return 0.5 + (r.lawmaker === "custom" ? 0.15 : 0) + ({ one: 0, two: 0, three: 0.05, four: 0.08, scattered: 0.08 })[r.powers];
}
/** Personne d'autre n'a voix : le conseil parle pour qui a du bien et du rang. */
const poidsAuConseil = (g: Groupe, r: Regime): number => poidsDuGroupe(g, r) || (r.voice === "none" && !g.secret && g.bourse >= 0.5 ? g.part * g.rang : 0);

const APPUI = 0.5;
/** Qui n'y gagne ni n'y perd suit son humeur : ce qu'on pense de qui propose. */
function compterLesVoix(v: VilleGouvernee, avisDe: (g: Groupe) => number): Vote {
  let total = 0;
  let pour = 0;
  const contre: [string, number][] = [];
  for (const g of v.groupes) {
    const poids = poidsAuConseil(g, v.regime);
    if (poids === 0) continue;
    const avis = borner(avisDe(g));
    total += poids;
    pour += poids * ((1 + avis) / 2);
    if (avis < 0) contre.push([cleDuGroupe(g), -avis * poids]);
  }
  const part = total === 0 ? 0.5 : pour / total;
  const il_faut = voixQuIlFaut(v.regime);
  return { pour: part, il_faut, passe: part >= il_faut, contre: contre.sort((a, b) => b[1] - a[1]).map(([c]) => c) };
}

/** Le vote d'une loi : calculé, sans dé. `renom` : ce que la ville pense de lui, de −1 à 1. */
export function voterLaLoi(v: VilleGouvernee, loi: Loi, posee: boolean, p: { renom: number; appuis: readonly string[] }): Vote {
  const effets = new Map(effetDeLaLoi(v, loi, posee).map((e) => [e.cle, e.avis]));
  return compterLesVoix(v, (g) => 1.5 * (effets.get(cleDuGroupe(g)) ?? 0) + 0.3 * p.renom + (p.appuis.includes(cleDuGroupe(g)) ? APPUI : 0));
}

/** Ce que chaque groupe demande et n'a pas : ce qu'on peut promettre. Une voix ne se promet pas. */
export interface DemandeDIci {
  groupe: Groupe;
  demande: Exclude<Demande, { sorte: "voix" }>;
  cle: string;
}
export function demandesDIci(v: VilleGouvernee, charge: Charge): DemandeDIci[] {
  if (!FONT_LA_LOI.has(charge)) return [];
  const h = v.page.history_present;
  const lois = loisEnVigueur(v.page);
  const situation: SituationDesDemandes = {
    regime: v.regime, lois, cherte: h?.famine?.end === null || (h?.services?.food ?? 1) < 0.8,
    pieuse: (h?.mores?.[PIETE] ?? 0) >= 2, dure: (h?.mores?.[ENTRAIDE] ?? 0) < -1, editsPleins: lois.filter((l) => l.sorte === "edict").length >= EDITS_MAX, tresor: 1,
  };
  const metiers = v.groupes.filter((g) => g.genre === "trade").sort((a, b) => b.part - a.part || (a.cle < b.cle ? -1 : 1)).map((g) => g.cle);
  const vues = new Set<string>();
  return v.groupes.flatMap((groupe) => {
    const demande = demandeDe(groupe, situation, metiers);
    if (!demande || demande.sorte === "voix" || (demande.loi.sorte === "trace" && charge !== "state")) return [];
    const cle = cleDeDemande(demande);
    // Un groupe peut réclamer dans l'histoire ce qui le bride (une guilde ferme le métier à ses propres gens) : ici, ce serait une promesse qui lui coûte.
    if (vues.has(cle) || (effetDeLaLoi(v, demande.loi, demande.sorte === "pose").find((e) => e.cle === cleDuGroupe(groupe))?.avis ?? 0) < 0) return [];
    vues.add(cle);
    return [{ groupe, demande, cle }];
  }).sort((a, b) => b.groupe.part * b.groupe.organisation - a.groupe.part * a.groupe.organisation);
}

// ——— Obtenir une charge ————————————————————————————————————————————————————————————

/** Par où l'on y vient. Un trône de naissance ne se demande pas ; sa ville, si : le prince nomme. */
export const VOIES = ["election", "cooptation", "lot", "trial", "purchase", "gods", "appointment", "grant", "blood"] as const;
export type Voie = (typeof VOIES)[number];
export function voieDe(charge: Charge, r: Regime): Voie {
  if (charge === "fief") return "grant";
  if (r.selection !== "birth") return r.selection;
  return charge === "state" ? "blood" : "appointment";
}
export const seVote = (v: Voie): boolean => v === "election" || v === "cooptation";

export interface PourElire {
  renom: number;
  parole: number;
  don: boolean;
  appuis: readonly string[];
  promesses: Gouvernement["promesses"];
  /** Il sort d'un mandat : ce que son pouvoir a coûté. */
  usure: number;
  graine: number;
}
/** Ce que vaut qui se présente en face, et le hasard d'un jour de vote : petit, et à graine fixe. */
const EN_FACE = 0.1;
const ALEA = 0.1;
export function elire(v: VilleGouvernee, voie: Voie, p: PourElire): Vote {
  const promis = new Map<string, number>();
  for (const x of p.promesses) {
    const loi = loiDeLaCle(x.demande.slice(x.demande.indexOf(":") + 1));
    if (loi) for (const e of effetDeLaLoi(v, loi, x.demande.startsWith("pose:"))) promis.set(e.cle, (promis.get(e.cle) ?? 0) + e.avis);
  }
  const alea = ((new SeededRng(p.graine).nextInt(201) - 100) / 100) * ALEA;
  const commun = 0.6 * p.renom + p.parole / 50 + (p.don ? 0.15 : 0) - p.usure / 100 - EN_FACE + alea;
  // Entre soi, on ne regarde que qui possède ou commande déjà.
  const vote = compterLesVoix(voie === "cooptation" ? { ...v, groupes: v.groupes.filter((g) => g.rang >= 0.6 || g.bourse >= 0.6) } : v, (g) => commun + (promis.get(cleDuGroupe(g)) ?? 0) + (p.appuis.includes(cleDuGroupe(g)) ? APPUI : 0));
  return { ...vote, il_faut: 0.5, passe: vote.pour >= 0.5 };
}
/** Une charge achetée coûte deux ans de ce qu'elle rapporte. */
export const SAISONS_D_UN_ACHAT = 8;
/** Une chance sur huit, au sort : bien des gens sont éligibles. */
export const CHANCES_AU_SORT = 8;
/** Le DD d'une épreuve, d'un signe ou d'une faveur : ce qu'on brigue, moins ce qu'on pense de lui. */
export function ddDeLaCharge(charge: Charge, renom: number): number {
  return Math.round(({ council: 15, judge: 15, collector: 14, guard: 14, fief: 18, state: 22 })[charge] - 5 * renom);
}
/** Parler à la foule, ou gagner un groupe : d'autant plus dur qu'il perd à ce qu'on promet ou qu'on a déjà fait. */
export const ddDeParler = (renom: number): number => Math.round(14 - 4 * renom);
/** Ce que la ville pense de lui, de −1 à 1 : combien on en parle, et en quel sens. */
const SENS: Readonly<Record<Humeur, number>> = { admire: 1, partage: 0.4, craint: 0.2, meprise: -1 };
export const renomIci = (rumeurs: readonly RumeurDuPorteur[]): number => renommee(rumeurs) * SENS[humeurDeLaVille(rumeurs)];
/** Qui prend le trône de force n'est cru de personne, au début. */
export const USURE_D_UNE_USURPATION = 40;
/** Un fief se donne à qui a fait quelque chose de grand, et dont on parle en bien. */
export const RENOM_D_UN_FIEF = 0.45;

// ——— La colère ————————————————————————————————————————————————————————————————————

/** Ses lois ; un impôt alourdi de sa main en est une. */
function loisDeLui(v: VilleGouvernee, g: Gouvernement, impotLourd: boolean): Loi[] {
  const siennes = g.decrets.flatMap((d): Loi[] => {
    const loi = d.posee ? loiDeLaCle(d.loi) : null;
    return loi ? [loi] : [];
  });
  const impot = impotLourd ? impotDIci(v.page) : null;
  return impot ? [...siennes, impot] : siennes;
}
/** L'impôt d'ici, comme une loi : alourdi, il se conteste comme elle. `null` : on n'en sait rien. */
export function impotDIci(page: SettlementBlockData): Loi | null {
  const f = page.history_present?.finances;
  return f ? { sorte: "fiscal", assiette: f.base === "land" && f.tenancy ? "land_tenancy" : f.base } : null;
}

export interface AnneeDeColere {
  colere: Gouvernement["colere"];
  /** Celles qui ont monté cette année, au grand jour. */
  montent: Gouvernement["colere"];
  /** La plus haute l'a emporté : le pouvoir tombe. */
  chute: "revolt" | "coup" | null;
}
const ILLEGITIME = 0.5;
const COLERES_MAX = 24;
/** Une année de plus : chaque groupe lésé qui agit monte d'un degré, les autres redescendent, comme dans l'histoire (`degreSuivant`). */
export function uneAnneeDeColere(v: VilleGouvernee, g: Gouvernement, p: { annee: number; impotLourd: boolean; nomDe?: (cle: string) => string | null; chute?: number }): AnneeDeColere {
  const lois = loisDeLui(v, g, p.impotLourd);
  const suite: Gouvernement["colere"] = [];
  const montent: Gouvernement["colere"] = [];
  for (const loi of lois) {
    const law = cleDeLoi(loi);
    for (const e of effetDeLaLoi(v, loi, true)) {
      const deja = g.colere.find((c) => c.group === e.cle && c.law === law);
      const enAction = e.grief !== null && agit(e.grief);
      if (!deja && !enAction) continue;
      const degree = deja ? degreSuivant(deja.degree, { agit: enAction, chute: p.chute ?? 0, max: e.grief ? degreMax(v.forme, e.grief.tort) : 0 }) : 0;
      if (degree === null) continue;
      const c = { group: e.cle, name: deja?.name ?? p.nomDe?.(e.cle) ?? null, law, degree, since: deja?.since ?? p.annee };
      suite.push(c);
      if (degree > (deja?.degree ?? -1) && degree >= 0) montent.push(c);
    }
  }
  const colere = suite.sort((a, b) => b.degree - a.degree).slice(0, COLERES_MAX);
  const armee = colere.some((c) => c.degree >= EMEUTE && (c.group === "class:arms" || c.group === "institution:military_order"));
  const chute = v.mesures.legitimite >= ILLEGITIME ? null : armee ? "coup" : colere.some((c) => c.degree >= REVOLTE) ? "revolt" : null;
  return { colere, montent, chute };
}

/** Donner à boire à la ville avant un vote : une journée de travail pour une personne sur deux cents. */
export const prixDUnDon = (v: VilleGouvernee, journeeCp: number): number => Math.max(500, Math.round((v.page.population * journeeCp) / 200));
/** Ce qu'il en coûte de faire taire les meneurs : une journée de travail pour vingt personnes, dans chaque groupe qui conteste. */
export const prixDesMeneurs = (v: VilleGouvernee, groupes: readonly string[], journeeCp: number): number =>
  Math.max(500, Math.round((groupes.reduce((n, cle) => n + (v.groupes.find((g) => cleDuGroupe(g) === cle)?.part ?? 0.05), 0) * v.page.population * journeeCp) / 20));
/** La garde n'écrase que si elle est partout ; sinon, on frappe et la colère monte. */
const GARDE_ZELEE = 0.55;
export const laGardeTient = (v: VilleGouvernee): boolean => v.mesures.zele >= GARDE_ZELEE;
export const USURE = { repression: 10, promesse: 15, rate: 5, faveurs: 20 } as const;

/** Répondre à tous ceux qui contestent la même loi, d'un seul geste : la loi reste. */
export function repondreALaColere(g: Gouvernement, law: string, geste: "acheter" | "reprimer", v: VilleGouvernee): Gouvernement {
  const tient = geste === "acheter" || laGardeTient(v);
  const degree = (d: number) => (!tient ? Math.min(DEGRES.length - 1, d + 1) : geste === "acheter" ? -10 : -20);
  return { ...g, colere: g.colere.map((x) => (x.law === law && x.degree >= 0 ? { ...x, degree: degree(x.degree) } : x)), usure: Math.min(100, g.usure + (geste === "reprimer" ? USURE.repression : 0)) };
}

/** Une loi de plus au registre. Défaire la sienne l'efface ; lever celle d'un autre se garde. */
export function avecLeDecret(g: Gouvernement, d: Decret): Gouvernement {
  const sienne = g.decrets.find((x) => x.loi === d.loi);
  const loi = loiDeLaCle(d.loi);
  const autres = g.decrets.filter((x) => x !== sienne && !(d.posee && loi?.sorte === "edict" && loiDeLaCle(x.loi)?.sorte === "edict" && x.posee && x.loi.endsWith(`:${loi.famille}`)));
  return { ...g, decrets: [...autres, d].slice(-12), colere: d.posee ? g.colere : g.colere.filter((c) => c.law !== d.loi) };
}

// ——— Garder sa charge ————————————————————————————————————————————————————————————

/** Un mandat à terme dure deux ans ; révocable, on le perd dès qu'on ne le croit plus. */
export const ANNEES_D_UN_MANDAT = 2;
const REVOCABLE_SOUS = 0.35;
export function finDuMandat(v: VilleGouvernee, p: { charge: Charge; depuis: number; annee: number }): "term" | "recalled" | null {
  if (p.charge === "fief") return null;
  if ((v.regime.term === "revocable" || v.regime.term === "imperative") && v.mesures.legitimite < REVOCABLE_SOUS) return "recalled";
  return v.regime.term === "fixed" && p.annee - p.depuis >= ANNEES_D_UN_MANDAT ? "term" : null;
}
/** Les promesses qu'il n'a pas tenues au bout d'un an. */
export function promessesTrahies(v: VilleGouvernee, g: Gouvernement): Gouvernement["promesses"] {
  const la = new Set(loisEnVigueur(v.page).map(cleDeLoi));
  return g.promesses.filter((p) => la.has(p.demande.slice(p.demande.indexOf(":") + 1)) !== p.demande.startsWith("pose:"));
}
/** Une saison sur cinq, qui accepte des faveurs se fait prendre. */
export const faveursDecouvertes = (graine: number): boolean => new SeededRng(deriveSeed(graine, "faveurs")).nextInt(5) === 0;
