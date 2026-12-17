import type { DetectionDePiege, NeutralisationDePiege, PalierDePiege, PiegeSrd } from "@/src/core/rules/piegesSrd";
import type { CaseDePiege, TrapInstance, TrapsBlockData } from "@/src/core/schemas/blocks/traps";

/**
 * V4-96 (esquisse C) — les appels de l'écran des pièges, pour le MJ seul :
 * la vue d'un lieu, un geste sur un piège, les pièges posés sur le plan d'un
 * combat. Rien n'est lu en boucle : à l'ouverture et après un geste.
 */

export interface PiegeDuMj extends TrapInstance {
  nom: string;
  palierDeLaFiche: PalierDePiege | null;
  detection: DetectionDePiege[];
  neutralisation: NeutralisationDePiege[];
  course: PiegeSrd["course"] | null;
  /** La pierre qui roule, déclenchée et pas arrêtée. */
  roule: boolean;
}

export interface VueDesPieges {
  modeles: { cle: string; nom: string; paliers: number[]; declencheur: string; sur: "sol" | "objet" }[];
  pieges: PiegeDuMj[];
  reperesParLaTable: string[];
  combatEnCours: { id: string; nom: string | null } | null;
  personnages: { id: string; nom: string }[];
  creatures: { id: string; nom: string }[];
  bloc: { id: string; version: number } | null;
}

export type GesteDePiegeUi =
  | { kind: "poser"; cle: string; palier: number; piece: string | null; objet: string | null }
  | { kind: "retirer"; trapId: string }
  | { kind: "etat"; trapId: string; etat: "arme" | "neutralise" | "inerte" }
  | { kind: "repere"; trapId: string; pour: "table" | string[] }
  | { kind: "declencher"; trapId: string; cibles: string[] }
  | { kind: "plan"; trapId: string; combatId: string | null }
  | { kind: "cases"; trapId: string; cases: CaseDePiege[] }
  | { kind: "rouler"; trapId: string; cibles: string[] }
  | { kind: "arreter"; trapId: string }
  | { kind: "passage"; trapId: string; participantId: string };

export interface IssueDuGeste {
  faits: string[];
  bloc?: { id: string; data: TrapsBlockData; version: number };
}

export interface PiegeDuPlan {
  id: string;
  locationId: string;
  lieu: string;
  nom: string;
  etat: TrapInstance["etat"];
  cases: CaseDePiege[];
  repere: boolean;
}

async function lire<T>(res: Response): Promise<T> {
  const corps = (await res.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!res.ok || corps === null) throw new Error(corps?.error ?? "Le serveur n'a pas répondu.");
  return corps;
}

export async function lireLesPieges(campaignId: string, locationId: string): Promise<VueDesPieges> {
  return lire<VueDesPieges>(await fetch(`/api/campaigns/${campaignId}/pieges?lieu=${encodeURIComponent(locationId)}`));
}

export async function jouerUnGesteDePiege(campaignId: string, locationId: string, geste: GesteDePiegeUi): Promise<IssueDuGeste> {
  return lire<IssueDuGeste>(
    await fetch(`/api/campaigns/${campaignId}/pieges`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ locationId, geste }) }),
  );
}

export async function lireLesPiegesDuPlan(campaignId: string, combatId: string): Promise<PiegeDuPlan[]> {
  return (await lire<{ pieges: PiegeDuPlan[] }>(await fetch(`/api/campaigns/${campaignId}/combats/${combatId}/pieges`))).pieges;
}
