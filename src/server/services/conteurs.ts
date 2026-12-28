import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { npcAddressedBy } from "@/src/core/ai/npcAddressed";
import { SeededRng } from "@/src/core/dice/rng";
import { normalizeForMatching } from "@/src/core/linker/normalize";
import { villeDeLaScene, type SceneState } from "@/src/core/rules/scene";
import { gensDuLieu, graineCalculee } from "@/src/core/rules/sceneLife";
import { esquissesIci, presentsIci } from "@/src/core/rules/scenePresence";
import { infoboxValueText, zInfoboxBlockData } from "@/src/core/schemas/blocks/infobox";
import { zPersonalityBlockData } from "@/src/core/schemas/blocks/personality";
import { choisirUnRecit, demandeUneHistoire, phraseDuRecit, segmentDeVersion, type Conteur, type MondeDesRecits, type RecitChoisi } from "@/src/core/worldgen/history/recits";
import { archetypeDeVie, metierDesEntrees } from "@/src/core/worldgen/lifeArchetype";
import { deriveSeed } from "@/src/core/worldgen/seed";
import type { AbstractWorld } from "@/src/core/worldgen/world";
import { listBlocksByTypesForEntities } from "@/src/server/repos/blocks";
import { listEntitiesByIds } from "@/src/server/repos/entities";
import { getSceneState } from "@/src/server/repos/sceneStates";
import type { CarteDuMonde } from "@/src/server/services/carteDuMonde";
import { lireLaCarte } from "@/src/server/services/lieuxAlentour";
import { faireConnaitreLeLieu } from "@/src/server/services/lieuxAventure";
import { garderLaVersion, versionsEntendues } from "@/src/server/services/pagesDesRecits";
import { knownAsByTarget } from "@/src/server/services/turnContext";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-45 (spec `histoire-du-monde.md` §20) — En partie, le passé se raconte :
 * on demande une histoire à quelqu'un, ou une chanson s'élève à l'auberge. Le
 * moteur choisit qui raconte, ce que cette personne a une raison de savoir, et
 * dans la version de son peuple ; l'IA le redit avec ses mots (ADR 0148). Le
 * wiki garde la version entendue, et le lieu où le récit mène.
 *
 * Coût (docs/QUOTAS.md) : rien pour un tour ordinaire. Une histoire demandée
 * lit la scène, la carte, les pages de récits déjà nées et la fiche des
 * présents, puis écrit au plus une page de récit et une page de lieu.
 */

/** À l'auberge ou à la taverne, la chance (en pour cent) d'entendre une chanson du passé, tirée une fois par endroit et par jour. */
const CHANCE_D_UNE_CHANSON = 25;
/** Une nouvelle du lieu tient en trois cents signes (`zSceneLife`). */
const NOUVELLE_MAX = 300;

/** Le peuple écrit sur la fiche, quand c'est un peuple de la carte. */
function peupleEcrit(world: AbstractWorld, entrees: readonly { label: string; texte: string }[]): string | null {
  const dit = entrees.find((e) => /^(peuple|culture|origine)$/.test(normalizeForMatching(e.label)))?.texte;
  return dit ? (world.cultures.find((c) => normalizeForMatching(c.name) === normalizeForMatching(dit))?.id ?? null) : null;
}

/** Ceux qui sont là et peuvent raconter, avec leur métier et leur peuple. */
async function lireLesConteurs(supabase: TypedClient, scene: SceneState, pcEntityId: string, world: AbstractWorld): Promise<Conteur[]> {
  const gens = gensDuLieu(scene);
  const ids = presentsIci(scene).map((p) => p.entityId).filter((id) => id !== pcEntityId);
  const [entites, connus, blocs] = ids.length === 0 ? [[], new Map<string, string>(), []] : await Promise.all([listEntitiesByIds(supabase, ids), knownAsByTarget(supabase, pcEntityId), listBlocksByTypesForEntities(supabase, ids, ["infobox", "personality"])]);
  const fiches = entites
    // Une bête ne raconte rien.
    .filter((e) => e.entity_kind === "character")
    .map((e): Conteur => {
      const siens = blocs.filter((b) => b.entity_id === e.id);
      const entrees = siens.flatMap((b) => (b.block_type === "infobox" ? (zInfoboxBlockData.safeParse(b.data).data?.entries ?? []) : []));
      const routine = siens.flatMap((b) => (b.block_type === "personality" ? [zPersonalityBlockData.safeParse(b.data).data?.routine ?? null] : []))[0] ?? null;
      const metier = metierDesEntrees(entrees);
      const ici = gens.find((o) => o.entityId === e.id);
      return {
        id: e.id,
        name: connus.get(e.id) ?? e.name,
        archetype: ici?.archetype ?? (routine || metier ? archetypeDeVie({ routine, metier }).key : null),
        people: peupleEcrit(world, entrees.map((x) => ({ label: x.label, texte: infoboxValueText(x.value) }))) ?? ici?.people ?? null,
      };
    });
  const passants = esquissesIci(scene).map((s): Conteur => {
    const graine = graineCalculee(s.id);
    const ici = graine === null ? undefined : gens.find((o) => o.seed === graine);
    return { id: s.id, name: s.name, archetype: ici?.archetype ?? null, people: ici?.people ?? null };
  });
  return [...fiches, ...passants];
}

