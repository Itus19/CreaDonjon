import type { InventoryBlockData, InventoryItem } from "../schemas/blocks/inventory";

/**
 * V4-116 (brique G1, « contenir ») — ranger un objet du sac dans un contenant
 * qui contient sans que son contenu pèse (Sac sans fond), ou l'en sortir, par
 * la phrase du tour : « je range la corde dans le sac sans fond », « je sors
 * la corde du sac ».
 *
 * Le contenant a l'identifiant de l'objet qui le porte (`containers[].id` =
 * `items[].id`, comme `poidsPorteAvecContenants`). Règles du SRD 5.2.1 (Sac
 * sans fond) suivies ici :
 * - au-delà de sa contenance (500 lb), le sac est détruit et son contenu
 *   dispersé dans le plan Astral : le sac et tout ce qu'il contenait quittent
 *   l'inventaire ;
 * - un sac sans fond rangé dans un autre espace extradimensionnel : les deux
 *   sont détruits sur-le-champ (un portail vers le plan Astral s'ouvre).
 * Le volume (64 pieds cubes) n'est pas compté : les objets n'ont pas de volume.
 */

export interface RangementLu {
  sens: "ranger" | "sortir";
  /** Les mots qui nomment l'objet (« la corde de chanvre »). */
  objet: string;
  /** Les mots qui nomment le contenant (« sac sans fond »). */
  contenant: string;
}

