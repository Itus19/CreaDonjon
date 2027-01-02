import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { zMapBackupBlockData, type MapBackupBlockData } from "@/src/core/schemas/blocks/mapBackup";
import { DEFAULT_MAP_EDITS_BLOCK_DATA, zMapEditsBlockData, type RetoucheDuMonde } from "@/src/core/schemas/blocks/mapEdits";
import type { GeneratedWorldBlockData } from "@/src/core/schemas/blocks/generatedWorld";
import type { MapGeometryBlockData } from "@/src/core/schemas/blocks/mapGeometry";
import { defaultBlockDisplay } from "@/src/core/schemas/blocks/registry";
import { zSettlementBlockData } from "@/src/core/schemas/blocks/settlement";
import { sitesDesVilles } from "@/src/core/worldgen/contree/siteDeLaVille";
import { compresserEnTexte, decompresserDuTexte } from "@/src/core/worldgen/history/sim/instantane";
import { carteDe } from "@/src/core/worldgen/rangementDuMonde";
import { retoucherLaGeometrie, retoucherLeMonde } from "@/src/core/worldgen/retouches/monde";
import { annulerLeReimport, nomsChanges, reimporterLaCarte, vientDeLaCarte, zCarteDAvant, type CarteDAvant, type CarteNouvelle, type Ecarts } from "@/src/core/worldgen/retouches/reimport";
import { insertBlock, listBlocksByTypesForEntities, saveEntityBlocksBatch, type BlockRow } from "@/src/server/repos/blocks";
import { updateBlockContent } from "@/src/server/services/blocks";
import { listCampaigns } from "@/src/server/services/campaignSummary";
import { ecrireLeMonde, lireLaGeometrie, retouchesDuBloc, type CarteDuMonde } from "@/src/server/services/carteDuMonde";
import { lireLaCarte } from "@/src/server/services/lieuxAlentour";
import { canUserEditEntityById } from "@/src/server/services/permissions";
import { carteDuMj, pageDeLaVille, peupler, populationDeLaPage, quand, renommerLaPage } from "@/src/server/services/retouchesDeLaCarte";

type TypedClient = SupabaseClient<Database>;

/**
 * V5-78 (ADR 0222, point 9) — le MJ réimporte la carte corrigée d'un monde
 * qu'il mène. Le navigateur a lu le fichier (ADR 0109) ; ici, tout se vérifie
 * et se recalcule, puis la carte, son dessin, les retouches et la carte
 * d'avant s'écrivent ensemble, chacune sous la version lue : un refus annule
 * tout. Les pages des villes suivent après, et seulement leur nom, leur
 * population de ville effacée et leur site.
 *
 * Coût (docs/QUOTAS.md) : un geste rare du MJ. Un envoi d'environ 1,1 Mo, une
 * dizaine de lectures, une écriture groupée, puis une par page qui change.
 */
export type RefusDeReimport = "forbidden" | "not_found" | "solo" | "autre_carte" | "plein" | "conflict" | "rien_a_annuler";
type Refus = { ok: false; reason: RefusDeReimport };
const refus = (reason: RefusDeReimport): Refus => ({ ok: false, reason });
type Demandeur = { worldId: string; userId: string };
interface Lue {
  carte: CarteDuMonde;
  geometrie: MapGeometryBlockData;
  blocs: BlockRow[];
}

async function lireLeMondeDuMj(supabase: TypedClient, p: Demandeur): Promise<({ ok: true } & Lue) | Refus> {
  const lue = await carteDuMj(supabase, p);
  if (!lue.ok) return refus(lue.reason === "forbidden" ? "forbidden" : "not_found");
  let { carte } = lue;
  if (!(await canUserEditEntityById(supabase, { entityId: carte.timelineId, userId: p.userId }))) return refus("forbidden");
  if ((await listCampaigns(supabase, p.worldId)).some((c) => c.mode === "solo")) return refus("solo");
  if (!carte.pages || !carte.saison) {
    // Un monde rangé à l'ancienne (ADR 0215) se range d'abord : la carte seule s'écrit ensuite.
    if (!(await ecrireLeMonde(supabase, { carte, suivant: carte.tire, parties: ["carte"], userId: p.userId })).ok) return refus("conflict");
    const relue = await lireLaCarte(supabase, p.worldId);
    if (!relue) return refus("not_found");
    carte = relue;
  }
  const [geometrie, blocs] = await Promise.all([lireLaGeometrie(supabase, carte.timelineId), listBlocksByTypesForEntities(supabase, [carte.timelineId], ["map_geometry", "map_edits", "map_backup"])]);
  return geometrie ? { ok: true, carte, geometrie, blocs } : refus("not_found");
}

