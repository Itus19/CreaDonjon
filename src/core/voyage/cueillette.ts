import type { Apport } from "../rules/survival";
import type { Voyage } from "./route";
import { TERRAIN_RULES } from "./terrain";

/**
 * V3.2-233 (ADR 0139) — Chercher de quoi manger en route. Une heure de
 * recherche à la halte : Survie (Sagesse) contre le DD de cueillette du
 * terrain (SRD 5.2.1, Travel Terrain). Réussi : d6 + Sagesse livres de
 * nourriture, puis autant de gallons d'eau, convertis en kg et en litres ;
 * raté : rien. Les dés viennent du serveur (règle 8). Fonctions pures.
 */

export const MINUTES_DE_CUEILLETTE = 60;
const KG_PAR_LIVRE = 0.4536;
const LITRES_PAR_GALLON = 3.785;

function normaliser(texte: string): string {
  return texte
    .replace(/«[^»]*»/g, " ")
    .replace(/"[^"]*"/g, " ")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[’]/g, "'")
    .toLowerCase();
}

/** « Je cherche de quoi manger », « je chasse », « je cueille des baies », « je pose des collets »… */
export function cueilletteEcrite(texte: string): boolean {
  const t = normaliser(texte);
  return /\b(je|on|nous) (chasse|chassons|cueille|cueillons|braconne|peche|pechons|fourrage)\b|\b(cherche|cherchons) (de quoi manger|a manger|de la nourriture|de l'eau|une source|des baies|des racines)\b|\b(pose|posons|tends|tendons) (des|un) (collets?|pieges?)\b|\bpartir a la chasse\b/.test(t);
}

/** Le DD de cueillette là où se tient le personnage ; `null` en mer (on ne cueille pas sur un pont). */
export function ddDeCueillette(voyage: Voyage): number | null {
  const t = voyage.troncons[voyage.index];
  if (!t || t.kind === "sea" || !t.terrain) return null;
  return TERRAIN_RULES[t.terrain].foragingDc;
}

/** Ce que rapporte une cueillette réussie : deux d6 lancés par le serveur, plus le modificateur de Sagesse (au moins 1 chacun). */
export function apportDeCueillette(d6Nourriture: number, d6Eau: number, modSagesse: number): Apport {
  const livres = Math.max(1, d6Nourriture + modSagesse);
  const gallons = Math.max(1, d6Eau + modSagesse);
  return { nourritureKg: Math.round(livres * KG_PAR_LIVRE * 100) / 100, eauL: Math.round(gallons * LITRES_PAR_GALLON * 10) / 10 };
}

/** La phrase du tour : le jet, et ce qu'il rapporte. */
export function phraseDeCueillette(p: { total: number; dd: number; apport: Apport | null }): string {
  if (!p.apport) return `Une heure à chercher de quoi manger : Survie ${p.total} contre DD ${p.dd}, raté, rien de comestible.`;
  return `Une heure à chercher de quoi manger : Survie ${p.total} contre DD ${p.dd}, réussi, ${p.apport.nourritureKg.toLocaleString("fr-FR")} kg de nourriture et ${p.apport.eauL.toLocaleString("fr-FR")} litres d'eau.`;
}
