import { z } from "zod";
import { COMPETENCES_D_ENIGME, INDICES_PAR_JET, zEtatDeMecanisme } from "./mecanismes";

/**
 * V4-356 (`specs/histoire-du-monde.md` §32.2) — ce que la partie garde d'un
 * lieu d'aventure : les niveaux où l'on est entré, et seulement ce qu'on y a
 * changé. Le niveau lui-même n'est jamais gardé : il se retire à la même
 * graine (`worldgen/history/donjons/niveau.ts`). Dans la scène, pour
 * qu'« Annuler ce tour » le remette. Module PUR.
 */

/** Une salle, par son identifiant dans le niveau. */
const zSalle = z.string().regex(/^[a-z0-9-]{1,60}$/);
const zJour = z.number().int().min(0);
/** Un passage, par ses deux salles, dans l'ordre du niveau. */
const zPassage = z.tuple([zSalle, zSalle]);

export const zEcart = z.discriminatedUnion("kind", [
  /** Une porte fermée qui ne l'est plus. */
  z.object({ kind: z.literal("door"), link: zPassage, how: z.enum(["opened", "forced"]), day: zJour }),
  /** Un passage caché, trouvé. */
  z.object({ kind: z.literal("passage"), link: zPassage, day: zJour }),
  /** Une descente cachée ou gardée, ouverte. */
  z.object({ kind: z.literal("stair"), room: zSalle, day: zJour }),
  /** V4-359 : une cache trouvée dans cette salle, et pas encore vidée. */
  z.object({ kind: z.literal("cache"), room: zSalle, day: zJour }),
  /** Une salle dont on a pris ce qu'elle gardait. */
  z.object({ kind: z.literal("emptied"), room: zSalle, day: zJour }),
  /** Ce qui vivait là n'y est plus. */
  z.object({ kind: z.literal("occupant"), room: zSalle, how: z.enum(["killed", "left"]), day: zJour }),
  /** V4-357 : ce qui vivait là a fui devant le personnage, et le sait. */
  z.object({ kind: z.literal("alerted"), room: zSalle, day: zJour }),
  z.object({ kind: z.literal("puzzle"), room: zSalle, day: zJour }),
  /** V4-358 : un mécanisme commencé, tel qu'on l'a laissé. */
  z.object({ kind: z.literal("mechanism"), room: zSalle, state: zEtatDeMecanisme, day: zJour }),
  /** V4-358 : les indices qu'un jet a donnés, par la compétence qui les a trouvés, et celles qui n'ont rien donné ce jour-là. */
  z.object({ kind: z.literal("clue"), room: zSalle, found: z.array(z.enum(COMPETENCES_D_ENIGME)).max(INDICES_PAR_JET), failed: z.array(z.enum(COMPETENCES_D_ENIGME)).max(2), day: zJour }),
  z.object({ kind: z.literal("trap"), room: zSalle, how: z.enum(["sprung", "disarmed"]), day: zJour }),
  /** Une chose qu'on y a laissée, `id` : sa ligne de sac. */
  z.object({ kind: z.literal("left"), room: zSalle, id: z.string().min(1).max(80), label: z.string().trim().min(1).max(120), qty: z.number().int().min(1).max(100_000), day: zJour }),
]);
export type Ecart = z.infer<typeof zEcart>;

/** Au plus tant de choses laissées par niveau : le reste des écarts est borné par le nombre de salles. */
export const CHOSES_LAISSEES_MAX = 40;

export const zNiveauVisite = z.object({
  /** Le jour où l'on y est entré pour la dernière fois. */
  seen: zJour,
  /** V4-357 : le niveau du personnage à sa première entrée ; au réglage « mesurée », ce qui vit ici et ce qu'on y trouve s'y mesurent, et ne changent plus. */
  level: z.number().int().min(1).max(20).optional(),
  changes: z.array(zEcart).max(CHOSES_LAISSEES_MAX + 90),
  /** V4-359 : les salles où l'on est entré ; le reste du niveau n'est jamais dit. */
  rooms: z.array(zSalle).max(20).optional(),
  /** V4-359 : les groupes rencontrés, la salle qu'ils tenaient, les pages de leurs créatures encore en vie, et la trêve s'il y en a une. */
  met: z.record(z.string().regex(/^[a-z0-9-]{1,40}$/), z.object({ room: zSalle, creatures: z.array(z.string().min(1).max(64)).max(12), truce: z.literal(true).optional() })).optional(),
});
export type NiveauVisite = z.infer<typeof zNiveauVisite>;

/** V4-359 : le niveau où se tient le personnage ; ne vaut que si la scène est encore à `locationId`. */
export const zNiveauCourant = z.object({
  locationId: z.string().min(1).max(64),
  lieuId: z.string().min(1).max(240),
  rang: z.number().int().min(1).max(99),
  /** Les pièces de ce niveau sont écrites par le MJ : on y va librement, comme dans tout lieu. */
  written: z.literal(true).optional(),
  /** On se tient devant le mécanisme d'une porte encore fermée : le moteur relit alors chaque phrase (`gestesDEnigme.ts`). */
  puzzle: z.literal(true).optional(),
  /** Il y a ici une porte fermée : le DD de qui la force ou la crochète est le sien. */
  door: z.literal(true).optional(),
});
export type NiveauCourant = z.infer<typeof zNiveauCourant>;

