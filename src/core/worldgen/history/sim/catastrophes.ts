import type { SeededRng } from "../../../dice/rng";
import * as Co from "./couches";
import * as Cl from "./climat";
import { etatsEnGuerre, pairKey, overlaps, retenirFleau, saisonsFaites, type EpidemieSim, type WorldSimState } from "./etat";
import { eventId, type Cause } from "./journal";
import type { MondeSim } from "./monde";
import type { HistoryEvent } from "../simulate";
import { effetDe } from "./reponses";
import { mortsSousGarde } from "./puissances";

/**
 * V3.2-188 (specs/histoire-du-monde.md §5.3, lignes directrices du ticket) —
 * La couche catastrophes, qui passe après le climat et avant les récoltes
 * (§12.1). Chaque fléau a sa condition, hors de laquelle il ne tombe jamais,
 * sa chance et ses effets chiffrés. Les effets vont dans des champs que les
 * autres couches lisent (`mortsDeLAnnee`, `perteRichesse`, `malusRecolte`,
 * port et murailles) ; seuls les greniers emportés par une crue sont retirés
 * ici. Une ville n'est jamais ruinée ici : V3.2-189 la déclare désertée quand
 * sa population tombe.
 *
 * L'épidémie voyage par les liens, d'année en année : saine, malade (un ou
 * deux ans), immunisée (quinze ans). Elle s'écrit une fois, quand plus
 * aucune ville n'est malade.
 */

const tirage = Co.tirage;
const precipitationOf = Cl.precipitationOf;

/**
 * La saison de chaque fléau (§12.7) : le rattrapage à la saison (V3.2-201)
 * ne tirera que ceux de la saison qu'il traverse. Le pas annuel les tire tous.
 */
export const SAISON = { flood: "printemps", earthquake: "toute", fire: "ete", locusts: "ete", storm: "automne", epidemic: "toute" } as const;

/** Une chance annuelle `p` ramenée à `dt` année (§12.7). */
export function chanceSur(p: number, dt: number): number {
  return 1 - Math.pow(1 - p, dt);
}

/** Crue : une ville sur un fleuve, une année où la pluie de sa région dépasse +25 %. */
const CRUE_PLUIE = 0.25;
const CRUE_CHANCE = 0.3;
const CRUE_RESERVES = 0.7;
/** Séisme : une région sur 300 par an ; il frappe ses villes de plus de 800 m ou menacées par un volcan. */
const SEISME_CHANCES = 300;
const SEISME_ALTITUDE = 800;
const SEISME_MURAILLES = 10;
const SEISME_RICHESSE = 0.2;
/** Incendie : une ville de plus de 8 000 âmes, en sécheresse ou sous −20 % de pluie, une année sur 60. */
const INCENDIE_POPULATION = 8_000;
const INCENDIE_PLUIE = -0.2;
const INCENDIE_CHANCE = 1 / 60;
/** Sauterelles : une région sur 25, l'année qui suit une année pluvieuse ; seules ses villes chaudes et sèches perdent la récolte. */
const SAUTERELLES_CHANCES = 25;
const SAUTERELLES_PLUIE_AVANT = 0.15;
const SAUTERELLES_T = 18;
const SAUTERELLES_P = 45;
const SAUTERELLES_RECOLTE = 0.3;
/** Tempête : une ville côtière, une année sur 80 ; le port reste abîmé trois ans. */
const TEMPETE_CHANCE = 1 / 80;
const TEMPETE_PORT = 3;
/** Éruption : les 1 à 3 villes fondées les plus proches perdent 30 à 90 % de leur population. */
const ERUPTION_VILLES = 3;
/** Épidémie : née dans une ville de plus de 5 000 âmes ; malade un ou deux ans, immunisée quinze. */
const EPIDEMIE_POPULATION = 5_000;
export const EPIDEMIE_IMMUNITE = 15;
/** La chance de naissance d'une épidémie, par an et par grande ville, avant densité, famine et guerre (réglée à l'aperçu ; V5-64 : sur Anteau et sur dix cartes générées). */
const EPIDEMIE_NAISSANCE = 1 / 4_000;
/**
 * Ce qu'une épidémie tue dans une ville : de 10 % à `VIRULENCE_MIN + VIRULENCE_ECART`.
 * V4-232 : 40 % au plus emportaient à eux seuls la limite d'un tiers du monde en
 * un siècle (§12.8), quand la maladie suivait des famines.
 */
