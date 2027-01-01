import type { CatalogueDeCompetences, LecteurDeCompetences } from "../rules/competences";
import { composer, COUT_DE_LA_DUREE, plafondDuSort, zComposition, type SortCompose } from "../rules/composer";
import { motsDe, trouverParLeNom } from "../rules/fabrication";
import { HEURES_DE_RITUEL_AU_PLUS, renfortDuRituel } from "../rules/lieuxDeMagie";
import { HEURES_PAR_JOUR } from "../rules/pratique";
import type { CleDePouvoir, Verbe } from "../rules/pouvoirsMagiques";
import { pouvoirDe } from "../rules/pouvoirsMagiques";
import { DEGATS_DE_L_ELEMENT } from "../rules/prerequisPratiques";
import { heuresPourApprendre } from "../rules/recettes";
import type { InventoryBlockData, InventoryItem } from "../schemas/blocks/inventory";
import { BASES } from "./bases";
import type { Element } from "./elements";
import { taillerDansLeSac } from "./gemmes";
import { baseDe, valeurDe, valeurDeGemme } from "./objetAssemble";
import { lirePropriete, poidsDe, reglagesConnus, reglagesPossibles, type Defaut, type Propriete, type Reglages } from "./proprietes";
import { proprietesDe, type Gemme, type ObjetFait } from "./recette";
import { posesDeBase, refusDeLaRecette, type RefusDeRecette } from "./refus";
import { inconnuesDe } from "./savoir";
import { matiereCourante, TABLES_DU_BUTIN, type TablesDuButin } from "./tables";

/**
 * V4-412 (specs/butin-procedural.md §10) — sans classes, une propriété d'objet est un sort de durée permanente : la
 * poser, la défaire, en apprendre la recette. Module PUR : le dé vient de l'appelant (règle 8), rien de dérivé n'est
 * gardé (règle 16).
 */

// ——— Ce que ça coûte ———

/** Un sort qui reste coûte six points de plus que ce qu'il fait. */
export const POINTS_DE_LA_PERMANENCE = COUT_DE_LA_DUREE.permanent;
export const coutDEnchanter = (poids: number): number => poids + POINTS_DE_LA_PERMANENCE;
/** Un rituel double les journées : deux, quatre, huit ou seize. Il ne porte pas plus haut qu'un rituel de sort. */
export const RENFORT_AU_PLUS = renfortDuRituel(1, HEURES_DE_RITUEL_AU_PLUS);

/** Le poids qu'une personne seule sait poser en prenant son temps ; un point au moins, la babiole qu'on force. C'est ce qui borne la magie que font les gens du monde. */
export const poidsAuPlus = (niveau: number): number => Math.max(1, niveau + RENFORT_AU_PLUS - POINTS_DE_LA_PERMANENCE);

export interface Mage {
  catalogue: CatalogueDeCompetences;
  lecteur: Pick<LecteurDeCompetences, "propres">;
  /** Ce que le lieu ajoute au plafond (V5-36). */
  renfort?: number;
}

const niveau = (m: Mage, cle: string): number => m.lecteur.propres[cle] ?? 0;
const intentionDe = (m: Mage, verbe: Verbe) => m.catalogue.find((c) => c.magic?.kind === "intention" && c.magic.verb === verbe);
const elementsDuJeu = (m: Mage) => m.catalogue.filter((c) => c.magic?.kind === "element");

/** Les compétences de ce ruleset qui tiennent cet élément du fonds : par son type de dégâts ; le temps ne blesse pas. */
function elementsQui(m: Mage, element: Element): ReturnType<typeof elementsDuJeu> {
  const type = DEGATS_DE_L_ELEMENT[element];
  return elementsDuJeu(m).filter((c) => c.magic?.kind === "element" && (type ? c.magic.damage.some((d) => d === type) : c.magic.damage.length === 0));
}

/** Les deux compétences qu'engage une magie : son intention, et son élément ; sans élément à elle, celui que la personne connaît le mieux. */
export function competencesPour(m: Mage, verbe: Verbe, element: Element | null): string[] {
  const possibles = element ? elementsQui(m, element) : [];
  const parmi = possibles.length > 0 ? possibles : elementsDuJeu(m);
  const meilleur = parmi.reduce<(typeof parmi)[number] | null>((a, b) => (a && niveau(m, a.key) >= niveau(m, b.key) ? a : b), null);
  return [intentionDe(m, verbe)?.key, meilleur?.key].filter((k): k is string => k !== undefined);
}

