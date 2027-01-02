import type { GesteDeFoiDemande } from "@/lib/characterActions/schemas";
import { posterActionFiche } from "@/lib/ui/ficheDesApi";
import { ErreurLancer } from "@/lib/ui/outilDes";
import type { FoiVue } from "@/src/server/services/foiEnJeu";

/** V5-34 : la foi en jeu, lue à l'ouverture de son onglet (jamais en sondage), et les gestes qu'on y fait. */
export async function lireLaFoiEnJeu(entityId: string, campaignId: string | null, parDefaut: string): Promise<FoiVue> {
  const res = await fetch(`/api/entities/${entityId}/foi?campaignId=${campaignId ?? ""}`);
  const corps = (await res.json().catch(() => null)) as (FoiVue & { error?: string }) | null;
  if (!res.ok || !corps) throw new ErreurLancer(corps?.error ?? parDefaut);
  return corps;
}
export const faireUnGesteDeFoi = (entityId: string, campaignId: string | null, geste: GesteDeFoiDemande, parDefaut: string) => posterActionFiche<{ faits: string[] }>(entityId, "faith", { campaignId, geste }, parDefaut);
