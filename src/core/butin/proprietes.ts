import { z } from "zod";
import fonds from "@/data/butin/proprietes.json";
import { zModifier, type Modifier as ModificateurDeclare } from "../schemas/rule-blocks/primitives";
import { zTrigger, type Trigger } from "../rules/triggers";
import { ELEMENTS, INTENTIONS, type Element, type Intention } from "./elements";

/**
 * V4-402 (specs/butin-procedural.md §5, ADR 0218) — le fonds fermé de propriétés et de défauts d'un objet assemblé.
 * Une propriété est un gabarit : ses réglages (`settings`) s'y écrivent, `"$nom"` pour une valeur, `"{nom}"` dans un
 * texte ou une cible, `"$nom.champ"` pour un champ de l'option choisie. Fonctions PURES.
 */

/** Où une propriété se pose. `melee` et `ranged` : une arme de ce genre seulement ; `focus` : bâton, baguette, orbe… */
export const POSES = ["weapon", "melee", "ranged", "armor", "shield", "jewel", "cloth", "focus"] as const;
export type Pose = (typeof POSES)[number];

/** L'attache : ce qui déclenche l'effet. */
export const ATTACHES = ["once", "charges", "constant", "on_hit", "when_hit"] as const;

const BOTTES = ["push", "topple", "slow", "sap", "vex", "graze"] as const;

const zValeur = z.union([z.number(), z.string()]);
const zOption = z
  .object({ value: zValeur, weight: z.number().int().optional(), label: z.string().optional(), element: z.enum(ELEMENTS).optional(), intent: z.enum(INTENTIONS).optional() })
  .catchall(zValeur);
const zReglages = z.record(z.string(), z.array(zOption).min(1));

const zEffets = z.strictObject({
  modifiers: z.array(z.record(z.string(), z.unknown())).min(1).optional(),
  /** La botte que l'arme joue à la place de la sienne, sans qu'il faille l'avoir apprise. */
  mastery: z.enum(BOTTES).optional(),
  spells: z.array(z.strictObject({ key: z.string(), uses: z.union([z.number(), z.string()]) })).min(1).optional(),
  triggers: z.array(z.record(z.string(), z.unknown())).min(1).optional(),
  /** Combien de liens d'harmonisation il occupe. */
  attunement_cost: z.number().int().min(2).optional(),
});

export const zPropriete = z.strictObject({
  key: z.string(),
  name: z.string().min(1),
  /** Un objet ne porte jamais deux propriétés de la même famille. */
  family: z.string(),
  tags: z.array(z.enum(POSES)).min(1),
  intent: z.enum(INTENTIONS),
  element: z.enum(ELEMENTS).optional(),
  bind: z.enum(ATTACHES),
  /** La condition, pour le tirage et l'affichage ; le moteur la lit dans l'effet. */
  when: z.enum(["creature", "wounded", "surprise", "unseen", "ally", "night", "day"]).optional(),
  weight: z.number().int().min(0),
  settings: zReglages.optional(),
  effects: zEffets,
  text: z.string().min(1),
});
export type Propriete = z.infer<typeof zPropriete>;

const zDefaut = z.strictObject({
  key: z.string(),
  name: z.string().min(1),
  /** Les points de capacité qu'il rend. */
  gives: z.number().int().min(1),
  tags: z.array(z.enum(POSES)).min(1).optional(),
  settings: zReglages.optional(),
  effects: zEffets,
  text: z.string().min(1),
});
export type Defaut = z.infer<typeof zDefaut>;

export const PROPRIETES: readonly Propriete[] = z.array(zPropriete).parse(fonds.properties);
export const DEFAUTS: readonly Defaut[] = z.array(zDefaut).parse(fonds.flaws);

export type Reglages = Readonly<Record<string, number | string>>;

/** Ce qu'une propriété fait, une fois réglée : des briques du moteur, rien d'autre. */
export interface EffetsLus {
  modifiers: ModificateurDeclare[];
  mastery?: (typeof BOTTES)[number];
  spells: { key: string; uses: number | "at_will" }[];
  triggers: Trigger[];
  attunementCost: number;
}

type Option = z.infer<typeof zOption>;
type Choix = Record<string, Option>;