/** Le niveau où l'on est vraiment ; `null` : on est ailleurs, ou dans un lieu d'un seul niveau. */
export const niveauIci = (s: { locationId: string; niveau?: NiveauCourant }): NiveauCourant | null => (s.niveau?.locationId === s.locationId ? s.niveau : null);

/** Après un combat : les groupes à qui il a pris du monde, et ceux qui ont fui. */
export function apresUnCombat(d: Donjons | undefined, lieuId: string, rang: number, p: { morts: ReadonlySet<string>; presents: ReadonlySet<string>; gagne: boolean; jour: number }): Donjons | undefined {
  let suite = d;
  for (const [id, r] of Object.entries(rencontresDe(d, lieuId, rang))) {
    if (!r.creatures.some((c) => p.presents.has(c) || p.morts.has(c))) continue;
    const vivants = r.creatures.filter((c) => !p.morts.has(c));
    // Un combat rompt la trêve.
    suite = noterLaRencontre(suite, lieuId, rang, id, vivants.length > 0 ? { room: r.room, creatures: vivants } : null);
    if (vivants.length === 0) suite = garderLEcart(suite, lieuId, rang, { kind: "occupant", room: r.room, how: "killed", day: p.jour }) ?? suite;
    else if (p.gagne) suite = garderLEcart(suite, lieuId, rang, { kind: "alerted", room: r.room, day: p.jour }) ?? suite;
  }
  return suite;
}

/** Par lieu d'aventure (`lieu:…`), puis par rang de niveau. */
export const zDonjons = z.record(z.string().min(1).max(240), z.record(z.string().regex(/^[1-9][0-9]?$/), zNiveauVisite));
export type Donjons = z.infer<typeof zDonjons>;

/** Ce qu'un écart touche : deux écarts de même sujet ne se gardent pas deux fois, le dernier l'emporte. */
const sujet = (e: Ecart): string => (e.kind === "left" ? `left:${e.id}` : "link" in e ? `${e.kind}:${e.link.join(">")}` : `${e.kind}:${e.room}`);

export const ecartsDe = (d: Donjons | undefined, lieuId: string, rang: number): readonly Ecart[] => d?.[lieuId]?.[rang]?.changes ?? [];

const poser = (d: Donjons | undefined, lieuId: string, rang: number, n: NiveauVisite): Donjons => ({ ...d, [lieuId]: { ...d?.[lieuId], [rang]: n } });

/** On entre dans un niveau : le jour est noté, et la première fois le niveau du personnage. */
export function noterLEntree(d: Donjons | undefined, lieuId: string, rang: number, jour: number, personnage?: number): Donjons {
  const level = d?.[lieuId]?.[rang]?.level ?? personnage;
  return poser(d, lieuId, rang, { ...d?.[lieuId]?.[rang], seen: jour, ...(level === undefined ? {} : { level }), changes: [...ecartsDe(d, lieuId, rang)] });
}

export const sallesVisitees = (d: Donjons | undefined, lieuId: string, rang: number): ReadonlySet<string> => new Set(d?.[lieuId]?.[rang]?.rooms ?? []);
export type Rencontre = NonNullable<NiveauVisite["met"]>[string];
export const rencontresDe = (d: Donjons | undefined, lieuId: string, rang: number): Readonly<Record<string, Rencontre>> => d?.[lieuId]?.[rang]?.met ?? {};

/** On entre dans une salle : elle est sur la carte qu'on se fait du niveau. */
export function noterLaSalle(d: Donjons | undefined, lieuId: string, rang: number, salle: string): Donjons {
  const avant = d?.[lieuId]?.[rang] ?? { seen: 0, changes: [] };
  return poser(d, lieuId, rang, { ...avant, rooms: [...new Set([...(avant.rooms ?? []), salle])] });
}

/** Ce qu'on sait d'un groupe rencontré ; `null` : il n'est plus là. */
export function noterLaRencontre(d: Donjons | undefined, lieuId: string, rang: number, groupe: string, r: Rencontre | null): Donjons {
  const avant = d?.[lieuId]?.[rang] ?? { seen: 0, changes: [] };
  const met = { ...avant.met };
  if (r) met[groupe] = r;
  else delete met[groupe];
  return poser(d, lieuId, rang, { ...avant, met });
}

/** Garde un changement ; `null` : on a déjà laissé trop de choses à ce niveau. */
export function garderLEcart(d: Donjons | undefined, lieuId: string, rang: number, ecart: Ecart): Donjons | null {
  const autres = ecartsDe(d, lieuId, rang).filter((e) => sujet(e) !== sujet(ecart));
  if (ecart.kind === "left" && autres.filter((e) => e.kind === "left").length >= CHOSES_LAISSEES_MAX) return null;
  const avant = d?.[lieuId]?.[rang];
  return poser(d, lieuId, rang, { ...avant, seen: Math.max(ecart.day, avant?.seen ?? 0), changes: [...autres, ecart] });
}

/** Une chose laissée qu'on reprend : son écart s'efface. */
export function reprendreLaChose(d: Donjons, lieuId: string, rang: number, id: string): Donjons {
  const n = d[lieuId]?.[rang];
  return n ? poser(d, lieuId, rang, { ...n, changes: n.changes.filter((e) => !(e.kind === "left" && e.id === id)) }) : d;
}
