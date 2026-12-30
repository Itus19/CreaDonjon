import { estUnPeuple, PEUPLES_SANS_VILLE_MAX, type GenreDePeuple } from "../../bandes";
import { deriveSeed } from "../../seed";
import { NB_NOUVELLES_VALEURS, NOUVELLES_VALEURS } from "../../valeurs";
import { MORES_AXES, NB_AXES } from "../../moeurs";
import type { ContexteDesBandes } from "./bandes";
import { tirage } from "./couches";
import type { BandeSim, WorldSimState } from "./etat";
import { bandeEntre, EFFECTIF_MIN } from "./territoires";

/**
 * V4-277 (`specs/societes.md` §2.3) — les peuples sans ville : pasteurs,
 * chasseurs, gens de mer. Une bande sans butin : même forme, même liste, même
 * territoire de liens, mais elle ne prend rien sur une route tant qu'elle
 * troque. La faim en fait des pillards, comme elle fait des brigands d'une
 * compagnie sans contrat. Rien ne vit ici au réglage simple.
 *
 * Module PUR ; les nombres sont des choix maison.
 */

const NAISSANCE = 0.001;
const DEPART = 80;
const DEPART_ECART = 161;
/** Ce que ses pâtures nourrissent, d'un peuple à l'autre. */
const PLAFOND = 250;
const PLAFOND_ECART = 401;
const CROISSANCE = 1.015;
const DISETTE = 0.92;
/** Années de suite sans herbe ni gibier avant de prendre ce qu'on troquait. */
const ANNEES_DE_FAIM = 4;
/** Une ville de cette taille attire qui passe chaque année à ses portes : la chance par an qu'on s'y fixe. */
const VILLE_QUI_ATTIRE = 5_000;
const FIXATION = 0.004;
/** Ce que le troc d'un passage ajoute à la richesse d'une ville, jusqu'à une prospérité ordinaire. */
const TROC = 0.004;
const RICHESSE_DU_TROC = 1.1;
const LIENS_MAX = 4;

const LIBERTE = MORES_AXES.indexOf("freedom");
const RANG = (NOUVELLES_VALEURS as readonly string[]).indexOf("rank");

const affamee = (state: WorldSimState, i: number): boolean => state.recoltes.famineDebut[i] !== null;

export function vivreSansVille(state: WorldSimState, b: BandeSim, graine: number, finir: (fin: "dispersee" | "fixee") => void, placePourUneBande: boolean): void {
  const sites = [b.origine, ...b.liens].filter((i) => state.sites[i]!.founded);
  if (sites.filter((i) => affamee(state, i)).length * 2 > sites.length || sites.length < 2) {
    b.effectif = Math.round(b.effectif * DISETTE);
    b.sansContrat += 1;
  } else {
    b.effectif = Math.min(Math.max(b.effectif, PLAFOND + (b.graine % PLAFOND_ECART)), Math.round(b.effectif * CROISSANCE));
    b.sansContrat = 0;
    for (const i of sites) if (state.economie.richesse[i]! < RICHESSE_DU_TROC) state.economie.richesse[i]! += TROC;
  }
  b.effectifMax = Math.max(b.effectifMax, b.effectif);
  if (b.effectif < EFFECTIF_MIN) return finir("dispersee");

  if (b.sansContrat >= ANNEES_DE_FAIM) {
    const mer = b.genre === "seafarers";
    const libres = b.liens.filter((j) => state.sites[j]!.founded && bandeEntre(state, b.origine, j, mer) === null);
    if (libres.length === 0 || !placePourUneBande) return finir("dispersee");
    b.genre = mer ? "pirates" : "pillards";
    b.liens = libres;
    b.sansContrat = 0;
    return;
  }
  if (state.population.pop[b.origine]! >= VILLE_QUI_ATTIRE && tirage(graine, 3_500_000 + b.origine, 0) < FIXATION) {
    state.population.pop[b.origine]! += b.effectif;
    finir("fixee");
  }
}

/** Un peuple se nomme dans une région où l'on peut vivre sans ville, là où l'on tient à sa liberté et peu aux rangs. */
export function naitreSansVille(state: WorldSimState, year: number, graine: number, c: ContexteDesBandes): void {
  const { monde } = c;
  let reste = PEUPLES_SANS_VILLE_MAX - state.bandes!.filter((b) => estUnPeuple(b.genre)).length;
  for (let r = 0; r < monde.regionVilles.length && reste > 0; r++) {
    if (tirage(graine, 3_000_000 + r, 0) >= NAISSANCE) continue;
    if (state.bandes!.some((b) => estUnPeuple(b.genre) && monde.region[b.origine] === r)) continue;
    let origine = -1;
    for (const i of monde.regionVilles[r]!) {
      if (!state.sites[i]!.founded || monde.vieSansVille[i] === null || liensDuPeuple(state, monde, i, monde.vieSansVille[i]!).length === 0) continue;
      if ((state.moeurs?.villes[i * NB_AXES + LIBERTE] ?? 0) < 0 || (state.moeurs?.valeurs?.[i * NB_NOUVELLES_VALEURS + RANG] ?? 0) > 0) continue;
      if (origine < 0 || state.population.pop[i]! < state.population.pop[origine]!) origine = i;
    }
    // Une bande partie de là cette année porte déjà cette date et ce lieu au journal.
    if (origine < 0 || state.bandes!.some((b) => b.origine === origine && b.naissance === year)) continue;
    const genre = monde.vieSansVille[origine]!;
    const id = `peuple:${year}:${monde.siteIds[origine]}`;
    const e = state.politique.maitre[origine]!;
    const effectif = DEPART + Math.floor(tirage(graine, 3_000_000 + r, 1) * DEPART_ECART);
    state.bandes!.push({
      id,
      genre,
      naissance: year,
      cause: "mode_de_vie",
      because: [],
      origine,
      etat: e >= 0 ? state.states[e]!.id : null,
      liens: liensDuPeuple(state, monde, origine, genre).slice(0, LIENS_MAX),
      effectif,
      effectifMax: effectif,
      butin: 0,
      graine: deriveSeed(graine, id),
      sansContrat: 0,
      chefs: 0,
    });
    reste -= 1;
  }
}

/** Ses passages : les villes voisines, par la terre ou par la mer, la plus proche d'abord. */
function liensDuPeuple(state: WorldSimState, monde: ContexteDesBandes["monde"], i: number, genre: GenreDePeuple): number[] {
  const mer = genre === "seafarers" ? 1 : 0;
  const vus = new Set<number>();
  return monde.voisins[i]!
    .map((j, v) => ({ j, mer: monde.voisinsMer[i]![v], km: monde.voisinsKm[i]![v]! }))
    .filter((x) => x.mer === mer && state.sites[x.j]!.founded)
    .sort((a, b) => a.km - b.km || a.j - b.j)
    .flatMap(({ j }) => (vus.has(j) ? [] : (vus.add(j), [j])));
}
