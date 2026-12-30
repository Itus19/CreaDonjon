import { FAMILLES_NEGOCIEES, DE_RESTE } from "../../approvisionnement";
import { MENACE, menaceDe, PACTES_MAX, type FinDePacte } from "../../pactes";
import type { HistoryEvent } from "../simulate";
import * as Co from "./couches";
import type { WorldSimState } from "./etat";
import { forceDe, rancuneContre, sourcesDeRancune } from "./guerres";
import { eventId, type Cause } from "./journal";
import type { MondeSim } from "./monde";
import { gouteLaForce } from "./moeurs";
import { defenseDe, lies, pacteEntre, protege, rompre, sceller, tientParole, type GenreGarde, type PacteSim } from "./pactes";
import type { TravailPolitique } from "./politique";

/**
 * V4-279 (`specs/societes.md` §3.3) — les autres pactes entre États voisins :
 * chacun a la condition qui le fait naître, et ce qui le finit. Dans le pas de
 * la politique, après la défense et les convois ; chaque État y pense tous les
 * cinq ans, et le tirage ne choisit que l'année. Ce que chaque pacte change
 * est lu là où cela pèse : la guerre, le commerce, la monnaie, les récoltes.
 * La trêve et le rachat des captifs naissent de la paix (`paix.ts`).
 */

const PAS = 5;
/** Une année sur deux, on en parle sans signer. */
const CHANCE_DE_SIGNER = 0.5;
const LAWMAKER = 0;
/** Une rancune d'une ville perdue, chez les deux, suffit à attaquer ensemble. */
const RANCUNE_COMMUNE = 1;
const DELAI_D_ATTAQUE = 5;
const DUREE_DE_NON_AGRESSION = 10;
/** Un garant est deux fois et demie plus fort que son protégé ; sous une fois et demie, il ne protège plus. */
const GARANT = 2.5;
const GARANT_FAIBLE = 1.5;
/** Sous cette entente, on ne se doit plus rien. */
const BROUILLE = -0.1;
const ANCIEN = 20;
const MONNAIE_FORTE = 0.95;
const MONNAIE_TOMBEE = 0.9;
const PRIX_FAIBLE = 1.1;
const TRONE_QUI_VACILLE = 0.4;
/** Ce que rapporte par an un péage tenu ensemble, et le trésor sous lequel on reprend le sien. */
const RECETTE_DE_PEAGE = 0.02;
const TRESOR_SANS_PEAGE = -0.5;
const SECHERESSE_LONGUE = 3;
/** La monnaie faible rejoint la forte de cette part de l'écart, par an. */
const RALLIEMENT = 0.15;

type Emit = (event: HistoryEvent, cause?: Cause) => void;
interface Naissance {
  genre: Exclude<GenreGarde, "defence" | "supply">;
  membres: number[];
  contre?: number;
  duree?: number;
  because?: string[];
}

