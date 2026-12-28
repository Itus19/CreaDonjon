import type { CleDAlteration } from "../nature/clesDAlteration";
import { SeededRng } from "../dice/rng";
import { priceCp, prixMultiplie } from "../rules/priceList";
import type { InventoryBlockData, InventoryItem } from "../schemas/blocks/inventory";
import type { OfferPrice, PriceListGroup, PriceListOffer } from "../schemas/blocks/priceList";
import { deriveSeed } from "../worldgen/seed";
import type { FamilleDeDenree, NiveauDAbondance } from "./familles";

/**
 * V4-103 (specs/economie-des-denrees.md §3.2) — les denrées altérées par la
 * magie : le catalogue fermé, une ligne par nature et par propriété. Leur clé
 * dit tout (`vin_frostbloom`) : un lot au sac, un souvenir de prix ou une
 * rumeur n'a pas besoin du monde pour savoir ce qu'elles font. Quel monde en
 * a, et où, c'est `alterees.ts`. Leurs effets sont ceux des plantes altérées
 * (`reglesDesPlantes.ts`) ; leurs prix, des prix maison.
 */

export const NATURES_ALTEREES = ["vin", "ble", "herbes", "bois", "fer", "laine"] as const;
export type NatureAlteree = (typeof NATURES_ALTEREES)[number];

export interface DenreeAlteree {
  cle: string;
  nature: NatureAlteree;
  famille: FamilleDeDenree;
  propriete: CleDAlteration;
  /** Se boit ou se mange : un lot s'ouvre en tant de portions. `null` : une matière d'ouvrage, le lot entier. */
  portions: number | null;
  poidsLb: number;
  /** Le prix du lot, avant l'abondance. */
  prix: OfferPrice;
}

/** Ce qui sert à qui le boit ou le mange. */
const A_CONSOMMER = ["moon_tear", "bloodleaf", "frostbloom", "emberwort", "nightlight", "liars_herb", "echo_root", "hushleaf", "breathweed", "mother_vine"] as const satisfies readonly CleDAlteration[];
const PORTIONS_D_UN_LOT = 10;
/** 20 po la portion en gros : le bas de la fourchette d'une substance magique (spec §3.3), sous une Potion de guérison (50 po). */
const PRIX_A_CONSOMMER: OfferPrice = { amount: 200, coin: "gp" };
/** Une matière altérée tient lieu de 50 po de matières (`MATIERES_D_UNE_PORTION_CP`) : elle les vaut. */
const PRIX_DE_LA_MATIERE: OfferPrice = { amount: 50, coin: "gp" };

const aConsommer = (nature: NatureAlteree, famille: FamilleDeDenree, poidsLb: number, proprietes: readonly CleDAlteration[]): DenreeAlteree[] =>
  proprietes.map((propriete) => ({ cle: `${nature}_${propriete}`, nature, famille, propriete, portions: PORTIONS_D_UN_LOT, poidsLb, prix: PRIX_A_CONSOMMER }));
const matiere = (nature: NatureAlteree, famille: FamilleDeDenree, poidsLb: number, propriete: CleDAlteration): DenreeAlteree => ({ cle: `${nature}_${propriete}`, nature, famille, propriete, portions: null, poidsLb, prix: PRIX_DE_LA_MATIERE });

export const DENREES_ALTEREES: readonly DenreeAlteree[] = [
  ...aConsommer("vin", "drink", 20, A_CONSOMMER),
  ...aConsommer("ble", "grain", 50, ["better_edible", ...A_CONSOMMER]),
  matiere("herbes", "remedies", 10, "better_medicinal"),
  matiere("bois", "timber", 100, "better_timber"),
  matiere("fer", "iron", 50, "iron_thorn"),
  matiere("laine", "cloth", 50, "better_fiber"),
];

const PAR_CLE: ReadonlyMap<string, DenreeAlteree> = new Map(DENREES_ALTEREES.map((d) => [d.cle, d]));

/** `null` : une denrée ordinaire, ou une clé inconnue. */
export function denreeAlteree(cle: string): DenreeAlteree | null {
  return PAR_CLE.get(cle) ?? null;
}

/** Ce que vaut une portion sortie de son lot. */
export function valeurDeLaPortionCp(d: DenreeAlteree): number {
  return d.portions ? Math.round(priceCp(d.prix) / d.portions) : 0;
}

/** Au détail, à la table d'une auberge ou d'une taverne. */
export const PRIX_AU_DETAIL: OfferPrice = { amount: 25, coin: "gp" };

type LigneDuSac = NonNullable<InventoryItem["wild"]>;

/** Une portion au sac : un pied altéré comme un autre, déjà connu, dont l'espèce est la denrée. */
export function portionAuSac(d: DenreeAlteree): LigneDuSac & { species: string; edible: boolean } {
  return { family: d.nature === "vin" ? "fruits" : "roots", known: true, species: d.cle, edible: true, altered: d.propriete };
}

/** « J'ouvre la caisse » : un lot devient ses portions. `null` : ce n'est pas un lot qui s'ouvre. */
export function ouvrirUnLot(inv: InventoryBlockData, itemId: string, p: { label: string; id: string; poidsLb: number }): InventoryBlockData | null {
  const lot = inv.items.find((i) => i.id === itemId);
  const d = lot?.trade_good && lot.qty > 0 ? denreeAlteree(lot.trade_good) : null;
  if (!lot || !d?.portions) return null;
  const items = inv.items.flatMap((i) => (i.id !== itemId ? [i] : i.qty > 1 ? [{ ...i, qty: i.qty - 1 }] : []));
  const k = items.findIndex((i) => i.wild?.species === d.cle);
  if (k >= 0) return { ...inv, items: items.map((i, j) => (j === k ? { ...i, qty: i.qty + d.portions! } : i)) };
  return { ...inv, items: [...items, { id: p.id, label: p.label, qty: d.portions, weight: { value: p.poidsLb, unit: "lb" }, wild: portionAuSac(d) } as InventoryItem] };
}

/** Combien de semaines sur cent une auberge d'ici en sert, d'après ce qui en arrive en ville. */
const A_LA_CARTE: Readonly<Record<NiveauDAbondance, number>> = { surabondant: 100, abondant: 100, ordinaire: 50, rare: 0, penurie: 0 };
/** Le vin suit les boissons, le blé les plats : une carte sans l'un n'en sert pas. */
const RUBRIQUE: Partial<Record<NatureAlteree, PriceListGroup>> = { vin: "drinks", ble: "mains" };

/** Les denrées altérées à la carte d'un lieu cette semaine, au prix d'ici. */
export function altereesALaCarte(p: { offres: readonly PriceListOffer[]; lieu: string; semaine: number; cote: (cle: string) => { niveau: NiveauDAbondance; facteur: number } | null; label: (cle: string) => string }): PriceListOffer[] {
  return DENREES_ALTEREES.flatMap((d): PriceListOffer[] => {
    const group = RUBRIQUE[d.nature];
    if (!group || !p.offres.some((o) => o.group === group)) return [];
    const cote = p.cote(d.cle);
    if (!cote || new SeededRng(deriveSeed(p.semaine, "alteree-a-la-carte", p.lieu, d.cle)).nextInt(100) >= A_LA_CARTE[cote.niveau]) return [];
    const { family, species, edible, altered } = portionAuSac(d);
    return [{ id: `alteree-${d.cle.replaceAll("_", "-")}`, label: p.label(d.cle), group, price: prixMultiplie(PRIX_AU_DETAIL, cote.facteur), local: true, wild: { family, species, edible, altered } }];
  });
}