const VIRULENCE_MIN = 0.1;
const VIRULENCE_ECART = 0.15;
/** La contagion d'une ville à une voisine reliée, avant taille et distance. */
const CONTAGION_BASE = 5;
/**
 * Un lien de mer compte pour 1 500 km : le temps d'une traversée, un équipage
 * malade guérit, meurt, ou ne débarque pas. V5-64 : à 300 km, une maladie faisait
 * le tour de toutes les côtes d'une carte à beaucoup de ports.
 */
const EPIDEMIE_MER_KM = 1_500;
/** Une épidémie nomme ses vingt plus grandes villes. */
const EPIDEMIE_NOMMEES = 20;

/** Les rangs des tirages par ville (`tirage(graine, ville, rang)`) : un par fléau et par effet, pour ne rien décaler. */
const RANG = { crue: 0, crueMorts: 1, incendie: 2, incendieRichesse: 3, incendieMorts: 4, tempete: 5, tempeteMorts: 6, seismeMorts: 7, naissance: 8, virulence: 9, duree: 10, saisonNaissance: 11, saisonContagion: 12, contagion: 100 } as const;

/** V3.2-201 — l'indice de chaque saison (`faitJusqua` compte de là) : un fléau ponctuel est fait quand sa saison l'est. */
const SAISON_INDICE = { printemps: 0, ete: 1, automne: 2, hiver: 3 } as const;

/**
 * V3.2-201 — les tirages de l'année faits par région ou par volcan, dans
 * l'ordre exact où le pas annuel les tire (éruptions, séismes, sauterelles) :
 * le rattrapage d'une ville les rejoue sans les décaler, et le pas annuel les
 * lit ici.
 */
export interface TiragesDeRegion {
  /** Par éruption de l'année : les villes frappées et la part qui meurt. */
  eruptions: Array<Array<[number, number]>>;
  seismes: boolean[];
  sauterelles: boolean[];
}

export function tiragesDeRegion(state: WorldSimState, rng: SeededRng, monde: MondeSim): TiragesDeRegion {
  const eruptions: Array<Array<[number, number]>> = [];
  for (const v of state.climat.eruptionsDeLAnnee) {
    const frappees: Array<[number, number]> = [];
    const combien = 1 + rng.nextInt(ERUPTION_VILLES);
    for (const i of monde.volcans[v].villes) {
      if (frappees.length >= combien) break;
      if (!state.sites[i].founded) continue;
      frappees.push([i, 0.3 + 0.6 * Co.uniform(rng)]);
    }
    eruptions.push(frappees);
  }
  const seismes = monde.regionIds.map(() => rng.nextInt(SEISME_CHANCES) === 0);
  const sauterelles = monde.regionIds.map(() => rng.nextInt(SAUTERELLES_CHANCES) === 0);
  return { eruptions, seismes, sauterelles };
}

/**
 * V3.2-201 — range dans l'événement de région les villes que le rattrapage a
 * déjà frappées de ce fléau cette année, sans rejouer les morts (déjà ôtées) ;
 * les effets que la couche remet à zéro chaque année (récolte des sauterelles,
 * richesse d'un incendie) sont reportés.
 */
function frappesDuRattrapage(state: WorldSimState, kind: string, monde: MondeSim, travail: TravailCatastrophes): void {
  for (const [genre, i, part] of state.rattrapage?.frappes ?? []) {
    if (genre !== kind) continue;
    if (kind === "locusts") state.catastrophes.malusRecolte[i] = SAUTERELLES_RECOLTE;
    if (kind === "fire") perdreRichesse(state, i, part);
    else frapper(travail, monde, i, kind === "locusts" ? 0 : part);
  }
}

/**
 * V3.2-201 (spec §12.7) — une saison de fléaux pour la seule ville `i`, avec
 * les tirages du pas annuel (même ville, même année, même résultat) : la crue
 * au printemps, l'incendie et les sauterelles en été, la tempête en automne ;
 * l'épidémie à une saison tirée (contagion d'une voisine malade, ou
 * naissance). Les séismes et les éruptions restent au pas annuel. Ne touche
 * qu'à la ville (et au registre de l'épidémie qu'elle attrape) ; rend la part
 * de sa population qui meurt, que l'appelant ôte, et ses fléaux.
 */
