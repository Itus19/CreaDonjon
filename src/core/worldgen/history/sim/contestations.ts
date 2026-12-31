import { ANS_SANS_SOLDE, peutPrendreLeTrone } from "../../depense";
import type { FamilleDeDenree } from "../../../economie/familles";
import type { Politique } from "../../../economie/politiques";
import { ASSIETTES } from "../../finances";
import { ANS_DE_REMISE, budgetDe, garnison, impotRessenti, leveeDe, paieLePoste } from "./coffres";
import { agit, blessureDe, corruptionDe, degreApres, degreMax, degreSuivant, DEGRES, EMEUTE, griefContre, griefsDe, issueDe, SUPPLIQUE, SUPPLIQUE_OUBLIEE, type BlessuresDuPouvoir, type Issue, type MesuresDeContestation } from "../../contestation";
import { brasDe, possedantsDeLHistoire, terreManque, villeDuTravailDeLHistoire } from "./travail";
import { lienDominant, visageDuGrief, type VisageDuGrief } from "../../travail";
import { cleDeDemande, demandeDeLaCle, quiReclame, reponseALaDemande, voixQuiLAdmet, type Demande, type SituationDesDemandes } from "../../demandes";
import { vestigeDonneRaison } from "../../deplacements";
import { formeDeSociete, groupesDe, type Groupe, type VilleDesGroupes } from "../../groupes";
import { cleDeLoi, estUneTraceLoi, loiDeLaCle, type Loi } from "../../lois";
import { MORES_AXES, NB_AXES } from "../../moeurs";
import { estUnPeuple } from "../../bandes";
import { CRANS } from "../../coutumes";
import { estUneLoiDeFamille, loisQueLUsageContredit, SEUIL_DE_VALEUR, type Parente, type VilleDeParente } from "../../parente";
import { aVoix, empriseDe, regimeDeDepart, regimeDepuisRangs, regimeEnRangs, type Regime, type Vestige } from "../../regimeAxes";
import { CLES_DE_TRACES, CRISES, type CleDeTrace } from "../../reponses";
import { avecLeRegimeEcrit, type PouvoirEcrit } from "../../politiqueEnVille";
import { LOIS_DE_SUCCESSION } from "../../succession";
import { NB_NOUVELLES_VALEURS, NOUVELLES_VALEURS } from "../../valeurs";
import type { AbstractWorld } from "../../world";
import type { HistoryEvent } from "../simulate";
import { tirage } from "./couches";
import { sansAttachesDe } from "./foyers";
import { EDITS_MAX, idDeLEdit } from "./edits";
import { formeLueDansLHistoire } from "./formeLue";
import type { WorldSimState } from "./etat";
import { eventId, type Cause } from "./journal";
import type { MondeSim } from "./monde";
import type { TravailPolitique } from "./politique";
import { bougerLeRegime } from "./regimes";
import { oter, partir, poser } from "./reponses";
import { onSeTait, regimeLu } from "./silence";
import { ceQueLEgliseFaitAuTrone, parjureDepuis } from "./maisons";
import { jugementsDeLAnnee, PRATIQUES_JUGEES_PAR_LA_SIMULATION } from "./scandales";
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
const PAS_DES_DEMANDES = 30;
/** Ce qu'une loi vendue rapporte, en années de recette. */
const PRIX_D_UNE_LOI = 0.3;
const CE_QUE_COUTENT_LES_MENEURS = 0.3;
const CE_QUE_COUTE_LA_GARDE = 0.03;
const MARQUE_DE_LA_REPRESSION = 0.35;
const PART_QUI_S_EN_VA = 0.05;
const LIBERTE = MORES_AXES.indexOf("freedom");
const PIETE = MORES_AXES.indexOf("piety");
const RANG = NOUVELLES_VALEURS.indexOf("rank");
const ENTRAIDE = MORES_AXES.indexOf("mutual_aid");

export const regimesInitiaux = (): RegimesSim => ({ axes: [], vestiges: [], contestations: [], legitimite: [] });

