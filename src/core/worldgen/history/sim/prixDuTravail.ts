import { formeDeSociete } from "../../groupes";
import { empriseDe } from "../../regimeAxes";
import { ECART_DU_PRIX, facteurDuPrixDuTravail, regimeDeTravail, SECTEURS } from "../../travail";
import { formeLueDansLHistoire } from "./contestations";
import type { WorldSimState } from "./etat";
import type { MondeSim } from "./monde";
import { brasDe, villeDuTravailDeLHistoire } from "./travail";

/**
 * V4-349 (§10.3) — au présent, `[ville, sa richesse rapportée à la moyenne du
 * monde, les vivres (100, remplis par `avecLesVivres`), le prix d'une journée de
 * travail, celui du travail qualifié]`, en centièmes. La journée se paie au prix
 * du secteur qui pèse le plus, le travail qualifié à celui des ateliers. Là où le
 * travail est resté simple, seuls les bras qui manquent ou abondent comptent.
 * Rapporté à la ville du milieu, comme la richesse l'est à la moyenne.
 */
export function prixDuTravailDuPresent(state: WorldSimState, monde: MondeSim): [string, number, number, number, number, (1 | 2)?][] {
  const vivantes = monde.siteIds.flatMap((_, i) => (state.sites[i]!.founded ? [i] : []));
  const moyenne = vivantes.reduce((n, i) => n + state.economie.richesse[i]!, 0) / Math.max(1, vivantes.length) || 1;
  const cent = (x: number) => Math.min(1_000, Math.max(0, Math.round(100 * x)));
  const prix = vivantes.map((i): [number, number, (1 | 2)?] => {
    const v = formeLueDansLHistoire(state, monde, i, false);
    const t = villeDuTravailDeLHistoire(state, monde, i, v, formeDeSociete(v));
    const bras = t ? null : brasDe(state, monde, i, state.year);
    const seul = bras === "short" ? 1 + ECART_DU_PRIX : bras === "plenty" ? 1 - ECART_DU_PRIX : 1;
    const premier = t ? SECTEURS.reduce((a, b) => (t.poids[b] > t.poids[a] ? b : a)) : null;
    // V4-350 : à qui sont les murs, quand la page ne pourra pas le déduire.
    const murs: [(1 | 2)?] = t && regimeDeTravail(t, "land").owner === "commons" ? [1] : empriseDe(v.emprise) === "mobilizes" ? [2] : [];
    return t && premier ? [facteurDuPrixDuTravail(t, premier), facteurDuPrixDuTravail(t, "workshops"), ...murs] : [seul, seul, ...murs];
  });
  // Dans un vieux monde plein, les bras abondent presque partout : la ville du milieu paie les gages ordinaires, les autres s'en écartent.
  const milieu = ([0, 1] as const).map((k) => prix.map((p) => p[k]).sort((a, b) => a - b)[Math.floor(prix.length / 2)] ?? 1);
  const ecart = (x: number, k: 0 | 1) => cent(Math.min(1 + ECART_DU_PRIX, Math.max(1 - ECART_DU_PRIX, x / milieu[k]!)));
  return vivantes.map((i, q) => [monde.siteIds[i]!, cent(state.economie.richesse[i]! / moyenne), 100, ecart(prix[q]![0], 0), ecart(prix[q]![1], 1), ...(prix[q]![2] ? ([prix[q]![2]] as [1 | 2]) : ([] as []))]);
}
