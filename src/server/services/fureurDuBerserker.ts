import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { effectFromRow, effectToRow } from "@/src/core/rules/durableEffects";
import { effetDeFureur, fureurAuxDegats } from "@/src/core/rules/maledictions";
import { zInventoryBlockData } from "@/src/core/schemas/blocks/inventory";
import { insertFeatureEffect, listFeatureEffectsForBearers, listItemCurseEffectsForEntity } from "@/src/server/repos/activeEffects";
import { listBlocksByTypeForEntities } from "@/src/server/repos/blocks";
import { getCampaignById } from "@/src/server/repos/campaigns";
import { jetsDuPorteur, type MoteurDesAfflictions } from "@/src/server/services/afflictionsEnBase";

type TypedClient = SupabaseClient<Database>;

const NOM_DES_CARACS = { str: "Force", dex: "Dextérité", con: "Constitution", int: "Intelligence", wis: "Sagesse", cha: "Charisme" } as const;

/**
 * V4-95 (« Compléter d'abord ») — la Hache du berserker : quand une autre créature blesse en combat un personnage
 * lié à la hache (malédiction qui tient, hache encore dans le sac), il fait un JS (Sagesse DD 15, données), dés du
 * serveur et bonus de sa fiche ; raté, la fureur se pose (conduite « berserk », tirée à chaque début de son tour).
 * Coût : une lecture des malédictions d'objet du blessé ; trois de plus seulement s'il en porte une qui a la fureur.
 * Le moteur des afflictions est injecté (jets de la fiche) : ce fichier n'importe pas `targetedRoll.ts`.
 */
export async function fureurApresLesDegats(
  supabase: TypedClient,
  p: { campaignId: string; blesses: readonly { entityId: string; nom: string }[]; moteur: MoteurDesAfflictions },
): Promise<string[]> {
  const faits: string[] = [];
  for (const b of p.blesses) {
    const maudits = (await listItemCurseEffectsForEntity(supabase, b.entityId)).flatMap((r) => effectFromRow(r, b.entityId) ?? []);
    if (maudits.length === 0) continue;
    const [sac] = await listBlocksByTypeForEntities(supabase, [b.entityId], "inventory");
    const lu = sac ? zInventoryBlockData.safeParse(sac.data) : null;
    const objets = lu?.success ? lu.data.items.map((i) => i.id) : [];
    const effets = await listFeatureEffectsForBearers(supabase, { campaignId: p.campaignId, entityIds: [b.entityId], participantIds: [] });
    const dejaEnFureur = effets.some((r) => (r.payload as { conduct?: { order?: string } } | null)?.conduct?.order === "berserk");
    const jet = fureurAuxDegats({ maledictions: maudits, objetsDuSac: objets, dejaEnFureur });
    if (!jet) continue;
    const campagne = await getCampaignById(supabase, p.campaignId);
    if (!campagne) continue;
    const jets = await jetsDuPorteur(supabase, { campaignId: p.campaignId, worldId: campagne.world_id, porteur: { cle: b.entityId, nom: b.nom, entityId: b.entityId, participant: null, estPj: true }, moteur: p.moteur });
    const total = jets.sauvegarde(jet.ability, "normal");
    const jetEnMots = `JS de ${NOM_DES_CARACS[jet.ability]} ${total} contre DD ${jet.dc}`;
    if (total >= jet.dc) {
      faits.push(`${b.nom} sent la hache gronder et garde la tête froide (${jetEnMots}).`);
      continue;
    }
    const effet = effetDeFureur({ porteur: b.entityId, nom: jet.nom, id: crypto.randomUUID() });
    const ligne = effectToRow(effet, "berserker-axe");
    await insertFeatureEffect(supabase, {
      campaignId: p.campaignId,
      bearer: { entityId: b.entityId },
      label: ligne.label,
      sourceKey: ligne.source_key,
      modifiers: ligne.modifiers as unknown as Json,
      duration: ligne.duration as unknown as Json,
      payload: ligne.payload as unknown as Json,
    });
    faits.push(`${b.nom} cède à la ${jet.nom.toLowerCase()} (${jetEnMots}) : la créature la plus proche devient son ennemie.`);
  }
  return faits;
}
