import { agit, corruptionDe, degreApres, degreMax, degreSuivant, DEGRES, griefContre, griefsDe, issueDe, SUPPLIQUE, SUPPLIQUE_OUBLIEE, type Issue, type MesuresDeContestation } from "../../contestation";
import { formeDeSociete, groupesDe, type FormeDeSociete, type Groupe, type VilleDesGroupes } from "../../groupes";
import { cleDeLoi, estUneTraceLoi, loiDeLaCle, type Loi } from "../../lois";
import { NB_AXES } from "../../moeurs";
import { NB_INTIMES } from "../../intime";
import { aVoix, deplacerLeRegime, empriseDe, regimeDeDepart, regimeDepuisRangs, regimeEnRangs, type Regime, type Vestige } from "../../regimeAxes";
import { CLES_DE_TRACES, CRISES, type CleDeTrace } from "../../reponses";
import { admetUneFormeDure } from "../../servitude";
import { CLES_D_INSTITUTIONS } from "../../societe";
import { LOIS_DE_SUCCESSION } from "../../succession";
import { NB_NOUVELLES_VALEURS } from "../../valeurs";
import type { AbstractWorld } from "../../world";
import type { HistoryEvent } from "../simulate";
import { tirage } from "./couches";
import { idDeLEdit, poigneDe } from "./edits";
import type { WorldSimState } from "./etat";
import { eventId, type Cause } from "./journal";
import type { MondeSim } from "./monde";
import type { TravailPolitique } from "./politique";
import { oter, partir, poser } from "./reponses";
import { classesDeLaVille } from "./societe";
import { troubleDeLEtat } from "./trones";
import { marquer } from "./violences";

/**
 * V4-277 (`specs/societes.md` §2.4 et §2.9, ADR 0200) — le régime de chaque
 * État, et les lois qu'on y conteste. Ce n'est pas une couche de plus (V4-261) :
 * le pas de la politique l'appelle, une fois la stabilité de l'année connue.
 * Rien ne vit ici tant que le réglage `politique` du monde n'est pas « vivante ».
 *
 * Le calcul est rare : les villes où une contestation est en cours, et une
 * ville par État, celle que l'année désigne. Les règles sont dans
 * `worldgen/contestation.ts` ; ici, on les nourrit et on applique l'issue.
 */

/** Une contestation en cours : la ville, le groupe (« genre:clé »), la loi, le degré, l'année du premier murmure, le plus haut degré atteint. */
export type ContestationSim = [ville: number, groupe: string, loi: string, degre: number, depuis: number, pic: number];
export interface RegimesSim {
  /** Par État, ses huit axes (`CLES_D_AXES`) ; `null` tant qu'il n'est pas né. */
  axes: (number[] | null)[];
  vestiges: Vestige[][];
  contestations: ContestationSim[][];
  /** La légitimité de l'an dernier : une chute soudaine enflamme, une usure lente non. */
  legitimite: (number | null)[];
}
export const CONTESTATIONS_MAX = 4;
/** On écoute une ville par État : une année sur cinq quand le pouvoir a de quoi trembler, sinon une sur dix. */
const PAS_D_OUVERTURE = 5;
const PAS_CALME = 10;
/** Un pouvoir vacille sous cette stabilité. */
const STABILITE_BASSE = 0.45;
const CE_QUE_COUTENT_LES_MENEURS = 0.3;
const CE_QUE_COUTE_LA_GARDE = 0.03;
const MARQUE_DE_LA_REPRESSION = 0.35;
const PART_QUI_S_EN_VA = 0.05;
const LIBERTE = 1;

export const regimesInitiaux = (): RegimesSim => ({ axes: [], vestiges: [], contestations: [], legitimite: [] });

export interface TravailContestations {
  /** Les métiers de chaque ville : ceux de la carte, sinon ceux d'un bourg de campagne. */
  metiers: VilleDesGroupes["metiers"][];
  noms: ReadonlyMap<string, string>;
  /** Les villes vivantes de chaque État, relues chaque année. */
  villes: number[][];
}
const METIERS_D_UN_BOURG = [{ cle: "paysan·ne", part: 0.6 }, { cle: "artisan·e", part: 0.2 }, { cle: "commerçant·e", part: 0.1 }];

