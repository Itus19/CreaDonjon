import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { placeChain } from "@/src/core/entity-tree/placeChain";
import { deNom } from "@/src/core/plume/accord";
import { niveauIci } from "@/src/core/rules/donjonsEtat";
import { pieceCourante, type SceneState } from "@/src/core/rules/scene";
import { zRoomsBlockData } from "@/src/core/schemas/blocks/rooms";
import { COORD_SCALE } from "@/src/core/schemas/blocks/mapGeometry";
import { celluleDeLOuvrage } from "@/src/core/voyage/ouvrages";
import { KM_ENTRE_RELAIS } from "@/src/core/voyage/relais";
import { canSee } from "@/src/core/visibility/canSee";
import type { Viewer, VisibilityLevel } from "@/src/core/visibility/types";
import { assembler, type Contree } from "@/src/core/worldgen/contree/assemblage";
import { dansLeCadre } from "@/src/core/worldgen/contree/cadre";
import { ouEstLePersonnage, trajetsConnus } from "@/src/core/worldgen/contree/connu";
import { cellulesDeLaFenetre, fenetreAutour } from "@/src/core/worldgen/contree/fenetre";
import { placerLesLieux, type LieuConnu } from "@/src/core/worldgen/contree/lieux";
import { lieuxDAventureDuMonde, relaisDuTrace } from "@/src/core/worldgen/contree/lieuxDuMonde";
import type { PointKm } from "@/src/core/worldgen/contree/trace";
import { vueDeContreeConnue, type VueDeContree } from "@/src/core/worldgen/contree/vueDeContree";
import { trouverPiece } from "@/src/core/rules/rooms";
import { emboitementDeLaScene } from "@/src/core/worldgen/lieu/lieuDeLaScene";
import { listBlocksByTypesForEntities } from "@/src/server/repos/blocks";
import { getCampaignById } from "@/src/server/repos/campaigns";
import { listEntitiesByIds } from "@/src/server/repos/entities";
import { listPartOfRelationsForWorld } from "@/src/server/repos/relations";
import { getSceneState } from "@/src/server/repos/sceneStates";
import { getWorldById } from "@/src/server/repos/worlds";
import type { CarteDuMonde } from "@/src/server/services/carteDuMonde";
import { contreeDeLaCarte, contreeTelleQuelle, paysDeLaCase, type ContreeGardee } from "@/src/server/services/contree";
import { listDiscoveredEntityIds } from "@/src/server/services/discoveries";
import { lireLaCarte } from "@/src/server/services/lieuxAlentour";
import { cleDeRoute, relaisDuTroncon } from "@/src/server/services/voyage";

type TypedClient = SupabaseClient<Database>;

/**
 * V5-12 (ADR 0222, specs/generation-du-monde.md §12.7) — ce que l'onglet Carte
 * lit à son ouverture : le fil d'Ariane du personnage, du monde à la pièce, et
 * la contrée où il se tient.
 *
 * Règle absolue 5 : le fil ne porte que des lieux que le personnage connaît, et
 * un palier qui lui manque n'y est pas. La contrée est filtrée par
 * `vueDeContreeConnue` ; la géométrie et le monde restent ici.
 *
 * Coût (docs/QUOTAS.md) : neuf lectures (V5-14 : les retouches du pays, et une de plus si un lieu épinglé ou un passage (V5-18) est connu) à l'ouverture de l'onglet et à chaque
 * changement de lieu, plus la géométrie à froid (gardée en mémoire, V5-11).
 */

/** Un cran du fil d'Ariane. `nom` nul : le client dit le genre (« Dans la rue »). */
export type CranDuFil =
  | { palier: "monde"; nom: string }
  | { palier: "contree"; id: string; nom: string | null }
  | { palier: "ville"; id: string; nom: string }
  | { palier: "lieu"; id: string; nom: string; donjon: boolean }
  | { palier: "piece"; genre: "piece" | "principale" | "rue" | "route"; nom: string | null };

