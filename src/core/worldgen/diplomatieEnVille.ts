import { z } from "zod";
import { FAMILLES_NEGOCIEES } from "./approvisionnement";
import { CATALOGUE_DES_CORPS, GENRES_DE_CORPS, nomDuCorps, type GenreDeCorps } from "./corps";
import type { CleDInstitution } from "./societe";
import { direLePacte, GENRES_DE_PACTE, MEMBRES_MAX, type GenreDePacte } from "./pactes";

/**
 * V4-279 (`specs/societes.md` §3.10) — les pactes et les corps, vus d'une
 * ville : ce que l'histoire en laisse sur sa page (`history_present.diplomacy`),
 * et ce que le jeu en fait (les lieux, le péage, les fugitifs, les semaines
 * d'assemblée, ce que l'on en dit). Absent d'un monde au réglage « simple ».
 *
 * Module PUR.
 */

const zEtat = z.object({ id: z.string().min(1).max(64), name: z.string().min(1).max(200) });
export type EtatNomme = z.infer<typeof zEtat>;

const zPactePresent = z.object({
  pact: z.enum(GENRES_DE_PACTE),
  /** Dans l'ordre du pacte : qui est tenu d'abord, puis qui tient. L'État d'ici en est. */
  states: z.array(zEtat).min(2).max(MEMBRES_MAX),
  against: z.string().min(1).max(200).nullable(),
  family: z.enum(FAMILLES_NEGOCIEES).optional(),
  since: z.number().int(),
});
export type PactePresent = z.infer<typeof zPactePresent>;

/** « seat » : il siège ici ; « house » : il y tient une maison ; « realm » : l'État d'ici en est. */
export const PLACES_D_UN_CORPS = ["seat", "house", "realm"] as const;
const zCorpsPresent = z.object({
  body: z.enum(GENRES_DE_CORPS),
  /** La ville de son siège. */
  seat: zEtat,
  since: z.number().int(),
  role: z.enum(PLACES_D_UN_CORPS),
  states: z.array(zEtat).max(12).optional(),
});
export type CorpsPresent = z.infer<typeof zCorpsPresent>;

export const zDiplomatiePresente = z.object({
  /** L'année de ce présent. */
  year: z.number().int(),
  /** L'État de la ville ; `null` pour une ville libre. */
  state: zEtat.nullable(),
  /** Elle en est la capitale. */
  capital: z.literal(true).optional(),
  pacts: z.array(zPactePresent).max(16),
  bodies: z.array(zCorpsPresent).max(24),
});
export type DiplomatiePresente = z.infer<typeof zDiplomatiePresente>;

export const nomDuCorpsPresent = (c: Pick<CorpsPresent, "body" | "seat">): string => nomDuCorps(c.body, c.seat.name);
const EN_LIGUE: ReadonlySet<GenreDeCorps> = new Set(["federation", "union"]);

/** L'État d'ici est d'une fédération : un régime peut en prendre le nom (`echelleDe`). */
export const enFederation = (d: DiplomatiePresente | undefined): boolean => d?.bodies.some((b) => b.body === "federation" && b.states?.some((s) => s.id === d.state?.id)) ?? false;

/** Ce qui unit l'État d'ici à un autre par l'un de ces pactes, ou par une fédération ou une union ; `null` : rien. */
function lienAvec(d: DiplomatiePresente | undefined, stateId: string, genres: ReadonlySet<GenreDePacte>): string | null {
  if (!d?.state || d.state.id === stateId) return null;
  const pacte = d.pacts.find((p) => genres.has(p.pact) && p.states.some((s) => s.id === stateId));
  if (pacte) return direLePacte(pacte.pact, pacte.states.map((s) => s.name), pacte.against, pacte.family);
  const corps = d.bodies.find((b) => EN_LIGUE.has(b.body) && b.states?.some((s) => s.id === stateId));
  return corps ? nomDuCorpsPresent(corps) : null;
}

