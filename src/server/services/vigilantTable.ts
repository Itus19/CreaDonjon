import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { turnUsageOf } from "@/src/core/rules/rollWindow";
import {
  CLE_DEMANDE_VIGILANT,
  CLE_OFFRE_VIGILANT,
  demandeVigilant,
  echangeVigilant,
  fenetreVigilantOuverte,
  offreAMontrer,
  partenairesVigilant,
  phraseVigilant,
  sansVigilant,
  type LigneVigilant,
  type PartenaireVigilant,
} from "@/src/core/rules/vigilant";
import { getClaimedCharacterEntityId, listCampaignCharacters } from "@/src/server/repos/campaigns";
import { getCombatById, listCombatParticipants, updateCombatParticipant, type CombatParticipantRow, type CombatRow } from "@/src/server/repos/combats";
import { checkCombatAccess, journalCombatEvent } from "@/src/server/services/combats";
import { applySignedEngineChange, readCombatParticipantsSigned } from "@/src/server/services/engineSigning";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-191 — l'échange d'Initiative de Vigilant à la table (choix de l'auteur du
 * 17 décembre 2026). Trois chemins :
 * - la joueuse qui a Vigilant choisit un allié dans une fenêtre de son écran ;
 *   la demande se pose sur la ligne de l'allié (`vigilant:demande`), et
 *   l'allié l'accepte ou la refuse depuis son écran ; le MJ répond pour un
 *   PNJ ou une personne sans l'app ;
 * - le MJ échange lui-même (une étiquette sur la ligne, sans demande d'accord).
 * L'offre (`vigilant:offre`) se pose quand le personnage entre au combat ; elle
 * vaut tant que la fenêtre est ouverte (`fenetreVigilantOuverte`).
 *
 * Coût (docs/QUOTAS.md) : le combat, l'accès, les lignes (lecture signée pour
 * une joueuse) ; deux ou trois écritures de ligne ; une ligne de journal.
 */

export type ActionVigilant =
  | { kind: "demander"; ligneId: string; allieId: string }
  | { kind: "garder"; ligneId: string }
  | { kind: "annuler"; ligneId: string }
  | { kind: "repondre"; allieId: string; accepte: boolean };

export type RefusVigilantTable = "not_found" | "forbidden" | "fenetre_fermee" | "plus_en_attente" | "neutralise" | "pas_un_allie" | "sans_initiative";

const etatsDe = (l: CombatParticipantRow): string[] => (Array.isArray(l.conditions) ? l.conditions.filter((c): c is string => typeof c === "string") : []);

export function ligneVigilant(l: CombatParticipantRow): LigneVigilant {
  return { id: l.id, label: l.label, initiative: l.initiative, isAlly: l.is_ally, conditions: etatsDe(l), hidden: l.hidden_from_players };
}

export interface VueVigilant {
  /** La fenêtre de la joueuse qui a Vigilant. `attente` : l'allié à qui la demande est partie. */
  offre?: { ligneId: string; monInitiative: number | null; partenaires: (PartenaireVigilant & { pnj: boolean })[]; attente: { id: string; label: string } | null };
  /** La demande reçue par la joueuse. */
  demande?: { allieId: string; de: { id: string; label: string; initiative: number | null }; monInitiative: number | null };
}

/**
 * Ce que l'écran d'une joueuse montre de Vigilant ; `null` hors de la fenêtre ou sans rien à montrer.
 * Coût : seulement dans la fenêtre (avant le premier tour), le personnage réclamé et une lecture signée des lignes.
 */
export async function vueVigilantDeLaJoueuse(supabase: TypedClient, p: { campaignId: string; combat: CombatRow; userId: string }): Promise<VueVigilant | null> {
  if (!fenetreVigilantOuverte(p.combat)) return null;
  const mien = await getClaimedCharacterEntityId(supabase, { campaignId: p.campaignId, userId: p.userId });
  if (!mien) return null;
  const [lignes, personnages] = await Promise.all([readCombatParticipantsSigned(supabase, { campaignId: p.campaignId, combatId: p.combat.id }), listCampaignCharacters(supabase, p.campaignId)]);
  return vueVigilant(lignes, mien, new Set(personnages.filter((c) => c.is_pc && c.user_id).map((c) => c.entity_id)));
}

