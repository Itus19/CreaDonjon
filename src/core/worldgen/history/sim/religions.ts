import { quiPreche } from "./decideurs";
import type { AbstractWorld } from "../../world";
import { CLES_D_ECARTS, ECARTS, MOTIFS_DE_COURANT, nommerLeCourant, tirerLesEcarts, type EcartDef, type MotifDeCourant } from "../../courants";
import { ecartsHerites, faitsDesFois } from "../../doctrine";
import { graviteSelonLesMoeurs, jugerUneFoi, penchantDeLaFoi, type JugementDeFoi, type PenchantDeFoi } from "../../foiJugee";
import type { ActeDeFoi } from "../../../rules/foi";
import { MORES_AXES, NB_AXES, type MoresAxis } from "../../moeurs";
import { NB_INTIMES } from "../../intime";
import { NB_NOUVELLES_VALEURS } from "../../valeurs";
import { climatsDesPeuples } from "./lignees";
import { CLES_DE_TRACES, type CleDeTrace } from "../../reponses";
import type { HistoryEvent } from "../simulate";
import { tirage } from "./couches";
import { eventId, idOf, type Cause, type SimEvent } from "./journal";
import type { MondeSim } from "./monde";
import { guerresDUneAnnee, type StateSim, type WorldSimState } from "./etat";
import { centresDesReligions, cheminsVers } from "./pelerinages";

/**
 * V3.2-199 (spec §5.8), V4-52 (spec §25) — la couche des religions : par
 * ville, des parts de courants (comme les parts de peuples, V3.2-189) ; par
 * État, le courant de sa capitale.
 *
 * - **Un arbre** : un courant a une mère ; sa famille est la religion au bout
 *   de la chaîne (`racine`). La carte donne la famille de chaque ville, jamais
 *   ses courants : c'est la famille que la convergence remet en tête.
 * - **Diffusion** : les migrants emportent leur foi (`melangerReligions`) ; une
 *   ville glisse vers la foi de son maître, plus ou moins vite et plus ou
 *   moins loin selon ce que les deux fois pensent l'une de l'autre
 *   (`rapportDesFois`) ; une religion organisée gagne le long des liens,
 *   d'autant moins qu'elle est déjà grande ou divisée.
 * - **Naissance, réunion, fin** : `stepCourants`, une couche à part en fin
 *   d'année, qui lit ce que toutes les autres ont écrit.
 *
 * Tirages : la graine de la couche pour l'année (`tirage`), jamais celle
 * d'une autre couche. Tout est en tableaux : l'état se sérialise tel quel.
 */

/** Au plus tant de courants nés au long de l'histoire (le nombre de cases par ville en dépend). */
export const COURANTS_MAX = 48;
/** Une histoire qui commence n'en ouvre que tant ; le reste vient avec les siècles. */
const COURANTS_AU_DEPART = 8;
/** Glissement annuel d'une ville vers la religion de son maître ; triple si l'État est instable. */
export const GLISSEMENT = 0.01;
export const GLISSEMENT_INSTABLE = 0.03;
/** Sous cette stabilité, un État « réprime » (spec §5.6). */
export const STABILITE_REPRESSIVE = 0.3;
/** Une religion organisée gagne tant par an dans les villes reliées où elle est minoritaire. */
export const PROSELYTISME = 0.005;
/** V4-215 — un pèlerinage fait gagner tant par an à sa religion, dans les villes de son chemin. */
export const PELERINAGE = 0.001;
/** Compté tous les tant d'ans, d'autant d'années d'un coup : suivre chaque chemin coûte, et rien ne presse. */
const PAS_DES_PELERINS = 25;
/** Une ville presque toute acquise ne gagne plus rien des pèlerins. */
const PRESQUE_TOUTE = 0.999;
/** La guerre qui peut diviser une religion dure depuis au moins tant d'années. */
export const GUERRE_DU_SCHISME = 5;
/** Le glissement et le prosélytisme se font tous les tant d'ans, d'autant d'années d'un coup. */
export const PAS_LENT = 5;
/** Dans la fenêtre de convergence, la famille de la carte reprend tant de l'écart chaque année, jusqu'à cette part de la ville au moins. */
const RELIGION_PAS = 0.15;
const PART_DE_LA_CARTE = 0.6;

/** La chance de naître, par an et par occasion, avant ce que la taille de la foi y change. */
export const CHANCES: Readonly<Record<MotifDeCourant, number>> = { guerre: 0.06, chute: 0.3, pouvoir: 0.05, peuple: 0.12, crise: 0.03, exode: 0.012, moeurs: 0.004 };
/** La plus grande chose que la taille d'une foi puisse y changer. */
const DIVISION_MAX = 4;
/** Un écart de mœurs entre deux cours de même foi, à partir duquel elles ne prient plus de la même façon. */
const ECART_DES_COURS = 0.15;
/** Ce qu'un courant prend à sa mère dans les villes où il naît : tout un royaume le suit, ou une moitié des fidèles. */
const PART_DU_ROYAUME = 0.75;
const PART_DES_FIDELES = 0.55;
/** Un peuple qui n'est pas celui de la cour garde ses prières : elle le gagne moins vite, et jamais tout entier sans le persécuter. */
const AUTRE_PEUPLE = 0.4;
const AUTRE_PEUPLE_PLAFOND = 0.65;
/** Un courant jeune a la ferveur : pendant tant d'années, il gagne tant par an sur les siens (sa famille, jamais une autre foi) dans les villes voisines, jusqu'à la moitié de la ville. */
const FERVEUR_ANNEES = 200;
const FERVEUR = 0.006;
const FERVEUR_PLAFOND = 0.5;

/** Le bilan des courants se fait tous les vingt-cinq ans. */
const PAS_DU_BILAN = 25;
/** Un courant sous cette part des fidèles du monde s'éteint. */
const EXTINCTION = 0.0003;
/** Et il n'en naît pas là où trop peu de gens le suivraient. */
const FIDELES_AU_DEPART = 0.0015;
/** Un vieux courant qui ne pèse plus grand-chose dans sa famille peut rentrer dans sa religion mère. */
const REUNION_AGE = 120;
const REUNION_PART = 0.1;
const REUNION_CHANCE = 0.12;
/** Un courant qui a tenu longtemps, a un trône et vit loin de sa mère finit par ne plus s'en réclamer. */
const RUPTURE_AGE = 300;
const RUPTURE_PART = 0.25;
const RUPTURE_CHANCE = 0.04;

/** Les traces d'une crise qui remuent la foi. */
const TRACES_DE_LA_FOI: ReadonlySet<CleDeTrace> = new Set(["penance_cult", "new_cult", "inquisition", "lost_faith", "rain_sacrifice"]);
const [AXE_OUVERTURE, AXE_PIETE] = [MORES_AXES.indexOf("openness"), MORES_AXES.indexOf("piety")];
const [RANG_PAIX, RANG_TRIBUNAL, RANG_LOIS] = (["religious_peace", "inquisition", "persecution"] as const).map((c) => CLES_DE_TRACES.indexOf(c)) as [number, number, number];

