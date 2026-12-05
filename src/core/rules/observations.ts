/**
 * V3.2-64 — Ce que l'IA observe d'un PNJ pendant un tour (façon de parler,
 * émotion visible ; l'objet vu passe par `jugerObjetVu`), et ce que le moteur
 * en retient pour les tours suivants.
 *
 * Le wiki l'emporte : une façon de parler que le wiki connaît déjà est
 * découverte telle que le wiki la dit, l'observation n'y change rien ; celle
 * qu'il n'a pas devient une note du monde (`ai_proposals`). Une émotion
 * visible devient l'humeur du présent dans la scène.
 *
 * Module PUR.
 */

import type { SceneState } from "./scene";

export const OBSERVATION_KINDS = ["speech", "emotion"] as const;
export type ObservationKind = (typeof OBSERVATION_KINDS)[number];

/** Une humeur tient en quelques mots, comme celles des esquisses. */
export const HUMEUR_MAX = 40;

type Parole = { register: string; tics: readonly string[] } | null | undefined;

export function parlerConnu(parole: Parole): boolean {
  return parole !== null && parole !== undefined && (parole.register.trim() !== "" || parole.tics.length > 0);
}

/** « sec ; tics : « hein ? » » — `null` quand le wiki n'en dit rien. */
export function texteDeParole(parole: Parole): string | null {
  if (!parlerConnu(parole)) return null;
  const registre = parole!.register.trim();
  const tics = parole!.tics.length > 0 ? `tics : ${parole!.tics.map((t) => `« ${t} »`).join(", ")}` : "";
  return [registre, tics].filter((t) => t !== "").join(" ; ");
}

/** L'émotion vue, réduite à l'humeur de la scène ; `null` si vide ou trop longue. */
export function humeurObservee(texte: string): string | null {
  const nette = texte.trim().replace(/[.!…]+$/u, "").trim();
  if (nette === "" || nette.length > HUMEUR_MAX) return null;
  return nette.charAt(0).toLocaleLowerCase("fr") + nette.slice(1);
}

/** Ce que le personnage a déjà remarqué d'un PNJ, dit au modèle comme fait établi ; `null` s'il n'a rien remarqué. */
export function remarquesSurPnj(p: { objets: readonly string[]; parle: string | null; humeur: string | null }): string | null {
  const parts = [
    p.humeur ? `humeur : ${p.humeur}` : null,
    p.objets.length > 0 ? `porte en vue : ${p.objets.join(", ")}` : null,
    p.parle ? `parle : ${p.parle}` : null,
  ].filter((t): t is string => t !== null);
  return parts.length > 0 ? parts.join(" ; ") : null;
}

/**
 * Les humeurs vues, posées sur les présents et les esquisses de la scène
 * (`disposition`). Rend la MÊME scène si rien ne change : l'appelant n'écrit
 * alors rien. « Annuler ce tour » restaure la scène d'avant le tour.
 */
export function avecHumeurs(scene: SceneState, humeurs: readonly { id: string; humeur: string }[]): SceneState {
  const par = new Map(humeurs.map((h) => [h.id, h.humeur]));
  let change = false;
  const present = scene.present.map((p) => {
    const h = par.get(p.entityId);
    if (h === undefined || p.disposition === h) return p;
    change = true;
    return { ...p, disposition: h };
  });
  const sketches = scene.sketches.map((s) => {
    const h = par.get(s.id);
    if (h === undefined || s.disposition === h) return s;
    change = true;
    return { ...s, disposition: h };
  });
  return change ? { ...scene, present, sketches } : scene;
}
