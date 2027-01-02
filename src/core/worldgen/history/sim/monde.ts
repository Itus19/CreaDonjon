import { personnesDecident } from "../../sieges";
import { travailPersonnes, type TravailPersonnes } from "./decideurs";
import type { CranDeFinances } from "../../finances";
import type { ReglageDeLOmbre } from "../../envers";
import type { CranDeDiplomatie } from "../../pactes";
import type { CranDeGuilde } from "../../guilde";
import type { ReglageDeParente } from "../../parente";
import type { CranDePolitique } from "../../regimeAxes";
import { SECTEURS, SECTEUR_DE_LA_FAMILLE, type CranDeTravail } from "../../travail";
import type { CranDeCanalisation } from "../../canalisation";
import type { CranDeSavoirs } from "../../savoirs";
import { denreesAlterees } from "../../../economie/alterees";
import { DROGUES_DU_BIOME, FAMILLES_DE_DENREES, productionDuBiome } from "../../../economie/familles";
import { BESOIN, besoinDe, CRAN_KM, FACTEUR_MER, lieuDe as lieuDeProduction, PORTEE_DES_DROGUES, productionDe } from "../../../economie/production";
import { FAMILLES_NEGOCIEES } from "../../approvisionnement";
import type { GenreDePeuple } from "../../bandes";
import type { Biome } from "../../biomes";
import { CLIMAT_DU_BIOME } from "../../climatDuBiome";
import { capaciteDuTerroir, RESSOURCES, VALEUR_DE_RESSOURCE, fertiliteDe, fragiliteDe, lieuDe, natureDeRuine, NATURES_DE_RUINE, reposDe, ressourcesDe } from "../../milieu";
import { facteurDeVie, regneMaximal, rythmeDeLaMemoire, rythmeDesNaissances } from "../../longevite";
import { liensPossibles, routesLibres } from "../../liens";
import type { AbstractWorld, WorldLink } from "../../world";

/**
 * V3.2-187 (spec §12.2) — Le monde indexé : ce que la simulation lit sans le
 * changer, calculé une fois au départ. Chaque ville, région et volcan a un
 * indice ; les voisinages sont des tableaux d'indices. Le pas annuel ne fait
 * ni recherche, ni tri, ni allocation : il parcourt ces tableaux.
 *
 * Ce n'est pas l'état (`etat.ts`) : rien ici n'a besoin d'être sauvegardé,
 * puisque tout se recalcule du monde. Seuls la capacité et ce que l'usure
 * laisse aux terres changent d'une année à l'autre (V4-40) : la couche des
 * terres les relit de l'état avant que les autres ne s'en servent.
 */

/** La capacité d'une ville de la carte : ce que sa terre et ses routes nourrissent (spec §12.3). */
export const CAPACITE_PAR_HABITANT = 1.15;

/** V4-277 — là où l'on suit un troupeau, là où l'on suit le gibier ; ailleurs, seul un port nourrit qui n'a pas de ville. */
const VIE_SANS_VILLE: Readonly<Partial<Record<Biome, GenreDePeuple>>> = {
  savanna: "herders", grassland: "herders", hot_desert: "herders", cold_desert: "herders",
  taiga: "hunters", tundra: "hunters", tropical_rainforest: "hunters", glacier: "hunters",
};

/** V3.2-189 — la capacité d'une ville hors carte, petite et fragile, selon son biome (300 à 2 000). */
export const CAPACITE_HORS_CARTE: Readonly<Record<Biome, number>> = {
  marine: 300,
  hot_desert: 300,
  cold_desert: 400,
  savanna: 1_200,
  grassland: 2_000,
  tropical_seasonal_forest: 1_500,
  temperate_deciduous_forest: 1_800,
  tropical_rainforest: 900,
  temperate_rainforest: 1_500,
  taiga: 700,
  tundra: 300,
  glacier: 300,
  wetland: 800,
};

