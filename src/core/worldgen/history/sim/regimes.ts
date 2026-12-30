import { deplacementDe, type FaitDuRegime } from "../../deplacements";
import { MORES_AXES, NB_AXES } from "../../moeurs";
import { deplacerLeRegime, regimeDepuisRangs, regimeEnRangs, type AxeDuRegime, type Regime } from "../../regimeAxes";
import { CLES_DE_TRACES } from "../../reponses";
import type { HistoryEvent } from "../simulate";
import { formeDeSociete } from "../../groupes";
import { tireSurLesSiens } from "../../depense";
import { budgetDe, leveeDe } from "./coffres";
import type { TravailContestations } from "./contestations";
import { formeLueDansLHistoire } from "./formeLue";
import { possedantsDeLHistoire } from "./travail";
import type { WorldSimState } from "./etat";
import { eventId, idOf, type Cause, type SimEvent } from "./journal";
import type { MondeSim } from "./monde";
import type { TravailPolitique } from "./politique";

/**
 * V4-277 (`specs/societes.md` §2.4) — les faits de l'année qui déplacent un
 * régime, lus au journal une fois l'année finie : ainsi une guerre, une foi ou
 * une puissance de cette année compte, et rien ne dépend d'une année passée que
 * l'état ne garderait pas. Les règles sont dans `worldgen/deplacements.ts`.
 */

type Emit = (event: HistoryEvent, cause?: Cause) => void;
const PIETE = MORES_AXES.indexOf("piety");
const ENTRAIDE = MORES_AXES.indexOf("mutual_aid");
const GUERRIER = MORES_AXES.indexOf("warlike");
/** Là où l'on croit au moins autant, une affaire de foi devient une affaire de pouvoir. */
const PIEUSE = 0.3;
const RICHE = 1.1;
const LONGUE_GUERRE = 10;
const TRESOR_DU_TRIBUT = 1;

/** Déplace un axe d'un État et l'écrit, avec le fait qui l'a causé ; `false` : rien n'a bougé. */
export function bougerLeRegime<A extends AxeDuRegime>(state: WorldSimState, e: number, axe: A, valeur: Regime[A], fait: FaitDuRegime | "voice_granted", year: number, because: string[], emit: Emit): boolean {
  const r = state.regimes!;
  const regime = regimeDepuisRangs(r.axes[e]!);
  const change = deplacerLeRegime(regime, r.vestiges[e]!, axe, valeur, year);
  if (!change) return false;
  r.axes[e] = regimeEnRangs(change.regime);
  r.vestiges[e] = change.vestiges;
  emit({ kind: "regime_change", year, stateId: state.states[e]!.id, axis: axe, from: regime[axe], to: valeur, fact: fait }, { kind: "regime", because });
  return true;
}

/** V4-341 (§7.5) — qui se bat vote ; qu'on paie, qu'on loue ou qu'on attache par serment n'y gagne aucune voix. */
const gagneVoixParLesArmes = (state: WorldSimState, e: number | undefined): boolean => {
  const levee = e === undefined ? null : leveeDe(state, e);
  return levee === null || !tireSurLesSiens(levee);
};

/** Le trésor est vide depuis tant d'années : il faut demander. */
const ANS_DE_COFFRES_VIDES = 5;
const TIERS = 1 / 3;
/** V4-341 (§7.4) — les entrées du consentement. Un pouvoir qui vit d'une rente ne convoque personne, et finit par se passer d'assemblée. */
function consentir(state: WorldSimState, monde: MondeSim, tp: TravailPolitique, noter: (e: number, fait: FaitDuRegime, because: string | null) => void): void {
  for (let e = 0; e < state.states.length; e++) {
    const b = budgetDe(state, e);
    const etat = state.states[e]!;
    const axes = state.regimes!.axes[e];
    if (b === null || !axes || !etat.founded || etat.mort !== null) continue;
    if (b.rente) {
      if (state.economie.tresor[e]! >= TRESOR_DU_TRIBUT) noter(e, "rent", null);
      continue;
    }
    if (state.politique.detteDepuis[e] !== ANS_DE_COFFRES_VIDES) continue;
    const dette = state.monnaie?.detteEn[e] ?? null;
    const because = dette === null ? null : eventId("debt", dette, etat.id);
    noter(e, "consent", because);
    const c = tp.capitale[e] ?? -1;
    if (c < 0 || ["owners", "adults"].includes(regimeDepuisRangs(axes).voice)) continue;
    const v = formeLueDansLHistoire(state, monde, c, tp.enGuerre[e] === 1);
    const part = possedantsDeLHistoire(state, monde, c, v, formeDeSociete(v));
    // Un monde où le travail ne se lit pas garde sa mesure d'avant : une capitale riche.
    if (part === undefined ? state.economie.richesse[c]! >= RICHE : part > TIERS) noter(e, "voice_bought", because);
  }
}

