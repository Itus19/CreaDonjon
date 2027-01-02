import { normalizeForMatching } from "../../linker/normalize";
import { archetypeDuMetier } from "../../worldgen/lifeArchetype";

/**
 * V5-56 — La tenue de chaque classe et de chaque métier (étude §11) : le mot du
 * métier seul donne toujours la même tunique de paysan, la tenue en toutes
 * lettres vient à chaque essai. Deux ou trois vêtements, du plus reconnaissable
 * au moins, **avec leur couleur** (sans elle, l'étoffe prend celle de la peau),
 * fermés au col (une « shirt » seule se peint ouverte), et le geste de la main.
 * `nom` : le métier en anglais, qui suit le genre (« woman baker »).
 *
 * Réglé sur deux essais en images, celui de l'étude et celui du 2 janvier 2027
 * (`v5-56-metiers.jpg`, 31 métiers). Module PUR.
 */
export interface TenueDImage {
  nom: string | null;
  vetements: string;
  objet: string | null;
  /** Le corps disparaît dessous : la couleur repère partirait dans l'étoffe (étude §11), on ne reteinte pas. */
  couvre?: true;
}
const t = (nom: string | null, vetements: string, objet: string | null, couvre?: "couvre"): TenueDImage => ({ nom, vetements, objet, ...(couvre ? { couvre: true } : {}) });

/** Par clé de classe du SRD. */
export const TENUES_DES_CLASSES: Readonly<Record<string, TenueDImage>> = {
  barbarian: t("barbarian", "brown fur mantle, leather straps, dark leather trousers", "carrying a greataxe on the shoulder"),
  bard: t("minstrel", "red and yellow slashed doublet, plumed cap, dark trousers", "playing a wooden lute"),
  cleric: t("cleric", "chainmail under a white tabard with a sun emblem", "holding a steel mace"),
  druid: t("druid", "robe of green wool and leaves, antler headdress", "holding a gnarled wooden staff", "couvre"),
  fighter: t("knight", "full steel plate armor", "holding a longsword and a shield", "couvre"),
  monk: t("monk", "simple saffron robe, white cloth wraps on the hands", null),
  paladin: t("paladin", "polished plate armor, white cloak, holy emblem", "holding a greatsword", "couvre"),
  ranger: t("ranger", "green hooded cloak, brown leather armor, dark trousers", "holding a longbow"),
  rogue: t("rogue", "black hooded leather jacket, belts with pouches, dark trousers", "holding two daggers"),
  sorcerer: t("sorcerer", "elegant red robe", "small flames dancing in one hand", "couvre"),
  warlock: t("warlock", "black coat with occult embroidery, dark trousers", "holding an old tome on a chain", "couvre"),
  wizard: t("wizard", "long blue robe with stars, pointed hat", "holding a wooden staff", "couvre"),
};

