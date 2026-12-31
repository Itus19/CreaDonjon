import { SeededRng } from "../../dice/rng";
import type { HistorySummary, ResumeArtefact } from "../../schemas/blocks/historySummary";
import type { InfoboxBlockData } from "../../schemas/blocks/infobox";
import { deriveSeed } from "../seed";
import type { Figure } from "./figures";
import type { LigneHistoire } from "./histoire";

/**
 * V3.2-199 (troisième partie, spec §5.8, lignes directrices de Fable) — les
 * artefacts : des objets nés d'un fait, avec leur dernier lieu connu.
 *
 * - **L'épée** d'une victoire nette : celle de son général (V3.2-200).
 * - **La relique** d'un fléau : celle de la figure qui s'y est illustrée.
 * - **La couronne** d'un royaume disparu : dans sa dernière capitale.
 *
 * V4-51 (spec §21) ajoute, d'après ce que l'histoire produit : l'armure du
 * général qui a perdu sa capitale, l'instrument qui a sonné une révolte, le
 * sceau d'une fondation, le bâton d'un exode, et le livre ou le bâton d'une
 * figure qui pratiquait la magie. Ce que l'objet EST, ce qu'on en DIT et qui le
 * veut se redéduisent (`natureDesArtefacts.ts`) : rien de plus n'est gardé.
 *
 * Comme les ruines (V3.2-194), ils naissent en page à la découverte de leur
 * lieu, réservés au MJ. Aucun chiffre de jeu ici : ceux d'un objet viennent
 * des règles, jamais de l'IA (cap du solo).
 *
 * Module PUR et déterministe : tiré de la chronique ; seule la pratique de la
 * magie se tire, à graine fixe.
 */

export const GENRES_D_ARTEFACT = ["epee", "relique", "couronne", "baton", "armure", "livre", "instrument", "sceau"] as const;
export type GenreDArtefact = (typeof GENRES_D_ARTEFACT)[number];

/** Jamais plus d'artefacts que cela, quelles que soient la durée et la taille de l'histoire. */
export const ARTEFACTS_MAX = 126;
/** Le poids que les artefacts ne dépassent pas dans le résumé du monde (docs/QUOTAS.md), en octets. */
export const POIDS_DES_ARTEFACTS = 16_000;
/** Au plus tant d'artefacts nés en page par arrivée (docs/QUOTAS.md). */
export const ARTEFACTS_PAR_ARRIVEE = 4;

export interface Artefact {
  /** `artefact:` + le fait (l'identifiant de la figure ou de l'État dont il naît). */
  id: string;
  genre: GenreDArtefact;
  name: string;
  /** Son dernier lieu connu : la ville (ou la ruine) de sa figure, la dernière capitale du royaume. */
  siteId: string;
  /** L'année du fait qui l'a fait naître. */
  year: number;
  figureId: string | null;
  stateId: string | null;
}

/**
 * V4-51 — combien d'artefacts une histoire laisse : cinq pour cent ans dans un
 * grand monde (deux cent vingt-cinq villes ou plus), moins dans un petit.
 */
export function nombreDArtefacts(annees: number, villes: number): number {
  const taille = Math.min(1.5, Math.max(0.4, Math.sqrt(villes / 100)));
  return Math.min(ARTEFACTS_MAX, 6 + Math.round((annees / 25) * taille));
}

/** La magie d'une ville ordinaire. */
const MAGIE_ORDINAIRE = 0.25;
/** Sur cent figures de ce rôle (ou cent royaumes), combien pratiquaient la magie. C'est le compte d'une ville où la magie est rare (`MAGIE_ORDINAIRE`). */
const MAGIE_POUR_CENT: Readonly<Record<Figure["role"] | "royaume", number>> = { general: 4, chef: 8, fondateur: 12, heros: 25, guide: 12, prophete: 20, royaume: 12 };

/**
 * V4-51 — cette figure (ou la lignée de ce royaume) pratiquait-elle la magie ?
 * Tiré après coup, à graine fixe. V4-42 : `magie` est la place que la magie
 * tient là où cette vie s'est jouée (0 à 1) ; personne n'y est mage là où elle
 * est absente. `undefined` : une histoire d'avant la magie, à la chance ordinaire.
 */
export function pratiquaitLaMagie(seed: number, id: string, role: Figure["role"] | "royaume", magie?: number): boolean {
  const lieu = magie === undefined ? 1 : Math.min(3, magie / MAGIE_ORDINAIRE);
  return new SeededRng(deriveSeed(seed, "history:magie", id)).nextInt(100) < MAGIE_POUR_CENT[role] * lieu;
}

