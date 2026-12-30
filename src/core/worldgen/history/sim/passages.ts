import type { AbstractWorld } from "../../world";
import type { GenreDePassage } from "../../passages";
import { cranDuTrafic, cranSuivant } from "./crans";
import { tirage, graineDeLAnnee } from "./couches";
import { etatsEnGuerre, type WorldSimState } from "./etat";
import { aSaFoire, richesseMoyenne } from "./foires";
import { lienFerme, misere, type TraficDUnLien } from "./mesures";
import { attraitDuLien } from "./migrations";
import type { MondeSim } from "./monde";
import { centresDesReligions, cheminsVers } from "./pelerinages";
import { religionPremiere } from "./religions";

/**
 * V4-215 (specs/histoire-du-monde.md §13.3) — Le calendrier des passages : les
 * gens qui prennent la route pour une raison, à une date. Recalculé de l'état,
 * jamais gardé (règle 16) ; les semaines se tirent sans l'année, pour que la
 * foire revienne à la même date.
 *
 * Une semaine est un rang de 0 à 51 à partir du cœur de l'hiver du lieu
 * (`passages.ts` du dossier parent en fait des jours, avec le calendrier).
 */

export interface LienDePassage {
  de: string;
  vers: string;
  /** Les villes d'où viennent ceux qui passent là. */
  origines: string[];
}

export interface Passage {
  genre: GenreDePassage;
  /** La ville qui le fait naître : celle de la foire, le centre de la religion, le village de départ, la ville frappée. */
  ville: string;
  /** Les semaines où il a lieu, `null` : tant que le fléau dure. */
  semaines: number[] | null;
  liens: LienDePassage[];
  facteur: number;
  /** Le pèlerinage : sa religion. */
  religionId?: string;
  /** Les réfugiés : ce qu'ils fuient. */
  fleau?: "famine" | "guerre" | "epidemie";
}

const FACTEUR: Readonly<Record<GenreDePassage, number>> = { foire: 2, pelerinage: 1.5, transhumance: 1.3, saisonniers: 1.3, refugies: 1.5 };
/** Printemps et automne, bords compris (`seasonOf`) ; la moisson finit l'été ; on ne marche pas en pèlerin l'hiver. */
const PRINTEMPS = [7, 12] as const;
const AUTOMNE = [33, 11] as const;
const MOISSON = [30, 31];
const PELERINS = [9, 33] as const;
/** Une ville de hauteur (m), et l'écart qui sépare la plaine de l'estive. */
const HAUTEUR_M = 800;
const DENIVELE_M = 300;
const BIOMES_D_ELEVAGE: ReadonlySet<string> = new Set(["grassland", "savanna"]);
/** On va louer ses bras quand on est dans la misère, ou nettement plus pauvre que le reste du monde. */
const MISERE_DES_SAISONNIERS = 0.3;
const PAUVRETE_DES_SAISONNIERS = 0.7;
/** Une récolte est bonne quand elle dépasse l'ordinaire. */
const BONNE_RECOLTE = 1.05;
/** Les réfugiés vont aux deux voisines qui les attirent le plus. */
const REFUGES = 2;

/** Les familles de tirages, pour que deux genres d'une même ville n'aient pas la même semaine. */
const T_FOIRE = 1;
const T_PELERINAGE = 2;
const T_TROUPEAUX = 3;

export function passagesDe(world: AbstractWorld, monde: MondeSim, state: WorldSimState, annee: number = state.year - 1): Passage[] {
  const graine = graineDeLAnnee(world.seed, "routes", "passages");
  const ids = monde.siteIds;
  const n = ids.length;
  const enGuerre = new Set<string>();
  etatsEnGuerre(state, annee, enGuerre);
  const ouvert = (i: number, j: number) => state.sites[i].founded && state.sites[j].founded && !lienFerme(state, annee, i, j);
  const lien = (de: number, vers: number, origines: readonly number[]): LienDePassage => ({ de: ids[de], vers: ids[vers], origines: origines.map((o) => ids[o]) });
  const semaine = (plage: readonly [number, number], indice: number, t: number) => plage[0] + Math.floor(tirage(graine, indice, t) * plage[1]);
  const out: Passage[] = [];

  const pauvre = PAUVRETE_DES_SAISONNIERS * richesseMoyenne(state);
  const dansLeBesoin = (i: number) => misere(state, i) > MISERE_DES_SAISONNIERS || state.economie.richesse[i] < pauvre;

  /** La guerre est dans la ville : elle est occupée, ou un de ses liens est fermé. */
  const auFront = (i: number) => state.guerres.occupeePar[i] >= 0 || monde.voisins[i].some((j) => state.sites[j].founded && lienFerme(state, annee, i, j));

  for (let i = 0; i < n; i++) {
    if (!state.sites[i].founded) continue;
    const voisins = [...new Set(monde.voisins[i])].filter((j) => ouvert(i, j));
    if (voisins.length === 0) continue;
    const front = auFront(i);

    if (aSaFoire(state, i) && !front) {
      const s = tirage(graine, i, 10 + T_FOIRE) < 0.5 ? semaine(PRINTEMPS, i, T_FOIRE) : semaine(AUTOMNE, i, T_FOIRE);
      out.push({ genre: "foire", ville: ids[i], semaines: [s], liens: voisins.map((j) => lien(j, i, [j])), facteur: FACTEUR.foire });
    }

    const fleau = state.recoltes.famineDebut[i] !== null ? "famine" : front ? "guerre" : state.catastrophes.maladeJusqua[i] !== null ? "epidemie" : null;
    if (fleau !== null) {
      const refuges = voisins
        .map((j) => ({ j, attrait: attraitDuLien(state, monde, i, j, enGuerre, annee) }))
        .sort((a, b) => b.attrait - a.attrait || a.j - b.j)
        .slice(0, REFUGES);
      out.push({ genre: "refugies", ville: ids[i], semaines: null, liens: refuges.map(({ j }) => lien(i, j, [i])), facteur: FACTEUR.refugies, fleau });
      // Qui fuit ne va pas aux moissons.
      continue;
    }

    if (dansLeBesoin(i)) {
      const { indice } = state.recoltes;
      const chez = voisins.filter((j) => indice[j] > BONNE_RECOLTE && !dansLeBesoin(j)).sort((a, b) => indice[b] * monde.productivite[b] - indice[a] * monde.productivite[a] || a - b)[0];
      if (chez !== undefined) out.push({ genre: "saisonniers", ville: ids[i], semaines: [...MOISSON], liens: [lien(i, chez, [i])], facteur: FACTEUR.saisonniers });
    }
  }

  out.push(...pelerinages(world, monde, state, ouvert, lien, (k) => semaine(PELERINS, k, T_PELERINAGE)));
  out.push(...transhumances(world, monde, ouvert, lien, (r) => [semaine(PRINTEMPS, r, T_TROUPEAUX), semaine(AUTOMNE, r, T_TROUPEAUX + 1)]));
  const cle = (p: Passage) => `${p.genre}|${p.ville}|${p.religionId ?? ""}`;
  return out.sort((a, b) => (cle(a) < cle(b) ? -1 : cle(a) > cle(b) ? 1 : 0));
}

