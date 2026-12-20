import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import { allieEtEnnemi, regleDeLOrdre, replacementDuCompagnon } from "@/src/core/rules/ordreALAllie";
import type { Point } from "@/src/core/rules/geometry";
import { vitesseDeDeplacement, vitessesDeLaPhrase } from "@/src/core/rules/vitessesCreature";
import { getSceneState } from "@/src/server/repos/sceneStates";
import { planDeLaPiece } from "@/src/server/services/scenePlan";
import { DAMAGE_TYPE_LABELS_FR, npcAttacks, resoudreAttaquePnj, type ActionDeFiche, type NpcAttack } from "@/src/core/rules/npcRolls";
import { reactionLibreCeRound } from "@/src/core/rules/opportunite";
import { poserOffreDeReaction } from "@/src/core/rules/reactionsAuxEvenements";
import { turnStamp } from "@/src/core/rules/rollWindow";
import type { ResolvedEffect } from "@/src/core/rules/triggers";
import { zStatblockBlockData } from "@/src/core/schemas/blocks/statblock";
import { listBlocksByTypeForEntities } from "@/src/server/repos/blocks";
import { updateCombatParticipant, type CombatParticipantRow, type CombatRow } from "@/src/server/repos/combats";
import { applySignedEngineChange } from "@/src/server/services/engineSigning";
import { loadMonsterBlocks } from "@/src/server/services/participantSave";
import { depenserReaction, usageDe } from "@/src/server/services/reactionDuParticipant";
import { serverRng } from "@/src/server/services/rng";
import { applyResolvedEffects, targetDamageDefenses } from "@/src/server/services/targetedRoll";

type TypedClient = SupabaseClient<Database>;

export type OffreDOrdre = { kind: "attack"; faces: number } | { kind: "half_move" };

/**
 * V4-197 (Instruction, Manœuvre tactique ; esquisse A) — l'ordre donné à un
 * allié, après l'activation qui le donne (`ally_offer`) : parmi ses deux cibles,
 * l'allié et l'ennemi (`allieEtEnnemi`). À la table, l'allié reçoit l'offre sous
 * sa ligne (sa joueuse répond ; le MJ pour un PNJ allié) ; en solo, un
 * compagnon répond d'office : il frappe, ou se replace. Sans Réaction libre ce
 * round, l'ordre tombe.
 *
 * Coût : rien de lu en plus (les lignes sont là) ; une écriture de la ligne de
 * l'allié ; en solo, la fiche du compagnon et l'écriture du coup.
 */
export async function donnerLOrdre(
  supabase: TypedClient,
  p: {
    campaignId: string;
    combat: CombatRow;
    lignes: readonly CombatParticipantRow[];
    acteurEntityId: string;
    cibles: readonly string[];
    offre: OffreDOrdre;
    solo: boolean;
    pcEntityIds: ReadonlySet<string>;
    callerIsGm: boolean;
    callerId: string;
    worldId: string;
    locale: Locale;
  }
): Promise<string[]> {
  const estPj = (l: CombatParticipantRow) => l.entity_id !== null && p.pcEntityIds.has(l.entity_id);
  const auteur = p.lignes.find((l) => l.entity_id === p.acteurEntityId) ?? null;
  const camp = auteur ? auteur.is_ally || estPj(auteur) : true;
  const vues = p.cibles.flatMap((id) => {
    const l = p.lignes.find((x) => x.id === id);
    return l ? [{ id: l.id, allie: l.is_ally || estPj(l), ligne: l }] : [];
  });
  const paire = allieEtEnnemi(vues, { camp, auteur: auteur?.id ?? null });
  if (!paire) return ["L'ordre demande un allié et un ennemi parmi les cibles."];
  const allie = paire.allie.ligne;
  const ennemi = paire.ennemi.ligne;
  if ((allie.hp_current ?? 1) <= 0) return [`${allie.label} est à terre : l'ordre tombe.`];
  if (!reactionLibreCeRound(usageDe(allie), p.combat.round)) return [`${allie.label} a déjà joué sa Réaction ce round : l'ordre tombe.`];

  // En solo, un compagnon (pas un PJ) répond d'office.
  if (p.solo && !estPj(allie)) {
    await depenserReaction(supabase, allie, p.combat, p.callerId);
    if (p.offre.kind === "half_move") return replacerLeCompagnon(supabase, { ...p, compagnon: allie, cible: ennemi, estPj });
    return frappeDuCompagnon(supabase, { ...p, compagnon: allie, cible: ennemi, faces: p.offre.faces, lignes: p.lignes });
  }

  const usage = poserOffreDeReaction(usageDe(allie), { regle: regleDeLOrdre(p.offre), sourceId: ennemi.id }, turnStamp(p.combat.round, p.combat.turn_index));
  if (p.callerIsGm) await updateCombatParticipant(supabase, allie.id, { turnUsage: usage as unknown as Json });
  else await applySignedEngineChange(supabase, { campaignId: p.campaignId, changes: [{ kind: "turn_usage", id: allie.id, turn_usage: usage }] });
  return [
    p.offre.kind === "attack"
      ? `${allie.label} reçoit l'ordre de frapper ${ennemi.label} (sa Réaction, +1d${p.offre.faces} aux dégâts).`
      : `${allie.label} reçoit l'ordre de se replacer (sa Réaction, la moitié de sa Vitesse, sans attaque d'Opportunité de ${ennemi.label}).`,
  ];
}