interface Personnage {
  worldId: string;
  campaignId: string;
  callerId: string;
}

/** Le personnage a entendu ce récit : sa version entre au wiki, et le lieu où il mène se fait connaître. */
async function entendre(supabase: TypedClient, p: Personnage, carte: CarteDuMonde, m: MondeDesRecits, choisi: RecitChoisi): Promise<void> {
  const commun = { worldId: p.worldId, campaignId: p.campaignId, userId: p.callerId, carte };
  await garderLaVersion(supabase, { ...commun, m, recit: choisi.recit, segment: segmentDeVersion(m, choisi) });
  if (choisi.recit.lieu) await faireConnaitreLeLieu(supabase, { ...commun, lieu: choisi.recit.lieu });
}

async function chercher(supabase: TypedClient, p: Personnage & { pcEntityId: string; scene: SceneState; siteId: string; phrase: string | null }) {
  const carte = await lireLaCarte(supabase, p.worldId);
  const resume = carte?.map.history;
  if (!carte || !resume || (!resume.accounts?.length && !resume.legends?.length)) return null;
  const m: MondeDesRecits = { world: carte.map.world, resume };
  const [presents, entendus] = await Promise.all([lireLesConteurs(supabase, p.scene, p.pcEntityId, m.world), versionsEntendues(supabase, carte)]);
  const adresseId = p.phrase === null ? null : npcAddressedBy(p.phrase, presents);
  const adresse = presents.find((x) => x.id === adresseId) ?? null;
  const conteurs = adresse ? [adresse] : presents;
  return { carte, m, adresse, choisi: choisirUnRecit(m, { siteId: p.siteId, conteurs, phrase: p.phrase, jour: p.scene.time.day, entendus }) };
}

/** « Connais-tu une vieille légende ? » : un présent raconte, dans la version de son peuple. */
export async function raconterUneHistoire(supabase: TypedClient, p: Personnage & { entityId: string; text: string }): Promise<{ facts: string[]; sceneARelire: boolean }> {
  const rien = { facts: [], sceneARelire: false };
  if (!demandeUneHistoire(p.text)) return rien;
  const scene = await getSceneState(supabase, p.campaignId);
  const siteId = scene ? villeDeLaScene(scene) : null;
  if (!scene || !siteId || scene.activeCombatId) return rien;
  const trouve = await chercher(supabase, { ...p, pcEntityId: p.entityId, scene, siteId, phrase: p.text });
  if (!trouve) return rien;
  // Une ignorance se dit aussi : le récit n'invente pas la réponse.
  if (!trouve.choisi) return trouve.adresse ? { facts: [`${trouve.adresse.name} ne connaît pas d'histoire d'autrefois à raconter.`], sceneARelire: false } : rien;
  await entendre(supabase, p, trouve.carte, trouve.m, trouve.choisi);
  return { facts: [phraseDuRecit(trouve.m, trouve.choisi)], sceneARelire: true };
}

/** En arrivant à l'auberge ou à la taverne, une chanson ou une veillée : une nouvelle du lieu, dite au tour suivant. */
export async function chansonALArrivee(supabase: TypedClient, p: Personnage & { pcEntityId: string; scene: SceneState }): Promise<SceneState> {
  const { scene } = p;
  const life = scene.life && scene.life.locationId === scene.locationId ? scene.life : null;
  const siteId = villeDeLaScene(scene);
  // Une histoire par arrivée : un lieu dont on vient de parler suffit.
  if (!life || !siteId || !["inn", "tavern"].includes(life.placeType) || life.news.some((n) => n.change === "event" && !n.told)) return scene;
  if (new SeededRng(deriveSeed(life.settlement.seed, `chansons:${scene.locationId}:${scene.time.day}`)).nextInt(100) >= CHANCE_D_UNE_CHANSON) return scene;
  const trouve = await chercher(supabase, { ...p, siteId, phrase: null });
  if (!trouve?.choisi) return scene;
  const phrase = [phraseDuRecit(trouve.m, trouve.choisi), phraseDuRecit(trouve.m, trouve.choisi, true)].find((x) => x.length <= NOUVELLE_MAX);
  if (!phrase) return scene;
  await entendre(supabase, p, trouve.carte, trouve.m, trouve.choisi);
  return { ...scene, life: { ...life, news: [...life.news, { id: `recit:${trouve.choisi.recit.id}`, name: phrase, change: "event" as const, told: false }] } };
}
