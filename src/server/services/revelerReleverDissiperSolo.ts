import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import type { Rng } from "@/src/core/dice/rng";
import type { ResolvedEffect } from "@/src/core/rules/triggers";
import { reveler, revealFact, type ChoseADeceler, type RevealSpec } from "@/src/core/rules/reveler";
import { faitDeRelevee, releverEtat, verdictDeRelevee, delaiEnMinutes, type Defunt } from "@/src/core/rules/relever";
import { choixNommeDansLaPhrase, dissiper, faitsDeDissipation, type EffetEnCours } from "@/src/core/rules/dissiper";
import { effectFromRow } from "@/src/core/rules/durableEffects";
import { nomDEtat } from "@/src/core/rules/etats";
import { creatureTypeOf } from "@/src/core/rules/targetRestriction";
import { presentsIci } from "@/src/core/rules/scenePresence";
import type { SceneState } from "@/src/core/rules/scene";
import { UNCONSCIOUS } from "@/src/core/rules/deathSaves";
import { zStatblockBlockData } from "@/src/core/schemas/blocks/statblock";
import { zInventoryBlockData } from "@/src/core/schemas/blocks/inventory";
import { zSpellCastingBlockData } from "@/src/core/schemas/rule-blocks/blocks";
import { listBlocksByTypeForEntities } from "@/src/server/repos/blocks";
import { listFeatureEffectsForBearers } from "@/src/server/repos/activeEffects";
import { listCombatParticipants, listCombatsForCampaign, updateCombatParticipant, type CombatParticipantRow } from "@/src/server/repos/combats";
import { listEntitiesByIds } from "@/src/server/repos/entities";
import { getSceneState } from "@/src/server/repos/sceneStates";
import { resolveEntryBlocksInRulesetBatch } from "@/src/server/services/rules";
import { loadMonsterBlocks } from "@/src/server/services/participantSave";
import { expireFeatureEffects } from "@/src/server/services/effectExpiry";
import { applyRuntimeStateChange, getEntityRuntimeState } from "@/src/server/services/runtimeState";
import { getOrOpenSessionForCampaign } from "@/src/server/services/sessions";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-112 — les trois briques C16, C17, C20 jouées en solo. Le noyau tranche
 * (`reveler.ts`, `relever.ts`, `dissiper.ts`) ; ici, on lit ce que le moteur
 * sait (présents de la pièce, lignes du combat, sacs, effets en cours), on
 * écrit ce qui change, et on rend les phrases du moteur, que le récit raconte.
 * Rien ne part au navigateur que ces phrases (règle 5).
 */

const etatsDe = (l: Pick<CombatParticipantRow, "conditions">): string[] => (Array.isArray(l.conditions) ? l.conditions.filter((c): c is string => typeof c === "string") : []);

// --- C16, révéler -------------------------------------------------------------

/**
 * Détection du mal et du bien, du poison et des maladies : les présents de la
 * pièce (pas « au loin »), et les créatures du combat en cours sans fiche du
 * monde. Un mur de pièce bloque (V3.2-213) : seuls ceux de la pièce sont lus.
 * Coût : au lancer, et à chaque tour tant que le sort dure — la scène, les
 * lignes du combat, les fiches de stats et les sacs des présents (une requête
 * chacun), une fiche de monstre par créature du combat.
 */
