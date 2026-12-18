import "server-only";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import { EMPTY_TURN_USAGE, zTurnUsage } from "@/src/core/rules/rollWindow";
import { FICHES_DE_FRAPPE, frappesValides, secondeCibleValide, type FrappeMalicieuse, type VueDeFrappe } from "@/src/core/rules/roublard";
import { CUNNING_STRIKES } from "@/src/core/schemas/cunningStrikes";
import { getCombatParticipantById, updateCombatParticipant, type CombatParticipantRow } from "@/src/server/repos/combats";
import type { RollWindowRow } from "@/src/server/repos/rollWindows";
import { applySignedEngineChange, readCombatParticipantsSigned } from "@/src/server/services/engineSigning";
import { activateFeature } from "@/src/server/services/featureActivation";
import { poserRepli } from "@/src/server/services/turnBudgetWrite";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-125 — la Frappe malicieuse à la table (esquisse A, choix de l'auteur du
 * 10 décembre) : les effets se cochent dans la fenêtre de l'Attaque
 * sournoise. Le choix s'écrit sur le compte de tour de la ligne du roublard
 * (`turn_usage.once`, clé `frappes:<fenêtre>`), parce qu'une fenêtre peut se
 * reprendre plus tard que la réponse ; à la reprise il est relu, revérifié,
 * ses dés sortent de l'Attaque sournoise, et ses effets se jouent APRÈS les
 * dégâts (Assommer prend fin aux dégâts). Aucune migration : `once` accepte
 * toute clé texte.
 */

const zVue = z.object({
  max: z.number().int(),
  des: z.number().int(),
  options: z.array(z.object({ id: z.enum(CUNNING_STRIKES), nom: z.string(), cout: z.number().int(), refus: z.string().nullable() })),
  secondeCible: z.array(z.object({ id: z.string(), nom: z.string() })).optional(),
});
const zChoixLu = z.object({ user_id: z.string().nullable(), cunning: zVue, participant_id: z.string().uuid().nullable() });

const cleDe = (windowId: string) => `frappes:${windowId}`;

/** Le compte de tour d'une ligne, lu par le MJ directement, par une joueuse en demande signée (ADR 0069). */
async function ligneDe(supabase: TypedClient, p: { campaignId: string; combatId: string; participantId: string; callerIsGm: boolean }): Promise<CombatParticipantRow | null> {
  if (p.callerIsGm) return getCombatParticipantById(supabase, p.participantId);
  const lignes = await readCombatParticipantsSigned(supabase, { campaignId: p.campaignId, combatId: p.combatId });
  return lignes.find((l) => l.id === p.participantId) ?? null;
}

/**
 * À la réponse « Utiliser » : le choix revérifié contre les options de la
 * fenêtre, puis écrit sur la ligne du roublard. Rend `false` si le choix ne
 * tient pas (la réponse est alors refusée avant d'être écrite). Coût : la
 * ligne (une lecture), une écriture.
 */
export async function poserFrappesChoisies(
  supabase: TypedClient,
  p: { row: RollWindowRow; index: number; frappes: readonly string[]; campaignId: string; /** V4-197 (Omniprésence) : la seconde cible du Croc-en-jambe. */ secondeCible?: string }
): Promise<boolean> {
  const brut = Array.isArray(p.row.choices) ? p.row.choices[p.index] : undefined;
  const choix = zChoixLu.safeParse(brut);
  if (!choix.success || !choix.data.participant_id || !p.row.combat_id) return false;
  const gardees = frappesValides(p.frappes, choix.data.cunning);
  if (gardees === null) return false;
  if (p.secondeCible !== undefined && !secondeCibleValide(choix.data.cunning, gardees, p.secondeCible)) return false;
  if (gardees.length === 0) return true;
  const callerIsGm = choix.data.user_id === null;
  const ligne = await ligneDe(supabase, { campaignId: p.campaignId, combatId: p.row.combat_id, participantId: choix.data.participant_id, callerIsGm });
  if (!ligne) return false;
  const lu = zTurnUsage.safeParse(ligne.turn_usage);
  const usage = lu.success ? lu.data : EMPTY_TURN_USAGE;
  // V4-197 : la seconde cible du Croc-en-jambe, après « @ » (`trip,withdraw@<ligne>`).
  const next = { ...usage, once: { ...usage.once, [cleDe(p.row.id)]: `${gardees.join(",")}${p.secondeCible ? `@${p.secondeCible}` : ""}` } };
  if (callerIsGm) await updateCombatParticipant(supabase, ligne.id, { turnUsage: next as unknown as Json });
  else await applySignedEngineChange(supabase, { campaignId: p.campaignId, changes: [{ kind: "turn_usage", id: ligne.id, turn_usage: next }] });
  return true;
}