export interface ContreeOuverte {
  view: VueDeContree;
  /** La page de chaque ville et de chaque village connus : ce qui s'ouvre. */
  pages: Record<string, string>;
  /** La case du personnage, si elle est dans la fenêtre. */
  ici: { i: number; j: number } | null;
}

export type PaliersResult = { ok: true; fil: CranDuFil[]; contree: ContreeOuverte | null } | { ok: false; reason: "not_found" | "no_scene" | "inconnu" };

/** Les lieux d'aventure du monde ; V5-14 : celui que le MJ a posé ou déplacé se tient à la case qu'il a choisie. */
export const lieuxDAventureSurLaCarte = (carte: CarteDuMonde): LieuConnu[] =>
  lieuxDAventureDuMonde(carte.map.history).map((l) => {
    const place = carte.retouches.places.get(l.id);
    return place ? { ...l, place } : l;
  });

/** Les lieux de la carte que ce personnage peut connaître : relais dont la page est née, ceux de la route où il marche, lieux d'aventure entendus. */
function lieuxAPlacer(carte: CarteDuMonde, voyage: SceneState["voyage"]): LieuConnu[] {
  const { world, roads, placePages } = carte.map;
  const troncon = voyage?.troncons[voyage.index];
  const enRoute = troncon ? cleDeRoute(troncon) : null;
  const relais = (roads ?? []).filter((r) => (r.relais?.length ?? 0) > 0 && r.key !== enRoute).flatMap((r) => {
    const [a, b, kind] = r.key.split("|") as [string, string, string];
    const lien = (world.travelLinks ?? world.links).find((l) => cleDeRoute({ from: l.a, to: l.b, kind: l.kind }) === r.key);
    return lien && kind !== "sea" ? relaisDuTrace({ a, b, km: lien.distanceKm, relais: r.relais!.map((x) => ({ rang: x.rang, km: x.rang * KM_ENTRE_RELAIS, nom: x.nom })) }) : [];
  });
  const ici = troncon && voyage ? relaisDuTrace({ a: troncon.from, b: troncon.to, km: troncon.km, relais: relaisDuTroncon(carte.map, voyage.graine ?? world.seed, troncon) }) : [];
  const entendus = new Set((placePages ?? []).map((x) => x.placeId));
  return [...relais, ...ici, ...lieuxDAventureSurLaCarte(carte).filter((l) => entendus.has(l.id))];
}