/** Les métiers qui se reconnaissent à leur tenue, du plus précis au plus vague ; le premier qui commence un mot l'emporte. */
const TENUES_DES_METIERS: readonly (readonly [readonly string[], TenueDImage])[] = [
  [["forgeron", "ferronn", "armurie", "blacksmith"], t("blacksmith", "black leather apron, closed cream shirt, dark trousers", "holding a hammer and tongs")],
  [["aubergiste", "tavernie", "barman", "hotelie", "innkeeper", "tavern keeper"], t("innkeeper", "white linen apron, closed brown tunic", "holding a beer tankard")],
  [["paysan", "fermie", "laboureu"], t("farmer", "patched brown tunic, wide straw hat, dark trousers", "holding a pitchfork")],
  [["marin", "matelot", "navigat"], t("sailor", "striped shirt, red headscarf, dark trousers", "holding a coil of rope")],
  [["erudit", "scribe", "clerc", "copiste", "bibliothec", "notaire", "savant", "mage"], t("scholar", "long black gown, spectacles", "holding paper scrolls", "couvre")],
  [["mendiant"], t("beggar", "torn brown cloak, patched tunic, dark trousers", "holding out a wooden bowl")],
  [["chasseu", "trappeu"], t("hunter", "fur hat, closed brown hide jacket, dark trousers", "holding a hunting bow")],
  [["mineu", "carrie"], t("miner", "leather helmet, dusty closed grey tunic, dark trousers", "holding a pickaxe")],
  [["boulange", "meunie"], t("baker", "white floury apron, white linen cap, cream shirt", "holding loaves of bread")],
  [["cuisinie"], t("cook", "stained white apron, white linen cap, grey shirt", "holding a ladle")],
  [["boucher"], t("butcher", "blood-stained white apron, closed grey shirt", "holding a meat cleaver")],
  [["charpentie", "menuisie", "bucheron"], t("carpenter", "closed tan work tunic, tool belt, dark trousers", "carrying a wooden plank and a saw")],
  [["macon", "tailleur de pierre", "sculpteu"], t("stonemason", "grey dusty apron, closed tan tunic", "holding a mallet and chisel, carved stone block")],
  [["tisserand", "tailleu", "couturie", "drapie"], t("tailor", "white shirt buttoned to the neck, brown vest, measuring tape around the neck", "holding scissors and a folded cloth")],
  [["tanneu", "cordonnie"], t("shoemaker", "brown leather apron, closed cream shirt", "holding a leather boot")],
  [["potie", "verrie"], t("potter", "grey clay-stained apron, closed cream shirt", "holding a large clay pot")],
  [["orfevre", "joaillie", "changeu", "banquie", "preteu"], t("jeweler", "brown leather apron, closed white shirt, magnifying lens on a headband", "holding a gold ring, workbench with small tools")],
  [["brasseu"], t("brewer", "brown leather apron, closed cream shirt", "carrying a small wooden barrel")],
  [["apothicaire", "alchimiste", "herboriste", "guerisseu", "medecin"], t("apothecary", "long closed dark coat, leather gloves, belt full of glass vials", "holding a glowing potion bottle")],
  [["barde", "menestrel", "musicien"], t("minstrel", "red and yellow doublet, plumed cap, dark trousers", "playing a wooden lute")],
  [["pecheu"], t("fisher", "grey wool sweater, cap, dark trousers", "holding a fishing net full of fish")],
  [["berge"], t("shepherd", "white sheepskin vest, brown tunic, straw hat", "holding a long hooked staff, sheep behind")],
  [["moine", "moniale", "nonne", "ermite"], t(null, "closed brown monastic habit with a hood, white rope belt", "holding prayer beads", "couvre")],
  [["druide"], t("druid", "robe of brown wool and leaves", "holding a wooden staff", "couvre")],
  [["ambassade", "emissaire"], t("diplomat", "long dark red velvet coat with gold buttons, white lace collar, silk sash", "holding a sealed letter")],
  [["fossoyeu"], t("gravedigger", "closed black coat, black hat", "leaning on a shovel, tombstones behind")],
  [["gladiat", "lutteu"], t("gladiator", "brown leather breastplate, steel shoulder guard, dark trousers", "holding a short sword")],
];

/** À défaut d'un métier précis, la tenue de sa vie (`archetypes.ts`) : un test vérifie que chacune a la sienne. */
export const TENUES_DES_VIES: Readonly<Record<string, TenueDImage>> = {
  personnel_de_lieu: t("servant", "white linen apron, closed brown tunic", "carrying a tray of wooden tankards"),
  artisan: t("craft worker", "brown leather apron, closed cream shirt", "holding hand tools"),
  journalier: t("porter", "patched closed grey tunic, rope belt, dark trousers", "carrying a heavy sack on the shoulder"),
  marchand_etabli: t("merchant", "rich dark red coat with fur trim, gold rings", "holding a ledger book"),
  garde: t("guard", "steel kettle helmet, padded red gambeson, dark trousers", "holding a halberd"),
  pretre: t("priest", "long grey vestments, white stole", "holding a smoking censer", "couvre"),
  pilier_de_bar: t(null, "rumpled stained grey tunic, red nose", "holding a clay mug, tavern table"),
  joueur: t("gambler", "flashy yellow vest, white shirt buttoned to the neck, plumed cap", "throwing dice from a leather cup"),
  enfant: t(null, "long linen tunic, wool trousers, shoes", null),
  vieillard: t(null, "thick grey wool shawl, long brown tunic", "leaning on a walking stick"),
  voyageur: t("traveler", "closed brown travel cloak, large backpack, leather boots", "holding a walking staff"),
  marchand_ambulant: t("peddler", "dusty tan coat, hood", "carrying a huge pack with hanging pots and pans"),
  messager: t("courier", "short red riding cloak, leather satchel, tall boots, dark trousers", "sealed letter in hand"),
  pelerin: t("pilgrim", "plain hooded brown cloak, grey tunic, sandals", "holding a pilgrim staff"),
  saltimbanque: t("juggler", "patchwork costume, striped trousers", "juggling balls"),
  mercenaire: t("mercenary", "worn chainmail, black leather coat, dark trousers", "holding a sword"),
  refugie: t("refugee", "old grey blanket over the head and shoulders, worn brown tunic", "carrying a large cloth bundle on the back"),
  malfrat: t("thief", "black hooded jacket, dark red scarf, dark trousers", "holding a knife"),
  revendeur: t("smuggler", "long closed black coat, gloves, black hood", "opening a small chest of stolen jewels"),
  noble: t("noble", "gold brocade clothes, jeweled necklace, white ermine collar", "showing a signet ring"),
};
/** Qui n'a ni classe ni métier. */
export const TENUE_ORDINAIRE = t(null, "closed brown wool tunic, belt, dark trousers", null);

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
