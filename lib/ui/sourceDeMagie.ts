import { creationEmplacement, pointsDUnEmplacement } from "@/src/core/rules/ensorceleur";

/**
 * V4-134 (esquisse 3A) — ce que l'onglet Magie montre de la Source de magie : chaque niveau
 * d'emplacement (restants, créés jusqu'au repos long, ce qu'une conversion rapporterait) et les
 * créations permises. Pur : le serveur revérifie tout (`sourceDeMagie.ts`).
 */
export interface LigneEmplacement {
  niveau: number;
  total: number;
  /** Restants, créés compris. */
  restants: number;
  /** Emplacements créés par Source de magie (le compte des dépensés sous zéro). */
  crees: number;
  /** Les points qu'une conversion rendrait maintenant (0 : rien à convertir ou points au maximum). */
  gain: number;
}

export interface CreationOfferte {
  niveau: number;
  cout: number;
  possible: boolean;
}

export function sourceDeMagieALaFiche(p: {
  slots: Readonly<Record<number, number>>;
  depenses: Readonly<Record<string, number>>;
  pointsMax: number;
  pointsUtilises: number;
  niveauEnsorceleur: number;
}): { lignes: LigneEmplacement[]; points: { restants: number; max: number }; creations: CreationOfferte[] } {
  const restantsPoints = Math.max(0, p.pointsMax - p.pointsUtilises);
  const niveaux = new Set([...Object.keys(p.slots).map(Number), ...Object.keys(p.depenses).map(Number)]);
  const lignes = [...niveaux]
    .filter((n) => n >= 1 && ((p.slots[n] ?? 0) > 0 || (p.depenses[String(n)] ?? 0) < 0))
    .sort((a, b) => a - b)
    .map((niveau) => {
      const total = p.slots[niveau] ?? 0;
      const utilises = p.depenses[String(niveau)] ?? 0;
      const restants = Math.max(0, total - utilises);
      return { niveau, total, restants, crees: Math.max(0, -utilises), gain: restants > 0 ? Math.min(pointsDUnEmplacement(niveau), Math.max(0, p.pointsUtilises)) : 0 };
    });
  const creations = [1, 2, 3, 4, 5].flatMap((niveau) => {
    const essai = creationEmplacement({ niveau, niveauEnsorceleur: p.niveauEnsorceleur, points: restantsPoints });
    if (essai.ok) return [{ niveau, cout: essai.cout, possible: true }];
    if (essai.raison === "points_insuffisants") {
      const prix = creationEmplacement({ niveau, niveauEnsorceleur: p.niveauEnsorceleur, points: 99 });
      return prix.ok ? [{ niveau, cout: prix.cout, possible: false }] : [];
    }
    return [];
  });
  return { lignes, points: { restants: restantsPoints, max: p.pointsMax }, creations };
}
