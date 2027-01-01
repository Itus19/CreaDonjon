import type { FormulaNode } from "../formula/ast";
import type { DurableEffect } from "../schemas/rule-blocks/effectVocabulary";
import type { Ciel } from "../weather/cielAppele";
import type { ConductOrder } from "./conduite";
import { MARQUE_HORS_DU_TEMPS } from "./horsDuTemps";
import type { EffectNode } from "./triggers";

/**
 * V5-31 (`specs/regles-sans-classes.md` §7.2 et §7.6) — ce qu'un sort composé
 * peut faire : une table FERMÉE de pouvoirs, chacun dans une intention, chacun
 * traduit en briques du vocabulaire commun (ADR 0152). Un élément du ruleset
 * dit lesquels il ouvre. Un pouvoir dont la brique manque encore y figure avec
 * `manque` : il se refuse en mots, il ne se raconte jamais. Module PUR.
 */

export const VERBES = ["harm", "heal", "protect", "hinder", "move", "perceive", "deceive", "compel", "transform", "create", "undo", "strengthen"] as const;
export type Verbe = (typeof VERBES)[number];

/** Ce que coûte un état imposé ou levé (§7.3) : léger, lourd, extrême. */
export const GRADES = { light: 1, heavy: 3, extreme: 7 } as const;
export type Grade = keyof typeof GRADES;
export const GRADE_DE_L_ETAT = {
  prone: "light", deafened: "light", poisoned: "light", charmed: "light", frightened: "light", grappled: "light",
  blinded: "heavy", restrained: "heavy", incapacitated: "heavy",
  paralyzed: "extreme", stunned: "extreme", unconscious: "extreme", petrified: "extreme",
} as const satisfies Record<string, Grade>;
export type EtatMagique = keyof typeof GRADE_DE_L_ETAT;
export const ETATS_MAGIQUES = Object.keys(GRADE_DE_L_ETAT) as [EtatMagique, ...EtatMagique[]];
export const coutDeLEtat = (etat: EtatMagique): number => GRADES[GRADE_DE_L_ETAT[etat]];

/** Ce qu'il en coûte, en points, d'égaler un sort de chaque niveau (Guide du maître) ; le rang 0 vaut un sort mineur. */
export const COUT_DU_NIVEAU = [1, 2, 3, 5, 6, 7, 9, 10, 11, 13] as const;
/** Le niveau de sort qu'un coût égale, pour ce qui se mesure en niveaux : contrer, dissiper, un parchemin. */
export const niveauDuCout = (cout: number): number => COUT_DU_NIVEAU.reduce<number>((n, c, i) => (cout >= c ? i : n), 0);

export const ORDRES_MAGIQUES = ["approach", "drop", "flee", "grovel", "halt"] as const satisfies readonly ConductOrder[];

/** Ce qu'un pouvoir lit de la composition, déjà vérifié. */
export interface ReglagesDuPouvoir {
  /** La force : tranches de 2d6. */
  tranches: number;
  /** Le type de dégâts retenu ; absent, l'élément n'en a pas. */
  type?: string;
  etat?: EtatMagique;
  metres: number;
  niveau: number;
  ordre: (typeof ORDRES_MAGIQUES)[number];
  /** Les années que le sort ajoute. */
  annees: number;
  /** V5-41 : ce qu'on change, en quoi, et combien de livres. */
  matiere: Matiere;
  livres: number;
  ciel: Ciel;
  /** Le DD de qui lance, en formule. */
  dd: FormulaNode;
}
/** Deux denrées en gros (`DENREES_EN_GROS`). */
export interface Matiere {
  de: string;
  vers: string;
}
export type Besoin = "tranches" | "type" | "etat" | "metres" | "niveau" | "ordre" | "annees" | "matiere" | "livres" | "ciel";

/** Ce qu'un pouvoir pose : des effets immédiats, et au plus un effet qui dure. */
export interface Pose {
  effets?: EffectNode[];
  dure?: Pick<DurableEffect, "conditions" | "modifiers"> & Partial<Pick<DurableEffect, "ends_on" | "conduct" | "restrictions">>;
}

