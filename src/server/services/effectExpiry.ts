import "server-only";
import { listEntitiesHoldingItem } from "@/src/server/repos/blocks";
import { endFormsAndSummons } from "@/src/server/services/combatForms";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { effectFromRow, effectToRow, effetApresLaFin, effetsQuiFinissentAuGeste, expireEffects, sansLesLignesFabriquees, type ActiveDurableEffect, type ExpiryEvent, type ExpiryReason } from "@/src/core/rules/durableEffects";
import type { TriggerEvent } from "@/src/core/rules/triggers";
import { deleteFeatureEffect, insertFeatureEffect, listFeatureEffectsForBearers, updateFeatureEffect, type ActiveEffectRow } from "@/src/server/repos/activeEffects";
import { getActiveCombatForCampaign, listCombatParticipants, updateCombatParticipant, type CombatParticipantRow } from "@/src/server/repos/combats";
import { insertSessionEvent, nextEventSeq } from "@/src/server/repos/sessions";
import { applyRuntimeStateChange, getEntityRuntimeState } from "@/src/server/services/runtimeState";
import { getOrOpenSessionForCampaign } from "@/src/server/services/sessions";
import { etatsQuiTombentALaFin } from "@/src/core/rules/zones";
import { ligneConsumee } from "@/src/core/rules/lumieres";
import { retirerUneMunition } from "@/src/core/rules/armesEtArmures";
import { modifierLeSac } from "@/src/server/services/sacEcriture";
import { posOf, zonesDesLignes } from "@/src/server/services/zonesLecture";
import { porteurDeLaLigne } from "@/src/server/services/marquesEtTransferts";
import { listCampaignCharacters } from "@/src/server/repos/campaigns";
import { getCampaign } from "@/src/server/services/campaigns";
import { isWorldAdmin } from "@/src/server/services/permissions";
import { pvLiesDuPayload } from "@/src/core/rules/pvTemporairesLies";
import { faireTomberLesPvLies } from "@/src/server/services/pvTemporairesLies";
import { CIBLE_SOIN_DE_FIN } from "@/src/core/rules/soinDeFin";
import { soignerALaFin } from "@/src/server/services/soinDeFin";
import { applySignedEngineChange, readCombatEffectsForEngine, readCombatParticipantsSigned, type EngineChangeLine } from "@/src/server/services/engineSigning";

type TypedClient = SupabaseClient<Database>;

/**
 * V3.1-130 (ADR 0060 §3, ADR 0073) — l'expiration des effets qui durent, en
 * base. La DÉCISION est celle du noyau (`expireEffects`) ; ici, on lit, on
 * écrit, on journalise. Un effet retiré l'est avec ses états (sauf si un autre
 * effet du même porteur les tient), et jamais en silence.
 *
 * Clés d'acteurs : celles de `applyResolvedEffects` — une fiche par son
 * entité, un participant par `participant:<id>`. Un PJ du combat est les deux
 * à la fois : ses effets sont rangés par entité, ses événements de combat
 * arrivent par son participant ; chaque événement est donc aussi rejoué sous
 * l'autre clé (un effet ne correspond qu'à l'une des deux : rien ne compte
 * deux fois).
 *
 * Droits : le MJ lit et écrit directement. Un joueur lit les effets du combat
 * par une demande signée et retire ce qui n'est pas à lui par `effect_remove`
 * signé ; il ne décompte jamais le temps d'un autre (les bascules de tour sont
 * au MJ).
 */

export interface ExpiredEffect {
  bearer: string;
  label: string;
  reason: ExpiryReason;
}

/** V4-133 (ADR 0161) : l'effet est-il épargné ? `clé` épargne toute la règle, `clé/effet` un seul de ses effets. */
function epargne(row: ActiveEffectRow, epargner: readonly string[] | undefined): boolean {
  if (!epargner || epargner.length === 0) return false;
  const effectId = (row.payload as { effectId?: unknown } | null)?.effectId;
  return epargner.some((x) => x === row.source_key || x === `${row.source_key}/${String(effectId)}`);
}

