import "server-only";
import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import type { ResolvedEffect } from "@/src/core/rules/triggers";
import { zStatBlockBlockData } from "@/src/core/schemas/rule-blocks";
import { creatureProfile, varianteDuProfil, moitieDesPv } from "@/src/core/rules/convocation";
import { deleteCombatParticipant, insertSummonedParticipant, listCombatParticipants, updateCombatParticipant, type CombatParticipantRow, type CombatRow } from "@/src/server/repos/combats";
import { listCampaignCharacters } from "@/src/server/repos/campaigns";
import { pvGardesDuCompagnon } from "@/src/core/rules/compagnonPrimitif";
import { applySignedEngineChange, readCombatParticipantsSigned, type EngineChangeLine } from "@/src/server/services/engineSigning";
import { getRuleEntryForWorld } from "@/src/server/services/rules";
import { sortByInitiative } from "@/src/core/rules/combat";
import { CLE_PAS_OBJET, CLE_PLACEMENT_OBJET, estObjetDeSort, pasDeLObjet } from "@/src/core/rules/targeting";
import { ownTurnStamp } from "@/src/core/rules/turnBudget";
import type { TurnUsage } from "@/src/core/rules/rollWindow";
import { jouerLesEclats } from "@/src/server/services/eclatsDesConvoques";
import { changementsDesPassifs, lignesDesPassifs, poserLesPassifs } from "@/src/server/services/passifsDuConvoque";
import type { Locale } from "@/src/i18n/request";

type TypedClient = SupabaseClient<Database>;

/**
 * V3.1-183 (ADR 0078) — jouer les formes et les invocations qu'une activation
 * a résolues (le noyau les rend telles quelles, `transform` et `summon`).
 *
 * - Une forme se pose sur la ligne de combat (`form`), avec la règle qui la
 *   donne ; ses PV passent par l'effet `temp_hp` de la même activation.
 * - Une invocation ajoute des participants alliés, à côté de celle qui
 *   invoque, pilotés par la joueuse de son PJ. V4-122 : `replaces` renvoie
 *   d'abord celles que la même règle avait convoquées (un familier à la fois).
 * Le MJ écrit directement ; une joueuse, par changement signé (la base revérifie
 * que celle qui invoque est son PJ). Hors combat, rien n'est posé : on le dit.
 *
 * Coût (QUOTAS) : la fiche de règle de la forme ou de la créature, une
 * écriture par ligne touchée.
 */