/** Ce qu'une foi pense d'une autre, du plus doux au plus dur ; ce que cela change au glissement, et la part que la foi du trône finit par prendre. */
export const RAPPORTS = ["entente", "mepris", "persecution"] as const;
export type RapportDesFois = (typeof RAPPORTS)[number];
const PRESSION: Readonly<Record<RapportDesFois, { vitesse: number; plafond: number }>> = {
  entente: { vitesse: 0.3, plafond: 0.6 },
  mepris: { vitesse: 1, plafond: 0.85 },
  persecution: { vitesse: 3, plafond: 0.97 },
};

export interface ReligionsSim {
  /** Les religions de la carte, puis les courants nés depuis ; la dernière case de chaque ville (`capacite − 1`) : aucune religion connue. */
  ids: string[];
  noms: string[];
  /** La religion mère d'un courant (indice), −1 pour une religion de la carte. */
  parent: number[];
  /** V4-52 — la famille (indice de la religion au bout de la chaîne) ; un courant devenu une religion à part est sa propre famille. */
  racine: number[];
  /** V4-52 — les écarts d'un courant avec sa mère (rangs dans `ECARTS`), et ce qui l'a fait naître (rang dans `MOTIFS_DE_COURANT`, −1 : la carte). */
  ecarts: number[][];
  motif: number[];
  naissance: (number | null)[];
  mort: (number | null)[];
  organisee: number[];
  /** Le nombre de cases par ville : religions de la carte, courants possibles, « aucune ». */
  capacite: number;
  /** Les parts, à plat : `capacite` par ville, somme 1. */
  parts: number[];
  /** Le courant d'État (indice, −1 : aucun), par État : celui qui domine sa capitale. */
  religionDEtat: number[];
  /** V5-80 — ce que chaque foi demande (`foiJugee.ts`), par indice ; absent au réglage « simple ». */
  penchants?: PenchantDeFoi[];
  /** V5-80 — les fois qu'un État s'est mis à pourchasser pour leurs rites : `[État, foi, année]`, une fois chacune. */
  proscrites?: [number, number, number][];
}

/** Ce que la couche garde d'une année à l'autre sans le sérialiser. */
export interface TravailReligions {
  /** Les parts arrivées avec les migrants de l'année, par ville (`migrer`). */
  arrivees: Float64Array;
  indiceDe: Map<string, number>;
  /** La religion de la carte de chaque ville (indice), −1 : aucune ou hors carte. */
  carte: Int32Array;
  /** V4-215 — le centre de chaque religion d'après la carte (indice de ville), −1 : inconnu. */
  centres: Int32Array;
  /** Le début de la fenêtre de convergence (`Infinity` après le présent). */
  convergence: number;
  /** Le nom de chaque ville, pour nommer un courant (« Rite de … »). */
  nomDe: Map<string, string>;
  /** Le début de l'année dans le journal, comme pour les réponses. */
  debutDuJournal: number;
  /** V4-233 — les courants de la ville d'où l'on part (`partirReligion`). */
  partis: Int32Array;
  partsDesPartis: Float64Array;
  nbPartis: number;
  /** V5-80 — ce que demande la foi d'indice `k` ; `null` au réglage « simple ». */
  penchantDe: ((k: number) => PenchantDeFoi) | null;
  /** Les chances de naître (les constantes ; un test peut les forcer). */
  chances: Record<MotifDeCourant, number>;
}

type Emit = (event: HistoryEvent, cause?: Cause) => void;

/** Les religions au départ de l'histoire : chaque ville prend celle de sa cellule ; sans religions sur la carte, rien. */
export function religionsInitiales(world: AbstractWorld, monde: MondeSim, nbEtats: number): ReligionsSim | undefined {
  const carte = world.religions ?? [];
  if (carte.length === 0) return undefined;
  const capacite = carte.length + COURANTS_MAX + 1;
  const indice = new Map(carte.map((r, k) => [r.id, k]));
  const religionDe = new Map([...world.sites, ...(world.freeSites ?? [])].map((s) => [s.id, s.religionId]));
  const parts = new Array<number>(monde.siteIds.length * capacite).fill(0);
  monde.siteIds.forEach((id, i) => {
    const r = religionDe.get(id);
    parts[i * capacite + (r !== undefined ? (indice.get(r) ?? capacite - 1) : capacite - 1)] = 1;
  });
  return {
    ids: carte.map((r) => r.id),
    noms: carte.map((r) => r.name),
    parent: carte.map(() => -1),
    racine: carte.map((_, k) => k),
    ecarts: carte.map(() => []),
    motif: carte.map(() => -1),
    naissance: carte.map(() => null),
    mort: carte.map(() => null),
    organisee: carte.map((r) => (r.kind === "organized" ? 1 : 0)),
    capacite,
    parts,
    religionDEtat: new Array<number>(nbEtats).fill(-1),
  };
}

/** Un état d'avant V4-52 n'a ni familles ni écarts : ses branches rejoignent la famille de leur mère. */
function completer(r: ReligionsSim): void {
  const ancien: Partial<ReligionsSim> = r;
  if (ancien.racine !== undefined) return;
  r.racine = [];
  r.parent.forEach((p, k) => r.racine.push(p < 0 ? k : r.racine[p]));
  r.ecarts = r.ids.map(() => []);
  r.motif = r.ids.map(() => -1);
}

/**
 * V5-80 — ce que demande une foi, lu de ce qui ne change jamais chez elle : sa
 * forme, ses dieux et ses écarts. Les valeurs de ses fidèles, qui suivent
 * l'histoire, n'y comptent pas : une foi n'est pas jugée sur les mœurs de la ville.
 */
function lecteurDePenchants(world: AbstractWorld, monde: MondeSim, r: ReligionsSim): (k: number) => PenchantDeFoi {
  const climats = climatsDesPeuples(monde);
  const peuples = new Map(monde.peupleIds.map((id, k) => [id, climats[k] ?? null]));
  const lignee = (k: number): number[][] => (r.parent[k] < 0 ? [] : [...lignee(r.parent[k]), r.ecarts[r.parent[k]]]);
  const premiere = (k: number): number => (r.parent[k] < 0 ? k : premiere(r.parent[k]));
  return (k) => {
    const [faits] = faitsDesFois({ graine: monde.graine, religions: world.religions ?? [], peuples, langues: new Map(), monde: [], fois: [{ id: r.ids[k], racine: r.ids[premiere(k)], born: null, inherited: ecartsHerites(lignee(k), r.ecarts[k]), villes: [] }] });
    return penchantDeLaFoi({ faits: faits!, ways: r.ecarts[k].map((x) => CLES_D_ECARTS[x]!) });
  };
}