export interface TravailContestations {
  /** Les métiers de chaque ville : ceux de la carte, sinon ceux d'un bourg de campagne. */
  metiers: VilleDesGroupes["metiers"][];
  noms: ReadonlyMap<string, string>;
  /** Les villes vivantes de chaque État, relues chaque année. */
  villes: number[][];
  /** L'indice de chaque ville et de chaque État, par identifiant. */
  sites: ReadonlyMap<string, number>;
  etats: Map<string, number>;
  /** V4-341 — les États que leur armée a renversés cette année, et la contestation qui l'a fait. */
  coups: Map<number, string>;
  /** V4-330 : les usages de famille d'une ville et ses lois ; absent d'un monde où la parenté est restée simple. */
  parenteDe?: (i: number, year: number, enGuerre: boolean) => { parente: Parente; lois: VilleDeParente["lois"] };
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
    sites: new Map(monde.siteIds.map((id, i) => [id, i])),
    etats: new Map(),
    coups: new Map(),
  };
}

/** L'année où elle tombe, une ville de l'histoire se lit comme la page d'une ville : mêmes groupes, même forme. */
export function villeDeLHistoire(state: WorldSimState, monde: MondeSim, t: TravailContestations, i: number, enGuerre: boolean): VilleDesGroupes {
  const p = state.population;
  const K = p.nbParts;
  let premier = 0;
  for (let k = 1; k < K; k++) if (p.parts[i * K + k]! > p.parts[i * K + premier]!) premier = k;
  const peuples: { cle: string; part: number; regne: boolean }[] = [];
  for (let k = 0; k < monde.peupleIds.length; k++) if (p.parts[i * K + k]! >= PART_D_UN_GROUPE) peuples.push({ cle: monde.peupleIds[k]!, part: p.parts[i * K + k]!, regne: k === premier });
  const e = state.politique.maitre[i]!;
  return {
    ...formeLueDansLHistoire(state, monde, i, enGuerre),
    metiers: t.metiers[i]!,
    fois: foisDeLaVille(state, i, e),
    peuples,
    traces: new Set((state.reponses?.traces[i] ?? []).map((x) => CLES_DE_TRACES[x[0]]!)),
    bandes: (state.bandes ?? []).filter((b) => !estUnPeuple(b.genre) && (b.origine === i || b.liens.includes(i))).map((b) => ({ cle: b.id, effectif: b.effectif })),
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

/** V4-341 — ce que pèsent les finances d'un État sur la ville `i` : son impôt partout, et dans sa capitale la solde qu'il doit. */
function loisDesFinances(state: WorldSimState, tp: TravailPolitique, i: number, e: number): Loi[] {
  const b = budgetDe(state, e);
  if (b === null) return [];
  return [{ sorte: "fiscal", assiette: ASSIETTES[b.assiette]! }, ...(b.sansSolde >= ANS_SANS_SOLDE && i === tp.capitale[e] ? [{ sorte: "unpaid" } as const] : [])];
}

/** Celles qu'on peut contester : une loi de famille que l'usage suit déjà ne pèse sur personne (V4-330). */
function loisQuiPesent(state: WorldSimState, t: TravailContestations, tp: TravailPolitique, i: number, e: number, year: number, enGuerre: boolean): Loi[] {
  const lois = [...loisDe(state, i, e), ...loisDesFinances(state, tp, i, e)];
  const deFamille = (l: Loi) => l.sorte === "trace" && estUneLoiDeFamille(l.trace);
  if (!lois.some(deFamille)) return lois;
  const p = t.parenteDe?.(i, year, enGuerre);
  const contredites: readonly string[] = p ? loisQueLUsageContredit(p.lois, p.parente) : [];
  return lois.filter((l) => !deFamille(l) || contredites.includes((l as Extract<Loi, { sorte: "trace" }>).trace));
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

const BREAK_OATH = PRATIQUES_JUGEES_PAR_LA_SIMULATION.indexOf("break_oath");
/** V4-279 (§3.8) — ce que son propre peuple reproche à un trône qui a trahi sa parole : rien là où l'on s'en accommode. */
export function reprocheDuParjure(state: WorldSimState, monde: MondeSim, e: number, capitale: number, year: number): number {
  if (parjureDepuis(state, e, year) === null) return 0;
  const cran = CRANS[jugementsDeLAnnee(state, monde, capitale, year)[BREAK_OATH]!];
  return cran === "unthinkable" ? 0.2 : cran === "punished" ? 0.1 : 0;
}

/** V4-341 (§7.3) — le faste ne porte que qui règne par la tradition, la foi ou soi-même. */
const ECLAT_DU_FASTE = 0.05;
const eclatDuFaste = (state: WorldSimState, e: number, r: Regime): number => (["tradition", "faith", "person"].includes(r.legitimacy_source) && paieLePoste(state, e, "splendour") === true ? ECLAT_DU_FASTE : 0);
/** V4-341 (§7.6) — une garnison veille de plus près. */
const ZELE_D_UNE_GARNISON = 0.1;

const DEFAITE_RECENTE = 5;
/** Ce qui, cette année, peut blesser un pouvoir (§2.4). */
function blessures(state: WorldSimState, tp: TravailPolitique, e: number, capitale: number, trouble: number, year: number): BlessuresDuPouvoir {
  const defaite = state.guerres.defaiteEn[e] ?? null;
  const rel = state.religions;
  const foi = rel?.religionDEtat[e] ?? -1;
  return {
    troneDispute: trouble > 0,
    charteViolee: (state.reponses?.traces[capitale] ?? []).some((x) => CLES_DE_TRACES[x[0]] === "strong_rule"),
    defaite: defaite !== null && year - defaite <= DEFAITE_RECENTE,
    famine: tp.affamees[e]! > 0,
    foiPerdue: rel !== undefined && foi >= 0 && (rel.parts[capitale * rel.capacite + foi] ?? 0) < 0.5,
  };
}

/** Ce qu'on a refusé manque-t-il encore ? */
function tientEncore(cle: string, lois: readonly Loi[]): boolean {
  const d = demandeDeLaCle(cle);
  if (d === null || d.sorte === "voix") return d !== null;
  const la = lois.some((l) => cleDeLoi(l) === cleDeLoi(d.loi));
  return d.sorte === "pose" ? !la : la;
}

type Emit = (event: HistoryEvent, cause?: Cause) => void;
const EN_ARMES = "class:arms";
const ORDRE_EN_ARMES = "institution:military_order";
const SOLDE = cleDeLoi({ sorte: "unpaid" });
const cleDuGroupe = (g: Groupe) => `${g.genre}:${g.cle}`;

export function stepContestations(state: WorldSimState, year: number, graine: number, monde: MondeSim, t: TravailContestations, tp: TravailPolitique, emit: Emit): void {
  const r = state.regimes;
  if (r === undefined) return;
  t.coups.clear();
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
    const legitimite = borner(legitimiteDe(etat.stabilite, trouble, state.moeurs?.villes[capitale * NB_AXES + LIBERTE] ?? 0, regime) - blessureDe(regime.legitimacy_source, blessures(state, tp, e, capitale, trouble, year)) + ceQueLEgliseFaitAuTrone(state, e, capitale, year) + eclatDuFaste(state, e, regime) - reprocheDuParjure(state, monde, e, capitale, year));
    const chute = (r.legitimite[e] ?? legitimite) - legitimite;
    r.legitimite[e] = legitimite;
    const ouverture = guerre || trouble > 0 || tp.affamees[e]! > 0 || etat.stabilite < STABILITE_BASSE;
    const enCours = r.contestations[e]!;
    // V4-341 : la mutinerie de l'année est déjà une émeute ; au-delà de quatre affaires, elle prend la place de la moins grave.
    if ((budgetDe(state, e)?.sansSolde ?? 0) === ANS_SANS_SOLDE && !enCours.some((c) => c[2] === SOLDE)) {
      if (enCours.length >= CONTESTATIONS_MAX) enCours.splice(enCours.indexOf(enCours.reduce((a, b) => (b[3] < a[3] ? b : a))), 1);
      enCours.push([capitale, EN_ARMES, SOLDE, EMEUTE, year, EMEUTE]);
    }
    const chercher = (year - state.startYear + e) % (ouverture ? PAS_D_OUVERTURE : PAS_CALME) === 0;
    if (enCours.length === 0 && !chercher) continue;

    const budget = budgetDe(state, e);
    const levee = leveeDe(state, e);
    const pese = (i: number) => {
      const v = villeDeLHistoire(state, monde, t, i, guerre);
      const forme = formeDeSociete(v);
      const poigne = (v.emprise + 1) / 2;
      const zele = borner(zeleDe(poigne, v.classes?.[3] ?? 0.03, v.traces.has("strong_rule")) + (garnison(state, i) ? ZELE_D_UNE_GARNISON : 0));
      const mesures: MesuresDeContestation = { valeurs: v.valeurs, legitimite, zele, declin: state.economie.ereTon[e] === "crise", ouverture: ouverture || state.recoltes.famineDebut[i] !== null, exemple: false, sansAttaches: sansAttachesDe(state, i) > 0, ...(budget ? { impot: impotRessenti(budget, year) } : {}) };
      return { v, forme, zele, mesures, groupes: groupesDe(v, forme, possedantsDeLHistoire(state, monde, i, v, forme)) };
    };
    const raison = (g: Groupe) => vestigeDonneRaison(g, regime, r.vestiges[e]!);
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
      if (loi === null || (loi.sorte === "refusal" ? !tientEncore(loi.demande, loisDe(state, i, e)) : !loisQuiPesent(state, t, tp, i, e, year, guerre).some((l) => cleDeLoi(l) === loiCle))) continue;
      // Les années de silence se comptent sans rien relire de la ville.
      if (degre < 0) {
        // Le premier murmure d'après rouvre l'affaire : elle repart de cette année.
        gardees.push([i, cle, loiCle, degre + 1, degre === -1 ? year : depuis, 0]);
        continue;
      }
      const { v, forme, zele, mesures, groupes } = pese(i);
      const g = groupes.find((x) => cleDuGroupe(x) === cle);
      const grief = g && griefContre(loi, g, { ...mesures, ouverture: mesures.ouverture || raison(g), exemple: exemple(i, cle) });
      if (!g || !grief || (loi.sorte === "refusal" && loi.demande === "voix" && aVoix(g, regime))) continue;
      // V4-338 (§6.8) : là où s'opposer est interdit, la colère monte sans se montrer. Le pouvoir n'entend qu'un murmure et n'y répond pas ;
      // le jour où l'emprise tombe, l'échelle est déjà à son vrai degré.
      if (onSeTait(state, i, e)) {
        const tu = agit(grief) ? degreSuivant(degre, { agit: true, chute, max: degreMax(forme, grief.tort) }) : degre || null;
        if (tu !== null) gardees.push([i, cle, loiCle, tu, depuis, pic]);
        continue;
      }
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
          ...(cle === EN_ARMES || cle === ORDRE_EN_ARMES ? { armee: levee !== null && peutPrendreLeTrone(levee), solde: loi.sorte === "unpaid" } : {}),
          peutPartir: monde.voisins[i]!.some((j) => state.sites[j]!.founded && maitre[j] !== e),
        },
        tirage(graine, 5_000_000 + i, 2 * q),
        tirage(graine, 5_000_000 + i, 2 * q + 1),
      );
      if (cherchee === null) {
        gardees.push(nouveau);
        continue;
      }
      appliquer(state, monde, t, tp, e, nouveau, loi, g, cherchee, year, emit);
      // Qu'on achète qui réclamait, et l'affaire est close : il a eu quelque chose.
      const reste = loi.sorte === "refusal" && cherchee === "bought" ? null : degreApres(cherchee);
      if (reste !== null) gardees.push([i, cle, loiCle, reste, depuis, 0]);
    }

    // 2. Une ville par État : le grief le plus pressant y murmure.
    if (chercher && gardees.length < CONTESTATIONS_MAX) {
      const i = villes[Math.floor(tirage(graine, 5_500_000 + e, 0) * villes.length)]!;
      const lois = loisQuiPesent(state, t, tp, i, e, year, guerre);
      if (lois.length > 0 && !gardees.some((c) => c[0] === i)) {
        const { groupes, mesures } = pese(i);
        const pire = griefsDe(lois, groupes, mesures, raison)[0];
        if (pire && agit(pire)) gardees.push([i, cleDuGroupe(pire.groupe), cleDeLoi(pire.loi), 0, year, 0]);
      }
    }

    // 3. Une fois par génération, le groupe de la capitale qui parle le plus fort réclame ce qui lui manque (§2.7).
    if ((year - state.startYear + e) % PAS_DES_DEMANDES === PAS_DES_DEMANDES >> 1) reclamer(state, monde, t, tp, e, capitale, regime, pese(capitale).groupes, gardees, year, emit);
    r.contestations[e] = gardees;
  }
}