const SANS_PEAGE: ReadonlySet<GenreDePacte> = new Set(["tolls"]);
const SANS_ASILE: ReadonlySet<GenreDePacte> = new Set(["extradition"]);
/** Pourquoi qui vient de cet État ne paie pas à la porte ; `null` : il paie. */
export const exempteDePeage = (d: DiplomatiePresente | undefined, stateId: string): string | null => lienAvec(d, stateId, SANS_PEAGE);
/** Pourquoi qui fuit la justice de cet État n'est pas à l'abri ici ; `null` : il l'est. */
export const rendLesFugitifs = (d: DiplomatiePresente | undefined, stateId: string): string | null => lienAvec(d, stateId, SANS_ASILE);

/** Le corps dont l'institution d'ici est une maison ; `null` : elle n'est qu'à cette ville. */
export const corpsDeLInstitution = (d: DiplomatiePresente | undefined, cle: CleDInstitution): CorpsPresent | null => d?.bodies.find((b) => b.role !== "realm" && CATALOGUE_DES_CORPS[b.body].institution === cle) ?? null;
/** Ce qui désigne un corps d'une ville à l'autre : son genre, son siège et l'année de sa fondation. */
export const cleDuCorps = (c: Pick<CorpsPresent, "body" | "seat" | "since">): string => `${c.body}:${c.seat.id}:${c.since}`;

// ——— Les lieux ————————————————————————————————————————————————————————————

export type LieuDUnPacte = { type: "embassy" | "market" | "barracks" | "inn"; name: string; mot: string; /** D'une ambassade : au nom de qui on y parle. */ pays?: string };

/** Une capitale n'ouvre pas plus de trois maisons d'ambassade, celles des plus vieux pactes (choix maison). */
const AMBASSADES_MAX = 3;
/** Ce que la maison d'un corps est dans une ville ; les autres ont déjà la leur (un temple, une école), ou n'en tiennent pas. */
const MAISON_D_UN_CORPS: Partial<Record<GenreDeCorps, { type: LieuDUnPacte["type"]; mot: string }>> = {
  merchant_league: { type: "market", mot: "Comptoir" },
  guild_league: { type: "market", mot: "Comptoir" },
  chartered_company: { type: "market", mot: "Comptoir" },
  military_order: { type: "barracks", mot: "Commanderie" },
  brotherhood: { type: "inn", mot: "Hospice" },
  adventurers_guild: { type: "inn", mot: "Maison" },
};

/** « Comptoir de la Ligue marchande », « Commanderie de l'Ordre militaire » : sans le nom d'une ville, qu'une phrase dirait pour y partir. */
const DU_CORPS: Partial<Record<GenreDeCorps, string>> = {
  merchant_league: "de la Ligue marchande",
  guild_league: "de la Ligue des guildes",
  chartered_company: "de la Compagnie à charte",
  military_order: "de l'Ordre militaire",
  brotherhood: "de la Confrérie",
  adventurers_guild: "de la Guilde d'aventure",
};

/** Les lieux qu'un pacte ou un corps tient dans cette ville, sans doublon de nom. */
export function lieuxDesPactes(d: DiplomatiePresente | undefined): LieuDUnPacte[] {
  if (!d) return [];
  const etats = new Map<string, string>();
  if (d.capital) for (const p of [...d.pacts].sort((a, b) => a.since - b.since)) for (const s of p.states) if (s.id !== d.state?.id) etats.set(s.id, s.name);
  const ambassades = [...etats.values()].slice(0, AMBASSADES_MAX).map((nom): LieuDUnPacte => ({ type: "embassy", name: `Ambassade : ${nom}`, mot: "Ambassade", pays: nom }));
  const maisons = d.bodies.flatMap((b): LieuDUnPacte[] => {
    const m = b.role === "realm" ? undefined : MAISON_D_UN_CORPS[b.body];
    return m ? [{ type: m.type, name: `${m.mot} ${DU_CORPS[b.body]}`, mot: m.mot }] : [];
  });
  const vus = new Set<string>();
  return [...ambassades, ...maisons].filter((l) => !vus.has(l.name) && vus.add(l.name));
}

// ——— L'assemblée ———————————————————————————————————————————————————————————

/** Tous les combien d'années se réunit chaque assemblée. */
const RENDEZ_VOUS: Partial<Record<GenreDeCorps, number>> = { congress: 10, council_of_faiths: 10, diet: 1, federation: 1 };

