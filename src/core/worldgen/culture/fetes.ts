import { GESTES_DE_FETE } from "./gestesDeFete";
import type { CalendarConfig } from "../../calendar/types";
import type { SettlementBlockData } from "../../schemas/blocks/settlement";
import { semaineDeLAssemblee } from "../politiqueEnVille";
import { deriveSeed } from "../seed";
import { cultureDuPeuple, type Motif } from "./peuple";
import { graineDuPeuple, tirerPlusieurs, unAlea, v0 } from "./tirage";

/**
 * V4-270 (`specs/societes.md` §1.9) — les fêtes de l'année, une fonction pure :
 * les fêtes du peuple (de saison, des morts, de jeûne, de jeux, à l'envers),
 * celles de chaque foi tenue dans la ville, le jour chômé de la semaine, et
 * celles de la ville (le jour du souvenir, la foire). Chacune a un nom (une
 * forme et un motif), un jour dans le calendrier du monde, une durée, et ce
 * qu'on y fait, pris dans une liste fermée de gestes. Rien n'est gardé.
 */

export const GENRES_DE_FETE = ["longest_night", "longest_day", "sowing", "harvest", "dead_day", "faith", "fast", "games", "contest", "inverted", "rest_day", "remembrance", "fair", "assembly"] as const;
export type GenreDeFete = (typeof GENRES_DE_FETE)[number];
export { GESTES_DE_FETE };
export type GesteDeFete = (typeof GESTES_DE_FETE)[number];

type Saison = "longest_night" | "longest_day" | "sowing" | "harvest";

export interface Fete {
  genre: GenreDeFete;
  /** Le motif qui la nomme (« la Nuit des Lampes ») ; `null` pour le jour chômé. */
  motif: Motif | null;
  /** Son premier jour, `{ mois, jour }` à partir de 1 ; `null` sans calendrier, ou pour le jour chômé qui revient chaque semaine. */
  jour: { mois: number; jour: number } | null;
  /** Le jour de la semaine (indice de `weekdays`), pour le jour chômé seulement. */
  jourDeLaSemaine?: number;
  duree: number;
  gestes: GesteDeFete[];
  /** V4-271 : le nom écrit par le MJ, pour une fête à lui. */
  nom?: string;
  /** La foi qui la célèbre, pour une fête de la foi : la même partout où on la prie. */
  foi?: string;
}

type VilleDeFetes = Pick<SettlementBlockData, "seed" | "history_present"> & Pick<Partial<SettlementBlockData>, "customs">;

/** Le jour de l'année (0 à L − 1) en `{ mois, jour }`. */
function versLaDate(cal: Pick<CalendarConfig, "months">, jourDeLAn: number): { mois: number; jour: number } {
  const longueur = cal.months.reduce((s, m) => s + m.days, 0);
  let reste = ((Math.round(jourDeLAn) % longueur) + longueur) % longueur;
  for (let k = 0; k < cal.months.length; k++) {
    if (reste < cal.months[k]!.days) return { mois: k + 1, jour: reste + 1 };
    reste -= cal.months[k]!.days;
  }
  return { mois: 1, jour: 1 };
}

/** Le jour de l'année au cœur de l'hiver : le milieu du mois le plus froid. */
function coeurDeLHiver(cal: Pick<CalendarConfig, "months" | "coldestMonth">): number {
  const m = Math.min(cal.months.length, Math.max(1, cal.coldestMonth ?? 1));
  return cal.months.slice(0, m - 1).reduce((s, x) => s + x.days, 0) + Math.floor(cal.months[m - 1]!.days / 2);
}

const GESTES: Record<GenreDeFete, readonly GesteDeFete[]> = {
  longest_night: ["fires", "drink"],
  longest_day: ["dance", "drink"],
  sowing: ["rest", "dance"],
  harvest: ["drink", "dance", "market"],
  dead_day: ["visit_dead", "rest", "fires"],
  faith: ["rest", "welcome"],
  fast: ["fast", "rest"],
  games: ["joust", "market"],
  contest: ["market"],
  inverted: ["mask", "dance", "drink"],
  rest_day: ["rest"],
  remembrance: ["visit_dead", "rest"],
  fair: ["market", "welcome"],
  assembly: ["rest"],
};

/**
 * Les fêtes de la ville sur une année. `calendrier` : celui du monde
 * (`worlds.calendar`) ; sans lui, les fêtes n'ont pas de date.
 */
