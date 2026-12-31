import { DETRUIRE_FR, phraseDesReserves, RESERVES_FR } from "@/src/i18n/faitsQuiPesentFr";
import { GESTES_DE_CONTESTATION, phraseDuGesteDeContestation } from "@/src/i18n/contestationDuTourFr";
import { direLaCause, type PolitiquePresente } from "../worldgen/politiqueEnVille";
import { ENTREPRENDRE_FR, PAS_ENCORE_FR } from "@/src/i18n/gestesFr";
import type { Contagion } from "./afflictions";
import { idDeFait, PERTE_PAR_RANG, type AgregatQuiRemonte, type FaitQuiPese, type RangDeNotable } from "../worldgen/history/sim/faits";
import type { DeedGravity, DeedKind } from "../reputation/natures";
import type { RegimeBlockData } from "../worldgen/regime";

/**
 * V4-220 (specs/histoire-du-monde.md §13.8) — Ce qu'un tour change au monde
 * assez pour que l'histoire le sache. Chaque fonction part d'un RÉSULTAT du
 * moteur (une vente conclue, un geste réussi, une mort constatée, une maladie
 * en cours) et rend un fait, ou rien. Jamais d'après le récit (règle 9).
 *
 * Module PUR.
 */

/** Quand : l'année et la saison de la simulation (`saisonDeLaSimulation`). */
export interface QuandDuFait {
  annee: number;
  saison: number;
}
/** Où : la ville de la carte et sa population. */
export interface VilleDuFait {
  siteId: string;
  population: number;
  /** V4-277 : le pouvoir et ce qu'on conteste ici (page de la ville). */
  politique?: PolitiquePresente;
}

