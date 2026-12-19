import type { Illusion } from "@/src/core/rules/illusion";
import type { Familiarite } from "@/src/core/rules/voyageLointain";
import type { WorldMagicBlockData } from "@/src/core/schemas/blocks/worldMagic";

/**
 * V4-196 (esquisse 1 A) — les appels du bloc « Magie du lieu », pour le MJ
 * seul : la vue d'un lieu, un geste. Rien n'est lu en boucle : à l'ouverture
 * et après un geste.
 */

export interface VueDeLaMagieDuLieu {
  objets: { cle: string; nom: string; piece: string | null; etat: { texte: string; ton: "ok" | "mal" | "or" | "gris" }; lanceurVerrou: string | null; reste: string | null }[];
  /** `reste` : ce qu'il lui reste à tenir (« encore 8 min »), `null` : jusqu'à dissipation. */
  illusions: (Illusion & { reste: string | null })[];
  /** Le temps écoulé dans ce lieu, en minutes, et les pas de « Le temps passe ». */
  minutes: number;
  pasDeTemps: readonly number[];
  personnages: { id: string; nom: string }[];
  sortsSurObjet: { cle: "knock" | "arcane-lock" | "mending"; nom: string }[];
  sortsDIllusion: { cle: "minor-illusion" | "silent-image" | "major-image" | "hallucinatory-terrain"; nom: string; auChoix: boolean }[];
  villes: { id: string; nom: string; cercle: boolean }[];
  bloc: { id: string; version: number } | null;
}

export type GesteDeMagieUi =
  | { kind: "objet_poser"; nom: string; piece: string | null; fermetures: ("lock" | "bar" | "stuck")[] }
  | { kind: "objet_sort"; cle: string; sort: VueDeLaMagieDuLieu["sortsSurObjet"][number]["cle"]; lanceurId: string }
  | { kind: "objet_etat"; cle: string; etat: "ouvrir" | "fermer" | "briser" | "retablir" | "retirer" }
  | { kind: "illusion_poser"; sort: VueDeLaMagieDuLieu["sortsDIllusion"][number]["cle"]; lanceurId: string; apparence: string; piece: string | null; son: boolean; dd?: number }
  | { kind: "illusion_etude"; illusionId: string; parId: string }
  | { kind: "illusion_touchee"; illusionId: string; parId: string }
  | { kind: "illusion_percee"; illusionId: string; parId: string; percee: boolean }
  | { kind: "illusion_retirer"; illusionId: string }
  | { kind: "illusion_tarot"; lanceurId: string; piece: string | null }
  | { kind: "mimique_poser"; apparence: string; piece: string | null }
  | { kind: "temps"; minutes: number }
  | { kind: "teleport"; lanceurId: string; siteId: string; familiarite?: Familiarite; voyageurs: string[] };

export interface IssueDeMagie {
  fait: string;
  faits?: string[];
  bloc: { id: string; version: number; data: WorldMagicBlockData } | null;
}

async function lire<T>(res: Response): Promise<T> {
  const corps = (await res.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!res.ok || !corps) throw new Error(corps?.error ?? "Le serveur n'a pas répondu.");
  return corps;
}

export async function lireLaMagieDuLieu(campaignId: string, locationId: string): Promise<VueDeLaMagieDuLieu> {
  return lire<VueDeLaMagieDuLieu>(await fetch(`/api/campaigns/${campaignId}/magie-du-lieu?lieu=${encodeURIComponent(locationId)}`));
}

export async function jouerSurLaMagieDuLieu(campaignId: string, locationId: string, geste: GesteDeMagieUi): Promise<IssueDeMagie> {
  return lire<IssueDeMagie>(await fetch(`/api/campaigns/${campaignId}/magie-du-lieu`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ locationId, geste }) }));
}
