import { SeededRng } from "../dice/rng";
import { deriveSeed } from "../worldgen/seed";
import { normalizeForMatching } from "../linker/normalize";
import type { BandTier } from "../psyche/bands";
import type { QuestBlockData } from "../schemas/blocks/quest";
import type { SettlementWealth } from "../schemas/blocks/settlement";
import type { JournalEvent } from "./turnUndo";
import { QUEST_STAKES, vivants, type QuestStakes } from "./soloQuests";

/**
 * V3.2-116 (ADR 0128) — La récompense matérielle d'une quête se négocie.
 * Seule l'XP est automatique (V3.2-94) ; l'or vient d'une annonce, d'une
 * négociation avec le donneur, ou de sa reconnaissance. Fonctions pures :
 * le moteur fixe tous les nombres (règle 8), l'IA raconte.
 *
 * À l'offre, le moteur tire une fois ce que le donneur peut payer : un
 * secret du MJ, jamais sur la carte. Négocier lance un jet (Persuasion ou
 * Intimidation, choisi ici) ; sa marge dévoile une part de ce budget.
 */

/** Ce qu'un donneur peut payer, en pièces d'or, selon l'enjeu : [min, max] dans une ville de richesse correcte. */
const BUDGET_PO: Readonly<Record<QuestStakes, readonly [number, number]>> = {
  modeste: [5, 20],
  serieux: [25, 100],
  grand: [150, 500],
};

/** Même échelle que la bourse des PNJ (`npcGear.ts`) : une ville modeste paie moitié, une ville réputée le double. */
const FACTEUR_RICHESSE: Readonly<Record<SettlementWealth, number>> = { modeste: 0.5, correcte: 1, reputee: 2 };

/** Le budget du donneur, à graine fixe : même graine, même somme. Une pièce au moins. */
export function budgetDuDonneur(params: { seed: number; stakes: QuestStakes; wealth: SettlementWealth }): number {
  const [min, max] = BUDGET_PO[params.stakes];
  const rng = new SeededRng(deriveSeed(params.seed, "budget-de-quete"));
  const base = min + rng.nextInt(max - min + 1);
  return Math.max(1, Math.round(base * FACTEUR_RICHESSE[params.wealth]));
}

/** Le DD de la négociation : plus l'enjeu est grand, plus le donneur tient à son or. */
export function ddDeNegociation(stakes: QuestStakes): number {
  return stakes === "modeste" ? 12 : stakes === "serieux" ? 15 : 18;
}

/** Une menace, dite ou sous-entendue : le jet devient Intimidation. */
const MENACE = /\b(sinon|ou je te|ou je vous|tu vas me payer|vous allez me payer|tu le regretteras|vous le regretterez|je te previens|je vous previens)\b/;
/** Lexique fermé d'une demande d'argent : il faut parler du prix, pas seulement payer. */
const DEMANDE = /\b(je veux \d+|j'en veux \d+|je demande \d+|j'exige|c'est trop peu|c'est peu|pas assez paye|pas assez|combien tu paies|combien tu payes|combien payez-vous|combien vous payez|combien ca paie|combien ca paye|quelle recompense|paie-moi|payez-moi|tu vas me payer|vous allez me payer|le double)\b/;

