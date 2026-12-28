import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { PLANTS } from "@/src/core/nature/catalogue";
import { alteration } from "@/src/core/nature/alterations";
import type { CleDAlteration } from "@/src/core/nature/clesDAlteration";
import type { TrouvailleVue } from "@/src/core/nature/recolte";
import { apprendreDesOs } from "@/src/core/nature/fossiles";
import { apprendreDeLaTerre } from "@/src/core/nature/terreMarquee";
import type { SceneState } from "@/src/core/rules/scene";
import {
  DEFAULT_PLACE_FINDS_BLOCK_DATA, corrigerUneTrouvaille, nommerUneTrouvaille, noterDesTrouvailles, noterUnLieu, oublierUnLieu, zPlaceFindsBlockData, zSpeciesBlockData,
  type PlaceFind, type PlaceFindsBlockData, type PlaceFossils, type PlaceMagic, type SpeciesBlockData,
} from "@/src/core/schemas/blocks/nature";
import type { WeatherContext } from "@/src/core/weather/sceneWeather";
import { listBlocksByTypeForEntities, listBlocksOfTypeForWorld } from "@/src/server/repos/blocks";
import { getEntityById } from "@/src/server/repos/entities";
import { createBlockWithData, updateBlockContent } from "@/src/server/services/blocks";
import { dateDuJour } from "@/src/server/services/comptoir";
import { discoverEntity } from "@/src/server/services/discoveries";
import { createEntity } from "@/src/server/services/entities";

type TypedClient = SupabaseClient<Database>;
/** La campagne et la personne qui joue : qui découvre, et dans quel monde. */
export interface QuiApprend {
  worldId: string;
  campaignId: string;
  userId: string;
}

/**
 * V4-76 et V4-77 (specs/faune-et-flore.md §5) — les pages qu'une plante ou une
 * bête fait naître : la sienne (bloc `species`), et les « Trouvailles » du
 * lieu (bloc `place_finds`). Une espèce qu'on ne connaît pas n'y laisse que
 * ses signes ; la reconnaître après coup lui donne sa page et la nomme partout
 * où on l'avait trouvée. Ce qu'on a appris ne s'annule pas avec un tour (ADR 0186).
 */

export type BlocsDEspece = Awaited<ReturnType<typeof listBlocksOfTypeForWorld>>;
export const blocsDEspece = (supabase: TypedClient, worldId: string): Promise<BlocsDEspece> => listBlocksOfTypeForWorld(supabase, worldId, "species");

interface PageDEspece {
  bloc: BlocsDEspece[number];
  data: SpeciesBlockData;
}

function lireLesPages(blocs: BlocsDEspece): Map<string, PageDEspece> {
  return new Map(
    blocs.flatMap((bloc) => {
      const lu = zSpeciesBlockData.safeParse(bloc.data);
      return lu.success ? [[lu.data.key, { bloc, data: lu.data }] as const] : [];
    })
  );
}
export const especesConnues = (blocs: BlocsDEspece): Set<string> => new Set(lireLesPages(blocs).keys());

/** V4-99 — les espèces dont la variante altérée est déjà apprise dans ce monde. */
export const alterationsConnues = (blocs: BlocsDEspece): Set<string> => new Set([...lireLesPages(blocs)].flatMap(([key, p]) => (p.data.altered ? [key] : [])));

type BlocAEcrire = Pick<BlocsDEspece[number], "id" | "version" | "display" | "visibility_level" | "visibility_scope_id" | "entity_id">;
async function reecrire(supabase: TypedClient, bloc: BlocAEcrire, data: SpeciesBlockData | PlaceFindsBlockData, userId: string): Promise<void> {
  const ecrit = await updateBlockContent(supabase, {
    id: bloc.id, expectedVersion: bloc.version, display: bloc.display, data, visibilityLevel: bloc.visibility_level, visibilityScopeId: bloc.visibility_scope_id, changedBy: userId,
  });
  if (!ecrit.ok) console.error("Page de la nature non mise à jour", bloc.entity_id, ecrit.reason);
}

type Fiche = Pick<TrouvailleVue, "key" | "kind" | "family" | "name" | "signs" | "edible">;
function donneesDeLEspece(t: Fiche): SpeciesBlockData {
  const w = t.kind === "plant" ? PLANTS.find((x) => x.key === t.key)?.wild : undefined;
  return { __v: 1, key: t.key, kind: t.kind, family: t.family, real_name: t.name, signs: t.signs, parts: w ? [...w.parts] : [], uses: w ? [...w.uses] : t.edible ? ["edible"] : [], periods: w ? [...w.periods] : [], finds: [] };
}

