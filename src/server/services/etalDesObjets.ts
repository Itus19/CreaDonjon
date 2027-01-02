import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { etalDuMois, metierDeLAtelier, prendreALEtal, prixALEtal, provenanceAuMarche, type MetierDAtelier, type PieceDEtal } from "@/src/core/butin/etals";
import { gemmesDuMois, gisementDe, nomDeGemme, prixChezLeJoaillier, repriseDUneGemme, type GemmeDEtal } from "@/src/core/butin/gemmes";
import { denreeDeLObjet } from "@/src/core/butin/objetAssemble";
import { connaisseursPresents, etalOuvert, facteurDeLaScene, type EtalVue } from "@/src/core/economie/comptoir";
import type { CatalogueDeCompetences } from "@/src/core/rules/competences";
import { livresDuMois } from "@/src/core/rules/livresQuiEnseignent";
import { itemCostPrice, priceCp } from "@/src/core/rules/priceList";
import { villeDeLaScene, type SceneState } from "@/src/core/rules/scene";
import type { Marche } from "@/src/core/economie/prix";
import type { TradeItemEntry, TradeOfferEntry } from "@/src/core/rules/tradeIntent";
import type { InventoryItem } from "@/src/core/schemas/blocks/inventory";
import type { SettlementBlockData } from "@/src/core/schemas/blocks/settlement";
import { GEMMES_FR, nomAssemble } from "@/src/i18n/butinFr";
import { faitDuPrixFr } from "@/src/i18n/denreesFr";
import { nomDuManuel } from "@/src/i18n/entrainementFr";
import { formatCpFr } from "@/src/i18n/fr";
import { listEntitiesByIds } from "@/src/server/repos/entities";
import { commerceVuDIci } from "@/src/server/services/comptoir";
import { marchesDe } from "@/src/server/services/marche";
import { lireLesReglagesDuMonde } from "@/src/server/services/reglagesDuMonde";
import { resolveEquipmentData } from "@/src/server/services/resolvedRuleset";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-409 (specs/butin-procedural.md §10) — l'étal d'un marché ou d'un atelier, dans un monde au réglage `assembled` : le
 * travail des artisans de la ville. Les pièces se retirent à chaque lecture (`etals.ts`) ; le client ne renvoie que
 * l'identifiant de celle qu'il veut, et son prix se refait ici (règles 8 et 16).
 *
 * Coût (docs/QUOTAS.md) : rien hors d'un marché ou d'un atelier ouvert ; là, les réglages du monde, puis dans un monde
 * `assembled` les fiches de six bases au plus, en un seul lot, et le nom de l'atelier.
 */

const PREFIXE = "etal:";

interface PieceNommee extends PieceDEtal {
  id: string;
  label: string;
}

interface GemmeNommee extends GemmeDEtal {
  id: string;
  label: string;
}

/** Le marché ou l'atelier ouvert où l'on est : sa ville, son métier et ses cours. `null` : ni l'un ni l'autre, ou un moulin. */
interface Boutique {
  ville: SettlementBlockData;
  /** `undefined` : un marché, où tous les métiers vendent. */
  metier: MetierDAtelier | undefined;
  marche: Marche | null;
  /** La page de la ville, quand la carte la connaît. */
  page: string | undefined;
}

async function boutiqueDIci(supabase: TypedClient, p: { worldId: string; scene: SceneState }): Promise<Boutique | null> {
  const { scene } = p;
  const sorte = etalOuvert(scene);
  const ville = scene.life?.settlement;
  if (!sorte || !ville) return null;
  const siteId = villeDeLaScene(scene);
  const [lieux, marches] = await Promise.all([sorte === "workshop" ? listEntitiesByIds(supabase, [scene.locationId]) : Promise.resolve([]), siteId ? marchesDe(supabase, p.worldId) : Promise.resolve(null)]);
  const metier = sorte === "workshop" ? metierDeLAtelier(lieux[0]?.name ?? "", ville.seed) : undefined;
  if (metier === null) return null;
  return {
    ville,
    metier,
    marche: marches && siteId ? commerceVuDIci(marches, scene, siteId).marche(siteId) : null,
    page: marches && siteId ? [...marches.siteDeLaPage].find(([, s]) => s === siteId)?.[0] : undefined,
  };
}

async function etalagesDIci(supabase: TypedClient, p: { worldId: string; scene: SceneState }): Promise<{ boutique: Boutique; pieces: PieceNommee[]; gemmes: GemmeNommee[] } | null> {
  const { scene } = p;
  if (!etalOuvert(scene) || (await lireLesReglagesDuMonde(supabase, p.worldId))?.butin !== "assembled") return null;
  const boutique = await boutiqueDIci(supabase, p);
  if (!boutique) return null;
  const { ville, metier, marche, page } = boutique;
  const ici = { ville, lieu: scene.locationId, jour: scene.time.day, marche, entames: scene.etals, ...(metier ? { metier } : {}) };
  // Deux dagues de fer pareilles : la phrase ne saurait pas laquelle, une seule est montrée.
  const dits = new Set<string>();
  const nommer = <X extends { rang: number }>(x: X, label: string): (X & { id: string; label: string })[] => {
    if (dits.has(label)) return [];
    dits.add(label);
    return [{ ...x, id: `${PREFIXE}${x.rang}`, label }];
  };
  return {
    boutique,
    pieces: etalDuMois({ ...ici, ...(page ? { origine: `town:${page}` } : {}) }).flatMap((x) => nommer(x, nomAssemble(x.objet.base.nom, { made: x.objet.made }))),
    gemmes: gemmesDuMois({ ...ici, ici: provenanceAuMarche(ville, marche) }).flatMap((x) => nommer(x, nomDeGemme(x.gem))),
  };
}

