import type { GesteDePacteDemande } from "@/lib/characterActions/schemas";
import { posterActionFiche } from "@/lib/ui/ficheDesApi";
import { ErreurLancer } from "@/lib/ui/outilDes";
import type { PacteVu } from "@/src/server/services/pacteEnJeu";

/** V5-35 : le pacte, lu à l'ouverture de son onglet (jamais en sondage), et les gestes qu'on y fait à la table. */
export async function lireLePacte(entityId: string, campaignId: string | null, parDefaut: string): Promise<PacteVu> {
  const res = await fetch(`/api/entities/${entityId}/pacte?campaignId=${campaignId ?? ""}`);
  const corps = (await res.json().catch(() => null)) as (PacteVu & { error?: string }) | null;
  if (!res.ok || !corps) throw new ErreurLancer(corps?.error ?? parDefaut);
  return corps;
}
export const faireUnGesteDePacte = (entityId: string, campaignId: string | null, geste: GesteDePacteDemande, parDefaut: string) => posterActionFiche<{ faits: string[] }>(entityId, "pact", { campaignId, geste }, parDefaut);
