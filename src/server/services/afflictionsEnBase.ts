import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { ABILITIES, type Ability } from "@/src/core/rules/abilities";
import { effectFromRow, effectToRow, type ActiveDurableEffect } from "@/src/core/rules/durableEffects";
import { CLE_DU_MAL, avancerApresLesReposEnAttente, consequenceVide, contagionDuSrd, epuisementDesAfflictions, minuteDeJeu, propagationParContact, propagationParEmanation, type Avantage, type Consequence, type Jets, type MomentDAffliction } from "@/src/core/rules/afflictions";
import type { ResolvedEffect } from "@/src/core/rules/triggers";
import type { BonusDie } from "@/src/core/rules/sheet";
import { typeDeCreatureSrd } from "@/src/core/rules/targetRestriction";
import { epuisementDesEtats, marqueDEpuisement } from "@/src/core/rules/epuisement";
import { zStatBlockBlockData } from "@/src/core/schemas/rule-blocks";
import { zStatblockBlockData } from "@/src/core/schemas/blocks/statblock";
import { listBlocksByTypeForEntities } from "@/src/server/repos/blocks";
import { getRuleEntryForWorld } from "@/src/server/services/rules";
import { insertFeatureEffect, listFeatureEffectsForBearers, updateFeatureEffect } from "@/src/server/repos/activeEffects";
import { getActiveCombatForCampaign, listCombatParticipants, type CombatParticipantRow } from "@/src/server/repos/combats";
import { listCampaignCharacters } from "@/src/server/repos/campaigns";
import { listEntitiesByIds } from "@/src/server/repos/entities";
import { getCampaign } from "@/src/server/services/campaigns";
import { insertSessionEvent, nextEventSeq } from "@/src/server/repos/sessions";
import { getOrOpenSessionForCampaign } from "@/src/server/services/sessions";
import { getSceneState } from "@/src/server/repos/sceneStates";
import { avecLesSecrets, ecrireLeSecret } from "@/src/server/services/afflictionsSecretes";
import { expireFeatureEffects } from "@/src/server/services/effectExpiry";
import { targetSaveBonus } from "@/src/server/services/participantSave";
import { serverRng } from "@/src/server/services/rng";
import { dire, recevoir } from "@/src/server/services/recueilDesFaits";
import { ref } from "@/src/core/plume/fait";
import { applyRuntimeStateChange, getEntityRuntimeState } from "@/src/server/services/runtimeState";
import type { ApplyEffectsOutcome } from "@/src/server/services/targetedRoll";
import { lancerUnDeDeBonus } from "@/src/core/dice/roll";

type TypedClient = SupabaseClient<Database>;

/**
 * Ce que ce module emprunte au cœur d'application, passé par l'appelant :
 * `targetedRoll.ts` (les dégâts) ne peut pas être importé ici sans cycle
 * (ADR 0054) ; `afflictions.ts` fournit le moteur par défaut.
 */
export interface MoteurDesAfflictions {
  /** La fiche d'un PJ : son nom, ses PV maximum, sa vitesse, ses sauvegardes. `null` : introuvable. */
  fiche(supabase: TypedClient, entityId: string, campaignId: string): Promise<{ name: string; hpMax: number; speed: number; saves: Record<Ability, { mod: number; dice: readonly BonusDie[] }>; espece?: string } | null>;
  /** `applyResolvedEffects` (targetedRoll.ts). */
  appliquer(supabase: TypedClient, params: { campaignId: string; callerId: string; actor: { entityId: string; name: string; hpMax: number; speed: number } | null; scene: null; spend: null; effects: ResolvedEffect[]; note: string; fromEventId: null; combatId: string | null }): Promise<ApplyEffectsOutcome>;
}

/**
 * V4-94 — les afflictions (poisons, contagions, peur, grand stress) en base,
 * sans dépendre du cœur d'application (le moteur est passé : `MoteurDesAfflictions`).
 *
 * La DÉCISION est celle du noyau (`afflictions.ts`) ; ici, on lit les effets
 * des porteurs, on lance les dés (règle 8), on écrit ce que le noyau rend :
 * les lignes d'effets (posées, mises à jour, retirées avec leurs états), les
 * dégâts et les états par `applyResolvedEffects` (défenses, chute à 0 PV,
 * journal), l'Épuisement d'un PJ par son état de jeu. Appelé par le MJ ou par
 * le tour solo : écriture directe, jamais au nom d'un joueur de la table.
 *
 * Clés de porteur : celles des effets (ADR 0073) — un PJ par son entité, une
 * autre créature du combat par `participant:<id>`.
 */

