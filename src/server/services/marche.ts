import "server-only";
import { cleParCote } from "@/lib/supabase/cote";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { appliquerLeMarche, commerceDuMonde, marcheSousPolitiquesSeules, familleDeLOffre, type CarteAuMarche, type CommerceDuMonde, type Marche } from "@/src/core/economie/prix";
import { commerceDeLaScene } from "@/src/core/economie/passages";
import { altereesALaCarte } from "@/src/core/economie/denreesAlterees";
import { facteurDeQuiTient } from "@/src/core/rules/viesDesGens";
import { facteurDeLaScene, marcheOuvertA, politiquesPoseesIci } from "@/src/core/economie/comptoir";
import { villeDeLaScene, type SceneState } from "@/src/core/rules/scene";
import { carteDuPays, paysDeLaSemaine, type CarteDuLieu, type PaysDeLaSemaine } from "@/src/core/nature/carteDuPays";
import { contreeDuSite, type Contree } from "@/src/core/nature/reserve";
import { parseTableSettings } from "@/src/core/campaigns/tableSettings";
import { feteDansLaScene } from "@/src/core/rules/sceneLife";
import { echoppesFermees, servie } from "@/src/core/worldgen/coutumesEnVille";
import { GAME_SEED_NONE } from "@/src/core/worldgen/gameSeed";
import { zSettlementBlockData, type SettlementBlockData } from "@/src/core/schemas/blocks/settlement";
import { prixMultiplie, suitLePays } from "@/src/core/rules/priceList";
import type { AbstractWorld } from "@/src/core/worldgen/world";
import { natureDuPresent, terreDuPresent } from "@/src/core/worldgen/history/present";
import type { HistorySummary } from "@/src/core/schemas/blocks/historySummary";
import { COIN_VALUE_CP } from "@/src/core/rules/currency";
import { tradeOffersFromPriceList, type TradeOfferEntry } from "@/src/core/rules/tradeIntent";
import { auxPrixDesServices, ecartDesServices } from "@/src/core/economie/carteDesServices";
import { villeDesServices } from "@/src/core/economie/services";
import { phraseDesServicesFr } from "@/src/i18n/logementFr";
import type { PriceListOffer } from "@/src/core/schemas/blocks/priceList";
import { servicesDeLaScene } from "@/src/core/economie/servicesDeLaScene";
import { faitDeLaReserveFr, faitDuPrixFr, portionAltereeFr } from "@/src/i18n/denreesFr";
import { TRADE_LODGING_TERMS_FR } from "@/src/i18n/fr";
import { LEXIQUE_DU_PAYS_FR } from "@/src/i18n/platsDuPaysFr";
import { getBlockVersionsForWorld, listBlocksByTypeForEntities } from "@/src/server/repos/blocks";
import { lireLeMondeEtSesBlocs, TYPES_DU_MONDE } from "@/src/server/services/carteDuMonde";
import { getLatestSceneForWorld } from "@/src/server/repos/sceneStates";
import { getCalendar } from "@/src/server/services/worlds";
import { readGameSeed } from "@/src/server/services/tableSettings";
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
  /** V4-79 : le résumé de son histoire, pour la nature du présent. */
  history?: HistorySummary;
  commerce: CommerceDuMonde;
  /** La ville de la carte dont chaque page est née. */
  siteDeLaPage: ReadonlyMap<string, string>;
}

const GARDES_MAX = 4;
const gardes = new Map<string, Promise<MarchesGardes | null>>();

async function calculer(supabase: TypedClient, timelineId: string): Promise<MarchesGardes | null> {
  const carte = (await lireLeMondeEtSesBlocs(supabase, timelineId)).carte;
  if (!carte) {
    console.error("Marché : carte du monde illisible, les prix restent ceux de base", timelineId);
    return null;
  }
  const lu = { data: carte.map };
  const commerce = commerceDuMonde(lu.data.world, lu.data.history);
  const parVille = new Map<string, Marche | null>();
  return {
    world: lu.data.world,
    ...(lu.data.history ? { history: lu.data.history } : {}),
    commerce: {
      ...commerce,
      marche: (siteId, politiques) => {
        // V4-87 : ce que le MJ a réglé peut changer d'une lecture à l'autre, cela ne se garde pas.
        if (politiques) return commerce.marche(siteId, politiques);
        if (!parVille.has(siteId)) parVille.set(siteId, commerce.marche(siteId));
        return parVille.get(siteId) ?? null;
      },
    },
    siteDeLaPage: new Map(lu.data.places.map((p) => [p.entity.id, p.siteId])),
  };
}

