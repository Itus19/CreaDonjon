/**
 * V4-146 — l'Arme sacrée (Serment de dévotion, niveau 3) : sa règle et son
 * activation, lues par les services du jet sans importer celui des activations.
 */
export const ARME_SACREE = "devotion-sacred-weapon";
export const ARME_SACREE_ACTIVATION = "sacred-weapon";

/** La phrase du solo qui prend l'Arme sacrée avec l'attaque (« j'imprègne mon épée », « arme sacrée »). */
export function armeSacreeDansLaPhrase(texte: string): boolean {
  const t = texte.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  return /\barme sacree\b|\bimpregn|\bsacred weapon\b/.test(t);
}