/** Les attaques du bloc d'un PNJ allié : la fiche de son entité, sinon celle du monstre du catalogue. */
async function attaquesDuBloc(supabase: TypedClient, l: CombatParticipantRow, worldId: string): Promise<NpcAttack[]> {
  if (l.entity_id) {
    const [b] = await listBlocksByTypeForEntities(supabase, [l.entity_id], "statblock");
    const lu = b ? zStatblockBlockData.safeParse(b.data) : null;
    if (lu?.success) return npcAttacks(lu.data.actions);
  }
  if (!l.rule_key) return [];
  const bloc = await loadMonsterBlocks(supabase, { worldId, ruleKey: l.rule_key, locale: "fr" });
  return npcAttacks((bloc?.actions ?? []).map((a): ActionDeFiche => ({ name: a.name, text: a.description ?? "" })));
}

/**
 * La frappe d'un PNJ allié sur ordre (sa Réaction déjà comptée par l'appelant) : la première attaque de son bloc
 * qui porte des dégâts, corps à corps d'abord ; le dé de l'ordre en plus s'il touche. Dés du serveur (règle 8).
 */
export async function frappeDuCompagnon(
  supabase: TypedClient,
  p: { campaignId: string; combat: CombatRow; lignes: readonly CombatParticipantRow[]; compagnon: CombatParticipantRow; cible: CombatParticipantRow; faces: number; callerId: string; callerIsGm: boolean; worldId: string; locale: Locale }
): Promise<string[]> {
  const utiles = (await attaquesDuBloc(supabase, p.compagnon, p.worldId)).filter((a) => a.damage.length > 0);
  const attaque = utiles.find((a) => a.melee) ?? utiles[0] ?? null;
  if (!attaque) return [`${p.compagnon.label} n'a aucune attaque que le moteur sache jouer : le MJ la joue.`];
  if (p.cible.ac === null) return [`${p.compagnon.label} frappe ${p.cible.label} (${attaque.name}) : CA inconnue, le MJ tranche (+1d${p.faces} aux dégâts s'il touche).`];
  const jet = resoudreAttaquePnj(attaque, p.cible.ac, serverRng);
  const intro = `${p.compagnon.label} frappe ${p.cible.label} sur ordre : ${attaque.name}, ${jet.total} (dé : ${jet.naturel})`;
  if (!jet.touche) return [`${intro} contre CA ${p.cible.ac} : raté.`];
  // Le dé de l'ordre, doublé sur un critique.
  const enPlus = Array.from({ length: jet.critique ? 2 : 1 }, () => serverRng.nextInt(p.faces) + 1).reduce((a, b) => a + b, 0);
  const parts = jet.parts.filter((x) => x.amount > 0);
  const effets: ResolvedEffect[] = parts.map((x, i) => ({ action: "deal_damage", who: `participant:${p.cible.id}`, amount: x.amount + (i === 0 ? enPlus : 0), damage_type: x.type, ...(jet.critique ? { critical: true } : {}) }));
  const types = [...new Set(parts.map((x) => DAMAGE_TYPE_LABELS_FR[x.type] ?? x.type))].join(" et ");
  const faits = [`${intro} contre CA ${p.cible.ac} : touché${jet.critique ? " (critique)" : ""}. Dégâts : ${jet.degats + enPlus}${types ? ` ${types}` : ""} (dont ${enPlus} de l'ordre).`];
  if (effets.length > 0) {
    const defenses = await targetDamageDefenses(supabase, { target: p.cible, isPc: false, campaignId: p.campaignId, worldId: p.worldId, locale: p.locale });
    const { changes } = await applyResolvedEffects(supabase, {
      campaignId: p.campaignId,
      callerId: p.callerId,
      actor: null,
      scene: null,
      spend: null,
      effects: effets,
      note: `Frappe sur ordre de ${p.compagnon.label}`,
      fromEventId: null,
      combatId: p.combat.id,
      participants: [...p.lignes],
      defenses: { [`participant:${p.cible.id}`]: defenses },
      ...(p.callerIsGm ? { gmJournal: true } : { signedWrites: { ownEntityIds: new Set<string>() } }),
    });
    faits.push(...changes);
  }
  return faits;
}

