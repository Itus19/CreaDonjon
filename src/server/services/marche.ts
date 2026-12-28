import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { appliquerLeMarche, commerceDuMonde, familleDeLOffre, type CarteAuMarche, type CommerceDuMonde, type Marche } from "@/src/core/economie/prix";
import { commerceDeLaScene } from "@/src/core/economie/passages";
import { facteurDeLaScene } from "@/src/core/economie/comptoir";
import { villeDeLaScene, type SceneState } from "@/src/core/rules/scene";
import { prixMultiplie } from "@/src/core/rules/priceList";
import type { AbstractWorld } from "@/src/core/worldgen/world";
import { zGeneratedWorldBlockData } from "@/src/core/schemas/blocks/generatedWorld";
import type { PriceListOffer } from "@/src/core/schemas/blocks/priceList";
import { COIN_VALUE_CP } from "@/src/core/rules/currency";
import { tradeOffersFromPriceList, type TradeOfferEntry } from "@/src/core/rules/tradeIntent";
import { faitDuPrixFr } from "@/src/i18n/denreesFr";
import { TRADE_LODGING_TERMS_FR } from "@/src/i18n/fr";
import { getBlockById, getBlockVersionForWorld } from "@/src/server/repos/blocks";
import { listPartOfRelationsForWorld } from "@/src/server/repos/relations";
import { placeChain } from "@/src/core/entity-tree/placeChain";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-85 (specs/economie-des-denrees.md §4) — le marché d'une ville de la
 * carte, recalculé à la lecture (règle 16 : ni l'abondance ni le prix d'ici
 * ne sont stockés).
 *
 * Coût (docs/QUOTAS.md) : la carte du monde pèse plusieurs centaines de Ko.
 * On lit d'abord sa seule version (une ligne, deux colonnes), et le calcul
 * d'une version déjà faite est gardé en mémoire du serveur : la carte ne se
 * relit que si elle a changé, ou au réveil d'une instance. Rien n'est lu pour
 * une carte des prix dont aucune offre ne suit une denrée.
 *
 * Sécurité : cette première lecture passe par la RLS de l'appelant, à chaque
 * fois. Qui ne peut pas lire la carte du monde (bloc du MJ) n'atteint jamais
 * la mémoire, et voit les prix de base. Pour les lecteurs du wiki à qui la
 * carte est fermée, `publicShare.ts` appelle ce module avec la clé service et
 * n'en laisse sortir que les prix (ADR 0185).
 */
export interface MarchesGardes {
  /** V4-86 : la carte du monde elle-même, pour les nouvelles qui courent d'une ville à l'autre. Jamais envoyée au client. */
  world: AbstractWorld;
  commerce: CommerceDuMonde;
  /** La ville de la carte dont chaque page est née. */
  siteDeLaPage: ReadonlyMap<string, string>;
}

const GARDES_MAX = 4;
const gardes = new Map<string, Promise<MarchesGardes | null>>();

async function calculer(supabase: TypedClient, blockId: string): Promise<MarchesGardes | null> {
  const bloc = await getBlockById(supabase, blockId);
  const lu = zGeneratedWorldBlockData.safeParse(bloc?.data);
  if (!lu.success) {
    console.error("Marché : carte du monde illisible, les prix restent ceux de base", blockId, lu.error.issues.slice(0, 3));
    return null;
  }
  const commerce = commerceDuMonde(lu.data.world, lu.data.history);
  const parVille = new Map<string, Marche | null>();
  return {
    world: lu.data.world,
    commerce: {
      ...commerce,
      marche: (siteId) => {
        if (!parVille.has(siteId)) parVille.set(siteId, commerce.marche(siteId));
        return parVille.get(siteId) ?? null;
      },
    },
    siteDeLaPage: new Map(lu.data.places.map((p) => [p.entity.id, p.siteId])),
  };
}