/** Le nom d'une foi ou d'un peuple ; les autres groupes se disent par leur genre. */
export function nomDuGroupe(state: WorldSimState, noms: ReadonlyMap<string, string>, groupe: string): string | null {
  const cle = groupe.slice(groupe.indexOf(":") + 1);
  if (groupe.startsWith("people:")) return noms.get(cle) ?? null;
  return groupe.startsWith("faith:") ? (state.religions?.noms[state.religions.ids.indexOf(cle)] ?? null) : null;
}

/** Écrit la fin d'une contestation ; rend son identifiant, que la loi retirée cite. */
function ecrire(state: WorldSimState, monde: MondeSim, t: TravailContestations, e: number, c: ContestationSim, year: number, issue: Issue, emit: Emit): string {
  const [i, groupe, law, , since, pic] = c;
  const event = {
    kind: "contest" as const,
    year,
    since,
    stateId: state.states[e]!.id,
    siteId: monde.siteIds[i]!,
    group: groupe,
    groupName: nomDuGroupe(state, t.noms, groupe),
    law,
    degree: DEGRES[pic]!,
    outcome: issue,
    ...visageDe(state, monde, i, groupe),
  };
  const x = state.edits?.enVigueur[e]?.find((y) => `edict:${y.politique}:${y.famille}` === law);
  emit(event, { kind: "contestation", because: x ? [idDeLEdit(x, event.stateId)] : [] });
  return eventId("contest", year, `${event.siteId}:${groupe}:${law}`);
}

