import { normalizeForMatching } from "../linker/normalize";
import type { SettlementWealth } from "../schemas/blocks/settlement";
import type { Precipitation, Wind } from "../weather/weather";
import type { Lighting } from "./perception";

/**
 * V3.2-277 (ADR 0147) — le DD fin d'un test : la chose visée porte sa
 * difficulté, la scène la module. Tout est pur : le serveur lit la scène,
 * la météo et le sac, puis appelle ces fonctions à chaque jet. Rien n'est
 * stocké (règle 16) ; le modèle ne chiffre rien (règle 8).
 */

/** Ce qu'une phrase peut viser qui n'a pas de DD écrit : une serrure, un mur, une porte ou un coffre à forcer. */
export type ThingKind = "lock" | "wall" | "forcible";

const QUALITIES = {
  lock: ["simple", "good", "master"],
  wall: ["rough", "smooth", "slippery"],
  forcible: ["flimsy", "sturdy", "reinforced"],
} as const;
export type ThingQuality<K extends ThingKind = ThingKind> = (typeof QUALITIES)[K][number];

/** DMG 2024 : facile 10, moyen 15, difficile 20, très difficile 25 ; la répartition par qualité est un choix maison. */
const DC_BY_QUALITY: Record<ThingKind, readonly [number, number, number]> = {
  lock: [15, 20, 25],
  wall: [10, 15, 20],
  forcible: [10, 15, 20],
};

const QUALITY_LABELS_FR: Record<ThingKind, readonly [string, string, string]> = {
  lock: ["serrure simple", "serrure de bonne facture", "serrure de maître"],
  wall: ["mur rugueux", "mur lisse", "mur glissant"],
  forcible: ["fermeture légère", "fermeture solide", "fermeture renforcée"],
};

/** Le poids de chaque qualité (bas, moyen, haut) selon la richesse de la ville. */
const WEIGHTS: Record<SettlementWealth, readonly [number, number, number]> = {
  modeste: [60, 30, 10],
  correcte: [35, 45, 20],
  reputee: [15, 45, 40],
};

function rankOf(kind: ThingKind, quality: ThingQuality): number {
  const i = (QUALITIES[kind] as readonly string[]).indexOf(quality);
  if (i < 0) throw new RangeError(`Qualité ${quality} inconnue pour ${kind}`);
  return i;
}

export function thingDc(kind: ThingKind, quality: ThingQuality): number {
  return DC_BY_QUALITY[kind][rankOf(kind, quality)]!;
}

export function thingLabelFr(kind: ThingKind, quality: ThingQuality): string {
  return QUALITY_LABELS_FR[kind][rankOf(kind, quality)]!;
}

/** La qualité d'une chose, tirée de sa graine (lieu, pièce, nom) : la même à chaque jet. */
export function drawThingQuality(kind: ThingKind, wealth: SettlementWealth, seed: number): ThingQuality {
  const w = WEIGHTS[wealth];
  const roll = seed % (w[0] + w[1] + w[2]);
  const rank = roll < w[0] ? 0 : roll < w[0] + w[1] ? 1 : 2;
  return QUALITIES[kind][rank]!;
}

/** Un test de la barre, tel que le moteur le connaît. */
export interface CheckRef {
  kind: "skill_check" | "ability_check";
  actionId: string;
}

/** Les mots de chaque chose, sans accents ni majuscules ; le premier trouvé donne son nom à la chose. */
const LOCK_WORDS = ["serrure", "cadenas", "verrou", "crocheter", "crochete", "crochetes", "crochetez"];
const WALL_WORDS = ["mur", "muret", "muraille", "rempart", "paroi", "facade"];
/** « porte » et « force » sont aussi un verbe et une caractéristique : « porte » ne compte qu'après un déterminant, « force » jamais seul. */
const FORCIBLE_WORDS = ["coffre", "malle", "volet", "trappe", "enfoncer", "enfonce", "defoncer", "defonce"];
const DETERMINANTS = new Set(["la", "une", "cette", "sa", "ma", "ta", "leur", "notre", "votre", "l"]);
/** Le nom porté par la chose, quand la phrase en dit un : il distingue la serrure du coffre de celle de la porte. */
const NOUNS = ["coffre", "malle", "porte", "volet", "trappe", "cadenas", "serrure", "verrou", "muraille", "rempart", "paroi", "facade", "muret", "mur"];

const DEFT = new Set(["sleight_of_hand", "dex"]);
const STRONG = new Set(["athletics", "str"]);

function tokens(text: string): string[] {
  return normalizeForMatching(text).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
}

