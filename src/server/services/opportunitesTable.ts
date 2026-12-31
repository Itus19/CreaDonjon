import { actionDeFiche } from "@/src/core/rules/actionDeCreature";
import "server-only";
import { epargneDuReplacement } from "@/src/core/rules/ordreALAllie";
import { demiDeplacementRestant, poserDemiDeplacement, suiteDeLOpportunite } from "@/src/core/rules/vengeurImplacable";
import type { DeSaisi } from "@/src/core/dice/deLaTable";
import { reponseDUnePersonne } from "@/src/server/services/reponseSaisieParLeMj";
import { definitionsDEtatsDeLaCampagne } from "@/src/server/services/definitionsDEtats";
import { estObjetDeSort } from "@/src/core/rules/targeting";
import { volSansOpportunite } from "@/src/core/rules/convocation";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { lireLeConvoque } from "@/src/server/services/pouvoirsDuConvoqueTable";
import type { Locale } from "@/src/i18n/request";
import { CONTACT_METRES, distance, type Point } from "@/src/core/rules/geometry";
import { allongeDuPnj, cleDOpportunite, offresOuvertes, poserOffre, reactionLibreCeRound, retirerOffre, sortDeLAllongeEnChemin } from "@/src/core/rules/opportunite";
import { opportuniteInterdite } from "@/src/core/rules/barbare";
import { DAMAGE_TYPE_LABELS_FR, empecheDAgir, moyenneDegats, npcAttacks, resoudreAttaquePnj, type NpcAttack } from "@/src/core/rules/npcRolls";
import { EMPTY_TURN_USAGE, outcomeOf, turnStamp, zTurnUsage, type TurnUsage } from "@/src/core/rules/rollWindow";
import { budgetForTurn, ownTurnStamp } from "@/src/core/rules/turnBudget";
import { zStatblockBlockData } from "@/src/core/schemas/blocks/statblock";
import { listBlocksByTypeForEntities } from "@/src/server/repos/blocks";
import { getClaimedCharacterEntityId, listCampaignCharacters } from "@/src/server/repos/campaigns";
import { getCombatById, listCombatParticipants, listPlayerCombatViewRows, updateCombatParticipant, type CombatParticipantRow, type CombatRow } from "@/src/server/repos/combats";
import { checkCombatAccess, getParticipantCharacteristics, journalCombatEvent, orderParticipants } from "@/src/server/services/combats";
import { applySignedEngineChange, readCombatParticipantsSigned } from "@/src/server/services/engineSigning";
import { serverRng } from "@/src/server/services/rng";
import { gatherReactors, interveneOnRoll } from "@/src/server/services/rollWindows";
import { jetAuPassageDuPj } from "@/src/server/services/jetDuPjEnReaction";
import { applyResolvedEffects } from "@/src/server/services/targetedRoll";
import { cauchemarDeLaHorde } from "@/src/server/services/rodeurEnCombat";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-65 (esquisse A, choix de l'auteur, 9 décembre 2026) — l'attaque
 * d'opportunité à la table. Un jeton déplacé sort de l'allonge d'ennemis :
 * chacun qui peut réagir reçoit une offre sur SA ligne (`poserOffre`, dans
 * `turn_usage.once`), que le MJ voit sous la ligne dans le suivi d'initiative
 * et la joueuse dans son écran de combat. Rien n'est lancé d'office : le MJ
 * décide pour ses monstres, la joueuse pour son personnage. « Frapper au
 * passage » : le serveur lance l'attaque et les dégâts (règle 8), date la
 * réaction, journalise (annulable). « Laisser partir » : l'offre tombe.
 */

const usageDe = (p: CombatParticipantRow): TurnUsage => {
  const lu = zTurnUsage.safeParse(p.turn_usage);
  return lu.success ? lu.data : EMPTY_TURN_USAGE;
};
const conditionsDe = (p: CombatParticipantRow): string[] => (Array.isArray(p.conditions) ? p.conditions.filter((c): c is string => typeof c === "string") : []);

/** Le compte de tour réécrit : directement par le MJ, par un changement signé pour une joueuse (ADR 0041). */
export async function ecrireComptes(supabase: TypedClient, p: { campaignId: string; callerIsGm: boolean; lignes: { id: string; usage: TurnUsage }[] }): Promise<void> {
  if (p.lignes.length === 0) return;
  if (p.callerIsGm) {
    for (const l of p.lignes) await updateCombatParticipant(supabase, l.id, { turnUsage: l.usage as unknown as Json });
    return;
  }
  await applySignedEngineChange(supabase, { campaignId: p.campaignId, changes: p.lignes.map((l) => ({ kind: "turn_usage" as const, id: l.id, turn_usage: l.usage })) });
}

/**
 * V4-169 (ADR 0168) — prend une offre : écrit le compte de tour seulement si la ligne porte encore la clé
 * de l'offre, par la fonction des changements signés (le MJ comme une joueuse, pour que la condition et
 * l'écriture se fassent en une fois dans la base). `false` : une autre réponse l'a prise avant.
 *
 * Coût : un appel à la base, avant tout jet.
 */
export async function prendreOffre(supabase: TypedClient, p: { campaignId: string; id: string; cle: string; usage: TurnUsage }): Promise<boolean> {
  try {
    await applySignedEngineChange(supabase, { campaignId: p.campaignId, changes: [{ kind: "turn_usage" as const, id: p.id, turn_usage: p.usage, expect_once: p.cle }] });
    return true;
  } catch (e) {
    if (e instanceof Error && e.message.includes("offre déjà prise")) return false;
    throw e;
  }
}

/** Ses actions écrites : le bloc de stats de sa fiche du wiki, ou la fiche de monstre du ruleset ; rien pour un personnage ou une saisie à la main. */
async function actionsDe(supabase: TypedClient, p: CombatParticipantRow, campaignId: string, locale: Locale = "fr"): Promise<{ name: string; text: string }[] | null> {
  if (p.source_kind === "entity" && p.entity_id) {
    const [bloc] = await listBlocksByTypeForEntities(supabase, [p.entity_id], "statblock");
    const lu = bloc ? zStatblockBlockData.safeParse(bloc.data) : null;
    return lu?.success ? lu.data.actions : null;
  }
  if (p.source_kind === "statblock" && p.rule_key) {
    const car = await getParticipantCharacteristics(supabase, { participant: p, campaignId, locale });
    return car.kind === "monster" ? (car.actions?.actions ?? []).map(actionDeFiche) : null;
  }
  return null;
}

/** La distance d'un point au pas (le segment de départ à arrivée). */
function distanceAuPas(q: Point, a: Point, b: Point): number {
  const l2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
  const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((q.x - a.x) * (b.x - a.x) + (q.y - a.y) * (b.y - a.y)) / l2));
  return distance(q, { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) });
}