/** Un coup de force ébranle tout l'État, et vide les coffres dans les mains des soldats. */
const CE_QUE_COUTE_UN_COUP = 0.15;
/** V4-333 (§5.10) : le grief de qui travaille prend le visage du lien qui domine la ville ; rien là où le travail ne se lit pas. */
function visageDe(state: WorldSimState, monde: MondeSim, i: number, groupe: string): { face?: VisageDuGrief } {
  if (monde.secteurs === undefined || (groupe !== "class:workers" && groupe !== "trade:workers")) return {};
  const v = formeLueDansLHistoire(state, monde, i, false);
  const ville = villeDuTravailDeLHistoire(state, monde, i, v, formeDeSociete(v));
  const lien = ville && lienDominant(ville);
  const face = lien ? visageDuGrief(lien) : null;
  return face ? { face } : {};
}

const REVOLTE_DANS_LES_CRISES = CRISES.indexOf("revolt");

function appliquer(state: WorldSimState, monde: MondeSim, t: TravailContestations, tp: TravailPolitique, e: number, c: ContestationSim, loi: Loi, g: Groupe, issue: Exclude<Issue, "secession">, year: number, emit: Emit): void {
  const etat = state.states[e]!;
  const i = c[0];
  const source = ecrire(state, monde, t, e, c, year, issue, emit);
  switch (issue) {
    case "conceded":
    case "withdrawn":
      if (loi.sorte === "refusal") accorder(state, t, tp, e, demandeDeLaCle(loi.demande), g, year, source, emit);
      else retirer(state, t, e, loi, issue === "conceded", year, source, emit);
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
      // Ce qu'elle fait au régime se lit au journal, l'année finie (`regimes.ts`).
      return;
    }
    case "coup":
      etat.stabilite = Math.max(0, etat.stabilite - CE_QUE_COUTE_UN_COUP);
      state.economie.tresor[e] = Math.max(0, state.economie.tresor[e]!);
      state.finances!.budgets[e]!.sansSolde = 0;
      // Qui régnait tombe cette année, par la porte ordinaire de la fin d'un règne ; le régime se déplace l'année finie (`regimes.ts`).
      if (etat.reignEnd !== null) etat.reignEnd = year;
      t.coups.set(e, source);
      return;
    case "departure":
      partir(state, monde, i, PART_QUI_S_EN_VA, false);
      return;
  }
}

