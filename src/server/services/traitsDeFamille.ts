import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { APPEARANCE_LABEL, blockLabel } from "@/src/core/ai/npcPortrait";
import { placeChain } from "@/src/core/entity-tree/placeChain";
import { segmentPlainText } from "@/src/core/rules/concealedMarks";
import type { SceneState } from "@/src/core/rules/scene";
import { infoboxValueText, zInfoboxBlockData } from "@/src/core/schemas/blocks/infobox";
import { zSettlementBlockData } from "@/src/core/schemas/blocks/settlement";
import { zTextBlockData } from "@/src/core/schemas/blocks/text";
import { deriveSeed } from "@/src/core/worldgen/seed";
import {
  TRAITS_LABEL,
  airDeFamille,
  couleursDites,
  encadreDesTraits,
  lireLesTraits,
  repartitionsDeLaVille,
  tirerLesTraits,
  traitsATransmettre,
  type PersonneATirer,
  type Trait,
  type TraitsPhysiques,
} from "@/src/core/worldgen/traits";
import { listBlocksByTypesForEntities, type BlockRow } from "@/src/server/repos/blocks";
import { listEntitiesByIds } from "@/src/server/repos/entities";
import { listFamilyRelationsForWorld, listPartOfRelationsForWorld, listRelationsOfTypesFromSources, type FamilyRelationRow } from "@/src/server/repos/relations";
import { createBlockWithData } from "@/src/server/services/blocks";

type TypedClient = SupabaseClient<Database>;
type Heritage = Pick<PersonneATirer, "peuples" | "parents">;

/**
 * V4-33 — D'où une personne tient ses traits : les gens de sa ville (V4-32)
 * et ses parents connus du wiki (lien `parent_of`). Le moteur tire, le wiki
 * l'emporte ; ni le paragraphe « Apparence » écrit par l'IA, ni aucun autre
 * récit ne revient ici comme une donnée (ADR 0148).
 */

export const estLEncadre = (b: BlockRow) => b.block_type === "infobox" && blockLabel(b) === TRAITS_LABEL;

/** Tout ce que la page dit d'une personne, réservé au MJ compris : le tirage s'en sert pour TAIRE un trait déjà dit, jamais pour le recopier. */
export function toutCeQuiEstEcrit(name: string, blocks: readonly BlockRow[]): string {
  const textes = blocks.flatMap((b) => {
    if (b.block_type === "text") return zTextBlockData.safeParse(b.data).data?.segments.map(segmentPlainText) ?? [];
    if (b.block_type === "infobox") return zInfoboxBlockData.safeParse(b.data).data?.entries.map((e) => infoboxValueText(e.value)) ?? [];
    return [];
  });
  return [name, ...textes].join("\n");
}

const lirePage = (blocks: readonly BlockRow[]): TraitsPhysiques => lireLesTraits(zInfoboxBlockData.safeParse(blocks.find(estLEncadre)?.data).data?.entries ?? []).traits;
const sansLIa = (blocks: readonly BlockRow[]) => blocks.filter((b) => !(b.block_type === "text" && blockLabel(b) === APPEARANCE_LABEL));

/** Les liens vers les parents de chaque personne, deux au plus, toujours dans le même ordre. */
function parentsParEnfant(liens: readonly FamilyRelationRow[]): Map<string, FamilyRelationRow[]> {
  const parents = new Map<string, FamilyRelationRow[]>();
  for (const lien of liens.filter((l) => l.relation_type === "parent_of").sort((a, b) => a.source_entity_id.localeCompare(b.source_entity_id))) {
    parents.set(lien.target_entity_id, [...(parents.get(lien.target_entity_id) ?? []), lien].slice(0, 2));
  }
  return parents;
}

/**
 * V4-33 — Ce que chaque personne hérite : les peuples de chez elle (à défaut,
 * de chez ses parents, puis du lieu de la scène) et ce que ses parents connus
 * transmettent. On remonte toute l'ascendance écrite : un parent qu'on n'a
 * jamais rencontré a déjà les traits qu'il aura ce jour-là.
 *
 * Coût : rien sans personne à tirer ; sinon les attaches et les relations de
 * famille ; deux lectures de plus s'il y a des parents (leurs noms, leurs
 * blocs), deux si quelqu'un vient d'ailleurs.
 */
