import { CORPS_MAX, MAISONS_MAX, type FinDeCorps } from "../../corps";
import { CLES_D_INSTITUTIONS } from "../../societe";
import type { HistoryEvent } from "../simulate";
import * as Co from "./couches";
import type { CorpsSim } from "./corps";
import type { WorldSimState } from "./etat";
import { forceDeLEtat, tomber, type TravailGuerres } from "./guerres";
import type { Cause } from "./journal";
import { finirUnCorps, fonderUnCorps } from "./maisons";
import type { MondeSim } from "./monde";
import { rompre } from "./pactes";
import { changerDeMaitre, type TravailPolitique, peutDisparaitre } from "./politique";
import { religionPremiere } from "./religions";
import { pille } from "./territoires";
import { troubleDeLEtat } from "./trones";

/**
 * V4-279 (`specs/societes.md` §3.4) — les ligues : des corps qui ont une règle.
 * La ligue marchande unit des villes et ferme ses routes à qui en prend une ;
 * la ligue de défense naît d'un pacte qui a tenu, et peut devenir une
 * fédération, ou l'empire du plus fort ; l'union tient deux pays sous un trône
 * (elle naît d'une succession, `successions.ts`).
 */

type Emit = (event: HistoryEvent, cause?: Cause) => void;

const PAS = 5;
const GUILDE = CLES_D_INSTITUTIONS.indexOf("merchant_guild");
const FORTE = 0.5;
const FAIBLE = 0.25;
const VILLES_POUR_NAITRE = 3;
const MEMBRES_POUR_NAITRE = 3;
/** Une route pressée ne pousse pas les villes à s'unir chaque année : une fois sur quatre, tous les cinq ans. */
const CHANCE_DE_S_UNIR = 0.25;
const LIGUES_MARCHANDES_MAX = 3;
const ANCIEN = 20;
/** Ce que chacun verse à la caisse tous les cinq ans, et ce qu'un membre en guerre et à court en reçoit. */
const COTISATION = 0.1;
const SECOURS = 0.5;
const CAISSE_MAX = 5;
/** Les prix d'une fédération se rejoignent de cette part tous les cinq ans. */
const MONNAIE_COMMUNE = 0.5;
const REGNES_POUR_SE_FONDRE = 2;
const CRISE = 0.3;

