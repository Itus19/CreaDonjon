import { evaluate } from "../formula/evaluate";
import type { Rng } from "../dice/rng";
import type { Aura } from "../schemas/rule-blocks/primitives";
import { distance, type Point } from "./geometry";
import { immunitesDEtat } from "./etats";

/**
 * V3.1-168 (ADR 0077) — les auras reçues par une créature, en fonction PURE.
 * Une aura part d'une source posée sur le plan ; elle couvre ceux qui sont à
 * son rayon ou moins, selon son camp (`affects`), la source elle-même si
 * `self`, et seulement tant que la source ne porte aucun des états de
 * `unless_conditions` (Neutralisé). Ses formules se lisent avec les nombres
 * de la SOURCE (« + mod. CHA du paladin »), jamais de celui qui la reçoit.
 * Sans position (pas encore posé), rien ne s'étend, sauf quand le MJ a dit la
 * cible dans l'aura de la source (`declared`, V4-146) ; posés tous deux, la
 * distance mesurée l'emporte.
 */

export interface AuraSource {
  id: string;
  pos: Point | null;
  team: string;
  conditions: readonly string[];
  numbers: Readonly<Record<string, number>>;
  label: string;
  auras: readonly Aura[];
}

export interface ReceivedAura {
  key: string;
  label: string;
  modifiers: { target: string; op: Aura["modifiers"][number]["op"]; value?: number }[];
}

/** Une aura ne lance jamais de dé : un `dice` dans sa formule est une faute de donnée. */
const SANS_DE: Rng = {
  nextInt() {
    throw new Error("une aura ne lance pas de dé");
  },
};

export function aurasCovering(p: {
  /** `declared` (V4-146, esquisse A) : les sources dans l'aura desquelles le MJ a dit la cible, à la main, sans plan. */
  target: { id: string; pos: Point | null; team: string; declared?: readonly string[] };
  sources: readonly AuraSource[];
}): ReceivedAura[] {
  const out: ReceivedAura[] = [];
  const declarees = new Set(p.target.declared ?? []);
  for (const s of p.sources) {
    const soi = s.id === p.target.id;
    const mesuree = soi || (s.pos !== null && p.target.pos !== null);
    // Posés tous deux : la distance l'emporte. Sinon, seule la parole du MJ étend l'aura (soi-même excepté).
    if (!mesuree && !declarees.has(s.id)) continue;
    s.auras.forEach((a, i) => {
      if ((a.unless_conditions ?? []).some((c) => s.conditions.includes(c))) return;
      // V4-152 : une aura allumée par un état de sa source (la marque du Châtiment de protection).
      if (a.while_conditions && !a.while_conditions.some((c) => s.conditions.includes(c))) return;
      if (soi ? !a.self : mesuree && distance(s.pos!, p.target.pos!) > a.radius + 1e-9) return;
      if (!soi) {
        const allie = s.team === p.target.team;
        if ((a.affects === "allies" && !allie) || (a.affects === "enemies" && allie)) return;
      }
      out.push({
        key: `aura:${s.id}:${i}`,
        label: s.label,
        modifiers: a.modifiers.map((m) => ({
          target: m.target,
          op: m.op,
          ...(m.value === undefined ? {} : { value: typeof m.value === "number" ? m.value : evaluate(m.value, s.numbers, SANS_DE, "average").value }),
        })),
      });
    });
  }
  return out;
}

/**
 * V4-131 — les états contre lesquels une créature est immunisée par les auras
 * qui la couvrent (`immune_condition.<état>` : Aura de dévotion, Aura de
 * courage). Mêmes règles de portée, de camp et d'extinction qu'`aurasCovering`.
 */
export function immunitesDEtatRecues(p: Parameters<typeof aurasCovering>[0]): string[] {
  return immunitesDEtat(aurasCovering(p).flatMap((r) => r.modifiers));
}

/**
 * V4-146 (esquisse A) — une fiche qui porte une aura qu'on peut dire à la main
 * sans plan : l'Aura de protection du paladin, dès le niveau 6 (les auras du
 * SRD sont toutes les siennes). Lue sur les classes du bloc de personnage,
 * sans calculer la fiche : la liste des porteurs reste bon marché.
 */
export const NIVEAU_DE_L_AURA_DU_PALADIN = 6;

export function porteUneAura(data: unknown): boolean {
  if (!data || typeof data !== "object") return false;
  const classes = (data as { classes?: unknown }).classes;
  if (!Array.isArray(classes)) return false;
  return classes.some((c: unknown) => {
    if (!c || typeof c !== "object") return false;
    const { class: classe, level } = c as { class?: { kind?: unknown; key?: unknown }; level?: unknown };
    return classe?.kind === "rule" && classe.key === "paladin" && typeof level === "number" && level >= NIVEAU_DE_L_AURA_DU_PALADIN;
  });
}
