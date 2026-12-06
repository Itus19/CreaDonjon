import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import { ABILITY_LABELS, type Ability } from "@/src/core/rules/abilities";
import { canCastSpell } from "@/src/core/rules/castableSpells";
import { castingCost, checkSpellCast, slotLevelsAvailable, spellAreaFromRaw, spellDurationRounds, spellGenre, spellNeedsTarget, type SpellCastRefusal } from "@/src/core/rules/spellCast";
import { attackVerdict, damageAfterSave } from "@/src/core/rules/targeting";
import { modificateurJetPnj, resoudreJetPnj } from "@/src/core/rules/npcRolls";
import type { AdvantageState } from "@/src/core/rules/action";
import type { ResolvedEffect } from "@/src/core/rules/triggers";
import type { RuntimeState } from "@/src/core/schemas/runtimeState";
import { zCustomTableBlockData, zEffectsBlockData, zSpellCastingBlockData } from "@/src/core/schemas/rule-blocks/blocks";
import { zStatblockBlockData } from "@/src/core/schemas/blocks/statblock";
import { spellExplicitTermsFr } from "@/src/i18n/fr";
import type { IntentAction } from "@/src/core/rules/intent";
import { listBlocksByTypeForEntities } from "@/src/server/repos/blocks";
import { insertFeatureEffect } from "@/src/server/repos/activeEffects";
import { effectToRow, type ActiveDurableEffect } from "@/src/core/rules/durableEffects";
import { listCombatParticipants, listCombatsForCampaign } from "@/src/server/repos/combats";
import { listCampaignCharacters } from "@/src/server/repos/campaigns";
import { getRuntimeState } from "@/src/server/repos/runtimeState";
import { castSpell, readSpellMechanics, rollSpellAttack, type ActionErrorReason, type CharacterActionContext } from "@/src/server/services/characterActions";
import { resolveEntryBlocksInRulesetBatch } from "@/src/server/services/rules";
import { resolveRuleNames } from "@/src/server/services/referenceChips";
import { targetSaveBonus } from "@/src/server/services/participantSave";
import { ouvrirCombatSolo } from "@/src/server/services/soloCombatOpening";
import { abriDeLaCible } from "@/src/server/services/scenePlan";
import { serverRng } from "@/src/server/services/rng";
import type { IntentTargetDetail, SpellOption } from "@/lib/solo/types";

type TypedClient = SupabaseClient<Database>;

/**
 * V3.2-96 — Lancer un sort en solo.
 *
 * Deux temps, comme les armes. LIRE : `loadSpellBook` dit à la barre
 * d'intention quels sorts ce personnage peut lancer, sous leur nom français,
 * avec les niveaux d'emplacement encore libres. JOUER : `castSoloSpell`
 * contrôle tout ce qui peut refuser le sort AVANT le moindre dé (un refus ne
 * coûte ni emplacement ni tour), puis fait les jets avec le code de la fiche
 * jouable (`rollSpellAttack`, `castSpell`) — jamais une seconde mécanique.
 *
 * Contrairement aux armes, rien n'est « posé » pour un dé annoncé à la main :
 * le serveur lance tout, comme les boutons de sort de la fiche. Les dés
 * physiques pour un sort sont un suivi possible, pas un manque de règle.
 *
 * Coût (docs/QUOTAS.md) : à l'affichage de la barre, seulement pour un
 * personnage qui a des sorts, une résolution groupée des fiches (chaîne,
 * entrées, surcharges, blocs) et une des noms. Au lancer : la fiche du sort,
 * l'état de jeu, la fiche allégée de la cible pour une sauvegarde.
 */

/** Les sorts que ce personnage peut lancer : connus (bloc `spellcasting`) ou accordés par une aptitude (`grantedSpells`). */
function castableKeys(ctx: CharacterActionContext): string[] {
  const known = (ctx.spellcastingData?.known ?? []).flatMap((k) => (k.ref.kind === "rule" ? [k.ref.key] : []));
  return [...new Set([...known, ...ctx.sheet.grantedSpells.map((g) => g.key)])];
}

