/**
 * V5-56 — Ce que pèse une consigne. Le modèle lit 77 jetons, dont un de début et
 * un de fin : ce qui dépasse est coupé sans un mot, et c'est le style qui
 * partirait. Un mot courant vaut un jeton, une virgule ou un trait d'union
 * aussi ; les mots de nos tables qui en valent plus sont relevés ici avec le
 * vrai découpage (celui de CLIP, mesuré le 2 janvier 2027). La marge couvre un
 * mot ajouté plus tard sans être mesuré. Module PUR.
 */
const LIMITE = 77 - 2;
const MARGE = 2;
export const BUDGET = LIMITE - MARGE;

const EN_DEUX = "magnifying tankards antler arched awnings bathhouse bedrolls beggar belongings blacksmith blighted breastplate brocade brushwork bumpy buttoned cavern censer chainmail chisel cleaver cleft cobbled coily combed couches daggers dimple dimples domed doublet dragonborn drow ermine flashy floury gambler gaudy giantess grassland gravedigger greataxe greatsword halfling headdress headscarf hearth hornless humanoid innkeeper jeweler juggler juggling ladle loaves longbow longsword lute mallet marbled mercenary minstrel monastic mossy neatly obsidian paladin patched pitchfork plumed plump pouches ragged receding reeds ruffled savanna scaly secluded sepia sheepskin shoemaker signet slashed smuggler snout sofas spectacles stately stocky stonemason stooped tabard tankard tanned thatched tiefling tiled tombstones tongs tusks unibrow unmarked upturned vaulted vestments vials waxed wingless wiry workbench";
const EN_TROIS = "aasimar androgynous apothecary eyelids gambeson gnarled halberd jeweled painterly peddler pickaxe protruding rumpled sorcerer";
const MOTS_LONGS = new Map<string, number>([...EN_DEUX.split(" ").map((m) => [m, 2] as const), ...EN_TROIS.split(" ").map((m) => [m, 3] as const), ["sarcophagus", 4]]);

export const jetonsDe = (texte: string): number => (texte.toLowerCase().match(/[a-z]+|\d|[^\sa-z\d]/g) ?? []).reduce((s, m) => s + (MOTS_LONGS.get(m) ?? 1), 0);
