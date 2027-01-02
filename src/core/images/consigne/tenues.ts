import { normalizeForMatching } from "../../linker/normalize";
import { archetypeDuMetier } from "../../worldgen/lifeArchetype";

/**
 * V5-56 — La tenue de chaque classe et de chaque métier (étude §11) : le mot du
 * métier seul donne toujours la même tunique de paysan, la tenue en toutes
 * lettres vient à chaque essai. Trois à cinq mots de vêtement, du plus
 * reconnaissable au moins, et un objet en main.
 *
 * Les douze classes et les métiers marqués « essai » sont les consignes de
 * l'essai ; les autres sont écrits sur le même modèle, à juger quand le
 * modèle tournera (V5-57). Module PUR.
 */
export interface TenueDImage {
  vetements: string;
  objet: string | null;
  /** Le corps disparaît dessous : la couleur repère partirait dans l'étoffe (étude §11), on ne reteinte pas. */
  couvre?: true;
}
const t = (vetements: string, objet: string | null, couvre?: "couvre"): TenueDImage => ({ vetements, objet, ...(couvre ? { couvre: true } : {}) });

/** Par clé de classe du SRD. */
export const TENUES_DES_CLASSES: Readonly<Record<string, TenueDImage>> = {
  barbarian: t("fur mantle, leather straps, leather trousers", "greataxe on the shoulder"),
  bard: t("colorful slashed doublet, cap, trousers", "lute in the hands"),
  cleric: t("chainmail under a white tabard with a sun emblem", "mace"),
  druid: t("robe of green wool and leaves, antler headdress", "gnarled wooden staff", "couvre"),
  fighter: t("full steel plate armor", "longsword and shield", "couvre"),
  monk: t("simple saffron robe, cloth wraps on the hands", null),
  paladin: t("polished plate armor, white cloak, holy emblem", "greatsword", "couvre"),
  ranger: t("green hooded cloak, leather armor, trousers", "longbow"),
  rogue: t("dark hooded leather jacket, belts with pouches, trousers", "two daggers"),
  sorcerer: t("elegant red robe", "small flames dancing in one hand", "couvre"),
  warlock: t("black coat with occult embroidery, trousers", "old tome on a chain", "couvre"),
  wizard: t("long blue robe with stars, pointed hat", "wooden staff", "couvre"),
};

/** Les métiers qui se reconnaissent à leur tenue, du plus précis au plus vague ; le premier qui commence un mot l'emporte. */
const TENUES_DES_METIERS: readonly (readonly [readonly string[], TenueDImage])[] = [
  // essai
  [["forgeron", "ferronn", "armurie", "blacksmith"], t("leather apron, linen shirt, trousers", "hammer and tongs")],
  [["aubergiste", "tavernie", "barman", "hotelie", "innkeeper", "tavern keeper"], t("linen apron, simple clothes, rolled sleeves", "tankard")],
  [["paysan", "fermie", "laboureu"], t("patched tunic, straw hat, trousers", "pitchfork")],
  [["marin", "matelot", "navigat"], t("striped shirt, wide trousers, headscarf", "coil of rope")],
  [["erudit", "scribe", "clerc", "copiste", "bibliothec", "notaire", "savant", "mage"], t("long dark gown, spectacles", "scrolls", "couvre")],
  [["mendiant"], t("ragged cloak, patched tunic, trousers", "wooden bowl")],
  [["chasseu", "trappeu"], t("fur cap, hide jacket, trousers", "short bow")],
  [["mineu", "carrie"], t("dusty leather cap, work shirt, trousers", "pickaxe")],
  // sur le même modèle
  [["boulange", "meunie"], t("flour-dusted apron, linen shirt, cap", "loaf of bread")],
  [["cuisinie"], t("stained apron, linen shirt, cap", "ladle")],
  [["boucher"], t("heavy leather apron, rolled sleeves, trousers", "cleaver")],
  [["charpentie", "menuisie", "bucheron"], t("leather vest, work shirt, trousers", "axe")],
  [["macon", "tailleur de pierre", "sculpteu"], t("dusty work shirt, leather apron, trousers", "chisel and mallet")],
  [["tisserand", "tailleu", "couturie", "drapie"], t("neat vest, linen shirt, tape around the neck", "roll of cloth")],
  [["tanneu", "cordonnie"], t("leather apron, linen shirt, trousers", "leather boot")],
  [["potie", "verrie"], t("clay-stained apron, linen shirt, trousers", "clay jar")],
  [["orfevre", "joaillie", "changeu", "banquie", "preteu"], t("velvet doublet, fine shirt, trousers", "jeweler scales")],
  [["brasseu"], t("leather apron, linen shirt, trousers", "small barrel")],
  [["apothicaire", "alchimiste", "herboriste", "guerisseu", "medecin"], t("long stained coat, leather gloves, belt pouches", "glass vial")],
  [["barde", "menestrel", "musicien"], t("colorful doublet, cap, trousers", "lute")],
  [["pecheu"], t("wool sweater, waxed trousers, cap", "fishing net")],
  [["berge"], t("wool cloak, tunic, trousers", "shepherd crook")],
  [["moine", "moniale", "nonne", "ermite"], t("plain brown hooded robe, rope belt", "prayer beads", "couvre")],
  [["druide"], t("robe of wool and leaves", "wooden staff", "couvre")],
  [["ambassade", "emissaire"], t("formal long coat, sash, fine trousers", "sealed letter")],
  [["fossoyeu"], t("dark worn coat, work trousers, cap", "shovel")],
  [["gladiat", "lutteu"], t("leather harness, wrapped hands, trousers", "short sword")],
];

