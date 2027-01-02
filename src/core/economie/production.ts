import { lieuDe as milieuDe, rendementDuLieu, type Ressource } from "../worldgen/milieu";
import { kmDuJour } from "../voyage/vitesse";
import type { AbstractWorld, WorldSite } from "../worldgen/world";
import { FAMILLES_DE_DENREES, FAMILLES_NOURRICIERES, corrigerDuRelief, productionDuBiome, reliefDe, type FamilleDeDenree, type Relief } from "./familles";

/**
 * V4-84 (docs/economie/denrees.md §2) — ce qu'une ville produit de chaque
 * famille de denrées. À part de `abondance.ts` : l'histoire du monde en a
 * besoin aussi (V4-103), et l'abondance lit déjà l'histoire.
 */

/** Une grande ville, puis une ville : leurs ateliers, et ce que mange la première. */
export const GRANDE_VILLE = 20_000;
const VILLE = 2_000;

/** Un cran d'abondance par cinq jours de marche au rythme normal (SRD : 24 milles par jour). */
export const CRAN_KM = 5 * kmDuJour("normal", "pied");
/** La mer porte loin et pour pas cher. */
export const FACTEUR_MER = 0.5;
/** Une drogue se transporte bien : elle s'amenuise deux fois moins vite (spec §3.3). */
export const PORTEE_DES_DROGUES = 2;
/** Le besoin ordinaire d'une ville, en crans de la table de production. */
export const BESOIN = 2;

export interface Lieu {
  site: WorldSite;
  relief: Relief;
  cotiere: boolean;
  region: string;
}

export function lieuDe(site: WorldSite): Lieu {
  const climate = site.settlement.climate;
  return {
    site,
    relief: reliefDe(climate?.elevation_m),
    cotiere: climate?.coastal === true || site.settlement.townFeatures?.port === true,
    region: site.regionId ?? site.id,
  };
}

/** V4-40 — la famille de denrées que nourrit chaque ressource du lieu. */
const FAMILLE_DE_RESSOURCE: Readonly<Record<Ressource, FamilleDeDenree>> = { metal: "iron", salt: "salt", timber: "timber", stone: "stone", precious: "precious" };

/** Ce qui pousse aux champs, et que la fertilité du lieu fait donc monter ou baisser. */
const CULTIVEES: readonly FamilleDeDenree[] = ["grain", "produce"];

/** Ce que la campagne et les ateliers d'une ville produisent de chaque famille, de 0 à 4. */
export function productionDe(l: Lieu, biens: AbstractWorld["goodsByBiome"]): Record<FamilleDeDenree, number> {
  const { site } = l;
  const biome = site.settlement.biome;
  const base = productionDuBiome(biome);
  // Les biens de la carte affinent la table : là où la carte voit plus que la table, on prend la moyenne des
  // deux. Jamais moins : les rendements par biome d'Azgaar ignorent les gisements et le relief (son fer n'est
  // « que » dans les marais), un bien absent d'un biome n'y est donc pas forcément introuvable.
  const duBiome = biens?.[biome];
  for (const f of FAMILLES_DE_DENREES) {
    const bien = duBiome?.[f];
    if (bien !== undefined && bien > base[f]) base[f] = (base[f] + bien) / 2;
  }
  const p = corrigerDuRelief(base, { relief: l.relief, cotiere: l.cotiere, fleuve: site.river === true, desert: biome === "hot_desert" || biome === "cold_desert" });
  // V5-17 : les champs d'un marais, d'une plaine et d'un versant du même biome ne rendent pas pareil.
  const rendement = rendementDuLieu(milieuDe({ biome, climate: site.settlement.climate, river: site.river, land: site.land }));
  for (const f of CULTIVEES) p[f] = Math.min(4, p[f] * rendement);
  // V4-40 : une mine, une saline, un bois ou une carrière au pied de la ville, et le marché s'en ressent.
  for (const r of site.settlement.resources ?? []) p[FAMILLE_DE_RESSOURCE[r]] = Math.min(4, Math.max(3, p[FAMILLE_DE_RESSOURCE[r]] + 1));
  // Une capitale fabrique ce qu'un hameau achète (denrees.md §2).
  const pop = site.settlement.population;
  const ateliers = pop >= GRANDE_VILLE ? 2 : pop >= VILLE ? 1 : 0;
  p.craft = Math.min(4, p.craft + ateliers);
  p.luxury = Math.min(4, p.luxury + ateliers);
  return p;
}

/** Ce qu'une grande ville mange plus que sa campagne : la nourriture et le bois. */
const MANGE_PLUS: ReadonlySet<FamilleDeDenree> = new Set([...FAMILLES_NOURRICIERES, "timber"]);
/** Ce qu'une ville riche cherche plus, et qu'une ville modeste n'achète guère. */
const CHERCHE_RICHE: ReadonlySet<FamilleDeDenree> = new Set(["luxury", "precious", "spices"]);
const DEDAIGNE_MODESTE: ReadonlySet<FamilleDeDenree> = new Set(["luxury", "precious"]);
/** Ce qu'une ville consomme de cette famille, en crans : son solde est ce qu'elle produit, moins cela. */
export function besoinDe(site: WorldSite, f: FamilleDeDenree): number {
  let b = BESOIN;
  if (site.settlement.population >= GRANDE_VILLE && MANGE_PLUS.has(f)) b += 1;
  if (site.settlement.wealth === "reputee" && CHERCHE_RICHE.has(f)) b += 1;
  if (site.settlement.wealth === "modeste" && DEDAIGNE_MODESTE.has(f)) b -= 1;
  return b;
}
