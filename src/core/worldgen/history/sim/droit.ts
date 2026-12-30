import { CORPS_MAX, DROIT_COMMUN, type FinDeCorps, type GenreDeCorps } from "../../corps";
import { CLES_D_INSTITUTIONS } from "../../societe";
import type { HistoryEvent } from "../simulate";
import * as Co from "./couches";
import type { CorpsSim } from "./corps";
import type { WorldSimState } from "./etat";
import { forceDe } from "./guerres";
import { eventId, type Cause } from "./journal";
import { finirUnCorps, fonderUnCorps } from "./maisons";
import type { MondeSim } from "./monde";
import type { TravailPolitique } from "./politique";

/**
 * V4-279 (`specs/societes.md` §3.6) — le droit commun : cinq assemblées, et
 * rien d'autre. Chacune naît d'une valeur commune (un sanctuaire, une foi, une
 * ligue, une grande guerre finie, un tiers respecté) et d'un garant ; elle
 * finit avec lui. Ce qu'elles posent est lu par les guerres, les violences et
 * le commerce (`maisons.ts`).
 */

type Emit = (event: HistoryEvent, cause?: Cause) => void;

const PAS = 5;
const MEMBRES_POUR_NAITRE = 3;
/** Un congrès rassemble au moins quatre États qui sortent d'une même guerre. */
const MEMBRES_D_UN_CONGRES = 4;
/** Une foi dont les fidèles se sont battus trois fois en quarante ans se donne une trêve. */
const GUERRES_FREQUENTES = 3;
const MEMOIRE_DES_GUERRES = 40;
const ANCIENNE = 20;
const TUTELLES_D_UN_EMPIRE = 3;
const GARANT_FAIBLE = 0.4;
/** Un arbitre n'a pas pris les armes depuis trente ans, et on l'écoute. */
const ARBITRE_EN_PAIX = 30;
const ESTIME = 0.25;
const ESTIME_PERDUE = 0;
const CHANCE_D_ARBITRER = 0.2;
const RANCUNE_DU_SACRILEGE = 1.5;
const TEMPLE = CLES_D_INSTITUTIONS.indexOf("temple_order");

