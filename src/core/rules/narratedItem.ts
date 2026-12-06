import type { InventoryBlockData, InventoryItem } from "../schemas/blocks/inventory";

/**
 * V3.2-54 (retour de l'auteur, 27 novembre) — Un objet ordinaire que la
 * narration montre dans les mains d'un PNJ (« elle essuie une chope ») entre
 * dans son inventaire, visible, puisque le personnage vient de le voir.
 *
 * Second retour, même jour : la fiche et l'inventaire sont tirés UNE fois, à
 * la création de la page ; ensuite rien d'important ne s'invente. Le moteur
 * refuse donc une arme ou une armure absente de la fiche (la fiche
 * l'emporte, ADR 0104), et n'accepte jamais d'objet caché du récit : une
 * fouille ne doit trouver que ce que le tirage a mis.
 */

/** Noms français des armes et armures courantes (clés du SRD) : jamais ajoutées par le récit. */
const RULE_BY_NAME: Record<string, string> = {
  dague: "dagger",
  couteau: "dagger",
  "epee courte": "shortsword",
  "epee longue": "longsword",
  epee: "longsword",
  lance: "spear",
  gourdin: "club",
  baton: "quarterstaff",
  masse: "mace",
  faucille: "sickle",
  "marteau leger": "light-hammer",
  bouclier: "shield",
  "chemise de mailles": "chain-shirt",
  "cotte de mailles": "chain-shirt",
  "armure de cuir": "leather-armor",
  arbalete: "light-crossbow",
  "arbalete legere": "light-crossbow",
  arc: "shortbow",
  "arc court": "shortbow",
  "arc long": "longbow",
  hachette: "handaxe",
  "hache d'armes": "battleaxe",
  rapiere: "rapier",
  cimeterre: "scimitar",
};

// Un article suivi d'une espace (« la lanterne » ; pas le « la » de « lanterne »), ou l'élision.
const ARTICLES = /^(?:(?:une?|la|le|les|des|du|de la|sa|son|ses)\s+|l['’]\s*)/u;

function normalize(name: string): string {
  return name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[’]/g, "'")
    .replace(/\s+/g, " ")
    .trim()
    .replace(ARTICLES, "")
    .trim();
}

/** V3.2-128 — Une arme ou une armure courante, nommée en français : jamais ajoutée par le récit, ni à un PNJ ni dans une pièce. */
export function estUneArmeOuArmure(name: string): boolean {
  return RULE_BY_NAME[normalize(name)] !== undefined;
}

export function itemFromNarration(narrated: { name: string }, inventory: InventoryBlockData): InventoryItem | null {
  const label = narrated.name.trim().replace(/\s+/g, " ");
  if (label === "" || label.length > 80) return null;
  const key = normalize(label);
  // Une arme ou une armure : seule la fiche tirée à la création en donne.
  if (RULE_BY_NAME[key]) return null;

  const already = inventory.items.some((item) => !("ref" in item) && normalize(item.label) === key);
  if (already) return null;

  const used = new Set(inventory.items.map((i) => i.id));
  let n = 0;
  while (used.has(`recit-${n}`)) n++;
  const display = label.replace(ARTICLES, "");
  return { id: `recit-${n}`, qty: 1, equipped: true, label: display.charAt(0).toUpperCase() + display.slice(1) };
}

export type ObjetVu =
  | { verdict: "revele"; itemId: string }
  | { verdict: "nouveau"; item: InventoryItem }
  | { verdict: "refuse"; raison: "cache" | "absent_de_la_fiche" | "invalide" };

/**
 * V3.2-64 — L'objet que le récit montre chez un PNJ, confronté à sa fiche
 * AVANT tout ajout : un objet déjà là (même nommé autrement : « couteau »
 * pour une dague, le nom français d'une fiche de règle) est découvert ; un
 * objet caché ne se voit pas sans jet (refusé, sauf s'il est déjà découvert,
 * `connus`) ; une arme ou une armure absente est refusée ; un objet ordinaire
 * absent entre dans l'inventaire (`itemFromNarration`).
 *
 * `nomsParId` : le nom français des objets qui renvoient à une fiche de règle.
 */
export function jugerObjetVu(
  nom: string,
  inventaire: InventoryBlockData,
  nomsParId: Readonly<Record<string, string>>,
  connus: ReadonlySet<string> = new Set()
): ObjetVu {
  const cle = normalize(nom);
  if (cle === "") return { verdict: "refuse", raison: "invalide" };
  const regle = RULE_BY_NAME[cle];
  const trouve = inventaire.items.find((item) => {
    if ("ref" in item) {
      const nomFr = nomsParId[item.id];
      return (item.ref.kind === "rule" && regle === item.ref.key) || (nomFr !== undefined && normalize(nomFr) === cle);
    }
    return normalize(item.label) === cle;
  });
  if (trouve) {
    if (trouve.concealed === true && !connus.has(`item:${trouve.id}`)) return { verdict: "refuse", raison: "cache" };
    return { verdict: "revele", itemId: trouve.id };
  }
  if (regle) return { verdict: "refuse", raison: "absent_de_la_fiche" };
  const item = itemFromNarration({ name: nom }, inventaire);
  return item ? { verdict: "nouveau", item } : { verdict: "refuse", raison: "invalide" };
}