export interface PorteurDAffliction {
  /** La clé de ses effets : l'entité d'un PJ, ou `participant:<id>`. */
  cle: string;
  nom: string;
  /** Un PJ (ou une fiche du wiki) : son entité. */
  entityId: string | null;
  /** Sa ligne du combat en cours, s'il y en a une. */
  participant: CombatParticipantRow | null;
  /** Un PJ de la campagne : ses sauvegardes viennent de sa fiche, son Épuisement de son état de jeu. */
  estPj: boolean;
}

type FicheDesAfflictions = NonNullable<Awaited<ReturnType<MoteurDesAfflictions["fiche"]>>>;

/** La fiche que lit le moteur, tirée d'un contexte de personnage (`resolveCharacterActionContext`), sans l'importer. */
export function ficheDesAfflictions(ctx: { entityName: string; speciesKey?: string; sheet: { hitPoints: { max: number }; speed: { value: number }; savingThrows: Record<Ability, { mod: number; dice: readonly BonusDie[] }> } }): FicheDesAfflictions {
  const saves = Object.fromEntries(ABILITIES.map((a) => [a, { mod: ctx.sheet.savingThrows[a].mod, dice: ctx.sheet.savingThrows[a].dice }])) as Record<Ability, { mod: number; dice: readonly BonusDie[] }>;
  return { name: ctx.entityName, hpMax: ctx.sheet.hitPoints.max, speed: ctx.sheet.speed.value, saves, ...(ctx.speciesKey ? { espece: ctx.speciesKey } : {}) };
}

/** Les porteurs d'une campagne : PJ (par entité) et lignes du combat en cours. Une lecture des personnages, une du combat. */
export async function porteursDeLaCampagne(supabase: TypedClient, campaignId: string): Promise<{ porteurs: PorteurDAffliction[]; combatId: string | null }> {
  const [personnages, combat] = await Promise.all([listCampaignCharacters(supabase, campaignId), getActiveCombatForCampaign(supabase, campaignId)]);
  const lignes = combat ? await listCombatParticipants(supabase, combat.id) : [];
  const pcs = personnages.filter((c) => c.is_pc);
  const fiches = pcs.length > 0 ? await listEntitiesByIds(supabase, pcs.map((c) => c.entity_id)) : [];
  const porteurs: PorteurDAffliction[] = pcs.map((c) => ({
    cle: c.entity_id,
    nom: lignes.find((l) => l.entity_id === c.entity_id)?.label ?? fiches.find((f) => f.id === c.entity_id)?.name ?? "Le personnage",
    entityId: c.entity_id,
    participant: lignes.find((l) => l.entity_id === c.entity_id) ?? null,
    estPj: true,
  }));
  for (const l of lignes) {
    if (l.entity_id && pcs.some((c) => c.entity_id === l.entity_id)) continue;
    porteurs.push({ cle: `participant:${l.id}`, nom: l.label, entityId: l.entity_id, participant: l, estPj: false });
  }
  return { porteurs, combatId: combat?.id ?? null };
}

/** Les effets qui durent de ces porteurs (une requête), sous leurs clés. */
export async function effetsDesPorteurs(supabase: TypedClient, campaignId: string, porteurs: readonly PorteurDAffliction[]): Promise<ActiveDurableEffect[]> {
  const entites = porteurs.filter((p) => p.estPj && p.entityId).map((p) => p.entityId as string);
  const lignes = porteurs.filter((p) => !p.estPj && p.participant).map((p) => p.participant!.id);
  const rows = await listFeatureEffectsForBearers(supabase, { campaignId, entityIds: entites, participantIds: lignes });
  return avecLesSecrets(
    supabase,
    rows.flatMap((row) => {
      const e = effectFromRow(row, row.entity_id ?? `participant:${row.combat_participant_id}`);
      return e ? [e] : [];
    }),
  );
}

/**
 * Le niveau d'Épuisement d'un porteur, que lit la lutte de la Peste des
 * égouts : l'état de jeu d'un PJ ; pour une autre créature du combat, qui n'a
 * pas d'état de jeu, les niveaux que ses contagions lui ont donnés (tenus sur
 * l'affliction elle-même).
 */
