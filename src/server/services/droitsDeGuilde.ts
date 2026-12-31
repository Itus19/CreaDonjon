import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { droitsDansLaVille, type Droit, type JeuDeRangs } from "@/src/core/rules/rangs";
import { auRegistre } from "@/src/core/rules/registreDeGuilde";
import type { SettlementBlockData } from "@/src/core/schemas/blocks/settlement";
import { corpsPermis, type CranDeGuilde } from "@/src/core/worldgen/guilde";
import { listJournalDesQuetes } from "@/src/server/repos/sessions";
import { getOrOpenSessionForCampaign } from "@/src/server/services/sessions";
import { lireLesReglagesDuMonde } from "@/src/server/services/reglagesDuMonde";
import { journal } from "@/src/server/services/soloQuests";
import type { Database } from "@/src/types/database";

type TypedClient = SupabaseClient<Database>;

/** V4-355 — ce que ce monde fait de la guilde, et comment il nomme ses rangs. Coût : une lecture de quelques octets. */
export interface GuildeDuMonde {
  /** `null` : un monde sans carte, où seul le MJ pose les maisons. */
  cran: CranDeGuilde | null;
  rangs: JeuDeRangs;
  /** V4-404 — les primes comptent-elles un objet assemblé ? */
  butin: "manual" | "assembled";
}
export async function guildeDuMonde(supabase: TypedClient, worldId: string): Promise<GuildeDuMonde> {
  const r = await lireLesReglagesDuMonde(supabase, worldId);
  return { cran: r === null ? null : (r.guilde ?? "none"), rangs: r?.rangs ?? "letters", butin: r?.butin ?? "manual" };
}

/** La maison de la guilde dans cette ville, telle que son histoire la garde. */
export const maisonDeLaVille = (ville: SettlementBlockData | null | undefined) => ville?.history_present?.society?.institutions.find((i) => i.key === "adventurers_hall") ?? null;

/**
 * V4-355 (`specs/societes.md` §11.5) — ce que la plaque du personnage lui ouvre
 * dans cette ville. Coût (docs/QUOTAS.md) : rien là où la guilde n'a pas de
 * maison ; sinon la séance, le journal des quêtes et les réglages du monde.
 * L'appelant ne demande que quand un droit changerait quelque chose.
 */
export async function droitsDuPersonnage(supabase: TypedClient, p: { campaignId: string; worldId: string; pcEntityId: string; cityId: string; ville: SettlementBlockData | null | undefined }): Promise<Droit[]> {
  const maison = maisonDeLaVille(p.ville);
  if (!maison) return [];
  const [registre, monde] = await Promise.all([getOrOpenSessionForCampaign(supabase, p.campaignId).then((s) => listJournalDesQuetes(supabase, s)).then((e) => auRegistre(journal(e), p.pcEntityId)), guildeDuMonde(supabase, p.worldId)]);
  if (monde.cran === "none" || monde.cran === "mercenary") return [];
  return droitsDansLaVille({ rang: registre.rang, inscrit: registre.maison?.cityId ?? null, cityId: p.cityId, statut: maison.status ?? "tolerated", chacuneSeule: monde.cran !== null && !corpsPermis(monde.cran) });
}
