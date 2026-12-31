import { NB_AXES } from "../../moeurs";
import { pencher, type Choix, type Contexte, type PersonneEnPlace } from "../../decisions";
import { ambitionDe, ecartsDe, graineDuSiege, polesDe, type Decideur, type GenreDeSiege } from "../../sieges";
import type { WorldSimState } from "./etat";
import type { MondeSim } from "./monde";
import { cleDuVivant, monter, rangDeLaMaison, rangDuCommandement, retomber, type TravailDuPresent, type VivantSim } from "./vivants";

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
  /** V4-364 — les personnes du cercle, au présent décidé. */
  vivants?: VivantSim[];
}
export const personnesInitiales = (): PersonnesSim => ({ rancunes: [] });

/** Au plus tant de rancunes par trône : la plus vieille s'oublie. */
export const RANCUNES_MAX = 3;
/** Une rancune passe à l'enfant, puis à l'enfant de l'enfant, et s'éteint. */
export const GENERATIONS_DE_RANCUNE = 2;
/** V4-364 (§33.2 bis) — ces décisions demandent une raison au journal, et un État n'en voit qu'une par an. */
const GRANDES: ReadonlySet<Choix> = new Set<Choix>(["war", "usurp", "persecute", "betray"]);

/** Ce qui se recalcule : rien n'en est gardé d'une année à l'autre, sauf ce qu'une graine redonne. */
export interface TravailPersonnes {
  annee: number;
  /** Les personnes déjà lues cette année. */
  lues: Map<string, PersonneEnPlace>;
  /** Celles qui ont déjà décidé cette année : une décision par personne et par an. */
  prises: Set<string>;
  /** Le caractère d'un siège, qui ne dépend que de sa graine. */
  ecarts: Map<number, number[]>;
  /** V4-364 — le présent décidé, une fois la partie commencée ; absent du passé. */
  present?: TravailDuPresent;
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
  /**
   * Le fait arrive-t-il ? Dans le passé et loin du personnage, le tirage `u`
   * contre la chance penchée. V4-364 : une personne du cercle, elle, décide :
   * son envie monte de cette chance, et `fondement` dit ce qui, au journal,
   * lui donne raison.
   */
  veut(chance: number, u: number, fondement?: readonly string[]): boolean;
  /** V4-364 — la personne est du cercle : elle décide, et ne penche plus un tirage. */
  decide?: true;
}
const PERSONNE: QuiDecide = { facteur: 1, signer: () => ({}), veut: (chance, u) => u < chance };
/** Tout le monde a déjà décidé cette année. */
const PLUS_PERSONNE: QuiDecide = { facteur: 0, signer: () => ({}), veut: () => false };

const vivantDe = (t: TravailPersonnes, s: Pick<Siege, "genre" | "id">): VivantSim | undefined => t.present?.par.get(cleDuVivant(s.genre, s.id));
/** V4-364 — l'État est-il du cercle ? Les couches y demandent toujours qui décide, sans que leur tirage les arrête avant. */
export const duCercle = (monde: MondeSim, e: number): boolean => monde.personnes?.present?.cercle.has(e) ?? false;

const cleDe = (s: Siege) => `${s.genre}:${s.id}:${s.rang}`;

function lire(state: WorldSimState, monde: MondeSim, s: Siege): PersonneEnPlace {
  const t = monde.personnes!;
  const cle = `${cleDe(s)}:${vivantDe(t, s)?.graine ?? ""}`;
  const deja = t.lues.get(cle);
  if (deja) return deja;
  // V4-364 : une personne du cercle garde son caractère d'un siège à l'autre.
  const graine = vivantDe(t, s)?.graine ?? graineDuSiege(monde.graine, s.genre, s.id, s.rang);
  let ecarts = t.ecarts.get(graine);
  if (!ecarts) t.ecarts.set(graine, (ecarts = ecartsDe(graine)));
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
function quiDecide(state: WorldSimState, monde: MondeSim, choix: Choix, year: number, sieges: readonly Siege[], vise: { etat: number; cible: string }, ctx?: (s: Siege) => Contexte): QuiDecide {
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
  const signature = (): Decideur => ({ genre: s.genre, id: s.id, rang: s.rang, poles: [...p.poles], defaite: defaiteDe(state, s), raisons });
  const v = vivantDe(t, s);
  if (!v) {
    return {
      facteur,
      signer: () => {
        t.prises.add(cleDe(s));
        return { par: signature() };
      },
      veut: (chance, u) => u < chance * facteur,
    };
  }
  const present = t.present!;
  const grande = GRANDES.has(choix);
  const cle = `${choix}:${vise.cible}`;
  let saison: number | null = null;
  let fonde: readonly string[] = [];
  return {
    facteur,
    decide: true,
    veut: (chance, _u, fondement) => {
      saison = null;
      fonde = fondement ?? [];
      // La raison exigée : sans un fait du journal, une grande décision n'est pas dans ses choix.
      if (grande && fondement !== undefined && fondement.length === 0) return false;
      saison = monter(v, cle, chance * facteur * (choix === "war" || choix === "betray" ? (present.frein[vise.etat] ?? 1) : 1));
      // Le budget : une seule grande décision par État et par an ; l'envie attend.
      if (grande && present.grands.has(vise.etat)) saison = null;
      return saison !== null;
    },
    signer: () => {
      t.prises.add(cleDe(s));
      retomber(v, cle);
      if (grande) present.grands.add(vise.etat);
      return { par: { ...signature(), ...(saison === null ? {} : { saison }), ...(fonde.length > 0 ? { fondement: fonde.slice(0, 3) } : {}) } };
    },
  };
}

const trone = (state: WorldSimState, e: number, ville: number): Siege => ({ genre: "throne", id: state.states[e]!.id, rang: state.states[e]!.reignOrdinal, ville, trone: e });
const commandement = (state: WorldSimState, monde: MondeSim, e: number, ville: number, year: number): Siege => ({
  genre: "command",
  id: state.states[e]!.id,
  rang: vivantDe(monde.personnes!, { genre: "command", id: state.states[e]!.id })?.rang ?? rangDuCommandement(state, e, year),
  ville,
  trone: -1,
});
const maison = (state: WorldSimState, monde: MondeSim, i: number, year: number): Siege => ({ genre: "house", id: monde.siteIds[i]!, rang: vivantDe(monde.personnes!, { genre: "house", id: monde.siteIds[i]! })?.rang ?? rangDeLaMaison(state, year), ville: i, trone: -1 });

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
  return quiDecide(state, monde, choix, year, [trone(state, e, ville), commandement(state, monde, e, ville, year)], { etat: e, cible: String(cible) }, (s) => rancuneFaceA(state, s, cible, possibles));
}