/** Pur sur les lignes lues : exporté pour les tests. */
/** `pj` : les entités jouées par une personne ; un allié hors de cette liste est un PNJ (le MJ répond pour lui). */
export function vueVigilant(lignes: readonly CombatParticipantRow[], mien: string, pj: ReadonlySet<string> = new Set()): VueVigilant | null {
  const moi = lignes.find((l) => l.entity_id === mien);
  if (!moi) return null;
  const once = turnUsageOf(moi.turn_usage).once;
  const vue: VueVigilant = {};
  const vues = lignes.map(ligneVigilant);
  if (once[CLE_OFFRE_VIGILANT] && offreAMontrer(vues, moi.id)) {
    const vers = lignes.find((l) => turnUsageOf(l.turn_usage).once[CLE_DEMANDE_VIGILANT] === moi.id);
    vue.offre = { ligneId: moi.id, monInitiative: moi.initiative, partenaires: partenairesVigilant(vues, moi.id).map((x) => {
        const e = lignes.find((l) => l.id === x.id)?.entity_id;
        return { ...x, pnj: !e || !pj.has(e) };
      }), attente: vers ? { id: vers.id, label: vers.label } : null };
  }
  const de = once[CLE_DEMANDE_VIGILANT] ? lignes.find((l) => l.id === once[CLE_DEMANDE_VIGILANT]) : undefined;
  if (de) vue.demande = { allieId: moi.id, de: { id: de.id, label: de.label, initiative: de.initiative }, monInitiative: moi.initiative };
  return vue.offre || vue.demande ? vue : null;
}