export async function loadSpellBook(
  supabase: TypedClient,
  params: { ctx: CharacterActionContext; locale: Locale; state: Pick<RuntimeState, "spell_slots_used" | "pact_slots_used"> | null }
): Promise<SpellOption[]> {
  const keys = castableKeys(params.ctx);
  if (keys.length === 0) return [];
  const [resolved, names] = await Promise.all([
    resolveEntryBlocksInRulesetBatch(supabase, params.ctx.rulesetId, keys),
    resolveRuleNames(supabase, params.ctx.rulesetId, params.locale, keys),
  ]);
  const spellcasting = params.ctx.sheet.spellcasting;
  const out: SpellOption[] = [];
  for (const key of keys) {
    const blocks = resolved.get(key);
    const casting = zSpellCastingBlockData.safeParse(blocks?.blocksByType.get("spell_casting"));
    // Sans bloc d'incantation, ce n'est pas un sort jouable : il ne se propose pas (la fiche le signale déjà).
    if (!casting.success) continue;
    const effects = zEffectsBlockData.safeParse(blocks?.blocksByType.get("effects"));
    const level = casting.data.level;
    const raw = zCustomTableBlockData.safeParse(blocks?.blocksByType.get("custom_table"));
    out.push({
      key,
      label: names.get(key) ?? blocks?.name ?? key,
      level,
      genre: spellGenre(effects.success ? effects.data : undefined),
      concentration: casting.data.concentration,
      slots: slotLevelsAvailable({
        spellLevel: level,
        slots: spellcasting?.slots ?? {},
        used: params.state?.spell_slots_used ?? {},
        pact: spellcasting?.pactSlots ?? null,
        pactUsed: params.state?.pact_slots_used ?? 0,
      }),
      cost: castingCost(casting.data.casting_time),
      area: spellAreaFromRaw(raw.success ? raw.data : undefined),
      durationRounds: spellDurationRounds(casting.data.duration),
    });
  }
  // Les sorts mineurs d'abord, puis par niveau et par nom : l'ordre où le menu les montre.
  return out.sort((a, b) => a.level - b.level || a.label.localeCompare(b.label, params.locale));
}

/** Ce que la barre d'intention reçoit : un sort se lit par son nom, ou par une forme explicite (« avec Soins »). */
export function spellIntentActions(spells: readonly SpellOption[]): IntentAction[] {
  return spells.map((s) => ({ id: s.key, kind: "cast_spell", label: s.label, terms: [s.label], explicitTerms: spellExplicitTermsFr(s.label) }));
}

/** Les refus propres à un sort : ils ne sortent que du chemin `cast_spell`, jamais d'un encaissement. */
/** V3.2-127 : `total_cover`, la cible d'un sort d'attaque est entièrement à l'abri du mobilier. */
export type SpellRefusal = SpellCastRefusal | "spell_needs_target" | "no_save_data" | "spell_too_long_for_combat" | "total_cover";
export type SpellErrorReason = SpellRefusal | "not_a_spellcaster" | "not_found";

export interface CastSoloSpellResult {
  facts: string[];
  detail: Record<string, unknown>;
  effects: ResolvedEffect[];
  /** L'état de jeu AVANT l'emplacement dépensé : « Annuler ce tour » le rend (V3-F2). */
  runtimeBefore: Json | null;
}

/** Le bonus de sauvegarde de la cible : sa fiche allégée (PNJ), sinon la fiche ou le bloc de stats du participant. Le chiffre ne quitte jamais le serveur. */
async function saveBonusOf(
  supabase: TypedClient,
  params: { target: IntentTargetDetail; ability: Ability; campaignId: string | null; worldId: string; locale: Locale }
): Promise<{ bonus: number; hint: string | null }> {
  let entityId: string | null = params.target.id.startsWith("entity:") ? params.target.id.slice("entity:".length) : null;
  let participant = null;
  if (params.target.id.startsWith("participant:") && params.campaignId) {
    const running = (await listCombatsForCampaign(supabase, params.campaignId)).find((c) => c.status === "running");
    participant = running ? ((await listCombatParticipants(supabase, running.id)).find((p) => `participant:${p.id}` === params.target.id) ?? null) : null;
    entityId = participant?.entity_id ?? null;
  }
  if (entityId) {
    const [bloc] = await listBlocksByTypeForEntities(supabase, [entityId], "statblock");
    const fiche = bloc ? zStatblockBlockData.safeParse(bloc.data) : null;
    if (fiche?.success) return { bonus: modificateurJetPnj(fiche.data, { kind: "save", key: params.ability, label: ABILITY_LABELS[params.ability] }), hint: null };
  }
  if (participant && params.campaignId) {
    const pcs = new Set((await listCampaignCharacters(supabase, params.campaignId)).filter((c) => c.is_pc).map((c) => c.entity_id));
    const lu = await targetSaveBonus(supabase, { target: participant, isPc: participant.entity_id !== null && pcs.has(participant.entity_id), ability: params.ability, campaignId: params.campaignId, worldId: params.worldId, locale: params.locale });
    return { bonus: lu.bonus, hint: lu.hint };
  }
  return { bonus: 0, hint: `${params.target.label} n'a pas de fiche : sa sauvegarde compte un bonus de 0.` };
}

