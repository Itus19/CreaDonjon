import { z } from "zod";
import type { FormulaNode } from "../formula/ast";
import type { EffectsBlockData, SpellCastingBlockData, SpellSchool } from "../schemas/rule-blocks/spellBlocks";
import { TAILLE_DE_ZONE_MAX, type DurableEffect } from "../schemas/rule-blocks/effectVocabulary";
import { seTransmute } from "../economie/transmuter";
import type { NatureMagique } from "../schemas/rule-blocks/magicBlocks";
import { SPELL_DAMAGE_TYPES } from "../schemas/rule-blocks/spellBlocks";
import { CIELS } from "../weather/cielAppele";
import type { Ability } from "./abilities";
import type { CompetenceDuJeu, LecteurDeCompetences } from "./competences";
import { FOND_DE_LA_CARACTERISTIQUE } from "./competences";
import { CLES_DE_POUVOIR, coutDeLaPoussee, coutDeLEtat, des, ETATS_MAGIQUES, niveauDuCout, ORDRES_MAGIQUES, pousser, pouvoirDe, type Besoin, type Pouvoir, type ReglagesDuPouvoir, type Verbe } from "./pouvoirsMagiques";
import { halfOf } from "./spellForm";
import type { EffectNode } from "./triggers";

/**
 * V5-31 (`specs/regles-sans-classes.md` §7.2 à §7.4) — composer un sort : une
 * intention × un élément (ou deux) × des réglages donnent une fiche de sort
 * ordinaire (`spell_casting` et `effects`), que joue l'exécuteur unique, et un
 * coût en points. Rien n'est inventé : ce que la table fermée des pouvoirs ne
 * sait pas dire se refuse avec sa raison. Module PUR.
 */

// --- ce qu'on demande --------------------------------------------------------

const zCle = z.string().min(1).max(120);
export const PORTEES = ["near", "far", "horizon"] as const;
export const DUREES = ["instant", "minute", "hour", "day", "permanent"] as const;
export const zComposition = z
  .object({
    intention: zCle,
    /** Un élément, ou deux différents : un mélange. */
    elements: z.array(zCle).min(1).max(2).refine((e) => new Set(e).size === e.length, { message: "Deux fois le même élément." }),
    pouvoir: z.enum(CLES_DE_POUVOIR),
    /** La force, en tranches de 2d6. */
    tranches: z.number().int().min(1).max(100).optional(),
    type: z.enum(SPELL_DAMAGE_TYPES).optional(),
    etat: z.enum(ETATS_MAGIQUES).optional(),
    metres: z.number().int().min(1).max(60).optional(),
    niveau: z.number().int().min(1).max(9).optional(),
    ordre: z.enum(ORDRES_MAGIQUES).optional(),
    annees: z.number().int().min(1).max(1000).optional(),
    /** Combien de rounds défaire ; un seul se peut, et le refus se dit. */
    rounds: z.number().int().min(1).max(100).optional(),
    matiere: z.object({ de: zCle, vers: zCle }).strict().optional(),
    livres: z.number().int().min(1).max(10_000).optional(),
    ciel: z.enum(CIELS).optional(),
    /** Soi, ce qu'on touche, ou un nombre de créatures à vue. */
    cible: z.union([z.enum(["self", "touch"]), z.number().int().min(1).max(64)]).default(1),
    zone: z.object({ forme: z.enum(["cone", "line", "sphere"]), taille: z.number().positive().max(TAILLE_DE_ZONE_MAX) }).strict().optional(),
    portee: z.enum(PORTEES).default("near"),
    duree: z.enum(DUREES).default("instant"),
    /** Comment on y échappe : une sauvegarde, un jet d'attaque, ou rien du tout. */
    jet: z.enum(["save", "attack", "sure"]).default("save"),
    vitesse: z.enum(["action", "bonus_action", "reaction"]).default("action"),
  })
  .strict();
export type Composition = z.infer<typeof zComposition>;

// --- ce que ça coûte ---------------------------------------------------------

