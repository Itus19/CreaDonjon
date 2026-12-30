import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import type { AnnonceDeDeplacement } from "@/src/core/rules/annonceDeDeplacement";
import { attaquesDuConvoque, creatureProfile, niveauDuConvoque, varianteDeLEtiquette, varianteDuProfil } from "@/src/core/rules/convocation";
import type { ActiveDurableEffect } from "@/src/core/rules/durableEffects";
import { distance } from "@/src/core/rules/geometry";
import { DAMAGE_TYPE_LABELS_FR, empecheDAgir, type NpcAttack } from "@/src/core/rules/npcRolls";
import { effetDEtatsDuSort } from "@/src/core/rules/npcSpells";
import { reactionLibreCeRound } from "@/src/core/rules/opportunite";
import { beneficiaireDesPvTemporaires, coupsALaTouche, etatsDesCavaliers, figerCavaliers, lancerDes, nomSansMention, riposteDuConvoque, RIPOSTE_DU_CONVOQUE, soinDuConvoque, type RiposteDuConvoque, type SoinDuConvoque } from "@/src/core/rules/pouvoirsDuConvoque";
import { poserOffreDeReaction } from "@/src/core/rules/reactionsAuxEvenements";
import { turnStamp, turnUsageOf } from "@/src/core/rules/rollWindow";
import { estObjetDeSort } from "@/src/core/rules/targeting";
import type { ResolvedEffect } from "@/src/core/rules/triggers";
import { vitesseDeDeplacement, vitessesAvecVariante } from "@/src/core/rules/vitessesCreature";
import { resoudreCoup } from "@/src/core/rules/zones";
import type { CreatureActionPlay } from "@/src/core/schemas/rule-blocks/creatureBlocks";
import { updateCombatParticipant, type CombatParticipantRow, type CombatRow } from "@/src/server/repos/combats";
import { actorNumbersFor } from "@/src/server/services/actorNumbers";
import { resolveCharacterActionContext } from "@/src/server/services/characterActions";
import { orderParticipants } from "@/src/server/services/combatOrder";
import { getParticipantCharacteristics } from "@/src/server/services/combats";
import { applySignedEngineChange, cleDesJetons } from "@/src/server/services/engineSigning";
import { signerTeleport } from "@/src/server/services/jetonsDeDeplacement";
import { effetsDuCombat, porteurDeLaLigne } from "@/src/server/services/marquesEtTransferts";
import { serverRng } from "@/src/server/services/rng";
import { campDeLaLigne, posOf } from "@/src/server/services/zonesLecture";

type TypedClient = SupabaseClient<Database>;

const etatsDe = (l: CombatParticipantRow): string[] => (Array.isArray(l.conditions) ? l.conditions.filter((c): c is string => typeof c === "string") : []);

/**
 * V4-258 — les pouvoirs d'une créature convoquée à la table, autour des fonctions pures de `pouvoirsDuConvoque.ts` :
 * ce que subit qui la frappe, ce que sa touche fait en plus, sa riposte offerte. Les réponses (la riposte jouée, le
 * soin) sont dans `gestesDuConvoqueTable.ts`.
 */

/** Une créature convoquée, sa fiche chiffrée avec les nombres de son maître. */
export interface ConvoqueLu {
  maitre: CombatParticipantRow & { entity_id: string };
  refs: Readonly<Record<string, number>>;
  attaques: NpcAttack[];
  riposte: RiposteDuConvoque | null;
  soin: SoinDuConvoque | null;
  vitesse: number;
}

/** Coût (QUOTAS) : la fiche de la créature et celle de son maître ; `null` sans maître à fiche ni profil en formules. */
export async function lireLeConvoque(supabase: TypedClient, p: { ligne: CombatParticipantRow; lignes: readonly CombatParticipantRow[]; campaignId: string; locale: Locale }): Promise<ConvoqueLu | null> {
  const maitre = p.ligne.summoned_by && !estObjetDeSort(p.ligne) ? p.lignes.find((l) => l.id === p.ligne.summoned_by) : undefined;
  if (!maitre?.entity_id) return null;
  const car = await getParticipantCharacteristics(supabase, { participant: p.ligne, campaignId: p.campaignId, locale: p.locale });
  if (car.kind !== "monster" || !car.statBlock.profile_formulas) return null;
  const ctx = await resolveCharacterActionContext(supabase, maitre.entity_id, p.campaignId, p.locale);
  if (!ctx) return null;
  const nombres = actorNumbersFor(ctx, p.ligne.source_rule_key ?? "");
  const id = varianteDeLEtiquette(car.statBlock, p.ligne.label);
  const variante = varianteDuProfil(car.statBlock, id);
  const niveau = niveauDuConvoque(car.statBlock, nombres, id, p.ligne.hp_max);
  const refs = niveau === null ? nombres : { ...nombres, "slot.level": niveau };
  const actions = (car.actions?.actions ?? []).map((a) => ({ ...a, description: a.description ?? "" }));
  return {
    maitre: { ...maitre, entity_id: maitre.entity_id },
    refs,
    attaques: attaquesDuConvoque(actions, creatureProfile(car.statBlock, refs, id), refs, variante).attaques,
    riposte: riposteDuConvoque(actions),
    soin: soinDuConvoque(actions, refs),
    vitesse: vitesseDeDeplacement(vitessesAvecVariante(car.statBlock.speed, variante?.speed)),
  };
}