export async function epuisementDuPorteur(supabase: TypedClient, p: { campaignId: string; porteur: PorteurDAffliction; effets: readonly ActiveDurableEffect[] }): Promise<number> {
  if (p.porteur.estPj && p.porteur.entityId) return (await getEntityRuntimeState(supabase, p.porteur.entityId, p.campaignId)).exhaustion ?? 0;
  return epuisementDeLaCreature(p.porteur, p.effets);
}

/**
 * Une créature du combat : la marque de sa ligne fait foi (maladies et corrections du MJ) ; une ligne
 * marquée avant que la marque existe se rabat sur ce que ses contagions tiennent.
 */
function epuisementDeLaCreature(porteur: PorteurDAffliction, effets: readonly ActiveDurableEffect[]): number {
  const marque = porteur.participant ? epuisementDesEtats(porteur.participant.conditions as readonly unknown[] | null) : 0;
  return Math.max(marque, epuisementDesAfflictions(effets, porteur.cle));
}

/**
 * Ce qu'une contagion regarde avant de prendre (V4-94) : le type de la
 * créature et son espèce. Un PJ est humanoïde (toutes les espèces du SRD le
 * sont), son espèce vient de sa fiche ; une créature du combat, de son bloc
 * de stats (« Humanoïde (gnome) »). `null` : on ne sait pas, la règle ne
 * refuse pas. Lu seulement quand une contagion est en jeu.
 */
export async function natureDuPorteur(supabase: TypedClient, p: { campaignId: string; worldId: string; porteur: PorteurDAffliction; moteur: MoteurDesAfflictions }): Promise<{ typeDeCreature: string | null; espece: string | null }> {
  if (p.porteur.estPj && p.porteur.entityId) {
    const fiche = await p.moteur.fiche(supabase, p.porteur.entityId, p.campaignId);
    return { typeDeCreature: "humanoid", espece: fiche?.espece ?? null };
  }
  const ligne = p.porteur.participant;
  let brut: string | null = null;
  if (ligne?.rule_key) {
    const entry = await getRuleEntryForWorld(supabase, p.worldId, ligne.rule_key, "fr");
    const stat = zStatBlockBlockData.safeParse(entry?.blocks.find((b) => b.blockType === "stat_block")?.data);
    if (stat.success) brut = stat.data.creature_type;
  } else if (p.porteur.entityId) {
    const [bloc] = await listBlocksByTypeForEntities(supabase, [p.porteur.entityId], "statblock");
    const lu = bloc ? zStatblockBlockData.safeParse(bloc.data) : null;
    if (lu?.success) brut = lu.data.creature_type;
  }
  if (!brut) return { typeDeCreature: null, espece: null };
  const entre = /\(([^)]+)\)/.exec(brut)?.[1];
  return { typeDeCreature: typeDeCreatureSrd(brut), espece: entre?.trim() || null };
}

/**
 * Les dés d'un porteur, lancés par le serveur : son bonus de sauvegarde (fiche
 * d'un PJ, bloc de stats d'une créature), lu d'avance pour les six
 * caractéristiques, et ses dés de bonus (Bénédiction).
 */
export async function jetsDuPorteur(supabase: TypedClient, p: { campaignId: string; worldId: string; porteur: PorteurDAffliction; moteur: MoteurDesAfflictions }): Promise<Jets> {
  const bonus: Partial<Record<Ability, { bonus: number; dice: readonly BonusDie[] }>> = {};
  if (p.porteur.estPj && p.porteur.entityId && !p.porteur.participant) {
    const fiche = await p.moteur.fiche(supabase, p.porteur.entityId, p.campaignId);
    for (const a of ABILITIES) if (fiche) bonus[a] = { bonus: fiche.saves[a].mod, dice: fiche.saves[a].dice };
  } else if (p.porteur.participant) {
    const lus = await Promise.all(
      ABILITIES.map((a) => targetSaveBonus(supabase, { target: p.porteur.participant!, isPc: p.porteur.estPj, ability: a, campaignId: p.campaignId, worldId: p.worldId, locale: "fr" })),
    );
    ABILITIES.forEach((a, i) => (bonus[a] = { bonus: lus[i]!.bonus, dice: lus[i]!.dice }));
  }
  const d20 = () => serverRng.nextInt(20) + 1;
  return {
    sauvegarde(carac, avantage: Avantage) {
      const b = bonus[carac] ?? { bonus: 0, dice: [] };
      const a = d20();
      const deux = avantage === "normal" ? a : avantage === "advantage" ? Math.max(a, d20()) : Math.min(a, d20());
      let des = 0;
      for (const d of b.dice) des += lancerUnDeDeBonus(d, serverRng).total;
      return deux + b.bonus + des;
    },
    de: (faces) => serverRng.nextInt(faces) + 1,
  };
}