/** Au-delà d'une taille de départ, chaque doublement compte ; un doublement entamé se paie. */
const doublements = (n: number, depart: number): number => Math.max(0, Math.ceil(Math.log2(n / depart) - 1e-9));
export const COUT_DE_LA_PORTEE: Readonly<Record<Composition["portee"], number>> = { near: 0, far: 1, horizon: 2 };
export const COUT_DE_LA_DUREE: Readonly<Record<Composition["duree"], number>> = { instant: 0, minute: 1, hour: 2, day: 3, permanent: 6 };
/** Le cône et la ligne partent de 5 m et ne coûtent rien ; le rayon part de 6 m et coûte 1. */
const ZONE = { cone: { taille: 5, cout: 0 }, line: { taille: 5, cout: 0 }, sphere: { taille: 6, cout: 1 } } as const;
const coutDeLaZone = (z: NonNullable<Composition["zone"]>): number => ZONE[z.forme].cout + 2 * doublements(z.taille, ZONE[z.forme].taille);

export type Poste = "force" | "etat" | "poussee" | "cible" | "zone" | "portee" | "duree" | "garantie" | "vitesse";

// --- ce qu'on refuse ---------------------------------------------------------

export type RefusDeComposer =
  | { raison: "intention_inconnue" | "element_inconnu"; cle: string }
  /** Ce pouvoir n'est pas de cette intention. */
  | { raison: "hors_de_l_intention" }
  /** Cet élément, ou ce mélange, ne fait pas cela. */
  | { raison: "hors_de_l_element" }
  | { raison: "ne_se_melent_pas" }
  /** Le monde ne sait pas encore le jouer (§7.6) ; `ticket`, ce qui l'ouvrira. */
  | { raison: "brique_absente"; ticket: string }
  | { raison: "il_manque"; quoi: Besoin }
  | { raison: "type_etranger" | "etat_etranger" | "sans_degats" }
  /** Le temps ne se remonte que d'un round. */
  | { raison: "trop_loin" }
  | { raison: "matiere_interdite" }
  | { raison: "sans_duree" | "duree_inutile" | "zone_impossible" | "cible_impossible" | "jet_impossible" };

export interface SortCompose {
  casting: SpellCastingBlockData;
  effects: EffectsBlockData;
  cout: number;
  /** Le coût poste par poste, sans les postes nuls ; leur somme peut passer sous le minimum de 1. */
  postes: { poste: Poste; points: number }[];
  /** Les compétences engagées : la plus faible fait le plafond. */
  competences: string[];
  melange?: { key: string; name: string };
}

const ECOLE: Readonly<Record<Verbe, SpellSchool>> = { harm: "Evocation", heal: "Abjuration", protect: "Abjuration", hinder: "Conjuration", move: "Conjuration", perceive: "Divination", deceive: "Illusion", compel: "Enchantment", transform: "Transmutation", create: "Evocation", undo: "Abjuration", strengthen: "Transmutation" };
const DISTANCE: Readonly<Record<Exclude<Composition["portee"], "horizon">, number>> = { near: 45, far: 500 };
const DD: FormulaNode = { op: "ref", name: "spell_save_dc" };
const ATTAQUE: FormulaNode = { op: "ref", name: "spell_attack_bonus" };
/** La sauvegarde du SRD qui parle pour une compétence de fond : la première qui s'y rabat. */
const sauvegardeDe = (n: NatureMagique): Ability => (["dex", "con", "str", "wis"] as const).find((a) => FOND_DE_LA_CARACTERISTIQUE[a] === n.save)!;

/** Ce que composer lit d'un jeu de règles : le catalogue entier au serveur, celui de l'atelier à l'écran. */
export type CatalogueMagique = readonly Pick<CompetenceDuJeu, "key" | "name" | "magic">[];

interface Lu {
  intention: CatalogueMagique[number];
  elements: CatalogueMagique[number][];
  pouvoir: Pouvoir;
  nature: NatureMagique;
  melange?: { key: string; name: string };
}

/** Ce que deux éléments font ensemble, écrit sur l'un ou sur l'autre ; `null` : rien. */
export function melangeDe(catalogue: CatalogueMagique, a: string, b: string) {
  const de = (x: string, y: string) => {
    const m = catalogue.find((c) => c.key === x)?.magic;
    return m?.kind === "element" ? m.mixes?.find((k) => k.with === y) : undefined;
  };
  return de(a, b) ?? de(b, a) ?? null;
}

