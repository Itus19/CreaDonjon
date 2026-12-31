import "server-only";
import { armeDAptitude } from "@/src/core/rules/armesDAptitude";
import { armeDuSac } from "@/src/core/butin/objetAssemble";
import { epuisementDesEtats, malusDEpuisement } from "@/src/core/rules/epuisement";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Advantage } from "@/src/core/rules/weaponMastery";
import { advantageFromMarkers, effectiveMastery, pousseePossible, isWeaponMastered, masteryOnAttack, studiedAttackMark, tacticalMasteryFromText, type TacticalMastery } from "@/src/core/rules/weaponMastery";
import { modsDeLaFiche, weaponAttackAbilityMod } from "@/src/core/rules/action";
import { armeDePacteLiee, avecLePacte } from "@/src/core/rules/pacteDeLaLame";
import { sousLaCrosse } from "@/src/core/rules/crosseDesDruides";
import type { ResolvedEffect } from "@/src/core/rules/triggers";
import { zStatblockBlockData } from "@/src/core/schemas/blocks/statblock";
import type { PendingRequest } from "@/src/core/schemas/runtimeState";
import { getCombatById, getCombatParticipantById, listCombatParticipants, type CombatParticipantRow } from "@/src/server/repos/combats";
import { getSceneState } from "@/src/server/repos/sceneStates";
import { listBlocksByTypeForEntities } from "@/src/server/repos/blocks";
import type { CharacterActionContext } from "@/src/server/services/characterActions";
import { bonusDeFicheAllegee } from "@/src/server/services/npcSpellCasting";
import { serverRng } from "@/src/server/services/rng";
import { deplacerDeForce, metresFr, type DeplacementForceEcrit } from "@/src/server/services/deplacementForceSolo";
import { tailleDe } from "@/src/core/rules/lutte";
import { botteEnPlusDeLaPhrase, botteEnPlusJouee } from "@/src/core/rules/botteEnPlus";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-70 — les bottes d'armes maîtrisées dans le tour solo (V3.1-148 ne les
 * jouait qu'au jet ciblé de la table). Deux temps, comme le jet du solo :
 *
 * 1. **à la pose de l'attaque** (`bottesALaPose`) : les marques lues sur les
 *    lignes du combat (Sapé sur l'attaquant ; Vexé, Étudié par lui sur la
 *    cible) donnent l'avantage ou le désavantage au d20 qu'on va lancer ; la
 *    Botte tactique se lit dans la phrase ;
 * 2. **à la résolution** (`bottesALaResolution`) : les marques utilisées
 *    tombent, la botte de l'arme s'applique (marque, Écorchure, Renversement
 *    joué par le serveur contre la fiche allégée ; V4-119 : Ralentissement
 *    par sa marque, Poussée par le déplacement forcé), et Attaques avisées
 *    pose sa marque sur un raté.
 *
 * La fin des marques au fil des tours est dans le tour des PNJ (`soloNpcTurns.ts`).
 * Coût (docs/QUOTAS.md) : à la pose, la scène, le combat et ses lignes (trois
 * lectures, seulement en combat) ; à la résolution, les mêmes pour l'attaque qui ouvre le
 * combat (posée avant lui), et une ligne et une fiche de plus pour un Renversement.
 */

/** Les règles du guerrier que le tour lit par leur clé : rien d'autre ne les porte. */
const BOTTE_TACTIQUE = "fighter-tactical-master";
const ATTAQUES_AVISEES = "fighter-studied-attacks";

const possede = (ctx: CharacterActionContext, cle: string) => ctx.sheet.features.some((f) => f.key === cle);
const etats = (p: CombatParticipantRow): string[] => (Array.isArray(p.conditions) ? p.conditions.filter((c): c is string => typeof c === "string") : []);

export interface BottesALaPose {
  advantage: Advantage;
  notes: string[];
  /** Ce qui part dans la demande (`pending_request`) pour la résolution. */
  pending: Pick<PendingRequest, "marks_used" | "combat_ref" | "tactical_mastery" | "extra_mastery">;
}