export function stepRegimes(state: WorldSimState, year: number, monde: MondeSim, t: TravailContestations, tp: TravailPolitique, journal: readonly SimEvent[], debut: number, emit: Emit): void {
  const r = state.regimes;
  if (r === undefined) return;
  while (t.etats.size < state.states.length) t.etats.set(state.states[t.etats.size]!.id, t.etats.size);

  const parEtat = new Map<number, Map<FaitDuRegime, string | null>>();
  const noter = (e: number | undefined, fait: FaitDuRegime, x: SimEvent) => {
    if (e !== undefined && e >= 0) noterSans(e, fait, idOf(x));
  };
  /** Un fait que le journal n'écrit pas : ce dont il découle, quand il y en a un. */
  const noterSans = (e: number, fait: FaitDuRegime, because: string | null) => {
    if (!r.axes[e]) return;
    const faits = parEtat.get(e) ?? new Map<FaitDuRegime, string | null>();
    if (!faits.has(fait)) faits.set(fait, because);
    parEtat.set(e, faits);
  };
  const e_ = (id: string | null) => (id === null ? undefined : t.etats.get(id));
  const capitale = (e: number | undefined) => (e === undefined ? -1 : (tp.capitale[e] ?? -1));
  const moeur = (e: number | undefined, axe: number) => (capitale(e) < 0 ? 0 : (state.moeurs?.villes[capitale(e) * NB_AXES + axe] ?? 0));

  for (let q = debut; q < journal.length; q++) {
    const x = journal[q]!;
    switch (x.kind) {
      case "ruler_death":
        noter(e_(x.stateId), "leader_dead", x);
        break;
      case "contest": {
        const e = e_(x.stateId);
        if (x.outcome === "coup") noter(e, "coup", x);
        if (x.outcome !== "charter") break;
        // Contre un petit cercle, une révolte gagnée a son meneur : c'est lui qui prend la place.
        if (e !== undefined && r.axes[e] && x.degree === "revolt" && regimeDepuisRangs(r.axes[e]).lawmaker === "council") noter(e, "leader_crowned", x);
        noter(e, "charter_won", x);
        break;
      }
      case "power_rise":
        if (x.conduct === "rules") noter(state.politique.maitre[t.sites.get(x.siteId) ?? -1], "power_rules", x);
        break;
      case "war_end": {
        const perdants = x.winner === "attackers" ? x.defenders : x.winner === "defenders" ? x.attackers : [];
        const autres = [...x.attackers, ...x.defenders].filter((id) => !perdants.includes(id));
        for (const id of perdants) noter(e_(id), "defeat", x);
        if (year - x.warYear >= LONGUE_GUERRE) for (const id of autres) if (gagneVoixParLesArmes(state, e_(id))) noter(e_(id), "arms_served", x);
        const vainqueur = x.winner === null ? undefined : e_((x.winner === "attackers" ? x.attackers : x.defenders)[0] ?? null);
        if (x.tribute && vainqueur !== undefined && state.economie.tresor[vainqueur]! >= TRESOR_DU_TRIBUT) noter(vainqueur, "rent", x);
        break;
      }
      case "edict":
        if (x.outcome === "issued" && (x.policy === "monopoly" || x.policy === "state_run")) noter(e_(x.stateId), "rent", x);
        break;
      case "debt": {
        // V4-341 : là où les finances vivent, une dette d'un an ne convoque personne ; cinq ans, si (plus bas).
        if (state.finances) break;
        const e = e_(x.stateId);
        if (e !== undefined && tp.enGuerre[e] === 1) noter(e, "consent", x);
        else if (e !== undefined && capitale(e) >= 0 && state.economie.richesse[capitale(e)]! >= RICHE) noter(e, "voice_bought", x);
        break;
      }
      case "schism":
      case "state_religion": {
        const e = e_(x.stateId);
        if (moeur(e, PIETE) >= PIEUSE) noter(e, "holy_law", x);
        break;
      }
      case "response": {
        const e = e_(x.stateId);
        const c = capitale(e);
        if (c < 0 || !state.reponses?.traces[c]?.some((y) => CLES_DE_TRACES[y[0]] === x.trace)) break;
        if (x.trace === "inquisition" && moeur(e, PIETE) >= PIEUSE) noter(e, "holy_law", x);
        if (x.trace === "persecution") noter(e, "purge", x);
        break;
      }
      case "violence": {
        const e = e_(x.stateId);
        if (x.form === "purge" && t.sites.get(x.siteId) === capitale(e)) noter(e, "purge", x);
        break;
      }
      default:
        break;
    }
  }

  if (state.finances) consentir(state, monde, tp, noterSans);

  for (const [e, faits] of [...parEtat].sort((a, b) => a[0] - b[0])) {
    if (!state.states[e]!.founded || state.states[e]!.mort !== null) continue;
    const d = deplacementDe(new Set(faits.keys()), regimeDepuisRangs(r.axes[e]!), r.vestiges[e]!, year, { entraide: moeur(e, ENTRAIDE), guerrier: moeur(e, GUERRIER) });
    if (d) bougerLeRegime(state, e, d.pas.axe, d.pas.valeur as never, d.fait, year, [faits.get(d.fait)!].filter((x) => x !== null), emit);
  }
}