function bearerKey(row: ActiveEffectRow): string {
  return row.combat_participant_id ? `participant:${row.combat_participant_id}` : (row.entity_id ?? "");
}

/** Le même événement sous la clé de l'entité d'un PJ du combat (ou l'inverse). */
function aliases(ev: ExpiryEvent, pcOfParticipant: ReadonlyMap<string, string>): ExpiryEvent[] {
  const autre = (key: string) => (key.startsWith("participant:") ? pcOfParticipant.get(key.slice("participant:".length)) : undefined);
  switch (ev.kind) {
    case "turn_start":
    case "turn_end": {
      const a = autre(ev.actor);
      return a ? [ev, { ...ev, actor: a }] : [ev];
    }
    case "game_event": {
      const a = autre(ev.subject);
      return a ? [ev, { ...ev, subject: a }] : [ev];
    }
    case "source_incapacitated": {
      const a = autre(ev.source);
      return a ? [ev, { ...ev, source: a }] : [ev];
    }
    default:
      return [ev];
  }
}

export async function expireFeatureEffects(
  supabase: TypedClient,
  params: {
    campaignId: string;
    events: readonly ExpiryEvent[];
    callerId: string;
    /** Absent : calculé (administrateur du monde de la campagne). */
    callerIsGm?: boolean;
    /** Le combat concerné ; absent : celui en cours de la campagne, s'il y en a un. */
    combatId?: string | null;
    participants?: readonly CombatParticipantRow[];
    /** Seulement les effets de ce porteur (un repos ne touche que celui qui se repose). */
    onlyBearer?: string;
    /** Le personnage de l'appelant : ce qui le porte s'écrit directement, même pour un joueur. */
    ownEntityId?: string;
    /** V4-133 (ADR 0161) : ces effets restent, `clé` (toute la règle) ou `clé/effet` (l'action Bonus qui pose l'Invisible ne le fait pas tomber). */
    epargner?: readonly string[];
  }
): Promise<ExpiredEffect[]> {
  if (params.events.length === 0) return [];
  const campaign = await getCampaign(supabase, params.campaignId);
  if (!campaign) return [];
  const gm = params.callerIsGm ?? (await isWorldAdmin(supabase, { worldId: campaign.worldId, userId: params.callerId }));
  const combatId = params.combatId !== undefined ? params.combatId : ((await getActiveCombatForCampaign(supabase, params.campaignId))?.id ?? null);
  const characters = (await listCampaignCharacters(supabase, params.campaignId)).filter((c) => c.is_pc);

  let participants: readonly CombatParticipantRow[] = params.participants ?? [];
  if (!params.participants && combatId) {
    participants = gm ? await listCombatParticipants(supabase, combatId) : await readCombatParticipantsSigned(supabase, { campaignId: params.campaignId, combatId });
  }
  const pcIds = new Set(characters.map((c) => c.entity_id));
  const pcOfParticipant = new Map(participants.filter((p) => p.entity_id && pcIds.has(p.entity_id)).map((p) => [p.id, p.entity_id as string]));

  // Lecture : directe pour le MJ (ou sans combat : les fiches de la campagne se lisent par tout membre), signée pour un joueur en combat.
  const rows =
    !gm && combatId
      ? await readCombatEffectsForEngine(supabase, { campaignId: params.campaignId, combatId })
      : await listFeatureEffectsForBearers(supabase, { campaignId: params.campaignId, entityIds: [...pcIds], participantIds: participants.map((p) => p.id) });

  const parId = new Map<string, ActiveEffectRow>();
  let effets: ActiveDurableEffect[] = [];
  for (const row of rows) {
    const key = bearerKey(row);
    if (params.onlyBearer && key !== params.onlyBearer) continue;
    if (epargne(row, params.epargner)) continue;
    const e = effectFromRow(row, key);
    if (!e) {
      console.error("Effet actif mal formé, ignoré", row.id);
      continue;
    }
    parId.set(row.id, row);
    effets.push(e);
  }
  if (effets.length === 0) return [];
  const avant = new Map(effets.map((e) => [e.instanceId, e]));

  const partis: { effect: ActiveDurableEffect; reason: ExpiryReason }[] = [];
  for (const ev of params.events) {
    for (const alias of aliases(ev, pcOfParticipant)) {
      const r = expireEffects(effets, alias);
      effets = r.kept;
      partis.push(...r.expired);
    }
  }

  const aMoi = (e: ActiveDurableEffect) => gm || (params.ownEntityId !== undefined && e.bearer === params.ownEntityId);

  // Le temps décompté : seulement ce que l'appelant peut écrire (un joueur ne décompte que son propre personnage).
  for (const e of effets) {
    const a = avant.get(e.instanceId);
    if (!a || !aMoi(e)) continue;
    if (a.remainingRounds !== e.remainingRounds || a.untilTurnEnd?.left !== e.untilTurnEnd?.left) {
      await updateFeatureEffect(supabase, e.instanceId, {
        duration: { remainingRounds: e.remainingRounds, untilTurnEnd: e.untilTurnEnd, untilRest: e.untilRest } as unknown as Json,
      });
    }
    // V4-175 : le malus du retour baissé par un repos long (son libellé dit la valeur du moment).
    if (a.malusDuRetour !== e.malusDuRetour) {
      const row = parId.get(e.instanceId);
      await updateFeatureEffect(supabase, e.instanceId, { label: e.label, payload: effectToRow(e, row?.source_key ?? e.ruleKey ?? "").payload as unknown as Json });
    }
  }
  if (partis.length === 0) return [];

  // Les retraits, et les états qu'ils tenaient (sauf ceux qu'un effet restant du même porteur tient encore).
  const signes: EngineChangeLine[] = [];
  const aRetirer = new Map<string, Set<string>>();
  for (const { effect } of partis) {
    if (aMoi(effect)) await deleteFeatureEffect(supabase, effect.instanceId);
    else signes.push({ kind: "effect_remove", id: effect.instanceId });
    for (const key of effect.conditions) {
      const tenu = effets.some((k) => k.bearer === effect.bearer && k.conditions.includes(key));
      if (!tenu) aRetirer.set(effect.bearer, new Set([...(aRetirer.get(effect.bearer) ?? []), key]));
    }
  }

  // V4-197 (Vitalité de l'arbre) : les PV temporaires que l'effet fini avait donnés (`temp_hp.ends_with`) tombent avec lui.
  const finisAvecPv = partis.flatMap(({ effect }) => {
    const row = parId.get(effect.instanceId);
    return row && pvLiesDuPayload(row.payload).length > 0 ? [row] : [];
  });
  if (finisAvecPv.length > 0) {
    await faireTomberLesPvLies(supabase, { campaignId: params.campaignId, finis: finisAvecPv, participants, pcIds, gm, callerId: params.callerId, ...(params.ownEntityId ? { ownEntityId: params.ownEntityId } : {}) });
  }

  // V4-108 : une zone qui prend fin lâche les états qu'elle ne tenait que dedans (la Toile disparaît : Entravé tombe),
  // lue AVANT que la fin ne renvoie son objet de sort (plus bas).
  if (combatId) {
    const finies = partis.map((x) => x.effect).filter((e) => e.zone?.hits?.some((h) => h.while_inside));
    if (finies.length > 0) {
      const { zones } = zonesDesLignes(finies, participants, pcIds);
      const creatures = participants.map((l) => ({ id: porteurDeLaLigne(l, pcIds), pos: posOf(l) }));
      for (const zone of zones) {
        for (const [porteur, cles] of etatsQuiTombentALaFin(zone, creatures)) {
          const tenues = cles.filter((key) => !effets.some((k) => k.bearer === porteur && k.conditions.includes(key)));
          if (tenues.length > 0) aRetirer.set(porteur, new Set([...(aRetirer.get(porteur) ?? []), ...tenues]));
        }
      }
    }
  }

  // V4-197 (Illusion guérisseuse) : un effet qui soigne en finissant, près de son objet de sort, avant que l'objet ne parte.
  const soins =
    combatId && partis.some(({ effect }) => effect.modifiers.some((m) => m.target === CIBLE_SOIN_DE_FIN))
      ? await soignerALaFin(supabase, { campaignId: params.campaignId, finis: partis.map((x) => x.effect), participants, pcIds, gm, callerId: params.callerId, ...(params.ownEntityId ? { ownEntityId: params.ownEntityId } : {}) })
      : [];

  // V4-258 (Spasmes d'agonie) : ce qu'une créature renvoyée fait en disparaissant, dit avec la fin de l'effet.
  const eclats: string[] = [];
  // V3.1-183 (ADR 0078) : la fin d'un effet d'une règle ôte la forme qu'elle donnait et renvoie les créatures qu'elle avait invoquées.
  if (combatId) {
    for (const { effect } of partis) {
      if (!effect.ruleKey) continue;
      const ligne = effect.bearer.startsWith("participant:")
        ? participants.find((x) => `participant:${x.id}` === effect.bearer)
        : participants.find((x) => x.entity_id === effect.bearer);
      if (!ligne) continue;
      await endFormsAndSummons(supabase, { campaignId: params.campaignId, combatId, bearerParticipantId: ligne.id, sourceRuleKey: effect.ruleKey, callerIsGm: gm, callerId: params.callerId, dites: eclats, ...(params.ownEntityId ? { ownEntityId: params.ownEntityId } : {}) });
    }
  }

  // V4-187 : une torche ou une bougie au bout de son temps est consumée ; sa ligne du sac en perd une (la lampe ne perd que son huile).
  const consumees = new Set<string>();
  for (const { effect, reason } of partis) {
    const ligne = ligneConsumee(effect, reason);
    if (!ligne || effect.bearer.startsWith("participant:") || !aMoi(effect)) continue;
    const ecrit = await modifierLeSac(supabase, { entityId: effect.bearer, actorUserId: params.callerId, changer: (inv) => retirerUneMunition(inv, ligne) ?? inv });
    if (ecrit && "error" in ecrit) console.error("V4-187 : lumière consumée restée au sac", effect.bearer, ligne, ecrit.error);
    else consumees.add(effect.instanceId);
  }

  // V4-118 (H6) : l'objet qu'un effet avait fabriqué (l'appareil mécanique) tombe en morceaux avec lui, dans le sac
  // qui le tient, celui de son auteur ou celui de la créature à qui il l'a donné ; une écriture par sac.
  const fabriquees = new Map<string, string[]>();
  for (const { effect } of partis) {
    if (!effect.fabrique || effect.bearer.startsWith("participant:") || !aMoi(effect)) continue;
    const tenants = await listEntitiesHoldingItem(supabase, effect.fabrique);
    if (tenants.length === 0) console.error("V4-118 : objet fabriqué introuvable (déjà parti, ou dans un sac que l'appelant ne lit pas)", effect.fabrique);
    for (const entityId of tenants) fabriquees.set(entityId, [...(fabriquees.get(entityId) ?? []), effect.fabrique]);
  }
  for (const [entityId, ids] of fabriquees) {
    const ecrit = await modifierLeSac(supabase, { entityId, actorUserId: params.callerId, changer: (inv) => sansLesLignesFabriquees(inv, ids) });
    if (ecrit && "error" in ecrit) console.error("V4-118 : objet fabriqué resté au sac", entityId, ids, ecrit.error);
  }

  const resultat = partis.map(({ effect, reason }) => ({ bearer: effect.bearer, label: consumees.has(effect.instanceId) ? `${effect.label} (consumée)` : effect.label, reason }));
  const note = `Fin d'effet : ${resultat.map((r) => r.label).join(", ")}${soins.length > 0 ? `. ${soins.join(" ")}` : ""}${eclats.length > 0 ? `. ${eclats.join(" ; ")}` : ""}`;
  const sessionId = await getOrOpenSessionForCampaign(supabase, params.campaignId);

  // V4-195 (Hâte) : ce qui suit la fin d'un effet (la léthargie), posé sur le même porteur ; ses états s'ajoutent plus bas.
  // Le tour qui commence (s'il y en a un parmi les événements) dit si le porteur agit : son prochain tour est alors le suivant.
  const tourEnCours = params.events.find((ev): ev is Extract<ExpiryEvent, { kind: "turn_start" }> => ev.kind === "turn_start")?.actor ?? null;
  const aAjouter = new Map<string, Set<string>>();
  for (const { effect } of partis) {
    const suite = effetApresLaFin(effect, tourEnCours);
    if (!suite || !aMoi(effect)) continue;
    const row = effectToRow(suite, effect.ruleKey ?? effect.effectId);
    await insertFeatureEffect(supabase, {
      campaignId: params.campaignId,
      bearer: effect.bearer.startsWith("participant:") ? { participantId: effect.bearer.slice("participant:".length) } : { entityId: effect.bearer },
      label: row.label,
      sourceKey: row.source_key,
      modifiers: row.modifiers as unknown as Json,
      duration: row.duration as unknown as Json,
      payload: row.payload as unknown as Json,
    });
    if (suite.conditions.length > 0) aAjouter.set(effect.bearer, new Set([...(aAjouter.get(effect.bearer) ?? []), ...suite.conditions]));
  }

  for (const bearer of new Set([...aRetirer.keys(), ...aAjouter.keys()])) {
    const keys = aRetirer.get(bearer) ?? new Set<string>();
    const plus = [...(aAjouter.get(bearer) ?? [])];
    const sans = (liste: readonly string[]) => {
      const reste = liste.filter((c) => !keys.has(c) || plus.includes(c));
      return [...reste, ...plus.filter((c) => !reste.includes(c))];
    };
    if (bearer.startsWith("participant:")) {
      const p = participants.find((x) => `participant:${x.id}` === bearer);
      if (!p) continue;
      const avantEtats = Array.isArray(p.conditions) ? p.conditions.filter((c): c is string => typeof c === "string") : [];
      const apres = sans(avantEtats);
      if (apres.length === avantEtats.length && apres.every((c) => avantEtats.includes(c))) continue;
      if (gm) {
        const ligne = await updateCombatParticipant(supabase, p.id, { conditions: apres as unknown as Json });
        await journalParticipant(supabase, { combatId: p.combat_id, sessionId, before: p, after: ligne, note, actorUserId: params.callerId });
      } else {
        signes.push({ kind: "participant", id: p.id, conditions: apres });
      }
      continue;
    }
    // Une fiche : la sienne (ou le MJ) en direct ; un autre PJ par changement signé.
    const etat = await getEntityRuntimeState(supabase, bearer, params.campaignId);
    const apres = sans(etat.conditions);
    if (apres.length === etat.conditions.length && apres.every((c) => etat.conditions.includes(c))) continue;
    if (gm || bearer === params.ownEntityId) {
      await applyRuntimeStateChange(supabase, { entityId: bearer, campaignId: params.campaignId, patch: { conditions: apres }, note, sessionId, actor: gm ? "gm" : "player", actorUserId: params.callerId });
    } else {
      signes.push({ kind: "runtime", id: bearer, conditions: apres });
    }
  }
  if (signes.length > 0) await applySignedEngineChange(supabase, { campaignId: params.campaignId, changes: signes });

  // Le journal dit ce qui est parti, même quand aucun état n'a bougé (un modificateur, un jeton).
  if (sessionId) {
    await insertSessionEvent(supabase, {
      sessionId,
      seq: await nextEventSeq(supabase, sessionId),
      kind: "rule_application",
      actor: gm ? "gm" : "player",
      actorUserId: params.callerId,
      payload: { note, effects: resultat } as unknown as Json,
    });
  }
  return resultat;
}