/** Le commerce du monde, gardé en mémoire ; `null` pour qui ne peut pas lire la carte, ou sans carte. */
export async function marchesDe(supabase: TypedClient, worldId: string): Promise<MarchesGardes | null> {
  // V4-285 : le monde tient en trois blocs ; la clé dit la version de chacun (une saison change les prix d'une famine).
  const tetes = await getBlockVersionsForWorld(supabase, worldId, TYPES_DU_MONDE);
  const tete = tetes.find((t) => t.blockType === "generated_world");
  if (!tete) return null;
  const cle = cleParCote(supabase, TYPES_DU_MONDE.map((type) => tetes.filter((t) => t.blockType === type && t.entityId === tete.entityId).map((t) => `${t.id}:${t.version}`).join(",")).join("|"));
  const garde = gardes.get(cle);
  if (garde) return garde;
  const calcul = calculer(supabase, tete.entityId);
  gardes.set(cle, calcul);
  // Une lecture ratée ne se garde pas : la prochaine réessaie.
  calcul.catch(() => gardes.delete(cle));
  for (const ancienne of gardes.keys()) {
    if (gardes.size <= GARDES_MAX) break;
    gardes.delete(ancienne);
  }
  return calcul;
}

/** Le pays d'une carte sans ville sur la carte du monde : la ville décrite par sa page. */
const contreeDeLaVille = (id: string, settlement: SettlementBlockData, graineDePartie: number): Contree => contreeDuSite({ id, settlement }, { graineDePartie });

/** La ville que décrit la page la plus proche dans les lieux parents ; une lecture, pour un monde sans carte générée. */
async function villeDesParents(supabase: TypedClient, chaine: readonly string[]): Promise<{ id: string; settlement: SettlementBlockData } | null> {
  const blocs = await listBlocksByTypeForEntities(supabase, [...chaine], "settlement");
  for (const id of chaine) {
    const bloc = blocs.find((b) => b.entity_id === id);
    const lu = bloc ? zSettlementBlockData.safeParse(bloc.data) : null;
    if (lu?.success) return { id, settlement: lu.data };
    if (lu) console.error("Bloc settlement illisible, la carte ne suit pas le pays", id, lu.error.issues.slice(0, 3));
  }
  return null;
}

/**
 * La carte d'un lieu telle qu'on la trouve : ce que le pays et la semaine y
 * changent (V4-80), puis le prix de sa ville (V4-85). Avec `scene`, le lieu,
 * la ville et le jour viennent d'elle ; sans elle, c'est une page du wiki : on
 * remonte ses lieux parents jusqu'à une ville (deux lectures de plus : les liens, et le bloc « Ville »
 * qui porte les politiques posées par le MJ, V4-87) et le jour
 * est celui de la partie la plus récente du monde, sinon l'aujourd'hui du
 * calendrier. Un lieu sans ville connue garde sa carte et ses prix de base.
 */
export async function carteAuMarche(
  supabase: TypedClient,
  p: { worldId: string; locationId: string; carte: CarteDuLieu; scene?: SceneState; campaignId?: string | null }
): Promise<CarteAuMarche> {
  const deBase: CarteAuMarche = { offers: [...p.carte.offers], ecarts: [] };
  const suit = suitLePays(p.carte);
  if (!suit && !p.carte.offers.some((o) => familleDeLOffre(o) !== null)) return deBase;

  const vie = p.scene?.life && p.scene.life.locationId === p.locationId ? p.scene.life : null;
  let siteId: string | undefined = p.scene ? (villeDeLaScene(p.scene) ?? undefined) : undefined;
  let politiques = p.scene ? politiquesPoseesIci(p.scene) : undefined;
  if (p.scene && !siteId && !(suit && vie) && !politiques) return deBase;
  const marches = p.scene && !siteId ? null : await marchesDe(supabase, p.worldId);
  let chaine: string[] = [];
  let villeLue: ReturnType<typeof villeDesParents> | undefined;
  if (!p.scene) {
    chaine = placeChain(p.locationId, await listPartOfRelationsForWorld(supabase, p.worldId));
    siteId = chaine.map((id) => marches?.siteDeLaPage.get(id)).find((id) => id !== undefined);
    politiques = (await laVilleDesParents())?.settlement.policies;
  }
  // V4-215 : la foire et les réfugiés changent les prix de la scène ; une page du wiki garde les cours ordinaires.
  const commerce = marches && (p.scene ? commerceDeLaScene(marches.commerce, p.scene, siteId ?? null) : marches.commerce);
  // V4-87 : ce que le MJ a posé sur la page de la ville passe avant ce que son État a édicté.
  const marche = siteId && commerce ? commerce.marche(siteId, politiques) : marcheSousPolitiquesSeules(politiques);
  const pays = suit ? await lePays() : null;
  // V4-351 : la nuit et la table d'une carte tirée suivent aussi la ville ; écrite à la main, elle garde ses prix.
  const settlement = suit ? (vie?.settlement ?? (p.scene ? null : (await laVilleDesParents())?.settlement)) : null;
  const ville = p.scene ? (vie ? servicesDeLaScene(p.scene) : null) : settlement ? villeDesServices(settlement) : null;
  const quartier = vie?.quartiers?.ici ?? null;
  const ecart = suit ? ecartDesServices(ville, quartier) : null;
  const auPrixDIci = (offres: PriceListOffer[]) => auxPrixDesServices(offres, suit ? ville : null, quartier);
  if (!pays) return appliquerLeMarcheSeul();
  const { offers, reserves, horsSaison } = carteDuPays({ carte: p.carte, lieu: p.locationId, pays, lexique: LEXIQUE_DU_PAYS_FR });
  const { raretes, ...prix } = appliquerLeMarche(offers, marche, reserves);
  // V4-103 : la denrée altérée du pays, servie à la portion.
  const alterees = !p.carte.shop && siteId && commerce ? altereesALaCarte({ offres: offers, lieu: p.locationId, semaine: pays.semaine, cote: (cle) => commerce.nommee(siteId, cle), label: portionAltereeFr }) : [];
  return { ...prix, offers: [...auPrixDIci(prix.offers), ...alterees], nature: { raretes, horsSaison }, ...(ecart ? { services: ecart } : {}) };

  function laVilleDesParents() {
    villeLue ??= villeDesParents(supabase, chaine);
    return villeLue;
  }

  function appliquerLeMarcheSeul(): CarteAuMarche {
    const { offers, ecarts } = appliquerLeMarche(p.carte.offers, marche);
    return { offers: auPrixDIci(offers), ecarts, ...(ecart ? { services: ecart } : {}) };
  }

  async function lePays(): Promise<PaysDeLaSemaine | null> {
    const site = marches?.world.sites.find((s) => s.id === siteId);
    const ville = site ? null : vie ? { id: vie.cityId ?? p.locationId, settlement: vie.settlement } : p.scene ? null : await laVilleDesParents();
    if (!site && !ville) return null;
    const [calendrier, graineDeLaPartie, partie] = await Promise.all([
      getCalendar(supabase, p.worldId),
      p.campaignId ? readGameSeed(supabase, p.campaignId) : Promise.resolve(GAME_SEED_NONE),
      p.scene ? Promise.resolve(null) : getLatestSceneForWorld(supabase, p.worldId),
    ]);
    const scene = p.scene ?? partie?.scene;
    const graine = partie ? parseTableSettings(partie.tableSettings).world_seed : graineDeLaPartie;
    const contree = site ? contreeDuSite(site, { graineDePartie: graine, histoire: natureDuPresent(marches?.history, site.id), terre: terreDuPresent(marches?.history, site.id) }) : contreeDeLaVille(ville!.id, ville!.settlement, graine);
    return paysDeLaSemaine({ contree, jour: scene?.time.day ?? 1, calendrier, prelevements: scene?.prelevements ?? [] });
  }
}