export function travailContestations(world: AbstractWorld, monde: MondeSim): TravailContestations {
  const deLaCarte = new Map(world.sites.map((s) => [s.id, s.settlement.trades]));
  return {
    metiers: monde.siteIds.map((id) => {
      const l = deLaCarte.get(id) ?? [];
      const total = l.reduce((n, x) => n + x.share, 0);
      return l.length === 0 ? METIERS_D_UN_BOURG : l.map((x) => ({ cle: x.key, part: x.share / total }));
    }),
    noms: new Map(world.cultures.map((c) => [c.id, c.name])),
    villes: [],
  };
}

/** L'année où elle tombe, une ville de l'histoire se lit comme la page d'une ville : mêmes groupes, même forme. */
export function villeDeLHistoire(state: WorldSimState, monde: MondeSim, t: TravailContestations, i: number, enGuerre: boolean): VilleDesGroupes {
  const m = state.moeurs;
  const tranche = (v: readonly number[] | undefined, n: number): (number | null)[] => (v ? v.slice(i * n, (i + 1) * n) : new Array<null>(n).fill(null));
  const p = state.population;
  const K = p.nbParts;
  let premier = 0;
  for (let k = 1; k < K; k++) if (p.parts[i * K + k]! > p.parts[i * K + premier]!) premier = k;
  const peuples: { cle: string; part: number; regne: boolean }[] = [];
  for (let k = 0; k < monde.peupleIds.length; k++) if (p.parts[i * K + k]! >= PART_D_UN_GROUPE) peuples.push({ cle: monde.peupleIds[k]!, part: p.parts[i * K + k]!, regne: k === premier });
  const e = state.politique.maitre[i]!;
  const loiDeServitude = e < 0 ? undefined : state.servitude?.formes[e];
  return {
    population: p.pop[i]!,
    richesse: Math.min(1, Math.max(-1, state.economie.richesse[i]! - 1)),
    emprise: e < 0 ? 0 : 2 * poigneDe(m?.villes[i * NB_AXES + LIBERTE] ?? 0, state.states[e]!.stabilite) - 1,
    valeurs: [...tranche(m?.villes, NB_AXES), ...tranche(m?.intimes, NB_INTIMES), ...tranche(m?.valeurs, NB_NOUVELLES_VALEURS)],
    classes: state.societe ? classesDeLaVille(state, monde, i, enGuerre) : null,
    institutions: (state.societe?.villes[i] ?? []).map(([rang, force]) => ({ cle: CLES_D_INSTITUTIONS[rang]!, force })),
    metiers: t.metiers[i]!,
    fois: foisDeLaVille(state, i, e),
    peuples,
    asservis: state.servitude?.asservis[i] ?? 0,
    servitudeAdmise: loiDeServitude ? admetUneFormeDure(loiDeServitude) : false,
    traces: new Set((state.reponses?.traces[i] ?? []).map((x) => CLES_DE_TRACES[x[0]]!)),
    bandes: (state.bandes ?? []).filter((b) => b.origine === i || b.liens.includes(i)).map((b) => ({ cle: b.id, effectif: b.effectif })),
    maisons: [],
  };
}
/** En dessous, une foi ou un peuple ne fait pas un groupe. */
const PART_D_UN_GROUPE = 0.05;

function foisDeLaVille(state: WorldSimState, i: number, e: number): VilleDesGroupes["fois"] {
  const r = state.religions;
  if (!r) return [];
  const dEtat = e < 0 ? -1 : (r.religionDEtat[e] ?? -1);
  const persecute = (state.reponses?.traces[i] ?? []).some((x) => CLES_DE_TRACES[x[0]] === "inquisition");
  const out: { cle: string; part: number; statut: "first" | "tolerated" | "hidden" }[] = [];
  for (let k = 0; k < r.ids.length; k++) {
    const part = r.parts[i * r.capacite + k] ?? 0;
    if (part >= PART_D_UN_GROUPE) out.push({ cle: r.ids[k]!, part, statut: k === dEtat ? "first" : persecute && dEtat >= 0 ? "hidden" : "tolerated" });
  }
  return out.sort((a, b) => b.part - a.part || (a.cle < b.cle ? -1 : 1));
}

/** Les lois qui pèsent sur la ville `i` : les édits de son État, et les traces qui sont des lois. */
function loisDe(state: WorldSimState, i: number, e: number): Loi[] {
  return [
    ...(state.edits?.enVigueur[e] ?? []).map((x): Loi => ({ sorte: "edict", politique: x.politique, famille: x.famille })),
    ...(state.reponses?.traces[i] ?? []).flatMap((x): Loi[] => {
      const trace = CLES_DE_TRACES[x[0]]!;
      return estUneTraceLoi(trace) ? [{ sorte: "trace", trace }] : [];
    }),
  ];
}