const laPlusForte = (attaques: readonly NpcAttack[]): NpcAttack | null => attaques.filter((a) => a.melee).sort((a, b) => moyenneDegats(b) - moyenneDegats(a))[0] ?? null;

/**
 * Sa meilleure attaque au contact. V4-258 : une créature convoquée, dont la fiche est en formules, la tire des nombres
 * de son maître (`lireLeConvoque`, les deux fiches lues) ; les autres, du texte de leurs actions.
 */
async function attaqueAuContactDe(supabase: TypedClient, p: { ligne: CombatParticipantRow; lignes: readonly CombatParticipantRow[]; actions: readonly { name: string; text: string }[]; campaignId: string; locale?: Locale }): Promise<NpcAttack | null> {
  const lue = laPlusForte(npcAttacks(p.actions));
  if (lue || !p.ligne.summoned_by) return lue;
  return laPlusForte((await lireLeConvoque(supabase, { ligne: p.ligne, lignes: p.lignes, campaignId: p.campaignId, locale: p.locale ?? "fr" }))?.attaques ?? []);
}

/**
 * Après un déplacement de jeton (`moveParticipant`) : les offres posées, et la phrase du journal.
 * Un personnage frappe toujours (au moins à mains nues) ; un monstre s'il a une attaque au contact.
 *
 * Coût (docs/QUOTAS.md) : seulement en combat en cours, quand le jeton était déjà posé ; les lignes du
 * combat (lecture signée pour une joueuse), la fiche de la créature qui part (Repli aérien), les personnages de la campagne, la fiche de chaque ennemi
 * que le pas éloigne de son allonge ; une écriture par offre (une seule, signée, pour une joueuse).
 */
