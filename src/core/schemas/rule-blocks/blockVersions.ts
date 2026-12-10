import { effectsV1ToV2, spellCastingV1ToV2 } from "../../rules/spellForm";
import { prerequisitesV1ToV2 } from "./featBlocks";
import { subclassFeaturesV1ToV2 } from "../../rules/subclass";
import { statBlockV1ToV2 } from "../../rules/vitessesCreature";
import { fusionnerTraduction } from "../../rules/traductionCreature";

/**
 * V4-61 (ADR 0152 §7) — relire un bloc écrit dans une ancienne forme.
 *
 * Chaque bloc de règle porte un `schema_version` (`specs/regles-blocs.md`
 * §2). Quand un ticket change la forme d'un bloc, il ajoute ici sa version
 * courante et une fonction PURE `vN → vN+1`, testée sur des fiches du SRD.
 * Tout ce qui lit un bloc passe par `upgradeBlockData` (via `parseBlockData`,
 * ou la résolution des fiches de `rules.ts`) ; tout ce qui écrit écrit
 * `currentBlockVersion`. Pas de migration SQL : `data` est du `jsonb`.
 *
 * Jamais deviner : une version plus récente que le code (une sauvegarde
 * venue d'une app plus neuve), ou un maillon manquant, est un refus nommé.
 */

/**
 * Une relecture : la donnée en version N, rendue en version N+1. Elle peut
 * lever ; le refus nomme alors le maillon. V4-55 : elle reçoit aussi les
 * autres blocs de la même fiche, tels qu'écrits en base (`siblings`, par
 * type) — la forme 1 d'un sort rangeait sa zone et ses classes ailleurs.
 */
export type BlockUpgrade = (data: unknown, siblings: ReadonlyMap<string, unknown>) => unknown;

/** Par type de bloc : sa version courante, et la relecture depuis chaque version antérieure (clé : la version de départ). */
export type BlockVersionRegistry = Readonly<Record<string, { current: number; upgrades: Readonly<Record<number, BlockUpgrade>> }>>;

/** Le registre réel. V4-55 : la fiche de sort (`spellForm.ts`) ; V4-56 : les prérequis. */
export const BLOCK_VERSIONS: BlockVersionRegistry = {
  spell_casting: { current: 2, upgrades: { 1: spellCastingV1ToV2 } },
  effects: { current: 2, upgrades: { 1: effectsV1ToV2 } },
  // V4-56 : des textes aux conditions lues par le moteur (`featBlocks.ts`).
  prerequisites: { current: 2, upgrades: { 1: prerequisitesV1ToV2 } },
  // V4-57 (ADR 0155) : des aptitudes en ligne aux renvois vers des fiches `feature`.
  subclass_features: { current: 2, upgrades: { 1: subclassFeaturesV1ToV2 } },
  // V4-60 (ADR 0160) : des vitesses en texte aux vitesses typées (`vitessesCreature.ts`).
  stat_block: { current: 2, upgrades: { 1: statBlockV1ToV2 } },
};

/**
 * V4-57 — les blocs dont la forme courante ne porte aucun texte à traduire :
 * une traduction écrite contre leur ancienne forme (`subclass_features` en
 * ligne, avec ses noms en français) est ignorée, la ligne de base fait foi.
 */
export const UNTRANSLATED_BLOCK_TYPES: ReadonlySet<string> = new Set(["subclass_features"]);

/**
 * V4-60 — les blocs d'une créature dont la traduction ne porte que les mots :
 * chaque entrée traduite reprend le nom et la description, et garde de la
 * ligne de base ce que le moteur joue (`id`, `play`, bonus, dégâts, usage).
 */
export const WORDS_ONLY_TRANSLATED_BLOCK_TYPES: ReadonlySet<string> = new Set(["actions", "legendary_actions", "traits"]);

/** La donnée d'une ligne, ou sa traduction si le bloc en admet une. */
export function translatedBlockData(blockType: string, translated: Readonly<Record<string, unknown>>, data: unknown): unknown {
  if (UNTRANSLATED_BLOCK_TYPES.has(blockType)) return data;
  const traduit = translated[blockType];
  if (traduit !== undefined && WORDS_ONLY_TRANSLATED_BLOCK_TYPES.has(blockType)) return fusionnerTraduction(blockType, data, traduit);
  return traduit ?? data;
}

/** La version qu'un écrivain écrit pour ce type de bloc. 1 pour un bloc qui n'a jamais changé de forme. */
export function currentBlockVersion(blockType: string, registry: BlockVersionRegistry = BLOCK_VERSIONS): number {
  return registry[blockType]?.current ?? 1;
}

export type UpgradeResult = { ok: true; version: number; data: unknown } | { ok: false; reason: string };

export function upgradeBlockData(
  blockType: string,
  version: number,
  data: unknown,
  registry: BlockVersionRegistry = BLOCK_VERSIONS,
  siblings: ReadonlyMap<string, unknown> = new Map()
): UpgradeResult {
  const entree = registry[blockType];
  const courante = entree?.current ?? 1;
  if (!Number.isInteger(version) || version < 1) return { ok: false, reason: `« ${blockType} » : version ${version} invalide.` };
  if (version > courante) return { ok: false, reason: `« ${blockType} » en version ${version} : plus récente que ce que le code sait lire (${courante}).` };
  let v = version;
  let d = data;
  while (v < courante) {
    const relire = entree?.upgrades[v];
    if (!relire) return { ok: false, reason: `« ${blockType} » : aucune relecture de la version ${v} vers la ${v + 1}.` };
    try {
      d = relire(d, siblings);
    } catch (err) {
      return { ok: false, reason: `« ${blockType} » v${v} → v${v + 1} : ${err instanceof Error ? err.message : String(err)}` };
    }
    v += 1;
  }
  return { ok: true, version: v, data: d };
}

/**
 * Relit les blocs de BASE d'une fiche (lignes de `ruleset_entry_blocks`),
 * avant les surcharges : celles-ci sont écrites contre la version courante
 * (le script de conversion d'un ticket de famille réécrit les anciennes).
 * Un bloc illisible est écarté et signalé, sans faire tomber la fiche.
 * Une ligne sans `schema_version` est en version 1.
 */
export function upgradeBlockRows<R extends { block_type: string; schema_version?: number; data: unknown }>(
  rows: readonly R[],
  registry: BlockVersionRegistry = BLOCK_VERSIONS,
): { rows: R[]; rejected: { blockType: string; reason: string }[] } {
  const out: R[] = [];
  const rejected: { blockType: string; reason: string }[] = [];
  const siblings = new Map(rows.map((row) => [row.block_type, row.data] as const));
  for (const row of rows) {
    const r = upgradeBlockData(row.block_type, row.schema_version ?? 1, row.data, registry, siblings);
    if (r.ok) out.push(r.data === row.data ? row : { ...row, data: r.data, schema_version: r.version });
    else rejected.push({ blockType: row.block_type, reason: r.reason });
  }
  return { rows: out, rejected };
}