export function stepDroit(state: WorldSimState, year: number, graine: number, monde: MondeSim, tp: TravailPolitique, emit: Emit): void {
  const d = state.diplomatie;
  if (d === undefined) return;
  const S = state.states.length;
  const g = state.guerres;
  const r = state.religions;
  const vit = (e: number) => state.states[e]!.founded && state.states[e]!.mort === null && tp.capitale[e]! >= 0;
  const rel = state.politique.relation;
  const paix = (a: number, b: number) => g.dernierePaix[a]?.[b] ?? null;
  const siege = (e: number) => tp.capitale[e]!;
  const de = (genre: GenreDeCorps) => d.corps.filter((c) => c.genre === genre);
  const finir = (c: CorpsSim, raison: FinDeCorps) => finirUnCorps(state, monde, c, raison, year, [], emit);
  const fonder = (genre: GenreDeCorps, ici: number, membres: number[], because: string[], foi = -1) => {
    if (d.corps.length < CORPS_MAX) fonderUnCorps(state, monde, { genre, siege: ici, maisons: [ici], foi, etat: -1, membres }, year, because, emit);
  };

  // Qui met la main sur un sanctuaire neutre a tous les autres contre lui, la même année ; les chemins du lieu saint se ferment à lui (`blocus`).
  for (const c of de("sanctuary_peace")) {
    const sacrilege = g.occupeePar[c.siege]!;
    if (sacrilege < 0) delete c.blocus;
    else if (c.blocus !== sacrilege) {
      c.blocus = sacrilege;
      for (const e of c.membres!) {
        if (e === sacrilege || !vit(e)) continue;
        g.rancunes[e]!.push({ contre: sacrilege, ville: c.siege, poids: RANCUNE_DU_SACRILEGE, source: c.id });
        rel[e]![sacrilege] = rel[sacrilege]![e] = Math.min(rel[e]![sacrilege]!, -0.3);
      }
    }
  }

  // Le congrès se réunit l'année qui suit la paix : quatre États au moins, reliés par des paix signées ensemble.
  if (de("congress").length === 0) {
    const vus = new Set<number>();
    for (let a = 0; a < S; a++) {
      if (vus.has(a) || !g.dernierePaix[a]!.includes(year - 1) || !vit(a)) continue;
      const groupe = [a];
      for (let k = 0; k < groupe.length; k++) for (let b = 0; b < S; b++) if (!groupe.includes(b) && vit(b) && paix(groupe[k]!, b) === year - 1) groupe.push(b);
      for (const e of groupe) vus.add(e);
      if (groupe.length < MEMBRES_D_UN_CONGRES) continue;
      const garant = lePlusFort(groupe);
      fonder("congress", siege(garant), [garant, ...groupe.filter((e) => e !== garant)], []);
      break;
    }
  }

  if ((year - state.startYear) % PAS !== 0) return;

  // 1. Ce qui finit : le garant d'abord, puis les membres qui manquent.
  for (const c of [...d.corps]) {
    if (!DROIT_COMMUN[c.genre]) continue;
    c.membres = c.membres!.filter(vit);
    const raison = fin(c);
    if (raison) finir(c, raison);
    else if (c.membres.length < 2) finir(c, "dissolved");
  }

  function fin(c: CorpsSim): FinDeCorps | null {
    const garant = c.membres![0];
    switch (c.genre) {
      case "sanctuary_peace":
        return d!.corps.some((x) => x.genre === "brotherhood" && x.foi === c.foi && x.siege === c.siege) ? null : "shrine_fallen";
      case "gods_truce":
        return d!.corps.some((x) => x.genre === "church" && x.foi === c.foi) ? null : "church_fallen";
      case "diet":
        return c.pacte !== undefined ? (d!.corps.some((x) => x.genre === "federation" && x.pacte === c.pacte) ? null : "pact_lost") : garant !== undefined && g.suzerain.filter((s) => s === garant).length >= 2 ? null : "guarantor_weak";
      case "congress":
        return garant === undefined || state.states[garant]!.stabilite < GARANT_FAIBLE || siege(garant) !== c.siege ? "guarantor_weak" : null;
      default: {
        if (garant === undefined || !vit(garant) || siege(garant) !== c.siege) return "dissolved";
        if (tp.enGuerre[garant] === 1) return "arbiter_at_war";
        c.membres = c.membres!.filter((e) => e === garant || rel[garant]![e]! > ESTIME_PERDUE);
        return null;
      }
    }
  }

  // 2. Un sanctuaire que l'on vient voir de trois pays devient neutre.
  for (const c of de("brotherhood")) {
    if (d.corps.some((x) => x.genre === "sanctuary_peace" && x.siege === c.siege)) continue;
    const membres = [...new Set(c.maisons.map((i) => state.politique.maitre[i]!).filter((e) => e >= 0 && vit(e)))];
    if (membres.length >= MEMBRES_POUR_NAITRE) fonder("sanctuary_peace", c.siege, membres, [c.id], c.foi);
  }

  // 3. Une Église dont les fidèles se battent trop leur impose des jours sans guerre.
  if (r) for (const c of de("church")) {
    if (d.corps.some((x) => x.genre === "gods_truce" && x.foi === c.foi)) continue;
    const fideles = r.religionDEtat.flatMap((k, e) => (k === c.foi && vit(e) ? [e] : []));
    let guerres = 0;
    for (const a of fideles) for (const b of fideles) if (a < b && ((paix(a, b) !== null && year - paix(a, b)! <= MEMOIRE_DES_GUERRES) || tp.guerre[a * S + b] === 1)) guerres += 1;
    if (fideles.length >= MEMBRES_POUR_NAITRE && guerres >= GUERRES_FREQUENTES) fonder("gods_truce", c.siege, fideles, [c.id], c.foi);
  }

  // 4. Une fédération qui dure, un empire de plusieurs tutelles : leurs membres s'assemblent.
  for (const c of de("federation")) {
    if (year - c.depuis < ANCIENNE || d.corps.length >= CORPS_MAX || d.corps.some((x) => x.genre === "diet" && x.pacte === c.pacte)) continue;
    fonderUnCorps(state, monde, { genre: "diet", siege: c.siege, maisons: [c.siege], foi: -1, etat: -1, membres: [...c.membres!], ...(c.pacte ? { pacte: c.pacte } : {}) }, year, [c.id], emit);
  }
  for (let e = 0; e < S; e++) {
    if (!g.suzerain.includes(e) || !vit(e)) continue;
    const tenus = g.suzerain.flatMap((s, x) => (s === e && vit(x) && year - (g.vassalDepuis[x] ?? year) >= ANCIENNE ? [x] : []));
    if (tenus.length >= TUTELLES_D_UN_EMPIRE && !d.corps.some((x) => x.genre === "diet" && x.siege === siege(e))) fonder("diet", siege(e), [e, ...tenus], []);
  }

  // 5. Un tiers que l'on respecte : un temple à sa capitale, trente ans sans guerre, et trois voisins qui l'estiment.
  if (de("arbitration").length === 0) {
    for (let e = 0; e < S; e++) {
      if (!vit(e) || tp.enGuerre[e] === 1 || Co.tirage(graine, 9_700_000 + e, 0) >= CHANCE_D_ARBITRER) continue;
      const temple = state.societe?.villes[siege(e)]?.find((x) => x[0] === TEMPLE);
      if (!temple || g.dernierePaix[e]?.some((p) => p !== null && year - p < ARBITRE_EN_PAIX)) continue;
      const membres = Array.from({ length: S }, (_, x) => x).filter((x) => x !== e && vit(x) && rel[e]![x]! >= ESTIME);
      if (membres.length < MEMBRES_POUR_NAITRE) continue;
      fonder("arbitration", siege(e), [e, ...membres], [eventId("institution_founded", temple[2], `${monde.siteIds[siege(e)]!}:temple_order`)]);
      break;
    }
  }

  function lePlusFort(etats: readonly number[]): number {
    const force = (e: number) => forceDe(tp.pop[e]!, state.economie.tresor[e]!, state.states[e]!.stabilite);
    return etats.reduce((a, b) => (force(b) > force(a) ? b : a));
  }
}
