import "server-only";
import { estUnOrdreDeDeplacement, ORDRE_DE_DEPLACEMENT, poserReplacementSurOrdre } from "@/src/core/rules/ordreALAllie";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import { distance, feetToPlanMetres, type Point } from "@/src/core/rules/geometry";
import type { Perceiver } from "@/src/core/rules/perception";
import { choixExaltants, voitLEnnemi, type ChoixExaltants } from "@/src/core/rules/deplacementExaltant";
import { cleDOffre, poserOffreDeReaction, retirerOffreDeReaction } from "@/src/core/rules/reactionsAuxEvenements";
import { reactionLibreCeRound } from "@/src/core/rules/opportunite";
import { turnStamp, turnUsageOf } from "@/src/core/rules/rollWindow";
import { estNeutralise } from "@/src/core/rules/roublard";
import { vitesseDeDeplacement, vitessesDe, vitessesDeLaPhrase } from "@/src/core/rules/vitessesCreature";
import { zStatblockBlockData } from "@/src/core/schemas/blocks/statblock";
import type { Activation } from "@/src/core/schemas/rule-blocks/playable";
import { listBlocksByTypeForEntities } from "@/src/server/repos/blocks";
import { updateCombatParticipant, type CombatParticipantRow, type CombatRow } from "@/src/server/repos/combats";
import { resolveCharacterActionContext, type CharacterActionContext } from "@/src/server/services/characterActions";
import { applySignedEngineChange } from "@/src/server/services/engineSigning";
import { prendreOffre, proposerOpportunitesALaTable } from "@/src/server/services/opportunitesTable";
import { reactionsDuPj } from "@/src/server/services/reactionsDuPj";
import { applyRuntimeStateChange, getEntityRuntimeState } from "@/src/server/services/runtimeState";
import { getParticipantCharacteristics } from "@/src/server/services/combats";
import { getOrOpenSessionForCampaign } from "@/src/server/services/sessions";
import { lireObstacles } from "@/src/server/services/obstaclesDuCombat";
import type { DeSaisi } from "@/src/core/dice/deLaTable";
import { jetAuPassageDuPj } from "@/src/server/services/jetDuPjEnReaction";
import { applyResolvedEffects } from "@/src/server/services/targetedRoll";

type TypedClient = SupabaseClient<Database>;

const pos = (l: CombatParticipantRow): Point | null => (l.pos_x === null || l.pos_y === null ? null : { x: Number(l.pos_x), y: Number(l.pos_y) });
const etatsDe = (l: CombatParticipantRow): string[] => (Array.isArray(l.conditions) ? l.conditions.filter((c): c is string => typeof c === "string") : []);
const debout = (l: CombatParticipantRow) => (l.hp_current ?? 1) > 0 && !estNeutralise(Array.isArray(l.conditions) ? l.conditions.filter((c): c is string => typeof c === "string") : []);

/** L'activation de réaction de la fiche qui se déplace (`half_move`) sur la fin du tour d'un ennemi. */
export function activationDeDanse(ctx: CharacterActionContext, regle: string): Activation | null {
  // V4-197 (Manœuvre tactique, esquisse A) : l'ordre de se replacer joue la danse de celui qui le reçoit, seul
  // (moitié de sa Vitesse, sans attaque d'Opportunité de l'ennemi), sans coût ni règle sur sa fiche.
  if (estUnOrdreDeDeplacement(regle)) return ORDRE_DE_SE_REPLACER;
  const f = ctx.sheet.features.find((x) => x.key === regle);
  return f?.activation?.activations.find((a) => a.trigger?.on === "event" && a.trigger.event === "turn_ended" && (a.event_operations ?? []).some((o) => o.op === "half_move")) ?? null;
}

/** V4-197 : la danse d'un ordre de se replacer : personne d'autre ne suit (un rayon de 1 cm). */
const ORDRE_DE_SE_REPLACER: Activation = {
  id: ORDRE_DE_DEPLACEMENT,
  label: { fr: "Se replacer sur ordre", en: "Reposition on command" },
  cost: { action: "reaction", resources: [] },
  targets: { kind: "self" },
  effects: [],
  variants: null,
  event_operations: [{ op: "half_move", allies_within_m: 0.01 }],
};

/**
 * V4-197 (Déplacement exaltant, esquisse B) — à la table, un ennemi vient de finir son tour : chaque personnage à
 * portée de son déclencheur (1,50 m sur le plan) qui a une réaction `half_move` payable reçoit l'offre sous SA ligne
 * (`reaction:<règle>:<ennemi>`, datée du tour qui commence). Sans plan, rien : la danse se joue sur les jetons.
 *
 * Coût (QUOTAS) : rien sans personnage posé au contact de l'ennemi qui sort ; sinon sa fiche et son état de jeu,
 * une écriture de sa ligne s'il a la réaction.
 */