/**
 * Ce que subit qui vient de toucher au corps à corps une créature qui brûle à la touche (`touched`). Coût : une
 * lecture des effets du combat, seulement quand la cible est une créature convoquée.
 */
export async function brulureALaTouche(
  supabase: TypedClient,
  p: { campaignId: string; combatId: string; cible: CombatParticipantRow; attaquant: CombatParticipantRow; pcEntityIds: ReadonlySet<string>; callerIsGm: boolean },
): Promise<{ effects: ResolvedEffect[]; faits: string[] }> {
  if (!p.cible.summoned_by || estObjetDeSort(p.cible)) return { effects: [], faits: [] };
  const effets = await effetsDuCombat(supabase, { campaignId: p.campaignId, combatId: p.combatId, participants: [p.cible], pcEntityIds: p.pcEntityIds, callerIsGm: p.callerIsGm });
  const effects: ResolvedEffect[] = [];
  const faits: string[] = [];
  for (const { zone, coup } of coupsALaTouche(effets, porteurDeLaLigne(p.cible, p.pcEntityIds))) {
    const issue = resoudreCoup(coup, null, serverRng);
    if (!issue.degats) continue;
    effects.push({ action: "deal_damage", who: `participant:${p.attaquant.id}`, amount: issue.degats.amount, damage_type: issue.degats.damage_type });
    faits.push(`${zone.label} : ${p.attaquant.label} subit ${issue.degats.amount} dégâts ${DAMAGE_TYPE_LABELS_FR[issue.degats.damage_type] ?? issue.degats.damage_type}.`);
  }
  return { effects, faits };
}

/** L'effet qui tient un état posé par une touche jusqu'à la fin du prochain tour de la cible. */
export function tenueDuCavalier(p: { nom: string; etats: readonly string[]; porteur: string; cibleId: string; attaquantId: string; round: number; aSonTour: boolean }): ActiveDurableEffect {
  const effet = effetDEtatsDuSort({ sortKey: "touche-de-convoque", nom: `${p.nom} (${p.etats.join(", ")})`, porteur: p.porteur, lanceurId: p.attaquantId, etats: p.etats, concentration: false, repete: null, round: p.round });
  return { ...effet, instanceId: `touche:${p.attaquantId}:${p.cibleId}:${p.round}`, untilTurnEnd: { actor: `participant:${p.cibleId}`, left: p.aSonTour ? 2 : 1 } };
}

export interface SuiteDeLaTouche {
  effects: ResolvedEffect[];
  faits: string[];
  /** À écrire après les dégâts, si les états ont pris (une immunité les refuse). */
  tenue: { etats: string[]; effet: ActiveDurableEffect } | null;
  annonce: AnnonceDeDeplacement | null;
}