/** Le retrait d'un état sur une instance, au journal du combat (même forme que `journalCombatEvent`) : « Annuler » le rend. */
async function journalParticipant(
  supabase: TypedClient,
  params: { combatId: string; sessionId: string | null; before: CombatParticipantRow; after: CombatParticipantRow; note: string; actorUserId: string }
): Promise<void> {
  if (!params.sessionId) return;
  await insertSessionEvent(supabase, {
    sessionId: params.sessionId,
    seq: await nextEventSeq(supabase, params.sessionId),
    kind: "combat",
    actor: "gm",
    actorUserId: params.actorUserId,
    payload: { combatId: params.combatId, target: "participant", targetId: params.before.id, before: params.before, after: params.after, note: params.note } as unknown as Json,
  });
}

/**
 * V4-247 (Duel forcé) — le personnage attaque ces créatures, ou les vise d'un sort : les effets qu'il a posés sur une
 * autre et qui finissent ainsi (`other: "not_bearer"`, « si vous attaquez un autre ennemi ») tombent. Un événement par
 * cible, chacune sous ses clés (`participant:<id>`, l'entité). Coût (QUOTAS) : son état de jeu (une ligne) ; rien de plus
 * s'il ne se concentre pas, sinon les effets du combat, par `expireFeatureEffects`.
 */
