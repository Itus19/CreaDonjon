import {
  cleDeLInterdit, DEGRES_DE_L_OMBRE, enversDe, interditsDe, plusBas, rangDuDegre,
  type DegreDeLOmbre, type Envers, type Interdit, type VilleDeLEnvers,
} from "../../envers";
import { groupesDe } from "../../groupes";
import { CLES_DE_TRACES } from "../../reponses";
import { COMMERCES_DE_L_OMBRE, INTERDIT } from "../../vice";
import type { HistoryEvent } from "../simulate";
import { nomDuGroupe, villeDeLHistoire, type TravailContestations } from "./contestations";
import { tirage } from "./couches";
import type { WorldSimState } from "./etat";
import { idOf, type Cause, type SimEvent } from "./journal";
import type { MondeSim } from "./monde";
import type { TravailPolitique } from "./politique";
import { rapportDesFois, religionPremiere } from "./religions";
import { loiDeLaServitude } from "./servitude";
import { aLaTrace, onSeTait, regimeDe, villeSuivie, type InterditSuivi, type VilleSuivie } from "./silence";

/**
 * V4-338 (`specs/societes.md` §6.6 et §6.8) — l'envers des lois au fil de
 * l'histoire. La règle est dans `worldgen/envers.ts` ; ici, on la nourrit et on
 * suit ce qu'elle devient :
 *
 * - **Serrer** : une chose interdite descend d'un degré de l'ombre par lecture,
 *   jamais plus ; une rafle la fait descendre d'un degré pour dix ans.
 * - **Desserrer** : quand la loi tombe, ou que la garde lâche, ce qui était
 *   caché sort au jour d'un coup, avec sa cause.
 * - **La rafle, le procès, les règlements de comptes** : des faits du journal.
 *
 * Ce n'est pas une couche de plus : le pas des violences l'appelle. Rien ne vit
 * ici tant que le réglage `ombre` n'est pas « vivante ». Une ville se lit en
 * entier une année sur quinze ; la chute d'une loi se lit l'année même, quand un
 * fait du journal l'annonce.
 *
 * Tirages : la graine de la couche (`tirage`). L'état se sérialise tel quel.
 */

/** On relit les villes d'un État tous les quinze ans, un État sur quinze chaque année : à dix ans, le pas annuel montait de 2,8 %, pour 2 permis. */
const PAS = 15;
/** Une rafle fait descendre d'un degré pendant tant d'années. */
export const ANS_DE_RAFLE = 10;
/** Un interdit plus court n'a rien eu le temps de cacher : sa fin ne se remarque pas. */
const ANS_POUR_SE_CACHER = 10;
/** Une garde qui se lasse ne fait une date qu'après une génération : sinon, le même interdit sortirait et rentrerait sans fin. */
const ANS_POUR_SE_LASSER = 30;
/** La chance d'une rafle par lecture, à pression entière. */
const RAFLE = 0.35;
/** Les règlements de comptes de dix ans, à reste et pression entiers : à Kharsel (§6.11), deux. */
const COMPTES = 7;
/** En dessous, ce sont des coups de couteau, pas une date du journal. */
const COMPTES_MIN = 2;
/** Deux trafics entiers suffisent à payer toute une garde. */
const TRAFICS_QUI_PAIENT = 2;
/** On fuit partout et de tout temps : une fuite n'est ni une rafle, ni une date. Les villages de fugitifs la racontent (`bandes.ts`). */
const N_EST_PAS_UNE_DATE: ReadonlySet<Interdit["genre"]> = new Set(["flight"]);
/** Ce qu'on juge devant tous ; le reste se rafle. */
const SE_JUGE: ReadonlySet<Interdit["genre"]> = new Set(["faith", "current", "magic", "dissent"]);
/** Ce qui se vend, et dont le litige n'a pas de juge. */
const SE_VEND: ReadonlySet<Interdit["genre"]> = new Set(["goods", "substance", "vice"]);

