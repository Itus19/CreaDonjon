import { MORES_AXES, NB_AXES as NOMBRE_D_AXES } from "../../moeurs";
import { CLES_DE_TRACES } from "../../reponses";
import { ADMISE as FORME_ADMISE, admetUneFormeDure, FORMES_DE_SERVITUDE, interditTout, INTERDITE, PART_ASSERVIE_MAX as PART_MAX, RANG_DE_FORME, TOLEREE, type FormeDeServitude, type MarcheAuxCaptifs } from "../../servitude";
import type { AbstractWorld } from "../../world";
import { deriveSeed } from "../../seed";
import type { HistoryEvent } from "../simulate";
import { tirage } from "./couches";
import type { WorldSimState } from "./etat";
import { eventId, idOf, type Cause, type SimEvent } from "./journal";
import { misere } from "./garde";
import type { MondeSim } from "./monde";
import { melangerReligions } from "./religions";
import { oter } from "./reponses";
import { pille } from "./territoires";

/** Copiés ici, comme dans `reponses.ts` : lus des centaines de milliers de fois par histoire. */
const NB_AXES = NOMBRE_D_AXES;
const ADMISE = FORME_ADMISE;
const PART_ASSERVIE_MAX = PART_MAX;

/**
 * V4-219 (spec §13.6) — la couche de la servitude : qui est asservi, d'où
 * viennent les captifs, où on les vend, et ce qui y met fin.
 *
 * - **La loi** : chaque État admet, tolère ou interdit huit formes. Elle change
 *   par une réponse à une crise (§15), par les mœurs, ou par une guerre gagnée.
 * - **La part** : dans chaque ville, les gens tenus par une forme dure. Elle ne
 *   monte que par une entrée datée : une prise, un raid, la dette, la peine, une
 *   vente. Elle baisse par les morts, les affranchissements et les fuites.
 * - **La population se conserve** : qui arrive quelque part vient d'ailleurs.
 *
 * La couche passe après les violences : elle lit dans le journal de l'année les
 * villes cédées, les réponses et les paix. La révolte servile est jouée par la
 * couche des révoltes (`chanceDeRevolteServile`), un seul chemin pour toutes.
 *
 * Tirages : la graine de la couche (`tirage`). L'état se sérialise tel quel.
 */

/** Par où une ville a reçu ses derniers captifs, dans l'ordre des données gardées. */
export const ENTREES = ["depart", "prise", "raid", "dette", "peine", "vente"] as const;
export type Entree = (typeof ENTREES)[number];

export interface ServitudeSim {
  /** Par État, ce que sa loi fait de chaque forme (`FORMES_DE_SERVITUDE`) : 0 interdite, 1 tolérée, 2 admise. */
  formes: number[][];
  /** Par ville : la part tenue par une forme dure (0 à 0,5), et l'État d'où vient le plus grand nombre (−1 : d'ici). */
  asservis: number[];
  origine: number[];
  /** Par ville, la dernière entrée : son année (`null` : aucune), son genre (rang dans `ENTREES`) et l'événement du journal d'où elle vient. */
  entreeEn: (number | null)[];
  entree: number[];
  source: (string | null)[];
  /** L'année de cette source : passé une génération, c'est la misère de tous les ans qui remplit les fers. */
  sourceEn: (number | null)[];
  /** L'année de fondation que la couche a vue : une ville refondée repart sans captifs. */
  fondeeVue: (number | null)[];
}

/** La part d'une ville prise que le vainqueur emmène, là où sa loi l'admet ; la moitié s'il ferme les yeux. */
const PART_EMMENEE = 0.05;
/** Les pillards d'une ville voisine en prennent tant par an, à pleine force. */
const PART_DES_RAIDS = 0.005;
/**
 * Les gens qu'une bande enlève par an et par membre (V4-216), et la part d'une
 * ville qu'elle ne dépasse pas : elle prend sur les routes, pas dans les murs.
 */
const CAPTIFS_PAR_TETE = 0.1;
const PART_DES_BANDES_MAX = 0.002;
/**
 * La dette et la peine, par an et chacune, à misère pleine, là où la loi les
 * admet, et moitié moins là où elle ferme les yeux. Le point de départ de la spec était de 0,001 : sur Anteau, les fuites
 * vidaient alors les fers plus vite qu'ils ne se remplissaient (1,8 % de gens
 * tenus pour une cible de 5 à 30 %).
 */
