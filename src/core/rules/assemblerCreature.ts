import type { SeededRng } from "../dice/rng";
import type { FormulaNode } from "../formula/ast";
import { evaluate } from "../formula/evaluate";
import type { ActionEntry, ActionsBlockData, LegendaryActionsBlockData, StatBlockBlockData, TraitsBlockData } from "../schemas/rule-blocks";
import type { CreatureActionCost, CreatureActionPlay } from "../schemas/rule-blocks/creatureBlocks";
import type { CreatureTemplateBlockData } from "../schemas/rule-blocks/creatureTemplate";
import { nommer, type Langue } from "../worldgen/langue";
import { actionDeFiche, idDeCreature, jeuDe } from "./actionDeCreature";
import { attaquesDeLaFiche } from "./multiattaque";
import { DAMAGE_TYPE_LABELS_FR, degatsDeFormule, formuleDeDegats, moyenneDegats } from "./npcRolls";
import { abilityModifier } from "./combat";
import { monsterSaveBonus } from "./targeting";
import { TAILLES, TAILLES_FR, tailleDe } from "./tailles";
import type { EffectNode } from "./triggers";
import { SPEED_MODES } from "./vitessesCreature";

/**
 * V5-44 (`specs/regles-sans-classes.md` §9) — l'assembleur : une créature est une
 * base (un bloc du ruleset), au plus un gabarit et quelques traits d'élite. Les
 * nombres viennent tous des fiches (règle 8) ; ce module les applique.
 *
 * Rien n'est stocké d'une créature assemblée (règle 16) : sa **clé** est sa
 * recette (`wolf--gabarit-ancien--elite-enflamme`), et son bloc se refait à
 * chaque lecture. Module PUR ; le hasard est passé en paramètre.
 */

export interface FicheDAssemblage extends CreatureTemplateBlockData {
  key: string;
  name: string;
  /** Ce qu'on en voit au premier regard : la première phrase de sa fiche. */
  vue?: string;
  /** Ce que la fiche ajoute à la créature, dans les blocs communs. */
  traits?: TraitsBlockData["traits"];
  actions?: ActionEntry[];
  legendary?: LegendaryActionsBlockData;
}

export interface CreatureEnBlocs {
  bloc: StatBlockBlockData;
  actions?: ActionsBlockData;
  traits?: TraitsBlockData;
  legendaires?: LegendaryActionsBlockData;
}

// --- La clé, qui est la recette ---------------------------------------------

const COLLE = "--";
/** Un gabarit et trois traits : au-delà, la clé n'est pas la nôtre. */
export const PIECES_AU_PLUS = 4;

export const cleDAssemblage = (base: string, pieces: readonly string[]): string => [base, ...pieces].join(COLLE);

/** La base et les pièces d'une clé assemblée ; `null` pour une clé ordinaire. */
export function lireLaCleDAssemblage(cle: string): { base: string; pieces: string[] } | null {
  const [base, ...pieces] = cle.split(COLLE);
  if (!base || pieces.length === 0 || pieces.length > PIECES_AU_PLUS || pieces.some((p) => p === "") || new Set(pieces).size !== pieces.length) return null;
  return { base, pieces };
}

// --- Les nombres de la base, pour les formules des fiches --------------------

export const CRANS_DE_PUISSANCE: readonly number[] = [0, 0.125, 0.25, 0.5, ...Array.from({ length: 30 }, (_, i) => i + 1)];
/** Les PX du SRD par facteur de puissance, dans l'ordre des crans. */
export const PX: readonly number[] = [
  10, 25, 50, 100, 200, 450, 700, 1100, 1800, 2300, 2900, 3900, 5000, 5900, 7200, 8400, 10000, 11500, 13000, 15000, 18000, 20000, 22000, 25000, 33000, 41000, 50000, 62000, 75000, 90000, 105000, 120000, 135000, 155000,
];
const cranDe = (fp: number): number => Math.max(0, CRANS_DE_PUISSANCE.findLastIndex((c) => c <= fp));

