import { actionDeFiche } from "@/src/core/rules/actionDeCreature";
import "server-only";
import { auFeuDesCiblesCochees } from "@/src/core/rules/toileQuiBrule";
import { exposerLesToilesAuFeu } from "@/src/server/services/toileEnFeu";
import { posOf, reussiteSansDegatsParLesZones } from "@/src/server/services/zonesLecture";
import { etatsDeLaSceneDeLaLigne } from "@/src/server/services/zonesLecture";
import { ETAT_SOUS_SILENCE } from "@/src/core/rules/zones";
import { definitionsDEtatsDeLaCampagne } from "@/src/server/services/definitionsDEtats";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { z } from "zod";
import { zQuoiLancer } from "@/lib/combats/schemas";
import type { Locale } from "@/src/i18n/request";
import { CONDITION_LABELS_FR } from "@/src/i18n/fr";
import { ABILITY_LABELS, type Ability } from "@/src/core/rules/abilities";
import { abilityModifier } from "@/src/core/rules/combat";
import { abilityKey, abilityName, creatureResourcesFrom, depenserUsage, usagesRestants } from "@/src/core/rules/creatureRecharge";
import { npcSaveActionFromAction, resoudreSauvegardePnj } from "@/src/core/rules/actionsDeSauvegarde";
import { sauvegardesAvecAvantage } from "@/src/core/rules/actionsCommunes";
import { cleDEtat, combinerTous, profilDEtats, sauvegardeSelonEtats, type Avantage } from "@/src/core/rules/etats";
import { faitsDeSauvegarde, issueAvecSituation, jetEnSituation, modificateursDesTraits, type SourceDeSauvegarde } from "@/src/core/rules/situation";
import { etiquettesDeCreature, typeDeCreatureSrd } from "@/src/core/rules/targetRestriction";
import { distance } from "@/src/core/rules/geometry";
import { DAMAGE_TYPE_LABELS_FR, resoudreJetPnj } from "@/src/core/rules/npcRolls";
import { effetsDuCombat, porteurDeLaLigne } from "@/src/server/services/marquesEtTransferts";
import { coupSurLesDoublesALaTable } from "@/src/server/services/doublesALaTable";
import { ceQueDonnentSesEffets } from "@/src/core/rules/effetsDuPnj";
import { horsDAtteinteEthere } from "@/src/core/rules/clignotement";
import { sensesFromStatBlock, type Perceiver } from "@/src/core/rules/perception";
import { cleDUsage, effetDEtatsDuSort, incantationDuPnj } from "@/src/core/rules/npcSpells";
import { tenueDeLaCapacite } from "@/src/core/rules/tenueDeSauvegarde";
import { estImmunise, marqueDImmunite } from "@/src/core/rules/declencheursDeMonstre";
import { spellSummary } from "@/src/core/rules/spellCast";
import { CONTRESORT, offresDeReaction, poserOffreDeReaction, retirerOffreDeReaction } from "@/src/core/rules/reactionsAuxEvenements";
import { turnStamp, turnUsageOf } from "@/src/core/rules/rollWindow";
import { monsterSaveBonus } from "@/src/core/rules/targeting";
import type { ResolvedEffect } from "@/src/core/rules/triggers";
import type { TurnActor } from "@/src/core/rules/turn";
import { zStatblockBlockData } from "@/src/core/schemas/blocks/statblock";
import { listBlocksByTypeForEntities } from "@/src/server/repos/blocks";
import { getCampaignById, listCampaignCharacters } from "@/src/server/repos/campaigns";
import { getCombatById, listCombatParticipants, updateCombatParticipant, type CombatParticipantRow, type CombatRow } from "@/src/server/repos/combats";
import { resolveCharacterActionContext } from "@/src/server/services/characterActions";
import { checkCombatAccess, getParticipantCharacteristics, journalCombatEvent, patchCombatParticipant } from "@/src/server/services/combats";
import { contrerLeSortDUnPnj } from "@/src/server/services/contresortDuPj";
import { esquivesDesAurasPour } from "@/src/server/services/combatAuras";
import { chargerSortsDesPnj, lancerUnSoinTotal, resoudreSortDePnj, type CibleDeSort } from "@/src/server/services/npcSpellCasting";
import { eclatsDuSort } from "@/src/core/rules/chargeDuSort";
import { trancherLesRelevers } from "@/src/server/services/releverParReaction";
import { usageDe } from "@/src/server/services/reactionDuParticipant";
import { ecrireComptes, prendreOffre } from "@/src/server/services/opportunitesTable";
import { applySignedEngineChange, readCombatParticipantsSigned, readCombatStatblocksForEngine, setParticipantUsageForEngine, type EngineChangeLine } from "@/src/server/services/engineSigning";
import { effectFromRow, effectToRow, sortsVoles } from "@/src/core/rules/durableEffects";
import { insertFeatureEffect, listFeatureEffectsForBearers } from "@/src/server/repos/activeEffects";
import { expireFeatureEffects } from "@/src/server/services/effectExpiry";
import { defensesFromStatBlock } from "@/src/core/rules/turn";
import { reactionsDuPj } from "@/src/server/services/reactionsDuPj";
import { serverRng } from "@/src/server/services/rng";
import { actionLegendairePossible, budgetLegendaire, budgetRestant, dansSonAntre, depenserActionLegendaire, usesLegendaires, type ActionLegendaire } from "@/src/core/rules/legendaires";
import { idDeCreature } from "@/src/core/rules/creatureRecharge";
import { orderParticipants } from "@/src/server/services/combatOrder";
import { randomUUID } from "node:crypto";
import { etatsEnJeuDeLaDemande, zSaveRequestEffect, type SaveRequestEffect } from "@/src/core/rules/saveRequest";
import { damageAfterSave } from "@/src/core/rules/targeting";
import { insertSaveRequest } from "@/src/server/repos/saveRequests";
import { reactionsDesAllies } from "@/src/server/services/rollWindows";
import { applyResolvedEffects, targetDamageDefenses, targetSaveBonus } from "@/src/server/services/targetedRoll";
import { lancerUnDeDeBonus } from "@/src/core/dice/roll";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-127 (esquisse A, choix de l'auteur du 10 décembre 2026) — à la table, le MJ fait lancer à un
 * monstre ou à un PNJ un sort de son incantation, ou une action à sauvegarde (Souffle, Toile), depuis
 * la rangée « Lancer ▸ » de ses actions dans le suivi d'initiative, sur les cibles qu'il coche. Le
 * moteur fait le reste, avec les mêmes fonctions que le solo : les dés du serveur (règle 8), la
 * sauvegarde de chaque cible (sa fiche, ses états, l'Esquive), les dégâts et leurs défenses, les états
 * d'un échec, l'usage décompté sur la ligne (`resources_used`), la concentration posée.
 *
 * Un personnage ennemi du lanceur qui a Contresort à portée reçoit l'offre sous sa ligne (V4-109,
 * clé `reaction:counterspell:<monstre>`) ; le sort attend sur la ligne du lanceur
 * (`SORT_DE_MONSTRE_EN_ATTENTE`) jusqu'à la réponse, que le MJ donne pour la table.
 */

export type QuoiLancer = z.infer<typeof zQuoiLancer>;

/** La clé du sort d'un monstre suspendu par un Contresort possible, sur la ligne du lanceur (`turn_usage.once`). */
export const SORT_DE_MONSTRE_EN_ATTENTE = "sort_de_monstre_en_attente";
const zEnAttente = z.object({
  stamp: z.string(),
  quoi: zQuoiLancer,
  cibleIds: z.array(z.string().min(1).max(60)).min(1).max(30),
});

export type RefusLancer = "not_found" | "not_running" | "forbidden" | "action_inconnue" | "plus_d_usage" | "sans_cible" | "legendaire_impossible" | /** V4-179 : un sort à composante verbale, lancé depuis un Silence. */ "sous_silence" | /** V4-197 : un sort qu'on lui a volé (Voleur de sorts), pendant 8 heures. */ "sort_vole";

/** La fiche d'un lanceur : ses actions écrites (actions et actions légendaires), ses caractéristiques. */
interface FicheDeLanceur {
  actions: { name: string; text: string }[];
  /** V4-115 (F3) : ses actions légendaires seules, et son budget par round. */
  legendaires: ActionLegendaire[];
  /** Son budget par round, plus grand dans son antre (la marque de sa ligne). */
  budgetLegendaire: (dansLAntre: boolean) => number;
  abilities: Record<Ability, number>;
  sauvegarde: (a: Ability) => number;
  /** V4-149 : son type en clé du SRD (`fiend`, `undead`), pour les sauvegardes qu'il impose (Nimbe sacré) ; `null` : inconnu. */
  typeDeCreature: string | null;
  /** V4-95 : le type et ses sous-types (`fiend`, `demon`). */
  etiquettes: string[];
  /** V4-195 (Image miroir) : ses sens (vision aveugle, vision véritable), qui voient au travers des doubles. */
  sens: Perceiver["senses"];
}

async function ficheDe(supabase: TypedClient, p: CombatParticipantRow, campaignId: string, locale: Locale, lectureSignee = false): Promise<FicheDeLanceur | null> {
  if (p.source_kind === "entity" && p.entity_id) {
    // Au nom d'une joueuse, la fiche se lit par la demande signée (V4-128) : la RLS lui cache un PNJ réservé au MJ.
    const blocs = lectureSignee ? (await readCombatStatblocksForEngine(supabase, { campaignId, combatId: p.combat_id })).filter((b) => b.entity_id === p.entity_id) : await listBlocksByTypeForEntities(supabase, [p.entity_id], "statblock");
    const bloc = blocs[0];
    const lu = bloc ? zStatblockBlockData.safeParse(bloc.data) : null;
    if (!lu?.success) return null;
    const f = lu.data;
    return {
      actions: [...f.actions, ...f.legendary_actions],
      legendaires: f.legendary_actions.map((a) => ({ ...a, id: a.id ?? idDeCreature(a.name) })),
      budgetLegendaire: (dansLAntre) => budgetLegendaire({ nbActions: f.legendary_actions.length, uses: usesLegendaires(undefined, f.traits, f.legendary_actions.length), dansLAntre }),
      abilities: f.abilities,
      sauvegarde: (a) => f.saving_throws?.[a] ?? abilityModifier(f.abilities[a]),
      typeDeCreature: typeDeCreatureSrd(f.creature_type),
      etiquettes: etiquettesDeCreature(f.creature_type),
      sens: sensesFromStatBlock(f.senses).senses,
    };
  }
  if (p.source_kind === "statblock" && p.rule_key) {
    const car = await getParticipantCharacteristics(supabase, {
      participant: p,
      campaignId,
      locale,
    });
    if (car.kind !== "monster") return null;
    const entrees = [...(car.actions?.actions ?? []), ...(car.legendaryActions?.actions ?? [])];
    return {
      actions: entrees.map(actionDeFiche),
      legendaires: (car.legendaryActions?.actions ?? []).map(actionDeFiche).map((a) => ({ ...a, id: a.id ?? idDeCreature(a.name) })),
      budgetLegendaire: (dansLAntre) => {
        const n = car.legendaryActions?.actions.length ?? 0;
        const traits = (car.traits?.traits ?? []).map((t) => ({ name: t.name, text: t.description, ...(t.id ? { id: t.id } : {}), ...(t.usage ? { usage: t.usage } : {}) }));
        return budgetLegendaire({ nbActions: n, uses: usesLegendaires(car.legendaryActions?.uses, traits, n), dansLAntre });
      },
      abilities: car.statBlock.abilities,
      sauvegarde: (a) => monsterSaveBonus(car.statBlock, a),
      typeDeCreature: typeDeCreatureSrd(car.statBlock.creature_type),
      etiquettes: etiquettesDeCreature(car.statBlock.creature_type),
      sens: sensesFromStatBlock(car.statBlock.senses).senses,
    };
  }
  return null;
}

const usagesDe = (p: CombatParticipantRow): Record<string, number> =>
  typeof p.resources_used === "object" && p.resources_used !== null && !Array.isArray(p.resources_used) ? (p.resources_used as Record<string, number>) : {};
const etatsDe = (p: CombatParticipantRow): string[] => (Array.isArray(p.conditions) ? p.conditions.filter((c): c is string => typeof c === "string") : []);
const position = (p: CombatParticipantRow) => (p.pos_x === null || p.pos_y === null ? null : { x: Number(p.pos_x), y: Number(p.pos_y) });
const etatFr = (cle: string) => (CONDITION_LABELS_FR[cle.charAt(0).toUpperCase() + cle.slice(1)] ?? cle).toLowerCase();

/**
 * Le MJ lance. Coût (docs/QUOTAS.md) : au geste du MJ seulement ; le combat, l'accès, les lignes, la
 * partie, la fiche du lanceur, celles des sorts de son incantation (un sort) ; la fiche de chaque cible
 * pour sa sauvegarde et ses défenses ; pour un sort de niveau 1 ou plus, la fiche de chaque personnage
 * ennemi (Contresort) ; les écritures des PV, une de la ligne du lanceur, une ligne de journal.
 */
export async function lancerPourUnMonstre(
  supabase: TypedClient,
  params: {
    campaignId: string;
    combatId: string;
    userId: string;
    acteurId: string;
    quoi: QuoiLancer;
    cibleIds: string[];
    locale: Locale;
    /** V4-115 (F3, esquisse A) : le nom de l'action légendaire qui porte ce lancer ; son coût part du budget. */
    legendaire?: string;
  },
): Promise<{ ok: true; faits: string[]; enAttente: boolean } | { ok: false; reason: RefusLancer }> {
  const combat = await getCombatById(supabase, params.combatId);
  if (!combat || combat.campaign_id !== params.campaignId) return { ok: false, reason: "not_found" };
  if (combat.status !== "running") return { ok: false, reason: "not_running" };
  if (
    (await checkCombatAccess(supabase, {
      userId: params.userId,
      campaignId: params.campaignId,
      combatId: params.combatId,
      participantId: params.acteurId,
    })) !== "ok"
  )
    return { ok: false, reason: "forbidden" };
  const lignes = await listCombatParticipants(supabase, combat.id);
  return jouer(supabase, { ...params, combat, lignes, sansContresort: false, callerIsGm: true });
}

async function jouer(
  supabase: TypedClient,
  p: {
    campaignId: string;
    userId: string;
    acteurId: string;
    quoi: QuoiLancer;
    cibleIds: string[];
    locale: Locale;
    combat: CombatRow;
    lignes: CombatParticipantRow[];
    sansContresort: boolean;
    /** V4-127 : faux quand le sort part après la réponse d'une joueuse au Contresort ; lectures et écritures signées. */
    callerIsGm: boolean;
    avant?: string[];
    legendaire?: string;
  },
): Promise<{ ok: true; faits: string[]; enAttente: boolean } | { ok: false; reason: RefusLancer }> {
  const acteur = p.lignes.find((l) => l.id === p.acteurId);
  if (!acteur) return { ok: false, reason: "not_found" };
  let cibles = [...new Set(p.cibleIds)].flatMap((id) => p.lignes.filter((l) => l.id === id));
  if (cibles.length === 0) return { ok: false, reason: "sans_cible" };
  const fiche = await ficheDe(supabase, acteur, p.campaignId, p.locale, !p.callerIsGm);
  if (!fiche) return { ok: false, reason: "action_inconnue" };
  const campagne = await getCampaignById(supabase, p.campaignId);
  if (!campagne) return { ok: false, reason: "not_found" };
  const persos = await listCampaignCharacters(supabase, p.campaignId);
  const pcs = new Set(persos.filter((c) => c.is_pc).map((c) => c.entity_id));
  const estPj = (l: CombatParticipantRow) => l.entity_id !== null && pcs.has(l.entity_id);
  /** V4-197 (Esquive cavalière) : l'Esquive totale que les auras des PJ donnent aux cibles dont le serveur lance la sauvegarde. */
  const esquivesDesCibles = (lancees: readonly CombatParticipantRow[]) =>
    lancees.length > 0 ? esquivesDesAurasPour(supabase, { campaignId: p.campaignId, lignes: p.lignes, pcEntityIds: pcs, cibles: lancees, locale: p.locale, memeEffet: new Set(cibles.map((c) => c.id)) }) : Promise.resolve(new Map<string, string[]>());
  /** V4-154 : la personne qui joue ce PJ ; `null` (le MJ le joue) : le serveur lance sa sauvegarde, comme avant. */
  const joueuseDe = (l: CombatParticipantRow): string | null => (l.entity_id ? (persos.find((c) => c.is_pc && c.entity_id === l.entity_id)?.user_id ?? null) : null);
  /**
   * V4-154 — la sauvegarde qu'un monstre impose à un PJ joué par une personne : une demande (ADR 0044), dégâts
   * figés, comme le jet ciblé du MJ (V4-153) et le sort de zone (V4-144). Sa réaction et, si l'échec impose un
   * état, celles des autres PJ (Contre-charme, que le MJ seul peut lire) s'offrent à sa réponse.
   */
  const demandees: string[] = [];
  const demanderAuPj = async (c: CombatParticipantRow, d: { label: string; ability: Ability; dc: number; effect: SaveRequestEffect }): Promise<void> => {
    let effect = d.effect;
    const etatsEnJeu = etatsEnJeuDeLaDemande(effect);
    if (p.callerIsGm && c.entity_id && etatsEnJeu.length > 0) {
      const allies = await reactionsDesAllies(supabase, {
        campaignId: p.campaignId,
        combat: p.combat,
        participants: p.lignes,
        pcs: persos.filter((x) => x.is_pc).map((x) => ({ entity_id: x.entity_id, user_id: x.user_id })),
        targetEntityId: c.entity_id,
        dc: d.dc,
        conditions: etatsEnJeu,
        locale: p.locale,
      });
      if (allies.length > 0) effect = { ...effect, allies };
    }
    if (p.callerIsGm) {
      await insertSaveRequest(supabase, {
        campaignId: p.campaignId,
        combatId: p.combat.id,
        originRollId: null,
        targetKind: "participant",
        targetId: c.id,
        targetEntityId: c.entity_id,
        targetUserId: joueuseDe(c),
        label: d.label,
        ability: d.ability,
        dc: d.dc,
        effect: effect as unknown as Json,
      });
    } else {
      // Le sort part après la réponse d'une joueuse au Contresort : la demande passe par un changement signé (ADR 0099).
      await applySignedEngineChange(supabase, {
        campaignId: p.campaignId,
        changes: [{ kind: "save_request", id: randomUUID(), request: { combat_id: p.combat.id, target_id: c.id, label: d.label, ability: d.ability, dc: d.dc, effect: effect as unknown as Record<string, unknown>, origin_roll_id: null } }],
      });
    }
    demandees.push(c.label);
  };
  /** Un PJ joué par une personne, que ses états ne font pas rater d'office : sa sauvegarde lui est demandée. */
  const aDemander = (c: CombatParticipantRow, a: Ability): boolean =>
    estPj(c) && joueuseDe(c) !== null && sauvegardeSelonEtats(profilDEtats({ conditions: etatsDe(c).map((key) => ({ key: cleDEtat(key), sourceId: null })) }), a) !== "fail";
  /** Désavantage (états) ou avantage (Esquiver) de la sauvegarde demandée, figé dans la demande ; s'annulent. */
  const modeDemande = (c: CombatParticipantRow, a: Ability): "advantage" | "disadvantage" | null => {
    const parEtats = sauvegardeSelonEtats(profilDEtats({ conditions: etatsDe(c).map((key) => ({ key: cleDEtat(key), sourceId: null })) }), a);
    const mode = combinerTous(parEtats === "disadvantage" ? "disadvantage" : parEtats === "advantage" ? "advantage" : "normal", sauvegardesAvecAvantage(etatsDe(c)).includes(a) ? "advantage" : "normal");
    return mode === "normal" ? null : mode;
  };
  let utilises = usagesDe(acteur);
  // V4-115 (F3) : une action légendaire paie son coût sur le budget du round (et pose son verrou) ; le reste
  // de l'écriture de la ligne part de ces usages, dans la même écriture que ceux du sort ou de la capacité.
  let legendaireJouee: string | null = null;
  if (p.legendaire) {
    const a = fiche.legendaires.find((x) => x.name === p.legendaire);
    // Jamais pendant son propre tour (« at the end of another creature's turn »).
    const sonTour = orderParticipants(p.lignes)[p.combat.turn_index]?.id === acteur.id;
    if (!a || sonTour || !actionLegendairePossible(a, utilises, fiche.budgetLegendaire(dansSonAntre(acteur.conditions)))) return { ok: false, reason: "legendaire_impossible" };
    utilises = depenserActionLegendaire(utilises, a);
    legendaireJouee = a.name;
  }
  const faits: string[] = [...(p.avant ?? [])];
  if (legendaireJouee) faits.push(`${acteur.label} joue une action légendaire : ${legendaireJouee} (reste ${budgetRestant(utilises, fiche.budgetLegendaire(dansSonAntre(acteur.conditions)))} sur ${fiche.budgetLegendaire(dansSonAntre(acteur.conditions))}).`);

  // Les fiches du wiki des cibles qui ne sont pas des personnages, lues une fois (sauvegarde).
  const pnjDuWiki = cibles.filter((c) => c.source_kind === "entity" && c.entity_id && !estPj(c)).map((c) => c.entity_id!);
  const fichesDuWiki = new Map<string, ReturnType<typeof zStatblockBlockData.parse>>();
  if (pnjDuWiki.length > 0) {
    const blocs = p.callerIsGm ? await listBlocksByTypeForEntities(supabase, pnjDuWiki, "statblock") : (await readCombatStatblocksForEngine(supabase, { campaignId: p.campaignId, combatId: p.combat.id })).filter((b) => pnjDuWiki.includes(b.entity_id));
    for (const b of blocs) {
      const lu = zStatblockBlockData.safeParse(b.data);
      if (lu.success) fichesDuWiki.set(b.entity_id, lu.data);
    }
  }
  // Les dés ajoutés à une sauvegarde (le 1d4 de Bénédiction, ADR 0074), lancés par le serveur avec elle.
  const desAjoutes: string[] = [];
  /** V4-106 (E6) : la sauvegarde d'une cible, et ce qu'y font ses règles contre cette source (Résistance à la magie, Résistance naine). */
  const situations = new Map<string, Avantage>();
  const bonusDe = async (c: CombatParticipantRow, a: Ability, source?: SourceDeSauvegarde): Promise<number> => {
    const duWiki = c.entity_id ? fichesDuWiki.get(c.entity_id) : undefined;
    if (duWiki) {
      if (source) situations.set(`${c.id}|${a}`, jetEnSituation(modificateursDesTraits(duWiki.traits), ["save", `save.${a}`], faitsDeSauvegarde(source, etatsDe(c), await definitionsDEtatsDeLaCampagne(supabase, p.campaignId))).avantage);
      return duWiki.saving_throws?.[a] ?? abilityModifier(duWiki.abilities[a]);
    }
    const lu = await targetSaveBonus(supabase, { target: c, isPc: estPj(c), ability: a, campaignId: p.campaignId, worldId: campagne.world_id, locale: p.locale, ...(source ? { source } : {}) });
    if (source) situations.set(`${c.id}|${a}`, lu.situation.avantage);
    let ajout = 0;
    for (const d of lu.dice) {
      const somme = lancerUnDeDeBonus(d, serverRng).total;
      ajout += somme;
      desAjoutes.push(somme < 0 ? `${c.label} retire ${-somme} de sa sauvegarde (${d.label}).` : `${c.label} ajoute ${somme} à sa sauvegarde (${d.label}).`);
    }
    return lu.bonus + lu.situation.bonus + ajout;
  };
  // V4-149 : le type du monstre, pour les sauvegardes qu'il impose (le Périmètre sacré contre un Fiélon ou un Mort-vivant).
  const typesDeLaSource: { typesDeCreature?: string[] } = fiche.etiquettes.length > 0 ? { typesDeCreature: [...fiche.etiquettes] } : {};
  const situationDe = (c: CombatParticipantRow, a: Ability): Avantage => situations.get(`${c.id}|${a}`) ?? "normal";
  const defensesDe = async (ids: Iterable<string>, type: string | undefined): Promise<Record<string, TurnActor["defenses"]>> => {
    if (!type) return {};
    const out: Record<string, TurnActor["defenses"]> = {};
    for (const id of ids) {
      const c = p.lignes.find((l) => l.id === id);
      const duWiki = c?.entity_id ? fichesDuWiki.get(c.entity_id) : undefined;
      if (duWiki) out[`participant:${id}`] = duWiki.defenses ? defensesFromStatBlock(duWiki.defenses) : undefined;
      else if (c)
        out[`participant:${id}`] = await targetDamageDefenses(supabase, {
          target: c,
          isPc: estPj(c),
          campaignId: p.campaignId,
          worldId: campagne.world_id,
          locale: p.locale,
          // V4-167 : la Résistance d'une zone où se tient le PJ (Sanctuaire de dame Nature) ; les lignes sont déjà lues.
          lireLignes: async () => p.lignes,
          zones: { pcEntityIds: pcs, callerIsGm: true },
          // V4-195 (Résistance) : la réduction employée se note pour le tour (le deuxième coup du monstre n'en a plus).
          typesSubis: [type],
        });
    }
    return out;
  };
  const appliquer = async (effects: ResolvedEffect[], note: string, defenses: Record<string, TurnActor["defenses"]>): Promise<string[]> => {
    if (effects.length === 0) return [];
    const { changes } = await applyResolvedEffects(supabase, {
      campaignId: p.campaignId,
      callerId: p.userId,
      actor: null,
      scene: null,
      spend: null,
      effects,
      note,
      fromEventId: null,
      combatId: p.combat.id,
      participants: p.lignes,
      ...(p.callerIsGm ? { gmJournal: true } : { signedWrites: { ownEntityIds: new Set<string>() } }),
      defenses,
    });
    return changes;
  };
  /** La ligne du lanceur : ses usages, sa concentration, et la phrase du journal (annulable pour le MJ). */
  const ecrireLanceur = async (demande: { resourcesUsed?: Record<string, number>; concentration?: { label: string } }): Promise<void> => {
    const note = faits.join(" ");
    const patch = legendaireJouee && !demande.resourcesUsed ? { ...demande, resourcesUsed: utilises } : demande;
    if (Object.keys(patch).length === 0) {
      await journalCombatEvent(supabase, p.combat, { target: "participant", targetId: acteur.id, before: acteur, after: acteur, note, actorUserId: p.userId, actor: p.callerIsGm ? "gm" : "player" });
      return;
    }
    if (p.callerIsGm) {
      await patchCombatParticipant(supabase, { participantId: acteur.id, patch, actorUserId: p.userId, note });
      return;
    }
    await setParticipantUsageForEngine(supabase, { campaignId: p.campaignId, participantId: acteur.id, ...patch });
    // Une nouvelle concentration remplace l'ancienne : ses effets tombent (le MJ, lui, passe par `patchCombatParticipant`).
    if (patch.concentration && acteur.concentration !== null) {
      await expireFeatureEffects(supabase, { campaignId: p.campaignId, events: [{ kind: "concentration_broken", source: `participant:${acteur.id}` }], callerId: p.userId, callerIsGm: false, combatId: p.combat.id, participants: p.lignes });
    }
    const apres = { ...acteur, ...(patch.resourcesUsed ? { resources_used: patch.resourcesUsed } : {}), ...(patch.concentration ? { concentration: patch.concentration } : {}) };
    await journalCombatEvent(supabase, p.combat, { target: "participant", targetId: acteur.id, before: acteur, after: apres, note, actorUserId: p.userId, actor: "player" });
  };

  if (p.quoi.kind === "sauvegarde") {
    const nom = p.quoi.nom;
    const action = fiche.actions.find((a) => a.name === nom);
    // V4-184 : l'état qui se secoue en fin de tour, ou qui tient jusqu'au prochain tour du monstre, se lit aussi à la table.
    const cap = action ? npcSaveActionFromAction(action, { repetee: true, tours: true }) : null;
    if (!cap) return { ok: false, reason: "action_inconnue" };
    // V4-184 : qui a réussi avant est immunisé contre cette capacité de ce monstre (24 heures, donc le combat).
    const cleCap = abilityKey(cap.name);
    if (cap.immunite) {
      const immunises = cibles.filter((c) => estImmunise(etatsDe(c), cleCap, acteur.id));
      if (immunises.length > 0) faits.push(`${immunises.map((c) => c.label).join(", ")} ${immunises.length > 1 ? "sont immunisés" : "est immunisé"} contre ${abilityName(cap.name)} de ${acteur.label} (sauvegarde déjà réussie).`);
      cibles = cibles.filter((c) => !immunises.includes(c));
      if (cibles.length === 0) return { ok: false, reason: "sans_cible" };
    }
    const marqueImmunite = cap.immunite ? [marqueDImmunite(cleCap, acteur.id)] : [];
    const etatsDeLEchec = cap.failCondition ? [cap.failCondition, ...(cap.etatsLies ?? [])] : [];
    const tenueDe = (id: string, etats: readonly string[]) => {
      const t = tenueDeLaCapacite(cap, { porteur: `participant:${id}`, lanceurId: acteur.id, round: p.combat.round, etats });
      return t ? effectToRow(t, cleCap) : null;
    };
    // Une recharge (5–6) ou des usages par jour : décomptés ; sans mention, l'action se répète à volonté.
    const ressource = creatureResourcesFrom(fiche.actions).find((r) => r.key === abilityKey(cap.name));
    if (ressource && usagesRestants(utilises, ressource) <= 0) return { ok: false, reason: "plus_d_usage" };
    const aux = cibles.filter((c) => aDemander(c, cap.ability));
    const esquives = cap.halfOnSuccess ? await esquivesDesCibles(cibles.filter((c) => !aux.includes(c))) : new Map<string, string[]>();
    const avecBonus = await Promise.all(
      cibles.filter((c) => !aux.includes(c)).map(async (c) => ({
        id: c.id,
        sauvegardes: { [cap.ability]: await bonusDe(c, cap.ability, { etats: cap.failCondition ? [cap.failCondition] : [], ...typesDeLaSource }) },
        // V4-106 (E6) : l'avantage de l'Esquive et celui de ses règles contre l'état imposé ; un désavantage les annule.
        avantage: combinerTous(sauvegardesAvecAvantage(etatsDe(c)).includes(cap.ability) ? "advantage" : "normal", situationDe(c, cap.ability)) === "advantage" ? [cap.ability] : [],
        ...(esquives.has(c.id) ? { evasion: esquives.get(c.id)!, conditions: etatsDe(c) } : {}),
      })),
    );
    const r = resoudreSauvegardePnj(cap, avecBonus, serverRng);
    const carac = ABILITY_LABELS[cap.ability];
    const type = cap.failDamage ? (DAMAGE_TYPE_LABELS_FR[cap.failDamage.type] ?? cap.failDamage.type) : "";
    faits.push(`${acteur.label} utilise ${abilityName(cap.name)}${cap.failDamage ? ` (dégâts : ${r.degatsLances} ${type})` : ""}.`);
    faits.push(...desAjoutes);
    // V4-154 : les PJ joués par une personne font leur sauvegarde eux-mêmes ; dégâts figés (un seul lancer pour tous).
    const surReussite = cap.failDamage && cap.halfOnSuccess ? Math.floor(r.degatsLances / 2) : 0;
    for (const c of aux) {
      const mode = modeDemande(c, cap.ability);
      const typeDegats = cap.failDamage ? { damage_type: cap.failDamage.type } : {};
      const tenue = tenueDe(c.id, etatsDeLEchec);
      await demanderAuPj(c, {
        label: `${abilityName(cap.name)} · JS ${carac} DD ${cap.dc}${mode === "disadvantage" ? " · désavantage" : mode === "advantage" ? " · avantage" : ""}`,
        ability: cap.ability,
        dc: cap.dc,
        effect: zSaveRequestEffect.parse({
          on_fail: { damage: r.degatsLances, ...typeDegats, conditions: etatsDeLEchec },
          on_success: { damage: surReussite, ...typeDegats, conditions: marqueImmunite },
          ...(cap.failCondition || typesDeLaSource.typesDeCreature ? { source: { ...(cap.failCondition ? { conditions: [cap.failCondition] } : {}), ...(typesDeLaSource.typesDeCreature ? { creature_types: typesDeLaSource.typesDeCreature.slice(0, 4) } : {}) } } : {}),
          ...(mode ? { roll_mode: mode } : {}),
          ...(tenue ? { hold: { label: tenue.label, source_key: tenue.source_key, modifiers: tenue.modifiers, duration: tenue.duration, payload: tenue.payload } } : {}),
        }),
      });
    }
    if (demandees.length > 0) faits.push(`Sauvegarde de ${carac} DD ${cap.dc} demandée à ${demandees.join(", ")}.`);
    const effets: ResolvedEffect[] = [];
    const tenues: { id: string; row: ReturnType<typeof effectToRow> }[] = [];
    for (const issue of r.issues) {
      const c = cibles.find((x) => x.id === issue.id)!;
      const tenue = issue.passed ? null : tenueDe(c.id, issue.etats);
      if (tenue) tenues.push({ id: c.id, row: tenue });
      if (issue.passed && cap.immunite) effets.push({ action: "apply_condition", who: `participant:${c.id}`, key: marqueImmunite[0]! });
      faits.push(
        `${c.label} ${issue.passed ? "réussit" : "rate"} sa sauvegarde de ${carac} (${issue.total} contre DD ${cap.dc})` +
          `${issue.degats > 0 ? ` : ${issue.degats} dégâts ${type}` : ""}${issue.etats.length > 0 ? `${issue.degats > 0 ? " et" : " :"} ${issue.etats.map(etatFr).join(", ")}` : ""}.`,
      );
      // V4-184 : deux dégâts typés (Morsure du vampire) se partagent au prorata, chacun contre sa défense.
      if (issue.degats > 0 && r.parts.length > 1 && r.degatsLances > 0)
        for (const part of r.parts) {
          const montant = Math.round((part.amount * issue.degats) / r.degatsLances);
          if (montant > 0) effets.push({ action: "deal_damage", who: `participant:${c.id}`, amount: montant, damage_type: part.type });
        }
      else if (issue.degats > 0)
        effets.push({
          action: "deal_damage",
          who: `participant:${c.id}`,
          amount: issue.degats,
          ...(cap.failDamage ? { damage_type: cap.failDamage.type } : {}),
        });
      for (const e of issue.etats)
        effets.push({
          action: "apply_condition",
          who: `participant:${c.id}`,
          key: e,
        });
    }
    faits.push(
      ...(await appliquer(
        effets,
        abilityName(cap.name),
        await defensesDe(
          r.issues.filter((i) => i.degats > 0).map((i) => i.id),
          cap.failDamage?.type,
        ),
      )),
    );
    await ecrireLanceur({ ...(ressource ? { resourcesUsed: depenserUsage(utilises, ressource.key) } : {}), ...(cap.concentration ? { concentration: { label: abilityName(cap.name) } } : {}) });
    // V4-184 : l'état tenu par un effet qui dure (sauvegarde refaite à la bascule de tour, fin du prochain tour du monstre).
    const signes: EngineChangeLine[] = [];
    for (const { id, row } of tenues) {
      if (p.callerIsGm) await insertFeatureEffect(supabase, { campaignId: p.campaignId, bearer: { participantId: id }, label: row.label, sourceKey: row.source_key, modifiers: row.modifiers as unknown as Json, duration: row.duration as unknown as Json, payload: row.payload as unknown as Json });
      else signes.push({ kind: "effect_add", id, bearer: "participant", effect: { label: row.label, source_key: row.source_key, modifiers: row.modifiers, duration: row.duration, payload: row.payload } });
    }
    if (signes.length > 0) await applySignedEngineChange(supabase, { campaignId: p.campaignId, changes: signes });
    return { ok: true, faits, enAttente: false };
  }

  // Un sort de son incantation.
  const cle = p.quoi.cle;
  const incantation = incantationDuPnj(fiche.actions);
  const sort = incantation?.sorts.find((s) => s.key === cle);
  if (!incantation || !sort) return { ok: false, reason: "action_inconnue" };
  const deja = utilises[cleDUsage(sort)] ?? 0;
  if (sort.usages !== null && deja >= sort.usages) return { ok: false, reason: "plus_d_usage" };
  // V4-197 (Voleur de sorts) : un sort volé ne se lance plus tant que l'effet dure (une lecture des effets de sa ligne).
  const effetsDuLanceur = (await listFeatureEffectsForBearers(supabase, { campaignId: p.campaignId, entityIds: [], participantIds: [acteur.id] })).flatMap((r) => (r.combat_participant_id === acteur.id ? (effectFromRow(r, `participant:${acteur.id}`) ?? []) : []));
  const perdus = sortsVoles(effetsDuLanceur, "vole");
  if (perdus.includes(cle)) return { ok: false, reason: "sort_vole" };
  const mecanique = (
    await chargerSortsDesPnj(supabase, {
      campaignId: p.campaignId,
      incantations: [{ ...incantation, sorts: [sort] }],
      locale: p.locale,
    })
  ).get(sort.key);
  const usageApres = sort.usages !== null ? { ...utilises, [cleDUsage(sort)]: deja + 1 } : null;
  const nomDuSort = mecanique?.nom ?? sort.nom;
  const niveau = sort.niveauLance ?? mecanique?.niveau ?? 0;

  // V4-109 : un personnage ennemi qui a Contresort à portée ; le sort attend sa réponse, rien n'est dépensé.
  const composantes = (mecanique?.composantes ?? []).filter((c) => !(c === "M" && incantation.sansMateriel));
  // V4-179 : dans un Silence, la bouche n'est pas libre (rien n'est lu sans objet de sort posé).
  if (composantes.includes("V")) {
    const scene = await etatsDeLaSceneDeLaLigne(supabase, { campaignId: p.campaignId, combatId: p.combat.id, lignes: p.lignes, pcEntityIds: pcs, callerIsGm: true, ligne: acteur });
    if (scene.includes(ETAT_SOUS_SILENCE)) return { ok: false, reason: "sous_silence" };
  }
  if (!p.sansContresort && mecanique && niveau >= 1 && composantes.length > 0) {
    const stamp = turnStamp(p.combat.round, p.combat.turn_index);
    const ici = position(acteur);
    const contreurs: { ligne: CombatParticipantRow; label: string }[] = [];
    for (const l of p.lignes.filter((x) => estPj(x) && x.is_ally !== acteur.is_ally && (x.hp_current ?? 0) > 0)) {
      const ctx = await resolveCharacterActionContext(supabase, l.entity_id!, p.campaignId, p.locale);
      if (!ctx) continue;
      const la = position(l);
      const offres = await reactionsDuPj(supabase, {
        ctx,
        campaignId: p.campaignId,
        combat: p.combat,
        ligne: l,
        evenement: {
          event: "spell_cast",
          relation: "enemy",
          distanceM: ici && la ? distance(ici, la) : null,
          // V4-197 : une réaction au sort qui le vise (Voleur de sorts) ne s'offre qu'à une cible cochée.
          viseCeluiQuiReagit: cibles.some((c) => c.id === l.id),
        },
      });
      const contre = offres.find((o) => (o.activation.event_operations ?? []).some((op) => op.op === "cancel"));
      if (contre) contreurs.push({ ligne: l, label: contre.label });
    }
    if (contreurs.length > 0) {
      for (const c of contreurs) {
        await updateCombatParticipant(supabase, c.ligne.id, {
          turnUsage: poserOffreDeReaction(turnUsageOf(c.ligne.turn_usage), { regle: CONTRESORT, sourceId: acteur.id }, stamp) as unknown as Json,
        });
      }
      const usageLanceur = turnUsageOf(acteur.turn_usage);
      const attente = JSON.stringify({
        stamp,
        quoi: p.quoi,
        cibleIds: cibles.map((c) => c.id),
      });
      // V4-115 : l'action légendaire est jouée dès qu'il commence à lancer ; le sort repris après la réponse ne la repaie pas.
      await updateCombatParticipant(supabase, acteur.id, {
        turnUsage: {
          ...usageLanceur,
          once: { ...usageLanceur.once, [SORT_DE_MONSTRE_EN_ATTENTE]: attente },
        } as unknown as Json,
        ...(legendaireJouee ? { resourcesUsed: utilises as unknown as Json } : {}),
      });
      faits.push(`${acteur.label} commence à lancer ${nomDuSort} : ${contreurs.map((c) => `${c.ligne.label} (${c.label})`).join(", ")} peut le contrer. Le sort attend la réponse.`);
      await journalCombatEvent(supabase, p.combat, {
        target: "participant",
        targetId: acteur.id,
        before: acteur,
        after: legendaireJouee ? { ...acteur, resources_used: utilises as unknown as Json } : acteur,
        note: faits.join(" "),
        actorUserId: p.userId,
        actor: "gm",
      });
      return { ok: true, faits, enAttente: true };
    }
  }

  // V4-195 (Lenteur) : un sort à composante somatique peut échouer, ses gestes trop lents ; l'usage part quand même.
  // Lu sur les effets de sa ligne, déjà chargés (Voleur de sorts) : aucune lecture de plus.
  const echecGestuel = composantes.includes("S") ? ceQueDonnentSesEffets(effetsDuLanceur, `participant:${acteur.id}`).echecDesSortsGestuels : 0;
  if (echecGestuel > 0 && serverRng.nextInt(100) < echecGestuel) {
    faits.push(`${acteur.label} lance ${nomDuSort}, mais ses gestes trop lents le font échouer (${echecGestuel} % de chances).`);
    await ecrireLanceur(usageApres ? { resourcesUsed: usageApres } : {});
    return { ok: true, faits, enAttente: false };
  }

  const jouable =
    mecanique && ((mecanique.genre === "save" && mecanique.sauvegarde !== null && incantation.dd !== null) || (mecanique.genre === "attack" && incantation.bonusAttaque !== null) || mecanique.genre === "damage" || mecanique.genre === "threshold" || (mecanique.genre === "heal" && spellSummary(mecanique.effets).healFull));
  if (!mecanique || !jouable) {
    // Un sort que le moteur ne sait pas jouer (un charme, une téléportation) : l'usage part, le MJ en dit l'effet.
    faits.push(`${acteur.label} lance ${nomDuSort} sur ${cibles.map((c) => c.label).join(", ")}. Le moteur ne sait pas jouer ce sort : à toi d'en dire l'effet.`);
    const patch = {
      ...(usageApres ? { resourcesUsed: usageApres } : {}),
      ...(mecanique?.concentration ? { concentration: { label: nomDuSort } } : {}),
    };
    await ecrireLanceur(patch);
    return { ok: true, faits, enAttente: false };
  }

  // V4-151 : Mot de pouvoir guérisseur — tous les PV de sa cible, ses états levés ; À terre, si elle a encore sa Réaction.
  if (mecanique.genre === "heal") {
    const c = cibles[0];
    if (!c || c.hp_max === null) {
      faits.push(`${acteur.label} prononce ${nomDuSort} : points de vie de la cible inconnus, à toi d'appliquer le soin.`);
      await ecrireLanceur(usageApres ? { resourcesUsed: usageApres } : {});
      return { ok: true, faits, enAttente: false };
    }
    const lance = lancerUnSoinTotal(mecanique, niveau, { id: `participant:${c.id}`, pv: { current: c.hp_current ?? 0, max: c.hp_max, temp: c.temp_hp ?? 0 } });
    if (!lance) return { ok: false, reason: "action_inconnue" };
    faits.push(`${acteur.label} prononce ${nomDuSort} sur ${c.label} : tous ses points de vie rendus (${lance.soin}).`);
    const releves = await trancherLesRelevers(supabase, {
      campaignId: p.campaignId,
      combat: p.combat,
      lignes: p.lignes,
      effets: lance.leves.filter((e) => etatsDe(c).includes(e.key)),
      ligneDe: (who) => p.lignes.find((l) => `participant:${l.id}` === who),
      callerIsGm: p.callerIsGm,
    });
    faits.push(...releves.faits);
    faits.push(...(await appliquer([{ action: "heal", who: `participant:${c.id}`, amount: lance.soin }, ...releves.effets], nomDuSort, {})));
    await ecrireLanceur(usageApres ? { resourcesUsed: usageApres } : {});
    return { ok: true, faits, enAttente: false };
  }

  // V4-195 (Clignotement) : une cible passée sur le Plan Éthéré (marque de sa ligne) sort du sort ; sans autre cible, il
  // est perdu. Aucune lecture de plus.
  const etherees = cibles.filter((c) => horsDAtteinteEthere({ id: c.id, conditions: etatsDe(c) }, acteur.id));
  if (etherees.length > 0) {
    faits.push(`${etherees.map((c) => c.label).join(", ")} : sur le Plan Éthéré, hors d'atteinte de ${nomDuSort}.`);
    cibles = cibles.filter((c) => !etherees.includes(c));
    if (cibles.length === 0) {
      faits.push(`${nomDuSort} est perdu, faute d'autre cible.`);
      await ecrireLanceur({ ...(usageApres ? { resourcesUsed: usageApres } : {}) });
      return { ok: true, faits, enAttente: false };
    }
  }

  // V4-195 (Sanctuaire) : pour viser de son sort nuisible le porteur d'une garde, le lanceur fait d'abord son JS (DD figé
  // à la pose) ; raté, cette cible sort du sort. Sans autre cible, le sort est perdu (l'usage part). Une zone d'effet n'est
  // pas concernée (« ne protège pas des zones d'effet »). Coût (QUOTAS) : une lecture des effets du combat par tel sort.
  if (!mecanique.zone && (mecanique.genre === "attack" || mecanique.typeDegats !== undefined)) {
    const pcsIds = new Set([...pcs].filter((x): x is string => typeof x === "string"));
    const effetsLus = await effetsDuCombat(supabase, { campaignId: p.campaignId, combatId: p.combat.id, participants: p.lignes, pcEntityIds: pcsIds, callerIsGm: p.callerIsGm });
    const gardees: CombatParticipantRow[] = [];
    for (const c of cibles) {
      const porteur = porteurDeLaLigne(c, pcsIds);
      const protection = effetsLus.find((e) => e.bearer === porteur && e.garde);
      if (!protection?.garde) continue;
      const g = protection.garde;
      const jet = resoudreJetPnj(fiche.sauvegarde(g.ability), g.dc, serverRng, null, etatsDe(acteur));
      const carac = ABILITY_LABELS[g.ability];
      if (jet.reussi) faits.push(`${acteur.label} passe outre ${protection.label} de ${c.label} (sauvegarde de ${carac} réussie, ${jet.total} contre DD ${g.dc}).`);
      else {
        gardees.push(c);
        faits.push(`${acteur.label} ne peut se résoudre à viser ${c.label} (${protection.label} : sauvegarde de ${carac} ratée, ${jet.total} contre DD ${g.dc}).`);
      }
    }
    if (gardees.length > 0) cibles = cibles.filter((c) => !gardees.includes(c));
    if (cibles.length === 0) {
      faits.push(`${nomDuSort} est perdu, faute d'autre cible.`);
      await ecrireLanceur({ ...(usageApres ? { resourcesUsed: usageApres } : {}) });
      return { ok: true, faits, enAttente: false };
    }
  }

  // V4-195 (Couteau de glace) : un sort d'attaque qui explose ; les cibles que le MJ ajoute après la première sont ses voisines.
  const eclatsDuSortLu = mecanique.genre === "attack" && mecanique.effets ? eclatsDuSort(mecanique.effets) : null;
  const caracDesEclats = eclatsDuSortLu ? (eclatsDuSortLu.effet.ability as Ability) : null;
  const ciblesDuSort: CibleDeSort[] = [];
  const caracDeLEsquive = mecanique.sauvegarde?.surReussite === "half" ? mecanique.sauvegarde.caracteristique : undefined;
  const esquivesDuSort = caracDeLEsquive ? await esquivesDesCibles(cibles.filter((c) => !aDemander(c, caracDeLEsquive as Ability))) : new Map<string, string[]>();
  // V4-247 (Cercle de pouvoir) : les cibles qu'un sort pour moitié réussi n'atteint pas (une émanation alliée). Coût : une
  // lecture des effets du combat, seulement pour un sort pour moitié dont le serveur joue des sauvegardes.
  const sansDegatsDuSort = caracDeLEsquive
    ? await (async () => {
        const jouees = cibles.filter((c) => !aDemander(c, caracDeLEsquive as Ability));
        return jouees.length > 0 ? reussiteSansDegatsParLesZones(supabase, { campaignId: p.campaignId, lignes: p.lignes, pcEntityIds: pcs, cibles: jouees, callerIsGm: true, faits: faitsDeSauvegarde({ sort: true }) }) : new Set<string>();
      })()
    : new Set<string>();
  for (const c of cibles) {
    const caracteristique = mecanique.sauvegarde?.caracteristique ?? caracDesEclats ?? undefined;
    // V4-106 (E6) : un sort, et les états qu'il impose.
    const bonus = caracteristique ? await bonusDe(c, caracteristique, { sort: true, etats: spellSummary(mecanique.effets).conditions, ...typesDeLaSource }) : 0;
    const profil = profilDEtats({
      conditions: etatsDe(c).map((key) => ({
        key: cleDEtat(key),
        sourceId: null,
      })),
      definitions: await definitionsDEtatsDeLaCampagne(supabase, p.campaignId),
    });
    const esquive = sauvegardesAvecAvantage(etatsDe(c));
    ciblesDuSort.push({
      id: c.id,
      label: c.label,
      ac: c.ac,
      bonusSauvegarde: () => bonus,
      selonEtats: (a) => issueAvecSituation(sauvegardeSelonEtats(profil, a) ?? (esquive.includes(a) ? "advantage" : null), situationDe(c, a)),
      // V4-154 : un PJ joué par une personne fait sa sauvegarde lui-même (sa réaction, le Contre-charme d'un allié).
      ...((mecanique.genre === "save" || caracDesEclats !== null) && caracteristique && aDemander(c, caracteristique) ? { demandee: true as const } : {}),
      // V4-197 (Esquive cavalière) : l'Esquive totale reçue d'une aura de PJ.
      ...(esquivesDuSort.has(c.id) || sansDegatsDuSort.has(c.id) ? { derobade: { conditions: etatsDe(c), evasion: esquivesDuSort.get(c.id) ?? [], ...(sansDegatsDuSort.has(c.id) ? { reussiteSansDegats: true } : {}) } } : {}),
      // V4-151 : ses PV, que lit un mot de pouvoir.
      ...(c.hp_current !== null && c.hp_max !== null ? { pv: { current: c.hp_current, max: c.hp_max, temp: c.temp_hp ?? 0 } } : {}),
    });
  }
  const lance = resoudreSortDePnj({
    lanceur: acteur.label,
    cibles: ciblesDuSort,
    incantation,
    mecanique,
    niveauLance: sort.niveauLance,
    // À la table, le MJ voit le nom du sort ; le journal le dit.
    nomVu: nomDuSort,
    modIncantation: abilityModifier(fiche.abilities[incantation.caracteristique]),
    usages: usageApres ?? utilises,
  });
  faits.push(...lance.faits);
  faits.push(...desAjoutes);
  // V4-195 (Image miroir) : un sort d'attaque qui touche le porteur de doubles peut frapper l'un d'eux à sa place (ni
  // dégâts ni état pour lui). Coût (QUOTAS) : une lecture des effets du combat, seulement pour un sort d'attaque qui touche.
  if (mecanique.genre === "attack" && lance.ratees.length > 0) {
    const pcsIds = new Set([...pcs].filter((x): x is string => typeof x === "string"));
    const effetsLus = await effetsDuCombat(supabase, { campaignId: p.campaignId, combatId: p.combat.id, participants: p.lignes, pcEntityIds: pcsIds, callerIsGm: p.callerIsGm });
    for (const id of [...lance.ratees]) {
      const c = cibles.find((x) => x.id === id);
      if (!c) continue;
      const porteur = porteurDeLaLigne(c, pcsIds);
      const doubles = await coupSurLesDoublesALaTable(supabase, {
        campaignId: p.campaignId,
        effets: effetsLus,
        porteur,
        ligne: porteur.startsWith("participant:") ? { bearer: "participant", id: c.id } : { bearer: "entity", id: porteur },
        porteurLabel: c.label,
        assaillant: { conditions: etatsDe(acteur), senses: fiche.sens },
        callerIsGm: p.callerIsGm,
        rng: serverRng,
      });
      if (!doubles) continue;
      faits.push(doubles.phrase);
      if (!doubles.detourne) continue;
      lance.degats.delete(id);
      lance.ratees.splice(lance.ratees.indexOf(id), 1);
    }
  }
  // V4-151 : un mot de pouvoir garde ses dégâts tels que résolus (la mort sur le coup sans type, 12d12 psychiques).
  const typeDesDegats = lance.motDePouvoir ? lance.motDePouvoir.degats.find((d) => d.damage_type)?.damage_type : mecanique.typeDegats;
  // V4-195 (Toile d'araignée) : un sort de feu met le feu à la toile sous ses cibles, et dans toute son aire posée au
  // centre des cibles cochées (le MJ ne pose pas de point).
  if (typeDesDegats?.toLowerCase() === "fire") {
    try {
      const pcsDuFeu = new Set([...pcs].filter((x): x is string => typeof x === "string"));
      const feu = await exposerLesToilesAuFeu(supabase, { campaignId: p.campaignId, combatId: p.combat.id, lignes: p.lignes, pcEntityIds: pcsDuFeu, callerIsGm: p.callerIsGm, exposant: acteur.id, auFeu: auFeuDesCiblesCochees(mecanique?.zone ?? null, posOf(acteur), cibles.flatMap((c) => posOf(c) ?? [])) });
      faits.push(...feu.phrases.map((x) => `${x}.`));
    } catch (e) {
      // Le sort est joué ; la toile, elle, n'a pas pris feu.
      console.error("V4-195 : toile non enflammée par un monstre", p.combat.id, e);
    }
  }
  const effets: ResolvedEffect[] = lance.motDePouvoir
    ? [...lance.motDePouvoir.degats, ...(lance.motDePouvoir.stables ?? [])].map((d) => ({ ...d, who: `participant:${d.who}` }))
    : [...lance.degats].map(([id, montant]) => ({
        action: "deal_damage" as const,
        who: `participant:${id}`,
        amount: montant,
        ...(mecanique.typeDegats ? { damage_type: mecanique.typeDegats.toLowerCase() } : {}),
      }));
  // L'état qu'impose le sort (Immobilisation de personne, Toile d'araignée), sur les cibles qui ont raté.
  const resume = spellSummary(mecanique.effets);
  const etatsDuSort = mecanique.impose ? resume.conditions : [];
  for (const id of lance.ratees) for (const key of etatsDuSort) effets.push({ action: "apply_condition", who: `participant:${id}`, key });
  if (etatsDuSort.length > 0 && lance.ratees.length > 0) {
    const noms = lance.ratees.flatMap((id) => cibles.filter((c) => c.id === id).map((c) => c.label));
    faits.push(`${noms.join(", ")} : ${etatsDuSort.map(etatFr).join(", ")} (${nomDuSort}).`);
  }
  faits.push(...(await appliquer(effets, nomDuSort, await defensesDe(lance.degats.keys(), typeDesDegats))));
  // V4-195 (Couteau de glace) : l'explosion, de son propre type ; un PJ joué par une personne reçoit sa demande, dégâts figés.
  const eclats = lance.eclats;
  if (eclats) {
    const typeEclats = eclats.type?.toLowerCase();
    const coups: ResolvedEffect[] = [...eclats.degats].map(([id, montant]) => ({ action: "deal_damage" as const, who: `participant:${id}`, amount: montant, ...(typeEclats ? { damage_type: typeEclats } : {}) }));
    if (coups.length > 0) faits.push(...(await appliquer(coups, nomDuSort, await defensesDe(eclats.degats.keys(), typeEclats))));
    if (incantation.dd !== null) {
      const avant = demandees.length;
      for (const [id, figes] of Object.entries(eclats.figes)) {
        const c = cibles.find((x) => x.id === id);
        if (!c) continue;
        const mode = modeDemande(c, eclats.caracteristique);
        await demanderAuPj(c, {
          label: `${nomDuSort} (explosion) · JS ${ABILITY_LABELS[eclats.caracteristique]} DD ${incantation.dd}${mode === "disadvantage" ? " · désavantage" : mode === "advantage" ? " · avantage" : ""}`,
          ability: eclats.caracteristique,
          dc: incantation.dd,
          effect: zSaveRequestEffect.parse({
            on_fail: { damage: figes, ...(typeEclats ? { damage_type: typeEclats } : {}), conditions: [] },
            on_success: { damage: 0, ...(typeEclats ? { damage_type: typeEclats } : {}), conditions: [] },
            source: { spell: true, ...(typesDeLaSource.typesDeCreature ? { creature_types: typesDeLaSource.typesDeCreature.slice(0, 4) } : {}) },
            ...(mode ? { roll_mode: mode } : {}),
          }),
        });
      }
      if (demandees.length > avant) faits.push(`Sauvegarde de ${ABILITY_LABELS[eclats.caracteristique]} DD ${incantation.dd} demandée à ${demandees.slice(avant).join(", ")}.`);
    }
  }
  // V4-154 : la demande de chaque PJ joué par une personne, dégâts figés ; l'effet qui dure de l'état l'accompagne.
  const caracDuSort = mecanique.sauvegarde?.caracteristique;
  if (caracDuSort && incantation.dd !== null) {
    const typeDegats = mecanique.typeDegats ? { damage_type: mecanique.typeDegats.toLowerCase() } : {};
    const repeteDemande = resume.repeatSave ? { ability: caracDuSort, dc: incantation.dd } : null;
    for (const [id, figes] of Object.entries(lance.figes ?? {})) {
      const c = cibles.find((x) => x.id === id);
      if (!c) continue;
      // V4-195 (Discours captivant) : le PJ que le monstre combat réussit d'office ; sans dégâts sur une réussite, rien à demander.
      if (resume.save?.successIfFighting && damageAfterSave(figes, true, mecanique.sauvegarde?.surReussite) === 0) {
        faits.push(`${c.label} réussit d'office sa sauvegarde contre ${nomDuSort} (en plein combat contre ${acteur.label}).`);
        continue;
      }
      // V4-180 (Domination) : le PJ que le PNJ combat sauvegarde avec l'Avantage ; un désavantage l'annule.
      const modeLu = modeDemande(c, caracDuSort);
      const modeCombine = resume.save?.advantageIfFighting ? combinerTous(modeLu ?? "normal", "advantage") : (modeLu ?? "normal");
      const mode = modeCombine === "normal" ? null : modeCombine;
      const tenue =
        etatsDuSort.length > 0 && (mecanique.concentration || resume.repeatSave)
          ? effectToRow(effetDEtatsDuSort({ sortKey: sort.key, nom: nomDuSort, porteur: `participant:${id}`, lanceurId: acteur.id, etats: etatsDuSort, concentration: mecanique.concentration === true, repete: repeteDemande, round: p.combat.round }), sort.key)
          : null;
      await demanderAuPj(c, {
        label: `${nomDuSort} · JS ${ABILITY_LABELS[caracDuSort]} DD ${incantation.dd}${mode === "disadvantage" ? " · désavantage" : mode === "advantage" ? " · avantage" : ""}`,
        ability: caracDuSort,
        dc: incantation.dd,
        effect: zSaveRequestEffect.parse({
          on_fail: { damage: figes, ...typeDegats, conditions: [...etatsDuSort] },
          on_success: { damage: damageAfterSave(figes, true, mecanique.sauvegarde?.surReussite), ...typeDegats, conditions: [] },
          source: { spell: true, ...(etatsDuSort.length > 0 ? { conditions: [...etatsDuSort] } : {}), ...(typesDeLaSource.typesDeCreature ? { creature_types: typesDeLaSource.typesDeCreature.slice(0, 4) } : {}) },
          ...(mode ? { roll_mode: mode } : {}),
          ...(tenue ? { hold: { label: tenue.label, source_key: tenue.source_key, modifiers: tenue.modifiers, duration: tenue.duration, payload: tenue.payload } } : {}),
        }),
      });
    }
    if (demandees.length > 0) faits.push(`Sauvegarde de ${ABILITY_LABELS[caracDuSort]} DD ${incantation.dd} demandée à ${demandees.join(", ")}.`);
  }
  // V4-118 (H13) : ses tables sans remise gardent leurs tirages sur sa ligne, avec ses usages.
  const usagesEcrits = lance.tirages ? { ...(usageApres ?? utilises), ...lance.tirages } : usageApres;
  const patch = {
    ...(usagesEcrits ? { resourcesUsed: usagesEcrits } : {}),
    ...(mecanique.concentration ? { concentration: { label: nomDuSort } } : {}),
  };
  await ecrireLanceur(patch);
  // L'état d'un sort de concentration, ou que la cible peut secouer à la fin de ses tours, est tenu par un effet
  // qui dure (ADR 0073, comme en solo) : la sauvegarde répétée se joue à la bascule de tour (`rollRepeatSavesAtTurnEnd`),
  // et la concentration rompue du lanceur l'emporte (`patchCombatParticipant`). Posé après sa concentration, qui
  // remplace la précédente sans l'emporter.
  if (etatsDuSort.length > 0 && lance.ratees.length > 0 && (mecanique.concentration || resume.repeatSave)) {
    // V4-151 : la sauvegarde répétée d'un mot de pouvoir (Étourdissant) vient de l'effet qu'il a posé.
    const repete =
      lance.motDePouvoir?.tenus.find((t) => t.repeatSave)?.repeatSave ??
      (resume.repeatSave && mecanique.sauvegarde && incantation.dd !== null ? { ability: mecanique.sauvegarde.caracteristique, dc: incantation.dd } : null);
    const signes: EngineChangeLine[] = [];
    for (const id of lance.ratees) {
      const effet = effetDEtatsDuSort({ sortKey: sort.key, nom: nomDuSort, porteur: `participant:${id}`, lanceurId: acteur.id, etats: etatsDuSort, concentration: mecanique.concentration === true, repete, round: p.combat.round });
      const row = effectToRow(effet, sort.key);
      if (p.callerIsGm) {
        await insertFeatureEffect(supabase, { campaignId: p.campaignId, bearer: { participantId: id }, label: row.label, sourceKey: row.source_key, modifiers: row.modifiers as unknown as Json, duration: row.duration as unknown as Json, payload: row.payload as unknown as Json });
      } else {
        signes.push({ kind: "effect_add", id, bearer: "participant", effect: { label: row.label, source_key: row.source_key, modifiers: row.modifiers, duration: row.duration, payload: row.payload } });
      }
    }
    if (signes.length > 0) await applySignedEngineChange(supabase, { campaignId: p.campaignId, changes: signes });
  }
  // V4-151 : Vitesse 0 d'un mot de pouvoir (sans état), jusqu'au début du prochain tour du lanceur.
  const vitesses = lance.motDePouvoir?.tenus.filter((t) => t.conditions.length === 0 && t.modifiers.length > 0) ?? [];
  const signesVitesse: EngineChangeLine[] = [];
  for (const a of vitesses) {
    const row = effectToRow({ ...a, bearer: `participant:${a.bearer}`, source: `participant:${acteur.id}`, label: nomDuSort }, sort.key);
    if (p.callerIsGm) {
      await insertFeatureEffect(supabase, { campaignId: p.campaignId, bearer: { participantId: a.bearer }, label: row.label, sourceKey: row.source_key, modifiers: row.modifiers as unknown as Json, duration: row.duration as unknown as Json, payload: row.payload as unknown as Json });
    } else {
      signesVitesse.push({ kind: "effect_add", id: a.bearer, bearer: "participant", effect: { label: row.label, source_key: row.source_key, modifiers: row.modifiers, duration: row.duration, payload: row.payload } });
    }
  }
  if (signesVitesse.length > 0) await applySignedEngineChange(supabase, { campaignId: p.campaignId, changes: signesVitesse });
  return { ok: true, faits, enAttente: false };
}

/** Un sort de monstre attend-il sur cette ligne (une offre de Contresort venue d'elle est donc celle d'un personnage) ? */
export function sortDeMonstreEnAttente(ligne: CombatParticipantRow): boolean {
  return usageDe(ligne).once[SORT_DE_MONSTRE_EN_ATTENTE] !== undefined;
}

/**
 * V4-127 — la réponse à l'offre de Contresort d'un personnage, sur le sort suspendu d'un monstre (le MJ
 * répond pour la table). Toutes les offres sur ce sort et le sort suspendu sont retirés. « Contrer » : la
 * réaction et l'emplacement du personnage, la sauvegarde de Constitution du monstre contre son DD de sorts
 * (d20 du serveur) ; un échec dissipe le sort, et son usage n'est pas dépensé (règles 2024 : l'emplacement
 * d'un sort contré ne l'est pas). Sinon, ou sur une réussite, le sort part, rejoué sans se suspendre.
 */
export async function repondreContresortDuPj(
  supabase: TypedClient,
  p: {
    campaignId: string;
    combat: CombatRow;
    lignes: CombatParticipantRow[];
    reacteur: CombatParticipantRow;
    lanceur: CombatParticipantRow;
    userId: string;
    contrer: boolean;
    /** Faux : la joueuse répond pour son personnage ; toutes les écritures sont signées (ADR 0041). */
    callerIsGm: boolean;
    locale: Locale;
  },
): Promise<{ ok: true; faits: string[] } | { ok: false; reason: "plus_en_attente" }> {
  const stamp = turnStamp(p.combat.round, p.combat.turn_index);
  const usageLanceur = usageDe(p.lanceur);
  let lu: z.infer<typeof zEnAttente> | null = null;
  try {
    const essai = zEnAttente.safeParse(JSON.parse(usageLanceur.once[SORT_DE_MONSTRE_EN_ATTENTE] ?? "null"));
    lu = essai.success ? essai.data : null;
  } catch (e) {
    console.error("Sort de monstre suspendu illisible", e);
  }

  // Avant toute écriture : le personnage peut-il encore payer Contresort (réaction libre, emplacement) ?
  const ctx = p.contrer && p.reacteur.entity_id ? await resolveCharacterActionContext(supabase, p.reacteur.entity_id, p.campaignId, p.locale) : null;
  const offres = ctx ? await reactionsDuPj(supabase, { ctx, campaignId: p.campaignId, combat: p.combat, ligne: p.reacteur, evenement: { event: "spell_cast", relation: "enemy", distanceM: null } }) : [];
  const contre = offres.find((o) => (o.activation.event_operations ?? []).some((op) => op.op === "cancel"));
  const contreVraiment = lu !== null && lu.stamp === stamp && ctx !== null && contre !== undefined;

  // Toutes les offres sur ce sort tombent, le sort quitte la ligne du lanceur ; qui contre date sa réaction.
  const offre = { regle: CONTRESORT, sourceId: p.lanceur.id };
  const ecrits: { id: string; usage: ReturnType<typeof usageDe> }[] = [];
  for (const l of p.lignes) {
    if (l.id === p.lanceur.id) continue;
    const u = usageDe(l);
    if (l.id === p.reacteur.id) ecrits.push({ id: l.id, usage: retirerOffreDeReaction(u, offre, contreVraiment ? stamp : undefined) });
    else if (offresDeReaction(u.once, stamp).some((o) => o.regle === CONTRESORT && o.sourceId === p.lanceur.id)) ecrits.push({ id: l.id, usage: retirerOffreDeReaction(u, offre) });
  }
  const { [SORT_DE_MONSTRE_EN_ATTENTE]: _retire, ...reste } = usageLanceur.once;
  void _retire;
  // V4-169 (ADR 0168) : le sort suspendu se prend d'abord, en une fois dans la base ; une seconde réponse (la joueuse et le MJ au même instant) est refusée.
  if (usageLanceur.once[SORT_DE_MONSTRE_EN_ATTENTE] !== undefined) {
    const pris = await prendreOffre(supabase, { campaignId: p.campaignId, id: p.lanceur.id, cle: SORT_DE_MONSTRE_EN_ATTENTE, usage: { ...usageLanceur, once: reste } });
    if (!pris) return { ok: false, reason: "plus_en_attente" };
  } else {
    ecrits.push({ id: p.lanceur.id, usage: { ...usageLanceur, once: reste } });
  }
  await ecrireComptes(supabase, { campaignId: p.campaignId, callerIsGm: p.callerIsGm, lignes: ecrits });
  if (!lu || lu.stamp !== stamp) return { ok: false, reason: "plus_en_attente" };

  const faits: string[] = [];
  if (p.contrer && contreVraiment && ctx && contre) {
    const fiche = await ficheDe(supabase, p.lanceur, p.campaignId, p.locale, !p.callerIsGm);
    // V4-197 (Voleur de sorts) : le sort à voler (son niveau) et la caractéristique d'incantation du lanceur.
    const incantation = fiche ? incantationDuPnj(fiche.actions) : null;
    const cleLancee = lu.quoi.kind === "sort" ? lu.quoi.cle : null;
    const sortLance = cleLancee ? incantation?.sorts.find((x) => x.key === cleLancee) : undefined;
    // Sa fiche de sort (son niveau, son nom traduit) : V4-166, lue aussi pour nommer le sort contré au journal (« Boule de feu », pas « fireball »).
    const ficheDuSort = sortLance && incantation ? (await chargerSortsDesPnj(supabase, { campaignId: p.campaignId, incantations: [{ ...incantation, sorts: [sortLance] }], locale: p.locale })).get(sortLance.key) : undefined;
    const nomDuSort = lu.quoi.kind === "sort" ? (ficheDuSort?.nom ?? sortLance?.nom ?? lu.quoi.cle) : lu.quoi.nom;
    const niveauLance = sortLance?.niveauLance ?? ficheDuSort?.niveau;
    const issue = await contrerLeSortDUnPnj(supabase, {
      ctx,
      campaignId: p.campaignId,
      callerId: p.userId,
      regle: contre.regle,
      label: contre.label,
      pnj: p.lanceur,
      sortNom: `Le sort de ${p.lanceur.label} (${nomDuSort})`,
      ...(fiche ? { bonusDuPnj: fiche.sauvegarde } : {}),
      ...(sortLance && niveauLance !== undefined ? { sort: { cle: sortLance.key, niveau: niveauLance, ...(ficheDuSort ? { nom: ficheDuSort.nom } : {}) } } : {}),
      ...(incantation ? { caracIncantation: incantation.caracteristique } : {}),
      peutEcrireLePnj: p.callerIsGm,
    });
    faits.push(...issue.faits);
    // V4-197 : annulé pour celui qui réagit seulement ; le sort part sur les autres cibles cochées.
    if (issue.annule && issue.seulSurSoi) {
      const restantes = lu.cibleIds.filter((id) => id !== p.reacteur.id);
      if (restantes.length === 0) return { ok: true, faits };
      lu = { ...lu, cibleIds: restantes };
    } else if (issue.annule) {
      await journalCombatEvent(supabase, p.combat, { target: "participant", targetId: p.reacteur.id, before: p.reacteur, after: p.reacteur, note: faits.join(" "), actorUserId: p.userId, actor: p.callerIsGm ? "gm" : "player" });
      return { ok: true, faits };
    }
  } else if (p.contrer) {
    faits.push(`${p.reacteur.label} ne peut plus contrer : le sort part.`);
  } else {
    faits.push(`${p.reacteur.label} laisse ${p.lanceur.label} lancer son sort.`);
  }
  // Les lignes relues (les comptes de tour viennent de changer), par la lecture signée pour une joueuse.
  const relues = p.callerIsGm ? await listCombatParticipants(supabase, p.combat.id) : await readCombatParticipantsSigned(supabase, { campaignId: p.campaignId, combatId: p.combat.id });
  const r = await jouer(supabase, { campaignId: p.campaignId, userId: p.userId, acteurId: p.lanceur.id, quoi: lu.quoi, cibleIds: lu.cibleIds, locale: p.locale, combat: p.combat, lignes: relues, sansContresort: true, callerIsGm: p.callerIsGm, avant: faits });
  if (!r.ok) return { ok: true, faits: [...faits, `Le sort de ${p.lanceur.label} ne part pas (${r.reason}).`] };
  return { ok: true, faits: r.faits };
}