/** Les dés de plusieurs porteurs, chacun les siens. */
export async function jetsDesPorteurs(supabase: TypedClient, p: { campaignId: string; worldId: string; porteurs: readonly PorteurDAffliction[]; moteur: MoteurDesAfflictions }): Promise<Map<string, Jets>> {
  const paires = await Promise.all(p.porteurs.map(async (porteur) => [porteur.cle, await jetsDuPorteur(supabase, { campaignId: p.campaignId, worldId: p.worldId, porteur, moteur: p.moteur })] as const));
  return new Map(paires);
}

/**
 * Écrit une conséquence du noyau. `avant` : les effets lus avant la décision
 * (pour les états qui changent sur un effet mis à jour). Rend les faits, en mots.
 */
export async function jouerLaConsequence(
  supabase: TypedClient,
  p: { campaignId: string; callerId: string; combatId: string | null; porteurs: readonly PorteurDAffliction[]; consequence: Consequence; avant: readonly ActiveDurableEffect[]; note: string; moteur: MoteurDesAfflictions },
): Promise<string[]> {
  const c = p.consequence;
  const porteurDe = (cle: string) => p.porteurs.find((x) => x.cle === cle) ?? null;
  // La clé que lit `applyResolvedEffects` : la ligne du combat d'un PJ qui se bat, sinon son entité.
  const quiDe = (cle: string) => {
    const x = porteurDe(cle);
    return x?.participant ? `participant:${x.participant.id}` : cle;
  };

  for (const e of c.poser) {
    const x = porteurDe(e.bearer);
    if (!x) continue;
    const ligne = effectToRow(e, e.ruleKey ?? "affliction");
    const row = await insertFeatureEffect(supabase, {
      campaignId: p.campaignId,
      bearer: x.estPj && x.entityId ? { entityId: x.entityId } : { participantId: x.participant!.id },
      label: ligne.label,
      sourceKey: ligne.source_key,
      modifiers: ligne.modifiers as unknown as Json,
      duration: ligne.duration as unknown as Json,
      payload: ligne.payload as unknown as Json,
    });
    await ecrireLeSecret(supabase, { effectId: row.id, campaignId: p.campaignId, effet: e });
  }
  const resolus: ResolvedEffect[] = [];
  for (const e of c.remplacer) {
    const ligne = effectToRow(e, e.ruleKey ?? "affliction");
    const vieux = p.avant.find((a) => a.instanceId === e.instanceId);
    // V4-218 : une dépendance change de nom et de poids quand le manque vient ou s'en va.
    const vue = vieux && (vieux.label !== e.label || vieux.modifiers !== e.modifiers) ? { label: ligne.label, modifiers: ligne.modifiers as unknown as Json } : {};
    await updateFeatureEffect(supabase, e.instanceId, { duration: ligne.duration as unknown as Json, payload: ligne.payload as unknown as Json, ...vue });
    await ecrireLeSecret(supabase, { effectId: e.instanceId, campaignId: p.campaignId, effet: e });
    for (const k of vieux?.conditions ?? []) if (!e.conditions.includes(k)) resolus.push({ action: "remove_condition", who: quiDe(e.bearer), key: k });
    for (const k of e.conditions) if (!(vieux?.conditions ?? []).includes(k)) resolus.push({ action: "apply_condition", who: quiDe(e.bearer), key: k });
  }
  for (const e of c.poser) for (const k of e.conditions) resolus.push({ action: "apply_condition", who: quiDe(e.bearer), key: k });
  for (const d of c.degats) resolus.push({ action: "deal_damage", who: quiDe(d.porteur), amount: d.montant, damage_type: d.type });

  // L'Épuisement d'une créature du combat : sa ligne en porte la marque, que ses jets lisent (V4-94).
  const parPorteur = new Map<string, number>();
  for (const x of c.epuisement) parPorteur.set(x.porteur, (parPorteur.get(x.porteur) ?? 0) + x.niveaux);
  for (const [cle, niveaux] of parPorteur) {
    const x = porteurDe(cle);
    if (!niveaux || !x || (x.estPj && x.entityId) || !x.participant) continue;
    const avant = epuisementDeLaCreature(x, p.avant);
    const vieille = marqueDEpuisement(avant);
    const neuve = marqueDEpuisement(avant + niveaux);
    if (vieille === neuve) continue;
    if (vieille) resolus.push({ action: "remove_condition", who: quiDe(cle), key: vieille });
    if (neuve) resolus.push({ action: "apply_condition", who: quiDe(cle), key: neuve });
  }

  if (c.retirer.length > 0) {
    await expireFeatureEffects(supabase, { campaignId: p.campaignId, events: [{ kind: "ended", effectInstanceIds: c.retirer }], callerId: p.callerId, callerIsGm: true, combatId: p.combatId });
  }

  // Les dégâts et les états : en combat, tous d'un coup sur les lignes ; hors combat, PJ par PJ.
  const parActeur = new Map<string, ResolvedEffect[]>();
  for (const r of resolus) {
    const who = "who" in r ? r.who : "";
    const cle = who.startsWith("participant:") ? "combat" : who;
    parActeur.set(cle, [...(parActeur.get(cle) ?? []), r]);
  }
  for (const [cle, effets] of parActeur) {
    let acteur: { entityId: string; name: string; hpMax: number; speed: number } | null = null;
    if (cle !== "combat") {
      const fiche = await p.moteur.fiche(supabase, cle, p.campaignId);
      if (!fiche) continue;
      acteur = { entityId: cle, name: fiche.name, hpMax: fiche.hpMax, speed: fiche.speed };
    }
    await p.moteur.appliquer(supabase, { campaignId: p.campaignId, callerId: p.callerId, actor: acteur, scene: null, spend: null, effects: effets, note: p.note, fromEventId: null, combatId: cle === "combat" ? p.combatId : null });
  }

  // L'Épuisement d'un PJ : son état de jeu, borné de 0 à 6. Une créature du combat le tient sur sa contagion (et sa marque, plus haut).
  const faits = [...c.faits];
  recevoir(c.types);
  for (const [cle, niveaux] of parPorteur) {
    const x = porteurDe(cle);
    if (!niveaux || !x) continue;
    if (!x.estPj || !x.entityId) {
      // Pas d'état de jeu : le niveau vit sur la contagion qui l'a donné (`affliction.epuisement`), le moteur le relit de là.
      const apres = Math.max(0, Math.min(6, epuisementDeLaCreature(x, p.avant) + niveaux));
      faits.push(dire({ sorte: "epuisement_actuel", acteur: ref(x.cle, x.nom), mesures: { epuisement: apres } }));
      continue;
    }
    const etat = await getEntityRuntimeState(supabase, x.entityId, p.campaignId);
    const exhaustion = Math.max(0, Math.min(6, (etat.exhaustion ?? 0) + niveaux));
    await applyRuntimeStateChange(supabase, { entityId: x.entityId, campaignId: p.campaignId, patch: { exhaustion }, note: p.note, actor: "system", actorUserId: p.callerId });
  }
  // Le journal : les jets et ce qu'ils décident, en mots (un mal ignoré, sans son nom).
  if (faits.length > 0) {
    const sessionId = await getOrOpenSessionForCampaign(supabase, p.campaignId);
    if (sessionId) {
      await insertSessionEvent(supabase, { sessionId, seq: await nextEventSeq(supabase, sessionId), kind: "rule_application", actor: "gm", actorUserId: p.callerId, payload: { note: `${p.note} : ${faits.join(" ")}` } as unknown as Json });
    }
  }
  return faits;
}