export function catastrophesDeLaSaison(
  state: WorldSimState,
  year: number,
  saison: number,
  i: number,
  graine: number,
  regions: TiragesDeRegion,
  monde: MondeSim,
  emit: Emit,
): { morts: number; fleaux: Array<[string, number]> } {
  const c = state.climat;
  const k = state.catastrophes;
  const r = monde.region[i];
  const frappes = state.rattrapage!.frappes;
  const fleaux: Array<[string, number]> = [];
  let survivants = 1;
  const frapperIci = (genre: string, morts: number, force = morts) => {
    survivants *= 1 - morts;
    retenirFleau(state.fleaux[i], [year, genre, force]);
    fleaux.push([genre, force]);
  };

  if (saison === SAISON_INDICE[SAISON.flood] && conditions.crue(monde.riviere[i] === 1, precipitationOf(c, r)) && tirage(graine, i, RANG.crue) < chanceSur(CRUE_CHANCE, 1) * (1 + monde.boisPerdus[i])) {
    const morts = (0.01 + 0.04 * tirage(graine, i, RANG.crueMorts)) * effetDe(state, i, "catastrophe") * mortsSousGarde(state, i);
    state.recoltes.stock[i] *= CRUE_RESERVES;
    frapperIci("flood", morts);
    frappes.push(["flood", i, morts]);
  }
  if (saison === SAISON_INDICE[SAISON.fire]) {
    const secheresse = c.secheresseReste[r] > 0;
    if (conditions.incendie(state.population.pop[i], secheresse, precipitationOf(c, r)) && tirage(graine, i, RANG.incendie) < chanceSur(INCENDIE_CHANCE, 1)) {
      const richesse = 0.15 + 0.25 * tirage(graine, i, RANG.incendieRichesse);
      const morts = 0.02 * tirage(graine, i, RANG.incendieMorts);
      frapperIci("fire", morts, richesse);
      frappes.push(["fire", i, richesse]);
      const debut = c.secheresseDebut[r];
      const because = secheresse && debut !== null && !monde.regionSeule[r] ? [eventId("drought", debut, monde.regionIds[r])] : [];
      emit({ kind: "fire", year, siteId: monde.siteIds[i], deathShare: Math.round(morts * 1000) / 1000, wealthLoss: Math.round(richesse * 100) / 100 }, { kind: "secheresse", part: 1, because });
    }
  }
  if (saison === SAISON_INDICE[SAISON.locusts] && regions.sauterelles[r] && conditions.sauterelles(monde.T[i], monde.P[i], k.precPrecedente[r])) {
    k.malusRecolte[i] = SAUTERELLES_RECOLTE;
    frapperIci("locusts", 0, 1 - SAUTERELLES_RECOLTE);
    frappes.push(["locusts", i, 0]);
  }
  if (saison === SAISON_INDICE[SAISON.storm] && conditions.tempete(monde.cotiere[i] === 1) && tirage(graine, i, RANG.tempete) < chanceSur(TEMPETE_CHANCE, 1)) {
    const morts = (0.005 + 0.025 * tirage(graine, i, RANG.tempeteMorts)) * effetDe(state, i, "catastrophe") * mortsSousGarde(state, i);
    if (monde.port[i]) k.portAbimeJusqua[i] = year + TEMPETE_PORT - 1;
    frapperIci("storm", morts);
    frappes.push(["storm", i, morts]);
  }

  // L'épidémie, à sa saison tirée : une voisine reliée malade (telle que le dernier pas annuel l'a laissée), ou une naissance.
  const saine = k.maladeJusqua[i] === null && (k.immuniseJusqua[i] ?? -Infinity) < year;
  if (saine && saison === Math.floor(4 * tirage(graine, i, RANG.saisonContagion))) {
    const voisins = monde.voisins[i];
    for (let v = 0; v < voisins.length && k.maladeJusqua[i] === null; v++) {
      const j = voisins[v];
      if (k.maladeJusqua[j] === null || k.epidemieDe[j] < 0) continue;
      const km = monde.voisinsMer[i][v] ? EPIDEMIE_MER_KM : monde.voisinsKm[i][v];
      const guerre = enGuerre(state, state.sites[j].stateId, state.sites[i].stateId, year);
      // Le même tirage que le pas annuel pour la contagion de `j` vers `i`.
      if (tirage(graine, i, RANG.contagion + j) < chanceDeContagion(state.population.pop[j], state.population.pop[i], km, guerre) * effetDe(state, i, "contagion")) {
        frapperIci("epidemic", attraper(state, year, graine, i, k.epidemieDe[j]));
      }
    }
  }
  if (k.maladeJusqua[i] === null && (k.immuniseJusqua[i] ?? -Infinity) < year && saison === Math.floor(4 * tirage(graine, i, RANG.saisonNaissance)) && conditions.epidemie(state.population.pop[i])) {
    const enGuerreCetteAnnee = new Set<string>();
    etatsEnGuerre(state, year, enGuerreCetteAnnee);
    const densite = state.population.pop[i] / monde.capacite[i];
    const famine = state.recoltes.famineDebut[i] !== null ? 2 : 0;
    const stateId = state.sites[i].stateId;
    const guerre = stateId !== null && enGuerreCetteAnnee.has(stateId) ? 1 : 0;
    if (tirage(graine, i, RANG.naissance) < EPIDEMIE_NAISSANCE * densite * (1 + famine) * (1 + guerre)) {
      const cause = famine > 0 ? "famine" : guerre > 0 ? "guerre" : "densite";
      k.epidemies.push({ origine: i, debut: year, virulence: VIRULENCE_MIN + VIRULENCE_ECART * tirage(graine, i, RANG.virulence), villes: [], malades: 0, morts: 0, cause });
      frapperIci("epidemic", attraper(state, year, graine, i, k.epidemies.length - 1));
    }
  }
  return { morts: 1 - survivants, fleaux };
}