function lire(catalogue: CatalogueMagique, c: Composition): Lu | RefusDeComposer {
  const intention = catalogue.find((x) => x.key === c.intention);
  if (intention?.magic?.kind !== "intention") return { raison: "intention_inconnue", cle: c.intention };
  const elements: CatalogueMagique[number][] = [];
  for (const cle of c.elements) {
    const e = catalogue.find((x) => x.key === cle);
    if (e?.magic?.kind !== "element") return { raison: "element_inconnu", cle };
    elements.push(e);
  }
  const pouvoir = pouvoirDe(c.pouvoir);
  if (pouvoir.verbe !== intention.magic.verb) return { raison: "hors_de_l_intention" };
  const seul = elements[0]!.magic;
  const melange = c.elements.length === 2 ? melangeDe(catalogue, c.elements[0]!, c.elements[1]!) : null;
  if (c.elements.length === 2 && !melange) return { raison: "ne_se_melent_pas" };
  const nature: NatureMagique | null = melange ?? (seul?.kind === "element" ? seul : null);
  if (!nature) return { raison: "element_inconnu", cle: c.elements[0]! };
  if (!nature.opens.includes(c.pouvoir)) return { raison: "hors_de_l_element" };
  // En dernier : on dit d'abord ce qui ne se peut pas du tout, puis ce que le monde ne sait pas encore jouer.
  if (pouvoir.manque) return { raison: "brique_absente", ticket: pouvoir.manque };
  return { intention, elements, pouvoir, nature, ...(melange ? { melange: { key: melange.key, name: melange.name } } : {}) };
}

/** Un coup peut porter en plus un état ou une poussée ; un état qui se tient demande alors une durée. */
const tientDansLeTemps = (c: Composition, p: Pouvoir): boolean => p.dure === true || (c.pouvoir === "damage" && c.etat !== undefined);

function verifier(c: Composition, { pouvoir: p, nature: n }: Lu): RefusDeComposer | null {
  const type = c.type ?? n.damage[0];
  const manque = p.besoins?.find((b) => (b === "type" ? type === undefined : c[b] === undefined));
  if (manque) return manque === "type" ? { raison: "sans_degats" } : { raison: "il_manque", quoi: manque };
  if (c.type && !n.damage.includes(c.type)) return { raison: "type_etranger" };
  if (c.etat && !n.conditions?.includes(c.etat)) return { raison: "etat_etranger" };
  if (c.pouvoir === "rewind" && (c.rounds ?? 1) > 1) return { raison: "trop_loin" };
  if (c.pouvoir === "transmute" && !seTransmute(c.matiere!)) return { raison: "matiere_interdite" };
  const tenu = tientDansLeTemps(c, p);
  // On tombe d'un coup : À terre est le seul état qui se passe de durée.
  const tombe = tenu && c.etat === "prone";
  if (tenu && c.duree === "instant" && !tombe) return { raison: "sans_duree" };
  if ((!tenu || tombe) && c.duree !== "instant") return { raison: "duree_inutile" };
  if ((p.sur === "soi" || p.sur === "point") && (c.zone || typeof c.cible !== "number" || c.cible > 1)) return { raison: "cible_impossible" };
  if (c.zone && c.cible !== 1) return { raison: "zone_impossible" };
  if (p.sur === "oppose" && c.cible === "self") return { raison: "cible_impossible" };
  if (c.jet !== "save" && (p.sur !== "oppose" || (c.jet === "attack" && c.zone))) return { raison: "jet_impossible" };
  return null;
}

function compter(c: Composition, p: Pouvoir, r: ReglagesDuPouvoir): SortCompose["postes"] {
  const enPlus = c.pouvoir === "damage";
  const dePlus = c.jet === "sure" ? 1 : 0;
  const postes: { poste: Poste; points: number }[] = [
    { poste: "force", points: p.cout(r) },
    { poste: "etat", points: enPlus && c.etat ? coutDeLEtat(c.etat) : 0 },
    { poste: "poussee", points: enPlus && c.metres ? coutDeLaPoussee(c.metres) : 0 },
    // Ce qui ne se fait que sur soi ne coûte pas moins d'y rester.
    { poste: "cible", points: typeof c.cible === "number" ? doublements(c.cible, 1) : -1 },
    { poste: "zone", points: c.zone ? coutDeLaZone(c.zone) : 0 },
    { poste: "portee", points: typeof c.cible === "number" && p.sur !== "soi" ? COUT_DE_LA_PORTEE[c.portee] : 0 },
    { poste: "duree", points: COUT_DE_LA_DUREE[c.duree] },
    { poste: "garantie", points: dePlus },
    { poste: "vitesse", points: c.vitesse === "action" ? 0 : 1 },
  ];
  return postes.filter((x) => x.points !== 0);
}

