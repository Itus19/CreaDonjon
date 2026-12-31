import { z } from "zod";
import type { Situation } from "./conditions";
import { PHRASES_DES_FAITS } from "@/src/i18n/plume/faits";

/**
 * V4-303 (ADR 0198, `specs/plume-du-moteur.md` §2) — Le fait typé : le moteur
 * dit ce qui s'est passé en DONNÉES (qui, quoi, à qui, avec quoi, quelle
 * issue, quels chiffres), et la phrase vient après.
 *
 * Un service écrit `facts.push(fait(types, { sorte: "jet", … }))`, ou `dire(…)`
 * pendant un tour (`recueilDesFaits.ts`) : la phrase d'aujourd'hui part où elle
 * partait, le fait se range à côté (`rangerLesFaits`, `payload` de l'événement). Module PUR.
 */

/** Liste fermée, ouverte famille par famille : une sorte de plus, c'est sa phrase par défaut écrite dans `src/i18n/plume/faits/`. */
export type SorteDeFait = keyof typeof PHRASES_DES_FAITS;
export const estUneSorte = (s: string): s is SorteDeFait => Object.hasOwn(PHRASES_DES_FAITS, s);

export const ISSUES = ["reussite", "echec", "critique", "fumble", "partielle"] as const;
export type Issue = (typeof ISSUES)[number];

/** Ce qui pèse sur le fait, et que la plume peut dire. */
export const CIRCONSTANCES = ["plein_soleil", "piege_declenche", "a_terre",
  /** Le milieu et les découvertes (V4-303). */
  "couverture", "avantage", "desavantage", "pluie", "en_preparant", "ailleurs", "secoue",
  /** Le combat (V4-313). `saigne` : une créature de chair ; `a_zero` : elle vient de tomber à 0 point de vie ; `allie` : du camp du personnage. */
  "tir", "sort", "pare", "abri", "bouclier", "armure", "saigne", "deja_blesse", "a_zero", "mort", "allie", "retenu",
  /** La route (V4-315). */
  "en_mer",
  /** L'intime (V4-388) : le geste vient de l'autre et attend une réponse ; le personnage a répondu à ce geste ; il arrête. */
  "propose", "repond", "arrete",
  /** Le repos (V4-315) : pris en chemin, à la belle étoile. */
  "dehors"] as const;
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

/** Les mesures, et leur clé courte au journal. Une clé ne change plus de sens une fois écrite. La marge ne se donne pas : `margeDe` la calcule (règle 16). */
const COURTES = {
  total: "t", dd: "d", de: "x", part_pv: "v",
  /** Dégâts, niveaux d'Épuisement, points de vie rendus : ce que le fait coûte ou rend. */
  degats: "b", epuisement: "e", soin: "s",
  /** « 2 sur 3 » : des réussites comptées, et combien il en faut. */
  compte: "k", sur: "o",
  minutes: "m", heures: "h", jour: "j", jours: "y", metres: "l", quantite: "q",
  /** L'heure qu'il est, de 0 à 23. */
  heure: "n",
  /** Une température, et ce que le DD gagne à chaque fois. */
  degres: "c", dd_pas: "u",
  /** Un poids, et ce qu'on peut en porter. */
  kg: "g", kg_max: "f",
  reussites: "r", echecs: "z",
  /** Une somme, en pièces d'or ou en pièces de cuivre. */
  po: "w", pc: "p",
  /** Ce qu'un prix a gagné ou perdu. */
  pourcent: "i",
} as const;
export type Mesure = keyof typeof COURTES;
export const MESURES = Object.keys(COURTES) as Mesure[];

/** Ce que porte un fait, hors sa sorte et son rang. */
export interface CorpsDuFait {
  acteur?: Ref;
  cible?: Ref;
  /** Une troisième personne prise dans le même fait (V4-388). */
  autre?: Ref;
  /** Une compétence, une arme, un sort, un geste. */
  moyen?: { cle: string; nom: string };
  issue?: Issue;
  mesures?: Readonly<Partial<Record<Mesure, number>>>;
  lien?: { vers: string; sorte: "cause" | "opposition" | "suite" | "simultane" };
  circonstances?: readonly Circonstance[];
  /** La ligne lisible du dé : « dé : 12, Dextérité +3 ». */
  chiffres?: string;
  /** La sauvegarde que le jet demandait, en mots : « Constitution ». */
  sauvegarde?: string;
  /** Ce qui explique le seuil : « porte solide 15, pluie +2 ». */
  seuil?: string;
  /** Ce que la personne qui joue a écrit, ou la raison donnée par une règle : cité tel quel. */
  texte?: string;
}
export interface FaitNarrable extends CorpsDuFait {
  /** Unique dans l'événement. */
  id: string;
  sorte: SorteDeFait;
}
export type FaitADire = Omit<FaitNarrable, "id">;

export const ref = (id: string, nom: string, plus: Partial<Omit<Ref, "id" | "nom">> = {}): Ref => ({ id, nom, genre: "inconnu", nombre: "s", reprises: [], estLePersonnage: false, ...plus });

