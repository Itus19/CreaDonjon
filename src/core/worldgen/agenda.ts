import { z } from "zod";
import type { AgendaEntry, LifeCondition, LifeConditionKind, WorldInstant } from "./position";

/**
 * V3.2-32 — L'agenda : les exceptions datées qui écrasent la routine
 * (`specs/vie-du-monde.md` §5.1, §11).
 *
 * Une ligne dit qui (une entité du wiki, ou la graine d'une personne
 * calculée), quoi (un rendez-vous dans un lieu, ou un état : en prison,
 * blessé, en fuite), de quand à quand, en heures absolues de l'horloge de la
 * partie (`jour × 24 + heure`), et pourquoi.
 *
 * Une proposition de l'IA (`schedule`) n'est qu'une proposition : le moteur
 * vérifie que la personne et le lieu existent, que le créneau est dans le
 * futur et borné, puis l'inscrit (règle absolue 9).
 *
 * Module PUR.
 */

export const AGENDA_KINDS = ["agenda", "prison", "injured", "fled"] as const;
export type AgendaKind = (typeof AGENDA_KINDS)[number];

/** Un rendez-vous ne se donne pas plus de deux semaines à l'avance, ni pour plus d'une journée. */
export const RENDEZ_VOUS_JOURS_MAX = 14;
export const RENDEZ_VOUS_HEURES_MAX = 24;

export type QuiAgenda = { entityId: string } | { seed: number };

export interface LigneAgenda {
  who: QuiAgenda;
  kind: AgendaKind;
  /** Le lieu d'un rendez-vous ; `null` pour un état. */
  placeId: string | null;
  startsAt: number;
  /** Exclu ; `null` : jusqu'à nouvel ordre (un état seulement). */
  endsAt: number | null;
  reason: string;
}

export const enHeures = (t: WorldInstant): number => t.day * 24 + t.hour;
export const enInstant = (heures: number): WorldInstant => ({ day: Math.floor(heures / 24), hour: ((heures % 24) + 24) % 24 });

/** Ce que l'IA propose dans sa narration (`schedule`) : la forme seule, les identifiants se vérifient après. */
export const zRendezVousPropose = z.object({
  who: z.string().min(1).max(80),
  place_id: z.string().min(1).max(80),
  day_offset: z.number().int().min(0).max(60),
  hour: z.number().int().min(0).max(23),
  hours: z.number().int().min(1).max(RENDEZ_VOUS_HEURES_MAX),
  reason: z.string().trim().min(1).max(200),
});
export type RendezVousPropose = z.infer<typeof zRendezVousPropose>;

export type RefusRendezVous = "personne_inconnue" | "lieu_inconnu" | "pas_dans_le_futur" | "trop_lointain";

/** L'identifiant de scène d'une personne : une entité, ou `calc-<graine>` pour une personne calculée. */
export function quiDepuisId(id: string): QuiAgenda {
  const m = /^calc-(\d+)$/.exec(id);
  return m ? { seed: Number(m[1]) } : { entityId: id };
}

export function validerRendezVous(
  propose: RendezVousPropose,
  contexte: { maintenant: WorldInstant; personnes: readonly string[]; lieux: readonly string[] }
): { ok: true; ligne: LigneAgenda } | { ok: false; raison: RefusRendezVous } {
  if (!contexte.personnes.includes(propose.who)) return { ok: false, raison: "personne_inconnue" };
  if (!contexte.lieux.includes(propose.place_id)) return { ok: false, raison: "lieu_inconnu" };
  if (propose.day_offset > RENDEZ_VOUS_JOURS_MAX) return { ok: false, raison: "trop_lointain" };
  const startsAt = enHeures({ day: contexte.maintenant.day + propose.day_offset, hour: propose.hour });
  if (startsAt <= enHeures(contexte.maintenant)) return { ok: false, raison: "pas_dans_le_futur" };
  return {
    ok: true,
    ligne: { who: quiDepuisId(propose.who), kind: "agenda", placeId: propose.place_id, startsAt, endsAt: startsAt + propose.hours, reason: propose.reason },
  };
}

const concerne = (who: QuiAgenda, personne: { entityId?: string; seed?: number }) =>
  "entityId" in who ? who.entityId === personne.entityId : who.seed === personne.seed;

/** L'agenda et les états d'une personne, dans la forme que lit `position()`. */
export function agendaDe(lignes: readonly LigneAgenda[], personne: { entityId?: string; seed?: number }): { agenda: AgendaEntry[]; conditions: LifeCondition[] } {
  const agenda: AgendaEntry[] = [];
  const conditions: LifeCondition[] = [];
  for (const l of lignes) {
    if (!concerne(l.who, personne)) continue;
    if (l.kind === "agenda") {
      if (l.placeId && l.endsAt !== null) agenda.push({ from: enInstant(l.startsAt), to: enInstant(l.endsAt), where: l.placeId, reason: l.reason });
    } else {
      conditions.push({ kind: l.kind as LifeConditionKind, from: enInstant(l.startsAt), ...(l.endsAt !== null ? { to: enInstant(l.endsAt) } : {}) });
    }
  }
  return { agenda, conditions };
}

/** Une ligne passée : elle ne compte plus et s'efface. */
export const estPassee = (l: LigneAgenda, maintenant: WorldInstant): boolean => l.endsAt !== null && l.endsAt <= enHeures(maintenant);

export const zLigneAgenda = z.object({
  who: z.union([z.object({ entityId: z.string().min(1) }), z.object({ seed: z.number().int().min(0).max(0xffffffff) })]),
  kind: z.enum(AGENDA_KINDS),
  placeId: z.string().min(1).nullable(),
  startsAt: z.number().int().min(0),
  endsAt: z.number().int().min(1).nullable(),
  reason: z.string().min(1).max(200),
});