/** V4-220 — un fléau porté dans la ville que le rattrapage fait vivre : il naît là. Rend la part de la population qui meurt. */
export function porterUnFleau(state: WorldSimState, year: number, graine: number, i: number, f: { virulence: number; fait: string }): number {
  const k = state.catastrophes;
  k.epidemies.push({ origine: i, debut: year, virulence: f.virulence, villes: [], malades: 0, morts: 0, cause: "personnage", fait: f.fait });
  const morts = attraper(state, year, graine, i, k.epidemies.length - 1);
  retenirFleau(state.fleaux[i], [year, "epidemic", morts]);
  return morts;
}

/** Comme `infecter`, pour le rattrapage : rend la part qui meurt au lieu de l'ajouter aux morts de l'année. */
function attraper(state: WorldSimState, year: number, graine: number, i: number, e: number): number {
  const k = state.catastrophes;
  const epidemie = k.epidemies[e];
  if (!epidemie) return 0;
  k.maladeJusqua[i] = year + (tirage(graine, i, RANG.duree) < 0.5 ? 0 : 1);
  k.epidemieDe[i] = e;
  epidemie.villes.push(i);
  epidemie.malades += 1;
  // V4-36 : ce que la ville a appris des épidémies passées sauve une part de ses malades.
  const meurent = epidemie.virulence * effetDe(state, i, "virulence");
  epidemie.morts += state.population.pop[i] * meurent;
  return meurent;
}

type Emit = (event: HistoryEvent, cause?: Cause) => void;

/** Les conditions de chaque fléau, pures : un test « jamais hors condition » les vise. */
export const conditions = {
  crue: (riviere: boolean, pluieDeLaRegion: number) => riviere && pluieDeLaRegion > CRUE_PLUIE,
  seisme: (altitude: number, menaceVolcan: boolean) => altitude > SEISME_ALTITUDE || menaceVolcan,
  incendie: (population: number, secheresse: boolean, pluieDeLaRegion: number) => population > INCENDIE_POPULATION && (secheresse || pluieDeLaRegion < INCENDIE_PLUIE),
  sauterelles: (T: number, P: number, pluieAnneePassee: number) => T >= SAUTERELLES_T && P <= SAUTERELLES_P && pluieAnneePassee > SAUTERELLES_PLUIE_AVANT,
  tempete: (cotiere: boolean) => cotiere,
  epidemie: (population: number) => population > EPIDEMIE_POPULATION,
};

