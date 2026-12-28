import type { Apport } from "../rules/survival";

/**
 * V3.2-233 (ADR 0139) — Chercher de quoi manger en route. Une heure de
 * recherche à la halte : Survie (Sagesse) contre le DD de cueillette du
 * terrain (SRD 5.2.1, Travel Terrain). Réussi : d6 + Sagesse livres de
 * nourriture, puis autant de gallons d'eau, convertis en kg et en litres ;
 * raté : rien. Les dés viennent du serveur (règle 8). Fonctions pures.
 *
 * V4-76 : ce que la phrase cherche (`nature/lexique.ts`), le DD, l'espèce et la
 * quantité (`nature/recolte.ts`) viennent de la contrée ; restent ici l'heure et
 * les dés du SRD, qui règlent toujours l'eau.
 */

export const MINUTES_DE_CUEILLETTE = 60;
const KG_PAR_LIVRE = 0.4536;
const LITRES_PAR_GALLON = 3.785;

/** Ce que rapporte une cueillette réussie : deux d6 lancés par le serveur, plus le modificateur de Sagesse (au moins 1 chacun). */
export function apportDeCueillette(d6Nourriture: number, d6Eau: number, modSagesse: number): Apport {
  const livres = Math.max(1, d6Nourriture + modSagesse);
  const gallons = Math.max(1, d6Eau + modSagesse);
  return { nourritureKg: Math.round(livres * KG_PAR_LIVRE * 100) / 100, eauL: Math.round(gallons * LITRES_PAR_GALLON * 10) / 10 };
}
