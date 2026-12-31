import { CATALOGUE_DES_CORPS, CORPS_MAX, GENRES_DE_CORPS, LIGUES, MAISONS_MAX, type FinDeCorps, type GenreDeCorps } from "../../corps";
import { corpsPermis } from "../../guilde";
import type { HistorySummary } from "../../../schemas/blocks/historySummary";
import { MAGIE_CONNUE } from "../../puissances";
import { CLES_DE_TRACES, type CleDeTrace } from "../../reponses";
import { CLES_D_INSTITUTIONS } from "../../societe";
import type { HistoryEvent } from "../simulate";
import * as Co from "./couches";
import type { WorldSimState } from "./etat";
import { eventId, type Cause } from "./journal";
import type { MondeSim } from "./monde";
import { finirUnCorps, fonderUnCorps } from "./maisons";
import { routesOuvertes } from "./pactes";
import { centresDesReligions, cheminsVers } from "./pelerinages";
import type { TravailPolitique } from "./politique";
import { religionPremiere } from "./religions";

/**
 * V4-279 (`specs/societes.md` §3.5) — les corps vivants : ce qui les fait
 * naître, ce qui leur ouvre ou leur ferme des maisons, et ce qui les finit.
 * Dans le pas de la politique, tous les cinq ans, sans couche nouvelle. Ce
 * qu'ils changent est lu là où cela pèse (guerres, légitimité, crédit, savoirs,
 * garde des routes, convois), par les lectures d'en bas.
 */

type Emit = (event: HistoryEvent, cause?: Cause) => void;

export interface CorpsSim {
  /** L'événement de sa fondation. */
  id: string;
  genre: GenreDeCorps;
  /** La ville du siège, par indice. */
  siege: number;
  depuis: number;
  /** Les villes où il a une maison, le siège compris, par indice. */
  maisons: number[];
  /** La foi d'une Église ou d'une confrérie (rang dans `religions.ids`) ; −1 : aucune. */
  foi: number;
  /** L'État qui a donné sa charte à une compagnie ; −1 : il n'est d'aucun État. */
  etat: number;
  /** §3.4 — les États d'une ligue, par indice ; d'une union, celui qui règne d'abord. */
  membres?: number[];
  /** §3.10 — le MJ l'a écrit : il ne finit pas de lui-même. */
  ecrit?: true;
  /** Le pacte de défense qui porte une ligue ou une fédération. */
  pacte?: string;
  /** La caisse commune d'une ligue de défense, en années de recette. */
  caisse?: number;
  /** V4-352 — d'une guilde d'aventure : les primes que ses commanditaires ne lui ont pas payées. */
  impayees?: number;
  /** D'une union : le règne sous lequel elle s'est faite. */
  regne?: number;
  /** D'une ligue marchande ou d'un sanctuaire neutre : à qui il ferme ses routes. */
  blocus?: number;
}

const PAS = 5;
const PAS_DES_PELERINS = 25;
/** Une institution fonde un corps à partir de là, depuis vingt ans ; sa maison ferme sous la moitié. */
const FORTE = 0.5;
const FAIBLE = 0.25;
const ANCIENNE = 20;
const MAISONS_POUR_NAITRE = 3;
const ETATS_POUR_NAITRE = 2;
/** Deux maisons sont reliées à trois étapes au plus, comme un pèlerinage. */
const ETAPES = 3;
/** Un comptoir est loin : deux à quatre étapes. */
const ETAPES_DU_COMPTOIR = 4;
/** Une guilde riche devient une banque. */
const RICHE = 1.3;
/** Une même institution ne se donne pas plus de tant de têtes dans un monde : la place reste aux autres (choix maison). */
const TETES_MAX = 6;
const SCHISME_RECENT = 50;
/** Un trône endetté mais solide saisit les biens d'un ordre ou d'une banque, une fois sur dix tous les cinq ans. */
const TRESOR_QUI_SAISIT = -1;
const POIGNE_QUI_SAISIT = 0.5;
const CHANCE_DE_SAISIR = 0.1;
const BUTIN = 1;
const TRESOR_EN_FAILLITE = -1.5;
/** Ce que le commerce lointain rapporte à la ville du siège, tous les cinq ans. */
const GAIN_DU_COMPTOIR = 1.01;

