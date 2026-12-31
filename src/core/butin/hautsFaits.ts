import { CREATURES_DU_COMBAT } from "@/src/i18n/plume/lexiqueDuCombatFr";
import { LEXIQUE, type Lexique } from "@/src/i18n/plume/lexiqueFr";
import { SeededRng } from "../dice/rng";
import { accordable } from "../plume/accord";
import { nomDonne } from "../plume/nomDObjet";
import type { InventoryItem } from "../schemas/blocks/inventory";
import type { Langue } from "../worldgen/langue";
import { deriveSeed } from "../worldgen/seed";
import type { CRANS_DES_EVEILS } from "../worldgen/world";
import { BASES } from "./bases";
import { poidsDe } from "./proprietes";
import { liensDe } from "./rarete";
import type { ObjetFait } from "./recette";
import { refusDeLaRecette } from "./refus";
import { TABLES_DU_BUTIN, type TablesDuButin } from "./tables";
import { reglagesPossibles } from "./tirage";

/**
 * V4-410 (specs/butin-procedural.md §11, ADR 0218) — un objet garde ses hauts faits, en reçoit un nom, et s'éveille
 * parfois. Le moteur décide seul : même objet, même fait, même suite. Fonctions PURES.
 */
export const HAUTS_FAITS = ["slew", "foiled", "hallowed", "blighted", "carried", "outlived", "borne"] as const;
/** `slew` : il a tué ; `foiled` : une affaire close ; `hallowed`, `blighted` : une nuit sur une terre sacrée, ou maudite ; `carried` : dix ans au même poing ; `outlived` : il a survécu à qui le portait ; `borne` : une figure de l'histoire l'a porté. */
export type HautFait = (typeof HAUTS_FAITS)[number];

export const FAITS_MAX = 12;
export const EVEILS_MAX = 2;
/** Ce qu'un éveil peut peser : jamais de quoi faire d'une dague de fer un objet qu'il faut lier. */
export const POIDS_D_UN_EVEIL = 5;
export const ANS_AU_MEME_POING = 10;

/** La chance d'éveil par haut fait, sur mille, selon le réglage du monde (`eveils`). */
export const CHANCE_D_EVEIL: Readonly<Record<(typeof CRANS_DES_EVEILS)[number], number>> = { none: 0, rare: 30, common: 150 };

export interface FaitVecu {
  kind: HautFait;
  year: number;
  /** De qui, de quelle affaire, de quel lieu il s'agit : un nom qu'on lit. */
  ref?: string;
  /** Le type de la créature tuée (`dragon`, `undead`…). */
  creature?: string | null;
}

const LEXIQUE_DES_NOMS: Lexique = { ...LEXIQUE, noms: { ...LEXIQUE.noms, ...CREATURES_DU_COMBAT } };

/** Ce que chaque fait peut éveiller, en clés du fonds. */
const EVEILS: Readonly<Record<HautFait, readonly string[]>> = {
  slew: ["finishing", "cruelty", "precision", "ambush", "reaping", "vigilance", "quickness", "steadfast", "bulwark"],
  foiled: ["vigilance", "resolve", "knack", "quickness", "cat_eye", "shrouded", "steadfast", "precision"],
  hallowed: ["strike_radiant", "bane_undead", "bane_fiend", "lifeblood", "glow", "vigour", "steadfast"],
  blighted: ["strike_necrotic", "cat_eye", "shrouded", "nightblade", "resist_cold", "vigour"],
  carried: ["bound", "steadfast", "vigour", "quickness", "knack", "precision"],
  outlived: ["last_breath", "vigour", "steadfast", "finishing", "unbroken", "vigilance"],
  borne: ["resolve", "steadfast", "vigour", "precision"],
};
const PAR_CREATURE: Readonly<Record<string, readonly string[]>> = {
  dragon: ["strike_fire", "bane_dragon"], undead: ["strike_radiant", "bane_undead"], fiend: ["strike_radiant", "bane_fiend"], elemental: ["strike_lightning", "bane_elemental"],
  giant: ["strike_thunder", "bane_giant"], fey: ["bane_fey", "dayblade"], beast: ["bane_beast", "strike_poison"], construct: ["bane_construct", "sapping"], monstrosity: ["bane_monstrosity", "strike_poison"], aberration: ["bane_aberration", "strike_psychic"],
};

/** Les clés du fonds qu'un haut fait peut éveiller. Ce qui tient à la créature tuée compte triple. */
function clesPour(f: FaitVecu): string[] {
  const propres = f.kind === "slew" ? (PAR_CREATURE[f.creature ?? ""] ?? []) : [];
  return [...propres, ...propres, ...propres, ...EVEILS[f.kind]];
}

