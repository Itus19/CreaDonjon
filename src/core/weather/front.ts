import { z } from "zod";
import { deriveSeed } from "../worldgen/seed";

/**
 * V5-15 (specs/meteo.md §13) — les fronts du monde : un même motif de nuages,
 * posé sur toute la carte, que le vent dominant pousse. Un lieu lit ce qui passe
 * au-dessus de lui ; son voisin sous le vent lira la même chose un peu plus
 * tard. Rien ne se simule : c'est toujours une fonction du lieu et de l'heure.
 *
 * Le repère d'un lieu est un fait de la carte, posé à l'import ou à la
 * naissance d'une partie. Un lieu qui n'en a pas garde le ciel d'avant, tiré
 * pour lui seul : une partie commencée avant ne voit pas son ciel changer.
 */
export const zFront = z.object({
  /** La position sur la carte, en km depuis le coin nord-ouest (x vers l'est, y vers le sud). */
  x: z.number(),
  y: z.number(),
  /** Vers où soufflent les vents dominants d'ici (degrés, 0 au nord, 90 à l'est), et leur part : deux près d'une limite de bandes. */
  winds: z.array(z.object({ to: z.number().min(0).max(359), share: z.number().min(0).max(1) })).min(1).max(2),
  /** Le versant : 1 au vent d'une chaîne (l'air monte et se vide), -1 sous le vent, 0 ailleurs. */
  slope: z.number().min(-1).max(1),
  /** La graine des fronts, la même pour tout le monde. */
  seed: z.number().int(),
});
export type Front = z.infer<typeof zFront>;

/** Un front avance d'environ 12 km à l'heure : la ville à 30 km le voit deux ou trois heures plus tard. Choix maison. */
export const KM_PAR_JOUR = 12 * 24;
/** Un front est moitié moins profond en travers du vent que dans son sens. */
const TRAVERS = KM_PAR_JOUR / 2;
/** Les fronts glissent aussi un peu de côté : sans cela, une ville resterait à vie sur la même ligne du motif, et son ciel serait plus extrême ou plus égal que les autres. */
const DERIVE = 0.3;
/** À quel point le versant change l'humidité de l'air. */
const EFFET_DU_VERSANT = 0.12;
/** La direction du jour s'écarte du vent dominant de tant de degrés au plus. */
const ECART_DU_JOUR = 55;

const rad = (degres: number) => (degres * Math.PI) / 180;

/** Voir `lattice` dans `weather.ts` : le même mélange, sur une grille à deux dimensions. */
function noeud(seed: number, couche: string, i: number, j: number): number {
  let h = deriveSeed(seed, couche, i, j);
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

const douce = (f: number) => f * f * (3 - 2 * f);

/**
 * Le bruit d'une couche au-dessus d'un lieu, dans [0, 1]. `frequence` : combien
 * de motifs passent par jour au-dessus d'un point fixe, comme dans le tirage
 * par ville. Une moyenne de quatre nœuds s'écarte moins du milieu qu'une
 * moyenne de deux : l'écart est rendu, pour qu'il pleuve autant qu'avant.
 */
const ECART_RENDU = 1.2;
export function bruitDuFront(front: Front, couche: string, jours: number, frequence: number): number {
  let somme = 0;
  let carres = 0;
  for (const { to, share } of front.winds) {
    if (share === 0) continue;
    const [dx, dy] = [Math.sin(rad(to)), -Math.cos(rad(to))];
    const u = (jours - (front.x * dx + front.y * dy) / KM_PAR_JOUR) * frequence;
    const v = ((front.y * dx - front.x * dy) / TRAVERS + jours * DERIVE) * frequence;
    const [i, j] = [Math.floor(u), Math.floor(v)];
    const [a, b] = [douce(u - i), douce(v - j)];
    const cle = `${couche}@${to}`;
    const n = (noeud(front.seed, cle, i, j) * (1 - a) + noeud(front.seed, cle, i + 1, j) * a) * (1 - b) + (noeud(front.seed, cle, i, j + 1) * (1 - a) + noeud(front.seed, cle, i + 1, j + 1) * a) * b;
    somme += share * (n - 0.5);
    carres += share * share;
  }
  return Math.min(1, Math.max(0, 0.5 + (somme * ECART_RENDU) / Math.sqrt(carres || 1)));
}

/** L'humidité que le versant laisse à l'air : plus au vent, moins sous le vent. */
export const humiditeDuVersant = (humidite: number, front: Front): number => Math.min(100, Math.max(0, humidite * (1 + EFFET_DU_VERSANT * front.slope)));

/** Vers où souffle le vent à cette heure : le dominant, qui tourne un peu au fil des jours. */
export function directionDuVent(front: Front, jours: number): number {
  const { to } = front.winds.reduce((a, b) => (b.share > a.share ? b : a));
  const ecart = (bruitDuFront(front, "veer", jours, 1 / 3) - 0.5) * 2 * ECART_DU_JOUR;
  return (((to + ecart) % 360) + 360) % 360;
}

export const ROSE = ["north", "northeast", "east", "southeast", "south", "southwest", "west", "northwest"] as const;
export type Rose = (typeof ROSE)[number];
/** D'où vient un vent qui souffle vers `to` : c'est ainsi qu'on nomme un vent. */
export const venuDe = (to: number): Rose => ROSE[Math.round((((to + 180) % 360) + 360) / 45) % 8]!;
/** « un vent du nord-ouest » : partagé par la plume et le contexte de l'IA. */
export const VENT_DU_FR: Record<Rose, string> = {
  north: "du nord", northeast: "du nord-est", east: "de l'est", southeast: "du sud-est", south: "du sud", southwest: "du sud-ouest", west: "de l'ouest", northwest: "du nord-ouest",
};
