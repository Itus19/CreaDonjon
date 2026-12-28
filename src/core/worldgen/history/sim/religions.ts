import type { AbstractWorld } from "../../world";
import type { HistoryEvent } from "../simulate";
import { tirage } from "./couches";
import { eventId, type Cause } from "./journal";
import type { MondeSim } from "./monde";
import { guerresDUneAnnee, type StateSim, type WorldSimState } from "./etat";
import { centresDesReligions, cheminsVers } from "./pelerinages";

/**
 * V3.2-199 (spec §5.8, lignes directrices de Fable) — la couche des
 * religions : par ville, des parts de religions (comme les parts de peuples,
 * V3.2-189) ; par État, la religion de sa capitale.
 *
 * - **Diffusion** : les migrants emportent leur religion (même formule que
 *   les peuples : `melangerReligions`, appelée là où les peuples se mêlent) ;
 *   une ville tenue par un État d'une autre foi glisse de 1 % par an vers la
 *   sienne, 3 % si l'État est instable ; une religion « organisée » gagne le
 *   long des liens, 0,5 % par an là où elle est minoritaire.
 * - **Schisme** : une religion présente dans deux États en guerre depuis plus
 *   de cinq ans, ou tenue par un État qui s'effondre, peut se diviser ; la
 *   branche nouvelle (« Rite de … », du nom de la capitale) prend les villes
 *   d'un des camps.
 * - **Le présent** : dans la fenêtre de convergence, la religion de la carte
 *   repasse en tête de chaque ville de la carte, et les branches nées d'un
 *   schisme se fondent dans leur religion mère avant le présent.
 *
 * Tirages : la graine de la couche pour l'année (`tirage`), jamais celle
 * d'une autre couche. Tout est en tableaux : l'état se sérialise tel quel.
 */

/** Au plus tant de branches nées d'un schisme. */
export const SCHISMES_MAX = 12;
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
/** La guerre qui peut diviser une religion dure depuis au moins tant d'années. */
export const GUERRE_DU_SCHISME = 5;
/** Chance annuelle de schisme par paire d'États en guerre longue de même foi, et à l'effondrement d'un État. */
export const SCHISME_GUERRE = 0.01;
export const SCHISME_EFFONDREMENT = 0.3;
/** Le glissement et le prosélytisme se font tous les tant d'ans, d'autant d'années d'un coup. */
export const PAS_LENT = 5;
/** Au-delà de cette part, une ville est toute à une religion : on ne la fait plus glisser (le calcul coûterait sans rien changer). */
const PRESQUE_TOUTE = 0.999;
/** Dans la fenêtre de convergence, la religion de la carte reprend tant de l'écart chaque année. */
const RELIGION_PAS = 0.15;

export interface ReligionsSim {
  /** Les religions de la carte, puis les branches nées d'un schisme ; la dernière case de chaque ville (`capacite − 1`) : aucune religion connue. */
  ids: string[];
  noms: string[];
  /** La religion mère d'une branche (indice), −1 pour une religion de la carte. */
  parent: number[];
  naissance: (number | null)[];
  mort: (number | null)[];
  organisee: number[];
  /** Le nombre de cases par ville : religions de la carte, branches possibles, « aucune ». */
  capacite: number;
  /** Les parts, à plat : `capacite` par ville, somme 1. */
  parts: number[];
  /** La religion d'État (indice, −1 : aucune), par État : celle qui domine sa capitale. */
  religionDEtat: number[];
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
  /** Le nom de chaque ville, pour nommer une branche (« Rite de … »). */
  nomDe: Map<string, string>;
  /** Les chances de schisme (les constantes ; un test peut les forcer). */
  schismeGuerre: number;
  schismeEffondrement: number;
}

type Emit = (event: HistoryEvent, cause?: Cause) => void;

/** Les religions au départ de l'histoire : chaque ville prend celle de sa cellule ; sans religions sur la carte, rien. */
export function religionsInitiales(world: AbstractWorld, monde: MondeSim, nbEtats: number): ReligionsSim | undefined {
  const carte = world.religions ?? [];
  if (carte.length === 0) return undefined;
  const capacite = carte.length + SCHISMES_MAX + 1;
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
    naissance: carte.map(() => null),
    mort: carte.map(() => null),
    organisee: carte.map((r) => (r.kind === "organized" ? 1 : 0)),
    capacite,
    parts,
    religionDEtat: new Array<number>(nbEtats).fill(-1),
  };
}

export function travailReligions(world: AbstractWorld, monde: MondeSim, state: WorldSimState): TravailReligions {
  const r = state.religions;
  const C = r?.capacite ?? 1;
  const indice = new Map((r?.ids ?? []).map((id, k) => [id, k]));
  const religionDe = new Map(world.sites.map((s) => [s.id, s.religionId]));
  return {
    arrivees: new Float64Array(r ? monde.siteIds.length * C : 0),
    indiceDe: new Map(monde.siteIds.map((id, i) => [id, i])),
    carte: Int32Array.from(monde.siteIds, (id, i) => {
      if (monde.horsCarte[i]) return -1;
      const rid = religionDe.get(id);
      return rid === undefined ? -1 : (indice.get(rid) ?? -1);
    }),
    centres: Int32Array.from(world.religions ?? [], (rel) => (rel.centerSiteId === null ? -1 : monde.siteIds.indexOf(rel.centerSiteId))),
    convergence: Infinity,
    schismeGuerre: SCHISME_GUERRE,
    schismeEffondrement: SCHISME_EFFONDREMENT,
    nomDe: new Map([...world.sites, ...(world.freeSites ?? [])].map((s) => [s.id, s.name])),
  };
}

