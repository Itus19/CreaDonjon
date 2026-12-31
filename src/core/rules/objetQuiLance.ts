/**
 * V4-59 (ADR 0157) — l'objet qui lance un sort : ce que dit une activation
 * d'objet dont l'effet est `cast_spell`, lu pour la fiche du wiki (« Ce qu'il
 * lance »), pour le livre de sorts du personnage et pour le lancer.
 *
 * Fonctions pures : le serveur lit les blocs, lance les dés (règle 8) et
 * écrit ; ici, seulement ce que l'activation veut dire. La source du lancer
 * est le coût de l'activation (charges du bloc `resources` de l'objet, objet
 * consommé, une ressource « une fois par aube ») ; les nombres fixes et les
 * conditions sont sur l'effet `cast_spell`.
 */
import type { FormulaNode } from "../formula/ast";
import { evaluate } from "../formula/evaluate";
import { SeededRng } from "../dice/rng";
import type { ActivationBlockData, ActivationCost, RuleResource } from "../schemas/rule-blocks/playable";
import type { AttunementBy } from "../schemas/rule-blocks/blocks";
import type { EffectNode } from "./triggers";

/** La clé réservée de `cast_spell.spell` : le sort que porte la ligne d'inventaire (Parchemin de sort). */
export const SORT_INSCRIT = "@inscribed";

type CastSpellEffect = Extract<EffectNode, { action: "cast_spell" }>;

export interface LancerDObjet {
  activationId: string;
  /** La clé du sort ; `SORT_INSCRIT` tant que la ligne d'inventaire n'est pas connue. */
  spell: string;
  inscrit: boolean;
  action: ActivationCost["action"];
  /** Les charges payées, par clé de ressource DE L'OBJET (`charges`), montant en formule qui lit `amount`. */
  charges: { key: string; amount: FormulaNode }[];
  /** Usage unique : l'objet est consommé (Parchemin, potion). */
  consomme: boolean;
  /** Une quantité choisie au lancer (une charge de plus par niveau), de 1 à ce maximum. */
  amountMax?: FormulaNode;
  level?: FormulaNode;
  dc?: FormulaNode;
  attackBonus?: FormulaNode;
  surLaListe: boolean;
  testTropHaut?: FormulaNode;
}

/**
 * Les sorts qu'un objet lance, un par activation dont l'effet est `cast_spell`.
 * `itemKey` : la clé de la fiche de l'objet (son `consume_item` le consomme lui-même).
 * `inscrit` : le sort que porte la ligne d'inventaire ; sans lui, un `@inscribed` reste tel quel.
 */
export function lancersDeLObjet(block: ActivationBlockData, opts: { itemKey: string; inscrit?: string }): LancerDObjet[] {
  const out: LancerDObjet[] = [];
  for (const a of block.activations) {
    if (a.trigger) continue;
    const sorts = a.effects.filter((e): e is CastSpellEffect => e.action === "cast_spell");
    const [effet] = sorts;
    if (!effet || sorts.length > 1) continue;
    const inscrit = effet.spell === SORT_INSCRIT;
    out.push({
      activationId: a.id,
      spell: inscrit ? (opts.inscrit ?? SORT_INSCRIT) : effet.spell,
      inscrit,
      action: a.cost.action,
      charges: a.cost.resources.map((r) => ({ key: r.key, amount: r.amount })),
      consomme: a.cost.consume_item?.key === opts.itemKey,
      ...(a.amount ? { amountMax: a.amount.max } : {}),
      ...(effet.level ? { level: effet.level } : {}),
      ...(effet.dc ? { dc: effet.dc } : {}),
      ...(effet.attack_bonus ? { attackBonus: effet.attack_bonus } : {}),
      surLaListe: effet.on_class_list === true,
      ...(effet.too_high_check ? { testTropHaut: effet.too_high_check } : {}),
    });
  }
  return out;
}

const RNG_NEUTRE = new SeededRng(1);
const vaut = (f: FormulaNode, ctx: Record<string, number>): number => Math.floor(evaluate(f, ctx, RNG_NEUTRE, "average").value);

/** Le niveau auquel part le sort : la formule de l'objet (qui lit `amount`), sinon le niveau de la fiche du sort. */
export function niveauDuLancer(l: Pick<LancerDObjet, "level">, niveauDuSort: number, amount = 1): number {
  if (!l.level) return niveauDuSort;
  return Math.max(niveauDuSort, Math.min(9, vaut(l.level, { amount })));
}

