import { z } from "zod";
import type { Situation } from "./conditions";
import { PHRASES_DES_FAITS } from "@/src/i18n/plume/faitsFr";

/**
 * V4-303 (ADR 0198, `specs/plume-du-moteur.md` §2) — Le fait typé : le moteur
 * dit ce qui s'est passé en DONNÉES (qui, quoi, à qui, avec quoi, quelle
 * issue, quels chiffres), et la phrase vient après.
 *
 * Un service écrit `facts.push(fait(types, { sorte: "jet", … }))` : la phrase
 * d'aujourd'hui part où elle partait, le fait se range à côté (`rangerLesFaits`
 * dans le `payload` de l'événement). Module PUR.
 */

/** Liste fermée, ouverte famille par famille. Une sorte de plus : l'ajouter ici ET lui écrire sa phrase (`faitsFr.ts`). */
export const SORTES_DE_FAIT = [
  // Les jets et les gestes hors combat.
  "action_libre", "jet", "reussite_evidente", "reussite_automatique", "echec_automatique", "sans_jet",
  "tentative", "tentative_secrete", "piste_effacee",
  "desamorcage", "desamorcage_vain", "rien_a_desamorcer", "degagement",
] as const;
export type SorteDeFait = (typeof SORTES_DE_FAIT)[number];

export const ISSUES = ["reussite", "echec", "critique", "fumble", "partielle"] as const;
export type Issue = (typeof ISSUES)[number];

/** Ce qui pèse sur le fait, et que la plume peut dire. */
export const CIRCONSTANCES = ["plein_soleil", "piege_declenche"] as const;
export type Circonstance = (typeof CIRCONSTANCES)[number];

export type Genre = "f" | "m" | "n" | "inconnu";

/** Une personne, un lieu ou une chose du fait, sous le nom que le personnage connaît (ADR 0144), jamais le vrai nom caché. */
export interface Ref {
  id: string;
  nom: string;
  genre: Genre;
  nombre: "s" | "p";
  /** « l'aubergiste », « la vieille » : seulement ce que le personnage sait. */
  reprises: readonly string[];
  estLePersonnage: boolean;
}

/** `marge` ne se donne pas : `mesuresDe` la calcule (règle 16). */
export type Mesure = "total" | "dd" | "de" | "part_pv";

export interface FaitNarrable {
  /** Unique dans l'événement. */
  id: string;
  sorte: SorteDeFait;
  acteur?: Ref;
  cible?: Ref;
  /** Une compétence, une arme, un sort, un geste. */
  moyen?: { cle: string; nom: string };
  issue?: Issue;
  mesures?: Readonly<Partial<Record<Mesure, number>>>;
  lien?: { vers: string; sorte: "cause" | "opposition" | "suite" | "simultane" };
  circonstances?: readonly Circonstance[];
  /** La ligne lisible du dé : « dé : 12, Dextérité +3 ». */
  chiffres?: string;
  /** Ce qui explique le seuil : « porte solide 15, pluie +2 ». */
  seuil?: string;
  /** Ce que la personne qui joue a écrit, ou la raison donnée par une règle : cité tel quel. */
  texte?: string;
}

export const ref = (id: string, nom: string, plus: Partial<Omit<Ref, "id" | "nom">> = {}): Ref => ({ id, nom, genre: "inconnu", nombre: "s", reprises: [], estLePersonnage: false, ...plus });

const GENRES: Readonly<Record<string, Genre>> = { feminine: "f", masculine: "m", neutral: "n" };
/** Le genre de la fiche (`character.gender`). Un genre saisi librement ne se devine pas. */
export const genreDeLaFiche = (gender: unknown): Genre => (typeof gender === "string" ? (GENRES[gender] ?? "inconnu") : "inconnu");

/** La phrase d'aujourd'hui, recalculée du fait : le repli quand aucune tournure ne convient. */
export const phraseParDefaut = (f: Omit<FaitNarrable, "id">): string => PHRASES_DES_FAITS[f.sorte](f);

/** L'assistant unique des services : range le fait dans `types` et rend sa phrase. */
export function fait(types: FaitNarrable[], f: Omit<FaitNarrable, "id">): string {
  types.push({ id: String(types.length), ...f });
  return phraseParDefaut(f);
}

/** Total moins seuil ; `null` quand le fait n'a pas les deux. */
export function margeDe(f: Pick<FaitNarrable, "mesures">): number | null {
  const { total, dd } = f.mesures ?? {};
  return total === undefined || dd === undefined ? null : total - dd;
}

/** Ce que les tournures peuvent demander d'un fait : des crans nommés, jamais des nombres (spec §3). */
export function situationDuFait(f: Pick<FaitNarrable, "issue" | "mesures">): Pick<Situation, "issue" | "marge" | "part_pv"> {
  const marge = margeDe(f);
  const part = f.mesures?.part_pv;
  return {
    issue: f.issue ?? null,
    marge: marge === null ? null : marge < 0 ? (marge >= -2 ? "de_peu" : marge >= -5 ? "net" : "de_loin") : marge <= 2 ? "de_justesse" : marge <= 7 ? "net" : "haut_la_main",
    part_pv: part === undefined ? null : part < 0.1 ? "egratignure" : part < 0.25 ? "leger" : part < 0.5 ? "serieux" : "terrible",
  };
}