export interface PrixDuGeste {
  cout: number;
  competences: string[];
  /** Les journées de travail : une, ou le rituel qu'il faut. */
  jours: number;
  /** Ce qui sort de la réserve chaque jour. */
  points: number;
  /** De combien c'est trop haut, même en rituel ; `null` : c'est à sa portée. */
  tropHaut: number | null;
}
/** Sous le plafond, une journée ; au-dessus, chaque point double les journées. */
export function prixDuGeste(m: Mage, cout: number, competences: readonly string[]): PrixDuGeste {
  const plafond = competences.length === 2 ? plafondDuSort(m.lecteur, competences) : 0;
  const de = Math.max(0, cout - plafond - (plafond > 0 ? (m.renfort ?? 0) : 0));
  const jours = 2 ** Math.min(de, RENFORT_AU_PLUS);
  return { cout, competences: [...competences], jours, points: Math.ceil(cout / jours), tropHaut: plafond === 0 ? Math.max(1, de) : de > RENFORT_AU_PLUS ? de - RENFORT_AU_PLUS : null };
}

export function prixDEnchanter(m: Mage, p: Propriete, set?: Reglages): PrixDuGeste {
  const lue = lirePropriete(p, set);
  return prixDuGeste(m, coutDEnchanter(lue.poids), competencesPour(m, lue.intention, lue.element));
}
/** Défaire, c'est dissiper : ce que la magie pèse, sans la durée. Le jour et la portée suivent la même règle *(choix maison)*. */
export const prixDeDefaire = (m: Mage, poids: number, element: Element | null): PrixDuGeste => prixDuGeste(m, Math.max(1, poids), competencesPour(m, "undo", element));

/** Étudier un objet pour en tirer la recette : les heures d'une recette, en journées. */
export const joursDEtude = (poids: number): number => Math.max(1, Math.ceil(heuresPourApprendre(coutDEnchanter(poids)) / HEURES_PAR_JOUR));

// ——— Ce qu'on a en main ———

export type RefusDEnchanter =
  | { cause: "gone" | "several" | "no_base" | "relic" | "official_magic" | "unknown_magic" | "rough_gem" | "cracked_gem" | "gem_taken" | "not_there" | "awakened" }
  | { cause: "gem_capacity"; poids: number; capacite: number }
  | { cause: "recipe"; refus: RefusDeRecette; nom: string };

type Cible = { sorte: "objet"; item: InventoryItem; made: ObjetFait; base: string } | { sorte: "gemme"; item: InventoryItem; gem: Gemme };

/** Ce qu'on tient, prêt à recevoir ou à perdre de la magie. Un objet courant s'enchante comme un autre : il est de sa matière ordinaire. */
export function lireLaCible(inv: InventoryBlockData, itemId: string): Cible | { refus: RefusDEnchanter } {
  const item = inv.items.find((i) => i.id === itemId && i.qty > 0);
  const non = (cause: Exclude<RefusDEnchanter["cause"], "gem_capacity" | "recipe">) => ({ refus: { cause } });
  if (!item) return non("gone");
  if (item.gem) return { sorte: "gemme", item, gem: item.gem };
  const base = baseDe(item);
  if (base === null || !BASES.has(base)) return non("no_base");
  if (item.artefact) return non("relic");
  if (item.magic) return non("official_magic");
  if (item.qty > 1) return non("several");
  // Ce qu'on ignore ne doit pas se deviner à la place qui reste (règle 5).
  if (inconnuesDe(item.made).length > 0 || item.identified === false) return non("unknown_magic");
  return { sorte: "objet", item, base, made: item.made ?? { material: matiereCourante(base), craft: "common", seed: 0 } };
}

const lu = (base: string) => ({ base, arme: BASES.get(base)?.arme ?? null, armure: BASES.get(base)?.armure ?? false });
const avec = (key: string, set?: Reglages) => ({ key, ...(set && Object.keys(set).length > 0 ? { set: { ...set } } : {}) });
const remplacer = (inv: InventoryBlockData, cible: Extract<Cible, { sorte: "objet" }>, made: ObjetFait): InventoryBlockData => ({ ...inv, items: inv.items.map((i) => (i.id === cible.item.id ? ({ ...i, made } as InventoryItem) : i)) });

/** Le poids de cette magie dans cette pierre : un point de moins quand elle est de son élément. */
const poidsDansLaPierre = (gem: Gemme, p: Propriete, set: Reglages | undefined, tables: TablesDuButin) => Math.max(0, poidsDe(p, set) - (lirePropriete(p, set).element === tables.gemmes.get(gem.kind)?.element ? 1 : 0));

