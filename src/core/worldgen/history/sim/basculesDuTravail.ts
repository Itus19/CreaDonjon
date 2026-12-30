import { formeDeSociete } from "../../groupes";
import { changementDuTravail, regimeDeTravail, SECTEURS, type Bras, type CauseDuTravail, type RegimeDeTravail, type VilleDuTravail } from "../../travail";
import type { HistoryEvent } from "../simulate";
import { formeLueDansLHistoire } from "./contestations";
import type { WorldSimState } from "./etat";
import type { Cause } from "./journal";
import type { MondeSim } from "./monde";
import { brasDe, lesLoisDuTravail, releverLesBras, villeDuTravailDeLHistoire } from "./travail";

/**
 * V4-333 (`specs/societes.md` §5.3 et §5.6) — les bascules du travail. Au pas
 * lent de la société, chaque ville relit à son tour (une fois tous les vingt
 * ans) le régime de ses secteurs ; quand un axe a changé, elle l'écrit au journal
 * (`labour_shift`) avec sa cause. Ce qui frappe d'un coup (les bras qui manquent
 * ou abondent, une loi du travail) fait relire la ville hors de son tour, et se
 * dit aussitôt ; ce qui glisse (les valeurs, un édit, une guilde) doit tenir deux
 * lectures avant d'être dit, pour que l'usage ne batte pas au gré d'un seuil.
 * **Un seul secteur par ville et par pas** : les autres attendent le pas suivant.
 * Le régime lu par le reste de l'histoire, lui, est toujours celui du jour
 * (`travail.ts`) : ce qu'on garde ici n'est que ce qui a été dit, hors de
 * l'instantané. Rien ne vit ici tant que le réglage `travail` n'est pas `alive`.
 */

export const PAS_DU_TRAVAIL = 5;
/** Une ville relit son travail une fois en vingt ans (choix maison, comme la parenté). */
const TOURS = 4;
const AXES = ["owner", "bond", "wage_setter", "entry"] as const;
/** Les causes qui frappent d'un coup : dites dès la première lecture. */
const SOUDAINES: ReadonlySet<CauseDuTravail> = new Set(["hands_short", "hands_plenty", "enclosure", "wage_cap"]);

/** Par ville et par secteur, le régime qu'on a dit, la ville telle qu'elle était alors (pour nommer la cause), et le régime lu depuis, en attente d'être tenu. */
type Dit = { regime: RegimeDeTravail; ville: VilleDuTravail; lu?: RegimeDeTravail } | null;
type Memoire = { secteurs: Dit[][]; bras: (Bras | undefined)[]; lois: string[] };
const DITS = new WeakMap<WorldSimState, Memoire>();

type Emit = (event: HistoryEvent, cause?: Cause) => void;
const memes = (a: RegimeDeTravail, b: RegimeDeTravail) => a.owner === b.owner && a.bond === b.bond && a.wage_setter === b.wage_setter && a.entry === b.entry;
const cleDesLois = (l: VilleDuTravail["lois"]) => `${l?.wage_cap === true ? 1 : 0}${l?.enclosure === true ? 1 : 0}`;

export function stepTravail(state: WorldSimState, year: number, monde: MondeSim, enGuerre: ArrayLike<number>, emit: Emit): void {
  if (monde.secteurs === undefined || (year - state.startYear) % PAS_DU_TRAVAIL !== 0) return;
  releverLesBras(state, year);
  const tour = (year - state.startYear) / PAS_DU_TRAVAIL;
  const m = DITS.get(state) ?? { secteurs: [], bras: [], lois: [] };
  DITS.set(state, m);
  while (m.secteurs.length < monde.siteIds.length) {
    m.secteurs.push(SECTEURS.map((): Dit => null));
    m.bras.push(undefined);
    m.lois.push("00");
  }
  for (let i = 0; i < monde.siteIds.length; i++) {
    const ici = m.secteurs[i]!;
    if (!state.sites[i]!.founded) {
      ici.fill(null);
      continue;
    }
    // Hors de son tour, la ville ne se relit que si ses bras ou ses lois du travail ont changé.
    const bras = brasDe(state, monde, i, year);
    const lois = cleDesLois(lesLoisDuTravail(state, i).lois);
    const soudain = bras !== m.bras[i] || lois !== m.lois[i];
    if (!soudain && (tour + i) % TOURS !== 0 && !ici.every((d) => d === null)) continue;
    m.bras[i] = bras;
    m.lois[i] = lois;
    const e = state.politique.maitre[i]!;
    const v = formeLueDansLHistoire(state, monde, i, e >= 0 && enGuerre[e] === 1);
    const ville = villeDuTravailDeLHistoire(state, monde, i, v, formeDeSociete(v));
    if (ville === null) continue;
    let ditCeTour = false;
    for (const [k, s] of SECTEURS.entries()) {
      if (ville.poids[s] <= 0) {
        ici[k] = null;
        continue;
      }
      const regime = regimeDeTravail(ville, s);
      const dit = ici[k];
      // La première lecture ne se dit pas : c'est l'état des choses.
      if (dit === null) {
        ici[k] = { regime, ville };
        continue;
      }
      if (memes(dit.regime, regime)) {
        delete dit.lu;
        continue;
      }
      if (ditCeTour) continue;
      // Sans rien de soudain, la cause ne se cherche (elle coûte) qu'une fois le régime tenu.
      const tenu = dit.lu !== undefined && memes(dit.lu, regime);
      const cause = soudain || tenu ? (changementDuTravail(dit.ville, ville, s)?.cause ?? "values") : null;
      if (cause === null || (!SOUDAINES.has(cause) && !tenu)) {
        dit.lu = regime;
        continue;
      }
      const axe = AXES.find((a) => dit.regime[a] !== regime[a])!;
      emit({ kind: "labour_shift", year, siteId: monde.siteIds[i]!, sector: s, axis: axe, from: dit.regime[axe], to: regime[axe], reason: cause }, { kind: "travail", because: [] });
      ici[k] = { regime, ville };
      ditCeTour = true;
    }
  }
}
