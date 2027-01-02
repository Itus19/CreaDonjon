import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { CastPool } from "@/src/core/intrigues/casting";
import { ouvrirLaDette } from "@/src/core/intrigues/gabaritsDePacte";
import type { IntrigueStep } from "@/src/core/intrigues/progress";
import { puissanceDisparue, reclamer, rompre } from "@/src/core/rules/pacte";
import type { SceneState } from "@/src/core/rules/scene";
import type { HistorySummary } from "@/src/core/schemas/blocks/historySummary";
import type { PacteGarde } from "@/src/core/schemas/pacte";
import { puissancesDuResume } from "@/src/core/worldgen/history/present";
import { PACTE_FR } from "@/src/i18n/pacteFr";
import { getEntityById } from "@/src/server/repos/entities";
import { applyRuntimeStateChange, getEntityRuntimeState } from "@/src/server/services/runtimeState";

type TypedClient = SupabaseClient<Database>;

/**
 * V5-35 — la dette d'un pacte au passage d'une semaine : la puissance est-elle
 * encore du monde, et son jour est-il venu ? À part de `pacteEnJeu.ts`, que
 * `intrigues.ts` ne peut pas importer sans cycle.
 *
 * Coût (docs/QUOTAS.md) : l'état de jeu, une fois par semaine de jeu ; une
 * écriture quand quelque chose change.
 */
export interface DetteDeLaSemaine {
  /** Le pacte tel qu'il devient, et ce qu'on en dit. */
  pact: PacteGarde;
  reclame: IntrigueStep | null;
}

export async function dettePourCetteSemaine(supabase: TypedClient, p: { campaignId: string; playerEntityId: string; pool: CastPool; scene: SceneState; semaine: number; resume: HistorySummary | null }): Promise<DetteDeLaSemaine | null> {
  const { pact } = await getEntityRuntimeState(supabase, p.playerEntityId, p.campaignId);
  if (!pact || pact.ended === "gone") return null;
  // Sans histoire lisible, on ne sait pas qu'elle a disparu : on ne ferme rien.
  if (p.resume?.present) {
    const presentes = new Set(puissancesDuResume(p.resume).map((x) => x.source));
    const finies = new Set((p.scene.faitsQuiPesent ?? []).flatMap((f) => f.puissance ?? []));
    if (puissanceDisparue(pact, presentes, finies)) return { pact: rompre(pact, "gone"), reclame: null };
  }
  const reclame = ouvrirLaDette(pact, { pool: p.pool, playerId: p.playerEntityId, jour: p.scene.time.day, semaine: p.semaine });
  return reclame && { pact: reclamer(pact, reclame.state.seed), reclame };
}

/** Une fois l'intrigue écrite : la dette la connaît, et ne se réclamera pas deux fois. Rend ce que le personnage en sait. */
export async function ecrireLaDette(supabase: TypedClient, p: { campaignId: string; callerId: string; playerEntityId: string; sessionId?: string | undefined; dette: DetteDeLaSemaine }): Promise<string[]> {
  const { pact, reclame } = p.dette;
  const qui = (await getEntityById(supabase, p.playerEntityId))?.name ?? "le personnage";
  const fait = reclame ? PACTE_FR.reclame(pact.power.name, qui) : PACTE_FR.disparue(qui, pact.power.name);
  await applyRuntimeStateChange(supabase, { entityId: p.playerEntityId, campaignId: p.campaignId, patch: { pact }, note: fait, actor: "system", actorUserId: null, sessionId: p.sessionId ?? null });
  return [fait];
}