/** Écrit d'un bloc la carte, son dessin, les retouches et la carte d'avant. */
async function ecrire(supabase: TypedClient, p: { lue: Lue; userId: string; tire: GeneratedWorldBlockData; geometrie: MapGeometryBlockData; edits: RetoucheDuMonde[]; garde: MapBackupBlockData }): Promise<{ ok: true } | Refus> {
  const { carte, blocs } = p.lue;
  const avant = carte.retouches.bloc ? retouchesDuBloc(carte.retouches.bloc) : DEFAULT_MAP_EDITS_BLOCK_DATA;
  // Un bloc illisible ne s'écrase pas : les retouches du MJ y sont encore.
  if (!avant) return refus("conflict");
  const edits = zMapEditsBlockData.safeParse({ ...avant, edits: p.edits });
  const garde = zMapBackupBlockData.safeParse(p.garde);
  if (!edits.success || !garde.success) return refus("plein");

  const bloc = async (type: "map_geometry" | "map_edits" | "map_backup", label: string, vide: unknown): Promise<BlockRow> =>
    blocs.filter((b) => b.block_type === type).sort((a, b) => a.created_at.localeCompare(b.created_at))[0] ??
    insertBlock(supabase, { entityId: carte.timelineId, blockType: type, display: defaultBlockDisplay(type, label) as unknown as Json, data: vide as Json, displayOrder: carte.block.display_order + 1, visibilityLevel: "gm", visibilityScopeId: null, createdBy: p.userId });
  const lignes: [BlockRow, unknown][] = [
    [carte.block, carteDe(p.tire)],
    [await bloc("map_geometry", "Géométrie de la carte", p.geometrie), p.geometrie],
    [await bloc("map_edits", "Retouches de la carte", DEFAULT_MAP_EDITS_BLOCK_DATA), edits.data],
    [await bloc("map_backup", "Carte d'avant", { __v: 1, gz: null }), garde.data],
  ];
  // Sans révision (V4-260) : chaque révision recopierait le monde entier, et l'annulation a déjà sa carte.
  const ecrits = await saveEntityBlocksBatch(
    supabase,
    carte.timelineId,
    lignes.map(([b, data]) => ({ id: b.id, version: b.version, display: b.display, data: data as Json, visibilityLevel: b.visibility_level, visibilityScopeId: b.visibility_scope_id, displayOrder: b.display_order }))
  );
  return ecrits ? { ok: true } : refus("conflict");
}

/** Les pages des villes suivent la carte : leur nom s'il est resté celui d'avant, leurs habitants quand la ville s'efface ou revient, leur site quand la terre a changé. Le reste de la page est au MJ et à l'histoire. */
async function suivreLesPages(supabase: TypedClient, p: { lue: Lue; userId: string; tire: GeneratedWorldBlockData; geometrie: MapGeometryBlockData; edits: RetoucheDuMonde[] }): Promise<void> {
  const { carte } = p.lue;
  const { userId } = p;
  for (const r of nomsChanges(carte.tire, carte.retouches.edits, p.edits)) {
    const page = pageDeLaVille(carte, r.id);
    if (page) await renommerLaPage(supabase, { page, userId, nom: r.nom, siVaut: r.avant });
  }
  const retraits = (edits: readonly RetoucheDuMonde[]) => new Map(edits.flatMap((r) => (r.op === "ville-retirer" && vientDeLaCarte(r) ? [[r.cible.siteId, r.valeur.avant] as const] : [])));
  const [avant, apres] = [retraits(carte.retouches.edits), retraits(p.edits)];
  for (const id of apres.keys()) {
    const page = avant.has(id) ? null : pageDeLaVille(carte, id);
    if (page) await peupler(supabase, { page, userId, population: 0 });
  }
  for (const [id, population] of avant) {
    const page = apres.has(id) ? null : pageDeLaVille(carte, id);
    if (page && population) await peupler(supabase, { page, userId, population, siVaut: 0 });
  }

  // Le site : l'eau et les voies autour de la ville. Seulement s'il a changé, et si la page en a déjà un.
  const pages = new Map(carte.map.places.map((x) => [x.siteId, x.entity.id]));
  const ids = [...pages.keys()];
  const sites = (tire: GeneratedWorldBlockData, geo: MapGeometryBlockData, edits: RetoucheDuMonde[]) => sitesDesVilles(retoucherLaGeometrie(geo, tire.world, edits).geometrie, retoucherLeMonde(tire, edits).carte.world, ids);
  const [anciens, nouveaux] = [sites(carte.tire, p.lue.geometrie, carte.retouches.edits), sites(p.tire, p.geometrie, p.edits)];
  const changes = ids.filter((id) => nouveaux.has(id) && !apres.has(id) && JSON.stringify(anciens.get(id)) !== JSON.stringify(nouveaux.get(id)));
  const villes = changes.length === 0 ? [] : await listBlocksByTypesForEntities(supabase, changes.map((id) => pages.get(id)!), ["settlement"]);
  for (const id of changes) {
    const bloc = villes.find((b) => b.entity_id === pages.get(id) && b.block_type === "settlement");
    const ville = bloc && zSettlementBlockData.safeParse(bloc.data);
    if (!bloc || !ville?.success || !ville.data.site) continue;
    const ecrit = await updateBlockContent(supabase, { id: bloc.id, expectedVersion: bloc.version, display: bloc.display, data: { ...ville.data, site: nouveaux.get(id) }, visibilityLevel: bloc.visibility_level, visibilityScopeId: bloc.visibility_scope_id, changedBy: userId });
    if (!ecrit.ok) console.error("Réimport : le site de la ville n'a pas suivi", bloc.entity_id, ecrit.reason);
  }
}

