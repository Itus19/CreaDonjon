import { REVOLTE } from "../../contestation";
import { tireSurLesSiens } from "../../depense";
import { leveeDe } from "./coffres";
import * as Co from "./couches";
import { ajouterEtat, type WorldSimState } from "./etat";
import { eventId, type Cause } from "./journal";
import type { MondeSim } from "./monde";
import type { HistoryEvent } from "../simulate";
import { changerDeMaitre, naitre, nomDEtatDuPasse, type TravailPolitique, peutDisparaitre } from "./politique";
import { ecartDesMoeurs, facteurDeRevolte, liberteDe } from "./moeurs";
import { forceDe, tomber, type TravailGuerres } from "./guerres";
import { effetDe } from "./reponses";
import { facteurDeSociete } from "./societe";
import { causeDeServitude, chanceDeRevolteServile } from "./servitude";

/**
 * V3.2-191, troisième partie (specs/histoire-du-monde.md §5.6, lignes
 * directrices du ticket) — Les révoltes, les sécessions, les effondrements.
 *
 * Un **groupe** est un ensemble de villes d'un État, reliées entre elles, qui
 * partagent un peuple premier autre que celui de la capitale (sinon une autre
 * région), capitale exclue. Un État instable perd parfois un groupe : il se
 * révolte, et s'il est assez fort il devient un État (ou l'État de la carte
 * dont il tient la capitale naît). Un État au plus bas dix ans de suite, ou
 * qui n'a plus de capitale, s'effondre : chaque groupe assez peuplé devient
 * un État, le reste se donne au voisin du même peuple ou devient libre, et
 * l'État devient un royaume disparu (son nom, ses dates, sa cause, ses
 * capitales, ses villes à son sommet restent dans l'état).
 *
 * Les États de la carte ne s'effondrent pas (ils doivent exister au présent,
 * V3.2-192) ; ils peuvent perdre des régions.
 */

const tirage = Co.tirage;

type Emit = (event: HistoryEvent, cause?: Cause) => void;

/** Chance par an et par groupe : `0,02 × (1 − stabilité)² × (0,5 × éloignement + 0,5 × part d'un autre peuple)`. */
const REVOLTE_BASE = 0.02;
/** L'éloignement va de 0 (à un lien de la capitale) à 1 (à six liens ou plus). */
const LIENS_PRES = 1;
const LIENS_LOIN = 6;
/** La révolte réussit si `force du groupe × 2 > force de l'État × stabilité` ; un État en guerre ne compte que la moitié de sa force. */
const REVOLTE_FORCE = 2;
const EN_GUERRE = 0.5;
/** V4-341 (§7.5) — la répression d'une armée des communes vaut la moitié. */
const SUR_LES_SIENS = 0.5;
/** Une révolte manquée : stabilité −0,1, 1 à 3 % de morts dans le groupe. */
const ECHEC_STABILITE = 0.1;
const ECHEC_MORTS = 0.01;
const ECHEC_MORTS_ECART = 0.02;
/** L'effondrement : dix ans sous 0,15 ; chaque groupe de plus de 5 000 âmes devient un État. */
const EFFONDREMENT_ANNEES = 10;
const EFFONDREMENT_GROUPE = 5_000;
/** Un État né d'une sécession part fâché avec celui qu'il quitte. */
const RELATION_SECESSION = -0.5;
/** V3.2-192 — la chance par an qu'un groupe dû à un autre État de la carte se soulève, avant la stabilité. */
const SOULEVEMENT = 0.03;
/**
 * Écart aux lignes directrices : un vassal depuis cinquante ans, moins stable que
 * son suzerain, lui est rattaché avec la chance de 3 % par an (l'annexion).
 * C'est l'achèvement lent d'une conquête : un vaincu garde sa dernière ville
 * (deuxième partie), et finit absorbé.
 */
const ANNEXION_ANNEES = 50;
const ANNEXION_CHANCE = 0.03;

/** V4-219 — une révolte servile : la chance de l'emporter, et ce qu'y ajoute le nombre ; sinon, un tiers des gens tenus s'échappe ou meurt. */
const SERVILE_VICTOIRE = 0.2;
const SERVILE_RESTE = 0.67;
const SERVILE_RICHESSE = 0.1;

