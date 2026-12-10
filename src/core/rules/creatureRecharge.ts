import type { Rng } from "../dice/rng";
import type { RuleResource } from "../schemas/rule-blocks/playable";
import { slugify } from "../slug/slug";
import type { CreatureActionPlay, CreatureUsage } from "../schemas/rule-blocks/creatureBlocks";

/** V4-60 : une entrée de fiche de créature (action ou trait), avec son usage en briques quand la fiche le dit. */
export interface EntreeAUsage {
  name: string;
  text: string;
  play?: Pick<CreatureActionPlay, "usage">;
  usage?: CreatureUsage;
}

/** L'usage borné d'une entrée : ses briques d'abord (`play.usage` d'une action, `usage` d'un trait), sinon la mention de son nom. */
export function usageDe(e: EntreeAUsage): CreatureUsage | null {
  const brique = e.play?.usage ?? e.usage;
  if (brique) return brique;
  return usageDuNom(e.name);
}

/** « (Recharge 5–6) », « (3/Day, or 4/Day in Lair) », « (2/jour) » : l'usage que dit le nom d'une capacité. */
export function usageDuNom(name: string): CreatureUsage | null {
  const recharge = readRecharge(name);
  if (recharge) return { kind: "recharge", min: recharge.min, max: recharge.max };
  const parJour = /\(\s*(\d+)\s*\/\s*(?:day|jour)\b([^)]*)\)/i.exec(name);
  if (!parJour || Number(parJour[1]) < 1) return null;
  const antre = /(\d+)\s*\/\s*(?:day|jour)\s+(?:in|dans)\b/i.exec(parJour[2] ?? "");
  return { kind: "per_day", times: Number(parJour[1]), ...(antre ? { lair_times: Number(antre[1]) } : {}) };
}

/**
 * V3.1-129, reçu de V3.1-79 — la recharge d'une capacité de créature
 * (« Souffle empoisonné (Recharge 5–6) »), comme une ressource à un usage.
 *
 * La RÈGLE (le seuil du d6) se lit dans le bloc de la créature, qui reste un
 * modèle (specs/outils-mj.md §5). L'ÉTAT (prête ou dépensée) vit dans
 * l'instance de combat, sous la clé de la capacité, de la même forme que
 * les compteurs d'un personnage : usages consommés, 1 = dépensée. Chaque
 * « Gobelin » a donc le sien.
 */

export interface RechargeRule {
  /** Plage du d6 qui rend la capacité prête : 5–6, ou 6 seul. */
  min: number;
  max: number;
}

export interface RechargeableAbility {
  key: string;
  recharge: RechargeRule;
}

/** « (Recharge 5–6) », « recharge 6 » : la plage du d6. `null` si le texte n'en parle pas. */
export function readRecharge(text: string): RechargeRule | null {
  const m = /recharge\s*(\d)(?:\s*[–—-]\s*(\d))?/i.exec(text);
  if (!m) return null;
  const min = Number(m[1]);
  const max = m[2] ? Number(m[2]) : min;
  if (min < 1 || max > 6 || min > max) return null;
  return { min, max };
}

/** La mention d'usage d'un nom d'action : « (Recharge 5–6) », « (3/Day) », « (1/Day; Requires Soul Bag) », « (2/jour) ». */
const MENTION_D_USAGE = /\(\s*(?:recharge[^)]*|\d+\s*\/\s*(?:day|jour)[^)]*)\)/i;

/** Le nom d'une capacité sans sa mention d'usage. */
export function abilityName(name: string): string {
  return name.replace(MENTION_D_USAGE, "").replace(/\s+/g, " ").trim();
}

/** Clé stable d'une capacité, tirée de son nom sans la mention d'usage : « Souffle empoisonné (Recharge 5–6) » → `souffle-empoisonne`. */
export function abilityKey(name: string): string {
  return slugify(abilityName(name));
}

/** V4-60 : l'identifiant stable d'une action ou d'un trait, la clé de son nom sans mention d'usage, bornée au motif de `zCreatureEntryId`. */
export function idDeCreature(name: string): string {
  const cle = abilityKey(name).replace(/^[^a-z0-9]+/, "").slice(0, 80);
  return cle || "action";
}

export function isSpent(used: Readonly<Record<string, number>>, key: string): boolean {
  return (used[key] ?? 0) > 0;
}

/** Dépense la capacité (elle n'a qu'un usage). */
export function spendAbility(used: Readonly<Record<string, number>>, key: string): Record<string, number> {
  return { ...used, [key]: 1 };
}

