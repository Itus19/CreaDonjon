import type { CalendarConfig } from "../calendar/types";
import { SeededRng } from "../dice/rng";
import type { FamilleDeDenree } from "../economie/familles";
import { priceCp } from "../rules/priceList";
import { suitLePays } from "../rules/priceList";
import type { OfferPrice, PriceListBlockData, PriceListGroup, PriceListOffer } from "../schemas/blocks/priceList";
import { deriveSeed } from "../worldgen/seed";
import { ANIMALS, PLANTS, RARITIES, type Plant, type ReserveFamily } from "./catalogue";
import type { PrelevementGarde } from "./memoire";
import { especesPossibles, type EspecePossible } from "./recolte";
import { dateDeNature, niveauxDeLaContree, periodeDe, pressionDeLaContree, type Contree, type NiveauDeReserve, type PeriodeDuLieu } from "./reserve";

/**
 * V4-80 (specs/faune-et-flore.md §3.6 et §6) — ce qu'une auberge sert et ce
 * qu'un étal vend, d'après le pays et la saison. Pur, à graine fixe (le lieu
 * et la semaine), et rien n'est stocké (règle 16) : le bloc garde les plats de
 * la maison et leurs prix de base ; ce qui n'est pas de saison en sort à la
 * lecture, un plat du pays prend sa place et son prix.
 *
 * Le prix d'ici se pose ensuite, une seule fois, par `appliquerLeMarche`
 * (V4-85) : `reserves` lui dit quelles offres suivent aussi la réserve.
 */

type RubriqueDeTable = Extract<PriceListGroup, "starters" | "mains" | "desserts" | "drinks">;
const RUBRIQUES_DE_TABLE: readonly RubriqueDeTable[] = ["starters", "mains", "desserts", "drinks"];
const estDeTable = (g: PriceListGroup): g is RubriqueDeTable => (RUBRIQUES_DE_TABLE as readonly string[]).includes(g);

/** Un mot d'un plat qui demande une saison ou un pays. */
export interface IngredientDuPays {
  mots: readonly string[];
  /** Une seule de ces espèces suffit. */
  especes?: readonly string[];
  /** Sans espèce précise : la réserve de cette famille. */
  famille?: ReserveFamily;
  /** Se garde : toute l'année là où elle pousse. */
  garde?: true;
  /** Le potager frais : jamais en hiver, ni là où rien ne pousse. */
  potager?: true;
}

/** Les mots de l'appelant (français : `src/i18n/platsDuPaysFr.ts`). */
export interface LexiqueDuPays {
  plats: Readonly<Record<string, Partial<Record<RubriqueDeTable, string>>>>;
  /** Le nom de ce qu'on vend d'une espèce, quand ce n'est pas le sien (la ronce donne des mûres). */
  produits: Readonly<Record<string, string>>;
  ingredients: readonly IngredientDuPays[];
  conserves: readonly string[];
}

// ——— Le pays, cette semaine ———

export interface PaysDeLaSemaine {
  contree: Contree;
  semaine: number;
  periode: PeriodeDuLieu | null;
  /** Ce que la nature donne au premier jour de la semaine : la carte se compose là-dessus. */
  nature: Record<ReserveFamily, NiveauDeReserve>;
  /** Le même, moins ce que le personnage a prélevé : le prix et les ruptures suivent. */
  reste: Record<ReserveFamily, NiveauDeReserve>;
}

export const semaineDuJour = (jour: number): number => Math.floor(Math.max(0, jour - 1) / 7);

export function paysDeLaSemaine(p: { contree: Contree; jour: number; calendrier: CalendarConfig; prelevements?: readonly PrelevementGarde[] }): PaysDeLaSemaine {
  const { contree } = p;
  const semaine = semaineDuJour(p.jour);
  // Le premier jour de la semaine : la même carte jusqu'au dernier.
  const date = dateDeNature(semaine * 7 + 1, p.calendrier, contree.climat.latitude);
  const pression = pressionDeLaContree(p.prelevements ?? [], contree.id, dateDeNature(p.jour, p.calendrier, contree.climat.latitude));
  const nature = niveauxDeLaContree(contree, date);
  return { contree, semaine, periode: periodeDe(contree.climat, date.phase), nature, reste: Object.keys(pression).length > 0 ? niveauxDeLaContree(contree, date, pression) : nature };
}

