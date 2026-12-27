/**
 * V3.2-9 — noyau pur du bloc « Carte et tarifs » à l'écran : les rubriques
 * dans l'ordre, l'identifiant d'une offre ajoutée à la main, et le libellé de
 * la richesse retenue. Le composant ne fait que brancher.
 */
import { GENERATOR_TOOLS } from "@/src/core/generators/tools";
import { familleDuPlat } from "@/src/core/economie/plats";
import { LEXIQUE_DES_PLATS_FR } from "@/src/i18n/denreesFr";
import { PORTION_KG } from "@/src/core/nature/portions";
import { PRICE_LIST_GROUPS, type PriceListBlockData, type PriceListGroup, type PriceListOffer } from "@/src/core/schemas/blocks/priceList";

export const LIBELLES_RUBRIQUES: Record<PriceListGroup, string> = {
  lodging: "Hébergement",
  starters: "Entrées",
  mains: "Plats",
  desserts: "Desserts",
  drinks: "Boissons",
  goods: "Denrées du pays",
  herbs: "Herbes et simples",
  other: "Autres",
};

/** Les offres rangées par rubrique, dans l'ordre de `PRICE_LIST_GROUPS` ; les rubriques vides sont sautées. */
export function rubriquesDeLaCarte(offres: readonly PriceListOffer[]): { rubrique: PriceListGroup; libelle: string; offres: PriceListOffer[] }[] {
  return PRICE_LIST_GROUPS.map((rubrique) => ({ rubrique, libelle: LIBELLES_RUBRIQUES[rubrique], offres: offres.filter((o) => o.group === rubrique) })).filter(
    (r) => r.offres.length > 0
  );
}

/** Identifiant libre d'une offre ajoutée à la main dans une rubrique (`drinks-3`…), jamais celui d'une offre existante. */
export function idNouvelleOffre(offres: readonly PriceListOffer[], rubrique: PriceListGroup): string {
  const pris = new Set(offres.map((o) => o.id));
  let n = offres.filter((o) => o.group === rubrique).length + 1;
  while (pris.has(`${rubrique}-${n}`)) n += 1;
  return `${rubrique}-${n}`;
}

/**
 * V4-85 — une offre corrigée à la main. Un prix réécrit devient le prix payé :
 * l'offre ne suit plus sa denrée (le wiki l'emporte). Un plat renommé ou
 * changé de rubrique suit la denrée de son nouveau nom.
 */
export function corrigerOffre(avant: PriceListOffer, apres: PriceListOffer): PriceListOffer {
  if (!avant.family) return apres;
  const sansFamille = { ...apres };
  delete sansFamille.family;
  if (apres.price.amount !== avant.price.amount || apres.price.coin !== avant.price.coin) return sansFamille;
  if (apres.label === avant.label && apres.group === avant.group) return apres;
  const family = familleDuPlat(apres.label, apres.group, LEXIQUE_DES_PLATS_FR);
  return family ? { ...sansFamille, family } : sansFamille;
}

/** Libellé de la richesse retenue (« Modeste ») d'après l'axe `wealth` du générateur Taverne ; la clé brute si l'axe ne la connaît pas. */
export function libelleRichesse(cle: string | null): string | null {
  if (!cle) return null;
  const axe = GENERATOR_TOOLS.find((t) => t.key === "taverne")?.variants?.find((v) => v.key === "wealth");
  return axe?.options.find((o) => o.key === cle)?.label ?? cle;
}

/** V4-80 — la carte lue change-t-elle avec le pays ? Seules les offres rendues le disent : sans pays connu, la carte reste celle du bloc. */
export function phraseDeLaCarte(carte: Pick<PriceListBlockData, "shop" | "offers">): string | null {
  if (!carte.offers.some((o) => o.local)) return null;
  return `${carte.shop ? "L'étal" : "La carte"} change avec la semaine, la saison et le pays.`;
}

/** V4-80 — ce qui suit le nom d'une offre : la mesure d'une denrée ou d'une herbe, « du pays » pour un plat que le pays apporte. */
export function mesureDeLOffre(offre: Pick<PriceListOffer, "local" | "wild">): string | null {
  if (!offre.wild) return offre.local ? "du pays" : null;
  const kg = PORTION_KG[offre.wild.family];
  return kg < 0.1 ? "une poignée" : kg < 1 ? `${Math.round(kg * 1000)} g` : `${String(kg).replace(".", ",")} kg`;
}
