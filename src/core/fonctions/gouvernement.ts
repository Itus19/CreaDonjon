import { z } from "zod";
import { SUPPLIQUE } from "../worldgen/contestation";
import type { SettlementBlockData } from "../schemas/blocks/settlement";
import type { PolitiqueDuLieu } from "../economie/politiques";
import { loiDeLaCle } from "../worldgen/lois";
import type { EditEcrit } from "../worldgen/history/sim/contestations";
import { zContestationPresente, type PouvoirEcrit } from "../worldgen/politiqueEnVille";
import { TRACES_MAX, type TracePresente } from "../worldgen/reponses";

/**
 * V4-298 (`specs/societes.md` §12.5, §12.7) — ce que le personnage au pouvoir
 * laisse dans une ville : ses lois, la colère qu'elles lèvent, sa campagne.
 * Gardé avec la partie (champ facultatif de la scène, sans migration) ;
 * « Annuler ce tour » le défait. Les règles sont dans `gouverner.ts`.
 *
 * Module PUR, léger : le schéma de la scène l'importe.
 */

/** Ce qu'on peut briguer. */
export const CHARGES = ["council", "judge", "guard", "collector", "fief", "state"] as const;
export type Charge = (typeof CHARGES)[number];

const zGroupe = z.string().min(1).max(200);
export const DECRETS_MAX = 12;
export const APPUIS_MAX = 3;

export const zDecret = z.object({
  /** `cleDeLoi`. */
  loi: z.string().min(1).max(200),
  /** Faux : il l'a levée. */
  posee: z.boolean(),
  annee: z.number().int(),
  /** Une loi d'État, prise au trône, entre dans l'histoire ; un règlement de ville n'en sort pas. */
  etat: z.boolean(),
});
export type Decret = z.infer<typeof zDecret>;

export const zCampagne = z.object({
  charge: z.enum(CHARGES),
  /** La saison du vote. */
  vote: z.number().int(),
  /** Ce que son discours a donné, de −20 à 20 ; absent : il n'a pas parlé. */
  parole: z.number().int().min(-20).max(20).optional(),
  don: z.literal(true).optional(),
  /** Les groupes qui lui ont refusé leur appui, une fois pour toutes. */
  refuse: z.array(zGroupe).max(40).optional(),
});
export type Campagne = z.infer<typeof zCampagne>;

export const zGouvernement = z.object({
  decrets: z.array(zDecret).max(DECRETS_MAX).default([]),
  /** Ce qu'on conteste de lui ; un degré négatif est un silence acheté ou forcé, en années. */
  colere: z.array(zContestationPresente.extend({ degree: z.number().int().min(-20).max(6) })).max(24).default([]),
  /** Ce que ses actes ont coûté à sa légitimité, en centièmes. */
  usure: z.number().int().min(0).max(100).default(0),
  /** Les groupes dont il a obtenu l'appui, et les lois promises (`pose:…`, `leve:…`). */
  appuis: z.array(zGroupe).max(APPUIS_MAX).default([]),
  promesses: z.array(z.object({ groupe: zGroupe, demande: z.string().min(1).max(200) })).max(APPUIS_MAX).default([]),
  campagne: zCampagne.optional(),
  /** La saison de sa dernière loi, et l'année de son dernier essai pour une charge. */
  derniereLoi: z.number().int().optional(),
  essai: z.number().int().optional(),
  /** L'année jusqu'où la colère a été comptée. */
  compte: z.number().int().optional(),
  /** L'année où il a quitté le pouvoir ici : l'histoire reprend ses lois, la scène les oublie ensuite. */
  parti: z.number().int().optional(),
});
export type Gouvernement = z.infer<typeof zGouvernement>;
export const zGouvernements = z.record(z.string().min(1).max(160), zGouvernement);
export const gouvernementVide = (): Gouvernement => zGouvernement.parse({});

/** Ses lois de trône, telles que l'histoire les écrit à la fin de l'année : les traces d'un côté, les édits de l'autre. */
export function loisDEtat(g: Pick<Gouvernement, "decrets">): { laws: PouvoirEcrit["laws"]; edits: EditEcrit[] } {
  const laws: PouvoirEcrit["laws"] = [];
  const edits: EditEcrit[] = [];
  for (const d of g.decrets) {
    const loi = d.etat ? loiDeLaCle(d.loi) : null;
    if (loi?.sorte === "trace") laws.push({ law: loi.trace, posed: d.posee });
    if (loi?.sorte === "edict") edits.push({ politique: loi.politique, famille: loi.famille, pose: d.posee });
  }
  return { laws, edits };
}

const CONTESTATIONS_VUES = 4;

/** La page d'une ville sous une loi de plus, ou de moins : la même page que si l'histoire l'avait décidée. */
export function sousLaLoi(page: SettlementBlockData, d: Pick<Decret, "loi" | "posee" | "annee">): SettlementBlockData {
  const loi = loiDeLaCle(d.loi);
  const h = page.history_present;
  if (!loi || !h) return page;
  if (loi.sorte === "edict") {
    const regler = (l: readonly PolitiqueDuLieu[]) => {
      const autres = l.filter((x) => x.family !== loi.famille);
      return d.posee ? [...autres, { policy: loi.politique, family: loi.famille, since: d.annee }] : l.filter((x) => x.family !== loi.famille || x.policy !== loi.politique);
    };
    // La liste écrite par le MJ l'emporte sur celle de l'État : c'est elle qu'il change alors.
    return page.policies ? { ...page, policies: regler(page.policies) } : { ...page, history_present: { ...h, edicts: regler(h.edicts ?? []) } };
  }
  if (loi.sorte !== "trace") return page;
  const la = h.traces ?? [];
  const neuve: TracePresente = { key: loi.trace, since: d.annee, crisis: "revolt", borrowed: false };
  if (d.posee ? la.some((t) => t.key === loi.trace) : !la.some((t) => t.key === loi.trace)) return page;
  return { ...page, history_present: { ...h, traces: d.posee ? [neuve, ...la].slice(0, TRACES_MAX) : la.filter((t) => t.key !== loi.trace) } };
}

/** La ville telle que le personnage la gouverne : ses lois, et ce qu'on en conteste au grand jour. Appliquée deux fois, elle ne change plus. */
export function villeGouvernee(page: SettlementBlockData, g: Gouvernement | undefined): SettlementBlockData {
  if (!g || (g.decrets.length === 0 && g.colere.length === 0)) return page;
  const v = g.decrets.reduce(sousLaLoi, page);
  const p = v.history_present?.politics;
  if (!p) return v;
  const levees = new Set(g.decrets.filter((d) => !d.posee).map((d) => d.loi));
  const siennes = new Set(g.colere.map((c) => `${c.group}|${c.law}`));
  const deLui = new Set(g.decrets.map((d) => d.loi));
  const autres = (p.contests ?? []).filter((c) => !levees.has(c.law) && !deLui.has(c.law) && !siennes.has(`${c.group}|${c.law}`));
  const contests = [...autres, ...g.colere.filter((c) => c.degree >= 0)].sort((a, b) => b.degree - a.degree).slice(0, CONTESTATIONS_VUES);
  const { contests: _avant, ...reste } = p;
  void _avant;
  return { ...v, history_present: { ...v.history_present!, politics: { ...reste, ...(contests.length > 0 ? { contests } : {}) } } };
}

/** On ne lui en parle qu'à partir de la supplique. */
export const seDitAuGrandJour = (degre: number): boolean => degre >= SUPPLIQUE;