/** La loi tombe dans tout l'État, ou s'adoucit en licence. */
function retirer(state: WorldSimState, t: TravailContestations, e: number, loi: Loi, adoucie: boolean, year: number, source: string, emit: Emit): void {
  if (loi.sorte === "fiscal") {
    const b = budgetDe(state, e);
    if (b) b.remise = year + ANS_DE_REMISE;
    return;
  }
  if (loi.sorte === "trace") {
    for (const i of t.villes[e]!) oter(state, i, loi.trace as CleDeTrace);
    return;
  }
  const ed = state.edits;
  if (loi.sorte !== "edict" || !ed) return;
  const x = ed.enVigueur[e]!.find((y) => y.politique === loi.politique && y.famille === loi.famille);
  if (!x) return;
  const stateId = state.states[e]!.id;
  const cause: Cause = { kind: source.startsWith("law_demand:") ? "demande" : "contestation", because: [source] };
  ed.enVigueur[e] = ed.enVigueur[e]!.filter((y) => y !== x);
  emit({ kind: "edict", year, stateId, policy: x.politique, family: x.famille, outcome: "lifted", grip: null }, cause);
  if (!adoucie) return;
  ed.enVigueur[e]!.push({ ...x, politique: "licensed", depuis: year, calme: 0 });
  emit({ kind: "edict", year, stateId, policy: "licensed", family: x.famille, outcome: "issued", grip: null }, cause);
}