export async function heritagesDesGens(supabase: TypedClient, params: { worldId: string; scene: SceneState | null; ids: readonly string[] }): Promise<Map<string, Heritage>> {
  if (params.ids.length === 0) return new Map();
  const parentsDe = parentsParEnfant(await listFamilyRelationsForWorld(supabase, params.worldId));
  const lignee = new Set(params.ids);
  // Un `Set` se parcourt avec ce qu'on lui ajoute en route : toute l'ascendance, chaque personne une fois.
  for (const id of lignee) for (const lien of parentsDe.get(id) ?? []) lignee.add(lien.source_entity_id);
  const ancetres = [...new Set([...lignee].flatMap((id) => (parentsDe.get(id) ?? []).map((l) => l.source_entity_id)))];

  const { chezEux, ici } = await peuplesDesGens(supabase, { worldId: params.worldId, scene: params.scene, ids: [...lignee] });
  const [blocks, pages] = ancetres.length > 0 ? await Promise.all([listBlocksByTypesForEntities(supabase, ancetres, ["text", "infobox"]), listEntitiesByIds(supabase, ancetres)]) : [[], []];
  const noms = new Map(pages.map((p) => [p.id, p.name]));

  const connus = new Map<string, Heritage>();
  const heritageDe = (id: string, enCours: ReadonlySet<string>): Heritage => {
    const deja = connus.get(id);
    if (deja) return deja;
    const chemin = new Set([...enCours, id]);
    // La base refuse un cycle de `parent_of` ; on s'en garde quand même, une boucle ici figerait le tour.
    const parents = (parentsDe.get(id) ?? []).map((l) => l.source_entity_id).filter((p) => !chemin.has(p));
    const leurs = parents.map((p) => ({ id: p, heritage: heritageDe(p, chemin), blocks: sansLIa(blocks.filter((b) => b.entity_id === p)) }));
    const heritage: Heritage = {
      peuples: chezEux.get(id) ?? parents.map((p) => chezEux.get(p)).find((p) => p !== undefined) ?? ici,
      ...(leurs.length > 0
        ? { parents: leurs.map((p) => traitsATransmettre({ id: p.id, texte: toutCeQuiEstEcrit(noms.get(p.id) ?? "", p.blocks), ...p.heritage }, lirePage(p.blocks))) }
        : {}),
    };
    connus.set(id, heritage);
    return heritage;
  };
  return new Map(params.ids.map((id) => [id, heritageDe(id, new Set())]));
}

/**
 * V4-32 — Dans quels peuples tirer chaque personne : ceux de la ville où elle
 * a sa place (`located_in`, sinon `works_at`), pas de celle où on la
 * rencontre. `ici` : ceux de la ville de la scène, pour qui n'a de place
 * nulle part.
 *
 * Coût : une lecture des relations ; deux de plus (lieux emboîtés, blocs
 * « Ville ») seulement si quelqu'un vient d'ailleurs.
 */
async function peuplesDesGens(
  supabase: TypedClient,
  params: { worldId: string; scene: SceneState | null; ids: string[] }
): Promise<{ chezEux: Map<string, PersonneATirer["peuples"]>; ici: PersonneATirer["peuples"] }> {
  const life = params.scene?.life;
  const graine = deriveSeed(0, params.worldId);
  const ici = life ? repartitionsDeLaVille(life.settlement, { graine, cle: life.cityId ?? params.worldId }) : [];
  const attaches = await listRelationsOfTypesFromSources(supabase, { worldId: params.worldId, relationTypes: ["located_in", "works_at"], sourceIds: params.ids });
  const lieuDe = new Map(
    params.ids.flatMap((id) => {
      const siennes = attaches.filter((r) => r.source_entity_id === id);
      const lieu = (siennes.find((r) => r.relation_type === "located_in") ?? siennes[0])?.target_entity_id;
      return lieu ? [[id, lieu] as const] : [];
    })
  );
  const dIci = (lieu: string) => lieu === params.scene?.locationId || lieu === life?.cityId;
  const ailleurs = [...new Set(lieuDe.values())].filter((l) => !dIci(l));
  const parLieu = new Map<string, PersonneATirer["peuples"]>();
  if (ailleurs.length > 0) {
    const edges = await listPartOfRelationsForWorld(supabase, params.worldId);
    const chaines = new Map(ailleurs.map((l) => [l, placeChain(l, edges)]));
    const villes = await listBlocksByTypesForEntities(supabase, [...new Set([...chaines.values()].flat())], ["settlement"]);
    for (const [lieu, chaine] of chaines) {
      const cle = chaine.find((id) => villes.some((b) => b.entity_id === id));
      const ville = zSettlementBlockData.safeParse(villes.find((b) => b.entity_id === cle)?.data);
      if (cle && ville.success) parLieu.set(lieu, repartitionsDeLaVille(ville.data, { graine, cle }));
    }
  }
  return {
    ici,
    chezEux: new Map(
      [...lieuDe].flatMap(([id, lieu]) => {
        const peuples = parLieu.get(lieu) ?? (dIci(lieu) ? ici : undefined);
        return peuples ? [[id, peuples] as const] : [];
      })
    ),
  };
}

