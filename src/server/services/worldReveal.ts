import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import type { GeneratedWorldBlockData } from "@/src/core/schemas/blocks/generatedWorld";
import { lireLeMondeEtSesBlocs, retenirLesPages, type CarteDuMonde } from "@/src/server/services/carteDuMonde";
import { defaultBlockDisplay } from "@/src/core/schemas/blocks/registry";
import { WORLD_TIMELINE_KIND } from "@/src/core/timeline/worldTimeline";
import { royaumesNommesParLesRuines, sitesToReveal } from "@/src/core/worldgen/reveal";
import { blocHistoire, entreesQuiCitent, histoireDe, TITRE_HISTOIRE, type SujetHistoire } from "@/src/core/worldgen/history/histoire";
import { zTimelineBlockData, type TimelineEntry } from "@/src/core/schemas/blocks/timeline";
import { siteDeLaVille } from "@/src/core/worldgen/contree/siteDeLaVille";
import { contreeDeLaCarte } from "@/src/server/services/contree";
import { leSite, villeAuPresent } from "@/src/core/worldgen/toWorldExport";
import { artefactsANaitre } from "@/src/core/worldgen/history/artefacts";
import { TITRE_DU_CARACTERE } from "@/src/i18n/mobilesFr";
import { ontDesMobiles } from "@/src/core/worldgen/sieges";
import { blocDuCaractere, siegeDeLaFigure, vieDeFigure } from "@/src/core/worldgen/history/viesDesFigures";
import { ARCHETYPE_DE_FIGURE, figuresANaitre, histoireDeFigure, infoboxDeFigure, traitsDeFigure } from "@/src/core/worldgen/history/pagesDesFigures";
import { especesDuMonde } from "@/src/core/worldgen/longevite";
import { deriveSeed } from "@/src/core/worldgen/seed";
import { TRAITS_LABEL, repartitionsDeLaVille } from "@/src/core/worldgen/traits";
import { giveNpcGear, giveNpcSheet } from "@/src/server/services/npcSheet";
import { listBlocksByTypeForEntities } from "@/src/server/repos/blocks";
import { getEntityById, listEntitiesByKinds } from "@/src/server/repos/entities";
import { insertImportedBlocks, insertImportedRelations } from "@/src/server/repos/worldExport";
import { createImportedEntities } from "@/src/server/services/entities";
import { blocsDesArtefacts } from "@/src/server/services/artefactsJouables";
import { isWorldAdmin } from "@/src/server/services/permissions";

type TypedClient = SupabaseClient<Database>;

/** Au plus tant de villes par geste : une poignée de pages, jamais une région entière d'un coup (docs/QUOTAS.md). */
export const REVEAL_MAX_PLACES = 30;

export type RevealResult =
  | { ok: true; created: { id: string; slug: string; name: string }[] }
  | { ok: false; reason: "forbidden" | "not_found" | "no_map" | "not_on_map" | "conflict" };

/**
 * G-7b — fait naître les pages des villes autour d'un lieu, depuis la carte
 * gardée à la création du monde (bloc `generated_world`, choix de l'auteur du
 * 26 novembre 2026). Réservé au MJ du monde ; en attendant que le tour solo
 * le fasse seul (G-4).
 *
 * Chaque ville reçoit sa page masquée, son bloc Ville réservé au MJ (mêmes
 * agrégats, même graine : elle est la même qu'à l'import) et son rattachement
 * à son État. La carte retient ensuite qu'elle a sa page : un second geste ne
 * la double pas. Si la carte a changé entre-temps (deux gestes à la fois), la
 * mise à jour est refusée par la version du bloc.
 */