const SANS_TIRAGE = { nextInt: () => 0 };
type Nombres = Readonly<Record<string, FormulaNode>>;
const num = (value: number): FormulaNode => ({ op: "num", value });

function nombresDe(bloc: StatBlockBlockData): Record<string, FormulaNode> {
  const mods = Object.fromEntries(Object.entries(bloc.abilities).map(([a, v]) => [`${a}.mod`, num(abilityModifier(v))]));
  return { ...mods, tier: num(Math.min(4, 1 + Math.floor(bloc.challenge_rating / 5))), prof: num(bloc.proficiency_bonus), cr: num(bloc.challenge_rating), hp: num(bloc.hit_points) };
}

/** La formule avec les nombres de la créature : il n'y reste que des dés et des nombres. */
function chiffrer(f: FormulaNode, n: Nombres): FormulaNode {
  switch (f.op) {
    case "num":
      return f;
    case "ref": {
      const v = n[f.name];
      if (!v) throw new Error(`Nombre inconnu dans une fiche de créature : ${f.name}`);
      return v;
    }
    case "dice": {
      const cote = (c: number | FormulaNode) => (typeof c === "number" ? c : Math.max(1, Math.floor(evaluate(chiffrer(c, n), {}, SANS_TIRAGE, "average").value)));
      return { ...f, count: cote(f.count), faces: cote(f.faces) };
    }
    default: {
      const g = { ...f, args: f.args.map((a) => chiffrer(a, n)) } as FormulaNode;
      return "args" in g && g.args.every((a) => a.op === "num") ? num(evaluate(g, {}, SANS_TIRAGE, "average").value) : g;
    }
  }
}

const estFormule = (x: object): x is FormulaNode => "op" in x && ["num", "ref", "dice", "add", "sub", "mul", "div", "min", "max", "floor", "ceil", "round"].includes(String(x.op));

/** « 10 (3d6) », « 13 » : comme le SRD écrit un nombre. */
export function enTexte(f: FormulaNode): string {
  const d = degatsDeFormule(f, "");
  if (!d) return "";
  if (d.count === 0) return String(d.bonus);
  const bonus = d.bonus === 0 ? "" : d.bonus > 0 ? ` + ${d.bonus}` : ` − ${-d.bonus}`;
  return `${Math.floor((d.count * (d.faces + 1)) / 2 + d.bonus)} (${d.count}d${d.faces}${bonus})`;
}

/** Une pièce de fiche avec ses nombres : les formules se chiffrent, « {burn} » se lit dans les textes. */
function remplir<T>(x: T, n: Nombres): T {
  if (typeof x === "string") return x.replace(/\{([a-z][a-z0-9_.]*)\}/g, (m, k: string) => (n[k] ? enTexte(n[k]) : m)) as T;
  if (Array.isArray(x)) return x.map((y) => remplir(y, n)) as T;
  if (x === null || typeof x !== "object") return x;
  if (estFormule(x)) return chiffrer(x, n) as T;
  return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, remplir(v, n)])) as T;
}

// --- Les attaques et les sauvegardes -----------------------------------------

export const signe = (v: number): string => (v < 0 ? `−${-v}` : `+${v}`);

function avecDd(e: EffectNode, plus: number): EffectNode {
  return plus !== 0 && e.action === "saving_throw" && e.dc.op === "num" ? { ...e, dc: num(e.dc.value + plus) } : e;
}

/** Les dés d'une formule, multipliés, où qu'ils soient : la moitié sur une réussite reste la moitié des mêmes dés. */
const plusDeDes = (f: FormulaNode, mult: number): FormulaNode =>
  f.op === "dice" && typeof f.count === "number" ? { ...f, count: Math.round(f.count * mult) } : "args" in f ? ({ ...f, args: f.args.map((a) => plusDeDes(a, mult)) } as FormulaNode) : f;