type Assemble = Pick<InventoryItem, "attuned"> & { made: ObjetFait };
type Eveil = NonNullable<ObjetFait["props"]>[number];

/** Ce qui s'éveille ; `null` : rien. Hors capacité, jamais d'une famille qu'il a déjà, jamais au prix d'un lien de plus. */
function eveiller(item: Assemble, base: string, f: FaitVecu, chance: number, tables: TablesDuButin): Eveil | null {
  const { made } = item;
  if ((made.props ?? []).filter((p) => p.awakened).length >= EVEILS_MAX || (made.props?.length ?? 0) >= 8) return null;
  const rng = new SeededRng(deriveSeed(made.seed >>> 0, "eveil", f.kind, f.ref ?? "", f.year));
  if (rng.nextInt(1000) >= chance) return null;
  const b = BASES.get(base);
  if (!b) return null;
  const liens = liensDe(made, tables);
  const lue = { base, arme: b.arme, armure: b.armure };
  const possibles = clesPour(f).flatMap((key) => {
    const fiche = tables.proprietes.get(key);
    const props = fiche
      ? reglagesPossibles(fiche.settings).flatMap((set): Eveil[] => {
          const p: Eveil = { key, ...(Object.keys(set).length > 0 ? { set: { ...set } } : {}), known: true, awakened: true };
          const apres = { ...made, props: [...(made.props ?? []), p] };
          const poids = poidsDe(fiche, set);
          const refus = refusDeLaRecette(apres, lue, tables);
          // Une recette déjà au-delà de sa capacité (une règle a changé) ne ferme pas l'éveil, qui n'en prend pas.
          return poids > 0 && poids <= POIDS_D_UN_EVEIL && (refus === null || refus.cause === "over_capacity") && liensDe(apres, tables) === liens ? [p] : [];
        })
      : [];
    return props.length > 0 ? [props] : [];
  });
  if (possibles.length === 0) return null;
  const reglages = possibles[rng.nextInt(possibles.length)]!;
  return reglages[rng.nextInt(reglages.length)]!;
}

export interface SuiteDUnFait {
  made: ObjetFait;
  /** Le nom qu'il vient de recevoir ; `null` : il en avait un. */
  nomme: string | null;
  eveil: Eveil | null;
}

/**
 * L'objet a vécu quelque chose. Le premier fait lui donne un nom, dans la langue d'ici ; chacun tire une chance d'éveil.
 * `null` : ce fait est déjà écrit, ou la ligne n'est pas un objet assemblé. Au-delà de douze, le premier fait et les
 * derniers restent. `vecu` : par le personnage ; sinon le fait attend, comme le nom, qu'on lise l'inscription.
 */
export function vivreUnHautFait(item: InventoryItem, f: FaitVecu, p: { langue: Langue | null; chance: number; vecu: boolean }, tables: TablesDuButin = TABLES_DU_BUTIN): SuiteDUnFait | null {
  const { made } = item;
  if (!made || !("ref" in item) || item.ref.kind !== "rule") return null;
  const faits = made.deeds ?? [];
  if (faits.some((d) => d.kind === f.kind && d.ref === f.ref)) return null;
  const eveil = eveiller({ ...item, made }, item.ref.key, f, p.chance, tables);
  const nomme = made.name ? null : nomDonne(made, p.langue);
  const tous = [...faits, { year: f.year, kind: f.kind, ...(f.ref ? { ref: f.ref.slice(0, 160) } : {}), ...(p.vecu ? { lived: true as const } : {}) }];
  const deeds = tous.length > FAITS_MAX ? [tous[0]!, ...tous.slice(1 - FAITS_MAX)] : tous;
  return { made: { ...made, deeds, ...(nomme ? { name: nomme, ...(p.vecu ? { named: true as const } : {}) } : {}), ...(eveil ? { props: [...(made.props ?? []), eveil] } : {}) }, nomme, eveil };
}

/** L'objet porté qui retient ce qu'on vit : celui qui a déjà un nom, sinon l'arme, sinon le premier. `null` : on n'en porte aucun. */
export function objetTemoin(items: readonly InventoryItem[]): InventoryItem | null {
  const portes = items.filter((i) => i.made && i.equipped);
  const estArme = (i: InventoryItem) => "ref" in i && i.ref.kind === "rule" && BASES.get(i.ref.key)?.arme != null;
  return portes.find((i) => (i.made!.deeds?.length ?? 0) > 0) ?? portes.find((i) => i.made!.name) ?? portes.find(estArme) ?? portes[0] ?? null;
}

