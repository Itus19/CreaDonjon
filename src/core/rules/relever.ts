import { UNCONSCIOUS, type DeathState } from "./deathSaves";

/**
 * V4-112 (brique C17) — relever un mort. Fonctions pures : le service dit qui
 * est mort et depuis quand (il le sait ou ne le sait pas) ; ici, le moteur
 * tranche (règle 8). Accordé avec la fin de partie solo (ADR 0124) : un PJ
 * mort le reste, et sa partie finit, tant que personne ne le relève dans le
 * délai du sort.
 *
 * Ce que disent les sorts du SRD 5.2.1 : Retour à la vie (morte dans la
 * minute, 1 PV), Rappel à la vie (dix jours, 1 PV, pas un Mort-vivant, sans
 * anatomie manquante, malus de –4 aux Tests d20), Résurrection (un siècle,
 * tous ses PV, l'anatomie restituée), Résurrection suprême (deux cents ans,
 * même un Mort-vivant, un corps neuf au besoin). Aucun ne relève une créature
 * morte de vieillesse.
 */

export const RAISE_UNITS = ["minute", "day", "year"] as const;
export type RaiseUnit = (typeof RAISE_UNITS)[number];

/** L'effet résolu : délai, PV rendus (un nombre ou tous), et ce que le sort permet. */
export interface RaiseSpec {
  within: { amount: number; unit: RaiseUnit };
  hp: number | "max";
  /** Le malus aux Tests d20 au retour, qui baisse d'un point par repos long. */
  penalty?: number;
  /** « n'était pas un Mort-vivant quand elle est morte ». */
  not_undead?: true;
  /** Restitue l'anatomie manquante (Résurrection). */
  restores_body?: true;
  /** Fournit un corps neuf si l'ancien n'existe plus (Résurrection suprême). */
  no_body_needed?: true;
}

/** Ce que le service sait du défunt. */
export interface Defunt {
  dead: boolean;
  /** Depuis quand, en minutes de jeu ; `null` : le moteur ne le sait pas. */
  diedMinutesAgo: number | null;
  hpMax: number;
  oldAge?: boolean;
  undeadAtDeath?: boolean;
  /** Une partie de l'anatomie essentielle manque (la tête). */
  missingVitalPart?: boolean;
  /** Le corps n'existe plus. */
  noBody?: boolean;
}

export type RaiseRefusal = "not_dead" | "unknown_time" | "too_late" | "old_age" | "undead" | "missing_body";
export type RaiseVerdict = { ok: true; hp: number; penalty: number } | { ok: false; reason: RaiseRefusal };

const MINUTES: Record<RaiseUnit, number> = { minute: 1, day: 1440, year: 365 * 1440 };

export function delaiEnMinutes(within: RaiseSpec["within"]): number {
  return within.amount * MINUTES[within.unit];
}

export function verdictDeRelevee(spec: RaiseSpec, defunt: Defunt): RaiseVerdict {
  if (!defunt.dead) return { ok: false, reason: "not_dead" };
  if (defunt.oldAge) return { ok: false, reason: "old_age" };
  if (spec.not_undead && defunt.undeadAtDeath) return { ok: false, reason: "undead" };
  if (defunt.noBody && !spec.no_body_needed) return { ok: false, reason: "missing_body" };
  if (defunt.missingVitalPart && !spec.restores_body) return { ok: false, reason: "missing_body" };
  if (defunt.diedMinutesAgo === null) return { ok: false, reason: "unknown_time" };
  if (defunt.diedMinutesAgo > delaiEnMinutes(spec.within)) return { ok: false, reason: "too_late" };
  return { ok: true, hp: spec.hp === "max" ? defunt.hpMax : Math.max(1, Math.min(defunt.hpMax, spec.hp)), penalty: spec.penalty ?? 0 };
}

/** Le retour à la vie sur l'état du personnage : ses PV, plus de jets contre la mort, plus Inconscient. */
export function releverEtat(state: DeathState, hp: number): DeathState {
  return {
    hp: { ...state.hp, current: Math.max(1, Math.min(state.hp.max, hp)) },
    conditions: state.conditions.filter((c) => c !== UNCONSCIOUS),
    deathSaves: { success: 0, fail: 0 },
  };
}

/** « Chaque fois qu'elle termine un Repos long, ce malus diminue de 1, jusqu'à ce qu'il tombe à 0. » */
export function malusApresReposLong(malus: number): number {
  return Math.max(0, malus - 1);
}

const REFUS_FR: Record<RaiseRefusal, string> = {
  not_dead: "n'est pas morte : un soin la relève",
  unknown_time: "le moteur ne sait pas si sa mort tient dans le délai du sort",
  too_late: "sa mort remonte au-delà du délai du sort",
  old_age: "elle est morte de vieillesse",
  undead: "elle était Morte-vivante en mourant",
  missing_body: "il manque son corps, ou une partie vitale",
};

/** La phrase du moteur pour un retour à la vie, ou son refus. */
export function faitDeRelevee(sort: string, cible: string, v: RaiseVerdict): string {
  if (!v.ok) return `${sort} échoue sur ${cible} : ${REFUS_FR[v.reason]}.`;
  const malus = v.penalty > 0 ? ` Revenir d'entre les morts est une épreuve : malus de –${v.penalty} aux Tests d20, qui baisse d'un point à chaque repos long.` : "";
  return `${sort} : ${cible} revient à la vie avec ${v.hp} point${v.hp > 1 ? "s" : ""} de vie.${malus}`;
}