async function contreeOuverte(supabase: TypedClient, garde: ContreeGardee, carte: CarteDuMonde, p: { centre: PointKm; ici: PointKm | null; /** `null` : le MJ, qui voit tout. */ connu: { scene: SceneState; decouverts: ReadonlySet<string> } | null }): Promise<{ ouverte: ContreeOuverte; pays: string | null; lue: Awaited<ReturnType<typeof contreeTelleQuelle>>; noms: Map<string, string> }> {
  const { monde } = garde;
  const cadre = fenetreAutour(p.centre);
  const { connu } = p;
  const sait = (page: string) => connu === null || connu.decouverts.has(page);
  const lue = await contreeTelleQuelle(supabase, carte, garde, assembler(cadre, cellulesDeLaFenetre(monde, cadre).map(garde.tirer)));
  const { contree: retouchee, epingles } = lue;
  // V5-14 : un lieu épinglé par le MJ ne se montre qu'à qui a découvert sa page ; les autres ne se lisent même pas.
  const vus = epingles.filter((e) => sait(e.entityId));
  // V5-18 : les cols, les gués et les ponts déjà passés, à leur cellule.
  const { cells, kmPerUnit } = garde.geometrie;
  const enCase = (x: number) => Math.floor((x * kmPerUnit) / COORD_SCALE);
  const passages = (carte.map.placePages ?? []).flatMap((x) => {
    const c = celluleDeLOuvrage(x.placeId);
    const place = c === null || cells.center[2 * c + 1] === undefined ? null : { i: enCase(cells.center[2 * c]!), j: enCase(cells.center[2 * c + 1]!) };
    return place && dansLeCadre(cadre, place) && sait(x.entity.id) ? [{ id: x.placeId, entityId: x.entity.id, ...place }] : [];
  });
  const aNommer = [...vus, ...passages].map((e) => e.entityId);
  const noms = new Map((aNommer.length > 0 ? await listEntitiesByIds(supabase, aNommer) : []).map((e) => [e.id, e.name]));
  // Une ville retirée n'est plus une ville : qui la connaissait en voit les ruines.
  const { retirees } = carte.retouches;
  const ruines = [...monde.villes.values()].filter((v) => retirees.has(v.id)).map((v) => ({ id: v.id, genre: "lieu" as const, nom: v.name, i: Math.floor(v.x), j: Math.floor(v.y) }));
  const contree: Contree = {
    ...retouchee,
    lieux: [
      ...placerLesLieux(monde, connu ? lieuxAPlacer(carte, connu.scene.voyage) : lieuxDAventureSurLaCarte(carte)),
      ...ruines,
      ...vus.flatMap((e) => (noms.has(e.entityId) ? [{ id: e.entityId, genre: "lieu" as const, nom: noms.get(e.entityId)!, i: e.i, j: e.j }] : [])),
      ...passages.flatMap(({ id, entityId, i, j }) => (noms.has(entityId) ? [{ id, genre: "lieu" as const, nom: noms.get(entityId)!, i, j }] : [])),
    ].filter((l) => dansLeCadre(cadre, l)),
  };
  const paysDe = (c: { i: number; j: number }) => paysDeLaCase(garde, contree, c);
  const connues = [
    ...carte.map.places.map((x) => ({ id: x.siteId, page: x.entity.id })),
    ...(carte.map.placePages ?? []).map((x) => ({ id: x.placeId, page: x.entity.id })),
  ].filter((x) => sait(x.page));
  const relaisSus = (carte.map.roads ?? []).flatMap((r) => (r.relais ?? []).filter((x) => sait(x.entity.id)).map((x) => `relais:${r.key.split("|").slice(0, 2).join("|")}|${x.rang}`));
  const view = vueDeContreeConnue({
    contree,
    villes: [...monde.villes.values()].filter((v) => !retirees.has(v.id)),
    nommer: (h) => garde.nommer(h, paysDe(h)),
    connu: connu && {
      traces: trajetsConnus(monde, { routes: (carte.map.roads ?? []).map((r) => r.key), pas: connu.scene.contreeWalked, voyage: connu.scene.voyage, ici: p.ici }),
      decouverts: new Set([...connues.map((x) => x.id), ...relaisSus, ...vus.map((e) => e.entityId)]),
    },
  });
  // Un lieu d'aventure n'a pas de plan de ville : seuls s'ouvrent les villes, les villages et les hameaux.
  const ouvrables = new Set([...view.villes.map((v) => v.id), ...view.habitats.map(([g, , u, v]) => `${g === 0 ? "village" : "hameau"}:${cadre.i0 + u}:${cadre.j0 + v}`)]);
  const ici = p.ici && { i: Math.floor(p.ici.x), j: Math.floor(p.ici.y) };
  const ouverte = { view, pages: Object.fromEntries(connues.filter((x) => ouvrables.has(x.id)).map((x) => [x.id, x.page])), ici: ici && dansLeCadre(cadre, ici) ? ici : null };
  return { ouverte, pays: paysDe({ i: Math.floor(p.centre.x), j: Math.floor(p.centre.y) }), lue, noms };
}

/** V5-14 — la contrée d'une ville pour le MJ : entière, avec les retouches de ses pays. L'appelant a vérifié qu'on est MJ de ce monde. */
export async function contreeDuMj(supabase: TypedClient, carte: CarteDuMonde, siteId: string) {
  const garde = await contreeDeLaCarte(supabase, carte);
  const centre = garde?.monde.villes.get(siteId);
  return garde && centre ? contreeOuverte(supabase, garde, carte, { centre, ici: null, connu: null }) : null;
}