/** Ce que la touche d'une créature fait en plus de ses dégâts (`play.riders`). Coût : rien sans cavalier ; sinon rien de plus que les lignes du combat, déjà lues. */
export async function suiteDeLaTouche(
  supabase: TypedClient,
  p: { play: CreatureActionPlay | undefined; nom: string; attaquant: CombatParticipantRow; cible: CombatParticipantRow; lignes: readonly CombatParticipantRow[]; combat: CombatRow; campaignId: string; pcEntityIds: ReadonlySet<string>; locale: Locale },
): Promise<SuiteDeLaTouche | null> {
  const riders = p.play?.riders;
  if (!riders) return null;
  // Un nombre du lanceur dans une brique : sa fiche est lue ; sinon rien de plus.
  let cavaliers = figerCavaliers(riders, {});
  if (cavaliers.length < riders.length) cavaliers = figerCavaliers(riders, (await lireLeConvoque(supabase, { ligne: p.attaquant, lignes: p.lignes, campaignId: p.campaignId, locale: p.locale }))?.refs ?? {});
  const suite: SuiteDeLaTouche = { effects: [], faits: [], tenue: null, annonce: null };
  const nom = nomSansMention(p.nom);
  const etats = etatsDesCavaliers(cavaliers, etatsDe(p.cible));
  if (etats.length > 0) {
    for (const key of etats) suite.effects.push({ action: "apply_condition", who: `participant:${p.cible.id}`, key });
    const aSonTour = orderParticipants([...p.lignes])[p.combat.turn_index]?.id === p.cible.id;
    suite.tenue = { etats, effet: tenueDuCavalier({ nom, etats, porteur: porteurDeLaLigne(p.cible, p.pcEntityIds), cibleId: p.cible.id, attaquantId: p.attaquant.id, round: p.combat.round, aSonTour }) };
  }
  for (const c of cavaliers) {
    if (c.kind === "temp_hp") {
      const montant = lancerDes(c, serverRng);
      const camp = campDeLaLigne(p.attaquant, p.pcEntityIds);
      const la = posOf(p.cible);
      const candidats = p.lignes
        .filter((l) => !estObjetDeSort(l) && campDeLaLigne(l, p.pcEntityIds) === camp && l.hp_current !== null && l.hp_max !== null)
        .map((l) => ({ id: l.id, label: l.label, pv: l.hp_current ?? 0, pvMax: l.hp_max ?? 1, temp: l.temp_hp, distance: ((ici) => (ici && la ? distance(ici, la) : null))(posOf(l)) }));
      const recoit = beneficiaireDesPvTemporaires(candidats, p.attaquant.id, c.metres, montant);
      if (recoit) {
        suite.effects.push({ action: "temp_hp", who: `participant:${recoit.id}`, amount: montant });
        suite.faits.push(`${nom} : ${recoit.label} reçoit ${montant} PV temporaires.`);
      } else suite.faits.push(`${nom} : ${montant} PV temporaires, dont personne n'a l'usage.`);
    }
    if (c.kind === "teleport") {
      const maitre = p.attaquant.summoned_by ? p.lignes.find((l) => l.id === p.attaquant.summoned_by) : undefined;
      const annonce: AnnonceDeDeplacement = { cause: nom, cible: p.attaquant.label, metres: c.metres, sens: "teleporter" };
      suite.annonce =
        posOf(p.attaquant) && maitre?.entity_id
          ? { ...annonce, pose: { jeton: signerTeleport({ combatId: p.combat.id, participantId: p.attaquant.id, entityId: maitre.entity_id, porteeM: c.metres, decrit: false }, cleDesJetons()), participantId: p.attaquant.id, porteeM: c.metres } }
          : annonce;
      suite.faits.push(`${nom} : ${p.attaquant.label} peut se téléporter jusqu'à ${String(c.metres).replace(".", ",")} m.`);
    }
  }
  return suite;
}

/**
 * Une créature convoquée vient de subir des dégâts de quelqu'un, encore debout : sa riposte (`play.riposte`) s'offre
 * sous sa ligne, comme Représailles (V4-109). Rien n'est lancé d'office. Coût : rien pour une créature qui n'est pas
 * convoquée ou dont la réaction est prise ; sinon sa fiche et celle de son maître, une écriture de sa ligne.
 */
export async function proposerLaRiposte(
  supabase: TypedClient,
  p: { campaignId: string; combat: CombatRow; convoque: CombatParticipantRow; source: CombatParticipantRow; lignes: readonly CombatParticipantRow[]; callerIsGm: boolean; locale: Locale },
): Promise<string[]> {
  if (!p.convoque.summoned_by || estObjetDeSort(p.convoque) || p.source.id === p.convoque.id) return [];
  const usage = turnUsageOf(p.convoque.turn_usage);
  if (!reactionLibreCeRound(usage, p.combat.round) || empecheDAgir(etatsDe(p.convoque), []) !== null) return [];
  const lu = await lireLeConvoque(supabase, { ligne: p.convoque, lignes: p.lignes, campaignId: p.campaignId, locale: p.locale });
  if (!lu?.riposte) return [];
  const suite = poserOffreDeReaction(usage, { regle: RIPOSTE_DU_CONVOQUE, sourceId: p.source.id }, turnStamp(p.combat.round, p.combat.turn_index));
  if (p.callerIsGm) await updateCombatParticipant(supabase, p.convoque.id, { turnUsage: suite as unknown as Json });
  else await applySignedEngineChange(supabase, { campaignId: p.campaignId, changes: [{ kind: "turn_usage", id: p.convoque.id, turn_usage: suite }] });
  return [`${p.convoque.label} peut répondre à ${p.source.label} (${lu.riposte.nom}).`];
}