export function travailReligions(world: AbstractWorld, monde: MondeSim, state: WorldSimState): TravailReligions {
  const r = state.religions;
  if (r) completer(r);
  const juge = world.fois === "alive";
  const penchantDe = r && juge ? lecteurDePenchants(world, monde, r) : null;
  if (r && penchantDe) {
    r.penchants = r.ids.map((_, k) => penchantDe(k));
    r.proscrites ??= [];
  } else if (r) {
    delete r.penchants;
    delete r.proscrites;
  }
  const C = r?.capacite ?? 1;
  const indice = new Map((r?.ids ?? []).map((id, k) => [id, k]));
  const religionDe = new Map(world.sites.map((s) => [s.id, s.religionId]));
  return {
    arrivees: new Float64Array(r ? monde.siteIds.length * C : 0),
    partis: new Int32Array(C),
    partsDesPartis: new Float64Array(C),
    nbPartis: 0,
    indiceDe: new Map(monde.siteIds.map((id, i) => [id, i])),
    carte: Int32Array.from(monde.siteIds, (id, i) => {
      if (monde.horsCarte[i]) return -1;
      const rid = religionDe.get(id);
      return rid === undefined ? -1 : (indice.get(rid) ?? -1);
    }),
    centres: Int32Array.from(world.religions ?? [], (rel) => (rel.centerSiteId === null ? -1 : monde.siteIds.indexOf(rel.centerSiteId))),
    penchantDe,
    convergence: Infinity,
    debutDuJournal: 0,
    chances: { ...CHANCES },
    nomDe: new Map([...world.sites, ...(world.freeSites ?? [])].map((s) => [s.id, s.name])),
  };
}

const sommes = new Float64Array(1_000);
const touchees = new Int32Array(1_000);
/** Les cases non vides de la dernière ville lue par `famillePremiere`, dans l'ordre, et leur nombre : `religionPremiere` ne relit qu'elles (V4-233). */
const suivies = new Int32Array(1_000);
let nbSuivies = 0;

/** La famille première d'une ville (l'indice de sa religion mère), −1 si elle n'a aucune foi connue. */
export function famillePremiere(r: ReligionsSim, i: number): number {
  const { parts, racine } = r;
  const base = i * r.capacite;
  const L = r.ids.length;
  // Une ville ne suit que quelques courants : on ne remet à zéro et on ne compare que leurs familles (V4-233).
  let nb = 0;
  let vues = 0;
  for (let k = 0; k < L; k++) {
    const v = parts[base + k];
    if (v <= 0) continue;
    suivies[vues++] = k;
    const f = racine[k];
    if (sommes[f] === 0) touchees[nb++] = f;
    sommes[f] += v;
  }
  let best = -1;
  let max = 0;
  for (let q = 0; q < nb; q++) {
    const f = touchees[q];
    if (sommes[f] > max || (sommes[f] === max && f < best)) {
      best = f;
      max = sommes[f];
    }
    sommes[f] = 0;
  }
  nbSuivies = vues;
  return best >= 0 && max > parts[base + r.capacite - 1] ? best : -1;
}

/** Le courant premier d'une ville : le plus suivi de sa famille première (indice), −1 si elle n'en a aucun de connu. */
export function religionPremiere(r: ReligionsSim, i: number): number {
  const famille = famillePremiere(r, i);
  if (famille < 0) return -1;
  const { parts, racine } = r;
  const base = i * r.capacite;
  let best = famille;
  let max = parts[base + famille];
  // Une case vide ne dépasse jamais la meilleure : les seules cases suivies suffisent.
  for (let q = 0; q < nbSuivies; q++) {
    const k = suivies[q];
    if (parts[base + k] > max && racine[k] === famille) {
      best = k;
      max = parts[base + k];
    }
  }
  return best;
}

/** Les écarts qui se contredisent entre deux courants. */
export function contradictions(r: ReligionsSim, a: number, b: number): number {
  let n = 0;
  for (const x of r.ecarts[a]) {
    const oppose = (ECARTS[CLES_D_ECARTS[x]] as EcartDef).oppose;
    if (oppose !== undefined && r.ecarts[b].some((y) => CLES_D_ECARTS[y] === oppose)) n += 1;
  }
  return n;
}

/** Ce qu'une société fait d'une foi qui n'est pas la sienne (pur) : ses mœurs, la parenté des deux fois, ce qui les oppose, et sa loi (1 : la paix des cultes, −1 : un tribunal ou des lois d'exception). */
export function rapportDe(p: { memeFamille: boolean; contradictions: number; ouverture: number; piete: number; loi: number; /** V5-80 : ce que ce lieu pense de ses rites. */ rites?: number }): RapportDesFois {
  const doux = p.ouverture - 0.7 * p.piete + (p.memeFamille ? 0.25 : 0) - 0.25 * p.contradictions + 0.8 * p.loi + (p.rites ?? 0);
  return doux >= 0.3 ? "entente" : doux <= -0.45 ? "persecution" : "mepris";
}

export function capitaleDe(state: WorldSimState, t: Pick<TravailReligions, "indiceDe">, e: number): number {
  const s = state.states[e];
  return t.indiceDe.get(s.capitales[s.capitales.length - 1]?.[1] ?? s.capitalSiteId) ?? -1;
}

/** V5-80 — ce que la cour de la ville `cap` pense des rites de la foi `k` ; `null` au réglage « simple ». */
export function jugementDeLaCour(state: WorldSimState, cap: number, k: number): JugementDeFoi | null {
  const p = state.religions?.penchants?.[k];
  const m = state.moeurs;
  if (!p || !m || cap < 0) return null;
  // Les vingt-huit valeurs, dans l'ordre de `VALEURS` : les six mœurs, les quatre de l'intime, puis les dix-huit des coutumes vivantes.
  const valeur = (v: number): number =>
    v < NB_AXES ? m.villes[cap * NB_AXES + v]! : v < NB_AXES + NB_INTIMES ? (m.intimes?.[cap * NB_INTIMES + v - NB_AXES] ?? 0) : (m.valeurs?.[cap * NB_NOUVELLES_VALEURS + v - NB_AXES - NB_INTIMES] ?? 0);
  return jugerUneFoi(p, { valeur, gravite: graviteSelonLesMoeurs((a) => m.villes[cap * NB_AXES + MORES_AXES.indexOf(a)]!) });
}

/** Le rapport d'un État (son courant, sa cour dans la ville `cap`, sa loi) à un autre courant. `sansLesRites` (V5-80) : ce qu'il serait sans juger ce que cette foi demande. */
export function rapportDesFois(state: WorldSimState, cap: number, e: number, k: number, sansLesRites = false): RapportDesFois {
  const r = state.religions!;
  const k0 = r.religionDEtat[e] ?? -1;
  if (k0 < 0 || k < 0 || k === k0 || cap < 0) return "entente";
  const traces = state.reponses?.traces[cap] ?? [];
  const a = (rang: number) => traces.some((x) => x[0] === rang);
  const m = state.moeurs?.villes;
  return rapportDe({
    memeFamille: r.racine[k] === r.racine[k0],
    contradictions: contradictions(r, k0, k),
    ouverture: m?.[cap * NB_AXES + AXE_OUVERTURE] ?? 0,
    piete: m?.[cap * NB_AXES + AXE_PIETE] ?? 0,
    loi: a(RANG_PAIX) ? 1 : a(RANG_TRIBUNAL) || a(RANG_LOIS) ? -1 : 0,
    rites: sansLesRites ? 0 : (jugementDeLaCour(state, cap, k)?.note ?? 0),
  });
}

