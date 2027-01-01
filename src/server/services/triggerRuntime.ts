import "server-only";
import { tablesDesUsages } from "@/src/core/rules/activation";
import { tiragesDesTables } from "@/src/core/rules/triggers";
import { applyRuntimeStateChange } from "@/src/server/services/runtimeState";
import { presentsIci } from "@/src/core/rules/scenePresence";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { ABILITIES, type DerivedSheet } from "@/src/core/rules/sheet";
import { sceneZoneOf, type SceneState } from "@/src/core/rules/scene";
import type { RuntimeState } from "@/src/core/schemas/runtimeState";
import { concentratingConditions } from "@/src/core/rules/concentration";
import {
  runTriggers,
  type FiredEvent,
  type TriggerZone,
  type TriggerActorState,
  type TriggerContext,
  type TriggerRunResult,
} from "@/src/core/rules/triggers";
import { loadTriggersForEntries } from "@/src/server/services/triggerStore";
import { serverRng } from "@/src/server/services/rng";

type TypedClient = SupabaseClient<Database>;

/**
 * V3-A2 — Le cablage : de la resolution mecanique reelle jusqu'au moteur de
 * declencheurs.
 *
 * Ce module NE FAIT PAS d'ecriture de jeu. Il fait partir les declencheurs
 * et rend ce qu'ils PROPOSENT (`ResolvedEffect[]`). Appliquer ces effets —
 * retirer une condition, retrancher des points de vie — suppose l'etat de
 * scene et l'economie d'action, qui sont V3-A3 et V3-A4. Rendre les effets
 * sans les appliquer est donc deliberé : le moteur tourne et se montre, mais
 * rien ne mute tant que ce qui doit les recevoir n'existe pas.
 */

/**
 * Les cles d'ENTREE DE RULESET derriere les aptitudes d'une fiche.
 *
 * `sheet.features[].key` melange trois familles, et les confondre a coute
 * une verification en direct (V3-A2, 21 septembre) :
 *
 * - des cles d'entree telles quelles — `rogue-sneak-attack`, `musicien` ;
 * - des cles d'AFFICHAGE prefixees — `species:fiendish-legacy-infernal`,
 *   `background:artiste` (composees par `resolvedRuleset.ts`) : l'entree
 *   reelle est le suffixe ;
 * - des marqueurs de CHOIX — `choice:rogue.skills` : aucune entree
 *   correspondante, jamais porteurs de declencheurs.
 *
 * Les prefixes sont enumeres, jamais decoupes au premier `:` venu : une
 * cle d'entree legitime pourrait en contenir un, et la couper en silence
 * ferait disparaitre ses declencheurs sans que rien ne le signale.
 */
export function entryKeysForFeatures(features: readonly { key: string }[]): string[] {
  const keys = new Set<string>();
  for (const { key } of features) {
    if (key.startsWith("choice:")) continue;
    if (key.startsWith("species:")) keys.add(key.slice("species:".length));
    else if (key.startsWith("background:")) keys.add(key.slice("background:".length));
    else keys.add(key);
  }
  return [...keys];
}

/** L'acteur, vu par une condition : ses conditions, ses aptitudes, et les nombres qu'un `ref` peut lire. */
export function buildActorState(
  sheet: DerivedSheet,
  runtime?: RuntimeState,
  /** Zone DANS LA SCENE. Hors scene, `engaged` : sans scene il n'y a pas de distance, et `in_range` doit rester vrai plutot que de bloquer une regle pour une raison invisible. */
  zone: TriggerZone = "engaged"
): TriggerActorState {
  const numbers: Record<string, number> = {
    "ac": sheet.ac.value,
    "hp.max": sheet.hitPoints.max,
    "speed": sheet.speed.value,
    "proficiency": sheet.reperes?.proficiency ?? sheet.proficiencyBonus,
  };
  for (const ability of ABILITIES) {
    numbers[`ability.${ability}`] = sheet.abilities[ability].mod;
    numbers[`save.${ability}`] = sheet.savingThrows[ability].mod;
  }
  // V4-197 (Résilience céleste) : le niveau de personnage et celui de chaque classe, pour un déclencheur de repos.
  // Une fiche partielle (un test, une fiche de monstre) peut ne pas les porter : les noms restent alors absents.
  const faits = sheet.prerequisiteFacts as DerivedSheet["prerequisiteFacts"] | undefined;
  if (faits) {
    numbers["level"] = sheet.reperes?.level ?? faits.level;
    for (const [cle, niveau] of Object.entries(faits.classLevels ?? {})) numbers[`class.${cle}.level`] = niveau;
  }
  if (runtime) {
    numbers["hp.current"] = runtime.hp.current;
    numbers["hp.temp"] = runtime.hp.temp;
    numbers["exhaustion"] = runtime.exhaustion;
  }

  return {
    // `concentrating` est DERIVE du champ `concentration` (ADR 0036 §3) :
    // jamais stocke en double dans `conditions`.
    conditions: concentratingConditions(runtime?.conditions ?? [], runtime?.concentration ?? null),
    // Cles NORMALISEES, les memes que celles dont `loadTriggersForEntries`
    // lit les declencheurs : une aptitude qui porte une regle peut donc se
    // tester elle-meme, et l'auteur ecrit `fiendish-legacy-infernal`, jamais
    // `species:fiendish-legacy-infernal` qui n'est qu'une cle d'affichage.
    features: entryKeysForFeatures(sheet.features),
    numbers,
    zone,
  };
}