type Emit = (event: HistoryEvent, cause?: Cause) => void;
type Declencheur = Extract<HistoryEvent, { kind: "crackdown" }>["trigger"];

/** Une foi que le maître de la ville pourchasse, comme la page la dit. */
const foiPourchassee = (state: WorldSimState, tp: TravailPolitique, i: number, e: number, k: number): boolean =>
  e >= 0 && k >= 0 && k !== religionPremiere(state.religions!, i) && rapportDesFois(state, tp.capitale[e]!, e, k) === "persecution";

/** La loi d'un interdit suivi tient-elle encore ? Lu chaque année, sans rien calculer de la ville. */
function laLoiTient(state: WorldSimState, tp: TravailPolitique, i: number, e: number, cle: string): boolean {
  const [genre, quoi] = [cle.slice(0, cle.indexOf(":")), cle.slice(cle.indexOf(":") + 1)];
  const banni = (famille: string) => state.edits?.enVigueur[e]?.some((x) => x.politique === "ban" && x.famille === famille) === true;
  const defendu = (commerce: string) => state.vice?.statut[e]?.[COMMERCES_DE_L_OMBRE.indexOf(commerce as (typeof COMMERCES_DE_L_OMBRE)[number])] === INTERDIT;
  switch (genre as Interdit["genre"]) {
    case "goods":
      return banni(quoi);
    case "substance":
      return banni("drugs") || defendu("drugs");
    case "vice":
      return defendu(quoi);
    case "faith":
    case "current":
      return state.religions !== undefined && foiPourchassee(state, tp, i, e, state.religions.ids.indexOf(quoi));
    case "magic":
      return aLaTrace(state, i, "magic_ban");
    case "union":
      return aLaTrace(state, i, "one_spouse");
    case "dissent":
      return onSeTait(state, i, e);
    case "people": {
      const b = regimeDe(state, e)?.belonging;
      return aLaTrace(state, i, "persecution") || b === "blood" || b === "species";
    }
    default:
      return true;
  }
}

/** La part des gens que cet interdit vise existe-t-elle encore ici ? Une foi partie n'a rien à montrer. */
function estEncoreLa(state: WorldSimState, monde: MondeSim, i: number, cle: string): boolean {
  const quoi = cle.slice(cle.indexOf(":") + 1);
  if (cle.startsWith("faith:") || cle.startsWith("current:")) {
    const r = state.religions;
    return r !== undefined && (r.parts[i * r.capacite + r.ids.indexOf(quoi)] ?? 0) >= PART_VISIBLE;
  }
  if (!cle.startsWith("people:")) return true;
  const p = state.population;
  return (p.parts[i * p.nbParts + monde.peupleIds.indexOf(quoi)] ?? 0) >= PART_VISIBLE;
}
const PART_VISIBLE = 0.03;

/** Le zèle de la garde, par la même formule que `loiDeLaVille` : l'emprise, les traces, et ce qu'on lui verse. */
const zeleIci = (state: WorldSimState, i: number, emprise: number): number =>
  Math.min(0.95, Math.max(0.1, 0.5 + 0.35 * emprise + (aLaTrace(state, i, "strong_rule") ? 0.15 : 0) + (aLaTrace(state, i, "inquisition") ? 0.05 : 0) - 0.1 * (villeSuivie(state, i)?.poids ?? 0)));

