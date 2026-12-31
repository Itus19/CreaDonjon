import { COMMANDS, coutDeLArmee, LEVIES, regimeDesArmes } from "../../armes";
import { CRANS } from "../../coutumes";
import { ANS_SANS_LE_POSTE, ANS_SANS_SOLDE, coupesDeLAnnee, ordreDesPostes, POSTES, postesPayes, PRIX_D_UN_POSTE, seMutine, TRACES_D_UN_POSTE, type Poste } from "../../depense";
import { RECETTE_DANS_L_HISTOIRE } from "../../../economie/politiques";
import { ASSIETTES, assietteDuGroupe, COLLECTORS, PERCEPTEURS, regimeFiscal, TAX_FORMS, type EtatDesFinances } from "../../finances";
import { formeDeSociete, groupesDe, type VilleDesGroupes } from "../../groupes";
import { regimeDeDepart, type Regime } from "../../regimeAxes";
import { CONDUITES } from "../../puissances";
import { LOIS_DE_SUCCESSION } from "../../succession";
import { regimeDeTravail } from "../../travail";
import type { HistoryEvent } from "../simulate";
import type { HistorySummary } from "../../../schemas/blocks/historySummary";
import { capitaleDe } from "./religions";
import { ANS_DES_REFUGIES, budgetDe, garnison, type BudgetSim, type FinancesSim } from "./coffres";
import { TRIBUT_MAX, TRIBUT_VASSAL } from "./guerres";
import type { TravailContestations } from "./contestations";
import { formeLueDansLHistoire } from "./formeLue";
import type { WorldSimState } from "./etat";
import { eventId, type Cause, type SimEvent } from "./journal";
import type { MondeSim } from "./monde";
import type { TravailPolitique } from "./politique";
import { oter } from "./reponses";
import { jugementsDeLAnnee, PRATIQUES_JUGEES_PAR_LA_SIMULATION } from "./scandales";
import { aLaTrace, regimeDe } from "./silence";
import { villeDuTravailDeLHistoire } from "./travail";
import { CLES_DE_TRACES } from "../../reponses";

/**
 * V4-341 (`specs/societes.md` §7.3 à §7.6, ADR 0205) — la dépense et la levée
 * au fil de l'histoire. Ce n'est pas une couche de plus : le pas de l'économie
 * demande ici le trésor de l'année, et la fin de l'année y compte les gens
 * chassés. Rien ne vit ici tant que le réglage `finances` n'est pas « vivante ».
 *
 * Une capitale se lit en entier une année sur dix, un État sur dix chaque
 * année ; le reste du temps, l'État tient ses comptes sur ce qu'il a décidé.
 * Aucun dé. L'état se sérialise tel quel.
 */

type Emit = (event: HistoryEvent, cause?: Cause) => void;

/** On refait son budget tous les dix ans, comme on relit ses lois ; tous les cinq ans, cette lecture seule passait la limite de temps du pas annuel. */
const PAS_DU_BUDGET = 10;
const SOIN = POSTES.indexOf("care");
const TRESOR_MIN = -2;
const TRESOR_MAX = 10;
const COUT_CRISE = 0.2;
/** Un impôt allégé rend un dixième de moins. */
const REMISE = 0.1;
/** Une armée qui se mutine ôte autant qu'une révolte manquée. */
const MUTINERIE = 0.1;

/** Un col se tient en altitude, entre deux pays au moins ; un détroit voit passer toute une mer ; un nœud, une demi-douzaine de routes. */
const ALTITUDE_D_UN_COL = 1_000;
const ROUTES_D_UN_NOEUD = 6;
const LIENS_D_UN_DETROIT = 4;
/** L'État tient-il un passage ? Lu à sa capitale : c'est de là qu'il lève le péage. */
export function tientUnPassage(state: WorldSimState, monde: MondeSim, capitale: number): boolean {
  const voisins = monde.voisins[capitale]!;
  if (monde.altitude[capitale]! >= ALTITUDE_D_UN_COL && voisins.length >= 2) return true;
  let mer = 0;
  let routes = 0;
  for (let v = 0; v < voisins.length; v++) {
    if (!state.sites[voisins[v]!]!.founded) continue;
    if (monde.voisinsMer[capitale]![v] === 1) mer += 1;
    else {
      const l = monde.duDemi[monde.debutLiens[capitale]! + v]!;
      if (l >= 0 && state.routes?.genre[l] === 2) routes += 1;
    }
  }
  return mer >= LIENS_D_UN_DETROIT || routes >= ROUTES_D_UN_NOEUD;
}