export interface MondeSim {
  /** La graine du monde : le résumé la garde pour que ses peuples aient partout le même visage (V4-32). */
  graine: number;
  /** V5-17 — la terre décide des tailles (`AbstractWorld.terreLibre`) ; absent : la carte. */
  terreLibre?: true;
  /** V5-18 — les routes naissent de l'histoire : aucun chemin à l'an zéro, et seuls les chemins tracés portent du commerce. */
  routesLibres?: true;
  /** V4-352 — le réglage du monde ; absent : aucune maison d'aventure. */
  guilde?: CranDeGuilde;
  /** V4-360 — les grands donjons que le monde permet ; absent : aucun. */
  grandDonjon?: "un" | "plusieurs";
  /** V4-277 — le réglage du monde ; absent : simple, aucune contestation. */
  politique?: CranDePolitique;
  /** V4-279 — le réglage du monde ; absent : simple. */
  diplomatie?: CranDeDiplomatie;
  /** V4-268 — les personnes en place, au réglage « décident » ; absent sinon. */
  personnes?: TravailPersonnes;
  /** V4-338 — le réglage de l'envers des lois ; absent : simple. */
  ombre?: ReglageDeLOmbre;
  /** V4-341 — le réglage des finances ; absent : simple. */
  finances?: CranDeFinances;
  /** V4-328 — le réglage du monde ; absent : simple, la parenté ne se lit pas. */
  parente?: ReglageDeParente;
  /** V4-332 — le réglage du monde ; absent : simple, le travail ne se lit pas. */
  travail?: CranDeTravail;
  /** V4-343 — le réglage du monde ; absent : simple, les savoirs d'avant, sans exigence. */
  savoirs?: CranDeSavoirs;
  /** V5-37 — qui canalise ; absent : deux personnes sur cent au plus. */
  canalisation?: CranDeCanalisation;
  /** V5-38 — le catalogue des sorts que l'histoire peut trouver ; absent : elle n'en trouve aucun. */
  sorts?: NonNullable<AbstractWorld["sorts"]>;
  /** V4-344 — le poids des secteurs de chaque ville, pour savoir quel métier vit d'un savoir ; présent au seul réglage `savoirs` vivant (`secteurs` le donne aussi). */
  poidsDesSavoirs?: Float64Array;
  /** V4-332 — ce que chaque ville produit, secteur par secteur (cinq par ville, dans l'ordre de `SECTEURS`) ; présent seulement là où le travail se lit. */
  secteurs?: Float64Array;
  /** Identifiant de chaque ville, par indice (trié) : celles de la carte et les emplacements libres (V3.2-189). */
  siteIds: readonly string[];
  /** V3.2-189 — 1 : un emplacement libre, une ville que la carte ne connaît pas. */
  horsCarte: Uint8Array;
  /** V3.2-189 — le peuple de chaque ville (indice dans `peupleIds`), `peupleIds.length` pour aucun. */
  peuple: Int32Array;
  peupleIds: readonly string[];
  /** V4-41 — par peuple (le dernier rang : aucun), le rythme de ses naissances et celui de son oubli ; 1 pour une vie de référence. */
  naissances: Float64Array;
  memoire: Float64Array;
  /** V4-41 — au moins un peuple ne vit pas une vie de référence. */
  longevif: boolean;
  /** V4-41 — par peuple qui a une espèce : combien de fois plus longtemps on y règne, et la durée qu'un règne ne dépasse pas. */
  regnes: ReadonlyMap<string, { facteur: number; max: number }>;
  /** V4-270 — le biome de chaque ville, pour juger ses coutumes (`scandales.ts`) ; absent d'un monde fabriqué à la main. */
  biome?: readonly Biome[];
  /** Température moyenne (°C) et précipitations (0 à 100) de chaque ville. */
  T: Float64Array;
  P: Float64Array;
  /** 1 : la ville est au bord d'un fleuve. */
  riviere: Uint8Array;
  /** Indice de la région de chaque ville. */
  region: Int32Array;
  regionIds: readonly string[];
  /** Les villes de chaque région, par indice croissant. */
  regionVilles: readonly (readonly number[])[];
  /** V4-277 — le peuple sans ville que sa terre peut nourrir (le troupeau, la chasse, la mer), ou `null`. */
  vieSansVille: readonly (GenreDePeuple | null)[];
  /** Une région qui n'est pas une province : une ville seule (ses sécheresses ne s'écrivent pas). */
  regionSeule: readonly boolean[];
  /** Chaque volcan et les villes qu'il menace, la plus proche d'abord. */
  volcans: readonly { id: string; name: string; villes: readonly number[] }[];
  /** Les villes reliées à chaque ville, par indice croissant. */
  voisins: readonly (readonly number[])[];
  /** V3.2-188 — la distance de chaque lien de `voisins` (km), et 1 si c'est un lien de mer. */
  voisinsKm: readonly (readonly number[])[];
  /** V5-81, V5-18 — l'effort depuis le berceau de son peuple ; 0 sans berceau. */
  effortDuBerceau: Float64Array;
  /** V5-18 — ce que le chemin coûte à marcher (§35.6), que le commerce compte ; la distance, là où la carte donne les routes. */
  voisinsEffort: readonly (readonly number[])[];
  voisinsMer: readonly (readonly number[])[];
  /**
   * V4-214 — les liens de terre, une fois chacun (`liens.a[l] < liens.b[l]`),
   * dans l'ordre des villes puis de leurs voisines : l'indice `l` est celui des
   * tableaux de la couche « routes ». `demi[l]` : la place du lien, vu de `a`
   * puis de `b`, dans les tableaux à plat des demi-liens (`debutLiens[i] + v`) ;
   * `duDemi` : l'inverse (−1 pour la mer). `route` : 1 si la carte donne le lien
   * pour une route ; `carte` : 1 si les deux bouts sont des villes de la carte.
   */
  liens: { a: Int32Array; b: Int32Array; demi: readonly [Int32Array, Int32Array]; route: Uint8Array; carte: Uint8Array };
  debutLiens: Int32Array;
  duDemi: Int32Array;
  /** V3.2-188 — altitude (m), côte, port, et menace d'un volcan (dans son rayon), par ville. */
  altitude: Float64Array;
  cotiere: Uint8Array;
  port: Uint8Array;
  menaceVolcan: Uint8Array;
  /** La population de la carte (0 pour un emplacement libre) : ce que la ville atteint au présent. */
  popCarte: Float64Array;
  /** Ce que la ville récolte une année ordinaire (bouches-années), et la population qu'elle peut nourrir. */
  capacite: Float64Array;
  /** V4-103 — 1 : la ville produit une denrée altérée par la magie. */
  alteree: Uint8Array;
  /** V4-217 — l'abondance des drogues, de 0 à 1 : celles de sa terre, et celles que les routes ouvertes lui apportent. */
  drogueLocale: Float64Array;
  drogueVenue: Float64Array;
  /** V5-64 — ce que vaut ici la drogue, de 0 à 1 (`rareteDe`). */
  rareteDesDrogues: number;
  /** V4-279 — par famille de `FAMILLES_NEGOCIEES`, ce que chaque ville a de reste ou ce qui lui manque, en crans (0 hors de la carte). */
  soldes: readonly Float64Array[];
  /** V3.2-190 — ce que sa terre produit (1 = ordinaire) : les biens de la carte ou la table par biome, plus la côte, le fleuve, et (V4-40) la croisée des routes et les ressources. */
  productivite: Float64Array;
  /** V4-40 (spec §17) — ce que la terre de chaque ville nourrit (1 : une bonne terre à blé), ce que son site ouvre et son isolement (0 à 1). */
  fertilite: Float64Array;
  acces: Float64Array;
  isolement: Float64Array;
  /** V4-40 — les ressources de chaque ville, un bit par rang de `RESSOURCES`. */
  ressources: Uint8Array;
  /** V4-40 — à quelle vitesse sa terre s'use et se repose, et comment elle cède (rang dans `NATURES_DE_RUINE`). */
  fragilite: Float64Array;
  repos: Float64Array;
  nature: Uint8Array;
  /**
   * V4-40 — écrits chaque année par la couche des terres (`terres.ts`), avec
   * `capacite` : ce que l'usure laisse à la terre (1 : rien de perdu) et les
   * bois perdus autour de la ville (0 à 1). Ils se relisent de l'état.
   */
  facteurTerre: Float64Array;
  boisPerdus: Float64Array;
  /** V4-40 — ce que la ville nourrit au présent de la carte ; `capacite` sans la couche des terres. V5-17 : là où la terre décide, un sixième de son terroir. */
  capaciteCarte: Float64Array;
}