/**
 * V4-33 — Donne à ces personnes, si un parent est connu, les traits qu'elles
 * tiennent de leur famille (`traits`), dans l'encadré « Traits physiques » :
 * l'enfant né pendant une absence, l'héritier ou l'héritière qui entre en jeu.
 * Ce que leur page dit déjà n'est ni redit ni contredit ; une page qui a déjà
 * son encadré ou son « Apparence » n'est pas touchée.
 *
 * Coût : une lecture des blocs, celles de `heritagesDesGens`, une écriture par
 * personne.
 */
export async function poserLesTraitsDeFamille(
  supabase: TypedClient,
  params: { worldId: string; scene: SceneState | null; ids: readonly string[]; traits: readonly Trait[]; callerId: string }
): Promise<void> {
  if (params.ids.length === 0) return;
  const [blocks, pages, heritages] = await Promise.all([
    listBlocksByTypesForEntities(supabase, [...params.ids], ["text", "infobox"]),
    listEntitiesByIds(supabase, [...params.ids]),
    heritagesDesGens(supabase, params),
  ]);
  for (const { id, name } of pages) {
    const siens = blocks.filter((b) => b.entity_id === id);
    const heritage = heritages.get(id);
    if (!heritage?.parents || siens.some(estLEncadre) || sansLIa(siens).length < siens.length) continue;
    const tires = tirerLesTraits({ id, texte: toutCeQuiEstEcrit(name, siens), ...heritage });
    const encadre = encadreDesTraits(Object.fromEntries(params.traits.filter((t) => tires[t]).map((t) => [t, tires[t]])) as TraitsPhysiques);
    if (encadre.entries.length === 0) continue;
    const pose = await createBlockWithData(supabase, { entityId: id, blockType: "infobox", label: TRAITS_LABEL, visibilityLevel: "public", visibilityScopeId: null, createdBy: params.callerId, data: encadre });
    if (!pose.ok) console.error("Traits de famille non écrits", id);
  }
}

/** Ce qu'une page montre à qui la lit : l'encadré, et les couleurs que ses paragraphes publics nomment. Jamais ce que seul le MJ sait. */
function traitsEnVue(blocks: readonly BlockRow[]): TraitsPhysiques {
  const lisibles = sansLIa(blocks).filter((b) => b.visibility_level !== "gm");
  const texte = lisibles
    .filter((b) => b.block_type === "text")
    .flatMap((b) => zTextBlockData.safeParse(b.data).data?.segments ?? [])
    .filter((s) => s.visibility.level === "public" || s.visibility.level === "players")
    .map(segmentPlainText)
    .join("\n");
  const [cheveux, yeux] = [couleursDites("hair_color", texte)[0], couleursDites("eyes", texte)[0]];
  return { ...(cheveux ? { hair_color: cheveux } : {}), ...(yeux ? { eyes: yeux } : {}), ...lirePage(lisibles) };
}

/**
 * V4-33 — Les airs de famille que le personnage peut remarquer (« les yeux de
 * Mabelle ») : une filiation que le wiki montre, un parent qu'il connaît
 * (`connus`, lu seulement s'il y a un parent), et des traits écrits des deux
 * côtés. Rien d'autre : une filiation secrète ne doit pas se lire sur un
 * visage décrit par le jeu.
 */
export async function airsDeFamille(supabase: TypedClient, params: { worldId: string; entityId: string; blocks?: readonly BlockRow[]; connus: () => Promise<ReadonlySet<string>> }): Promise<string[]> {
  const liens = (parentsParEnfant(await listFamilyRelationsForWorld(supabase, params.worldId)).get(params.entityId) ?? []).filter((l) => l.visibility_level === "public" || l.visibility_level === "players");
  if (liens.length === 0) return [];
  const connus = await params.connus();
  const parents = liens.map((l) => l.source_entity_id).filter((id) => connus.has(id));
  if (parents.length === 0) return [];
  const [blocks, pages] = await Promise.all([listBlocksByTypesForEntities(supabase, params.blocks ? parents : [params.entityId, ...parents], ["text", "infobox"]), listEntitiesByIds(supabase, parents)]);
  const siens = traitsEnVue(params.blocks ?? blocks.filter((b) => b.entity_id === params.entityId));
  return pages.flatMap((p) => airDeFamille(siens, traitsEnVue(blocks.filter((b) => b.entity_id === p.id)), p.name) ?? []);
}
