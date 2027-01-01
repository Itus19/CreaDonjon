import type { Composition } from "@/src/core/rules/composer";
import { ErreurLancer } from "@/lib/ui/outilDes";
import { posterActionFiche } from "@/lib/ui/ficheDesApi";
import type { AtelierDeMagieVu } from "@/src/server/services/atelierDeMagie";

/** V5-33 : l'atelier de sorts, lu à l'ouverture de l'onglet Magie (jamais en sondage), et la recherche d'un sort. */
export async function lireAtelierDeMagie(entityId: string, campaignId: string | null, parDefaut: string): Promise<AtelierDeMagieVu> {
  const res = await fetch(`/api/entities/${entityId}/magie?campaignId=${campaignId ?? ""}`);
  const corps = (await res.json().catch(() => null)) as (AtelierDeMagieVu & { error?: string }) | null;
  if (!res.ok || !corps) throw new ErreurLancer(corps?.error ?? parDefaut);
  return corps;
}

export interface RechercheDeSort {
  trouve: boolean;
  faits: string[];
  cout: number;
  sort?: { key: string; nom: string };
  melange?: { key: string; name: string };
}
/** Le serveur lance les dés, prend les points et écrit la fiche ; un refus lève une `ErreurLancer` au message lisible. */
export const chercherLeSort = (entityId: string, campaignId: string, name: string, composition: Composition, parDefaut: string) =>
  posterActionFiche<RechercheDeSort>(entityId, "compose-spell", { campaignId, name, composition }, parDefaut);

/** V5-42 : qui peut prêter ses points à un rituel, lu à l'ouverture du volet. */
export interface AideProposee {
  id: string;
  nom: string;
  reste: number;
}
export async function aidesDuRituel(entityId: string, campaignId: string, parDefaut: string): Promise<AideProposee[]> {
  const res = await fetch(`/api/entities/${entityId}/magie/aides?campaignId=${campaignId}`);
  const corps = (await res.json().catch(() => null)) as { aides?: AideProposee[]; error?: string } | null;
  if (!res.ok || !corps?.aides) throw new ErreurLancer(corps?.error ?? parDefaut);
  return corps.aides;
}
export const lancerEnRituel = (entityId: string, campaignId: string, p: { spellKey: string; slotLevel: number; heures: number; aides: readonly string[] }, parDefaut: string) =>
  posterActionFiche<{ faits?: string[]; damage?: { total: number } }>(entityId, "cast-spell", { campaignId, spellKey: p.spellKey, slotLevel: p.slotLevel, ritual: { hours: p.heures, helpers: p.aides } }, parDefaut);