export async function revelationSolo(
  supabase: TypedClient,
  p: { campaignId: string; worldId: string; locale: Locale; casterEntityId: string; casterName: string; spellLabel: string; reveal: RevealSpec; scene?: SceneState | null }
): Promise<string> {
  const scene = p.scene !== undefined ? p.scene : await getSceneState(supabase, p.campaignId);
  const presents = scene ? presentsIci(scene).filter((x) => x.zone !== "far" && x.entityId !== p.casterEntityId).map((x) => x.entityId) : [];
  const running = (await listCombatsForCampaign(supabase, p.campaignId)).find((c) => c.status === "running") ?? null;
  const lignes = running ? await listCombatParticipants(supabase, running.id) : [];
  const moi = lignes.find((l) => l.entity_id === p.casterEntityId);
  const [entites, fiches, sacs] = await Promise.all([
    listEntitiesByIds(supabase, presents),
    listBlocksByTypeForEntities(supabase, presents, "statblock"),
    p.reveal.what === "poison_disease" ? listBlocksByTypeForEntities(supabase, presents, "inventory") : Promise.resolve([]),
  ]);
  const typeDe = new Map(fiches.flatMap((b) => {
    const f = zStatblockBlockData.safeParse(b.data);
    return f.success ? [[b.entity_id, creatureTypeOf(f.data.creature_type)] as const] : [];
  }));
  const poisonsDe = new Map<string, string>();
  for (const b of sacs) {
    const inv = zInventoryBlockData.safeParse(b.data);
    if (!inv.success) continue;
    for (const i of inv.data.items) {
      if (i.qty > 0 && "ref" in i && i.ref.kind === "rule" && /poison/.test(i.ref.key)) {
        poisonsDe.set(b.entity_id, i.ref.key.replace(/-/g, " "));
        break;
      }
    }
  }

  const choses: ChoseADeceler[] = entites.map((e) => ({
    id: e.id,
    label: e.name,
    known: true,
    distance_m: null,
    barrier: null,
    kind: "creature",
    // Une personne sans fiche de stats est un Humanoïde, comme un PJ (targetProfileFor).
    creature_type: typeDe.get(e.id) ?? "humanoid",
    poison: poisonsDe.get(e.id) ?? null,
  }));
  // Les créatures du combat sans fiche du monde (un monstre, une convocation) : leur fiche de règle dit leur type et leur venin.
  for (const l of lignes.filter((x) => x.entity_id === null && x.rule_key && (x.hp_current ?? 1) > 0)) {
    const monstre = await loadMonsterBlocks(supabase, { worldId: p.worldId, ruleKey: l.rule_key!, locale: p.locale });
    const venin = monstre?.actions.find((a) => (a.damage ?? []).some((d) => d.type === "poison"));
    const d = moi && moi.pos_x !== null && moi.pos_y !== null && l.pos_x !== null && l.pos_y !== null ? Math.hypot(Number(moi.pos_x) - Number(l.pos_x), Number(moi.pos_y) - Number(l.pos_y)) : null;
    const etats = etatsDe(l);
    choses.push({
      id: `participant:${l.id}`,
      label: l.label,
      known: !l.hidden_from_players && !etats.includes("hidden") && !etats.includes("invisible"),
      distance_m: d,
      barrier: null,
      kind: "creature",
      creature_type: monstre?.statBlock ? creatureTypeOf(monstre.statBlock.creature_type) : null,
      poison: venin ? `venin (${venin.name})` : null,
    });
  }
  return revealFact(p.casterName, p.spellLabel, p.reveal, reveler(p.reveal, choses));
}

// --- C17, relever un mort -----------------------------------------------------

/**
 * Relever une créature morte pendant le combat en cours. Qui est mort : une
 * créature sans fiche du monde à 0 PV (un monstre meurt à 0 PV) ; une fiche
 * qui tient des jets contre la mort, à trois échecs. Un PNJ à 0 PV est à terre
 * (un soin le relève, `soloDowned.ts`), pas mort. Depuis quand : la mort a eu
 * lieu pendant ce combat, donc au plus `round` rounds plus tôt ; au-delà du
 * délai du sort, le moteur ne le sait pas et ne relève pas au hasard.
 */
export async function releverSolo(
  supabase: TypedClient,
  p: { campaignId: string; spellLabel: string; targetId: string; targetLabel: string; resolu: Extract<ResolvedEffect, { action: "raise_dead" }> }
): Promise<string[]> {
  const running = (await listCombatsForCampaign(supabase, p.campaignId)).find((c) => c.status === "running") ?? null;
  const lignes = running ? await listCombatParticipants(supabase, running.id) : [];
  const ligne = lignes.find((l) => `participant:${l.id}` === p.targetId || (l.entity_id !== null && (p.targetId === `entity:${l.entity_id}` || p.targetId === l.entity_id)));
  const entityId = ligne?.entity_id ?? (p.targetId.startsWith("entity:") ? p.targetId.slice("entity:".length) : null);
  const etat = entityId ? await getEntityRuntimeState(supabase, entityId, p.campaignId) : null;
  // Une fiche qui tient des jets contre la mort (un PJ, un compagnon) est morte à trois échecs ; une créature sans fiche, à 0 PV.
  const mortParLesJets = etat !== null && etat.death_saves.fail >= 3;
  const dead = mortParLesJets || (ligne !== undefined && ligne.entity_id === null && ligne.hp_current === 0);
  const borne = running && ligne ? running.round / 10 : null;
  const defunt: Defunt = {
    dead,
    diedMinutesAgo: borne !== null && borne <= delaiEnMinutes(p.resolu.within) ? borne : null,
    hpMax: ligne?.hp_max ?? 1,
  };
  const verdict = verdictDeRelevee({ ...p.resolu }, defunt);
  if (!verdict.ok) return [faitDeRelevee(p.spellLabel, p.targetLabel, verdict)];

  if (mortParLesJets && entityId) {
    const apres = releverEtat({ hp: { current: etat!.hp.current, max: defunt.hpMax, temp: etat!.hp.temp }, conditions: etat!.conditions, deathSaves: etat!.death_saves }, verdict.hp);
    const sessionId = await getOrOpenSessionForCampaign(supabase, p.campaignId);
    await applyRuntimeStateChange(supabase, {
      entityId,
      campaignId: p.campaignId,
      patch: { hp: { current: apres.hp.current, temp: 0 }, death_saves: apres.deathSaves, conditions: apres.conditions },
      note: `${p.spellLabel} : revient à la vie`,
      sessionId,
      actor: "system",
      actorUserId: null,
    });
  }
  if (ligne) await updateCombatParticipant(supabase, ligne.id, { hpCurrent: verdict.hp, tempHp: 0, conditions: etatsDe(ligne).filter((c) => c !== UNCONSCIOUS && c !== "dead") });
  return [faitDeRelevee(p.spellLabel, p.targetLabel, verdict)];
}