/** Les dés d'une zone, dans toutes les branches d'une sauvegarde. */
function desDeZone(e: EffectNode, mult: number): EffectNode {
  if (e.action !== "saving_throw" || mult === 1) return e;
  const branche = (xs: EffectNode[]) => xs.map((x): EffectNode => (x.action === "deal_damage" ? { ...x, amount: plusDeDes(x.amount, mult) } : x));
  return { ...e, ...(e.on_fail ? { on_fail: branche(e.on_fail) } : {}), ...(e.on_pass ? { on_pass: branche(e.on_pass) } : {}) };
}
const desDuTexte = (texte: string, mult: number): string =>
  texte.replace(/\d+ \((\d+)d(\d+)(?:\s*([+\-−])\s*(\d+))?\)/g, (_, c: string, faces: string, s?: string, v?: string) => enTexte(formuleDeDegats({ count: Math.round(Number(c) * mult), faces: Number(faces), bonus: (s && s !== "+" ? -1 : 1) * Number(v ?? 0), type: "" })));

/** L'action de la base telle que la pièce la change. Une action que le moteur ne sait pas lire garde son texte. */
function actionChangee(a: ActionEntry, voisines: readonly ActionEntry[], f: FicheDAssemblage, n: Nombres, cost: CreatureActionCost): ActionEntry {
  const play = jeuDe(actionDeFiche(a), voisines, cost);
  const attaque = f.attack ?? 0;
  const degats = f.damage ?? 0;
  const dd = f.save_dc ?? 0;
  const enPlus = (f.extra_damage ?? []).map((d) => ({ dice: chiffrer(d.dice, n), type: d.type }));
  let texte = a.description;
  let touche = false;
  const zone = f.save_damage && play.effects?.some((e) => e.action === "saving_throw") && !play.effects.some((e) => e.action === "attack") ? f.save_damage : 1;
  if (zone !== 1) texte = desDuTexte(texte, zone);
  const effects = play.effects?.map((e): EffectNode => {
    if (e.action !== "attack" || e.bonus.op !== "num") return avecDd(desDeZone(e, zone), dd);
    touche = true;
    let premier = true;
    const on_hit = (e.on_hit ?? []).map((h): EffectNode => {
      const d = premier && degats !== 0 && h.action === "deal_damage" ? degatsDeFormule(h.amount, "") : null;
      if (!d || h.action !== "deal_damage") return avecDd(h, dd);
      premier = false;
      return { ...h, amount: formuleDeDegats({ ...d, bonus: d.bonus + degats }) };
    });
    return {
      ...e,
      bonus: num(e.bonus.value + attaque),
      on_hit: [...on_hit, ...enPlus.map((d): EffectNode => ({ action: "deal_damage", who: "target", amount: d.dice, damage_type: d.type })), ...(f.on_hit ?? []).map((x) => remplir(x, n))],
    };
  });
  if (dd !== 0) texte = texte.replace(/\b(DD|DC) (\d+)/g, (_, m: string, v: string) => `${m} ${Number(v) + dd}`);
  if (touche) {
    if (attaque !== 0) texte = texte.replace(/((?:corps à corps|distance|attack roll)\s*:?\s*)([+\-−])\s*(\d+)/i, (_, tete: string, s: string, v: string) => tete + signe((s === "+" ? 1 : -1) * Number(v) + attaque));
    if (degats !== 0)
      texte = texte.replace(/\d+ \((\d+)d(\d+)(?:\s*([+\-−])\s*(\d+))?\)/, (_, c: string, faces: string, s?: string, v?: string) =>
        enTexte(formuleDeDegats({ count: Number(c), faces: Number(faces), bonus: (s && s !== "+" ? -1 : 1) * Number(v ?? 0) + degats, type: "" })),
      );
    if (enPlus.length > 0) texte = `${texte.trimEnd()} En plus : ${enPlus.map((d) => `${enTexte(d.dice)} dégâts ${DAMAGE_TYPE_LABELS_FR[d.type] ?? d.type}`).join(" et ")}.`;
  }
  // Rien ne change à cette action : elle garde ses mots et ses briques, au caractère près.
  if (!touche && texte === a.description) return a;
  return {
    ...a,
    description: texte,
    play: { ...play, ...(effects ? { effects } : {}) },
    ...(a.attack_bonus !== undefined ? { attack_bonus: a.attack_bonus + attaque } : {}),
    ...(a.damage ? { damage: a.damage.map((d, i) => (i === 0 && degats !== 0 ? { ...d, dice: decalee(d.dice, degats) } : d)) } : {}),
  };
}