const EFFET = "compose";
const dureeDeLEffet = (d: Composition["duree"]): DurableEffect["duration"] => (d === "permanent" ? { unit: "permanent" } : d === "instant" ? { unit: "until_turn_end", whose: "bearer", which: "next" } : { unit: d, amount: 1 });

function charge(c: Composition, l: Lu, r: ReglagesDuPouvoir, nom: string): EffectsBlockData {
  const { pouvoir: p, nature: n } = l;
  const pose = p.pose(r);
  const sauvegarde = p.volonte ? "wis" : sauvegardeDe(n);
  const tenus: DurableEffect[] = [];
  const effets: EffectNode[] = [...(pose.effets ?? [])];
  const tenir = (d: NonNullable<typeof pose.dure>) => {
    // On ne reste pas « à terre » le temps d'un sort : on tombe, et l'on se relève en payant son déplacement.
    if (d.conditions.length === 1 && d.conditions[0] === "prone") return void effets.push({ action: "apply_condition", who: "target", key: "prone" });
    // Un état lourd ou pire se combat à chaque tour quand il ne tient que par la concentration.
    const seCombat = p.sur === "oppose" && c.duree === "minute" && (p.seCombat === true || (c.etat !== undefined && coutDeLEtat(c.etat) > 1));
    tenus.push({ id: EFFET, label: { fr: nom }, ...d, ends_on: d.ends_on ?? [], duration: dureeDeLEffet(c.duree), concentration: c.duree === "minute", token: null, ...(seCombat ? { repeat_save: { ability: sauvegarde, dc: DD } } : {}) } as DurableEffect);
    effets.push({ action: "apply_effect", who: "target", effect: EFFET });
  };
  if (pose.dure) tenir(pose.dure);
  if (c.pouvoir === "damage") {
    if (c.etat) tenir({ conditions: [c.etat], modifiers: [] });
    if (c.metres) effets.push(pousser(c.metres, "away"));
  }
  const surSoi = p.sur === "soi" || c.cible === "self";
  const enJeu: EffectNode[] =
    p.sur !== "oppose" || c.jet === "sure"
      ? surSoi ? effets.map((e) => ("who" in e && e.who === "target" ? { ...e, who: "self" } : e)) : effets
      : c.jet === "attack"
        ? [{ action: "attack", who: "target", reach: c.cible === "touch" ? "melee" : "ranged", source: "spell", bonus: ATTAQUE, on_hit: effets }]
        : [{ action: "saving_throw", who: "target", ability: sauvegarde, dc: DD, on_fail: effets, ...(c.pouvoir === "damage" ? { on_pass: [{ action: "deal_damage", who: "target", amount: halfOf(des(r.tranches)), damage_type: r.type! }] } : {}) }];
  return {
    targets: { kind: surSoi ? "self" : p.sur === "point" ? "point" : "creature", ...(typeof c.cible === "number" && c.cible > 1 ? { count: { op: "num", value: c.cible } } : {}) },
    effects: enJeu,
    durable_effects: tenus,
    variants: null,
  };
}

function incantation(c: Composition, l: Lu, cout: number): SpellCastingBlockData {
  const surSoi = l.pouvoir.sur === "soi" || c.cible === "self";
  // Un cône ou une ligne part de soi ; un rayon, du point qu'on désigne.
  const deSoi = c.zone !== undefined && c.zone.forme !== "sphere";
  return {
    level: niveauDuCout(cout),
    school: ECOLE[l.pouvoir.verbe],
    classes: [],
    casting_time: { unit: c.vitesse, amount: 1 },
    range: surSoi || deSoi ? { kind: "self" } : c.cible === "touch" ? { kind: "touch" } : c.portee === "horizon" ? { kind: "sight" } : { kind: "distance", value: DISTANCE[c.portee], unit: "m" },
    ...(c.zone ? { area: { shape: c.zone.forme, size: c.zone.taille, origin: deSoi ? ("self" as const) : ("point" as const) } } : {}),
    duration: c.duree === "instant" ? { unit: "instantaneous" } : c.duree === "permanent" ? { unit: "until_dispelled" } : { unit: c.duree, amount: 1 },
    concentration: c.duree === "minute",
    components: ["V", "S"],
    ritual: false,
    recipe: { cost: cout, skills: [c.intention, ...c.elements] },
  };
}

