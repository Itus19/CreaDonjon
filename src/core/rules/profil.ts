import { z } from "zod";
import type { EntryType } from "../schemas/rule-blocks/entry-types";
import type { ReglagesDuMonde } from "../worldgen/reglagesDuMonde";

/**
 * V4-416 (ADR 0219, `specs/debut-de-partie.md` §1 à §4) — un jeu de règles dit
 * ce qu'il apporte, le monde simule le reste. Chaque sujet où les deux se
 * croisent est un domaine, qui a une source. Le profil du jeu de règles se
 * déduit et pose la source de chaque domaine ; la partie n'en garde que ce qui
 * s'écarte de ce que joue une partie d'avant. Module PUR.
 */

export const DOMAINES = ["progression", "especes", "longevite", "langues", "objets", "prix", "magie", "fois"] as const;
export type Domaine = (typeof DOMAINES)[number];
export const SOURCES = ["regles", "monde", "sans"] as const;
export type Source = (typeof SOURCES)[number];
export type Sources = Readonly<Record<Domaine, Source>>;

export const PROFILS = ["srd", "dnd_personnel", "sans_classes"] as const;
export type Profil = (typeof PROFILS)[number];

interface RegleDuDomaine {
  sources: readonly Source[];
  /** Fixé à la création de la partie. */
  fixe: boolean;
  /** Le monde sait-il déjà le jouer ? Sinon, la source `monde` est « à venir ». */
  mondePret: boolean;
}
export const REGLES_DES_DOMAINES: Readonly<Record<Domaine, RegleDuDomaine>> = {
  progression: { sources: ["regles"], fixe: true, mondePret: false },
  especes: { sources: ["regles"], fixe: true, mondePret: false },
  longevite: { sources: ["regles", "monde"], fixe: true, mondePret: true },
  langues: { sources: ["sans", "regles", "monde"], fixe: false, mondePret: true },
  objets: { sources: ["regles", "monde"], fixe: false, mondePret: true },
  prix: { sources: ["regles", "monde"], fixe: false, mondePret: true },
  magie: { sources: ["regles", "monde"], fixe: true, mondePret: true },
  fois: { sources: ["sans", "monde"], fixe: false, mondePret: true },
};

/** Ce qu'un jeu de règles a à lire, domaine par domaine. */
export interface ContenuDuRuleset {
  classes: boolean;
  especes: boolean;
  langues: boolean;
  objets: boolean;
  /** Un prix se lit sur la fiche d'un objet. */
  prix: boolean;
  sorts: boolean;
  /** V5-32 : des compétences, sans classes : de quoi composer un sort et le payer en points. */
  magieComposee: boolean;
}

export const FAMILLES_D_OBJETS = ["item", "weapon", "armor", "magic_item", "mount"] as const satisfies readonly EntryType[];

/** D'après les familles de fiches qu'il contient ou dont il hérite. Les langues du SRD ne sont pas des fiches (V4-420) : en hériter suffit. */
export function contenuDuRuleset(familles: Iterable<EntryType>, origine: { heriteDuSrd: boolean }): ContenuDuRuleset {
  const la = new Set(familles);
  const objets = FAMILLES_D_OBJETS.some((f) => la.has(f));
  return { classes: la.has("class"), especes: la.has("species"), langues: origine.heriteDuSrd || la.has("language"), objets, prix: objets, sorts: la.has("spell"), magieComposee: la.has("skill") && !la.has("class") };
}

export const profilDe = (contenu: ContenuDuRuleset, origine: { officiel: boolean }): Profil => (origine.officiel ? "srd" : contenu.classes ? "dnd_personnel" : "sans_classes");

/** Ce que `regles` lirait dans ce domaine ; un domaine absent d'ici n'a rien d'autre à choisir. */
const LU_DANS: Readonly<Partial<Record<Domaine, keyof ContenuDuRuleset>>> = { longevite: "especes", langues: "langues", objets: "objets", prix: "prix", magie: "sorts" };

export type RefusDeSource = "hors_du_domaine" | "absent_des_regles" | "a_venir";

/** Pourquoi ce domaine ne peut pas avoir cette source avec ce jeu de règles ; `null` : il le peut. */
export function refusDeSource(contenu: ContenuDuRuleset, domaine: Domaine, source: Source): RefusDeSource | null {
  const regle = REGLES_DES_DOMAINES[domaine];
  if (!regle.sources.includes(source)) return "hors_du_domaine";
  if (source === "monde" && !regle.mondePret) return "a_venir";
  // La magie du monde se joue sur les compétences : un jeu à classes garde ses sorts et ses emplacements.
  // La Faveur d'un dieu (V5-34) paie les mêmes points : elle suit.
  if (source === "monde" && (domaine === "magie" || domaine === "fois") && !contenu.magieComposee) return "absent_des_regles";
  const lu = LU_DANS[domaine];
  return source === "regles" && lu !== undefined && !contenu[lu] ? "absent_des_regles" : null;
}

const VOULUES: Readonly<Record<Profil, Sources>> = {
  srd: { progression: "regles", especes: "regles", longevite: "regles", langues: "regles", objets: "regles", prix: "regles", magie: "regles", fois: "sans" },
  dnd_personnel: { progression: "regles", especes: "regles", longevite: "regles", langues: "regles", objets: "regles", prix: "regles", magie: "regles", fois: "sans" },
  sans_classes: { progression: "regles", especes: "regles", longevite: "monde", langues: "monde", objets: "monde", prix: "monde", magie: "monde", fois: "monde" },
};