/**
 * V4-233 — la case après `k` : les religions nées, puis la case « aucune ».
 * Les cases des courants à venir restent à zéro, inutile de les mêler.
 */
function suivante(r: ReligionsSim, k: number): number {
  return k + 1 === r.ids.length ? r.capacite - 1 : k + 1;
}

/**
 * Les migrants emportent leur religion, comme leurs peuples : les parts de
 * `vers` deviennent la moyenne de `vers` (poids `poidsVers`) et de `depuis`
 * (poids `poidsDepuis`). Sans religions, rien.
 */
export function melangerReligions(state: WorldSimState, vers: number, depuis: number, poidsVers: number, poidsDepuis: number): void {
  const r = state.religions;
  if (r === undefined) return;
  const C = r.capacite;
  const total = poidsVers + poidsDepuis;
  if (total <= 0) return;
  for (let k = 0; k < C; k = suivante(r, k)) r.parts[vers * C + k] = (r.parts[vers * C + k] * poidsVers + r.parts[depuis * C + k] * poidsDepuis) / total;
}

/** Une colonie : les colons portent la religion de leur mère, mêlés aux gens du pays (ce que la case de la ville garde : la religion de sa cellule, ou celle de ses derniers habitants). */
export function coloniserReligion(state: WorldSimState, i: number, mere: number, partDuPays: number): void {
  const r = state.religions;
  if (r === undefined || mere < 0) return;
  const C = r.capacite;
  for (let k = 0; k < C; k = suivante(r, k)) r.parts[i * C + k] = (1 - partDuPays) * r.parts[mere * C + k] + partDuPays * r.parts[i * C + k];
}

/** V4-233 — des migrants partent de la ville `i` : on relève une fois les courants qu'on y suit, quelques-uns sur des dizaines. */
export function partirReligion(state: WorldSimState, t: TravailReligions | undefined, i: number): void {
  const r = state.religions;
  if (r === undefined || t === undefined) return;
  const { parts, capacite } = r;
  const { partis, partsDesPartis } = t;
  const L = r.ids.length;
  const base = i * capacite;
  let nb = 0;
  for (let k = 0; k <= L; k++) {
    // Après les religions nées, la case « aucune ».
    const c = k < L ? k : capacite - 1;
    const part = parts[base + c];
    if (part === 0) continue;
    partis[nb] = c;
    partsDesPartis[nb++] = part;
  }
  t.nbPartis = nb;
}

/** Les migrants de l'année, partis de la ville relevée par `partirReligion` vers `j` (`venus` personnes) : leurs parts s'ajoutent aux arrivées de `j`. */
export function accueillirReligion(state: WorldSimState, t: TravailReligions | undefined, j: number, venus: number): void {
  const r = state.religions;
  if (r === undefined || t === undefined) return;
  const { arrivees, partis, partsDesPartis, nbPartis } = t;
  const vers = j * r.capacite;
  for (let q = 0; q < nbPartis; q++) arrivees[vers + partis[q]] += partsDesPartis[q] * venus;
}

/** Les arrivées de l'année dans `j` (avant : `popAvant` âmes ; `venus` arrivées) se mêlent à sa religion. */
export function appliquerArriveesReligion(state: WorldSimState, t: TravailReligions | undefined, j: number, popAvant: number, venus: number): void {
  const r = state.religions;
  if (r === undefined || t === undefined) return;
  const { capacite: C, parts } = r;
  const { arrivees } = t;
  const L = r.ids.length;
  const base = j * C;
  const total = popAvant + venus;
  for (let k = 0; k < L; k++) {
    parts[base + k] = (parts[base + k] * popAvant + arrivees[base + k]) / total;
    arrivees[base + k] = 0;
  }
  parts[base + C - 1] = (parts[base + C - 1] * popAvant + arrivees[base + C - 1]) / total;
  arrivees[base + C - 1] = 0;
}

/** Fait glisser la part `quantite` de toutes les autres religions de la ville `i` vers `k`, au prorata. */
function glisser(r: ReligionsSim, i: number, k: number, quantite: number): void {
  const C = r.capacite;
  const avant = r.parts[i * C + k];
  if (avant >= 1) return;
  const apres = Math.min(1, avant + quantite);
  const echelle = (1 - apres) / (1 - avant);
  // Les religions nées, puis la case « aucune » ; les cases des branches à venir restent à zéro.
  const L = r.ids.length;
  for (let c = 0; c < L; c++) r.parts[i * C + c] = c === k ? apres : r.parts[i * C + c] * echelle;
  r.parts[i * C + C - 1] *= echelle;
}