export async function playFormsAndSummons(
  supabase: TypedClient,
  params: {
    campaignId: string;
    combat: CombatRow | null;
    participants: readonly CombatParticipantRow[];
    effects: readonly ResolvedEffect[];
    casterEntityId: string;
    ruleKey: string;
    callerIsGm: boolean;
    worldId: string;
    locale: Locale;
    /** V4-197 (Belluaire) : les bêtes du compagnon primitif du lanceur, et les PV qu'il leur a gardés du combat d'avant. */
    compagnon?: { creatures: readonly string[]; pvGardes: number | null };
    /** V4-197 (Créatures fantasmagoriques) : lancé sans emplacement, la créature n'a que la moitié de ses points de vie. */
    moitieDesPv?: boolean;
  },
): Promise<string[]> {
  const jouees = params.effects.filter((e): e is Extract<ResolvedEffect, { action: "transform" | "summon" }> => e.action === "transform" || e.action === "summon");
  if (jouees.length === 0) return [];
  if (!params.combat) return ["Forme ou invocation : hors combat, rien n'est posé (le MJ la gère à la main)."];

  const ligneDe = (who: string) =>
    who.startsWith("participant:") ? params.participants.find((p) => p.id === who.slice("participant:".length)) : params.participants.find((p) => p.entity_id === who);
  const pjs = await listCampaignCharacters(supabase, params.campaignId);
  const phrases: string[] = [];
  const signes: EngineChangeLine[] = [];

  for (const e of jouees) {
    const ligne = ligneDe(e.who);
    if (!ligne) {
      phrases.push(`${e.action === "transform" ? "Forme" : "Invocation"} : ${e.who} n'est pas dans le combat.`);
      continue;
    }
    const cle = e.action === "transform" ? e.form : e.creature;
    const fiche = await getRuleEntryForWorld(supabase, params.worldId, cle, params.locale);
    if (!fiche) {
      phrases.push(`« ${cle} » est introuvable dans les règles du monde : rien n'est posé.`);
      continue;
    }
    if (e.action === "transform") {
      const forme = { rule_key: cle, mode: e.mode, label: fiche.name, source_rule_key: params.ruleKey };
      if (params.callerIsGm) await updateCombatParticipant(supabase, ligne.id, { form: forme as unknown as Json });
      else signes.push({ kind: "form", id: ligne.id, form: forme });
      phrases.push(`${ligne.label} prend la forme : ${fiche.name}.`);
      continue;
    }
    const stat = zStatBlockBlockData.safeParse(fiche.blocks.find((b) => b.blockType === "stat_block")?.data);
    // V4-117 : une convocation au profil en formules (« CA 14 + niveau du sort ») se calcule ici, une fois,
    // avec les nombres du lanceur ; le résultat ne vit que sur la ligne de combat (règle 16).
    const profil = stat.success ? creatureProfile(stat.data, e.caster_numbers, e.variant) : null;
    // V4-121 : la variante choisie se lit dans le nom de la créature (« Esprit élémentaire (terre) »).
    const variante = stat.success ? varianteDuProfil(stat.data, e.variant) : null;
    const nomDeBase = variante ? `${fiche.name} (${variante.label.toLowerCase()})` : fiche.name;
    const ca = profil ? profil.armor_class : null;
    const pv = profil ? (params.moitieDesPv ? moitieDesPv(profil.hit_points) : profil.hit_points) : null;
    // V4-197 : la bête du Belluaire revient avec les blessures du combat d'avant (son maximum, lui, est recalculé).
    const pvGardes = params.compagnon?.creatures.includes(cle) ? pvGardesDuCompagnon(params.compagnon.pvGardes, pv) : pv;
    const pilote = pjs.find((c) => c.entity_id === ligne.entity_id && c.is_pc)?.user_id ?? null;
    // V4-122 : une seule à la fois (Appel de familier) : celle que cette règle avait déjà convoquée est renvoyée.
    const renvoyees = e.replaces ? params.participants.filter((p) => p.summoned_by === ligne.id && p.source_rule_key === params.ruleKey) : [];
    for (const r of renvoyees) {
      if (params.callerIsGm) await deleteCombatParticipant(supabase, r.id);
      else signes.push({ kind: "unsummon", id: r.id });
    }
    // V4-107 : un objet de sort (le sort se convoque lui-même, l'Arme spirituelle) garde la date du tour de son lanceur
    // où il apparaît : ce tour-là, on le pose (18 m) ; ensuite, il parcourt son pas (`vitesseDeLObjetDeSort`).
    const objet = cle === params.ruleKey;
    // Le même tri que l'écran du MJ (`orderParticipants`), sans importer le service des combats (cycle).
    const ordre = objet ? sortByInitiative(params.participants.map((p) => ({ id: p.id, initiative: p.initiative, displayOrder: p.display_order }))) : [];
    const pose: TurnUsage | null = objet
      ? {
          reaction_at: null,
          once: {
            [CLE_PLACEMENT_OBJET]: ownTurnStamp({ round: params.combat.round, turnIndex: params.combat.turn_index }, Math.max(0, ordre.findIndex((o) => o.id === ligne.id))),
            // V4-197 : le pas que la règle donne à son objet (`object_move`), à la place de la table des sorts.
            ...(e.action === "summon" && e.object_move ? { [CLE_PAS_OBJET]: pasDeLObjet(e.object_move) } : {}),
          },
        }
      : null;
    for (let i = 0; i < e.count; i++) {
      const nom = e.count > 1 ? `${nomDeBase} ${i + 1}` : nomDeBase;
      const id = randomUUID();
      // V4-258 : ce que les traits de sa forme lui font porter (auras, brûlure à la touche, explosion), avec les nombres du lancer.
      const maitreCle = ligne.entity_id && pjs.some((c) => c.is_pc && c.entity_id === ligne.entity_id) ? ligne.entity_id : `participant:${ligne.id}`;
      const passifs = stat.success && !objet ? lignesDesPassifs(fiche.blocks, { stat: stat.data, varianteId: e.variant, refs: e.caster_numbers ?? {}, participantId: id, maitreCle, round: params.combat.round }) : [];
      if (params.callerIsGm) {
        await insertSummonedParticipant(supabase, { id, summoner: ligne, ruleKey: cle, label: nom, ac: ca, hpMax: pv, controlledBy: pilote, sourceRuleKey: params.ruleKey });
        if (pvGardes !== pv) await updateCombatParticipant(supabase, id, { hpCurrent: pvGardes });
        // V4-197 (Asservissement) : les PV temporaires que la forme choisie donne à la convocation.
        if (profil?.temp_hp) await updateCombatParticipant(supabase, id, { tempHp: profil.temp_hp });
        if (pose) await updateCombatParticipant(supabase, id, { turnUsage: pose as unknown as Json });
        await poserLesPassifs(supabase, { campaignId: params.campaignId, participantId: id, rows: passifs });
      } else {
        signes.push({ kind: "summon", id, summon: { summoner_id: ligne.id, rule_key: cle, label: nom, ac: ca, hp_max: pv, source_rule_key: params.ruleKey } });
        if (pvGardes !== pv && pvGardes !== null) signes.push({ kind: "participant", id, hp: pvGardes });
        if (profil?.temp_hp) signes.push({ kind: "participant", id, temp_hp: profil.temp_hp });
        if (pose) signes.push({ kind: "turn_usage", id, turn_usage: pose });
        signes.push(...changementsDesPassifs(id, passifs));
      }
    }
    phrases.push(`${ligne.label} invoque ${e.count > 1 ? `${e.count} × ` : ""}${nomDeBase}${renvoyees.length > 0 ? `, qui remplace ${renvoyees.map((r) => r.label).join(", ")}` : ""}.`);
  }
  if (signes.length > 0) await applySignedEngineChange(supabase, { campaignId: params.campaignId, changes: signes });
  return phrases;
}