/** Une ville de l'histoire, prête pour `interditsDe` et `enversDe` : la même lecture que la page (`villeDeLEnversDeLaPage`). */
export function villeDeLEnversDeLHistoire(state: WorldSimState, monde: MondeSim, tc: TravailContestations, tp: TravailPolitique, i: number, year: number): VilleDeLEnvers {
  const e = state.politique.maitre[i]!;
  const v = villeDeLHistoire(state, monde, tc, i, e >= 0 && tp.enGuerre[e] === 1);
  const r = state.religions;
  const pic = Math.max(0, ...(state.regimes?.contestations[e] ?? []).filter((c) => c[0] === i).map((c) => (c[3] + 1) / 7));
  return {
    population: v.population,
    valeurs: v.valeurs,
    groupes: groupesDe(v),
    regime: regimeDe(state, e),
    emprise: v.emprise,
    zele: zeleIci(state, i, v.emprise),
    denrees: (state.edits?.enVigueur[e] ?? []).flatMap((x) => (x.politique === "ban" ? [{ famille: x.famille, politique: "ban" as const, ans: year - x.depuis }] : [])),
    commerces: state.vice?.statut[e] ?? null,
    // Les coutumes et l'intime ne tombent pas avec une loi : la page les lit, l'histoire n'en fait pas d'événement.
    usages: null,
    punies: [],
    magiePunie: false,
    unionsPunies: false,
    fois: v.fois.map((f) => {
      const k = r!.ids.indexOf(f.cle);
      return { cle: f.cle, part: f.part, cachee: foiPourchassee(state, tp, i, e, k), courant: r!.racine[k] !== k };
    }),
    traces: new Map((state.reponses?.traces[i] ?? []).map((x) => [CLES_DE_TRACES[x[0]]!, year - x[2]])),
    servitude: state.servitude ? loiDeLaServitude(state, i) : null,
    asservis: v.asservis,
    grief: pic,
    contrebandiers: (state.bandes ?? []).some((b) => b.genre === "contrebandiers" && (b.origine === i || b.liens.includes(i))),
    fugitifs: (state.bandes ?? []).some((b) => b.genre === "fugitifs" && (b.origine === i || b.liens.includes(i))),
    port: monde.port[i] === 1,
    liens: [],
  };
}

/** Les faits de l'année qui ont pu défaire une loi d'ici. */
function ceQuiDefait(journal: readonly SimEvent[], debut: number, siteId: string, stateId: string | null): { because: string[]; maitre: boolean } {
  for (let q = journal.length - 1; q >= debut; q--) {
    const e = journal[q]!;
    if ((e.kind === "town_taken" || e.kind === "independence" || e.kind === "rallying") && e.siteId === siteId) return { because: [idOf(e)], maitre: true };
    if (e.kind === "state_birth" && e.stateId === stateId) return { because: [idOf(e)], maitre: true };
  }
  for (let q = journal.length - 1; q >= debut; q--) {
    const e = journal[q]!;
    if (((e.kind === "edict" && e.outcome === "lifted") || e.kind === "vice_policy" || e.kind === "state_religion" || e.kind === "abolition" || e.kind === "regime_change") && e.stateId === stateId) return { because: [idOf(e)], maitre: false };
  }
  return { because: [], maitre: false };
}

/** Le nom d'une foi ou d'un peuple visé ; les autres interdits se disent par leur clé. */
const nomDeLInterdit = (state: WorldSimState, tc: TravailContestations, cle: string): string | null => nomDuGroupe(state, tc.noms, cle.startsWith("current:") ? cle.replace("current:", "faith:") : cle);

/** L'an où la ville a pris son maître d'aujourd'hui. */
const maitreDepuis = (state: WorldSimState, i: number): number => state.politique.maitres[i]!.at(-1)?.[0] ?? state.startYear;

/** Ce qui a déclenché une rafle : un nouveau maître, un édit tout frais, ou quelqu'un qui a parlé. */
function declencheur(state: WorldSimState, i: number, year: number, depuis: number): Declencheur {
  const maitre = maitreDepuis(state, i);
  if (maitre > state.startYear && year - maitre <= PAS) return "new_master";
  return year - depuis <= PAS ? "edict" : "denunciation";
}

/** Les États où un fait de l'année a pu faire tomber une loi. */
function etatsDelies(journal: readonly SimEvent[], debut: number): ReadonlySet<string> {
  const out = new Set<string>();
  for (let q = debut; q < journal.length; q++) {
    const e = journal[q]!;
    if ((e.kind === "edict" && e.outcome === "lifted") || e.kind === "vice_policy" || e.kind === "state_religion" || e.kind === "abolition" || e.kind === "succession" || e.kind === "treaty") out.add("stateId" in e ? e.stateId : e.fromStateId);
  }
  return out;
}

