import { relireLesFaits, type FaitNarrable } from "./fait";

/**
 * V4-313 — Ce que le journal garde du combat raconté, et ce qu'on en relit.
 * Un texte par geste (`combat_de`), écrit une fois : recharger la page le
 * redonne tel quel. Module PUR.
 */
export const COMBAT_SOURCE = "combat_raconte";
const SORTES: ReadonlySet<string> = new Set(["coup", "pv", "etat", "sauvegarde_au_sort", "approche", "se_releve", "tient_bon", "fuite", "reddition", "fin_du_combat"]);

export interface EvenementLu {
  id: string;
  seq: number;
  kind: string;
  payload: Readonly<Record<string, unknown>>;
}

/** Chaque texte porte la mémoire des précédents : une dizaine de rounds, sans relire tout le journal. */
const TOURNURES_GARDEES = 120;
export const memoireApres = (dejaDites: readonly string[], neuves: readonly string[]): string[] => [...dejaDites, ...neuves].slice(-TOURNURES_GARDEES);

const mots = (x: unknown): string[] => (Array.isArray(x) ? x.filter((y): y is string => typeof y === "string") : []);

export function texteDuCombat(payload: Readonly<Record<string, unknown>>): string | null {
  return payload.source === COMBAT_SOURCE && typeof payload.texte === "string" && payload.texte !== "" ? payload.texte : null;
}

/**
 * Ce qui reste à raconter : les faits de combat écrits depuis le dernier texte,
 * le geste auquel l'accrocher, et les tournures lues récemment. `enPlus` : les
 * faits du tour que le journal n'a pas encore ; ils précèdent le tour des PNJ.
 */
export function resteARaconter(evenements: readonly EvenementLu[], enPlus: readonly FaitNarrable[]): { geste: string; faits: FaitNarrable[]; dejaDites: string[] } | null {
  const ordonnes = [...evenements].sort((a, b) => a.seq - b.seq);
  const geste = ordonnes.findLast((e) => e.kind === "roll" || e.kind === "player_action")?.id;
  if (!geste) return null;
  const dernier = ordonnes.findLastIndex((e) => e.payload.source === COMBAT_SOURCE);
  const dejaDites = mots(ordonnes[dernier]?.payload.tournures);
  // Les suites d'un tour arrivent après son texte ; leurs coups sont passés par `enPlus`.
  const neufs = ordonnes.slice(dernier + 1).filter((e) => e.payload.source !== "suites");
  const pnj = neufs.findIndex((e) => e.payload.source === "npc_turns");
  const duRang = (es: readonly EvenementLu[]) => es.flatMap((e) => relireLesFaits(e.payload.types)).filter((t) => SORTES.has(t.sorte));
  const avant = pnj < 0 ? neufs : neufs.slice(0, pnj);
  return { geste, dejaDites, faits: [...duRang(avant), ...enPlus.filter((t) => SORTES.has(t.sorte)), ...(pnj < 0 ? [] : duRang(neufs.slice(pnj)))] };
}
