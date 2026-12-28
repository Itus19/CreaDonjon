/**
 * V4-210 — ce qu'une peinture du plan (le terrain, les cases d'un piège) change, dit avant de valider. Une case
 * repeinte d'une autre sorte compte comme peinte ; une case effacée est une case qui n'a plus rien.
 */
export interface CasePeinte {
  c: number;
  r: number;
  /** La sorte de la case ; absente quand il n'y en a qu'une (un piège). */
  k?: string;
}

export interface BilanDePeinture {
  peintes: number;
  effacees: number;
}

const ici = (x: CasePeinte) => `${x.c}:${x.r}`;

export function bilanDePeinture(avant: readonly CasePeinte[], apres: readonly CasePeinte[]): BilanDePeinture {
  const sorteAvant = new Map(avant.map((x) => [ici(x), x.k ?? ""]));
  const restantes = new Set(apres.map(ici));
  return {
    peintes: apres.filter((x) => sorteAvant.get(ici(x)) !== (x.k ?? "")).length,
    effacees: avant.filter((x) => !restantes.has(ici(x))).length,
  };
}

export const peintureChangee = (b: BilanDePeinture): boolean => b.peintes + b.effacees > 0;

export const sommeDesBilans = (bilans: readonly BilanDePeinture[]): BilanDePeinture =>
  bilans.reduce((s, b) => ({ peintes: s.peintes + b.peintes, effacees: s.effacees + b.effacees }), { peintes: 0, effacees: 0 });
