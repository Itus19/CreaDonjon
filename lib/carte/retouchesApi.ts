import type { CarteDAvant, CarteNouvelle, Ecarts } from "@/src/core/worldgen/retouches/reimport";
import type { RetoucheDuMonde } from "@/src/core/schemas/blocks/mapEdits";
import type { AdresseDeRetouche, RetoucheDemandee } from "@/src/core/schemas/retoucheDemandee";
import type { ContreePourLeMj, VillePourLeMj } from "@/src/server/services/retouchesDeLaCarte";

/** V5-14 — les appels de l'outil « Carte » : un palier à son ouverture et après un geste, jamais en boucle. */
export type Reponse<T> = { ok: true; corps: T } | { ok: false; message: string | null; raison: string | null };

async function appeler<T>(worldSlug: string, suite: string, init?: RequestInit): Promise<Reponse<T>> {
  try {
    const res = await fetch(`/api/worlds/${worldSlug}/retouches${suite}`, init);
    const corps: unknown = await res.json().catch(() => null);
    if (res.ok) return { ok: true, corps: corps as T };
    const lu = (corps ?? {}) as { error?: unknown; reason?: unknown };
    return { ok: false, message: typeof lu.error === "string" ? lu.error : null, raison: typeof lu.reason === "string" ? lu.reason : null };
  } catch (e) {
    console.error("Retouches de la carte : appel en échec", e);
    return { ok: false, message: null, raison: null };
  }
}
const envoi = (method: "POST" | "DELETE", corps: unknown): RequestInit => ({ method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(corps) });

export const lireContree = (monde: string, siteId: string) => appeler<{ contree: ContreePourLeMj }>(monde, `?${new URLSearchParams({ palier: "contree", siteId })}`);
export const lireVille = (monde: string, siteId: string) => appeler<{ ville: VillePourLeMj }>(monde, `?${new URLSearchParams({ palier: "ville", siteId })}`);
export const creerLaPage = (monde: string, siteId: string) => appeler<object>(monde, "", envoi("POST", { page: siteId }));
export const poser = (monde: string, demande: RetoucheDemandee, remplace: AdresseDeRetouche | null) => appeler<{ monde: RetoucheDuMonde[] }>(monde, "", envoi("POST", { demande, ...(remplace ? { remplace } : {}) }));
export const retirer = (monde: string, adresse: AdresseDeRetouche) => appeler<{ monde: RetoucheDuMonde[] }>(monde, "", envoi("DELETE", adresse));
/** V5-78 — la carte corrigée : réimportée, ou la dernière annulée. */
export const reimporter = (monde: string, nouvelle: CarteNouvelle) => appeler<{ monde: RetoucheDuMonde[]; ecarts: Ecarts; identique: boolean }>(monde, "/reimport", envoi("POST", nouvelle));
export const annulerLeDernierReimport = (monde: string) => appeler<{ monde: RetoucheDuMonde[]; avant: CarteDAvant }>(monde, "/reimport", { method: "DELETE" });