/** V4-277 — une ville arrivée au bout de l'échelle contre une loi pousse son groupe à rompre. */
const LOI_EN_REVOLTE = 4;
const onSYRevolte = (state: WorldSimState, e: number, i: number): boolean => state.regimes?.contestations[e]?.some((c) => c[0] === i && c[3] === REVOLTE) === true;

/** Ce que la couche garde d'une année à l'autre : les groupes de l'année (réutilisés). */
export interface TravailRevoltes {
  /** Par ville : la clé de son groupe (0 : le cœur de l'État), et l'indice de son groupe cette année (−1 : aucun). */
  cle: Int32Array;
  groupe: Int32Array;
  /** Les villes de chaque groupe, à plat : celles du groupe `g` vont de `debut[g]` à `debut[g + 1]` dans `villes`. */
  villes: number[];
  debut: number[];
  file: number[];
}

export function travailRevoltes(monde: MondeSim): TravailRevoltes {
  const n = monde.siteIds.length;
  return { cle: new Int32Array(n), groupe: new Int32Array(n), villes: [], debut: [], file: [] };
}

/** Le peuple premier d'une ville : la plus grosse part de sa population. */
export function peuplePremier(state: WorldSimState, i: number): number {
  const p = state.population;
  const K = p.nbParts;
  let best = 0;
  for (let k = 1; k < K; k++) if (p.parts[i * K + k] > p.parts[i * K + best]) best = k;
  return best;
}

/**
 * Les groupes de l'État `e` : composantes reliées de ses villes qui partagent
 * la même clé (un autre peuple premier que la capitale, sinon une autre
 * région). `avecCoeur` : les villes du peuple et de la région de la capitale
 * forment aussi un groupe (l'effondrement), capitale comprise.
 */
function groupes(state: WorldSimState, e: number, monde: MondeSim, tp: TravailPolitique, t: TravailRevoltes, avecCoeur: boolean): number {
  const maitre = state.politique.maitre;
  const n = monde.siteIds.length;
  const c = tp.capitale[e];
  const kc = c >= 0 ? peuplePremier(state, c) : -1;
  const rc = c >= 0 ? monde.region[c] : -1;
  const K = state.population.nbParts;
  t.villes.length = 0;
  t.debut.length = 0;
  for (let i = 0; i < n; i++) {
    t.groupe[i] = -1;
    if (maitre[i] !== e || !state.sites[i].founded) {
      t.cle[i] = -1;
      continue;
    }
    const k = peuplePremier(state, i);
    t.cle[i] = k !== kc ? 1 + k : monde.region[i] !== rc ? 1 + K + monde.region[i] : 0;
  }
  for (let s = 0; s < n; s++) {
    if (t.cle[s] < 0 || t.groupe[s] >= 0 || (t.cle[s] === 0 && !avecCoeur) || (s === c && !avecCoeur)) continue;
    const g = t.debut.length;
    t.debut.push(t.villes.length);
    const cle = t.cle[s];
    t.groupe[s] = g;
    t.file.length = 0;
    t.file.push(s);
    for (let q = 0; q < t.file.length; q++) {
      const a = t.file[q];
      t.villes.push(a);
      for (const b of monde.voisins[a]) {
        if (t.groupe[b] >= 0 || t.cle[b] !== cle || (b === c && !avecCoeur)) continue;
        t.groupe[b] = g;
        t.file.push(b);
      }
    }
  }
  t.debut.push(t.villes.length);
  return t.debut.length - 1;
}

/** L'État de la carte dont la capitale est dans le groupe et qui n'est pas encore né (−1 : aucun). */
function etatDeLaCarteANaitre(state: WorldSimState, villes: readonly number[], tp: TravailPolitique): number {
  for (let e = 0; e < state.states.length; e++) {
    const etat = state.states[e];
    if (etat.passe || etat.founded || etat.mort !== null) continue;
    if (villes.includes(tp.capitale[e])) return e;
  }
  return -1;
}

/** V3.2-192 : dans la fenêtre de convergence, seul un État de la carte peut encore naître. */
export function peutFonder(state: WorldSimState, villes: readonly number[], year: number, tp: TravailPolitique): boolean {
  return year < tp.convergence || etatDeLaCarteANaitre(state, villes, tp) >= 0;
}