/** « A », « A et B », « A, B et C ». */
function listeFr(noms: readonly string[]): string {
  return noms.length <= 1 ? (noms[0] ?? "") : `${noms.slice(0, -1).join(", ")} et ${noms[noms.length - 1]}`;
}

/**
 * V3.2-97 — un sort de concentration qui impose un état (Immobilisation de
 * personne) pose, chez chaque cible qui a raté, un effet durable qui tient cet
 * état : rompre la concentration (`setConcentration`) expire l'effet, et
 * l'expiration retire l'état (`expireFeatureEffects`). Seulement pour une
 * ligne de combat, où l'état vit ; hors combat, l'état reste au récit.
 * Le personnage solo administre son monde (`ouvrirCombatSolo` l'exige) :
 * l'écriture est directe, comme pour le MJ.
 */
async function holdByConcentration(
  supabase: TypedClient,
  params: {
    campaignId: string;
    casterEntityId: string;
    spell: SpellOption;
    conditions: readonly string[];
    bearers: readonly string[];
    round: number | null;
    /** V3.2-118 : la sauvegarde que la cible refait à la fin de chacun de ses tours ; une réussite la libère. */
    repeatSave: { ability: Ability; dc: number } | null;
  }
): Promise<void> {
  const running = (await listCombatsForCampaign(supabase, params.campaignId)).find((c) => c.status === "running");
  if (!running) return;
  const lignes = await listCombatParticipants(supabase, running.id);
  for (const bearer of params.bearers) {
    const ligne = bearer.startsWith("participant:")
      ? lignes.find((p) => `participant:${p.id}` === bearer)
      : lignes.find((p) => bearer.startsWith("entity:") && p.entity_id === bearer.slice("entity:".length));
    if (!ligne) continue;
    const effet: ActiveDurableEffect = {
      instanceId: `cast:${params.spell.key}:participant:${ligne.id}`,
      effectId: params.spell.key,
      activationId: `cast:${params.spell.key}`,
      label: params.spell.label,
      bearer: `participant:${ligne.id}`,
      source: params.casterEntityId,
      conditions: [...params.conditions],
      modifiers: [],
      concentration: true,
      endsOn: [],
      // V3.2-118 : la durée du sort, décomptée au début de chaque tour du lanceur (`expireEffects`, `turn_start`).
      remainingRounds: params.spell.durationRounds,
      untilTurnEnd: null,
      untilRest: false,
      tokenGrants: null,
      tokenUsesLeft: 0,
      startedRound: params.round,
      ...(params.repeatSave ? { repeatSave: params.repeatSave } : {}),
    };
    const row = effectToRow(effet, params.spell.key);
    await insertFeatureEffect(supabase, {
      campaignId: params.campaignId,
      bearer: { participantId: ligne.id },
      label: row.label,
      sourceKey: row.source_key,
      modifiers: row.modifiers as unknown as Json,
      duration: row.duration as unknown as Json,
      payload: row.payload as unknown as Json,
    });
  }
}

/** Les refus de la fiche jouable, dits dans les mots d'un sort. */
function spellError(e: ActionErrorReason | "no_slot_available"): SpellErrorReason {
  return e === "item_not_found" || e === "not_a_weapon" ? "spell_not_known" : e;
}

function abilityKey(raw: string): Ability | null {
  const key = raw.toLowerCase();
  return key in ABILITY_LABELS ? (key as Ability) : null;
}

function advantageLabel(advantage: AdvantageState): string {
  return advantage === "advantage" ? " (avantage)" : advantage === "disadvantage" ? " (désavantage)" : "";
}