export async function revealPlacesAround(
  supabase: TypedClient,
  params: { worldId: string; userId: string; entityId: string; radiusKm: number }
): Promise<RevealResult> {
  // Refusé avant introuvable (SECURITE.md §2) : rien ne se lit sans être MJ de ce monde.
  if (!(await isWorldAdmin(supabase, { worldId: params.worldId, userId: params.userId }))) return { ok: false, reason: "forbidden" };
  const entity = await getEntityById(supabase, params.entityId);
  if (!entity || entity.world_id !== params.worldId) return { ok: false, reason: "not_found" };

  const [timeline] = await listEntitiesByKinds(supabase, params.worldId, [WORLD_TIMELINE_KIND]);
  if (!timeline) return { ok: false, reason: "no_map" };
  const carte = (await lireLeMondeEtSesBlocs(supabase, timeline.id)).carte;
  if (!carte) return { ok: false, reason: "no_map" };
  const { map } = carte;

  const origin = map.places.find((p) => p.entity.id === entity.id);
  if (!origin) return { ok: false, reason: "not_on_map" };

  const placed = new Set(map.places.map((p) => p.siteId));
  const siteIds = sitesToReveal(map.world, origin.siteId, { radiusKm: params.radiusKm, placed, max: REVEAL_MAX_PLACES });
  return creerLesPagesDesVilles(supabase, { worldId: params.worldId, userId: params.userId, carte, siteIds, figureSiteIds: [origin.siteId] });
}

/**
 * Les pages des villes `siteIds` de la carte, et la carte qui le retient
 * (G-7b, puis V3.2-155 pour le moteur). L'appelant a vérifié les droits et lu
 * la carte. Chaque ville reçoit sa page masquée, son bloc Ville réservé au MJ
 * (mêmes agrégats, même graine) et son rattachement à son État.
 *
 * V3.2-194 — avec `ruinIds`, les ruines à portée naissent aussi : page de
 * lieu masquée, section « Histoire » réservée au MJ. Chacune fait naître le
 * royaume disparu dont elle garde le souvenir (page de faction masquée,
 * « Histoire » et frise réservées au MJ), rattaché à elle. La personne qui
 * joue n'apprend que le nom et l'emplacement ; l'histoire se dévoile par le
 * récit. Une ruine ou un royaume déjà nés ne renaissent pas. Les pages des
 * villes viennent en tête de `created`, dans l'ordre de `siteIds`.
 *
 * V3.2-200 — les figures de l'histoire de ces villes, de ces ruines et des
 * villes `figureSiteIds` (celle où l'on arrive, qui a souvent déjà sa page)
 * naissent aussi, `FIGURES_MAX` au plus : page de personnage masquée,
 * infobox et « Histoire » réservées au MJ, lien vers l'État qu'elles ont
 * servi ou fondé. Une figure vivante au présent reçoit sa fiche allégée et
 * son équipement (ADR 0118) et le lien vers sa ville : un PNJ de cette ville.
 *
 * V3.2-199 — les artefacts dont le dernier lieu connu est l'un de ces lieux
 * naissent aussi (`ARTEFACTS_PAR_ARRIVEE` au plus) : page d'objet masquée,
 * ses blocs (`blocsDesArtefacts`, V4-51), lien vers leur lieu, et la figure
 * dont ils naissent les possède. Aucun chiffre de jeu (règles, pas l'IA).
 */