export async function proposerOpportunitesALaTable(
  supabase: TypedClient,
  params: { campaignId: string; combat: CombatRow; moverId: string; avant: Point; apres: Point; callerIsGm: boolean; /** V4-197 : les ennemis que ce pas n'expose pas (la cible d'un replacement sur ordre). */ epargnes?: readonly string[] }
): Promise<string[]> {
  const { combat } = params;
  if (combat.status !== "running") return [];
  const lignes = params.callerIsGm ? await listCombatParticipants(supabase, combat.id) : await readCombatParticipantsSigned(supabase, { campaignId: params.campaignId, combatId: combat.id });
  const ordre = orderParticipants(lignes);
  const rang = ordre.findIndex((p) => p.id === params.moverId);
  const partant = ordre[rang];
  // V4-107 : un objet de sort (l'Arme spirituelle) ne provoque pas d'attaque d'opportunité, et n'en fait pas.
  if (!partant || estObjetDeSort(partant)) return [];
  // Désengagé (V4-66) pendant son propre tour : personne ne frappe.
  if (budgetForTurn(usageDe(partant).budget, ownTurnStamp({ round: combat.round, turnIndex: combat.turn_index }, rang)).disengaged === true) return [];
  // V4-197 (Repli aérien, « Flyby ») : une créature qui vole et porte ce trait ne provoque rien (sa fiche lue, une lecture).
  if (partant.source_kind === "statblock" && partant.rule_key) {
    const car = await getParticipantCharacteristics(supabase, { participant: partant, campaignId: params.campaignId, locale: "fr" });
    if (car.kind === "monster" && volSansOpportunite(car.statBlock, car.traits?.traits ?? [], partant.label)) return [];
  }
  // V4-197 (Vengeur implacable) : le déplacement qui suit son attaque d'Opportunité, pendant ce tour-ci.
  // V4-197 (Vengeur implacable) : le pas pris sur le demi-déplacement d'après le coup ne provoque rien (sa longueur se compte au pas).
  if (demiDeplacementRestant(usageDe(partant).once, turnStamp(combat.round, combat.turn_index)) !== null) return [];

  // V4-197 (Manœuvre tactique) : replacé sur ordre, l'allié n'expose pas la cible de l'attaque ; les autres, si.
  const epargneSurOrdre = epargneDuReplacement(usageDe(partant).once, turnStamp(combat.round, combat.turn_index));
  const epargnes = new Set([...(params.epargnes ?? []), ...(epargneSurOrdre ? [epargneSurOrdre] : [])]);
  const pjs = new Set((await listCampaignCharacters(supabase, params.campaignId)).filter((c) => c.is_pc).map((c) => c.entity_id));
  const allie = (p: CombatParticipantRow) => p.is_ally || (p.entity_id !== null && pjs.has(p.entity_id));
  const stamp = turnStamp(combat.round, combat.turn_index);
  const offres: { ligne: CombatParticipantRow; usage: TurnUsage }[] = [];
  const definitions = await definitionsDEtatsDeLaCampagne(supabase, params.campaignId);
  for (const p of lignes) {
    if (p.id === partant.id || epargnes.has(p.id) || estObjetDeSort(p) || allie(p) === allie(partant) || p.pos_x === null || p.pos_y === null) continue;
    // V4-130 : stupéfiée par un Coup brutal, pas d'attaque d'opportunité.
    if ((p.hp_current ?? 1) <= 0 || empecheDAgir(conditionsDe(p), [], definitions) !== null || opportuniteInterdite(conditionsDe(p))) continue;
    const usage = usageDe(p);
    if (!reactionLibreCeRound(usage, combat.round)) continue;
    const ou = { x: Number(p.pos_x), y: Number(p.pos_y) };
    // Un premier filtre (allonge de 3 m au plus, le SRD courant) évite de lire les fiches de ceux que le pas ne frôle pas.
    if (distanceAuPas(ou, params.avant, params.apres) > 3 + 0.01) continue;
    const pj = p.entity_id !== null && pjs.has(p.entity_id);
    const actions = pj ? null : await actionsDe(supabase, p, params.campaignId);
    if (!pj && (!actions || (await attaqueAuContactDe(supabase, { ligne: p, lignes, actions, campaignId: params.campaignId })) === null)) continue;
    const allonge = actions ? allongeDuPnj(actions) : CONTACT_METRES;
    if (!sortDeLAllongeEnChemin({ depuis: params.avant, vers: params.apres, ennemi: ou, allonge })) continue;
    offres.push({ ligne: p, usage: poserOffre(usage, partant.id, stamp) });
  }
  await ecrireComptes(supabase, { campaignId: params.campaignId, callerIsGm: params.callerIsGm, lignes: offres.map((o) => ({ id: o.ligne.id, usage: o.usage })) });
  return offres.map((o) => `${partant.label} quitte l'allonge de ${o.ligne.label} : attaque d'opportunité possible.`);
}