/** V4-231 — l'État `e` vacille : ce qui pèse le plus sur sa stabilité (`null` si rien ne pèse), et depuis quand il est au plus bas. */
function instabiliteDe(state: WorldSimState, e: number, year: number): Extract<Cause, { kind: "instabilite" }> | null {
  const facteur = state.states[e].causeStabilite;
  const bas = state.politique.basDepuis[e];
  return facteur === null ? null : { kind: "instabilite", facteur, depuis: bas > 0 ? year - bas + 1 : null, because: [] };
}

/** V4-231 — ce qui a pris sa capitale à l'État `e` : sa ruine, ou la naissance de l'État qui s'y est installé. */
function perteDeLaCapitale(state: WorldSimState, c: number, monde: MondeSim): Cause {
  const because: string[] = [];
  if (c >= 0) {
    const ruine = state.population.ruinee[c];
    const maitre = state.states[state.politique.maitre[c]];
    if (!state.sites[c].founded && ruine !== null) because.push(eventId("ruin", ruine, monde.siteIds[c]));
    // Seulement si elle l'a perdue à cette naissance ; un royaume qui reprend son ancienne capitale la soulève, et `relierLesCauses` retrouve ce soulèvement.
    else if (maitre !== undefined && maitre.naissance !== null && maitre.capitalSiteId === monde.siteIds[c] && state.politique.maitres[c].at(-1)?.[0] === maitre.naissance) {
      // Un État né avec sa ville (une colonie, le premier an) n'a pas d'entrée à lui : la fondation de sa capitale le dit.
      const fondation = state.population.refondee?.[c] ? "refounding" : "founding";
      because.push(state.population.fondeeEn[c] === maitre.naissance ? eventId(fondation, maitre.naissance, monde.siteIds[c]) : eventId("state_birth", maitre.naissance, maitre.id));
    }
  }
  return { kind: "capitale_perdue", because };
}

/**
 * Les villes `villes` de l'État `de` (−1 : libres) forment un État (`cause` : au
 * journal) : celui de la carte dont elles tiennent la capitale, sinon un nouveau.
 * V4-216 : une bande qui prend une ville passe par ici. Rend son indice.
 */
export function fonder(state: WorldSimState, villes: readonly number[], de: number, year: number, cause: Cause, monde: MondeSim, tp: TravailPolitique, t: TravailGuerres, emit: Emit): number {
  const carte = etatDeLaCarteANaitre(state, villes, tp);
  let e: number;
  if (carte >= 0) {
    e = carte;
    naitre(state, e, year, monde, tp, cause, emit);
  } else {
    let cap = villes[0];
    for (const i of villes) if (state.population.pop[i] > state.population.pop[cap]) cap = i;
    const id = monde.siteIds[cap];
    const k = peuplePremier(state, cap);
    e = ajouterEtat(
      state,
      { id: `x-${year}-${id}`, name: nomDEtatDuPasse(t.noms[cap], state.population.pop[cap]), cultureId: k < monde.peupleIds.length ? monde.peupleIds[k] : null, capitalSiteId: id },
      year,
    );
    emit({ kind: "state_birth", year, stateId: state.states[e].id, capitalSiteId: id, fromStateId: de >= 0 ? state.states[de].id : null }, cause);
  }
  for (const i of villes) changerDeMaitre(state, i, e, year, tp);
  if (de < 0) return e;
  const rel = state.politique.relation;
  rel[e][de] = RELATION_SECESSION;
  rel[de][e] = RELATION_SECESSION;
  return e;
}