export async function expirerLesEffetsDeLaSource(
  supabase: TypedClient,
  params: {
    campaignId: string;
    callerId: string;
    callerIsGm?: boolean;
    entityId: string;
    gestes: readonly TriggerEvent[];
    /** Les clés des créatures visées (`participant:<id>`, `entity:<id>`). */
    cibles: readonly string[];
    combatId?: string | null;
    participants?: readonly CombatParticipantRow[];
    /** Se concentre-t-il ? Dit par l'appelant qui le sait déjà (l'état de jeu lu pour le sort) ; absent, lu ici. */
    concentre?: boolean;
  },
): Promise<ExpiredEffect[]> {
  const visees = [...new Set(params.cibles)].filter((c) => c !== params.entityId && c !== `entity:${params.entityId}`);
  if (visees.length === 0 || params.gestes.length === 0) return [];
  const concentre = params.concentre ?? (await getEntityRuntimeState(supabase, params.entityId, params.campaignId)).concentration !== null;
  if (!concentre) return [];
  // Les lignes du combat (le MJ les lit ; une joueuse passe les siennes, lues par une demande signée).
  const combatId = params.combatId !== undefined ? params.combatId : ((await getActiveCombatForCampaign(supabase, params.campaignId))?.id ?? null);
  const lignes = params.participants ?? (combatId && params.callerIsGm !== false ? await listCombatParticipants(supabase, combatId) : []);
  // « Un autre ennemi » : une ligne alliée (un compagnon soigné, un familier) ne compte pas.
  const cibles = visees.filter((c) => lignes.find((l) => `participant:${l.id}` === c)?.is_ally !== true);
  if (cibles.length === 0) return [];
  const formes = (cle: string): string[] => {
    const ligne = cle.startsWith("participant:") ? lignes.find((l) => `participant:${l.id}` === cle) : undefined;
    return [cle, ...(cle.startsWith("entity:") ? [cle.slice("entity:".length)] : []), ...(ligne?.entity_id ? [ligne.entity_id] : [])];
  };
  return expireFeatureEffects(supabase, {
    campaignId: params.campaignId,
    events: params.gestes.flatMap((event) => cibles.map((c) => ({ kind: "game_event" as const, event, subject: params.entityId, autre: formes(c) }))),
    callerId: params.callerId,
    ...(params.callerIsGm !== undefined ? { callerIsGm: params.callerIsGm } : {}),
    combatId,
    ...(lignes.length > 0 ? { participants: lignes } : {}),
    ownEntityId: params.entityId,
  });
}