export function stepReligions(state: WorldSimState, year: number, graine: number, monde: MondeSim, t: TravailReligions, emit: Emit): void {
  const r = state.religions;
  if (r === undefined) return;
  const n = monde.siteIds.length;
  const C = r.capacite;
  const maitre = state.politique.maitre;
  while (r.religionDEtat.length < state.states.length) r.religionDEtat.push(-1);

  // 1. La religion d'État : celle de la capitale ; un changement s'écrit.
  for (let e = 0; e < state.states.length; e++) {
    const s = state.states[e];
    if (!s.founded || s.mort !== null) continue;
    const cap = capitaleDe(state, t, e);
    if (cap < 0) continue;
    const k = religionPremiere(r, cap);
    const avant = r.religionDEtat[e];
    if (k === avant) continue;
    r.religionDEtat[e] = k;
    if (avant !== -1 && k !== -1) {
      emit({ kind: "state_religion", year, stateId: s.id, religionId: r.ids[k], religionName: r.noms[k], fromReligionId: r.ids[avant], fromReligionName: r.noms[avant] }, causeDeLaConversion(state, s, k, t.carte[cap], year, t));
    }
  }

  // 2. Une ville glisse vers la foi de son maître, selon ce que les deux fois pensent l'une de l'autre ; une religion organisée gagne le long des liens.
  // Tous les cinq ans, cinq années d'un coup (comme l'assimilation des peuples) : la religion change lentement, et chaque année coûterait cinq fois plus.
  if ((year - state.startYear) % PAS_LENT === 0) {
    const elan = elanDesFamilles(state, n);
    const sieges = state.states.map((_, e) => capitaleDe(state, t, e));
    const cours = sieges.map((c) => (c < 0 ? -1 : premierPeupleDe(state, c)));
    const jeunes = r.naissance.flatMap((ne, k) => (ne !== null && r.mort[k] === null && year - ne < FERVEUR_ANNEES ? [k] : []));
    for (let i = 0; i < n; i++) {
      if (!state.sites[i].founded) continue;
      for (const k of jeunes) if (r.parts[i * C + k] >= 0.25) for (const j of monde.voisins[i]) if (state.sites[j].founded) gagnerLesSiens(r, j, k, PAS_LENT * FERVEUR);
      const ici = religionPremiere(r, i);
      const e = maitre[i] ?? -1;
      const k = e >= 0 ? r.religionDEtat[e] : -1;
      if (k >= 0) {
        // La minorité d'une ville déjà gagnée subit le sort que l'État fait à la foi qui lui résiste le plus.
        const autre = ici === k ? seconde(r, i, k) : ici;
        const rapport = rapportDesFois(state, sieges[e], e, autre);
        if (rapport === "persecution" && r.proscrites) proscrire(state, r, sieges[e], e, autre, year, emit);
        const etranger = cours[e] >= 0 && premierPeupleDe(state, i) !== cours[e];
        const vitesse = PRESSION[rapport].vitesse * (etranger ? AUTRE_PEUPLE : 1);
        const plafond = etranger && rapport !== "persecution" ? Math.min(AUTRE_PEUPLE_PLAFOND, PRESSION[rapport].plafond) : PRESSION[rapport].plafond;
        const part = r.parts[i * C + k];
        const pas = PAS_LENT * vitesse * (state.states[e].stabilite < STABILITE_REPRESSIVE ? GLISSEMENT_INSTABLE : GLISSEMENT);
        if (part < plafond) glisser(r, i, k, Math.min(pas, plafond - part));
      }
      if (ici < 0 || r.organisee[ici] !== 1 || elan[r.racine[ici]] <= 0) continue;
      for (const j of monde.voisins[i]) {
        if (!state.sites[j].founded || r.parts[j * C + ici] >= 0.5) continue;
        glisser(r, j, ici, PAS_LENT * PROSELYTISME * elan[r.racine[ici]]);
      }
    }
  }

  if ((year - state.startYear) % PAS_DES_PELERINS === 0) repandreParLesPelerins(state, r, monde, t);

  // 3. Le présent : la famille de la carte repasse devant dans chaque ville ; ses courants gardent leurs proportions.
  if (year >= t.convergence) reprendreLaCarte(state, r, t, state.presentYear - year <= 1);
}

/** V5-80 — la première fois qu'une cour pourchasse une foi pour ses rites, et non pour ses querelles : le fait dit lequel de ses actes est un délit. */
function proscrire(state: WorldSimState, r: ReligionsSim, cap: number, e: number, k: number, year: number, emit: Emit): void {
  if (r.proscrites!.some((x) => x[0] === e && x[1] === k) || rapportDesFois(state, cap, e, k, true) === "persecution") return;
  r.proscrites!.push([e, k, year]);
  const act: ActeDeFoi | null = jugementDeLaCour(state, cap, k)!.delits[0] ?? null;
  const mere = r.parent[k] < 0 ? k : r.parent[k];
  const ne = r.naissance[k];
  emit({ kind: "faith", year, form: "outlawed", religionId: r.ids[k], name: r.noms[k], parentId: r.ids[mere], parentName: r.noms[mere], stateId: state.states[e].id, act }, { kind: "foi", because: ne === null ? [] : [eventId("schism", ne, r.ids[k])] });
}

/** La famille de la carte reprend `RELIGION_PAS` de son retard sur `PART_DE_LA_CARTE` dans chaque ville ; `entier`, tout son retard. */
function reprendreLaCarte(state: WorldSimState, r: ReligionsSim, t: TravailReligions, entier: boolean): void {
  const C = r.capacite;
  for (let i = 0; i < t.carte.length; i++) {
    const kc = t.carte[i];
    if (kc < 0 || !state.sites[i].founded) continue;
    let avant = 0;
    for (let k = 0; k < r.ids.length; k++) if (r.racine[k] === kc) avant += r.parts[i * C + k];
    if (avant < PART_DE_LA_CARTE) glisserLaFamille(r, i, kc, avant, (entier ? 1 : RELIGION_PAS) * (PART_DE_LA_CARTE - avant));
  }
}

/** Un courant fervent gagne des fidèles de sa propre famille dans la ville `i`, au prorata de ce que chacun y tient. */
function gagnerLesSiens(r: ReligionsSim, i: number, k: number, quantite: number): void {
  const base = i * r.capacite;
  const part = r.parts[base + k];
  if (part >= FERVEUR_PLAFOND) return;
  let autres = 0;
  for (let c = 0; c < r.ids.length; c++) if (c !== k && r.racine[c] === r.racine[k]) autres += r.parts[base + c];
  if (autres <= 0) return;
  const pris = Math.min(quantite, autres, FERVEUR_PLAFOND - part);
  for (let c = 0; c < r.ids.length; c++) if (c !== k && r.racine[c] === r.racine[k]) r.parts[base + c] *= 1 - pris / autres;
  r.parts[base + k] = part + pris;
}

/** Le courant le plus suivi de la ville `i` après `k` ; −1 : personne d'autre. */
function seconde(r: ReligionsSim, i: number, k: number): number {
  let best = -1;
  for (let c = 0; c < r.ids.length; c++) if (c !== k && r.parts[i * r.capacite + c] > (best < 0 ? 0.01 : r.parts[i * r.capacite + best])) best = c;
  return best;
}

/** Ce qu'il reste d'élan à chaque famille pour convertir ses voisines : plein pour une petite foi unie, rien pour une foi qui tient déjà la moitié du monde. */
function elanDesFamilles(state: WorldSimState, n: number): Float64Array {
  const r = state.religions!;
  const villes = new Float64Array(r.ids.length);
  const courants = new Float64Array(r.ids.length);
  let vivantes = 0;
  for (let i = 0; i < n; i++) {
    if (!state.sites[i].founded) continue;
    vivantes += 1;
    const f = famillePremiere(r, i);
    if (f >= 0) villes[f] += 1;
  }
  r.mort.forEach((m, k) => { if (m === null) courants[r.racine[k]] += 1; });
  return villes.map((v, f) => (Math.max(0, 1 - (2 * v) / Math.max(1, vivantes)) * 2) / (1 + Math.max(1, courants[f])));
}

/** Fait gagner `quantite` à toute une famille dans la ville `i` : ses courants gardent leurs proportions ; absente, c'est la religion mère qui revient. */
function glisserLaFamille(r: ReligionsSim, i: number, famille: number, avant: number, quantite: number): void {
  const base = i * r.capacite;
  const apres = Math.min(1, avant + quantite);
  const autres = avant >= 1 ? 0 : (1 - apres) / (1 - avant);
  for (let k = 0; k < r.ids.length; k++) r.parts[base + k] *= r.racine[k] === famille ? (avant > 0 ? apres / avant : 0) : autres;
  if (avant <= 0) r.parts[base + famille] = apres;
  r.parts[base + r.capacite - 1] *= autres;
}