const PART_DE_LA_MISERE = 0.005;
/**
 * Les morts et les affranchissements, par an. Là où l'on possède des gens, la
 * condition passe aux enfants : la part ne s'use qu'au rythme des
 * affranchissements. Là où tout est interdit, elle tombe en dix ans.
 */
const SORTIE = 0.02;
const SORTIE_HEREDITAIRE = 0.003;
const SORTIE_ABOLIE = 0.26;
/** Ce qui use ou remplit lentement passe tous les cinq ans, de cinq ans d'un coup, comme les échanges des migrations ; les lois et les prises, chaque année. */
const PAS_LENT = 5;
/** Par an et par lien ouvert vers une ville dont l'État interdit, au plus tant de liens (0,005 au départ : même remarque). */
const FUITE = 0.003;
const FUITE_LIENS_MAX = 3;
/** Une ville-marché revend par an cette part de ses captifs à ses voisines. */
const VENTE = 0.02;
/** Tant d'années après une prise, la misère de tous les ans devient ce qui remplit les fers. */
const MEMOIRE_D_UNE_PRISE = 30;
/** Sous cette part, il n'y a plus personne à compter. */
const PART_MIN = 0.001;
/** Au départ, là où l'on possède des gens : de 4 à 14 % de chaque ville. */
const DEPART: readonly [number, number] = [0.04, 0.1];
/** Une ville-marché : assez riche, et un port ou un carrefour. */
export const MARCHE_RICHESSE = 1.1;
export const MARCHE_LIENS = 3;
/** Les captifs d'une prise se partagent entre tant de marchés du vainqueur, les plus peuplés. */
const MARCHES_SERVIS = 4;
/** Des maîtres trop nombreux à craindre leurs gens : au-dessus de cette part moyenne, l'État vacille. */
const PART_QUI_PESE = 0.2;
const POIDS_SUR_LA_STABILITE = 0.05;
/** Un peuple emmené s'en souvient. */
const RANCUNE = 0.5;
/** L'édit d'abolition ruine des maîtres. */
const EDIT_STABILITE = 0.1;
/** La chance par an qu'une cour dont les mœurs s'y opposent abolisse, à liberté et entraide pleines ; ce qu'y ajoute l'idée venue d'ailleurs. */
const ABOLITION_MOEURS = 0.006;
const ABOLITION_IDEE = 0.003;
/** La chance qu'une guerre gagnée par un État endetté y ramène la servitude. */
const RETOUR = 0.08;
/** Un esclave rend la ville plus riche : le revenu gagne 0,3 × la part. */
const RENDEMENT = 0.3;

/** La révolte servile, par ville et par an, à part et instabilité pleines ; une famine la double. */
const REVOLTE = 0.0012;
/** Sous cette part, personne n'est assez nombreux pour se lever. */
const REVOLTE_PART_MIN = 0.02;

const CHATTEL = RANG_DE_FORME.chattel;
const CAPTIFS = RANG_DE_FORME.war_captives;
const PEINE = RANG_DE_FORME.penal_labour;
const DETTE = RANG_DE_FORME.debt_bondage;
const ABOLITION = CLES_DE_TRACES.indexOf("abolition");
/** Une ville libre n'a pas de prince pour en décider : on y ferme les yeux. */
const LOI_D_UNE_VILLE_LIBRE: readonly number[] = FORMES_DE_SERVITUDE.map(() => TOLEREE);

type Emit = (event: HistoryEvent, cause?: Cause) => void;

/** Comment les mœurs penchent contre chaque forme : un nombre positif éloigne de la forme quand la société tient à cet axe. */
const PENCHANT: Record<FormeDeServitude, Partial<Record<"liberte" | "entraide" | "piete" | "guerre", number>>> = {
  chattel: { liberte: 0.25, entraide: 0.2 },
  serfdom: { liberte: 0.4, entraide: 0.1 },
  debt_bondage: { entraide: 0.4, liberte: 0.2 },
  indenture: { entraide: 0.2 },
  penal_labour: { liberte: 0.25, entraide: 0.1 },
  corvee: { liberte: 0.3, entraide: -0.2 },
  war_captives: { guerre: -0.15, liberte: 0.2, entraide: 0.15 },
  temple_servitude: { piete: -0.4 },
};
const AXE = { piete: MORES_AXES.indexOf("piety"), liberte: MORES_AXES.indexOf("freedom"), entraide: MORES_AXES.indexOf("mutual_aid"), guerre: MORES_AXES.indexOf("warlike") } as const;
/** Les formes qui n'ont pas de milieu : une société les a, ou ne les a pas (une fois sur deux). */
const SANS_MILIEU: ReadonlySet<FormeDeServitude> = new Set<FormeDeServitude>(["serfdom", "corvee"]);
/** Ce qu'une forme dure s'écarte du penchant commun de sa société : qui possède des gens vend souvent aussi ses captifs. */
const ECART_DE_FORME = 0.08;