/**
 * V4-133 (Fusion avec l'ombre) — le personnage vient d'attaquer ou de lancer
 * un sort : ses effets qui finissent sur ce geste tombent. Rien n'est lu ni
 * écrit s'il n'en porte aucun (`effetsQuiFinissentAuGeste`, sur les effets
 * déjà chargés avec sa fiche).
 */
export async function expirerApresGeste(
  supabase: TypedClient,
  params: {
    campaignId: string;
    callerId: string;
    callerIsGm?: boolean;
    entityId: string;
    effetsActifs: readonly ActiveDurableEffect[];
    gestes: readonly TriggerEvent[];
    /** V4-197 (Foulée d'ombre) : l'attaque du geste était au corps à corps. */
    melee?: boolean;
    combatId?: string | null;
    participants?: readonly CombatParticipantRow[];
  }
): Promise<ExpiredEffect[]> {
  if (!effetsQuiFinissentAuGeste(params.effetsActifs, params.entityId, params.gestes, params.melee === true)) return [];
  return expireFeatureEffects(supabase, {
    campaignId: params.campaignId,
    events: params.gestes.map((event) => ({ kind: "game_event" as const, event, subject: params.entityId, ...(params.melee ? { melee: true } : {}) })),
    callerId: params.callerId,
    ...(params.callerIsGm !== undefined ? { callerIsGm: params.callerIsGm } : {}),
    ...(params.combatId !== undefined ? { combatId: params.combatId } : {}),
    ...(params.participants ? { participants: params.participants } : {}),
    ownEntityId: params.entityId,
  });
}