/** V4-215 — les pèlerins parlent en chemin : leur religion gagne un peu dans les villes qu'ils traversent. */
function repandreParLesPelerins(state: WorldSimState, r: ReligionsSim, monde: MondeSim, t: TravailReligions): void {
  const premieres = Int32Array.from(monde.siteIds, (_, i) => (state.sites[i].founded ? religionPremiere(r, i) : -1));
  const vivantes = (i: number, j: number) => state.sites[i].founded && state.sites[j].founded;
  centresDesReligions(state, premieres, t.centres).forEach((centre, k) => {
    if (centre < 0) return;
    for (const { de } of cheminsVers(monde, centre, (i) => premieres[i] === k, vivantes)) {
      if (r.parts[de * r.capacite + k] < PRESQUE_TOUTE) glisser(r, de, k, PAS_DES_PELERINS * PELERINAGE);
    }
  });
}

/** V4-231 — pourquoi la religion d'un État change : sa cour a changé de ville, le présent de la carte revient, ou une foi venue d'ailleurs. */
function causeDeLaConversion(state: WorldSimState, s: StateSim, k: number, carte: number, year: number, t: TravailReligions): Cause {
  const r = state.religions!;
  // La religion d'État se lit une fois l'an : un déplacement de la convergence, écrit après elle, se voit l'année suivante.
  const cour = s.capitales.length > 1 ? s.capitales[s.capitales.length - 1][0] : -Infinity;
  if (cour >= year - 1) {
    // V4-48 : la cour a pu suivre une ville créancière, dont l'événement nomme aussi la ville.
    const creanciere = eventId("capital_moved", cour, `${s.id}:${s.capitales[s.capitales.length - 1][1]}`);
    const prise = state.monnaie?.priseDuPouvoir[state.states.indexOf(s)] === creanciere;
    return { kind: "cour_deplacee", because: [prise ? creanciere : eventId("capital_moved", cour, s.id)] };
  }
  if (year > t.convergence && r.racine[k] === carte) return { kind: "limite", because: [] };
  const ne = r.naissance[k];
  return { kind: "conversion", because: ne === null ? [] : [eventId("schism", ne, r.ids[k])] };
}

/** Une occasion de naître : quel courant se divise, pourquoi, autour de quelle ville, et quelles villes suivent. */
interface Occasion {
  religion: number;
  motif: MotifDeCourant;
  /** Le tirage : une clé tirée du fait lui-même, jamais de l'ordre d'une table. */
  cle: number;
  chance: number;
  centre: number;
  villes: () => number[];
  part: number;
  cause: Cause;
}

/**
 * Ce que la taille d'une foi change à sa chance de se diviser (pur) : sa part
 * des fidèles, les États et les peuples qu'elle réunit ; et la place qu'il
 * lui reste, car une famille déjà très divisée se divise moins.
 */
export function chanceDeDivision(p: { part: number; etats: number; peuples: number; courants: number }): number {
  const place = Math.max(0, 1 - p.courants / (3 + 14 * p.part));
  return Math.min(DIVISION_MAX, (0.4 + 3 * p.part) * (1 + 0.12 * Math.max(0, p.etats - 1)) * (1 + 0.08 * Math.max(0, p.peuples - 1))) * place;
}

/** Les fidèles de chaque courant, en âmes. */
export function fideles(state: WorldSimState): Float64Array {
  const r = state.religions!;
  const L = r.ids.length;
  const out = new Float64Array(L);
  for (let i = 0; i < state.sites.length; i++) {
    if (!state.sites[i].founded) continue;
    const pop = state.population.pop[i];
    for (let k = 0; k < L; k++) out[k] += r.parts[i * r.capacite + k] * pop;
  }
  return out;
}

function premierPeupleDe(state: WorldSimState, i: number): number {
  const p = state.population;
  let best = 0;
  for (let k = 1; k < p.nbParts; k++) if (p.parts[i * p.nbParts + k] > p.parts[i * p.nbParts + best]) best = k;
  return best;
}

/**
 * V4-52 (spec §25) — la vie des courants, une fois l'année de toutes les
 * autres couches écrite : ce qui en fait naître, puis, tous les vingt-cinq
 * ans, ceux qui s'éteignent, rentrent dans leur mère ou rompent avec elle.
 */
export function stepCourants(state: WorldSimState, year: number, graine: number, monde: MondeSim, t: TravailReligions, journal: readonly SimEvent[], emit: Emit): void {
  const r = state.religions;
  if (r === undefined) return;
  if ((year - state.startYear) % PAS_DU_BILAN === 0 && year > state.startYear) bilan(state, year, graine, t, emit);
  naissances(state, year, graine, monde, t, journal, emit);
  // Des gens ont pu changer de ville après la couche des religions (exil, captifs) : la dernière année, la carte a le dernier mot.
  if (year >= t.convergence && state.presentYear - year <= 1) reprendreLaCarte(state, r, t, true);
}

/** Les courants nés l'an dernier, relus de l'état (une histoire reprise au présent n'a plus le journal d'avant), là où ils sont les premiers. */
export function schismesDeLAnDernier(state: WorldSimState, year: number, monde: MondeSim): HistoryEvent[] {
  const r = state.religions;
  if (r === undefined) return [];
  return r.ids.flatMap((id, k): HistoryEvent[] => {
    if (r.naissance[k] !== year - 1 || r.mort[k] !== null) return [];
    const siteIds = monde.siteIds.filter((_, i) => state.sites[i].founded && religionPremiere(r, i) === k).slice(0, 20);
    const mere = r.parent[k];
    return [{ kind: "schism", year: year - 1, religionId: id, name: r.noms[k], parentId: r.ids[mere], parentName: r.noms[mere], motive: MOTIFS_DE_COURANT[r.motif[k]] ?? "guerre", ways: [], stateId: null, siteIds }];
  });
}

