import { ABILITIES, SKILLS } from "./abilities";
import type { SeededRng } from "../dice/rng";
import { resolveChoices, type OpenChoice, type ResolveChoicesInput, type SpellMeta } from "./choices";
import { SRD_LANGUAGES } from "./languesDesRegles";
import type { ClassSpellBudget } from "./budgetSorts";
import type { SpellcastingBlockData } from "../schemas/blocks/spellcasting";
import { SPELLBOOK_CLASSES, spellbookSize } from "./spellbook";

/**
 * V3.2-206 — Les choix qu'un personnage tiré au sort laisse ouverts, remplis
 * par le moteur : compétences de classe, langues, maîtrises d'armes, choix
 * des fiches (don d'historique, ses sorts), sorts de classe. Tirage à graine
 * fixe ; jamais de réponse hors des options que la règle propose.
 */

/** Un choix « restant » de `assembleResolvedRuleset` (compétences de classe, langues, maîtrises d'armes). */
export interface ChoixRestant {
  id: string;
  count: number;
  options: readonly string[];
  kind: "skill" | "language" | "weapon_mastery";
}

/** Tire `n` éléments distincts d'une liste, dans un ordre stable pour une graine donnée. */
export function tirerSansRemise<T>(rng: SeededRng, items: readonly T[], n: number): T[] {
  const reste = [...items];
  const tires: T[] = [];
  while (tires.length < n && reste.length > 0) tires.push(reste.splice(rng.nextInt(reste.length), 1)[0]!);
  return tires;
}

/**
 * Remplit les choix restants qui n'ont pas encore de réponse. Une compétence
 * déjà maîtrisée (par l'historique) n'est retirée qu'en dernier recours :
 * elle ne servirait à rien.
 */
export function remplirChoixRestants(
  rng: SeededRng,
  restants: readonly ChoixRestant[],
  choices: Readonly<Record<string, unknown>>,
  dejaMaitrisees: readonly string[]
): Record<string, unknown> {
  const suite: Record<string, unknown> = { ...choices };
  const prises = new Set(dejaMaitrisees);
  for (const choix of restants) {
    if (Array.isArray(suite[choix.id]) && (suite[choix.id] as unknown[]).length > 0) continue;
    const neuves = choix.options.filter((o) => !prises.has(o));
    const tires = tirerSansRemise(rng, neuves.length >= choix.count ? neuves : choix.options, choix.count);
    if (tires.length === 0) continue;
    if (choix.kind === "skill") tires.forEach((t) => prises.add(t));
    suite[choix.id] = tires;
  }
  return suite;
}

/** Ce qu'un choix des fiches peut recevoir, d'après sa provenance. Vide : on le laisse ouvert. */
export function candidatsDuChoix(
  open: OpenChoice,
  ctx: { spells: Readonly<Record<string, SpellMeta>>; feats: Readonly<Record<string, { category?: string }>>; proficientSkills: readonly string[] }
): string[] {
  const from = open.from;
  switch (from.kind) {
    case "skill":
      if (from.expertise) return (from.options ?? ctx.proficientSkills).filter((s) => ctx.proficientSkills.includes(s));
      return [...(from.options ?? SKILLS)];
    case "language":
      return [...(from.options ?? SRD_LANGUAGES)];
    case "tool":
    case "damage_type":
      return [...(from.options ?? [])];
    case "ability":
      return [...(from.options ?? ABILITIES)];
    case "option":
      return from.options.map((o) => o.id);
    case "feat":
      return Object.entries(ctx.feats)
        .filter(([, f]) => !from.category || f.category === from.category)
        .map(([k]) => k)
        .sort();
    case "spell": {
      const listes = from.lists ?? (from.list ? [from.list] : null);
      return Object.entries(ctx.spells)
        .filter(([, m]) => !listes || m.lists.some((l) => listes.includes(l)))
        .filter(([, m]) => (from.level === undefined ? true : m.level === from.level))
        .filter(([, m]) => (from.max_level === undefined ? true : m.level <= from.max_level))
        .filter(([, m]) => !from.school || m.school === from.school)
        .map(([k]) => k)
        .sort();
    }
  }
}

/**
 * Remplit les choix des fiches (don d'historique, ses sorts…). Plusieurs
 * passes : un don choisi ouvre ses propres choix. Une réponse imposée par une
 * autre fiche n'est jamais touchée.
 */
export function remplirChoixOuverts(rng: SeededRng, input: ResolveChoicesInput, ctx: { spells: Readonly<Record<string, SpellMeta>> }): Record<string, unknown> {
  const choices: Record<string, unknown> = { ...input.choices };
  for (let passe = 0; passe < 4; passe++) {
    const resolu = resolveChoices({ ...input, choices, spells: ctx.spells });
    let change = false;
    for (const open of resolu.open) {
      if (open.preset || open.chosen.length >= open.count) continue;
      const candidats = candidatsDuChoix(open, { spells: ctx.spells, feats: input.feats ?? {}, proficientSkills: resolu.proficientSkills }).filter(
        (c) => !open.chosen.includes(c)
      );
      const tires = tirerSansRemise(rng, candidats, open.count - open.chosen.length);
      if (tires.length === 0) continue;
      choices[open.key] = [...open.chosen, ...tires];
      change = true;
    }
    if (!change) break;
  }
  return choices;
}

/** Les sorts de classe d'un personnage de niveau 1 : sorts mineurs et sorts de niveau 1 de sa liste, dans les limites de son budget. */
export function tirerSortsDeClasse(
  rng: SeededRng,
  budgets: readonly ClassSpellBudget[],
  spells: Readonly<Record<string, SpellMeta>>,
  dejaPris: ReadonlySet<string> = new Set()
): SpellcastingBlockData | undefined {
  const known: SpellcastingBlockData["known"] = [];
  const prepared: string[] = [];
  const pris = new Set(dejaPris);
  for (const b of budgets) {
    const deLaListe = Object.entries(spells)
      .filter(([k, m]) => m.lists.includes(b.spellList) && !pris.has(k))
      .sort(([a], [c]) => a.localeCompare(c));
    const mineurs = tirerSansRemise(
      rng,
      deLaListe.filter(([, m]) => m.level === 0).map(([k]) => k),
      b.cantripsAllowed
    );
    // V3.2-219 : un magicien remplit son grimoire (6 sorts) et en prépare le budget de sa classe.
    const grimoire = SPELLBOOK_CLASSES.has(b.classKey);
    const sorts = tirerSansRemise(
      rng,
      deLaListe.filter(([, m]) => m.level >= 1 && m.level <= b.maxSpellLevel).map(([k]) => k),
      grimoire ? Math.max(b.spellsAllowed, spellbookSize(1)) : b.spellsAllowed
    );
    for (const k of mineurs) {
      pris.add(k);
      known.push({ ref: { kind: "rule", key: k }, origin: "class" });
      prepared.push(k);
    }
    sorts.forEach((k, i) => {
      pris.add(k);
      known.push({ ref: { kind: "rule", key: k }, origin: grimoire ? "spellbook" : "class" });
      if (!grimoire || i < b.spellsAllowed) prepared.push(k);
    });
  }
  if (known.length === 0) return undefined;
  return {
    __v: 1,
    sources: budgets.map((b) => ({ class: b.classKey, ability: b.ability as SpellcastingBlockData["sources"][number]["ability"] })),
    known,
    prepared,
    slot_override: null,
  };
}