/** Ce que l'écran relit : les retouches du monde, d'où il redessine la carte avec les mêmes fonctions. */
export async function reimporter(supabase: TypedClient, p: Demandeur & { nouvelle: CarteNouvelle }): Promise<{ ok: true; monde: RetoucheDuMonde[]; ecarts: Ecarts; identique: boolean } | Refus> {
  const lue = await lireLeMondeDuMj(supabase, p);
  if (!lue.ok) return lue;
  const { carte, geometrie } = lue;
  const r = reimporterLaCarte({ tire: carte.tire, geometrie, edits: carte.retouches.edits, nouvelle: p.nouvelle, ...(await quand(supabase, p.worldId, carte.map.world.presentYear)) });
  if (!r.ok) return refus("autre_carte");
  if (r.identique) return { ok: true, monde: carte.retouches.edits, ecarts: r.ecarts, identique: true };

  // Une ville qui s'efface laisse ses habitants dans sa retouche : l'annuler les rendra.
  const parties = new Set(r.ecarts.retirees.map((v) => v.id));
  const edits = await Promise.all(
    r.edits.map(async (e): Promise<RetoucheDuMonde> => {
      const page = e.op === "ville-retirer" && vientDeLaCarte(e) && parties.has(e.cible.siteId) ? pageDeLaVille(carte, e.cible.siteId) : null;
      const avant = page ? await populationDeLaPage(supabase, page) : undefined;
      return e.op === "ville-retirer" && avant ? { ...e, valeur: { ...e.valeur, avant } } : e;
    })
  );
  const suite = { lue, userId: p.userId, tire: r.tire, geometrie: r.geometrie, edits };
  const ecrit = await ecrire(supabase, { ...suite, garde: { __v: 1, gz: await compresserEnTexte(r.avant), annee: carte.map.world.presentYear } });
  if (!ecrit.ok) return ecrit;
  await suivreLesPages(supabase, suite);
  return { ok: true, monde: edits, ecarts: r.ecarts, identique: false };
}

/** Annule le dernier réimport, et lui seul. `avant` : la carte d'avant, pour que l'écran la redessine. */
export async function annuler(supabase: TypedClient, p: Demandeur): Promise<{ ok: true; monde: RetoucheDuMonde[]; avant: CarteDAvant } | Refus> {
  const lue = await lireLeMondeDuMj(supabase, p);
  if (!lue.ok) return lue;
  const garde = zMapBackupBlockData.safeParse(lue.blocs.find((b) => b.block_type === "map_backup")?.data);
  if (!garde.success || !garde.data.gz) return refus("rien_a_annuler");
  const avant = zCarteDAvant.parse(await decompresserDuTexte(garde.data.gz));
  const suite = { lue, userId: p.userId, ...annulerLeReimport({ tire: lue.carte.tire, edits: lue.carte.retouches.edits, avant }) };
  const ecrit = await ecrire(supabase, { ...suite, garde: { __v: 1, gz: null } });
  if (!ecrit.ok) return ecrit;
  await suivreLesPages(supabase, suite);
  return { ok: true, monde: suite.edits, avant };
}