/**
 * V3.2-190 — la productivité d'une terre sans biens connus (lignes
 * directrices) : forêt tempérée et prairie 1, marais et taïga 0,8, savane
 * 0,7, déserts et toundra 0,5 ; les forêts tropicales comme la forêt
 * tempérée, la mer et le glacier au plus bas.
 */
export const PRODUCTIVITE_DU_BIOME: Readonly<Record<Biome, number>> = {
  marine: 0.5,
  hot_desert: 0.5,
  cold_desert: 0.5,
  savanna: 0.7,
  grassland: 1,
  tropical_seasonal_forest: 1,
  temperate_deciduous_forest: 1,
  tropical_rainforest: 1,
  temperate_rainforest: 1,
  taiga: 0.8,
  tundra: 0.5,
  glacier: 0.3,
  wetland: 0.8,
};
/** V4-40 — la part du climat de la ville dans ce que produit sa terre, à côté de son biome. */
const PART_DE_LA_FERTILITE = 0.3;
/** V4-40 — ce qu'ajoute une ville au cœur des routes. */
const BONUS_ACCES = 0.2;
/** La côte et le fleuve ajoutent chacun 0,1. */
const BONUS_COTE = 0.1;
const BONUS_FLEUVE = 0.1;
/** V4-103 — une denrée que personne d'autre n'a : la ville en vit moitié mieux. */
const BONUS_ALTEREE = 0.5;

