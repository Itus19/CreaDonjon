import { duCercle, quiFonde, type QuiDecide } from "./decideurs";
import { ANS_SANS_LE_POSTE } from "../../depense";
import { partDesRefugies, posteEteint } from "./coffres";
import { MORES_AXES, NB_AXES as NOMBRE_D_AXES } from "../../moeurs";
import { CLES_DE_TRACES, type CleDeTrace } from "../../reponses";
import { maisonPermise, primesPourUneMaison } from "../../guilde";
import { CLASSES, classesDe, CLES_D_INSTITUTIONS, enCentiemes, INSTITUTIONS, INSTITUTIONS_MAX, ORIGINES_D_INSTITUTION, tensionDesClasses, type CleDInstitution, type FinDInstitution, type SocietePresente, type StatutDeGuilde } from "../../societe";
import type { HistoryEvent } from "../simulate";
import { tirage } from "./couches";
import type { WorldSimState } from "./etat";
import { morceleDe } from "./foyers";
import { eventId, idOf, type Cause, type SimEvent } from "./journal";
import { misere } from "./garde";
import type { MondeSim } from "./monde";
import { grandsDonjonsDe, vitDUnGrandDonjon } from "./grandsDonjons";
import { evenementDeBande, pille } from "./territoires";

/** Copié ici, comme dans `servitude.ts` : lu des centaines de milliers de fois par histoire. */
const NB_AXES = NOMBRE_D_AXES;

/**
 * V4-39 (spec §27) — la couche de la société. Les classes d'une ville ne se
 * gardent pas : elles se recalculent de ce qui les fait (`classesDeLaVille`).
 * Les institutions, elles, ont une vie : elles naissent d'une réponse à une
 * crise, ou d'un terreau (la richesse, la foi, le commerce), prennent du poids
 * tant que quelque chose les porte, et finissent pour une cause écrite au journal.
 *
 * La couche passe après la servitude : elle lit dans le journal de l'année les
 * réponses et les villes prises. Tirages : la graine de la couche.
 */

/** `[rang au catalogue, force (0 à 1), année, rang de l'origine]`. */
export type InstitutionSim = [number, number, number, number];
export interface SocieteSim {
  villes: InstitutionSim[][];
  /** V4-352 — par ville, l'année de la dernière bande chassée de ses routes (`null` : jamais) ; absent là où le monde n'a pas de maison d'aventure. */
  primes?: (number | null)[];
  /** V4-352 — les États qui ont chassé la guilde, et quand : `[État, année]`. */
  chassees?: [number, number][];
  /** V4-355 — les villes dont la maison a fermé parce que le pouvoir l'a interdite : il en reste un panneau sous le manteau, tant qu'il l'interdit. */
  sousLeManteau?: number[];
}

/** Tout ce qui est lent passe tous les cinq ans, d'un coup. */
const PAS_LENT = 5;
/** Une crise fonde l'institution qu'elle appelle, deux fois sur trois. */
const PAR_LA_CRISE = 0.65;
/** La chance par an de naître d'un terreau réuni. */
const PAR_LE_TERREAU = 0.004;
/** Née, elle pèse un peu ; portée, elle grandit d'un centième par an ; sans rien qui la porte, elle s'use ; la misère va trois fois plus vite. */
const FORCE_NEE = 0.4;
const CROIT = 0.01;
const S_USE = 0.0065;
const MISERE_QUI_RUINE = 0.6;
const OUBLI = 0.1;
/** Une loi contraire de l'État : la chance par an que le prince la dissolve. */
const DISSOLUTION = 0.02;
/** Une ville prise : ses institutions perdent tant ; une faible n'y survit pas. */
const PRISE = 0.35;

