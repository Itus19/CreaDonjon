"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import type { CharacterBlockData } from "@/src/core/schemas/blocks/character";
import type { SpellcastingBlockData } from "@/src/core/schemas/blocks/spellcasting";
import { spellMeta } from "@/src/core/rules/spellForm";
import { useWorldRuleEntries } from "../useWorldRuleEntries";
import { useRuleEntryBlocks, type RuleEntryBlockData } from "../useRuleEntryBlocks";
import SelecteurSorts, { type CandidatSort } from "../characterCreator/SelecteurSorts";
import SelecteurGrimoire from "../characterCreator/SelecteurGrimoire";
import FicheSort from "../characterCreator/FicheSort";
import { SPELLBOOK_CLASSES, spellbookKeys, spellbookSize } from "@/src/core/rules/spellbook";
import { zSubclassSpellcastingBlockData } from "@/src/core/schemas/rule-blocks/blocks";
import { subclassSpellBudget } from "@/src/core/rules/subclassSpellcasting";
import { budgetDeSortsDeClasse, listesDuBudget, type ClassSpellBudget } from "@/src/core/rules/budgetSorts";

function findBlock<T>(blocks: RuleEntryBlockData[] | undefined, blockType: string): T | null {
  const found = blocks?.find((b) => b.blockType === blockType);
  return found ? (found.data as T) : null;
}

/** `null` pour une reference d'entite — un sort connu n'en a jamais, mais le type de `known[].ref` reste l'union `BlockReference`. */
function ruleKeyOf(ref: SpellcastingBlockData["known"][number]["ref"]): string | null {
  return ref.kind === "rule" ? ref.key : null;
}

/**
 * V3.1-211 — une classe qui ne lance pas de sorts, mais dont la sous-classe
 * oui (Roublard Arnaqueur arcanique) : le budget et la liste viennent du bloc
 * `subclass_spellcasting` de la sous-classe (`subclassSpellBudget`).
 */
function computeSubclassBudget(classKey: string, className: string, level: number, blocks: RuleEntryBlockData[] | undefined): ClassSpellBudget | null {
  const lu = zSubclassSpellcastingBlockData.safeParse(findBlock<unknown>(blocks, "subclass_spellcasting"));
  if (!lu.success) return null;
  const b = subclassSpellBudget(lu.data, level);
  if (!b || (b.cantrips === 0 && b.prepared === 0)) return null;
  return { classKey, className, spellList: b.spellList, ability: b.ability, cantripsAllowed: b.cantrips, spellsAllowed: b.prepared, maxSpellLevel: b.maxSpellLevel };
}

/** Exportée pour le chemin de création (V3.1-49) : un choix de sort s'y filtre par liste et par niveau. */
export function spellClassesAndLevel(blocks: RuleEntryBlockData[] | undefined): { classes: string[]; level: number | null } {
  // V4-55 : lus dans `spell_casting`, plus dans le tableau brut de l'import SRD.
  const meta = spellMeta(new Map((blocks ?? []).map((b) => [b.blockType, b.data] as const)));
  return meta ? { classes: meta.classes, level: meta.level } : { classes: [], level: null };
}

/**
 * Sorts connus/prepares a la creation (point 7 du retour utilisateur) —
 * hors perimetre de specs/wiki-liens-et-personnages.md §B8, ajoute en plus
 * des sept etapes. Un budget par classe incantatrice du personnage (cantrips
 * + sorts, plafonnes par le niveau max d'emplacement disponible), sorts
 * filtres par la meme liste de classes que le SRD (`Spells.classes`).
 * Ecrit directement dans le bloc `spellcasting` (separe de `character`),
 * cree a la validation si au moins un sort a ete choisi.
 */