/** L'État `e` s'effondre (`cause` : au journal) : ses groupes peuplés deviennent des États, le reste va au voisin du même peuple ou devient libre. */
function effondrer(state: WorldSimState, e: number, year: number, cause: Cause, monde: MondeSim, tp: TravailPolitique, t: TravailGuerres, tr: TravailRevoltes, emit: Emit): void {
  const nb = groupes(state, e, monde, tp, tr, true);
  const pop = state.population.pop;
  const maitre = state.politique.maitre;
  const paquets: number[][] = [];
  for (let g = 0; g < nb; g++) paquets.push(tr.villes.slice(tr.debut[g], tr.debut[g + 1]));
  const restes: number[] = [];
  const chute: Cause = { kind: "chute", because: [eventId("state_fall", year, state.states[e].id)] };
  for (const villes of paquets) {
    let total = 0;
    for (const i of villes) total += pop[i];
    // V3.2-192 : dans la fenêtre, seul un État de la carte peut naître d'un effondrement.
    if (total > EFFONDREMENT_GROUPE && peutFonder(state, villes, year, tp)) fonder(state, villes, e, year, chute, monde, tp, t, emit);
    else restes.push(...villes);
  }
  // Le reste se donne au voisin le plus proche d'un même peuple (un lien vers une de ses villes), sinon devient libre.
  for (const i of restes) {
    // V3.2-192 : dans la fenêtre de convergence, la ville va à son maître de la carte (`tomber` s'en charge).
    if (year >= tp.convergence) continue;
    const k = peuplePremier(state, i);
    const peuple = k < monde.peupleIds.length ? monde.peupleIds[k] : null;
    let km = Infinity;
    let vers = -1;
    const voisins = monde.voisins[i];
    for (let v = 0; v < voisins.length; v++) {
      const f = maitre[voisins[v]];
      if (f < 0 || f === e || !state.states[f].founded || state.states[f].cultureId !== peuple || monde.voisinsKm[i][v] >= km) continue;
      km = monde.voisinsKm[i][v];
      vers = f;
    }
    changerDeMaitre(state, i, vers, year, tp);
  }
  tomber(state, e, year, "effondrement", cause, monde, tp, t, emit);
}

/**
 * V3.2-192 — dans la fenêtre de convergence, les villes qu'un État tient et
 * que la carte donne à un autre État vivant se soulèvent pour le rejoindre
 * (un groupe relié par paire, une tentative par État et par an) : la chance
 * est de `0,03 × (2 − stabilité)`, la réussite demande
 * `2 × force du groupe + force de l'État de la carte > force du maître × stabilité`.
 * C'est ainsi qu'un empire qui déborde la carte se défait avant le règlement.
 */
function soulevements(state: WorldSimState, year: number, graine: number, monde: MondeSim, tp: TravailPolitique, t: TravailGuerres, tr: TravailRevoltes, emit: Emit): void {
  const maitre = state.politique.maitre;
  const carte = tp.etatDeLaCarte;
  const n = monde.siteIds.length;
  const S = state.states.length;
  const pop = state.population.pop;
  const enGuerre = (e: number) => state.guerres.enCours.some((w) => w.chefs[0] === e || w.chefs[1] === e);
  const tente = new Uint8Array(S);
  for (let i = 0; i < n; i++) tr.groupe[i] = -1;
  for (let s0 = 0; s0 < n; s0++) {
    const x = maitre[s0];
    const y = carte[s0];
    if (x < 0 || y < 0 || x === y || tr.groupe[s0] >= 0 || tente[x] === 1 || !state.sites[s0].founded) continue;
    if (!state.states[x].founded || !state.states[y].founded || state.states[y].mort !== null) continue;
    // Le groupe : les villes reliées tenues par `x` et dues à `y` (la capitale de `x` reste).
    tr.file.length = 0;
    tr.file.push(s0);
    tr.groupe[s0] = 1;
    let total = 0;
    for (let q = 0; q < tr.file.length; q++) {
      const a = tr.file[q];
      total += pop[a];
      for (const b of monde.voisins[a]) {
        if (tr.groupe[b] >= 0 || maitre[b] !== x || carte[b] !== y || !state.sites[b].founded || b === tp.capitale[x]) continue;
        tr.groupe[b] = 1;
        tr.file.push(b);
      }
    }
    if (tr.file.length === 1 && s0 === tp.capitale[x]) continue;
    const stab = state.states[x].stabilite;
    if (tirage(graine, 2_000_000 + s0, 0) >= SOULEVEMENT * (2 - stab)) continue;
    tente[x] = 1;
    if (REVOLTE_FORCE * forceDe(total, 1, 1) + t.force[y] <= t.force[x] * stab * (enGuerre(x) ? EN_GUERRE : 1)) continue;
    const villes = tr.file.filter((i) => i !== tp.capitale[x] && changerDeMaitre(state, i, y, year, tp));
    if (villes.length === 0) continue;
    villes.sort((u, v) => u - v);
    emit({ kind: "uprising", year, fromStateId: state.states[x].id, toStateId: state.states[y].id, siteIds: villes.map((i) => monde.siteIds[i]) }, causeDuSoulevement(state, villes, x, y, year));
  }
}

