import { z } from "zod";
import { ABILITIES, type Ability } from "../../rules/abilities";
import { zLocalized, zModifier } from "./primitives";

/**
 * Le choix accordé (V3.1-116, ADR 0046) : un seul mécanisme pour tout ce
 * qu'une fiche de règles laisse choisir au joueur — compétence, langue,
 * outil, don, sort, caractéristique, type de dégâts, ou une OPTION nommée
 * qui porte ses propres effets (lignage, legs, ascendance, liste de sorts).
 *
 * Porté par le bloc `choices` d'une fiche (trait d'espèce, don, historique,
 * aptitude). La réponse vit dans `character.choices[<clé qualifiée>]`, un
 * tableau de clés ; la résolution est `src/core/rules/choices.ts`.
 */

const zAbility = z.enum(ABILITIES as unknown as [Ability, ...Ability[]]);

/** Identifiant d'un choix ou d'une option : il entre dans la clé stockée sur le personnage, il ne change donc jamais. */
const zChoiceId = z.string().regex(/^[a-z0-9_-]+$/, "Identifiant en minuscules, chiffres, tirets ou soulignés.");

/**
 * Lancer un sort sans emplacement : un nombre d'usages, autant que le bonus de maîtrise,
 * ou à volonté (V4-129, Maîtrise des sorts : toujours au niveau le plus bas du sort).
 */
export const zFreeCast = z.object({
  /**
   * V4-173 (Ennemi juré) : `{ column }` lit le nombre dans une colonne de la classe qui accorde le sort
   * (`class_specific_favored_enemies` : 2 au niveau 1, 6 au niveau 17) ; la fiche calculée le remplace par le nombre.
   */
  /** V4-197 (Carte stellaire) : `{ ability }`, autant que le modificateur de cette caractéristique (au moins 1). */
  uses: z.union([
    z.number().int().positive(),
    z.literal("proficiency"),
    z.literal("at_will"),
    z.object({ column: z.string().regex(/^[a-z0-9_]+$/) }),
    z.object({ ability: z.enum(["str", "dex", "con", "int", "wis", "cha"]) }),
  ]),
  refresh: z.enum(["short_rest", "long_rest"]),
  /** V4-110 (Maître des ombres) : gratuit seulement dans cette lumière, à la place du lanceur. */
  in_lighting: z.array(z.enum(["bright", "dim", "dark"])).min(1).optional(),
  /**
   * V4-167 (Ressourcement, Cercle de la Terre) : un compteur partagé par tous les sorts qui portent ce nom
   * (« l'un de ces sorts, une fois par repos long ») ; absent, chaque sort a le sien.
   */
  pool: z.string().regex(/^[a-z0-9-]+$/).optional(),
  /** V4-167 : le niveau (de classe, comme `at_level`) à partir duquel le lancer gratuit existe ; absent : avec le sort. */
  from_level: z.number().int().min(1).max(20).optional(),
});
export type FreeCast = z.infer<typeof zFreeCast>;
/** Le lancer gratuit tel que la fiche calculée le porte : la colonne de classe déjà lue. */
export type FreeCastResolu = Omit<FreeCast, "uses"> & { uses: number | "proficiency" | "at_will" };

/** Un sort qu'une option accorde d'office, à partir d'un niveau de personnage (lignage : niveaux 1, 3, 5). */
export const zGrantedSpell = z.object({
  key: z.string().min(1),
  /** Niveau de personnage où le sort est appris. Absent : 1. */
  at_level: z.number().int().min(1).max(20).optional(),
  always_prepared: z.boolean().optional(),
  free_cast: zFreeCast.optional(),
  /** V4-197 (Maître télékinétique) : la caractéristique d'incantation fixée par la règle, pour une classe qui n'en a pas. */
  ability: z.enum(ABILITIES).optional(),
  /** V4-197 (Sorts du Cercle de la Lune) : le sort se lance aussi sous Forme sauvage. */
  in_wild_shape: z.literal(true).optional(),
  /**
   * V4-197 (Carte stellaire, esquisse A) : le sort n'est accordé que tant que le personnage tient en main l'objet
   * fabriqué par cet effet de cette règle (la ligne du sac `crafted {rule, effect}`, équipée à la main).
   */
  while_holding: z.object({ rule: z.string().min(1), effect: z.string().min(1) }).strict().optional(),
  /** V4-197 (Orateur animal) : le sort ne se lance que comme rituel (dix minutes de plus, sans emplacement). */
  ritual_only: z.literal(true).optional(),
});
export type GrantedSpellData = z.infer<typeof zGrantedSpell>;

export type ChoiceFrom =
  /**
   * `tools` : un outil peut remplacer une compétence (Doué : « trois compétences ou outils »).
   * `expertise` (V3.1-49) : le choix porte sur des compétences DÉJÀ maîtrisées et
   * leur donne l'expertise (Roublard, Barde).
   */
  | { kind: "skill"; options?: string[]; tools?: boolean; expertise?: boolean }
  | { kind: "language"; options?: string[] }
  | { kind: "tool"; options?: string[] }
  /** `category` : la catégorie du don (`origin`, `general`, `fighting-style`, `epic-boon`). Absente : tout don. */
  | { kind: "feat"; category?: string }
  /**
   * Un sort. Filtres facultatifs : une liste (`list`) ou plusieurs (`lists`),
   * un niveau exact (`level`, 0 : sort mineur) ou maximal (`max_level`), une
   * école (`school`). Découvertes magiques : trois listes ; Savant en
   * évocation : magicien, évocation, niveau 2 au plus.
   */
  | {
      kind: "spell";
      list?: string;
      lists?: string[];
      level?: number;
      max_level?: number;
      school?: string;
      spellbook?: boolean;
      casting_action?: boolean;
      ritual?: boolean;
      target_only?: boolean;
      always_prepared?: boolean;
      free_cast?: FreeCast;
    }
  /**
   * `spellcasting` : cette caractéristique sert aux sorts accordés par la même fiche, ou par l'option qui la porte.
   * `increase` (V4-56) : la HAUSSE de caractéristique d'un don (+1 en Force ou Dextérité). `max` : le plafond
   * que cette hausse peut atteindre (30 pour une faveur épique) ; absent, celui du ruleset (`ability_score_cap`).
   */
  | { kind: "ability"; options?: Ability[]; spellcasting?: boolean; increase?: { amount: number; max?: number } }
  | { kind: "damage_type"; options?: string[] }
  | { kind: "option"; options: ChoiceOption[] };

