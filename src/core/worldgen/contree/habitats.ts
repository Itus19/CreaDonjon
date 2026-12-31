import { SeededRng } from "../../dice/rng";
import { lieuDe, metiersDe, ressourcesDe } from "../milieu";
import { voisinesDe } from "./cadre";
import { EAU, LOIN } from "./eau";
import { graineDuBatisseur, type MondeDeLaContree } from "./monde";
import { KM_DE_L_OASIS, KM_PRES_DE_L_EAU, REGLAGES } from "./reglages";
import { SOL, type Socle, type Sols } from "./sol";
import { hasard } from "./trace";

/**
 * V5-11, rang 5 (§12.3) — les villages et les hameaux d'une cellule : leur
 * nombre sort de ses ruraux, leur place des champs, de l'eau et des voies,
 * leur métier de ce qui les entoure et de ce que le pays produit
 * (`metiersDe`). Tirés par cellule, rien ne traverse.
 */
export const METIERS_DE_CAMPAGNE = ["labour", "elevage", "peche", "mine", "bois", "carriere"] as const;
export type MetierDeCampagne = (typeof METIERS_DE_CAMPAGNE)[number];

export interface Habitat {
  /** La case, et rien d'autre : c'est sa place qui nomme un village (ADR 0222, jamais un rang). */
  id: string;
  genre: "village" | "hameau";
  i: number;
  j: number;
  population: number;
  metier: MetierDeCampagne;
}

/** Le métier de `metiersDe` que chacun de ceux-ci fait vivre. */
const METIER_DE_VILLE: Readonly<Record<MetierDeCampagne, readonly string[]>> = {
  labour: ["paysan·ne"],
  elevage: ["éleveur·euse"],
  peche: ["pêcheur·euse"],
  mine: ["mineur·euse", "saunier·ère", "orfèvre"],
  bois: ["bûcheron·ne"],
  carriere: ["carrier·ère"],
};
/** Une bouche de plus au village quand la terre porte de quoi vivre d'autre chose que d'elle. */
const PART_DE_BASE: Readonly<Record<MetierDeCampagne, number>> = { labour: 10, elevage: 6, peche: 4, mine: 0, bois: 0, carriere: 0 };
/** La part des habitats qu'on pose à moins de 5 km d'une voie ou d'une eau (§12.3) avant de regarder ailleurs. */
const PART_PRES_D_UN_PASSAGE = 0.92;
const PENTE_D_UN_VILLAGE = 200;
/** Entre deux villages, entre un hameau et le voisin ; on se serre quand la place manque. */
const KM_ENTRE_VILLAGES = 4;
const KM_ENTRE_HAMEAUX = 2;
/** Autour d'une ville, ce sont ses faubourgs. */
const KM_DE_LA_VILLE = 1.5;