const REGNE = CONDUITES.indexOf("rules");
const RELEVER_LES_MORTS = PRATIQUES_JUGEES_PAR_LA_SIMULATION.indexOf("animate_dead");
const RANG_ADMIS = CRANS.indexOf("private");
/** De quoi dire qu'un pouvoir a des mages. */
const DES_MAGES = 0.5;

/** Le régime que lit le budget ; au réglage simple de la politique, celui que sa capitale lui donnerait, sans tirage. */
function regimeDuBudget(state: WorldSimState, e: number, v: VilleDesGroupes): Regime {
  const loi = state.successions?.trones[e]?.loi;
  return regimeDe(state, e) ?? regimeDeDepart(formeDeSociete(v), v.valeurs, 0, loi === undefined ? undefined : LOIS_DE_SUCCESSION[loi]);
}

/** Un État vu par ses finances, lu à sa capitale `c` : les mêmes tables que sa page. */
export function etatDesFinancesDeLHistoire(state: WorldSimState, monde: MondeSim, e: number, c: number, v: VilleDesGroupes, year: number): EtatDesFinances {
  const forme = formeDeSociete(v);
  const travail = villeDuTravailDeLHistoire(state, monde, c, v, forme);
  const lien = travail ? regimeDeTravail(travail, "land") : { owner: "self" as const, bond: "own_account" as const };
  return {
    forme,
    regime: regimeDuBudget(state, e, v),
    valeurs: v.valeurs,
    emprise: v.emprise,
    institutions: v.institutions,
    traces: v.traces,
    passage: tientUnPassage(state, monde, c),
    terre: lien,
    servitude: state.servitude?.formes[e] ?? null,
    asservis: v.asservis,
    monnaie: state.monnaie?.titre[e] ?? 1,
    tresor: state.economie.tresor[e]!,
    puissanceRegne: state.puissances?.enPlace.some((p) => p.siege === c && p.conduite === REGNE) ?? false,
    leveLesMorts: (state.puissances?.magie[c] ?? 0) >= DES_MAGES && !v.traces.has("magic_ban") && state.moeurs?.valeurs !== undefined && jugementsDeLAnnee(state, monde, c, year)[RELEVER_LES_MORTS]! <= RANG_ADMIS,
  };
}

/** Ce qui ne se négocie avec personne : un péage de passage, un monopole ou une régie, le tribut des vassaux. */
const PART_DE_LA_RENTE = 0.5;
function vitDUneRente(state: WorldSimState, tp: TravailPolitique, e: number, peage: boolean): boolean {
  let rente = 0;
  for (const x of state.edits?.enVigueur[e] ?? []) if (x.politique === "state_run" || x.politique === "monopoly") rente += RECETTE_DANS_L_HISTOIRE[x.politique];
  for (let f = 0; f < state.states.length; f++) {
    if (state.guerres.suzerain[f] !== e || state.states[f]!.mort !== null) continue;
    rente += Math.min(TRIBUT_MAX, (TRIBUT_VASSAL * tp.pop[f]!) / Math.max(1, tp.pop[e]!));
  }
  // Un péage de passage est la recette elle-même.
  const total = 1 + rente;
  return (peage ? total : rente) > PART_DE_LA_RENTE * total;
}

/** Les postes dont la capitale porte déjà quelque chose. */
const ceQuElleTient = (v: VilleDesGroupes): ReadonlySet<Poste> =>
  new Set(POSTES.filter((p) => TRACES_D_UN_POSTE[p]?.some((t) => v.traces.has(t)) === true || (p === "granaries" && v.institutions.some((x) => x.cle === "relief_house"))));

const rang = <T>(liste: readonly T[], x: T) => liste.indexOf(x);

/** La capitale telle qu'un budget la lit : ses classes et ses institutions disent qui veut quoi ; ses métiers, ses fois et ses peuples n'y ajoutent rien, et coûtaient la moitié de la lecture. */
const villeDuBudget = (state: WorldSimState, monde: MondeSim, c: number, guerre: boolean): VilleDesGroupes => ({
  ...formeLueDansLHistoire(state, monde, c, guerre),
  metiers: [],
  fois: [],
  peuples: [],
  bandes: [],
  maisons: [],
  traces: new Set((state.reponses?.traces[c] ?? []).map((x) => CLES_DE_TRACES[x[0]]!)),
});