/** La ville de l'État `e` qui cache le plus de gens, hors de sa capitale : une foi que le maître pourchasse, un peuple persécuté ; −1 : aucune. */
function villeQuiCache(state: WorldSimState, e: number, capitale: number): number {
  const maitre = state.politique.maitre;
  const r = state.religions;
  const pourchassees = r ? r.ids.flatMap((_, k) => (r.mort[k] === null && rapportDesFois(state, capitale, e, k) === "persecution" ? [k] : [])) : [];
  let choisie = -1;
  let plus = PART_VISIBLE;
  for (let i = 0; i < maitre.length; i++) {
    if (maitre[i] !== e || i === capitale || !state.sites[i]!.founded) continue;
    let part = 0;
    for (const k of pourchassees) part = Math.max(part, r!.parts[i * r!.capacite + k] ?? 0);
    if (part < PART_D_UN_PEUPLE_CHASSE && aLaTrace(state, i, "persecution")) part = Math.max(part, PART_D_UN_PEUPLE_CHASSE);
    // Celle qu'on suivait déjà garde sa place à peu près égale : son histoire continue.
    if (part > 0 && villeSuivie(state, i)) part *= 1.5;
    if (part > plus) {
      choisie = i;
      plus = part;
    }
  }
  return choisie;
}
/** Ce que vaut un peuple persécuté face à une foi cachée, pour choisir la ville qu'on suit. */
const PART_D_UN_PEUPLE_CHASSE = 0.15;

export function stepEnvers(state: WorldSimState, year: number, graine: number, monde: MondeSim, tc: TravailContestations, tp: TravailPolitique, journal: readonly SimEvent[], debut: number, emit: Emit): void {
  const x = state.envers;
  if (x === undefined) return;
  const maitre = state.politique.maitre;
  // La politique ne range ses capitales qu'à son pas : un État né depuis, d'une guerre ou d'une bande, n'y est pas encore.
  const connu = (e: number) => e >= 0 && (tp.capitale[e] ?? -1) >= 0;

  // 1. Ce qu'un fait de l'année a délié sort tout de suite.
  const delies = etatsDelies(journal, debut);
  x.villes = x.villes.filter((v) => state.sites[v.ville]!.founded);
  for (const v of x.villes) {
    const e = maitre[v.ville]!;
    if (connu(e) && (state.politique.maitres[v.ville]!.at(-1)?.[0] === year || delies.has(state.states[e]!.id))) laisserTomber(state, monde, tc, tp, v, e, year, journal, debut, emit);
  }

  // 2. Un État sur dix : on relit sa capitale, et la ville qui y cache le plus de gens.
  for (let e = ((-year % PAS) + PAS) % PAS; e < state.states.length; e += PAS) {
    if (!connu(e) || state.states[e]!.mort !== null || !state.states[e]!.founded || maitre[tp.capitale[e]!] !== e) continue;
    const capitale = tp.capitale[e]!;
    const gardees = [capitale, villeQuiCache(state, e, capitale)].filter((i) => i >= 0);
    for (const v of x.villes) if (maitre[v.ville] === e) laisserTomber(state, monde, tc, tp, v, e, year, journal, debut, emit);
    x.villes = x.villes.filter((v) => maitre[v.ville] !== e || gardees.includes(v.ville));
    for (const i of gardees) {
      let v = villeSuivie(state, i);
      if (!v) x.villes.push((v = { ville: i, suivis: [], poids: 0 }));
      relire(state, v, year, graine, monde, tc, tp, e, journal, debut, emit);
    }
  }
}

