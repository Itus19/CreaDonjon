import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { quelquUnIci } from "@/src/core/economie/comptoir";
import { gensDevantLui } from "@/src/core/rules/sceneLife";
import { zInfoboxBlockData } from "@/src/core/schemas/blocks/infobox";
import { direLaFoi, type FoiDeVille } from "@/src/core/worldgen/courants";
import { culteCherche, estUnCulteCache, foiEcrite, indiqueLeLieuCache, infoboxDuLieuCache, lieuxDeCulteCaches, lireLaFoi, reponseSurLeLieuCache, reponseSurLesLieuxOuverts, type FoiDite } from "@/src/core/worldgen/lieuxDeCulte";
import { listBlocksByTypeForEntities } from "@/src/server/repos/blocks";
import { listPartOfRelationsForWorld } from "@/src/server/repos/relations";
import { getSceneState } from "@/src/server/repos/sceneStates";
import { discoverEntity } from "@/src/server/services/discoveries";
import { faireNaitreLeLieu } from "@/src/server/services/lieuxDuVice";
import { isWorldAdmin } from "@/src/server/services/permissions";
import { lireLaVille, type VilleDuLieu } from "@/src/server/services/villeConnue";

type TypedClient = SupabaseClient<Database>;
interface Demande {
  worldId: string;
  campaignId: string;
  callerId: string;
  entityId: string;
  text: string;
}

const RIEN = { facts: [] as string[], sceneARelire: false };

/** Une foi pourchassée appelée par son nom peut être n'importe quel mot : sans la ville, on ne la reconnaît pas. */
const PEUT_ETRE_UN_CULTE = /temple|chapelle|[ée]glise|sanctuaire|culte|pri(?:er|[èe]re)|religion|clerg|pr[êe]tre|dieu|divinit|\bfoi\b|\brite|chemin d|recueillir|ordre/i;

/**
 * V4-326 — « où prier ? », « où se cache le culte interdit ? » : le personnage
 * apprend le chemin du temple et des chapelles de la ville ; le lieu caché
 * d'une foi pourchassée, seulement auprès des siens. Sa page ne naît qu'alors.
 *
 * Coût (docs/QUOTAS.md) : rien sans une telle question ; sinon la scène, les
 * relations `part_of`, les blocs de la ville et de ses lieux (quatre
 * lectures) ; pour un culte caché, l'infobox du personnage, et la première
 * fois l'écriture d'une page.
 */
export async function repondreSurLesCultes(supabase: TypedClient, p: Demande): Promise<{ facts: string[]; sceneARelire: boolean }> {
  if (!PEUT_ETRE_UN_CULTE.test(p.text)) return RIEN;
  const scene = await getSceneState(supabase, p.campaignId);
  if (!scene || scene.activeCombatId || scene.voyage) return RIEN;
  const ville = await lireLaVille(supabase, { locationId: scene.locationId, edges: await listPartOfRelationsForWorld(supabase, p.worldId) });
  if (!ville) return RIEN;
  const fois = ville.settlement.history_present?.faiths ?? [];
  const cherche = culteCherche(p.text, fois);
  if (cherche === null || (scene.locationId !== ville.townId && !quelquUnIci(scene, p.entityId))) return RIEN;

  const caches = lieuxDeCulteCaches(ville.settlement);
  if (cherche === "ouvert") {
    // Une page née pour un lieu caché, ou celle d'une foi que l'État s'est mis à pourchasser, ne se dit pas à la cantonade.
    const ouverts = ville.lieux.filter((l) => l.type === "temple" && !estUnCulteCache(ville.settlement, l));
    // Déjà au temple, « je veux prier » n'est pas demander son chemin.
    if (ville.lieux.some((l) => l.type === "temple" && ville.chain.includes(l.id))) return RIEN;
    if (ouverts.length === 0 && ville.settlement.history_present === undefined) return RIEN;
    for (const l of ouverts) await decouvrir(supabase, p, l.id);
    return { facts: [reponseSurLesLieuxOuverts(ouverts.map((l) => ({ name: l.name, foi: l.foi ?? null })))], sceneARelire: ouverts.length > 0 };
  }

  const devant = gensDevantLui(scene);
  const pj = caches.length > 0 && devant.length > 0 ? await foiDuPersonnage(supabase, p.entityId, fois) : null;
  const dit = caches.find((c) => devant.some((o) => indiqueLeLieuCache(c.foi, o.seed, fois, pj)));
  if (!dit) return { facts: [reponseSurLeLieuCache(null)], sceneARelire: false };
  const foi = direLaFoi(dit.foi);
  const deja = ville.lieux.find((l) => l.type === "temple" && l.foi !== undefined && lireLaFoi(l.foi, fois)?.name === dit.foi.name);
  const id = deja?.id ?? (await naitre(supabase, p, ville, dit));
  if (!id) return { facts: [reponseSurLeLieuCache(null)], sceneARelire: false };
  await decouvrir(supabase, p, id);
  return { facts: [reponseSurLeLieuCache({ name: deja?.name ?? dit.name, foi })], sceneARelire: true };
}

const decouvrir = (supabase: TypedClient, p: Demande, entityId: string) => discoverEntity(supabase, { campaignId: p.campaignId, userId: p.callerId, entityId, level: "mentioned" });

async function naitre(supabase: TypedClient, p: Demande, ville: VilleDuLieu, lieu: ReturnType<typeof lieuxDeCulteCaches>[number]): Promise<string | null> {
  if (!(await isWorldAdmin(supabase, { worldId: p.worldId, userId: p.callerId }))) return null;
  return faireNaitreLeLieu(supabase, { worldId: p.worldId, userId: p.callerId, ville, name: lieu.name, infobox: infoboxDuLieuCache(lieu, ville.townName) });
}

/** La foi du personnage : l'entrée « Foi » ou « Religion » de son infobox ; `null`, il n'en dit aucune. */
async function foiDuPersonnage(supabase: TypedClient, entityId: string, fois: readonly FoiDeVille[]): Promise<FoiDite | null> {
  const blocs = await listBlocksByTypeForEntities(supabase, [entityId], "infobox");
  const entries = blocs.flatMap((b) => zInfoboxBlockData.safeParse(b.data).data?.entries ?? []);
  return lireLaFoi(foiEcrite(entries), fois);
}