export interface Pouvoir {
  verbe: Verbe;
  /** Qui le reçoit : qui s'y oppose, qui y consent, soi seulement, ou un point (une chose, une image). */
  sur: "oppose" | "consent" | "soi" | "point";
  /** Il se tient dans le temps : il lui faut une durée. */
  dure?: true;
  /** Aussi lourd qu'un état lourd : qui y est pris s'en dégage à la fin de ses tours tant que le sort ne tient que par la concentration. */
  seCombat?: true;
  besoins?: readonly Besoin[];
  /** Il se défend par sa Volonté, quel que soit l'élément. */
  volonte?: true;
  cout: (r: ReglagesDuPouvoir) => number;
  pose: (r: ReglagesDuPouvoir) => Pose;
  /** La brique n'existe pas encore : le ticket qui la fait. */
  manque?: string;
}

export const des = (tranches: number): FormulaNode => ({ op: "dice", count: 2 * tranches, faces: 6 });
const D4: FormulaNode = { op: "dice", count: 1, faces: 4 };
const MOINS_D4: FormulaNode = { op: "sub", args: [{ op: "num", value: 0 }, D4] };
const SUR = "target";

const enForce = (r: ReglagesDuPouvoir) => r.tranches;
const leger = () => GRADES.light;
const lourd = () => GRADES.heavy;
const tenu = (modifiers: DurableEffect["modifiers"], reste: Omit<NonNullable<Pose["dure"]>, "modifiers" | "conditions"> & { conditions?: string[] } = {}) => (): Pose => ({ dure: { conditions: [], modifiers, ...reste } });
const absent = (verbe: Verbe, manque: string): Pouvoir => ({ verbe, sur: "point", cout: () => 0, pose: () => ({}), manque });

/** V5-41 (`specs/poignees-du-temps-et-de-la-matiere.md`) — les livres de matière qu'un point change. Chiffre maison. */
const LIVRES_PAR_POINT = 250;

/** Un mètre de poussée se paie par trois (la Vague tonnante). */
const METRES_PAR_POINT = 3;
export const coutDeLaPoussee = (metres: number): number => Math.ceil(metres / METRES_PAR_POINT);
export const pousser = (metres: number, direction: "away" | "toward"): EffectNode => ({ action: "move", who: SUR, forced: { metres, direction, from: "self" } });

