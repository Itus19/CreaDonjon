import type { SpellMaterial } from "../schemas/rule-blocks/spellBlocks";
/**
 * V3.2-222 — les composantes des sorts (décision de l'auteur, 7 décembre) :
 * - **toujours** : une composante somatique (S) demande une main libre, une
 *   composante verbale (V) une bouche libre (ni bâillonné, ni sous Silence) ;
 * - **en option de partie** (`solo_costly_components`, coupée par défaut) :
 *   une composante matérielle qui a un prix, ou que le sort consume, doit être
 *   dans le sac du lanceur, et le sort la retire s'il la consume.
 * Pur.
 */

function sansAccents(texte: string): string {
  return texte.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/** Un objet tenu en main : une arme (à deux mains ou non), un bouclier, une focalisation, ou autre chose (une torche). */
export interface ObjetTenu {
  arme?: { deuxMains: boolean };
  bouclier?: boolean;
  /** Une focalisation (baguette, orbe, symbole sacré…) : la main qui la tient fait les gestes d'un sort à composante M (règle 2024). */
  focalisation?: boolean;
}

/**
 * Ce que le personnage tient en main : les armes portées (deux mains pour une
 * arme à deux mains), le bouclier, le reste (une torche). Pour un sort à
 * composante M, la main qui tient une focalisation reste libre pour les gestes.
 */
export function mainsOccupees(tenus: readonly ObjetTenu[], composanteM = false): number {
  return Math.min(
    2,
    tenus.reduce((n, t) => n + (t.focalisation && composanteM ? 0 : t.arme?.deuxMains ? 2 : 1), 0)
  );
}

/** Les focalisations du SRD (arcanique, sacrée, druidique), en anglais et en français. */
const FOCALISATION = /\b(focus|focalisation|crystal|cristal|orb|orbe|rod|sceptre|wand|baguette|holy symbol|symbole sacre|amulet|amulette|emblem|embleme|reliquary|reliquaire|mistletoe|gui)\b/;

/** Un objet du sac est-il une focalisation, d'après sa clé ou son nom ? */
export function estFocalisation(nom: string): boolean {
  return FOCALISATION.test(sansAccents(nom).replace(/-/g, " "));
}

/** Un emplacement de main (`main_hand`, `off_hand`, `two_hands`…), comme pour le butin (ADR 0123). */
export function tenuEnMain(objet: { equipped?: boolean; slot?: string }): boolean {
  return objet.equipped === true && objet.slot !== undefined && /hand/.test(objet.slot);
}

/**
 * V4-180 — ce que la créature tient en main (l'ordre « Lâche » d'Injonction) : une arme équipée (`armes`, les clés
 * d'armes de règle) ou un objet porté à la main. Le bouclier, sanglé au bras, et l'armure restent.
 */
export function objetsTenus<T extends { qty: number; equipped?: boolean; slot?: string; ref?: { kind: string; key?: string } }>(items: readonly T[], armes: ReadonlySet<string>): T[] {
  return items.filter((i) => i.qty > 0 && i.equipped === true && (tenuEnMain(i) || (i.ref?.kind === "rule" && i.ref.key !== undefined && armes.has(i.ref.key))));
}

/** Les états qui ferment la bouche : bâillonné, sous Silence (clés d'état ou d'effet, en français ou en anglais). */
const BOUCHE_FERMEE = /\b(gagged|silenced|silence|baillonne|baillonnee|muet|muette)\b/;

export type RefusComposante = "mains" | "bouche";

/**
 * Le sort peut-il partir, vu ses composantes V et S ? Le don Mage de guerre
 * (`war-caster`) permet les gestes avec armes ou bouclier en main.
 */
export function refusComposantes(p: { composantes: readonly string[]; mainsOccupees: number; etats: readonly string[]; mageDeGuerre: boolean }): RefusComposante | null {
  if (p.composantes.includes("V") && p.etats.some((e) => BOUCHE_FERMEE.test(sansAccents(e)))) return "bouche";
  if (p.composantes.includes("S") && p.mainsOccupees >= 2 && !p.mageDeGuerre) return "mains";
  return null;
}

/** Une composante matérielle coûteuse ou consumée, lue dans le texte du SRD (« a diamond worth 50+ GP », « which the spell consumes »). */
export interface ComposanteCouteuse {
  texte: string;
  coutPo: number | null;
  consumee: boolean;
  /** Les mots qui reconnaissent l'objet dans le sac, en anglais et en français. */
  mots: string[];
}

/** Quelques composantes coûteuses du SRD, et leurs noms français. Un mot inconnu se cherche tel quel. */
const MOTS_FR: Readonly<Record<string, readonly string[]>> = {
  diamond: ["diamant"],
  diamonds: ["diamant"],
  incense: ["encens"],
  pearl: ["perle"],
  ruby: ["rubis"],
  jade: ["jade"],
  silver: ["argent"],
  gold: ["or"],
  agate: ["agate"],
  opal: ["opale"],
  sapphire: ["saphir"],
  ink: ["encre"],
  gem: ["gemme", "pierre precieuse"],
  gemstone: ["gemme", "pierre precieuse"],
  herbs: ["herbes"],
  charcoal: ["charbon"],
  mirror: ["miroir"],
  holy: ["sacre", "sacree"],
  water: ["eau"],
};

/**
 * V4-55 : le prix et la consommation viennent de la fiche v2 (`material`
 * typé) ; seuls les mots qui reconnaissent l'objet dans le sac se lisent dans
 * son texte, jamais une règle.
 */
export function composanteCouteuse(material: SpellMaterial | undefined): ComposanteCouteuse | null {
  if (!material) return null;
  if (material.cost_gp === undefined && !material.consumed) return null;
  const t = sansAccents(material.text);
  const prix = /([\d][\d,. ]*)\+?\s*(gp|po)\b/.exec(t);
  const avant = (prix ? t.slice(0, prix.index) : t).replace(/\b(worth|valant|d.une valeur)\b.*$/, "");
  const mots = [...new Set(avant.match(/[a-z]{4,}/g)?.filter((m) => !["which", "with", "that", "least", "worth", "spell", "consumes", "powdered", "crushed"].includes(m)) ?? [])];
  return {
    texte: material.text,
    coutPo: material.cost_gp ?? null,
    consumee: material.consumed,
    mots: [...new Set(mots.flatMap((m) => [m, ...(MOTS_FR[m] ?? [])]))],
  };
}

/** L'objet du sac qui tient lieu de composante : un mot de la composante dans son nom, et assez de valeur quand on la connaît. */
export function trouverComposante(
  c: ComposanteCouteuse,
  objets: readonly { id: string; nom: string; qty: number; valeurPo: number | null }[]
): { id: string } | null {
  const trouve = objets.find(
    (o) =>
      o.qty > 0 &&
      c.mots.some((m) => new RegExp(`\\b${m}`).test(sansAccents(o.nom))) &&
      (c.coutPo === null || o.valeurPo === null || o.valeurPo >= c.coutPo)
  );
  return trouve ? { id: trouve.id } : null;
}

/**
 * V3.2-222 — tout le contrôle d'un sort en une fois, pour un lanceur dont on
 * connaît le sac (un PNJ) : gestes et paroles toujours ; la composante
 * coûteuse si la partie l'exige et si la fiche du lanceur ne l'en dispense
 * pas (« requires no Material components », les incantations du SRD 2024).
 * Rend l'objet à retirer quand le sort le consume.
 */
export function verifierComposantes(p: {
  composantes: readonly string[];
  material: SpellMaterial | undefined;
  etats: readonly string[];
  tenus: readonly ObjetTenu[];
  mageDeGuerre: boolean;
  /** Le réglage « Composantes coûteuses » de la partie. */
  couteuses: boolean;
  /** La fiche dispense de composantes matérielles. */
  sansMateriel: boolean;
  objets: readonly { id: string; nom: string; qty: number; valeurPo: number | null }[];
}): { ok: true; consume: string | null } | { ok: false; raison: RefusComposante | "composante" } {
  const refus = refusComposantes({ composantes: p.composantes, mainsOccupees: mainsOccupees(p.tenus, p.composantes.includes("M")), etats: p.etats, mageDeGuerre: p.mageDeGuerre });
  if (refus) return { ok: false, raison: refus };
  const couteuse = p.couteuses && !p.sansMateriel && p.composantes.includes("M") ? composanteCouteuse(p.material) : null;
  if (!couteuse) return { ok: true, consume: null };
  const trouve = trouverComposante(couteuse, p.objets);
  if (!trouve) return { ok: false, raison: "composante" };
  return { ok: true, consume: couteuse.consumee ? trouve.id : null };
}