function occasions(state: WorldSimState, year: number, monde: MondeSim, t: TravailReligions, journal: readonly SimEvent[]): Occasion[] {
  const r = state.religions!;
  const { maitre } = state.politique;
  const n = monde.siteIds.length;
  const C = r.capacite;
  const out: Occasion[] = [];
  const duRoyaume = (e: number) => () => Array.from({ length: n }, (_, i) => i).filter((i) => maitre[i] === e && state.sites[i].founded);
  const rangs = (ids: readonly string[]) => ids.map((id) => t.indiceDe.get(id) ?? -1).filter((i) => i >= 0 && state.sites[i].founded);
  const etat = new Map(state.states.map((s, e) => [s.id, e]));

  // Une guerre longue entre deux États de même courant : chaque camp prie pour sa victoire.
  for (const paire of guerresDUneAnnee(state, year).enCours) {
    const p = state.busy.get(paire)?.at(-1);
    if (!p || p[1] < year || year - p[0] < GUERRE_DU_SCHISME) continue;
    const [a, b] = paire.split("|").map((id) => etat.get(id) ?? -1);
    if (a < 0 || b < 0) continue;
    const k = r.religionDEtat[a];
    if (k === undefined || k < 0 || k !== r.religionDEtat[b]) continue;
    // La clé vient de la paire, pas de l'ordre de la table : même guerre, même tirage ; elle choisit aussi le camp qui se sépare.
    const cle = Math.min(a, b) * 4096 + Math.max(a, b);
    const camp = (cle + year) % 2 === 0 ? a : b;
    out.push({ religion: k, motif: "guerre", cle, chance: t.chances.guerre, centre: capitaleDe(state, t, camp), villes: duRoyaume(camp), part: PART_DU_ROYAUME, cause: { kind: "guerre", because: [] } });
  }

  // Deux cours de même courant que leurs mœurs éloignent.
  const parCourant = new Map<number, number[]>();
  const m = state.moeurs?.villes;
  for (let e = 0; m !== undefined && (year - state.startYear) % PAS_LENT === 0 && e < state.states.length; e++) {
    const k = r.religionDEtat[e] ?? -1;
    if (k < 0 || state.states[e].mort !== null || !state.states[e].founded || capitaleDe(state, t, e) < 0) continue;
    parCourant.set(k, [...(parCourant.get(k) ?? []), e]);
  }
  for (const [k, etats] of parCourant) {
    for (const e of etats) {
      if (etats.length < 2) break;
      const cap = capitaleDe(state, t, e);
      let ecart = 0;
      let axe = 0;
      let pire = 0;
      for (let a = 0; a < NB_AXES; a++) {
        let autres = 0;
        for (const f of etats) if (f !== e) autres += m![capitaleDe(state, t, f) * NB_AXES + a] / (etats.length - 1);
        const d = Math.abs(m![cap * NB_AXES + a] - autres);
        ecart += d / (2 * NB_AXES);
        if (d > pire) [pire, axe] = [d, a];
      }
      if (ecart < ECART_DES_COURS) continue;
      out.push({ religion: k, motif: "moeurs", cle: 200_000_000 + e, chance: (PAS_LENT * t.chances.moeurs * ecart) / ECART_DES_COURS, centre: cap, villes: duRoyaume(e), part: PART_DU_ROYAUME, cause: { kind: "ecart_de_moeurs", axe: MORES_AXES[axe], because: [] } });
    }
  }

  for (let q = t.debutDuJournal; q < journal.length; q++) {
    const e = journal[q];
    if (e.year !== year) continue;
    const because = [idOf(e)];
    if (e.kind === "state_fall") {
      const s = etat.get(e.stateId) ?? -1;
      const k = r.religionDEtat[s] ?? -1;
      if (k >= 0) out.push({ religion: k, motif: "chute", cle: 100_000_000 + s, chance: t.chances.chute, centre: capitaleDe(state, t, s), villes: () => rangs(state.states[s].capitales.map((c) => c[1])).concat(duRoyaume(s)()), part: PART_DU_ROYAUME, cause: { kind: "chute", because } });
    } else if (e.kind === "state_birth" || e.kind === "succession") {
      // Un pouvoir neuf, ou qu'on conteste, veut un clergé à lui.
      const s = etat.get(e.stateId) ?? -1;
      const centre = s < 0 ? -1 : capitaleDe(state, t, s);
      if (centre < 0 || !state.sites[centre].founded) continue;
      out.push({ religion: religionPremiere(r, centre), motif: "pouvoir", cle: 300_000_000 + s, chance: t.chances.pouvoir, centre, villes: duRoyaume(s), part: PART_DU_ROYAUME, cause: { kind: "pouvoir", because } });
    } else if (e.kind === "town_taken" && state.population) {
      // Un peuple passé sous un maître étranger garde ses dieux à sa façon, avec les siens des villes voisines.
      const i = t.indiceDe.get(e.siteId) ?? -1;
      const s = etat.get(e.toStateId) ?? -1;
      if (i < 0 || s < 0 || !state.sites[i].founded) continue;
      const peuple = premierPeupleDe(state, i);
      const cour = capitaleDe(state, t, s);
      if (cour < 0 || premierPeupleDe(state, cour) === peuple) continue;
      const villes = () => [i, ...monde.voisins[i].filter((j) => state.sites[j].founded && premierPeupleDe(state, j) === peuple)];
      out.push({ religion: religionPremiere(r, i), motif: "peuple", cle: 400_000_000 + i, chance: t.chances.peuple, centre: i, villes, part: PART_DU_ROYAUME, cause: { kind: "conquete", because } });
    } else if (e.kind === "response" && TRACES_DE_LA_FOI.has(e.trace)) {
      const villes = rangs(e.siteIds);
      if (villes.length === 0) continue;
      out.push({ religion: religionPremiere(r, villes[0]), motif: "crise", cle: 500_000_000 + villes[0], chance: t.chances.crise, centre: villes[0], villes: () => villes, part: PART_DES_FIDELES, cause: { kind: "crise", because } });
    } else if (e.kind === "exodus") {
      const villes = rangs(e.toSiteIds);
      if (villes.length === 0) continue;
      out.push({ religion: religionPremiere(r, villes[0]), motif: "exode", cle: 600_000_000 + villes[0], chance: t.chances.exode, centre: villes[0], villes: () => villes, part: PART_DES_FIDELES, cause: { kind: "exode", because } });
    }
  }
  return out.filter((o) => o.religion >= 0 && o.centre >= 0 && r.parts[o.centre * C + o.religion] > 0).sort((x, y) => x.cle - y.cle);
}