const borner = (v: number) => Math.min(1, Math.max(0, v));

/** La légitimité d'un État, de 0 à 1 : sa stabilité la porte ; un trône disputé et une société libre qu'on n'écoute pas la minent. */
export function legitimiteDe(stabilite: number, trouble: number, liberte: number, r: Regime): number {
  const sourd = r.voice === "none" || r.voice === "initiates" ? 1 : r.voice === "adults" ? 0 : 0.5;
  return borner(0.25 + 0.7 * stabilite - trouble - 0.2 * sourd * Math.max(0, liberte));
}

/** Le zèle de la garde, de 0 à 1 : la poigne, les gens d'armes, un pouvoir sans partage. */
export function zeleDe(poigne: number, armes: number, pouvoirSansPartage: boolean): number {
  return borner(0.4 * poigne + 1.5 * armes + (pouvoirSansPartage ? 0.2 : 0));
}

/** Un régime change une fois par siècle et se lit chaque année : ses rangs sont remplacés, jamais retouchés, on garde donc la lecture. */
const DEJA_LUS = new WeakMap<number[], Regime>();
function regimeLu(rangs: number[]): Regime {
  const lu = DEJA_LUS.get(rangs) ?? regimeDepuisRangs(rangs);
  DEJA_LUS.set(rangs, lu);
  return lu;
}

type Emit = (event: HistoryEvent, cause?: Cause) => void;
const cleDuGroupe = (g: Groupe) => `${g.genre}:${g.cle}`;

