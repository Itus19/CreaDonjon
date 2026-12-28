import { denreeEnGros } from "../economie/negoce";
import type { FamilleDeDenree } from "../economie/familles";
import { poisonDuSrd, type Poison } from "../rules/afflictions";
import { priceCp } from "../rules/priceList";
import type { InventoryBlockData } from "../schemas/blocks/inventory";
import { PLANTS, type PlantUse, type ReserveFamily } from "./catalogue";
import { portionEnLivres, type Rarete } from "./recolte";
import { estUnPiedDuSac, vraiePlante, type SecretsDuSac } from "./sac";

/**
 * V4-77 (ADR 0149 §6) — ce qu'une plante fait et vaut. Le catalogue ne dit que
 * l'usage (`edible`, `medicinal`, `toxic`) ; chaque nombre vient d'une règle :
 * un poison du SRD, un prix du SRD ou de la table des denrées en gros.
 */

/** Le poison d'ingestion du SRD dont l'effet est immédiat et finit de lui-même : le gabarit de toute plante toxique. */
const GABARIT = "assassins-blood";

/** Le poison de cette plante, à son nom ; `null` : elle n'en est pas un. */
export function poisonDeLaPlante(species: string, label: string): Poison | null {
  if (!PLANTS.find((p) => p.key === species)?.wild?.uses.includes("toxic")) return null;
  const gabarit = poisonDuSrd(GABARIT);
  return gabarit ? { ...gabarit, nom: `Poison (${label.toLowerCase()})` } : null;
}

/** Une ration (SRD : 5 pa la journée) fait quatre portions ; sa matière en vaut la moitié, comme à la fabrication (SRD). */
const REPAS_CP = Math.floor(50 / 4 / 2);
/** Rare vaut cher : à la mesure des poids du tirage (6, 3, 1), arrondis. */
const PAR_RARETE: Record<Rarete, number> = { common: 1, uncommon: 3, rare: 10 };

const estUnSimple = (uses: readonly PlantUse[], famille: ReserveFamily) => famille === "herbs" || uses.includes("medicinal") || uses.includes("toxic");

/** Ce que vaut une portion à l'achat, en cuivre, avant le cours de la ville. */
export function valeurDUnePortion(p: { family: ReserveFamily; rarity: Rarete; uses: readonly PlantUse[] }): number {
  const auPoids = (cle: string, livres: number) => {
    const d = denreeEnGros(cle)!;
    return (priceCp(d.prix) / d.poidsLb) * livres;
  };
  const base = estUnSimple(p.uses, p.family) ? auPoids("herbes", portionEnLivres("herbs")) : p.family === "wood" ? auPoids("planches", portionEnLivres("wood")) : REPAS_CP;
  return Math.max(1, Math.round(base * PAR_RARETE[p.rarity]));
}

/** La valeur d'une espèce du catalogue, telle qu'une ligne du sac la nomme. Une bête vaut un repas. */
export function valeurDeLEspece(species: string, family: ReserveFamily): number {
  const w = PLANTS.find((p) => p.key === species)?.wild;
  return valeurDUnePortion({ family: w?.family ?? family, rarity: w?.rarity ?? "common", uses: w?.uses ?? ["edible"] });
}

/** V4-99 — un pied altéré qu'on sait nommer vaut dix fois une portion ordinaire : ce que la rareté vaut déjà entre espèces. */
export function valeurDUnPied(species: string, family: ReserveFamily): number {
  const w = PLANTS.find((p) => p.key === species)?.wild;
  return valeurDUnePortion({ family: w?.family ?? family, rarity: "common", uses: w?.uses ?? ["edible"] }) * PAR_RARETE.rare * PAR_RARETE[w?.rarity ?? "common"];
}

/** La denrée dont elle suit le cours en ville. */
export function denreeDeLaRecolte(species: string, family: ReserveFamily): FamilleDeDenree {
  const uses = PLANTS.find((p) => p.key === species)?.wild?.uses ?? ["edible"];
  if (family === "wood") return "timber";
  if (family === "fish") return "fish";
  if (family === "small_game" || family === "big_game" || family === "predators") return "meat";
  // V4-217 : une plante qui ne sert qu'à l'esprit suit le cours des drogues, donc la loi du pays.
  if (uses.length === 1 && uses[0] === "drug") return "drugs";
  return estUnSimple(uses, family) ? "remedies" : "produce";
}

/** L'outil dont ces plantes sont la matière : les simples pour l'herboriste, les toxiques pour l'empoisonneur. */
const USAGE_PAR_OUTIL: Readonly<Record<string, PlantUse>> = { "herbalism-kit": "medicinal", "poisoners-kit": "toxic" };

/** L'usage que demande un ouvrage fait avec ces outils ; `null` : aucune plante n'y entre. */
export function usagePourLOuvrage(outils: readonly string[]): PlantUse | null {
  for (const o of outils) if (USAGE_PAR_OUTIL[o]) return USAGE_PAR_OUTIL[o]!;
  return null;
}

/** Ce que le sac donne de cette matière vers `coutCp` : les plus courantes d'abord, sans compter les sosies, jamais une portion de trop. */
export function matiereDuSac(inv: InventoryBlockData, usage: PlantUse, coutCp: number, secrets: SecretsDuSac): { valeurCp: number; prises: { itemId: string; species: string; portions: number }[] } {
  const lignes = inv.items
    .flatMap((i) => {
      const species = i.wild?.known && !estUnPiedDuSac(i) && i.wild.uses?.includes(usage) ? i.wild.species : undefined;
      if (!species) return [];
      const portions = Math.floor(i.qty) - (vraiePlante(i, secrets)?.portions ?? 0);
      return portions > 0 ? [{ itemId: i.id, species, portions, unite: valeurDeLEspece(species, i.wild!.family) }] : [];
    })
    .sort((a, b) => a.unite - b.unite);
  let valeurCp = 0;
  const prises = lignes.flatMap(({ itemId, species, portions, unite }) => {
    const n = Math.min(portions, Math.ceil(Math.max(0, coutCp - valeurCp) / unite));
    valeurCp += n * unite;
    return n > 0 ? [{ itemId, species, portions: n }] : [];
  });
  return { valeurCp: Math.min(valeurCp, coutCp), prises };
}