/**
 * La loi de départ d'une société, d'après la graine de son État et ses mœurs
 * (−1 à 1 par axe, vide sans mœurs) : sans mœurs, une forme dure est admise une
 * fois sur trois et tolérée une fois sur trois. Pur.
 */
export function loiDeDepart(graine: number, moeurs: readonly number[]): number[] {
  const commun = tirage(graine, 0, 0);
  return FORMES_DE_SERVITUDE.map((f, r) => {
    const dure = r === CHATTEL || r === CAPTIFS || r === PEINE;
    // Un tirage commun, déplacé de part et d'autre et replié sur [0, 1) : chaque forme garde une loi uniforme.
    const brut = dure ? commun + ECART_DE_FORME * tirage(graine, 1 + r, 0) : tirage(graine, 1 + r, 0);
    const contre = Object.entries(PENCHANT[f]).reduce((s, [axe, p]) => s + p * (moeurs[AXE[axe as keyof typeof AXE]] ?? 0), 0);
    const u = (brut % 1) + contre;
    if (SANS_MILIEU.has(f)) return u < 0.5 ? ADMISE : INTERDITE;
    return u < 1 / 3 ? ADMISE : u < 2 / 3 ? TOLEREE : INTERDITE;
  });
}

export interface TravailServitude {
  indiceDe: Map<string, number>;
  debutDuJournal: number;
  /** Le règlement final : la population de la carte se pose alors, plus personne ne change de ville. */
  reglement: number;
  /** Les villes-marchés d'un vainqueur (brouillon). */
  marches: number[];
  /** Par État : la population et les gens tenus (brouillon). */
  pop: Float64Array;
  tenus: Float64Array;
  /** Par État : 1 s'il interdit toute forme dure (brouillon). */
  interdit: Uint8Array;
  /** Par ville : 1 si elle vit (brouillon). */
  vivante: Uint8Array;
}

export const travailServitude = (monde: MondeSim): TravailServitude => ({ indiceDe: new Map(monde.siteIds.map((id, i) => [id, i])), debutDuJournal: 0, reglement: Infinity, marches: [], pop: new Float64Array(0), tenus: new Float64Array(0), interdit: new Uint8Array(0), vivante: new Uint8Array(monde.siteIds.length) });

/** La capitale du moment d'un État (−1 : aucune). */
function capitaleDe(state: WorldSimState, indiceDe: ReadonlyMap<string, number>, e: number): number {
  const s = state.states[e];
  return s === undefined ? -1 : (indiceDe.get(s.capitales[s.capitales.length - 1]?.[1] ?? s.capitalSiteId) ?? -1);
}

function loiDeLEtat(state: WorldSimState, seed: number, indiceDe: ReadonlyMap<string, number>, e: number): number[] {
  const c = capitaleDe(state, indiceDe, e);
  const m = state.moeurs && c >= 0 ? state.moeurs.villes.slice(c * NB_AXES, (c + 1) * NB_AXES) : [];
  return loiDeDepart(deriveSeed(seed, "history:servitude:loi", state.states[e].id), m);
}

export function servitudeInitiale(world: Pick<AbstractWorld, "seed">, monde: MondeSim, state: WorldSimState): ServitudeSim {
  const n = monde.siteIds.length;
  const indiceDe = new Map(monde.siteIds.map((id, i) => [id, i]));
  const formes = state.states.map((_, e) => loiDeLEtat(state, world.seed, indiceDe, e));
  const graine = deriveSeed(world.seed, "history:servitude:depart");
  const part = (i: number) => (state.sites[i].founded && statutIci(formes, state.politique.maitre[i], CHATTEL) === ADMISE ? DEPART[0] + DEPART[1] * tirage(graine, i, 0) : 0);
  return {
    formes,
    asservis: Array.from({ length: n }, (_, i) => part(i)),
    origine: new Array<number>(n).fill(-1),
    entreeEn: Array.from({ length: n }, () => null),
    entree: new Array<number>(n).fill(0),
    source: Array.from({ length: n }, () => null),
    sourceEn: Array.from({ length: n }, () => null),
    fondeeVue: [...state.population.fondeeEn],
  };
}