/** Les espèces d'une famille qu'on trouve là cette semaine ; sur la côte, la mer compte aussi. */
function especesDuPays(p: PaysDeLaSemaine, famille: ReserveFamily): EspecePossible[] {
  if (p.nature[famille] === "rien") return [];
  const ici = especesPossibles(p.contree, p.periode, famille, { chasse: true });
  if (!p.contree.relief.includes("coast") || p.contree.biome === "marine" || (famille !== "fish" && famille !== "roots")) return ici;
  const enMer = especesPossibles({ ...p.contree, biome: "marine" }, p.periode, famille);
  return [...ici, ...enMer.filter((e) => !ici.some((x) => x.key === e.key))];
}

const cultivee = (plante: Plant, c: Pick<Contree, "biome" | "relief">): boolean =>
  plante.cultivated !== undefined && plante.cultivated.biomes.includes(c.biome) && (!plante.cultivated.relief || plante.cultivated.relief.some((r) => c.relief.includes(r)));

/** Ce que la campagne d'ici cultive (spec §3.6). */
export const culturesDuPays = (c: Pick<Contree, "biome" | "relief">): Plant[] => PLANTS.filter((p) => cultivee(p, c));

/** Les fruits des vergers : frais à leur saison seulement, sauf ceux qui se gardent. */
const VERGERS: ReadonlyMap<string, { garde: boolean }> = new Map([
  ["malus_domestica", { garde: true }],
  ["phoenix_dactylifera", { garde: true }],
  ["olea_europaea", { garde: true }],
  ["cocos_nucifera", { garde: true }],
  ["musa_acuminata", { garde: true }],
  ["vitis_vinifera", { garde: false }],
]);
/** V5-11 — cette culture pousse-t-elle en verger ou en vigne ? */
export const pousseEnVerger = (plante: Pick<Plant, "key">): boolean => VERGERS.has(plante.key);
const PERIODES_DE_RECOLTE: ReadonlySet<PeriodeDuLieu> = new Set(["summer", "autumn", "wet", "dry"]);
const enRecolte = (p: PaysDeLaSemaine): boolean => p.periode === null || PERIODES_DE_RECOLTE.has(p.periode);

const PAR_CLE: ReadonlyMap<string, Plant> = new Map(PLANTS.map((p) => [p.key, p]));

// ——— Les plats de la maison ———

const sansAccents = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/œ/gi, "oe").toLowerCase();
const enMots = (s: string) => ` ${sansAccents(s).replace(/[^a-z0-9]+/g, " ").trim()} `;

/** Les ingrédients qu'un plat nomme, les mots les plus longs d'abord (« pommes de terre » n'est pas une pomme). */
function ingredientsDuPlat(label: string, lexique: LexiqueDuPays): IngredientDuPays[] {
  let texte = enMots(label);
  if (lexique.conserves.some((m) => [enMots(m), enMots(`${m}s`)].some((f) => texte.includes(f)))) return [];
  const formes = lexique.ingredients
    .flatMap((ingredient) => ingredient.mots.flatMap((m) => [m, `${m}s`, `${m}x`].map((f) => ({ ingredient, forme: enMots(f) }))))
    .sort((a, b) => b.forme.length - a.forme.length);
  const trouves: IngredientDuPays[] = [];
  for (const { ingredient, forme } of formes) {
    if (!texte.includes(forme)) continue;
    texte = texte.replaceAll(forme, "  ");
    if (!trouves.includes(ingredient)) trouves.push(ingredient);
  }
  return trouves;
}

/** Les pays où rien ne se jardine. */
const SANS_POTAGER: ReadonlySet<string> = new Set(["glacier", "tundra"]);
const FAMILLES_SAUVAGES: readonly ReserveFamily[] = ["small_game", "big_game", "fish", "fruits", "roots", "mushrooms", "herbs", "wood"];

