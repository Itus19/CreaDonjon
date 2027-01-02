import { capaciteDuTerroir } from "../../../milieu";
import type { Mesure, Passage, Verification } from "./banc";

/**
 * V5-17 (specs/histoire-du-monde.md §35.8) — là où la terre décide, elle se voit
 * dans la taille des villes : la corrélation entre ce que chaque ville vivante
 * peut nourrir et sa population, à la moitié de l'histoire, avant que les
 * guerres et les capitales récentes ne brouillent le lien. Sans objet ailleurs.
 */
function lienDeLaTerreAuxVilles({ world, sim, releve }: Passage): Mesure {
  if (!world.terreLibre) return { compte: 0, total: 0 };
  const terres = new Map([...world.sites, ...(world.freeSites ?? [])].flatMap((s) => (s.land ? [[s.id, capaciteDuTerroir(s.land)] as const] : [])));
  const points = sim.monde.siteIds.flatMap((id, i) => (releve.aMiHistoire[i]! > 0 && terres.has(id) ? [[terres.get(id)!, releve.aMiHistoire[i]!] as const] : []));
  const moyenne = (k: 0 | 1) => points.reduce((a, p) => a + p[k], 0) / points.length;
  const [mx, my] = [moyenne(0), moyenne(1)];
  const [xy, xx, yy] = points.reduce(([a, b, c], [x, y]) => [a + (x - mx) * (y - my), b + (x - mx) ** 2, c + (y - my) ** 2], [0, 0, 0]);
  return xx! * yy! > 0 ? { compte: xy! / Math.sqrt(xx! * yy!), total: 1 } : { compte: 0, total: 0 };
}

/** Jugée sur les mondes au présent libre : la moyenne des mondes. */
export const VERIFICATIONS_TERRE: readonly Verification[] = [
  { cle: "terre_et_taille", libelle: "Lien entre ce que la terre nourrit et la taille des villes, à mi-histoire (sans objet quand la carte donne les tailles)", min: 0.5, mesure: lienDeLaTerreAuxVilles },
];
