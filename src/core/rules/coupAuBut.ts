/**
 * V4-195 — Coup au but (SRD 5.2.1), en fonctions PURES. Le sort EST une attaque : une attaque avec l'arme tenue
 * pour l'incantation, dont l'attaque et les dégâts se basent sur la caractéristique d'incantation. Le solo la
 * joue par le chemin de l'attaque d'arme (`turnIntent`), au prix du sort (l'action Magie), pas de l'action Attaque.
 */

/** La clé du sort dans le SRD. */
export const COUP_AU_BUT = "true-strike";

/** Les dés radiants en plus, selon le niveau du personnage : 1d6 au 5, 2d6 au 11, 3d6 au 17 (l'amélioration des sorts mineurs). */
export function desRadiantsDuCoupAuBut(niveau: number): number {
  return niveau >= 17 ? 3 : niveau >= 11 ? 2 : niveau >= 5 ? 1 : 0;
}

/** « dégâts radiants ou les dégâts normaux de l'arme (à votre convenance) » : radiants si la phrase le dit. */
export function choisitLeRadiant(phrase: string): boolean {
  return /radiant|lumi[eè]re sacr[ée]e|divin/i.test(phrase);
}

/**
 * L'arme de l'incantation : celle que la phrase nomme parmi les armes équipées, sinon la première arme de corps
 * à corps équipée, sinon la première arme équipée. `null` : aucune arme en main, le sort ne part pas.
 */
export function armeDeLIncantation(armes: readonly { id: string; label: string; distance: boolean }[], phrase: string): string | null {
  const bas = phrase.toLowerCase();
  const nommee = armes.find((a) => a.label !== "" && bas.includes(a.label.toLowerCase()));
  return (nommee ?? armes.find((a) => !a.distance) ?? armes[0])?.id ?? null;
}