/** L'assemblée qui se réunit cette année dans la ville de son siège, et la semaine de l'année ; `null` : aucune. */
export function assembleeDesEtats(seed: number, d: DiplomatiePresente | undefined): { corps: CorpsPresent; semaine: number } | null {
  const annee = d?.year ?? 0;
  const corps = d?.bodies.find((b) => {
    const tous = RENDEZ_VOUS[b.body];
    return tous !== undefined && b.role === "seat" && (annee - b.since) % tous === 0;
  });
  return corps ? { corps, semaine: 20 + (seed % 6) } : null;
}

// ——— La main du MJ —————————————————————————————————————————————————————————

/** Les pactes qu'on pose à la main : ceux qui n'ont besoin ni d'une denrée, ni d'une guerre en cours, ni d'une noce. */
export const PACTES_A_POSER = ["defence", "truce", "trade", "tolls", "guarantee", "non_aggression", "coinage", "passage", "waters", "extradition"] as const satisfies readonly GenreDePacte[];
export type PacteAPoser = (typeof PACTES_A_POSER)[number];
/** Les corps qu'on fonde à la main : ceux que portent les maisons d'une institution de la ville. */
export const CORPS_A_POSER = ["church", "military_order", "guild_league", "bank", "circle", "university"] as const satisfies readonly GenreDeCorps[];
export type CorpsAPoser = (typeof CORPS_A_POSER)[number];

/** Ce que le MJ écrit des alliances d'une capitale : avec quel État (son nom), et si le pacte tient ou n'est plus ; de même pour un corps qui y siège. */
export const zPacteEcrit = z.object({ pact: z.enum(PACTES_A_POSER), with: z.string().trim().max(200), posed: z.boolean() });
export const zCorpsEcrit = z.object({ body: z.enum(CORPS_A_POSER), posed: z.boolean() });
export type PacteEcrit = z.infer<typeof zPacteEcrit>;
export type CorpsEcrit = z.infer<typeof zCorpsEcrit>;

// ——— En mots ———————————————————————————————————————————————————————————————

export const direLePactePresent = (p: PactePresent): string => direLePacte(p.pact, p.states.map((s) => s.name), p.against, p.family);

export function direLeCorpsPresent(c: CorpsPresent, ici: EtatNomme | null): string {
  const nom = nomDuCorpsPresent(c);
  const autres = (c.states ?? []).filter((s) => s.id !== ici?.id).map((s) => s.name);
  if (c.role === "seat") return `${nom} y a son siège${autres.length > 0 ? `, avec ${autres.join(", ")}` : ""}`;
  return c.role === "house" ? `${nom} y tient une maison` : `${nom}${autres.length > 0 ? `, avec ${autres.join(", ")}` : ""}`;
}

/** Pour le récit : le plus récent des pactes et le corps le mieux placé, une phrase chacun ; `null` : rien à dire. */
export function phraseDeLaDiplomatie(d: DiplomatiePresente | undefined): string | null {
  if (!d) return null;
  const pacte = [...d.pacts].sort((a, b) => b.since - a.since)[0];
  const corps = [...d.bodies].sort((a, b) => PLACES_D_UN_CORPS.indexOf(a.role) - PLACES_D_UN_CORPS.indexOf(b.role) || b.since - a.since)[0];
  const dits = [...(pacte ? [`${direLePactePresent(pacte)}, depuis l'an ${pacte.since}.`] : []), ...(corps ? [`${direLeCorpsPresent(corps, d.state)} : ${CATALOGUE_DES_CORPS[corps.body].fait}.`] : [])];
  return dits.length > 0 ? dits.join(" ") : null;
}

/** Un pacte signé depuis moins de deux ans : on en parle encore au loin. */
const FRAIS = 2;
export function pacteDontOnParle(d: DiplomatiePresente | undefined): PactePresent | null {
  if (!d?.capital) return null;
  return [...d.pacts].filter((p) => p.pact !== "supply" && d.year - p.since <= FRAIS).sort((a, b) => b.since - a.since)[0] ?? null;
}
