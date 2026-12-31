import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { entendreIci, zLanguageBlockData, type LanguageBlockData } from "@/src/core/schemas/blocks/language";
import { zSettlementBlockData } from "@/src/core/schemas/blocks/settlement";
import { zTimelineBlockData } from "@/src/core/schemas/blocks/timeline";
import { WORLD_TIMELINE_KIND } from "@/src/core/timeline/worldTimeline";
import { langueDansLaVille, pageDUneLangue } from "@/src/core/worldgen/history/pageDUneLangue";
import type { Parler, ParlersDeVille } from "@/src/core/worldgen/parlers";
import { villeAuPresent } from "@/src/core/worldgen/toWorldExport";
import { FORCE_FR, langueIciFr, ligneDeVieFr, origineFr, titreDeLaLangue } from "@/src/i18n/languesFr";
import { listBlocksByTypeForEntities, listBlocksOfTypeForWorld } from "@/src/server/repos/blocks";
import { getEntityById, listEntitiesByKinds } from "@/src/server/repos/entities";
import { createBlockWithData, updateBlockContent } from "@/src/server/services/blocks";
import { lireLeMondeEtSesBlocs, type CarteDuMonde } from "@/src/server/services/carteDuMonde";
import { dateDuJour } from "@/src/server/services/comptoir";
import { discoverEntity } from "@/src/server/services/discoveries";
import { createEntity } from "@/src/server/services/entities";
import { getCalendar } from "@/src/server/services/worlds";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-382 (`specs/societes.md` §1.10 sexies) — une langue entendue a sa page au
 * wiki. La page garde un souvenir (la langue, les villes où on l'a entendue) ;
 * le reste se relit dans le monde à chaque ouverture, borné à ce que le
 * personnage a entendu avant de partir vers l'écran (règle 5). « Annuler ce
 * tour » n'efface pas une page, comme pour une espèce (ADR 0186).
 *
 * Coût (docs/QUOTAS.md) : à la première venue dans une ville, trois lectures et
 * une écriture par langue (trois pour une langue neuve) ; à l'ouverture d'une
 * page de langue, trois lectures dont le monde ; à celle d'une ville, une ou deux.
 */

interface PageGardee {
  id: string;
  version: number;
  display: Awaited<ReturnType<typeof listBlocksOfTypeForWorld>>[number]["display"];
  visibility: { level: string; scopeId: string | null };
  entityId: string;
  slug: string;
  data: LanguageBlockData;
}

async function pagesGardees(supabase: TypedClient, worldId: string): Promise<Map<string, PageGardee>> {
  const blocs = await listBlocksOfTypeForWorld(supabase, worldId, "language");
  return new Map(
    blocs.flatMap((b) => {
      const lu = zLanguageBlockData.safeParse(b.data);
      if (!lu.success) console.error("Page d'une langue illisible", b.entity_id, lu.error.issues.slice(0, 3));
      return lu.success ? [[lu.data.key, { id: b.id, version: b.version, display: b.display, visibility: { level: b.visibility_level, scopeId: b.visibility_scope_id }, entityId: b.entity_id, slug: b.entity_slug, data: lu.data }] as const] : [];
    })
  );
}

/** Les langues qu'on entend dans cette ville ont leur page, qui garde le jour et le lieu. */
export async function noterLesLangues(supabase: TypedClient, p: { worldId: string; campaignId: string; userId: string; cityId: string; langues: readonly Parler[]; day: number }): Promise<void> {
  const [ville, calendrier, pages] = await Promise.all([getEntityById(supabase, p.cityId), getCalendar(supabase, p.worldId), pagesGardees(supabase, p.worldId)]);
  if (!ville) return;
  const ici = { place: { kind: "entity" as const, id: ville.id }, name: ville.name, day: p.day, date: dateDuJour(p.day, calendrier) };
  for (const l of p.langues) {
    const page = pages.get(l.key);
    if (page) {
      const data = entendreIci(page.data, ici);
      if (!data) continue;
      const ecrit = await updateBlockContent(supabase, { id: page.id, expectedVersion: page.version, display: page.display, data, visibilityLevel: page.visibility.level, visibilityScopeId: page.visibility.scopeId, changedBy: p.userId });
      if (!ecrit.ok) console.error("Page d'une langue non mise à jour", page.entityId, ecrit.reason);
      continue;
    }
    const nee = await createEntity(supabase, { worldId: p.worldId, createdBy: p.userId, name: titreDeLaLangue(l), entityKind: "other", aliases: [] });
    const data: LanguageBlockData = { __v: 1, key: l.key, name: l.name, heard: [ici] };
    const cree = await createBlockWithData(supabase, { entityId: nee.id, blockType: "language", label: "Langue", visibilityLevel: "public", visibilityScopeId: null, createdBy: p.userId, data });
    if (!cree.ok) console.error("Page d'une langue née sans son bloc", nee.id);
    await discoverEntity(supabase, { campaignId: p.campaignId, userId: p.userId, entityId: nee.id, level: "known" });
  }
}

/** Ce qu'une page de langue montre en plus de ses souvenirs. */
export interface LangueAuWiki {
  /** « Elle recule », ou « Langue des nains » au cran des règles. */
  etat: string | null;
  morte: boolean;
  parente: { lien: "mere" | "fille"; nom: string; slug: string }[];
  /** Ce qu'elle est aujourd'hui dans chaque ville, par sa page. */
  villes: Record<string, string>;
  vie: { annee: number; texte: string }[];
}

/** Ce que le monde dit de cette langue aujourd'hui. `null` : un monde sans carte. */
export async function lireUneLangue(supabase: TypedClient, p: { worldId: string; data: unknown }): Promise<LangueAuWiki | null> {
  const lu = zLanguageBlockData.safeParse(p.data);
  if (!lu.success) return null;
  const [[frise], pages] = await Promise.all([listEntitiesByKinds(supabase, p.worldId, [WORLD_TIMELINE_KIND]), pagesGardees(supabase, p.worldId)]);
  if (!frise) return null;
  const { carte, blocs } = await lireLeMondeEtSesBlocs(supabase, frise.id, ["timeline"]);
  if (!carte) return null;
  const bloc = blocs.find((b) => b.block_type === "timeline");
  const chronologie = bloc ? zTimelineBlockData.safeParse(bloc.data) : null;
  if (chronologie && !chronologie.success) console.error("Frise du monde illisible pour une langue", p.worldId, chronologie.error.issues.slice(0, 3));
  const siteDeLaPage = new Map(carte.map.places.map((x) => [x.entity.id, x.siteId]));
  const page = pageDUneLangue({
    data: lu.data,
    entendues: new Set(pages.keys()),
    parVille: languesDesVilles(carte, lu.data, siteDeLaPage),
    siteDeLaPage,
    resume: carte.map.history,
    frise: chronologie?.success ? chronologie.data.entries : [],
  });
  const slug = (l: Parler) => pages.get(l.key)!.slug;
  return {
    etat: page.force ? FORCE_FR[page.force] : origineFr(page.espece),
    morte: page.force === "dead",
    parente: [...page.meres.map((l) => ({ lien: "mere" as const, nom: titreDeLaLangue(l), slug: slug(l) })), ...page.filles.map((l) => ({ lien: "fille" as const, nom: titreDeLaLangue(l), slug: slug(l) }))],
    villes: Object.fromEntries(page.villes.flatMap((v) => (v.ici === undefined ? [] : [[v.id, langueIciFr(v.ici)]]))),
    vie: page.vie.map((v) => ({ annee: v.annee, texte: ligneDeVieFr(v) })),
  };
}

/** Les langues d'aujourd'hui, dans les seules villes où il a entendu celle-ci. */
function languesDesVilles(carte: CarteDuMonde, data: LanguageBlockData, siteDeLaPage: ReadonlyMap<string, string>): Map<string, ParlersDeVille> {
  const { world, history } = carte.map;
  const sites = new Map(world.sites.map((s) => [s.id, s]));
  return new Map(
    data.heard.flatMap((h) => {
      const id = h.place.kind === "entity" ? h.place.id : "";
      const site = sites.get(siteDeLaPage.get(id) ?? "");
      const langues = site && villeAuPresent(site, history, world).history_present?.languages;
      return langues ? [[id, langues] as const] : [];
    })
  );
}

export interface LangueDeLaVille {
  nom: string;
  slug: string;
  ici: string;
}

/** Les langues d'une ville que le personnage y a entendues, pour sa page. `null` : aucune. */
export async function lireLesLanguesDeLaVille(supabase: TypedClient, p: { worldId: string; entityId: string }): Promise<LangueDeLaVille[] | null> {
  const siennes = [...(await pagesGardees(supabase, p.worldId)).values()].filter((x) => x.data.heard.some((h) => h.place.kind === "entity" && h.place.id === p.entityId));
  if (siennes.length === 0) return null;
  // Le bloc « Ville » est réservé au MJ : seules partent les langues entendues.
  const [bloc] = await listBlocksByTypeForEntities(supabase, [p.entityId], "settlement");
  const ville = bloc ? zSettlementBlockData.safeParse(bloc.data) : null;
  if (ville && !ville.success) console.error("Bloc settlement illisible, langues non montrées", p.entityId, ville.error.issues.slice(0, 3));
  const page = ville?.success ? ville.data.history_present?.languages : undefined;
  if (!page) return null;
  return siennes
    .map((x) => ({ x, ici: langueDansLaVille(page, x.data.key) }))
    .sort((a, b) => Number(b.ici?.premiere ?? false) - Number(a.ici?.premiere ?? false) || (b.ici?.part ?? -1) - (a.ici?.part ?? -1))
    .map(({ x, ici }) => ({ nom: titreDeLaLangue(x.data), slug: x.slug, ici: langueIciFr(ici) }));
}
