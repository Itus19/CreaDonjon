import { quiFonde } from "./decideurs";
import { corpsPermis, maisonPermise, reconnue, statutDeLaGuilde } from "../../guilde";
import { CORPS_MAX, MAISONS_MAX, type FinDeCorps } from "../../corps";
import { formeDeSociete } from "../../groupes";
import { regimeDepuisRangs } from "../../regimeAxes";
import { CLES_DE_TRACES } from "../../reponses";
import { CLES_D_INSTITUTIONS, INSTITUTIONS_MAX, ORIGINES_D_INSTITUTION, type StatutDeGuilde } from "../../societe";
import type { HistoryEvent } from "../simulate";
import { formeLueDansLHistoire } from "./formeLue";
import { autour, relireLesVoisinages, type CorpsSim } from "./corps";
import type { WorldSimState } from "./etat";
import { eventId, idOf, type Cause, type SimEvent } from "./journal";
import { finirUnCorps, fonderUnCorps } from "./maisons";
import type { MondeSim } from "./monde";
import { menacee, type GuildeDeLAnnee, type TravailSociete } from "./societe";

/**
 * V4-352 (`specs/societes.md` §11.2 et §11.3) — la guilde d'aventure : ce que
 * chaque pouvoir en fait, et le corps que se donnent des maisons de plusieurs
 * États. Dans le pas de la société, après les maisons ; rien sans le réglage
 * `guilde`, et le corps demande aussi des alliances vivantes (V4-279).
 */

const PAS = 5;
const PAS_DES_COMPTOIRS = 10;
const MAISON = CLES_D_INSTITUTIONS.indexOf("adventurers_hall");
const DE_LA_GUILDE = ORIGINES_D_INSTITUTION.indexOf("branch");
const ARMEE = CLES_DE_TRACES.indexOf("standing_army");
const LE_GROUPE = "institution:adventurers_hall";
/** Une contestation brisée ferme le pays à la guilde pour une génération (choix maison). */
const BANNIE = 30;
/** La règle des corps (§3.5) : forte, ancienne, dans trois villes de deux États, à trois étapes. */
const FORTE = 0.5;
const FAIBLE = 0.25;
const ANCIENNE = 20;
const MAISONS_POUR_NAITRE = 3;
const ETATS_POUR_NAITRE = 2;
const ETAPES = 3;
/** Un comptoir s'ouvre dans un bourg au moins, et n'est d'abord qu'une table et un registre. */
const BOURG = 1_000;
const FORCE_D_UN_COMPTOIR = 0.3;
/** La guilde paie ses maisons tranquilles tant qu'une sur quatre a de quoi faire (choix maison). */
const PART_QUI_TRAVAILLE = 0.25;
/** Un trésor à ce point vide ne paie pas les primes ; à la troisième due, la guilde ferme ses livres. */
const NE_PAIE_PLUS = -1;
const IMPAYEES_MAX = 3;
const CE_QUE_COUTE_UNE_FAILLITE = 0.2;
/** Ce que la charte rapporte au trône tous les cinq ans, en années de recette. */
const REDEVANCE = 0.05;

type Emit = (event: HistoryEvent, cause?: Cause) => void;
const maisonDe = (state: WorldSimState, i: number) => state.societe?.villes[i]?.find((x) => x[0] === MAISON);
const guildes = (state: WorldSimState): CorpsSim[] => state.diplomatie?.corps.filter((c) => c.genre === "adventurers_guild") ?? [];

/** La place de la guilde dans l'État `e`, lue sur sa capitale. */
export function statutDansLEtat(state: WorldSimState, monde: MondeSim, e: number, year: number): StatutDeGuilde {
  const capitale = monde.siteIds.indexOf(state.states[e]!.capitalSiteId);
  if (capitale < 0 || !state.sites[capitale]!.founded) return "tolerated";
  const v = formeLueDansLHistoire(state, monde, capitale, false);
  const rangs = state.regimes?.axes[e];
  return statutDeLaGuilde({
    pouvoirs: rangs ? regimeDepuisRangs(rangs).powers : null,
    emprise: v.emprise,
    forme: formeDeSociete(v),
    valeurs: v.valeurs,
    armeeDeMetier: state.reponses?.traces[capitale]?.some((x) => x[0] === ARMEE) ?? false,
    chassee: state.societe?.chassees?.some(([x, quand]) => x === e && year - quand < BANNIE) ?? false,
  });
}