/** Les identifiants des villes et des emplacements libres, triés : l'indice d'une ville est son rang (spec §12.2). */
export function siteIdsOf(world: AbstractWorld): string[] {
  return [...world.sites.map((s) => s.id), ...(world.freeSites ?? []).map((f) => f.id)].sort();
}

/**
 * V4-217 — ce que les routes apportent de drogues à chaque ville, le même
 * calcul que l'abondance du présent (`calculerAbondance`) sans les guerres : le
 * meilleur de ses voisines, moins ce que la route en laisse. Sans cesse
 * repris jusqu'à ce que rien ne bouge : une file, donc sans ordre à fixer.
 */
function repandreLaDrogue(locale: Float64Array, voisins: readonly (readonly number[])[], km: readonly (readonly number[])[], mer: readonly (readonly number[])[]): Float64Array {
  const venue = Float64Array.from(locale);
  const file = [...locale.keys()].filter((i) => locale[i] > 0);
  for (let q = 0; q < file.length; q++) {
    const i = file[q];
    for (let k = 0; k < voisins[i].length; k++) {
      const j = voisins[i][k];
      const arrive = venue[i] - (km[i][k] * (mer[i][k] === 1 ? FACTEUR_MER : 1)) / (CRAN_KM * PORTEE_DES_DROGUES * BESOIN);
      if (arrive > venue[j] + 1e-9) {
        venue[j] = arrive;
        file.push(j);
      }
    }
  }
  return venue;
}

/** L'abondance moyenne sous laquelle la drogue garde toute sa valeur. */
const ABONDANCE_ORDINAIRE = 0.1;

/**
 * V5-64 — ce qui pousse partout ne rapporte rien : personne ne fait métier de
 * le pousser. Sans cela, sur une carte tropicale, près d'une ville sur deux
 * était une ville droguée. Propre au monde, et fixe : elle ne dépend que des
 * terres et des routes.
 */
export function rareteDe(venue: ArrayLike<number>): number {
  let total = 0;
  for (let i = 0; i < venue.length; i++) total += venue[i]!;
  return total <= ABONDANCE_ORDINAIRE * venue.length ? 1 : (ABONDANCE_ORDINAIRE * venue.length) / total;
}

/**
 * V4-332 — la production de chaque ville rangée par secteur, une fois au
 * départ : celle de l'abondance pour une ville de la carte, celle du biome pour
 * un emplacement libre. Le négoce d'une vraie ville se lit avec sa population
 * (`poidsDesSecteurs`).
 */
function secteursDuMonde(world: AbstractWorld, siteIds: readonly string[]): Float64Array {
  const sites = new Map(world.sites.map((s) => [s.id, s]));
  const libres = new Map((world.freeSites ?? []).map((f) => [f.id, f]));
  const out = new Float64Array(siteIds.length * SECTEURS.length);
  for (const [i, id] of siteIds.entries()) {
    const site = sites.get(id);
    const libre = libres.get(id);
    const prod = site ? productionDe(lieuDeProduction(site), world.goodsByBiome) : libre ? productionDuBiome(libre.biome) : null;
    if (!prod) continue;
    for (const f of FAMILLES_DE_DENREES) out[i * SECTEURS.length + SECTEURS.indexOf(SECTEUR_DE_LA_FAMILLE[f])] += prod[f];
  }
  return out;
}