/**
 * V4-42 — les figures et les royaumes disparus qui pratiquaient la magie. Gardé
 * dans le résumé (`mages`) : la magie d'une ville change avec les années jouées,
 * ce qu'un artefact vaut ne change pas.
 */
export function magesDeLHistoire(seed: number, figures: readonly Figure[], royaumes: readonly RoyaumeDisparu[], magieDe: (siteId: string) => number | undefined): string[] {
  return [
    ...figures.filter((f) => pratiquaitLaMagie(seed, f.id, f.role, f.siteId === null ? undefined : magieDe(f.siteId))).map((f) => f.id),
    ...royaumes.filter((s) => pratiquaitLaMagie(seed, s.id, "royaume", magieDe(s.capitals[s.capitals.length - 1]?.siteId ?? ""))).map((s) => s.id),
  ];
}

/** Ce qu'une figure laisse : son rôle le dit, et la magie quand elle la pratiquait. */
function genreDeLaFigure(f: Figure, mages: ReadonlySet<string>): GenreDArtefact {
  const mage = mages.has(f.id);
  switch (f.role) {
    case "general":
      // Le général qui a perdu sa capitale (`war_end:…:vaincu`) y laisse son armure ; les autres, leur épée.
      return f.events[0]!.startsWith("war_end:") && f.events[0]!.split(":").length > 3 ? "armure" : "epee";
    case "heros":
      return mage ? "livre" : "relique";
    case "chef":
      return mage ? "baton" : "instrument";
    case "fondateur":
      return "sceau";
    case "guide":
      return "baton";
    case "prophete":
      return "livre";
  }
}

const NOM_DU_GENRE: Readonly<Record<Exclude<GenreDArtefact, "couronne">, string>> = { epee: "Épée", relique: "Relique", baton: "Bâton", armure: "Armure", livre: "Livre", instrument: "Cor", sceau: "Sceau" };

interface RoyaumeDisparu {
  id: string;
  name: string;
  endYear: number | null;
  capitals: ReadonlyArray<{ year: number; siteId: string }>;
  peakSiteIds: readonly string[];
}

/**
 * Les artefacts d'une chronique : ce que laissent ses figures et ses royaumes
 * disparus, les plus marquants d'abord, chaque genre à son tour (un genre
 * abondant ne chasse pas les autres). `taille` absente : tous.
 */
export function artefactsOf(figures: readonly Figure[], royaumesDisparus: readonly RoyaumeDisparu[], taille?: { annees: number; villes: number }, mages: ReadonlySet<string> = new Set()): Artefact[] {
  const premiereAnnee = (f: Figure) => Number(f.events[0]?.split(":")[1] ?? f.birthYear);
  const parGenre = new Map<GenreDArtefact, Artefact[]>(GENRES_D_ARTEFACT.map((g) => [g, []]));
  for (const f of [...figures].sort((a, b) => b.importance - a.importance || a.id.localeCompare(b.id))) {
    if (f.siteId === null || f.events.length === 0) continue;
    const genre = genreDeLaFigure(f, mages) as Exclude<GenreDArtefact, "couronne">;
    parGenre.get(genre)!.push({ id: `artefact:${genre}:${f.id}`, genre, name: `${NOM_DU_GENRE[genre]} ${de(f.name)}`, siteId: f.siteId, year: premiereAnnee(f), figureId: f.id, stateId: f.stateId });
  }
  for (const s of [...royaumesDisparus].sort((a, b) => b.peakSiteIds.length - a.peakSiteIds.length || a.id.localeCompare(b.id))) {
    if (s.endYear === null || s.capitals.length === 0) continue;
    parGenre.get("couronne")!.push({ id: `artefact:couronne:${s.id}`, genre: "couronne", name: `Couronne ${de(s.name)}`, siteId: s.capitals[s.capitals.length - 1]!.siteId, year: s.endYear, figureId: null, stateId: s.id });
  }
  const max = taille ? nombreDArtefacts(taille.annees, taille.villes) : Infinity;
  const gardes: Artefact[] = [];
  const files = [...parGenre.values()];
  for (let rang = 0; gardes.length < max && files.some((f) => rang < f.length); rang++) {
    for (const f of files) if (rang < f.length && gardes.length < max) gardes.push(f[rang]!);
  }
  return gardes.sort((a, b) => a.year - b.year || a.id.localeCompare(b.id));
}

