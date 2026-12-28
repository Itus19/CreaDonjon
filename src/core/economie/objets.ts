import type { FamilleDeDenree } from "./familles";

/**
 * V4-85 (docs/economie/denrees.md §3) — la famille de denrées de chaque objet
 * d'équipement du SRD 2024, par clé de fiche. Un objet composite prend sa
 * matière principale : une épée suit le fer, un arc le bois.
 */
const OBJETS: Partial<Record<FamilleDeDenree, readonly string[]>> = {
  iron: [
    "battleaxe", "flail", "glaive", "greataxe", "greatsword", "halberd", "handaxe", "lance", "light-hammer", "longsword", "mace",
    "maul", "morningstar", "pike", "rapier", "scimitar", "shortsword", "sickle", "spear", "trident", "warhammer", "war-pick",
    "dagger", "dart", "javelin", "breastplate", "chain-mail", "chain-shirt", "half-plate-armor", "plate-armor", "ring-mail", "scale-mail", "splint-armor", "shield", "ball-bearings", "caltrops", "chain", "crowbar", "grappling-hook", "hunting-trap", "manacles",
    "pot-iron", "spikes-iron", "shovel", "bell", "rod", "tinderbox", "climbers-kit", "needles", "bolts", "bullets-firearm", "bullets-sling", "smiths-tools", "masons-tools", "carpenters-tools", "tinkers-tools", "cobblers-tools", "leatherworkers-tools", "cooks-utensils", "glassblowers-tools", "woodcarvers-tools",
  ],
  timber: [
    "club", "greatclub", "quarterstaff", "longbow", "shortbow", "blowgun", "arrows", "light-crossbow", "heavy-crossbow", "barrel",
    "bucket", "chest", "ladder", "pole", "torch", "staff", "wand", "yew-wand", "potters-tools", "weavers-tools", "cart", "wagon",
    "sled", "chariot", "carriage", "rowboat", "keelboat", "longship", "galley", "sailing-ship", "warship", "ram-portable", "block-and-tackle",
  ],
  cloth: [
    "padded-armor", "leather-armor", "studded-leather-armor", "hide-armor", "backpack", "bedroll", "blanket", "clothes-travelers",
    "robe", "costume", "net", "pouch", "sack", "rope", "string", "tent", "waterskin", "quiver", "whip", "sling", "saddle-military",
    "saddle-riding", "saddle-exotic", "case-crossbow-bolt", "case-map-or-scroll", "basket", "component-pouch", "parchment",
  ],
  craft: [
    "bottle-glass", "flask", "vial", "jug", "lamp", "lantern-bullseye", "lantern-hooded", "lock", "magnifying-glass", "mirror",
    "spyglass", "book", "spellbook", "paper", "ink", "ink-pen", "map", "signal-whistle", "bagpipes", "drum", "dulcimer", "flute",
    "horn", "lute", "lyre", "pan-flute", "shawm", "viol", "dice", "dragonchess", "playing-cards", "three-dragon-ante", "disguise-kit",
    "forgery-kit", "navigators-tools", "thieves-tools", "musket", "pistol", "hand-crossbow", "alchemists-supplies", "brewers-supplies", "calligraphers-supplies", "cartographer-tools", "jewelers-tools", "painters-supplies",
  ],
  precious: [
    "amulet", "emblem", "reliquary", "crystal", "orb",
  ],
  luxury: [
    "clothes-fine", "perfume",
  ],
  remedies: [
    "antitoxin", "healers-kit", "herbalism-kit", "potion-of-healing", "poison-basic", "poisoners-kit", "acid", "alchemists-fire",
    "holy-water",
  ],
  spices: [
    "sprig-of-mistletoe",
  ],
  grain: [
    "rations", "animal-feed-1-day",
  ],
  meat: [
    "candle",
  ],
  produce: [
    "oil",
  ],
  livestock: [
    "camel", "mastiff", "pony", "mule", "elephant", "warhorse", "horse-riding", "horse-draft",
  ],
};

/** Les objets sans famille : les lots (la somme de leurs objets), les services et la magie (hors marché, §6). Leur prix ne bouge pas. */
export const OBJETS_SANS_FAMILLE: ReadonlySet<string> = new Set([
  "burglars-pack", "diplomat-pack", "dungeoneer-pack", "entertainers-pack", "explorers-pack", "priests-pack", "scholars-pack",
  "stabling-1-day", "spell-scroll-cantrip", "spell-scroll-level-1",
]);

const FAMILLE_PAR_OBJET: ReadonlyMap<string, FamilleDeDenree> = new Map(
  (Object.entries(OBJETS) as [FamilleDeDenree, readonly string[]][]).flatMap(([famille, cles]) => cles.map((cle) => [cle, famille] as const)),
);

/** La famille d'un objet de règle ; `null` pour un lot, un service, un objet magique ou une clé que la table ne connaît pas. */
export function familleDeLObjet(cle: string): FamilleDeDenree | null {
  return FAMILLE_PAR_OBJET.get(cle) ?? null;
}

/** V4-88 — les objets de règle de ces familles, dans l'ordre de la table. */
export function objetsDesFamilles(familles: Iterable<FamilleDeDenree>): string[] {
  return [...familles].flatMap((f) => [...(OBJETS[f] ?? [])]);
}