export const POUVOIRS = {
  // Blesser
  damage: { verbe: "harm", sur: "oppose", besoins: ["tranches", "type"], cout: enForce, pose: (r) => ({ effets: [{ action: "deal_damage", who: SUR, amount: des(r.tranches), damage_type: r.type! }] }) },
  // Soigner
  heal: { verbe: "heal", sur: "consent", besoins: ["tranches"], cout: enForce, pose: (r) => ({ effets: [{ action: "heal", who: SUR, amount: des(r.tranches) }] }) },
  cure: { verbe: "heal", sur: "consent", besoins: ["etat"], cout: (r) => coutDeLEtat(r.etat!), pose: (r) => ({ effets: [{ action: "end_effect", who: SUR, conditions: [r.etat!], which: "all" }] }) },
  revive: { verbe: "heal", sur: "consent", cout: () => COUT_DU_NIVEAU[3], pose: () => ({ effets: [{ action: "raise_dead", who: SUR, within: { amount: 1, unit: "minute" }, hp: { op: "num", value: 1 } }] }) },
  // Protéger
  ward: { verbe: "protect", sur: "consent", besoins: ["tranches"], cout: enForce, pose: (r) => ({ effets: [{ action: "temp_hp", who: SUR, amount: des(r.tranches) }] }) },
  resist: { verbe: "protect", sur: "consent", dure: true, besoins: ["type"], cout: lourd, pose: (r) => ({ dure: { conditions: [], modifiers: [{ target: `resist.${r.type!}`, op: "set", value: 1 }] } }) },
  shield: { verbe: "protect", sur: "consent", dure: true, cout: leger, pose: tenu([{ target: "ac", op: "add", value: 2 }]) },
  // Sans armure : une CA de base 13, et la maîtrise de l'intention parmi les défenses, sur soi seulement.
  armor: { verbe: "protect", sur: "soi", dure: true, cout: leger, pose: tenu([{ target: "ac.unarmored", op: "set", value: 13 }, { target: "ac.unarmored_defense", op: "set", value: { op: "ref", name: "intention.protect" } }]) },
  lock: { verbe: "protect", sur: "point", cout: lourd, pose: () => ({ effets: [{ action: "object_effect", who: "self", op: "lock", magic: true }] }) },
  // Entraver
  hinder: { verbe: "hinder", sur: "oppose", dure: true, besoins: ["etat"], cout: (r) => coutDeLEtat(r.etat!), pose: (r) => ({ dure: { conditions: [r.etat!], modifiers: [] } }) },
  slow: { verbe: "hinder", sur: "oppose", dure: true, cout: leger, pose: tenu([{ target: "speed_halved", op: "set", value: 1 }]) },
  freeze: { verbe: "hinder", sur: "oppose", dure: true, seCombat: true, cout: () => GRADES.extreme, pose: tenu([{ target: "speed", op: "set", value: 0 }], { conditions: ["incapacitated", MARQUE_HORS_DU_TEMPS] }) },
  // Déplacer
  push: { verbe: "move", sur: "oppose", besoins: ["metres"], cout: (r) => coutDeLaPoussee(r.metres), pose: (r) => ({ effets: [pousser(r.metres, "away")] }) },
  pull: { verbe: "move", sur: "oppose", besoins: ["metres"], cout: (r) => coutDeLaPoussee(r.metres), pose: (r) => ({ effets: [pousser(r.metres, "toward")] }) },
  fly: { verbe: "move", sur: "consent", dure: true, cout: lourd, pose: tenu([{ target: "speed.fly", op: "set", value: 60 }]) },
  blink: { verbe: "move", sur: "soi", cout: () => 2, pose: () => ({ effets: [{ action: "teleport", who: "self", range_m: 10 }] }) },
  jump: { verbe: "move", sur: "soi", cout: () => 5, pose: () => ({ effets: [{ action: "teleport", who: "self", range_m: 150, to: "described" }] }) },
  journey: { verbe: "move", sur: "soi", cout: () => 9, pose: () => ({ effets: [{ action: "travel_far", who: "self", to: "known_place", travelers: 9, familiarity: true }] }) },
  plane: { verbe: "move", sur: "soi", cout: () => 10, pose: () => ({ effets: [{ action: "travel_far", who: "self", to: "plane", travelers: 9 }] }) },
  // Percevoir
  sense_magic: { verbe: "perceive", sur: "soi", cout: leger, pose: () => ({ effets: [{ action: "reveal", who: "self", what: "magic", range_m: 9 }] }) },
  darksight: { verbe: "perceive", sur: "consent", dure: true, cout: leger, pose: tenu([{ target: "sense.darkvision", op: "min", value: 45 }]) },
  see_unseen: { verbe: "perceive", sur: "consent", dure: true, cout: lourd, pose: tenu([{ target: "sight.invisible", op: "set", value: 1000 }]) },
  see_through: { verbe: "perceive", sur: "consent", cout: lourd, pose: () => ({ effets: [{ action: "reveal", who: SUR, what: "concealed", range_m: 45 }] }) },
  read_mind: { verbe: "perceive", sur: "oppose", volonte: true, cout: lourd, pose: () => ({ effets: [{ action: "reveal", who: SUR, what: "mind", range_m: 45 }] }) },
  // Tromper
  unseen: { verbe: "deceive", sur: "consent", dure: true, cout: lourd, pose: tenu([], { conditions: ["invisible"], ends_on: (["attack_hit", "attack_miss", "spell_cast"] as const).map((event) => ({ event, subject: "bearer" as const })) }) },
  image: { verbe: "deceive", sur: "point", cout: lourd, pose: (r) => ({ effets: [{ action: "create_illusion", who: "self", sense: "image", size_m: 4.5, dc: r.dd, see_through: true }] }) },
  forget: { verbe: "deceive", sur: "oppose", volonte: true, cout: () => COUT_DU_NIVEAU[5], pose: () => ({ effets: [{ action: "forget", who: SUR }] }) },
  // Contraindre
  sway: { verbe: "compel", sur: "oppose", dure: true, besoins: ["etat"], cout: (r) => coutDeLEtat(r.etat!), pose: (r) => ({ dure: { conditions: [r.etat!], modifiers: [] } }) },
  command: { verbe: "compel", sur: "oppose", besoins: ["ordre"], cout: () => GRADES.light + 1, pose: (r) => ({ dure: { conditions: [], modifiers: [], conduct: { order: r.ordre } } }) },
  // Transformer
  enlarge: { verbe: "transform", sur: "consent", dure: true, cout: leger, pose: tenu([{ target: "size", op: "add", value: 1 }, { target: "check.str", op: "advantage" }, { target: "save.str", op: "advantage" }, { target: "damage.weapon", op: "add", value: D4 }]) },
  shrink: { verbe: "transform", sur: "oppose", dure: true, cout: leger, pose: tenu([{ target: "size", op: "add", value: -1 }, { target: "check.str", op: "disadvantage" }, { target: "save.str", op: "disadvantage" }, { target: "damage.weapon", op: "add", value: MOINS_D4 }]) },
  mend: { verbe: "transform", sur: "point", cout: leger, pose: () => ({ effets: [{ action: "object_effect", who: "self", op: "repair", max_size_m: 0.3 }] }) },
  // Le prix du permanent : ce qui a changé de matière ne revient pas.
  transmute: { verbe: "transform", sur: "soi", besoins: ["matiere", "livres"], cout: (r) => 6 + Math.ceil(r.livres / LIVRES_PAR_POINT), pose: (r) => ({ effets: [{ action: "transmute", who: "self", from: r.matiere.de, to: r.matiere.vers, pounds: r.livres }] }) },
  age: { verbe: "transform", sur: "oppose", besoins: ["annees"], cout: (r) => GRADES.heavy + Math.ceil(Math.log2(r.annees) - 1e-9), pose: (r) => ({ effets: [{ action: "age", who: SUR, years: r.annees }] }) },
  // Créer
  light: { verbe: "create", sur: "consent", dure: true, cout: leger, pose: tenu([{ target: "light.bright", op: "max", value: 6 }, { target: "light.dim", op: "max", value: 6 }]) },
  weather: { verbe: "create", sur: "soi", dure: true, besoins: ["ciel"], cout: (r) => (r.ciel === "storm" ? COUT_DU_NIVEAU[4] : GRADES.heavy), pose: (r) => ({ effets: [{ action: "call_weather", who: "self", sky: r.ciel }] }) },
  // Défaire
  dispel: { verbe: "undo", sur: "consent", besoins: ["niveau"], cout: (r) => COUT_DU_NIVEAU[r.niveau]!, pose: (r) => ({ effets: [{ action: "end_effect", who: SUR, spells: { max_level: { op: "num", value: r.niveau } }, which: "all" }] }) },
  lift_curse: { verbe: "undo", sur: "consent", cout: () => COUT_DU_NIVEAU[3], pose: () => ({ effets: [{ action: "end_effect", who: SUR, tags: ["curse"], which: "all" }] }) },
  unlock: { verbe: "undo", sur: "point", cout: lourd, pose: () => ({ effets: [{ action: "object_effect", who: "self", op: "open", releases: ["lock", "bar", "stuck"], suppress_minutes: 10 }] }) },
  shatter: { verbe: "undo", sur: "point", cout: lourd, pose: () => ({ effets: [{ action: "object_effect", who: "self", op: "break" }] }) },
  rewind: { verbe: "undo", sur: "soi", cout: () => COUT_DU_NIVEAU[6], pose: () => ({ effets: [{ action: "rewind_round", who: "self" }] }) },
  // Renforcer
  bless: { verbe: "strengthen", sur: "consent", dure: true, cout: leger, pose: tenu([{ target: "attack", op: "add", value: D4 }, { target: "save", op: "add", value: D4 }]) },
  weaken: { verbe: "strengthen", sur: "oppose", dure: true, cout: leger, pose: tenu([{ target: "attack", op: "add", value: MOINS_D4 }, { target: "save", op: "add", value: MOINS_D4 }]) },
  haste: { verbe: "strengthen", sur: "consent", dure: true, cout: lourd, pose: tenu([{ target: "speed_doubled", op: "set", value: 1 }, { target: "ac", op: "add", value: 2 }, { target: "save.dex", op: "advantage" }]) },
} as const satisfies Record<string, Pouvoir>;
export type CleDePouvoir = keyof typeof POUVOIRS;
export const CLES_DE_POUVOIR = Object.keys(POUVOIRS) as [CleDePouvoir, ...CleDePouvoir[]];
export const pouvoirDe = (cle: CleDePouvoir): Pouvoir => POUVOIRS[cle];
