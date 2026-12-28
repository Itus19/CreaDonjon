import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { TITRE_DE_LA_ROUTE, texteDeLaRoute } from "@/src/core/voyage/phrases";
import type { Relais } from "@/src/core/voyage/relais";
import type { TronconDeVoyage } from "@/src/core/voyage/etat";
import { cranDuTrafic } from "@/src/core/worldgen/history/sim/crans";
import { decompresserInstantane, depuisInstantane } from "@/src/core/worldgen/history/sim/instantane";
import { traficDuLien } from "@/src/core/worldgen/history/sim/mesures";
import { indexerMonde } from "@/src/core/worldgen/history/sim/monde";
import { defaultBlockDisplay } from "@/src/core/schemas/blocks/registry";
import type { GeneratedWorldBlockData } from "@/src/core/schemas/blocks/generatedWorld";
import { insertImportedBlocks } from "@/src/server/repos/worldExport";
import { createImportedEntities } from "@/src/server/services/entities";
import type { Database, Json } from "@/src/types/database";

type TypedClient = SupabaseClient<Database>;

/** Un chemin de l'autre genre que celui que l'histoire a compté (un sentier à côté de la route) ne porte qu'un quart du passage. */
const PART_DU_CHEMIN_SECONDAIRE = 0.25;

/**
 * V4-214 — Le passage et la garde de chaque tronçon, relus de l'instantané de
 * l'histoire que la carte garde déjà : aucune requête de plus. Les tronçons qui
 * les ont sont rendus tels quels, et rien n'est décompressé s'ils les ont tous.
 */
export async function traficDesTroncons(map: GeneratedWorldBlockData, troncons: readonly TronconDeVoyage[]): Promise<TronconDeVoyage[]> {
  if (!map.simulation || troncons.every((t) => t.trafic)) return [...troncons];
  try {
    const state = depuisInstantane(await decompresserInstantane(map.simulation));
    const monde = indexerMonde(map.world);
    return troncons.map((t) => {
      if (t.trafic) return t;
      const lu = traficDuLien(state, monde, t.from, t.to);
      if (!lu) return t;
      const principal = map.world.links.find((l) => (l.a === t.from && l.b === t.to) || (l.a === t.to && l.b === t.from));
      const part = principal && principal.kind !== t.kind ? PART_DU_CHEMIN_SECONDAIRE : 1;
      return { ...t, trafic: { cran: part === 1 ? lu.cran : cranDuTrafic(lu.trafic * part), garde: Math.min(1, Math.max(0, lu.garde)) } };
    });
  } catch (e) {
    // Un instantané illisible : le voyage se fait comme dans un monde sans histoire.
    console.error("Voyage : le trafic des routes n'a pas pu être relu", e);
    return [...troncons];
  }
}

/** La page d'une route telle que le personnage la découvre : une phrase sur son passage, qui ne se met pas à jour toute seule. */
export async function decrireLaRoute(supabase: TypedClient, p: { entityId: string; userId: string; troncon: TronconDeVoyage }): Promise<void> {
  const texte = texteDeLaRoute(p.troncon);
  if (texte === null) return;
  await insertImportedBlocks(supabase, [
    {
      entityId: p.entityId,
      blockType: "text",
      display: defaultBlockDisplay("text", TITRE_DE_LA_ROUTE) as unknown as Json,
      data: { __v: 1, dropCap: false, segments: [{ id: "route-1", blockType: "paragraph", visibility: { level: "public", scopeId: null }, align: "left", content: [{ t: "text", v: texte }] }] },
      displayOrder: 0,
      visibilityLevel: "public",
      createdBy: p.userId,
    },
  ]);
}

/**
 * La page d'un relais, née masquée quand le personnage s'y arrête. Son nom et
 * son encadré disent une auberge de hameau : la vie du lieu (l'aubergiste, les
 * gens de passage, la carte) s'en déduit comme pour toute auberge.
 */
export async function pageDuRelais(supabase: TypedClient, p: { worldId: string; userId: string; relais: Relais; route: string }): Promise<string | null> {
  const [cree] = await createImportedEntities(supabase, { worldId: p.worldId, createdBy: p.userId, items: [{ entityKind: "location", name: p.relais.nom, aliases: [] }], freshWorld: false });
  if (!cree) return null;
  await insertImportedBlocks(supabase, [
    {
      entityId: cree.id,
      blockType: "infobox",
      display: defaultBlockDisplay("infobox", "Encadré") as unknown as Json,
      data: { __v: 1, entries: [{ label: "Type", value: "Auberge" }, { label: "Zone", value: "Hameau" }, { label: "Population", value: "60" }, { label: "Route", value: p.route }] },
      displayOrder: 0,
      visibilityLevel: "public",
      createdBy: p.userId,
    },
  ]);
  return cree.id;
}