/** La chance qu'une ville malade contamine une voisine reliée, saine (lignes directrices). */
export function chanceDeContagion(popI: number, popJ: number, km: number, enGuerre: boolean): number {
  const taille = Math.min(1, Math.max(0.05, Math.sqrt(popI * popJ) / 10_000));
  return Math.min(0.95, (CONTAGION_BASE * taille) / (1 + km / 100) / (enGuerre ? 3 : 1));
}

/** Ce que la couche garde entre deux années sans le mettre dans l'état : des tableaux de travail. */
export interface TravailCatastrophes {
  fondee: Uint8Array;
  infecteeCetteAnnee: Uint8Array;
  /** Par région : les villes frappées cette année par le fléau en cours de traitement. */
  parRegion: number[][];
  parRegionMorts: Float64Array;
  /** Les États en guerre cette année. */
  enGuerre: Set<string>;
  /** V4-220 — les fléaux que la partie a portés dans une ville (indice), pour l'année en cours. */
  portes?: ReadonlyMap<number, { virulence: number; fait: string }>;
  /** V5-41 — la part des gens que la partie a tués d'un coup dans une ville (indice), pour l'année en cours. */
  desastres?: ReadonlyMap<number, number>;
}

export function travailCatastrophes(monde: MondeSim): TravailCatastrophes {
  const n = monde.siteIds.length;
  return { fondee: new Uint8Array(n), infecteeCetteAnnee: new Uint8Array(n), parRegion: monde.regionIds.map(() => []), parRegionMorts: new Float64Array(monde.regionIds.length), enGuerre: new Set() };
}

function tuer(state: WorldSimState, i: number, part: number): void {
  const m = state.catastrophes.mortsDeLAnnee;
  m[i] = 1 - (1 - m[i]) * (1 - part);
}

function perdreRichesse(state: WorldSimState, i: number, part: number): void {
  const r = state.catastrophes.perteRichesse;
  r[i] = 1 - (1 - r[i]) * (1 - part);
}

/** Écrit, par région et dans l'ordre des régions, les villes frappées d'un même fléau cette année. */
function ecrireParRegion(kind: "flood" | "earthquake" | "locusts" | "storm", year: number, monde: MondeSim, travail: TravailCatastrophes, emit: Emit, cause?: Cause): void {
  for (let r = 0; r < monde.regionIds.length; r++) {
    const villes = travail.parRegion[r];
    if (villes.length === 0) continue;
    emit(
      { kind, year, regionId: monde.regionIds[r], siteIds: villes.map((i) => monde.siteIds[i]).sort(), deathShare: Math.round(travail.parRegionMorts[r] * 1000) / 1000 },
      cause,
    );
    villes.length = 0;
    travail.parRegionMorts[r] = 0;
  }
}

function frapper(travail: TravailCatastrophes, monde: MondeSim, i: number, morts: number): void {
  const r = monde.region[i];
  travail.parRegion[r].push(i);
  travail.parRegionMorts[r] = Math.max(travail.parRegionMorts[r], morts);
}

function enGuerre(state: WorldSimState, a: string | null, b: string | null, year: number): boolean {
  return a !== null && b !== null && a !== b && overlaps(state, pairKey(a, b), year, year);
}

function ecrireEpidemie(state: WorldSimState, monde: MondeSim, e: EpidemieSim, fin: number | null, emit: Emit): void {
  const grandes = [...e.villes].sort((a, b) => state.population.pop[b] - state.population.pop[a] || a - b).slice(0, EPIDEMIE_NOMMEES);
  emit(
    {
      kind: "epidemic",
      year: e.debut,
      endYear: fin,
      originSiteId: monde.siteIds[e.origine],
      siteIds: grandes.map((i) => monde.siteIds[i]),
      siteCount: e.villes.length,
      deaths: Math.round(e.morts),
    },
    { kind: e.cause, because: e.fait === undefined ? [] : [e.fait] },
  );
}