/** Reste-t-il ici un panneau sous le manteau ? Oui là où l'interdit a fermé une maison, et tient encore. */
export const panneauCache = (state: WorldSimState, i: number, statut: StatutDeGuilde | undefined): boolean => statut === "banned" && !maisonDe(state, i) && (state.societe?.sousLeManteau?.includes(i) ?? false);

export interface GuildeEnCours extends GuildeDeLAnnee {
  statut(etat: number): StatutDeGuilde;
}

/** Ce que l'année en dit, lu à la demande et une seule fois : la plupart des années, personne ne le demande. */
export function guildeDeLAnnee(state: WorldSimState, monde: MondeSim, year: number): GuildeEnCours {
  const statuts = new Map<number, StatutDeGuilde>();
  const statut = (e: number): StatutDeGuilde => {
    if (e < 0) return "tolerated";
    let s = statuts.get(e);
    if (s === undefined) statuts.set(e, (s = statutDansLEtat(state, monde, e, year)));
    return s;
  };
  let nourries: Set<number> | null = null;
  return {
    statut,
    interdite: (i) => statut(state.politique.maitre[i]!) === "banned",
    tenue: (i) => {
      if (!corpsPermis(monde.guilde)) return false;
      nourries ??= new Set(guildes(state).filter((c) => aDeLOuvrage(state, c)).flatMap((c) => c.maisons));
      return nourries.has(i);
    },
  };
}

const aDeLOuvrage = (state: WorldSimState, c: CorpsSim): boolean => c.maisons.filter((i) => menacee(state, i)).length >= PART_QUI_TRAVAILLE * c.maisons.length;