/** « Je veux 50 po », « c'est trop peu » : une négociation, en Persuasion, ou en Intimidation s'il y a une menace. `null` : rien à négocier. */
export function negociationDansLaPhrase(phrase: string): "persuasion" | "intimidation" | null {
  const texte = normalizeForMatching(phrase).replace(/[’`]/g, "'");
  if (!DEMANDE.test(texte)) return null;
  return MENACE.test(texte) ? "intimidation" : "persuasion";
}

const AMICAL: ReadonlySet<BandTier> = new Set(["slight_pos", "strong_pos", "extreme_pos"]);
const TRES_RECONNAISSANT: ReadonlySet<BandTier> = new Set(["strong_pos", "extreme_pos"]);

export type IssueDeNegociation = { kind: "accord"; montant: number } | { kind: "maintenue" } | { kind: "vexe" };

/**
 * L'issue d'une négociation, d'après la marge du jet (total moins DD). Une
 * réussite dévoile la moitié du budget, les trois quarts à 5 de marge, tout
 * à 10 ; jamais moins que la somme déjà annoncée. Un échec garde l'offre ;
 * un échec de 5 ou plus vexe un donneur qui n'est pas amical : il retire
 * la somme.
 */
export function issueDeNegociation(params: { budget: number; actuelle: number | null; marge: number; attitude: BandTier | null }): IssueDeNegociation {
  if (params.marge >= 0) {
    const part = params.marge >= 10 ? 1 : params.marge >= 5 ? 0.75 : 0.5;
    return { kind: "accord", montant: Math.max(params.actuelle ?? 0, Math.max(1, Math.round(params.budget * part))) };
  }
  if (params.marge <= -5 && !(params.attitude && AMICAL.has(params.attitude))) return { kind: "vexe" };
  return { kind: "maintenue" };
}

/** Sans accord, à la réussite : un donneur très reconnaissant donne de un quart à la moitié de son budget ; les autres remercient (`null`). */
export function cadeauDeReconnaissance(params: { budget: number; attitude: BandTier | null; seed: number }): number | null {
  if (!params.attitude || !TRES_RECONNAISSANT.has(params.attitude)) return null;
  const rng = new SeededRng(deriveSeed(params.seed, "cadeau-de-quete"));
  const part = 0.25 + rng.nextInt(26) / 100;
  return Math.max(1, Math.round(params.budget * part));
}

const ID_CONVENUE = "negociee";

/** Inscrit la somme convenue sur la quête (une récompense `grant` en pièces d'or), ou la retire (`null`). Une seule : renégocier la remplace. */
export function recompenseConvenue(data: QuestBlockData, montant: number | null): QuestBlockData {
  const autres = data.rewards.filter((r) => r.id !== ID_CONVENUE);
  return { ...data, rewards: montant === null ? autres : [...autres, { id: ID_CONVENUE, text: `${montant} po`, grant: { kind: "coins", coin: "gp", amount: montant } }] };
}

/** La somme en pièces d'or déjà promise : convenue, ou annoncée (une annonce, une quête du wiki). `null` : rien de promis. */
export function sommeConvenue(data: QuestBlockData): number | null {
  const or = data.rewards.flatMap((r) => (r.grant?.kind === "coins" && r.grant.coin === "gp" ? [r.grant.amount] : []));
  return or.length > 0 ? or.reduce((s, n) => s + n, 0) : null;
}

/** Une négociation par quête : le prix fixé ne se rejoue pas, sauf si « Annuler ce tour » l'a défait. */
export function dejaNegociee(events: readonly JournalEvent[], blockId: string): boolean {
  return vivants(events).some((e) => {
    const n = e.payload.quest_negotiation as { block_id?: unknown } | undefined;
    return e.kind === "world_update" && typeof n === "object" && n !== null && n.block_id === blockId;
  });
}

/**
 * Le budget tiré à l'offre, relu dans le journal : la dernière carte vivante
 * de cette quête porte `budget_po` et `stakes`, que le fil ne montre jamais
 * (`mapQuestOffer` ne les lit pas). `null` : une offre d'avant V3.2-116.
 */
export function lireBudget(events: readonly JournalEvent[], blockId: string): { budget: number; stakes: QuestStakes } | null {
  let trouve: { budget: number; stakes: QuestStakes } | null = null;
  for (const e of vivants(events)) {
    const o = e.payload.quest_offer as { block_id?: unknown; budget_po?: unknown; stakes?: unknown } | undefined;
    if (e.kind !== "world_update" || typeof o !== "object" || o === null || o.block_id !== blockId) continue;
    if (typeof o.budget_po !== "number" || !Number.isInteger(o.budget_po) || o.budget_po < 1) continue;
    trouve = { budget: o.budget_po, stakes: (QUEST_STAKES as readonly unknown[]).includes(o.stakes) ? (o.stakes as QuestStakes) : "serieux" };
  }
  return trouve;
}

/** Le texte des récompenses après une négociation, pour la carte de l'offre : « 60 XP · 50 po ». `null` : aucune. */
export function texteDesRecompenses(data: QuestBlockData): string | null {
  const textes = data.rewards.map((r) => r.text).filter((t) => t.trim() !== "");
  return textes.length > 0 ? textes.join(" · ") : null;
}

/** Pour la carte de l'offre : le texte des récompenses après la dernière négociation vivante de chaque quête. Absente : la carte garde le sien. */
export function recompensesNegociees(events: readonly JournalEvent[]): Map<string, string | null> {
  const parQuete = new Map<string, string | null>();
  for (const e of vivants(events)) {
    const n = e.payload.quest_negotiation as { block_id?: unknown; reward_text?: unknown } | undefined;
    if (e.kind !== "world_update" || typeof n !== "object" || n === null || typeof n.block_id !== "string") continue;
    parQuete.set(n.block_id, typeof n.reward_text === "string" && n.reward_text !== "" ? n.reward_text : null);
  }
  return parQuete;
}