export function fetesDeLAnnee(ville: VilleDeFetes, calendrier?: Pick<CalendarConfig, "months" | "weekdays" | "coldestMonth"> | null): Fete[] {
  const graine = graineDuPeuple(ville, "fetes");
  const { motifs } = cultureDuPeuple(ville);
  const longueur = calendrier ? calendrier.months.reduce((s, m) => s + m.days, 0) : 0;
  const hiver = calendrier ? coeurDeLHiver(calendrier) : 0;
  const date = (jourDeLAn: number) => (calendrier && longueur > 0 ? versLaDate(calendrier, jourDeLAn) : null);
  const motifDe = (etiquette: string): Motif => motifs[deriveSeed(graine, "motif", etiquette) % motifs.length]!;
  const ivresse = v0(ville, "merriment") >= -0.25;
  const pudeur = v0(ville, "modesty");
  const gestes = (g: GenreDeFete): GesteDeFete[] => {
    const base = GESTES[g].filter((x) => x !== "drink" || ivresse);
    return g === "longest_day" && pudeur >= 0.2 ? [...base, "bathe"] : base;
  };
  const fetes: Fete[] = [];
  const ajouter = (genre: GenreDeFete, jourDeLAn: number | null, duree: number, extra: Partial<Fete> = {}) =>
    fetes.push({ genre, motif: genre === "rest_day" ? null : motifDe(extra.foi ?? genre), jour: jourDeLAn === null ? null : date(jourDeLAn), duree, gestes: gestes(genre), ...extra });

  // Les fêtes de saison : deux à quatre, tous les peuples en ont.
  const nbSaisons = 2 + Math.floor(unAlea(graine, "nb-saisons") * 3);
  const decalage: Record<Saison, number> = { longest_night: 0, longest_day: 0.5, sowing: 0.25, harvest: 0.62 };
  for (const s of tirerPlusieurs(graine, "saisons", { longest_night: 1, longest_day: 1, sowing: 1, harvest: 1 }, nbSaisons)) ajouter(s, hiver + decalage[s] * longueur, 1 + Math.floor(unAlea(graine, "duree", s) * 3));

  const ancetres = v0(ville, "ancestors");
  if (ancetres >= 0) ajouter("dead_day", hiver + (unAlea(graine, "morts") - 0.5) * 0.5 * longueur, ancetres >= 0.5 ? 3 : 1);
  if (v0(ville, "purity") >= 0.5 || v0(ville, "piety") >= 0.5) ajouter("fast", unAlea(graine, "jeune") * longueur, 1 + Math.floor(unAlea(graine, "duree-jeune") * 9));
  if (v0(ville, "rank") >= 0.5 || v0(ville, "warlike") >= 0.5) ajouter("games", unAlea(graine, "jeux") * longueur, 2);
  if (v0(ville, "craft") >= 0.5) ajouter("contest", unAlea(graine, "concours") * longueur, 1);
  if (v0(ville, "merriment") >= 0.5 && v0(ville, "rank") >= 0.5) ajouter("inverted", unAlea(graine, "envers") * longueur, 1 + Math.floor(unAlea(graine, "duree-envers") * 3));

  // Une fête par foi tenue dans la ville, tirée par la foi : la même partout où on la prie.
  const monde = ville.history_present?.ancestry?.seed ?? ville.seed;
  for (const f of ville.history_present?.faiths ?? []) ajouter("faith", unAlea(deriveSeed(monde, "foi", f.id), "jour") * longueur, 1, { foi: f.id });

  if ((v0(ville, "piety") >= 0.25 || v0(ville, "law") >= 0.25) && calendrier && calendrier.weekdays.length > 0) {
    fetes.push({ genre: "rest_day", motif: null, jour: null, jourDeLaSemaine: deriveSeed(graine, "jour-chome") % calendrier.weekdays.length, duree: 1, gestes: gestes("rest_day") });
  }

  // Ce que la ville fête en propre.
  const souvenir = ville.history_present?.traces?.find((t) => t.key === "remembrance");
  if (souvenir) ajouter("remembrance", unAlea(deriveSeed(ville.seed, "souvenir", souvenir.since), "jour") * longueur, 1);
  const foire = ville.history_present?.passages?.find((p) => p.genre === "foire");
  if (foire?.weeks?.length) ajouter("fair", (foire.weeks[0]! / 52) * longueur, 7);
  // V4-277 : là où l'on vote ou s'assemble, un jour y est voué.
  const assemblee = semaineDeLAssemblee(ville.seed, ville.history_present?.politics);
  if (assemblee !== null) ajouter("assembly", (assemblee / 52) * longueur, 1);
  // V4-271 : et celles que le MJ a écrites.
  for (const f of ville.customs?.fetes ?? []) fetes.push({ genre: "fair", motif: null, nom: f.nom, jour: { mois: f.mois, jour: f.jour }, duree: f.duree, gestes: [...f.gestes] });
  return fetes;
}