/**
 * Fait avancer les afflictions d'une campagne face à un moment du jeu (le
 * temps du solo, une bascule de tour, des dégâts, un repos, un remède) :
 * lit, décide, écrit. Ne coûte qu'une lecture d'effets quand personne n'a
 * d'affliction. `seulement` : les porteurs concernés (le PJ du solo).
 */
export async function avancerLesAfflictionsEnBase(
  supabase: TypedClient,
  p: { campaignId: string; callerId: string; moment: MomentDAffliction; seulement?: readonly string[]; note?: string; moteur: MoteurDesAfflictions },
): Promise<string[]> {
  const campagne = await getCampaign(supabase, p.campaignId);
  if (!campagne) return [];
  const { porteurs: tous, combatId } = await porteursDeLaCampagne(supabase, p.campaignId);
  const porteurs = p.seulement ? tous.filter((x) => p.seulement!.includes(x.cle)) : tous;
  const effets = await effetsDesPorteurs(supabase, p.campaignId, porteurs);
  const concernes = porteurs.filter((x) => effets.some((e) => e.bearer === x.cle && e.affliction));
  if (concernes.length === 0) return [];
  const jets = await jetsDesPorteurs(supabase, { campaignId: p.campaignId, worldId: campagne.worldId, porteurs: concernes, moteur: p.moteur });
  let c = consequenceVide();
  for (const x of concernes) {
    const siens = effets.filter((e) => e.bearer === x.cle);
    const niveau = await epuisementDuPorteur(supabase, { campaignId: p.campaignId, porteur: x, effets: siens });
    // Les Repos longs notés par la personne qui joue sur un mal caché passent d'abord (lus ici avec le secret).
    const r = avancerApresLesReposEnAttente(siens, p.moment, x.cle, jets.get(x.cle)!, {
      qui: () => x.nom,
      epuisement: () => niveau,
    });
    c = { ...c, degats: [...c.degats, ...r.degats], epuisement: [...c.epuisement, ...r.epuisement], poser: [...c.poser, ...r.poser], remplacer: [...c.remplacer, ...r.remplacer], retirer: [...c.retirer, ...r.retirer], faits: [...c.faits, ...r.faits], types: [...c.types, ...r.types] };
  }
  if (c.faits.length === 0 && c.poser.length === 0 && c.remplacer.length === 0 && c.retirer.length === 0) return [];
  return jouerLaConsequence(supabase, { campaignId: p.campaignId, callerId: p.callerId, combatId, porteurs: concernes, consequence: c, avant: effets, note: p.note ?? "Afflictions (V4-94)", moteur: p.moteur });
}