/** `false` : introuvable ici cette semaine ; une famille : trouvé dans sa réserve ; `null` : cultivé, ou gardé. */
function trouver(p: PaysDeLaSemaine, ingredient: IngredientDuPays): ReserveFamily | null | false {
  if (ingredient.potager) return p.periode !== "winter" && !SANS_POTAGER.has(p.contree.biome) ? null : false;
  for (const cle of ingredient.especes ?? []) {
    const plante = PAR_CLE.get(cle);
    if (plante && cultivee(plante, p.contree) && (ingredient.garde || enRecolte(p))) return null;
    if (ingredient.garde && plante?.wild?.biomes.includes(p.contree.biome)) return null;
    const famille = FAMILLES_SAUVAGES.find((f) => especesDuPays(p, f).some((e) => e.key === cle));
    if (famille) return famille;
  }
  if (!ingredient.famille) return false;
  if (especesDuPays(p, ingredient.famille).some((e) => e.edible)) return ingredient.famille;
  if (ingredient.famille === "fruits" && culturesDuPays(p.contree).some((c) => VERGERS.has(c.key) && (VERGERS.get(c.key)!.garde || enRecolte(p)))) return null;
  // Du gibier, sans dire lequel : le petit fait l'affaire.
  if (ingredient.famille === "big_game" && especesDuPays(p, "small_game").length > 0) return "small_game";
  return false;
}

// ——— Les plats du pays ———

interface Candidat {
  cle: string;
  label: string;
  rubrique: RubriqueDeTable;
  /** La réserve qu'il suit ; `null` : une culture. */
  famille: ReserveFamily | null;
  denree: FamilleDeDenree;
  poids: number;
}

const DENREE_DE: Record<ReserveFamily, FamilleDeDenree> = {
  small_game: "meat", big_game: "meat", predators: "meat", fish: "fish", fruits: "produce", roots: "produce", mushrooms: "produce", herbs: "remedies", wood: "produce",
};
const POIDS_DU_NIVEAU: Record<NiveauDeReserve, number> = { rien: 0, rare: 1, ordinaire: 3, abondant: 5, foisonnant: 7 };
/** Une culture fait le fond de la carte, sans l'emporter sur tout le reste. */
const POIDS_D_UNE_CULTURE = 4;

function candidats(p: PaysDeLaSemaine, lexique: LexiqueDuPays): Candidat[] {
  const out: Candidat[] = [];
  const poser = (cle: string, famille: ReserveFamily | null, denree: FamilleDeDenree, poids: number) => {
    for (const rubrique of RUBRIQUES_DE_TABLE) {
      const label = lexique.plats[cle]?.[rubrique];
      if (label && poids > 0 && !out.some((x) => x.cle === cle && x.rubrique === rubrique)) out.push({ cle, label, rubrique, famille, denree: rubrique === "drinks" ? "drink" : denree, poids });
    }
  };
  for (const plante of culturesDuPays(p.contree)) {
    const verger = VERGERS.get(plante.key);
    // Le vin et le cidre se gardent ; la grappe et la pomme fraîche, selon.
    const fraiche = !verger || verger.garde || enRecolte(p);
    if (fraiche || lexique.plats[plante.key]?.drinks) poser(plante.key, null, plante.cultivated!.goods.includes("grain") ? "grain" : "produce", POIDS_D_UNE_CULTURE);
  }
  for (const famille of FAMILLES_SAUVAGES) {
    for (const e of especesDuPays(p, famille)) {
      // Une infusion n'a pas besoin que la plante se mange ; un plat, si. Le bois ne donne que ses pousses et sa sève.
      if (e.edible || famille === "herbs") poser(e.key, famille, DENREE_DE[famille], POIDS_DU_NIVEAU[p.nature[famille]] * (e.weight >= 6 ? 2 : 1));
    }
  }
  return out;
}