const statutIci = (formes: readonly (readonly number[])[], maitre: number, rang: number): number => (maitre < 0 ? LOI_D_UNE_VILLE_LIBRE : (formes[maitre] ?? LOI_D_UNE_VILLE_LIBRE))[rang];
/** La loi de la ville `i` : celle de l'État qui la tient. */
export const loiDeLaServitude = (state: WorldSimState, i: number): readonly number[] => state.servitude?.formes[state.politique.maitre[i]] ?? LOI_D_UNE_VILLE_LIBRE;

/** Ce que la part asservie fait au revenu de la ville : 1 sans personne (ou sans la couche). */
export function facteurDeServitude(state: WorldSimState, i: number): number {
  return state.servitude === undefined ? 1 : 1 + RENDEMENT * state.servitude.asservis[i];
}

/** La chance par an d'une révolte servile dans la ville `i` ; 0 quand personne n'est assez nombreux. */
export function chanceDeRevolteServile(state: WorldSimState, i: number): number {
  const a = state.servitude?.asservis[i] ?? 0;
  if (a < REVOLTE_PART_MIN || !state.sites[i].founded) return 0;
  const e = state.politique.maitre[i];
  const stabilite = e < 0 ? 0.5 : state.states[e].stabilite;
  return REVOLTE * a * (1 - stabilite) * (state.recoltes.famineDebut[i] !== null ? 2 : 1);
}

/** Pourquoi la ville `i` tient des gens : sa dernière entrée, et l'événement d'où elle vient. */
export function causeDeServitude(state: WorldSimState, i: number): Extract<Cause, { kind: "servitude" }> {
  const s = state.servitude!;
  const source = s.source[i];
  return { kind: "servitude", entree: ENTREES[s.entree[i]], depuis: s.sourceEn[i] ?? s.entreeEn[i], because: source === null ? [] : [source] };
}

/** Une ville où l'on vend des gens au grand jour : son État l'admet, elle est assez riche, et c'est un port ou un carrefour. */
export function marcheOuvert(state: WorldSimState, monde: MondeSim, i: number): boolean {
  const e = state.politique.maitre[i];
  if (state.servitude === undefined || e < 0 || !state.sites[i].founded || state.servitude.formes[e]?.[CHATTEL] !== ADMISE || state.economie.richesse[i] <= MARCHE_RICHESSE) return false;
  const voisins = monde.voisins[i];
  let liens = 0;
  for (let v = 0; v < voisins.length; v++) {
    if (!state.sites[voisins[v]].founded) continue;
    if (monde.voisinsMer[i][v] === 1) return true;
    liens += 1;
  }
  return liens >= MARCHE_LIENS;
}

/** Le marché de la ville `i` : ouvert, caché là où la loi ne l'admet pas mais où des captifs passent encore, ou aucun. */
export function marcheDe(state: WorldSimState, monde: MondeSim, i: number): MarcheAuxCaptifs {
  if (state.servitude === undefined || !state.sites[i].founded) return "none";
  if (marcheOuvert(state, monde, i)) return "open";
  if (loiDeLaServitude(state, i)[CHATTEL] === ADMISE) return "none";
  return monde.voisins[i].some((j) => marcheOuvert(state, monde, j)) || state.servitude.asservis[i] >= 0.01 ? "hidden" : "none";
}

/**
 * `gens` personnes passent de `i` à `j` avec leurs peuples et leurs cultes.
 * `d_ou` : qui part (tout le monde, ou les seuls asservis) ; `libres` : ce
 * qu'ils sont à l'arrivée. Rien ne se crée ni ne se perd.
 */
function emmener(state: WorldSimState, s: ServitudeSim, i: number, j: number, gens: number, dOu: "tous" | "asservis", libres: boolean): void {
  const p = state.population;
  const K = p.nbParts;
  const avant = p.pop[j];
  const depart = p.pop[i];
  melangerReligions(state, j, i, avant, gens);
  for (let k = 0; k < K; k++) p.parts[j * K + k] = (p.parts[j * K + k] * avant + p.parts[i * K + k] * gens) / (avant + gens);
  if (dOu === "asservis") s.asservis[i] = Math.max(0, (s.asservis[i] * depart - gens) / (depart - gens));
  s.asservis[j] = Math.min(PART_ASSERVIE_MAX, (s.asservis[j] * avant + (libres ? 0 : gens)) / (avant + gens));
  p.pop[i] = depart - gens;
  p.pop[j] = avant + gens;
}