export async function offrirLesDansesDeFinDeTour(
  supabase: TypedClient,
  p: { campaignId: string; combat: CombatRow; lignes: readonly CombatParticipantRow[]; sortant: CombatParticipantRow; pcEntityIds: ReadonlySet<string>; locale: Locale },
): Promise<string[]> {
  if (p.combat.status !== "running") return [];
  const estPj = (l: CombatParticipantRow) => l.entity_id !== null && p.pcEntityIds.has(l.entity_id);
  if (p.sortant.is_ally || estPj(p.sortant)) return [];
  const la = pos(p.sortant);
  if (!la) return [];
  const faits: string[] = [];
  for (const l of p.lignes) {
    const ici = pos(l);
    if (!estPj(l) || !ici || !debout(l) || distance(ici, la) > 1.5 + 1e-9) continue;
    const ctx = await resolveCharacterActionContext(supabase, l.entity_id!, p.campaignId, p.locale);
    if (!ctx || !voitLEnnemi(etatsDe(l), etatsDe(p.sortant), sensDeLaFiche(ctx))) continue;
    const offres = (await reactionsDuPj(supabase, { ctx, campaignId: p.campaignId, combat: p.combat, ligne: l, evenement: { event: "turn_ended", relation: "enemy", distanceM: distance(ici, la) } })).filter((o) =>
      (o.activation.event_operations ?? []).some((op) => op.op === "half_move"),
    );
    const offre = offres[0];
    if (!offre) continue;
    const usage = poserOffreDeReaction(turnUsageOf(l.turn_usage), { regle: offre.regle, sourceId: p.sortant.id }, turnStamp(p.combat.round, p.combat.turn_index));
    await updateCombatParticipant(supabase, l.id, { turnUsage: usage as unknown as Json });
    faits.push(`${l.label} peut danser loin de ${p.sortant.label} (${offre.label}).`);
  }
  return faits;
}

/** Les sens particuliers d'une fiche (mètres), pour « un ennemi que vous voyez ». */
export function sensDeLaFiche(ctx: Pick<CharacterActionContext, "sheet">): Perceiver["senses"] {
  return Object.fromEntries(Object.entries(ctx.sheet.senses).flatMap(([k, v]) => (v && v.value > 0 ? [[k, v.value]] : [])));
}

/** La moitié de la Vitesse d'un allié de la table : sa fiche (un PJ), ou la fiche de créature de son entité. */
async function demiVitesseDeLAllie(supabase: TypedClient, l: CombatParticipantRow, campaignId: string, pcEntityIds: ReadonlySet<string>, locale: Locale): Promise<number | null> {
  // V4-197 : une créature du catalogue (sans fiche d'entité) suit à la moitié de la Vitesse de sa fiche de règle.
  if (!l.entity_id) {
    if (l.source_kind !== "statblock") return null;
    const car = await getParticipantCharacteristics(supabase, { participant: l, campaignId, locale });
    return car.kind === "monster" ? Math.floor((vitesseDeDeplacement(vitessesDe(car.statBlock.speed)) / 2) * 10) / 10 : null;
  }
  if (pcEntityIds.has(l.entity_id)) {
    const ctx = await resolveCharacterActionContext(supabase, l.entity_id, campaignId, locale);
    return ctx ? Math.floor((feetToPlanMetres(ctx.sheet.speed.value) / 2) * 10) / 10 : null;
  }
  const [bloc] = await listBlocksByTypeForEntities(supabase, [l.entity_id], "statblock");
  const fiche = bloc ? zStatblockBlockData.safeParse(bloc.data) : null;
  if (!fiche?.success || !fiche.data.speed) return null;
  return Math.floor((vitesseDeDeplacement(vitessesDeLaPhrase(fiche.data.speed)) / 2) * 10) / 10;
}

/**
 * Les places offertes : le barde (moitié de sa Vitesse) et chaque allié à la portée de l'opération, debout, sa
 * réaction encore libre ce round, sur un plan ouvert autour des jetons (la table n'a pas de murs).
 * Coût : les obstacles du combat (une lecture) et les fiches des alliés à portée (une par allié).
 */