/** `autour` : la contrée d'une autre ville que celle du personnage, qu'il doit avoir découverte. */
export async function loadPaliers(supabase: TypedClient, params: { campaignId: string; userId: string; autour?: string | undefined }): Promise<PaliersResult> {
  const [campaign, scene] = await Promise.all([getCampaignById(supabase, params.campaignId), getSceneState(supabase, params.campaignId)]);
  if (!campaign) return { ok: false, reason: "not_found" };
  if (!scene) return { ok: false, reason: "no_scene" };
  const [edges, decouverts, monde, carte] = await Promise.all([
    listPartOfRelationsForWorld(supabase, campaign.world_id),
    listDiscoveredEntityIds(supabase, params.campaignId, params.userId),
    getWorldById(supabase, campaign.world_id),
    lireLaCarte(supabase, campaign.world_id),
  ]);
  const chaine = placeChain(scene.locationId, edges);
  const [blocs, entites, garde] = await Promise.all([
    listBlocksByTypesForEntities(supabase, chaine, ["settlement"]),
    listEntitiesByIds(supabase, chaine),
    carte ? contreeDeLaCarte(supabase, carte) : null,
  ]);
  const nomDe = new Map(entites.map((e) => [e.id, e.name]));
  const villeId = chaine.find((id) => blocs.some((b) => b.entity_id === id)) ?? null;

  // Où cela se trouve sur la carte : la ville, le village ou le lieu d'aventure de la chaîne ; en route, le voyage le dit.
  const surLaCarte = new Map([...(carte?.map.places.map((x) => [x.entity.id, x.siteId] as const) ?? []), ...(carte?.map.placePages ?? []).map((x) => [x.entity.id, x.placeId] as const)]);
  const lieuDeLaCarte = chaine.map((id) => surLaCarte.get(id)).find((x) => x !== undefined) ?? null;
  let contree: ContreeOuverte | null = null;
  let pays: { id: string; nom: string | null } | null = null;
  if (carte && garde) {
    let ici = ouEstLePersonnage(garde.monde, { voyage: scene.voyage, lieu: lieuDeLaCarte });
    if (!ici && lieuDeLaCarte) {
      const [pose] = placerLesLieux(garde.monde, lieuxDAventureSurLaCarte(carte).filter((l) => l.id === lieuDeLaCarte));
      if (pose) ici = { x: pose.i + 0.5, y: pose.j + 0.5 };
    }
    const pageDe = new Map(carte.map.places.map((x) => [x.siteId, x.entity.id]));
    const connue = (siteId: string) => decouverts.has(pageDe.get(siteId) ?? "") || siteId === lieuDeLaCarte;
    const ailleurs = params.autour === undefined ? null : garde.monde.villes.get(params.autour);
    if (params.autour !== undefined && (!ailleurs || !connue(params.autour))) return { ok: false, reason: "inconnu" };
    const centre = ailleurs ?? ici;
    if (centre) {
      const lue = await contreeOuverte(supabase, garde, carte, { centre, ici, connu: { scene, decouverts } });
      contree = lue.ouverte;
      const siteId = params.autour ?? lue.pays;
      const ville = siteId === null ? undefined : garde.monde.villes.get(siteId);
      // Une ville jamais découverte ne donne pas son nom à son pays.
      if (siteId !== null) pays = { id: siteId, nom: ville && connue(siteId) ? `Pays ${deNom(ville.name)}` : null };
    }
  } else if (params.autour !== undefined) return { ok: false, reason: "inconnu" };

  const fil: CranDuFil[] = [];
  if (carte) fil.push({ palier: "monde", nom: monde?.name ?? "" });
  if (contree) fil.push({ palier: "contree", id: pays?.id ?? "", nom: pays?.nom ?? null });
  if (params.autour === undefined) {
    if (villeId) fil.push({ palier: "ville", id: villeId, nom: nomDe.get(villeId) ?? "" });
    const route = carte?.map.roads?.some((r) => r.entity.id === scene.locationId) ?? false;
    const niveau = niveauIci(scene);
    const dansUnLieu = !route && scene.locationId !== villeId;
    if (dansUnLieu) {
      const nom = nomDe.get(scene.locationId) ?? "";
      fil.push({ palier: "lieu", id: scene.locationId, nom: niveau ? `${nom}, niveau ${niveau.rang}` : nom, donjon: niveau !== null });
    }
    const piece = pieceCourante(scene);
    fil.push({ palier: "piece", genre: piece ? "piece" : dansUnLieu ? "principale" : route ? "route" : "rue", nom: piece });
  }
  return { ok: true, fil, contree };
}

