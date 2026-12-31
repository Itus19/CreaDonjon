import type { AbstractWorld } from "../../../world";
import { especesDuMonde } from "../../../longevite";
import type { WorldSimState } from "../etat";
import type { SimEvent } from "../journal";
import { avancerDesAnnees } from "../pas";
import type { PresentDecide } from "../vivants";

/**
 * V4-364 (spec §33.2 bis) — le banc court : quelques années jouées sans
 * personnage, depuis le même présent, deux fois : une fois où les personnes
 * proches décident, une fois où elles penchent un tirage. Les fourchettes du
 * banc long se jugent à l'échelle, sur les seuls États du cercle.
 */

export const ANNEES_DU_BANC_COURT = 10;

export interface ReleveCourt {
  /** États du cercle, et personnes suivies au départ. */
  etats: number;
  gens: number;
  /** Déclarées par un État du cercle. */
  guerres: number;
  regnes: number;
  crises: number;
  prises: number;
  /** La plus forte croissance d'un État du cercle, en villes : après sur avant. */
  croissance: number;
  /** Grandes décisions, celles que rien ne fonde, et celles de trop dans l'année. */
  grandes: number;
  sansRaison: number;
  enTrop: number;
  ms: number;
}

/** L'État qui a pris une grande décision, `null` pour un autre fait. */
const grandeDe = (e: SimEvent): string | null => (e.kind === "war" && !e.imposed ? e.attackers[0]! : e.kind === "violence" && e.form !== "sack" ? e.stateId : null);

/** Autour de quel État se place le banc : le plus grand. */
export function leplusGrand(state: WorldSimState): string {
  const villes = new Map<number, number>();
  state.politique.maitre.forEach((m, i) => void (m >= 0 && state.sites[i]!.founded && villes.set(m, (villes.get(m) ?? 0) + 1)));
  return state.states[[...villes].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0] ?? 0]!.id;
}

/** L'année où chaque règne du présent a commencé, d'après le journal. */
export function regnesEnCours(journal: readonly SimEvent[]): Map<string, number> {
  const debuts = new Map<string, number>();
  for (const e of journal) if (e.kind === "ruler_death" || e.kind === "state_birth") debuts.set(e.stateId, e.year);
  return debuts;
}

export function bancCourt(world: AbstractWorld, present: WorldSimState, regnants: ReadonlyMap<string, number>, etat = leplusGrand(present), annees = ANNEES_DU_BANC_COURT): { decide: ReleveCourt; penche: ReleveCourt } {
  const qui: PresentDecide = { etats: [etat], graineDuPasse: world.seed, regnants, tronesDuPersonnage: [], especes: especesDuMonde(world) };
  const villesDe = (s: WorldSimState, e: number) => s.politique.maitre.filter((m, i) => m === e && s.sites[i]!.founded).length;
  const cercleDe = (s: WorldSimState) => new Set((s.personnes?.vivants ?? []).filter((v) => v.genre === "throne").map((v) => v.id));
  const cercle = cercleDe(avancerDesAnnees(present, { ...world, personnes: "vivent" }, 1, [], qui).state);
  const releve = (cran: "vivent" | "decident"): ReleveCourt => {
    const t0 = performance.now();
    const { state, events } = avancerDesAnnees(present, { ...world, personnes: cran }, annees, [], cran === "vivent" ? qui : undefined);
    const ms = performance.now() - t0;
    const guerres = events.filter((e) => e.kind === "war" && !e.imposed && cercle.has(e.attackers[0]!));
    // Les guerres toujours en cours ne sont pas encore au journal.
    const enCours = state.guerres.enCours.filter((w) => !w.imposee && w.debut >= present.year && cercle.has(state.states[w.chefs[0]]!.id));
    const signees = [...events.map((e) => ({ etat: grandeDe(e), annee: e.year, par: e.cause?.par })), ...enCours.map((w) => ({ etat: state.states[w.chefs[0]]!.id, annee: w.debut, par: w.par }))].filter((x) => x.etat !== null && x.par?.saison !== undefined);
    const vues = new Map<string, number>();
    for (const x of signees) vues.set(`${x.etat}:${x.annee}`, (vues.get(`${x.etat}:${x.annee}`) ?? 0) + 1);
    return {
      etats: cercle.size,
      gens: state.personnes?.vivants?.length ?? 0,
      guerres: guerres.length + enCours.length,
      regnes: events.filter((e) => e.kind === "ruler_death" && cercle.has(e.stateId)).length,
      crises: events.filter((e) => e.kind === "succession" && e.outcome === "crisis" && e.year >= present.year && cercle.has(e.stateId)).length,
      prises: events.filter((e) => e.kind === "town_taken" && cercle.has(e.toStateId)).length,
      croissance: Math.max(0, ...present.states.flatMap((s, e) => (cercle.has(s.id) && villesDe(present, e) >= 3 ? [villesDe(state, e) / villesDe(present, e)] : []))),
      grandes: signees.length,
      sansRaison: signees.filter((x) => (x.par!.fondement?.length ?? 0) === 0).length,
      enTrop: [...vues.values()].filter((n) => n > 1).length,
      ms,
    };
  };
  return { decide: releve("vivent"), penche: releve("decident") };
}

/** Additionne des relevés ; la croissance garde la pire. */
export const additionner = (l: readonly ReleveCourt[]): ReleveCourt =>
  l.reduce((a, b) => Object.fromEntries(Object.entries(a).map(([k, x]) => [k, k === "croissance" ? Math.max(x, b[k]) : x + b[k as keyof ReleveCourt]])) as unknown as ReleveCourt);

export interface LigneDuBancCourt {
  cle: string;
  valeur: number;
  repere: number | null;
  min: number;
  max: number;
}
/** Les fourchettes de §33.2 bis : pas plus du double de ce que le monde aurait fait sans elles, et aucun royaume qui avale les autres. */
export function jugerLeBancCourt({ decide, penche }: { decide: ReleveCourt; penche: ReleveCourt }): LigneDuBancCourt[] {
  const selon = (cle: "guerres" | "regnes" | "crises" | "prises"): LigneDuBancCourt => ({ cle, valeur: decide[cle], repere: penche[cle], min: 0.5 * penche[cle], max: 2 * penche[cle] });
  const rien = (cle: "sansRaison" | "enTrop"): LigneDuBancCourt => ({ cle, valeur: decide[cle], repere: null, min: 0, max: 0 });
  return [selon("guerres"), selon("regnes"), selon("crises"), selon("prises"), { cle: "croissance", valeur: decide.croissance, repere: penche.croissance, min: 0, max: 2 }, rien("sansRaison"), rien("enTrop")];
}
