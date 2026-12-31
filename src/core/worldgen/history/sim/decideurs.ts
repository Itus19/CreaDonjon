import { NB_AXES } from "../../moeurs";
import { pencher, type Choix, type Contexte, type PersonneEnPlace } from "../../decisions";
import { ambitionDe, ecartsDe, graineDuSiege, polesDe, type Decideur, type GenreDeSiege } from "../../sieges";
import type { WorldSimState } from "./etat";
import type { MondeSim } from "./monde";

/**
 * V4-268 (spec §33.5, §33.6, ADR 0212) — les personnes en place, lues par les
 * couches qui tirent déjà. Un service, pas une couche : aucun pas annuel, aucun
 * tirage. Une couche demande qui décide, multiplie son taux par `facteur`, et,
 * si le fait arrive, met `signer()` dans sa cause. Au réglage qui n'est pas
 * « décident », le facteur vaut 1 et rien n'est signé : l'histoire est la même
 * à l'octet près. Seules les rancunes se gardent.
 */

/** Une rancune : qui la porte et contre qui (indices d'États), l'année, le rang de qui l'a eue, le fait d'où elle vient. */
export type RancuneDePersonne = [porteur: number, contre: number, annee: number, rang: number, source: string];
export interface PersonnesSim {
  rancunes: RancuneDePersonne[];
}
export const personnesInitiales = (): PersonnesSim => ({ rancunes: [] });

/** Au plus tant de rancunes par trône : la plus vieille s'oublie. */
export const RANCUNES_MAX = 3;
/** Une rancune passe à l'enfant, puis à l'enfant de l'enfant, et s'éteint. */
export const GENERATIONS_DE_RANCUNE = 2;
/** Une maison de la ville, qui n'a pas de règne au journal, change de tête tous les tant d'ans. */
const GENERATION_D_UNE_MAISON = 25;
/** Le commandement, comme `history/titulaires.ts`. */
const GENERATION_DU_COMMANDEMENT = 10;

/** Ce qui se recalcule : rien n'en est gardé d'une année à l'autre, sauf ce qu'une graine redonne. */
export interface TravailPersonnes {
  annee: number;
  /** Les personnes déjà lues cette année. */
  lues: Map<string, PersonneEnPlace>;
  /** Celles qui ont déjà décidé cette année : une décision par personne et par an. */
  prises: Set<string>;
  /** Le caractère d'un siège, qui ne dépend que de sa graine. */
  ecarts: Map<string, number[]>;
}
export const travailPersonnes = (): TravailPersonnes => ({ annee: NaN, lues: new Map(), prises: new Set(), ecarts: new Map() });

interface Siege {
  genre: GenreDeSiege;
  id: string;
  rang: number;
  /** La ville dont elle porte les mœurs (−1 : aucune). */
  ville: number;
  /** L'État dont elle tient le trône, pour ses rancunes (−1 : aucun). */
  trone: number;
}

export interface QuiDecide {
  facteur: number;
  /** Le fait arrive : la personne a décidé, elle le signe. À étaler dans la cause. */
  signer(): { par?: Decideur };
}
const PERSONNE: QuiDecide = { facteur: 1, signer: () => ({}) };
/** Tout le monde a déjà décidé cette année. */
const PLUS_PERSONNE: QuiDecide = { facteur: 0, signer: () => ({}) };

const cleDe = (s: Siege) => `${s.genre}:${s.id}:${s.rang}`;

function lire(state: WorldSimState, monde: MondeSim, s: Siege): PersonneEnPlace {
  const t = monde.personnes!;
  const cle = cleDe(s);
  const deja = t.lues.get(cle);
  if (deja) return deja;
  const graine = graineDuSiege(monde.graine, s.genre, s.id, s.rang);
  let ecarts = t.ecarts.get(cle);
  if (!ecarts) t.ecarts.set(cle, (ecarts = ecartsDe(graine)));
  const poles = polesDe(graine, state.moeurs && s.ville >= 0 ? state.moeurs.villes.slice(s.ville * NB_AXES, (s.ville + 1) * NB_AXES) : []);
  const defaite = defaiteDe(state, s) !== null;
  const p: PersonneEnPlace = { genre: s.genre, ecarts, poles, ambition: ambitionDe(graine, s.genre, poles, defaite), defaite };
  t.lues.set(cle, p);
  return p;
}