export interface PiecesDuLieu {
  id: string;
  nom: string;
  /** `etage` : 0 au rez-de-chaussée, -1 à la cave ; absent quand rien ne le dit (V5-13). */
  pieces: { nom: string; ici: boolean; etage?: number }[];
}

/**
 * Les pièces d'un lieu que le personnage connaît : celles que sa page montre à
 * la table (un bloc « Pièces » réservé au MJ n'en dit rien), celles où il est
 * passé, celle où il est. Cinq lectures à l'ouverture du palier.
 */
export async function loadPiecesDuLieu(supabase: TypedClient, params: { campaignId: string; userId: string; lieu: string }): Promise<{ ok: true; lieu: PiecesDuLieu } | { ok: false; reason: "not_found" | "no_scene" | "inconnu" }> {
  const [campaign, scene] = await Promise.all([getCampaignById(supabase, params.campaignId), getSceneState(supabase, params.campaignId)]);
  if (!campaign) return { ok: false, reason: "not_found" };
  if (!scene) return { ok: false, reason: "no_scene" };
  const [decouverts, blocs, [entite]] = await Promise.all([
    listDiscoveredEntityIds(supabase, params.campaignId, params.userId),
    listBlocksByTypesForEntities(supabase, [params.lieu], ["rooms"]),
    listEntitiesByIds(supabase, [params.lieu]),
  ]);
  if (!entite || entite.world_id !== campaign.world_id || (!decouverts.has(params.lieu) && scene.locationId !== params.lieu)) return { ok: false, reason: "inconnu" };
  const ici = scene.locationId === params.lieu ? pieceCourante(scene) : null;
  // La personne qui joue seule est MJ de son monde : on lit le bloc comme quelqu'un de la table (V3.2-51).
  const table: Viewer = { kind: "user", userId: params.userId, worldRole: "viewer", campaignRoles: { [params.campaignId]: "player" } };
  const montrees = blocs
    .filter((b) => canSee({ level: b.visibility_level as VisibilityLevel, scopeId: b.visibility_scope_id, createdBy: null }, table, { campaignId: params.campaignId }))
    .sort((a, b) => a.display_order - b.display_order)
    .flatMap((b) => {
      const lu = zRoomsBlockData.safeParse(b.data);
      return lu.success ? lu.data.rooms.map((r) => r.name) : [];
    });
  // V5-13 : l'étage d'une pièce connue, d'après le bâtiment où l'on est ; ailleurs, ce que dit sa page. Seules les pièces connues partent.
  const toutes = blocs
    .sort((a, b) => a.display_order - b.display_order)
    .flatMap((b) => zRoomsBlockData.safeParse(b.data).data?.rooms ?? []);
  const places = scene.locationId === params.lieu ? emboitementDeLaScene(scene, toutes)?.places : null;
  const etageDe = (nom: string): { etage?: number } => {
    const r = trouverPiece(nom, toutes);
    const etage = r && (places?.get(r.id)?.etage ?? r.floor);
    return etage === undefined || etage === null ? {} : { etage };
  };
  const passees = (scene.roomSketches ?? []).filter((r) => r.locationId === params.lieu).map((r) => r.name);
  const noms = [...new Set([...montrees, ...passees, ...(ici ? [ici] : [])])];
  return { ok: true, lieu: { id: entite.id, nom: entite.name, pieces: noms.map((nom) => ({ nom, ici: nom === ici, ...etageDe(nom) })) } };
}
