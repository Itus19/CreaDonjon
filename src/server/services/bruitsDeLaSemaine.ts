import "server-only";
import type { CalendarConfig } from "@/src/core/calendar/types";
import { courtIci, faitsDesBruits, poidsDuBruit, remplacer, vivreLesBruits, type Route } from "@/src/core/rules/bruits";
import { saisonDeLaSimulation, type SceneState } from "@/src/core/rules/scene";
import { paroleDeLaScene, villeDeLaScene } from "@/src/core/rules/sceneLife";
import type { FaitProche } from "@/src/core/rules/tamisDuPresent";
import { cumuler, faitsEnAttente, idDeFait } from "@/src/core/worldgen/history/sim/faits";
import { delaiConnu } from "@/src/core/worldgen/nouvelles";
import type { ParoleDIci } from "@/src/core/worldgen/paroleEnVille";
import { BRUIT_FR } from "@/src/i18n/bruitsFr";
import { dire } from "@/src/server/services/recueilDesFaits";
import { serverRng } from "@/src/server/services/rng";

/**
 * V4-348 — la semaine des bruits, à part de `bruits.ts` : les intrigues la font
 * vivre, et la loi du lieu, dont `bruits.ts` a besoin, dépend des intrigues.
 */

export const note = (texte: string): string => dire({ sorte: "note", texte });
export const heureDe = (scene: SceneState): number => scene.time.day * 24 + scene.time.hour;
export const routeDepuis = (scene: SceneState, cityId: string): Route => (id) => delaiConnu(scene.delaisDeNouvelles, cityId, id);
const d20 = (): number => serverRng.nextInt(20) + 1;

export interface Ici {
  cityId: string;
  parole: ParoleDIci;
}
export function ici(scene: SceneState | null): Ici | null {
  if (!scene || scene.activeCombatId || scene.voyage) return null;
  const parole = paroleDeLaScene(scene);
  const cityId = villeDeLaScene(scene);
  return parole && cityId ? { cityId, parole } : null;
}

// ——— Les semaines ————————————————————————————————————————————————————————————————

/**
 * Une semaine de plus dans la ville où l'on est : les bruits étouffés qui
 * s'échappent, les démentis, les enquêtes, et ce qu'ils pèsent sur l'histoire.
 * Ce que paie un personnage découvert se règle au tour (`reglerLesBruits`).
 * Coût : aucune lecture ni écriture ; l'appelant écrit la scène.
 */
export function semaineDesBruits(p: { scene: SceneState; toWeek: number; calendrier: CalendarConfig }): { scene: SceneState; locaux: FaitProche[]; faits: string[] } {
  const i = p.scene.bruits ? ici(p.scene) : null;
  if (!i || !p.scene.bruits) return { scene: p.scene, locaux: [], faits: [] };
  let { scene } = p;
  const { bruits: passes, suites } = vivreLesBruits(p.scene.bruits, { semaine: p.toWeek, d20 });
  let bruits = passes;
  const faits: string[] = [];
  const heure = heureDe(scene);
  const la = { cityId: i.cityId, heure, route: routeDepuis(scene, i.cityId) };
  for (const s of suites) if (s.quoi === "leaked" && courtIci(s.bruit, la) !== null) faits.push(note(BRUIT_FR.fuite(s.bruit.dit)));

  const quand = saisonDeLaSimulation(scene.time.day, p.calendrier);
  if (quand) {
    for (const b of bruits.liste) {
      if (b.compte || scene.time.day - b.heure / 24 < 7) continue;
      const poids = poidsDuBruit(b, b.conteste === true);
      bruits = remplacer(bruits, { ...b, compte: true });
      if (poids) scene = { ...scene, faitsQuiPesent: cumuler(faitsEnAttente(scene.faitsQuiPesent ?? [], quand.annee - 2), { id: idDeFait(poids.genre, quand.annee, poids.genre === "choc_de_regime" ? `${b.siteId}:${poids.agregat}` : b.siteId!), ...quand, ville: b.siteId!, source: "personnage", ...poids }) };
    }
  }

  scene = { ...scene, bruits };
  return { scene, faits, locaux: faitsDesBruits(bruits, { ...la, jour: scene.time.day, parole: i.parole }) };
}