/** Qui règne décide d'un édit ou d'une union. */
export function quiRegne(state: WorldSimState, monde: MondeSim, choix: "reform" | "marry", e: number, ville: number, year: number): QuiDecide {
  return monde.personnes ? quiDecide(state, monde, choix, year, [trone(state, e, ville)], { etat: e, cible: "" }) : PERSONNE;
}

/** Qui dispute le trône vide : la première personne écartée. */
export function quiPretend(state: WorldSimState, monde: MondeSim, e: number, ville: number, year: number): QuiDecide {
  if (!monde.personnes) return PERSONNE;
  // V4-364 : dans le cercle, la grande maison du royaume qui y est la plus portée.
  const present = monde.personnes.present;
  if (present?.cercle.has(e)) {
    let rival: { v: VivantSim; i: number; x: number } | null = null;
    for (const v of present.par.values()) {
      const i = v.genre === "house" ? monde.siteIds.indexOf(v.id) : -1;
      if (i < 0 || state.politique.maitre[i] !== e || !state.sites[i]!.founded) continue;
      const x = pencher("usurp", lire(state, monde, maison(state, monde, i, year))).facteur;
      if (rival === null || x > rival.x) rival = { v, i, x };
    }
    if (rival) {
      present.pretendants.set(e, rival.v);
      return quiDecide(state, monde, "usurp", year, [maison(state, monde, rival.i, year)], { etat: e, cible: state.states[e]!.id });
    }
  }
  return quiDecide(state, monde, "usurp", year, [{ ...trone(state, e, ville), genre: "heir", trone: -1 }], { etat: e, cible: "" });
}

/** Qui frappe dans la ville `i` : le pouvoir (`e` ≥ 0), sinon la grande maison de la ville. `vise` : le peuple visé. */
export function quiPersecute(state: WorldSimState, monde: MondeSim, e: number, ville: number, i: number, year: number, vise: string | null = null): QuiDecide {
  if (!monde.personnes) return PERSONNE;
  const sieges = e >= 0 ? [trone(state, e, ville), commandement(state, monde, e, ville, year), maison(state, monde, i, year)] : [maison(state, monde, i, year)];
  return quiDecide(state, monde, "persecute", year, sieges, { etat: e, cible: monde.siteIds[i]! }, (s) => {
    const r = s.trone < 0 || vise === null ? [] : rancunesDe(state, s.trone);
    if (r.length === 0) return {};
    const vivants = state.states.filter((x) => x.founded && x.mort === null).length;
    return { rancune: { contre: r.some((x) => state.states[x[1]]!.cultureId === vise), part: r.length / Math.max(r.length, vivants) } };
  });
}

/** Qui prêche la foi `id`, contre qui règne sur la ville. */
export function quiPreche(state: WorldSimState, monde: MondeSim, id: string, i: number, e: number, capitale: number, year: number): QuiDecide {
  if (!monde.personnes) return PERSONNE;
  return quiDecide(state, monde, "preach", year, [{ genre: "faith", id, rang: 0, ville: i, trone: -1 }], { etat: e, cible: id }, () => (e < 0 ? {} : { regnant: lire(state, monde, trone(state, e, capitale)).ecarts }));
}

/** Qui fonde l'institution `cle` dans la ville `i` : le pouvoir dans sa capitale, la grande maison ailleurs, sinon la personne qui la dirigera la première. */
export function quiFonde(state: WorldSimState, monde: MondeSim, i: number, cle: string, year: number): QuiDecide {
  if (!monde.personnes) return PERSONNE;
  const e = state.politique.maitre[i] ?? -1;
  const capitale = e >= 0 && state.states[e]!.capitales.at(-1)?.[1] === monde.siteIds[i];
  return quiDecide(state, monde, "found", year, [...(capitale ? [trone(state, e, i)] : []), maison(state, monde, i, year), { genre: "institution", id: `${monde.siteIds[i]}:${cle}:${year}`, rang: 0, ville: i, trone: -1 }], { etat: e, cible: `${monde.siteIds[i]}:${cle}` });
}