/**
 * V4-133 (Fusion avec l'ombre, ADR 0161) — la créature de cette ligne vient
 * de payer une action, une action Bonus ou une Réaction : ses effets qui
 * finissent sur `action_taken` tombent. Une lecture des effets du porteur
 * (son entité pour un PJ, sa ligne pour le MJ) ; rien de plus s'il n'en porte
 * aucun, ce qui est le cas courant. `epargner` garde les effets que le geste
 * vient de poser (l'action qui pose l'effet ne le fait pas tomber).
 */
export async function finirApresUneAction(
  supabase: TypedClient,
  params: { campaignId: string; callerId: string; callerIsGm: boolean; ligne: Pick<CombatParticipantRow, "id" | "entity_id" | "combat_id">; epargner?: readonly string[]; participants?: readonly CombatParticipantRow[] }
): Promise<ExpiredEffect[]> {
  const entityId = params.ligne.entity_id;
  if (!entityId && !params.callerIsGm) return [];
  const rows = await listFeatureEffectsForBearers(supabase, {
    campaignId: params.campaignId,
    entityIds: entityId ? [entityId] : [],
    participantIds: params.callerIsGm ? [params.ligne.id] : [],
  });
  const concernes = rows.filter((row) => !epargne(row, params.epargner)).flatMap((row) => {
    const e = effectFromRow(row, bearerKey(row));
    return e ? [e] : [];
  });
  const sujet = concernes.find((e) => e.endsOn.some((f) => f.event === "action_taken" && f.subject === "bearer"))?.bearer;
  if (!sujet) return [];
  return expireFeatureEffects(supabase, {
    campaignId: params.campaignId,
    events: [{ kind: "game_event", event: "action_taken", subject: sujet }],
    callerId: params.callerId,
    callerIsGm: params.callerIsGm,
    combatId: params.ligne.combat_id,
    ...(params.participants ? { participants: params.participants } : {}),
    ...(entityId ? { ownEntityId: entityId } : {}),
    ...(params.epargner ? { epargner: params.epargner } : {}),
  });
}
