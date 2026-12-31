import "server-only";
import type { FaitNarrable } from "@/src/core/plume/fait";
import { recevoir } from "@/src/server/services/recueilDesFaits";
import { emplacementRendu } from "@/src/core/rules/briseurDeSorts";
import { liensRompus } from "@/src/server/services/maledictionsEtIdentification";
import { modifierLeSac } from "@/src/server/services/sacEcriture";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import type { Rng } from "@/src/core/dice/rng";
import type { ResolvedEffect } from "@/src/core/rules/triggers";
import { reveler, revealFact, type ChoseADeceler, type RevealSpec } from "@/src/core/rules/reveler";
import { faitDeRelevee, releverEtat, verdictDeRelevee, delaiEnMinutes, minutesDepuisLaMort, zDateDeMort, type DateDeMort, type Defunt, type Maintenant } from "@/src/core/rules/relever";
import { choixNommeDansLaPhrase, dissiper, faitsDeDissipation, type EffetEnCours } from "@/src/core/rules/dissiper";
import { effectFromRow, effectToRow, effetDuRetour } from "@/src/core/rules/durableEffects";
import { nomDEtat } from "@/src/core/rules/etats";
import { creatureTypeOf } from "@/src/core/rules/targetRestriction";
import { presentsIci } from "@/src/core/rules/scenePresence";
import type { SceneState } from "@/src/core/rules/scene";
import { UNCONSCIOUS } from "@/src/core/rules/deathSaves";
import { zStatblockBlockData } from "@/src/core/schemas/blocks/statblock";
import { zInventoryBlockData } from "@/src/core/schemas/blocks/inventory";
import { zSpellCastingBlockData } from "@/src/core/schemas/rule-blocks/blocks";
import { listBlocksByTypeForEntities } from "@/src/server/repos/blocks";
import { insertFeatureEffect, listFeatureEffectsForBearers } from "@/src/server/repos/activeEffects";
import { listCombatParticipants, listCombatsForCampaign, updateCombatParticipant, type CombatParticipantRow, type CombatRow } from "@/src/server/repos/combats";
import { listEntitiesByIds } from "@/src/server/repos/entities";
import { getSceneState } from "@/src/server/repos/sceneStates";
import { resolveEntryBlocksInRulesetBatch } from "@/src/server/services/rules";
import { loadMonsterBlocks } from "@/src/server/services/participantSave";
import { expireFeatureEffects } from "@/src/server/services/effectExpiry";
import { applyRuntimeStateChange, getEntityRuntimeState } from "@/src/server/services/runtimeState";
import { getOrOpenSessionForCampaign } from "@/src/server/services/sessions";
import { applySignedEngineChange, raiseDeadForEngine, readCombatEffectsForEngine, readCombatParticipantsSigned, readCombatStatblocksForEngine } from "@/src/server/services/engineSigning";
import { resolveCharacterActionContext } from "@/src/server/services/characterActions";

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
  p: {
    campaignId: string;
    worldId: string;
    locale: Locale;
    casterEntityId: string;
    casterName: string;
    spellLabel: string;
    reveal: RevealSpec;
    scene?: SceneState | null;
    /** V4-175 (la table) : l'appelant est une joueuse ; les lignes du combat se lisent par une demande signée. */
    joueuse?: boolean;
    /** V4-175 (la table) : les fiches du combat comptent comme présentes (la table n'a pas de pièces). */
    table?: boolean;
  }
): Promise<string> {
  const scene = p.scene !== undefined ? p.scene : await getSceneState(supabase, p.campaignId);
  const running = (await listCombatsForCampaign(supabase, p.campaignId)).find((c) => c.status === "running") ?? null;
  const lignes = running ? (p.joueuse ? await readCombatParticipantsSigned(supabase, { campaignId: p.campaignId, combatId: running.id }) : await listCombatParticipants(supabase, running.id)) : [];
  // V4-175 : à la table, les fiches du combat (PJ, PNJ) sont aussi les présents.
  const presents = [
    ...new Set([
      ...(scene ? presentsIci(scene).filter((x) => x.zone !== "far").map((x) => x.entityId) : []),
      ...(p.table ? lignes.filter((l) => l.entity_id !== null && (l.hp_current ?? 1) > 0).map((l) => l.entity_id!) : []),
    ]),
  ].filter((id) => id !== p.casterEntityId);
  const moi = lignes.find((l) => l.entity_id === p.casterEntityId);
  const [entites, fiches, sacs] = await Promise.all([
    listEntitiesByIds(supabase, presents),
    // V4-175 : une joueuse ne lit pas la fiche d'un PNJ réservée au MJ ; le moteur la lit par une demande signée.
    p.joueuse && running
      ? readCombatStatblocksForEngine(supabase, { campaignId: p.campaignId, combatId: running.id }).then((r) => r.filter((b) => presents.includes(b.entity_id)))
      : listBlocksByTypeForEntities(supabase, presents, "statblock"),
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

/** V4-175 : le repère du moment (combat en cours et son round, heure de la scène), pour lire une date de mort. */
export async function maintenantDeLaPartie(supabase: TypedClient, campaignId: string, running?: CombatRow | null): Promise<Maintenant> {
  const combat = running !== undefined ? running : ((await listCombatsForCampaign(supabase, campaignId)).find((c) => c.status === "running") ?? null);
  const scene = await getSceneState(supabase, campaignId);
  return { combat: combat ? { id: combat.id, round: combat.round } : null, time: scene?.time ?? null };
}

const dateLue = (v: unknown): DateDeMort | null => {
  const d = zDateDeMort.safeParse(v);
  return d.success ? d.data : null;
};

/**
 * Relever un mort (V4-112, daté par V4-175). Qui est mort : une fiche qui
 * tient des jets contre la mort, à trois échecs ; une créature sans fiche du
 * monde à 0 PV (un monstre meurt à 0 PV). Un PNJ à 0 PV est à terre (un soin
 * le relève, `soloDowned.ts`), pas mort. Depuis quand : la date que la base a
 * posée à la mort (`died_at` de la fiche, `zero_hp_at` de la ligne) ; une
 * ligne tombée avant la migration du 16 décembre 2026 garde l'ancienne borne
 * (morte pendant ce combat, donc au plus `round` rounds plus tôt). Hors
 * combat aussi : le corps d'un compagnon, un PNJ tué la veille.
 *
 * Au retour, le malus (Rappel à la vie, Résurrection) se pose en effet qui
 * dure sur la fiche (ou la ligne d'une créature sans fiche), et baisse à
 * chaque repos long. Écritures directes : l'appelant mène la partie (le solo,
 * le MJ d'une table).
 */
export async function releverUnMort(
  supabase: TypedClient,
  p: {
    campaignId: string;
    spellKey: string;
    spellLabel: string;
    casterId: string;
    targetId: string;
    targetLabel: string;
    resolu: Extract<ResolvedEffect, { action: "raise_dead" }>;
    actor?: "system" | "gm" | "player";
    actorUserId?: string | null;
    /**
     * V4-175 (la table) : l'appelant est une joueuse. Elle ne lit pas les lignes du combat ni n'écrit la fiche d'une
     * autre : lecture signée, retour à la vie par `engine_raise_dead`, malus par `effect_add` (ADR 0041).
     */
    joueuse?: boolean;
  }
): Promise<{ facts: string[]; ok: true; hp: number } | { facts: string[]; ok: false }> {
  const running = (await listCombatsForCampaign(supabase, p.campaignId)).find((c) => c.status === "running") ?? null;
  const lignes = running ? (p.joueuse ? await readCombatParticipantsSigned(supabase, { campaignId: p.campaignId, combatId: running.id }) : await listCombatParticipants(supabase, running.id)) : [];
  const ligne = lignes.find((l) => `participant:${l.id}` === p.targetId || (l.entity_id !== null && (p.targetId === `entity:${l.entity_id}` || p.targetId === l.entity_id)));
  const entityId = ligne?.entity_id ?? (p.targetId.startsWith("entity:") ? p.targetId.slice("entity:".length) : p.targetId.startsWith("participant:") ? null : p.targetId);
  const etat = entityId ? await getEntityRuntimeState(supabase, entityId, p.campaignId) : null;
  // Une fiche qui tient des jets contre la mort (un PJ, un compagnon) est morte à trois échecs ; une créature sans fiche, à 0 PV.
  const mortParLesJets = etat !== null && etat.death_saves.fail >= 3;
  const mortALaLigne = ligne !== undefined && ligne.entity_id === null && ligne.hp_current === 0;
  const maintenant = await maintenantDeLaPartie(supabase, p.campaignId, running);
  const date = mortParLesJets ? dateLue(etat!.died_at) : mortALaLigne ? dateLue(ligne!.zero_hp_at) : null;
  let diedMinutesAgo = minutesDepuisLaMort(date, maintenant);
  if (diedMinutesAgo === null && mortALaLigne && running && !date) {
    // Une ligne tombée avant la date posée par la base : morte pendant ce combat, au plus `round` rounds plus tôt.
    const borne = running.round / 10;
    if (borne <= delaiEnMinutes(p.resolu.within)) diedMinutesAgo = borne;
  }
  const hpMax = ligne?.hp_max ?? (entityId ? await hpMaxDeLaFiche(supabase, entityId, p.campaignId) : null) ?? 1;
  const defunt: Defunt = { dead: mortParLesJets || mortALaLigne, diedMinutesAgo, hpMax };
  const verdict = verdictDeRelevee({ ...p.resolu }, defunt);
  if (!verdict.ok) return { facts: [faitDeRelevee(p.spellLabel, p.targetLabel, verdict)], ok: false };

  const effetDuMalus =
    verdict.penalty > 0
      ? effectToRow(effetDuRetour({ bearer: entityId ?? `participant:${ligne!.id}`, source: p.casterId, ruleKey: p.spellKey, malus: verdict.penalty, round: running?.round ?? null, revenuA: maintenant.time }), p.spellKey)
      : null;
  if (p.joueuse) {
    await raiseDeadForEngine(supabase, { campaignId: p.campaignId, target: mortParLesJets && entityId ? { entityId } : { participantId: ligne!.id }, hp: verdict.hp });
    if (effetDuMalus) {
      await applySignedEngineChange(supabase, {
        campaignId: p.campaignId,
        changes: [
          {
            kind: "effect_add",
            id: entityId ?? ligne!.id,
            bearer: entityId ? "entity" : "participant",
            effect: { label: effetDuMalus.label, source_key: effetDuMalus.source_key, modifiers: effetDuMalus.modifiers, duration: effetDuMalus.duration, payload: effetDuMalus.payload },
          },
        ],
      });
    }
    return { facts: [faitDeRelevee(p.spellLabel, p.targetLabel, verdict)], ok: true, hp: verdict.hp };
  }

  if (mortParLesJets && entityId) {
    const apres = releverEtat({ hp: { current: etat!.hp.current, max: defunt.hpMax, temp: etat!.hp.temp }, conditions: etat!.conditions, deathSaves: etat!.death_saves }, verdict.hp);
    const sessionId = await getOrOpenSessionForCampaign(supabase, p.campaignId);
    await applyRuntimeStateChange(supabase, {
      entityId,
      campaignId: p.campaignId,
      patch: { hp: { current: apres.hp.current, temp: 0 }, death_saves: apres.deathSaves, conditions: apres.conditions },
      note: `${p.spellLabel} : revient à la vie`,
      sessionId,
      actor: p.actor ?? "system",
      actorUserId: p.actorUserId ?? null,
    });
  }
  if (ligne) await updateCombatParticipant(supabase, ligne.id, { hpCurrent: verdict.hp, tempHp: 0, conditions: etatsDe(ligne).filter((c) => c !== UNCONSCIOUS && c !== "dead") });
  if (effetDuMalus) {
    await insertFeatureEffect(supabase, {
      campaignId: p.campaignId,
      bearer: entityId ? { entityId } : { participantId: ligne!.id },
      label: effetDuMalus.label,
      sourceKey: effetDuMalus.source_key,
      modifiers: effetDuMalus.modifiers as unknown as Json,
      duration: effetDuMalus.duration as unknown as Json,
      payload: effetDuMalus.payload as unknown as Json,
    });
  }
  return { facts: [faitDeRelevee(p.spellLabel, p.targetLabel, verdict)], ok: true, hp: verdict.hp };
}

/** Les PV max d'une fiche hors combat : la fiche calculée d'un personnage, ou la fiche de stats d'un PNJ. `null` : inconnus. */
async function hpMaxDeLaFiche(supabase: TypedClient, entityId: string, campaignId: string): Promise<number | null> {
  try {
    const ctx = await resolveCharacterActionContext(supabase, entityId, campaignId, "fr");
    if (ctx) return ctx.sheet.hitPoints.max;
  } catch (err) {
    console.error("Fiche du défunt non lue", entityId, err);
  }
  const [bloc] = await listBlocksByTypeForEntities(supabase, [entityId], "statblock");
  const f = bloc ? zStatblockBlockData.safeParse(bloc.data) : null;
  return f?.success ? f.data.hp.value : null;
}

/** Le solo (V4-112) : les phrases, et si la personne revit. */
export async function releverSolo(
  supabase: TypedClient,
  p: { campaignId: string; spellKey: string; spellLabel: string; casterId: string; targetId: string; targetLabel: string; resolu: Extract<ResolvedEffect, { action: "raise_dead" }> }
): Promise<{ facts: string[]; ok: boolean }> {
  return releverUnMort(supabase, p);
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
    /** V4-175 (la table) : l'appelant est une joueuse ; lectures et écritures signées (ADR 0041). */
    joueuse?: boolean;
    /**
     * V4-197 (Briseur de sorts) : le sort dépensait un emplacement de ce niveau que le lanceur garde si rien ne prend
     * fin (`spell_slot_kept_on_fail.<sort>`) ; l'appelant l'a déjà vérifié.
     */
    emplacementGarde?: { niveau: number; pacte: { slotLevel: number } | null };
  }
): Promise<string[]> {
  const running = (await listCombatsForCampaign(supabase, p.campaignId)).find((c) => c.status === "running") ?? null;
  const lignes = running ? (p.joueuse ? await readCombatParticipantsSigned(supabase, { campaignId: p.campaignId, combatId: running.id }) : await listCombatParticipants(supabase, running.id)) : [];
  const vise = p.targetId ?? p.casterEntityId;
  const ligne = lignes.find((l) => `participant:${l.id}` === vise || (l.entity_id !== null && (vise === `entity:${l.entity_id}` || vise === l.entity_id)));
  const entityId = ligne?.entity_id ?? (vise.startsWith("entity:") ? vise.slice("entity:".length) : vise.startsWith("participant:") ? null : vise);
  const rows = (
    p.joueuse && running
      ? await readCombatEffectsForEngine(supabase, { campaignId: p.campaignId, combatId: running.id })
      : await listFeatureEffectsForBearers(supabase, { campaignId: p.campaignId, entityIds: entityId ? [entityId] : [], participantIds: ligne ? [ligne.id] : [] })
  ).filter((r) => (ligne && r.combat_participant_id === ligne.id) || (entityId !== null && r.entity_id === entityId));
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
    // V4-95 (après la fin de l'effet, que la garde du sac ne le retienne plus) : Délivrance des malédictions rompt le lien aux objets maudits dont la malédiction tombe (l'objet garde la sienne).
    const liens = entityId ? liensRompus(actifs, r.ended.map((e) => e.instanceId)) : [];
    if (entityId && liens.length > 0) {
      try {
        await modifierLeSac(supabase, { entityId, actorUserId: p.callerId, changer: (sac) => ({ ...sac, items: sac.items.map((i) => (liens.includes(i.id) ? { ...i, attuned: false } : i)) }) });
      } catch (e) {
        console.error("[V4-95] Lien à l'objet maudit non rompu", liens, e);
      }
    }
  }
  // Les états posés seuls (aucun effet ne les tenait) : retirés ici ; les autres sont partis avec leur effet.
  const tenus = new Set(effets.flatMap((e) => e.conditions));
  const seuls = r.conditionsRemoved.filter((k) => !tenus.has(k));
  if (seuls.length > 0 && p.joueuse && ligne) {
    // Une joueuse : la ligne par un changement signé ; le déclencheur de la base recopie la fiche d'un PJ.
    const fiche = ligne.entity_id ? await getEntityRuntimeState(supabase, ligne.entity_id, p.campaignId) : null;
    await applySignedEngineChange(supabase, {
      campaignId: p.campaignId,
      changes: [
        { kind: "participant", id: ligne.id, conditions: etats.filter((c) => !seuls.includes(c)) },
        ...(fiche && ligne.entity_id ? [{ kind: "runtime" as const, id: ligne.entity_id, conditions: fiche.conditions.filter((c) => !seuls.includes(c)) }] : []),
      ],
    });
  } else if (seuls.length > 0) {
    if (ligne) await updateCombatParticipant(supabase, ligne.id, { conditions: etats.filter((c) => !seuls.includes(c)) });
    else if (entityId && etatHors) {
      const sessionId = await getOrOpenSessionForCampaign(supabase, p.campaignId);
      await applyRuntimeStateChange(supabase, { entityId, campaignId: p.campaignId, patch: { conditions: etatHors.conditions.filter((c) => !seuls.includes(c)) }, note: `${p.spellLabel} : états levés`, sessionId, actor: "system", actorUserId: null });
    }
  }
  const types: FaitNarrable[] = [];
  const faits = faitsDeDissipation(p.spellLabel, p.targetLabel, r, (k) => nomDEtat(k), types);
  recevoir(types);
  if (p.emplacementGarde && r.ended.length === 0 && r.conditionsRemoved.length === 0) {
    const etat = await getEntityRuntimeState(supabase, p.casterEntityId, p.campaignId);
    const rendu = emplacementRendu(etat, p.emplacementGarde.niveau, p.emplacementGarde.pacte);
    if (rendu) {
      await applyRuntimeStateChange(supabase, {
        entityId: p.casterEntityId,
        campaignId: p.campaignId,
        patch: rendu,
        note: `${p.spellLabel} : rien ne prend fin, l'emplacement de niveau ${p.emplacementGarde.niveau} est gardé`,
        sessionId: await getOrOpenSessionForCampaign(supabase, p.campaignId),
        actor: p.joueuse ? "player" : "system",
        actorUserId: p.joueuse ? p.callerId : null,
      });
      faits.push(`Rien ne prend fin : l'emplacement de niveau ${p.emplacementGarde.niveau} n'est pas dépensé.`);
    }
  }
  return faits;
}