const RANG = (cle: string) => (CLES_D_INSTITUTIONS as readonly string[]).indexOf(cle);
const TRACE = (cle: CleDeTrace) => CLES_DE_TRACES.indexOf(cle);
const aLaTrace = (state: WorldSimState, i: number, cle: CleDeTrace) => state.reponses?.traces[i]?.some((x) => x[0] === TRACE(cle)) ?? false;

/** Les voisinages déjà parcourus : ils ne changent que si une ville naît ou meurt. */
const VOISINAGES = new WeakMap<MondeSim, { habitees: Uint8Array; vues: Map<number, Map<number, number>> }>();

/** Les villes à `max` étapes au plus de `i`, avec leur distance ; `i` compris. */
export function autour(state: WorldSimState, monde: MondeSim, i: number, max: number): Map<number, number> {
  const connus = VOISINAGES.get(monde)!.vues;
  const cle = i * 8 + max;
  let vues = connus.get(cle);
  if (!vues) connus.set(cle, (vues = parcourir(state, monde, i, max)));
  return vues;
}

/** En tête du pas : les villes habitées ont-elles changé ? */
export function relireLesVoisinages(state: WorldSimState, monde: MondeSim): void {
  const n = monde.siteIds.length;
  let v = VOISINAGES.get(monde);
  if (!v) VOISINAGES.set(monde, (v = { habitees: new Uint8Array(n), vues: new Map() }));
  for (let i = 0; i < n; i++) {
    const h = state.sites[i]!.founded ? 1 : 0;
    if (v.habitees[i] === h) continue;
    v.habitees[i] = h;
    v.vues.clear();
  }
}

function parcourir(state: WorldSimState, monde: MondeSim, i: number, max: number): Map<number, number> {
  const vues = new Map([[i, 0]]);
  let front = [i];
  for (let pas = 1; pas <= max && front.length > 0; pas++) {
    const apres: number[] = [];
    for (const x of front) for (const j of monde.voisins[x]!) if (!vues.has(j) && state.sites[j]!.founded) {
      vues.set(j, pas);
      apres.push(j);
    }
    front = apres;
  }
  return vues;
}

