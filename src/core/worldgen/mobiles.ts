import { SeededRng } from "../dice/rng";
import { deriveSeed } from "./seed";
import { RAISONS, type Ambition, type Raison, type SiegeTenu } from "./sieges";

export { RAISONS, type Raison };

/**
 * V4-362 (`specs/histoire-du-monde.md` §33.7) — pourquoi une personne a fait ce
 * que le journal dit : une raison choisie après coup dans ce qu'elle porte, et
 * la même histoire vue par d'autres. Tout se calcule à la lecture, rien ne se
 * garde, et la vérité ne va qu'au MJ. Module PUR ; les mots sont dans
 * `src/i18n/mobilesFr.ts`.
 */

/** Ce que le fait demande à qui le décide. */
export const DECISIONS = ["war", "conquest", "founding", "secession", "preaching", "banding"] as const;
export type Decision = (typeof DECISIONS)[number];

/** La décision d'un fait (`idOf`) ; `null` : personne ne l'a décidé. */
export function decisionDuFait(eventId: string, role: string): Decision | null {
  switch (eventId.split(":")[0]) {
    case "war_end":
      return "war";
    case "town_taken":
      return "conquest";
    case "founding":
      return "founding";
    case "state_birth":
      return role === "chef" ? "secession" : "founding";
    case "schism":
      return "preaching";
    case "band":
      return "banding";
    default:
      return null;
  }
}

/** Combien chaque raison va dans le sens de chaque décision ; absente : elle n'y mène pas. */
const SENS: Record<Decision, Partial<Record<Raison, number>>> = {
  war: { arms: 1, quiet: 0.6, order: 0.4, gain: 0.7, honour: 0.7, kin: 0.6, hold: 0.7, grow: 1, avenge: 1.3, faith: 0.8 },
  conquest: { arms: 0.9, order: 0.5, gain: 0.9, honour: 0.4, kin: 0.5, hold: 0.4, grow: 1.2, avenge: 1.2, faith: 0.8 },
  founding: { arms: 0.4, quiet: 0.8, order: 0.9, liberty: 0.8, gain: 0.7, honour: 0.7, self: 0.6, kin: 1, hold: 0.8, grow: 0.8, faith: 0.8 },
  secession: { arms: 0.5, liberty: 1.3, gain: 0.7, honour: 0.6, self: 0.9, kin: 0.9, hold: 0.4, grow: 0.8, avenge: 1.2, faith: 0.9 },
  preaching: { quiet: 0.6, order: 0.7, liberty: 0.9, gain: 0.3, honour: 0.7, self: 0.5, kin: 0.9, hold: 0.3, faith: 1.2 },
  banding: { arms: 0.8, liberty: 0.9, gain: 1.2, self: 0.9, kin: 0.7, hold: 0.8, grow: 0.7 },
};

export const DE_L_AMBITION: Record<Ambition, Raison> = { keep: "hold", expand: "grow", enrich: "gain", avenge: "avenge", convert: "faith" };
/** L'ambition pèse comme un pôle très marqué. */
const POIDS_DE_L_AMBITION = 0.7;

/** Ce qui se dit la tête haute, du plus au moins honorable. */
const HONORABLE: readonly Raison[] = ["kin", "honour", "faith", "quiet", "liberty", "order", "avenge", "hold", "arms", "grow", "self", "gain"];

/** La force de chaque raison chez cette personne, de 0 à 1. */
function forces(poles: readonly number[], ambition: Ambition): Partial<Record<Raison, number>> {
  const [pf = 0, of = 0, wh = 0, ic = 0] = poles.map((x) => x / 10);
  const f: Partial<Record<Raison, number>> = { arms: pf, quiet: -pf, order: -of, liberty: of, gain: -wh, honour: wh, self: -ic, kin: ic };
  const a = DE_L_AMBITION[ambition];
  f[a] = Math.max(0, f[a] ?? 0) + POIDS_DE_L_AMBITION;
  return f;
}

export const VERSIONS = ["true", "power", "rival", "tale"] as const;
export type Version = (typeof VERSIONS)[number];

export interface Mobile {
  decision: Decision;
  /** La raison selon chacun : le journal, le pouvoir, l'autre camp, qui raconte. */
  raisons: Record<Version, Raison>;
  /** Passé deux générations, la légende décale l'année et y met un dieu ; `null` : on s'en souvient encore. */
  legende: { decalage: number; dieu: boolean } | null;
}

/** Deux générations : au-delà, plus personne n'a connu qui l'a vu. */
export const DEUX_GENERATIONS = 60;

/** Pourquoi cette personne a pris cette décision, en quatre versions, toujours les mêmes. `notee` (V4-268) : la raison que le journal a gardée, quand elle a vraiment décidé. */
export function mobileDe(p: { graine: number; eventId: string; annee: number; aujourdhui: number; decision: Decision; siege: Pick<SiegeTenu, "poles" | "defaite">; ambition: Ambition; facteurDeVie?: number; notee?: Raison }): Mobile {
  const f = forces(p.siege.poles, p.ambition);
  const possibles = RAISONS.filter((r) => (SENS[p.decision][r] ?? 0) > 0 && (f[r] ?? 0) > 0 && (r !== "avenge" || p.siege.defaite !== null));
  // Une personne sans rien de marqué tient, tout simplement, à ce qu'elle a.
  const deduites: readonly Raison[] = possibles.length > 0 ? possibles : ["hold"];
  const raisons = p.notee === undefined || deduites.includes(p.notee) ? deduites : [...deduites, p.notee];
  const poids = (r: Raison) => (SENS[p.decision][r] ?? 0) * (f[r] ?? 0);
  const vraie = p.notee ?? [...raisons].sort((a, b) => poids(b) - poids(a) || RAISONS.indexOf(a) - RAISONS.indexOf(b))[0]!;
  const parHonneur = [...raisons].sort((a, b) => HONORABLE.indexOf(a) - HONORABLE.indexOf(b));
  const rng = new SeededRng(deriveSeed(p.graine, "mobile", p.eventId));
  const ancien = p.aujourdhui - p.annee >= DEUX_GENERATIONS * (p.facteurDeVie ?? 1);
  // La légende ne garde qu'un trait : la raison la plus simple, vengeance, foi ou bravoure.
  const simple: Raison = p.siege.defaite !== null && raisons.includes("avenge") ? "avenge" : raisons.includes("faith") ? "faith" : (f.arms ?? 0) > 0 ? "arms" : "honour";
  const decalage = (5 + rng.nextInt(36)) * (rng.nextInt(2) === 0 ? -1 : 1);
  return {
    decision: p.decision,
    raisons: { true: vraie, power: parHonneur[0]!, rival: parHonneur.at(-1)!, tale: ancien ? simple : vraie },
    legende: ancien ? { decalage, dieu: rng.nextInt(2) === 0 } : null,
  };
}