/** À défaut d'un métier précis, la tenue de sa vie (`archetypes.ts`) : un test vérifie que chacune a la sienne. */
export const TENUES_DES_VIES: Readonly<Record<string, TenueDImage>> = {
  personnel_de_lieu: t("linen apron, simple clothes, rolled sleeves", "tray"),
  artisan: t("leather apron, linen shirt, trousers", "hand tools"),
  journalier: t("patched work shirt, rope belt, trousers", "sack"),
  marchand_etabli: t("rich fur-trimmed coat, rings, trousers", "ledger"),
  garde: t("kettle helmet, gambeson with a tabard, trousers", "halberd"),
  pretre: t("long grey vestments, stole", "censer", "couvre"),
  pilier_de_bar: t("rumpled shirt, old vest, trousers", "tankard"),
  joueur: t("flashy vest, shirt, trousers", "dice"),
  enfant: t("long linen tunic, wool trousers, shoes", null),
  vieillard: t("thick wool shawl, long tunic, trousers", "walking stick"),
  voyageur: t("travel cloak, leather boots, trousers", "backpack"),
  marchand_ambulant: t("dusty travel coat, wide hat, trousers", "large pack of goods"),
  messager: t("short riding cloak, tall boots, trousers", "leather satchel"),
  pelerin: t("plain hooded cloak, tunic, sandals", "pilgrim staff"),
  saltimbanque: t("patchwork costume, striped trousers", "juggling balls"),
  mercenaire: t("worn chainmail, leather coat, trousers", "sword"),
  refugie: t("old blanket over the shoulders, worn tunic, trousers", "bundle"),
  malfrat: t("dark hooded jacket, scarf, trousers", "knife at the belt"),
  revendeur: t("long shabby coat, gloves, trousers", "small pouch"),
  noble: t("brocade clothes, jeweled necklace, ermine collar", "signet ring"),
};
/** Qui n'a ni classe ni métier. */
export const TENUE_ORDINAIRE = t("simple wool tunic, belt, trousers", null);

/** L'archétype d'un métier écrit sur la page ou rendu par le moteur (sa clé). */
export const vieDuMetier = (metier: string): string | null => (metier in TENUES_DES_VIES ? metier : archetypeDuMetier(metier));

export function tenueDe({ classe, metier }: { classe: string | null; metier: string | null }): TenueDImage {
  const deClasse = classe ? TENUES_DES_CLASSES[classe] : undefined;
  if (deClasse) return deClasse;
  if (!metier) return TENUE_ORDINAIRE;
  const lu = ` ${normalizeForMatching(metier).replace(/[^a-z]+/g, " ")}`;
  const precis = TENUES_DES_METIERS.find(([racines]) => racines.some((r) => lu.includes(` ${r}`)))?.[1];
  return precis ?? TENUES_DES_VIES[vieDuMetier(metier) ?? ""] ?? TENUE_ORDINAIRE;
}

/** Toutes les tenues, pour les tests. */
export const TOUTES_LES_TENUES: readonly TenueDImage[] = [...Object.values(TENUES_DES_CLASSES), ...TENUES_DES_METIERS.map(([, x]) => x), ...Object.values(TENUES_DES_VIES), TENUE_ORDINAIRE];
/** Un métier par tenue précise, pour les tests. */
export const METIERS_PRECIS: readonly string[] = TENUES_DES_METIERS.map(([racines]) => racines[0]!);