function decalee(f: FormulaNode, plus: number): FormulaNode {
  const d = degatsDeFormule(f, "");
  return d ? formuleDeDegats({ ...d, bonus: d.bonus + plus }) : { op: "add", args: [f, num(plus)] };
}

/** Une attaque de plus : un pas de plus à la première des attaques de chaque variante, ou une multiattaque de sa meilleure attaque. */
function uneAttaqueDePlus(actions: ActionEntry[]): ActionEntry[] {
  const lues = actions.map((a) => ({ a, play: jeuDe(actionDeFiche(a), actions) }));
  const multi = lues.find((l) => l.play.multiattack);
  if (multi?.play.multiattack) {
    const m = multi.play.multiattack;
    const play: CreatureActionPlay = { ...multi.play, multiattack: { ...m, options: m.options.map((o) => ({ steps: o.steps.map((s, i) => (i === 0 ? { ...s, count: Math.min(12, s.count + 1) } : s)) })) } };
    return actions.map((a) => (a === multi.a ? { ...a, description: `${a.description.trimEnd()} Elle porte une attaque de plus.`, play } : a));
  }
  const meilleure = [...attaquesDeLaFiche(actions.map(actionDeFiche)).attaques].sort((a, b) => moyenneDegats(b) - moyenneDegats(a))[0];
  const source = meilleure && actions.find((a) => a.name === meilleure.name);
  if (!source) return actions;
  const id = source.id ?? idDeCreature(source.name);
  return [
    { id: "multiattack", name: "Attaques multiples", description: `La créature porte deux attaques : ${source.name}.`, play: { cost: "action", multiattack: { options: [{ steps: [{ attacks: [id], count: 2 }] }] } } },
    ...actions.map((a) => (a === source ? { ...a, id } : a)),
  ];
}

// --- Le bloc -------------------------------------------------------------------

const sansDoublon = (xs: readonly string[]): string[] => [...new Map(xs.map((x) => [x.toLowerCase(), x])).values()];

