import { figureDuResume, type HistorySummary } from "../../schemas/blocks/historySummary";
import type { InfoboxBlockData } from "../../schemas/blocks/infobox";
import type { TimelineEntry } from "../../schemas/blocks/timeline";
import { encadreDesTraits, generationsEntre, tirerLesTraits, traitsDeLaMaison, type PersonneATirer } from "../traits";
import { facteurDeVie, type EspeceDePeuple } from "../longevite";
import type { AbstractWorld } from "../world";
import type { LigneHistoire } from "./histoire";

/**
 * V3.2-200 (deuxième partie) — les pages des figures de l'histoire, nées à
 * la découverte de leur ville (spec §7.3) : une page de personnage masquée,
 * une infobox et une section « Histoire » réservées au MJ (règle 5), un lien
 * vers l'État qu'elle a servi ou fondé, et, pour une figure vivante au
 * présent, une fiche allégée de PNJ (ADR 0118) et son lien vers sa ville.
 *
 * Module PUR : il choisit les figures et écrit leurs blocs ; le serveur
 * (`worldReveal.ts`) crée les pages.
 */

export type FigureDuResume = ReturnType<typeof figureDuResume>;

/** Au plus tant de figures par arrivée : une poignée de pages (docs/QUOTAS.md). */
export const FIGURES_MAX = 6;

/** L'archétype de vie qui choisit la fiche allégée d'une figure vivante (`NPC_SHEET_BY_ARCHETYPE`). */
export const ARCHETYPE_DE_FIGURE: Readonly<Record<FigureDuResume["role"], string>> = {
  general: "figure_general",
  chef: "figure_chef",
  fondateur: "figure_fondateur",
  heros: "figure_heros",
  guide: "figure_guide",
  prophete: "figure_prophete",
};

/** Le rôle dit sans genre (écriture inclusive du projet : tournure épicène d'abord). */
const ROLE: Readonly<Record<FigureDuResume["role"], string>> = {
  general: "À la tête d'une armée",
  chef: "À la tête d'une révolte",
  fondateur: "Fondation",
  heros: "Figure d'un fléau",
  guide: "À la tête d'un exode",
  prophete: "À l'origine d'un courant religieux",
};

const GENRE: Readonly<Record<FigureDuResume["genre"], string>> = { f: "Féminin", m: "Masculin", n: "Neutre" };
const CLE_DU_GENRE = { f: "feminine", m: "masculine", n: "neutral" } as const;

/** Les figures dont la page naît avec ces villes (ou ces ruines), sans celles qui ont déjà la leur : les plus marquantes d'abord. */
export function figuresANaitre(resume: HistorySummary, siteIds: readonly string[], dejaNees: ReadonlySet<string>, max = FIGURES_MAX): FigureDuResume[] {
  const ici = new Set(siteIds);
  return (resume.figures ?? [])
    .map(figureDuResume)
    .filter((f) => f.siteId !== null && ici.has(f.siteId) && !dejaNees.has(f.id))
    .sort((a, b) => b.importance - a.importance || a.id.localeCompare(b.id))
    .slice(0, max);
}

/** L'infobox d'une figure : rôle, genre, dates, peuple, maison, État. Réservée au MJ par le bloc qui la porte. */
export function infoboxDeFigure(f: FigureDuResume, resume: HistorySummary, world: AbstractWorld): InfoboxBlockData {
  const etat = f.stateId === null ? null : (resume.states.find((e) => e[0] === f.stateId)?.[1] ?? world.states.find((s) => s.id === f.stateId)?.name ?? null);
  const peuple = f.cultureId === null ? null : (world.cultures.find((c) => c.id === f.cultureId)?.name ?? null);
  const entries: InfoboxBlockData["entries"] = [
    { label: "Rôle", value: ROLE[f.role] },
    { label: "Genre", value: GENRE[f.genre] },
    { label: "Naissance", value: `An ${f.birthYear}` },
    { label: "Mort", value: f.deathYear === null ? "En vie au présent" : `An ${f.deathYear}` },
  ];
  if (peuple) entries.push({ label: "Peuple", value: peuple });
  if (f.houseName) entries.push({ label: "Maison", value: f.houseName });
  if (etat) entries.push({ label: "État", value: etat });
  return { __v: 1, entries };
}