async function naitre(supabase: TypedClient, p: QuiApprend, nom: string, data: SpeciesBlockData): Promise<string> {
  const page = await createEntity(supabase, { worldId: p.worldId, createdBy: p.userId, name: nom, entityKind: data.kind === "plant" ? "item" : "creature", aliases: [] });
  const cree = await createBlockWithData(supabase, { entityId: page.id, blockType: "species", label: "Espèce", visibilityLevel: "public", visibilityScopeId: null, createdBy: p.userId, data });
  if (!cree.ok) console.error("Page d'espèce née sans son bloc", page.id);
  await discoverEntity(supabase, { campaignId: p.campaignId, userId: p.userId, entityId: page.id, level: "known" });
  return page.id;
}

type Jour = Pick<PlaceFind, "day" | "date">;
/** La page de l'espèce garde la variante, telle qu'on l'a apprise la première fois. */
function noterLAlteration(data: SpeciesBlockData, a: { altered: CleDAlteration; label: string }, jour: Jour): SpeciesBlockData {
  return data.altered ? data : { ...data, altered: { property: a.altered, name: a.label, sign: alteration(a.altered).sign, ...jour } };
}

/** V4-99 — un pied étrange du sac a dit ce qu'il était : la page de son espèce le garde. Les pages du monde, une lecture ; une écriture. */
export async function apprendreUneAlteration(supabase: TypedClient, p: QuiApprend & { species: string; altered: CleDAlteration; label: string; day: number; date: string | null }): Promise<void> {
  const page = lireLesPages(await blocsDEspece(supabase, p.worldId)).get(p.species);
  if (!page) return console.error("Variante altérée sans page d'espèce", p.species);
  const data = noterLAlteration(page.data, p, { day: p.day, date: p.date });
  if (data !== page.data) await reecrire(supabase, page.bloc, data, p.userId);
}

/** Les pages d'une récolte : celle de chaque espèce reconnue, et les trouvailles du lieu. `especes` : les blocs déjà lus pour savoir ce que le personnage connaît. */
export async function ecrireLesPages(
  supabase: TypedClient,
  p: QuiApprend & { scene: SceneState; calendrier: WeatherContext["calendar"]; trouvailles: readonly TrouvailleVue[]; especes: BlocsDEspece }
): Promise<void> {
  const [lieu, [bloc]] = await Promise.all([getEntityById(supabase, p.scene.locationId), listBlocksByTypeForEntities(supabase, [p.scene.locationId], "place_finds")]);
  if (!lieu) return;
  const connues = lireLesPages(p.especes);
  const jour = { day: p.scene.time.day, date: dateDuJour(p.scene.time.day, p.calendrier) };
  const ici = { place: { kind: "entity" as const, id: lieu.id }, name: lieu.name, ...jour };
  const pages = new Map<string, string>();
  for (const t of p.trouvailles.filter((x) => x.known)) {
    if (pages.has(t.key)) continue;
    const page = connues.get(t.key);
    // V4-99 : un pied altéré est de la même espèce ; su, sa variante entre sur la même page.
    const pied = p.trouvailles.find((x) => x.key === t.key && x.altered);
    const data = noterUnLieu(page?.data ?? donneesDeLEspece(t), ici);
    const suite = pied?.altered ? noterLAlteration(data, { altered: pied.altered, label: pied.nom }, jour) : data;
    if (page) await reecrire(supabase, page.bloc, suite, p.userId);
    pages.set(t.key, page?.bloc.entity_id ?? (await naitre(supabase, p, t.espece ?? t.nom, suite)));
  }

  const neuves: PlaceFind[] = p.trouvailles.filter((t, i, toutes) => !t.known || toutes.findIndex((x) => x.known && x.key === t.key) === i).map((t) => ({ page: t.known ? { kind: "entity", id: pages.get(t.key)! } : null, name: t.espece ?? t.nom, family: t.family, ...jour }));
  const avant = bloc ? zPlaceFindsBlockData.safeParse(bloc.data) : null;
  if (avant && !avant.success) {
    console.error("Trouvailles du lieu illisibles, laissées telles quelles", lieu.id, avant.error.issues.slice(0, 3));
    return;
  }
  const data = noterDesTrouvailles(avant?.data ?? DEFAULT_PLACE_FINDS_BLOCK_DATA, neuves);
  if (bloc) return reecrire(supabase, bloc, data, p.userId);
  const cree = await createBlockWithData(supabase, { entityId: lieu.id, blockType: "place_finds", label: "Trouvailles", visibilityLevel: "public", visibilityScopeId: null, createdBy: p.userId, data: data as unknown as Json });
  if (!cree.ok) console.error("Trouvailles du lieu non créées", lieu.id);
}

/**
 * V4-77 — une plante du sac a dit son nom (on y a goûté, on l'a étudiée, on
 * l'a montrée) : sa page naît au besoin, et les lieux où on l'avait trouvée la
 * nomment. `sosie` : l'espèce pour laquelle on l'avait prise, et où.
 */