function blocChange(b: StatBlockBlockData, f: FicheDAssemblage, n: Nombres): StatBlockBlockData {
  const pv = Math.max(1, Math.round(b.hit_points * (f.hit_points?.mult ?? 1)) + (f.hit_points?.add ? Math.floor(evaluate(chiffrer(f.hit_points.add, n), {}, SANS_TIRAGE, "average").value) : 0));
  const abilities = { ...b.abilities };
  for (const [a, plus] of Object.entries(f.abilities ?? {}) as [keyof typeof abilities, number][]) abilities[a] = Math.min(30, Math.max(1, abilities[a] + plus));
  const deplacees = f.saves || f.abilities ? (Object.keys(abilities) as (keyof typeof abilities)[]).map((a) => ({ ability: a, bonus: monsterSaveBonus(b, a) + abilityModifier(abilities[a]) - abilityModifier(b.abilities[a]) + (f.saves ?? 0) })) : null;

  const taille = tailleDe(b.size);
  const nouvelle = taille && f.size ? TAILLES[Math.min(TAILLES.length - 1, Math.max(0, TAILLES.indexOf(taille) + f.size))]! : null;
  const enAnglais = taille !== null && b.size.toLowerCase().includes(taille);

  const speed = { ...b.speed };
  for (const mode of SPEED_MODES) {
    const v = (speed[mode]?.value ?? 0) * (f.speed?.mult ?? 1);
    const gain = f.speed?.gains?.[mode]?.value ?? 0;
    // Au pas d'une case (1,5 m), comme toute vitesse du SRD.
    if (Math.max(v, gain) > 0) speed[mode] = { value: Math.max(Math.round(v / 1.5) * 1.5, gain), unit: "m" };
  }

  const immunites = sansDoublon([...(b.damage_immunities ?? []), ...(f.damage_immunities ?? [])]);
  const immune = new Set(immunites.map((x) => x.toLowerCase()));
  const resistances = sansDoublon([...(b.damage_resistances ?? []), ...(f.damage_resistances ?? [])]).filter((x) => !immune.has(x.toLowerCase()));
  const resiste = new Set((f.damage_resistances ?? []).map((x) => x.toLowerCase()));
  // Une vulnérabilité que la pièce donne tient ; celle de la base cède à la résistance qu'elle apporte.
  const vulnerable = sansDoublon([...(b.damage_vulnerabilities ?? []).filter((x) => !resiste.has(x.toLowerCase())), ...(f.damage_vulnerabilities ?? [])]).filter((x) => !immune.has(x.toLowerCase()));
  const etats = sansDoublon([...(b.condition_immunities ?? []), ...(f.condition_immunities ?? [])]);

  const cran = Math.min(CRANS_DE_PUISSANCE.length - 1, Math.max(0, cranDe(b.challenge_rating) + f.challenge_steps));
  const fp = f.challenge_steps === 0 ? b.challenge_rating : CRANS_DE_PUISSANCE[cran]!;
  return {
    ...b,
    ...(nouvelle ? { size: enAnglais ? nouvelle[0]!.toUpperCase() + nouvelle.slice(1) : TAILLES_FR[nouvelle] } : {}),
    ...(f.creature_type ? { creature_type: f.creature_type } : {}),
    armor_class: b.armor_class + (f.armor_class ?? 0),
    hit_points: pv,
    // Les dés de vie suivent les points de vie : une fiche ne dit pas « 22 (2d8) ».
    hit_dice: b.hit_dice.replace(/^(\d+)d/, (_, c: string) => `${Math.max(1, Math.round((Number(c) * pv) / b.hit_points))}d`),
    speed,
    abilities,
    ...(deplacees ? { saving_throws: deplacees } : {}),
    ...(f.senses ? { senses: { ...(b.senses ?? {}), ...f.senses } } : {}),
    ...(vulnerable.length > 0 || b.damage_vulnerabilities ? { damage_vulnerabilities: vulnerable } : {}),
    ...(resistances.length > 0 || b.damage_resistances ? { damage_resistances: resistances } : {}),
    ...(immunites.length > 0 ? { damage_immunities: immunites } : {}),
    ...(etats.length > 0 ? { condition_immunities: etats } : {}),
    challenge_rating: fp,
    ...(f.challenge_steps !== 0 ? { xp: PX[cran]! } : {}),
  };
}

/**
 * La créature assemblée, pièce après pièce (le gabarit d'abord). Les formules de
 * chaque pièce lisent les nombres de la BASE : l'ordre ne change que l'addition.
 * La base n'est jamais modifiée (règle 18).
 */
export function assembler(base: CreatureEnBlocs, pieces: readonly FicheDAssemblage[]): CreatureEnBlocs {
  const deLaBase = nombresDe(base.bloc);
  return [...pieces]
    .sort((a, b) => Number(b.kind === "template") - Number(a.kind === "template"))
    .reduce<CreatureEnBlocs>((c, f) => {
      const n: Record<string, FormulaNode> = { ...deLaBase };
      for (const [k, v] of Object.entries(f.values ?? {})) n[k] = chiffrer(v, n);
      const base_ = c.actions?.actions ?? [];
      const changees = base_.map((a) => actionChangee(a, base_, f, n, "action"));
      const actions = [...(f.extra_attack ? uneAttaqueDePlus(changees) : changees), ...remplir(f.actions ?? [], n)];
      const legendes = c.legendaires?.actions ?? [];
      const legendary = [...legendes.map((a) => actionChangee(a, legendes, f, n, "legendary")), ...remplir(f.legendary?.actions ?? [], n)];
      const uses = c.legendaires?.uses ?? f.legendary?.uses;
      const traits = [...(c.traits?.traits ?? []), ...remplir(f.traits ?? [], n).filter((t) => !c.traits?.traits.some((x) => (x.id !== undefined && x.id === t.id) || x.name === t.name))];
      return {
        bloc: blocChange(c.bloc, f, n),
        ...(actions.length > 0 ? { actions: { actions } } : {}),
        ...(traits.length > 0 ? { traits: { traits } } : {}),
        ...(legendary.length > 0 ? { legendaires: { actions: legendary, ...(uses ? { uses } : {}) } } : {}),
      };
    }, base);
}