/**
 * Des dégâts viennent d'être subis : le dormeur d'un poison se réveille, la
 * Fièvre rieuse déclenche sa crise. Une seule lecture (les effets des blessés)
 * quand aucun ne porte d'affliction qui réagit aux dégâts. Au MJ ou en solo.
 */
export async function afflictionsAuxDegats(
  supabase: TypedClient,
  p: { campaignId: string; callerId: string; participants: readonly CombatParticipantRow[]; pcEntityIds: ReadonlySet<string>; blesses: readonly { who: string; type: string | null }[]; round: number | null; maintenant: number; moteur: MoteurDesAfflictions },
): Promise<string[]> {
  // La clé des effets : un PJ par son entité, même quand le coup vise sa ligne.
  const cleDesEffets = (who: string) => {
    const ligne = p.participants.find((l) => `participant:${l.id}` === who);
    return ligne?.entity_id && p.pcEntityIds.has(ligne.entity_id) ? ligne.entity_id : who;
  };
  const blesses = p.blesses.map((b) => ({ cle: cleDesEffets(b.who), type: b.type ?? "" }));
  const entites = blesses.filter((b) => !b.cle.startsWith("participant:")).map((b) => b.cle);
  const lignes = blesses.filter((b) => b.cle.startsWith("participant:")).map((b) => b.cle.slice("participant:".length));
  const rows = await listFeatureEffectsForBearers(supabase, { campaignId: p.campaignId, entityIds: [...new Set(entites)], participantIds: [...new Set(lignes)] });
  const reagit = rows.some((r) => {
    const a = (r.payload as { affliction?: { cle?: string; ignore?: boolean; famille?: string; reveil?: unknown; epuisement?: number } } | null)?.affliction;
    // Un mal déguisé ne dit rien de lui : on lit son secret pour savoir.
    return a !== undefined && (a.cle === CLE_DU_MAL || (a.famille === "poison" && a.reveil !== undefined) || (a.famille === "contagion" && (a.epuisement ?? 0) > 0));
  });
  if (!reagit) return [];
  const faits: string[] = [];
  for (const b of blesses) {
    faits.push(
      ...(await avancerLesAfflictionsEnBase(supabase, {
        campaignId: p.campaignId,
        callerId: p.callerId,
        moment: { kind: "degats", porteur: b.cle, type: b.type, maintenant: p.maintenant, round: p.round },
        seulement: [b.cle],
        moteur: p.moteur,
      })),
    );
  }
  return faits;
}

/**
 * Le début du tour d'une créature : le JS des Fumées d'othur. Une lecture (ses
 * effets) quand elle n'a aucune affliction qui se refait au début du tour.
 */
