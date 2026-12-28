import "server-only";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { EMPTY_TURN_USAGE, zTurnUsage } from "@/src/core/rules/rollWindow";
import { getCombatParticipantById, updateCombatParticipant, type CombatParticipantRow } from "@/src/server/repos/combats";
import type { RollWindowRow } from "@/src/server/repos/rollWindows";
import { applySignedEngineChange, readCombatParticipantsSigned } from "@/src/server/services/engineSigning";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-197 (Balayage, esquisse A du 20 décembre) — l'autre créature que vise la
 * suite d'une réaction (`follow_up_other`), choisie dans la fenêtre. Comme les
 * Frappes malicieuses (`frappeMalicieuseTable.ts`), le choix s'écrit sur le
 * compte de tour de la ligne de l'acteur (`turn_usage.once`, clé
 * `autre-cible:<fenêtre>:<ligne>`), parce que la reprise peut venir plus tard
 * que la réponse ; il est revérifié contre la liste figée de la fenêtre. Sans
 * choix (le solo, ou une réponse sans cible), la première de la liste : la plus
 * blessée. Aucune migration : `once` accepte toute clé texte.
 */

const zChoixLu = z.object({ user_id: z.string().nullable(), participant_id: z.string().uuid().nullable().optional(), autres_cibles: z.array(z.object({ id: z.string(), nom: z.string() })).min(1) });

const cleDe = (windowId: string, index: number) => `autre-cible:${windowId}:${index}`;

async function ligneDe(supabase: TypedClient, p: { campaignId: string; combatId: string; participantId: string; callerIsGm: boolean }): Promise<CombatParticipantRow | null> {
  if (p.callerIsGm) return getCombatParticipantById(supabase, p.participantId);
  const lignes = await readCombatParticipantsSigned(supabase, { campaignId: p.campaignId, combatId: p.combatId });
  return lignes.find((l) => l.id === p.participantId) ?? null;
}

/** La ligne de la fenêtre offre-t-elle une autre cible ? (La réponse ne passe alors par ici que si elle en nomme une.) */
export function offreUneAutreCible(row: RollWindowRow, index: number): boolean {
  return zChoixLu.safeParse(Array.isArray(row.choices) ? row.choices[index] : undefined).success;
}

/** À la réponse « Utiliser » : l'autre cible revérifiée contre la fenêtre, puis écrite. `false` si elle n'y est pas. Coût : une lecture, une écriture. */
export async function poserAutreCible(supabase: TypedClient, p: { row: RollWindowRow; index: number; cible: string }): Promise<boolean> {
  const choix = zChoixLu.safeParse(Array.isArray(p.row.choices) ? p.row.choices[p.index] : undefined);
  if (!choix.success || !choix.data.autres_cibles.some((c) => c.id === p.cible)) return false;
  if (!choix.data.participant_id || !p.row.combat_id) return false;
  const callerIsGm = choix.data.user_id === null;
  const ligne = await ligneDe(supabase, { campaignId: p.row.campaign_id, combatId: p.row.combat_id, participantId: choix.data.participant_id, callerIsGm });
  if (!ligne) return false;
  const lu = zTurnUsage.safeParse(ligne.turn_usage);
  const usage = lu.success ? lu.data : EMPTY_TURN_USAGE;
  const next = { ...usage, once: { ...usage.once, [cleDe(p.row.id, p.index)]: p.cible } };
  if (callerIsGm) await updateCombatParticipant(supabase, ligne.id, { turnUsage: next as unknown as Json });
  else await applySignedEngineChange(supabase, { campaignId: p.row.campaign_id, changes: [{ kind: "turn_usage", id: ligne.id, turn_usage: next }] });
  return true;
}

/** À la reprise : la cible écrite, si elle est dans la liste figée ; sinon la première (la plus blessée). Une lecture, seulement s'il y a un choix possible. */
export async function lireAutreCible(
  supabase: TypedClient,
  p: { campaignId: string; combatId: string | null; participantId: string | null; windowId: string; index: number; liste: readonly { id: string }[]; callerIsGm: boolean }
): Promise<string | null> {
  const premiere = p.liste[0]?.id ?? null;
  if (p.liste.length < 2 || !p.combatId || !p.participantId) return premiere;
  const ligne = await ligneDe(supabase, { campaignId: p.campaignId, combatId: p.combatId, participantId: p.participantId, callerIsGm: p.callerIsGm });
  const lu = zTurnUsage.safeParse(ligne?.turn_usage);
  const ecrite = lu.success ? lu.data.once[cleDe(p.windowId, p.index)] : undefined;
  return ecrite && p.liste.some((c) => c.id === ecrite) ? ecrite : premiere;
}

/**
 * V4-197 (Échappatoire brumeuse) — l'option qui suit la téléportation de la suite d'une réaction (`after_teleport`),
 * choisie dans la fenêtre : même voie que l'autre cible (clé `apres:<fenêtre>:<ligne>` du compte de tour de l'acteur),
 * revérifiée contre la liste figée. Sans choix, aucune : l'option ne se joue pas d'office.
 */
const zChoixApres = z.object({ user_id: z.string().nullable(), participant_id: z.string().uuid().nullable().optional(), options_apres: z.array(z.object({ id: z.string(), nom: z.string() })).min(1) });
const cleApres = (windowId: string, index: number) => `apres:${windowId}:${index}`;

/** À la réponse « Utiliser » : l'option revérifiée contre la fenêtre, puis écrite. `false` si elle n'y est pas. Coût : une lecture, une écriture. */
export async function poserOptionApres(supabase: TypedClient, p: { row: RollWindowRow; index: number; option: string }): Promise<boolean> {
  const choix = zChoixApres.safeParse(Array.isArray(p.row.choices) ? p.row.choices[p.index] : undefined);
  if (!choix.success || !choix.data.options_apres.some((o) => o.id === p.option)) return false;
  if (!choix.data.participant_id || !p.row.combat_id) return false;
  const callerIsGm = choix.data.user_id === null;
  const ligne = await ligneDe(supabase, { campaignId: p.row.campaign_id, combatId: p.row.combat_id, participantId: choix.data.participant_id, callerIsGm });
  if (!ligne) return false;
  const lu = zTurnUsage.safeParse(ligne.turn_usage);
  const usage = lu.success ? lu.data : EMPTY_TURN_USAGE;
  const next = { ...usage, once: { ...usage.once, [cleApres(p.row.id, p.index)]: p.option } };
  if (callerIsGm) await updateCombatParticipant(supabase, ligne.id, { turnUsage: next as unknown as Json });
  else await applySignedEngineChange(supabase, { campaignId: p.row.campaign_id, changes: [{ kind: "turn_usage", id: ligne.id, turn_usage: next }] });
  return true;
}

/** À la reprise : l'option écrite, si elle est dans la liste figée ; sinon `null`. Une lecture. */
export async function lireOptionApres(
  supabase: TypedClient,
  p: { campaignId: string; combatId: string | null; participantId: string | null; windowId: string; index: number; liste: readonly { id: string }[]; callerIsGm: boolean }
): Promise<string | null> {
  if (!p.combatId || !p.participantId) return null;
  const ligne = await ligneDe(supabase, { campaignId: p.campaignId, combatId: p.combatId, participantId: p.participantId, callerIsGm: p.callerIsGm });
  const lu = zTurnUsage.safeParse(ligne?.turn_usage);
  const ecrite = lu.success ? lu.data.once[cleApres(p.windowId, p.index)] : undefined;
  return ecrite && p.liste.some((o) => o.id === ecrite) ? ecrite : null;
}
