import { maitriseDuFp } from "./lutte";

/**
 * V4-119 — les bottes d'armes jouées par les PNJ (choix de l'auteur du
 * 9 décembre : « ceux qui ont le trait Maîtrise »). Les créatures 2024 n'ont
 * pas de bottes : seul un PNJ dont la fiche porte un trait « Maîtrise des
 * armes » (posé à la main, ou venu d'une classe martiale) joue la botte de
 * l'arme du SRD que nomme son attaque, exactement comme le personnage
 * (`masteryOnAttack`). Fonctions PURES : la liste des armes et de leurs bottes
 * vient de la base (le ruleset de la partie).
 */

const sansAccents = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

/** Le trait qui donne les bottes : « Maîtrise des armes » ou « Weapon Mastery », précisé ou non entre parenthèses. */
export function maitriseLesArmes(traits: readonly { name: string }[]): boolean {
  return traits.some((t) => /\b(maitrise des armes|weapon mastery)\b/.test(sansAccents(t.name)));
}

/**
 * La botte de l'arme que nomme une attaque (« Épée longue », « Longsword »,
 * « Halberd (two-handed) ») : un nom d'arme en mots entiers ; le plus long
 * l'emporte. Aucune arme reconnue (griffe, morsure) : `null`.
 */
export function botteDeLAttaque(nomAttaque: string, armes: readonly { noms: readonly string[]; botte: string }[]): string | null {
  const attaque = ` ${sansAccents(nomAttaque).replace(/[^a-z0-9]+/g, " ")} `;
  let mieux: { botte: string; longueur: number } | null = null;
  for (const arme of armes) {
    for (const nom of arme.noms) {
      const n = sansAccents(nom).replace(/[^a-z0-9]+/g, " ").trim();
      if (n === "" || !attaque.includes(` ${n} `)) continue;
      if (!mieux || n.length > mieux.longueur) mieux = { botte: arme.botte, longueur: n.length };
    }
  }
  return mieux?.botte ?? null;
}

/** Le modificateur de caractéristique de l'arme d'un PNJ (Écorchure, Renversement) : son bonus d'attaque moins sa maîtrise, lue d'après son FP. */
export function modDeLAttaquePnj(p: { attackBonus: number; cr: string | number | null | undefined }): number {
  return p.attackBonus - maitriseDuFp(p.cr);
}
