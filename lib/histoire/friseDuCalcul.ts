import { FAMILLES_DU_CALCUL, type FamilleDuCalcul, type MessageDAvancement } from "@/src/core/worldgen/history/calculEnFond";

/**
 * V3.2-197 (esquisse C choisie le 7 décembre) — la frise qui se dessine : une
 * case par siècle, remplie à la fin du siècle, colorée par ce qu'il a vécu.
 * Les messages portent des comptes depuis le début ; chaque case montre ceux
 * de son seul siècle, en hauteurs relatives au siècle le plus chargé. Pur.
 */
export interface CaseDeSiecle {
  siecle: number;
  /** `null` : siècle pas encore vécu. */
  comptes: Record<FamilleDuCalcul, number> | null;
  /** Hauteur de chaque famille dans la case, en pour cent (leur somme ne dépasse pas 100). */
  hauteurs: Record<FamilleDuCalcul, number>;
}

const RIEN: Record<FamilleDuCalcul, number> = { fondations: 0, guerres: 0, chutes: 0, fleaux: 0 };

export function casesDeLaFrise(avancements: readonly MessageDAvancement[]): CaseDeSiecle[] {
  const sur = avancements.at(-1)?.sur ?? 0;
  const parSiecle = new Map<number, Record<FamilleDuCalcul, number>>();
  let avant = RIEN;
  for (const a of avancements) {
    parSiecle.set(a.siecle, Object.fromEntries(FAMILLES_DU_CALCUL.map((f) => [f, Math.max(0, a.compteParFamille[f] - avant[f])])) as Record<FamilleDuCalcul, number>);
    avant = a.compteParFamille;
  }
  const total = (c: Record<FamilleDuCalcul, number>) => FAMILLES_DU_CALCUL.reduce((n, f) => n + c[f], 0);
  const plusCharge = Math.max(1, ...[...parSiecle.values()].map(total));
  return Array.from({ length: sur }, (_, k) => {
    const comptes = parSiecle.get(k + 1) ?? null;
    const hauteurs = comptes ? (Object.fromEntries(FAMILLES_DU_CALCUL.map((f) => [f, Math.round((comptes[f] / plusCharge) * 1000) / 10])) as Record<FamilleDuCalcul, number>) : RIEN;
    return { siecle: k + 1, comptes, hauteurs };
  });
}

/** V4-266 — un avancement de plus ; quand l'histoire recommence (un autre essai), la frise repart de rien. */
export function suivre(avant: readonly MessageDAvancement[], m: MessageDAvancement): MessageDAvancement[] {
  return avant.at(-1)?.essai === m.essai ? [...avant, m] : [m];
}