/** L'option choisie de chaque réglage ; un réglage absent ou devenu inconnu prend la première. */
function choisir(settings: Record<string, Option[]> | undefined, set: Reglages | undefined): Choix {
  return Object.fromEntries(Object.entries(settings ?? {}).map(([nom, options]) => [nom, options.find((o) => o.value === set?.[nom]) ?? options[0]!]));
}

function lireRepere(repere: string, choix: Choix): number | string {
  const [nom, champ] = repere.split(".") as [string, string?];
  const lue = choix[nom]?.[champ ?? "value"];
  if (lue === undefined) throw new Error(`Fonds de propriétés : réglage inconnu « ${repere} »`);
  return lue;
}

function ecrire(modele: unknown, choix: Choix): unknown {
  if (typeof modele === "string") {
    if (modele.startsWith("$")) return lireRepere(modele.slice(1), choix);
    return modele.replace(/\{([a-z_]+(?:\.[a-z_]+)?)\}/g, (_, repere: string) => String(lireRepere(repere, choix)));
  }
  if (Array.isArray(modele)) return modele.map((m) => ecrire(m, choix));
  if (modele !== null && typeof modele === "object") return Object.fromEntries(Object.entries(modele).map(([k, v]) => [k, ecrire(v, choix)]));
  return modele;
}

const zUsages = z.union([z.number().int().positive(), z.literal("at_will")]);

function effetsDe(e: Propriete["effects"], choix: Choix): EffetsLus {
  return {
    modifiers: z.array(zModifier).parse(ecrire(e.modifiers ?? [], choix)),
    ...(e.mastery ? { mastery: e.mastery } : {}),
    spells: (e.spells ?? []).map((s) => ({ key: String(ecrire(s.key, choix)), uses: zUsages.parse(ecrire(s.uses, choix)) })),
    triggers: z.array(zTrigger).parse(ecrire(e.triggers ?? [], choix)),
    attunementCost: e.attunement_cost ?? 1,
  };
}

export interface ProprieteLue {
  /** Son poids brut, en points de magie. */
  poids: number;
  element: Element | null;
  intention: Intention;
  effets: EffetsLus;
  texte: string;
}

/** Le poids d'une propriété réglée : le sien, plus celui de chaque option choisie. */
export function poidsDe(p: Pick<Propriete, "weight" | "settings">, set?: Reglages): number {
  return Object.values(choisir(p.settings, set)).reduce((n, o) => n + (o.weight ?? 0), p.weight);
}

/** L'élément d'une propriété réglée : celui de l'option (un sort enclos), sinon le sien. */
export function elementDe(p: Pick<Propriete, "element" | "settings">, set?: Reglages): Element | null {
  return Object.values(choisir(p.settings, set)).find((o) => o.element)?.element ?? p.element ?? null;
}

export function lirePropriete(p: Propriete, set?: Reglages): ProprieteLue {
  const choix = choisir(p.settings, set);
  return {
    poids: poidsDe(p, set),
    element: elementDe(p, set),
    intention: Object.values(choix).find((o) => o.intent)?.intent ?? p.intent,
    effets: effetsDe(p.effects, choix),
    texte: String(ecrire(p.text, choix)),
  };
}

export function lireDefaut(d: Defaut, set?: Reglages): { effets: EffetsLus; texte: string } {
  const choix = choisir(d.settings, set);
  return { effets: effetsDe(d.effects, choix), texte: String(ecrire(d.text, choix)) };
}

/** Les réglages donnés sont-ils tous connus de la propriété ? */
export function reglagesConnus(settings: Record<string, readonly { value: number | string }[]> | undefined, set: Reglages | undefined): boolean {
  return Object.entries(set ?? {}).every(([nom, v]) => settings?.[nom]?.some((o) => o.value === v) === true);
}

/** Toutes les façons de régler une propriété ou un défaut. */
export function reglagesPossibles(settings: Propriete["settings"]): Reglages[] {
  return Object.entries(settings ?? {}).reduce<Reglages[]>((faits, [nom, options]) => faits.flatMap((f) => options.map((o) => ({ ...f, [nom]: o.value }))), [{}]);
}
