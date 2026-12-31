import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import { cleMagique } from "@/src/core/rules/identification";
import { objetsConvoites } from "@/src/core/butin/hautsFaits";
import { artefactsPortes, tortsDeLaConvoitise, tortsDesObjetsNommes } from "@/src/core/intrigues/convoitise";
import type { Wrong } from "@/src/core/intrigues/wrongs";
import { zGeneratedWorldBlockData, type GeneratedWorldBlockData } from "@/src/core/schemas/blocks/generatedWorld";
import { zInventoryBlockData, type InventoryItem } from "@/src/core/schemas/blocks/inventory";
import { defaultBlockDisplay } from "@/src/core/schemas/blocks/registry";
import { zTextBlockData } from "@/src/core/schemas/blocks/text";
import { TITRE_HISTOIRE, blocHistoire } from "@/src/core/worldgen/history/histoire";
import { artefactDuResume, histoireDArtefact, infoboxDArtefact, type Artefact } from "@/src/core/worldgen/history/artefacts";
import { artefactAssemble, pouvoirsDe } from "@/src/core/worldgen/history/artefactsAssembles";
import { blocDeCeQuOnDit, clesDuGenre, entreesDeLaNature, formeDeJeu, natureDe, paragrapheDeLaNature, pretendantsDe, type RaretesDuRuleset } from "@/src/core/worldgen/history/natureDesArtefacts";
import { listBlocksByTypesForEntities } from "@/src/server/repos/blocks";
import { getWorldDefaultRulesetId } from "@/src/server/repos/worlds";
import type { insertImportedBlocks } from "@/src/server/repos/worldExport";
import { updateBlockContent } from "@/src/server/services/blocks";
import { naturesDesObjets } from "@/src/server/services/maledictionsEtIdentification";
import { isWorldAdmin } from "@/src/server/services/permissions";
import { ficheRare } from "@/src/server/services/resolvedRuleset";
import { resolveEntryBlocksInRulesetBatch } from "@/src/server/services/rules";

type TypedClient = SupabaseClient<Database>;
type Bloc = Parameters<typeof insertImportedBlocks>[1][number];

/**
 * V4-51 (spec `histoire-du-monde.md` §21) — un artefact de l'histoire en jeu :
 * sa forme (une fiche du ruleset de la partie), sa page (ce qu'on en dit se
 * lit, ce qu'il est et qui le veut sont au MJ) et ce que la page apprend quand
 * le personnage découvre sa vraie nature.
 *
 * Coût (docs/QUOTAS.md) : la naissance d'un artefact lit une fois les fiches
 * de son genre ; la découverte relit et réécrit un bloc de sa page. La
 * convoitise lit le sac du personnage une fois par semaine de jeu rattrapée,
 * et seulement dans un monde dont l'histoire a laissé des artefacts.
 */

/** Les raretés des fiches que ces genres peuvent recevoir, dans le ruleset du monde ; vide sans ruleset. */
export async function raretesDuRuleset(supabase: TypedClient, worldId: string, artefacts: readonly Artefact[]): Promise<RaretesDuRuleset> {
  const rulesetId = artefacts.length > 0 ? await getWorldDefaultRulesetId(supabase, worldId) : null;
  if (!rulesetId) return new Map();
  const fiches = await resolveEntryBlocksInRulesetBatch(supabase, rulesetId, artefacts.flatMap((a) => clesDuGenre(a.genre)));
  return new Map(
    [...fiches].flatMap(([cle, blocs]) => {
      const rare = ficheRare(cle, blocs);
      return rare ? [[cle, rare.rarete] as const] : [];
    })
  );
}

/** Le nom des fiches magiques, dans la langue du wiki. */
async function nomsDesFiches(supabase: TypedClient, worldId: string, cles: readonly string[], locale: Locale = "fr"): Promise<Map<string, string>> {
  const rulesetId = cles.length > 0 ? await getWorldDefaultRulesetId(supabase, worldId) : null;
  if (!rulesetId) return new Map();
  return new Map([...(await naturesDesObjets(supabase, rulesetId, cles, locale))].map(([cle, n]) => [cle, n.nom]));
}

/**
 * Les blocs des pages d'artefacts qui naissent : l'infobox (réservée au MJ : genre, ce qu'il est, qui le veut), ce
 * qu'on en dit (lisible dès que la page se découvre) et l'histoire (réservée au MJ).
 */
export async function blocsDesArtefacts(supabase: TypedClient, p: { worldId: string; userId: string; map: GeneratedWorldBlockData; nes: readonly { artefact: Artefact; entityId: string }[] }): Promise<Bloc[]> {
  const resume = p.map.history;
  if (!resume || p.nes.length === 0) return [];
  const { world } = p.map;
  const assemble = world.butin === "assembled";
  const raretes = assemble ? new Map<string, string | null>() : await raretesDuRuleset(supabase, p.worldId, p.nes.map((n) => n.artefact));
  const formes = p.nes.map(({ artefact, entityId }) => {
    const nature = natureDe(artefact, world.seed, resume);
    const pouvoirs = assemble ? pouvoirsDe(artefactAssemble(artefact, nature, world.seed).made) : null;
    return { artefact, entityId, nature, pouvoirs, cle: assemble ? null : formeDeJeu(artefact, nature, world.seed, raretes).propriete };
  });
  const noms = await nomsDesFiches(supabase, p.worldId, formes.flatMap((f) => f.cle ?? []));
  const lieux = new Map([...world.sites, ...(world.freeSites ?? [])].map((s) => [s.id, s.name]));
  const figures = new Map((resume.figures ?? []).map((f) => [`figure:${f[9][0]}`, f[0]]));
  return formes.flatMap(({ artefact: a, entityId, nature, pouvoirs, cle }) => {
    const lieu = lieux.get(a.siteId) ?? a.siteId;
    const infobox = infoboxDArtefact(a, lieu);
    const bloc = (blockType: "infobox" | "text", label: string, data: unknown, displayOrder: number, visibilityLevel: "gm" | "public"): Bloc => ({
      entityId, blockType, display: defaultBlockDisplay(blockType, label) as unknown as Json, data: data as Json, displayOrder, visibilityLevel, createdBy: p.userId,
    });
    return [
      bloc("infobox", "Artefact", { ...infobox, entries: [...infobox.entries, ...entreesDeLaNature(nature, pretendantsDe(a, nature, world, resume), pouvoirs ? pouvoirs.textes.join(" ; ") : cle ? (noms.get(cle) ?? cle) : null)] }, 0, "gm"),
      bloc("text", TITRE_DU_ON_DIT, blocDeCeQuOnDit(a, nature), 1, "public"),
      bloc("text", TITRE_HISTOIRE, blocHistoire(histoireDArtefact(a, lieu, a.figureId ? (figures.get(a.figureId) ?? null) : null)), 5, "gm"),
    ];
  });
}

