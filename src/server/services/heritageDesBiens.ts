import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Genre } from "@/src/core/family/family";
import { parenteDuFoyer, regleDHeritage, type Pretendant } from "@/src/core/family/heritage";
import { cranDe } from "@/src/core/fonctions/fonction";
import { biensHerites, reprendre } from "@/src/core/fonctions/posseder";
import { idDeFonction, rangDeSaison } from "@/src/core/fonctions/registre";
import { ageFromCharacter } from "@/src/core/genealogy/lifeDates";
import { gendersFromPronounSets } from "@/src/core/psyche/orientation";
import type { LienDHeritage } from "@/src/core/rules/heritage";
import { zPronouns } from "@/src/core/rules/pronouns";
import { saisonDeLaSimulation, type SceneState } from "@/src/core/rules/scene";
import { zSettlementBlockData } from "@/src/core/schemas/blocks/settlement";
import { BIENS_FR } from "@/src/i18n/biensFr";
import { listBlocksByTypeForEntities } from "@/src/server/repos/blocks";
import { getSceneState, putSceneState } from "@/src/server/repos/sceneStates";
import { poserLesTenues, tenuesAccordees } from "@/src/server/services/registreDesBiens";
import { dire } from "@/src/server/services/recueilDesFaits";
import { getCalendar } from "@/src/server/services/worlds";
import type { Database } from "@/src/types/database";

type TypedClient = SupabaseClient<Database>;
const note = (texte: string): string => dire({ sorte: "note", texte });

/** V4-294 (`specs/societes.md` §12.3) — ce qui passe à la relève. */

const genreDe = (data: unknown): Genre | undefined => {
  const dits = gendersFromPronounSets(zPronouns.safeParse((data as { pronouns?: unknown } | null)?.pronouns).data?.sets ?? []);
  return dits.length === 1 && dits[0] !== "n" ? dits[0] : undefined;
};

/**
 * Les biens du défunt, selon la coutume de la ville où chacun se trouve. Coût,
 * une fois par héritage : la scène ; s'il possédait, les pages de ses villes et
 * les fiches de ses enfants, le calendrier, et une écriture de la scène.
 */
export async function transmettreLesPossessions(supabase: TypedClient, p: { worldId: string; campaignId: string; userId: string; defuntId: string; heritierId: string; lien: LienDHeritage | null; enfants: readonly string[] }): Promise<string[]> {
  const scene = await getSceneState(supabase, p.campaignId);
  if (!scene || !p.lien) return [];
  const calendrier = await getCalendar(supabase, p.worldId);
  const quand = saisonDeLaSimulation(scene.time.day, calendrier);
  const siens = tenuesAccordees(scene, p.defuntId, quand ? rangDeSaison(quand) : 0);
  const biens = siens.filter((t) => t.fonction.genre === "owner");
  if (biens.length === 0 || !quand) return [];
  const villes = [...new Set(biens.map((t) => t.fonction.cityId))];
  const enfantsIds = [...new Set([...p.enfants, ...(p.lien === "enfant" ? [p.heritierId] : [])])];
  const [pages, fiches] = await Promise.all([listBlocksByTypeForEntities(supabase, villes, "settlement"), enfantsIds.length > 0 ? listBlocksByTypeForEntities(supabase, enfantsIds, "character") : Promise.resolve([])]);
  const enfants = enfantsIds.map((id): Pretendant => {
    const data = fiches.find((f) => f.entity_id === id)?.data;
    return { id, age: ageFromCharacter(data, calendrier.currentDate), genre: genreDe(data) };
  });
  const recus = villes.flatMap((cityId) => {
    const page = zSettlementBlockData.safeParse(pages.find((b) => b.entity_id === cityId)?.data);
    const parente = page.success ? parenteDuFoyer(page.data) : null;
    const dIci = biens.filter((t) => t.fonction.cityId === cityId);
    return dIci.slice(0, biensHerites(dIci.length, { regle: parente ? regleDHeritage(parente) : null, lien: p.lien!, heritierId: p.heritierId, enfants }));
  });
  const deja = scene.fonctions?.[p.heritierId] ?? [];
  // Il reprend la maison où le défunt logeait, s'il ne loge nulle part.
  const toit = scene.logis?.[p.heritierId] ? undefined : recus.find((t) => t.fonction.objet === "house" && cranDe(t.fonction, "use") === "live");
  // V4-295 : qui reçoit les murs reprend le commerce qui y tourne, sa réserve et ses outils ; pas la main du défunt.
  const commerces = siens.flatMap((t) => (t.commerce && recus.some((r) => idDeFonction("keeper", r.fonction.id) === t.fonction.id) ? [{ ...t, commerce: { ...t.commerce, talent: "low" as const } }] : []));
  const suite = [...deja, ...commerces, ...recus.map((t) => (cranDe(t.fonction, "use") === "live" && t !== toit ? reprendre(t, "empty") : t))];
  const logis = toit && scene.logis?.[p.defuntId];
  const avant: SceneState = { ...scene, ...(logis ? { logis: { ...scene.logis, [p.heritierId]: { ...logis, impayes: 0, arriereCp: 0, biens: undefined } } } : {}) };
  const { [p.defuntId]: _defunt, ...autres } = avant.fonctions ?? {};
  void _defunt;
  await putSceneState(supabase, { campaignId: p.campaignId, state: poserLesTenues({ ...avant, fonctions: autres }, p.heritierId, suite), updatedBy: p.userId });
  const perdus = biens.length - recus.length;
  return [...(recus.length > 0 ? [note(BIENS_FR.heritage(recus.map((t) => t.fonction.nom)))] : []), ...(perdus > 0 ? [note(BIENS_FR.pasHerite(perdus))] : [])];
}