/**
 * V4-231 — pourquoi des villes de `x` rejoignent `y` : il les a perdues dans une
 * guerre dont il garde rancune, sinon `x` vacille, sinon le plan du présent.
 */
function causeDuSoulevement(state: WorldSimState, villes: readonly number[], x: number, y: number, year: number): Cause {
  const paix: string[] = [];
  for (const r of state.guerres.rancunes[y]) if (r.contre === x && villes.includes(r.ville) && !paix.includes(r.source)) paix.push(r.source);
  if (paix.length > 0) return { kind: "rancune", because: paix };
  return instabiliteDe(state, x, year) ?? { kind: "limite", because: [] };
}

/**
 * V4-219 (spec §13.6) — les gens tenus se soulèvent, ville par ville : plus ils
 * sont nombreux, plus l'État vacille, et deux fois plus pendant une famine.
 */
function revoltesServiles(state: WorldSimState, year: number, graine: number, monde: MondeSim, emit: Emit): void {
  const s = state.servitude;
  if (s === undefined) return;
  for (let i = 0; i < monde.siteIds.length; i++) {
    const chance = chanceDeRevolteServile(state, i);
    if (chance === 0 || tirage(graine, 3_000_000 + i, 0) >= chance) continue;
    const e = state.politique.maitre[i];
    const cause = causeDeServitude(state, i);
    const libres = tirage(graine, 3_000_000 + i, 1) < SERVILE_VICTOIRE + s.asservis[i];
    const morts = (ECHEC_MORTS + ECHEC_MORTS_ECART * tirage(graine, 3_000_000 + i, 2)) * state.population.pop[i];
    state.population.pop[i] -= morts;
    state.economie.richesse[i] *= 1 - SERVILE_RICHESSE;
    s.asservis[i] = libres ? 0 : s.asservis[i] * SERVILE_RESTE;
    if (e >= 0) state.states[e].stabilite = Math.max(0, state.states[e].stabilite - ECHEC_STABILITE);
    emit({ kind: "servile_revolt", year, siteId: monde.siteIds[i], stateId: state.states[e]?.id ?? null, freed: libres, deaths: Math.round(morts) }, cause);
  }
}