const aPlat = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().replace(/[’]/g, "'").replace(/œ/g, "oe");
const sansParoles = (s: string) => s.replace(/«[^»]*(?:»|$)|“[^”]*(?:”|$)|"[^"]*(?:"|$)/g, " ").replace(/ ?:[^]*$/u, " ");
const choix = (mots: readonly string[]) => `(?:${[...mots].sort((a, b) => b.length - a.length).map((m) => m.replace(/ /g, "\\s+")).join("|")})(?![\\p{L}-])`;
const ENTREPRENDRE = `(?:${ENTREPRENDRE_FR.map((m) => (m.endsWith("'") ? m : `${m}\\s+`)).join("|")})`;
const AVANT_JE = `(?<avant>[\\p{L}']+\\s+)?`;
/** Un geste à la première personne : l'un de ces verbes, et ce qui le suit. */
const geste = (v: { present: readonly string[]; infinitif: readonly string[] }) =>
  new RegExp(`(?:${AVANT_JE}(?<![\\p{L}])j(?:e\\s+|'\\s*)(?:${choix(v.present)}|${ENTREPRENDRE}${choix(v.infinitif)})|^\\s*${choix(v.infinitif)})(?<suite>[^]*)$`, "u");
const DETRUIRE = geste(DETRUIRE_FR);
const DETERMINANT = "(?:toutes?\\s+|tous\\s+)?(?:l'|(?:le|la|les|leurs?|ses?|son|sa|un|une|des|du|ces?|cette)\\s+)?(?:(?:grande?s?|vieux|vieille|petite?s?)\\s+)?";
const TOUT = new RegExp(`^\\s*${DETERMINANT}${choix(RESERVES_FR.tout)}`, "u");
const UN = new RegExp(`^\\s*${DETERMINANT}${choix(RESERVES_FR.un)}`, "u");

/**
 * Ce qui suit chaque geste que la phrase annonce. Prudent, comme les gestes
 * (V4-23) : ni question, ni négation, ni hypothèse, ni parole citée, ni geste
 * d'un autre.
 */
function suitesDuGeste(phrase: string, re: RegExp): string[] {
  const out: string[] = [];
  for (const p of sansParoles(aPlat(phrase)).match(/[^.!?;…\n]+[.!?;…\n]*/gu) ?? []) {
    if (p.includes("?")) continue;
    for (const bout of p.split(/,|\s(?:et|puis|mais)\s/u)) {
      const m = re.exec(bout);
      if (!m) continue;
      const avant = m.groups?.avant?.trim();
      if (avant && PAS_ENCORE_FR.includes(avant)) continue;
      out.push(m.groups?.suite ?? "");
    }
  }
  return out;
}

/** Détruire des vivres, lu dans la phrase : « un » grenier, « tout », ou `null`. */
export function lireDestructionDeReserves(phrase: string): "un" | "tout" | null {
  for (const suite of suitesDuGeste(phrase, DETRUIRE)) {
    if (TOUT.test(suite)) return "tout";
    if (UN.test(suite)) return "un";
  }
  return null;
}

const CONTESTER = GESTES_DE_CONTESTATION.map((g) => ({ sens: g.sens, force: g.force, verbes: geste(g), objets: new RegExp(`^\\s*${DETERMINANT}${choix(g.objets)}`, "u") }));

/** V4-277 — se mêler d'une loi contestée, lu dans la phrase ; `null` : rien de tel. Le geste le plus fort compte seul. */
export function lireGesteDeContestation(phrase: string): { sens: "aider" | "briser"; force: number } | null {
  const lus = CONTESTER.filter((g) => suitesDuGeste(phrase, g.verbes).some((suite) => g.objets.test(suite)));
  const fort = lus.sort((a, b) => b.force - a.force)[0];
  return fort ? { sens: fort.sens, force: fort.force } : null;
}

/** Une ville garde son grain dans un grenier pour tant d'habitants. */
const HABITANTS_PAR_GRENIER = 1_500;
/** Même « tous » les greniers ne brûlent pas en un tour : la moitié, sauf dans un bourg qui n'en a qu'un. */
const PART_MAX_D_UN_TOUR = 0.5;

/** La part des réserves perdue. */
export function partDesReserves(quoi: "un" | "tout", population: number): number {
  const un = 1 / Math.max(1, Math.ceil(population / HABITANTS_PAR_GRENIER));
  return quoi === "un" ? un : Math.max(un, PART_MAX_D_UN_TOUR);
}

/** Le tour a-t-il échoué ? Un jet raté ou refusé n'incendie rien ; sans jet, le geste a lieu. */
function tourRate(detail: Record<string, unknown>): boolean {
  const verdict = (detail.check as { verdict?: unknown } | null | undefined)?.verdict;
  const resolution = detail.resolution;
  return verdict === "fail" || resolution === "sans_jet_echec_automatique" || resolution === "sans_jet_refus";
}

/** L'argent que le tour a fait entrer en ville (positif : le personnage a payé), en pièces d'or. */
export function argentDuTour(detail: Record<string, unknown>): number {
  const echange = detail.trade as { direction?: unknown; status?: unknown; price_cp?: unknown } | null | undefined;
  if (echange && echange.status === "settled" && typeof echange.price_cp === "number") {
    if (echange.direction === "buy" || echange.direction === "settle") return echange.price_cp / 100;
    if (echange.direction === "sell") return -echange.price_cp / 100;
  }
  const service = detail.service as { kind?: unknown; status?: unknown; price_cp?: unknown } | null | undefined;
  return service?.kind === "spell" && service.status === "cast" && typeof service.price_cp === "number" ? service.price_cp / 100 : 0;
}

/** Les faits d'un tour joué dans une ville de la carte, et ce que le récit doit en savoir. */
export function faitsDuTour(p: { quand: QuandDuFait; ville: VilleDuFait; phrase: string; detail: Record<string, unknown> }): { faits: FaitQuiPese[]; phrases: string[] } {
  const faits: FaitQuiPese[] = [];
  const phrases: string[] = [];
  const commun = { ...p.quand, ville: p.ville.siteId, source: "personnage" as const };
  const po = argentDuTour(p.detail);
  // Sous le seuil d'une année, la somme se garde quand même : dix ventes modestes finissent par peser.
  if (po !== 0) faits.push({ ...commun, id: idDeFait("richesse_deplacee", p.quand.annee, p.ville.siteId), genre: "richesse_deplacee", force: Math.round(po * 100) / 100 });
  const quoi = lireDestructionDeReserves(p.phrase);
  if (quoi && !tourRate(p.detail)) {
    const force = partDesReserves(quoi, p.ville.population);
    faits.push({ ...commun, id: idDeFait("reserves_detruites", p.quand.annee, p.ville.siteId), genre: "reserves_detruites", force: Math.round(force * 1000) / 1000 });
    phrases.push(phraseDesReserves(force));
  }
  // V4-277 : sans affaire en cours dans la ville, il n'y a rien à pousser ni à briser.
  const mele = lireGesteDeContestation(p.phrase);
  const affaire = p.ville.politique?.contests?.[0];
  const cause = affaire ? direLaCause(affaire) : null;
  if (mele && cause && !tourRate(p.detail)) {
    const genre = mele.sens === "aider" ? ("contest_helped" as const) : ("contest_broken" as const);
    faits.push({ ...commun, id: idDeFait(genre, p.quand.annee, p.ville.siteId), genre, force: mele.force });
    phrases.push(phraseDuGesteDeContestation(mele.sens, cause));
  }
  return { faits, phrases };
}

/** La virulence d'un fléau porté, d'après la sauvegarde que la règle demande pour y résister. */
export function virulenceDe(contagion: Pick<Contagion, "propagation">): number | null {
  if (!contagion.propagation) return null;
  return Math.min(0.4, Math.max(0.1, (contagion.propagation.sauvegarde.dd - 5) / 50));
}

/** Le personnage a passé la nuit en ville avec une contagion qui se propage : elle y prend. */
export function faitDuFleau(p: { quand: QuandDuFait; ville: VilleDuFait; contagions: readonly Contagion[] }): FaitQuiPese | null {
  const virulences = p.contagions.flatMap((c) => virulenceDe(c) ?? []);
  if (virulences.length === 0) return null;
  return { id: idDeFait("fleau_porte", p.quand.annee, p.ville.siteId), genre: "fleau_porte", ...p.quand, ville: p.ville.siteId, force: Math.max(...virulences), source: "personnage" };
}

/** La mort de quelqu'un qui compte pour un État (`etat`), ou pour la ville où il vivait. */
export function faitDUneMort(p: { quand: QuandDuFait; victimId: string; nom: string; rang: RangDeNotable; etat?: string; ville?: string; parLePersonnage: boolean }): FaitQuiPese {
  return {
    id: idDeFait("mort_de_notable", p.quand.annee, p.victimId),
    genre: "mort_de_notable",
    ...p.quand,
    ...(p.ville ? { ville: p.ville } : {}),
    ...(p.etat ? { etat: p.etat } : {}),
    rang: p.rang,
    force: PERTE_PAR_RANG[p.rang],
    source: p.parLePersonnage ? "personnage" : "vie_du_monde",
    titre: `Mort de ${p.nom}`.slice(0, 300),
  };
}

/** Ceux que le personnage a tués : tombés sous ses coups, et pas épargnés ensuite. Une victime par ligne, son dernier coup. */
export function victimesTuees<T extends { kind: DeedKind; victimEntityId: string | null; occurredHour: number }>(hauts: readonly T[]): T[] {
  const parVictime = new Map<string, T>();
  for (const h of [...hauts].sort((a, b) => a.occurredHour - b.occurredHour)) {
    if (!h.victimEntityId) continue;
    if (h.kind === "meurtre" || h.kind === "victoire") parVictime.set(h.victimEntityId, h);
    else if (h.kind === "clemence") parVictime.delete(h.victimEntityId);
  }
  return [...parVictime.values()];
}

/** Un haut fait marquant se retient s'il a eu assez de témoins ; un acte légendaire, s'il en a eu un seul. */
const TEMOINS_D_UN_HAUT_FAIT = 5;
/** La frise d'une année en garde trois. */
export const HAUTS_FAITS_PAR_AN = 3;

export interface HautFaitConnu {
  id: string;
  kind: DeedKind;
  gravity: DeedGravity;
  witnesses: number;
  summary: string;
  ville: string | null;
}

/** Les hauts faits d'une année que l'histoire retient, les plus marquants d'abord. */
export function faitsDesHautsFaits(hauts: readonly HautFaitConnu[], quand: QuandDuFait): FaitQuiPese[] {
  const legende = (h: HautFaitConnu) => (h.gravity === "legendaire" ? 1 : 0);
  return hauts
    .filter((h) => (h.gravity === "legendaire" && h.witnesses > 0) || (h.gravity === "marquant" && h.witnesses >= TEMOINS_D_UN_HAUT_FAIT))
    .sort((a, b) => legende(b) - legende(a) || b.witnesses - a.witnesses || a.id.localeCompare(b.id))
    .slice(0, HAUTS_FAITS_PAR_AN)
    .map((h) => ({ id: idDeFait("haut_fait", quand.annee, h.id), genre: "haut_fait" as const, ...quand, ...(h.ville ? { ville: h.ville } : {}), force: h.witnesses, source: "personnage" as const, titre: h.summary.replace(/\.$/, "").slice(0, 300) }));
}

/** Les chocs d'une année sur la prospérité et la stabilité d'une ville, d'après son régime (`shocks`). */
export function faitsDesChocs(regime: Pick<RegimeBlockData, "shocks">, siteId: string, quand: QuandDuFait, anneeDe: (week: number) => number | null): FaitQuiPese[] {
  const cumul = new Map<AgregatQuiRemonte, number>();
  for (const s of regime.shocks ?? []) if (anneeDe(s.week) === quand.annee) cumul.set(s.aggregate, (cumul.get(s.aggregate) ?? 0) + s.delta);
  return [...cumul].flatMap(([agregat, force]) =>
    force === 0 ? [] : [{ id: idDeFait("choc_de_regime", quand.annee, `${siteId}:${agregat}`), genre: "choc_de_regime" as const, ...quand, ville: siteId, agregat, force, source: "vie_du_monde" as const }]
  );
}

/** V4-360 — le personnage a vaincu ce qui creusait un grand donjon ; `source` : le fait de sa venue. */
export function faitDUnePuissance(p: { quand: QuandDuFait; source: string; ville: string; nom: string; lieu: string }): FaitQuiPese {
  return { id: idDeFait("puissance_vaincue", p.quand.annee, p.source), genre: "puissance_vaincue", ...p.quand, ville: p.ville, puissance: p.source, force: 1, source: "personnage", titre: `${p.nom} tombe au fond de son donjon (${p.lieu})`.slice(0, 300) };
}
