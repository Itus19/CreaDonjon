import { yearLength } from "../calendar/sortKey";
import type { CalendarConfig } from "../calendar/types";
import { SeededRng } from "../dice/rng";
import type { GenreDArtefact } from "../worldgen/history/artefacts";
import { artefactsMagiques, type HistoireDesArtefacts } from "../worldgen/history/natureDesArtefacts";
import { deriveSeed } from "../worldgen/seed";
import { liensPossibles } from "../worldgen/liens";
import type { AbstractWorld } from "../worldgen/world";
import { sourcesNaturelles, voisinesDe, type MondeMarque } from "./sourcesMagiques";
import { TEINTES, type NiveauDEmpreinte, type OrigineDEmpreinte, type Teinte } from "./teintes";

/**
 * V4-98 (specs/faune-et-flore.md §3.8) — l'empreinte magique d'une contrée :
 * où la magie a marqué le monde, et de quelle teinte. Une contrée est le pays
 * d'une ville de la carte, comme pour la réserve (`reserve.ts`).
 *
 * Pur, à graine fixe, et recalculé à chaque lecture (règle 16) : des sources
 * naturelles (`sourcesMagiques.ts`), et les faits de l'histoire. Rien n'entre
 * dans la simulation annuelle, sauf les denrées altérées des sources fortes
 * (V4-103), lues une fois.
 *
 * Une force va de 0 à 3. La marque la plus forte donne le niveau et la
 * teinte : deux marques faibles ne font pas une terre forte.
 */

export interface FaitMagique {
  siteId: string;
  teinte: Teinte;
  genre: Exclude<OrigineDEmpreinte, "source">;
  debut: number;
  /** `null` : toujours en place. */
  fin: number | null;
}

export type Empreinte = { niveau: "none"; teinte: null; origine: null } | { niveau: Exclude<NiveauDEmpreinte, "none">; teinte: Teinte; origine: OrigineDEmpreinte; /** La marque vient d'une contrée voisine. */ voisine: boolean };

// ——— Les réglages ———

const SEUILS: readonly (readonly [Exclude<NiveauDEmpreinte, "none">, number])[] = [["strong", 2.5], ["marked", 1.5], ["faint", 0.5]];

/** `montee` : la force gagnée par an d'exposition ; `null` : un choc, qui marque d'un coup. */
const MARQUES: Record<FaitMagique["genre"], { sommet: number; montee: number | null }> = {
  mage_war: { sommet: 2.2, montee: null },
  magic_disaster: { sommet: 3, montee: null },
  power: { sommet: 3, montee: 1 / 30 },
  marked_place: { sommet: 2.4, montee: 1 / 50 },
  artefact: { sommet: 1.2, montee: 1 / 100 },
};
/** Une marque perd un degré de force par siècle. */
const EFFACEMENT_PAR_AN = 1 / 100;
/** Ce qu'une voisine en reçoit, par la terre et à courte distance (`voisinesDe`). */
const DEBORDEMENT = 0.4;

// ——— Les faits de l'histoire ———

const TEINTES_D_ARTEFACT: Record<GenreDArtefact, readonly Teinte[]> = { epee: ["fire", "storm", "cold"], relique: ["life", "light"], couronne: ["mind", "shadow", "death"], baton: ["life", "storm"], armure: ["cold", "shadow"], livre: ["mind", "light"], instrument: ["storm", "mind"], sceau: ["mind", "shadow"] };

/** Les genres de prodige du résumé, dans l'ordre de `GENRES_DE_PRODIGE` (`history/sim/puissances.ts`). */
const GENRES_DU_RESUME = ["mage_war", "magic_disaster", "power", "marked_place"] as const satisfies readonly FaitMagique["genre"][];

/**
 * Ce que l'histoire du monde a laissé de magie : ses artefacts qui en portent
 * vraiment (V4-51), et (V4-42) ses guerres de mages, ses sortilèges qui ont
 * mal tourné, ses puissances et ses terres marquées.
 */
export function faitsMagiques(graine: number, histoire: HistoireDesArtefacts | undefined): FaitMagique[] {
  const prodiges = (histoire?.present?.prodigies ?? []).map(([siteId, genre, debut, fin, teinte]): FaitMagique => ({ siteId, teinte: TEINTES[teinte]!, genre: GENRES_DU_RESUME[genre]!, debut, fin }));
  return [...prodiges, ...artefactsMagiques(graine, histoire ?? {}).map((a): FaitMagique => {
    const teintes = TEINTES_D_ARTEFACT[a.genre];
    return { siteId: a.siteId, teinte: teintes[new SeededRng(deriveSeed(graine, "nature:teinte", a.id)).nextInt(teintes.length)]!, genre: "artefact", debut: a.year, fin: null };
  })];
}

function forceDuFait(f: FaitMagique, annee: number): number {
  if (annee < f.debut) return 0;
  const { sommet, montee } = MARQUES[f.genre];
  const fin = f.fin === null ? annee : Math.min(annee, f.fin);
  const haut = montee === null ? sommet : Math.min(sommet, (fin - f.debut) * montee);
  return haut - (annee - fin) * EFFACEMENT_PAR_AN;
}

// ——— L'empreinte ———

const AUCUNE: Empreinte = { niveau: "none", teinte: null, origine: null };

/** L'empreinte d'une contrée une année donnée ; une contrée hors de la carte n'en a pas. */
export function empreinteMagique(monde: MondeMarque, faits: readonly FaitMagique[], siteId: string, annee: number): Empreinte {
  const voisines = new Set(voisinesDe(liensPossibles(monde), siteId));
  const marques = [
    ...sourcesNaturelles(monde).map((s) => ({ ...s, origine: "source" as OrigineDEmpreinte })),
    ...faits.map((f) => ({ siteId: f.siteId, teinte: f.teinte, force: forceDuFait(f, annee), origine: f.genre as OrigineDEmpreinte })),
  ].flatMap((m) => (m.siteId === siteId ? [{ ...m, voisine: false }] : voisines.has(m.siteId) ? [{ ...m, force: m.force * DEBORDEMENT, voisine: true }] : []));
  // À force égale, la première gagne : la source, puis les faits dans leur ordre.
  const forte = marques.reduce<(typeof marques)[number] | null>((m, x) => (m === null || x.force > m.force ? x : m), null);
  const niveau = forte && SEUILS.find(([, seuil]) => forte.force >= seuil)?.[0];
  return forte && niveau ? { niveau, teinte: forte.teinte, origine: forte.origine, voisine: forte.voisine } : AUCUNE;
}

/** Ce que la magie a laissé dans cette contrée, ce jour de la partie : les années jouées s'ajoutent au présent de la carte. */
export function empreinteDuJour(monde: { world: MondeMarque & Pick<AbstractWorld, "presentYear">; history?: HistoireDesArtefacts }, contree: string, jour: number, calendrier: CalendarConfig): Empreinte {
  const longueur = yearLength(calendrier);
  const annee = monde.world.presentYear + (longueur > 0 ? Math.floor((jour - 1) / longueur) : 0);
  return empreinteMagique(monde.world, faitsMagiques(monde.world.seed, monde.history), contree, annee);
}
