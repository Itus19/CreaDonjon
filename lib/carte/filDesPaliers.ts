/**
 * V5-12 — un cran du fil d'Ariane de la carte, tel que `loadPaliers` le rend
 * (`CranDuFil`). Le client en ajoute quand on ouvre une ville ou un lieu
 * ailleurs que là où se tient le personnage.
 */
export type Cran =
  | { palier: "monde"; nom: string }
  | { palier: "contree"; id: string; nom: string | null }
  | { palier: "ville"; id: string; nom: string }
  | { palier: "lieu"; id: string; nom: string; donjon: boolean }
  | { palier: "piece"; genre: "piece" | "principale" | "rue" | "route"; nom: string | null };

export const cleDuCran = (c: Cran): string => ("id" in c ? `${c.palier}:${c.id}` : c.palier);

/** Où se lit ce palier ; `null` : le plan de la pièce et celui d'un donjon se lisent eux-mêmes. */
export function adresseDuCran(campaignId: string, c: Cran): string | null {
  const base = `/api/campaigns/${campaignId}`;
  switch (c.palier) {
    case "monde":
      return `${base}/carte`;
    case "contree":
      return `${base}/paliers?autour=${encodeURIComponent(c.id)}`;
    case "ville":
      return `${base}/ville?lieu=${encodeURIComponent(c.id)}`;
    case "lieu":
      return c.donjon ? null : `${base}/lieu?lieu=${encodeURIComponent(c.id)}`;
    case "piece":
      return null;
  }
}
