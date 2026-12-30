import type { FicheDeNom } from "./lexiqueFr";

/**
 * V4-313 — Les noms que seul le combat accorde : la tête d'un nom d'arme et d'un
 * nom de créature. À part du lexique commun : hors d'un combat, « Lance » ou
 * « Faucon » est plus souvent quelqu'un. Un mot absent d'ici n'empêche rien :
 * l'arme n'est pas nommée, la créature garde son étiquette.
 */
const f = (...mots: string[]) => mots.map((m) => [m, { genre: "f" as const }] as const);
const m = (...mots: string[]) => mots.map((x) => [x, { genre: "m" as const }] as const);

export const ARMES_DU_COMBAT: Readonly<Record<string, FicheDeNom>> = Object.fromEntries([
  ...f("arbalète", "coutille", "dague", "épée", "faucille", "faux", "flamberge", "fléchette", "fourche", "guisarme", "hache", "hachette", "hallebarde", "javeline", "lame", "lance", "masse", "massue", "matraque", "pelle", "pioche", "pique", "rapière"),
  ...m("bâton", "cimeterre", "couteau", "fléau", "fouet", "glaive", "gourdin", "javelot", "maillet", "marteau", "morgenstern", "pic", "poignard", "sabre", "trident"),
  // Les armes que la nature donne.
  ...f("corne", "défense", "étreinte", "frappe", "griffe", "morsure", "patte", "pince", "queue", "ruade", "serre", "trompe"),
  ...m("aiguillon", "bec", "croc", "dard", "pédoncule", "piétinement", "poing", "pseudopode", "sabot", "tentacule"),
]);

export const CREATURES_DU_COMBAT: Readonly<Record<string, FicheDeNom>> = Object.fromEntries([
  ...f("araignée", "apparition", "bête", "chauve-souris", "chimère", "chèvre", "gargouille", "goule", "grenouille", "harpie", "horreur", "hydre", "hyène", "liche", "manticore", "méduse", "momie", "mule", "nuée", "ombre", "panthère", "sentinelle", "stryge", "vipère", "wiverne"),
  ...m("acolyte", "aigle", "assassin", "bandit", "berserker", "blaireau", "bugbear", "cerf", "chacal", "chat", "cheval", "chevalier", "chien", "crabe", "crapaud", "crocodile", "cultiste", "diablotin", "dragon", "dragonnet", "drow", "éclaireur", "élan", "élémentaire", "éléphant", "espion", "ettin", "faucon", "feu", "fanatique", "garde", "géant", "gladiateur", "gnoll", "gobelin", "gobelours", "golem", "griffon", "guerrier", "hibou", "hobgobelin", "homme-lézard", "ghast", "kobold", "lézard", "lion", "loup", "loup-garou", "lynx", "mage", "malfrat", "mercenaire", "mimique", "minotaure", "ogre", "orc", "ours", "ours-hibou", "pillard", "prêtre", "rat", "requin", "rôdeur", "roturier", "sanglier", "scorpion", "serpent", "singe", "soldat", "spectre", "squelette", "taureau", "tigre", "troll", "vampire", "vautour", "vétéran", "ver", "voleur", "worg", "zombi", "zombie"),
]);