export default function SpellSelectionStep({
  worldSlug,
  character,
  spellcasting,
  onUpdateSpellcasting,
  dejaPris,
}: {
  worldSlug: string;
  character: CharacterBlockData;
  spellcasting: SpellcastingBlockData;
  onUpdateSpellcasting: (data: SpellcastingBlockData) => void;
  /** AG-5 : les sorts qu'une autre source (espèce, don, sous-classe) donne déjà. */
  dejaPris?: ReadonlyMap<string, string>;
}) {
  const t = useTranslations("creation.sorts");
  const [touche, setTouche] = useState<string | null>(null);
  const entries = useWorldRuleEntries(worldSlug);
  const spellEntries = entries.filter((e) => e.entryType === "spell");
  const classKeys = character.classes.filter((c) => c.class.kind === "rule" && c.class.key).map((c) => (c.class as { kind: "rule"; key: string }).key);

  // Deux appels separes plutot qu'un seul lot fusionne (retour utilisateur :
  // "l'onglet sorts prend vraiment longtemps a charger") : le lot des sorts
  // (`spellEntries`) est EXACTEMENT le meme ensemble de cles que le
  // prechargement lance des l'etape 1 par `CharacterCreatorWizard`
  // (`useRuleEntryBlocks` met en cache par le JSON trie des cles demandees)
  // — y ajouter les cles de classe changerait ce JSON et manquerait le
  // cache prechauffe, ce qui annulait l'essentiel du gain mesure en test.
  const spellBlocksByKey = useRuleEntryBlocks(
    worldSlug,
    spellEntries.map((e) => e.key)
  );
  const subclassKeys = character.classes.flatMap((c) => (c.subclass?.kind === "rule" && c.subclass.key ? [c.subclass.key] : []));
  const classBlocksByKey = useRuleEntryBlocks(worldSlug, [...classKeys, ...subclassKeys]);
  const blocksByKey = { ...spellBlocksByKey, ...classBlocksByKey };

  const budgets = character.classes
    .filter((c) => c.class.kind === "rule" && c.class.key)
    .map((c) => {
      const key = (c.class as { kind: "rule"; key: string }).key;
      const name = entries.find((e) => e.key === key)?.name ?? key;
      const sousClasse = c.subclass?.kind === "rule" ? c.subclass.key : null;
      return budgetDeSortsDeClasse(key, name, c.level, character.abilities.base, blocksByKey[key]) ?? (sousClasse ? computeSubclassBudget(key, name, c.level, blocksByKey[sousClasse]) : null);
    })
    .filter((b): b is ClassSpellBudget => b !== null);

  function toggleSpell(budget: ClassSpellBudget, spellKey: string, kind: "cantrip" | "spell") {
    const isKnown = spellcasting.known.some((k) => k.ref.kind === "rule" && k.ref.key === spellKey);
    if (isKnown) {
      onUpdateSpellcasting({
        ...spellcasting,
        known: spellcasting.known.filter((k) => !(k.ref.kind === "rule" && k.ref.key === spellKey)),
        prepared: spellcasting.prepared.filter((k) => k !== spellKey),
      });
      return;
    }

    if (dejaPris?.has(spellKey)) return;

    const pool = spellEntries.filter((e) => {
      const { classes, level } = spellClassesAndLevel(blocksByKey[e.key]);
      // V4-145 : Secrets magiques ouvrent d'autres listes aux sorts préparés, pas aux sorts mineurs.
      if (!(kind === "cantrip" ? [budget.spellList] : listesDuBudget(budget)).some((l) => classes.includes(l))) return false;
      return kind === "cantrip" ? level === 0 : level !== null && level >= 1 && level <= budget.maxSpellLevel;
    });
    const cap = kind === "cantrip" ? budget.cantripsAllowed : budget.spellsAllowed;
    const selectedInPool = spellcasting.known.filter((k) => pool.some((p) => p.key === ruleKeyOf(k.ref))).length;
    if (selectedInPool >= cap) return;

    const sources = budgets.map((b) => ({ class: b.classKey, ability: b.ability as SpellcastingBlockData["sources"][number]["ability"] }));
    onUpdateSpellcasting({
      ...spellcasting,
      sources,
      known: [...spellcasting.known, { ref: { kind: "rule", key: spellKey }, origin: "class" }],
      prepared: [...spellcasting.prepared, spellKey],
    });
  }

  /** V3.2-219 : ▤ inscrit (ou retire) un sort du grimoire, `origin: "spellbook"`, sans le préparer ; retirer le sort retire aussi son étoile. */
  function toggleGrimoire(budget: ClassSpellBudget, spellKey: string) {
    const inscrit = spellbookKeys(spellcasting).includes(spellKey);
    if (inscrit) {
      onUpdateSpellcasting({
        ...spellcasting,
        known: spellcasting.known.filter((k) => !(k.ref.kind === "rule" && k.ref.key === spellKey)),
        prepared: spellcasting.prepared.filter((k) => k !== spellKey),
      });
      return;
    }
    if (dejaPris?.has(spellKey)) return;
    const niveau = character.classes.find((c) => c.class.kind === "rule" && c.class.key === budget.classKey)?.level ?? 1;
    if (spellbookKeys(spellcasting).length >= spellbookSize(niveau)) return;
    const sources = budgets.map((b) => ({ class: b.classKey, ability: b.ability as SpellcastingBlockData["sources"][number]["ability"] }));
    onUpdateSpellcasting({ ...spellcasting, sources, known: [...spellcasting.known, { ref: { kind: "rule", key: spellKey }, origin: "spellbook" }] });
  }

  /** V3.2-219 : ★ prépare un sort déjà inscrit au grimoire, dans la limite du budget de la classe. */
  function togglePrepare(budget: ClassSpellBudget, spellKey: string) {
    if (spellcasting.prepared.includes(spellKey)) {
      onUpdateSpellcasting({ ...spellcasting, prepared: spellcasting.prepared.filter((k) => k !== spellKey) });
      return;
    }
    const grimoire = spellbookKeys(spellcasting);
    if (!grimoire.includes(spellKey)) return;
    if (spellcasting.prepared.filter((k) => grimoire.includes(k)).length >= budget.spellsAllowed) return;
    onUpdateSpellcasting({ ...spellcasting, prepared: [...spellcasting.prepared, spellKey] });
  }

  if (budgets.length === 0) {
    return <p className="text-sm text-ink-muted">{t("aucuneClasse")}</p>;
  }

  const candidats = (cles: readonly { key: string; name: string }[], niveauDe: (key: string) => number | null): CandidatSort[] =>
    cles
      .map((e) => ({ cle: e.key, nom: e.name, niveau: niveauDe(e.key) }))
      .sort((a, b) => (a.niveau ?? 0) - (b.niveau ?? 0) || a.nom.localeCompare(b.nom));

  return (
    <div className="flex flex-col gap-5">
      {budgets.map((budget) => {
        const cantripPool = spellEntries.filter((e) => {
          const { classes, level } = spellClassesAndLevel(blocksByKey[e.key]);
          return classes.includes(budget.spellList) && level === 0;
        });
        const spellPool = spellEntries.filter((e) => {
          const { classes, level } = spellClassesAndLevel(blocksByKey[e.key]);
          return listesDuBudget(budget).some((l) => classes.includes(l)) && level !== null && level >= 1 && level <= budget.maxSpellLevel;
        });
        const knownCantrips = spellcasting.known.filter((k) => cantripPool.some((p) => p.key === ruleKeyOf(k.ref))).map((k) => ruleKeyOf(k.ref) ?? "");
        const knownSpells = spellcasting.known.filter((k) => spellPool.some((p) => p.key === ruleKeyOf(k.ref))).map((k) => ruleKeyOf(k.ref) ?? "");

        return (
          <div key={budget.classKey} className="flex flex-col gap-4 rounded-md border border-edge/60 p-3">
            <span className="text-xs font-bold uppercase tracking-widest text-ink-muted">{budget.className}</span>

            {budget.cantripsAllowed > 0 && (
              <SelecteurSorts
                worldSlug={worldSlug}
                titre={t("sortsMineurs")}
                candidats={candidats(cantripPool, () => 0)}
                blocs={blocksByKey}
                choisis={knownCantrips}
                max={budget.cantripsAllowed}
                onBasculer={(key) => toggleSpell(budget, key, "cantrip")}
                touche={touche}
                onToucher={setTouche}
                dejaPris={dejaPris}
              />
            )}

            {/* Le budget reste un seul total combiné (le SRD ne compte jamais
                les sorts connus par niveau, cf. `computeBudget`) : un sélecteur
                pour tous les niveaux, filtrable par niveau. */}
            {budget.spellsAllowed > 0 && SPELLBOOK_CLASSES.has(budget.classKey) && (
              <SelecteurGrimoire
                titre={t("sortsPrepares", { classe: budget.className, max: budget.maxSpellLevel })}
                candidats={candidats(spellPool, (key) => spellClassesAndLevel(blocksByKey[key]).level)}
                blocs={blocksByKey}
                grimoire={spellbookKeys(spellcasting).filter((k) => spellPool.some((p) => p.key === k))}
                prepares={spellcasting.prepared.filter((k) => spellbookKeys(spellcasting).includes(k))}
                tailleGrimoire={spellbookSize(character.classes.find((c) => c.class.kind === "rule" && c.class.key === budget.classKey)?.level ?? 1)}
                budgetPrepares={budget.spellsAllowed}
                onGrimoire={(key) => toggleGrimoire(budget, key)}
                onPrepare={(key) => togglePrepare(budget, key)}
                touche={touche}
                onToucher={setTouche}
                dejaPris={dejaPris}
              />
            )}

            {budget.spellsAllowed > 0 && !SPELLBOOK_CLASSES.has(budget.classKey) && (
              <SelecteurSorts
                worldSlug={worldSlug}
                titre={t("sortsPrepares", { classe: budget.className, max: budget.maxSpellLevel })}
                candidats={candidats(spellPool, (key) => spellClassesAndLevel(blocksByKey[key]).level)}
                blocs={blocksByKey}
                choisis={knownSpells}
                max={budget.spellsAllowed}
                onBasculer={(key) => toggleSpell(budget, key, "spell")}
                touche={touche}
                onToucher={setTouche}
                dejaPris={dejaPris}
              />
            )}
          </div>
        );
      })}
      <FicheSort worldSlug={worldSlug} cle={touche} nom={spellEntries.find((e) => e.key === touche)?.name ?? touche ?? ""} blocs={touche ? blocksByKey[touche] : undefined} />
    </div>
  );
}