export async function bottesALaPose(
  supabase: TypedClient,
  p: { ctx: CharacterActionContext; campaignId: string; entityId: string; targetId: string; text: string }
): Promise<BottesALaPose | null> {
  const lu = await lignesDeLAttaque(supabase, p);
  if (!lu) return null;
  const { attaquant, cible, round } = lu;
  const marques = advantageFromMarkers({ attackerSource: attaquant.id, attackerConditions: etats(attaquant), targetConditions: etats(cible), chosen: "normal" });
  const tactique: TacticalMastery | null = possede(p.ctx, BOTTE_TACTIQUE) ? tacticalMasteryFromText(p.text) : null;
  // V4-197 (Rossée de racines) : la botte en plus, lue dans la phrase ; l'arme se vérifie à la résolution.
  const enPlus = botteEnPlusDeLaPhrase(p.text, p.ctx.sheet.bottesEnPlus ?? []);
  return {
    advantage: marques.advantage,
    notes: marques.notes,
    pending: {
      marks_used: [
        ...marques.removeFromAttacker.map((key) => ({ who: `participant:${attaquant.id}`, key })),
        ...marques.removeFromTarget.map((key) => ({ who: `participant:${cible.id}`, key })),
      ],
      combat_ref: { attacker: attaquant.id, target: cible.id, round },
      ...(tactique ? { tactical_mastery: tactique } : {}),
      ...(enPlus ? { extra_mastery: enPlus } : {}),
    },
  };
}

/** L'attaquant et la cible sur les lignes du combat de la scène, et le round ; `null` hors combat. */
async function lignesDeLAttaque(
  supabase: TypedClient,
  p: { campaignId: string; entityId: string; targetId: string }
): Promise<{ attaquant: CombatParticipantRow; cible: CombatParticipantRow; round: number } | null> {
  const scene = await getSceneState(supabase, p.campaignId);
  if (!scene?.activeCombatId) return null;
  const [combat, lignes] = await Promise.all([getCombatById(supabase, scene.activeCombatId), listCombatParticipants(supabase, scene.activeCombatId)]);
  const attaquant = lignes.find((l) => l.entity_id === p.entityId);
  const cible = p.targetId.startsWith("participant:")
    ? lignes.find((l) => l.id === p.targetId.slice("participant:".length))
    : lignes.find((l) => l.entity_id !== null && l.entity_id === p.targetId.slice("entity:".length));
  return attaquant && cible ? { attaquant, cible, round: combat?.round ?? 1 } : null;
}