const RANG = Object.fromEntries(CLES_D_INSTITUTIONS.map((k, r) => [k, r])) as Record<CleDInstitution, number>;
const DEFS = CLES_D_INSTITUTIONS.map((k) => INSTITUTIONS[k]);
const rangsDeTraces = (cles: readonly string[]) => cles.map((k) => (CLES_DE_TRACES as readonly string[]).indexOf(k));
const PORTEUSES = DEFS.map((d) => rangsDeTraces(d.traces));
const CONTRAIRES = DEFS.map((d) => rangsDeTraces(d.contraires));
/** Ce qu'une trace fait à une institution, à plat (`rang × nombre de traces + trace`) : 1 la porte, 2 s'y oppose. */
const NB_TRACES = CLES_DE_TRACES.length;
const RAPPORT = Uint8Array.from({ length: DEFS.length * NB_TRACES }, (_, k) => {
  const r = Math.floor(k / NB_TRACES);
  return PORTEUSES[r].includes(k % NB_TRACES) ? 1 : CONTRAIRES[r].includes(k % NB_TRACES) ? 2 : 0;
});
const AXE_DU_TERREAU = DEFS.map((d) => (d.terreau?.moeurs === undefined ? -1 : MORES_AXES.indexOf(d.terreau.moeurs[0])));
const A_TERREAU = DEFS.flatMap((d, r) => (d.terreau === undefined ? [] : [r]));
const EFFET = {
  richesse: DEFS.map((d) => (d.effets.richesse ?? 1) - 1),
  savoirs: DEFS.map((d) => (d.effets.savoirs ?? 1) - 1),
  credit: DEFS.map((d) => (d.effets.credit ?? 1) - 1),
  revolte: DEFS.map((d) => (d.effets.revolte ?? 1) - 1),
} as const;
const PIETE = MORES_AXES.indexOf("piety");
const GUERRE = MORES_AXES.indexOf("warlike");
const ARMEE = CLES_DE_TRACES.indexOf("standing_army");
const ENCLOSURE = CLES_DE_TRACES.indexOf("enclosure");
export const PART_DES_ENCLOS = 0.05;
/** Ce qu'une guerre en cours met de soldats dans une ville, une armée de métier, un ordre militaire. */
const GARNISON_DE_GUERRE = 0.35;
const GARNISON_DE_METIER = 0.45;
const GARNISON_D_ORDRE = 0.4;
/** Un port vaut un carrefour ; à tant de liens ouverts, on est au plein. */
const LIENS_PLEINS = 5;
const PORT = 0.4;
/** Ce que la tension des classes ajoute, au plus, à la chance d'une révolte. */
const TENSION = 0.8;
/** Le rang d'une origine. */
const DE_CRISE = ORIGINES_D_INSTITUTION.indexOf("crisis");
const DE_RICHESSE = ORIGINES_D_INSTITUTION.indexOf("wealth");
const DE_COUTUME = ORIGINES_D_INSTITUTION.indexOf("custom");
const DES_PRIMES = ORIGINES_D_INSTITUTION.indexOf("bounty");

/** V4-352 (specs/societes.md §11.2) — la maison d'aventure : ce que la ville garde d'une bande chassée, ou d'une bande qui dure. */
const MAISON = RANG.adventurers_hall;
const MEMOIRE_DES_PRIMES = 20;
const BANDE_QUI_DURE = 10;
/** La chance que le panneau reste, une fois la condition réunie ; deux fois moindre là où un ordre militaire tient déjà les routes. */
const LE_PANNEAU_RESTE = 0.5;
const ORDRE_FORT = 0.5;
const PAR_PRIME = 0.1;
/** Sans menace, elle perd un vingtième par décennie : deux générations de paix la ferment. */
const S_USE_EN_PAIX = 0.005;

type Emit = (event: HistoryEvent, cause?: Cause) => void;

/** V4-352 — ce que la guilde et les pouvoirs font aux maisons (`guilde.ts`) : l'État d'ici l'interdit ; une guilde qui a de l'ouvrage ailleurs la fait vivre. */
export interface GuildeDeLAnnee {
  interdite(ville: number): boolean;
  tenue(ville: number): boolean;
}

export interface TravailSociete {
  indiceDe: Map<string, number>;
  debutDuJournal: number;
  /** V4-344 — les savoirs qu'une institution chassée emporte (`reponses.ts`) ; présent au seul réglage `savoirs` vivant. */
  savoirsQuiPartent?: (state: WorldSimState, i: number, institution: CleDInstitution) => ((year: number, emit: Emit, because: readonly string[]) => void) | null;
}
/** Ces fins-là chassent les gens ; les autres (la misère, l'oubli) les laissent sur place. */
const FINS_QUI_CHASSENT: ReadonlySet<FinDInstitution> = new Set(["power", "conquest"]);
export const travailSociete = (monde: MondeSim): TravailSociete => ({ indiceDe: new Map(monde.siteIds.map((id, i) => [id, i])), debutDuJournal: 0 });
export const societeInitiale = (monde: MondeSim): SocieteSim => ({ villes: monde.siteIds.map(() => []) });