export type Issue = { inventaire: InventoryBlockData } | { refus: RefusDEnchanter };

/** Le sac, une fois la propriété posée ; ou pourquoi elle ne se pose pas. */
export function enchanterDansLeSac(inv: InventoryBlockData, g: { itemId: string; key: string; set?: Reglages }, nouvelId: () => string, tables: TablesDuButin = TABLES_DU_BUTIN): Issue {
  const c = lireLaCible(inv, g.itemId);
  if ("refus" in c) return c;
  const p = tables.proprietes.get(g.key);
  if (!p || !reglagesConnus(p.settings, g.set)) return { refus: { cause: "not_there" } };
  if (c.sorte === "gemme") {
    if (c.gem.cut === "rough") return { refus: { cause: "rough_gem" } };
    if (c.gem.cut === "cracked") return { refus: { cause: "cracked_gem" } };
    if (c.gem.prop) return { refus: { cause: "gem_taken" } };
    const [poids, capacite] = [poidsDansLaPierre(c.gem, p, g.set, tables), tables.gemmes.get(c.gem.kind)?.capacity ?? 0];
    if (poids > capacite) return { refus: { cause: "gem_capacity", poids, capacite } };
    return { inventaire: taillerDansLeSac(inv, g.itemId, { ...c.gem, prop: avec(g.key, g.set) }, nouvelId) };
  }
  const made: ObjetFait = { ...c.made, props: [...(c.made.props ?? []), { ...avec(g.key, g.set), known: true }] };
  const refus = refusDeLaRecette(made, lu(c.base), tables);
  return refus ? { refus: { cause: "recipe", refus, nom: p.name } } : { inventaire: remplacer(inv, c, made) };
}

/** L'essai a raté : l'objet garde un défaut que le dé choisit ; une pierre se fêle. `defaut` absent : plus aucun ne tient. */
export function raterLEnchantement(inv: InventoryBlockData, itemId: string, de: (faces: number) => number, nouvelId: () => string, tables: TablesDuButin = TABLES_DU_BUTIN): { inventaire: InventoryBlockData; defaut?: Defaut } {
  const c = lireLaCible(inv, itemId);
  if ("refus" in c) return { inventaire: inv };
  if (c.sorte === "gemme") return { inventaire: taillerDansLeSac(inv, itemId, { ...c.gem, cut: "cracked" }, nouvelId) };
  const poses = posesDeBase(c.base, lu(c.base).arme, lu(c.base).armure);
  const possibles = (c.made.flaws?.length ?? 0) >= 4 ? [] : [...tables.defauts.values()].filter((d) => !c.made.flaws?.some((f) => f.key === d.key) && (!d.tags || d.tags.some((t) => poses.includes(t))));
  if (possibles.length === 0) return { inventaire: inv };
  const defaut = possibles[de(possibles.length)]!;
  const reglages = reglagesPossibles(defaut.settings);
  const flaw = { ...avec(defaut.key, reglages[reglages.length > 1 ? de(reglages.length) : 0]), known: true as const };
  return { inventaire: remplacer(inv, c, { ...c.made, flaws: [...(c.made.flaws ?? []), flaw] }), defaut };
}

/** Le sac, une fois cette propriété ou ce défaut défait. Un éveil appartient à l'objet : personne ne l'en ôte. */
export function defaireDansLeSac(inv: InventoryBlockData, itemId: string, key: string, nouvelId: () => string): Issue {
  const c = lireLaCible(inv, itemId);
  if ("refus" in c) return c;
  if (c.sorte === "gemme") {
    if (c.gem.prop?.key !== key) return { refus: { cause: "not_there" } };
    const { prop, ...gem } = c.gem;
    void prop;
    return { inventaire: taillerDansLeSac(inv, itemId, gem, nouvelId) };
  }
  if (c.made.props?.find((p) => p.key === key)?.awakened) return { refus: { cause: "awakened" } };
  const [props, flaws] = [(c.made.props ?? []).filter((p) => p.key !== key), (c.made.flaws ?? []).filter((f) => f.key !== key)];
  if (props.length + flaws.length === (c.made.props?.length ?? 0) + (c.made.flaws?.length ?? 0)) return { refus: { cause: "not_there" } };
  const { props: p0, flaws: f0, ...reste } = c.made;
  void p0;
  void f0;
  return { inventaire: remplacer(inv, c, { ...reste, ...(props.length > 0 ? { props } : {}), ...(flaws.length > 0 ? { flaws } : {}) }) };
}