/** La quantité choisie, bornée de 1 au maximum de l'activation (1 sans quantité). */
export function quantiteBornee(l: Pick<LancerDObjet, "amountMax">, demandee: number | undefined, numbers: Record<string, number> = {}): number {
  if (!l.amountMax) return 1;
  const max = Math.max(1, vaut(l.amountMax, numbers));
  return Math.max(1, Math.min(max, Math.floor(demandee ?? 1)));
}

/** Les charges que coûte ce lancer, par clé de ressource de l'objet. */
export function chargesDuLancer(l: Pick<LancerDObjet, "charges">, amount = 1): { key: string; amount: number }[] {
  return l.charges.map((c) => ({ key: c.key, amount: Math.max(0, vaut(c.amount, { amount })) }));
}

/** Les nombres fixes de l'objet pour ce niveau de lancer ; absents, ceux du personnage. */
export function nombresFixes(l: Pick<LancerDObjet, "dc" | "attackBonus">, niveau: number): { dc?: number; attackBonus?: number } {
  const ctx = { "spell.level": niveau };
  return { ...(l.dc ? { dc: vaut(l.dc, ctx) } : {}), ...(l.attackBonus ? { attackBonus: vaut(l.attackBonus, ctx) } : {}) };
}

function litLeNiveau(f: FormulaNode | undefined): boolean {
  if (!f) return false;
  if (f.op === "ref") return f.name === "spell.level";
  if (f.op === "dice") return (typeof f.count !== "number" && litLeNiveau(f.count)) || (typeof f.faces !== "number" && litLeNiveau(f.faces));
  if ("args" in f) return f.args.some(litLeNiveau);
  return false;
}

/**
 * Le tableau « selon le niveau du sort » (Parchemin de sort) : une ligne par niveau, de 0 à 9, quand le DD ou
 * l'attaque fixes dépendent du niveau. Vide sinon : un DD fixe s'écrit dans la ligne du sort.
 */
export function tableauParNiveau(l: Pick<LancerDObjet, "dc" | "attackBonus">): { level: number; dc?: number; attackBonus?: number }[] {
  if (!litLeNiveau(l.dc) && !litLeNiveau(l.attackBonus)) return [];
  return Array.from({ length: 10 }, (_, level) => ({ level, ...nombresFixes(l, level) }));
}

/** Les classes dont la restriction, sans classes, veut dire « qui pratique la magie ». */
const CLASSES_QUI_LANCENT: readonly string[] = ["bard", "cleric", "druid", "sorcerer", "warlock", "wizard"];

/** Le personnage peut-il se lier à l'objet ? Sans restriction lisible : oui. */
export function harmonisationPermise(by: AttunementBy | undefined, perso: { classes: readonly string[]; lanceur: boolean; /** V5-51 : sans classes, a-t-on pratiqué la magie ? Absent : un ruleset à classes. */ pratiqueLaMagie?: boolean }): boolean {
  if (!by) return true;
  // V5-51 : sans classes, « réservé aux magiciens » demande d'avoir pratiqué la magie ; une classe d'armes ne réserve plus rien.
  if (perso.pratiqueLaMagie !== undefined) return perso.pratiqueLaMagie || (by.spellcaster !== true && (by.classes ?? []).some((c) => !CLASSES_QUI_LANCENT.includes(c)));
  if (by.classes && by.classes.some((c) => perso.classes.includes(c))) return true;
  if (by.spellcaster && perso.lanceur) return true;
  return false;
}

/**
 * Le test de niveau trop haut : le sort dépasse le plus haut emplacement du personnage (un sort mineur jamais).
 * Rend le DD à battre, ou `null` sans test.
 */
export function ddDuTestTropHaut(l: Pick<LancerDObjet, "testTropHaut">, niveauDuSort: number, plusHautEmplacement: number): number | null {
  if (!l.testTropHaut || niveauDuSort === 0 || niveauDuSort <= plusHautEmplacement) return null;
  return vaut(l.testTropHaut, { "spell.level": niveauDuSort });
}

export type RefusDuLancerDObjet =
  | "attunement_required"
  | "attunement_not_allowed"
  | "no_spell_inscribed"
  | "not_on_class_list"
  | "no_charges";

