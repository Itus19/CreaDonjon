import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Point } from "@/src/core/rules/geometry";
import { apresLeDeclenchement, connuDuPiege, declenche } from "@/src/core/rules/pieges";
import { obstaclesAvecLePiege, piegesAuPassage } from "@/src/core/rules/piegesDuPlan";
import { piegeSrd } from "@/src/core/rules/piegesSrd";
import { zTrapsBlockData, type TrapInstance } from "@/src/core/schemas/blocks/traps";
import { listCampaignCharacters } from "@/src/server/repos/campaigns";
import type { CombatParticipantRow, CombatRow } from "@/src/server/repos/combats";
import { listFacetDiscoveries } from "@/src/server/repos/entityFacetDiscoveries";
import { getCampaign } from "@/src/server/services/campaigns";
import { resolveCharacterActionContext } from "@/src/server/services/characterActions";
import { readCombatTrapsForEngine, springTrapForEngine } from "@/src/server/services/engineSigning";
import { lireObstacles } from "@/src/server/services/obstaclesDuCombat";
import { frapperAvecLePiege, type VictimeDuPiege } from "@/src/server/services/pieges";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-96 (esquisse C, puis choix de l'auteur du 17 décembre 2026 : « jouer seul, avec migration ») —
 * le pas d'un jeton sur le plan d'un combat entre sur les cases d'un piège armé : le piège joue au
 * serveur, que l'écran du MJ soit ouvert ou non. Le bloc « Pièges » est réservé au MJ : il se lit et
 * s'écrit par demande signée (ADR 0041, 0069), au nom de la personne qui bouge son jeton. Rien de ce
 * qui est lu ne repart au client : seuls les faits du piège, dits au journal du combat.
 *
 * Un personnage joueur qui a repéré le piège (lui ou toute la table) l'évite ; une créature du MJ le
 * déclenche. Coût (QUOTAS) : une lecture signée par pas posé sur le plan ; le reste seulement quand
 * un piège joue vraiment.
 */
export async function piegesAuPas(
  supabase: TypedClient,
  p: { campaignId: string; combat: CombatRow; ligne: CombatParticipantRow; avant: Point | null; apres: Point | null; userId: string },
): Promise<string[]> {
  if (!p.apres) return [];
  let blocs: Awaited<ReturnType<typeof readCombatTrapsForEngine>>;
  try {
    blocs = await readCombatTrapsForEngine(supabase, { campaignId: p.campaignId, combatId: p.combat.id });
  } catch (e) {
    // Le pas reste joué : sans la lecture signée (clé absente, base pas encore migrée), aucun piège ne joue au pas.
    console.error("Lecture des pièges du plan en échec : aucun piège ne joue à ce pas", e);
    return [];
  }
  const poses = blocs.flatMap((b) => {
    const d = zTrapsBlockData.safeParse(b.data);
    if (!d.success) {
      console.error("Bloc des pièges illisible : ses pièges ne jouent pas au pas", b.block_id, d.error.issues[0]?.message);
      return [];
    }
    return d.data.traps
      .filter((t) => t.etat === "arme" && t.plan?.combatId === p.combat.id && t.plan.cases.length > 0)
      .map((t) => ({ bloc: b, instance: t }));
  });
  if (poses.length === 0) return [];
  const touches = piegesAuPassage(poses.map((x) => ({ id: `${x.bloc.block_id}:${x.instance.id}`, cases: x.instance.plan!.cases })), p.avant, p.apres);
  if (touches.length === 0) return [];

  const personnages = await listCampaignCharacters(supabase, p.campaignId);
  const pc = p.ligne.entity_id ? personnages.find((c) => c.is_pc && c.entity_id === p.ligne.entity_id) : undefined;
  const faits: string[] = [];
  const versions = new Map(blocs.map((b) => [b.block_id, b.version]));
  for (const cle of touches) {
    const { bloc, instance } = poses.find((x) => `${x.bloc.block_id}:${x.instance.id}` === cle)!;
    const fiche = piegeSrd(instance.cle);
    if (!fiche) continue;
    try {
      if (pc) {
        const facettes = (await listFacetDiscoveries(supabase, { campaignId: p.campaignId, entityIds: [bloc.entity_id], userId: pc.user_id })).get(bloc.entity_id) ?? new Set<string>();
        if (!declenche(fiche, instance, { kind: "passer", connu: connuDuPiege(instance.id, facettes) })) {
          faits.push(`${p.ligne.label} évite ${fiche.nom}, repéré.`);
          continue;
        }
      }
      const victime = await victimeDuPas(supabase, p, pc !== undefined);
      if (!victime) continue;
      const apres: TrapInstance = apresLeDeclenchement(fiche, instance);
      const obstacles = obstaclesAvecLePiege(await lireObstacles(supabase, p.combat.id), instance.plan!.cases);
      const version = versions.get(bloc.block_id)!;
      await springTrapForEngine(supabase, { campaignId: p.campaignId, combatId: p.combat.id, blockId: bloc.block_id, expectedVersion: version, trap: apres, obstacles });
      versions.set(bloc.block_id, version + 1);
      // V4-118 (H13) : ses tirages sans remise, gardés par une seconde écriture signée du même piège (état d'après compris).
      const garderLesTirages = async (tirages: Record<string, number>): Promise<boolean> => {
        const v = versions.get(bloc.block_id)!;
        try {
          await springTrapForEngine(supabase, { campaignId: p.campaignId, combatId: p.combat.id, blockId: bloc.block_id, expectedVersion: v, trap: { ...apres, tirages: { ...(apres.tirages ?? {}), ...tirages } }, obstacles });
        } catch (e) {
          console.error("Piège au pas : tirages sans remise non gardés", instance.id, e);
          return false;
        }
        versions.set(bloc.block_id, v + 1);
        return true;
      };
      faits.push(...(await frapperAvecLePiege(supabase, { campaignId: p.campaignId, callerId: p.userId, instance, piege: fiche, victime, garderLesTirages })));
      if (fiche.course) faits.push(`${fiche.nom} roule ${String(fiche.course.metresParTour).replace(".", ",")} m par round jusqu'à un mur : le MJ désigne à chaque round qui est sur son chemin.`);
    } catch (e) {
      console.error("Piège au pas en échec", instance.id, e);
      faits.push(`${p.ligne.label} entre sur ${fiche.nom}, mais le piège n'a pas pu jouer : le MJ tranche.`);
    }
  }
  return faits;
}

async function victimeDuPas(supabase: TypedClient, p: { campaignId: string; ligne: CombatParticipantRow }, estPj: boolean): Promise<VictimeDuPiege | null> {
  if (estPj && p.ligne.entity_id) {
    const ctx = await resolveCharacterActionContext(supabase, p.ligne.entity_id, p.campaignId, "fr");
    return ctx ? { kind: "pj", ctx } : null;
  }
  const campagne = await getCampaign(supabase, p.campaignId);
  return campagne ? { kind: "ligne", ligne: p.ligne, worldId: campagne.worldId } : null;
}