export type RefusOpportuniteTable = "not_found" | "forbidden" | "plus_en_attente";

/**
 * La réponse à une offre : le MJ pour toute ligne, une joueuse pour son personnage ou la créature qu'elle pilote.
 *
 * Coût : le combat, l'accès, les lignes (lecture signée pour une joueuse) ; à la frappe, la fiche de
 * l'attaquant, ses jets, une écriture de sa ligne, les écritures des PV ; une ligne de journal.
 */
export async function repondreOpportuniteALaTable(
  supabase: TypedClient,
  params: { campaignId: string; combatId: string; userId: string; reactorId: string; moverId: string; frapper: boolean; locale: Locale; /** V4-162 */ tableDice?: readonly DeSaisi[] }
): Promise<{ ok: true; faits: string[] } | { ok: false; reason: RefusOpportuniteTable }> {
  const combat = await getCombatById(supabase, params.combatId);
  if (!combat || combat.campaign_id !== params.campaignId) return { ok: false, reason: "not_found" };
  if (combat.status !== "running") return { ok: false, reason: "plus_en_attente" };
  const callerIsGm = (await checkCombatAccess(supabase, { userId: params.userId, campaignId: params.campaignId, combatId: params.combatId, participantId: params.reactorId })) === "ok";
  if (!callerIsGm) {
    const mien = await getClaimedCharacterEntityId(supabase, { campaignId: params.campaignId, userId: params.userId });
    const vue = await listPlayerCombatViewRows(supabase, combat.id);
    const ligne = vue?.find((r) => r.id === params.reactorId);
    if (!ligne) return { ok: false, reason: "not_found" };
    if (ligne.side !== "ally" || ((mien === null || ligne.entity_id !== mien) && ligne.mine !== true)) return { ok: false, reason: "forbidden" };
  }
  const lignes = callerIsGm ? await listCombatParticipants(supabase, combat.id) : await readCombatParticipantsSigned(supabase, { campaignId: params.campaignId, combatId: combat.id });
  const attaquant = lignes.find((l) => l.id === params.reactorId);
  const partant = lignes.find((l) => l.id === params.moverId);
  if (!attaquant || !partant) return { ok: false, reason: "not_found" };
  const usage = usageDe(attaquant);
  const stamp = turnStamp(combat.round, combat.turn_index);
  if (!offresOuvertes(usage.once, stamp).includes(partant.id) || !reactionLibreCeRound(usage, combat.round)) return { ok: false, reason: "plus_en_attente" };

  let faits: string[];
  let degats = 0;
  // Lu avant de prendre l'offre : sans attaque au contact ni fiche, rien à frapper, l'offre reste.
  const actions = params.frapper ? await actionsDe(supabase, attaquant, params.campaignId, params.locale) : null;
  const attaque = actions ? await attaqueAuContactDe(supabase, { ligne: attaquant, lignes, actions, campaignId: params.campaignId, locale: params.locale }) : null;
  if (params.frapper && !attaque && !attaquant.entity_id) return { ok: false, reason: "plus_en_attente" };
  // V4-169 (ADR 0168) : l'offre se prend avant tout jet, en une fois dans la base ; la seconde réponse reçoit « plus en attente ».
  const apres = retirerOffre(usage, partant.id, params.frapper ? stamp : undefined);
  if (!(await prendreOffre(supabase, { campaignId: params.campaignId, id: attaquant.id, cle: cleDOpportunite(partant.id), usage: apres }))) return { ok: false, reason: "plus_en_attente" };
  if (!params.frapper) {
    faits = [`${attaquant.label} laisse partir ${partant.label}.`];
  } else {
    if (attaque) {
      // V4-173 (Cauchemar de la horde) : un rôdeur Chasseur qui l'a choisi impose le Désavantage.
      // La fiche n'est lue que pour un PJ qui part.
      const pjsDeLaCampagne = partant.entity_id ? (await listCampaignCharacters(supabase, params.campaignId)).filter((c) => c.is_pc) : [];
      const horde = pjsDeLaCampagne.some((c) => c.entity_id === partant.entity_id) && (await cauchemarDeLaHorde(supabase, { entityId: partant.entity_id, campaignId: params.campaignId, locale: params.locale }));
      const jet = resoudreAttaquePnj(attaque, partant.ac, serverRng, {}, horde ? "disadvantage" : "normal");
      const types = [...new Set(attaque.damage.map((d) => DAMAGE_TYPE_LABELS_FR[d.type] ?? d.type))].join(" et ");
      const phrase = `${attaquant.label} frappe ${partant.label} au passage (attaque d'opportunité${horde ? ", Cauchemar de la horde : désavantage" : ""}) avec ${attaque.name} : ${jet.total} (dé : ${jet.naturel})`;
      let touche = jet.touche;
      let enAttente = false;
      // Touché, et la cible est un personnage : peut-il réagir (Bouclier) ? La fenêtre de réaction de la table (ADR 0075).
      if (touche && partant.ac !== null && partant.entity_id) {
        if (pjsDeLaCampagne.some((c) => c.entity_id === partant.entity_id)) {
          const r = await interveneOnRoll(supabase, {
            callerIsGm,
            campaignId: params.campaignId,
            combat,
            roll: { kind: "attack", roller: `participant:${attaquant.id}`, target: partant.entity_id, natural: jet.naturel, total: jet.total, critRange: 20, ac: partant.ac, dc: null, acBonus: 0, damage: null, ...(jet.avantage ? { advantage: jet.avantage } : {}) },
            pool: await gatherReactors(supabase, { campaignId: params.campaignId, participants: lignes, pcs: pjsDeLaCampagne, loaded: [], locale: params.locale }),
            label: `${attaquant.label} : attaque d'opportunité sur ${partant.label}, ${jet.total}`,
            resume: { campaignId: params.campaignId, combatId: combat.id, attaquantId: attaquant.id, partantId: partant.id, degats: jet.degats, types, critique: jet.critique, phrase: `${phrase} contre CA ${partant.ac}` },
            origin: "table_opportunity",
            locale: params.locale,
          });
          if (r.kind === "window") enAttente = true;
          else touche = outcomeOf(r.roll) !== "miss";
        }
      }
      if (enAttente) {
        faits = [`${phrase} contre CA ${partant.ac} : le coup attend la réaction de ${partant.label}.`];
        degats = 0;
      } else {
        const verdict = touche === null ? "" : ` contre CA ${partant.ac} — ${touche ? "touché" : "raté"}`;
        faits = [`${phrase}${verdict}${touche && jet.critique ? " — critique" : ""}.` + (touche !== false ? ` Dégâts : ${jet.degats}${types ? ` ${types}` : ""}.` : "")];
        degats = touche !== false ? jet.degats : 0;
      }
    } else if (attaquant.entity_id) {
      const coup = await jetAuPassageDuPj(supabase, { callerId: params.userId, campaignId: params.campaignId, locale: params.locale, entityId: attaquant.entity_id, label: attaquant.label, cible: { label: partant.label, ac: partant.ac }, ...(params.tableDice ? { tableDice: params.tableDice } : {}) });
      faits = [coup.phrase];
      degats = coup.degats;
      // V4-197 (Vengeur implacable) : la cible touchée s'arrête là (marque Vitesse 0), le paladin peut bouger.
      const suite = suiteDeLOpportunite({ surLaTouche: coup.surLaTouche, assaillant: attaquant.label, cible: partant.label });
      if (suite.phrase) faits.push(suite.phrase);
      if (suite.marque) {
        const etats = [...new Set([...(Array.isArray(partant.conditions) ? partant.conditions.filter((c): c is string => typeof c === "string") : []), suite.marque])];
        if (callerIsGm) await updateCombatParticipant(supabase, partant.id, { conditions: etats });
        else await applySignedEngineChange(supabase, { campaignId: params.campaignId, changes: [{ kind: "participant", id: partant.id, conditions: etats }] });
      }
      // Le demi-déplacement qui suit ne provoque pas d'attaque d'Opportunité, le temps de ce tour (celui de la cible).
      if (coup.surLaTouche?.moveHalf) {
        const libre = { ...apres, once: poserDemiDeplacement(apres.once, stamp, coup.surLaTouche.vitesseMetres / 2) };
        if (callerIsGm) await updateCombatParticipant(supabase, attaquant.id, { turnUsage: libre as unknown as Json });
        else await applySignedEngineChange(supabase, { campaignId: params.campaignId, changes: [{ kind: "turn_usage", id: attaquant.id, turn_usage: libre }] });
      }
    } else {
      return { ok: false, reason: "plus_en_attente" };
    }
    if (degats > 0) {
      const { changes } = await applyResolvedEffects(supabase, {
        campaignId: params.campaignId,
        callerId: params.userId,
        actor: null,
        scene: null,
        spend: null,
        effects: [{ action: "deal_damage", who: `participant:${partant.id}`, amount: degats }],
        note: "Attaque d'opportunité",
        fromEventId: null,
        combatId: combat.id,
        participants: lignes,
        ...(callerIsGm ? { gmJournal: true } : { signedWrites: { ownEntityIds: new Set<string>() } }),
      });
      faits.push(...changes);
    }
  }
  // V4-162 : la réponse d'une joueuse saisie par le MJ se dit au journal.
  if (callerIsGm && (await reponseDUnePersonne(supabase, params.campaignId, attaquant))) faits = [...faits, "Réponse saisie par le MJ."];
  await journalCombatEvent(supabase, combat, {
    target: "participant",
    targetId: attaquant.id,
    // La ligne entière : « ↶ Annuler » la relit (ses PV, ses états…) et rend son compte de tour (la réaction, l'offre).
    before: attaquant,
    after: { ...attaquant, turn_usage: apres },
    note: faits.join(" "),
    actorUserId: params.userId,
    actor: callerIsGm ? "gm" : "player",
    restoreTurnUsage: true,
  });
  return { ok: true, faits };
}