// --- C20, mettre fin à un effet qui dure ---------------------------------------

/**
 * Dissipation de la magie, Délivrance des malédictions, les Restaurations sur
 * une cible : ses effets en cours (`entity_active_effects`), le niveau de
 * chaque sort (posé avec l'effet, sinon celui de sa fiche), ses états. Ce qui
 * prend fin passe par l'expiration commune (`expireFeatureEffects`) : ses
 * états tombent avec lui et tout se journalise. Un état posé sans effet est
 * retiré de la ligne (ou de la fiche).
 */
export async function finDEffetsSolo(
  supabase: TypedClient,
  p: {
    campaignId: string;
    rulesetId: string;
    callerId: string;
    casterEntityId: string;
    spellLabel: string;
    targetId: string | null;
    targetLabel: string;
    text: string;
    resolu: Extract<ResolvedEffect, { action: "end_effect" }>;
    rng: Rng;
  }
): Promise<string[]> {
  const running = (await listCombatsForCampaign(supabase, p.campaignId)).find((c) => c.status === "running") ?? null;
  const lignes = running ? await listCombatParticipants(supabase, running.id) : [];
  const vise = p.targetId ?? p.casterEntityId;
  const ligne = lignes.find((l) => `participant:${l.id}` === vise || (l.entity_id !== null && (vise === `entity:${l.entity_id}` || vise === l.entity_id)));
  const entityId = ligne?.entity_id ?? (vise.startsWith("entity:") ? vise.slice("entity:".length) : vise.startsWith("participant:") ? null : vise);
  const rows = await listFeatureEffectsForBearers(supabase, { campaignId: p.campaignId, entityIds: entityId ? [entityId] : [], participantIds: ligne ? [ligne.id] : [] });
  const actifs = rows.flatMap((r) => {
    const e = effectFromRow(r, r.combat_participant_id ? `participant:${r.combat_participant_id}` : (r.entity_id ?? ""));
    return e ? [e] : [];
  });
  // Une ligne posée avant V4-112 ne porte pas son niveau : celui de la fiche du sort.
  const sansNiveau = [...new Set(actifs.filter((e) => e.spellLevel === undefined && e.ruleKey).map((e) => e.ruleKey!))];
  const fiches = sansNiveau.length > 0 ? await resolveEntryBlocksInRulesetBatch(supabase, p.rulesetId, sansNiveau) : new Map();
  const niveauDeFiche = (cle: string | undefined): number | null => {
    const f = cle ? fiches.get(cle) : undefined;
    if (f?.entryType !== "spell") return null;
    const c = zSpellCastingBlockData.safeParse(f.blocksByType.get("spell_casting"));
    return c.success && typeof c.data.level === "number" ? c.data.level : null;
  };
  const effets: EffetEnCours[] = actifs.map((e) => ({
    instanceId: e.instanceId,
    label: e.label,
    spellLevel: e.spellLevel ?? niveauDeFiche(e.ruleKey),
    tags: e.tags ?? [],
    conditions: e.conditions,
  }));
  const etatHors = !ligne && entityId ? await getEntityRuntimeState(supabase, entityId, p.campaignId) : null;
  const etats = ligne ? etatsDe(ligne) : (etatHors?.conditions ?? []);
  const r = dissiper(p.resolu, effets, etats, p.rng, choixNommeDansLaPhrase(p.text, p.resolu));

  if (r.ended.length > 0) {
    await expireFeatureEffects(supabase, {
      campaignId: p.campaignId,
      events: [{ kind: "ended", effectInstanceIds: r.ended.map((e) => e.instanceId) }],
      callerId: p.callerId,
      combatId: running?.id ?? null,
      ownEntityId: p.casterEntityId,
    });
  }
  // Les états posés seuls (aucun effet ne les tenait) : retirés ici ; les autres sont partis avec leur effet.
  const tenus = new Set(effets.flatMap((e) => e.conditions));
  const seuls = r.conditionsRemoved.filter((k) => !tenus.has(k));
  if (seuls.length > 0) {
    if (ligne) await updateCombatParticipant(supabase, ligne.id, { conditions: etats.filter((c) => !seuls.includes(c)) });
    else if (entityId && etatHors) {
      const sessionId = await getOrOpenSessionForCampaign(supabase, p.campaignId);
      await applyRuntimeStateChange(supabase, { entityId, campaignId: p.campaignId, patch: { conditions: etatHors.conditions.filter((c) => !seuls.includes(c)) }, note: `${p.spellLabel} : états levés`, sessionId, actor: "system", actorUserId: null });
    }
  }
  return faitsDeDissipation(p.spellLabel, p.targetLabel, r, (k) => nomDEtat(k));
}
