import donnees from "../../../data/srd/armes-et-armures-2024.json";

/**
 * V4-184 — un objet de métal (Antennes de l'oxydeur), d'après la clé de sa règle : l'armure et sa CA de base, ou
 * l'arme. `null` : un objet qui n'est pas de métal, ou inconnu (un objet magique a sa propre clé et n'y figure pas).
 */
export function objetDeMetal(cle: string): { genre: "armure"; base: number } | { genre: "arme" } | null {
  const base = (donnees.enMetal.armures as Record<string, number>)[cle];
  if (base !== undefined) return { genre: "armure", base };
  return donnees.enMetal.armes.includes(cle) ? { genre: "arme" } : null;
}