export function stepContestations(state: WorldSimState, year: number, graine: number, monde: MondeSim, t: TravailContestations, tp: TravailPolitique, emit: Emit): void {
  const r = state.regimes;
  if (r === undefined) return;
  const S = state.states.length;
  while (r.axes.length < S) {
    r.axes.push(null);
    r.vestiges.push([]);
    r.contestations.push([]);
    r.legitimite.push(null);
  }
  while (t.villes.length < S) t.villes.push([]);
  for (const l of t.villes) l.length = 0;
  const maitre = state.politique.maitre;
  for (let i = 0; i < maitre.length; i++) if (maitre[i]! >= 0 && state.sites[i]!.founded) t.villes[maitre[i]!]!.push(i);

  for (let e = 0; e < S; e++) {
    const etat = state.states[e]!;
    const villes = t.villes[e]!;
    const capitale = tp.capitale[e]!;
    if (!etat.founded || etat.mort !== null || villes.length === 0 || capitale < 0) {
      if (r.contestations[e]!.length > 0) r.contestations[e] = [];
      continue;
    }
    const guerre = tp.enGuerre[e] === 1;
    if (r.axes[e] === null) {
      const v = villeDeLHistoire(state, monde, t, capitale, guerre);
      const loi = state.successions?.trones[e]?.loi;
      r.axes[e] = regimeEnRangs(regimeDeDepart(formeDeSociete(v), v.valeurs, tirage(graine, 6_000_000 + e, 0), loi === undefined ? undefined : LOIS_DE_SUCCESSION[loi]));
    }
    const regime = regimeLu(r.axes[e]!);
    const trouble = troubleDeLEtat(state, e);
    const legitimite = legitimiteDe(etat.stabilite, trouble, state.moeurs?.villes[capitale * NB_AXES + LIBERTE] ?? 0, regime);
    const chute = (r.legitimite[e] ?? legitimite) - legitimite;
    r.legitimite[e] = legitimite;
    const ouverture = guerre || trouble > 0 || tp.affamees[e]! > 0 || etat.stabilite < STABILITE_BASSE;
    const enCours = r.contestations[e]!;
    const chercher = (year - state.startYear + e) % (ouverture ? PAS_D_OUVERTURE : PAS_CALME) === 0;
    if (enCours.length === 0 && !chercher) continue;

    const pese = (i: number) => {
      const v = villeDeLHistoire(state, monde, t, i, guerre);
      const forme = formeDeSociete(v);
      const poigne = (v.emprise + 1) / 2;
      const zele = zeleDe(poigne, v.classes?.[3] ?? 0.03, v.traces.has("strong_rule"));
      const mesures: MesuresDeContestation = { valeurs: v.valeurs, legitimite, zele, declin: state.economie.ereTon[e] === "crise", ouverture: ouverture || state.recoltes.famineDebut[i] !== null, exemple: false };
      return { v, forme, zele, mesures, groupes: groupesDe(v, forme) };
    };
    const exemple = (i: number, groupe: string) => r.contestations.some((l) => l.some((c) => c[1] === groupe && c[0] !== i && monde.voisins[i]!.includes(c[0])));

    // 1. Celles qui durent : elles montent, retombent, ou trouvent leur issue.
    const gardees: ContestationSim[] = [];
    for (const [q, c] of enCours.entries()) {
      const [i, cle, loiCle, degre, depuis, pic] = c;
      // La ville a changé de maître : la révolte l'a emportée si on y contestait encore au grand jour.
      if (maitre[i] !== e || !state.sites[i]!.founded) {
        if (maitre[i]! >= 0 && state.sites[i]!.founded && pic > SUPPLIQUE && state.states[maitre[i]!]!.naissance !== null && year - state.states[maitre[i]!]!.naissance! <= 1)
          ecrire(state, monde, t, e, c, year, "secession", emit);
        continue;
      }
      const loi = loiDeLaCle(loiCle);
      // La loi est tombée d'elle-même : il n'y a plus rien à contester.
      if (loi === null || !loisDe(state, i, e).some((l) => cleDeLoi(l) === loiCle)) continue;
      // Les années de silence se comptent sans rien relire de la ville.
      if (degre < 0) {
        // Le premier murmure d'après rouvre l'affaire : elle repart de cette année.
        gardees.push([i, cle, loiCle, degre + 1, degre === -1 ? year : depuis, 0]);
        continue;
      }
      const { v, forme, zele, mesures, groupes } = pese(i);
      const g = groupes.find((x) => cleDuGroupe(x) === cle);
      const grief = g && griefContre(loi, g, { ...mesures, exemple: exemple(i, cle) });
      if (!g || !grief) continue;
      const suivant = degreSuivant(degre, { agit: agit(grief), chute, max: degreMax(forme, grief.tort) });
      if (suivant === null || (suivant <= SUPPLIQUE && year - depuis >= SUPPLIQUE_OUBLIEE)) continue;
      const nouveau: ContestationSim = [i, cle, loiCle, suivant, depuis, Math.max(pic, suivant)];
      const cherchee = issueDe(
        {
          degre: suivant,
          regime,
          emprise: empriseDe(v.emprise),
          voix: aVoix(g, regime),
          part: g.part,
          organisation: g.organisation,
          tresor: state.economie.tresor[e]!,
          zele,
          legitimite,
          adoucissable: loi.sorte === "edict" && loi.politique !== "tax" && loi.politique !== "price_cap" && loi.politique !== "licensed",
          peutPartir: monde.voisins[i]!.some((j) => state.sites[j]!.founded && maitre[j] !== e),
        },
        tirage(graine, 5_000_000 + i, 2 * q),
        tirage(graine, 5_000_000 + i, 2 * q + 1),
      );
      if (cherchee === null) {
        gardees.push(nouveau);
        continue;
      }
      appliquer(state, monde, t, tp, e, nouveau, loi, cherchee, year, emit);
      const reste = degreApres(cherchee);
      if (reste !== null) gardees.push([i, cle, loiCle, reste, depuis, 0]);
    }

    // 2. Une ville par État : le grief le plus pressant y murmure.
    if (chercher && gardees.length < CONTESTATIONS_MAX) {
      const i = villes[Math.floor(tirage(graine, 5_500_000 + e, 0) * villes.length)]!;
      const lois = loisDe(state, i, e);
      if (lois.length > 0 && !gardees.some((c) => c[0] === i)) {
        const { groupes, mesures } = pese(i);
        const pire = griefsDe(lois, groupes, mesures)[0];
        if (pire && agit(pire)) gardees.push([i, cleDuGroupe(pire.groupe), cleDeLoi(pire.loi), 0, year, 0]);
      }
    }
    r.contestations[e] = gardees;
  }
}