export function stepLigues(state: WorldSimState, year: number, graine: number, monde: MondeSim, tp: TravailPolitique, tg: TravailGuerres, emit: Emit): void {
  const d = state.diplomatie;
  if (d === undefined) return;
  const S = state.states.length;
  const g = state.guerres;
  const { maitre } = state.politique;
  const { tresor } = state.economie;
  const vit = (e: number) => state.states[e]!.founded && state.states[e]!.mort === null;
  const force = (e: number) => forceDeLEtat(state, e, tp.pop[e]!);
  const finir = (c: CorpsSim, raison: FinDeCorps, because: string[] = []) => finirUnCorps(state, monde, c, raison, year, because, emit);

  // Le blocus répond la même année à qui occupe une ville de la ligue ; il se lève avec l'occupation.
  for (const c of d.corps) {
    if (c.genre !== "merchant_league") continue;
    const prise = c.maisons.find((i) => g.occupeePar[i]! >= 0);
    if (prise === undefined) delete c.blocus;
    else c.blocus = g.occupeePar[prise]!;
  }

  for (const c of [...d.corps]) {
    if (c.genre !== "union") continue;
    const [garde, autre] = c.membres as [number, number];
    if (!vit(autre) || !vit(garde)) {
      finir(c, "crowns_merged");
      continue;
    }
    // Une crise au trône commun, une guerre entre les deux, un suzerain de plus : chacun reprend sa couronne.
    if (g.suzerain[autre] !== garde || tp.guerre[autre * S + garde] === 1 || troubleDeLEtat(state, garde) >= CRISE) {
      if (g.suzerain[autre] === garde) g.suzerain[autre] = -1;
      finir(c, "crowns_parted");
      continue;
    }
    if (state.states[garde]!.reignOrdinal - c.regne! < REGNES_POUR_SE_FONDRE || year >= tp.convergence) continue;
    // Un État de la carte doit vivre encore au présent : c'est l'autre qui se fond en lui ; deux États de la carte restent deux pays.
    const [reste, fondu] = peutDisparaitre(state, autre, tp) ? [garde, autre] : peutDisparaitre(state, garde, tp) ? [autre, garde] : [garde, -1];
    if (fondu < 0) continue;
    for (let i = 0; i < maitre.length; i++) if (maitre[i] === fondu && state.sites[i]!.founded) changerDeMaitre(state, i, reste, year, tp);
    if (g.suzerain[reste] === fondu) g.suzerain[reste] = -1;
    finir(c, "crowns_merged");
    tomber(state, fondu, year, "union", { kind: "mariage", because: [c.id] }, monde, tp, tg, emit);
  }

  if ((year - state.startYear) % PAS !== 0) return;

  // Les villes marchandes : qui a encore une guilde reste, et nul trône ne doit en tenir plus de la moitié.
  const guilde = (i: number) => state.societe?.villes[i]?.find((x) => x[0] === GUILDE)?.[1] ?? 0;
  const moitie = (villes: readonly number[]) => villes.some((i) => maitre[i]! >= 0 && 2 * villes.filter((j) => maitre[j] === maitre[i]).length > villes.length);
  for (const c of [...d.corps]) {
    if (c.genre !== "merchant_league") continue;
    c.maisons = c.maisons.filter((i) => state.sites[i]!.founded && guilde(i) >= FAIBLE);
    if (c.maisons.length < 2) finir(c, "trade_ruined");
    else if (c.maisons.length > 2 && moitie(c.maisons)) finir(c, "swallowed");
    else if (!c.maisons.includes(c.siege)) c.siege = c.maisons[0]!;
  }
  const taxe = (e: number) => state.edits?.enVigueur[e]?.some((x) => x.politique === "tax") ?? false;
  const prises = new Set(d.corps.flatMap((c) => (c.genre === "merchant_league" ? c.maisons : [])));
  const marchandes = new Set(monde.siteIds.flatMap((_, i) => (state.sites[i]!.founded && !prises.has(i) && guilde(i) >= FORTE ? [i] : [])));
  for (const b of state.bandes ?? []) {
    if (!pille(b)) continue;
    presser([b.origine, ...b.liens], b.origine, b.because.slice(0, 1));
  }
  for (const i of [...marchandes]) if (maitre[i]! >= 0 && taxe(maitre[i]!)) presser([i], i, []);

  /** Des villes marchandes voisines d'un même mal s'unissent contre lui. */
  function presser(touchees: readonly number[], autour: number, because: string[]): void {
    if (!touchees.some((i) => marchandes.has(i)) || d!.corps.length >= CORPS_MAX || Co.tirage(graine, 9_600_000 + autour, 0) >= CHANCE_DE_S_UNIR) return;
    if (d!.corps.filter((c) => c.genre === "merchant_league").length >= LIGUES_MARCHANDES_MAX) return;
    const villes: number[] = touchees.filter((i) => marchandes.has(i));
    for (let k = 0; k < villes.length && villes.length < MAISONS_MAX; k++) for (const j of monde.voisins[villes[k]!]!) if (marchandes.has(j) && !villes.includes(j)) villes.push(j);
    if (villes.length < VILLES_POUR_NAITRE || moitie(villes)) return;
    const siege = villes.reduce((a, b) => (state.economie.richesse[b]! > state.economie.richesse[a]! ? b : a));
    fonderUnCorps(state, monde, { genre: "merchant_league", siege, maisons: villes, foi: -1, etat: -1 }, year, because, emit);
    for (const i of villes) marchandes.delete(i);
  }

  // Les ligues de défense et les fédérations, portées par leur pacte.
  for (const c of [...d.corps]) {
    if (c.genre !== "defence_league" && c.genre !== "federation") continue;
    const p = d.pactes.find((x) => x.id === c.pacte);
    if (!p || p.membres.length < 2) {
      finir(c, "pact_lost");
      continue;
    }
    c.membres = [...p.membres];
    c.maisons = p.membres.map((e) => tp.capitale[e]!).filter((i) => i >= 0);
    const chef = p.membres.reduce((a, b) => (force(b) > force(a) ? b : a));
    const autres = p.membres.filter((e) => e !== chef);
    if (tp.capitale[chef]! >= 0) c.siege = tp.capitale[chef]!;
    // L'empire du plus fort : qui pèse plus que tous les autres ensemble ne partage plus.
    if (autres.reduce((n, e) => n + force(e), 0) < force(chef) && year < tp.convergence && g.suzerain[chef]! < 0 && autres.every((e) => g.suzerain[e]! < 0 && !g.suzerain.includes(e))) {
      for (const e of autres) [g.suzerain[e], g.vassalDepuis[e]] = [chef, year];
      finir(c, "hegemon");
      rompre(state, p, null, "hegemon", year, [], emit);
      continue;
    }
    let caisse = c.caisse ?? 0;
    for (const e of p.membres) {
      if (tresor[e]! > COTISATION && tp.enGuerre[e] === 0 && caisse < CAISSE_MAX) [tresor[e], caisse] = [tresor[e]! - COTISATION, caisse + COTISATION];
      else if (tresor[e]! < 0 && tp.enGuerre[e] === 1) {
        const don = Math.min(SECOURS, caisse);
        [tresor[e], caisse] = [tresor[e]! + don, caisse - don];
      }
    }
    c.caisse = caisse;
    if (c.genre === "federation") {
      const m = state.monnaie;
      if (m) {
        const bas = Math.min(...p.membres.map((e) => m.prix[e]!));
        for (const e of p.membres) m.prix[e]! += MONNAIE_COMMUNE * (bas - m.prix[e]!);
      }
      continue;
    }
    if (year - c.depuis < ANCIEN || p.membres.length < MEMBRES_POUR_NAITRE || !memesGens(state, c.maisons)) continue;
    finir(c, "federated");
    fonderUnCorps(state, monde, { genre: "federation", siege: c.siege, maisons: c.maisons, foi: -1, etat: -1, membres: c.membres, pacte: p.id, caisse }, year, [c.id], emit);
  }
  for (const p of d.pactes) {
    if (p.genre !== "defence" || p.membres.length < MEMBRES_POUR_NAITRE || year - p.depuis < ANCIEN || d.corps.length >= CORPS_MAX || d.corps.some((c) => c.pacte === p.id)) continue;
    const maisons = p.membres.map((e) => tp.capitale[e]!);
    if (maisons.some((i) => i < 0)) continue;
    const chef = p.membres.reduce((a, b) => (force(b) > force(a) ? b : a));
    fonderUnCorps(state, monde, { genre: "defence_league", siege: tp.capitale[chef]!, maisons, foi: -1, etat: -1, membres: [...p.membres], pacte: p.id, caisse: 0 }, year, [p.id], emit);
  }
}

/** Toutes ces villes sont-elles d'une même foi, ou d'un même peuple ? */
function memesGens(state: WorldSimState, villes: readonly number[]): boolean {
  const r = state.religions;
  const fois = new Set(villes.map((i) => (r ? religionPremiere(r, i) : -1)));
  if (fois.size === 1 && !fois.has(-1)) return true;
  const { nbParts: K, parts } = state.population;
  const premier = (i: number) => {
    let best = 0;
    for (let k = 1; k < K; k++) if (parts[i * K + k]! > parts[i * K + best]!) best = k;
    return best;
  };
  return new Set(villes.map(premier)).size === 1;
}
