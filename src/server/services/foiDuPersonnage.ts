import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { defaultBlockDisplay } from "@/src/core/schemas/blocks/registry";
import { zInfoboxBlockData } from "@/src/core/schemas/blocks/infobox";
import { doctrinesDAvant, foisDuMonde, infoboxAvecLaFoi, type FoiProposee } from "@/src/core/worldgen/foisDuMonde";
import { foiEcrite } from "@/src/core/worldgen/lieuxDeCulte";
import { getFaithsForWorld, getOldFaithSourcesForWorld, insertBlock, listBlocksByTypeForEntities, updateBlockWithVersionCheck } from "@/src/server/repos/blocks";

type TypedClient = SupabaseClient<Database>;

/** Complément de V4-326 — les fois que l'assistant propose : celles du monde généré, une ou deux lectures légères (docs/QUOTAS.md). Vide : saisie libre. */
export async function listerLesFois(supabase: TypedClient, worldId: string): Promise<FoiProposee[]> {
  return foisDuMonde(await getFaithsForWorld(supabase, worldId));
}

/** V4-384 — les mêmes, avec de quoi dire leurs dieux et leurs dogmes : un monde d'avant ce ticket les déduit au prix d'une ou deux lectures de plus. */
export async function listerLesFoisEtLeurDoctrine(supabase: TypedClient, worldId: string, p: { cachees?: true } = {}): Promise<FoiProposee[]> {
  const brut = await getFaithsForWorld(supabase, worldId);
  if (!brut?.creeds || brut.doctrines) return foisDuMonde(brut, p);
  return foisDuMonde({ ...brut, doctrines: doctrinesDAvant(await getOldFaithSourcesForWorld(supabase, worldId)) }, p);
}

async function infoboxesDe(supabase: TypedClient, entityId: string) {
  const blocs = await listBlocksByTypeForEntities(supabase, [entityId], "infobox");
  return blocs.flatMap((ligne) => {
    const lu = zInfoboxBlockData.safeParse(ligne.data);
    return lu.success ? [{ ligne, data: lu.data }] : [];
  });
}

/** La foi que la page dit déjà ; chaîne vide : aucune. */
export async function lireLaFoiDeLaPage(supabase: TypedClient, entityId: string): Promise<string> {
  return foiEcrite((await infoboxesDe(supabase, entityId)).flatMap((b) => b.data.entries)) ?? "";
}

/**
 * Écrit la foi choisie sur la page : dans l'infobox qui la dit déjà, sinon la
 * première, sinon une nouvelle. Le droit d'écrire est vérifié par l'appelant
 * (et par la RLS). Une page changée entre-temps garde sa version : échec dit.
 */
export async function ecrireLaFoi(supabase: TypedClient, p: { entityId: string; foi: string; userId: string; pageNeuve?: boolean }): Promise<void> {
  const boites = p.pageNeuve ? [] : await infoboxesDe(supabase, p.entityId);
  const boite = boites.find((b) => foiEcrite(b.data.entries) !== null) ?? boites[0];
  const data = infoboxAvecLaFoi(boite?.data ?? null, p.foi);
  if (!data) return;
  if (boite) {
    const { ligne } = boite;
    const ecrit = await updateBlockWithVersionCheck(supabase, { id: ligne.id, expectedVersion: ligne.version, display: ligne.display, data: data as unknown as Json, visibilityLevel: ligne.visibility_level, visibilityScopeId: ligne.visibility_scope_id });
    if (!ecrit) throw new Error("La foi n'a pas pu s'écrire : la page vient de changer.");
    return;
  }
  await insertBlock(supabase, {
    entityId: p.entityId,
    blockType: "infobox",
    display: defaultBlockDisplay("infobox", "Encadré") as unknown as Json,
    data: data as unknown as Json,
    displayOrder: 250,
    visibilityLevel: "public",
    visibilityScopeId: null,
    createdBy: p.userId,
  });
}
