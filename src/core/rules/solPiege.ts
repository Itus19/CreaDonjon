import type { Skill } from "./abilities";

/**
 * V4-195 (Croissance d'épines) — le sol piégé qui se camoufle, en fonctions PURES. La zone le déclare
 * (`camouflaged` : le DD et les compétences qui le percent). Qui voit la zone quand elle apparaît la sait dangereuse ;
 * une autre créature doit Chercher et réussir un test de Sagesse (Perception ou Survie) contre le DD. Ce que chacune
 * sait vit en marques sur l'objet du sort (`reconnu:<ligne>`) ; le serveur ne montre la zone à une personne qui joue
 * que si son personnage la connaît ou s'y tient (règle 5).
 */

export const MARQUE_RECONNU = "reconnu:";

/** L'action Chercher du SRD : un test de Sagesse avec l'une de ces compétences. */
export const COMPETENCES_DE_CHERCHER: readonly Skill[] = ["insight", "medicine", "perception", "survival", "animal_handling"];

/** Les états qui empêchent de voir la zone apparaître. */
const NE_VOIT_PAS = new Set(["blinded", "unconscious"]);

export function marqueDeReconnaissance(ligneId: string): string {
  return `${MARQUE_RECONNU}${ligneId}`;
}

export function reconnuPar(conditions: readonly string[], ligneId: string): boolean {
  return conditions.includes(marqueDeReconnaissance(ligneId));
}

/** À la pose : les marques de qui voit la zone apparaître (toute ligne qui n'est ni aveuglée, ni inconsciente). */
export function reconnaissancesALaPose(lignes: readonly { id: string; conditions: readonly string[] }[]): string[] {
  return lignes.filter((l) => !l.conditions.some((c) => NE_VOIT_PAS.has(c))).map((l) => marqueDeReconnaissance(l.id));
}

/** Chercher avec `skill` pour un total `total` : les zones pas encore reconnues que ce test perce. */
export function zonesReconnues(zones: readonly { id: string; camouflaged: { dc: number; skills: readonly Skill[] }; reconnue: boolean }[], skill: Skill, total: number): string[] {
  return zones.filter((z) => !z.reconnue && z.camouflaged.skills.includes(skill) && total >= z.camouflaged.dc).map((z) => z.id);
}

/**
 * L'objet d'un sort qui se camoufle porte des marques de reconnaissance dès sa pose (celle du lanceur au moins) :
 * pour une personne qui joue, il est caché tant qu'aucun de ses personnages (`miens`) ne l'a reconnu.
 */
export function objetCacheA(conditions: readonly string[], miens: readonly string[]): boolean {
  return conditions.some((c) => c.startsWith(MARQUE_RECONNU)) && !miens.some((id) => reconnuPar(conditions, id));
}