export function stepCorps(state: WorldSimState, year: number, graine: number, monde: MondeSim, tp: TravailPolitique, centresDeLaCarte: ArrayLike<number>, emit: Emit): void {
  const d = state.diplomatie;
  if (d === undefined || (year - state.startYear) % PAS !== 0) return;
  const n = monde.siteIds.length;
  relireLesVoisinages(state, monde);
  const S = state.states.length;
  const maitre = state.politique.maitre;
  const r = state.religions;
  const vivante = (i: number) => state.sites[i]!.founded;
  const vit = (e: number) => state.states[e]!.founded && state.states[e]!.mort === null;
  // La foi première d'une ville ne change pas pendant ce pas : lue une fois.
  const fois = new Int32Array(n).fill(-2);
  const foi = (i: number) => (fois[i] !== -2 ? fois[i]! : (fois[i] = r ? religionPremiere(r, i) : -1));
  const institution = (i: number, rang: number) => state.societe?.villes[i]?.find((x) => x[0] === rang);
  const etatsDe = (villes: readonly number[]) => new Set(villes.map((i) => maitre[i]!).filter((e) => e >= 0)).size;

  const finir = (c: CorpsSim, raison: FinDeCorps, because: string[] = []) => finirUnCorps(state, monde, c, raison, year, because, emit);
  const fonder = (genre: GenreDeCorps, siege: number, maisons: number[], because: string[], plus: { foi?: number; etat?: number } = {}) => {
    fonderUnCorps(state, monde, { genre, siege, maisons, foi: plus.foi ?? -1, etat: plus.etat ?? -1 }, year, because, emit);
  };

  // 1. Ceux d'hier : leurs maisons, puis ce qui les finit.
  for (const c of [...d.corps]) {
    // La guilde d'aventure a son pas (`guilde.ts`), avec les maisons dont elle est faite.
    if (LIGUES.has(c.genre) || c.ecrit || c.genre === "adventurers_guild") continue;
    if (c.genre === "council_of_faiths") {
      // Un siège peut passer d'une ville à l'autre : il suffit que chaque Église tienne encore la ville où elle s'était assise, et que la paix dure chez l'une.
      const eglises = new Set(c.maisons.map((i) => d.corps.find((x) => x.genre === "church" && x.maisons.includes(i))));
      if (eglises.has(undefined) || eglises.size < 2 || !c.maisons.some((i) => aLaTrace(state, i, "religious_peace"))) finir(c, "council_broken");
      continue;
    }
    if (c.genre === "chartered_company") {
      const [ici, la] = c.maisons as [number, number];
      const e = c.etat;
      if (!vit(e) || !vivante(ici) || maitre[ici] !== e || !state.edits?.enVigueur[e]?.some((x) => x.politique === "monopoly")) finir(c, "charter_withdrawn");
      else if (state.economie.tresor[e]! <= TRESOR_EN_FAILLITE) finir(c, "bankrupt");
      else if (!vivante(la) || (maitre[la]! >= 0 && tp.guerre[e * S + maitre[la]!] === 1)) finir(c, "counter_lost");
      else state.economie.richesse[ici]! *= GAIN_DU_COMPTOIR;
      continue;
    }
    if (c.genre === "brotherhood") {
      if (!vivante(c.siege) || foi(c.siege) !== c.foi) finir(c, "shrine_fallen");
      else c.maisons = c.maisons.filter((i) => i === c.siege || vivante(i));
      continue;
    }
    const rang = RANG(CATALOGUE_DES_CORPS[c.genre].institution!);
    // Un trône aux abois se sert chez qui a des coffres.
    if (c.genre === "military_order" || c.genre === "bank") {
      const e = maitre[c.siege]!;
      if (e >= 0 && vit(e) && state.economie.tresor[e]! < TRESOR_QUI_SAISIT && state.states[e]!.stabilite >= POIGNE_QUI_SAISIT && Co.tirage(graine, 9_500_000 + c.siege, rang) < CHANCE_DE_SAISIR) {
        for (const i of c.maisons) if (maitre[i] === e) {
          const x = institution(i, rang);
          if (x) x[1] = Math.max(0, x[1] - FORTE);
        }
        state.economie.tresor[e]! += BUTIN;
        const dette = state.monnaie?.detteEn[e] ?? null;
        finir(c, "seized", dette === null ? [] : [eventId("debt", dette, state.states[e]!.id)]);
        continue;
      }
    }
    const avant = c.maisons;
    c.maisons = avant.filter((i) => vivante(i) && (institution(i, rang)?.[1] ?? 0) >= FAIBLE && (c.foi < 0 || foi(i) === c.foi));
    if (c.maisons.length < 2) {
      finir(c, ...pourquoi(c, avant));
      continue;
    }
    if (!c.maisons.includes(c.siege)) c.siege = doyenne(c.maisons, rang);
  }

  /** Ce qui a fermé les maisons d'un corps. */
  function pourquoi(c: CorpsSim, avant: readonly number[]): [FinDeCorps, string[]] {
    if (c.genre === "church" && r) {
      const courant = r.ids.findIndex((_, k) => r.parent[k] === c.foi && r.naissance[k] !== null && year - r.naissance[k]! <= SCHISME_RECENT);
      return courant < 0 ? ["lost_faith", []] : ["schism", [eventId("schism", r.naissance[courant]!, r.ids[courant]!)]];
    }
    if (c.genre === "military_order") return ["peace", []];
    if (c.genre === "guild_league" || c.genre === "bank") return ["trade_ruined", []];
    if (avant.some((i) => aLaTrace(state, i, "magic_ban"))) return ["magic_banned", []];
    return [avant.some((i) => aLaTrace(state, i, "inquisition")) ? "purged" : "scattered", []];
  }

  /** La plus ancienne des maisons, la première de la carte à égalité. */
  function doyenne(villes: readonly number[], rang: number): number {
    let choisie = villes[0]!;
    for (const i of villes) if ((institution(i, rang)?.[2] ?? Infinity) < (institution(choisie, rang)?.[2] ?? Infinity)) choisie = i;
    return choisie;
  }

  // 2. La même institution, forte dans trois villes reliées de deux États, se donne une tête ; une ville de plus rejoint celle qui existe.
  const commerce = routesOuvertes(state);
  const p = state.population;
  const peuples = new Int32Array(n).fill(-1);
  const peuple = (i: number) => {
    if (peuples[i]! >= 0) return peuples[i]!;
    let best = 0;
    for (let k = 1; k < p.nbParts; k++) if (p.parts[i * p.nbParts + k]! > p.parts[i * p.nbParts + best]!) best = k;
    return (peuples[i] = best);
  };
  /** Ce qui unit deux villes : un traité de commerce pour les guildes, une foi pour les temples ; sinon l'une ou l'autre des parentés. */
  const seTiennent = (cle: string, i: number, j: number): boolean => {
    if (cle === "merchant_guild") return maitre[i] === maitre[j] || (maitre[i]! >= 0 && maitre[j]! >= 0 && commerce?.[maitre[i]! * S + maitre[j]!] === 2);
    const memeFoi = foi(i) >= 0 && foi(i) === foi(j);
    return cle === "temple_order" ? memeFoi : memeFoi || peuple(i) === peuple(j);
  };
  // Les institutions fortes et anciennes, relevées en un seul passage : par rang, `[ville, année]`.
  const relevees = new Map<number, [number, number][]>();
  for (let i = 0; i < n; i++) {
    if (!vivante(i)) continue;
    for (const x of state.societe?.villes[i] ?? []) {
      if (x[1] < FORTE || year - x[2] < ANCIENNE) continue;
      const liste = relevees.get(x[0]);
      if (liste) liste.push([i, x[2]]);
      else relevees.set(x[0], [[i, x[2]]]);
    }
  }
  for (const cle of ["temple_order", "military_order", "merchant_guild", "school"] as const) {
    const rang = RANG(cle);
    const genres = GENRES_DE_CORPS.filter((g) => CATALOGUE_DES_CORPS[g].institution === cle);
    const prises = new Set(d.corps.flatMap((c) => (genres.includes(c.genre) ? c.maisons : [])));
    const fortes = (relevees.get(rang) ?? []).filter(([i]) => !prises.has(i)).sort((a, b) => a[1] - b[1] || a[0] - b[0]).map(([i]) => i);
    if (fortes.length === 0) continue;
    const libres = new Set(fortes);
    const rangs = new Map(fortes.map((i, k) => [i, k]));
    for (const i of fortes) {
      if (!libres.has(i)) continue;
      const pres = autour(state, monde, i, ETAPES);
      const dela = d.corps.find((c) => genres.includes(c.genre) && c.maisons.length < MAISONS_MAX && c.maisons.some((j) => pres.has(j) && seTiennent(cle, i, j)) && (c.foi < 0 || c.foi === foi(i)));
      if (dela) {
        dela.maisons.push(i);
        libres.delete(i);
        continue;
      }
      if (d.corps.length >= CORPS_MAX || d.corps.filter((c) => genres.includes(c.genre)).length >= TETES_MAX) continue;
      // Les sœurs se cherchent parmi les voisines, la plus ancienne d'abord.
      const soeurs: number[] = [];
      for (const j of pres.keys()) if (libres.has(j) && seTiennent(cle, i, j)) soeurs.push(j);
      const maisons = soeurs.sort((a, b) => rangs.get(a)! - rangs.get(b)!).slice(0, MAISONS_MAX);
      if (maisons.length < MAISONS_POUR_NAITRE || etatsDe(maisons) < ETATS_POUR_NAITRE) continue;
      // Une foi n'a qu'une Église.
      if (cle === "temple_order" && d.corps.some((c) => c.genre === "church" && c.foi === foi(i))) continue;
      const genre: GenreDeCorps = cle === "temple_order" ? "church" : cle === "military_order" ? "military_order" : cle === "merchant_guild" ? (state.economie.richesse[i]! >= RICHE ? "bank" : "guild_league") : (state.puissances?.magie[i] ?? 0) >= MAGIE_CONNUE ? "circle" : "university";
      fonder(genre, i, maisons, [eventId("institution_founded", institution(i, rang)![2], `${monde.siteIds[i]!}:${cle}`)], cle === "temple_order" ? { foi: foi(i) } : {});
      for (const j of maisons) libres.delete(j);
    }
  }

  // 3. Deux Églises qui ont chacune admis l'autre se réunissent.
  if (d.corps.length < CORPS_MAX && !d.corps.some((c) => c.genre === "council_of_faiths")) {
    const enPaix = d.corps.filter((c) => c.genre === "church" && aLaTrace(state, c.siege, "religious_peace"));
    if (enPaix.length >= 2) fonder("council_of_faiths", enPaix[0]!.siege, enPaix.slice(0, 2).map((c) => c.siege), enPaix.slice(0, 2).map((c) => c.id));
  }

  // 4. Un monopole donné à une guilde forte devient une compagnie, si elle a où aller.
  for (let e = 0; e < S && d.corps.length < CORPS_MAX; e++) {
    const edit = vit(e) ? state.edits?.enVigueur[e]?.find((x) => x.politique === "monopoly") : undefined;
    if (!edit || state.economie.tresor[e]! < 0 || d.corps.some((c) => c.etat === e)) continue;
    let ici = -1;
    for (let i = 0; i < n; i++) if (maitre[i] === e && vivante(i) && (institution(i, RANG("merchant_guild"))?.[1] ?? 0) >= FORTE && (ici < 0 || state.economie.richesse[i]! > state.economie.richesse[ici]!)) ici = i;
    if (ici < 0) continue;
    let la = -1;
    let loin = 1;
    for (const [j, etapes] of autour(state, monde, ici, ETAPES_DU_COMPTOIR)) {
      const f = maitre[j]!;
      if (f < 0 || f === e || tp.guerre[e * S + f] === 1) continue;
      if (etapes > loin || (etapes === loin && la >= 0 && state.economie.richesse[j]! > state.economie.richesse[la]!)) [la, loin] = [j, etapes];
    }
    if (la >= 0) fonder("chartered_company", ici, [ici, la], [eventId("edict", edit.depuis, `${state.states[e]!.id}:${edit.politique}:${edit.famille}:issued`)], { etat: e });
  }

  // 5. Sur le chemin d'un sanctuaire que l'on vient voir de plusieurs pays, une confrérie ouvre ses maisons.
  if (r && (year - state.startYear) % PAS_DES_PELERINS === 0 && d.corps.length < CORPS_MAX) {
    const premieres = Int32Array.from({ length: n }, (_, i) => (vivante(i) ? foi(i) : -1));
    centresDesReligions(state, premieres, centresDeLaCarte).forEach((centre, k) => {
      if (centre < 0 || d.corps.length >= CORPS_MAX || (institution(centre, RANG("temple_order"))?.[1] ?? 0) < FORTE || d.corps.some((c) => c.genre === "brotherhood" && c.foi === k)) return;
      const etapes = cheminsVers(monde, centre, (i) => premieres[i] === k, (i, j) => vivante(i) && vivante(j)).map((x) => x.de);
      const maisons = [centre, ...etapes].slice(0, MAISONS_MAX);
      if (maisons.length > MAISONS_POUR_NAITRE && etatsDe(maisons) >= ETATS_POUR_NAITRE) fonder("brotherhood", centre, maisons, [eventId("institution_founded", institution(centre, RANG("temple_order"))![2], `${monde.siteIds[centre]!}:temple_order`)], { foi: k });
    });
  }
}

/** Les corps du présent : `[genre, siège, maisons, depuis, foi, États, le nom du siège]`. */
export function corpsDuPresent(state: WorldSimState, monde: Pick<MondeSim, "siteIds" | "guilde">, nomDe: (siteId: string) => string): NonNullable<NonNullable<HistorySummary["present"]>["bodies"]> {
  return (state.diplomatie?.corps ?? []).filter((c) => c.genre !== "adventurers_guild" || corpsPermis(monde.guilde)).map((c) => [c.genre, monde.siteIds[c.siege]!, c.maisons.map((i) => monde.siteIds[i]!), c.depuis, c.foi >= 0 ? (state.religions?.ids[c.foi] ?? null) : null, (c.membres ?? (c.etat >= 0 ? [c.etat] : [])).map((e) => state.states[e]!.id), nomDe(monde.siteIds[c.siege]!)]);
}
