import type { InventoryBlockData, InventoryItem } from "../schemas/blocks/inventory";
import { SeededRng } from "../dice/rng";
import { deriveSeed } from "../worldgen/seed";
import { poidsDe } from "./proprietes";
import { liensDe } from "./rarete";
import type { ObjetFait } from "./recette";
import { TABLES_DU_BUTIN, type TablesDuButin } from "./tables";

/**
 * V4-407 (specs/butin-procedural.md §9, ADR 0218) — ce qu'on sait d'un objet assemblé, et comment on l'apprend : une
 * propriété à la fois (Arcanes), ou parce qu'elle s'est assez montrée ; son nom et sa provenance quand on lit son
 * inscription. Une propriété reconnue une fois l'est sur tout objet : le savoir vit avec le sac du personnage. Fonctions
 * PURES.
 */

type Propriete = NonNullable<ObjetFait["props"]>[number];
type Defaut = NonNullable<ObjetFait["flaws"]>[number];

/** Combien de fois une propriété se montre avant qu'on la reconnaisse sans jet. */
export const MANIFESTATIONS = 3;
const DD_DE_BASE = 10;

/** Change chaque propriété et chaque défaut ; rend la même recette quand rien n'a bougé. */
function chacune(made: ObjetFait, f: <P extends Propriete | Defaut>(p: P) => P): ObjetFait {
  const props = made.props?.map(f);
  const flaws = made.flaws?.map(f);
  const bouge = props?.some((p, i) => p !== made.props![i]) || flaws?.some((p, i) => p !== made.flaws![i]);
  return bouge ? { ...made, ...(props ? { props } : {}), ...(flaws ? { flaws } : {}) } : made;
}

const toutes = (made: ObjetFait | undefined): (Propriete | Defaut)[] => [...(made?.props ?? []), ...(made?.flaws ?? [])];

/** Une propriété reconnue ; le compte de ses manifestations n'a plus lieu d'être. */
const connue = <P extends Propriete | Defaut>(p: P): P => {
  if (p.known) return p;
  const { seen, ...reste } = p;
  void seen;
  return { ...reste, known: true } as P;
};

/** Les clés qu'il reste à reconnaître sur cet objet, dans l'ordre de sa recette. */
export const inconnuesDe = (made: ObjetFait | undefined): string[] => toutes(made).filter((p) => !p.known).map((p) => p.key);

export const reconnaitre = (made: ObjetFait, cles: ReadonlySet<string>): ObjetFait => chacune(made, (p) => (cles.has(p.key) ? connue(p) : p));

/** Tout ce que le personnage sait : ce que son sac a retenu, et ce qui est déjà reconnu sur ce qu'il porte. */
export function savoirDuSac(data: InventoryBlockData): Set<string> {
  return new Set([...(data.lore ?? []), ...data.items.flatMap((i) => toutes(i.made).filter((p) => p.known).map((p) => p.key))]);
}

/** La ligne, une fois ce savoir appliqué : quand plus rien n'y est inconnu, elle n'est plus « non identifiée ». */
function ligneSue(item: InventoryItem, savoir: ReadonlySet<string>): InventoryItem {
  if (!item.made) return item;
  const made = reconnaitre(item.made, savoir);
  if (made === item.made) return item;
  if (item.identified !== false || inconnuesDe(made).length > 0) return { ...item, made };
  const { identified, ...ligne } = item;
  void identified;
  return { ...ligne, made } as InventoryItem;
}

/**
 * À chaque écriture du sac : ce qu'on a reconnu sur un objet se voit aussitôt sur tous les autres, et le reste même quand
 * l'objet s'en va. Un sac sans objet assemblé revient tel quel.
 */
export function appliquerLeSavoir(data: InventoryBlockData): InventoryBlockData {
  const savoir = savoirDuSac(data);
  if (savoir.size === 0) return data;
  const items = data.items.map((i) => ligneSue(i, savoir));
  if (savoir.size === (data.lore?.length ?? 0) && items.every((i, n) => i === data.items[n])) return data;
  return { ...data, items, lore: [...savoir].sort() };
}

/** Le degré de difficulté (Arcanes) pour reconnaître cette propriété, ou ce défaut : 10, plus son poids. */
export function ddPourReconnaitre(made: ObjetFait, cle: string, tables: TablesDuButin = TABLES_DU_BUTIN): number {
  const p = made.props?.find((x) => x.key === cle);
  const fiche = p ? tables.proprietes.get(cle) : undefined;
  return DD_DE_BASE + (fiche ? poidsDe(fiche, p!.set) : (tables.defauts.get(cle)?.gives ?? 0));
}

