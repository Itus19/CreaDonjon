import "server-only";
import { reactionsDuPj } from "@/src/server/services/reactionsDuPj";
export { reactionsDuPj };
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import { getCampaignById, listCampaignCharacters } from "@/src/server/repos/campaigns";
import { joueCeSolo } from "@/src/server/services/quiJoue";
import { getCombatById, listCombatParticipants } from "@/src/server/repos/combats";
import { getSceneState } from "@/src/server/repos/sceneStates";
import { resolveCharacterActionContext } from "@/src/server/services/characterActions";
import { depenserReaction } from "@/src/server/services/opportunite";
import { jetAuPassageDuPj } from "@/src/server/services/jetDuPjEnReaction";
import { contrerLeSortDUnPnj } from "@/src/server/services/contresortDuPj";
import { applyResolvedEffects } from "@/src/server/services/targetedRoll";
import { jouerTourDesPnj } from "@/src/server/services/soloNpcTurns";
import { rattraperLaTombee } from "@/src/server/services/rattrapage";
import { brancheDeLaFiche, sauvegardeContreLesBranches } from "@/src/server/services/branchesDeLArbre";

type TypedClient = SupabaseClient<Database>;

export type RefusReaction = "not_found" | "forbidden" | "plus_en_attente";

/**
 * V4-109 (esquisse A, choix de l'auteur) — la réponse du personnage à la
 * réaction que la ligne du fil lui offre. Contresort : sa réaction et un
 * emplacement dépensés, le PNJ fait sa sauvegarde de Constitution contre le DD
 * de sorts du personnage (d20 du serveur, règle 8) ; un échec dissipe le sort.
 * Représailles : sa réaction dépensée, une attaque avec l'arme en main contre
 * le PNJ qui l'a frappé. Puis le tour des PNJ reprend. Une autre phrase vaut
 * « laisser » (le tour reprend de lui-même au tour suivant du personnage).
 *
 * Coût : la partie, la scène, le combat et ses lignes, la fiche du personnage ;
 * à la réaction, ses jets enregistrés et ses écritures ; puis la reprise.
 */
export async function repondreReaction(
  supabase: TypedClient,
  params: { campaignId: string; callerId: string; pnjParticipantId: string; reagir: boolean; locale: Locale }
): Promise<{ ok: true; faits: string[] } | { ok: false; reason: RefusReaction }> {
  const campagne = await getCampaignById(supabase, params.campaignId);
  if (!campagne) return { ok: false, reason: "not_found" };
  if (!(await joueCeSolo(supabase, campagne, params.callerId))) return { ok: false, reason: "forbidden" };
  const scene = await getSceneState(supabase, params.campaignId);
  const pause = scene?.npcEnPause;
  const offre = pause?.reactionPj;
  if (!scene?.activeCombatId || !pause || !offre || pause.pnjParticipantId !== params.pnjParticipantId) return { ok: false, reason: "plus_en_attente" };
  const [combat, lignes, persos] = await Promise.all([getCombatById(supabase, pause.combatId), listCombatParticipants(supabase, pause.combatId), listCampaignCharacters(supabase, params.campaignId)]);
  const pcs = new Set(persos.filter((c) => c.is_pc).map((c) => c.entity_id));
  const pj = lignes.find((l) => l.entity_id !== null && pcs.has(l.entity_id));
  const pnj = lignes.find((l) => l.id === params.pnjParticipantId);
  if (!combat || !pj?.entity_id || !pnj) return { ok: false, reason: "plus_en_attente" };

  let faits: string[] = [];
  let annule = false;
  let seulSurSoi = false;
  let attire = false;
  if (!params.reagir) {
    const tombee = lignes.find((l) => l.id === pause.cibleId);
    faits = [offre.kind === "contresort" ? `${pj.label} laisse ${pnj.label} lancer son sort.` : offre.kind === "rattrapage" ? `${pj.label} laisse ${tombee?.label ?? "son compagnon"} à terre.` : offre.kind === "branches" ? `${pj.label} laisse ${pnj.label} où il est.` : `${pj.label} ne rend pas le coup.`];
  } else {
    const ctx = await resolveCharacterActionContext(supabase, pj.entity_id, params.campaignId, params.locale);
    if (!ctx) return { ok: false, reason: "plus_en_attente" };
    await depenserReaction(supabase, pj, combat, params.callerId);
    if (offre.kind === "branches") {
      // V4-197 (Branches de l'arbre) : la sauvegarde du PNJ (d20 du serveur) ; ratée, la reprise le pose près du personnage.
      const branche = brancheDeLaFiche(ctx, { relation: "enemy", distanceM: null }, params.locale);
      if (!branche || branche.regle !== offre.regle) return { ok: false, reason: "plus_en_attente" };
      const jet = await sauvegardeContreLesBranches(supabase, { ctx, branche, cible: pnj, isPc: false, campaignId: params.campaignId, worldId: campagne.world_id, locale: params.locale });
      attire = !jet.reussi;
      faits = [jet.phrase({ reacteur: pj.label, deplacee: attire })];
    } else if (offre.kind === "rattrapage") {
      // V4-197 (Revitalisation) : la ressource de sa fiche, puis le compagnon remonte aux PV de la règle.
      const tombee = lignes.find((l) => l.id === pause.cibleId);
      if (!tombee) return { ok: false, reason: "plus_en_attente" };
      faits = await rattraperLaTombee(supabase, { campaignId: params.campaignId, callerId: params.callerId, entityId: pj.entity_id, regle: offre.regle, label: offre.label, pv: offre.pv ?? 1, tombee, combatId: combat.id, lignes, scene });
    } else if (offre.kind === "contresort") {
      const sort = offre.sort;
      const r = await contrerLeSortDUnPnj(supabase, {
        ctx,
        campaignId: params.campaignId,
        callerId: params.callerId,
        regle: offre.regle,
        label: offre.label,
        pnj,
        sortNom: sort?.nom ?? "son sort",
        // V4-197 (Voleur de sorts) : le sort à voler, et la caractéristique de la sauvegarde du lanceur.
        ...(sort && sort.niveau !== undefined ? { sort: { cle: sort.cle, niveau: sort.niveau, nom: sort.nomReel ?? sort.nom } } : {}),
        ...(sort?.carac ? { caracIncantation: sort.carac } : {}),
      });
      faits = r.faits;
      annule = r.annule;
      seulSurSoi = r.seulSurSoi;
    } else {
      const coup = await jetAuPassageDuPj(supabase, { callerId: params.callerId, campaignId: params.campaignId, locale: params.locale, entityId: pj.entity_id, label: pj.label, cible: { label: pnj.label, ac: pnj.ac } });
      faits = [`${offre.label} : ${coup.phrase}`];
      if (coup.degats > 0) {
        const { changes } = await applyResolvedEffects(supabase, {
          campaignId: params.campaignId,
          callerId: params.callerId,
          actor: null,
          scene,
          spend: null,
          effects: [{ action: "deal_damage", who: `participant:${pnj.id}`, amount: coup.degats }],
          note: offre.label,
          fromEventId: null,
          combatId: combat.id,
          participants: lignes,
        });
        faits.push(...changes);
      }
    }
  }
  const suite = await jouerTourDesPnj(supabase, {
    campaignId: params.campaignId,
    callerId: params.callerId,
    pcEntityId: pj.entity_id,
    locale: params.locale,
    reprise: { pnjParticipantId: pnj.id, touche: false, bonusCaPj: 0, reaction: { reagi: params.reagir, annule, seulSurSoi, faits, ...(attire ? { attire } : {}) } },
  });
  return { ok: true, faits: suite };
}