/**
 * Au repos : depuis quand chaque objet est porté. `lignes` : le sac, l'année notée sur ce qu'on porte, ôtée de ce qu'on a
 * rangé. `dix` : ceux qui passent dix ans (vingt, trente…) au même poing, avec leur nombre d'années.
 */
export function anneesDePort(items: readonly InventoryItem[], annee: number): { lignes: InventoryItem[]; change: boolean; dix: { id: string; ans: number }[] } {
  let change = false;
  const dix: { id: string; ans: number }[] = [];
  const lignes = items.map((i) => {
    if (!i.made) return i;
    const { since, ...made } = i.made;
    if (!i.equipped) {
      if (since === undefined) return i;
      change = true;
      return { ...i, made } as InventoryItem;
    }
    if (since === undefined) {
      change = true;
      return { ...i, made: { ...made, since: annee } } as InventoryItem;
    }
    const ans = Math.floor((annee - since) / ANS_AU_MEME_POING) * ANS_AU_MEME_POING;
    if (ans > 0 && !made.deeds?.some((d) => d.kind === "carried" && d.ref === String(ans))) dix.push({ id: i.id, ans });
    return i;
  });
  return { lignes, change, dix };
}

/** Les objets qu'on porte au vu de tous et dont l'histoire se raconte : ils ont un nom et ont survécu à quelqu'un, ou une figure les a portés. */
export const objetsConvoites = (items: readonly InventoryItem[]): { id: string; nom: string; faits: number }[] =>
  items.flatMap((i) => (i.made?.name && !i.artefact && i.equipped && i.concealed !== true && i.qty > 0 && i.made.deeds?.some((d) => d.kind === "outlived" || d.kind === "borne") ? [{ id: `made:${i.made.seed}`, nom: i.made.name, faits: i.made.deeds.length }] : []));

/** Un objet sur deux d'une figure de l'histoire est entré dans la légende avec elle. */
const GRAVEE: ReadonlySet<string> = new Set(["fine", "master", "masterpiece"]);
const TRAITS_MAX = 3;

/**
 * Le sac d'une figure de l'histoire : une fois sur deux, son arme (à défaut, sa première pièce assemblée) arrive avec un
 * nom et ses faits ; une belle facture porte en plus, gravé, l'événement qui a fait la figure. Tout attend qu'on lise
 * l'inscription.
 */
export function sacDUneFigure(items: readonly InventoryItem[], f: { nom: string; annee: number; evenement: { id: string; annee: number; texte: string } | null }, p: { langue: Langue | null; graine: number; chance: number }): InventoryItem[] {
  const temoin = objetTemoin(items.map((i) => ({ ...i, equipped: true })));
  if (!temoin || new SeededRng(deriveSeed(p.graine, "objet-de-figure")).nextInt(2) === 0) return [...items];
  return items.map((i) => {
    const suite = i.id === temoin.id ? vivreUnHautFait(i, { kind: "borne", year: f.annee, ref: f.nom }, { langue: p.langue, chance: p.chance, vecu: false }) : null;
    if (!suite) return i;
    const { made } = suite;
    const e = f.evenement;
    if (!e || /\s/.test(e.id) || e.id.length > 120 || !GRAVEE.has(made.craft) || (made.traits?.length ?? 0) >= TRAITS_MAX) return { ...i, made } as InventoryItem;
    return { ...i, made: { ...made, traits: [...(made.traits ?? []), `ornate:${e.id}`], deeds: [{ year: e.annee, kind: GRAVURE, ref: e.texte.slice(0, 160) }, ...(made.deeds ?? [])] } } as InventoryItem;
  });
}
/** Ce que montre la gravure d'un objet orné : une ligne de son histoire, sans être un haut fait. */
export const GRAVURE = "engraved";

/** Le nom d'une créature est-il à elle ? « Morvak », « Le Borgne », oui ; « Gobelin 2 », « un garde », « Loup géant », non. */
export function aUnNomPropre(nom: string): boolean {
  if (/\d/.test(nom)) return false;
  if (/^(?:l['’]|(?:le|la|les)\s)\p{Lu}/iu.test(nom)) return /^(?:[Ll]['’]|(?:[Ll]e|[Ll]a|[Ll]es)\s)\p{Lu}/u.test(nom);
  return accordable(nom, {}, LEXIQUE_DES_NOMS).article === "aucun";
}
