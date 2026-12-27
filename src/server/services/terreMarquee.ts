import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { CalendarConfig } from "@/src/core/calendar/types";
import { yearLength } from "@/src/core/calendar/sortKey";
import { SeededRng } from "@/src/core/dice/rng";
import { empreinteMagique, faitsMagiques, type Empreinte } from "@/src/core/nature/empreinte";
import { normaliser } from "@/src/core/nature/lexique";
import { connaitLaMagie, demanderALHabitant, gesteSurLaTerre, signeVu, sonderLaTerre, type ReponseDeLaTerre } from "@/src/core/nature/terreMarquee";
import type { SceneState } from "@/src/core/rules/scene";
import { deriveSeed } from "@/src/core/worldgen/seed";
import { listPartOfRelationsForWorld } from "@/src/server/repos/relations";
import { dateDuJour } from "@/src/server/services/comptoir";
import { marchesDe, type MarchesGardes } from "@/src/server/services/marche";
import { noterLaMagieDuLieu } from "@/src/server/services/pagesDeLaNature";
import { gensDIci } from "@/src/server/services/plantes";
import { contreeDeLaScene } from "@/src/server/services/recolte";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-98 (specs/faune-et-flore.md §3.8) — ce que le personnage apprend en solo
 * de la magie d'une terre. L'empreinte se recalcule de la carte du monde
 * gardée en mémoire (`marche.ts`) et n'en sort que sue (règle 5).
 *
 * Coût (docs/QUOTAS.md) : rien pour une autre phrase. Un geste : la version de
 * la carte, les lieux parents hors d'un voyage, et si le personnage apprend
 * quelque chose la page du lieu (une lecture, une ou deux écritures).
 * Interroger quelqu'un : les noms et les infobox des présents (deux lectures).
 * Un signe vu pendant une récolte ou une traque : la version de la carte, et
 * la page du lieu seulement si la terre est nettement marquée.
 */
interface Ici {
  worldId: string;
  userId: string;
  scene: SceneState;
  calendrier: CalendarConfig;
}

function empreinteDe(marches: MarchesGardes, contree: string, p: Ici): Empreinte {
  const longueur = yearLength(p.calendrier);
  const annee = marches.world.presentYear + (longueur > 0 ? Math.floor((p.scene.time.day - 1) / longueur) : 0);
  return empreinteMagique(marches.world, faitsMagiques(marches.world.seed, marches.history), contree, annee);
}

async function noter(supabase: TypedClient, p: Ici, r: ReponseDeLaTerre): Promise<boolean> {
  if (!r.appris) return true;
  const day = p.scene.time.day;
  return noterLaMagieDuLieu(supabase, { userId: p.userId, locationId: p.scene.locationId, magie: { ...r.appris, day, date: dateDuJour(day, p.calendrier) } });
}

/** Des heures dehors montrent les signes d'une terre marquée, la première fois. */
export async function signeDeLaTerre(supabase: TypedClient, p: Ici & { contree: string; survie: number }): Promise<string | null> {
  const marches = await marchesDe(supabase, p.worldId);
  const r = marches ? signeVu(empreinteDe(marches, p.contree, p), p.survie) : null;
  return r && (await noter(supabase, p, r)) ? r.fait : null;
}

/**
 * « Je sonde la magie de ces terres », « je demande à la prêtresse si ces bois
 * sont maudits ». `null` si la phrase ne parle pas de la magie du pays, ou si
 * ce monde n'a pas de carte : le tour suit alors son cours.
 */
export async function gesteSurLaTerreSolo(
  supabase: TypedClient,
  p: Ici & { campaignId: string; entityId: string; nom: string; texte: string; modArcanes: number; /** Le test d'Arcanes que ce tour a déjà lancé. */ jetDuTour: number | null }
): Promise<string | null> {
  const geste = gesteSurLaTerre(p.texte);
  const troncon = p.scene.voyage?.troncons[p.scene.voyage.index];
  if (!geste || p.scene.activeCombatId || troncon?.kind === "sea") return null;
  const [marches, liens] = await Promise.all([marchesDe(supabase, p.worldId), troncon ? Promise.resolve([]) : listPartOfRelationsForWorld(supabase, p.worldId)]);
  const contree = marches && contreeDeLaScene(p.scene, marches, liens);
  if (!marches || !contree) return null;
  const empreinte = empreinteDe(marches, contree, p);

  let reponse: ReponseDeLaTerre;
  if (geste === "demander") {
    const gens = await gensDIci(supabase, p.scene, p.entityId);
    const phrase = normaliser(p.texte);
    const qui = gens.find((g) => phrase.includes(normaliser(g.nom))) ?? gens.find((g) => connaitLaMagie(g.metier)) ?? gens[0];
    if (!qui) return "Il n'y a personne ici à qui le demander.";
    reponse = demanderALHabitant(empreinte, qui.nom, connaitLaMagie(qui.metier));
  } else {
    // Un test par contrée et par jour : le même jour, les mêmes dés, donc la même réponse.
    const total = p.jetDuTour ?? new SeededRng(deriveSeed(p.scene.time.day, "arcanes-d-une-terre", p.campaignId, contree)).nextInt(20) + 1 + p.modArcanes;
    reponse = sonderLaTerre(empreinte, p.nom, total);
  }
  await noter(supabase, p, reponse);
  return reponse.fait;
}
