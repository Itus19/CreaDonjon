import { priceCp, prixMultiplie } from "../rules/priceList";
import type { PriceListOffer } from "../schemas/blocks/priceList";
import type { GenreDePassage } from "../worldgen/passages";
import type { WardKind } from "../worldgen/ville/quartiers";
import { familleDeLOffre } from "./prix";
import { facteurDesServices, type Service, type VilleDesServices } from "./services";

/**
 * V4-351 (`specs/societes.md` §10.6) — la carte d'une auberge ou d'une taverne
 * au prix de sa ville : la nuit et la table. Le prix d'un plat suit déjà sa
 * denrée (V4-85) : le terme des vivres ne s'y ajoute pas une seconde fois. Une
 * carte écrite à la main n'arrive jamais ici : son prix l'emporte. Module PUR.
 */
const SERVICE_DU_GROUPE: Partial<Record<PriceListOffer["group"], Service>> = { lodging: "lodging", starters: "meal", mains: "meal", desserts: "meal", drinks: "meal" };

/** À partir d'ici, on dit pourquoi. */
const CHER = 1.25;
const BON_MARCHE = 0.8;

/** Ce qui écarte le plus les prix d'ici de l'ordinaire. */
export type RaisonDesServices = "foire" | "pelerinage" | "monde" | "riche" | "pauvre" | "beau_quartier" | "bas_quartier" | "ordinaire";
export interface EcartDesServices {
  sens: "cher" | "bon_marche";
  raison: RaisonDesServices;
}

const DU_MONDE: Partial<Record<GenreDePassage, RaisonDesServices>> = { foire: "foire", pelerinage: "pelerinage" };

/** Pourquoi la nuit coûte plus ou moins ici ; `null` : elle est au prix ordinaire, à peu près. */
export function ecartDesServices(v: VilleDesServices | null, quartier: WardKind | null): EcartDesServices | null {
  if (v === null) return null;
  const f = facteurDesServices(v, "lodging", quartier);
  if (f > BON_MARCHE && f < CHER) return null;
  const cher = f >= CHER;
  // Chaque terme retiré à son tour : celui dont l'absence change le plus le prix est la raison.
  // À égalité, ce qui ne dure pas passe devant ce qui dure.
  const sans: [RaisonDesServices, number][] = [
    ...(cher ? ([[DU_MONDE[[...v.passages].find((g) => DU_MONDE[g]) ?? "saisonniers"] ?? "monde", facteurDesServices({ ...v, passages: new Set() }, "lodging", quartier)]] as [RaisonDesServices, number][]) : []),
    [cher ? "riche" : "pauvre", facteurDesServices({ ...v, richesse: 1 }, "lodging", quartier)],
    [cher ? "beau_quartier" : "bas_quartier", facteurDesServices(v, "lodging", null)],
  ];
  const [raison, reste] = sans.reduce((a, b) => (cher ? b[1] < a[1] : b[1] > a[1]) ? b : a);
  return { sens: cher ? "cher" : "bon_marche", raison: reste === f ? "ordinaire" : raison };
}

/** Les offres au prix d'ici. Rien ne bouge au réglage simple (`ville` nulle), ni pour ce qui n'est ni un lit ni une table. */
export function auxPrixDesServices(offres: readonly PriceListOffer[], ville: VilleDesServices | null, quartier: WardKind | null): PriceListOffer[] {
  if (ville === null) return [...offres];
  const sansLesVivres = { ...ville, vivres: 1 };
  return offres.map((o) => {
    const service = o.local ? undefined : SERVICE_DU_GROUPE[o.group];
    if (!service || priceCp(o.price) === 0) return o;
    return { ...o, price: prixMultiplie(o.price, facteurDesServices(familleDeLOffre(o) ? sansLesVivres : ville, service, quartier)) };
  });
}
