import type { FormulaNode } from "../formula/ast";
import { parseFormula } from "../formula/parser";
import type { EffectsBlockData, ScalingBlockData } from "../schemas/rule-blocks/blocks";
import { resolveScaledFormulaText } from "./scaling";
import { spellSummary } from "./spellCast";
import { effectBranches, type EffectNode } from "./triggers";
import { ABILITIES, type Ability } from "./abilities";

/**
 * V4-120 — la charge d'effets d'un sort telle qu'elle part au lancer, avant
 * `runEffectList` : la variante choisie (l'énergie de l'Orbe chromatique), le
 * type de dégâts changé (Sort transmuté), et la formule principale montée au
 * niveau du lancer (bloc `scaling` : l'emplacement, ou le niveau du personnage
 * pour un sort mineur). Pur ; les trois lanceurs (solo, table, PNJ) passent
 * tous par ici, puis par l'exécuteur unique.
 *
 * La montée en puissance remplace la formule principale partout où elle
 * revient à l'identique : la moitié d'une sauvegarde réussie (`floor(8d6 / 2)`)
 * monte avec l'échec (`floor(9d6 / 2)`).
 */
export function chargeDuSort(p: {
  effects: EffectsBlockData;
  scaling: ScalingBlockData | undefined;
  /** Le niveau du lancer : l'emplacement, ou le niveau du personnage pour un sort mineur (même clé que `resolveScaledFormulaText`). */
  level: number;
  /** Une variante (son `id`, l'énergie choisie), sinon le type de dégâts qui remplace celui du sort. */
  damageType?: string | null;
  /** V4-197 (Sorts psychiques) : tous les dégâts du sort, variante comprise, passent dans ce type. */
  convertirEn?: string | null;
}): EffectsBlockData {
  const resume = spellSummary(p.effects);
  const variante = p.damageType ? p.effects.variants?.find((v) => v.id === p.damageType) : undefined;
  let effects: EffectNode[] = variante ? variante.effects : p.effects.effects;
  if (p.damageType && !variante && resume.damageType) {
    const de = resume.damageType;
    const vers = p.damageType;
    effects = surLesMontants(effects, (m) => (m.action === "deal_damage" && m.damage_type === de ? { ...m, damage_type: vers } : m));
  }
  if (p.convertirEn) {
    const vers = p.convertirEn;
    effects = surLesMontants(effects, (m) => (m.action === "deal_damage" ? { ...m, damage_type: vers } : m));
  }
  const base = resume.formula;
  if (p.scaling && base) {
    const monte = parseFormula(resolveScaledFormulaText(p.scaling, p.level, p.effects, base));
    effects = surLesMontants(effects, (m) => ({ ...m, amount: remplacerArbre(m.amount, base, monte) }));
  }
  return { ...p.effects, effects, variants: null };
}

type Montant = Extract<EffectNode, { action: "deal_damage" | "heal" | "temp_hp" }>;

/** Applique `f` à chaque montant, à toute profondeur (branches de sauvegarde et d'attaque). */
function surLesMontants(effects: readonly EffectNode[], f: (m: Montant) => Montant): EffectNode[] {
  return effects.map((e): EffectNode => {
    switch (e.action) {
      case "deal_damage":
      case "heal":
      case "temp_hp":
        return f(e);
      case "saving_throw":
        return { ...e, ...(e.on_fail ? { on_fail: surLesMontants(e.on_fail, f) } : {}), ...(e.on_pass ? { on_pass: surLesMontants(e.on_pass, f) } : {}) };
      case "attack":
        return { ...e, ...(e.on_hit ? { on_hit: surLesMontants(e.on_hit, f) } : {}), ...(e.on_miss ? { on_miss: surLesMontants(e.on_miss, f) } : {}) };
      default:
        return e;
    }
  });
}

function remplacerArbre(f: FormulaNode, motif: FormulaNode, par: FormulaNode): FormulaNode {
  // V4-195 : les dés montés gardent leur explosion (Éruption ensorcelée : 2d8 dont les 8 explosent).
  if (JSON.stringify(f) === JSON.stringify(motif)) return f.op === "dice" && f.explode && par.op === "dice" ? { ...par, explode: f.explode } : par;
  switch (f.op) {
    case "num":
    case "ref":
    case "dice":
      return f;
    case "min":
    case "max":
      return { ...f, args: f.args.map((x) => remplacerArbre(x, motif, par)) };
    case "floor":
    case "ceil":
    case "round":
      return { ...f, args: [remplacerArbre(f.args[0], motif, par)] };
    default:
      return { ...f, args: [remplacerArbre(f.args[0], motif, par), remplacerArbre(f.args[1], motif, par)] };
  }
}

/**
 * V4-120 / V4-144 — les sauvegardes qu'impose la touche d'une attaque de sort (Rayon empoisonné) : la cible y
 * répond avec sa fiche, que l'appelant lit seulement pour ces caractéristiques.
 */
export function sauvegardesALaTouche(effets: EffectsBlockData): Ability[] {
  const out = new Set<Ability>();
  const parcourir = (liste: readonly EffectNode[]) => {
    for (const e of liste) {
      if (e.action === "saving_throw") {
        const a = ABILITIES.find((x) => x === e.ability.toLowerCase());
        if (a) out.add(a);
      }
      for (const b of effectBranches(e)) parcourir(b);
    }
  };
  for (const e of effets.effects) if (e.action === "attack") parcourir(e.on_hit ?? []);
  return [...out];
}

type Sauvegarde = Extract<EffectNode, { action: "saving_throw" }>;

/**
 * V4-195 (Couteau de glace) — la sauvegarde du premier rang qui s'étend autour
 * de la cible (`splash_m`), et son rayon ; `null` sans elle. Le lancer solo la
 * joue à part, touché ou raté, sur la cible et ses voisines lues sur le plan.
 */
export function eclatsDuSort(effets: EffectsBlockData): { effet: Sauvegarde; rayonM: number } | null {
  for (const e of effets.effects) {
    if (e.action === "saving_throw" && e.splash_m !== undefined) {
      const { splash_m: rayonM, ...effet } = e;
      return { effet, rayonM };
    }
  }
  return null;
}

/** La charge sans ses éclats : ce que l'attaque joue sur sa seule cible (`eclatsDuSort` joue le reste). */
export function sansEclats(effets: EffectsBlockData): EffectsBlockData {
  return { ...effets, effects: effets.effects.filter((e) => !(e.action === "saving_throw" && e.splash_m !== undefined)) };
}
