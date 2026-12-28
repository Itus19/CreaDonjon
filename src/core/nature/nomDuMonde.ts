import { SeededRng } from "../dice/rng";
import { deriveSeed } from "../worldgen/seed";
import type { NatureNames } from "./reglages";

/**
 * V4-76 (specs/faune-et-flore.md §3.7) — le nom qu'un monde donne à une
 * espèce. Tiré à graine fixe dans la langue du lieu, jamais stocké comme une
 * donnée du monde (règle 16) ; la page garde toujours le rappel du vrai nom.
 */

/** Les sons d'une langue : V4-37 en donnera une par peuple. */
export interface LangueDeNommage {
  key: string;
  debuts: readonly string[];
  milieux: readonly string[];
  fins: readonly string[];
}

/** `null` sans langue (tant que V4-37 n'existe pas) : on garde le vrai nom. */
export function nomDuMonde(graine: number, espece: string, langue: LangueDeNommage | null): string | null {
  if (!langue || langue.debuts.length === 0 || langue.fins.length === 0) return null;
  const rng = new SeededRng(deriveSeed(graine, "nom-d-espece", langue.key, espece));
  const tire = (sons: readonly string[]) => sons[rng.nextInt(sons.length)]!;
  const mot = tire(langue.debuts) + (langue.milieux.length > 0 && rng.nextInt(2) === 1 ? tire(langue.milieux) : "") + tire(langue.fins);
  return mot.charAt(0).toUpperCase() + mot.slice(1);
}

/** Le nom à montrer et à raconter, et le rappel de l'espèce réelle pour la page. */
export function nomsDeLEspece(p: { graine: number; espece: string; nomReel: string; langue: LangueDeNommage | null; reglage: NatureNames }): { nom: string; dansNotreMonde: string } {
  const invente = p.reglage === "world" ? nomDuMonde(p.graine, p.espece, p.langue) : null;
  return { nom: invente ?? p.nomReel, dansNotreMonde: p.nomReel };
}