/** Les interdits que plus rien ne porte ici s'en vont, et ce qu'ils cachaient se montre. */
function laisserTomber(state: WorldSimState, monde: MondeSim, tc: TravailContestations, tp: TravailPolitique, v: VilleSuivie, e: number, year: number, journal: readonly SimEvent[], debut: number, emit: Emit): void {
  const tombees = v.suivis.filter((s) => !laLoiTient(state, tp, v.ville, e, s[0]));
  if (tombees.length === 0) return;
  v.suivis = v.suivis.filter((s) => !tombees.includes(s));
  // S'opposer reste interdit dans la loi quand c'est l'emprise seule qui cède.
  const regime = regimeDe(state, e);
  const lache = (cle: string) => (cle === "dissent:power" && regime !== null && regime.voice === "none" && regime.popular_vote === "never" ? "grip" : null);
  for (const s of tombees) sortirAuJour(state, monde, tc, v.ville, e, s, year, lache(s[0]), journal, debut, emit);
}

/** Ce qui était caché se montre ; `lache` : la loi est toujours là, c'est la garde qui ne la tient plus. */
function sortirAuJour(state: WorldSimState, monde: MondeSim, tc: TravailContestations, i: number, e: number, s: InterditSuivi, year: number, lache: "grip" | null, journal: readonly SimEvent[], debut: number, emit: Emit): void {
  const [ban, degre, since] = s;
  // Ce qui se pratiquait déjà dans la rue, ou n'a pas eu le temps de se cacher, ne « sort » de nulle part.
  if (degre < rangDuDegre("front") || year - since < (lache ? ANS_POUR_SE_LASSER : ANS_POUR_SE_CACHER) || !estEncoreLa(state, monde, i, ban)) return;
  const stateId = state.states[e]!.id;
  const { because, maitre } = lache ? { because: [], maitre: false } : ceQuiDefait(journal, debut, monde.siteIds[i]!, stateId);
  emit({ kind: "coming_to_light", year, since, siteId: monde.siteIds[i]!, stateId, ban, banName: nomDeLInterdit(state, tc, ban), degree: DEGRES_DE_L_OMBRE[degre]!, reason: lache ?? (maitre ? "new_master" : "law") }, { kind: "interdit", because });
}

/** Rien n'est interdit ici qui fasse une date : inutile de lire la ville. */
function rienDInterdit(state: WorldSimState, tp: TravailPolitique, i: number, e: number): boolean {
  if (state.edits?.enVigueur[e]?.some((x) => x.politique === "ban") || state.vice?.statut[e]?.includes(INTERDIT)) return false;
  if ((["magic_ban", "one_spouse", "persecution"] as const).some((t) => aLaTrace(state, i, t)) || onSeTait(state, i, e)) return false;
  const b = regimeDe(state, e)?.belonging;
  if (b === "blood" || b === "species") return false;
  return state.religions === undefined || !state.religions.ids.some((_, k) => foiPourchassee(state, tp, i, e, k) && state.religions!.parts[i * state.religions!.capacite + k]! >= PART_VISIBLE);
}