/** V4-86 : la carte du lieu de la scène, au prix de sa ville et du marchandage du jour. V4-80 : la nuit, un marché n'a plus d'étal. */
export async function carteDeLaScene(supabase: TypedClient, p: { worldId: string; campaignId: string | null; carte: CarteDuLieu; scene: SceneState }): Promise<CarteAuMarche> {
  const carte = await carteAuMarche(supabase, { worldId: p.worldId, locationId: p.scene.locationId, campaignId: p.campaignId, carte: p.carte, scene: p.scene });
  // V4-301 : qui tient le lieu a peut-être changé ses prix.
  const facteur = facteurDeLaScene(p.scene, "achat") * facteurDeQuiTient(p.scene);
  const ferme = p.carte.shop === "market" && !marcheOuvertA(p.scene.time.hour);
  const ville = p.scene.life?.locationId === p.scene.locationId ? p.scene.life.settlement : null;
  const fete = feteDansLaScene(p.scene);
  const chome = p.carte.shop !== undefined && ville !== null && fete !== null && echoppesFermees(ville, [fete]);
  // V4-271 : un jour chômé ferme l'étal ; et l'on ne sert pas la bête interdite là où la manger se punit.
  const offers = carte.offers.filter((o) => !((ferme || chome) && o.local) && (ville === null || servie(o.label, ville)));
  return { ...carte, offers: facteur === 1 ? offers : offers.map((o) => ({ ...o, price: prixMultiplie(o.price, facteur) })) };
}

/**
 * Les offres d'ici pour la barre du solo, avec la raison d'un prix nettement
 * écarté, que l'achat pose dans les faits du tour. Un bon marché qui se compte
 * en cuivre ne se raconte pas : la bière ferait une phrase à chaque chope.
 */
export function offresAuCatalogue(carte: CarteAuMarche | null): TradeOfferEntry[] {
  if (!carte) return [];
  const ecarts = new Map(carte.ecarts.map((e) => [e.famille, e]));
  return tradeOffersFromPriceList(carte.offers, TRADE_LODGING_TERMS_FR).map((entree, i) => {
    const famille = familleDeLOffre(carte.offers[i]);
    const maigre = carte.nature?.raretes.get(carte.offers[i].id);
    if (maigre) return { ...entree, raisonDuPrix: faitDeLaReserveFr(maigre) };
    if (carte.services && carte.offers[i].group === "lodging") return { ...entree, raisonDuPrix: phraseDesServicesFr(carte.services) };
    const ecart = famille ? ecarts.get(famille) : undefined;
    if (!famille || !ecart || (ecart.raison === "abonde" && entree.priceCp < COIN_VALUE_CP.gp)) return entree;
    return { ...entree, raisonDuPrix: faitDuPrixFr(famille, ecart.raison, ecart.coupure) };
  });
}