export async function creerLesPagesDesVilles(
  supabase: TypedClient,
  params: {
    worldId: string;
    userId: string;
    carte: CarteDuMonde;
    siteIds: readonly string[];
    ruinIds?: readonly string[];
    figureSiteIds?: readonly string[];
  }
): Promise<RevealResult> {
  const { map } = params.carte;
  const resume = map.history;

  const graineDesTraits = deriveSeed(0, params.worldId);
  const siteById = new Map(map.world.sites.map((s) => [s.id, s]));
  const sites = params.siteIds.map((id) => siteById.get(id)).filter((s) => s !== undefined);
  // Les ruines et les royaumes qu'elles nomment, sans ceux qui ont déjà leur page.
  const ruinesNees = new Set((map.ruinPages ?? []).map((r) => r.siteId));
  const ruines = resume ? resume.ruins.filter((r) => (params.ruinIds ?? []).includes(r[0]) && !ruinesNees.has(r[0])) : [];
  const royaumesNes = new Map((map.fallenStates ?? []).map((f) => [f.stateId, f.entity.id]));
  const royaumes = resume
    ? royaumesNommesParLesRuines(map.world, resume, ruines.map((r) => r[0]))
        .filter((id) => !royaumesNes.has(id))
        .flatMap((id) => {
          const e = resume.states.find((x) => x[0] === id);
          return e ? [{ stateId: id, name: e[1] }] : [];
        })
    : [];
  const figuresNees = new Set((map.figurePages ?? []).map((f) => f.figureId));
  const figures = resume ? figuresANaitre(resume, [...(params.figureSiteIds ?? []), ...sites.map((s) => s.id), ...ruines.map((r) => r[0])], figuresNees) : [];
  // V3.2-199 — les artefacts dont le dernier lieu connu naît (ou est celui où l'on arrive).
  const artefactsNes = new Set((map.artefactPages ?? []).map((a) => a.artefactId));
  const artefacts = resume ? artefactsANaitre(resume, [...(params.figureSiteIds ?? []), ...sites.map((s) => s.id), ...ruines.map((r) => r[0])], artefactsNes) : [];
  if (sites.length === 0 && ruines.length === 0 && figures.length === 0 && artefacts.length === 0) return { ok: true, created: [] };

  const created = await createImportedEntities(supabase, {
    worldId: params.worldId,
    createdBy: params.userId,
    items: [
      ...sites.map((s) => ({ entityKind: "location", name: s.name, aliases: [] })),
      ...ruines.map((r) => ({ entityKind: "location", name: r[1], aliases: [] })),
      ...royaumes.map((k) => ({ entityKind: "faction", name: k.name, aliases: [] })),
      ...figures.map((f) => ({ entityKind: "character", name: f.name, aliases: [] })),
      ...artefacts.map((a) => ({ entityKind: "item", name: a.name, aliases: [] })),
    ],
    freshWorld: false,
  });
  // V5-13 : ce que la carte dit du site de chaque ville qui naît (la mer, le fleuve, ses voies), d'après la contrée gardée en mémoire.
  const contree = sites.length > 0 ? await contreeDeLaCarte(supabase, params.carte) : null;
  const liens = map.world.travelLinks ?? map.world.links;
  const siteDe = (id: string) => (contree ? siteDeLaVille(contree.geometrie, contree.monde, liens, id) : null);
  const pageDeVille = (k: number) => created[k];
  const pageDeRuine = (k: number) => created[sites.length + k];
  const pageDeRoyaume = (k: number) => created[sites.length + ruines.length + k];
  const pageDeFigure = (k: number) => created[sites.length + ruines.length + royaumes.length + k];
  const pageDArtefact = (k: number) => created[sites.length + ruines.length + royaumes.length + figures.length + k];

  // V3.2-194 : chaque page naît avec sa section « Histoire » (réservée au MJ), tirée du résumé et de la frise du monde.
  type Bloc = Parameters<typeof insertImportedBlocks>[1][number];
  const blocsHistoire: Bloc[] = [];
  let entreesDeLaFrise: readonly TimelineEntry[] = [];
  if (resume) {
    const [frise] = await listBlocksByTypeForEntities(supabase, [params.carte.timelineId], "timeline");
    const parsed = frise ? zTimelineBlockData.safeParse(frise.data) : null;
    const entries = parsed?.success ? parsed.data.entries : [];
    entreesDeLaFrise = entries;
    const histoire = (entityId: string, sujet: SujetHistoire): Bloc[] => {
      const lignes = histoireDe(sujet, resume, entries, map.world);
      return lignes.length === 0
        ? []
        : [{ entityId, blockType: "text", display: defaultBlockDisplay("text", TITRE_HISTOIRE) as unknown as Json, data: blocHistoire(lignes) as unknown as Json, displayOrder: 5, visibilityLevel: "gm", createdBy: params.userId }];
    };
    sites.forEach((s, k) => blocsHistoire.push(...histoire(pageDeVille(k).id, { kind: "ville", siteId: s.id })));
    ruines.forEach((r, k) => blocsHistoire.push(...histoire(pageDeRuine(k).id, { kind: "ville", siteId: r[0] })));
    figures.forEach((f, k) => {
      // V4-362 : au réglage « mobiles », sa page raconte une vie entière et dit pourquoi elle a fait ce qu'elle a fait.
      const vies = { world: map.world, resume };
      const siege = ontDesMobiles(map.world.personnes) ? siegeDeLaFigure(f, vies) : null;
      const lignes = siege ? vieDeFigure(f, siege, vies, entries) : histoireDeFigure(f, entries);
      if (siege) blocsHistoire.push({ entityId: pageDeFigure(k).id, blockType: "text", display: defaultBlockDisplay("text", TITRE_DU_CARACTERE) as unknown as Json, data: blocDuCaractere(f, siege, vies, entries) as unknown as Json, displayOrder: 4, visibilityLevel: "gm", createdBy: params.userId });
      blocsHistoire.push({ entityId: pageDeFigure(k).id, blockType: "text", display: defaultBlockDisplay("text", TITRE_HISTOIRE) as unknown as Json, data: blocHistoire(lignes) as unknown as Json, displayOrder: 5, visibilityLevel: "gm", createdBy: params.userId });
    });
    // V3.2-199, V4-51 — ce qu'on dit de chaque artefact se lit ; ce qu'il est, qui le veut et son histoire sont au MJ.
    blocsHistoire.push(...(await blocsDesArtefacts(supabase, { worldId: params.worldId, userId: params.userId, map, nes: artefacts.map((artefact, k) => ({ artefact, entityId: pageDArtefact(k).id })) })));
    royaumes.forEach((roy, k) => {
      const entityId = pageDeRoyaume(k).id;
      blocsHistoire.push(...histoire(entityId, { kind: "etat", stateId: roy.stateId }));
      const sienne = entreesQuiCitent(entries, roy.stateId);
      if (sienne.length > 0) {
        blocsHistoire.push({ entityId, blockType: "timeline", display: defaultBlockDisplay("timeline", "Chronologie") as unknown as Json, data: { __v: 1, entries: sienne, groupBy: "none" } as unknown as Json, displayOrder: 6, visibilityLevel: "gm", createdBy: params.userId });
      }
    });
  }

  // Une seule écriture pour tous les blocs des pages nées.
  await insertImportedBlocks(supabase, [
    ...sites.map((s, k) => ({
      entityId: pageDeVille(k).id,
      blockType: "settlement",
      display: defaultBlockDisplay("settlement", "Ville") as unknown as Json,
      data: { ...villeAuPresent(s, map.history, map.world), ...leSite(siteDe(s.id)) } as unknown as Json,
      displayOrder: 0,
      visibilityLevel: "gm",
      createdBy: params.userId,
    })),
    ...blocsHistoire,
    // V3.2-200 — l'infobox de chaque figure, réservée au MJ comme le reste de sa page.
    ...(resume
      ? figures.map((f, k) => ({
          entityId: pageDeFigure(k).id,
          blockType: "infobox",
          display: defaultBlockDisplay("infobox", "Figure de l'histoire") as unknown as Json,
          data: infoboxDeFigure(f, resume, map.world) as unknown as Json,
          displayOrder: 0,
          visibilityLevel: "gm",
          createdBy: params.userId,
        }))
      : []),
    // V4-33 — ses traits physiques, réservés au MJ comme le reste ; en solo, ils se montrent le jour où on la rencontre (`preparerLesPresents`).
    ...(resume
      ? figures.map((f, k) => {
          const site = siteById.get(f.siteId ?? "");
          const peuples = site ? repartitionsDeLaVille(villeAuPresent(site, resume, map.world), { graine: graineDesTraits, cle: site.id }) : [];
          return {
            entityId: pageDeFigure(k).id,
            blockType: "infobox",
            display: defaultBlockDisplay("infobox", TRAITS_LABEL) as unknown as Json,
            data: traitsDeFigure(f, resume, { graine: graineDesTraits, peuples, especes: especesDuMonde(map.world) }) as unknown as Json,
            displayOrder: 1,
            visibilityLevel: "gm",
            createdBy: params.userId,
          };
        })
      : []),
  ]);

  const factionOf = new Map(map.factions.map((f) => [f.stateId, f.entity.id]));
  const pageDeVilleDe = new Map(map.places.map((pl) => [pl.siteId, pl.entity.id]));
  sites.forEach((s, k) => pageDeVilleDe.set(s.id, pageDeVille(k).id));
  const pageDeRuineDe = new Map((map.ruinPages ?? []).map((r) => [r.siteId, r.entity.id]));
  ruines.forEach((r, k) => pageDeRuineDe.set(r[0], pageDeRuine(k).id));
  const pageDeFigureDe = new Map((map.figurePages ?? []).map((f) => [f.figureId, f.entity.id]));
  figures.forEach((f, k) => pageDeFigureDe.set(f.id, pageDeFigure(k).id));
  royaumes.forEach((roy, k) => royaumesNes.set(roy.stateId, pageDeRoyaume(k).id));
  await insertImportedRelations(supabase, [
    ...sites.flatMap((s, k) => {
      const factionId = s.stateId === null ? undefined : factionOf.get(s.stateId);
      return factionId
        ? [{ worldId: params.worldId, sourceEntityId: pageDeVille(k).id, targetEntityId: factionId, relationType: "part_of", visibilityLevel: "gm", createdBy: params.userId }]
        : [];
    }),
    // Une ruine se rattache, pour le MJ, au royaume disparu qui la tenait en dernier.
    ...ruines.flatMap((r, k) => {
      const royaume = r[6] === null ? undefined : (royaumesNes.get(r[6]) ?? factionOf.get(r[6]));
      return royaume ? [{ worldId: params.worldId, sourceEntityId: pageDeRuine(k).id, targetEntityId: royaume, relationType: "part_of", visibilityLevel: "gm", createdBy: params.userId }] : [];
    }),
    // V3.2-200 — une figure sert l'État de son armée ; elle mène celui qu'elle a fondé ou fait naître d'une révolte.
    ...figures.flatMap((f, k) => {
      const etat = f.stateId === null ? undefined : (royaumesNes.get(f.stateId) ?? factionOf.get(f.stateId));
      return etat
        ? [{ worldId: params.worldId, sourceEntityId: pageDeFigure(k).id, targetEntityId: etat, relationType: f.role === "general" ? "serves" : "leads", visibilityLevel: "gm", createdBy: params.userId }]
        : [];
    }),
    // Une figure vivante habite sa ville : un PNJ de cette ville.
    ...figures.flatMap((f, k) => {
      const ville = f.deathYear === null && f.siteId !== null ? pageDeVilleDe.get(f.siteId) : undefined;
      return ville ? [{ worldId: params.worldId, sourceEntityId: pageDeFigure(k).id, targetEntityId: ville, relationType: "located_in", visibilityLevel: "gm", createdBy: params.userId }] : [];
    }),
    // V3.2-199 — un artefact est dans son dernier lieu connu (une ville ou une ruine qui a sa page) ; la figure dont il naît le possède.
    ...artefacts.flatMap((a, k) => {
      const lieu = pageDeVilleDe.get(a.siteId) ?? pageDeRuineDe.get(a.siteId);
      return lieu ? [{ worldId: params.worldId, sourceEntityId: pageDArtefact(k).id, targetEntityId: lieu, relationType: "located_in", visibilityLevel: "gm", createdBy: params.userId }] : [];
    }),
    ...artefacts.flatMap((a, k) => {
      const figure = a.figureId ? pageDeFigureDe.get(a.figureId) : undefined;
      return figure ? [{ worldId: params.worldId, sourceEntityId: figure, targetEntityId: pageDArtefact(k).id, relationType: "owns", visibilityLevel: "gm", createdBy: params.userId }] : [];
    }),
  ]);

  // Les pages existent : la carte doit le retenir. Si un autre geste l'a
  // modifiée entre-temps, on relit et on ajoute à sa version, deux fois au plus.
  const ref = (id: string) => ({ kind: "entity" as const, id });
  const newPlaces = sites.map((s, k) => ({ siteId: s.id, entity: ref(pageDeVille(k).id) }));
  const newRuins = ruines.map((r, k) => ({ siteId: r[0], entity: ref(pageDeRuine(k).id) }));
  const newFallen = royaumes.map((roy, k) => ({ stateId: roy.stateId, entity: ref(pageDeRoyaume(k).id) }));
  const newFigures = figures.map((f, k) => ({ figureId: f.id, entity: ref(pageDeFigure(k).id) }));
  const newArtefacts = artefacts.map((a, k) => ({ artefactId: a.id, entity: ref(pageDArtefact(k).id) }));
  // V4-285 : seul le bloc des pages s'écrit.
  const saved = await retenirLesPages(supabase, {
    carte: params.carte,
    userId: params.userId,
    deja: () => false,
    changer: (base) => {
      const known = new Set(base.places.map((p) => p.siteId));
      const knownRuins = new Set((base.ruinPages ?? []).map((p) => p.siteId));
      const knownFallen = new Set((base.fallenStates ?? []).map((p) => p.stateId));
      const knownFigures = new Set((base.figurePages ?? []).map((p) => p.figureId));
      const knownArtefacts = new Set((base.artefactPages ?? []).map((p) => p.artefactId));
      return {
        ...base,
        places: [...base.places, ...newPlaces.filter((p) => !known.has(p.siteId))],
        ...(newRuins.length > 0 ? { ruinPages: [...(base.ruinPages ?? []), ...newRuins.filter((p) => !knownRuins.has(p.siteId))] } : {}),
        ...(newFallen.length > 0 ? { fallenStates: [...(base.fallenStates ?? []), ...newFallen.filter((p) => !knownFallen.has(p.stateId))] } : {}),
        ...(newFigures.length > 0 ? { figurePages: [...(base.figurePages ?? []), ...newFigures.filter((p) => !knownFigures.has(p.figureId))] } : {}),
        ...(newArtefacts.length > 0 ? { artefactPages: [...(base.artefactPages ?? []), ...newArtefacts.filter((p) => !knownArtefacts.has(p.artefactId))] } : {}),
      };
    },
  });
  if (saved.ok) {
    await donnerLeursFichesAuxVivantes(supabase, { worldId: params.worldId, userId: params.userId, seed: map.world.seed, map, figures, pages: figures.map((_, k) => pageDeFigure(k).id), frise: entreesDeLaFrise });
    return { ok: true, created: created.map((e) => ({ id: e.id, slug: e.slug, name: e.name })) };
  }
  return { ok: false, reason: saved.reason === "not_found" ? "no_map" : saved.reason };
}