/** Ce que le MJ a écrit du pouvoir d'un État : ses axes, et ses lois dans chacune de ses villes. Sans régime encore (le réglage vient de s'allumer), les axes attendent l'année d'après. */
export function ecrireLePouvoir(state: WorldSimState, e: number, ecrit: PouvoirEcrit, edits: readonly EditEcrit[] = []): void {
  const rangs = state.regimes?.axes[e];
  if (rangs) state.regimes!.axes[e] = regimeEnRangs(avecLeRegimeEcrit(regimeDepuisRangs(rangs), ecrit.axes));
  for (const { law, posed } of ecrit.laws) {
    for (let i = 0; i < state.politique.maitre.length; i++) {
      if (state.politique.maitre[i] !== e || !state.sites[i]!.founded) continue;
      if (posed) poser(state, i, CLES_DE_TRACES.indexOf(law), 1, state.year, REVOLTE_DANS_LES_CRISES, 0);
      else oter(state, i, law);
    }
  }
  const enVigueur = state.edits?.enVigueur[e];
  if (!enVigueur) return;
  for (const { politique, famille, pose } of edits) {
    if (pose === enVigueur.some((x) => x.politique === politique && x.famille === famille)) continue;
    const autres = state.edits!.enVigueur[e]!.filter((x) => (pose ? x.famille !== famille : x.famille !== famille || x.politique !== politique));
    state.edits!.enVigueur[e] = pose && autres.length < EDITS_MAX ? [...autres, { politique, famille, depuis: state.year, cause: "demande", calme: 0 }] : autres;
  }
}
/** V4-298 : un édit que le personnage au trône pose ou lève ; il vaut dans l'histoire comme celui d'un PNJ. */
export interface EditEcrit {
  politique: Politique;
  famille: FamilleDeDenree;
  pose: boolean;
}