export async function afflictionsAuDebutDuTour(supabase: TypedClient, p: { campaignId: string; callerId: string; entityId: string | null; participantId: string | null; moteur: MoteurDesAfflictions }): Promise<string[]> {
  const rows = await listFeatureEffectsForBearers(supabase, { campaignId: p.campaignId, entityIds: p.entityId ? [p.entityId] : [], participantIds: p.participantId ? [p.participantId] : [] });
  const dus = rows.some((r) => {
    const a = (r.payload as { affliction?: { cle?: string; repetition?: { quand?: string } } } | null)?.affliction;
    return a?.cle === CLE_DU_MAL || a?.repetition?.quand === "debut_tour";
  });
  if (!dus) return [];
  const cle = p.entityId && rows.some((r) => r.entity_id === p.entityId) ? p.entityId : `participant:${p.participantId}`;
  return avancerLesAfflictionsEnBase(supabase, { campaignId: p.campaignId, callerId: p.callerId, moment: { kind: "debut_tour", acteur: cle }, seulement: [cle], note: "Début du tour : poison", moteur: p.moteur });
}

/** Les contagions de ces lignes d'effets qui se propagent par ce déclencheur : de quoi décider sans rien lire de plus. */
/**
 * Une seule lecture avant tout le passage des PNJ du solo : quelqu'un du combat
 * porte-t-il une contagion qui se propage par émanation ? Sinon, aucun tour
 * de PNJ n'en relit rien (V4-94).
 */
export async function emanationEnJeu(supabase: TypedClient, p: { campaignId: string; lignes: readonly CombatParticipantRow[] }): Promise<boolean> {
  const rows = await listFeatureEffectsForBearers(supabase, {
    campaignId: p.campaignId,
    entityIds: [...new Set(p.lignes.flatMap((l) => (l.entity_id ? [l.entity_id] : [])))],
    participantIds: p.lignes.map((l) => l.id),
  });
  return propagationEnVue(rows, "emanation_debut_tour", () => false);
}

function propagationEnVue(rows: readonly { payload: unknown; entity_id: string | null; combat_participant_id: string | null }[], declencheur: "emanation_debut_tour" | "contact_peau", sauf: (cle: string) => boolean): boolean {
  return rows.some((r) => {
    const a = (r.payload as { affliction?: { famille?: string; cle?: string } } | null)?.affliction;
    if (a?.famille !== "contagion" || !a.cle) return false;
    const cle = r.entity_id ?? `participant:${r.combat_participant_id}`;
    return !sauf(cle) && (a.cle === CLE_DU_MAL || contagionDuSrd(a.cle)?.propagation?.declencheur === declencheur);
  });
}

/**
 * Le début du tour d'une créature du combat : un malade de Fièvre rieuse qui
 * la tient dans son émanation lui fait faire le jet de la règle (V4-94). Une
 * lecture d'effets (et celle des lignes si l'appelant ne les a pas) quand
 * personne n'a de contagion qui se propage ainsi.
 */