/** « la porte », « cette porte » : le nom, pas le verbe porter. */
function doorNoun(toks: readonly string[]): boolean {
  return toks.some((t, i) => t === "porte" && i > 0 && DETERMINANTS.has(toks[i - 1]!));
}

/**
 * La chose que vise la phrase, seulement pour le test qui lui va (ADR 0147 §3) :
 * une serrure se crochète avec adresse, un mur s'escalade et une porte se force
 * avec la force. Un mot dans un autre (« murmure ») ne compte pas.
 */
export function readThing(text: string, check: CheckRef): { kind: ThingKind; noun: string } | null {
  const toks = tokens(text);
  const w = new Set(toks);
  const door = doorNoun(toks);
  const has = (list: readonly string[]) => list.some((m) => w.has(m));
  const noun = (fallback: string) => NOUNS.find((n) => (n === "porte" ? door : w.has(n))) ?? fallback;
  if (DEFT.has(check.actionId) && has(LOCK_WORDS)) return { kind: "lock", noun: noun("serrure") };
  if (STRONG.has(check.actionId)) {
    if (has(WALL_WORDS)) return { kind: "wall", noun: noun("mur") };
    if (door || has(FORCIBLE_WORDS)) return { kind: "forcible", noun: noun("porte") };
  }
  return null;
}

/**
 * V4-116 (G1) — le nom de la chose fermée que la phrase nomme (« la porte », le
 * coffre, le cadenas), le même que celui du DD fin : la serrure qu'un sort a
 * ouverte est celle qu'on crochèterait. `null` : la phrase n'en nomme aucune.
 */
export function nomDeLaChose(text: string): string | null {
  const toks = tokens(text);
  const w = new Set(toks);
  const door = doorNoun(toks);
  return NOUNS.find((n) => (n === "porte" ? door : w.has(n))) ?? null;
}

/** Ce que fait le personnage, pour savoir quelles conditions le gênent. */
export type CheckTask = "search" | "look" | "lock" | "deft" | "climb" | "force" | "other";

export function taskOf(check: CheckRef, thing: ThingKind | null): CheckTask {
  if (thing === "lock") return "lock";
  if (thing === "wall") return "climb";
  if (thing === "forcible") return "force";
  if (check.actionId === "investigation") return "search";
  if (check.actionId === "perception") return "look";
  if (check.actionId === "sleight_of_hand") return "deft";
  return "other";
}

/** Ce que le serveur a lu de la scène, du personnage et de son sac. */
export interface FineDcScene {
  lighting: Lighting;
  darkvision: boolean;
  /** La météo, seulement quand le personnage est dehors ; `null` dedans ou à l'abri. */
  /** V4-92 : `sable` — un vent fort dans un désert soulève une tempête de sable (désavantage à la Perception). */
  outdoors: { precipitation: Precipitation; wind: Wind; sable?: boolean } | null;
  /** Un combat en cours, ou la phrase dit qu'on se presse. */
  haste: boolean;
  /** Les clés de règle des objets du sac (« thieves-tools », « rope »…). */
  tools: readonly string[];
  /** Un présent aide le personnage (action Aider). */
  help: boolean;
}

export interface DcCondition {
  label: string;
  delta?: number;
  advantage?: "advantage" | "disadvantage";
}

export interface DcDetail {
  base: { label: string; dc: number };
  conditions: DcCondition[];
  total: number;
}

export interface FineDcResult {
  dc: number;
  /** V4-90 : l'outil du sac dont le test se sert (outils de voleur pour une serrure) : la règle des outils s'applique au jet. */
  outil?: string;
  advantage: "advantage" | "disadvantage" | null;
  detail: DcDetail;
}

export const MIN_DC = 5;
export const MAX_DC = 30;

const LIGHT_DOWN: Record<Lighting, Lighting> = { dark: "dim", dim: "bright", bright: "bright" };
const LIGHT_PRECIP = new Set<Precipitation>(["rain", "snow", "sleet"]);
const HEAVY_PRECIP = new Set<Precipitation>(["downpour", "thunderstorm", "hail"]);
const CLIMB_TOOLS = ["climbers-kit", "rope", "grappling-hook"];

/** Les tâches qui demandent de la minutie : la hâte les gêne. */
const CAREFUL = new Set<CheckTask>(["search", "lock", "deft", "climb"]);

/**
 * La liste fermée des conditions (ADR 0147 §4), dans un ordre fixe : lumière,
 * précipitation, vent, hâte, outil, aide. Chacune ne compte que pour les
 * tâches qu'elle touche.
 */