/** L'État `e` refait son budget : son impôt, son armée, ses postes dans l'ordre où il les veut. */
function relireLeBudget(state: WorldSimState, monde: MondeSim, tp: TravailPolitique, e: number, c: number, guerre: boolean, epidemie: boolean, year: number, avant: BudgetSim | null): BudgetSim {
  const v = villeDuBudget(state, monde, c, guerre);
  const f = etatDesFinancesDeLHistoire(state, monde, e, c, v, year);
  const impot = regimeFiscal(f);
  const rente = vitDUneRente(state, tp, e, impot.base === "gates" && f.passage);
  return {
    assiette: rang(ASSIETTES, assietteDuGroupe(impot.base, f.terre.bond)),
    percepteur: rang(COLLECTORS, impot.collector),
    levee: rang(LEVIES, regimeDesArmes(f).levy),
    rente,
    ordre: ordreDesPostes(groupesDe(v, f.forme), { regime: f.regime, epidemie, rente, entretient: ceQuElleTient(v), foyers: state.foyers !== undefined }).map((p) => rang(POSTES, p)),
    payes: avant?.payes ?? 0,
    coupes: avant?.coupes ?? 0,
    sans: avant?.sans ?? POSTES.map(() => -1),
    sansSolde: avant?.sansSolde ?? 0,
    remise: avant?.remise ?? null,
  };
}

/** V4-342 — ce que la page d'une ville dira de son État : ce qu'il a décidé, jamais ce qu'il a en caisse. */
export function financesDuPresent(state: WorldSimState, monde: MondeSim, year: number): NonNullable<NonNullable<HistorySummary["present"]>["finances"]> {
  const index = { indiceDe: new Map(monde.siteIds.map((id, i) => [id, i])) };
  const states = state.states.flatMap((s, e): NonNullable<NonNullable<HistorySummary["present"]>["finances"]>["states"] => {
    const b = budgetDe(state, e);
    const c = b && s.founded && s.mort === null ? capitaleDe(state, index, e) : -1;
    if (!b || c < 0) return [];
    const guerre = state.guerres.enCours.some((w) => w.chefs.includes(e) || w.allies[0].includes(e) || w.allies[1].includes(e));
    // La forme et le commandement ne sont pas dans le budget : ils se lisent à la capitale, sous la levée décidée.
    const f = { ...etatDesFinancesDeLHistoire(state, monde, e, c, villeDuBudget(state, monde, c, guerre), year), armesEcrites: { levy: LEVIES[b.levee]! } };
    const coupes = b.ordre.slice(b.payes).filter((p) => b.sans[p]! >= 1 && b.sans[p]! <= ANS_SANS_LE_POSTE);
    return [[s.id, b.assiette, rang(TAX_FORMS, regimeFiscal(f).form), b.percepteur, b.levee, rang(COMMANDS, regimeDesArmes(f).command), b.ordre.slice(0, b.payes), coupes, b.sansSolde > 0 ? 1 : 0]];
  });
  return { states, garrisons: monde.siteIds.filter((_, i) => state.sites[i]!.founded && garnison(state, i)) };
}

export interface AnneeDesComptes {
  guerre: boolean;
  crises: number;
  epidemie: boolean;
}

/** Le trésor de l'État `e` après l'année : ce qu'il perçoit, son armée, ses crises, puis les postes que le reste permet. */
export function depenser(state: WorldSimState, year: number, monde: MondeSim, tp: TravailPolitique, e: number, m: AnneeDesComptes, emit: Emit): number {
  const f = state.finances!;
  const c = tp.capitale[e] ?? -1;
  while (f.budgets.length < state.states.length) f.budgets.push(null);
  const avant = f.budgets[e]!;
  const tresor = state.economie.tresor[e]!;
  if (c >= 0 && state.politique.maitre[c] === e && (avant === null || (year - state.startYear + e) % PAS_DU_BUDGET === 0)) f.budgets[e] = relireLeBudget(state, monde, tp, e, c, m.guerre, m.epidemie, year, avant);
  const b = f.budgets[e];
  // Un État qui a perdu sa capitale avant son premier budget paie son armée, et c'est tout.
  if (!b) return borner(tresor + 1 - coutDeLArmee("paid", m.guerre) - COUT_CRISE * m.crises);
  // Une épidémie n'attend pas le prochain budget : le soin passe devant, et y reste jusque-là.
  if (m.epidemie && b.ordre[0] !== SOIN) b.ordre = [SOIN, ...b.ordre.filter((p) => p !== SOIN)];
  const levy = LEVIES[b.levee]!;
  const recette = PERCEPTEURS[COLLECTORS[b.percepteur]!].rendement - (b.remise !== null && b.remise >= year ? REMISE : 0);
  const surplus = recette - coutDeLArmee(levy, m.guerre) - COUT_CRISE * m.crises;
  b.coupes = coupesDeLAnnee(b.coupes, tresor, b.ordre.length);
  b.payes = postesPayes(b.ordre.length, surplus, tresor, b.coupes);
  for (let p = 0; p < POSTES.length; p++) {
    const k = b.ordre.indexOf(p);
    // Un poste que plus personne ne réclame n'est pas une promesse rompue : on l'oublie.
    if (k < 0) b.sans[p] = -1;
    else if (k < b.payes) b.sans[p] = 0;
    else if (b.sans[p]! >= 0) b.sans[p]! += 1;
  }
  const apres = borner(tresor + surplus - PRIX_D_UN_POSTE * b.payes);
  b.sansSolde = apres < 0 && seMutine(levy) ? b.sansSolde + 1 : 0;
  if (b.sansSolde === ANS_SANS_SOLDE) seMutiner(state, year, monde, e, c, emit);
  if ((year - state.startYear + e) % PAS_DU_BUDGET === 0) eteindre(state, year, e, b, emit);
  return apres;
}
const borner = (x: number) => Math.min(TRESOR_MAX, Math.max(TRESOR_MIN, x));