const ligneDe = (x: PieceNommee): InventoryItem => ({ id: x.id, qty: 1, ref: { kind: "rule", key: x.objet.base.key }, made: x.objet.made });
const phraseAcheter = (label: string): string => `J'achète ${label.charAt(0).toLocaleLowerCase("fr")}${label.slice(1)}`;

/** V5-29 — les livres qui enseignent une compétence, au marché, que les objets s'y assemblent ou non. Aucune lecture : tout est dans la scène. */
function livresDIci(scene: SceneState, catalogue: CatalogueDeCompetences) {
  const ville = scene.life?.settlement;
  if (etalOuvert(scene) !== "market" || !ville) return [];
  const marchandage = facteurDeLaScene(scene, "achat");
  return livresDuMois({ catalogue, ville, lieu: scene.locationId, jour: scene.time.day, entames: scene.etals }).map((l) => ({ ...l, id: `${PREFIXE}${l.rang}`, label: nomDuManuel(l.nom, l.manual), priceCp: Math.max(1, Math.round(l.priceCp * marchandage)) }));
}

/** Ce qui se vend sur l'étal d'ici, pour la barre et pour l'écran ; `vue` à `null` : pas d'étal, ou il est vide. */
export async function etalDIci(supabase: TypedClient, p: { worldId: string; rulesetId: string; scene: SceneState | null; /** V5-29 : les compétences du jeu de règles, quand on y progresse par la pratique. */ competences?: CatalogueDeCompetences }): Promise<{ offers: TradeOfferEntry[]; vue: EtalVue | null }> {
  const { scene } = p;
  const etalages = scene ? await etalagesDIci(supabase, { worldId: p.worldId, scene }) : null;
  const livres = scene && p.competences ? livresDIci(scene, p.competences) : [];
  if (!scene || (etalages?.pieces.length ?? 0) + (etalages?.gemmes.length ?? 0) + livres.length === 0) return { offers: [], vue: null };
  const { boutique = null, pieces = [], gemmes = [] } = etalages ?? {};
  const coteDesGemmes = boutique?.marche?.precious ?? null;
  const pierres = gemmes.map((g) => {
    const deLoin = coteDesGemmes?.raison && coteDesGemmes.niveau !== "ordinaire" ? faitDuPrixFr("precious", coteDesGemmes.raison, coteDesGemmes.coupure) : null;
    const raison = gisementDe(boutique!.ville).includes(g.gem.kind) ? GEMMES_FR.dIci : deLoin;
    return { ...g, raison, priceCp: prixChezLeJoaillier(g.gem, boutique!.ville, coteDesGemmes, facteurDeLaScene(scene, "achat")) };
  });
  const fiches = await resolveEquipmentData(supabase, p.rulesetId, [...new Set(pieces.map((x) => x.objet.base.key))]);
  const marchandage = facteurDeLaScene(scene, "achat");
  const lues = pieces.map((x) => {
    const { key, prixCp: prixSrd } = x.objet.base;
    const cout = fiches.cost[key];
    const lu = cout ? itemCostPrice({ value: cout.quantity, unit: cout.unit }) : null;
    const prixCp = lu ? priceCp(lu) : prixSrd;
    const ligne = ligneDe(x);
    const denree = denreeDeLObjet(x.objet.made, key);
    const raison = x.cote?.raison && x.cote.niveau !== "ordinaire" && denree ? faitDuPrixFr(denree, x.cote.raison, x.cote.coupure) : null;
    return { x, ligne, prixCp, raison, priceCp: prixALEtal(ligne, prixCp, x.cote?.facteur ?? 1, marchandage, coteDesGemmes?.facteur), donnees: { arme: fiches.weapon[key] ?? null, armure: fiches.armor[key] ?? null, prixCp, poidsLb: fiches.weight[key] ?? null } };
  });
  return {
    offers: [
      ...lues.map(({ x, priceCp: prix, raison }) => ({
        id: x.id, label: x.label, terms: [x.label], priceCp: prix, ruleKey: x.objet.base.key, piece: { made: x.objet.made, rang: x.rang }, ...(raison ? { raisonDuPrix: raison } : {}),
      })),
      ...pierres.map((g) => ({ id: g.id, label: g.label, terms: [g.label], priceCp: g.priceCp, ruleKey: null, gemme: { gem: g.gem, rang: g.rang }, ...(g.raison ? { raisonDuPrix: g.raison } : {}) })),
      ...livres.map((l) => ({ id: l.id, label: l.label, terms: [l.label], priceCp: l.priceCp, ruleKey: null, livre: { manual: l.manual, rang: l.rang } })),
    ],
    vue: {
      atelier: scene.life?.placeType === "workshop",
      pieces: lues.map(({ x, ligne, donnees, priceCp: prix, raison }) => ({ id: x.id, label: x.label, base: x.objet.base.nom, ligne, donnees, priceCp: prix, raison, phrase: phraseAcheter(x.label) })),
      gemmes: pierres.map((g) => ({ id: g.id, label: g.label, gem: g.gem, priceCp: g.priceCp, raison: g.raison, phrase: phraseAcheter(g.label) })),
      livres: livres.map((l) => ({ id: l.id, label: l.label, priceCp: l.priceCp, phrase: phraseAcheter(l.label) })),
    },
  };
}