export async function placesDeLaDanse(
  supabase: TypedClient,
  p: { campaignId: string; combat: CombatRow; lignes: readonly CombatParticipantRow[]; reacteur: CombatParticipantRow; source: CombatParticipantRow; ctx: CharacterActionContext; activation: Activation; pcEntityIds: ReadonlySet<string>; locale: Locale },
): Promise<ChoixExaltants> {
  const op = (p.activation.event_operations ?? []).find((o) => o.op === "half_move");
  const ici = pos(p.reacteur);
  if (!op || op.op !== "half_move" || !ici) return { barde: [], allies: [] };
  const at: Record<string, Point> = {};
  for (const l of p.lignes) {
    const q = pos(l);
    if (q) at[l.id] = q;
  }
  const estDuCamp = (l: CombatParticipantRow) => l.is_ally || (l.entity_id !== null && p.pcEntityIds.has(l.entity_id));
  const allies: { id: string; label: string; metres: number }[] = [];
  for (const l of p.lignes) {
    const q = pos(l);
    if (l.id === p.reacteur.id || !estDuCamp(l) || !q || !debout(l) || distance(q, ici) > op.allies_within_m + 1e-9) continue;
    if (!reactionLibreCeRound(turnUsageOf(l.turn_usage), p.combat.round)) continue;
    const metres = await demiVitesseDeLAllie(supabase, l, p.campaignId, p.pcEntityIds, p.locale);
    if (metres && metres > 0) allies.push({ id: l.id, label: l.label, metres });
  }
  return choixExaltants({
    at,
    bardeId: p.reacteur.id,
    metresBarde: Math.floor((feetToPlanMetres(p.ctx.sheet.speed.value) / 2) * 10) / 10,
    sourceId: p.source.id,
    ennemis: p.lignes.filter((l) => !estDuCamp(l) && pos(l)).map((l) => ({ id: l.id, label: l.label })),
    allies,
    porteeAllieM: op.allies_within_m,
    // V4-161 : les cases peintes par le MJ (murs, vide…) barrent le pas.
    obstacles: await lireObstacles(supabase, p.combat.id),
  });
}

/**
 * La réponse « Danser » (esquisse B) : l'offre se prend en une fois dans la base ; la réaction du barde, une
 * Inspiration (le coût de l'activation), sa place ; puis l'allié choisi : sa réaction et sa place. Les places sont
 * recalculées ici, jamais lues du client. Une joueuse écrit par le changement signé du moteur (la ligne de l'allié
 * n'est pas la sienne) ; sans attaque d'Opportunité : les jetons se posent, ils ne marchent pas.
 */