export interface ChoiceOption {
  id: string;
  label: Record<string, string>;
  /** V3.1-118 : ce que donne l'option, en une phrase, quand ses effets ne sont pas structurés (Ascendance gigante). */
  description?: Record<string, string>;
  modifiers?: z.infer<typeof zModifier>[];
  spells?: GrantedSpellData[];
  /** Les choix que cette option ouvre à son tour (Initié à la magie : la liste choisie ouvre ses sorts). */
  grants?: ChoiceGrant[];
}

export interface ChoiceGrant {
  id: string;
  label: Record<string, string>;
  /** Nombre de valeurs à choisir. Absent : 1. */
  count?: number;
  /** Niveau de personnage à partir duquel le choix s'ouvre. Absent : 1. */
  at_level?: number;
  /** Le choix se rouvre au repos (Cercle de la Terre). Absent : jamais. */
  refresh?: "never" | "short_rest" | "long_rest";
  from: ChoiceFrom;
}

export const zChoiceOption: z.ZodType<ChoiceOption> = z.lazy(() =>
  z.object({
    id: zChoiceId,
    label: zLocalized,
    description: zLocalized.optional(),
    modifiers: z.array(zModifier).optional(),
    spells: z.array(zGrantedSpell).optional(),
    grants: z.array(zChoiceGrant).optional(),
  })
);

const zKeyList = z.array(z.string().min(1)).min(1).optional();

export const zChoiceFrom: z.ZodType<ChoiceFrom> = z.lazy(() =>
  z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("skill"), options: zKeyList, tools: z.boolean().optional(), expertise: z.boolean().optional() }),
    z.object({ kind: z.literal("language"), options: zKeyList }),
    z.object({ kind: z.literal("tool"), options: zKeyList }),
    z.object({ kind: z.literal("feat"), category: z.string().min(1).optional() }),
    z.object({
      kind: z.literal("spell"),
      list: z.string().min(1).optional(),
      lists: z.array(z.string().min(1)).min(1).optional(),
      level: z.number().int().min(0).max(9).optional(),
      max_level: z.number().int().min(0).max(9).optional(),
      school: z.string().min(1).optional(),
      /** V4-129 : un sort du grimoire du personnage (Maîtrise des sorts, Sorts de prédilection). */
      spellbook: z.boolean().optional(),
      /** V4-129 : un temps d'incantation d'une action (Maîtrise des sorts). */
      casting_action: z.boolean().optional(),
      /** V4-136 : un sort qui porte la mention « rituel » (Pacte du grimoire). */
      ritual: z.boolean().optional(),
      /** V4-136 : la réponse désigne un sort déjà connu (Décharge déchirante : « l'un de vos sorts mineurs ») ; rien n'est accordé. */
      target_only: z.boolean().optional(),
      always_prepared: z.boolean().optional(),
      free_cast: zFreeCast.optional(),
    }),
    z.object({
      kind: z.literal("ability"),
      options: z.array(zAbility).min(1).optional(),
      spellcasting: z.boolean().optional(),
      increase: z.object({ amount: z.number().int().min(1).max(2), max: z.number().int().min(1).max(30).optional() }).optional(),
    }),
    z.object({ kind: z.literal("damage_type"), options: zKeyList }),
    z.object({
      kind: z.literal("option"),
      options: z
        .array(zChoiceOption)
        .min(1)
        .refine((options) => new Set(options.map((o) => o.id)).size === options.length, { message: "Deux options portent le même identifiant." }),
    }),
  ])
);

export const zChoiceGrant: z.ZodType<ChoiceGrant> = z.lazy(() =>
  z.object({
    id: zChoiceId,
    label: zLocalized,
    count: z.number().int().min(1).max(20).optional(),
    at_level: z.number().int().min(1).max(20).optional(),
    refresh: z.enum(["never", "short_rest", "long_rest"]).optional(),
    from: zChoiceFrom,
  })
);

/**
 * Le bloc `choices` d'une fiche de règles. `presets` : des réponses imposées
 * par cette fiche à un choix d'une AUTRE fiche qu'elle accorde (l'historique
 * Acolyte impose la liste du clerc à son Initié à la magie). Clé : la clé
 * qualifiée du choix, telle qu'elle serait stockée sur le personnage.
 */
export const zChoicesBlockData = z
  .object({
    grants: z.array(zChoiceGrant),
    presets: z.record(z.string().min(1), z.array(z.string().min(1)).min(1)).optional(),
  })
  .refine((d) => new Set(d.grants.map((g) => g.id)).size === d.grants.length, { message: "Deux choix portent le même identifiant." });
export type ChoicesBlockData = z.infer<typeof zChoicesBlockData>;