/** Le commerce du monde, gardé en mémoire ; `null` pour qui ne peut pas lire la carte, ou sans carte. */
export async function marchesDe(supabase: TypedClient, worldId: string): Promise<MarchesGardes | null> {
  const tete = await getBlockVersionForWorld(supabase, worldId, "generated_world");
  if (!tete) return null;
  const cle = `${tete.id}:${tete.version}`;
  const garde = gardes.get(cle);
  if (garde) return garde;
  const calcul = calculer(supabase, tete.id);
  gardes.set(cle, calcul);
  // Une lecture ratée ne se garde pas : la prochaine réessaie.
  calcul.catch(() => gardes.delete(cle));
  for (const ancienne of gardes.keys()) {
    if (gardes.size <= GARDES_MAX) break;
    gardes.delete(ancienne);
  }
  return calcul;
}

/**
 * Les offres d'un lieu au prix de sa ville. `siteId` : la ville de la scène,
 * quand on la connaît déjà ; `locationId` : une page du wiki, dont on remonte
 * les lieux parents jusqu'à une ville de la carte (une lecture de plus). Un
 * lieu hors d'une ville de la carte garde les prix de base.
 */
export async function carteAuMarche(
  supabase: TypedClient,
  p: { worldId: string; offers: readonly PriceListOffer[] } & ({ siteId: string | null; /** V4-215 : la scène, dont la foire et les réfugiés changent les prix ; une page du wiki garde les cours ordinaires. */ scene?: SceneState } | { locationId: string })
): Promise<CarteAuMarche> {
  const deBase = appliquerLeMarche(p.offers, null);
  if (!p.offers.some((o) => familleDeLOffre(o) !== null)) return deBase;
  if ("siteId" in p && !p.siteId) return deBase;
  const marches = await marchesDe(supabase, p.worldId);
  if (!marches) return deBase;
  let siteId: string | undefined;
  if ("siteId" in p) siteId = p.siteId ?? undefined;
  else {
    const chaine = placeChain(p.locationId, await listPartOfRelationsForWorld(supabase, p.worldId));
    siteId = chaine.map((id) => marches.siteDeLaPage.get(id)).find((id) => id !== undefined);
  }
  if (!siteId) return deBase;
  const commerce = "scene" in p && p.scene ? commerceDeLaScene(marches.commerce, p.scene, siteId) : marches.commerce;
  return appliquerLeMarche(p.offers, commerce.marche(siteId));
}

/** V4-86 : la carte du lieu de la scène, au prix de sa ville et du marchandage du jour. */
export async function carteDeLaScene(supabase: TypedClient, p: { worldId: string; offers: readonly PriceListOffer[]; scene: SceneState }): Promise<CarteAuMarche> {
  const carte = await carteAuMarche(supabase, { worldId: p.worldId, offers: p.offers, siteId: villeDeLaScene(p.scene), scene: p.scene });
  const facteur = facteurDeLaScene(p.scene, "achat");
  return facteur === 1 ? carte : { ...carte, offers: carte.offers.map((o) => ({ ...o, price: prixMultiplie(o.price, facteur) })) };
}

/**
 * Les offres d'ici pour la barre du solo, avec la raison d'un prix nettement
 * écarté, que l'achat pose dans les faits du tour. Un bon marché qui se compte
 * en cuivre ne se raconte pas : la bière ferait une phrase à chaque chope.
 */
export function offresAuCatalogue(carte: CarteAuMarche | null): TradeOfferEntry[] {
  if (!carte) return [];
  const ecarts = new Map(carte.ecarts.map((e) => [e.famille, e.raison]));
  return tradeOffersFromPriceList(carte.offers, TRADE_LODGING_TERMS_FR).map((entree, i) => {
    const famille = familleDeLOffre(carte.offers[i]);
    const raison = famille ? ecarts.get(famille) : undefined;
    if (!famille || !raison || (raison === "abonde" && entree.priceCp < COIN_VALUE_CP.gp)) return entree;
    return { ...entree, raisonDuPrix: faitDuPrixFr(famille, raison) };
  });
}
