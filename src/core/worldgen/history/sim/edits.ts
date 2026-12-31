import { quiRegne } from "./decideurs";
import { poigneDe } from "../../regimeAxes";
import type { FamilleDeDenree } from "../../../economie/familles";
import { POIGNES, RECETTE_DANS_L_HISTOIRE, type CauseDEdit, type Poigne, type Politique } from "../../../economie/politiques";
import { RESSOURCES } from "../../milieu";
import { chanceDePasser } from "../../contestation";
import { regimeDepuisRangs } from "../../regimeAxes";
import { MORES_AXES, NB_AXES } from "../../moeurs";
import type { HistoryEvent } from "../simulate";
import { tirage } from "./couches";
import type { TravailEconomie } from "./economie";
import type { WorldSimState } from "./etat";
import { eventId, type Cause } from "./journal";
import type { MondeSim } from "./monde";
import type { TravailPolitique } from "./politique";

/**
 * V4-87 (specs/histoire-du-monde.md §28) — Les édits : un État répond à une
 * famine, à une dette ou à une guerre en réglant le commerce d'une famille de
 * denrées. **Aucun dé ne décide d'un édit** : la crise l'ouvre, la poigne de
 * l'État (les mœurs de sa capitale, sa stabilité) choisit la politique, et sa
 * terre la denrée ; la graine ne départage que des denrées équivalentes.
 *
 * La couche passe après la monnaie, dont elle lit la dette, et avant la
 * politique, qui relit le trésor. V4-277 : un édit ne coûte plus rien à la
 * stabilité ni à la richesse par nature ; ce sont les groupes qu'il lèse.
 */

/** Un édit en vigueur. */
export interface EditSim {
  politique: Politique;
  famille: FamilleDeDenree;
  depuis: number;
  cause: CauseDEdit;
  /** Années de suite sans la crise qui l'a fait naître. */
  calme: number;
}

export interface EditsSim {
  /** Par État, ses édits en vigueur. */
  enVigueur: EditSim[][];
  /** L'année de son dernier édit. */
  dernier: (number | null)[];
}

/** Trois édits au plus par État, à dix ans d'écart au moins. */
export const EDITS_MAX = 3;
const REPOS = 10;
/** La famine gouverne quand elle tient un quart des villes ; la dette, au bout de deux ans. */
const PART_AFFAMEE = 0.25;
const DETTE_ANNEES = 2;
/** Un État en guerre réquisitionne quand il lui reste moins d'une demi-année de recette. */
const TRESOR_DE_GUERRE = 0.5;
/** La poigne, de 0 à 1 : ferme dès 0,58, lâche sous 0,42. */
const FERME = 0.58;
const LACHE = 0.42;
/** Au-delà, un État ne concède plus la vente : il la tient lui-même. */
const TOUT_PUISSANT = 0.72;
/** Une société qui aime la piété interdit de boire le grain. */
const PIEUSE = 0.2;
/** Combien d'années de calme pour lever un édit ; une recette se lâche moins vite que le prix du pain. */
const CALME: Readonly<Record<Politique, number>> = { price_cap: 3, ban: 5, requisition: 1, licensed: 15, tax: 20, monopoly: 30, state_run: 45 };

/** Au-delà de quatre générations, un édit tombe en désuétude, même si la crise revient souvent. */
const DESUETUDE = 120;

const LIBERTE = MORES_AXES.indexOf("freedom");
const PIETE = MORES_AXES.indexOf("piety");
const bit = (r: (typeof RESSOURCES)[number]) => 1 << RESSOURCES.indexOf(r);
/** Ce qu'un État concède, taxe ou réquisitionne : d'abord ce que sa terre donne. */
const DENREES_DU_SOL: ReadonlyArray<readonly [number, FamilleDeDenree]> = [
  [bit("salt"), "salt"],
  [bit("metal"), "iron"],
  [bit("precious"), "precious"],
];
const DENREES_D_IMPOT: readonly FamilleDeDenree[] = ["drink", "cloth", "salt", "spices"];
const DENREES_D_ARMEE: readonly FamilleDeDenree[] = ["iron", "livestock", "grain", "cloth"];