const rancunesDe = (state: WorldSimState, e: number): RancuneDePersonne[] =>
  (state.personnes?.rancunes ?? []).filter((r) => r[0] === e && state.states[e]!.reignOrdinal - r[3] <= GENERATIONS_DE_RANCUNE && state.states[r[1]]!.founded && state.states[r[1]]!.mort === null);

/** Le trône `a` en veut-il à celui de `b` ? */
export const enVeutA = (state: WorldSimState, a: number, b: number): boolean => state.personnes !== undefined && rancunesDe(state, a).some((r) => r[1] === b);

/** La défaite que cette personne a trouvée en arrivant : celle du règne d'avant. */
function defaiteDe(state: WorldSimState, s: Siege): number | null {
  if (s.trone < 0) return null;
  return rancunesDe(state, s.trone).find((r) => r[4].startsWith("war_end:") && r[3] === s.rang - 1)?.[2] ?? null;
}

/** Un trône prend une rancune contre un autre, pour un fait du journal. */
export function garderRancune(state: WorldSimState, e: number, contre: number, year: number, source: string): void {
  const p = state.personnes;
  if (!p || e < 0 || contre < 0 || e === contre) return;
  const siennes = rancunesDe(state, e).filter((r) => r[1] !== contre);
  siennes.push([e, contre, year, state.states[e]!.reignOrdinal, source]);
  p.rancunes = [...p.rancunes.filter((r) => r[0] !== e && state.states[r[0]]!.mort === null), ...siennes.slice(-RANCUNES_MAX)];
}

/** Une autre maison prend le trône : elle ne porte pas les rancunes de celle d'avant. */
export function oublierLesRancunes(state: WorldSimState, e: number): void {
  if (state.personnes) state.personnes.rancunes = state.personnes.rancunes.filter((r) => r[0] !== e);
}

/** La première de ces personnes qui n'a encore rien décidé cette année. */
function quiDecide(state: WorldSimState, monde: MondeSim, choix: Choix, year: number, sieges: readonly Siege[], ctx?: (s: Siege) => Contexte): QuiDecide {
  const t = monde.personnes!;
  if (t.annee !== year) {
    t.annee = year;
    t.lues.clear();
    t.prises.clear();
  }
  const s = sieges.find((x) => !t.prises.has(cleDe(x)));
  if (!s) return PLUS_PERSONNE;
  const p = lire(state, monde, s);
  const { facteur, raisons } = pencher(choix, p, ctx?.(s));
  return {
    facteur,
    signer: () => {
      t.prises.add(cleDe(s));
      return { par: { genre: s.genre, id: s.id, rang: s.rang, poles: [...p.poles], defaite: defaiteDe(state, s), raisons } };
    },
  };
}

const trone = (state: WorldSimState, e: number, ville: number): Siege => ({ genre: "throne", id: state.states[e]!.id, rang: state.states[e]!.reignOrdinal, ville, trone: e });
const commandement = (state: WorldSimState, e: number, ville: number, year: number): Siege => ({
  genre: "command",
  id: state.states[e]!.id,
  rang: Math.floor((year - (state.states[e]!.naissance ?? state.startYear)) / GENERATION_DU_COMMANDEMENT),
  ville,
  trone: -1,
});
const maison = (state: WorldSimState, monde: MondeSim, i: number, year: number): Siege => ({ genre: "house", id: monde.siteIds[i]!, rang: Math.floor((year - state.startYear) / GENERATION_D_UNE_MAISON), ville: i, trone: -1 });