export function indexerMonde(world: AbstractWorld): MondeSim {
  const siteIds = siteIdsOf(world);
  const n = siteIds.length;
  const indice = new Map(siteIds.map((id, i) => [id, i]));
  const byId = new Map(world.sites.map((s) => [s.id, s]));
  const provinces = new Set((world.regions ?? []).map((r) => r.id));

  const free = new Map((world.freeSites ?? []).map((f) => [f.id, f]));
  const peupleIds = world.cultures.map((c) => c.id).sort();
  const peupleIndice = new Map(peupleIds.map((id, k) => [id, k]));
  const vies = new Map(world.cultures.map((c) => [c.id, facteurDeVie(c.species)]));
  const vieDe = (k: number) => (k < peupleIds.length ? (vies.get(peupleIds[k]) ?? 1) : 1);
  const naissances = Float64Array.from({ length: peupleIds.length + 1 }, (_, k) => rythmeDesNaissances(vieDe(k)));
  const memoire = Float64Array.from({ length: peupleIds.length + 1 }, (_, k) => rythmeDeLaMemoire(vieDe(k)));

  const T = new Float64Array(n);
  const P = new Float64Array(n);
  const riviere = new Uint8Array(n);
  const popCarte = new Float64Array(n);
  const capacite = new Float64Array(n);
  const altitude = new Float64Array(n);
  const cotiere = new Uint8Array(n);
  const port = new Uint8Array(n);
  const horsCarte = new Uint8Array(n);
  const peuple = new Int32Array(n);
  const productivite = new Float64Array(n);
  const fertilite = new Float64Array(n);
  const fragilite = new Float64Array(n);
  const repos = new Float64Array(n);
  const nature = new Uint8Array(n);
  const ressources = new Uint8Array(n);
  const alteree = new Uint8Array(n);
  const drogueLocale = new Float64Array(n);
  const soldes = FAMILLES_NEGOCIEES.map(() => new Float64Array(n));
  for (const a of denreesAlterees(world)) alteree[indice.get(a.siteId)!] = 1;
  const regionOfSite: string[] = [];
  const vieSansVille: (GenreDePeuple | null)[] = [];
  const biomes: Biome[] = [];
  siteIds.forEach((id, i) => {
    const site = byId.get(id);
    const libre = free.get(id);
    const biome = site?.settlement.biome ?? libre?.biome ?? "grassland";
    biomes.push(biome);
    const climate = site?.settlement.climate ?? libre?.climate;
    const repli = CLIMAT_DU_BIOME[biome];
    if (site) {
      const produit = productionDe(lieuDeProduction(site), world.goodsByBiome);
      FAMILLES_NEGOCIEES.forEach((f, k) => (soldes[k]![i] = produit[f] - besoinDe(site, f)));
    }
    T[i] = climate?.mean_temp_c ?? repli.T;
    P[i] = climate?.precipitation ?? repli.P;
    drogueLocale[i] = Math.max(0, DROGUES_DU_BIOME[biome] - BESOIN) / BESOIN;
    riviere[i] = (site?.river ?? libre?.river) ? 1 : 0;
    altitude[i] = climate?.elevation_m ?? 0;
    port[i] = site?.settlement.townFeatures?.port ? 1 : 0;
    cotiere[i] = climate?.coastal || port[i] ? 1 : 0;
    vieSansVille.push(VIE_SANS_VILLE[biome] ?? (port[i] ? "seafarers" : null));
    horsCarte[i] = site ? 0 : 1;
    // V3.2-196 : la population de la carte, même quand une absence a changé celle de la ville.
    const land = site?.land ?? libre?.land;
    const habitants = site ? (site.mapPopulation ?? site.settlement.population) : 0;
    capacite[i] = site ? CAPACITE_PAR_HABITANT * Math.max(1, habitants) : CAPACITE_HORS_CARTE[biome];
    popCarte[i] = habitants;
    if (world.terreLibre && land) {
      // V5-17 (§35.4) : les tailles que la carte donnait ne comptent plus, ni pour ce qu'une ville nourrit, ni pour ce qu'elle mettra de temps à grandir.
      capacite[i] = Math.max(1, capaciteDuTerroir(land));
      popCarte[i] = site ? capacite[i] / CAPACITE_PAR_HABITANT : 0;
    }
    const cultureId = site?.cultureId ?? libre?.cultureId ?? null;
    peuple[i] = cultureId === null ? peupleIds.length : (peupleIndice.get(cultureId) ?? peupleIds.length);
    regionOfSite.push(site?.regionId ?? libre?.regionId ?? id);
    // V4-40 : la terre, le relief et le climat du lieu, et ce que son sol cache (dit par la carte, sinon tiré à graine fixe).
    const lieu = lieuDe({ biome, climate, river: riviere[i] === 1, port: cotiere[i] === 1, land });
    fertilite[i] = fertiliteDe(lieu);
    fragilite[i] = fragiliteDe(lieu);
    repos[i] = reposDe(lieu);
    nature[i] = NATURES_DE_RUINE.indexOf(natureDeRuine(lieu));
    const siennes = (site ? site.settlement.resources : libre?.resources) ?? ressourcesDe(world.seed, id, lieu);
    let tire = 0;
    for (const r of siennes) {
      ressources[i] |= 1 << RESSOURCES.indexOf(r);
      tire += VALEUR_DE_RESSOURCE[r];
    }
    const terre = 1 - PART_DE_LA_FERTILITE + PART_DE_LA_FERTILITE * fertilite[i];
    productivite[i] = (site?.productivity ?? libre?.productivity ?? PRODUCTIVITE_DU_BIOME[biome]) * terre + BONUS_COTE * cotiere[i] + BONUS_FLEUVE * riviere[i] + tire + BONUS_ALTEREE * alteree[i];
  });

  const regionIds = [...new Set(regionOfSite)].sort();
  const regionIndice = new Map(regionIds.map((id, r) => [id, r]));
  const region = new Int32Array(n);
  const regionVilles: number[][] = regionIds.map(() => []);
  regionOfSite.forEach((id, i) => {
    const r = regionIndice.get(id) ?? 0;
    region[i] = r;
    regionVilles[r].push(i);
  });

  // Les liens de chaque ville, triés par indice de la voisine : [voisine, km, mer, route de la carte].
  const liens: Array<Array<[number, number, number, number, number]>> = siteIds.map(() => []);
  const tousLesLiens: Pick<WorldLink, "a" | "b" | "distanceKm" | "kind" | "effortKm">[] = [...liensPossibles(world), ...(world.freeSites ?? []).map((f) => ({ a: f.id, b: f.link.siteId, distanceKm: f.link.distanceKm, kind: "trail" as const }))];
  for (const link of tousLesLiens) {
    const a = indice.get(link.a);
    const b = indice.get(link.b);
    if (a === undefined || b === undefined || a === b) continue;
    const mer = link.kind === "sea" ? 1 : 0;
    const route = link.kind === "road" ? 1 : 0;
    const effort = link.effortKm ?? link.distanceKm;
    liens[a].push([b, link.distanceKm, mer, route, effort]);
    liens[b].push([a, link.distanceKm, mer, route, effort]);
  }
  for (const list of liens) list.sort((x, y) => x[0] - y[0] || x[1] - y[1]);
  const voisins = liens.map((l) => l.map((x) => x[0]));
  const voisinsKm = liens.map((l) => l.map((x) => x[1]));
  const voisinsMer = liens.map((l) => l.map((x) => x[2]));
  const libres = routesLibres(world);

  const debutLiens = new Int32Array(n + 1);
  for (let i = 0; i < n; i++) debutLiens[i + 1] = debutLiens[i] + liens[i].length;
  const { liensDeTerre, duDemi } = indexerLesLiens(liens, debutLiens, horsCarte);
  // V4-40 : ce que les routes ouvrent (des voisines proches et nombreuses, un port, un col), et l'isolement.
  const acces = new Float64Array(n);
  const isolement = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let contact = 0;
    for (const km of voisinsKm[i]) contact += 1 / (1 + km / 50);
    const col = altitude[i] >= 1_000 && voisins[i].length >= 2 ? 0.15 : 0;
    acces[i] = Math.min(1, contact / 3 + 0.15 * port[i] + 0.05 * cotiere[i] + 0.1 * riviere[i] + col);
    isolement[i] = Math.max(0, 1 - contact / 1.2);
    productivite[i] += BONUS_ACCES * acces[i];
  }

  const volcans = [...(world.volcanoes ?? [])]
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((v) => ({ id: v.id, name: v.name, villes: v.siteIds.flatMap((id) => (indice.has(id) ? [indice.get(id) ?? 0] : [])) }));

  const menaceVolcan = new Uint8Array(n);
  for (const v of volcans) for (const i of v.villes) menaceVolcan[i] = 1;

  const drogueVenue = repandreLaDrogue(drogueLocale, voisins, voisinsKm, voisinsMer);
  return {
    siteIds,
    horsCarte,
    peuple,
    graine: world.seed,
    ...(world.terreLibre ? { terreLibre: true as const } : {}),
    ...(libres ? { routesLibres: true as const } : {}),
    ...(world.guilde ? { guilde: world.guilde } : {}),
    ...(world.grandDonjon && world.grandDonjon !== "aucun" ? { grandDonjon: world.grandDonjon } : {}),
    ...(world.politique ? { politique: world.politique } : {}),
    ...(world.diplomatie ? { diplomatie: world.diplomatie } : {}),
    ...(personnesDecident(world.personnes) ? { personnes: travailPersonnes() } : {}),
    ...(world.ombre ? { ombre: world.ombre } : {}),
    ...(world.finances ? { finances: world.finances } : {}),
    ...(world.parente ? { parente: world.parente } : {}),
    ...(world.travail ? { travail: world.travail } : {}),
    ...(world.savoirs ? { savoirs: world.savoirs } : {}),
    ...(world.canalisation ? { canalisation: world.canalisation } : {}),
    ...(world.sorts ? { sorts: world.sorts } : {}),
    ...(world.savoirs === "alive" ? { poidsDesSavoirs: secteursDuMonde(world, siteIds) } : {}),
    ...(world.travail === "alive" ? { secteurs: secteursDuMonde(world, siteIds) } : {}),
    peupleIds,
    vieSansVille,
    naissances,
    memoire,
    longevif: naissances.some((v) => v !== 1),
    biome: biomes,
    regnes: new Map(world.cultures.flatMap((c) => (c.species ? [[c.id, { facteur: facteurDeVie(c.species), max: regneMaximal(c.species) }] as const] : []))),
    T,
    P,
    riviere,
    region,
    regionIds,
    regionVilles,
    regionSeule: regionIds.map((id) => !provinces.has(id)),
    volcans,
    voisins,
    voisinsKm,
    voisinsEffort: libres ? liens.map((l) => l.map((x) => x[4])) : voisinsKm,
    voisinsMer,
    liens: liensDeTerre,
    debutLiens,
    duDemi,
    altitude,
    cotiere,
    port,
    menaceVolcan,
    popCarte,
    capacite,
    alteree,
    soldes,
    drogueLocale,
    drogueVenue,
    rareteDesDrogues: rareteDe(drogueVenue),
    productivite,
    fertilite,
    acces,
    isolement,
    effortDuBerceau: Float64Array.from(siteIds, (id) => byId.get(id)?.cradleEffortKm ?? 0),
    ressources,
    fragilite,
    repos,
    nature,
    facteurTerre: new Float64Array(n).fill(1),
    boisPerdus: new Float64Array(n),
    capaciteCarte: Float64Array.from(capacite),
  };
}

