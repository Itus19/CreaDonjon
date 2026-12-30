import { affiniteDe, MEMBRES_MAX, MENACE, MENACE_PASSEE, menaceDe, PACTES_MAX, signeraient } from "../../pactes";
import type { HistoryEvent } from "../simulate";
import * as Co from "./couches";
import type { WorldSimState } from "./etat";
import { forceDe, rancuneContre, sourcesDeRancune } from "./guerres";
import { eventId, type Cause } from "./journal";
import { ecartDesMoeurs, gouteLaForce } from "./moeurs";
import { ligueDuPacte } from "./maisons";
import { defenseDe, protege, rompre, signer, tientParole, type PacteSim } from "./pactes";
import type { TravailPolitique } from "./politique";

/**
 * V4-279 (`specs/societes.md` §3.3) — un pacte naît d'une menace et finit avec
 * elle. Dans le pas de la politique, sans couche nouvelle : chaque État y pense
 * tous les cinq ans, son année à lui. Le tirage ne choisit que l'année, parmi
 * celles où la condition tient ; rien si le monde est au réglage simple.
 */

const PAS_DE_LA_DIPLOMATIE = 5;
/** Une fois sur deux, on parle encore de s'allier quand l'année passe. */
const CHANCE_DE_SIGNER = 0.5;
const LAWMAKER = 0;

type Emit = (event: HistoryEvent, cause?: Cause) => void;

export function stepDiplomatie(state: WorldSimState, year: number, graine: number, tp: TravailPolitique, emit: Emit): void {
  const d = state.diplomatie;
  if (d === undefined) return;
  const S = state.states.length;
  const vit = (e: number) => state.states[e]!.founded && state.states[e]!.mort === null && tp.capitale[e]! >= 0;
  const force = (e: number) => forceDe(tp.pop[e]!, state.economie.tresor[e]!, state.states[e]!.stabilite);
  const menace = (e: number, v: number) =>
    tp.voisin[e * S + v] === 0 || !vit(v)
      ? 0
      : menaceDe({ forceIci: force(e), forceLa: force(v), relation: state.politique.relation[e]![v]!, rancune: rancuneContre(state, e, v), gout: gouteLaForce(state, tp.capitale[v]!) });

  // 1. Ceux qui tiennent encore, et ceux qui n'ont plus de raison d'être.
  for (const p of [...d.pactes]) if (p.genre === "defence") finir(state, p, year, tp, vit, menace, emit);

  // 2. Qui craint le même voisin s'entend contre lui.
  for (let e = 0; e < S; e++) {
    if ((year - state.startYear + e) % PAS_DE_LA_DIPLOMATIE !== 0 || !vit(e) || state.guerres.suzerain[e]! >= 0 || defenseDe(state, e) || protege(state, e) || !tientParole(state, e, year, graine)) continue;
    let v = -1;
    let pire = 0;
    for (let x = 0; x < S; x++) {
      const m = x === e ? 0 : menace(e, x);
      if (m > pire) [v, pire] = [x, m];
    }
    if (v < 0 || pire < MENACE || Co.tirage(graine, 7_000_000 + e, 0) >= CHANCE_DE_SIGNER) continue;

    const entente = (x: number) => {
      const [ce, cx] = [tp.capitale[e]!, tp.capitale[x]!];
      const [fe, fx] = [state.religions?.religionDEtat[e] ?? -1, state.religions?.religionDEtat[x] ?? -1];
      const [re, rx] = [state.regimes?.axes[e], state.regimes?.axes[x]];
      return affiniteDe({ relation: state.politique.relation[e]![x]!, memeFoi: fe >= 0 && fe === fx, memePouvoir: !!re && !!rx && re[LAWMAKER] === rx[LAWMAKER], ecart: state.moeurs ? ecartDesMoeurs(state.moeurs, ce, cx) : 0 });
    };
    const enGuerre = (x: number) => tp.guerre[e * S + x] === 1;
    const signable = (x: number) => !enGuerre(x) && signeraient(Math.min(pire, menace(x, v)), entente(x));

    const cause = causeDeLaPeur(state, e, v);
    const ouvert = d.pactes.find((p) => p.genre === "defence" && p.contre === v && p.membres.length < MEMBRES_MAX && p.membres.every((x) => vit(x) && signable(x)));
    if (ouvert) {
      ouvert.membres.push(e);
      signer(state, ouvert, e, year, { kind: "pacte", because: [ouvert.id, ...cause] }, emit);
      continue;
    }
    if (d.pactes.length >= PACTES_MAX) continue;
    let avec = -1;
    let mieux = -Infinity;
    for (let x = 0; x < S; x++) {
      if (x === e || x === v || !vit(x) || state.guerres.suzerain[x]! >= 0 || defenseDe(state, x) || protege(state, x) || !signable(x) || !tientParole(state, x, year, graine)) continue;
      const note = 2 * menace(x, v) + entente(x);
      if (note > mieux) [avec, mieux] = [x, note];
    }
    if (avec < 0) continue;
    const pacte = { genre: "defence" as const, membres: [e, avec], contre: v };
    const id = signer(state, pacte, null, year, { kind: "pacte", because: [...new Set([...cause, ...causeDeLaPeur(state, avec, v)])] }, emit);
    d.pactes.push({ ...pacte, id, depuis: year });
  }
}

/** Ce que le voisin nous a fait, d'après les rancunes. */
const causeDeLaPeur = (state: WorldSimState, e: number, v: number): string[] => sourcesDeRancune(state, e, v).slice(-2);

function finir(state: WorldSimState, p: PacteSim, year: number, tp: TravailPolitique, vit: (e: number) => boolean, menace: (e: number, v: number) => number, emit: Emit): void {
  const S = state.states.length;
  const fini = () => !state.diplomatie!.pactes.includes(p);
  const chute = (e: number) => (state.states[e]!.mort === null ? [] : [eventId("state_fall", state.states[e]!.mort!, state.states[e]!.id)]);
  // §3.4 : une ligue survit à l'ennemi qui l'a fait naître, et à la peur.
  const ligue = ligueDuPacte(state, p.id) !== undefined;
  if (ligue && p.contre >= 0 && !vit(p.contre)) p.contre = -1;
  if (!ligue && !vit(p.contre)) return void rompre(state, p, null, "enemy_gone", year, chute(p.contre), emit);
  for (const m of [...p.membres]) {
    if (fini()) return;
    if (!vit(m)) rompre(state, p, m, "member_gone", year, chute(m), emit);
    else if (p.contre >= 0 && state.guerres.suzerain[m] === p.contre) rompre(state, p, m, "submitted", year, [], emit);
    // Une guerre de la carte, ou un suzerain que l'on suit, a mis deux signataires face à face.
    else if (p.membres.some((x) => tp.guerre[m * S + x] === 1)) rompre(state, p, m, "war", year, [], emit);
  }
  if (!ligue && !fini() && year > p.depuis && (year - p.depuis) % PAS_DE_LA_DIPLOMATIE === 0 && p.membres.every((m) => menace(m, p.contre) < MENACE_PASSEE)) rompre(state, p, null, "threat_gone", year, [], emit);
}