function naissances(state: WorldSimState, year: number, graine: number, monde: MondeSim, t: TravailReligions, journal: readonly SimEvent[], emit: Emit): void {
  const r = state.religions!;
  const C = r.capacite;
  if (r.ids.length >= C - 1) return;
  // Les cases sont comptées : une histoire n'en ouvre qu'avec les siècles, pour que les premiers ne prennent pas tout.
  const nes = r.parent.filter((p) => p >= 0).length;
  const ecoule = Math.min(1, (year - state.startYear) / Math.max(1, state.presentYear - state.startYear));
  if (nes >= COURANTS_AU_DEPART + (COURANTS_MAX - COURANTS_AU_DEPART) * ecoule) return;

  let mesure: ReturnType<typeof mesurerLesFamilles> | undefined;
  const nees = new Set<number>();
  for (const o of occasions(state, year, monde, t, journal)) {
    if (r.ids.length >= C - 1) return;
    const famille = r.racine[o.religion];
    const u = tirage(graine, o.cle, 0);
    if (nees.has(famille) || u >= o.chance * DIVISION_MAX * (monde.personnes ? 2 : 1)) continue;
    const id = `${r.ids[famille]}~${year}~${monde.siteIds[o.centre]}`;
    // V4-268 : qui prêche divise d'autant plus que tout l'oppose à qui règne.
    const maitre = state.politique.maitre[o.centre] ?? -1;
    const qui = quiPreche(state, monde, id, o.centre, maitre, maitre < 0 ? -1 : capitaleDe(state, t, maitre), year);
    // Le compte des fidèles coûte : il ne se fait que pour une occasion qui a une chance.
    if (u >= o.chance * DIVISION_MAX * qui.facteur) continue;
    mesure ??= mesurerLesFamilles(state);
    if (u >= o.chance * chanceDeDivision(mesure.familles[famille]) * qui.facteur) continue;
    const villes = [...new Set([o.centre, ...o.villes()])].filter((i) => r.parts[i * C + o.religion] > 0);
    if (villes.reduce((s, i) => s + r.parts[i * C + o.religion] * o.part * state.population.pop[i], 0) < FIDELES_AU_DEPART * mesure.total) continue;
    nees.add(famille);
    const b = r.ids.length;
    const m = state.moeurs?.villes;
    const penchant = (axe: MoresAxis) => m?.[o.centre * NB_AXES + MORES_AXES.indexOf(axe)] ?? 0;
    const nomDuCentre = t.nomDe.get(monde.siteIds[o.centre]) ?? monde.siteIds[o.centre];
    r.ids.push(id);
    r.noms.push(nommerLeCourant(o.motif, nomDuCentre, penchant("novelty") >= 0, new Set(r.noms)));
    r.parent.push(o.religion);
    r.racine.push(famille);
    r.ecarts.push(tirerLesEcarts(Math.floor(tirage(graine, o.cle, 1) * 2 ** 31), o.motif, penchant, r.ecarts[o.religion]));
    r.motif.push(MOTIFS_DE_COURANT.indexOf(o.motif));
    r.naissance.push(year);
    r.mort.push(null);
    r.organisee.push(r.organisee[o.religion] ?? 0);
    if (r.penchants && t.penchantDe) r.penchants.push(t.penchantDe(b));
    for (const i of villes) {
      const pris = r.parts[i * C + o.religion] * o.part;
      r.parts[i * C + b] += pris;
      r.parts[i * C + o.religion] -= pris;
    }
    const chef = o.motif === "chute" ? o.cle - 100_000_000 : maitre;
    emit(
      { kind: "schism", year, religionId: id, name: r.noms[b], parentId: r.ids[o.religion], parentName: r.noms[o.religion], motive: o.motif, ways: r.ecarts[b].map((x) => CLES_D_ECARTS[x]), stateId: state.states[chef]?.id ?? null, siteIds: villes.slice(0, 20).map((i) => monde.siteIds[i]) },
      { ...o.cause, ...qui.signer() },
    );
  }
}

/** Par famille : sa part des fidèles, les États et les peuples qu'elle réunit, ses courants vivants. */
function mesurerLesFamilles(state: WorldSimState): { total: number; familles: { part: number; etats: number; peuples: number; courants: number }[] } {
  const r = state.religions!;
  const gens = fideles(state);
  const total = gens.reduce((a, b) => a + b, 0) || 1;
  const out = r.ids.map(() => ({ part: 0, etats: new Set<number>(), peuples: new Set<number>(), courants: 0 }));
  gens.forEach((g, k) => { out[r.racine[k]].part += g / total; });
  r.mort.forEach((x, k) => { if (x === null) out[r.racine[k]].courants += 1; });
  for (let i = 0; i < state.sites.length; i++) {
    if (!state.sites[i].founded) continue;
    const f = famillePremiere(r, i);
    if (f < 0) continue;
    if ((state.politique.maitre[i] ?? -1) >= 0) out[f].etats.add(state.politique.maitre[i]!);
    out[f].peuples.add(premierPeupleDe(state, i));
  }
  return { total, familles: out.map((x) => ({ part: x.part, etats: x.etats.size, peuples: x.peuples.size, courants: x.courants })) };
}

function bilan(state: WorldSimState, year: number, graine: number, t: TravailReligions, emit: Emit): void {
  const r = state.religions!;
  const gens = fideles(state);
  const total = gens.reduce((a, b) => a + b, 0) || 1;
  const deLaFamille = new Float64Array(r.ids.length);
  gens.forEach((g, k) => { deLaFamille[r.racine[k]] += g; });
  const trones = new Set(state.states.flatMap((s, e) => (s.founded && s.mort === null ? [r.religionDEtat[e] ?? -1] : [])));
  const dire = (k: number, form: "extinct" | "reunion" | "own_faith") =>
    emit({ kind: "faith", year, form, religionId: r.ids[k], name: r.noms[k], parentId: r.ids[r.parent[k]], parentName: r.noms[r.parent[k]] }, { kind: "conversion", because: [eventId("schism", r.naissance[k]!, r.ids[k]), ...(form === "extinct" ? derniereProscription(state, k) : [])] });

  for (let k = 0; k < r.ids.length; k++) {
    if (r.parent[k] < 0 || r.mort[k] !== null || r.naissance[k] === null) continue;
    const age = year - r.naissance[k]!;
    const eteint = gens[k] < EXTINCTION * total;
    const f = r.racine[k];
    const seul = f === k;
    const reuni = !eteint && !seul && age >= REUNION_AGE && gens[k] < REUNION_PART * deLaFamille[f] && !trones.has(k) && contradictions(r, k, r.parent[k]) === 0 && tirage(graine, k, 7) < REUNION_CHANCE;
    if (eteint || reuni) {
      r.mort[k] = year;
      const mere = mereVivante(r, k);
      for (let i = 0; i < state.sites.length; i++) {
        const c = i * r.capacite;
        r.parts[c + (mere < 0 ? r.capacite - 1 : mere)] += r.parts[c + k];
        r.parts[c + k] = 0;
      }
      r.religionDEtat.forEach((x, e) => { if (x === k) r.religionDEtat[e] = mere; });
      dire(k, eteint ? "extinct" : "reunion");
      continue;
    }
    if (seul || age < RUPTURE_AGE || !trones.has(k) || gens[k] < RUPTURE_PART * deLaFamille[f] || year >= t.convergence || tirage(graine, k, 8) >= RUPTURE_CHANCE) continue;
    // Il rompt : lui et les courants nés de lui forment une famille.
    const siens = new Set([k]);
    for (let c = k + 1; c < r.ids.length; c++) if (r.racine[c] === f && siens.has(r.parent[c])) siens.add(c);
    for (const c of siens) r.racine[c] = k;
    dire(k, "own_faith");
  }
}

/** V5-80 — la foi qui s'éteint a été pourchassée pour ses rites : le dernier État à l'avoir fait. */
function derniereProscription(state: WorldSimState, k: number): string[] {
  const x = state.religions!.proscrites?.filter((p) => p[1] === k).at(-1);
  return x ? [eventId("faith", x[2], `${state.religions!.ids[k]}:${state.states[x[0]]!.id}`)] : [];
}

/** La mère d'un courant qui finit, ou la première encore vivante en remontant la chaîne. */
function mereVivante(r: ReligionsSim, k: number): number {
  let m = r.parent[k];
  while (m >= 0 && r.mort[m] !== null) m = r.parent[m];
  return m;
}