/** Écrit la fin d'une contestation ; rend son identifiant, que la loi retirée cite. */
function ecrire(state: WorldSimState, monde: MondeSim, t: TravailContestations, e: number, c: ContestationSim, year: number, issue: Issue, emit: Emit): string {
  const [i, groupe, law, , since, pic] = c;
  const cle = groupe.slice(groupe.indexOf(":") + 1);
  const foi = groupe.startsWith("faith:") ? (state.religions?.ids.indexOf(cle) ?? -1) : -1;
  const event = {
    kind: "contest" as const,
    year,
    since,
    stateId: state.states[e]!.id,
    siteId: monde.siteIds[i]!,
    group: groupe,
    groupName: foi >= 0 ? state.religions!.noms[foi]! : groupe.startsWith("people:") ? (t.noms.get(cle) ?? null) : null,
    law,
    degree: DEGRES[pic]!,
    outcome: issue,
  };
  const x = state.edits?.enVigueur[e]?.find((y) => `edict:${y.politique}:${y.famille}` === law);
  emit(event, { kind: "contestation", because: x ? [idDeLEdit(x, event.stateId)] : [] });
  return eventId("contest", year, `${event.siteId}:${groupe}:${law}`);
}

const REVOLTE_DANS_LES_CRISES = CRISES.indexOf("revolt");

function appliquer(state: WorldSimState, monde: MondeSim, t: TravailContestations, tp: TravailPolitique, e: number, c: ContestationSim, loi: Loi, issue: Exclude<Issue, "secession">, year: number, emit: Emit): void {
  const etat = state.states[e]!;
  const i = c[0];
  const source = ecrire(state, monde, t, e, c, year, issue, emit);
  switch (issue) {
    case "conceded":
    case "withdrawn":
      retirer(state, t, e, loi, issue === "conceded", year, source, emit);
      return;
    case "bought":
      state.economie.tresor[e]! -= CE_QUE_COUTENT_LES_MENEURS * (1 + corruptionDe(regimeDepuisRangs(state.regimes!.axes[e]!)));
      return;
    case "repressed":
      etat.stabilite = Math.max(0, etat.stabilite - CE_QUE_COUTE_LA_GARDE);
      if (state.violences) marquer(state, i, year, "purge", MARQUE_DE_LA_REPRESSION, e, -1);
      return;
    case "charter": {
      retirer(state, t, e, loi, false, year, source, emit);
      poser(state, i, CLES_DE_TRACES.indexOf("charter"), 1, year, REVOLTE_DANS_LES_CRISES, 0);
      // §2.4 : une contestation qui obtient une charte ajoute une main au pouvoir ; quand il y en a assez, la loi le dit juste.
      const r = state.regimes!;
      const regime = regimeDepuisRangs(r.axes[e]!);
      const plus = { one: "two", two: "three", three: "four", four: null, scattered: null } as const;
      const main = plus[regime.powers];
      const change = main ? deplacerLeRegime(regime, r.vestiges[e]!, "powers", main, year) : deplacerLeRegime(regime, r.vestiges[e]!, "legitimacy_source", "law", year);
      if (change) {
        r.axes[e] = regimeEnRangs(change.regime);
        r.vestiges[e] = change.vestiges;
      }
      return;
    }
    case "departure":
      partir(state, monde, i, PART_QUI_S_EN_VA, false);
      return;
  }
}

/** La loi tombe dans tout l'État, ou s'adoucit en licence. */
function retirer(state: WorldSimState, t: TravailContestations, e: number, loi: Loi, adoucie: boolean, year: number, source: string, emit: Emit): void {
  if (loi.sorte === "trace") {
    for (const i of t.villes[e]!) oter(state, i, loi.trace as CleDeTrace);
    return;
  }
  const ed = state.edits;
  if (loi.sorte !== "edict" || !ed) return;
  const x = ed.enVigueur[e]!.find((y) => y.politique === loi.politique && y.famille === loi.famille);
  if (!x) return;
  const stateId = state.states[e]!.id;
  const cause: Cause = { kind: "contestation", because: [source] };
  ed.enVigueur[e] = ed.enVigueur[e]!.filter((y) => y !== x);
  emit({ kind: "edict", year, stateId, policy: x.politique, family: x.famille, outcome: "lifted", grip: null }, cause);
  if (!adoucie) return;
  ed.enVigueur[e]!.push({ ...x, politique: "licensed", depuis: year, calme: 0 });
  emit({ kind: "edict", year, stateId, policy: "licensed", family: x.famille, outcome: "issued", grip: null }, cause);
}