function tirer(rng: SeededRng, parmi: Candidat[], pris: Set<string>): Candidat | null {
  const libres = parmi.filter((c) => !pris.has(enMots(c.label)));
  if (libres.length === 0) return null;
  let reste = rng.nextInt(libres.reduce((s, c) => s + c.poids, 0));
  const choisi = libres.find((c) => (reste -= c.poids) < 0) ?? libres[libres.length - 1]!;
  pris.add(enMots(choisi.label));
  return choisi;
}

/** Ce que le pays ajoute à une carte complète, rubrique par rubrique. */
const EN_PLUS: Record<RubriqueDeTable, number> = { starters: 1, mains: 2, desserts: 1, drinks: 1 };

function prixMedian(offres: readonly PriceListOffer[], rubrique: RubriqueDeTable): OfferPrice | null {
  const prix = offres.filter((o) => o.group === rubrique).map((o) => o.price).sort((a, b) => priceCp(a) - priceCp(b));
  return prix[Math.floor((prix.length - 1) / 2)] ?? null;
}

const idDuPays = (rubrique: string, cle: string) => `pays-${rubrique}-${cle.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`.slice(0, 60);

// ——— La carte ———

/** L'offre d'une carte qui suit aussi une réserve : son niveau, prélèvements compris. */
export interface SuitUneReserve {
  famille: ReserveFamily;
  niveau: NiveauDeReserve;
}

export interface CarteDuPays {
  offers: PriceListOffer[];
  reserves: ReadonlyMap<string, SuitUneReserve>;
  /** Les familles dont un plat de la maison manque cette semaine : de quoi dire pourquoi. */
  horsSaison: ReserveFamily[];
}

export type CarteDuLieu = Pick<PriceListBlockData, "offers" | "seed" | "shop" | "follow_country">;

/**
 * La carte d'un lieu, cette semaine. Une offre sans famille de denrées ne
 * bouge jamais : c'est une nuit, un service, ou un prix écrit à la main (le
 * wiki l'emporte).
 */
export function carteDuPays(p: { carte: CarteDuLieu; lieu: string; pays: PaysDeLaSemaine; lexique: LexiqueDuPays }): CarteDuPays {
  const { carte, pays, lexique } = p;
  if (!suitLePays(carte)) return { offers: [...carte.offers], reserves: new Map(), horsSaison: [] };
  const rng = new SeededRng(deriveSeed(pays.contree.graineMeteo, "carte-du-pays", p.lieu, pays.semaine));
  return carte.shop ? etalDuPays(carte.offers, carte.shop, pays, lexique, rng) : tableDuPays(carte.offers, pays, lexique, rng);
}

function tableDuPays(offres: readonly PriceListOffer[], pays: PaysDeLaSemaine, lexique: LexiqueDuPays, rng: SeededRng): CarteDuPays {
  const reserves = new Map<string, SuitUneReserve>();
  const horsSaison = new Set<ReserveFamily>();
  const suivre = (id: string, famille: ReserveFamily | null) => {
    if (famille) reserves.set(id, { famille, niveau: pays.reste[famille] });
  };
  const possibles = candidats(pays, lexique);
  const pris = new Set(offres.map((o) => enMots(o.label)));
  const tirerPour = (rubrique: RubriqueDeTable, parmi = possibles) => tirer(rng, parmi.filter((c) => c.rubrique === rubrique), pris);
  const enOffre = (c: Candidat, price: OfferPrice): PriceListOffer => {
    const id = idDuPays(c.rubrique, c.cle);
    suivre(id, c.famille);
    return { id, label: c.label, group: c.rubrique, price, family: c.denree, local: true };
  };

  const out: PriceListOffer[] = [];
  for (const o of offres) {
    if (!o.family || o.rule_key || o.group === "drinks" || !estDeTable(o.group)) {
      out.push(o);
      continue;
    }
    const lus = ingredientsDuPlat(o.label, lexique).map((ingredient) => ({ ingredient, ou: trouver(pays, ingredient) }));
    const manque = lus.find((x) => x.ou === false);
    if (!manque) {
      suivre(o.id, lus.find((x) => x.ou !== null)?.ou || null);
      out.push(o);
      continue;
    }
    const famille = manque.ingredient.famille ?? familleDeLEspece(manque.ingredient.especes?.[0]);
    if (famille) horsSaison.add(famille);
    // Un plat du pays prend la place et le prix de celui qui manque.
    const remplace = tirerPour(o.group);
    if (remplace) out.push(enOffre(remplace, o.price));
  }

  // Les plats du pays en plus : ce que la région cultive d'abord, puis ce qu'on y chasse, pêche ou cueille.
  for (const rubrique of RUBRIQUES_DE_TABLE) {
    const price = prixMedian(offres, rubrique);
    if (!price) continue;
    for (let i = 0; i < EN_PLUS[rubrique]; i++) {
      const fond = rubrique === "mains" && i === 0 ? possibles.filter((c) => c.famille === null) : rubrique === "mains" ? possibles.filter((c) => c.famille !== null) : possibles;
      const c = tirerPour(rubrique, fond) ?? tirerPour(rubrique);
      if (c) out.push(enOffre(c, price));
    }
  }
  return { offers: out, reserves, horsSaison: [...horsSaison] };
}