/** La pièce est partie de l'étal. */
export const apresUnAchatALEtal = (scene: SceneState, rang: number): SceneState => ({ ...scene, etals: prendreALEtal(scene.etals, { lieu: scene.locationId, jour: scene.time.day, rang }) });

/** Une ligne pour le récit : ce que l'étal montre, au prix d'ici. Les fiches de règle ne se relisent pas : le prix du SRD suffit à le dire. */
export async function etalPourLeRecit(supabase: TypedClient, p: { worldId: string; scene: SceneState }): Promise<string[]> {
  const etalages = await etalagesDIci(supabase, p);
  if (!etalages) return [];
  const { boutique, pieces, gemmes } = etalages;
  const marchandage = facteurDeLaScene(p.scene, "achat");
  const pierres = gemmes.length === 0 ? [] : [`Des gemmes à vendre : ${gemmes.map((g) => `${g.label} ${formatCpFr(prixChezLeJoaillier(g.gem, boutique.ville, boutique.marche?.precious ?? null, marchandage))}`).join(", ")}`];
  if (pieces.length === 0) return pierres;
  return [...pierres, `Sur l'étal, l'ouvrage des artisans d'ici : ${pieces.map((x) => `${x.label} ${formatCpFr(prixALEtal(ligneDe(x), x.objet.base.prixCp, x.cote?.facteur ?? 1, marchandage, boutique.marche?.precious.facteur))}`).join(", ")}`];
}

/**
 * V4-430 — les gemmes du sac, au prix d'ici : un connaisseur présent les prend au cours, comme une monnaie ; un joaillier ou
 * un marché, avec sa part. Ailleurs, personne n'en donne rien. Coût : rien sans gemme au sac ; sinon la carte du monde, déjà
 * en cache pour l'étal, et le nom de l'atelier.
 */
export async function gemmesReprises(supabase: TypedClient, p: { worldId: string; scene: SceneState | null; items: readonly InventoryItem[]; entrees: readonly TradeItemEntry[] }): Promise<TradeItemEntry[]> {
  // Un objet se paie sans la pierre de son chaton : mieux vaut la retirer d'abord, et la phrase du prix le dit.
  const serties = new Set(p.items.flatMap((i) => (i.made?.gem ? [i.id] : [])));
  const entrees = p.entrees.map((e) => (serties.has(e.id) && e.resaleCp !== null ? { ...e, raisonDuPrix: [e.raisonDuPrix, GEMMES_FR.nonComptee].filter(Boolean).join(" ") } : e));
  const pierres = new Map(p.items.flatMap((i) => (i.gem && i.qty > 0 ? [[i.id, i.gem] as const] : [])));
  const { scene } = p;
  if (pierres.size === 0 || !scene || scene.activeCombatId) return entrees;
  const connaisseur = connaisseursPresents(scene)[0];
  const siteId = villeDeLaScene(scene);
  const boutique = connaisseur ? null : await boutiqueDIci(supabase, { worldId: p.worldId, scene });
  const joaillier = boutique !== null && (boutique.metier === undefined || boutique.metier === "bijou");
  if (!connaisseur && !joaillier) return entrees;
  const marches = connaisseur && siteId ? await marchesDe(supabase, p.worldId) : null;
  const marche = boutique?.marche ?? (marches && siteId ? commerceVuDIci(marches, scene, siteId).marche(siteId) : null);
  const ville = scene.life?.settlement ?? null;
  return entrees.map((e) => {
    const gem = pierres.get(e.id);
    if (!gem) return e;
    const resaleCp = repriseDUneGemme(gem, ville, marche?.precious ?? null, connaisseur ? "connaisseur" : "joaillier", facteurDeLaScene(scene, "vente"));
    return resaleCp > 0 ? { ...e, resaleCp, raisonDuPrix: connaisseur ? GEMMES_FR.auCours(connaisseur.nom) : GEMMES_FR.chezLeJoaillier } : e;
  });
}

/** Un joaillier travaille-t-il ici ? Il prête son établi à qui sertit. */
export async function joaillierIci(supabase: TypedClient, p: { worldId: string; scene: SceneState }): Promise<boolean> {
  return etalOuvert(p.scene) === "workshop" && (await boutiqueDIci(supabase, p))?.metier === "bijou";
}