function dater(s: ServitudeSim, j: number, year: number, entree: Entree, source: string | null, origine: number, sourceEn: number | null = source === null ? null : year): void {
  s.entreeEn[j] = year;
  s.entree[j] = ENTREES.indexOf(entree);
  s.source[j] = source;
  s.sourceEn[j] = sourceEn;
  s.origine[j] = origine;
}

/** Où un vainqueur vend ses captifs : ses villes-marchés les plus peuplées, sinon sa capitale. */
function marchesDe(state: WorldSimState, monde: MondeSim, t: TravailServitude, e: number, sauf: number): readonly number[] {
  t.marches.length = 0;
  for (let i = 0; i < monde.siteIds.length; i++) if (i !== sauf && state.politique.maitre[i] === e && marcheOuvert(state, monde, i)) t.marches.push(i);
  if (t.marches.length === 0) {
    const c = capitaleDe(state, t.indiceDe, e);
    if (c >= 0 && c !== sauf && state.sites[c].founded && state.politique.maitre[c] === e) t.marches.push(c);
  }
  t.marches.sort((a, b) => state.population.pop[b] - state.population.pop[a] || a - b);
  if (t.marches.length > MARCHES_SERVIS) t.marches.length = MARCHES_SERVIS;
  return t.marches;
}

/** Une ville cédée à la paix : le vainqueur emmène une part de ses gens, là où sa loi le veut bien. */
function prise(state: WorldSimState, s: ServitudeSim, year: number, monde: MondeSim, t: TravailServitude, e: Extract<SimEvent, { kind: "town_taken" }>): void {
  const i = t.indiceDe.get(e.siteId) ?? -1;
  const vainqueur = state.states.findIndex((x) => x.id === e.toStateId);
  const vaincu = state.states.findIndex((x) => x.id === e.fromStateId);
  if (i < 0 || vainqueur < 0 || !state.sites[i].founded) return;
  const statut = Math.max(statutIci(s.formes, vainqueur, CHATTEL), statutIci(s.formes, vainqueur, CAPTIFS));
  if (statut === INTERDITE) return;
  const marches = marchesDe(state, monde, t, vainqueur, i);
  if (marches.length === 0) return;
  const gens = (PART_EMMENEE * statut * state.population.pop[i]) / ADMISE;
  let total = 0;
  for (const j of marches) total += state.population.pop[j];
  const source = idOf(e);
  for (const j of marches) {
    const part = (gens * state.population.pop[j]) / total;
    emmener(state, s, i, j, part, "tous", false);
    dater(s, j, year, "prise", source, vaincu);
  }
  if (vaincu >= 0 && state.states[vaincu].founded) state.guerres.rancunes[vaincu].push({ contre: vainqueur, ville: i, poids: RANCUNE, source });
}

/** Un État abolit : ses formes dures deviennent interdites, et des maîtres ruinés le font vaciller. */
function abolir(state: WorldSimState, s: ServitudeSim, e: number, year: number, cause: Cause, emit: Emit): void {
  for (const r of [CHATTEL, CAPTIFS, PEINE]) s.formes[e][r] = INTERDITE;
  state.states[e].stabilite = Math.max(0, state.states[e].stabilite - EDIT_STABILITE);
  emit({ kind: "abolition", year, stateId: state.states[e].id }, cause);
}