// --- Le tirage --------------------------------------------------------------------

/** La fiche va-t-elle à cette base, avec les pièces déjà prises ? */
export function convient(f: FicheDAssemblage, base: CreatureEnBlocs, prises: readonly FicheDAssemblage[] = []): boolean {
  if (prises.some((p) => p.key === f.key || (f.groups ?? []).some((g) => p.groups?.includes(g)))) return false;
  const type = base.bloc.creature_type.toLowerCase();
  const { types, not_types, needs = [], min_challenge = 0 } = f.fits ?? {};
  if (types && !types.some((t) => type.includes(t.toLowerCase()))) return false;
  if (not_types?.some((t) => type.includes(t.toLowerCase()))) return false;
  if (base.bloc.challenge_rating < min_challenge) return false;
  const { attaques } = attaquesDeLaFiche((base.actions?.actions ?? []).map(actionDeFiche));
  const a: Record<(typeof needs)[number], boolean> = {
    attack: attaques.length > 0,
    melee: attaques.some((x) => x.melee),
    ranged: attaques.some((x) => x.ranged),
    fly: base.bloc.speed.fly !== undefined,
    no_fly: base.bloc.speed.fly === undefined,
  };
  return needs.every((b) => a[b]);
}

function auPoids(fiches: readonly FicheDAssemblage[], rng: SeededRng): FicheDAssemblage | null {
  const total = fiches.reduce((s, f) => s + f.weight, 0);
  if (total === 0) return null;
  let reste = rng.nextInt(total);
  return fiches.find((f) => (reste -= f.weight) < 0) ?? null;
}

/** Combien de traits d'élite : six créatures sur dix n'en ont qu'un, une sur dix en a trois *(à régler)*. */
const PARTS_DU_NOMBRE = [6, 3, 1] as const;

/**
 * Tire un gabarit et un à trois traits qui vont à cette base. `traits` : un
 * nombre imposé ; `gabarit` : `false` pour s'en passer ; `poids` : sa part dans ce
 * lieu, zéro s'il ne l'admet pas (V5-46). La même graine rend la même créature.
 */
export function tirerDesPieces(base: CreatureEnBlocs, fiches: readonly FicheDAssemblage[], rng: SeededRng, options: { traits?: number; gabarit?: boolean; poids?: (f: FicheDAssemblage) => number } = {}): FicheDAssemblage[] {
  const rangees = [...fiches].sort((a, b) => (a.key < b.key ? -1 : 1)).map((f) => ({ ...f, weight: options.poids?.(f) ?? f.weight })).filter((f) => f.weight > 0);
  const prises: FicheDAssemblage[] = [];
  const prendre = (kind: FicheDAssemblage["kind"]) => {
    const f = auPoids(rangees.filter((x) => x.kind === kind && convient(x, base, prises)), rng);
    if (f) prises.push(f);
  };
  if (options.gabarit !== false) prendre("template");
  let de = rng.nextInt(PARTS_DU_NOMBRE.reduce((s, p) => s + p, 0));
  const nombre = options.traits ?? PARTS_DU_NOMBRE.findIndex((p) => (de -= p) < 0) + 1;
  for (let i = 0; i < Math.min(nombre, PIECES_AU_PLUS - 1); i++) prendre("elite");
  return prises;
}

/** Le nom propre d'une créature d'élite, dans la langue du pays où elle est née. */
export const nomPropreDeCreature = (langue: Langue, rng: SeededRng): string => nommer(langue, "people", rng);
