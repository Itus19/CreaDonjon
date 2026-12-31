import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { editsConnus, estUneFacetteDEdit, phraseDeLEdit } from "@/src/core/economie/politiques";
import { politiquesDeLaVille, zSettlementBlockData } from "@/src/core/schemas/blocks/settlement";
import { delitsDeLaVille, loiDeLaVille, loisConnues, nomDuDelit, peineEnMots, peinesGroupees } from "@/src/core/worldgen/loi";
import { phrasesDesUsages, usagesConnus, usagesDeLIntime } from "@/src/core/worldgen/intime";
import { coutumesVivantes, FACETTE_DE_LA_VILLE, FACETTE_DES_FETES, pratiquesConnues } from "@/src/core/worldgen/coutumesEnVille";
import { fetesDeLAnnee } from "@/src/core/worldgen/culture/fetes";
import { singulariteDeLaVille } from "@/src/core/worldgen/culture/singularite";
import { jugementDeLaPratique } from "@/src/core/worldgen/jugementDesCoutumes";
import { phraseDeLaCoutume, phraseDesFetesDeLAnnee } from "@/src/i18n/coutumesFr";
import { phrasesDeLaSingularite } from "@/src/i18n/cultureFr";
import { axesConnus, axesSinguliers } from "@/src/core/worldgen/parente";
import { parenteDeLaPage } from "@/src/core/worldgen/parenteEnVille";
import { phrasesDeLaParente } from "@/src/i18n/parenteFr";
import { listBlocksByTypeForEntities } from "@/src/server/repos/blocks";
import { listFacetDiscoveries } from "@/src/server/repos/entityFacetDiscoveries";

type TypedClient = SupabaseClient<Database>;

/** Une peine et les délits qui la valent, en mots. */
export interface LoiConnue {
  peine: string;
  delits: string[];
}

/** Ce que la page d'une ville montre de ses lois. */
export interface LoisDeLaVille {
  lois: LoiConnue[];
  /** D'autres délits ont une peine que le personnage ignore. */
  resteAApprendre: boolean;
  /** V4-49 : les usages des couples et des unions qu'il connaît, une phrase chacun. */
  usages: string[];
  /** V4-87 : ce qu'il sait de ce que l'État règle du commerce. */
  commerce: string[];
}

/**
 * V4-47 — Les lois d'une ville que le personnage connaît, par peine, et V4-49
 * ses usages de l'intime. Le bloc
 * « Ville » est réservé au MJ : seuls les peines des délits et les usages appris partent
 * vers l'écran (règle absolue 5). `null` : il n'en connaît aucune, ou ce lieu
 * n'est pas une ville.
 *
 * Coût (docs/QUOTAS.md) : une lecture des facettes, et une du bloc seulement
 * quand une loi est connue ; pour les seules pages de lieux d'une partie.
 */
export async function lireLesLoisConnues(supabase: TypedClient, p: { campaignId: string; entityId: string; userId: string }): Promise<LoisDeLaVille | null> {
  const facettes = (await listFacetDiscoveries(supabase, { campaignId: p.campaignId, entityIds: [p.entityId], userId: p.userId })).get(p.entityId);
  const connus = loisConnues(facettes ?? []);
  const usagesSus = usagesConnus(facettes ?? []);
  const axesSus = axesConnus(facettes ?? []);
  const pratiquesSues = pratiquesConnues(facettes ?? []);
  const unEdit = [...(facettes ?? [])].some(estUneFacetteDEdit);
  if (connus.length === 0 && !unEdit && usagesSus.length === 0 && axesSus.length === 0 && pratiquesSues.length === 0) return null;
  const [bloc] = await listBlocksByTypeForEntities(supabase, [p.entityId], "settlement");
  const ville = bloc ? zSettlementBlockData.safeParse(bloc.data) : null;
  if (!ville?.success) {
    if (ville) console.error("Bloc settlement illisible, lois non montrées", p.entityId, ville.error.issues);
    return null;
  }
  const { peines } = loiDeLaVille(ville.data);
  const lois = peinesGroupees(Object.fromEntries(connus.map((d) => [d, peines[d]]))).map(({ peine, delits }) => ({ peine: peineEnMots(peine), delits: delits.map(nomDuDelit) }));
  const commerce = editsConnus(facettes ?? [], politiquesDeLaVille(ville.data)).map(phraseDeLEdit);
  const usagesDeLaVille = usagesDeLIntime(ville.data.history_present);
  // V4-331 : la parenté à la suite des usages, et seulement ce qu'elle a de singulier.
  const parente = parenteDeLaPage(ville.data);
  const singuliers = parente ? axesSinguliers(parente).filter((a) => axesSus.includes(a)) : [];
  const usages = [...(usagesDeLaVille === null ? [] : phrasesDesUsages(usagesDeLaVille, usagesSus)), ...(parente ? phrasesDeLaParente(parente, singuliers) : [])];
  // V4-271 : les coutumes apprises, là où elles vivent ; puis ce que la ville a de singulier et ses fêtes, une fois demandés.
  if (coutumesVivantes(ville.data)) {
    const sues = new Set(facettes ?? []);
    usages.push(...pratiquesSues.map((pratique) => phraseDeLaCoutume({ pratique, cran: jugementDeLaPratique(pratique, ville.data) }, false)));
    if (sues.has(FACETTE_DE_LA_VILLE)) usages.push(...phrasesDeLaSingularite(singulariteDeLaVille(ville.data)));
    if (sues.has(FACETTE_DES_FETES)) usages.push(...phraseDesFetesDeLAnnee(fetesDeLAnnee(ville.data)));
  }
  // L'édit appris a pu être levé depuis.
  if (lois.length === 0 && commerce.length === 0 && usages.length === 0) return null;
  return { lois, commerce, usages, resteAApprendre: connus.length < delitsDeLaVille({ peines }).length };
}