export async function apprendreUneEspece(
  supabase: TypedClient,
  p: QuiApprend & { species: string; label: string; sosie?: { species: string; place: string; toutEtaitFaux: boolean } }
): Promise<void> {
  const plante = PLANTS.find((x) => x.key === p.species);
  const w = plante?.wild;
  if (!plante || !w) return;
  const [especes, lieux] = await Promise.all([blocsDEspece(supabase, p.worldId), listBlocksOfTypeForWorld(supabase, p.worldId, "place_finds")]);
  const connues = lireLesPages(especes);
  const page = connues.get(p.species);
  const fiche = donneesDeLEspece({ key: p.species, kind: "plant", family: w.family, name: plante.name, signs: w.signs, edible: false });
  const id = page?.bloc.entity_id ?? (await naitre(supabase, p, p.label, fiche));
  const lien = { page: { kind: "entity" as const, id }, name: p.label };
  const sosie = p.sosie ? connues.get(p.sosie.species) : undefined;
  let data = page?.data ?? fiche;
  for (const l of lieux) {
    const lu = zPlaceFindsBlockData.safeParse(l.data);
    if (!lu.success) continue;
    const r =
      nommerUneTrouvaille(lu.data, { signs: w.signs, ...lien }) ??
      (sosie && l.entity_id === p.sosie!.place ? corrigerUneTrouvaille(lu.data, { ...lien, sosie: sosie.bloc.entity_id, family: w.family, toutEtaitFaux: p.sosie!.toutEtaitFaux }) : null);
    if (!r) continue;
    await reecrire(supabase, l, r.data, p.userId);
    data = noterUnLieu(data, { place: { kind: "entity", id: l.entity_id }, name: l.entity_name, day: r.trouvee.day, date: r.trouvee.date });
  }
  if (sosie && p.sosie!.toutEtaitFaux) await reecrire(supabase, sosie.bloc, oublierUnLieu(sosie.data, p.sosie!.place), p.userId);
  if (data.finds === (page?.data ?? fiche).finds) return;
  if (page) return reecrire(supabase, page.bloc, data, p.userId);
  const [neuf] = await listBlocksByTypeForEntities(supabase, [id], "species");
  if (neuf) await reecrire(supabase, neuf, data, p.userId);
}

/**
 * V4-98 — ce que le personnage vient d'apprendre de la magie d'ici, sur la
 * page du lieu. Rend `false` si la page en savait déjà autant : ce signe-là
 * n'est plus une nouvelle. Une lecture, et une ou deux écritures.
 */
export async function noterLaMagieDuLieu(supabase: TypedClient, p: { userId: string; locationId: string; magie: PlaceMagic }): Promise<boolean> {
  return changerLesTrouvailles(supabase, p, (avant) => {
    const magic = apprendreDeLaTerre(avant.magic, p.magie);
    return magic && { ...avant, magic };
  });
}

/** V4-101 — ce que le personnage sait des os de pierre, ou d'une terre perdue, dans le même bloc ; rien de neuf, rien d'écrit. */
export async function noterLesOsDuLieu(supabase: TypedClient, p: { userId: string; locationId: string; os: readonly PlaceFossils[] }): Promise<boolean> {
  return changerLesTrouvailles(supabase, p, (avant) => {
    const fossils = p.os.reduce<PlaceFossils[] | null>((f, neuf) => apprendreDesOs(f ?? avant.fossils ?? [], neuf) ?? f, null);
    return fossils && { ...avant, fossils };
  });
}

/** Relit le bloc « Trouvailles » du lieu et le réécrit, ou le crée ; `changer` rend `null` si le personnage savait déjà. */
async function changerLesTrouvailles(supabase: TypedClient, p: { userId: string; locationId: string }, changer: (avant: PlaceFindsBlockData) => PlaceFindsBlockData | null): Promise<boolean> {
  const [bloc] = await listBlocksByTypeForEntities(supabase, [p.locationId], "place_finds");
  if (!bloc) {
    const data = changer(DEFAULT_PLACE_FINDS_BLOCK_DATA);
    if (!data) return false;
    const cree = await createBlockWithData(supabase, { entityId: p.locationId, blockType: "place_finds", label: "Trouvailles", visibilityLevel: "public", visibilityScopeId: null, createdBy: p.userId, data: data as unknown as Json });
    if (!cree.ok) console.error("Trouvailles du lieu non créées", p.locationId);
    return true;
  }
  const avant = zPlaceFindsBlockData.safeParse(bloc.data);
  if (!avant.success) {
    console.error("Trouvailles du lieu illisibles, laissées telles quelles", p.locationId, avant.error.issues.slice(0, 3));
    return true;
  }
  const data = changer(avant.data);
  if (!data) return false;
  await reecrire(supabase, bloc, data, p.userId);
  return true;
}
