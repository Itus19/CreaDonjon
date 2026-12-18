import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { effectFromRow, effectToRow } from "@/src/core/rules/durableEffects";
import { effetDeFureur, fureurAuxDegats, maledictionDeLObjet, PREFIXE_OBJET_TENU } from "@/src/core/rules/maledictions";
import { cleMagique } from "@/src/core/rules/identification";
import { zInventoryBlockData } from "@/src/core/schemas/blocks/inventory";
import { insertFeatureEffect, listFeatureEffectsForBearers, listItemCurseEffectsForEntity } from "@/src/server/repos/activeEffects";
import { listBlocksByTypeForEntities } from "@/src/server/repos/blocks";
import { getCampaignById } from "@/src/server/repos/campaigns";
import { jetsDuPorteur, type MoteurDesAfflictions, type PorteurDAffliction } from "@/src/server/services/afflictionsEnBase";

type TypedClient = SupabaseClient<Database>;

const NOM_DES_CARACS = { str: "Force", dex: "Dextérité", con: "Constitution", int: "Intelligence", wis: "Sagesse", cha: "Charisme" } as const;

/**
 * V4-95 (« Compléter d'abord ») — la Hache du berserker : quand une autre créature blesse en combat un personnage
 * (un PNJ du wiki, ou un monstre sans fiche à qui le MJ l'a mise en main) lié à la hache (malédiction qui tient, hache encore dans le sac), il fait un JS (Sagesse DD 15, données), dés du
 * serveur et bonus de sa fiche ; raté, la fureur se pose (conduite « berserk », tirée à chaque début de son tour).
 * Coût : une lecture des malédictions d'objet du blessé ; trois de plus seulement s'il en porte une qui a la fureur.
 * Le moteur des afflictions est injecté (jets de la fiche) : ce fichier n'importe pas `targetedRoll.ts`.
 */
export async function fureurApresLesDegats(
  supabase: TypedClient,
  p: { campaignId: string; blesses: readonly PorteurDAffliction[]; moteur: MoteurDesAfflictions },
): Promise<string[]> {
  const faits: string[] = [];
  for (const b of p.blesses) {
    const jet = b.estPj ? await fureurDuPj(supabase, p.campaignId, b) : await fureurDuPnj(supabase, p.campaignId, b);
    if (!jet) continue;
    const campagne = await getCampaignById(supabase, p.campaignId);
    if (!campagne) continue;
    const jets = await jetsDuPorteur(supabase, { campaignId: p.campaignId, worldId: campagne.world_id, porteur: b, moteur: p.moteur });
    const total = jets.sauvegarde(jet.ability, "normal");
    const jetEnMots = `JS de ${NOM_DES_CARACS[jet.ability]} ${total} contre DD ${jet.dc}`;
    if (total >= jet.dc) {
      faits.push(`${b.nom} sent la hache gronder et garde la tête froide (${jetEnMots}).`);
      continue;
    }
    const effet = effetDeFureur({ porteur: b.cle, nom: jet.nom, id: crypto.randomUUID() });
    const ligne = effectToRow(effet, "berserker-axe");
    await insertFeatureEffect(supabase, {
      campaignId: p.campaignId,
      bearer: b.estPj && b.entityId ? { entityId: b.entityId } : { participantId: b.participant!.id },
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

/** Les ids des lignes du sac d'une fiche, et le sac lu (une lecture). */
async function sacDe(supabase: TypedClient, entityId: string) {
  const [sac] = await listBlocksByTypeForEntities(supabase, [entityId], "inventory");
  const lu = sac ? zInventoryBlockData.safeParse(sac.data) : null;
  return lu?.success ? lu.data.items : [];
}

async function dejaEnFureur(supabase: TypedClient, campaignId: string, b: PorteurDAffliction): Promise<boolean> {
  const effets = await listFeatureEffectsForBearers(supabase, { campaignId, entityIds: b.estPj && b.entityId ? [b.entityId] : [], participantIds: !b.estPj && b.participant ? [b.participant.id] : [] });
  return effets.some((r) => (r.payload as { conduct?: { order?: string } } | null)?.conduct?.order === "berserk");
}

/** Un personnage : sa malédiction d'objet qui tient (posée à l'harmonisation) et la hache dans son sac. */
async function fureurDuPj(supabase: TypedClient, campaignId: string, b: PorteurDAffliction) {
  if (!b.entityId) return null;
  const maudits = (await listItemCurseEffectsForEntity(supabase, b.entityId)).flatMap((r) => effectFromRow(r, b.entityId!) ?? []);
  if (maudits.length === 0) return null;
  const objets = (await sacDe(supabase, b.entityId)).map((i) => i.id);
  if (!fureurAuxDegats({ maledictions: maudits, objetsDuSac: objets, dejaEnFureur: false })) return null;
  return fureurAuxDegats({ maledictions: maudits, objetsDuSac: objets, dejaEnFureur: await dejaEnFureur(supabase, campaignId, b) });
}

/**
 * Un PNJ du wiki : aucune malédiction n'est posée sur lui (il ne s'harmonise pas devant le moteur) ; sa ligne de sac
 * liée (`attuned`) à un objet qui porte la fureur suffit.
 */
async function fureurDuPnj(supabase: TypedClient, campaignId: string, b: PorteurDAffliction) {
  if (!b.participant) return null;
  if (!b.entityId) return fureurDuMonstreSansFiche(supabase, campaignId, b);
  const liees = (await sacDe(supabase, b.entityId)).filter((i) => i.attuned === true);
  const maledictions = liees.flatMap((i) => {
    const cle = cleMagique(i);
    return cle && maledictionDeLObjet(cle)?.fureur ? [{ malediction: { cle, objet: i.id } }] : [];
  });
  if (maledictions.length === 0) return null;
  return fureurAuxDegats({ maledictions, objetsDuSac: liees.map((i) => i.id), dejaEnFureur: await dejaEnFureur(supabase, campaignId, b) });
}

/**
 * Un monstre sans fiche du wiki (aucun sac) : le MJ a dit qu'il tient la hache (« Exposer à… », onglet Malédiction),
 * la malédiction est posée sur sa ligne de combat, objet `tenu:<clé>`. Une lecture des effets de la ligne.
 */
async function fureurDuMonstreSansFiche(supabase: TypedClient, campaignId: string, b: PorteurDAffliction) {
  const rows = await listFeatureEffectsForBearers(supabase, { campaignId, entityIds: [], participantIds: [b.participant!.id] });
  const effets = rows.flatMap((r) => effectFromRow(r, b.cle) ?? []);
  const tenus = effets.filter((e) => e.malediction?.objet?.startsWith(PREFIXE_OBJET_TENU));
  if (tenus.length === 0) return null;
  const dejaEnFureur = effets.some((e) => e.conduct?.order === "berserk");
  return fureurAuxDegats({ maledictions: tenus, objetsDuSac: tenus.map((e) => e.malediction!.objet!), dejaEnFureur });
}
