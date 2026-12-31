import { tirerLaCellule, type TirageDeCellule } from "./cellule";
import type { MondeDeLaContree } from "./monde";
import { KM_PRES_DE_L_EAU, type Regime } from "./reglages";
import { SOL } from "./sol";
import { rangChezElle } from "./fenetre";

/** V5-11 — les cibles du §12.3 et leur mesure sur un pays entier : les tests et l'aperçu les lisent, le jeu jamais. */
export interface MesuresDuPays {
  regime: Regime;
  ruraux: number;
  /** Pour mille ruraux. */
  villages: number;
  hameaux: number;
  /** Cases pour cent ruraux. */
  champs: number;
  patures: number;
  /** Part, en pour cent, des gens des villages et hameaux à moins de 5 km d'une voie ou d'une eau. */
  presDeLEau: number;
}

type Fourchette = readonly [number, number];
export const CIBLES: Readonly<Record<Regime, Readonly<Record<"villages" | "hameaux" | "champs" | "patures" | "presDeLEau", Fourchette>>>> = {
  plaine: { villages: [3, 5], hameaux: [4, 8], champs: [1.2, 2], patures: [0.5, 1], presDeLEau: [70, 100] },
  collines: { villages: [2, 4], hameaux: [6, 12], champs: [1.5, 2.5], patures: [1, 2], presDeLEau: [60, 100] },
  montagne: { villages: [1, 2], hameaux: [10, 16], champs: [0.5, 1.5], patures: [2, 4], presDeLEau: [80, 100] },
  desert: { villages: [0, 2], hameaux: [2, 6], champs: [0.3, 1], patures: [2, 5], presDeLEau: [95, 100] },
};

/** Les mesures d'un pays, sur ses cellules du régime le plus peuplé ; `null` s'il n'a pas de ruraux. */
export function mesurerLePays(monde: MondeDeLaContree, siteId: string): MesuresDuPays | null {
  const siennes = (monde.pays.get(siteId) ?? []).map((c) => monde.cellules[c]!).filter((c) => c.ruraux > 0);
  const parRegime = new Map<Regime, number>();
  for (const c of siennes) parRegime.set(c.regime, (parRegime.get(c.regime) ?? 0) + c.ruraux);
  const regime = [...parRegime].sort((a, b) => b[1] - a[1])[0]?.[0];
  if (!regime) return null;
  return mesurer(regime, parRegime.get(regime)!, siennes.filter((c) => c.regime === regime).map((c) => tirerLaCellule(monde, c.numero)));
}

export function mesurer(regime: Regime, ruraux: number, tirages: readonly TirageDeCellule[]): MesuresDuPays {
  const cases = (...genres: number[]) => tirages.reduce((n, t) => n + t.sol.reduce((m, s) => m + (genres.includes(s) ? 1 : 0), 0), 0);
  const habitats = tirages.flatMap((t) => t.habitats.map((h) => ({ h, k: rangChezElle(t, h.i, h.j)!, t })));
  const gens = habitats.reduce((n, x) => n + x.h.population, 0);
  const proches = habitats.filter((x) => Math.min(x.t.socle.eaux.toute[x.k]!, x.t.socle.voies.pres[x.k]!) <= KM_PRES_DE_L_EAU).reduce((n, x) => n + x.h.population, 0);
  return {
    regime,
    ruraux,
    villages: (habitats.filter((x) => x.h.genre === "village").length / ruraux) * 1000,
    hameaux: (habitats.filter((x) => x.h.genre === "hameau").length / ruraux) * 1000,
    champs: (cases(SOL.champ, SOL.verger) / ruraux) * 100,
    patures: (cases(SOL.pature) / ruraux) * 100,
    presDeLEau: gens === 0 ? 100 : (proches / gens) * 100,
  };
}