/** V4-333 (§5.6) : la guilde répartit, elle n'enrichit pas ; là où le travail se lit, son effet sur la richesse, contesté, vaut zéro. */
const GUILDES = new Set([RANG.merchant_guild, RANG.craft_guilds]);

/** Ce que les institutions de la ville `i` font à un effet : 1 sans personne (ou sans la couche). `sansLesGuildes` : le réglage `travail` vivant. */
export function effetDesInstitutions(state: WorldSimState, i: number, effet: keyof typeof EFFET, sansLesGuildes = false): number {
  const liste = state.societe?.villes[i];
  let f = 1;
  if (liste !== undefined) for (let q = 0; q < liste.length; q++) if (!(sansLesGuildes && GUILDES.has(liste[q][0]))) f *= 1 + EFFET[effet][liste[q][0]] * liste[q][1];
  return f;
}

export function forceDe(state: WorldSimState, i: number, cle: CleDInstitution): number {
  const liste = state.societe?.villes[i];
  if (liste !== undefined) for (let q = 0; q < liste.length; q++) if (liste[q][0] === RANG[cle]) return liste[q][1];
  return 0;
}

/** Le commerce qui passe par la ville `i`, de 0 à 1 : ses liens ouverts, et la mer. */
export function commerceDe(state: WorldSimState, monde: MondeSim, i: number): number {
  const voisins = monde.voisins[i];
  let liens = 0;
  let mer = false;
  for (let v = 0; v < voisins.length; v++) {
    if (!state.sites[voisins[v]].founded) continue;
    if (monde.voisinsMer[i][v] === 1) mer = true;
    liens += 1;
  }
  return Math.min(1, liens / LIENS_PLEINS + (mer ? PORT : 0));
}

const A_L_ECART = CLASSES.indexOf("outcasts");
/** Les classes de la ville `i`, recalculées de son état (somme 1). */
export function classesDeLaVille(state: WorldSimState, monde: MondeSim, i: number, enGuerre: boolean): number[] {
  const axe = (a: number) => state.moeurs?.villes[i * NB_AXES + a] ?? 0;
  let armee = 0;
  for (const x of state.reponses?.traces[i] ?? []) if (x[0] === ARMEE) armee = x[1];
  const classes = classesDe({
    richesse: state.economie.richesse[i],
    misere: misere(state, i),
    piete: axe(PIETE),
    guerriere: axe(GUERRE),
    commerce: commerceDe(state, monde, i),
    garnison: (enGuerre ? GARNISON_DE_GUERRE : 0) + GARNISON_DE_METIER * armee + GARNISON_D_ORDRE * forceDe(state, i, "military_order"),
    guildes: forceDe(state, i, "merchant_guild"),
    clerge: forceDe(state, i, "temple_order"),
    asservis: state.servitude?.asservis[i] ?? 0,
  });
  // V4-341 : des gens chassés de chez eux vivent dix ans à l'écart, quoi qu'on y soit par ailleurs.
  const chasses = partDesRefugies(state, i);
  if (chasses > 0) for (let k = 0; k < classes.length; k++) classes[k] = classes[k]! * (1 - chasses) + (k === A_L_ECART ? chasses : 0);
  // V4-330 : des domaines partagés trop de fois, et qui possédait travaille.
  const perdu = classes[0]! * morceleDe(state, i);
  if (perdu > 0) {
    classes[0]! -= perdu;
    classes[1]! += perdu;
  }
  // V4-333 (§5.7) : l'enclosure jette à l'écart ceux qui vivaient du bois et de la pâture (choix maison : un vingtième des gens).
  if (monde.travail === "alive" && (state.reponses?.traces[i] ?? []).some((x) => x[0] === ENCLOSURE)) {
    const chasses = Math.min(PART_DES_ENCLOS, classes[1]!);
    classes[1]! -= chasses;
    classes[4]! += chasses;
  }
  return classes;
}