/** La lecture d'une ville, tous les quinze ans : chaque interdit rejoint son degré, et la garde passe. */
function relire(state: WorldSimState, v: VilleSuivie, year: number, graine: number, monde: MondeSim, tc: TravailContestations, tp: TravailPolitique, e: number, journal: readonly SimEvent[], debut: number, emit: Emit): void {
  const i = v.ville;
  if (rienDInterdit(state, tp, i, e)) {
    v.suivis = [];
    v.poids = 0;
    return;
  }
  const ville = villeDeLEnversDeLHistoire(state, monde, tc, tp, i, year);
  const avant = new Map(v.suivis.map((s) => [s[0], s]));
  const suivis: InterditSuivi[] = [];
  let trafics = 0;
  let pire: { s: InterditSuivi; envers: Envers; chance: number } | null = null;
  for (const interdit of interditsDe(ville)) {
    if (N_EST_PAS_UNE_DATE.has(interdit.genre)) continue;
    const envers = enversDe(ville, interdit);
    const cle = cleDeLInterdit(interdit);
    const vu = avant.get(cle);
    // Une loi toute neuve trouve la chose au grand jour.
    const s: InterditSuivi = vu ? [...vu] : [cle, 0, interdit.ans === null ? year : year - interdit.ans, -1];
    const raflee = s[3] >= 0 && year - s[3] <= ANS_DE_RAFLE;
    const but = rangDuDegre(raflee ? plusBas(envers.degre, ville.population) : envers.degre);
    if (but > s[1]) s[1] = rangDuDegre(plusBas(DEGRES_DE_L_OMBRE[s[1]]!, ville.population));
    else if (but < s[1]) {
      if (but === 0) sortirAuJour(state, monde, tc, i, e, s, year, "grip", journal, debut, emit);
      s[1] = but;
    }
    suivis.push(s);
    if (SE_VEND.has(interdit.genre)) trafics += envers.reste;
    // La garde qui ferme les yeux ne rafle rien ; au for intérieur, il n'y a plus rien à prendre.
    const degre: DegreDeLOmbre = DEGRES_DE_L_OMBRE[s[1]]!;
    const chance = degre === "open_secret" || degre === "inward" || raflee ? 0 : RAFLE * envers.pression * Math.min(1, 2 * envers.reste);
    if (chance > (pire?.chance ?? 0)) pire = { s, envers, chance };
  }
  v.suivis = suivis;
  v.poids = Math.round(100 * Math.min(1, trafics / TRAFICS_QUI_PAIENT)) / 100;
  if (pire === null) return;
  const [siteId, stateId, ban] = [monde.siteIds[i]!, state.states[e]!.id, pire.s[0]];
  const { genre } = pire.envers.interdit;
  if (tirage(graine, 7_000_000 + i, 0) < pire.chance) {
    pire.s[3] = year;
    pire.s[1] = Math.max(pire.s[1], rangDuDegre(plusBas(DEGRES_DE_L_OMBRE[pire.s[1]]!, ville.population)));
    emit({ kind: "crackdown", year, siteId, stateId, ban, banName: nomDeLInterdit(state, tc, ban), form: SE_JUGE.has(genre) ? "trial" : "raid", trigger: declencheur(state, i, year, pire.s[2]) }, { kind: "interdit", because: [] });
    return;
  }
  // Personne ne juge un litige de l'ombre (Miron 1999, relu) : plus on réprime ce qui se vend encore, plus on s'entretue.
  if (!SE_VEND.has(genre)) return;
  const deaths = Math.floor(COMPTES * pire.envers.reste * pire.envers.pression + tirage(graine, 7_000_000 + i, 1));
  if (deaths >= COMPTES_MIN) emit({ kind: "shadow_feud", year, siteId, stateId, ban, tenant: pire.envers.tenant, deaths }, { kind: "interdit", because: [] });
}

/**
 * Au résumé : par État, ce que les trafics versent à la garde (en dixièmes, lu
 * à sa capitale) ; par ville suivie, ce qu'une rafle a fait descendre d'un degré.
 */
export function enversDuResume(state: WorldSimState, monde: MondeSim): [id: string, poids: number, rafles: string[]][] {
  return (state.envers?.villes ?? []).flatMap((v): [string, number, string[]][] => {
    const e = state.politique.maitre[v.ville]!;
    const etat = state.states[e];
    if (!etat || !state.sites[v.ville]!.founded) return [];
    const poids = Math.round(10 * v.poids);
    const capitale = (etat.capitales.at(-1)?.[1] ?? etat.capitalSiteId) === monde.siteIds[v.ville];
    const rafles = v.suivis.filter((s) => s[3] >= 0 && state.year - s[3] <= ANS_DE_RAFLE).map((s) => s[0]);
    return [...(capitale && poids > 0 ? [[etat.id, poids, []] as [string, number, string[]]] : []), ...(rafles.length > 0 ? [[monde.siteIds[v.ville]!, 0, rafles] as [string, number, string[]]] : [])];
  });
}