/** V4-410 — ce que son objet garde d'elle : l'événement qui l'a fait connaître, tel que sa page le raconte. */
function passeDeLaFigure(f: ReturnType<typeof figuresANaitre>[number], frise: readonly TimelineEntry[]) {
  const id = f.events[0];
  // La première ligne de son histoire est sa naissance.
  const ligne = id === undefined ? undefined : histoireDeFigure(f, frise)[1];
  return { nom: f.name, annee: ligne?.year ?? f.birthYear, evenement: id && ligne ? { id, annee: ligne.year, texte: ligne.text } : null };
}

/**
 * V3.2-200 — une figure vivante au présent devient un PNJ de sa ville : sa
 * fiche allégée et son équipement (ADR 0118), tirés une fois, à graine fixe,
 * à la naissance de sa page. Une fiche qui ne peut pas naître est signalée,
 * la page reste (le rattrapage des présents la complétera).
 */
async function donnerLeursFichesAuxVivantes(
  supabase: TypedClient,
  p: { worldId: string; userId: string; seed: number; map: GeneratedWorldBlockData; figures: ReturnType<typeof figuresANaitre>; pages: string[]; frise: readonly TimelineEntry[] }
): Promise<void> {
  const villes = new Map(p.map.world.sites.map((s) => [s.id, s.settlement]));
  for (const [k, f] of p.figures.entries()) {
    if (f.deathYear !== null) continue;
    const entityId = p.pages[k]!;
    const archetype = ARCHETYPE_DE_FIGURE[f.role];
    const seed = deriveSeed(p.seed, "figure-pnj", f.id);
    const fiche = await giveNpcSheet(supabase, { worldId: p.worldId, entityId, archetype, seed, callerId: p.userId, vecu: { age: Math.max(0, p.map.world.presentYear - f.birthYear), peuple: f.cultureId } });
    if (!fiche.ok) console.error("Figure de l'histoire : la fiche allégée n'a pas pu naître", p.worldId, f.id, fiche.reason);
    const gear = await giveNpcGear(supabase, { worldId: p.worldId, entityId, archetype, seed, ville: f.siteId ? villes.get(f.siteId) : null, callerId: p.userId, butin: p.map.world.butin ?? "manual", eveils: p.map.world.eveils, figure: passeDeLaFigure(f, p.frise) });
    if (!gear.ok) console.error("Figure de l'histoire : l'équipement n'a pas pu naître", p.worldId, f.id);
  }
}