export async function propagationAuDebutDuTour(
  supabase: TypedClient,
  p: {
    campaignId: string;
    callerId: string;
    combatId: string;
    entrantId: string;
    lignes?: readonly CombatParticipantRow[];
    /** Les positions tenues en mémoire par le tour des PNJ du solo, plus fraîches que la base. */
    positions?: Readonly<Record<string, { x: number; y: number }>>;
    moteur: MoteurDesAfflictions;
  },
): Promise<string[]> {
  const lignes = p.lignes ?? (await listCombatParticipants(supabase, p.combatId));
  const ou = (l: CombatParticipantRow) => p.positions?.[l.id] ?? (l.pos_x !== null && l.pos_y !== null ? { x: Number(l.pos_x), y: Number(l.pos_y) } : null);
  const entrant = lignes.find((l) => l.id === p.entrantId);
  if (!entrant || !ou(entrant)) return [];
  const rows = await listFeatureEffectsForBearers(supabase, {
    campaignId: p.campaignId,
    entityIds: [...new Set(lignes.flatMap((l) => (l.entity_id ? [l.entity_id] : [])))],
    participantIds: lignes.map((l) => l.id),
  });
  const cleDeLEntrant = (cle: string) => cle === `participant:${entrant.id}` || (entrant.entity_id !== null && cle === entrant.entity_id);
  if (!propagationEnVue(rows, "emanation_debut_tour", cleDeLEntrant)) return [];

  const campagne = await getCampaign(supabase, p.campaignId);
  if (!campagne) return [];
  const [{ porteurs, combatId }, scene] = await Promise.all([porteursDeLaCampagne(supabase, p.campaignId), getSceneState(supabase, p.campaignId)]);
  const effets = await effetsDesPorteurs(supabase, p.campaignId, porteurs);
  const lui = porteurs.find((x) => x.participant?.id === entrant.id);
  if (!lui) return [];
  const [jets, nature] = await Promise.all([
    jetsDuPorteur(supabase, { campaignId: p.campaignId, worldId: campagne.worldId, porteur: lui, moteur: p.moteur }),
    natureDuPorteur(supabase, { campaignId: p.campaignId, worldId: campagne.worldId, porteur: lui, moteur: p.moteur }),
  ]);
  // Seule l'entrante fait un jet : sa nature est lue, celle des autres ne sert pas.
  const creatures = porteurs.flatMap((x) =>
    x.participant ? [{ cle: x.cle, qui: x.nom, ...(x.cle === lui.cle ? nature : { typeDeCreature: null, espece: null }), position: ou(x.participant) }] : [],
  );
  const c = propagationParEmanation(effets, creatures, lui.cle, scene ? minuteDeJeu(scene.time) : 0, jets);
  if (c.faits.length === 0 && c.poser.length === 0) return [];
  return jouerLaConsequence(supabase, { campaignId: p.campaignId, callerId: p.callerId, combatId, porteurs, consequence: c, avant: effets, note: "Contagion qui se propage", moteur: p.moteur });
}

/**
 * Deux créatures du combat se touchent peau contre peau (une empoignade) : la
 * Pourriture oculaire passe dans les deux sens, chacune avec son jet (V4-94,
 * choix noté : l'empoignade vaut contact). Une lecture d'effets quand aucune
 * des deux n'a de contagion qui passe ainsi.
 */
export async function propagationAuContact(
  supabase: TypedClient,
  p: { campaignId: string; callerId: string; a: CombatParticipantRow; b: CombatParticipantRow; moteur: MoteurDesAfflictions },
): Promise<string[]> {
  const deux = [p.a, p.b];
  const rows = await listFeatureEffectsForBearers(supabase, { campaignId: p.campaignId, entityIds: deux.flatMap((l) => (l.entity_id ? [l.entity_id] : [])), participantIds: deux.map((l) => l.id) });
  if (!propagationEnVue(rows, "contact_peau", () => false)) return [];
  const campagne = await getCampaign(supabase, p.campaignId);
  if (!campagne) return [];
  const [{ porteurs, combatId }, scene] = await Promise.all([porteursDeLaCampagne(supabase, p.campaignId), getSceneState(supabase, p.campaignId)]);
  const effets = await effetsDesPorteurs(supabase, p.campaignId, porteurs);
  const x = porteurs.find((q) => q.participant?.id === p.a.id);
  const y = porteurs.find((q) => q.participant?.id === p.b.id);
  if (!x || !y) return [];
  const maintenant = scene ? minuteDeJeu(scene.time) : 0;
  const [jets, natureX, natureY] = await Promise.all([
    jetsDesPorteurs(supabase, { campaignId: p.campaignId, worldId: campagne.worldId, porteurs: [x, y], moteur: p.moteur }),
    natureDuPorteur(supabase, { campaignId: p.campaignId, worldId: campagne.worldId, porteur: x, moteur: p.moteur }),
    natureDuPorteur(supabase, { campaignId: p.campaignId, worldId: campagne.worldId, porteur: y, moteur: p.moteur }),
  ]);
  const versY = propagationParContact(effets, { cle: y.cle, qui: y.nom, ...natureY }, x.cle, maintenant, jets.get(y.cle)!);
  const versX = propagationParContact(effets, { cle: x.cle, qui: x.nom, ...natureX }, y.cle, maintenant, jets.get(x.cle)!);
  const c = { ...versY, poser: [...versY.poser, ...versX.poser], faits: [...versY.faits, ...versX.faits], types: [...versY.types, ...versX.types] };
  if (c.faits.length === 0 && c.poser.length === 0) return [];
  return jouerLaConsequence(supabase, { campaignId: p.campaignId, callerId: p.callerId, combatId, porteurs: [x, y], consequence: c, avant: effets, note: "Contagion au contact", moteur: p.moteur });
}