/** Ce que porte la chose, propriétés puis défauts, avec ce que chacune pèse. */
export function magieDeLaCible(c: Cible, tables: TablesDuButin = TABLES_DU_BUTIN): { key: string; set?: Reglages; nom: string; texte: string; poids: number; element: Element | null; defaut: boolean; eveil: boolean }[] {
  const portees: NonNullable<ObjetFait["props"]> = c.sorte === "gemme" ? (c.gem.prop ? [c.gem.prop] : []) : proprietesDe({ props: c.made.props });
  return [
    ...portees.flatMap((x) => {
      const p = tables.proprietes.get(x.key);
      if (!p) return [];
      const { poids, texte, element } = lirePropriete(p, x.set);
      return [{ key: x.key, ...(x.set ? { set: x.set } : {}), nom: p.name, texte, poids, element, defaut: false, eveil: x.awakened === true }];
    }),
    ...(c.sorte === "objet" ? (c.made.flaws ?? []) : []).flatMap((x) => {
      const d = tables.defauts.get(x.key);
      return d ? [{ key: x.key, nom: d.name, texte: d.text, poids: d.gives, element: null, defaut: true, eveil: false }] : [];
    }),
  ];
}

/** Ce que l'enchantement ajoute à la valeur de l'objet, dont la moitié part en matières rares *(choix maison)* : enchanter n'imprime pas d'or. */
export function matieresDEnchanter(avant: InventoryBlockData, apres: InventoryBlockData, itemId: string): number {
  const total = (inv: InventoryBlockData) =>
    inv.items.reduce((n, i) => n + (i.gem ? valeurDeGemme(i.gem) * i.qty : i.id === itemId ? valeurDe(i, BASES.get(baseDe(i) ?? "")?.prixCp ?? 0) : 0), 0);
  // Un objet courant sans recette vaut le prix de sa base, comme le même une fois assemblé.
  return Math.max(0, Math.round((total(apres) - total(avant)) / 2));
}

// ——— La recette du sort que l'objet porte ———

/** Ce qu'un effet d'objet dit du sort qui ferait la même chose. */
const POUVOIR_DE_L_EFFET: readonly (readonly [RegExp, CleDePouvoir])[] = [
  [/^resist\./, "resist"], [/^ac$/, "shield"], [/^speed\.fly$/, "fly"], [/^speed_doubled$|^speed$/, "haste"], [/^sense\.darkvision$/, "darksight"], [/^sight\.invisible$/, "see_unseen"], [/^light\./, "light"],
];

export type SortDeLObjet = { cle: string } | { nom: string; sort: SortCompose };

/** Le sort qu'on tire d'une propriété en l'étudiant : celui qu'elle enferme, sinon celui de sa grammaire ; `null` : elle ne se lance pas. */
export function sortDeLaPropriete(m: Pick<Mage, "catalogue">, p: Propriete, set?: Reglages): SortDeLObjet | null {
  const lue = lirePropriete(p, set);
  if (lue.effets.spells[0]) return { cle: lue.effets.spells[0].key };
  const mage: Mage = { ...m, lecteur: { propres: {} } };
  const blesse = lue.effets.modifiers.find((x) => x.target.startsWith("damage.") && x.damage_type !== undefined);
  const actions = lue.effets.triggers.flatMap((t) => t.then.map((e) => e.action));
  const type = blesse?.damage_type ?? lue.effets.modifiers.flatMap((x) => /^resist\.(\w+)$/.exec(x.target)?.[1] ?? [])[0];
  const pouvoir: CleDePouvoir | undefined = blesse
    ? "damage"
    : actions.includes("heal") ? "heal" : actions.includes("temp_hp") ? "ward" : lue.effets.modifiers.flatMap((x) => POUVOIR_DE_L_EFFET.find(([r]) => r.test(x.target))?.[1] ?? [])[0];
  const intention = pouvoir && intentionDe(mage, pouvoirDe(pouvoir).verbe);
  if (!pouvoir || !intention) return null;
  const elements = [...(lue.element ? elementsQui(mage, lue.element) : []), ...elementsDuJeu(mage).filter((c) => type !== undefined && c.magic?.kind === "element" && c.magic.damage.some((d) => d === type))];
  for (const e of new Set(elements)) {
    const nom = `${intention.name} + ${e.name}${pouvoir === "damage" ? "" : ` (${p.name})`}`;
    for (const duree of ["instant", "minute"] as const) {
      const composition = zComposition.safeParse({ intention: intention.key, elements: [e.key], pouvoir, tranches: 1, ...(type ? { type } : {}), duree });
      const issue = composition.success ? composer(m.catalogue, composition.data, nom) : null;
      if (issue?.ok) return { nom, sort: issue.sort };
    }
  }
  return null;
}

