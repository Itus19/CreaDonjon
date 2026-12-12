import { z } from "zod";
import donnees from "../../../data/srd/services-2024.json";
import { zOfferPrice } from "../schemas/blocks/priceList";
import { priceCp } from "./priceList";

/**
 * V4-97 — Les chiffres du SRD 5.2.1 pour le train de vie, les personnes à
 * gages et les sorts payants (« Équipement »), lus dans
 * `data/srd/services-2024.json` et jamais écrits ici. Le fichier est validé
 * au chargement : un chiffre mal saisi casse les tests, pas une partie.
 *
 * Module PUR : un import de données, aucune lecture réseau.
 */

export const PALIERS_DE_VIE = ["mendiant", "miserable", "pauvre", "modeste", "confortable", "riche", "aristocratique"] as const;
export type PalierDeVie = (typeof PALIERS_DE_VIE)[number];

/** Du plus petit au plus grand : l'ordre où un sort devient disponible. */
export const TAILLES_DE_LIEU = ["village", "bourgade", "ville"] as const;
export type TailleDeLieu = (typeof TAILLES_DE_LIEU)[number];

const zServices = z.object({
  trainDeVie: z.array(z.object({ palier: z.enum(PALIERS_DE_VIE), parJour: zOfferPrice })).length(PALIERS_DE_VIE.length),
  gages: z.object({ qualifie: zOfferPrice, sansFormation: zOfferPrice }),
  sortsPayants: z.array(z.object({ niveauMin: z.number().int().min(0).max(9), niveauMax: z.number().int().min(0).max(9), lieuMin: z.enum(TAILLES_DE_LIEU), prix: zOfferPrice })).min(1),
  tailleDuLieu: z.object({ villageJusqua: z.number().int().positive(), bourgadeJusqua: z.number().int().positive() }),
});

/** Les tables du SRD, en pièces de cuivre. */
export interface TablesDeServices {
  trainDeVieCp: Record<PalierDeVie, number>;
  gagesCp: { qualifie: number; sansFormation: number };
  sortsPayants: { niveauMin: number; niveauMax: number; lieuMin: TailleDeLieu; prixCp: number }[];
  tailleDuLieu: { villageJusqua: number; bourgadeJusqua: number };
}

export function lireTablesDeServices(brut: unknown): TablesDeServices {
  const d = zServices.parse(brut);
  const trainDeVieCp = Object.fromEntries(d.trainDeVie.map((l) => [l.palier, priceCp(l.parJour)])) as Record<PalierDeVie, number>;
  for (const p of PALIERS_DE_VIE) if (trainDeVieCp[p] === undefined) throw new Error(`Train de vie sans prix : ${p}`);
  return {
    trainDeVieCp,
    gagesCp: { qualifie: priceCp(d.gages.qualifie), sansFormation: priceCp(d.gages.sansFormation) },
    sortsPayants: d.sortsPayants.map((l) => ({ niveauMin: l.niveauMin, niveauMax: l.niveauMax, lieuMin: l.lieuMin, prixCp: priceCp(l.prix) })),
    tailleDuLieu: d.tailleDuLieu,
  };
}

export const SERVICES_SRD: TablesDeServices = lireTablesDeServices(donnees);