export function editsDeDepart(etats: number): EditsSim {
  return { enVigueur: Array.from({ length: etats }, () => []), dernier: new Array<number | null>(etats).fill(null) };
}

export const nomDeLaPoigne = (p: number): Poigne => (p >= FERME ? POIGNES[0] : p < LACHE ? POIGNES[2] : POIGNES[1]);

/** Ce que l'État fait d'une crise ; `null` : il laisse faire. Une guerre se nourrit de réquisitions tant qu'il reste de quoi payer ; le trésor vide, elle se finance comme une dette. */
export function choisirLaPolitique(cause: CauseDEdit, poigne: number, piete: number, tresorVide = false): Politique | null {
  const nom = nomDeLaPoigne(poigne);
  if (cause === "famine") return nom === "firm" ? "price_cap" : nom === "measured" && piete >= PIEUSE ? "ban" : null;
  if (cause === "guerre" && !tresorVide) return nom === "loose" ? null : "requisition";
  if (nom === "firm") return poigne >= TOUT_PUISSANT ? "state_run" : "monopoly";
  return nom === "measured" ? "tax" : "licensed";
}

/** La denrée visée : le grain ou la boisson d'une famine, sinon ce que la terre donne, sinon une denrée ordinaire de ce genre. */
function choisirLaFamille(politique: Politique, sol: number, prises: ReadonlySet<FamilleDeDenree>, u: number): FamilleDeDenree | null {
  const libres = (l: readonly FamilleDeDenree[]) => l.filter((f) => !prises.has(f));
  if (politique === "price_cap") return libres(["grain"])[0] ?? null;
  if (politique === "ban") return libres(["drink"])[0] ?? null;
  const duSol = politique === "monopoly" || politique === "state_run" ? libres(DENREES_DU_SOL.flatMap(([b, f]) => ((sol & b) !== 0 ? [f] : []))) : [];
  const choix = duSol.length > 0 ? duSol : libres(politique === "requisition" ? DENREES_D_ARMEE : DENREES_D_IMPOT);
  return choix[Math.floor(u * choix.length)] ?? null;
}

type Emit = (event: HistoryEvent, cause?: Cause) => void;

