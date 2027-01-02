import { capaciteDuTerroir } from "../../../milieu";
import type { Mesure, Passage, Verification } from "./banc";
import { reseauDuPresent } from "./present";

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

/** Les derniers siècles où l'on compte les chemins qui changent, sur un réseau déjà fait. */
const SIECLES_DU_RESEAU = 2;
const ANS_D_UN_RESEAU_FAIT = 1_000;

/** V5-18 (§35.8) — les chemins qui naissent, grandissent ou se perdent en un siècle, pour cent chemins tracés. */
function changementsDesChemins({ sim, annees }: Passage): Mesure {
  const r = annees >= ANS_D_UN_RESEAU_FAIT ? reseauDuPresent({ sim }) : null;
  if (!r) return { compte: 0, total: 0 };
  const depuis = sim.state.presentYear - 100 * SIECLES_DU_RESEAU;
  return { compte: sim.journal.filter((e) => (e.kind === "road_built" || e.kind === "road_lost") && e.year >= depuis).length / SIECLES_DU_RESEAU, total: r.traces / 100 };
}

/** Jugée sur les mondes au présent libre : la moyenne des mondes. */
export const VERIFICATIONS_TERRE: readonly Verification[] = [
  { cle: "terre_et_taille", libelle: "Lien entre ce que la terre nourrit et la taille des villes, à mi-histoire (sans objet quand la carte donne les tailles)", min: 0.5, mesure: lienDeLaTerreAuxVilles },
  {
    cle: "chemins_traces",
    libelle: "Chemins tracés parmi ceux que le relief permet entre deux villes vivantes (sans objet quand la carte donne les routes)",
    min: 0.35,
    max: 0.85,
    pourcent: true,
    mesure: ({ sim }) => {
      const r = reseauDuPresent({ sim });
      return { compte: r?.traces ?? 0, total: r?.possibles ?? 0 };
    },
  },
  {
    cle: "chemins_devenus_routes",
    libelle: "Chemins tracés devenus des routes (sans objet quand la carte donne les routes)",
    min: 0.05,
    max: 0.35,
    pourcent: true,
    mesure: ({ sim }) => {
      const r = reseauDuPresent({ sim });
      return { compte: r?.routes ?? 0, total: r?.traces ?? 0 };
    },
  },
  { cle: "chemins_qui_changent", libelle: "Chemins qui changent par siècle, pour cent tracés, les deux derniers siècles d'une histoire de mille ans ou plus (sans objet quand la carte donne les routes)", min: 1, max: 15, mesure: changementsDesChemins },
];