export function stepAccords(state: WorldSimState, year: number, graine: number, monde: MondeSim, tp: TravailPolitique, emit: Emit): void {
  const d = state.diplomatie;
  if (d === undefined) return;
  const S = state.states.length;
  const vit = (e: number) => state.states[e]!.founded && state.states[e]!.mort === null && tp.capitale[e]! >= 0;
  const force = (e: number) => forceDe(tp.pop[e]!, state.economie.tresor[e]!, state.states[e]!.stabilite);
  const relation = (a: number, b: number) => state.politique.relation[a]![b]!;
  const enGuerre = (a: number, b: number) => tp.guerre[a * S + b] === 1;
  const voisins = (a: number, b: number) => tp.voisin[a * S + b] === 1;
  const maitreDeLaLoi = (e: number) => state.regimes?.axes[e]?.[LAWMAKER] ?? -1;
  const secheresse = (e: number): number | null => state.climat.secheresseDebut[monde.region[tp.capitale[e]!]!] ?? null;
  const monnaie = state.monnaie;

  /** Ce qui finit un pacte cette année, ou `null`. */
  const fin = (p: PacteSim): FinDePacte | null => {
    const [a, b] = p.membres as [number, number];
    if (p.contre >= 0 && !vit(p.contre)) return "enemy_gone";
    if (p.membres.some((x) => p.membres.some((y) => enGuerre(x, y)))) return "war";
    if (p.jusqua !== undefined && year >= p.jusqua) return "term";
    switch (p.genre) {
      case "guarantee":
        return force(b) < GARANT_FAIBLE * force(a) ? "guarantor_weak" : relation(a, b) < 0 ? "estranged" : null;
      case "offence":
        return p.membres.some((x) => (state.guerres.dernierePaix[x]![p.contre] ?? -1) > p.depuis) ? "war_over" : null;
      case "passage":
        return !enGuerre(a, p.contre) ? "war_over" : relation(a, b) < BROUILLE ? "estranged" : null;
      case "coinage":
        return monnaie !== undefined && monnaie.titre[b]! < MONNAIE_TOMBEE ? "debased" : relation(a, b) < BROUILLE ? "estranged" : null;
      case "waters": {
        const depuis = secheresse(a) ?? secheresse(b);
        return depuis !== null && year - depuis >= SECHERESSE_LONGUE && year - p.depuis >= SECHERESSE_LONGUE ? "long_drought" : null;
      }
      case "extradition":
        return maitreDeLaLoi(a) !== maitreDeLaLoi(b) ? "regime_changed" : relation(a, b) < BROUILLE ? "estranged" : null;
      case "trade":
      case "tolls":
        return p.membres.some((x) => p.membres.some((y) => relation(x, y) < BROUILLE)) ? "estranged" : p.genre === "tolls" && p.membres.some((x) => state.economie.tresor[x]! < TRESOR_SANS_PEAGE) ? "broke" : null;
      default:
        return null;
    }
  };

  // 1. Ceux d'hier : ce qui les finit, sinon ce qu'ils font d'une année sur l'autre.
  for (const p of [...d.pactes]) {
    if (p.genre === "defence" || p.genre === "supply") continue;
    const mort = p.membres.find((m) => !vit(m));
    if (mort !== undefined) {
      rompre(state, p, null, "member_gone", year, state.states[mort]!.mort === null ? [] : [eventId("state_fall", state.states[mort]!.mort!, state.states[mort]!.id)], emit);
      continue;
    }
    const raison = p.ecrit !== undefined ? null : fin(p);
    if (raison) {
      rompre(state, p, null, raison, year, raison === "enemy_gone" && state.states[p.contre]!.mort !== null ? [eventId("state_fall", state.states[p.contre]!.mort!, state.states[p.contre]!.id)] : [], emit);
      continue;
    }
    if (p.genre === "tolls") for (const m of p.membres) state.economie.tresor[m]! += RECETTE_DE_PEAGE;
    if (p.genre === "coinage" && monnaie) monnaie.prix[p.membres[0]!]! += RALLIEMENT * (monnaie.prix[p.membres[1]!]! - monnaie.prix[p.membres[0]!]!);
  }

  // 2. Ce qui peut naître entre deux voisins, du plus pressant au moins pressant ; un seul par État et par tour.
  const menace = (e: number, v: number) => (!voisins(e, v) || !vit(v) ? 0 : menaceDe({ forceIci: force(e), forceLa: force(v), relation: relation(e, v), rancune: rancuneContre(state, e, v), gout: gouteLaForce(state, tp.capitale[v]!) }));
  const pire = (e: number, sauf: number): number => {
    let [v, m] = [-1, MENACE];
    for (let x = 0; x < S; x++) if (x !== e && x !== sauf && menace(e, x) >= m) [v, m] = [x, menace(e, x)];
    return v;
  };
  const deReste = (f: number, e: number) => monde.soldes[f]![tp.capitale[e]!]!;
  const seCompletent = (a: number, b: number) => FAMILLES_NEGOCIEES.some((_, f) => (deReste(f, a) >= DE_RESTE && deReste(f, b) < 0) || (deReste(f, b) >= DE_RESTE && deReste(f, a) < 0));
  const partagentUnFleuve = (a: number, b: number) => {
    const maitre = state.politique.maitre;
    for (let i = 0; i < maitre.length; i++) if (maitre[i] === a && monde.riviere[i] === 1 && state.sites[i]!.founded && monde.voisins[i]!.some((j) => maitre[j] === b && monde.riviere[j] === 1)) return true;
    return false;
  };

  const voisinsDe = (a: number) => {
    const out: number[] = [];
    for (let b = 0; b < S; b++) if (tp.voisin[a * S + b] === 1) out.push(b);
    return out;
  };

  const naissance = (a: number, b: number): Naissance | null => {
    const r = relation(a, b);
    // Une rancune commune : on attaque ensemble.
    for (let v = 0; v < S; v++) {
      if (v === a || v === b || !vit(v) || !voisins(a, v) || !voisins(b, v) || r < 0 || lies(state, a, v) || lies(state, b, v)) continue;
      if (rancuneContre(state, a, v) >= RANCUNE_COMMUNE && rancuneContre(state, b, v) >= RANCUNE_COMMUNE && force(a) + force(b) >= force(v) && !pacteEntre(state, "offence", a, b)) return { genre: "offence", membres: [a, b], contre: v, duree: DELAI_D_ATTAQUE, because: [...new Set([...sourcesDeRancune(state, a, v).slice(-1), ...sourcesDeRancune(state, b, v).slice(-1)])] };
    }
    // Un petit État menacé se met sous la garantie d'un grand.
    if (!defenseDe(state, a) && !protege(state, a) && !protege(state, b) && state.guerres.suzerain[b]! < 0 && r >= 0.3 && force(b) >= GARANT * force(a)) {
      const v = pire(a, b);
      if (v >= 0 && force(b) >= force(v)) return { genre: "guarantee", membres: [a, b], because: sourcesDeRancune(state, a, v).slice(-1) };
    }
    // Traverser le voisin pour atteindre l'ennemi.
    for (let v = 0; v < S; v++) if (v !== b && enGuerre(a, v) && voisins(b, v) && !enGuerre(b, v) && r >= 0 && !pacteEntre(state, "passage", a, b)) return { genre: "passage", membres: [a, b], contre: v };
    // Chacun a mieux à craindre que l'autre.
    if (r >= -0.3 && !lies(state, a, b) && !pacteEntre(state, "non_aggression", a, b) && !pacteEntre(state, "truce", a, b) && pire(a, b) >= 0 && pire(b, a) >= 0) return { genre: "non_aggression", membres: [a, b], duree: DUREE_DE_NON_AGRESSION };
    // L'eau manque des deux côtés d'un même fleuve.
    if (!pacteEntre(state, "waters", a, b) && r >= BROUILLE && (secheresse(a) ?? secheresse(b)) !== null && partagentUnFleuve(a, b)) {
      const [e, debut] = secheresse(a) !== null ? [a, secheresse(a)!] : [b, secheresse(b)!];
      const region = monde.region[tp.capitale[e]!]!;
      return { genre: "waters", membres: [a, b], because: monde.regionSeule[region] ? [] : [eventId("drought", debut, monde.regionIds[region]!)] };
    }
    const commerce = pacteEntre(state, "trade", a, b);
    if (commerce && monnaie && year - commerce.depuis >= ANCIEN && !pacteEntre(state, "coinage", a, b)) {
      const [faible, forte] = monnaie.prix[a]! >= monnaie.prix[b]! ? [a, b] : [b, a];
      if (monnaie.prix[faible]! >= PRIX_FAIBLE && monnaie.titre[forte]! >= MONNAIE_FORTE) return { genre: "coinage", membres: [faible, forte], because: [commerce.id] };
    }
    if (!commerce && r >= 0.2 && seCompletent(a, b)) return { genre: "trade", membres: [a, b] };
    // Trois pays qui s'entendent, d'un seul tenant : une seule barrière pour les trois.
    if (r >= 0.3 && state.economie.tresor[a]! >= 0 && state.economie.tresor[b]! >= 0 && !d.pactes.some((p) => p.genre === "tolls" && (p.membres.includes(a) || p.membres.includes(b)))) {
      for (let c = 0; c < S; c++) if (c !== a && c !== b && vit(c) && (voisins(a, c) || voisins(b, c)) && relation(a, c) >= 0.3 && relation(b, c) >= 0.3 && state.economie.tresor[c]! >= 0 && !d.pactes.some((p) => p.genre === "tolls" && p.membres.includes(c))) return { genre: "tolls", membres: [a, b, c] };
    }
    if (r >= 0 && maitreDeLaLoi(a) >= 0 && maitreDeLaLoi(a) === maitreDeLaLoi(b) && Math.min(state.states[a]!.stabilite, state.states[b]!.stabilite) < TRONE_QUI_VACILLE && !pacteEntre(state, "extradition", a, b)) return { genre: "extradition", membres: [a, b] };
    return null;
  };

  for (let a = 0; a < S; a++) {
    if ((year - state.startYear + a) % PAS !== 1 || !vit(a) || state.guerres.suzerain[a]! >= 0 || protege(state, a) || !tientParole(state, a, year, graine)) continue;
    if (Co.tirage(graine, 8_000_000 + a, 0) >= CHANCE_DE_SIGNER) continue;
    if (d.pactes.length >= PACTES_MAX) return;
    // Le voisin le mieux disposé d'abord.
    const autres = voisinsDe(a).filter((b) => b !== a && vit(b) && !enGuerre(a, b) && !protege(state, b) && tientParole(state, b, year, graine)).sort((x, y) => relation(a, y) - relation(a, x) || x - y);
    for (const b of autres) {
      const n = naissance(a, b);
      if (!n) continue;
      sceller(state, n, year, emit);
      break;
    }
  }
}