export async function bottesALaResolution(
  supabase: TypedClient,
  p: { ctx: CharacterActionContext; campaignId: string; pending: PendingRequest; verdict: "hit" | "miss" | null }
): Promise<{ effects: ResolvedEffect[]; facts: string[]; zone?: DeplacementForceEcrit["zone"] }> {
  const effects: ResolvedEffect[] = (p.pending.marks_used ?? []).map((m) => ({ action: "remove_condition", who: m.who, key: m.key }));
  if (p.verdict === null) return { effects, facts: [] };
  // L'attaque qui ouvre le combat a été posée avant lui (avec le jet d'initiative) : ses lignes se lisent maintenant.
  let ref = p.pending.combat_ref ?? null;
  if (!ref && p.pending.target_id) {
    const lu = await lignesDeLAttaque(supabase, { campaignId: p.campaignId, entityId: p.ctx.entityId, targetId: p.pending.target_id });
    ref = lu ? { attacker: lu.attaquant.id, target: lu.cible.id, round: lu.round } : null;
  }
  if (!ref) return { effects, facts: [] };
  const facts: string[] = [];
  const cible = `participant:${ref.target}`;

  // Attaques avisées : un raté marque la cible.
  effects.push(...studiedAttackMark({ studied: possede(p.ctx, ATTAQUES_AVISEES), verdict: p.verdict, targetKey: cible, sourceId: ref.attacker, round: ref.round }));

  // La botte de l'arme, si elle est maîtrisée (les choix de maîtrise encore ouverts à la fiche, comme à la table).
  const objet = p.ctx.inventoryData?.items.find((i) => i.id === p.pending.action_id);
  // V4-197 : une arme d'aptitude (Lames psychiques) joue sa botte sans maîtrise choisie.
  const donnee = p.pending.action_id ? armeDAptitude(p.ctx.sheet.features, p.pending.action_id) : null;
  const regle = donnee ? donnee.id : objet && "ref" in objet && objet.ref.kind === "rule" ? objet.ref.key : null;
  const brute = donnee ? donnee.weapon : armeDuSac(p.ctx.weaponByKey, objet);
  // V4-137 : l'arme de pacte frappe au Charisme.
  // V4-195 : sous Crosse des druides, le gourdin ou le bâton frappe par la caractéristique d'incantation.
  const arme = brute && objet && regle ? sousLaCrosse(avecLePacte(brute, armeDePacteLiee(p.ctx.activeEffects, objet.id)), regle, p.ctx.sheet.armeDeSort, p.ctx.sheet.spellcasting?.ability) : brute;
  if (!regle || !arme) return { effects, facts };
  const maitrises = Object.fromEntries(p.ctx.remainingChoices.filter((r) => r.kind === "weapon_mastery").map((r) => [r.id, p.ctx.characterData.choices[r.id]]));
  const botte = effectiveMastery({
    weaponMastery: arme.masteryKey ?? null,
    mastered: donnee ? donnee.botteLibre : isWeaponMastered(maitrises, regle),
    override: p.pending.tactical_mastery ?? null,
    tacticalMaster: possede(p.ctx, BOTTE_TACTIQUE),
  });
  const mod = weaponAttackAbilityMod(arme.properties, arme.isRanged, p.ctx.sheet.abilities.str.mod, p.ctx.sheet.abilities.dex.mod, p.ctx.sheet.abilities.cha.mod, modsDeLaFiche(p.ctx.sheet.abilities));
  // V4-197 (Rossée de racines) : la botte en plus, à son tour (le tour du personnage en solo), en plus de celle de l'arme.
  const enPlus = p.verdict === "hit" ? botteEnPlusJouee({ permises: p.ctx.sheet.bottesEnPlus ?? [], choix: p.pending.extra_mastery, arme, sonTour: true, botteJouee: botte }) : null;
  let zoneEnPlus: DeplacementForceEcrit["zone"] | undefined;
  if (enPlus) {
    const issue = masteryOnAttack({ mastery: enPlus, verdict: p.verdict, targetKey: cible, sourceId: ref.attacker, round: ref.round, abilityMod: mod, proficiencyBonus: p.ctx.sheet.proficiencyBonus, damageType: arme.damageType });
    effects.push(...issue.effects);
    facts.push(...(issue.push ? issue.hints.filter((h) => !h.startsWith("Poussée")) : issue.hints));
    if (issue.push) {
      const poussee = await pousser(supabase, { campaignId: p.campaignId, attaquantId: ref.attacker, cibleId: ref.target, metres: issue.push.metres });
      facts.push(...poussee.facts);
      zoneEnPlus = poussee.zone;
    }
    if (issue.toppleSave) facts.push(...(await renversement(supabase, { cibleId: ref.target, dc: issue.toppleSave.dc, effects })));
  }
  if (!botte) return { effects, facts, ...(zoneEnPlus ? { zone: zoneEnPlus } : {}) };
  if (p.pending.tactical_mastery && botte === p.pending.tactical_mastery && botte !== arme.masteryKey) facts.push("Botte tactique : la botte de l'arme est remplacée.");
  const issue = masteryOnAttack({
    mastery: botte,
    verdict: p.verdict,
    targetKey: cible,
    sourceId: ref.attacker,
    round: ref.round,
    abilityMod: mod,
    proficiencyBonus: p.ctx.sheet.proficiencyBonus,
    damageType: arme.damageType,
  });
  effects.push(...issue.effects);
  // V4-119 : la Poussée est jouée ici ; son indication ne sert qu'à la table.
  facts.push(...(issue.push ? issue.hints.filter((h) => !h.startsWith("Poussée")) : issue.hints));
  if (issue.push) {
    const poussee = await pousser(supabase, { campaignId: p.campaignId, attaquantId: ref.attacker, cibleId: ref.target, metres: issue.push.metres });
    facts.push(...poussee.facts);
    if (poussee.zone) return { effects, facts, zone: poussee.zone };
  }
  if (issue.toppleSave) facts.push(...(await renversement(supabase, { cibleId: ref.target, dc: issue.toppleSave.dc, effects })));
  return { effects, facts, ...(zoneEnPlus ? { zone: zoneEnPlus } : {}) };
}

