import "server-only";
import type { FonctionTenue } from "@/src/core/fonctions/fonction";
import { accorderLeLogis, accorderLeRegistre } from "@/src/core/fonctions/posseder";
import type { SceneState } from "@/src/core/rules/scene";
import { nomDuBien } from "@/src/i18n/biensFr";

/** V4-294 — ce que le personnage tient, dans la scène : la seule porte par où le registre et le logis (V4-351) changent ensemble. Aucune lecture. */

/** Le registre, et le logis qui s'y accorde. */
export function poserLesTenues(scene: SceneState, pc: string, tenues: FonctionTenue[], partis: readonly FonctionTenue[] = []): SceneState {
  const logis = accorderLeLogis(scene.logis?.[pc], tenues, partis);
  return { ...scene, fonctions: { ...(scene.fonctions ?? {}), [pc]: tenues }, ...(logis ? { logis: { ...(scene.logis ?? {}), [pc]: logis } } : {}) };
}
/** Ce qu'il tient, la maison de son logis comprise, même achetée avant le registre. */
export const tenuesAccordees = (scene: SceneState, pc: string, saison: number): FonctionTenue[] => accorderLeRegistre(scene.fonctions?.[pc] ?? [], scene.logis?.[pc], saison, nomDuBien);
