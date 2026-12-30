import { formeDeSociete } from "../../groupes";
import { changementDuTravail, regimeDeTravail, SECTEURS, type RegimeDeTravail, type VilleDuTravail } from "../../travail";
import type { HistoryEvent } from "../simulate";
import { formeLueDansLHistoire } from "./contestations";
import type { WorldSimState } from "./etat";
import type { Cause } from "./journal";
import type { MondeSim } from "./monde";
import { releverLesBras, villeDuTravailDeLHistoire } from "./travail";

/**
 * V4-333 (`specs/societes.md` §5.3 et §5.6) — les bascules du travail. Tous les
 * cinq ans, au pas lent de la société, chaque ville relit le régime de ses
 * secteurs ; quand un axe a changé, elle l'écrit au journal (`labour_shift`)
 * avec sa cause. **Un seul secteur par ville et par pas** : les autres attendent
 * le pas suivant. Le régime lu par le reste de l'histoire, lui, est toujours
 * celui du jour (`travail.ts`) : ce qu'on garde ici n'est que ce qui a été dit,
 * hors de l'instantané. Rien ne vit ici tant que le réglage `travail` n'est pas `alive`.
 */

export const PAS_DU_TRAVAIL = 5;
const AXES = ["owner", "bond", "wage_setter", "entry"] as const;

/** Par ville et par secteur, le régime qu'on a dit, et la ville telle qu'elle était alors (pour nommer la cause). */
type Dit = { regime: RegimeDeTravail; ville: VilleDuTravail } | null;
const DITS = new WeakMap<WorldSimState, Dit[][]>();

type Emit = (event: HistoryEvent, cause?: Cause) => void;

export function stepTravail(state: WorldSimState, year: number, monde: MondeSim, enGuerre: ArrayLike<number>, emit: Emit): void {
  if (monde.secteurs === undefined || (year - state.startYear) % PAS_DU_TRAVAIL !== 0) return;
  releverLesBras(state, year);
  const dits = DITS.get(state) ?? monde.siteIds.map(() => SECTEURS.map((): Dit => null));
  DITS.set(state, dits);
  while (dits.length < monde.siteIds.length) dits.push(SECTEURS.map((): Dit => null));
  for (let i = 0; i < monde.siteIds.length; i++) {
    const ici = dits[i]!;
    if (!state.sites[i]!.founded) {
      ici.fill(null);
      continue;
    }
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
      const axe = AXES.find((a) => dit.regime[a] !== regime[a]);
      if (axe === undefined || ditCeTour) continue;
      const cause = changementDuTravail(dit.ville, ville, s)?.cause ?? "values";
      emit({ kind: "labour_shift", year, siteId: monde.siteIds[i]!, sector: s, axis: axe, from: dit.regime[axe], to: regime[axe], reason: cause }, { kind: "travail", because: [] });
      ici[k] = { regime, ville };
      ditCeTour = true;
    }
  }
}