/**
 * V4-119 — Poussée : la cible (taille G au plus, lue sur sa fiche allégée)
 * recule de 3 m en ligne droite, par le déplacement forcé (brique C11) : sur
 * le plan, sa place ; sinon sa zone. Pas d'attaque d'opportunité.
 */
export async function pousser(supabase: TypedClient, p: { campaignId: string; attaquantId: string; cibleId: string; metres: number }): Promise<{ facts: string[]; zone?: DeplacementForceEcrit["zone"] }> {
  const scene = await getSceneState(supabase, p.campaignId);
  if (!scene?.activeCombatId) return { facts: [] };
  const lignes = await listCombatParticipants(supabase, scene.activeCombatId);
  const cible = lignes.find((l) => l.id === p.cibleId);
  if (!cible || (cible.hp_current ?? 1) <= 0) return { facts: [] };
  const [bloc] = cible.entity_id ? await listBlocksByTypeForEntities(supabase, [cible.entity_id], "statblock") : [];
  const fiche = bloc ? zStatblockBlockData.safeParse(bloc.data) : null;
  if (!pousseePossible(tailleDe(fiche?.success ? fiche.data.size : null))) return { facts: [`Poussée : ${cible.label} est bien trop grand pour reculer.`] };
  const force = await deplacerDeForce(supabase, { scene, lignes, sourceId: p.attaquantId, cible, metres: p.metres, sens: "eloigner" });
  if (force.metres === 0) return { facts: [`Poussée : ${cible.label} bute contre un obstacle et ne recule pas.`] };
  return { facts: [`Poussée : ${cible.label} est repoussé de ${metresFr(force.metres)}.`], ...(force.zone ? { zone: force.zone } : {}) };
}

/** Renversement : la cible fait son jet de Constitution, lancé par le serveur (règle 8) avec sa fiche allégée. */
async function renversement(supabase: TypedClient, p: { cibleId: string; dc: number; effects: ResolvedEffect[] }): Promise<string[]> {
  const ligne = await getCombatParticipantById(supabase, p.cibleId);
  if (!ligne) return [];
  const [bloc] = ligne.entity_id ? await listBlocksByTypeForEntities(supabase, [ligne.entity_id], "statblock") : [];
  const fiche = bloc ? zStatblockBlockData.safeParse(bloc.data) : null;
  if (!fiche?.success) return [`Renversement : ${ligne.label} fait un jet de sauvegarde de Constitution DD ${p.dc}, ou tombe À terre.`];
  const jet = serverRng.nextInt(20) + 1 + bonusDeFicheAllegee(fiche.data)("con") + malusDEpuisement(epuisementDesEtats(ligne.conditions as readonly unknown[] | null));
  const renverse = jet < p.dc;
  if (renverse) p.effects.push({ action: "apply_condition", who: `participant:${ligne.id}`, key: "prone" });
  // ADR 0118 §5 : l'issue seulement, jamais le dé ni le total d'un PNJ.
  return [`Renversement : ${ligne.label} ${renverse ? "rate sa sauvegarde de Constitution et tombe À terre" : "réussit sa sauvegarde de Constitution"}.`];
}