/** Ce que la rancune de ce trône change face à `cible`, parmi tous ceux qu'il pourrait viser. */
function rancuneFaceA(state: WorldSimState, s: Siege, cible: number, possibles: (x: number) => boolean): Contexte {
  const r = s.trone < 0 ? [] : rancunesDe(state, s.trone);
  if (r.length === 0) return {};
  let nombre = 0;
  for (let x = 0; x < state.states.length; x++) if (x === cible || possibles(x)) nombre += 1;
  return { rancune: { contre: r.some((x) => x[1] === cible), part: r.filter((x) => x[1] === cible || possibles(x[1])).length / nombre } };
}

/** Qui règne sur `e` (ou, si cette personne a déjà décidé cette année, qui commande pour elle) face à l'État `cible`. */
export function quiFaceA(state: WorldSimState, monde: MondeSim, choix: "war" | "betray", e: number, ville: number, year: number, cible: number, possibles: (x: number) => boolean): QuiDecide {
  if (!monde.personnes) return PERSONNE;
  return quiDecide(state, monde, choix, year, [trone(state, e, ville), commandement(state, e, ville, year)], (s) => rancuneFaceA(state, s, cible, possibles));
}

/** Qui règne décide d'un édit ou d'une union. */
export function quiRegne(state: WorldSimState, monde: MondeSim, choix: "reform" | "marry", e: number, ville: number, year: number): QuiDecide {
  return monde.personnes ? quiDecide(state, monde, choix, year, [trone(state, e, ville)]) : PERSONNE;
}

/** Qui dispute le trône vide : la première personne écartée. */
export function quiPretend(state: WorldSimState, monde: MondeSim, e: number, ville: number, year: number): QuiDecide {
  return monde.personnes ? quiDecide(state, monde, "usurp", year, [{ ...trone(state, e, ville), genre: "heir", trone: -1 }]) : PERSONNE;
}

/** Qui frappe dans la ville `i` : le pouvoir (`e` ≥ 0), sinon la grande maison de la ville. `vise` : le peuple visé. */
export function quiPersecute(state: WorldSimState, monde: MondeSim, e: number, ville: number, i: number, year: number, vise: string | null = null): QuiDecide {
  if (!monde.personnes) return PERSONNE;
  const sieges = e >= 0 ? [trone(state, e, ville), commandement(state, e, ville, year), maison(state, monde, i, year)] : [maison(state, monde, i, year)];
  return quiDecide(state, monde, "persecute", year, sieges, (s) => {
    const r = s.trone < 0 || vise === null ? [] : rancunesDe(state, s.trone);
    if (r.length === 0) return {};
    const vivants = state.states.filter((x) => x.founded && x.mort === null).length;
    return { rancune: { contre: r.some((x) => state.states[x[1]]!.cultureId === vise), part: r.length / Math.max(r.length, vivants) } };
  });
}

/** Qui prêche la foi `id`, contre qui règne sur la ville. */
export function quiPreche(state: WorldSimState, monde: MondeSim, id: string, i: number, e: number, capitale: number, year: number): QuiDecide {
  if (!monde.personnes) return PERSONNE;
  return quiDecide(state, monde, "preach", year, [{ genre: "faith", id, rang: 0, ville: i, trone: -1 }], () => (e < 0 ? {} : { regnant: lire(state, monde, trone(state, e, capitale)).ecarts }));
}

/** Qui fonde l'institution `cle` dans la ville `i` : le pouvoir dans sa capitale, la grande maison ailleurs, sinon la personne qui la dirigera la première. */
export function quiFonde(state: WorldSimState, monde: MondeSim, i: number, cle: string, year: number): QuiDecide {
  if (!monde.personnes) return PERSONNE;
  const e = state.politique.maitre[i] ?? -1;
  const capitale = e >= 0 && state.states[e]!.capitales.at(-1)?.[1] === monde.siteIds[i];
  return quiDecide(state, monde, "found", year, [...(capitale ? [trone(state, e, i)] : []), maison(state, monde, i, year), { genre: "institution", id: `${monde.siteIds[i]}:${cle}:${year}`, rang: 0, ville: i, trone: -1 }]);
}