/** À la reprise : le choix écrit sur la ligne du roublard, revérifié contre les options figées de la fenêtre. */
export async function lireFrappesChoisies(
  supabase: TypedClient,
  p: { campaignId: string; combatId: string | null; participantId: string | null; windowId: string; vue: VueDeFrappe; callerIsGm: boolean }
): Promise<{ frappes: FrappeMalicieuse[]; secondeCible?: string }> {
  if (!p.combatId || !p.participantId) return { frappes: [] };
  const ligne = await ligneDe(supabase, { campaignId: p.campaignId, combatId: p.combatId, participantId: p.participantId, callerIsGm: p.callerIsGm });
  const lu = zTurnUsage.safeParse(ligne?.turn_usage);
  const texte = lu.success ? lu.data.once[cleDe(p.windowId)] : undefined;
  if (!texte) return { frappes: [] };
  const [liste = "", seconde] = texte.split("@");
  const frappes = frappesValides(liste.split(","), p.vue) ?? [];
  return { frappes, ...(seconde && secondeCibleValide(p.vue, frappes, seconde) ? { secondeCible: seconde } : {}) };
}

/**
 * Après les dégâts : chaque effet joué comme la variante de l'activation
 * Frappe malicieuse sur la cible (sa sauvegarde lancée par le serveur), sans
 * coût d'action ; le Repli pose en plus « pas d'attaque d'opportunité ».
 */
export async function jouerFrappesTable(
  supabase: TypedClient,
  p: { actorEntityId: string; targetKey: string | null; frappes: readonly FrappeMalicieuse[]; /** V4-197 (Omniprésence) : la seconde ligne visée par le Croc-en-jambe. */ secondeCible?: string; campaignId: string; callerId: string; callerIsGm: boolean; locale: Locale }
): Promise<string[]> {
  const cible = p.targetKey?.startsWith("participant:") ? p.targetKey.slice("participant:".length) : null;
  // Une joueuse ne lit pas la ligne d'un monstre (RLS) : `null`, l'activation tranche.
  const ligneCible = cible ? await getCombatParticipantById(supabase, cible) : null;
  if (ligneCible && (ligneCible.hp_current ?? 1) <= 0) return [];
  const faits: string[] = [];
  for (const f of p.frappes) {
    const fiche = FICHES_DE_FRAPPE[f];
    const surCible = fiche.sauvegarde !== null;
    if (surCible && !cible) {
      faits.push(`${fiche.nom} : la cible n'est pas une ligne du combat, le MJ tranche.`);
      continue;
    }
    const r = await activateFeature(supabase, {
      entityId: p.actorEntityId,
      campaignId: p.campaignId,
      ruleKey: "rogue-cunning-strike",
      activationId: "cunning-strike",
      variantId: f,
      targetParticipantIds: surCible && cible ? [cible] : [],
      callerId: p.callerId,
      callerIsGm: p.callerIsGm,
      locale: p.locale,
      skipBudget: true,
    });
    if (!r.ok) {
      faits.push(`${fiche.nom} non jouée (${r.reason}).`);
      continue;
    }
    faits.push(`Frappe malicieuse, ${fiche.nom} : ${r.changes.length > 0 ? r.changes.join(" ") : "jouée"}`);
    // V4-197 (Omniprésence, esquisse A) : le Croc-en-jambe vise aussi la seconde créature choisie (sa sauvegarde à elle).
    if (f === "trip" && p.secondeCible) {
      const seconde = await activateFeature(supabase, {
        entityId: p.actorEntityId,
        campaignId: p.campaignId,
        ruleKey: "rogue-cunning-strike",
        activationId: "cunning-strike",
        variantId: "trip",
        targetParticipantIds: [p.secondeCible],
        callerId: p.callerId,
        callerIsGm: p.callerIsGm,
        locale: p.locale,
        skipBudget: true,
      });
      faits.push(seconde.ok ? `Omniprésence, ${fiche.nom} : ${seconde.changes.length > 0 ? seconde.changes.join(" ") : "jouée"}` : `Omniprésence non jouée (${seconde.reason}).`);
    }
    if (f === "withdraw") await poserRepli(supabase, { campaignId: p.campaignId, actor: { entityId: p.actorEntityId }, callerIsGm: p.callerIsGm });
  }
  return faits;
}