/** La religion première d'une ville (indice), −1 si elle n'en a aucune de connue. */
export function religionPremiere(r: ReligionsSim, i: number): number {
  const C = r.capacite;
  let best = -1;
  let max = 0;
  // Seules les religions nées comptent : les cases des branches à venir sont vides.
  for (let k = 0; k < r.ids.length; k++) {
    const v = r.parts[i * C + k];
    if (v > max) [best, max] = [k, v];
  }
  return max > r.parts[i * C + C - 1] ? best : -1;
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
  for (let k = 0; k < C; k++) r.parts[vers * C + k] = (r.parts[vers * C + k] * poidsVers + r.parts[depuis * C + k] * poidsDepuis) / total;
}

/** Une colonie : les colons portent la religion de leur mère, mêlés aux gens du pays (ce que la case de la ville garde : la religion de sa cellule, ou celle de ses derniers habitants). */
export function coloniserReligion(state: WorldSimState, i: number, mere: number, partDuPays: number): void {
  const r = state.religions;
  if (r === undefined || mere < 0) return;
  const C = r.capacite;
  for (let k = 0; k < C; k++) r.parts[i * C + k] = (1 - partDuPays) * r.parts[mere * C + k] + partDuPays * r.parts[i * C + k];
}

/** Les migrants de l'année, partis de `i` vers `j` (`venus` personnes) : leurs parts s'ajoutent aux arrivées de `j`. */
export function accueillirReligion(state: WorldSimState, t: TravailReligions | undefined, j: number, i: number, venus: number): void {
  const r = state.religions;
  if (r === undefined || t === undefined) return;
  const C = r.capacite;
  for (let k = 0; k < C; k++) t.arrivees[j * C + k] += r.parts[i * C + k] * venus;
}

/** Les arrivées de l'année dans `j` (avant : `popAvant` âmes ; `venus` arrivées) se mêlent à sa religion. */
export function appliquerArriveesReligion(state: WorldSimState, t: TravailReligions | undefined, j: number, popAvant: number, venus: number): void {
  const r = state.religions;
  if (r === undefined || t === undefined) return;
  const C = r.capacite;
  const total = popAvant + venus;
  for (let k = 0; k < C; k++) {
    r.parts[j * C + k] = (r.parts[j * C + k] * popAvant + t.arrivees[j * C + k]) / total;
    t.arrivees[j * C + k] = 0;
  }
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
    const cap = t.indiceDe.get(s.capitales[s.capitales.length - 1]?.[1] ?? s.capitalSiteId);
    if (cap === undefined) continue;
    const k = religionPremiere(r, cap);
    const avant = r.religionDEtat[e];
    if (k === avant) continue;
    r.religionDEtat[e] = k;
    if (avant !== -1 && k !== -1) {
      emit({ kind: "state_religion", year, stateId: s.id, religionId: r.ids[k], religionName: r.noms[k], fromReligionId: r.ids[avant], fromReligionName: r.noms[avant] }, causeDeLaConversion(state, s, k, t.carte[cap], year, t));
    }
  }

  // 2. Une ville glisse vers la religion de son maître, plus vite sous un État instable ; une religion organisée gagne le long des liens.
  // Tous les cinq ans, cinq années d'un coup (comme l'assimilation des peuples) : la religion change lentement, et chaque année coûterait cinq fois plus.
  const lent = (year - state.startYear) % PAS_LENT === 0;
  for (let i = 0; lent && i < n; i++) {
    if (!state.sites[i].founded) continue;
    const e = maitre[i] ?? -1;
    const k = e >= 0 ? r.religionDEtat[e] : -1;
    if (k >= 0 && r.parts[i * C + k] < PRESQUE_TOUTE) glisser(r, i, k, PAS_LENT * (state.states[e].stabilite < STABILITE_REPRESSIVE ? GLISSEMENT_INSTABLE : GLISSEMENT));
    const ici = religionPremiere(r, i);
    if (ici < 0 || r.organisee[ici] !== 1) continue;
    for (const j of monde.voisins[i]) {
      if (!state.sites[j].founded || r.parts[j * C + ici] >= 0.5) continue;
      glisser(r, j, ici, PAS_LENT * PROSELYTISME);
    }
  }

  if ((year - state.startYear) % PAS_DES_PELERINS === 0) repandreParLesPelerins(state, r, monde, t);

  // 3. Les schismes : une guerre longue entre deux États de même foi, ou l'effondrement d'un État.
  if (r.ids.length < C - 1 && year < t.convergence) schismes(state, year, graine, monde, t, emit);

  // 4. Le présent : la religion de la carte repasse devant ; les branches se fondent dans leur mère, toutes au dernier pas.
  if (year < t.convergence) return;
  const reste = state.presentYear - year;
  const derniere = reste <= 1;
  const aDesBranches = r.parent.some((p) => p >= 0);
  for (let i = 0; i < n; i++) {
    if (aDesBranches) {
      for (let b = 0; b < r.ids.length; b++) {
        const mere = r.parent[b];
        if (mere < 0 || r.parts[i * C + b] === 0) continue;
        const fondu = derniere ? r.parts[i * C + b] : r.parts[i * C + b] * RELIGION_PAS;
        r.parts[i * C + b] -= fondu;
        r.parts[i * C + mere] += fondu;
      }
    }
    const kc = t.carte[i];
    if (kc < 0 || !state.sites[i].founded) continue;
    let autre = 0;
    for (let k = 0; k < C; k++) if (k !== kc && r.parts[i * C + k] > autre) autre = r.parts[i * C + k];
    const avant = r.parts[i * C + kc];
    if (avant > autre) continue;
    glisser(r, i, kc, RELIGION_PAS * (autre - avant) + (derniere ? autre - avant + 1e-6 : 0));
  }
  if (derniere) for (let b = 0; b < r.ids.length; b++) if (r.parent[b] >= 0 && r.mort[b] === null) r.mort[b] = year;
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
  if (year > t.convergence && k === carte) return { kind: "limite", because: [] };
  const ne = r.naissance[k];
  return { kind: "conversion", because: ne === null ? [] : [eventId("schism", ne, r.ids[k])] };
}