// ——— La phrase ———

export type GesteDEnchantement = { kind: "enchanter"; itemId: string; key: string; set?: Reglages } | { kind: "desenchanter"; itemId: string; key: string } | { kind: "etudier_magie"; itemId: string; key: string };

const ENCHANTER = / (?:enchant(?:e|er|ons)|ensorcel(?:le|er|ons)) /;
const DEFAIRE = / (?:desenchant(?:e|er|ons)|defai(?:s|re|sons)|dissip(?:e|er|ons)) /;
const ETUDIER = / etudi(?:e|er|ons) .*(?:enchantement|recette de (?:la |l |son )?magie)/;

/** « braise 1d6 » : la propriété et son réglage, tels que la phrase et le menu les disent. */
export function nomDuReglage(p: Propriete, set?: Reglages): string {
  const choix = Object.entries(p.settings ?? {}).flatMap(([nom, options]) => {
    const o = options.find((x) => x.value === set?.[nom]) ?? options[0]!;
    return options.length > 1 ? [o.label ?? `+${o.value}`] : [];
  });
  return [p.name, ...choix].join(" ");
}

/** La phrase parle-t-elle d'enchanter, de désenchanter, ou d'étudier un enchantement ? Sans le sac : le moteur s'en charge, aucun test à demander. */
export const parleDEnchanter = (texte: string): boolean => { const t = motsDe(texte); return / (?:j|je|on|nous|vais|veux|peux) (?:l |le |la |les )?(?:des)?en(?:chant|sorcel)/.test(t) || ETUDIER.test(t) || (/ (?:je|on|vais|veux) (?:defai|dissip)/.test(t) && / (?:enchantement|magie) /.test(t)); };

/** « J'enchante l'épée longue : braise 1d6 », « Je défais l'enchantement braise de l'épée longue ». `null` : la phrase ne nomme pas les deux. */
export function lireUnEnchantement(texte: string, inv: InventoryBlockData, nomsDe: (i: InventoryItem) => string[], tables: TablesDuButin = TABLES_DU_BUTIN): GesteDEnchantement | null {
  if (!parleDEnchanter(texte)) return null;
  const t = motsDe(texte);
  const objet = trouverParLeNom(texte, inv.items.filter((i) => i.qty > 0).map((i) => ({ i, noms: nomsDe(i) })))?.i;
  if (!objet) return null;
  const kind = DEFAIRE.test(t) ? "desenchanter" : ETUDIER.test(t) ? "etudier_magie" : ENCHANTER.test(t) ? "enchanter" : null;
  if (!kind) return null;
  // Le nom de l'objet peut porter celui d'une propriété (« épée de braise ») : on lit le reste d'abord.
  const sans = nomsDe(objet).map(motsDe).sort((a, b) => b.length - a.length).reduce((x, n) => x.replace(n, " "), t);
  const lire = <T extends { noms: string[] }>(l: T[]) => trouverParLeNom(sans, l) ?? trouverParLeNom(t, l);
  if (kind === "enchanter") {
    const p = lire([...tables.proprietes.values()].flatMap((x) => reglagesPossibles(x.settings).map((set, i) => ({ key: x.key, set, noms: [nomDuReglage(x, set), ...(i === 0 ? [x.name] : [])] }))));
    return p ? { kind, itemId: objet.id, key: p.key, ...(Object.keys(p.set).length > 0 ? { set: p.set } : {}) } : null;
  }
  const c = lireLaCible(inv, objet.id);
  const portee = "refus" in c ? null : lire(magieDeLaCible(c, tables).map((m) => ({ key: m.key, noms: [m.nom] })));
  return portee ? { kind, itemId: objet.id, key: portee.key } : null;
}

/** Les phrases des boutons ; `lireUnEnchantement` les relit. */
export const PHRASES_D_ENCHANTEMENT = {
  enchanter: (objet: string, reglage: string) => `J'enchante ${objet} : ${reglage}.`,
  desenchanter: (objet: string, nom: string) => `Je défais l'enchantement ${nom} de : ${objet}.`,
  etudier_magie: (objet: string, nom: string) => `J'étudie l'enchantement ${nom} de : ${objet}.`,
};