export const TITRE_DU_ON_DIT = "Ce qu'on en dit";

/** L'artefact du résumé que désigne une ligne d'un lieu ; une ligne d'avant V4-51 ne porte que son nom ou sa page. */
export function artefactDeLaLigne(item: InventoryItem, map: GeneratedWorldBlockData): Artefact | null {
  const tous = (map.history?.artefacts ?? []).map(artefactDuResume);
  if (item.artefact) return tous.find((a) => a.id === item.artefact!.id) ?? null;
  if (!item.id.startsWith("artefact-")) return null;
  if ("label" in item) return tous.find((a) => a.name === item.label) ?? null;
  const page = item.ref.kind === "entity" ? item.ref.id : null;
  const id = map.artefactPages?.find((x) => x.entity.id === page)?.artefactId;
  return tous.find((a) => a.id === id) ?? null;
}

/**
 * Le personnage découvre ce qu'un artefact est vraiment (repos court, sort Identification, ou en s'en servant) : sa
 * page le dit désormais, à la suite de ce qu'on en racontait. Rien pour un objet qui n'est pas un artefact, ni quand
 * la personne n'écrit pas ce wiki (à une table, la page est au MJ ; la ligne du sac, elle, dit déjà tout).
 */
export async function apprendreLaNature(supabase: TypedClient, p: { worldId: string; userId: string; item: InventoryItem; locale?: Locale }): Promise<void> {
  const artefact = p.item.artefact;
  if (!artefact?.page || !(await isWorldAdmin(supabase, { worldId: p.worldId, userId: p.userId }))) return;
  const bloc = (await listBlocksByTypesForEntities(supabase, [artefact.page], ["text"])).find((b) => b.visibility_level !== "gm");
  const lu = zTextBlockData.safeParse(bloc?.data);
  if (!bloc || !lu.success) {
    console.error("[V4-51] Page d'artefact sans bloc lisible", artefact.page);
    return;
  }
  const { made } = p.item;
  const cle = made ? null : cleMagique(p.item);
  // V4-411 : un artefact composé se dit par ce qu'il fait.
  const paragraphe = paragrapheDeLaNature(artefact.name, made ? (pouvoirsDe(made)?.textes.join(" ; ") ?? null) : cle ? ((await nomsDesFiches(supabase, p.worldId, [cle], p.locale)).get(cle) ?? null) : null);
  if (lu.data.segments.some((s) => s.id === paragraphe.id)) return;
  const ecrit = await updateBlockContent(supabase, {
    id: bloc.id, expectedVersion: bloc.version, display: bloc.display, data: { ...lu.data, segments: [...lu.data.segments, paragraphe] },
    visibilityLevel: bloc.visibility_level, visibilityScopeId: bloc.visibility_scope_id, changedBy: p.userId,
  });
  if (!ecrit.ok) console.error("[V4-51] Nature d'un artefact non écrite sur sa page", artefact.page, ecrit.reason);
}

/** Les torts de la convoitise de cette semaine (`tortsDeLaConvoitise`) ; la carte, déjà lue, n'est validée que si le personnage porte un artefact. */
export async function convoitiseDuPersonnage(
  supabase: TypedClient,
  p: { player: string; carte: unknown } & Pick<Parameters<typeof tortsDeLaConvoitise>[0], "siteId" | "cityId" | "week" | "gens" | "bloc">
): Promise<Wrong[]> {
  const [bloc] = await listBlocksByTypesForEntities(supabase, [p.player], ["inventory"]);
  const sac = bloc ? zInventoryBlockData.safeParse(bloc.data) : null;
  if (!sac?.success) return [];
  const artefacts = tortsDesArtefacts(p, artefactsPortes(sac.data));
  // V4-410 : un objet nommé qui a survécu à qui le portait attire aussi les regards.
  return [...artefacts, ...tortsDesObjetsNommes({ ...p, playerId: p.player, objets: objetsConvoites(sac.data.items), pris: artefacts.map((t) => t.victimId) })];
}

function tortsDesArtefacts(p: Parameters<typeof convoitiseDuPersonnage>[1], portes: readonly string[]): Wrong[] {
  if (portes.length === 0) return [];
  const carte = zGeneratedWorldBlockData.safeParse(p.carte);
  if (!carte.success || !carte.data.history) {
    if (!carte.success) console.error("[V4-51] Carte du monde illisible, convoitise ignorée", carte.error.issues[0]?.message);
    return [];
  }
  return tortsDeLaConvoitise({ portes, world: carte.data.world, resume: carte.data.history, siteId: p.siteId, cityId: p.cityId, week: p.week, playerId: p.player, gens: p.gens, bloc: p.bloc });
}