export function stepEdits(state: WorldSimState, year: number, graine: number, monde: MondeSim, t: TravailEconomie, tp: TravailPolitique, emit: Emit): void {
  const ed = state.edits;
  if (!ed) return;
  const eco = state.economie;
  for (let e = 0; e < state.states.length; e++) {
    const etat = state.states[e];
    if (!etat.founded || etat.mort !== null || t.villes[e] === 0) {
      // Un État disparu emporte ses édits : la frise dit déjà sa chute.
      if (ed.enVigueur[e].length > 0) ed.enVigueur[e] = [];
      continue;
    }
    const dette = state.monnaie?.detteEn[e] ?? null;
    const crise: Readonly<Record<Exclude<CauseDEdit, "demande">, boolean>> = {
      famine: t.affamees[e] > 0 && t.affamees[e] >= PART_AFFAMEE * t.villes[e],
      guerre: t.enGuerre[e] === 1 && eco.tresor[e] < TRESOR_DE_GUERRE,
      dette: dette !== null && year - dette >= DETTE_ANNEES,
    };
    // Tant que la crise dure un peu, l'édit tient : une seule ville qui a faim, une guerre même bien payée, une dette neuve. Celui qu'un groupe a obtenu (V4-277) n'a pas de crise : il tient le temps ordinaire.
    const dure: Readonly<Record<CauseDEdit, boolean>> = { famine: t.affamees[e] > 0, guerre: t.enGuerre[e] === 1, dette: eco.tresor[e] < 0, demande: false };

    // 1. Les édits en vigueur rapportent, et finissent.
    const gardes: EditSim[] = [];
    for (const x of ed.enVigueur[e]) {
      x.calme = dure[x.cause] ? 0 : x.calme + 1;
      if (x.calme >= CALME[x.politique] || year - x.depuis >= DESUETUDE) {
        emit({ kind: "edict", year, stateId: etat.id, policy: x.politique, family: x.famille, outcome: "lifted", grip: null }, { kind: "edit", because: [idDeLEdit(x, etat.id)] });
        continue;
      }
      eco.tresor[e] += RECETTE_DANS_L_HISTOIRE[x.politique];
      gardes.push(x);
    }
    ed.enVigueur[e] = gardes;

    // 2. Une crise ouvre un édit : la faim d'abord, puis la guerre, puis la dette.
    const dernier = ed.dernier[e];
    if (gardes.length >= EDITS_MAX || (dernier !== null && year - dernier < REPOS)) continue;
    const capitale = tp.capitale[e] ?? -1;
    if (capitale < 0) continue;
    // V4-277 : plus il y a de mains qui doivent dire oui, plus l'édit tarde ; la crise qui dure le redemande l'an prochain.
    const rangs = state.regimes?.axes[e];
    if (!crise.famine && !crise.guerre && !crise.dette) continue;
    // V4-268 : et qui règne le veut plus ou moins.
    const qui = quiRegne(state, monde, "reform", e, capitale, year);
    if (qui.facteur === 0 || (rangs && tirage(graine, 7_000_000 + e, 0) >= chanceDePasser(regimeDepuisRangs(rangs)) * qui.facteur)) continue;
    const axe = (a: number) => state.moeurs?.villes[capitale * NB_AXES + a] ?? 0;
    const poigne = poigneDe(axe(LIBERTE), etat.stabilite);
    for (const cause of ["famine", "guerre", "dette"] as const) {
      if (!crise[cause] || gardes.some((x) => x.cause === cause && cause !== "dette")) continue;
      const politique = choisirLaPolitique(cause, poigne, axe(PIETE), eco.tresor[e] < 0);
      if (politique === null) continue;
      const famille = choisirLaFamille(politique, solDe(state, monde, e), new Set(gardes.map((x) => x.famille)), tirage(graine, e, 0));
      if (famille === null) continue;
      gardes.push({ politique, famille, depuis: year, cause, calme: 0 });
      ed.dernier[e] = year;
      emit(
        { kind: "edict", year, stateId: etat.id, policy: politique, family: famille, outcome: "issued", grip: nomDeLaPoigne(poigne) },
        // La guerre se relie après coup (`relierLesCauses`) : son identifiant ne se fixe qu'à la paix.
        { kind: cause, because: cause === "dette" && dette !== null ? [eventId("debt", dette, etat.id)] : cause === "famine" ? famineDe(state, monde, e) : [], ...qui.signer() },
      );
      break;
    }
  }
}

/** La famine de la région où sa ville la plus affamée a faim ; elle s'écrira sous cet identifiant à sa fin. */
function famineDe(state: WorldSimState, monde: MondeSim, e: number): string[] {
  const rec = state.recoltes;
  let pire = -1;
  for (let i = 0; i < rec.famineDebut.length; i++) {
    if (state.politique.maitre[i] === e && state.sites[i].founded && rec.famineDebut[i] !== null && (pire < 0 || rec.famineForce[i] > rec.famineForce[pire])) pire = i;
  }
  const r = pire < 0 ? -1 : monde.region[pire];
  const debut = r < 0 ? null : rec.regionFamineDebut[r];
  return debut === null ? [] : [eventId("famine", debut, monde.regionIds[r])];
}

/** L'édit au journal. */
export const idDeLEdit = (x: Pick<EditSim, "politique" | "famille" | "depuis">, stateId: string): string => eventId("edict", x.depuis, `${stateId}:${x.politique}:${x.famille}:issued`);

/** Les ressources de toutes les villes de l'État, un bit par rang de `RESSOURCES`. */
function solDe(state: WorldSimState, monde: MondeSim, e: number): number {
  let sol = 0;
  const maitre = state.politique.maitre;
  for (let i = 0; i < maitre.length; i++) if (maitre[i] === e && state.sites[i].founded) sol |= monde.ressources[i];
  return sol;
}
