import type { EffectsBlockData, SpellCastingBlockData } from "../schemas/rule-blocks/spellBlocks";
import type { ElementMagique } from "../schemas/rule-blocks/magicBlocks";
import type { CatalogueDeCompetences } from "./competences";
import type { Verbe } from "./pouvoirsMagiques";

/**
 * V5-39 (`specs/regles-sans-classes.md` §7.5) — ranger un sort du ruleset :
 * l'intention et l'élément qu'il engage, lus dans sa charge d'effets. Quand la
 * lecture ne suffit pas, la fiche de la compétence nomme le sort (`spells`) et
 * l'emporte. Aucune fiche de sort n'est modifiée. Module PUR.
 */

export interface SortARanger {
  casting: Pick<SpellCastingBlockData, "school">;
  effects?: Pick<EffectsBlockData, "effects" | "durable_effects"> | undefined;
}
interface Indices {
  verbe: Verbe | null;
  degats: string[];
  etats: string[];
}

const DE_L_ESPRIT = new Set(["charmed", "frightened"]);
/** Ce qu'un nombre changé dit de l'intention ; la première règle qui convient l'emporte. */
const PAR_NOMBRE: readonly [RegExp, Verbe][] = [
  [/^(resist|immune|ac$|ac\.)/, "protect"],
  [/^speed/, "move"],
  [/^(sense|sight)/, "perceive"],
  [/^light/, "create"],
  [/^size/, "transform"],
];
const PAR_GESTE: Readonly<Record<string, Verbe>> = { heal: "heal", raise_dead: "heal", stabilize: "heal", remove_condition: "heal", temp_hp: "protect", teleport: "move", travel_far: "move", move: "move", reveal: "perceive", create_illusion: "deceive", kill: "harm", hp_threshold: "harm", age: "transform", transmute: "transform", rewind_round: "undo" };

function indices({ casting, effects }: SortARanger): Indices {
  const degats: string[] = [];
  const etats: string[] = [];
  const gestes: string[] = [];
  const nombres: { target: string; malus: boolean }[] = [];
  const conduites: boolean[] = [];
  const lire = (x: unknown): void => {
    if (Array.isArray(x)) return x.forEach(lire);
    if (typeof x !== "object" || x === null) return;
    const o = x as Record<string, unknown>;
    if (typeof o.action === "string") {
      gestes.push(o.action);
      if (o.action === "deal_damage" && typeof o.damage_type === "string") degats.push(o.damage_type);
      if (o.action === "apply_condition" && typeof o.key === "string") etats.push(o.key);
    }
    Object.values(o).forEach(lire);
  };
  lire(effects?.effects);
  for (const d of effects?.durable_effects ?? []) {
    etats.push(...d.conditions);
    if (d.conduct) conduites.push(true);
    for (const m of d.modifiers) nombres.push({ target: m.target, malus: m.op === "disadvantage" || /halved|^untargetable/.test(m.target) });
    // Une zone qui dure, ou un coup rendu, frappe comme le reste.
    lire({ ...d, conditions: undefined, modifiers: undefined });
  }
  const verbe = ((): Verbe | null => {
    if (degats.length > 0) return "harm";
    const geste = gestes.map((g) => PAR_GESTE[g]).find((v) => v !== undefined);
    if (geste) return geste;
    if (etats.includes("invisible")) return "deceive";
    if (conduites.length > 0 || etats.some((e) => DE_L_ESPRIT.has(e))) return "compel";
    if (etats.length > 0) return "hinder";
    if (nombres.some((n) => n.malus)) return "hinder";
    for (const [re, v] of PAR_NOMBRE) if (nombres.some((n) => re.test(n.target))) return v;
    if (nombres.length > 0) return casting.school === "Abjuration" ? "protect" : "strengthen";
    return null;
  })();
  return { verbe, degats, etats };
}

const element = (c: CatalogueDeCompetences[number]): ElementMagique | null => (c.magic?.kind === "element" ? c.magic : null);

/** L'intention d'abord, puis l'élément ; `null` : rien dans la fiche ne le dit, ou plusieurs éléments conviendraient. */
export function rangerUnSort(catalogue: CatalogueDeCompetences, cle: string, sort: SortARanger): string[] | null {
  const nommee = (kind: "intention" | "element") => catalogue.find((c) => c.magic?.kind === kind && c.magic.spells?.includes(cle))?.key;
  const lu = indices(sort);
  const intention = nommee("intention") ?? catalogue.find((c) => c.magic?.kind === "intention" && c.magic.verb === lu.verbe)?.key;
  const elements = nommee("element") ?? ((): string | undefined => {
    // Le type de dégâts d'abord : le premier d'un élément le dit mieux que son second. Puis l'état, s'il n'est que d'un seul.
    for (const type of lu.degats) {
      const de = catalogue.filter((c) => element(c)?.damage.some((d) => d === type));
      const propre = de.filter((c) => element(c)!.damage[0] === type);
      if (propre.length === 1) return propre[0]!.key;
      if (de.length === 1) return de[0]!.key;
    }
    const parEtat = lu.degats.length === 0 && lu.etats.length > 0 ? catalogue.filter((c) => lu.etats.some((e) => element(c)?.conditions?.some((k) => k === e))) : [];
    return parEtat.length === 1 ? parEtat[0]!.key : undefined;
  })();
  return intention && elements ? [intention, elements] : null;
}

/** Pourquoi ce sort n'engage que la compétence qui canalise, écrit sur sa fiche ; `null` : rien d'écrit. */
export function raisonDEtreAPart(catalogue: CatalogueDeCompetences, cle: string): string | null {
  for (const c of catalogue) if (c.magic?.kind === "well") return c.magic.apart?.find((x) => x.spell === cle)?.why ?? null;
  return null;
}