/** La source de chaque domaine sans choix de la personne. Une source que rien ne tient encore laisse la place à la première qui se peut. */
export function sourcesParDefaut(profil: Profil, contenu: ContenuDuRuleset): Sources {
  const pour = (d: Domaine): Source => {
    const voulue = VOULUES[profil][d];
    if (refusDeSource(contenu, d, voulue) === null) return voulue;
    const { sources } = REGLES_DES_DOMAINES[d];
    return (["regles", "monde", "sans"] as const).find((s) => refusDeSource(contenu, d, s) === null) ?? sources[0]!;
  };
  return parDomaine(pour);
}

const parDomaine = (f: (d: Domaine) => Source): Sources => Object.fromEntries(DOMAINES.map((d) => [d, f(d)])) as Record<Domaine, Source>;

const zSource = (d: Domaine) => z.enum(SOURCES).refine((s) => REGLES_DES_DOMAINES[d].sources.includes(s), { message: "Ce domaine n'a pas cette source." }).optional();
/** Les écarts de la personne aux défauts de son profil, envoyés à la création. */
export const zSourcesChoisies = z.object({ progression: zSource("progression"), especes: zSource("especes"), longevite: zSource("longevite"), langues: zSource("langues"), objets: zSource("objets"), prix: zSource("prix"), magie: zSource("magie"), fois: zSource("fois") } satisfies Record<Domaine, z.ZodTypeAny>).strict();
export type SourcesChoisies = z.infer<typeof zSourcesChoisies>;

/** Les domaines qui ont leur réglage de monde : la valeur qui dit chaque source. */
export const SOURCES_DES_REGLAGES = {
  langues: { sans: "simple", regles: "rules", monde: "peoples" },
  services: { regles: "simple", monde: "alive" },
  butin: { regles: "manual", monde: "assembled" },
} as const satisfies { [C in "langues" | "services" | "butin"]: Partial<Record<Source, NonNullable<ReglagesDuMonde[C]>>> };

/**
 * Les sources d'une partie. Un domaine qui a son propre réglage (les langues,
 * les prix, les objets) le suit toujours : il change en jeu, et deux réponses finiraient
 * par se contredire. Les autres suivent ce que la création a gardé. Une partie
 * d'avant n'a rien gardé : elle se lit telle qu'elle se joue.
 */
export function sourcesDeLaPartie(gardees: SourcesChoisies | null, monde: Pick<ReglagesDuMonde, "langues" | "services" | "butin">): Sources {
  return parDomaine((d) => {
    if (d === "langues") return SOURCES.find((s) => SOURCES_DES_REGLAGES.langues[s] === monde.langues) ?? "sans";
    if (d === "prix") return monde.services === SOURCES_DES_REGLAGES.services.monde ? "monde" : "regles";
    if (d === "objets") return monde.butin === SOURCES_DES_REGLAGES.butin.monde ? "monde" : "regles";
    // V5-34 : une partie d'avant où la magie vient du monde y trouve aussi ses dieux.
    return gardees?.[d] ?? (d === "fois" ? (gardees?.magie === "monde" ? "monde" : "sans") : "regles");
  });
}

/** V5-30 : la magie vient du monde (points, sorts composés) et non des sorts du ruleset. Son domaine ne suit aucun réglage de monde : ce que la création a gardé suffit. */
export const magieDuMonde = (gardees: SourcesChoisies | null): boolean => sourcesDeLaPartie(gardees, {}).magie === "monde";

/** V5-34 : suivre une foi a des effets en jeu. */
export const foisDansLeJeu = (gardees: SourcesChoisies | null): boolean => sourcesDeLaPartie(gardees, {}).fois === "monde";

/** Ces domaines ont leur propre réglage, changeable en jeu : leur source s'y lit, elle n'est pas gardée à côté. */
const SUIVENT_UN_REGLAGE: ReadonlySet<Domaine> = new Set(["langues", "prix", "objets"]);

/**
 * Ce que la partie garde de ses sources : celles du profil et les choix de la
 * personne, réduits à ce qui s'écarte de la lecture d'une partie d'avant.
 * `null` : rien à garder. Un choix que ce jeu de règles ne permet pas est
 * refusé.
 */
export function sourcesAGarder(profil: Profil, contenu: ContenuDuRuleset, choisies: SourcesChoisies): { gardees: SourcesChoisies | null } | { refus: RefusDeSource; domaine: Domaine } {
  for (const d of DOMAINES) {
    const refus = choisies[d] ? refusDeSource(contenu, d, choisies[d]) : null;
    if (refus) return { refus, domaine: d };
  }
  const voulues = { ...sourcesParDefaut(profil, contenu), ...definies(choisies) };
  const avant = sourcesDeLaPartie(null, {});
  const ecarts = DOMAINES.filter((d) => !SUIVENT_UN_REGLAGE.has(d) && voulues[d] !== avant[d]);
  return { gardees: ecarts.length > 0 ? Object.fromEntries(ecarts.map((d) => [d, voulues[d]])) : null };
}

const definies = (s: SourcesChoisies): Partial<Sources> => Object.fromEntries(Object.entries(s).filter(([, v]) => v !== undefined));
