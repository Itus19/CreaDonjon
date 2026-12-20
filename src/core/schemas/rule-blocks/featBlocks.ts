import { z } from "zod";
import { ABILITIES, type Ability } from "../../rules/abilities";

/**
 * V4-56 — la fiche de don, d'aptitude et de trait : ses deux blocs d'identité.
 *
 * `feat` dit ce qu'est un don (sa catégorie, s'il se reprend) ; avant, la
 * catégorie ne vivait que dans `source_raw.type`, une donnée brute de l'import
 * que personne ne pouvait saisir ni surcharger. `prerequisites` passe en
 * version 2 : une liste de conditions que le moteur sait vérifier, au lieu de
 * textes (« Niveau 4 ou plus ») qu'il ne pouvait que montrer.
 *
 * La hausse de caractéristique d'un don (+1, au choix, maximum 20 ou 30) n'est
 * pas ici : c'est une brique du bloc `choices` (`ability` + `increase`), la
 * même que celle d'un historique ou d'une espèce maison.
 */

/**
 * Les quatre catégories de don du SRD 5.2.1. Valeurs gardées telles que
 * l'import et les choix (`{ kind: "feat", category }`) les écrivent déjà
 * depuis V3.1-116 : les renommer obligerait à réécrire chaque fiche de choix.
 */
// V4-136 : les Manifestations occultes de l'occultiste sont des dons de leur propre catégorie (choix de l'auteur à confirmer).
// V4-197 : `maneuver`, les manœuvres de combat choisies par case (comme les manifestations), données personnelles ou maison.
export const FEAT_CATEGORIES = ["origin", "general", "fighting-style", "epic-boon", "eldritch-invocation", "maneuver"] as const;
export type FeatCategory = (typeof FEAT_CATEGORIES)[number];

export const zFeatBlockData = z.object({
  category: z.enum(FEAT_CATEGORIES),
  /**
   * Présent : le don se reprend. `distinct_choice` nomme le choix de la fiche
   * dont la réponse doit changer à chaque prise (Initié à la magie : une autre
   * liste de sorts). Absent : le don ne se prend qu'une fois.
   */
  repeatable: z.object({ distinct_choice: z.string().min(1).optional() }).optional(),
});
export type FeatBlockData = z.infer<typeof zFeatBlockData>;

/** Ce qu'un personnage peut « avoir » et qu'un prérequis demande (« capacité Sorts », « Style de combat »). Liste fermée. */
export const PREREQUISITE_CAPABILITIES = ["spellcasting", "pact_magic", "fighting_style"] as const;
export type PrerequisiteCapability = (typeof PREREQUISITE_CAPABILITIES)[number];

/** Les formations d'armure qu'un don peut exiger (Maître des armures lourdes…). */
export const ARMOR_TRAININGS = ["light", "medium", "heavy", "shield"] as const;
export type ArmorTraining = (typeof ARMOR_TRAININGS)[number];

const zAbility = z.enum(ABILITIES as unknown as [Ability, ...Ability[]]);
const zScore = z.number().int().min(1).max(30);

/**
 * Une condition de prérequis. Plusieurs valeurs dans `any` : une seule suffit
 * (« Force ou Dextérité 13 »). `text` est le repli d'une condition que le
 * moteur ne sait pas lire : elle s'affiche, la table la vérifie.
 */
export const zPrerequisite = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("level"), min: z.number().int().min(1).max(30) }),
  z.object({ kind: z.literal("ability"), any: z.array(z.object({ ability: zAbility, min: zScore })).min(1) }),
  z.object({ kind: z.literal("capability"), any: z.array(z.enum(PREREQUISITE_CAPABILITIES)).min(1) }),
  z.object({ kind: z.literal("armor_training"), any: z.array(z.enum(ARMOR_TRAININGS)).min(1) }),
  z.object({ kind: z.literal("text"), text: z.string().min(1) }),
  // V4-136 : un niveau dans UNE classe (« Occultiste de niveau 5 ou plus ») et un autre don pris (« Pacte de la lame »).
  z.object({ kind: z.literal("class_level"), class: z.string().min(1), label: z.string().min(1).optional(), min: z.number().int().min(1).max(20) }),
  z.object({ kind: z.literal("feat"), key: z.string().min(1), label: z.string().min(1).optional() }),
]);
export type Prerequisite = z.infer<typeof zPrerequisite>;

/** `prerequisites` v2 : toutes les conditions de `all` doivent tenir. */
export const zPrerequisitesBlockData = z.object({ all: z.array(zPrerequisite).min(1) });
export type PrerequisitesBlockData = z.infer<typeof zPrerequisitesBlockData>;