/** Ce que la société de la ville `i` fait à la chance d'une révolte : la tension de ses classes, et ses institutions. */
export function facteurDeSociete(state: WorldSimState, monde: MondeSim, i: number, enGuerre: boolean): number {
  if (state.societe === undefined) return 1;
  return (1 + TENSION * tensionDesClasses(classesDeLaVille(state, monde, i, enGuerre))) * effetDesInstitutions(state, i, "revolte");
}

/** Fonde une institution, si la ville ne l'a pas : au-delà du plafond, il n'y a pas la place. */
function fonder(state: WorldSimState, s: SocieteSim, i: number, rang: number, year: number, origine: number, siteId: string, cause: Cause, emit: Emit, qui: QuiDecide): void {
  const liste = s.villes[i];
  const deja = liste.find((x) => x[0] === rang);
  if (deja) {
    // Une nouvelle crise du même genre la remet au centre de la ville.
    deja[1] = Math.min(1, deja[1] + FORCE_NEE / 2);
    return;
  }
  if (liste.length >= INSTITUTIONS_MAX) return;
  liste.push([rang, FORCE_NEE, year, origine]);
  emit({ kind: "institution_founded", year, siteId, institution: CLES_D_INSTITUTIONS[rang], origin: ORIGINES_D_INSTITUTION[origine] }, { ...cause, ...qui.signer() });
}

/** Le terreau de l'institution `r` est-il réuni dans la ville `i` ? Déjà née, il lui en faut moins (`marge` sous 1). */
function porte(state: WorldSimState, monde: MondeSim, i: number, r: number, marge: number): boolean {
  const d = DEFS[r].terreau;
  if (d === undefined || state.population.pop[i] < d.population * marge || state.economie.richesse[i] < d.richesse * marge) return false;
  if (d.moeurs !== undefined && (state.moeurs?.villes[i * NB_AXES + AXE_DU_TERREAU[r]] ?? 0) < d.moeurs[1] * marge) return false;
  return d.commerce === undefined || commerceDe(state, monde, i) >= d.commerce * marge;
}

/**
 * V4-352 — Les maisons d'aventure de l'année. Une bande chassée est une prime
 * payée : la seconde en vingt ans laisse un panneau, les suivantes le
 * renforcent. Une bande installée depuis dix ans le fait naître aussi.
 */
function stepMaisons(state: WorldSimState, s: SocieteSim, year: number, graine: number, monde: MondeSim, t: TravailSociete, journal: readonly SimEvent[], emit: Emit, guilde?: GuildeDeLAnnee): void {
  const primes = (s.primes ??= monde.siteIds.map(() => null));
  const naitre = (i: number, because: string) => {
    if (guilde?.interdite(i)) return;
    const chance = LE_PANNEAU_RESTE * (forceDe(state, i, "military_order") >= ORDRE_FORT ? 0.5 : 1);
    const qui = quiFonde(state, monde, i, CLES_D_INSTITUTIONS[MAISON], year);
    if (qui.veut(chance, tirage(graine, i, 60))) fonder(state, s, i, MAISON, year, DES_PRIMES, monde.siteIds[i], { kind: "institution", facteur: "bounty", because: [because] }, emit, qui);
  };
  const fin = journal.length;
  for (let q = t.debutDuJournal; q < fin; q++) {
    const e = journal[q];
    if (e.kind !== "band" || e.end !== "detruite") continue;
    for (const id of [e.siteId, ...e.linkedSiteIds]) {
      const i = t.indiceDe.get(id) ?? -1;
      if (i < 0 || !state.sites[i].founded) continue;
      const avant = primes[i];
      primes[i] = year;
      const deja = s.villes[i].find((x) => x[0] === MAISON);
      if (deja) deja[1] = Math.min(1, deja[1] + PAR_PRIME);
      else if (primesPourUneMaison(monde.guilde) === 1 || (avant !== null && year - avant <= MEMOIRE_DES_PRIMES)) naitre(i, idOf(e));
    }
  }
  if ((year - state.startYear) % PAS_LENT !== 0) return;
  for (const b of state.bandes ?? []) {
    if (!pille(b) || year - b.naissance < BANDE_QUI_DURE) continue;
    // Sa ville d'origine seulement : c'est elle que la bande n'a pas quittée ; ses voisines attendent d'en avoir chassé deux.
    const i = b.origine;
    if (state.sites[i].founded && !s.villes[i].some((x) => x[0] === MAISON)) naitre(i, idOf(evenementDeBande(b, monde, null, null)));
  }
  // V4-360 : un grand donjon est une prime qui ne finit pas.
  for (const g of grandsDonjonsDe(state, monde)) if (year - g.depuis >= BANDE_QUI_DURE && !s.villes[g.ville].some((x) => x[0] === MAISON)) naitre(g.ville, g.source);
}