/**
 * Au début du tour de la créature : un d6 par capacité DÉPENSÉE, lancé par
 * le serveur (règle absolue 8) ; dans la plage, elle redevient prête. Une
 * capacité prête ne lance rien. Les jets sont rendus pour le journal.
 */
export function rollRechargesAtTurnStart(
  abilities: readonly RechargeableAbility[],
  used: Readonly<Record<string, number>>,
  rng: Rng,
): { used: Record<string, number>; rolls: { key: string; roll: number; recharged: boolean }[] } {
  const next = { ...used };
  const rolls: { key: string; roll: number; recharged: boolean }[] = [];
  for (const a of abilities) {
    if (!isSpent(next, a.key)) continue;
    const roll = rng.nextInt(6) + 1;
    const recharged = roll >= a.recharge.min && roll <= a.recharge.max;
    if (recharged) delete next[a.key];
    rolls.push({ key: a.key, roll, recharged });
  }
  return { used: next, rolls };
}

/** Les capacités à recharge d'une liste d'actions (nom et texte), dans l'ordre ; une clé déjà vue n'est gardée qu'une fois. */
export function rechargeAbilitiesFrom(entries: readonly EntreeAUsage[]): (RechargeableAbility & { name: string })[] {
  const out: (RechargeableAbility & { name: string })[] = [];
  for (const e of entries) {
    const brique = e.play?.usage ?? e.usage;
    const recharge = brique ? (brique.kind === "recharge" ? { min: brique.min, max: brique.max } : null) : readRecharge(`${e.name} ${e.text}`);
    if (!recharge) continue;
    const key = abilityKey(e.name);
    if (key && !out.some((a) => a.key === key)) out.push({ key, name: abilityName(e.name), recharge });
  }
  return out;
}

// ---------------------------------------------------------------------------
// V4-104 (brique A6) — les usages d'une créature dans le bloc `resources` commun
// ---------------------------------------------------------------------------

/**
 * Les usages d'une liste d'actions de créature, en ressources du vocabulaire
 * commun (`zRuleResource`, celui des personnages) : « (Recharge 5–6) » → une
 * utilisation, regagnée au repos court et par le d6 du début de tour
 * (`recharge_roll`) ; « (3/Day) » → trois, regagnées au repos long. V4-60 les
 * écrit dans la fiche (`play.usage`, `usage` d'un trait) ; une fiche d'avant se lit dans le nom.
 */
export function creatureResourcesFrom(entries: readonly EntreeAUsage[]): RuleResource[] {
  const out: RuleResource[] = [];
  for (const e of entries) {
    const key = abilityKey(e.name);
    if (!key || out.some((r) => r.key === key)) continue;
    const label = { en: abilityName(e.name) };
    const usage = usageDe(e);
    if (usage?.kind === "recharge") out.push({ key, label, max: { op: "num", value: 1 }, recharge: "short_rest", recharge_roll: { min: usage.min, max: usage.max } });
    else if (usage?.kind === "per_day") out.push({ key, label, max: { op: "num", value: usage.times }, recharge: "long_rest" });
  }
  return out;
}

/** Le maximum d'utilisations d'une ressource de créature : un nombre fixe (une formule de personnage ne la concerne pas). */
function maximum(r: RuleResource): number {
  return r.max.op === "num" ? r.max.value : 1;
}

/** Les utilisations qui restent à cette créature (état de son instance de combat). */
export function usagesRestants(used: Readonly<Record<string, number>>, r: RuleResource): number {
  return Math.max(0, maximum(r) - (used[r.key] ?? 0));
}

/** Dépense une utilisation. */
export function depenserUsage(used: Readonly<Record<string, number>>, key: string): Record<string, number> {
  return { ...used, [key]: (used[key] ?? 0) + 1 };
}

/**
 * Au début du tour de la créature, le d6 de chaque ressource à `recharge_roll`
 * dépensée (au moins une utilisation consommée) ; dans la plage, elle est de
 * nouveau entière. Les autres (« x par jour ») ne bougent pas.
 */
export function rechargerAuDebutDuTour(
  resources: readonly RuleResource[],
  used: Readonly<Record<string, number>>,
  rng: Rng,
): ReturnType<typeof rollRechargesAtTurnStart> {
  const abilities = resources.flatMap((r) => (r.recharge_roll ? [{ key: r.key, recharge: r.recharge_roll }] : []));
  return rollRechargesAtTurnStart(abilities, used, rng);
}
