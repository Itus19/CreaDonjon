import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { etalDuMois, metierDeLAtelier, prendreALEtal, prixALEtal, type PieceDEtal } from "@/src/core/butin/etals";
import { denreeDeLObjet } from "@/src/core/butin/objetAssemble";
import { etalOuvert, facteurDeLaScene, type EtalVue } from "@/src/core/economie/comptoir";
import { itemCostPrice, priceCp } from "@/src/core/rules/priceList";
import { villeDeLaScene, type SceneState } from "@/src/core/rules/scene";
import type { TradeOfferEntry } from "@/src/core/rules/tradeIntent";
import type { InventoryItem } from "@/src/core/schemas/blocks/inventory";
import { nomAssemble } from "@/src/i18n/butinFr";
import { faitDuPrixFr } from "@/src/i18n/denreesFr";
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

async function piecesDIci(supabase: TypedClient, p: { worldId: string; scene: SceneState }): Promise<PieceNommee[]> {
  const { scene } = p;
  const sorte = etalOuvert(scene);
  const ville = scene.life?.settlement;
  if (!sorte || !ville || (await lireLesReglagesDuMonde(supabase, p.worldId))?.butin !== "assembled") return [];
  const siteId = villeDeLaScene(scene);
  const [lieux, marches] = await Promise.all([sorte === "workshop" ? listEntitiesByIds(supabase, [scene.locationId]) : Promise.resolve([]), siteId ? marchesDe(supabase, p.worldId) : Promise.resolve(null)]);
  const metier = sorte === "workshop" ? metierDeLAtelier(lieux[0]?.name ?? "", ville.seed) : undefined;
  if (metier === null) return [];
  const marche = marches && siteId ? commerceVuDIci(marches, scene, siteId).marche(siteId) : null;
  const page = marches && siteId ? [...marches.siteDeLaPage].find(([, s]) => s === siteId)?.[0] : undefined;
  const pieces = etalDuMois({ ville, lieu: scene.locationId, jour: scene.time.day, marche, entames: scene.etals, ...(metier ? { metier } : {}), ...(page ? { origine: `town:${page}` } : {}) });
  // Deux dagues de fer pareilles : la phrase ne saurait pas laquelle, une seule est montrée.
  const dits = new Set<string>();
  return pieces.flatMap((x) => {
    const label = nomAssemble(x.objet.base.nom, { made: x.objet.made });
    if (dits.has(label)) return [];
    dits.add(label);
    return [{ ...x, id: `${PREFIXE}${x.rang}`, label }];
  });
}

const ligneDe = (x: PieceNommee): InventoryItem => ({ id: x.id, qty: 1, ref: { kind: "rule", key: x.objet.base.key }, made: x.objet.made });
const phraseAcheter = (label: string): string => `J'achète ${label.charAt(0).toLocaleLowerCase("fr")}${label.slice(1)}`;

/** Ce qui se vend sur l'étal d'ici, pour la barre et pour l'écran ; `vue` à `null` : pas d'étal, ou il est vide. */
export async function etalDIci(supabase: TypedClient, p: { worldId: string; rulesetId: string; scene: SceneState | null }): Promise<{ offers: TradeOfferEntry[]; vue: EtalVue | null }> {
  const { scene } = p;
  const pieces = scene ? await piecesDIci(supabase, { worldId: p.worldId, scene }) : [];
  if (!scene || pieces.length === 0) return { offers: [], vue: null };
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
    return { x, ligne, prixCp, raison, priceCp: prixALEtal(ligne, prixCp, x.cote?.facteur ?? 1, marchandage), donnees: { arme: fiches.weapon[key] ?? null, armure: fiches.armor[key] ?? null, prixCp, poidsLb: fiches.weight[key] ?? null } };
  });
  return {
    offers: lues.map(({ x, priceCp: prix, raison }) => ({
      id: x.id, label: x.label, terms: [x.label], priceCp: prix, ruleKey: x.objet.base.key, piece: { made: x.objet.made, rang: x.rang }, ...(raison ? { raisonDuPrix: raison } : {}),
    })),
    vue: {
      atelier: scene.life?.placeType === "workshop",
      pieces: lues.map(({ x, ligne, donnees, priceCp: prix, raison }) => ({ id: x.id, label: x.label, base: x.objet.base.nom, ligne, donnees, priceCp: prix, raison, phrase: phraseAcheter(x.label) })),
    },
  };
}

/** La pièce est partie de l'étal. */
export const apresUnAchatALEtal = (scene: SceneState, rang: number): SceneState => ({ ...scene, etals: prendreALEtal(scene.etals, { lieu: scene.locationId, jour: scene.time.day, rang }) });

/** Une ligne pour le récit : ce que l'étal montre, au prix d'ici. Les fiches de règle ne se relisent pas : le prix du SRD suffit à le dire. */
export async function etalPourLeRecit(supabase: TypedClient, p: { worldId: string; scene: SceneState }): Promise<string[]> {
  const pieces = await piecesDIci(supabase, p);
  if (pieces.length === 0) return [];
  const marchandage = facteurDeLaScene(p.scene, "achat");
  return [`Sur l'étal, l'ouvrage des artisans d'ici : ${pieces.map((x) => `${x.label} ${formatCpFr(prixALEtal(ligneDe(x), x.objet.base.prixCp, x.cote?.facteur ?? 1, marchandage))}`).join(", ")}`];
}
