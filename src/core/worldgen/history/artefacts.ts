import type { HistorySummary, ResumeArtefact } from "../../schemas/blocks/historySummary";
import type { InfoboxBlockData } from "../../schemas/blocks/infobox";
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
 * Comme les ruines (V3.2-194), ils naissent en page à la découverte de leur
 * lieu, réservés au MJ. Aucun chiffre de jeu ici : ceux d'un objet viennent
 * des règles, jamais de l'IA (cap du solo).
 *
 * Module PUR et déterministe : tiré de la chronique, sans graine propre (rien
 * n'y est aléatoire).
 */

export const GENRES_D_ARTEFACT = ["epee", "relique", "couronne"] as const;
export type GenreDArtefact = (typeof GENRES_D_ARTEFACT)[number];

/** Au plus tant d'artefacts de chaque genre : les plus marquants. */
export const ARTEFACTS_PAR_GENRE = 12;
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

/** Les artefacts d'une chronique : épées des généraux victorieux, reliques des héros, couronnes des royaumes disparus. */
export function artefactsOf(figures: readonly Figure[], royaumesDisparus: ReadonlyArray<{ id: string; name: string; endYear: number | null; capitals: ReadonlyArray<{ year: number; siteId: string }>; peakSiteIds: readonly string[] }>): Artefact[] {
  const parImportance = [...figures].sort((a, b) => b.importance - a.importance || a.id.localeCompare(b.id));
  const premiereAnnee = (f: Figure) => Number(f.events[0]?.split(":")[1] ?? f.birthYear);
  const deFigure = (genre: GenreDArtefact, role: Figure["role"], nom: string): Artefact[] =>
    parImportance
      .filter((f) => f.role === role && f.siteId !== null && (role !== "general" || f.events[0]?.split(":").length === 3))
      .slice(0, ARTEFACTS_PAR_GENRE)
      .map((f) => ({ id: `artefact:${genre}:${f.id}`, genre, name: `${nom} ${f.name}`, siteId: f.siteId!, year: premiereAnnee(f), figureId: f.id, stateId: f.stateId }));
  const couronnes: Artefact[] = royaumesDisparus
    .filter((s) => s.endYear !== null && s.capitals.length > 0)
    .sort((a, b) => b.peakSiteIds.length - a.peakSiteIds.length || a.id.localeCompare(b.id))
    .slice(0, ARTEFACTS_PAR_GENRE)
    .map((s) => ({ id: `artefact:couronne:${s.id}`, genre: "couronne", name: `Couronne ${de(s.name)}`, siteId: s.capitals[s.capitals.length - 1]!.siteId, year: s.endYear!, figureId: null, stateId: s.id }));
  return [...deFigure("epee", "general", "Épée de"), ...deFigure("relique", "heros", "Relique de"), ...couronnes].sort((a, b) => a.year - b.year || a.id.localeCompare(b.id));
}

/** « du Royaume de… », « de la Marche de… », « d'Ostral » (comme la frise). */
function de(name: string): string {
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

const GENRE: Readonly<Record<GenreDArtefact, string>> = { epee: "Arme d'une victoire", relique: "Relique d'un fléau", couronne: "Couronne d'un royaume disparu" };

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
  const fait =
    a.genre === "epee"
      ? `${figure ?? "Une figure"} la porte à la victoire.`
      : a.genre === "relique"
        ? `${figure ?? "Une figure"} s'illustre pendant un fléau ; ce qu'elle laisse devient relique.`
        : "Le royaume tombe ; sa couronne reste dans sa dernière capitale.";
  return [
    { year: a.year, text: fait },
    { year: a.year, text: `Dernier lieu connu : ${lieu}.` },
  ];
}
