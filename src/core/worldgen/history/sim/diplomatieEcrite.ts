import { CATALOGUE_DES_CORPS, CORPS_MAX, MAISONS_MAX } from "../../corps";
import { MEMBRES_MAX, PACTES_MAX } from "../../pactes";
import type { PouvoirEcrit } from "../../politiqueEnVille";
import { CLES_D_INSTITUTIONS } from "../../societe";
import type { HistoryEvent } from "../simulate";
import type { WorldSimState } from "./etat";
import type { Cause } from "./journal";
import { finirUnCorps, fonderUnCorps } from "./maisons";
import { defenseDe, pacteEntre, rompre, sceller, signer } from "./pactes";
import { religionPremiere } from "./religions";

/**
 * V4-279 (`specs/societes.md` §3.10) — la main du MJ : les pactes et les corps
 * écrits dans le bloc « Régime » d'une capitale. Ce qui est écrit l'emporte, et
 * le pas annuel part de là : un pacte écrit ne finit pas de lui-même (il se
 * trahit encore, et une guerre le rompt) ; un pacte défait est rompu. La ligne
 * effacée, le monde reprend la main. Rien dans un monde au réglage simple.
 */

type Emit = (event: HistoryEvent, cause?: Cause) => void;

const sansAccents = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase();

/** `i` : la capitale de l'État `e`, par indice. */
export function ecrireLesAlliances(state: WorldSimState, i: number, e: number, ecrit: Pick<PouvoirEcrit, "pacts" | "bodies">, emit: Emit): void {
  const d = state.diplomatie;
  if (d === undefined) return;
  const year = state.year;
  const monde = { siteIds: state.sites.map((s) => s.id) };

  for (const p of d.pactes) if (p.ecrit === e) delete p.ecrit;
  for (const { pact, with: avec, posed } of ecrit.pacts ?? []) {
    const x = state.states.findIndex((s, k) => k !== e && s.founded && s.mort === null && sansAccents(s.name) === sansAccents(avec));
    if (x < 0) continue;
    const deja = pacteEntre(state, pact, e, x);
    if (!posed) {
      if (deja) rompre(state, deja, deja.membres.length > 2 ? e : null, "decreed", year, [], emit);
      continue;
    }
    if (deja) {
      deja.ecrit = e;
      continue;
    }
    // Un État n'a qu'un pacte de défense à la fois : il entre dans celui de l'autre, ou l'autre dans le sien.
    const [sien, autre] = pact === "defence" ? [defenseDe(state, e), defenseDe(state, x)] : [];
    if (sien && autre) rompre(state, autre, x, "decreed", year, [], emit);
    const ouvert = sien ?? autre;
    if (ouvert && d.pactes.includes(ouvert) && ouvert.membres.length < MEMBRES_MAX) {
      const entre = ouvert === sien ? x : e;
      ouvert.membres.push(entre);
      ouvert.ecrit = e;
      signer(state, ouvert, entre, year, [ouvert.id], emit);
      continue;
    }
    if (d.pactes.length >= PACTES_MAX) continue;
    // Le plus petit d'abord : c'est lui qu'on garantit, et lui qui suit la monnaie de l'autre.
    const poids = (s: number) => state.politique.maitre.reduce((n, m, k) => n + (m === s ? state.population.pop[k]! : 0), 0);
    sceller(state, { genre: pact, membres: poids(e) <= poids(x) ? [e, x] : [x, e] }, year, emit);
    d.pactes[d.pactes.length - 1]!.ecrit = e;
  }

  const ici = d.corps.filter((c) => c.siege === i);
  for (const c of ici) delete c.ecrit;
  for (const { body, posed } of ecrit.bodies ?? []) {
    const deja = ici.find((c) => c.genre === body);
    if (!posed) {
      if (deja) finirUnCorps(state, monde, deja, "decreed", year, [], emit);
      continue;
    }
    if (!deja) {
      if (d.corps.length >= CORPS_MAX) continue;
      const rang = CLES_D_INSTITUTIONS.indexOf(CATALOGUE_DES_CORPS[body].institution!);
      const foi = (k: number) => (state.religions ? religionPremiere(state.religions, k) : -1);
      const memeFoi = body === "church" ? foi(i) : -1;
      const maisons = state.politique.maitre.flatMap((m, k) => (k !== i && m === e && state.sites[k]!.founded && state.societe?.villes[k]?.some((x) => x[0] === rang) && (memeFoi < 0 || foi(k) === memeFoi) ? [k] : []));
      fonderUnCorps(state, monde, { genre: body, siege: i, maisons: [i, ...maisons].slice(0, MAISONS_MAX), foi: memeFoi, etat: -1 }, year, [], emit);
    }
    (deja ?? d.corps[d.corps.length - 1]!).ecrit = true;
  }
}
