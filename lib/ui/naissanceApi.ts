import type { FoiProposee } from "@/src/core/worldgen/foisDuMonde";
import type { NaissanceProposee } from "@/src/server/services/naissanceChoisie";

/** Ce que l'écran des règles sans classes propose ; `naissance: null`, le monde a des classes. */
export type ReglesDeNaissance = { naissance: NaissanceProposee | null; fois: FoiProposee[] };

/** Lue au clic sur « Remplacer le personnage », une fois par ouverture (docs/QUOTAS.md) ; l'échec se dit à l'écran. */
export async function lireLesReglesDeNaissance(worldSlug: string): Promise<ReglesDeNaissance | "erreur"> {
  try {
    const r = await fetch(`/api/worlds/${worldSlug}/naissance`);
    if (!r.ok) throw new Error(`naissance : ${r.status}`);
    return (await r.json()) as ReglesDeNaissance;
  } catch (e) {
    console.error("Règles de naissance non lues", e);
    return "erreur";
  }
}