/** Le groupe qui parle le plus fort demande ; un refus devient un grief, et la contestation commence à la supplique, puisqu'on l'a dit tout haut. */
function reclamer(state: WorldSimState, monde: MondeSim, t: TravailContestations, tp: TravailPolitique, e: number, i: number, regime: Regime, groupes: readonly Groupe[], gardees: ContestationSim[], year: number, emit: Emit): void {
  if (gardees.some((c) => c[0] === i)) return;
  const situation: SituationDesDemandes = {
    regime,
    lois: loisDe(state, i, e),
    cherte: tp.affamees[e]! > 0,
    pieuse: (state.moeurs?.villes[i * NB_AXES + PIETE] ?? 0) >= 0.2,
    dure: (state.moeurs?.villes[i * NB_AXES + ENTRAIDE] ?? 0) < -0.1,
    editsPleins: (state.edits?.enVigueur[e]?.length ?? EDITS_MAX) >= EDITS_MAX,
    tresor: state.economie.tresor[e]!,
    ...(t.parenteDe ? { parente: t.parenteDe(i, year, tp.enGuerre[e] === 1).parente, libre: (state.moeurs?.villes[i * NB_AXES + LIBERTE] ?? 0) > SEUIL_DE_VALEUR } : {}),
    ...(monde.secteurs ? { travail: { brasManquent: brasDe(state, monde, i, year) === "short", terreManque: terreManque(state, monde, i), rangHaut: (state.moeurs?.valeurs?.[i * NB_NOUVELLES_VALEURS + RANG] ?? 0) >= SEUIL_DE_VALEUR } } : {}),
  };
  const trouve = quiReclame(groupes, situation);
  if (!trouve) return;
  const { groupe, demande } = trouve;
  const answer = reponseALaDemande(groupe, demande, situation);
  const cle = cleDuGroupe(groupe);
  const demand = cleDeDemande(demande);
  const stateId = state.states[e]!.id;
  emit({ kind: "law_demand", year, stateId, siteId: monde.siteIds[i]!, group: cle, groupName: nomDuGroupe(state, t.noms, cle), demand, answer }, { kind: "demande", because: [] });
  if (answer === "refused") {
    if (gardees.length < CONTESTATIONS_MAX) gardees.push([i, cle, cleDeLoi({ sorte: "refusal", demande: demand }), SUPPLIQUE, year, SUPPLIQUE]);
    return;
  }
  if (answer === "sold") state.economie.tresor[e]! += PRIX_D_UNE_LOI;
  accorder(state, t, tp, e, demande, groupe, year, eventId("law_demand", year, `${stateId}:${demand}`), emit);
}

/** Ce qu'on a réclamé devient la loi. `source` : la demande, ou la contestation qui l'a arrachée. */
function accorder(state: WorldSimState, t: TravailContestations, tp: TravailPolitique, e: number, d: Demande | null, g: Groupe, year: number, source: string, emit: Emit): void {
  if (d === null) return;
  if (d.sorte === "voix") {
    const voix = voixQuiLAdmet(g, regimeDepuisRangs(state.regimes!.axes[e]!));
    if (voix) bougerLeRegime(state, e, "voice", voix, "voice_granted", year, [source], emit);
    return;
  }
  if (d.sorte === "leve") return retirer(state, t, e, d.loi, false, year, source, emit);
  if (d.loi.sorte === "trace") {
    const trace = CLES_DE_TRACES.indexOf(d.loi.trace);
    // Une charte est celle d'une ville ; les autres lois sont celles du pays.
    for (const i of d.loi.trace === "charter" ? [tp.capitale[e]!] : t.villes[e]!) poser(state, i, trace, 1, year, REVOLTE_DANS_LES_CRISES, 0);
    return;
  }
  const ed = state.edits;
  if (!ed || ed.enVigueur[e]!.length >= EDITS_MAX) return;
  const { politique, famille } = d.loi;
  ed.enVigueur[e]!.push({ politique, famille, depuis: year, cause: "demande", calme: 0 });
  emit({ kind: "edict", year, stateId: state.states[e]!.id, policy: politique, family: famille, outcome: "issued", grip: null }, { kind: "demande", because: [source] });
}
