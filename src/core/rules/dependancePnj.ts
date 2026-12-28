import { SeededRng } from "../dice/rng";
import type { SubstanceBlockData } from "../schemas/rule-blocks/substance";
import { SUBSTANCES } from "../nature/substances";
import { deriveSeed } from "../worldgen/seed";
import { passerLeTemps, prendreUneDose, type Dependance, type JetDeDependance, type RegleDeDependance } from "./dependance";
import { MINUTES_PAR_JOUR } from "./minutesDeJeu";

/**
 * V4-218 — où en est, aujourd'hui, une personne qui consomme (V4-217). Rien
 * n'est gardé : ses semaines sont rejouées depuis sa graine, avec les MÊMES
 * fonctions que le personnage (`dependance.ts`), jusqu'à la minute de la scène.
 */

/** On rejoue au moins ce nombre de jours : de quoi oublier d'où l'on est parti. */
const JOURS_REJOUES = 120;
/** Les semaines où l'argent ou la marchandise manque, et les jours où l'on prend sinon. */
const SEMAINES_SANS = 0.25;
const JOURS_AVEC = 0.8;
const HEURE_DE_LA_PRISE = 18;

/** Ce qui se voit d'une personne en manque, ou qui vient de prendre sa dose. Ni la substance, ni le mot (règle 5) : cela se devine, ou s'apprend. */
export const SIGNES_DE_L_HUMEUR: Readonly<Record<Exclude<HumeurDeConsommation, "ordinaire">, readonly string[]>> = {
  en_manque: ["en sueur, incapable de tenir en place", "les mains qui tremblent et le teint gris", "qui frissonne et jette des coups d'œil vers la porte"],
  sous_l_effet: ["l'air absent, un demi-sourire aux lèvres", "la parole lente, les paupières lourdes"],
};

export type HumeurDeConsommation = "en_manque" | "sous_l_effet" | "ordinaire";

/** Ce que prend cette personne : une drogue ordinaire que les règles connaissent. `null` : aucune fiche. */
export function substanceDeLaPersonne<T extends Pick<SubstanceBlockData, "substance" | "degree">>(graine: number, fiches: readonly T[]): T | null {
  const vendues = fiches.filter((f) => f.degree !== "none" && SUBSTANCES.some((s) => s.key === f.substance && s.family === "drugs" && s.kind !== "magic" && !s.connoisseurs && !s.adultsOnly));
  return vendues[new SeededRng(deriveSeed(graine, "ce-qu-on-prend")).nextInt(Math.max(1, vendues.length))] ?? null;
}

export function dependanceDUnPnj(p: { graine: number; regle: RegleDeDependance; maintenant: number; bonusDeSauvegarde?: number }): { etat: Dependance | null; humeur: HumeurDeConsommation } {
  const jour = Math.floor(p.maintenant / MINUTES_PAR_JOUR);
  const debut = (Math.floor(jour / JOURS_REJOUES) - 1) * JOURS_REJOUES;
  const moi = { qui: "", nom: "" };
  let etat: Dependance | null = null;
  let derniere = Number.NEGATIVE_INFINITY;
  for (let j = debut; j <= jour; j++) {
    // Les dés d'un jour ne dépendent que de la graine et du jour : le même jour rend toujours le même jet.
    const des = new SeededRng(deriveSeed(p.graine, "dependance", String(j)));
    const jet: JetDeDependance = (_, avantage) => {
      const a = des.nextInt(20) + 1;
      return (avantage === "advantage" ? Math.max(a, des.nextInt(20) + 1) : a) + (p.bonusDeSauvegarde ?? 0);
    };
    const prise = j * MINUTES_PAR_JOUR + HEURE_DE_LA_PRISE * 60;
    if (etat) etat = passerLeTemps(etat, Math.min(prise, p.maintenant), moi, jet).etat;
    const semaine = new SeededRng(deriveSeed(p.graine, "semaine-sans", String(Math.floor(j / 7))));
    const prend = semaine.nextInt(1000) >= SEMAINES_SANS * 1000 && des.nextInt(1000) < JOURS_AVEC * 1000;
    if (!prend || prise > p.maintenant) continue;
    etat = prendreUneDose(etat, p.regle, { ...moi, maintenant: prise }, jet).etat;
    derniere = prise;
  }
  return { etat, humeur: etat?.installee?.manque ? "en_manque" : p.maintenant - derniere <= 4 * 60 ? "sous_l_effet" : "ordinaire" };
}