type Lien = (de: number, vers: number, origines: readonly number[]) => LienDePassage;

/** Les fidèles vers le centre de leur religion ; une religion éteinte, ou sans autre ville à portée, n'a pas de pèlerins. */
function pelerinages(world: AbstractWorld, monde: MondeSim, state: WorldSimState, ouvert: (i: number, j: number) => boolean, lien: Lien, debut: (k: number) => number): Passage[] {
  const r = state.religions;
  if (r === undefined) return [];
  const premieres = monde.siteIds.map((_, i) => (state.sites[i].founded ? religionPremiere(r, i) : -1));
  const carte = centresDeLaCarte(world, monde, r.ids);
  return centresDesReligions(state, premieres, carte).flatMap((centre, k): Passage[] => {
    if (centre < 0) return [];
    const etapes = cheminsVers(monde, centre, (i) => premieres[i] === k, ouvert);
    if (etapes.length === 0) return [];
    const s = debut(k);
    return [{ genre: "pelerinage", ville: monde.siteIds[centre], semaines: [s, s + 1], liens: etapes.map((e) => lien(e.de, e.vers, e.origines)), facteur: FACTEUR.pelerinage, religionId: r.ids[k] }];
  });
}

/** Le centre de chaque religion d'après la carte (indice de ville, −1 : inconnu). */
export function centresDeLaCarte(world: AbstractWorld, monde: MondeSim, ids: readonly string[]): number[] {
  const centre = new Map((world.religions ?? []).map((r) => [r.id, r.centerSiteId]));
  return ids.map((id) => monde.siteIds.indexOf(centre.get(id) ?? ""));
}

/** Les troupeaux montent au printemps et redescendent à l'automne, entre la plaine et la hauteur d'une même région. */
function transhumances(world: AbstractWorld, monde: MondeSim, ouvert: (i: number, j: number) => boolean, lien: Lien, semaines: (region: number) => number[]): Passage[] {
  const biomes = new Map([...world.sites.map((s) => [s.id, s.settlement.biome] as const), ...(world.freeSites ?? []).map((f) => [f.id, f.biome] as const)]);
  const eleveur = (i: number) => BIOMES_D_ELEVAGE.has(biomes.get(monde.siteIds[i]) ?? "") || monde.altitude[i] >= HAUTEUR_M;
  const parVillage = new Map<number, number[]>();
  const { a, b } = monde.liens;
  for (let l = 0; l < a.length; l++) {
    const [bas, haut] = monde.altitude[a[l]] <= monde.altitude[b[l]] ? [a[l], b[l]] : [b[l], a[l]];
    if (monde.region[bas] !== monde.region[haut] || monde.altitude[haut] - monde.altitude[bas] < DENIVELE_M) continue;
    if (!(eleveur(bas) || eleveur(haut)) || !ouvert(bas, haut)) continue;
    parVillage.set(bas, [...(parVillage.get(bas) ?? []), haut]);
  }
  return [...parVillage].map(([bas, hauts]) => ({
    genre: "transhumance" as const,
    ville: monde.siteIds[bas],
    semaines: semaines(monde.region[bas]),
    liens: hauts.map((h) => lien(bas, h, [bas])),
    facteur: FACTEUR.transhumance,
  }));
}

/** Les passages d'une semaine de l'année (0 à 51). */
export function passagesDeLaSemaine(calendrier: readonly Passage[], semaine: number): Passage[] {
  return calendrier.filter((p) => p.semaines === null || p.semaines.includes(semaine));
}

/** Les passages qui empruntent le lien entre ces deux villes, dans un sens ou dans l'autre. */
export function passagesDuLien(calendrier: readonly Passage[], a: string, b: string): Passage[] {
  return calendrier.filter((p) => p.liens.some((l) => (l.de === a && l.vers === b) || (l.de === b && l.vers === a)));
}

/** Le trafic d'un lien quand des gens y passent : le plus fort passage l'emporte, et il ne monte que d'un cran au plus. */
export function traficAvecPassages(lu: TraficDUnLien, facteurs: readonly number[]): TraficDUnLien {
  const trafic = lu.trafic * Math.max(1, ...facteurs);
  const cran = cranDuTrafic(trafic);
  return { ...lu, trafic, cran: cran === lu.cran ? cran : cranSuivant(lu.cran) };
}