/**
 * V3.1-183 — un effet d'une règle prend fin sur une créature : la forme que
 * cette règle lui donnait tombe, et les créatures qu'elle avait invoquées par
 * cette règle quittent le combat.
 */
export async function endFormsAndSummons(
  supabase: TypedClient,
  params: { campaignId: string; combatId: string; bearerParticipantId: string; sourceRuleKey: string; callerIsGm: boolean; /** V4-258 : qui met fin à la convocation ; sans lui, une créature qui explose en partant (Spasmes d'agonie) n'explose pas (un mur, une toile n'en sont pas). */ callerId?: string; ownEntityId?: string; /** Reçoit les phrases de ces explosions. */ dites?: string[] },
): Promise<number> {
  const rows = params.callerIsGm
    ? await listCombatParticipants(supabase, params.combatId)
    : await readCombatParticipantsSigned(supabase, { campaignId: params.campaignId, combatId: params.combatId });
  const porteur = rows.find((r) => r.id === params.bearerParticipantId);
  const forme = porteur?.form && typeof porteur.form === "object" && !Array.isArray(porteur.form) ? (porteur.form as { source_rule_key?: unknown }) : null;
  const finForme = porteur && forme?.source_rule_key === params.sourceRuleKey;
  const invoquees = rows.filter((r) => r.summoned_by === params.bearerParticipantId && r.source_rule_key === params.sourceRuleKey);
  // V4-258 (Spasmes d'agonie) : ce qu'une créature debout fait en disparaissant, avant qu'elle ne parte.
  const partent = params.callerId ? invoquees.filter((r) => !estObjetDeSort(r) && (r.hp_current ?? 1) > 0) : [];
  if (params.callerId && partent.length > 0) {
    try {
      const pcEntityIds = new Set((await listCampaignCharacters(supabase, params.campaignId)).filter((c) => c.is_pc).map((c) => c.entity_id));
      const eclats = await jouerLesEclats(supabase, { campaignId: params.campaignId, combatId: params.combatId, ids: partent.map((r) => r.id), lignes: rows, pcEntityIds, callerId: params.callerId, callerIsGm: params.callerIsGm, ...(params.ownEntityId ? { ownEntityId: params.ownEntityId } : {}) });
      params.dites?.push(...eclats);
    } catch (err) {
      console.error("V4-258 : l'explosion d'une créature renvoyée n'a pas pu se jouer", err);
    }
  }
  if (params.callerIsGm) {
    if (finForme) await updateCombatParticipant(supabase, porteur.id, { form: null });
    for (const r of invoquees) await deleteCombatParticipant(supabase, r.id);
  } else {
    const changes: EngineChangeLine[] = [...(finForme ? [{ kind: "form" as const, id: porteur.id, form: null }] : []), ...invoquees.map((r) => ({ kind: "unsummon" as const, id: r.id }))];
    if (changes.length > 0) await applySignedEngineChange(supabase, { campaignId: params.campaignId, changes });
  }
  return (finForme ? 1 : 0) + invoquees.length;
}