/** Une bande vit encore sur les routes de la ville `i`, ou un grand donjon s'ouvre à sa porte (V4-360) : sa maison a de quoi faire. */
export const menacee = (state: WorldSimState, i: number): boolean => vitDUnGrandDonjon(state, i) || (state.bandes ?? []).some((b) => pille(b) && (b.origine === i || b.liens.includes(i)));

export function stepSociete(state: WorldSimState, year: number, graine: number, monde: MondeSim, t: TravailSociete, journal: readonly SimEvent[], emit: Emit, guilde?: GuildeDeLAnnee): void {
  const s = state.societe;
  if (s === undefined) return;
  const n = monde.siteIds.length;
  const finir = (i: number, x: InstitutionSim, reason: FinDInstitution, because: string[], law: CleDeTrace | null = null) => {
    const partent = FINS_QUI_CHASSENT.has(reason) ? t.savoirsQuiPartent?.(state, i, CLES_D_INSTITUTIONS[x[0]]) : null;
    s.villes[i].splice(s.villes[i].indexOf(x), 1);
    const fin = { kind: "institution_ended" as const, year, siteId: monde.siteIds[i], institution: CLES_D_INSTITUTIONS[x[0]], since: x[2], reason, law };
    emit(fin, { kind: "institution", facteur: reason, because });
    partent?.(year, emit, [idOf(fin)]);
  };

  // 1. Une ville morte emporte les siennes.
  for (let i = 0; i < n; i++) {
    if (s.villes[i].length === 0 || state.sites[i].founded) continue;
    const ruine = state.population.ruinee[i];
    for (const x of [...s.villes[i]]) finir(i, x, "ruin", ruine === null ? [] : [eventId("ruin", ruine, monde.siteIds[i])]);
  }

  // 2. Ce que l'année a écrit : les réponses aux crises fondent, les conquêtes ébranlent.
  const fin = journal.length;
  for (let q = t.debutDuJournal; q < fin; q++) {
    const e = journal[q];
    if (e.kind === "response") {
      const trace = (CLES_DE_TRACES as readonly string[]).indexOf(e.trace);
      // Une loi du royaume s'installe dans sa capitale, nommée la première ; ailleurs, chaque ville fonde la sienne.
      for (const id of e.stateId === null ? e.siteIds : e.siteIds.slice(0, 1)) {
        const i = t.indiceDe.get(id) ?? -1;
        if (i < 0 || !state.sites[i].founded) continue;
        for (let r = 0; r < DEFS.length; r++) {
          if (!PORTEUSES[r].includes(trace)) continue;
          const u = tirage(graine, i, r);
          if (!duCercle(monde, state.politique.maitre[i]) && u >= PAR_LA_CRISE * (monde.personnes ? 2 : 1)) continue;
          // V4-268 : qui gouverne la ville la fonde plus ou moins volontiers.
          const qui = quiFonde(state, monde, i, CLES_D_INSTITUTIONS[r], year);
          if (qui.veut(PAR_LA_CRISE, u)) fonder(state, s, i, r, year, DE_CRISE, id, { kind: "crise", because: [idOf(e)] }, emit, qui);
        }
      }
    } else if (e.kind === "town_taken") {
      const i = t.indiceDe.get(e.siteId) ?? -1;
      if (i < 0) continue;
      for (const x of [...s.villes[i]]) {
        x[1] -= PRISE;
        if (x[1] < OUBLI) finir(i, x, "conquest", [idOf(e)]);
      }
    }
  }

  const maisons = maisonPermise(monde.guilde);
  if (maisons) stepMaisons(state, s, year, graine, monde, t, journal, emit, guilde);

  // 3. Tous les cinq ans : elles grandissent, s'usent, finissent, et d'autres naissent d'un terreau.
  if ((year - state.startYear) % PAS_LENT !== 0) return;
  for (let i = 0; i < n; i++) {
    if (!state.sites[i].founded) continue;
    const liste = s.villes[i];
    const miserable = liste.length > 0 && misere(state, i) > MISERE_QUI_RUINE;
    const traces = state.reponses?.traces[i];
    for (let q = liste.length - 1; q >= 0; q--) {
      const x = liste[q];
      const r = x[0];
      if (r === MAISON) {
        // V4-352 : baissé, le réglage ne supprime rien ; la maison attend, et personne ne la voit.
        if (!maisons) continue;
        // Tant qu'une bande rôde, l'ouvrage la porte ; une guilde qui travaille ailleurs la tient ouverte.
        if (miserable) x[1] -= PAS_LENT * 3 * S_USE;
        else if (menacee(state, i)) x[1] = Math.min(1, x[1] + PAS_LENT * CROIT);
        else if (!guilde?.tenue(i)) x[1] -= PAS_LENT * S_USE_EN_PAIX;
        if (x[1] < OUBLI) finir(i, x, miserable ? "misery" : "neglect", []);
        continue;
      }
      let vive = false;
      /** La loi du royaume qui s'y oppose, s'il y en a une. */
      let contre = -1;
      if (traces !== undefined) {
        for (let y = 0; y < traces.length; y++) {
          const f = RAPPORT[r * NB_TRACES + traces[y][0]];
          if (f === 1) vive = true;
          else if (f === 2) contre = traces[y][0];
        }
      }
      // V4-341 : dix ans sans un sou du pouvoir ferment une maison de secours.
      if (r === RANG.relief_house && posteEteint(state, state.politique.maitre[i]!, "granaries") && year - x[2] >= ANS_SANS_LE_POSTE) {
        finir(i, x, "unpaid", []);
        continue;
      }
      if (contre >= 0 && tirage(graine, i, 20 + r) < PAS_LENT * DISSOLUTION) {
        finir(i, x, "power", [], CLES_DE_TRACES[contre]);
        continue;
      }
      if (!vive && !miserable) vive = porte(state, monde, i, r, 0.75);
      x[1] = Math.min(1, x[1] + PAS_LENT * (miserable ? -3 * S_USE : vive ? CROIT : -S_USE));
      if (x[1] < OUBLI) finir(i, x, miserable ? "misery" : "neglect", []);
    }
    if (liste.length >= INSTITUTIONS_MAX) continue;
    // Un seul tirage par ville : il dit si l'une d'elles pourrait naître, et laquelle.
    const brut = tirage(graine, i, 40) / (PAS_LENT * PAR_LE_TERREAU);
    if (brut >= A_TERREAU.length * (monde.personnes ? 2 : 1)) continue;
    const qui = quiFonde(state, monde, i, "terreau", year);
    const u = brut / qui.facteur;
    if (u >= A_TERREAU.length) continue;
    const r = A_TERREAU[Math.floor(u)];
    if (!porte(state, monde, i, r, 1) || liste.some((x) => x[0] === r)) continue;
    const coutume = DEFS[r].terreau!.moeurs !== undefined;
    fonder(state, s, i, r, year, coutume ? DE_COUTUME : DE_RICHESSE, monde.siteIds[i], { kind: "institution", facteur: coutume ? "custom" : "wealth", because: [] }, emit, qui);
  }
}

/** La société de la ville `i` au présent ; la plus forte institution d'abord. */
export function societeDeLaVille(state: WorldSimState, monde: MondeSim, i: number, enGuerre: boolean, statut?: StatutDeGuilde): SocietePresente {
  return {
    classes: enCentiemes(classesDeLaVille(state, monde, i, enGuerre)),
    institutions: (state.societe?.villes[i] ?? [])
      .filter((x) => x[0] !== MAISON || maisonPermise(monde.guilde))
      .sort((a, b) => b[1] - a[1] || a[0] - b[0])
      .map(([r, force, since, origine]) => ({ key: CLES_D_INSTITUTIONS[r], since, force: Math.max(1, Math.round(10 * force)), origin: ORIGINES_D_INSTITUTION[origine], ...(r === MAISON && statut ? { status: statut } : {}) })),
  };
}