const FAMILLE_DES_ESPECES: ReadonlyMap<string, ReserveFamily> = new Map([
  ...PLANTS.flatMap((p) => (p.wild ? [[p.key, p.wild.family] as const] : [])),
  ...ANIMALS.flatMap((a) => (a.role === "small_game" || a.role === "big_game" || a.role === "fish" ? [[a.key, a.role] as const] : [])),
]);
const familleDeLEspece = (cle: string | undefined): ReserveFamily | null => (cle ? (FAMILLE_DES_ESPECES.get(cle) ?? (VERGERS.has(cle) ? "fruits" : null)) : null);

// ——— Les étals ———

/**
 * Le prix de base d'une portion (250 g) ou d'une poignée d'herbes : des prix
 * maison, à la mesure des denrées en gros (`negoce.ts` : 2,5 pc la livre de
 * fruits, 5 pc la livre de viande ou de poisson, 1 po la livre d'herbes), plus
 * chers au détail et avec la rareté de l'espèce.
 */
const PRIX_DE_LA_PORTION_CP: Record<ReserveFamily, number> = { fruits: 2, roots: 1, mushrooms: 3, small_game: 4, big_game: 5, predators: 5, fish: 4, herbs: 12, wood: 12 };
const FOIS_LA_RARETE: Record<(typeof RARITIES)[number], number> = { common: 1, uncommon: 3, rare: 8 };

/** Combien d'espèces de chaque sorte tient un étal de marché. */
const AU_MARCHE: readonly (readonly [ReserveFamily, number])[] = [["fruits", 3], ["roots", 2], ["mushrooms", 2], ["small_game", 2], ["big_game", 1], ["fish", 3]];
const CULTURES_AU_MARCHE = 4;
const HERBES_AU_MARCHE = 2;
const HERBES_A_L_HERBORISTERIE = 14;

const enPrix = (cp: number): OfferPrice => (cp % 10 === 0 ? { amount: cp / 10, coin: "sp" } : { amount: cp, coin: "cp" });

/** Mélange à graine fixe, puis coupe : les espèces communes ont plus de chances. */
function choisir<T extends { weight: number }>(rng: SeededRng, parmi: readonly T[], combien: number): T[] {
  const reste = [...parmi];
  const out: T[] = [];
  while (out.length < combien && reste.length > 0) {
    let n = rng.nextInt(reste.reduce((s, x) => s + x.weight, 0));
    const i = Math.max(0, reste.findIndex((x) => (n -= x.weight) < 0));
    out.push(...reste.splice(i, 1));
  }
  return out;
}

const soigneOuParfume = (cle: string): boolean => {
  const uses = PAR_CLE.get(cle)?.wild?.uses ?? [];
  return uses.includes("medicinal") || uses.includes("aromatic");
};