function conditionsFor(task: CheckTask, scene: FineDcScene): DcCondition[] {
  const out: DcCondition[] = [];
  const light = scene.darkvision ? LIGHT_DOWN[scene.lighting] : scene.lighting;
  if (light === "dim") {
    if (task === "look") out.push({ label: "pénombre", advantage: "disadvantage" });
    else if (task === "search" || task === "lock" || task === "deft") out.push({ label: "pénombre", delta: 2 });
  } else if (light === "dark") {
    if (task === "look") out.push({ label: "noir", advantage: "disadvantage" });
    else if (task === "search" || task === "lock" || task === "deft" || task === "climb") out.push({ label: "noir", delta: 5 });
  }

  const dehors = scene.outdoors;
  if (dehors) {
    const forte = HEAVY_PRECIP.has(dehors.precipitation);
    if (forte || LIGHT_PRECIP.has(dehors.precipitation)) {
      const label = forte ? "averse dehors" : "pluie dehors";
      if (task === "lock" || task === "climb" || task === "search") out.push({ label, delta: forte ? 5 : 2 });
      else if (task === "look" && forte) out.push({ label, advantage: "disadvantage" });
    }
    if (task === "look" && dehors.sable) out.push({ label: "tempête de sable", advantage: "disadvantage" });
    if (task === "climb" && (dehors.wind === "wind" || dehors.wind === "gale")) {
      out.push({ label: dehors.wind === "gale" ? "tempête" : "vent fort", delta: dehors.wind === "gale" ? 5 : 2 });
    }
  }

  if (scene.haste && CAREFUL.has(task)) out.push({ label: "hâte", delta: 2 });

  if (task === "lock") {
    // V4-90 : avec les outils de voleur, la règle 2024 des outils joue sur le jet (maîtrise, avantage), pas sur le DD.
    if (!scene.tools.includes("thieves-tools")) out.push({ label: "sans outils de voleur", delta: 5 });
  } else if (task === "climb" && CLIMB_TOOLS.some((t) => scene.tools.includes(t))) {
    out.push({ label: scene.tools.includes("climbers-kit") ? "matériel d'escalade" : "corde", delta: -2 });
  } else if (task === "force" && scene.tools.includes("crowbar")) {
    out.push({ label: "pied-de-biche", advantage: "advantage" });
  }

  if (scene.help) out.push({ label: "aide d'un présent", advantage: "advantage" });
  return out;
}

/** La base, puis les conditions, bornées de 5 à 30 ; un avantage et un désavantage s'annulent. */
export function fineDc(params: { base: { label: string; dc: number }; task: CheckTask; scene: FineDcScene }): FineDcResult {
  const conditions = conditionsFor(params.task, params.scene);
  const sum = conditions.reduce((s, c) => s + (c.delta ?? 0), 0);
  const total = Math.min(MAX_DC, Math.max(MIN_DC, params.base.dc + sum));
  const adv = conditions.some((c) => c.advantage === "advantage");
  const dis = conditions.some((c) => c.advantage === "disadvantage");
  return {
    dc: total,
    advantage: adv === dis ? null : adv ? "advantage" : "disadvantage",
    detail: { base: params.base, conditions, total },
    ...(params.task === "lock" && params.scene.tools.includes("thieves-tools") ? { outil: "thieves-tools" } : {}),
  };
}

/** Ce que les conditions ont ajouté au DD de la base, une fois borné : la révélation d'une fouille le retire du total. */
export function conditionsShift(detail: DcDetail): number {
  return detail.total - detail.base.dc;
}

/** « serrure de bonne facture 20, pluie dehors +2 » : le détail, pour le fait du jet. */
export function dcDetailFr(detail: DcDetail): string {
  const parts = [`${detail.base.label} ${detail.base.dc}`];
  for (const c of detail.conditions) {
    if (c.delta !== undefined) parts.push(`${c.label} ${c.delta >= 0 ? "+" : "−"}${Math.abs(c.delta)}`);
    else if (c.advantage) parts.push(`${c.label} : ${c.advantage === "advantage" ? "avantage" : "désavantage"}`);
  }
  return parts.join(", ");
}

/** La phrase dit qu'on se presse. */
export function hasteInText(text: string): boolean {
  const t = ` ${normalizeForMatching(text).replace(/[^\p{L}\p{N}]+/gu, " ")} `;
  return [" vite ", " a la hate ", " en hate ", " precipitamment ", " en vitesse ", " rapidement "].some((m) => t.includes(m));
}