/**
 * V4-65 — la reprise d'une attaque d'opportunité de la table suspendue par la réaction du personnage visé
 * (origine `table_opportunity`) : le coup tranché par le jet modifié (Bouclier : +5 à la CA), ses dégâts
 * par le cœur commun s'il porte, une ligne au journal du combat. Repris par l'auteur du jet, le MJ.
 *
 * Coût : le combat, ses lignes ; les écritures des PV s'il porte ; une ligne de journal.
 */
export async function reprendreOpportuniteTable(
  supabase: TypedClient,
  params: {
    callerId: string;
    touche: boolean;
    reprise: { campaignId: string; combatId: string; attaquantId: string; partantId: string; degats: number; types: string; critique: boolean; phrase: string };
  }
): Promise<string[]> {
  const r = params.reprise;
  const combat = await getCombatById(supabase, r.combatId);
  if (!combat || combat.campaign_id !== r.campaignId || combat.status !== "running") return ["Le combat n'est plus en cours : le coup n'est pas appliqué."];
  const lignes = await listCombatParticipants(supabase, combat.id);
  const attaquant = lignes.find((l) => l.id === r.attaquantId);
  const faits = [`${r.phrase}${params.touche ? ` — touché${r.critique ? " — critique" : ""}. Dégâts : ${r.degats}${r.types ? ` ${r.types}` : ""}.` : " — raté."}`];
  if (params.touche && r.degats > 0) {
    const { changes } = await applyResolvedEffects(supabase, {
      campaignId: r.campaignId,
      callerId: params.callerId,
      actor: null,
      scene: null,
      spend: null,
      effects: [{ action: "deal_damage", who: `participant:${r.partantId}`, amount: r.degats }],
      note: "Attaque d'opportunité",
      fromEventId: null,
      combatId: combat.id,
      participants: lignes,
      gmJournal: true,
    });
    faits.push(...changes);
  }
  if (attaquant) {
    await journalCombatEvent(supabase, combat, { target: "participant", targetId: attaquant.id, before: attaquant, after: attaquant, note: faits.join(" "), actorUserId: params.callerId, actor: "gm" });
  }
  return faits;
}
