import "server-only";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { facetteDuPiege, palierDuPiege, paliersPossibles, piegesConnus } from "@/src/core/rules/pieges";
import { PIEGES_SRD, piegeSrd } from "@/src/core/rules/piegesSrd";
import { DEFAULT_TRAPS_BLOCK_DATA, type TrapInstance, type TrapsBlockData } from "@/src/core/schemas/blocks/traps";
import { isCampaignGm, listCampaignCharacters } from "@/src/server/repos/campaigns";
import { listEntitiesByIds } from "@/src/server/repos/entities";
import { listFacetDiscoveries } from "@/src/server/repos/entityFacetDiscoveries";
import { createBlockWithData, updateBlockContent } from "@/src/server/services/blocks";
import { getCampaign } from "@/src/server/services/campaigns";
import { resolveCharacterActionContext } from "@/src/server/services/characterActions";
import { isWorldAdmin } from "@/src/server/services/permissions";
import { revealFacets } from "@/src/server/services/facetDiscoveries";
import { apprendreDuPiege, lireLeBlocDesPieges, subirUnPiege } from "@/src/server/services/pieges";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-96 — ce que le MJ fait des pièges à la table : poser un piège sur un
 * lieu (sa pièce, l'objet qui le porte), le dire repéré par une personne ou
 * toute la table, le marquer neutralisé ou le réarmer, le retirer, et le
 * déclencher sur des personnages (le serveur lance leurs sauvegardes, règle 8).
 * L'écran qui s'en sert attend le choix d'esquisse de l'auteur ; ce service
 * et sa route en sont le socle, quel que soit ce choix.
 *
 * Réservé au MJ de la campagne ou à l'administration du monde. Le bloc
 * « Pièges » est réservé au MJ (`GM_ONLY_BLOCK_TYPES`) : il n'atteint jamais
 * une joueuse ; ce qu'elle a repéré lui revient par ses facettes.
 */

const zId = z.string().regex(/^[A-Za-z0-9_-]{1,40}$/);
export const zGesteDePiege = z.discriminatedUnion("kind", [
  z
    .object({
      kind: z.literal("poser"),
      cle: z.string().regex(/^[a-z0-9-]{1,40}$/),
      palier: z.number().int().min(1).max(20),
      piece: z.string().trim().min(1).max(80).nullable(),
      objet: z.string().trim().min(1).max(60).nullable(),
    })
    .strict(),
  z.object({ kind: z.literal("retirer"), trapId: zId }).strict(),
  z.object({ kind: z.literal("etat"), trapId: zId, etat: z.enum(["arme", "neutralise", "inerte"]) }).strict(),
  /** Repéré par ces personnages (leurs personnes), ou par toute la table (`table`). */
  z.object({ kind: z.literal("repere"), trapId: zId, pour: z.union([z.literal("table"), z.array(z.string().uuid()).min(1).max(12)]) }).strict(),
  /** Déclenché sur ces personnages joueurs de la campagne. */
  z.object({ kind: z.literal("declencher"), trapId: zId, cibles: z.array(z.string().uuid()).min(1).max(12) }).strict(),
]);
export type GesteDePiege = z.infer<typeof zGesteDePiege>;
export const zCorpsDePiege = z.object({ locationId: z.string().uuid(), geste: zGesteDePiege }).strict();

async function estMj(supabase: TypedClient, p: { campaignId: string; userId: string }): Promise<{ worldId: string } | "forbidden" | "not_found"> {
  const campagne = await getCampaign(supabase, p.campaignId);
  if (!campagne) return "not_found";
  const [mj, admin] = await Promise.all([isCampaignGm(supabase, p), isWorldAdmin(supabase, { worldId: campagne.worldId, userId: p.userId })]);
  return mj || admin ? { worldId: campagne.worldId } : "forbidden";
}

/** Le lieu doit être une fiche du monde de la campagne. */
async function lieuDuMonde(supabase: TypedClient, locationId: string, worldId: string): Promise<boolean> {
  const [lieu] = await listEntitiesByIds(supabase, [locationId]);
  return lieu?.world_id === worldId;
}

/** Les pièges d'un lieu pour le MJ : chaque instance, avec sa fiche, son palier et ce que la table en a repéré. */
export async function vueDesPiegesDuMj(supabase: TypedClient, p: { campaignId: string; userId: string; locationId: string }) {
  const mj = await estMj(supabase, p);
  if (typeof mj === "string") return mj;
  if (!(await lieuDuMonde(supabase, p.locationId, mj.worldId))) return "not_found" as const;
  const bloc = await lireLeBlocDesPieges(supabase, p.locationId);
  const data = bloc?.data ?? DEFAULT_TRAPS_BLOCK_DATA;
  const facettes = (await listFacetDiscoveries(supabase, { campaignId: p.campaignId, entityIds: [p.locationId], userId: null })).get(p.locationId) ?? new Set<string>();
  return {
    modeles: PIEGES_SRD.map((x) => ({ cle: x.cle, nom: x.nom, paliers: paliersPossibles(x), declencheur: x.declencheurTexte, sur: x.sur })),
    pieges: data.traps.map((t) => {
      const fiche = piegeSrd(t.cle);
      return { ...t, nom: fiche?.nom ?? t.cle, palierDeLaFiche: fiche ? palierDuPiege(fiche, t.palier) : null, detection: fiche?.detection ?? [], neutralisation: fiche?.neutralisation ?? [] };
    }),
    /** Ce que toute la table sait (facettes sans personne), pour l'étiquette « repéré ». */
    reperesParLaTable: piegesConnus(data, facettes).map((x) => x.id),
  };
}

function nouvelId(data: TrapsBlockData, cle: string): string {
  for (let n = 1; ; n++) {
    const id = `${cle}-${n}`.slice(0, 40);
    if (!data.traps.some((t) => t.id === id)) return id;
  }
}

/** Joue un geste du MJ sur les pièges d'un lieu. Rend les faits, ou une erreur en mots. */
export async function jouerUnGesteDePiege(
  supabase: TypedClient,
  p: { campaignId: string; userId: string; locationId: string; geste: GesteDePiege },
): Promise<{ faits: string[] } | { erreur: string } | "forbidden" | "not_found"> {
  const mj = await estMj(supabase, p);
  if (typeof mj === "string") return mj;
  if (!(await lieuDuMonde(supabase, p.locationId, mj.worldId))) return "not_found";
  const g = p.geste;
  const bloc = await lireLeBlocDesPieges(supabase, p.locationId);

  if (g.kind === "poser") {
    const fiche = piegeSrd(g.cle);
    if (!fiche) return { erreur: "Ce piège n'existe pas dans les fiches." };
    if (!palierDuPiege(fiche, g.palier)) return { erreur: `${fiche.nom} n'est pas prévu pour ce niveau.` };
    if (fiche.sur === "objet" && !g.objet) return { erreur: `${fiche.nom} se pose sur un objet (un coffre, une porte) : dis lequel.` };
    const data = bloc?.data ?? DEFAULT_TRAPS_BLOCK_DATA;
    const instance: TrapInstance = { id: nouvelId(data, g.cle), cle: g.cle, palier: palierDuPiege(fiche, g.palier)!.niveaux[0], piece: g.piece, objet: g.objet, etat: "arme", declenchements: 0 };
    const suivant: TrapsBlockData = { ...data, traps: [...data.traps, instance] };
    const ok = bloc
      ? (await updateBlockContent(supabase, { id: bloc.row.id, expectedVersion: bloc.row.version, display: bloc.row.display, data: suivant, visibilityLevel: "gm", visibilityScopeId: null, changedBy: p.userId })).ok
      : (await createBlockWithData(supabase, { entityId: p.locationId, blockType: "traps", label: "Pièges", visibilityLevel: "gm", visibilityScopeId: null, createdBy: p.userId, data: suivant })).ok;
    return ok ? { faits: [`${fiche.nom} posé${g.piece ? ` (${g.piece})` : ""}${g.objet ? `, sur ${g.objet}` : ""}.`] } : { erreur: "Le lieu a changé entre-temps : relis-le." };
  }

  const instance = bloc?.data.traps.find((t) => t.id === g.trapId);
  const fiche = instance ? piegeSrd(instance.cle) : null;
  if (!bloc || !instance || !fiche) return "not_found";
  const remplacer = async (traps: TrapInstance[]) =>
    (await updateBlockContent(supabase, { id: bloc.row.id, expectedVersion: bloc.row.version, display: bloc.row.display, data: { ...bloc.data, traps }, visibilityLevel: "gm", visibilityScopeId: null, changedBy: p.userId })).ok;

  switch (g.kind) {
    case "retirer":
      return (await remplacer(bloc.data.traps.filter((t) => t.id !== g.trapId))) ? { faits: [`${fiche.nom} retiré.`] } : { erreur: "Le lieu a changé entre-temps : relis-le." };
    case "etat": {
      const mot = { arme: "armé", neutralise: "neutralisé", inerte: "inerte" }[g.etat];
      const traps = bloc.data.traps.map((t) => (t.id === g.trapId ? { ...t, etat: g.etat, ...(g.etat === "arme" ? { declenchements: 0 } : {}) } : t));
      return (await remplacer(traps)) ? { faits: [`${fiche.nom} : ${mot}.`] } : { erreur: "Le lieu a changé entre-temps : relis-le." };
    }
    case "repere": {
      const quoi = fiche.detection.map((d) => d.id);
      if (g.pour === "table") {
        // Toute la table : la facette n'a pas de personne.
        await revealFacets(supabase, { campaignId: p.campaignId, entityId: p.locationId, facets: quoi.map((q) => facetteDuPiege(instance.id, q)), userId: null });
        return { faits: [`${fiche.nom} : repéré par toute la table.`] };
      }
      const personnages = await listCampaignCharacters(supabase, p.campaignId);
      const personnes = [...new Set(personnages.filter((c) => c.is_pc && g.pour.includes(c.entity_id) && c.user_id).map((c) => c.user_id as string))];
      if (personnes.length === 0) return { erreur: "Aucun de ces personnages n'est joué par quelqu'un de la table." };
      for (const userId of personnes) await apprendreDuPiege(supabase, { campaignId: p.campaignId, locationId: p.locationId, trapId: instance.id, quoi, callerId: userId, eventId: null });
      return { faits: [`${fiche.nom} : repéré.`] };
    }
    case "declencher": {
      const personnages = await listCampaignCharacters(supabase, p.campaignId);
      const pcs = g.cibles.filter((id) => personnages.some((c) => c.is_pc && c.entity_id === id));
      if (pcs.length === 0) return { erreur: "Ces personnages ne sont pas des personnages joueurs de la campagne." };
      const faits: string[] = [];
      for (const id of pcs) {
        const ctx = await resolveCharacterActionContext(supabase, id, p.campaignId, "fr");
        if (!ctx) continue;
        // Toutes les cibles subissent le même déclenchement : chaque passage écrit le même état d'après (une fois de plus).
        faits.push(...(await subirUnPiege(supabase, { campaignId: p.campaignId, callerId: p.userId, locationId: p.locationId, ctx, bloc, instance, piege: fiche, eventId: null })));
      }
      return { faits };
    }
  }
}