/** V4-214 — chaque lien de terre une seule fois, et sa place dans les tableaux des deux bouts. */
function indexerLesLiens(
  liens: ReadonlyArray<ReadonlyArray<readonly [number, number, number, number, number]>>,
  debut: Int32Array,
  horsCarte: Uint8Array,
): { liensDeTerre: MondeSim["liens"]; duDemi: Int32Array } {
  const duDemi = new Int32Array(debut[liens.length]).fill(-1);
  const trouves: Array<{ a: number; b: number; da: number; db: number; route: number }> = [];
  liens.forEach((voisines, a) => {
    voisines.forEach(([b, km, mer, route], v) => {
      if (mer === 1 || b < a) return;
      const retour = liens[b].findIndex((x, w) => x[0] === a && x[1] === km && x[2] === 0 && duDemi[debut[b] + w] < 0);
      if (retour < 0) return;
      const l = trouves.push({ a, b, da: debut[a] + v, db: debut[b] + retour, route }) - 1;
      duDemi[debut[a] + v] = l;
      duDemi[debut[b] + retour] = l;
    });
  });
  return {
    duDemi,
    liensDeTerre: {
      a: Int32Array.from(trouves, (l) => l.a),
      b: Int32Array.from(trouves, (l) => l.b),
      demi: [Int32Array.from(trouves, (l) => l.da), Int32Array.from(trouves, (l) => l.db)],
      route: Uint8Array.from(trouves, (l) => l.route),
      carte: Uint8Array.from(trouves, (l) => (horsCarte[l.a] || horsCarte[l.b] ? 0 : 1)),
    },
  };
}