/** Ce qui a vidé les coffres, au journal : la dette de l'État, quand une ville lui a prêté. */
function faute(state: WorldSimState, e: number): Cause {
  const dette = state.monnaie?.detteEn[e] ?? null;
  return { kind: "faute_d_argent", because: dette === null ? [] : [eventId("debt", dette, state.states[e]!.id)] };
}

/** Deux ans sans solde. Ce qu'elle réclame devient une contestation de la capitale (`contestations.ts`), et peut-être un coup de force. */
function seMutiner(state: WorldSimState, year: number, monde: MondeSim, e: number, c: number, emit: Emit): void {
  if (c < 0) return;
  const etat = state.states[e]!;
  etat.stabilite = Math.max(0, etat.stabilite - MUTINERIE);
  emit({ kind: "mutiny", year, stateId: etat.id, siteId: monde.siteIds[c]! }, faute(state, e));
}

/** Dix ans sans le poste qui les tenait : les usages qu'il payait s'éteignent dans les villes de l'État. Ceux qu'une ville vient d'adopter tiennent encore. */
function eteindre(state: WorldSimState, year: number, e: number, b: BudgetSim, emit: Emit): void {
  for (const [p, poste] of POSTES.entries()) {
    if (b.sans[p]! < ANS_SANS_LE_POSTE) continue;
    for (const trace of TRACES_D_UN_POSTE[poste] ?? []) {
      let villes = 0;
      const r = CLES_DE_TRACES.indexOf(trace);
      for (let i = 0; i < state.politique.maitre.length; i++) {
        if (state.politique.maitre[i] !== e || !aLaTrace(state, i, trace) || !state.reponses!.traces[i]!.some((x) => x[0] === r && year - x[2] >= ANS_SANS_LE_POSTE)) continue;
        oter(state, i, trace);
        villes += 1;
      }
      if (villes > 0) emit({ kind: "usage_lost", year, stateId: state.states[e]!.id, trace, siteCount: villes }, faute(state, e));
    }
  }
}

/** En dessous, quelques familles : personne ne les compte à part. */
const PART_QUI_SE_VOIT = 0.01;

/** L'année finie : les gens que ses violences et ses exodes ont chassés, là où ils sont arrivés. */
export function compterLesRefugies(state: WorldSimState, year: number, tc: TravailContestations, journal: readonly SimEvent[], debut: number): void {
  const f: FinancesSim | undefined = state.finances;
  if (f === undefined) return;
  f.refugies = f.refugies.filter((r) => year - r[2] < ANS_DES_REFUGIES && state.sites[r[0]]!.founded);
  const arriver = (id: string, gens: number) => {
    const i = tc.sites.get(id) ?? -1;
    if (i < 0 || !state.sites[i]!.founded) return;
    const part = Math.round(1000 * Math.min(1, gens / Math.max(1, state.population.pop[i]!))) / 1000;
    if (part >= PART_QUI_SE_VOIT) f.refugies.push([i, part, year]);
  };
  for (let q = debut; q < journal.length; q++) {
    const x = journal[q]!;
    if (x.kind === "violence" && x.toSiteId !== null) arriver(x.toSiteId, x.fled);
    else if (x.kind === "exodus") for (const id of x.toSiteIds) arriver(id, x.people / x.toSiteIds.length);
  }
}
