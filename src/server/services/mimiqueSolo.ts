import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import { rollInitiative } from "@/src/core/rules/combat";
import { MIMIQUE } from "@/src/core/rules/objetsDIllusion";
import { enterScene } from "@/src/core/rules/scene";
import { defaultBlockDisplay } from "@/src/core/schemas/blocks/registry";
import { getActiveCombatForCampaign, getCombatParticipantById, listCombatParticipants, updateCombatParticipant } from "@/src/server/repos/combats";
import { getSceneState, putSceneState } from "@/src/server/repos/sceneStates";
import { insertImportedBlocks } from "@/src/server/repos/worldExport";
import { addEntityParticipant, initiativeForParticipant, patchCombatParticipant } from "@/src/server/services/combats";
import { discoverEntity } from "@/src/server/services/discoveries";
import { ficheDuSrd, ouvrirLeCombat } from "@/src/server/services/embuscade";
import { createImportedEntities } from "@/src/server/services/entities";
import { poserEtatAvecSource } from "@/src/server/services/etatsPosesAvecSource";
import { isWorldAdmin } from "@/src/server/services/permissions";
import { serverRng } from "@/src/server/services/rng";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-196 (compléments) — en solo, le personnage a touché une mimique sous sa
 * forme d'objet (la scène l'a déjà retirée de ses illusions, `mondeDuTour`) :
 * la Mimique du SRD devient une page du wiki avec sa fiche (bloc `statblock`
 * réservé au MJ), entre dans la scène au contact, ouvre le combat (ou s'y
 * joint s'il tourne) et tient le personnage Agrippé, avec elle pour source :
 * se dégager se joue contre le DD d'évasion que sa fiche écrit (13).
 *
 * Coût (docs/QUOTAS.md), seulement quand une mimique est touchée : la fiche
 * de règle, une page et sa fiche, la scène, une écriture par participant.
 */
export async function laMimiqueSeRevele(
  supabase: TypedClient,
  p: { worldId: string; campaignId: string; callerId: string; pcEntityId: string; locale: Locale; apparence: string }
): Promise<{ faits: string[]; combat: boolean }> {
  if (!(await isWorldAdmin(supabase, { worldId: p.worldId, userId: p.callerId }))) return { faits: [], combat: false };
  const fiche = await ficheDuSrd(supabase, p.worldId, MIMIQUE.cle);
  if (!fiche) {
    console.error("Mimique absente du ruleset du monde", p.worldId);
    return { faits: [], combat: false };
  }
  const [page] = await createImportedEntities(supabase, { worldId: p.worldId, createdBy: p.callerId, items: [{ entityKind: "character", name: MIMIQUE.nom, aliases: [] }], freshWorld: false });
  if (!page) return { faits: [], combat: false };
  await insertImportedBlocks(supabase, [
    { entityId: page.id, blockType: "statblock", display: defaultBlockDisplay("statblock", "Fiche") as unknown as Json, data: fiche as unknown as Json, displayOrder: 0, visibilityLevel: "gm", createdBy: p.callerId },
  ]);
  const scene = await getSceneState(supabase, p.campaignId);
  if (scene) await putSceneState(supabase, { campaignId: p.campaignId, state: enterScene(scene, { entityId: page.id, zone: "near" }), updatedBy: p.callerId });
  await discoverEntity(supabase, { campaignId: p.campaignId, userId: p.callerId, entityId: page.id, level: "known" });

  // Le combat : il s'ouvre, ou la mimique rejoint celui qui tourne.
  let round: number | null;
  let lignePj: string | undefined;
  let ligneMimique: string | undefined;
  const faits: string[] = [];
  const enCours = await getActiveCombatForCampaign(supabase, p.campaignId);
  if (enCours && enCours.status === "running") {
    const ligne = await addEntityParticipant(supabase, { combatId: enCours.id, entityId: page.id, campaignId: p.campaignId, locale: p.locale, isAlly: false });
    if (!ligne) return { faits, combat: false };
    const init = await initiativeForParticipant(supabase, ligne, p.campaignId, p.locale);
    await updateCombatParticipant(supabase, ligne.id, { initiative: rollInitiative(init.mod, serverRng, init.advantage) });
    round = enCours.round;
    ligneMimique = ligne.id;
    lignePj = (await listCombatParticipants(supabase, enCours.id)).find((l) => l.entity_id === p.pcEntityId)?.id;
    faits.push(`${MIMIQUE.nom} se joint au combat.`);
  } else {
    const ouvert = await ouvrirLeCombat(supabase, { campaignId: p.campaignId, callerId: p.callerId, pcEntityId: p.pcEntityId, locale: p.locale, creatures: [page.id], noms: [MIMIQUE.nom], but: "vaincre", surpris: false });
    faits.push(...ouvert.faits);
    if (!ouvert.combat || !ouvert.combatId) return { faits, combat: false };
    round = ouvert.round ?? null;
    ligneMimique = ouvert.lignes?.[page.id];
    lignePj = ouvert.lignes?.[p.pcEntityId];
  }

  // L'Engluage : le personnage est Agrippé par la mimique (Vitesse 0), la prise tenue avec sa source.
  if (lignePj && ligneMimique) {
    const pj = await getCombatParticipantById(supabase, lignePj);
    const etats = Array.isArray(pj?.conditions) ? pj.conditions.filter((c): c is string => typeof c === "string") : [];
    if (!etats.includes("grappled")) {
      await patchCombatParticipant(supabase, { participantId: lignePj, patch: { conditions: [...etats, "grappled"] }, actorUserId: p.callerId, note: `Englué par ${MIMIQUE.nom}` });
      await poserEtatAvecSource(supabase, { campaignId: p.campaignId, ligneId: lignePj, etat: "grappled", source: { id: ligneMimique, label: MIMIQUE.nom }, round });
    }
  }
  return { faits, combat: true };
}