/** Le dé du jour pour cette propriété de cet objet : recommencer le même jour ne change rien. */
export const deDuJour = (item: Pick<InventoryItem, "id"> & { made: ObjetFait }, cle: string, jour: number): number =>
  new SeededRng(deriveSeed(item.made.seed >>> 0, "reconnaitre", item.id, cle, jour)).nextInt(20) + 1;

/**
 * Étudier un objet (Arcanes, DD 10 + le poids). En passant : une propriété, celle du jour. Une heure dessus : chacune
 * tente sa chance. `jet` : un test d'Arcanes que le tour a déjà lancé ; il sert à la propriété du jour.
 */
export function etudier(
  item: Pick<InventoryItem, "id"> & { made: ObjetFait },
  p: { arcanes: number; jour: number; posement: boolean; jet?: number | null },
  tables: TablesDuButin = TABLES_DU_BUTIN,
): { trouvees: string[]; total: number } {
  const restent = inconnuesDe(item.made);
  const premiere = restent.length === 0 ? 0 : p.jour % restent.length;
  const essais = p.posement ? restent : restent.slice(premiere, premiere + 1);
  const jets = essais.map((cle) => ({ cle, total: (cle === restent[premiere] ? p.jet : null) ?? deDuJour(item, cle, p.jour) + p.arcanes }));
  return { trouvees: jets.filter((j) => j.total >= ddPourReconnaitre(item.made, j.cle, tables)).map((j) => j.cle), total: Math.max(0, ...jets.map((j) => j.total)) };
}

/** Quand un effet se montre : l'arme a touché, ou on a gardé l'objet sur soi jusqu'au repos. */
export type Occasion = "touche" | "repos";

/**
 * L'objet a servi : ce qui a joué se montre une fois de plus ; à la troisième, on le reconnaît. Une propriété sous
 * condition (« contre les dragons ») attend qu'on l'étudie : rien ne dit qu'elle a joué. Un objet qui demande un lien
 * et ne l'a pas reste muet.
 */
export function manifester(item: InventoryItem, occasion: Occasion, tables: TablesDuButin = TABLES_DU_BUTIN): { item: InventoryItem; reconnues: string[] } {
  const { made } = item;
  if (!made || !item.equipped || (liensDe(made, tables) > 0 && !item.attuned)) return { item, reconnues: [] };
  const joue = (cle: string): boolean => {
    const fiche = tables.proprietes.get(cle);
    if (!fiche) return occasion === "repos" && tables.defauts.has(cle);
    return !fiche.when && fiche.bind === (occasion === "touche" ? "on_hit" : "constant");
  };
  const reconnues: string[] = [];
  const vue = chacune(made, (p) => {
    if (p.known || !joue(p.key)) return p;
    const fois = (p.seen ?? 0) + 1;
    if (fois < MANIFESTATIONS) return { ...p, seen: fois };
    reconnues.push(p.key);
    return connue(p);
  });
  return { item: vue === made ? item : ({ ...item, made: vue } as InventoryItem), reconnues };
}

/** Porte-t-il une inscription (son nom, d'où il vient, qui l'a fait, ses faits d'avant) qu'on n'a pas lue ? */
export const inscriptionNonLue = (made: ObjetFait | undefined): boolean =>
  made !== undefined && made.read !== true && ((made.name !== undefined && !made.named) || made.origin !== undefined || made.maker !== undefined || made.set !== undefined || (made.deeds?.some((d) => !d.lived) ?? false));

export const lireSonInscription = (made: ObjetFait): ObjetFait => ({ ...made, read: true });

export type GesteDeSavoir = "jauger" | "reconnaitre" | "lire";
const GESTES: readonly (readonly [GesteDeSavoir, RegExp])[] = [
  ["lire", /\b(?:lis|lire|relis|dechiffr\w*|tradui\w*)\b.{0,40}\b(?:inscriptions?|gravures?|runes?|nom|lettres)\b/],
  ["jauger", /\b(?:jaug\w*|soupes\w*|expertis\w*|(?:estim|evalu)\w* (?:la facture|la valeur|le prix|l'ouvrage))\b/],
  ["reconnaitre", /\b(?:etudi\w*|examin\w*|identifi\w*|inspect\w*|scrut\w*|reconnai\w*)\b/],
];
const simple = (t: string): string => t.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().replace(/[’`]/g, "'");

/** Ce que la phrase fait d'un objet du sac ; `null` : rien. C'est à l'appelant de voir si elle en nomme un. */
export function gesteDeSavoir(texte: string): GesteDeSavoir | null {
  const t = simple(texte);
  return GESTES.find(([, r]) => r.test(t))?.[0] ?? null;
}
