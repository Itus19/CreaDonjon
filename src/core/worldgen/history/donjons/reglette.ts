import type { NiveauVisite } from "../../../rules/donjonsEtat";
import { avecLesEcarts, type Niveau } from "./niveau";

/**
 * V4-359 (`specs/histoire-du-monde.md` §32.11, esquisse A) — la réglette d'un
 * lieu : les niveaux où l'on est allé, les descentes qu'on y connaît, et le
 * niveau qu'une descente promet. Le nombre total ne se dit jamais (règle
 * absolue 5) ; un niveau sans descente connue ne dit pas s'il est le dernier.
 * Module PUR.
 */
export interface CranDeReglette {
  rang: number;
  etat: "seen" | "here" | "unknown";
  /** Combien de salles on y connaît. */
  salles: number;
  /** Les salles où une descente s'ouvre, parmi celles où l'on est entré : des rangs de `Niveau.salles`. */
  descentes: number[];
}

/** `niveauAu` : le niveau d'un rang, tel qu'il se tire ; ses écarts se posent ici. `escalierDuMj` : ce rang a des pièces à la main du MJ, dont la descente se voit. */
export function regletteDe(p: { visites: Readonly<Record<string, NiveauVisite>>; ici: number; niveauAu: (rang: number) => Niveau | null; escalierDuMj?: boolean }): CranDeReglette[] {
  const crans = Object.entries(p.visites)
    .map(([r, v]) => ({ rang: Number(r), v }))
    .sort((a, b) => a.rang - b.rang)
    .flatMap(({ rang, v }): CranDeReglette[] => {
      const tire = p.niveauAu(rang);
      if (!tire) return [];
      const n = avecLesEcarts(tire, v.changes);
      const vues = new Set(v.rooms ?? []);
      return [{ rang, etat: rang === p.ici ? "here" : "seen", salles: vues.size, descentes: n.descentes.filter((d) => d.acces !== "hidden" && vues.has(n.salles[d.salle]!.id)).map((d) => d.salle) }];
    });
  const bas = crans.at(-1);
  if (bas && (bas.descentes.length > 0 || (p.escalierDuMj && bas.rang === p.ici))) crans.push({ rang: bas.rang + 1, etat: "unknown", salles: 0, descentes: [] });
  return crans;
}