// --- au journal ----------------------------------------------------------------

/**
 * La forme gardée : clés courtes, une personne écrite une seule fois, jamais la
 * phrase (elle se recalcule). `p` : le rang de la phrase montrée dans les
 * `facts` de l'événement. Une clé ne change plus de sens une fois écrite.
 */
const zRange = z.object({
  v: z.literal(1),
  /** Les personnes : identifiant, nom, puis ce qui s'écarte de l'ordinaire. */
  r: z.array(z.object({ i: z.string(), n: z.string(), g: z.enum(["f", "m", "n"]).optional(), p: z.literal(1).optional(), r: z.array(z.string()).optional(), j: z.literal(1).optional() })),
  f: z.array(
    z.object({
      s: z.string(),
      p: z.number().int().optional(),
      a: z.number().int().optional(),
      c: z.number().int().optional(),
      m: z.tuple([z.string(), z.string()]).optional(),
      i: z.enum(ISSUES).optional(),
      n: z.object({ t: z.number().optional(), d: z.number().optional(), x: z.number().optional(), v: z.number().optional() }).optional(),
      l: z.tuple([z.string(), z.enum(["cause", "opposition", "suite", "simultane"])]).optional(),
      o: z.array(z.string()).optional(),
      h: z.string().optional(),
      e: z.string().optional(),
      q: z.string().optional(),
    })
  ),
});
export type FaitsRanges = z.infer<typeof zRange>;

const COURTES = { total: "t", dd: "d", de: "x", part_pv: "v" } as const satisfies Record<Mesure, string>;
const sansVide = <T extends object>(o: T): T => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;

/** Les faits d'un événement, à poser sous `types` dans son `payload` ; `null` : rien à garder. `phrases` : les `facts` montrés. */
export function rangerLesFaits(types: readonly FaitNarrable[], phrases: readonly string[]): FaitsRanges | null {
  if (types.length === 0) return null;
  const r: FaitsRanges["r"] = [];
  const rangs = new Map<string, number>();
  const personne = (x: Ref | undefined): number | undefined => {
    if (!x) return undefined;
    // Le même identifiant sous deux noms (le nom appris en cours de tour) reste deux entrées.
    const cle = `${x.id}\n${x.nom}`;
    const deja = rangs.get(cle);
    if (deja !== undefined) return deja;
    rangs.set(cle, r.length);
    r.push(sansVide({ i: x.id, n: x.nom, g: x.genre === "inconnu" ? undefined : x.genre, p: x.nombre === "p" ? (1 as const) : undefined, r: x.reprises.length > 0 ? [...x.reprises] : undefined, j: x.estLePersonnage ? (1 as const) : undefined }));
    return r.length - 1;
  };
  let depuis = 0;
  const f = types.map((t) => {
    // Les phrases sont dans l'ordre des faits : deux phrases identiques gardent chacune son rang.
    const p = phrases.indexOf(phraseParDefaut(t), depuis);
    if (p >= 0) depuis = p + 1;
    const n = t.mesures ? sansVide(Object.fromEntries((Object.keys(COURTES) as Mesure[]).map((m) => [COURTES[m], t.mesures![m]]))) : undefined;
    return sansVide({
      s: t.sorte, p: p >= 0 ? p : undefined, a: personne(t.acteur), c: personne(t.cible), m: t.moyen ? ([t.moyen.cle, t.moyen.nom] as [string, string]) : undefined, i: t.issue, n,
      l: t.lien ? ([t.lien.vers, t.lien.sorte] as [string, NonNullable<FaitNarrable["lien"]>["sorte"]]) : undefined,
      o: t.circonstances?.length ? [...t.circonstances] : undefined, h: t.chiffres, e: t.seuil, q: t.texte,
    });
  });
  return { v: 1, r, f };
}

/** Relire `payload.types`. Un événement d'avant, une forme ou une sorte inconnue : rien, ou un fait de moins. `phrase` : son rang dans `facts`. */
export function relireLesFaits(brut: unknown): (FaitNarrable & { phrase: number | null })[] {
  const lu = zRange.safeParse(brut);
  if (!lu.success) return [];
  const { r, f } = lu.data;
  const personne = (i: number | undefined): Ref | undefined => {
    const x = i === undefined ? undefined : r[i];
    return x && ref(x.i, x.n, { genre: x.g ?? "inconnu", nombre: x.p ? "p" : "s", reprises: x.r ?? [], estLePersonnage: x.j === 1 });
  };
  return f.flatMap((x, rang) => {
    if (!(SORTES_DE_FAIT as readonly string[]).includes(x.s)) return [];
    const circonstances = (x.o ?? []).filter((c): c is Circonstance => (CIRCONSTANCES as readonly string[]).includes(c));
    return [
      sansVide({
        id: String(rang), sorte: x.s as SorteDeFait, acteur: personne(x.a), cible: personne(x.c), moyen: x.m && { cle: x.m[0], nom: x.m[1] }, issue: x.i,
        mesures: x.n && sansVide({ total: x.n.t, dd: x.n.d, de: x.n.x, part_pv: x.n.v }), lien: x.l && { vers: x.l[0], sorte: x.l[1] },
        circonstances: circonstances.length > 0 ? circonstances : undefined, chiffres: x.h, seuil: x.e, texte: x.q, phrase: x.p ?? null,
      }),
    ];
  });
}