/** Les lois changent : une réponse à une crise, les mœurs, ou une guerre gagnée. */
function lois(state: WorldSimState, s: ServitudeSim, year: number, graine: number, t: TravailServitude, journal: readonly SimEvent[], emit: Emit): void {
  const fin = journal.length;
  const rang = (id: string) => state.states.findIndex((x) => x.id === id);
  for (let q = t.debutDuJournal; q < fin; q++) {
    const e = journal[q];
    if (e.kind === "response" && e.stateId !== null && (e.trace === "debt_bondage" || e.trace === "debt_relief")) {
      const x = rang(e.stateId);
      if (x >= 0) s.formes[x][DETTE] = e.trace === "debt_bondage" ? ADMISE : INTERDITE;
    } else if (e.kind === "servile_revolt" && e.stateId !== null) {
      // La couche des réponses a déjà choisi : si la capitale a pris le parti de l'abolition cette année, la loi suit.
      const x = rang(e.stateId);
      const c = capitaleDe(state, t.indiceDe, x);
      if (x >= 0 && c >= 0 && !interditTout(s.formes[x]) && state.reponses?.traces[c].some((y) => y[0] === ABOLITION && y[2] === year && y[4] === 0)) abolir(state, s, x, year, { kind: "crise", because: [idOf(e)] }, emit);
    } else if (e.kind === "war_end" && e.winner !== null) {
      const x = rang(e.winner === "attackers" ? e.attackers[0] : e.defenders[0]);
      if (x < 0 || !state.states[x].founded || state.economie.tresor[x] >= 0 || !interditTout(s.formes[x]) || tirage(graine, 1_000_000 + x, 1) >= RETOUR) continue;
      s.formes[x][CHATTEL] = ADMISE;
      s.formes[x][CAPTIFS] = ADMISE;
      const c = capitaleDe(state, t.indiceDe, x);
      if (c >= 0) oter(state, c, "abolition");
      emit({ kind: "servitude_restored", year, stateId: e.winner === "attackers" ? e.attackers[0] : e.defenders[0] }, { kind: "dette", because: [idOf(e)] });
    }
  }
}

/** Une cour dont les mœurs s'y opposent finit par abolir, sans attendre qu'on se lève. */
function consciences(state: WorldSimState, s: ServitudeSim, year: number, graine: number, t: TravailServitude, emit: Emit): void {
  if (!state.moeurs) return;
  for (let e = 0; e < state.states.length; e++) {
    if (!state.states[e].founded || !admetUneFormeDure(s.formes[e])) continue;
    const c = capitaleDe(state, t.indiceDe, e);
    if (c < 0) continue;
    const contre = 0.5 * (state.moeurs.villes[c * NB_AXES + AXE.liberte] + state.moeurs.villes[c * NB_AXES + AXE.entraide]);
    if (contre <= 0.1) continue;
    const idee = state.reponses?.traces[c].find((x) => x[0] === ABOLITION);
    if (tirage(graine, 1_000_000 + e, 0) >= PAS_LENT * (ABOLITION_MOEURS * contre + (idee ? ABOLITION_IDEE : 0))) continue;
    abolir(state, s, e, year, { kind: "moeurs", idee: idee !== undefined, because: [] }, emit);
  }
}

/** Un État né cette année prend la loi de celui qu'il quitte ; sans lui, il tire la sienne. */
function assurerLesEtats(state: WorldSimState, s: ServitudeSim, seed: number, t: TravailServitude, journal: readonly SimEvent[]): void {
  while (s.formes.length < state.states.length) {
    const e = s.formes.length;
    let mere = -1;
    let fugitifs = false;
    for (let q = t.debutDuJournal; q < journal.length; q++) {
      const ne = journal[q];
      if (ne.kind === "state_birth" && ne.stateId === state.states[e].id && ne.fromStateId !== null) mere = state.states.findIndex((x) => x.id === ne.fromStateId);
      // V4-338 : l'État que fondent des fugitifs ne tient personne.
      if (ne.kind === "state_birth" && ne.stateId === state.states[e].id) fugitifs = journal.slice(t.debutDuJournal).some((x) => x.kind === "band" && x.band === "fugitifs" && x.end === "seigneur" && ne.cause !== undefined && "because" in ne.cause && ne.cause.because.includes(idOf(x)));
    }
    s.formes.push(fugitifs ? FORMES_DE_SERVITUDE.map(() => INTERDITE) : mere >= 0 && mere < e ? [...s.formes[mere]] : loiDeLEtat(state, seed, t.indiceDe, e));
  }
}

export function stepServitude(state: WorldSimState, year: number, graine: number, seed: number, monde: MondeSim, t: TravailServitude, journal: readonly SimEvent[], emit: Emit): void {
  const s = state.servitude;
  if (s === undefined) return;
  assurerLesEtats(state, s, seed, t, journal);
  const lente = (year - state.startYear) % PAS_LENT === 0;
  const fin = journal.length;
  lois(state, s, year, graine, t, journal, emit);
  if (lente) {
    consciences(state, s, year, graine, t, emit);
    vieillir(state, s, year, monde);
  }
  if (year < t.reglement) {
    for (let q = t.debutDuJournal; q < fin; q++) {
      const e = journal[q];
      if (e.kind === "town_taken") prise(state, s, year, monde, t, e);
    }
    if (lente) {
      enlever(state, s, year, monde);
      circuler(state, s, year, monde, t);
    }
  }
  if (lente) peser(state, s, t);
}