export function stepRevoltes(state: WorldSimState, year: number, graine: number, monde: MondeSim, tp: TravailPolitique, t: TravailGuerres, tr: TravailRevoltes, emit: Emit): void {
  const S = state.states.length;
  const pol = state.politique;
  const pop = state.population.pop;
  const K = state.population.nbParts;
  const enGuerre = (e: number) => state.guerres.enCours.some((w) => w.chefs[0] === e || w.chefs[1] === e);
  revoltesServiles(state, year, graine, monde, emit);
  // Les États nés cette année (une sécession) attendent l'an prochain.
  for (let e = 0; e < S; e++) {
    const etat = state.states[e];
    if (!etat.founded || etat.mort !== null || etat.naissance === year) continue;
    const c = tp.capitale[e];
    const sansCapitale = c < 0 || pol.maitre[c] !== e || !state.sites[c].founded;

    // 0. L'annexion d'un vieux vassal (jamais un État de la carte).
    const s = state.guerres.suzerain[e];
    if (
      peutDisparaitre(state, e, tp) &&
      year < tp.convergence &&
      s >= 0 &&
      state.states[s].founded &&
      year - state.guerres.vassalDepuis[e] >= ANNEXION_ANNEES &&
      etat.stabilite < state.states[s].stabilite &&
      tirage(graine, 1_000_000 + e, 500) < ANNEXION_CHANCE
    ) {
      for (let i = 0; i < pol.maitre.length; i++) if (pol.maitre[i] === e && state.sites[i].founded) changerDeMaitre(state, i, s, year, tp);
      tomber(state, e, year, "annexion", { kind: "annexion", suzerainId: state.states[s].id, depuis: state.guerres.vassalDepuis[e], because: [] }, monde, tp, t, emit);
      continue;
    }

    // 1. L'effondrement (jamais pour un État de la carte).
    if (peutDisparaitre(state, e, tp) && (pol.basDepuis[e] >= EFFONDREMENT_ANNEES || sansCapitale)) {
      const cause = sansCapitale ? perteDeLaCapitale(state, c, monde) : (instabiliteDe(state, e, year) ?? { kind: "limite", because: [] });
      effondrer(state, e, year, cause, monde, tp, t, tr, emit);
      continue;
    }
    if (sansCapitale) continue;

    // 2. Les révoltes : chaque groupe tente sa chance.
    const instable = (1 - etat.stabilite) * (1 - etat.stabilite);
    // Le plus fort tirage possible d'abord : la plupart des années, aucun groupe n'a la moindre chance.
    if (tirage(graine, 1_000_000 + e, 0) >= REVOLTE_BASE * instable * 8) continue;
    const nb = groupes(state, e, monde, tp, tr, false);
    const kc = peuplePremier(state, c);
    const liens = tp.liens[e];
    const guerre = enGuerre(e);
    for (let g = 0; g < nb; g++) {
      const d = tr.debut[g];
      const f = tr.debut[g + 1];
      let total = 0;
      let autres = 0;
      let distance = 0;
      let liberte = 0;
      let ecart = 0;
      let coutumes = 0;
      for (let q = d; q < f; q++) {
        const i = tr.villes[q];
        total += pop[i];
        coutumes += pop[i] * effetDe(state, i, "revolte") * facteurDeSociete(state, monde, i, guerre) * (onSYRevolte(state, e, i) ? LOI_EN_REVOLTE : 1);
        autres += pop[i] * (1 - state.population.parts[i * K + kc]);
        if (state.moeurs) {
          liberte += pop[i] * liberteDe(state, i);
          ecart += pop[i] * ecartDesMoeurs(state.moeurs, i, c);
        }
        const dl = liens[i] ?? -1;
        distance += dl < 0 ? LIENS_LOIN : dl;
      }
      if (total <= 0) continue;
      const eloignement = Math.min(1, Math.max(0, (distance / (f - d) - LIENS_PRES) / (LIENS_LOIN - LIENS_PRES)));
      const chance = REVOLTE_BASE * instable * (0.5 * eloignement + 0.5 * (autres / total)) * (state.moeurs ? facteurDeRevolte(liberte / total, ecart / total) : 1) * Math.min(2, coutumes / total);
      // Le tirage du groupe se conditionne au premier (chance × 8 au plus) : la loi de chaque groupe reste `chance`.
      if (tirage(graine, 1_000_000 + e, 1 + g) * REVOLTE_BASE * instable * 8 >= chance) continue;
      const levee = leveeDe(state, e);
      // V4-341 : les gens du pays en armes ne tirent pas sur les leurs.
      const forceEtat = t.force[e] * etat.stabilite * (enGuerre(e) ? EN_GUERRE : 1) * (levee === null || tireSurLesSiens(levee) ? 1 : SUR_LES_SIENS);
      // V3.2-192 : en phase stricte, une sécession n'est permise que si elle fait naître un État de la carte.
      if (year >= tp.stricte && etatDeLaCarteANaitre(state, tr.villes.slice(d, f), tp) < 0) continue;
      if (REVOLTE_FORCE * forceDe(total, 1, 1) > forceEtat) {
        // Rien ne pèse sur l'État : reste ce qui a poussé le groupe, sa distance ou son peuple.
        const cause = instabiliteDe(state, e, year) ?? { kind: "instabilite", facteur: eloignement > autres / total ? "eloignement" : "peuples", depuis: null, because: [] };
        fonder(state, tr.villes.slice(d, f), e, year, cause, monde, tp, t, emit);
      } else {
        etat.stabilite = Math.max(0, etat.stabilite - ECHEC_STABILITE);
        for (let q = d; q < f; q++) {
          const i = tr.villes[q];
          pop[i] *= 1 - (ECHEC_MORTS + ECHEC_MORTS_ECART * tirage(graine, i, 2_000 + e));
        }
      }
      // Une révolte par État et par an au plus.
      break;
    }
  }
  if (year >= tp.convergence) soulevements(state, year, graine, monde, tp, t, tr, emit);
}