export async function vigilantALaTable(
  supabase: TypedClient,
  p: { campaignId: string; combatId: string; userId: string; action: ActionVigilant }
): Promise<{ ok: true; faits: string[] } | { ok: false; reason: RefusVigilantTable }> {
  const combat = await getCombatById(supabase, p.combatId);
  if (!combat || combat.campaign_id !== p.campaignId) return { ok: false, reason: "not_found" };
  if (!fenetreVigilantOuverte(combat)) return { ok: false, reason: "fenetre_fermee" };
  const callerIsGm = (await checkCombatAccess(supabase, { userId: p.userId, campaignId: p.campaignId, combatId: p.combatId })) === "ok";
  const mien = callerIsGm ? null : await getClaimedCharacterEntityId(supabase, { campaignId: p.campaignId, userId: p.userId });
  if (!callerIsGm && !mien) return { ok: false, reason: "forbidden" };
  const lignes = callerIsGm ? await listCombatParticipants(supabase, combat.id) : await readCombatParticipantsSigned(supabase, { campaignId: p.campaignId, combatId: combat.id });
  const ligne = (id: string) => lignes.find((l) => l.id === id);
  const aMoi = (l: CombatParticipantRow) => callerIsGm || (mien !== null && l.entity_id === mien);
  const ecrire = async (changes: { id: string; once?: Record<string, string>; initiative?: number; expect?: string }[]) => {
    if (callerIsGm) {
      for (const c of changes) {
        const avant = ligne(c.id)!;
        await updateCombatParticipant(supabase, c.id, {
          ...(c.once ? { turnUsage: { ...turnUsageOf(avant.turn_usage), once: c.once } as unknown as Json } : {}),
          ...(c.initiative !== undefined ? { initiative: c.initiative } : {}),
        });
      }
      return true;
    }
    try {
      await applySignedEngineChange(supabase, {
        campaignId: p.campaignId,
        changes: changes.flatMap((c) => [
          ...(c.once ? [{ kind: "turn_usage" as const, id: c.id, turn_usage: { ...turnUsageOf(ligne(c.id)!.turn_usage), once: c.once }, ...(c.expect ? { expect_once: c.expect } : {}) }] : []),
          ...(c.initiative !== undefined ? [{ kind: "initiative" as const, id: c.id, initiative: c.initiative }] : []),
        ]),
      });
      return true;
    } catch (e) {
      if (e instanceof Error && e.message.includes("offre déjà prise")) return false;
      throw e;
    }
  };
  const onceDe = (l: CombatParticipantRow) => turnUsageOf(l.turn_usage).once;
  const journal = (l: CombatParticipantRow, note: string) =>
    journalCombatEvent(supabase, combat, { target: "participant", targetId: l.id, before: l, after: l, note, actorUserId: p.userId, actor: callerIsGm ? "gm" : "player" });

  // L'échange lui-même : les deux rangs, l'offre et la demande retirées.
  const echanger = async (moi: CombatParticipantRow, allie: CombatParticipantRow): Promise<{ ok: true; faits: string[] } | { ok: false; reason: RefusVigilantTable }> => {
    const r = echangeVigilant(lignes.map(ligneVigilant), moi.id, allie.id);
    if (!r.ok) return { ok: false, reason: r.reason === "introuvable" ? "not_found" : r.reason };
    const fait = await ecrire([
      { id: moi.id, once: sansVigilant(onceDe(moi)), initiative: r.rangs[moi.id]! },
      { id: allie.id, once: sansVigilant(onceDe(allie)), initiative: r.rangs[allie.id]!, ...(onceDe(allie)[CLE_DEMANDE_VIGILANT] ? { expect: CLE_DEMANDE_VIGILANT } : {}) },
    ]);
    if (!fait) return { ok: false, reason: "plus_en_attente" };
    const phrase = phraseVigilant(moi.label, allie.label, { qui: r.rangs[moi.id]!, allie: r.rangs[allie.id]! });
    await journal(moi, phrase);
    return { ok: true, faits: [phrase] };
  };

  const a = p.action;
  if (a.kind === "repondre") {
    const allie = ligne(a.allieId);
    if (!allie) return { ok: false, reason: "not_found" };
    if (!aMoi(allie)) return { ok: false, reason: "forbidden" };
    const moi = ligne(onceDe(allie)[CLE_DEMANDE_VIGILANT] ?? "");
    if (!moi || !onceDe(moi)[CLE_OFFRE_VIGILANT]) return { ok: false, reason: "plus_en_attente" };
    if (a.accepte) return echanger(moi, allie);
    if (!(await ecrire([{ id: allie.id, once: sansVigilant(onceDe(allie), [CLE_DEMANDE_VIGILANT]), expect: CLE_DEMANDE_VIGILANT }]))) return { ok: false, reason: "plus_en_attente" };
    const phrase = `Vigilant : ${allie.label} garde son rang ; ${moi.label} peut demander à quelqu'un d'autre.`;
    await journal(allie, phrase);
    return { ok: true, faits: [phrase] };
  }

  const moi = ligne(a.ligneId);
  if (!moi) return { ok: false, reason: "not_found" };
  if (!aMoi(moi)) return { ok: false, reason: "forbidden" };
  if (!onceDe(moi)[CLE_OFFRE_VIGILANT]) return { ok: false, reason: "plus_en_attente" };
  // Les demandes déjà parties de cette ligne.
  const parties = lignes.filter((l) => onceDe(l)[CLE_DEMANDE_VIGILANT] === moi.id);
  const retirerParties = parties.map((l) => ({ id: l.id, once: sansVigilant(onceDe(l), [CLE_DEMANDE_VIGILANT]) }));

  if (a.kind === "garder") {
    await ecrire([{ id: moi.id, once: sansVigilant(onceDe(moi), [CLE_OFFRE_VIGILANT]) }, ...retirerParties]);
    const phrase = `Vigilant : ${moi.label} garde son rang d'Initiative.`;
    await journal(moi, phrase);
    return { ok: true, faits: [phrase] };
  }
  if (a.kind === "annuler") {
    if (retirerParties.length > 0) await ecrire(retirerParties);
    return { ok: true, faits: [] };
  }
  const allie = ligne(a.allieId);
  if (!allie) return { ok: false, reason: "not_found" };
  const verdict = echangeVigilant(lignes.map(ligneVigilant), moi.id, allie.id);
  if (!verdict.ok) return { ok: false, reason: verdict.reason === "introuvable" ? "not_found" : verdict.reason };
  // Le MJ échange lui-même (l'accord s'est donné à voix haute) ; une joueuse demande l'accord de l'allié.
  if (callerIsGm) return echanger(moi, allie);
  await ecrire([...retirerParties.filter((r) => r.id !== allie.id), { id: allie.id, once: demandeVigilant(onceDe(allie), moi.id) }]);
  const phrase = `Vigilant : ${moi.label} demande à ${allie.label} d'échanger leur Initiative.`;
  await journal(moi, phrase);
  return { ok: true, faits: [phrase] };
}