/**
 * Fait partir les declencheurs d'un evenement pour un personnage.
 *
 * Les declencheurs applicables sont ceux que portent les APTITUDES du
 * personnage — dons, traits d'espece, aptitudes de classe, homebrew
 * compris : `loadTriggersForEntries` passe par la chaine de rulesets et les
 * surcharges, jamais par `ruleset_entries` en direct.
 *
 * Le RNG est celui du serveur : un jet de sauvegarde declenche par une
 * regle est lance ICI, jamais par un modele (CLAUDE.md regle 8).
 */
export async function fireTriggersForCharacter(
  supabase: TypedClient,
  params: {
    rulesetId: string;
    subject: string;
    sheet: DerivedSheet;
    runtime?: RuntimeState;
    event: FiredEvent;
    /**
     * V3-A4 — la scene, si la partie en a une. Elle donne leur ZONE aux
     * acteurs, ce qui est la seule chose dont `in_range` a besoin. Les
     * autres presents entrent dans le contexte sans fiche derivee : on
     * connait leur distance, pas leurs conditions — assez pour une aura,
     * pas pour `has_condition` sur eux. Cette borne tombera quand la boucle
     * de tour resoudra les fiches de toute la scene (lot B).
     */
    scene?: SceneState;
    /**
     * V4-118 (H13) : où garder ce que tirent les tables sans remise (les usages de cette fiche, dans cette campagne).
     * Absent : le tirage ne se souvient que de son propre lot.
     */
    garde?: { entityId: string; campaignId: string | null; actorUserId?: string | null };
  }
): Promise<TriggerRunResult & { rejected: { entryKey: string; index: number; reason: string }[] }> {
  const featureKeys = entryKeysForFeatures(params.sheet.features);
  const { triggers: desAptitudes, rejected } = await loadTriggersForEntries(supabase, params.rulesetId, featureKeys);
  // V4-402 : et ceux que portent ses objets assemblés.
  const triggers = [...desAptitudes, ...(params.sheet.itemTriggers ?? [])];

  if (triggers.length === 0) {
    return { effects: [], trace: [], failures: [], rejected };
  }

  const actors: Record<string, TriggerActorState> = {
    [params.subject]: buildActorState(
      params.sheet,
      params.runtime,
      params.scene ? sceneZoneOf(params.scene, params.subject) ?? "far" : "engaged"
    ),
  };
  for (const other of params.scene ? presentsIci(params.scene) : []) {
    if (other.entityId === params.subject) continue;
    actors[other.entityId] = { conditions: [], features: [], numbers: {}, zone: other.zone };
  }
  const ctx: TriggerContext = { actors, ...(params.runtime ? { tablesDrawn: tablesDesUsages(params.runtime.resources) } : {}) };

  // Les regles chargees sont celles du personnage : il est le porteur que `self` designe.
  const out = runTriggers({ event: params.event, triggers, ctx, rng: serverRng, self: params.subject });
  // V4-118 (H13) : une carte tirée d'un jeu sans remise ne revient pas au tirage suivant (une écriture, seulement s'il y en a).
  const tirages = tiragesDesTables(out.effects);
  if (params.garde && Object.keys(tirages).length > 0) {
    await applyRuntimeStateChange(supabase, { entityId: params.garde.entityId, campaignId: params.garde.campaignId, patch: { resources: tirages }, note: "Table tirée sans remise", actor: "system", actorUserId: params.garde.actorUserId ?? null });
  }
  return { ...out, rejected };
}