export function stepCatastrophes(state: WorldSimState, year: number, rng: SeededRng, graine: number, monde: MondeSim, travail: TravailCatastrophes, emit: Emit): void {
  const c = state.climat;
  const k = state.catastrophes;
  const rec = state.recoltes;
  const { fondee } = travail;
  const n = monde.siteIds.length;
  for (let i = 0; i < n; i++) {
    fondee[i] = state.sites[i].founded ? 1 : 0;
    k.mortsDeLAnnee[i] = 0;
    k.perteRichesse[i] = 0;
    k.malusRecolte[i] = 1;
    travail.infecteeCetteAnnee[i] = 0;
  }

  for (const [i, part] of travail.desastres ?? []) if (fondee[i]) tuer(state, i, part);

  // V3.2-201 : les tirages par région et par volcan d'abord, dans l'ordre d'origine (le rattrapage les rejoue).
  const regions = tiragesDeRegion(state, rng, monde);

  // 1. Les éruptions tirées par le climat : les villes les plus proches sont dévastées.
  for (const frappees of regions.eruptions) {
    for (const [i, morts] of frappees) {
      tuer(state, i, morts);
      retenirFleau(state.fleaux[i], [year, "eruption", morts]);
    }
  }

  // 2. Les crues, au printemps : les villes d'un fleuve, une année très pluvieuse.
  for (let i = 0; i < n; i++) {
    if (!fondee[i] || !conditions.crue(monde.riviere[i] === 1, precipitationOf(c, monde.region[i])) || saisonsFaites(state, i, year) > SAISON_INDICE[SAISON.flood]) continue;
    // V4-40 : sans bois en amont, la crue vient plus souvent (jusqu'à deux fois).
    if (tirage(graine, i, RANG.crue) >= chanceSur(CRUE_CHANCE, 1) * (1 + monde.boisPerdus[i])) continue;
    const morts = (0.01 + 0.04 * tirage(graine, i, RANG.crueMorts)) * effetDe(state, i, "catastrophe") * mortsSousGarde(state, i);
    tuer(state, i, morts);
    rec.stock[i] *= CRUE_RESERVES;
    retenirFleau(state.fleaux[i], [year, "flood", morts]);
    frapper(travail, monde, i, morts);
  }
  frappesDuRattrapage(state, "flood", monde, travail);
  ecrireParRegion("flood", year, monde, travail, emit, { kind: "pluie", because: [] });

  // 3. Les séismes, tirés par région.
  for (let r = 0; r < monde.regionIds.length; r++) {
    if (!regions.seismes[r]) continue;
    for (const i of monde.regionVilles[r]) {
      if (!fondee[i] || !conditions.seisme(monde.altitude[i], monde.menaceVolcan[i] === 1)) continue;
      const morts = (0.02 + 0.08 * tirage(graine, i, RANG.seismeMorts)) * effetDe(state, i, "catastrophe") * mortsSousGarde(state, i);
      tuer(state, i, morts);
      perdreRichesse(state, i, SEISME_RICHESSE);
      k.muraillesAbattuesJusqua[i] = year + SEISME_MURAILLES - 1;
      retenirFleau(state.fleaux[i], [year, "earthquake", morts]);
      frapper(travail, monde, i, morts);
    }
  }
  ecrireParRegion("earthquake", year, monde, travail, emit);

  // 4. Les incendies, l'été : les grandes villes, quand il fait sec.
  for (let i = 0; i < n; i++) {
    const r = monde.region[i];
    const secheresse = c.secheresseReste[r] > 0;
    if (!fondee[i] || !conditions.incendie(state.population.pop[i], secheresse, precipitationOf(c, r)) || saisonsFaites(state, i, year) > SAISON_INDICE[SAISON.fire]) continue;
    if (tirage(graine, i, RANG.incendie) >= chanceSur(INCENDIE_CHANCE, 1)) continue;
    const richesse = 0.15 + 0.25 * tirage(graine, i, RANG.incendieRichesse);
    const morts = 0.02 * tirage(graine, i, RANG.incendieMorts);
    tuer(state, i, morts);
    perdreRichesse(state, i, richesse);
    retenirFleau(state.fleaux[i], [year, "fire", richesse]);
    const debut = c.secheresseDebut[r];
    const because = secheresse && debut !== null && !monde.regionSeule[r] ? [eventId("drought", debut, monde.regionIds[r])] : [];
    emit({ kind: "fire", year, siteId: monde.siteIds[i], deathShare: Math.round(morts * 1000) / 1000, wealthLoss: Math.round(richesse * 100) / 100 }, { kind: "secheresse", part: 1, because });
  }

  frappesDuRattrapage(state, "fire", monde, travail);

  // 5. Les sauterelles, l'été, tirées par région, l'année qui suit une année pluvieuse.
  for (let r = 0; r < monde.regionIds.length; r++) {
    if (!regions.sauterelles[r]) continue;
    for (const i of monde.regionVilles[r]) {
      if (!fondee[i] || saisonsFaites(state, i, year) > SAISON_INDICE[SAISON.locusts] || !conditions.sauterelles(monde.T[i], monde.P[i], k.precPrecedente[r])) continue;
      k.malusRecolte[i] = SAUTERELLES_RECOLTE;
      retenirFleau(state.fleaux[i], [year, "locusts", 1 - SAUTERELLES_RECOLTE]);
      frapper(travail, monde, i, 0);
    }
  }
  frappesDuRattrapage(state, "locusts", monde, travail);
  ecrireParRegion("locusts", year, monde, travail, emit);

  // 6. Les tempêtes, à l'automne ou l'hiver : les villes côtières.
  for (let i = 0; i < n; i++) {
    if (!fondee[i] || !conditions.tempete(monde.cotiere[i] === 1) || saisonsFaites(state, i, year) > SAISON_INDICE[SAISON.storm]) continue;
    if (tirage(graine, i, RANG.tempete) >= chanceSur(TEMPETE_CHANCE, 1)) continue;
    const morts = (0.005 + 0.025 * tirage(graine, i, RANG.tempeteMorts)) * effetDe(state, i, "catastrophe") * mortsSousGarde(state, i);
    tuer(state, i, morts);
    if (monde.port[i]) k.portAbimeJusqua[i] = year + TEMPETE_PORT - 1;
    retenirFleau(state.fleaux[i], [year, "storm", morts]);
    frapper(travail, monde, i, morts);
  }
  frappesDuRattrapage(state, "storm", monde, travail);
  ecrireParRegion("storm", year, monde, travail, emit);

  // 7. L'épidémie : les malades guérissent, la maladie voyage, une autre peut naître.
  stepEpidemies(state, year, graine, monde, travail, emit);

  for (let r = 0; r < monde.regionIds.length; r++) k.precPrecedente[r] = precipitationOf(c, r);
  // V3.2-201 : les fléaux du rattrapage sont rangés ; l'année suivante repart sans eux.
  if (state.rattrapage) state.rattrapage.frappes.length = 0;
}