/** Une figure vivante passé cet âge a les cheveux de son âge ; un peuple qui vit huit fois plus longtemps blanchit huit fois plus tard (V4-41). */
const AGE_DES_CHEVEUX_BLANCS = 65;

/**
 * V4-33 — Le physique d'une figure, à graine fixe : tiré chez les gens de sa
 * ville (`peuples`) et, si elle est d'une maison, dans les traits que cette
 * maison se transmet de génération en génération depuis sa souche. Deux
 * figures d'une même maison, à un siècle d'écart, ont un air de famille.
 * `especes` : celles des peuples de la carte ; une figure d'un peuple elfe est
 * elfe, où qu'elle ait vécu.
 */
export function traitsDeFigure(f: FigureDuResume, resume: HistorySummary, gens: { graine: number; peuples: PersonneATirer["peuples"]; especes?: ReadonlyMap<string, EspeceDePeuple> }): InfoboxBlockData {
  const espece = f.cultureId === null ? undefined : gens.especes?.get(f.cultureId);
  const especes = espece ? { species: espece.key, ancestries: [] } : undefined;
  const age = (f.deathYear ?? resume.presentYear) - f.birthYear;
  const texte = age >= AGE_DES_CHEVEUX_BLANCS * facteurDeVie(espece) ? "âgé" : "";
  const ainee = f.houseId === null ? f.birthYear : Math.min(...(resume.figures ?? []).map(figureDuResume).filter((g) => g.houseId === f.houseId).map((g) => g.birthYear), f.birthYear);
  const lignee = f.houseId === null ? null : traitsDeLaMaison(gens.graine, f.houseId, generationsEntre(ainee, f.birthYear), gens.peuples, especes);
  return encadreDesTraits(tirerLesTraits({ id: f.id, texte, genre: CLE_DU_GENRE[f.genre], peuples: gens.peuples, ...(especes ? { especes } : {}), ...(lignee ? { parents: [lignee, lignee] } : {}) }));
}

/** Ce que l'identifiant d'un événement dit quand la frise ne l'a pas gardé. */
const SANS_FRISE: Readonly<Record<string, string>> = {
  war_end: "Une guerre s'achève.",
  town_taken: "Une ville est prise.",
  state_birth: "Un État naît.",
  independence: "Une ville se libère de son maître.",
  uprising: "Des villes se soulèvent.",
  founding: "Une fondation.",
  epidemic: "Une épidémie.",
  famine: "Une famine.",
  earthquake: "Un séisme.",
  exodus: "Un exode.",
};

/** Ce que la figure y fait, en tournure épicène. */
const SON_ROLE: Readonly<Record<FigureDuResume["role"], string>> = {
  general: "L'armée suit cette figure.",
  chef: "Cette figure en prend la tête.",
  fondateur: "Cette figure en est à l'origine.",
  heros: "Cette figure s'y illustre.",
  guide: "Les gens partis suivent cette figure.",
  prophete: "On vient écouter prêcher cette figure.",
};

/**
 * La section « Histoire » d'une figure : sa naissance, chacun de ses
 * événements (le titre de la frise quand elle l'a gardé), sa mort.
 */
export function histoireDeFigure(f: FigureDuResume, frise: readonly TimelineEntry[]): LigneHistoire[] {
  const parId = new Map(frise.map((e) => [e.id, e]));
  const lignes: LigneHistoire[] = [{ year: f.birthYear, text: "Naissance." }];
  for (const id of f.events) {
    const [genre = "", annee = "", sujet = ""] = id.split(":");
    const vaincu = id.split(":").length > 3;
    const entree = parId.get(`history:${genre}:${annee}:${sujet}`) ?? (genre === "founding" ? parId.get(`history:founding:${sujet}`) : undefined);
    const quoi = entree ? `${entree.title}.` : (SANS_FRISE[genre] ?? "Un événement.");
    const role = vaincu ? "Cette figure mène l'armée vaincue." : SON_ROLE[f.role];
    lignes.push({ year: Number(annee), text: `${quoi.replace(/\.\.$/, ".")} ${role}` });
  }
  if (f.deathYear !== null) lignes.push({ year: f.deathYear, text: "Mort." });
  return lignes;
}