/** Cinq ans de plus : les villes refondées, les morts et les affranchis, puis la dette et la peine. */
function vieillir(state: WorldSimState, s: ServitudeSim, year: number, monde: MondeSim): void {
  const maitre = state.politique.maitre;
  const fondee = state.population.fondeeEn;
  const { asservis, fondeeVue, formes } = s;
  const reste = [1 - SORTIE, 1 - SORTIE_HEREDITAIRE, 1 - SORTIE_ABOLIE].map((r) => r ** PAS_LENT);
  for (let i = 0; i < monde.siteIds.length; i++) {
    if (!state.sites[i].founded || fondeeVue[i] !== fondee[i]) {
      fondeeVue[i] = fondee[i];
      asservis[i] = 0;
      s.origine[i] = -1;
      s.entreeEn[i] = null;
      s.entree[i] = 0;
      s.source[i] = null;
      s.sourceEn[i] = null;
      if (!state.sites[i].founded) continue;
    }
    const e = maitre[i];
    const loi = e < 0 ? LOI_D_UNE_VILLE_LIBRE : formes[e];
    const apres = asservis[i] * reste[loi[CHATTEL] === ADMISE ? 1 : loi[CHATTEL] + loi[CAPTIFS] + loi[PEINE] === 0 ? 2 : 0];
    asservis[i] = apres < PART_MIN ? 0 : apres;

    // La dette et la peine, là où la loi les admet : des gens d'ici.
    const voies = e < 0 ? 0 : (loi[DETTE] + loi[PEINE]) / ADMISE;
    if (voies === 0) continue;
    const m = misere(state, i);
    if (m <= 0) continue;
    const plus = PAS_LENT * PART_DE_LA_MISERE * voies * m * (1 - asservis[i]);
    if (asservis[i] === 0 && plus < PART_MIN) continue;
    asservis[i] = Math.min(PART_ASSERVIE_MAX, asservis[i] + plus);
    // Une prise récente se dit plutôt que la misère de tous les ans.
    if (s.source[i] === null || year - (s.sourceEn[i] ?? year) > MEMOIRE_D_UNE_PRISE) dater(s, i, year, loi[DETTE] >= loi[PEINE] ? "dette" : "peine", null, -1);
    else s.entreeEn[i] = year;
  }
}

/** Trop de gens tenus : l'État vacille. */
function peser(state: WorldSimState, s: ServitudeSim, t: TravailServitude): void {
  const S = state.states.length;
  const maitre = state.politique.maitre;
  const pop = state.population.pop;
  if (t.pop.length < S) {
    t.pop = new Float64Array(S);
    t.tenus = new Float64Array(S);
  }
  t.pop.fill(0);
  t.tenus.fill(0);
  for (let i = 0; i < maitre.length; i++) {
    const e = maitre[i];
    if (e < 0 || !state.sites[i].founded) continue;
    t.pop[e] += pop[i];
    t.tenus[e] += pop[i] * s.asservis[i];
  }
  for (let e = 0; e < S; e++) {
    const part = t.pop[e] > 0 ? t.tenus[e] / t.pop[e] : 0;
    if (part > PART_QUI_PESE) state.states[e].stabilite = Math.max(0, state.states[e].stabilite - PAS_LENT * POIDS_SUR_LA_STABILITE * part);
  }
}

const PILLAGE = CLES_DE_TRACES.indexOf("raiding");

function forceDuPillage(state: WorldSimState, i: number): number {
  const traces = state.reponses?.traces[i];
  if (traces !== undefined) for (let q = 0; q < traces.length; q++) if (traces[q][0] === PILLAGE) return traces[q][1];
  return 0;
}

/**
 * V4-216 — Les bandes enlèvent des gens autour des villes de leur territoire et
 * les vendent à la plus peuplée de celles où l'on en achète, au grand jour ou en
 * cachette. Personne à qui les vendre : elles se contentent du passage.
 */