export async function danserALaTable(
  supabase: TypedClient,
  p: {
    campaignId: string;
    combat: CombatRow;
    lignes: readonly CombatParticipantRow[];
    reacteur: CombatParticipantRow;
    source: CombatParticipantRow;
    ctx: CharacterActionContext;
    activation: Activation;
    regle: string;
    choix: { barde: string; allie: { id: string; cle: string } | null; frapper?: boolean };
    pcEntityIds: ReadonlySet<string>;
    callerIsGm: boolean;
    userId: string;
    locale: Locale;
    /** V4-162 : les dés de la table pour la frappe (le d20 à l'attaque, le reste aux dégâts). */
    tableDice?: readonly DeSaisi[];
  },
): Promise<{ ok: true; faits: string[] } | { ok: false; reason: "plus_en_attente" | "not_found" }> {
  const places = await placesDeLaDanse(supabase, p);
  const placeBarde = places.barde.find((q) => q.cle === p.choix.barde);
  const allie = p.choix.allie ? places.allies.find((a) => a.id === p.choix.allie!.id) : undefined;
  const placeAllie = allie && p.choix.allie ? allie.places.find((q) => q.cle === p.choix.allie!.cle) : undefined;
  if (!placeBarde || (p.choix.allie && !placeAllie)) return { ok: false, reason: "not_found" };
  // Le coût : une Inspiration (ou ce que dit l'activation), refusé si elle manque.
  const etat = await getEntityRuntimeState(supabase, p.ctx.entityId, p.campaignId);
  const couts = p.activation.cost.resources.map((c) => ({ key: c.key, n: c.amount.op === "num" ? c.amount.value : 1 }));
  const max = (key: string) => p.ctx.sheet.resources.find((r) => r.key === key)?.max ?? 0;
  if (couts.some((c) => (etat.resources[c.key] ?? 0) + c.n > max(c.key))) return { ok: false, reason: "plus_en_attente" };
  const stamp = turnStamp(p.combat.round, p.combat.turn_index);
  const offre = { regle: p.regle, sourceId: p.source.id };
  const surOrdre = estUnOrdreDeDeplacement(p.regle);
  const retire = retirerOffreDeReaction(turnUsageOf(p.reacteur.turn_usage), offre, stamp);
  // V4-197 (Manœuvre tactique) : la marque du replacement sur ordre, qui épargne la cible de l'attaque.
  const apres = surOrdre ? { ...retire, once: poserReplacementSurOrdre(retire.once, stamp, p.source.id) } : retire;
  if (!(await prendreOffre(supabase, { campaignId: p.campaignId, id: p.reacteur.id, cle: cleDOffre(offre), usage: apres }))) return { ok: false, reason: "plus_en_attente" };
  if (couts.length > 0)
    await applyRuntimeStateChange(supabase, {
      entityId: p.ctx.entityId,
      campaignId: p.campaignId,
      patch: { resources: { ...etat.resources, ...Object.fromEntries(couts.map((c) => [c.key, (etat.resources[c.key] ?? 0) + c.n])) } },
      note: p.activation.label.fr ?? p.regle,
      sessionId: await getOrOpenSessionForCampaign(supabase, p.campaignId),
      actor: p.callerIsGm ? "gm" : "player",
      actorUserId: p.userId,
    });
  // V4-197 (Frappes agiles, esquisse A) : la frappe à mains nues sur l'ennemi, d'abord, au contact, avant l'écart.
  const faitsDeFrappe: string[] = [];
  if (p.choix.frapper && p.ctx.sheet.agileStrikes === true) {
    const coup = await jetAuPassageDuPj(supabase, { callerId: p.userId, campaignId: p.campaignId, locale: p.locale, entityId: p.ctx.entityId, label: p.reacteur.label, cible: { label: p.source.label, ac: p.source.ac }, frappeAgile: true, ...(p.tableDice ? { tableDice: p.tableDice } : {}) });
    faitsDeFrappe.push(coup.phrase);
    if (coup.degats > 0) {
      const { changes } = await applyResolvedEffects(supabase, {
        campaignId: p.campaignId,
        callerId: p.userId,
        actor: null,
        scene: null,
        spend: null,
        effects: [{ action: "deal_damage", who: `participant:${p.source.id}`, amount: coup.degats }],
        note: "Frappe à mains nues",
        fromEventId: null,
        combatId: p.combat.id,
        participants: [...p.lignes],
        ...(p.callerIsGm ? { gmJournal: true } : { signedWrites: { ownEntityIds: new Set<string>() } }),
      });
      faitsDeFrappe.push(...changes);
    }
  }
  const ligneAllie = allie ? p.lignes.find((l) => l.id === allie.id) : undefined;
  const changements = [
    ...(placeBarde.cle !== "rester" ? [{ kind: "position" as const, id: p.reacteur.id, position: placeBarde.point }] : []),
    ...(ligneAllie && placeAllie
      ? [
          { kind: "turn_usage" as const, id: ligneAllie.id, turn_usage: { ...turnUsageOf(ligneAllie.turn_usage), reaction_at: stamp } },
          ...(placeAllie.cle !== "rester" ? [{ kind: "position" as const, id: ligneAllie.id, position: placeAllie.point }] : []),
        ]
      : []),
  ];
  if (changements.length > 0) {
    if (p.callerIsGm) {
      for (const c of changements) {
        if (c.kind === "position") await updateCombatParticipant(supabase, c.id, { position: c.position });
        else await updateCombatParticipant(supabase, c.id, { turnUsage: c.turn_usage as unknown as Json });
      }
    } else await applySignedEngineChange(supabase, { campaignId: p.campaignId, changes: changements });
  }
  // V4-197 (Manœuvre tactique) : sur ordre, le pas expose aux autres ennemis (leur attaque d'Opportunité offerte).
  const depart = pos(p.reacteur);
  const opportunites =
    surOrdre && depart && placeBarde.cle !== "rester"
      ? await proposerOpportunitesALaTable(supabase, { campaignId: p.campaignId, combat: p.combat, moverId: p.reacteur.id, avant: depart, apres: placeBarde.point, callerIsGm: p.callerIsGm, epargnes: [p.source.id] })
      : [];
  const nom = p.activation.label.fr ?? p.regle;
  const m = (n: number) => String(n).replace(".", ",");
  const faits = [
    ...faitsDeFrappe,
    `${nom} : ${p.reacteur.label} ${placeBarde.cle === "rester" ? "reste en place" : `${placeBarde.label.charAt(0).toLowerCase()}${placeBarde.label.slice(1)} (${m(placeBarde.metres)} m)`}, sans attaque d'Opportunité${surOrdre ? ` de ${p.source.label}` : ""}.`,
    ...opportunites,
    ...(ligneAllie && placeAllie
      ? [`${ligneAllie.label} suit par sa réaction${placeAllie.cle === "rester" ? " et reste en place" : ` : ${placeAllie.label.charAt(0).toLowerCase()}${placeAllie.label.slice(1)} (${m(placeAllie.metres)} m)`}.`]
      : []),
  ];
  return { ok: true, faits };
}