function etalDuPays(offres: readonly PriceListOffer[], shop: NonNullable<CarteDuLieu["shop"]>, pays: PaysDeLaSemaine, lexique: LexiqueDuPays, rng: SeededRng): CarteDuPays {
  const reserves = new Map<string, SuitUneReserve>();
  const out: PriceListOffer[] = [...offres];
  const nom = (cle: string, name: string) => lexique.produits[cle] ?? name;
  const poser = (e: EspecePossible, o: { group: "goods" | "herbs"; niveau: NiveauDeReserve }) => {
    const id = idDuPays(o.group, e.key);
    if (out.some((x) => x.id === id)) return;
    const rarete = PAR_CLE.get(e.key)?.wild?.rarity ?? "common";
    const base = o.group === "herbs" ? PRIX_DE_LA_PORTION_CP.herbs : PRIX_DE_LA_PORTION_CP[e.family];
    reserves.set(id, { famille: e.family, niveau: o.niveau });
    const usages = PAR_CLE.get(e.key)?.wild?.uses;
    out.push({
      id,
      label: o.group === "herbs" ? e.name : nom(e.key, e.name),
      group: o.group,
      price: enPrix(base * FOIS_LA_RARETE[rarete]),
      family: o.group === "herbs" ? "remedies" : DENREE_DE[e.family],
      local: true,
      // Une poignée d'herbes ne fait pas un repas, et se compte en poignées quelle que soit la plante.
      wild: { ...(o.group === "herbs" ? { family: "herbs" as const, species: e.key, edible: false } : { family: e.family, species: e.key, edible: e.edible }), ...(usages ? { uses: [...usages] } : {}) },
    });
  };

  if (shop === "market") {
    for (const c of choisir(rng, culturesDuPays(pays.contree).filter((c) => lexique.produits[c.key] && (!VERGERS.has(c.key) || VERGERS.get(c.key)!.garde || enRecolte(pays))).map((c) => ({ c, weight: 1 })), CULTURES_AU_MARCHE)) {
      const family: ReserveFamily = VERGERS.has(c.c.key) ? "fruits" : "roots";
      out.push({ id: idDuPays("goods", c.c.key), label: nom(c.c.key, c.c.name), group: "goods", price: enPrix(PRIX_DE_LA_PORTION_CP[family]), family: "produce", local: true, wild: { family, species: c.c.key, edible: true } });
    }
    for (const [famille, combien] of AU_MARCHE) {
      const vendables = especesDuPays(pays, famille).filter((e) => e.edible && (lexique.produits[e.key] !== undefined || lexique.plats[e.key] !== undefined));
      for (const e of choisir(rng, vendables, combien)) poser(e, { group: "goods", niveau: pays.reste[famille] });
    }
  }

  const fraiches = FAMILLES_SAUVAGES.flatMap((f) => especesDuPays(pays, f)).filter((e) => e.kind === "plant" && soigneOuParfume(e.key));
  if (shop === "market") {
    // Ce qui empoisonne se demande à qui s'y connaît, pas au marché.
    for (const e of choisir(rng, fraiches.filter((e) => e.family === "herbs" && !PAR_CLE.get(e.key)?.wild?.uses.includes("toxic")), HERBES_AU_MARCHE)) poser(e, { group: "herbs", niveau: pays.reste[e.family] });
    return { offers: out, reserves, horsSaison: [] };
  }
  // Une herboristerie garde aussi en bouquets secs ce que le pays donne le reste de l'année : plus rare, donc plus cher.
  const seches = FAMILLES_SAUVAGES.flatMap((f) => especesPossibles(pays.contree, null, f)).filter((e) => e.kind === "plant" && soigneOuParfume(e.key) && !fraiches.some((x) => x.key === e.key));
  const parCle = new Set(fraiches.map((e) => e.key));
  for (const e of choisir(rng, [...fraiches.map((e) => ({ ...e, weight: e.weight * 3 })), ...seches], HERBES_A_L_HERBORISTERIE)) {
    const niveau = pays.reste[e.family];
    poser(e, { group: "herbs", niveau: parCle.has(e.key) && niveau !== "rien" ? niveau : "rare" });
  }
  return { offers: out, reserves, horsSaison: [] };
}