function enlever(state: WorldSimState, s: ServitudeSim, year: number, monde: MondeSim): void {
  const pop = state.population.pop;
  for (const b of state.bandes ?? []) {
    // Les contrebandiers font passer des marchandises, les fugitifs sortent des fers : ils n'enlèvent personne.
    if (!pille(b) || b.genre === "contrebandiers" || b.genre === "fugitifs") continue;
    const villes = [b.origine, ...b.liens].filter((i) => state.sites[i].founded);
    let marche = -1;
    for (const i of villes) if ((acheteuse(state, s, i) || marcheDe(state, monde, i) !== "none") && (marche < 0 || pop[i] > pop[marche])) marche = i;
    if (marche < 0 || villes.length < 2) continue;
    const parVille = (PAS_LENT * CAPTIFS_PAR_TETE * b.effectif) / (villes.length - 1);
    let origine = -1;
    for (const i of villes) {
      if (i === marche) continue;
      emmener(state, s, i, marche, Math.min(parVille, PAS_LENT * PART_DES_BANDES_MAX * pop[i]), "tous", false);
      origine = state.politique.maitre[i];
    }
    // Une prise récente se dit plutôt que ce filet de gens.
    if (s.source[marche] === null || year - (s.sourceEn[marche] ?? year) > MEMOIRE_D_UNE_PRISE) dater(s, marche, year, "raid", eventId("band", b.naissance, monde.siteIds[b.origine]), origine);
    else s.entreeEn[marche] = year;
  }
}

/** Les raids d'une ville de pillards, les fuites vers les pays qui interdisent, les ventes d'une ville-marché. */
function circuler(state: WorldSimState, s: ServitudeSim, year: number, monde: MondeSim, t: TravailServitude): void {
  const n = monde.siteIds.length;
  if (t.interdit.length < s.formes.length) t.interdit = new Uint8Array(s.formes.length);
  for (let e = 0; e < s.formes.length; e++) t.interdit[e] = interditTout(s.formes[e]) ? 1 : 0;
  const { interdit, vivante } = t;
  const { asservis } = s;
  for (let i = 0; i < n; i++) vivante[i] = state.sites[i].founded ? 1 : 0;
  const maitre = state.politique.maitre;
  const pop = state.population.pop;
  for (let i = 0; i < n; i++) {
    if (vivante[i] === 0) continue;
    const e = maitre[i];
    const voisins = monde.voisins[i];
    const pillage = e >= 0 && interdit[e] === 1 ? 0 : forceDuPillage(state, i);
    if (pillage > 0) {
      for (let v = 0; v < voisins.length; v++) {
        const j = voisins[v];
        if (vivante[j] === 0 || (maitre[j] === e && e >= 0)) continue;
        emmener(state, s, j, i, PAS_LENT * PART_DES_RAIDS * pillage * pop[j], "tous", false);
        dater(s, i, year, "raid", null, maitre[j]);
      }
    }
    if (asservis[i] < PART_MIN) continue;

    let liens = 0;
    for (let v = 0; v < voisins.length && liens < FUITE_LIENS_MAX; v++) {
      const j = voisins[v];
      const f = maitre[j];
      if (f < 0 || f === e || vivante[j] === 0 || interdit[f] === 0) continue;
      liens += 1;
      emmener(state, s, i, j, PAS_LENT * FUITE * asservis[i] * pop[i], "asservis", true);
    }
    if (!marcheOuvert(state, monde, i)) continue;
    let acheteuses = 0;
    for (let v = 0; v < voisins.length; v++) if (acheteuse(state, s, voisins[v])) acheteuses += pop[voisins[v]];
    if (acheteuses === 0) continue;
    const vendus = PAS_LENT * VENTE * asservis[i] * pop[i];
    for (let v = 0; v < voisins.length; v++) {
      const j = voisins[v];
      if (!acheteuse(state, s, j)) continue;
      const avant = asservis[j];
      emmener(state, s, i, j, (vendus * pop[j]) / (acheteuses + vendus), "asservis", false);
      if (asservis[j] > avant) dater(s, j, year, "vente", s.source[i], s.origine[i], s.sourceEn[i]);
    }
  }
}

function acheteuse(state: WorldSimState, s: ServitudeSim, j: number): boolean {
  const e = state.politique.maitre[j];
  return e >= 0 && state.sites[j].founded && s.formes[e][CHATTEL] === ADMISE;
}

export { FORMES_DE_SERVITUDE, FORMES_DURES } from "../../servitude";