/** « du Royaume de… », « de la Marche de… », « d'Ostral » (comme la frise). */
export function de(name: string): string {
  if (/^Royaume /.test(name)) return `du ${name}`;
  if (/^(Cité|Marche) /.test(name)) return `de la ${name}`;
  if (/^Empire /.test(name)) return `de l'${name}`;
  return /^[aeiouyàâäéèêëîïôöùûü]/i.test(name) ? `d'${name}` : `de ${name}`;
}

/** V3.2-199 — un artefact en tuple compact, pour le résumé (`generated_world.history.artefacts`). */
export function artefactEnResume(a: Artefact): ResumeArtefact {
  return [GENRES_D_ARTEFACT.indexOf(a.genre), a.name, a.siteId, a.year, a.figureId, a.stateId];
}

/** Un artefact du résumé, par ses noms ; son identifiant se recalcule de son fait. */
export function artefactDuResume(t: ResumeArtefact): Artefact {
  const [g, name, siteId, year, figureId, stateId] = t;
  const genre = GENRES_D_ARTEFACT[g] ?? "relique";
  return { id: `artefact:${genre}:${figureId ?? stateId ?? siteId}`, genre, name, siteId, year, figureId, stateId };
}

/** Les artefacts dont la page naît avec ces lieux, sans ceux qui ont déjà la leur. */
export function artefactsANaitre(resume: HistorySummary, siteIds: readonly string[], dejaNes: ReadonlySet<string>, max = ARTEFACTS_PAR_ARRIVEE): Artefact[] {
  const ici = new Set(siteIds);
  return (resume.artefacts ?? [])
    .map(artefactDuResume)
    .filter((a) => ici.has(a.siteId) && !dejaNes.has(a.id))
    .slice(0, max);
}

const GENRE: Readonly<Record<GenreDArtefact, string>> = { epee: "Arme d'une victoire", relique: "Relique d'un fléau", couronne: "Couronne d'un royaume disparu", baton: "Bâton d'une figure de l'histoire", armure: "Armure d'une défaite", livre: "Livre d'une figure qui pratiquait la magie", instrument: "Cor d'une révolte", sceau: "Sceau d'une fondation" };

/** L'infobox d'un artefact (réservée au MJ par le bloc qui la porte) : genre, fait, dernier lieu connu. */
export function infoboxDArtefact(a: Artefact, lieu: string): InfoboxBlockData {
  return {
    __v: 1,
    entries: [
      { label: "Genre", value: GENRE[a.genre] },
      { label: "Né de", value: `Un fait de l'an ${a.year}` },
      { label: "Dernier lieu connu", value: lieu },
    ],
  };
}

/** La section « Histoire » d'un artefact : le fait qui l'a fait naître, puis son dernier lieu. */
export function histoireDArtefact(a: Artefact, lieu: string, figure: string | null): LigneHistoire[] {
  const qui = figure ?? "Une figure";
  const fait: Readonly<Record<GenreDArtefact, string>> = {
    epee: `${qui} la porte à la victoire.`,
    relique: `${qui} s'illustre pendant un fléau ; ce qu'elle laisse devient relique.`,
    couronne: "Le royaume tombe ; sa couronne reste dans sa dernière capitale.",
    baton: `${qui} s'appuie sur ce bâton en menant les siens.`,
    armure: `${qui} perd la guerre et la capitale ; son armure y reste.`,
    livre: `${qui} s'illustre pendant un fléau, et consigne dans ce livre ce que la magie lui a appris.`,
    instrument: `${qui} fait sonner ce cor pour appeler à la révolte.`,
    sceau: `${qui} scelle de sa marque l'acte de fondation.`,
  };
  return [
    { year: a.year, text: fait[a.genre] },
    { year: a.year, text: `Dernier lieu connu : ${lieu}.` },
  ];
}

/** « l'Épée de… », « la Couronne de… », « le Sceau de… » : le nom avec son article, comme on le dit. */
export function avecArticle(a: Pick<Artefact, "genre" | "name">): string {
  const nom = `${a.name.charAt(0).toLowerCase()}${a.name.slice(1)}`;
  if (a.genre === "epee" || a.genre === "armure") return `l'${nom}`;
  return a.genre === "relique" || a.genre === "couronne" ? `la ${nom}` : `le ${nom}`;
}

/** Le genre grammatical du nom : « elle a », « il a ». */
export const auFeminin = (genre: GenreDArtefact): boolean => genre === "epee" || genre === "armure" || genre === "relique" || genre === "couronne";
