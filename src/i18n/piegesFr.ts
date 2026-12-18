/**
 * V4-96 — Les tournures du solo qui touchent un piège, en liste fermée
 * (lues par `premiereTournure`, sans accents, en mots entiers). Un fichier à
 * part de `fr.ts` : ce lexique ne sert qu'aux pièges.
 *
 * - `ouvrir` : ouvrir un objet autrement qu'avec sa clef (la serrure piégée).
 * - `desarmer` : désarmer, désamorcer (un test, l'aiguille).
 * - `caler` : caler une pointe de fer (sous la dalle, sous le couvercle).
 * - `couper` : couper ou enjamber le fil.
 * - `boucher` : boucher les orifices.
 * - `effacer` : effacer, rayer le glyphe.
 * - `liberer` : se libérer d'un filet.
 */
export const PIEGES_FR = {
  ouvrir: ["j'ouvre", "j ouvre", "je crochete", "je force", "j'essaie d'ouvrir", "je tente d'ouvrir", "je soulève le couvercle", "je souleve le couvercle"],
  desarmer: ["je desarme", "je désarme", "je desamorce", "je désamorce", "je tente de desarmer", "je tente de desamorcer", "j'essaie de desarmer", "j'essaie de desamorcer"],
  caler: ["je cale", "je coince", "j'enfonce une pointe", "je plante une pointe"],
  couper: ["je coupe le fil", "je tranche le fil", "j'enjambe le fil", "je coupe le fil tendu"],
  boucher: ["je bouche", "je colmate"],
  effacer: ["j'efface le glyphe", "je raye le glyphe", "je gratte le glyphe", "j'efface le symbole"],
  liberer: ["je me libere du filet", "je me dégage du filet", "je me degage du filet", "je sors du filet", "je me libere", "je me dégage", "je me degage"],
} as const;

/** Ce qui ouvre proprement : la bonne clef, ou le sort Déblocage. */
export const OUVRIR_PROPREMENT_FR = ["avec la clef", "avec la cle", "avec sa clef", "avec sa cle", "avec ma clef", "avec ma cle", "deblocage", "déblocage"] as const;