/** Le sort que donne cette composition, ou pourquoi elle ne se peut pas. `nom` : ce que porte qui est sous son effet. */
export function composer(catalogue: CatalogueMagique, c: Composition, nom: string): { ok: true; sort: SortCompose } | { ok: false; refus: RefusDeComposer } {
  const l = lire(catalogue, c);
  if ("raison" in l) return { ok: false, refus: l };
  const refus = verifier(c, l);
  if (refus) return { ok: false, refus };
  const type = c.type ?? l.nature.damage[0];
  const r: ReglagesDuPouvoir = { tranches: c.tranches ?? 1, metres: c.metres ?? 0, niveau: c.niveau ?? 1, ordre: c.ordre ?? "halt", annees: c.annees ?? 1, matiere: c.matiere ?? { de: "", vers: "" }, livres: c.livres ?? 1, ciel: c.ciel ?? "rain", dd: DD, ...(type ? { type } : {}), ...(c.etat ? { etat: c.etat } : {}) };
  const postes = compter(c, l.pouvoir, r);
  const cout = Math.max(1, postes.reduce((n, x) => n + x.points, 0));
  return { ok: true, sort: { casting: incantation(c, l, cout), effects: charge(c, l, r, nom), cout, postes, competences: [c.intention, ...c.elements], ...(l.melange ? { melange: l.melange } : {}) } };
}

/** Un mélange reste caché tant qu'on ne l'a pas essayé : l'atelier dit « on ne sait pas », jamais ce qu'il donnerait. */
export const melangeCache = (s: Pick<SortCompose, "melange">, essayes: readonly string[]): boolean => s.melange !== undefined && !essayes.includes(s.melange.key);

// --- le plafond, forcer (§7.4) -----------------------------------------------

/** Le plafond d'un sort : le niveau propre de la plus faible des compétences engagées. */
export const plafondDuSort = (l: Pick<LecteurDeCompetences, "propres">, competences: readonly string[]): number => Math.min(...competences.map((k) => l.propres[k] ?? 0));

/** On force jusqu'à cinq points au-dessus de son plafond. */
export const FORCER_AU_PLUS = 5;
export type Effort = { geste: "libre" } | { geste: "forcer"; de: number; dd: number } | { geste: "refus"; de: number };
/** Ce que ce coût demande à qui a ce plafond : rien, un jet de Volonté contre 10 + le coût, ou c'est trop. */
export function effortDuSort(cout: number, plafond: number): Effort {
  const de = cout - plafond;
  if (de <= 0) return { geste: "libre" };
  return de > FORCER_AU_PLUS ? { geste: "refus", de } : { geste: "forcer", de, dd: 10 + cout };
}

/** Un état que laisse le contrecoup tient une minute au plus, et se combat à chaque tour (Volonté, 10 + le dépassement). */
const secouer = (etat: string, de: number): DurableEffect => ({ id: `contrecoup-${etat}`, label: { fr: "Contrecoup" }, conditions: [etat], modifiers: [], ends_on: [], duration: { unit: "minute", amount: 1 }, concentration: false, token: null, repeat_save: { ability: "wis", dc: { op: "num", value: 10 + de } } }) as DurableEffect;

/** Le contrecoup de ce ruleset, avec le dépassement que lisent ses formules ; `null` : il n'en a pas. */
export function contrecoup(catalogue: CatalogueMagique, de: number): { effects: EffectNode[]; durable: DurableEffect[]; refs: Record<string, number> } | null {
  const puits = catalogue.map((c) => c.magic).find((m) => m?.kind === "well");
  if (puits?.kind !== "well" || puits.backlash.action !== "roll_table") return null;
  const overcast = Math.max(1, de);
  const durable = new Map<string, DurableEffect>();
  const tenir = (e: EffectNode): EffectNode => {
    // À terre se quitte en se relevant ; tout autre état a besoin d'une fin.
    if (e.action !== "apply_condition" || e.key === "prone") return e;
    const etat = secouer(e.key, overcast);
    durable.set(etat.id, etat);
    return { action: "apply_effect", who: e.who, effect: etat.id };
  };
  const table = { ...puits.backlash, entries: puits.backlash.entries.map((l) => ({ ...l, effects: l.effects.map(tenir) })) };
  return { effects: [table], durable: [...durable.values()], refs: { overcast } };
}
