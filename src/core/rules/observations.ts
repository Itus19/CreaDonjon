/**
 * V3.2-64, V4-21 — Ce que le personnage a déjà remarqué d'un PNJ (façon de
 * parler, humeur visible, objets en vue), tel que le récit le reçoit aux tours
 * suivants. C'est le moteur qui l'a tiré (`presentsDuTour.ts`).
 *
 * Module PUR.
 */

import { FACONS_FR } from "@/src/i18n/plume/voixFr";
import type { FaconDePrononcer } from "../plume/voix";
import type { SceneState } from "./scene";

type Parole = { register: string; tics: readonly string[]; voice?: FaconDePrononcer | null } | null | undefined;

export function parlerConnu(parole: Parole): boolean {
  return parole !== null && parole !== undefined && (parole.register.trim() !== "" || parole.tics.length > 0 || Boolean(parole.voice));
}

/** « sec, en zozotant ; tics : « hein ? » » — `null` quand le wiki n'en dit rien. */
export function texteDeParole(parole: Parole): string | null {
  if (!parlerConnu(parole)) return null;
  const registre = [parole!.register.trim(), parole!.voice ? FACONS_FR[parole!.voice] : ""].filter((t) => t !== "").join(", ");
  const tics = parole!.tics.length > 0 ? `tics : ${parole!.tics.map((t) => `« ${t} »`).join(", ")}` : "";
  return [registre, tics].filter((t) => t !== "").join(" ; ");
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