function schismes(state: WorldSimState, year: number, graine: number, monde: MondeSim, t: TravailReligions, emit: Emit): void {
  const r = state.religions!;
  const candidats: Array<{ religion: number; camp: number; chance: number; cle: number; cause: Cause }> = [];
  // Les guerres longues : chaque paire d'États en guerre depuis plus de cinq ans, de même religion d'État.
  for (const paire of guerresDUneAnnee(state, year).enCours) {
    const p = state.busy.get(paire)?.at(-1);
    if (!p || p[1] < year || year - p[0] < GUERRE_DU_SCHISME) continue;
    const [a, b] = paire.split("|").map((id) => state.states.findIndex((s) => s.id === id));
    if (a < 0 || b < 0) continue;
    // La clé du tirage vient de la paire, pas de l'ordre de la table : même guerre, même tirage.
    const cle = Math.min(a, b) * 4096 + Math.max(a, b);
    const k = r.religionDEtat[a];
    if (k < 0 || k !== r.religionDEtat[b]) continue;
    // La branche nouvelle prend le camp le plus petit, tiré au sort à égalité.
    candidats.push({ religion: k, camp: tirage(graine, cle, 1) < 0.5 ? a : b, chance: t.schismeGuerre, cle, cause: { kind: "guerre", because: [] } });
  }
  // Les États qui s'effondrent cette année.
  for (let e = 0; e < state.states.length; e++) {
    const s = state.states[e];
    if (s.mort !== year) continue;
    const k = r.religionDEtat[e];
    if (k >= 0) candidats.push({ religion: k, camp: e, chance: t.schismeEffondrement, cle: 100_000_000 + e, cause: { kind: "chute", because: [eventId("state_fall", year, s.id)] } });
  }
  candidats.sort((x, y) => x.cle - y.cle);
  for (const c of candidats) {
    if (r.ids.length >= r.capacite - 1) return;
    if (tirage(graine, c.cle, 0) >= c.chance) continue;
    const etat = state.states[c.camp];
    const capitaleId = etat.capitales[etat.capitales.length - 1]?.[1] ?? etat.capitalSiteId;
    const nomCapitale = t.nomDe.get(capitaleId) ?? capitaleId;
    const b = r.ids.length;
    const id = `${r.ids[c.religion]}~${year}~${etat.id}`;
    r.ids.push(id);
    r.noms.push(`Rite de ${nomCapitale}`);
    r.parent.push(c.religion);
    r.naissance.push(year);
    r.mort.push(null);
    r.organisee.push(r.organisee[c.religion] ?? 0);
    // La branche prend, dans les villes de ce camp, la place de sa religion mère.
    const C = r.capacite;
    const villes: string[] = [];
    for (let i = 0; i < monde.siteIds.length; i++) {
      if (state.politique.maitre[i] !== c.camp || !state.sites[i].founded) continue;
      const part = r.parts[i * C + c.religion];
      if (part === 0) continue;
      r.parts[i * C + b] += part;
      r.parts[i * C + c.religion] = 0;
      villes.push(monde.siteIds[i]);
    }
    if (c.camp < r.religionDEtat.length) r.religionDEtat[c.camp] = b;
    emit({ kind: "schism", year, religionId: id, name: r.noms[b], parentId: r.ids[c.religion], parentName: r.noms[c.religion], stateId: etat.id, siteIds: villes.slice(0, 20) }, c.cause);
  }
}