// ---------------------------------------------------------------------------
// Lire un prérequis écrit en texte (forme 1, formulaire maison)
// ---------------------------------------------------------------------------

const ABILITY_WORDS: Readonly<Record<string, Ability>> = {
  force: "str",
  for: "str",
  str: "str",
  strength: "str",
  dexterite: "dex",
  dex: "dex",
  dexterity: "dex",
  constitution: "con",
  con: "con",
  intelligence: "int",
  int: "int",
  sagesse: "wis",
  sag: "wis",
  wis: "wis",
  wisdom: "wis",
  charisme: "cha",
  cha: "cha",
  charisma: "cha",
};

const CAPABILITY_WORDS: readonly [RegExp, PrerequisiteCapability][] = [
  [/magie de pacte|pact magic/, "pact_magic"],
  [/sorts|incantation|spellcasting/, "spellcasting"],
  [/style de combat|fighting style/, "fighting_style"],
];

const ARMOR_WORDS: readonly [RegExp, ArmorTraining][] = [
  [/legere|light/, "light"],
  [/intermediaire|medium/, "medium"],
  [/lourde|heavy/, "heavy"],
  [/bouclier|shield/, "shield"],
];

function plain(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();
}

/**
 * Une condition écrite en toutes lettres, rendue en condition lisible par le
 * moteur. Reconnaît les tournures de l'import (« Niveau 4 ou plus », « FOR 13
 * ou plus », « Fighting Style ») et du Manuel saisi (« Niveau 4 ou supérieur »,
 * « Intelligence, Sagesse ou Charisme 13 ou plus », « capacité Sorts ou Magie
 * de pacte », « formation aux armures légères »). Le reste devient `text`.
 */
export function parsePrerequisiteText(raw: string): Prerequisite {
  const text = raw.trim();
  const p = plain(text);

  const level = /^(?:niveau|level)\s+(\d+)/.exec(p);
  if (level) return { kind: "level", min: Number(level[1]) };

  const score = /^(.+?)\s+(\d+)(?:\s*\+|\s+ou\s+plus|\s+or\s+higher)?$/.exec(p);
  if (score) {
    const words = score[1].split(/\s*(?:,|\bou\b|\bor\b)\s*/).filter((w) => w !== "");
    const abilities = words.map((w) => ABILITY_WORDS[w]);
    if (abilities.length > 0 && abilities.every((a): a is Ability => a !== undefined)) {
      const min = Number(score[2]);
      return { kind: "ability", any: abilities.map((ability) => ({ ability, min })) };
    }
  }

  if (/^(?:formation|maitrise|training|proficiency)\b/.test(p)) {
    const any = ARMOR_WORDS.filter(([re]) => re.test(p)).map(([, t]) => t);
    if (any.length > 0) return { kind: "armor_training", any };
  }

  const capabilities = CAPABILITY_WORDS.filter(([re]) => re.test(p)).map(([, c]) => c);
  if (capabilities.length > 0 && (/^(?:capacite|aptitude|feature)\b/.test(p) || /^(?:fighting style|spellcasting|pact magic)$/.test(p))) {
    return { kind: "capability", any: capabilities };
  }

  return { kind: "text", text };
}

/**
 * Relecture `prerequisites` v1 → v2 : chaque texte devient une condition.
 * Une donnée déjà en forme 2 passe telle quelle — l'import SRD passe par une
 * fonction Postgres qui n'écrit pas `schema_version` (même cas que V4-55).
 */
export function prerequisitesV1ToV2(data: unknown): PrerequisitesBlockData {
  if (data && typeof data === "object" && Array.isArray((data as { all?: unknown }).all)) return data as PrerequisitesBlockData;
  const items = (data as { items?: unknown } | null)?.items;
  if (!Array.isArray(items)) throw new Error("prerequisites v1 sans liste `items`");
  const texts = items.filter((i): i is string => typeof i === "string" && i.trim() !== "");
  // L'import du Manuel (V4-53) coupait aux virgules : « Intelligence, Sagesse ou Charisme 13 » était devenu deux textes.
  const joined: string[] = [];
  let pending = "";
  for (const t of texts) {
    if (ABILITY_WORDS[plain(t)] !== undefined) {
      pending += `${t.trim()}, `;
      continue;
    }
    joined.push(pending + t.trim());
    pending = "";
  }
  if (pending) joined.push(pending.replace(/,\s*$/, ""));
  const all = joined.map(parsePrerequisiteText);
  if (all.length === 0) throw new Error("prerequisites v1 vide");
  return { all };
}