const sansAccents = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[’']/g, "' ");
const ARTICLES = /^(?:(?:le|la|les|l'|un|une|des|du|de|d'|mon|ma|mes|son|sa|ses|ton|ta|tes|notre|nos|votre|vos)\s+)+/;
const sansArticle = (s: string) => s.trim().replace(ARTICLES, "").replace(/[.!?,;]+$/, "").trim();

const RANGER = /\b(?:je\s+)?(?:range|ranges|ranger|mets|met|mettre|glisse|glisser|fourre|fourrer|place|placer|enfourne|depose|deposer)\s+(.+?)\s+dans\s+(.+)$/;
const SORTIR = /\b(?:je\s+)?(?:sors|sortir|retire|retirer|tire|tirer|reprends|reprendre|recupere|recuperer)\s+(.+?)\s+(?:hors\s+(?:du|de\s+la|de\s+l'|de)|du|de\s+la|de\s+l'|de)\s+(.+)$/;

/** La phrase qui range ou sort un objet d'un contenant ; `null` : la phrase ne le fait pas. */
export function rangementDemande(texte: string): RangementLu | null {
  const t = sansAccents(texte).replace(/\s+/g, " ").trim();
  const r = RANGER.exec(t);
  if (r) return lu("ranger", r[1]!, r[2]!);
  const s = SORTIR.exec(t);
  if (s) return lu("sortir", s[1]!, s[2]!);
  return null;
}

function lu(sens: RangementLu["sens"], objet: string, contenant: string): RangementLu | null {
  const o = sansArticle(objet);
  const c = sansArticle(contenant);
  return o && c ? { sens, objet: o, contenant: c } : null;
}

const MOTS_VIDES = new Set(["de", "du", "des", "la", "le", "les", "en", "et", "a", "au", "aux", "sans"]);
const mots = (s: string) => sansAccents(s).split(/[^a-z0-9]+/).filter((m) => m.length >= 2 && !MOTS_VIDES.has(m));

/**
 * L'objet que les mots nomment parmi `candidats` : celui dont le nom contient
 * le plus de mots de la phrase (au moins un) ; à égalité, le premier. Une
 * terminaison au pluriel (« flèches ») compte pour son singulier.
 */
export function objetNommeDansLeSac<T>(candidats: readonly T[], nomDe: (c: T) => string, motsDeLaPhrase: string): T | null {
  const voulus = mots(motsDeLaPhrase).map((m) => m.replace(/s$/, ""));
  if (voulus.length === 0) return null;
  let meilleur: T | null = null;
  let score = 0;
  for (const c of candidats) {
    const siens = new Set(mots(nomDe(c)).map((m) => m.replace(/s$/, "")));
    const n = voulus.filter((m) => siens.has(m)).length;
    if (n > score) {
      meilleur = c;
      score = n;
    }
  }
  return meilleur;
}

export type IssueDuRangement =
  | { issue: "range"; inventaire: InventoryBlockData; poidsDedans: number }
  | { issue: "sorti"; inventaire: InventoryBlockData }
  | { issue: "deja_dedans" | "pas_dedans" | "lui_meme" }
  /** Au-delà de la contenance : le sac et son contenu sont perdus (`perdus`, identifiants d'objets). */
  | { issue: "surcharge"; inventaire: InventoryBlockData; perdus: string[] }
  /** Un sac sans fond dans un autre : les deux, et leur contenu, sont perdus. */
  | { issue: "portail"; inventaire: InventoryBlockData; perdus: string[] };

export interface ParamsDuRangement {
  inventaire: InventoryBlockData;
  objetId: string;
  contenantId: string;
  /** Le nom du contenant, pour la ligne `containers` qu'on crée. */
  nomDuContenant: string;
  poidsDe: (item: InventoryItem) => number;
  /** Les contenances (lb) par objet (`contenanceDesModificateurs`). */
  contenances: Readonly<Record<string, number>>;
}

/** Ranger l'objet dans le contenant (il quitte tout autre contenant). */
export function rangerDansLeContenant(p: ParamsDuRangement): IssueDuRangement {
  const { inventaire, objetId, contenantId } = p;
  if (objetId === contenantId) return { issue: "lui_meme" };
  const ligne = inventaire.containers.find((c) => c.id === contenantId);
  if (ligne?.contains.includes(objetId)) return { issue: "deja_dedans" };
  const dedans = (ligne?.contains ?? []).filter((id) => id !== objetId);
  if (p.contenances[objetId] !== undefined) {
    const perdus = [contenantId, ...dedans, objetId, ...(inventaire.containers.find((c) => c.id === objetId)?.contains ?? [])];
    return { issue: "portail", inventaire: retirer(inventaire, perdus), perdus: [...new Set(perdus)] };
  }
  const parId = new Map(inventaire.items.map((i) => [i.id, i]));
  const poidsDedans = [...dedans, objetId].reduce((s, id) => s + (parId.has(id) ? p.poidsDe(parId.get(id)!) : 0), 0);
  const contenance = p.contenances[contenantId] ?? Infinity;
  if (poidsDedans > contenance) {
    const perdus = [contenantId, ...dedans, objetId];
    return { issue: "surcharge", inventaire: retirer(inventaire, perdus), perdus: [...new Set(perdus)] };
  }
  const autres = inventaire.containers.map((c) => (c.id === contenantId ? c : { ...c, contains: c.contains.filter((id) => id !== objetId) }));
  const containers = ligne
    ? autres.map((c) => (c.id === contenantId ? { ...c, contains: [...dedans, objetId] } : c))
    : [...autres, { id: contenantId, label: p.nomDuContenant, contains: [objetId] }];
  return { issue: "range", inventaire: { ...inventaire, containers }, poidsDedans };
}

/** Sortir l'objet de tout contenant où il est rangé. */
export function sortirDuContenant(inventaire: InventoryBlockData, objetId: string): IssueDuRangement {
  if (!inventaire.containers.some((c) => c.contains.includes(objetId))) return { issue: "pas_dedans" };
  return { issue: "sorti", inventaire: { ...inventaire, containers: inventaire.containers.map((c) => ({ ...c, contains: c.contains.filter((id) => id !== objetId) })) } };
}

function retirer(inventaire: InventoryBlockData, ids: readonly string[]): InventoryBlockData {
  const partis = new Set(ids);
  return {
    ...inventaire,
    items: inventaire.items.filter((i) => !partis.has(i.id)),
    containers: inventaire.containers.filter((c) => !partis.has(c.id)).map((c) => ({ ...c, contains: c.contains.filter((id) => !partis.has(id)) })),
  };
}

/** Le fait du tour, pour le récit. */
export function phraseDuRangement(issue: IssueDuRangement["issue"], p: { qui: string; objet: string; contenant: string; contenance?: number }): string {
  switch (issue) {
    case "range":
      return `${p.qui} range ${p.objet} dans ${p.contenant} ; ce qu'il contient ne pèse plus.`;
    case "sorti":
      return `${p.qui} sort ${p.objet} de ${p.contenant}.`;
    case "deja_dedans":
      return `${p.objet} est déjà dans ${p.contenant}.`;
    case "pas_dedans":
      return `${p.objet} n'est rangé dans aucun contenant.`;
    case "lui_meme":
      return `${p.contenant} ne peut pas se contenir lui-même.`;
    case "surcharge":
      return `${p.contenant} déborde de sa contenance${p.contenance ? ` (${p.contenance} lb)` : ""} : il se déchire et tout ce qu'il contenait, ${p.objet} compris, se disperse dans le plan Astral.`;
    case "portail":
      return `${p.objet} glissé dans ${p.contenant} : les deux espaces extradimensionnels se détruisent sur-le-champ, un portail vers le plan Astral s'ouvre puis se referme ; les deux sacs et leur contenu sont perdus.`;
  }
}