function infecter(state: WorldSimState, year: number, graine: number, monde: MondeSim, travail: TravailCatastrophes, i: number, e: number): void {
  const k = state.catastrophes;
  const epidemie = k.epidemies[e];
  if (!epidemie) return;
  k.maladeJusqua[i] = year + (tirage(graine, i, RANG.duree) < 0.5 ? 0 : 1);
  k.epidemieDe[i] = e;
  travail.infecteeCetteAnnee[i] = 1;
  epidemie.villes.push(i);
  epidemie.malades += 1;
  const meurent = epidemie.virulence * effetDe(state, i, "virulence");
  epidemie.morts += state.population.pop[i] * meurent;
  tuer(state, i, meurent);
  retenirFleau(state.fleaux[i], [epidemie.debut, "epidemic", meurent]);
}

function stepEpidemies(state: WorldSimState, year: number, graine: number, monde: MondeSim, travail: TravailCatastrophes, emit: Emit): void {
  const k = state.catastrophes;
  const { fondee } = travail;
  const n = monde.siteIds.length;

  // Voyager : une ville malade l'an passé (ou encore malade) contamine ses voisines reliées, saines et non immunisées.
  for (let i = 0; i < n; i++) {
    const jusqua = k.maladeJusqua[i];
    if (jusqua === null || travail.infecteeCetteAnnee[i]) continue;
    const voisins = monde.voisins[i];
    for (let v = 0; v < voisins.length; v++) {
      const j = voisins[v];
      if (!fondee[j] || k.maladeJusqua[j] !== null || (k.immuniseJusqua[j] ?? -Infinity) >= year) continue;
      const km = monde.voisinsMer[i][v] ? EPIDEMIE_MER_KM : monde.voisinsKm[i][v];
      const guerre = enGuerre(state, state.sites[i].stateId, state.sites[j].stateId, year);
      if (tirage(graine, j, RANG.contagion + i) < chanceDeContagion(state.population.pop[i], state.population.pop[j], km, guerre) * effetDe(state, j, "contagion")) infecter(state, year, graine, monde, travail, j, k.epidemieDe[i]);
    }
  }

  // Guérir : un malade dont la maladie a fini l'an passé est immunisé quinze ans.
  for (let i = 0; i < n; i++) {
    const jusqua = k.maladeJusqua[i];
    if (jusqua === null || jusqua >= year) continue;
    k.maladeJusqua[i] = null;
    k.immuniseJusqua[i] = jusqua + EPIDEMIE_IMMUNITE;
    const epidemie = k.epidemies[k.epidemieDe[i]];
    if (epidemie) epidemie.malades -= 1;
    k.epidemieDe[i] = -1;
  }

  // Naître : dans une grande ville dense, plus souvent en famine ou en guerre.
  etatsEnGuerre(state, year, travail.enGuerre);
  for (let i = 0; i < n; i++) {
    if (!fondee[i] || !conditions.epidemie(state.population.pop[i]) || k.maladeJusqua[i] !== null || (k.immuniseJusqua[i] ?? -Infinity) >= year) continue;
    const densite = state.population.pop[i] / monde.capacite[i];
    const famine = state.recoltes.famineDebut[i] !== null ? 2 : 0;
    const stateId = state.sites[i].stateId;
    const guerre = stateId !== null && travail.enGuerre.has(stateId) ? 1 : 0;
    if (tirage(graine, i, RANG.naissance) >= EPIDEMIE_NAISSANCE * densite * (1 + famine) * (1 + guerre)) continue;
    const cause = famine > 0 ? "famine" : guerre > 0 ? "guerre" : "densite";
    k.epidemies.push({ origine: i, debut: year, virulence: VIRULENCE_MIN + VIRULENCE_ECART * tirage(graine, i, RANG.virulence), villes: [], malades: 0, morts: 0, cause });
    infecter(state, year, graine, monde, travail, i, k.epidemies.length - 1);
  }

  // V4-220 — les fléaux portés par le personnage : hors des tirages, dans une ville encore saine.
  for (const [i, f] of travail.portes ?? []) {
    if (!fondee[i] || k.maladeJusqua[i] !== null || (k.immuniseJusqua[i] ?? -Infinity) >= year) continue;
    k.epidemies.push({ origine: i, debut: year, virulence: f.virulence, villes: [], malades: 0, morts: 0, cause: "personnage", fait: f.fait });
    infecter(state, year, graine, monde, travail, i, k.epidemies.length - 1);
  }

  // Finir : une épidémie sans malade s'écrit.
  ecrireEpidemiesFinies(state, year, monde, emit);
}

function ecrireEpidemiesFinies(state: WorldSimState, year: number, monde: MondeSim, emit: Emit): void {
  const k = state.catastrophes;
  let vivantes = 0;
  for (const epidemie of k.epidemies) {
    if (epidemie.villes.length === 0) continue;
    if (epidemie.malades > 0) {
      vivantes += 1;
      continue;
    }
    // Les dernières villes ont guéri au début de l'année : la maladie a couru jusqu'à l'an passé.
    ecrireEpidemie(state, monde, epidemie, year - 1, emit);
    epidemie.villes = [];
  }
  // Plus rien ne court : on repart d'une liste vide (aucune ville ne renvoie plus à ces indices).
  if (vivantes === 0 && k.epidemies.length > 0) k.epidemies.length = 0;
}

/** À la fin de la simulation : les épidémies qui courent encore s'écrivent, sans fin. */
export function finishCatastrophes(state: WorldSimState, monde: MondeSim, emit: Emit): void {
  for (const e of state.catastrophes.epidemies) if (e.villes.length > 0) ecrireEpidemie(state, monde, e, null, emit);
}