/**
 * V4-197 (Manœuvre tactique, solo) : le compagnon se replace d'office sur le plan de la pièce (`replacementDuCompagnon`) :
 * il s'écarte de la moitié de sa Vitesse, sans exposer un autre ennemi ; son jeton bouge. Sans plan ni jetons posés,
 * la phrase seule (le combat se joue par zones, et la sienne ne change pas autour du personnage).
 *
 * Coût : la scène, le plan de la pièce et la fiche du compagnon (sa Vitesse) ; une écriture de sa position.
 */
async function replacerLeCompagnon(
  supabase: TypedClient,
  p: { campaignId: string; combat: CombatRow; lignes: readonly CombatParticipantRow[]; compagnon: CombatParticipantRow; cible: CombatParticipantRow; estPj: (l: CombatParticipantRow) => boolean; callerIsGm: boolean }
): Promise<string[]> {
  const sansPlan = [`${p.compagnon.label} se replace, de la moitié de sa Vitesse, sans attaque d'Opportunité de ${p.cible.label}.`];
  const at: Record<string, Point> = {};
  for (const l of p.lignes) if (l.pos_x !== null && l.pos_y !== null) at[l.id] = { x: Number(l.pos_x), y: Number(l.pos_y) };
  if (!at[p.compagnon.id] || !at[p.cible.id]) return sansPlan;
  const scene = await getSceneState(supabase, p.campaignId);
  const plan = scene ? (await planDeLaPiece(supabase, scene))?.plan ?? null : null;
  if (!plan) return sansPlan;
  let vitesse = 9;
  if (p.compagnon.entity_id) {
    const [b] = await listBlocksByTypeForEntities(supabase, [p.compagnon.entity_id], "statblock");
    const lu = b ? zStatblockBlockData.safeParse(b.data) : null;
    if (lu?.success) vitesse = vitesseDeDeplacement(vitessesDeLaPhrase(lu.data.speed));
  }
  const camp = p.compagnon.is_ally || p.estPj(p.compagnon);
  const ennemis = p.lignes.filter((l) => (l.is_ally || p.estPj(l)) !== camp && (l.hp_current ?? 1) > 0).map((l) => ({ id: l.id, label: l.label }));
  const r = replacementDuCompagnon({ plan, at, compagnonId: p.compagnon.id, ciblePargneeId: p.cible.id, metres: Math.floor((vitesse / 2) * 10) / 10, ennemis });
  if ("reste" in r)
    return [r.reste === "expose" ? `${p.compagnon.label} reste en place : s'écarter l'exposerait à un autre ennemi.` : `${p.compagnon.label} n'a nulle part où se replacer et reste en place.`];
  if (p.callerIsGm) await updateCombatParticipant(supabase, p.compagnon.id, { position: r.place.point });
  else await applySignedEngineChange(supabase, { campaignId: p.campaignId, changes: [{ kind: "position", id: p.compagnon.id, position: r.place.point }] });
  return [`${p.compagnon.label} se replace de ${String(r.place.metres).replace(".", ",")} m, sans attaque d'Opportunité de ${p.cible.label}.`];
}