/**
 * Lance le sort choisi. Rien n'est écrit avant que tous les refus possibles
 * soient écartés : sort inconnu, emplacement trop bas ou épuisé, cible
 * manquante, sort à sauvegarde sans DD. Ensuite, dans l'ordre : l'état de
 * jeu est relevé (pour l'annulation), le combat s'ouvre si un sort de dégâts
 * vise un présent (ADR 0121), puis les jets, l'emplacement et la
 * concentration (`castSpell`). Les effets sur la cible (dégâts, soins, états)
 * partent dans la boucle du tour, comme ceux d'une arme.
 */
export async function castSoloSpell(
  supabase: TypedClient,
  params: {
    ctx: CharacterActionContext;
    spells: readonly SpellOption[];
    campaignId: string | null;
    callerId: string;
    worldId: string;
    locale: Locale;
    choice: { actionId: string; slotLevel: number; advantage: AdvantageState };
    target: IntentTargetDetail | null;
    /** V3.2-97 : tous les présents visés, `target` en tête ; seule une zone en touche plus d'un. */
    targets?: readonly IntentTargetDetail[];
  }
): Promise<CastSoloSpellResult | { error: SpellErrorReason }> {
  const { ctx, choice } = params;
  const who = ctx.entityName;
  const spell = params.spells.find((s) => s.key === choice.actionId);
  const castable = spell !== undefined && canCastSpell(ctx.spellcastingData?.known, ctx.sheet.grantedSpells, choice.actionId);
  const slotLevel = spell && spell.level === 0 ? 0 : choice.slotLevel;
  const check = checkSpellCast({ castable, spellLevel: spell?.level ?? 0, slotLevel, available: spell?.slots ?? [] });
  if (!check.ok) return { error: check.reason };
  if (!spell) return { error: "spell_not_known" };
  if (spellNeedsTarget(spell.genre) && !params.target) return { error: "spell_needs_target" };

  const mechanics = spell.genre === "save" ? await readSpellMechanics(supabase, { rulesetId: ctx.rulesetId, spellKey: spell.key }) : null;
  // Un sort accordé par une aptitude peut porter son propre DD (V3.1-116) ; sinon celui de la classe.
  const granted = ctx.sheet.grantedSpells.find((g) => g.key === spell.key);
  const saveDc = granted?.saveDc ?? ctx.sheet.spellcasting?.saveDc;
  const saveAbility = mechanics?.save ? abilityKey(mechanics.save.ability) : null;
  if (spell.genre === "save" && (!saveAbility || saveDc === undefined)) return { error: "no_save_data" };
  if (spell.genre === "attack" && !ctx.sheet.spellcasting) return { error: "not_a_spellcaster" };
  // V3.2-97 : une minute d'incantation ne tient pas dans un round de six secondes.
  const running = params.campaignId ? ((await listCombatsForCampaign(supabase, params.campaignId)).find((c) => c.status === "running") ?? null) : null;
  if (spell.cost === "long" && running) return { error: "spell_too_long_for_combat" };

  const runtimeBefore = params.campaignId ? ((await getRuntimeState(supabase, ctx.entityId, params.campaignId))?.state ?? null) : null;

  const facts: string[] = [];
  const effects: ResolvedEffect[] = [];
  const target = params.target;
  // V3.2-97 : une zone touche tous les présents nommés ; un sort à une cible ne garde que le premier.
  const cibles = target ? (spell.area ? [target, ...(params.targets ?? []).filter((t) => t.id !== target.id)] : [target]) : [];
  const sur = cibles.length > 0 ? ` sur ${listeFr(cibles.map((c) => c.label))}` : "";

  // ADR 0121 : un sort de dégâts sur un présent de la scène ouvre le combat, comme une arme ; la CA vient alors de sa fiche.
  // V3.2-97 : un état imposé (Immobilisation de personne) est aussi une agression, même sans dégâts.
  const hostile =
    spell.genre === "attack" || spell.genre === "damage" || (spell.genre === "save" && (mechanics?.hasFormula === true || (mechanics?.target?.immune_conditions_block?.length ?? 0) > 0));
  const visePresent = cibles.find((c) => c.source === "scene" && c.id.startsWith("entity:"));

  // V3.2-127 (ADR 0132) : le mobilier entre le lanceur et chaque cible l'abrite, mesuré avant d'ouvrir le combat.
  // Un sort d'attaque : +2 ou +5 à la CA, refusé derrière un abri total. Une sauvegarde de Dextérité : +2 ou +5 au jet.
  const abris = new Map<string, number>();
  if (params.campaignId && (spell.genre === "attack" || saveAbility === "dex")) {
    for (const c of cibles) {
      try {
        const abri = await abriDeLaCible(supabase, { campaignId: params.campaignId, actorEntityId: ctx.entityId, targetId: c.id });
        if (abri?.bonus === null && spell.genre === "attack") return { error: "total_cover" };
        if (abri?.bonus) abris.set(c.id, abri.bonus);
      } catch (e) {
        // Le sort passe d'abord : sans plan lisible, il se joue comme sans plan.
        console.error("Abri de la cible du sort non mesuré", e);
      }
    }
  }
  const ouverture =
    hostile && params.campaignId && !running && visePresent
      ? await ouvrirCombatSolo(supabase, {
          campaignId: params.campaignId,
          worldId: params.worldId,
          actorEntityId: ctx.entityId,
          targetEntityId: visePresent.id.slice("entity:".length),
          callerId: params.callerId,
          locale: params.locale,
        })
      : null;
  if (ouverture) facts.push(ouverture.fait);
  const acBase = ouverture ? ouverture.cibleAc : (target?.ac ?? null);
  const bonusAbri = target ? (abris.get(target.id) ?? 0) : 0;
  const ac = acBase === null ? null : acBase + bonusAbri;
  const abriLu = bonusAbri > 0 ? ` (abri : +${bonusAbri})` : "";

  const castBase = { entityId: ctx.entityId, campaignId: params.campaignId, spellKey: spell.key, slotLevel, actorUserId: params.callerId, locale: params.locale };
  const detail: Record<string, unknown> = {
    spell: { key: spell.key, label: spell.label, level: spell.level, slot_level: slotLevel, genre: spell.genre, cost: spell.cost, ...(spell.area ? { area: spell.area } : {}) },
    ...(ouverture ? { combat_opened_id: ouverture.combatId } : {}),
  };

  let cast: Awaited<ReturnType<typeof castSpell>>;
  if (spell.genre === "attack") {
    const rolled = await rollSpellAttack(supabase, { entityId: ctx.entityId, campaignId: params.campaignId, spellKey: spell.key, advantage: choice.advantage, locale: params.locale });
    if ("error" in rolled) return { error: spellError(rolled.error) };
    const attack = rolled.attack;
    const verdict = attackVerdict(attack, ac);
    cast = await castSpell(supabase, { ...castBase, critical: attack.isCritical, rollDamage: verdict === "hit" });
    if ("error" in cast) return { error: spellError(cast.error) };
    const crit = attack.isCritical ? " — critique" : attack.isCriticalFail ? " — échec critique" : "";
    facts.push(
      `${who} lance ${spell.label}${sur} : ${attack.total} (dé : ${attack.trace[0]?.value ?? attack.total})${advantageLabel(choice.advantage)}` +
        (ac === null ? "" : ` contre CA ${ac}${abriLu} — ${verdict === "hit" ? "touché" : "raté"}`) +
        `${crit}.`
    );
    detail.attack = { expression: attack.expression, total: attack.total, critical: attack.isCritical, critical_fail: attack.isCriticalFail, trace: attack.trace };
    detail.ac = ac;
    detail.verdict = verdict;
    if (verdict === "hit" && cast.damage) {
      facts.push(`Dégâts sur ${target?.label ?? "la cible"} : ${cast.damage.total}.`);
      detail.damage = { expression: cast.damage.expression, total: cast.damage.total, trace: cast.damage.trace };
    }
  } else if (spell.genre === "save" && target && saveAbility && saveDc !== undefined) {
    cast = await castSpell(supabase, { ...castBase, critical: false });
    if ("error" in cast) return { error: spellError(cast.error) };
    const conditions = mechanics?.target?.immune_conditions_block ?? [];
    const zone = cibles.length > 1;
    // Les dégâts se lancent une fois ; chaque cible fait sa propre sauvegarde (règles 2024).
    facts.push(`${who} lance ${spell.label}${sur} : sauvegarde de ${ABILITY_LABELS[saveAbility]} DD ${saveDc}.`);
    const issues: { id: string; label: string; passed: boolean; damage: number }[] = [];
    for (const cible of cibles) {
      const { bonus, hint } = await saveBonusOf(supabase, { target: cible, ability: saveAbility, campaignId: params.campaignId, worldId: params.worldId, locale: params.locale });
      const abriDex = abris.get(cible.id) ?? 0;
      const jet = resoudreJetPnj(bonus + abriDex, saveDc, serverRng);
      const amount = cast.damage ? damageAfterSave(cast.damage.total, jet.reussi, mechanics?.save?.effectOnSuccess) : 0;
      // ADR 0118 §5 : ni le dé ni le total de la cible — ils trahiraient sa fiche. Le DD et l'issue suffisent au récit.
      facts.push(
        `${cible.label} : sauvegarde ${jet.reussi ? "réussie" : "ratée"}${abriDex > 0 ? ` (abri : +${abriDex})` : ""}` +
          (cast.damage ? (amount > 0 ? `, ${amount} dégâts.` : `, aucun dégât.`) : ".")
      );
      if (hint) facts.push(hint);
      issues.push({ id: cible.id, label: cible.label, passed: jet.reussi, damage: amount });
      // Une seule cible : ses dégâts passent par `detail.damage`, comme une arme ; une zone en pose un par cible.
      if (zone && amount > 0) effects.push({ action: "deal_damage", who: cible.id, amount });
      if (!jet.reussi) for (const key of conditions) effects.push({ action: "apply_condition", who: cible.id, key });
    }
    const [seule] = issues;
    if (!zone && seule) {
      detail.save = { ability: saveAbility, dc: saveDc, passed: seule.passed };
      if (cast.damage && seule.damage > 0) detail.damage = { expression: cast.damage.expression, total: seule.damage, trace: cast.damage.trace };
    } else {
      detail.save = { ability: saveAbility, dc: saveDc };
      detail.targets = issues;
      if (cast.damage) detail.damage_rolled = { expression: cast.damage.expression, total: cast.damage.total, trace: cast.damage.trace };
    }
    // V3.2-97 : un état tenu par la concentration part avec elle (ADR 0060 §3) ; `castSpell` vient de poser la nouvelle.
    const tenus = issues.filter((i) => !i.passed).map((i) => i.id);
    if (spell.concentration && conditions.length > 0 && tenus.length > 0 && params.campaignId) {
      await holdByConcentration(supabase, { campaignId: params.campaignId, casterEntityId: ctx.entityId, spell, conditions, bearers: tenus, round: running?.round ?? null, repeatSave: mechanics?.repeatSave ? { ability: saveAbility, dc: saveDc } : null });
    }
  } else if (spell.genre === "heal") {
    cast = await castSpell(supabase, { ...castBase, critical: false });
    if ("error" in cast) return { error: spellError(cast.error) };
    const amount = cast.damage?.total ?? 0;
    facts.push(`${who} lance ${spell.label} sur ${target ? target.label : "soi-même"} : ${amount} PV rendus.`);
    if (amount > 0) effects.push({ action: "heal", who: target ? target.id : ctx.entityId, amount });
    detail.heal = { total: amount, target_id: target?.id ?? null };
  } else if (spell.genre === "damage") {
    cast = await castSpell(supabase, { ...castBase, critical: false });
    if ("error" in cast) return { error: spellError(cast.error) };
    const amount = cast.damage?.total ?? 0;
    facts.push(`${who} lance ${spell.label}${sur} : ${amount} dégâts, sans jet d'attaque ni sauvegarde.`);
    if (cast.damage) detail.damage = { expression: cast.damage.expression, total: amount, trace: cast.damage.trace };
  } else {
    cast = await castSpell(supabase, { ...castBase, critical: false, rollDamage: false });
    if ("error" in cast) return { error: spellError(cast.error) };
    facts.push(`${who} lance ${spell.label}${sur}.`);
    // ADR 0059 §3 : le moteur ne sait pas jouer cet effet ; il le dit, au récit comme à l'écran.
    facts.push(`Effet de ${spell.label} laissé au récit : le moteur ne le joue pas encore.`);
    detail.narrative_effect = true;
  }

  if (slotLevel > 0) facts.push(`Emplacement de niveau ${slotLevel} dépensé (il en reste ${cast.remainingSlots}).`);
  if (cast.concentration) {
    if (cast.concentration.broken) facts.push(`La concentration de ${who} sur ${cast.concentration.broken.label} est rompue.`);
    facts.push(`${who} se concentre sur ${spell.label}.`);
  }
  return { facts, detail, effects, runtimeBefore };
}