const GENRES: Readonly<Record<string, Genre>> = { feminine: "f", masculine: "m", neutral: "n" };
/** Le genre de la fiche (`character.gender`). Un genre saisi librement ne se devine pas. */
export const genreDeLaFiche = (gender: unknown): Genre => (typeof gender === "string" ? (GENRES[gender] ?? "inconnu") : "inconnu");

/** La phrase d'aujourd'hui, recalculée du fait : le repli quand aucune tournure ne convient. */
export const phraseParDefaut = (f: FaitADire): string => PHRASES_DES_FAITS[f.sorte](f);

/** L'assistant unique des services : range le fait dans `types` et rend sa phrase. */
export function fait(types: FaitNarrable[], f: FaitADire): string {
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
 * phrase (elle se recalcule). `p` : le rang de la phrase montrée parmi celles
 * de l'événement. Une clé ne change plus de sens une fois écrite.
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
      b: z.number().int().optional(),
      m: z.tuple([z.string(), z.string()]).optional(),
      i: z.enum(ISSUES).optional(),
      n: z.record(z.string(), z.number()).optional(),
      l: z.tuple([z.string(), z.enum(["cause", "opposition", "suite", "simultane"])]).optional(),
      o: z.array(z.string()).optional(),
      h: z.string().optional(),
      e: z.string().optional(),
      w: z.string().optional(),
      q: z.string().optional(),
    })
  ),
});
export type FaitsRanges = z.infer<typeof zRange>;

const sansVide = <T extends object>(o: T): T => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;

/**
 * Les faits d'un événement, à poser sous `types` dans son `payload` ; `null` : rien à garder. Un fait se garde avec
 * sa phrase, montrée seule ou au milieu d'une autre ; celui dont `phrases` ne dit rien appartient à un autre événement.
 */
export function rangerLesFaits(types: readonly FaitNarrable[], phrases: readonly string[]): FaitsRanges | null {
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
  const prises = new Set<number>();
  const gardes: string[] = [];
  const f = types.flatMap((t) => {
    const phrase = phraseParDefaut(t);
    if (phrase === "") return [];
    // Deux phrases identiques gardent chacune son rang.
    const seule = phrases.findIndex((x, i) => x === phrase && !prises.has(i));
    const p = seule >= 0 ? seule : phrases.findIndex((x) => x !== phrase && x.includes(phrase));
    if (p < 0) return [];
    if (seule >= 0) prises.add(p);
    gardes.push(t.id);
    const n = t.mesures ? (sansVide(Object.fromEntries(MESURES.map((m) => [COURTES[m], t.mesures![m]]))) as Record<string, number>) : undefined;
    return sansVide({
      s: t.sorte, p, a: personne(t.acteur), c: personne(t.cible), b: personne(t.autre), m: t.moyen ? ([t.moyen.cle, t.moyen.nom] as [string, string]) : undefined, i: t.issue, n,
      l: t.lien ? ([t.lien.vers, t.lien.sorte] as [string, NonNullable<FaitNarrable["lien"]>["sorte"]]) : undefined,
      o: t.circonstances?.length ? [...t.circonstances] : undefined, h: t.chiffres, e: t.seuil, w: t.sauvegarde,
      // La ligne entière est déjà dans l'événement, au rang `p` : on ne l'écrit pas deux fois (V4-313).
      q: t.texte === phrases[p] ? undefined : t.texte,
    });
  });
  // Relu, un fait a pour identifiant son rang ici : les liens le suivent, et tombent avec un fait gardé ailleurs.
  for (const x of f) {
    const vers = x.l ? gardes.indexOf(x.l[0]) : -1;
    if (x.l && vers >= 0) x.l = [String(vers), x.l[1]];
    else delete x.l;
  }
  return f.length > 0 ? { v: 1, r, f } : null;
}

/** Une clé d'une version plus récente s'ignore. */
function mesuresRelues(n: Readonly<Record<string, number>> | undefined): FaitNarrable["mesures"] {
  const lues = MESURES.flatMap((m) => (n?.[COURTES[m]] === undefined ? [] : [[m, n[COURTES[m]]] as const]));
  return lues.length > 0 ? Object.fromEntries(lues) : undefined;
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
    if (!estUneSorte(x.s)) return [];
    const circonstances = (x.o ?? []).filter((c): c is Circonstance => (CIRCONSTANCES as readonly string[]).includes(c));
    return [
      sansVide({
        id: String(rang), sorte: x.s, acteur: personne(x.a), cible: personne(x.c), autre: personne(x.b), moyen: x.m && { cle: x.m[0], nom: x.m[1] }, issue: x.i,
        mesures: mesuresRelues(x.n), lien: x.l && { vers: x.l[0], sorte: x.l[1] },
        circonstances: circonstances.length > 0 ? circonstances : undefined, chiffres: x.h, seuil: x.e, sauvegarde: x.w, texte: x.q, phrase: x.p ?? null,
      }),
    ];
  });
}