/** Ce qui empêche ce lancer, avant tout dé ; `null` s'il peut partir. */
export function refusDuLancerDObjet(p: {
  lancer: LancerDObjet;
  objet: { requiresAttunement: boolean; attuned: boolean; attunementBy?: AttunementBy };
  perso: { classes: readonly string[]; lanceur: boolean; listes: readonly string[]; pratiqueLaMagie?: boolean };
  /** Les listes de sorts (clés de classe) où figure le sort. */
  listesDuSort: readonly string[];
  /** Ce qui reste de chaque ressource de l'objet, par sa clé dans la fiche (`charges`). */
  restantes: Readonly<Record<string, number>>;
  amount?: number;
}): RefusDuLancerDObjet | null {
  if (p.objet.requiresAttunement && !p.objet.attuned) return "attunement_required";
  if (p.objet.requiresAttunement && !harmonisationPermise(p.objet.attunementBy, p.perso)) return "attunement_not_allowed";
  if (p.lancer.spell === SORT_INSCRIT) return "no_spell_inscribed";
  if (p.lancer.surLaListe && p.perso.pratiqueLaMagie === undefined && !p.listesDuSort.some((l) => p.perso.listes.includes(l))) return "not_on_class_list";
  for (const c of chargesDuLancer(p.lancer, p.amount)) if ((p.restantes[c.key] ?? 0) < c.amount) return "no_charges";
  return null;
}

/** Le coût lisible d'un lancer (« 3 charges », « usage unique », « 1 par aube »), pour la fiche et le livre de sorts. */
export function coutLisible(l: Pick<LancerDObjet, "charges" | "consomme" | "amountMax">, ressources: readonly Pick<RuleResource, "key" | "max" | "recharge">[]): string {
  if (l.consomme) return "usage unique";
  const parts = l.charges.map((c) => {
    const r = ressources.find((x) => x.key === c.key);
    if (r && r.recharge === "dawn" && r.max.op === "num" && r.max.value === 1) return "1 par aube";
    if (l.amountMax) return `${vaut(c.amount, { amount: 1 })} charge et plus`;
    const n = vaut(c.amount, { amount: 1 });
    return `${n} charge${n > 1 ? "s" : ""}`;
  });
  return parts.length > 0 ? parts.join(", ") : "sans coût";
}

const CLASSES_SRD = ["barbarian", "bard", "cleric", "druid", "fighter", "monk", "paladin", "ranger", "rogue", "sorcerer", "warlock", "wizard"];

/**
 * La restriction d'harmonisation que le moteur sait juger, lue dans le `limited-to` du SRD : « Spellcaster », ou
 * une liste de classes (« Druid, Sorcerer, Warlock, or Wizard »). Le reste (« Dwarf or a Creature Attuned to… »)
 * reste du texte : `null`. Lu par l'import.
 */
export function attunementByFromSrd(limitedTo: string | undefined): AttunementBy | null {
  if (!limitedTo) return null;
  if (/^\s*spellcaster\s*$/i.test(limitedTo)) return { spellcaster: true };
  const noms = limitedTo
    .split(/,|\bor\b/i)
    .map((n) => n.trim().toLowerCase())
    .filter((n) => n !== "");
  if (noms.length === 0 || !noms.every((n) => CLASSES_SRD.includes(n))) return null;
  return { classes: noms };
}

const CLASSES_FR: Record<string, string> = {
  barbare: "barbarian", barde: "bard", clerc: "cleric", druide: "druid", guerrier: "fighter", moine: "monk",
  paladin: "paladin", "rôdeur": "ranger", rodeur: "ranger", roublard: "rogue", ensorceleur: "sorcerer",
  occultiste: "warlock", magicien: "wizard",
};

/**
 * La même lecture pour une restriction saisie en français dans une fiche personnelle (« druide ou rôdeur »,
 * « lanceur de sorts »). Le reste (« créature bonne ») reste du texte : `null`. Lu par la conversion V4-59.
 */
export function attunementByDuTexteFr(texte: string | undefined): AttunementBy | null {
  if (!texte) return null;
  if (/^\s*(un\s+)?lanceur de sorts\s*$/i.test(texte)) return { spellcaster: true };
  const noms = texte
    .split(/,|\bou\b/i)
    .map((n) => n.trim().toLowerCase())
    .filter((n) => n !== "");
  const classes = noms.map((n) => CLASSES_FR[n]).filter((c): c is string => c !== undefined);
  if (classes.length === 0 || classes.length !== noms.length) return null;
  return { classes };
}

/** V4-102 : un consommable, pour son coût comme pour sa valeur : une potion, ou un objet que son propre usage consume. */
export function estConsommable(categorie: string | null | undefined, activation: ActivationBlockData | null, itemKey: string): boolean {
  return /potion/i.test(categorie ?? "") || (activation ? lancersDeLObjet(activation, { itemKey }).some((l) => l.consomme) : false);
}