export function stepGuilde(state: WorldSimState, year: number, monde: MondeSim, t: TravailSociete, journal: readonly SimEvent[], g: GuildeEnCours, emit: Emit): void {
  const s = state.societe;
  if (s === undefined || !maisonPermise(monde.guilde)) return;
  const maitre = state.politique.maitre;
  const tresor = state.economie.tresor;

  // 1. Ce que l'année a écrit : une contestation brisée la chasse, une bande défaite est une prime due.
  for (let q = t.debutDuJournal; q < journal.length; q++) {
    const e = journal[q]!;
    if (e.kind === "contest" && e.group === LE_GROUPE && e.outcome === "repressed") {
      const etat = state.states.findIndex((x) => x.id === e.stateId);
      if (etat >= 0) s.chassees = [...(s.chassees ?? []).filter((x) => x[0] !== etat && year - x[1] < BANNIE), [etat, year]];
    } else if (e.kind === "band" && e.end === "detruite") {
      for (const c of guildes(state)) {
        const la = [e.siteId, ...e.linkedSiteIds].map((id) => t.indiceDe.get(id) ?? -1).find((i) => c.maisons.includes(i));
        if (la === undefined || maitre[la]! < 0) continue;
        c.impayees = Math.max(0, (c.impayees ?? 0) + (tresor[maitre[la]!]! <= NE_PAIE_PLUS ? 1 : -1));
      }
    }
  }
  if ((year - state.startYear) % PAS !== 0) return;

  // 2. Là où elle est interdite, ses portes se ferment ; à charte, elle verse sa part.
  const chartes = new Set<number>();
  for (let i = 0; i < s.villes.length; i++) {
    const x = maisonDe(state, i);
    if (!x || !state.sites[i]!.founded) continue;
    const e = maitre[i]!;
    if (g.interdite(i)) {
      s.villes[i]!.splice(s.villes[i]!.indexOf(x), 1);
      if (!s.sousLeManteau?.includes(i)) s.sousLeManteau = [...(s.sousLeManteau ?? []), i];
      const quand = s.chassees?.find((c) => c[0] === e)?.[1];
      const brisee = quand === undefined ? undefined : journal.findLast((y) => y.kind === "contest" && y.year === quand && y.group === LE_GROUPE && y.stateId === state.states[e]!.id);
      emit({ kind: "institution_ended", year, siteId: monde.siteIds[i]!, institution: "adventurers_hall", since: x[2], reason: "banned", law: null }, { kind: "institution", facteur: "banned", because: brisee ? [idOf(brisee)] : [] });
    } else if (e >= 0 && g.statut(e) === "chartered") chartes.add(e);
  }
  for (const e of chartes) tresor[e]! += REDEVANCE;

  // 3. Le corps : ses maisons, ce qui le finit, ce qui s'y joint, et ce qui le fait naître.
  const d = state.diplomatie;
  if (d === undefined || !corpsPermis(monde.guilde)) return;
  relireLesVoisinages(state, monde);
  const admise = (i: number): boolean => {
    const st = g.statut(maitre[i]!);
    return monde.guilde === "everywhere" ? st !== "banned" : maitre[i]! >= 0 && reconnue(st);
  };
  const finir = (c: CorpsSim, raison: FinDeCorps) => finirUnCorps(state, monde, c, raison, year, [], emit);
  for (const c of guildes(state)) {
    const avant = c.maisons;
    c.maisons = avant.filter((i) => state.sites[i]!.founded && (maisonDe(state, i)?.[1] ?? 0) >= FAIBLE && admise(i));
    if ((c.impayees ?? 0) >= IMPAYEES_MAX) {
      for (const i of c.maisons) maisonDe(state, i)![1] = Math.max(FAIBLE, maisonDe(state, i)![1] - CE_QUE_COUTE_UNE_FAILLITE);
      finir(c, "bankrupt");
    } else if (c.maisons.length < 2) finir(c, avant.some((i) => state.sites[i]!.founded && !admise(i)) ? "charter_withdrawn" : "peace");
    else if (!c.maisons.includes(c.siege)) c.siege = doyenne(c.maisons);
  }

  function doyenne(villes: readonly number[]): number {
    return villes.reduce((a, b) => (maisonDe(state, b)![2] < maisonDe(state, a)![2] ? b : a));
  }

  const prises = new Set(guildes(state).flatMap((c) => c.maisons));
  const fortes = s.villes.flatMap((_, i) => {
    const x = maisonDe(state, i);
    return x && state.sites[i]!.founded && !prises.has(i) && x[1] >= FORTE && year - x[2] >= ANCIENNE && admise(i) ? [i] : [];
  });
  const libres = new Set(fortes.sort((a, b) => maisonDe(state, a)![2] - maisonDe(state, b)![2] || a - b));
  for (const i of fortes) {
    if (!libres.has(i)) continue;
    const pres = autour(state, monde, i, ETAPES);
    const dela = guildes(state).find((c) => c.maisons.length < MAISONS_MAX && c.maisons.some((j) => pres.has(j)));
    if (dela) {
      dela.maisons.push(i);
      libres.delete(i);
      continue;
    }
    const maisons = fortes.filter((j) => libres.has(j) && pres.has(j)).slice(0, MAISONS_MAX);
    if (d.corps.length >= CORPS_MAX || maisons.length < MAISONS_POUR_NAITRE || new Set(maisons.map((j) => maitre[j]!).filter((e) => e >= 0)).size < ETATS_POUR_NAITRE) continue;
    fonderUnCorps(state, monde, { genre: "adventurers_guild", siege: i, maisons, foi: -1, etat: -1 }, year, [eventId("institution_founded", maisonDe(state, i)![2], `${monde.siteIds[i]!}:adventurers_hall`)], emit);
    for (const j of maisons) libres.delete(j);
  }

  // 4. Tous les dix ans, un comptoir de plus dans chaque bourg voisin d'une de ses maisons, tant qu'elle a de l'ouvrage.
  if ((year - state.startYear) % PAS_DES_COMPTOIRS !== 0) return;
  for (const c of guildes(state)) {
    if (!aDeLOuvrage(state, c)) continue;
    for (const i of [...c.maisons]) for (const j of monde.voisins[i]!) {
      if (c.maisons.length >= MAISONS_MAX) break;
      if (!state.sites[j]!.founded || state.population.pop[j]! < BOURG || maisonDe(state, j) || s.villes[j]!.length >= INSTITUTIONS_MAX || !admise(j)) continue;
      s.villes[j]!.push([MAISON, FORCE_D_UN_COMPTOIR, year, DE_LA_GUILDE]);
      c.maisons.push(j);
      emit({ kind: "institution_founded", year, siteId: monde.siteIds[j]!, institution: "adventurers_hall", origin: "branch" }, { kind: "institution", facteur: "branch", because: [c.id], ...quiFonde(state, monde, j, "adventurers_hall", year).signer() });
    }
  }
}