export function batirLesHabitats(monde: MondeDeLaContree, numero: number, socle: Socle, sols: Sols): Habitat[] {
  const c = monde.cellules[numero]!;
  if (c.ruraux === 0) return [];
  const { terrain: t, eaux, voies } = socle;
  const { sol } = sols;
  const { l, i0, j0 } = t.cadre;
  const rng = new SeededRng(graineDuBatisseur(monde, numero, "habitats"));
  const graine = graineDuBatisseur(monde, numero, "place");
  const reglage = REGLAGES[c.regime];
  const place = (k: number) => ({ i: i0 + (k % l), j: j0 + Math.floor(k / l) });
  const villes = [...monde.villes.values()].filter((v) => Math.hypot(v.x - c.x, v.y - c.y) < 3 * monde.espacement);

  /** Combien de cases de ce sol à deux cases à la ronde. */
  const autour = (k: number, genres: readonly number[]) => {
    let combien = 0;
    for (let dv = -2; dv <= 2; dv++) for (let du = -2; du <= 2; du++) {
      const s = sol[k + dv * l + du];
      if (s !== undefined && genres.includes(s)) combien++;
    }
    return combien;
  };
  const siennes: { k: number; i: number; j: number; note: number }[] = [];
  for (let k = 0; k < sol.length; k++) {
    if (sol[k] === SOL.hors || sol[k] === SOL.eau || sol[k] === SOL.neige && c.regime !== "montagne" || t.pente[k]! > PENTE_D_UN_VILLAGE) continue;
    if (c.regime === "desert" && eaux.douce[k]! > KM_DE_L_OASIS) continue;
    const { i, j } = place(k);
    if (villes.some((v) => Math.hypot(v.x - i - 0.5, v.y - j - 0.5) < KM_DE_LA_VILLE)) continue;
    const note = 0.35 * autour(k, [SOL.champ, SOL.verger]) + 0.12 * autour(k, [SOL.pature]) + 2 * (1 - eaux.douce[k]! / LOIN) + 2 * (1 - voies.pres[k]! / LOIN) - t.pente[k]! / 80 + 3 * hasard(graine, i, j);
    siennes.push({ k, i, j, note });
  }
  siennes.sort((a, b) => b.note - a.note || a.k - b.k);

  const poses: { k: number; i: number; j: number; genre: Habitat["genre"] }[] = [];
  /** Pose jusqu'à `combien` habitats parmi ces places, d'abord bien écartés, puis plus serrés ; rend ce qui n'a pas trouvé place. */
  const poserParmi = (places: typeof siennes, genre: Habitat["genre"], combien: number, ecart: number) => {
    for (let serre = ecart; serre >= 1 && combien > 0; serre--) for (const p of places) {
      if (combien === 0) break;
      if (poses.some((q) => Math.abs(q.i - p.i) < serre && Math.abs(q.j - p.j) < serre)) continue;
      poses.push({ k: p.k, i: p.i, j: p.j, genre });
      combien--;
    }
    return combien;
  };
  const passantes = siennes.filter((p) => Math.min(eaux.toute[p.k]!, voies.pres[p.k]!) <= KM_PRES_DE_L_EAU);
  const poser = (genre: Habitat["genre"], combien: number, ecart: number) => {
    const surPassage = Math.round(combien * PART_PRES_D_UN_PASSAGE);
    poserParmi(siennes, genre, combien - surPassage + poserParmi(passantes, genre, surPassage, ecart), ecart);
  };
  /** 3,4 villages : trois, et un quatrième deux fois sur cinq. */
  const compte = (parMille: number) => {
    const x = (c.ruraux / 1000) * parMille;
    return Math.floor(x) + (rng.nextInt(1000) < (x % 1) * 1000 ? 1 : 0);
  };
  // Une cellule qui n'a pas de quoi peupler un village n'a que des hameaux.
  const villages = c.ruraux < reglage.amesDuVillage[0] ? 0 : compte(reglage.villages);
  const hameaux = compte(reglage.hameaux);
  poser("village", villages, KM_ENTRE_VILLAGES);
  poser("hameau", hameaux, KM_ENTRE_HAMEAUX);

  const ville = c.pays === null ? undefined : monde.villes.get(c.pays);
  const ressources = ville?.resources ?? ressourcesDe(monde.graine, ville?.id ?? `cellule-${numero}`, lieuDe({ biome: c.biome, climate: { elevation_m: c.altitude } }));
  const parts = metiersDe(lieuDe({ biome: c.biome, climate: { mean_temp_c: c.temperature, precipitation: c.pluie, elevation_m: c.altitude, coastal: c.aretes.some((a) => monde.cellules[a.voisine]!.eau === 1) }, river: c.eauDouce }), ressources, 0, false);

  return poses.map(({ k, i, j, genre }) => {
    const [min, max] = genre === "village" ? reglage.amesDuVillage : reglage.amesDuHameau;
    const pente = t.pente[k]! > 60 || autour(k, [SOL.roche]) >= 3;
    const salees = ressources.includes("salt") && (c.regime === "desert" || voisinesDe(t.cadre, k).some((v) => eaux.eau[v] === EAU.mer));
    /** Ce que la place permet : de rien (0) à tout à fait (1 et plus). */
    const permis: Record<MetierDeCampagne, number> = {
      labour: autour(k, [SOL.champ, SOL.verger]) / 8,
      elevage: autour(k, [SOL.pature]) / 6,
      peche: eaux.toute[k]! <= 1 ? 2 : 0,
      mine: (pente && (ressources.includes("metal") || ressources.includes("precious"))) || salees ? 1 : 0,
      bois: ressources.includes("timber") ? autour(k, [SOL.bois]) / 8 : 0,
      carriere: pente && ressources.includes("stone") ? 1 : 0,
    };
    const poids = METIERS_DE_CAMPAGNE.map((m) => Math.round(100 * permis[m] * (PART_DE_BASE[m] + parts.filter((p) => METIER_DE_VILLE[m].includes(p.key)).reduce((s, p) => s + p.share, 0))));
    let reste = rng.nextInt(Math.max(1, poids.reduce((a, b) => a + b, 0)));
    const metier = METIERS_DE_CAMPAGNE.find((_, m) => (reste -= poids[m]!) < 0) ?? (c.regime === "plaine" ? "labour" : "elevage");
    return { id: `${genre}:${i}:${j}`, genre, i, j, population: min + rng.nextInt(max - min + 1), metier };
  });
}
