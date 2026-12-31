import { GESTES_SANS_MOTS_FR } from "@/src/i18n/barriereFr";
import { normalizeForMatching } from "../linker/normalize";
import type { Comprehension, Parler } from "../worldgen/parlers";
import { comprisDe, languesDuPresent, traducteurEntre, type VisDansLaScene } from "./languesDUnePersonne";
import type { Traducteur } from "./langues";
import type { SceneState } from "./scene";

/**
 * V4-378 (`specs/societes.md` §1.10 quater) — ce qui passe entre le personnage
 * et une personne qui ne parle pas sa langue. Rien : aucun sujet, des gestes
 * seulement. À demi : ce qui se dit à tout le monde. *Compréhension des langues*
 * fait tout entendre, sans rien donner à dire. Module PUR.
 */

/** Ce qu'on fait comprendre sans un mot ; liste fermée. */
export const GESTES_SANS_MOTS = ["buy", "show", "pay", "greet", "point"] as const;
export type GesteSansMots = (typeof GESTES_SANS_MOTS)[number];

export interface Ecoute {
  /** Ce que le personnage arrive à lui dire. */
  parle: Comprehension;
  /** Ce qu'il saisit de ce qu'elle dit. */
  entend: Comprehension;
  /** La langue où elle répond ; `null` : elle n'en parle aucune. */
  langue: Parler | null;
  /** V4-379 : qui traduit entre eux ; `null` : personne, ou ce n'est pas la peine. */
  par: Traducteur | null;
}

/** `null` : la question ne se pose pas, tout le monde se comprend. */
export function ecouteDe(scene: SceneState | null | undefined, pc: string, v: VisDansLaScene): Ecoute | null {
  const parle = comprisDe(scene, pc, v);
  if (!scene || parle === null) return null;
  const langue = languesDuPresent(scene, v)[0]?.parler ?? null;
  return { parle, entend: scene.langues?.[pc]?.sort && langue ? "fluent" : parle, langue, par: traducteurEntre(scene, pc, v) };
}

export const peutLuiParler = (e: Ecoute | null): boolean => e?.parle !== "none";
export const saisitSesParoles = (e: Ecoute | null): boolean => e?.entend !== "none";
/** Se confier, vendre un secret : cela demande de vraiment se comprendre. */
export const saisitLesNuances = (e: Ecoute | null): boolean => e === null || e.parle === "fluent";

/** Le geste que décrit la phrase ; `null` : aucun des cinq. Le premier de la liste l'emporte. */
export function gesteSansMots(phrase: string): GesteSansMots | null {
  const t = normalizeForMatching(phrase).replace(/['’]/g, " ");
  return GESTES_SANS_MOTS.find((g) => GESTES_SANS_MOTS_FR[g].test(t)) ?? null;
}
