import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/src/types/database";
import { accentsDuMonde, peupleDeChezElle, peupleDuPays, type Accent } from "@/src/core/plume/accents";
import type { SceneState } from "@/src/core/rules/scene";
import { gensDuLieu, graineCalculee } from "@/src/core/rules/sceneLife";
import { zHistorySummary } from "@/src/core/schemas/blocks/historySummary";
import { deriveSeed } from "@/src/core/worldgen/seed";
import { getTonguesForWorld } from "@/src/server/repos/blocks";
import { villesDesGens } from "@/src/server/services/traitsDeFamille";

type TypedClient = SupabaseClient<Database>;

/** Qui passe ou loge n'habite pas ici. */
const DE_PASSAGE = new Set(["lodger", "passing"]);

/** Le peuple d'une personne qui n'est pas d'ici ; `null` : elle est d'ici, ou l'on n'en sait rien. */
async function peupleEtranger(supabase: TypedClient, p: { worldId: string; scene: SceneState; personneId: string }): Promise<string | null> {
  const graine = graineCalculee(p.personneId);
  // Une personne ancrée garde sa place calculée dans le lieu (`workers`).
  const occupant = gensDuLieu(p.scene).find((o) => (graine === null ? o.entityId === p.personneId : o.seed === graine));
  if (occupant && DE_PASSAGE.has(occupant.role)) return occupant.people;
  // Une esquisse n'a pas d'attache au wiki.
  if (graine !== null || p.scene.sketches.some((s) => s.id === p.personneId)) return null;
  const ville = (await villesDesGens(supabase, { worldId: p.worldId, scene: p.scene, ids: [p.personneId] })).get(p.personneId);
  return ville && ville !== "ici" ? peupleDeChezElle(deriveSeed(0, p.worldId), p.personneId, ville.ville.peoples) : null;
}

/** L'accent et les mots d'un peuple. Une lecture, quelques ko. */
async function accentDuPeuple(supabase: TypedClient, worldId: string, peuple: string): Promise<Accent | null> {
  const monde = await getTonguesForWorld(supabase, worldId);
  const langues = zHistorySummary.shape.tongues.safeParse(monde?.tongues ?? undefined).data ?? [];
  const graine = z.number().int().nonnegative().safeParse(monde?.seed).data ?? deriveSeed(0, worldId);
  const connus = langues.map(([id, langue]) => ({ id, langue }));
  return accentsDuMonde(graine, connus.some((c) => c.id === peuple) ? connus : [...connus, { id: peuple, langue: null }]).get(peuple) ?? null;
}

/** V4-378 — deux ou trois mots de la langue d'un peuple, tels qu'on les entend sans la comprendre : toujours les mêmes pour lui. Une lecture. */
export async function motsEntendus(supabase: TypedClient, p: { worldId: string; peuple: string }): Promise<string[]> {
  const mots = (await accentDuPeuple(supabase, p.worldId, p.peuple))?.mots;
  return mots ? [mots.etranger, mots.oui, mots.salut] : [];
}

/**
 * V4-310 — L'accent d'une personne, entendu d'ici : `null` chez elle, ou quand
 * son peuple est aussi celui du pays. Recalculé, jamais stocké (règle 16).
 *
 * Coût (docs/QUOTAS.md) : rien en route ni pour une personne calculée du lieu ;
 * une lecture de relations pour une fiche, deux de plus si elle est d'une autre
 * ville ; une lecture (quelques ko) quand il y a un accent.
 */
export async function accentEntendu(supabase: TypedClient, p: { worldId: string; scene: SceneState; personneId: string }): Promise<Accent | null> {
  const { life } = p.scene;
  const pays = life?.locationId === p.scene.locationId ? peupleDuPays(life.settlement.peoples) : null;
  if (pays === null) return null;
  const peuple = await peupleEtranger(supabase, p);
  if (peuple === null || peuple === pays) return null;
  return accentDuPeuple(supabase, p.worldId, peuple);
}
