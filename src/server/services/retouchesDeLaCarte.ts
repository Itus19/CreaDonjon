import "server-only";
import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { zSettlementBlockData } from "@/src/core/schemas/blocks/settlement";
import { DEFAULT_MAP_EDITS_BLOCK_DATA, retouchesDeVille, retouchesDuMonde, zMapEditsBlockData, zRetoucheDuMonde, type MapEditsBlockData, type Retouche, type RetoucheDeContree, type RetoucheDeVille, type RetoucheDuMonde } from "@/src/core/schemas/blocks/mapEdits";
import { retoucheDeContreeDe, retoucheDeVilleDe, type AdresseDeRetouche, type DemandeAuMonde, type RetoucheDemandee } from "@/src/core/schemas/retoucheDemandee";
import { CELL_WATER, COORD_SCALE } from "@/src/core/schemas/blocks/mapGeometry";
import { saisonDeLaSimulation } from "@/src/core/rules/scene";
import type { VueDeContree } from "@/src/core/worldgen/contree/vueDeContree";
import { retoucherLaContree } from "@/src/core/worldgen/retouches/contree";
import { retoucherLeMonde } from "@/src/core/worldgen/retouches/monde";
import { longueurDuLien, villeAjoutee, villeDeplacee, villeLaPlusProche, villeRetiree } from "@/src/core/worldgen/retouches/poser";
import { retoucherLePlan } from "@/src/core/worldgen/retouches/ville";
import { vueDeVilleEntiere, type VueDeVille } from "@/src/core/worldgen/ville/vueDeVille";
import { listBlocksByTypesForEntities, type BlockRow } from "@/src/server/repos/blocks";
import { getEntityById, listEntitiesByKinds } from "@/src/server/repos/entities";
import { listPartOfRelationsForWorld } from "@/src/server/repos/relations";
import { getLatestSceneForWorld } from "@/src/server/repos/sceneStates";
import { createBlockWithData, updateBlockContent } from "@/src/server/services/blocks";
import { getCalendar } from "@/src/server/services/worlds";
import { retouchesDuBloc, type CarteDuMonde } from "@/src/server/services/carteDuMonde";
import { contreeAutour, contreeDeLaCarte, paysDeLaCase, type ContreeGardee, type RetoucheRangee } from "@/src/server/services/contree";
import { updateEntity } from "@/src/server/services/entities";
import { lireLaCarte } from "@/src/server/services/lieuxAlentour";
import { contreeDuMj } from "@/src/server/services/paliers";
import { isWorldAdmin } from "@/src/server/services/permissions";
import { lireLaVille } from "@/src/server/services/villeConnue";
import { creerLesPagesDesVilles } from "@/src/server/services/worldReveal";

type TypedClient = SupabaseClient<Database>;

/**
 * V5-14 (specs/generation-du-monde.md §12.5) — le MJ retouche la carte : lire
 * un palier entier, poser une retouche, en retirer une. Le client n'envoie
 * qu'une intention ; ce qu'elle vaut se lit ici sur la carte. Le tirage n'est
 * jamais écrit : seul le bloc `map_edits` l'est (la fiche de la frise pour le
 * Monde, la page de la ville pour sa contrée et son plan).
 *
 * Tout passe d'abord par `isWorldAdmin` ; les écritures le vérifient encore,
 * page par page (`updateBlockContent`, `createBlockWithData`, la RLS).
 *
 * Coût (docs/QUOTAS.md) : à chaque geste du MJ, jamais sondé. La carte (deux
 * lectures) et la géométrie gardée en mémoire ; une contrée ou un plan, quatre
 * à six de plus ; une écriture.
 */
export type RefusDeRetouche =
  | "forbidden"
  | "not_found"
  /** L'endroit ne s'y prête pas : la mer, une case déjà prise, une ville qui n'est plus là. */
  | "impossible"
  /** Quatre cents retouches, ou 64 ko. */
  | "plein"
  | "conflict"
  /** La ville n'a pas encore sa page : son plan n'existe pas. */
  | "sans_page";
type Refus = { ok: false; reason: RefusDeRetouche };
const refus = (reason: RefusDeRetouche): Refus => ({ ok: false, reason });

type Demandeur = { worldId: string; userId: string };

export async function carteDuMj(supabase: TypedClient, p: Demandeur): Promise<{ ok: true; carte: CarteDuMonde } | Refus> {
  if (!(await isWorldAdmin(supabase, p))) return refus("forbidden");
  const carte = await lireLaCarte(supabase, p.worldId);
  return carte ? { ok: true, carte } : refus("not_found");
}

export interface ContreePourLeMj {
  view: VueDeContree;
  retouches: RetoucheRangee<RetoucheDeContree>[];
  orphelines: string[];
  /** Le nom des pages épinglées. */
  noms: Record<string, string>;
  /** Les pages de lieu qu'on peut épingler. */
  lieux: { id: string; nom: string }[];
}

export async function lireLaContreeDuMj(supabase: TypedClient, p: Demandeur & { siteId: string }): Promise<{ ok: true; contree: ContreePourLeMj } | Refus> {
  const lue = await carteDuMj(supabase, p);
  if (!lue.ok) return lue;
  const { carte } = lue;
  const [ouverte, lieux] = await Promise.all([contreeDuMj(supabase, carte, p.siteId), listEntitiesByKinds(supabase, p.worldId, ["location"])]);
  if (!ouverte) return refus("not_found");
  // Ce qui a déjà sa place sur la carte ne s'épingle pas : on le déplace.
  const places = new Set([...carte.map.places, ...(carte.map.placePages ?? [])].map((x) => x.entity.id));
  return {
    ok: true,
    contree: {
      view: ouverte.ouverte.view,
      retouches: ouverte.lue.retouches,
      orphelines: ouverte.lue.orphelines,
      noms: Object.fromEntries(ouverte.noms),
      lieux: lieux.filter((l) => !places.has(l.id)).map((l) => ({ id: l.id, nom: l.name })),
    },
  };
}

export interface VillePourLeMj {
  view: VueDeVille;
  retouches: RetoucheRangee<RetoucheDeVille>[];
  orphelines: string[];
  lieux: { id: string; nom: string }[];
}

export const pageDeLaVille = (carte: CarteDuMonde, siteId: string) => carte.map.places.find((x) => x.siteId === siteId)?.entity.id ?? null;

/** La ville de cette page, si c'est bien elle qui a un plan (et pas un lieu plus haut dans l'arbre). */
async function villeDeLaPage(supabase: TypedClient, worldId: string, page: string) {
  const ville = await lireLaVille(supabase, { locationId: page, edges: await listPartOfRelationsForWorld(supabase, worldId) });
  return ville?.townId === page ? ville : null;
}

export async function lireLaVilleDuMj(supabase: TypedClient, p: Demandeur & { siteId: string }): Promise<{ ok: true; ville: VillePourLeMj } | Refus> {
  const lue = await carteDuMj(supabase, p);
  if (!lue.ok) return lue;
  const page = pageDeLaVille(lue.carte, p.siteId);
  if (!page) return refus("sans_page");
  const ville = await villeDeLaPage(supabase, p.worldId, page);
  if (!ville) return refus("not_found");
  return {
    ok: true,
    ville: {
      view: vueDeVilleEntiere(ville),
      retouches: retouchesDeVille(retouchesDuBloc(ville.blocDesRetouches)).map((retouche) => ({ siteId: p.siteId, retouche })),
      orphelines: ville.main.orphelines,
      lieux: ville.lieux.map((l) => ({ id: l.id, nom: l.name })),
    },
  };
}

/** La page d'une ville : celle qu'elle a, sinon elle naît, masquée, comme à l'approche d'un personnage. */
async function pageOuNaissance(supabase: TypedClient, p: Demandeur & { carte: CarteDuMonde; siteId: string }): Promise<string | null> {
  const deja = pageDeLaVille(p.carte, p.siteId);
  if (deja) return deja;
  const nee = await creerLesPagesDesVilles(supabase, { worldId: p.worldId, userId: p.userId, carte: p.carte, siteIds: [p.siteId] });
  return nee.ok ? (nee.created[0]?.id ?? null) : null;
}

/** Ouvre le plan d'une ville qui n'avait pas de page. */
export async function donnerSaPage(supabase: TypedClient, p: Demandeur & { siteId: string }): Promise<{ ok: true } | Refus> {
  const lue = await carteDuMj(supabase, p);
  if (!lue.ok) return lue;
  if (!lue.carte.map.world.sites.some((s) => s.id === p.siteId)) return refus("not_found");
  return (await pageOuNaissance(supabase, { ...p, carte: lue.carte })) ? { ok: true } : refus("conflict");
}

/** Le jour de la partie la plus récente de ce monde, et son année ; sans partie, le présent de l'histoire. */
export async function quand(supabase: TypedClient, worldId: string, presentYear: number): Promise<{ jour: number; annee: number }> {
  const [derniere, calendrier] = await Promise.all([getLatestSceneForWorld(supabase, worldId), getCalendar(supabase, worldId)]);
  if (!derniere) return { jour: 0, annee: presentYear };
  const { day } = derniere.scene.time;
  return { jour: day, annee: saisonDeLaSimulation(day, calendrier)?.annee ?? presentYear };
}

/** Ce que vaut une demande au palier Monde, d'après la carte telle qu'elle est ; `null` : l'endroit ne s'y prête pas. */
function retoucheDuMondeDe(d: DemandeAuMonde, p: { carte: CarteDuMonde; garde: ContreeGardee; meta: { id: string; jour: number; annee: number } }): unknown {
  const { geometrie: geo } = p.garde;
  const { world } = p.carte.map;
  const la = { geo, world };
  const nee = (cible: object, valeur?: object | null) => (valeur === null ? null : { ...p.meta, palier: "monde", op: d.op, cible, ...(valeur ? { valeur } : {}) });
  /** Une case d'un kilomètre, en point de la carte. */
  const point = (c: { i: number; j: number }) => ({ x: Math.round(((c.i + 0.5) / geo.kmPerUnit) * COORD_SCALE), y: Math.round(((c.j + 0.5) / geo.kmPerUnit) * COORD_SCALE) });
  switch (d.op) {
    case "ville-ajouter":
      return nee(d.point, villeAjoutee(la, d.point, { retouche: p.meta.id, nom: d.nom, population: d.population }));
    case "ville-retirer":
      return nee({ siteId: d.siteId }, villeRetiree(la, d.siteId));
    case "ville-deplacer":
      return nee({ siteId: d.siteId }, villeDeplacee(la, d.siteId, d.point));
    case "ville-renommer":
      return nee({ siteId: d.siteId }, { nom: d.nom, avant: world.sites.find((s) => s.id === d.siteId)?.name });
    case "lien-ajouter": {
      const distanceKm = longueurDuLien(la, d.a, d.b, d.kind);
      return nee({ a: d.a, b: d.b }, distanceKm === null ? null : { kind: d.kind, distanceKm });
    }
    case "lien-retirer":
      return nee({ a: d.a, b: d.b });
    case "lieu-ajouter": {
      const ancre = villeLaPlusProche(la, point(d.case));
      return nee(d.case, ancre && { genre: d.genre, nom: d.nom, ancre });
    }
    case "lieu-retirer":
      return nee({ lieuId: d.lieuId });
    case "lieu-renommer":
      return nee({ lieuId: d.lieuId }, { nom: d.nom });
    case "lieu-deplacer": {
      const ancre = villeLaPlusProche(la, point(d.case));
      return nee({ lieuId: d.lieuId }, ancre && { place: d.case, km: ancre.km });
    }
    case "biome-peindre":
    case "hauteur-peindre": {
      const cellules = d.cellules.filter((c) => geo.cells.water[c] === CELL_WATER.land);
      return nee({ cellules }, cellules.length === 0 ? null : d.op === "biome-peindre" ? { biome: d.biome } : { hauteur: d.hauteur });
    }
  }
}

/** Range les retouches de cette page : le bloc existant sous sa version, ou un bloc neuf, réservé au MJ. */
async function ranger(supabase: TypedClient, p: { page: string; userId: string; bloc: BlockRow | null; changer: (d: MapEditsBlockData) => Retouche[] }): Promise<{ ok: true; data: MapEditsBlockData } | Refus> {
  const avant = p.bloc ? retouchesDuBloc(p.bloc) : DEFAULT_MAP_EDITS_BLOCK_DATA;
  // Un bloc illisible ne s'écrase pas : les retouches du MJ y sont encore.
  if (!avant) return refus("conflict");
  const lu = zMapEditsBlockData.safeParse({ ...avant, edits: p.changer(avant) });
  if (!lu.success) return refus("plein");
  if (p.bloc) {
    const { bloc } = p;
    // Sans révision : la liste des retouches est déjà leur historique, et chacune se retire.
    const ecrit = await updateBlockContent(supabase, { id: bloc.id, expectedVersion: bloc.version, display: bloc.display, data: lu.data, visibilityLevel: bloc.visibility_level, visibilityScopeId: bloc.visibility_scope_id, changedBy: p.userId, sansRevision: true });
    return ecrit.ok ? { ok: true, data: lu.data } : refus(ecrit.reason);
  }
  const cree = await createBlockWithData(supabase, { entityId: p.page, blockType: "map_edits", label: "Retouches de la carte", visibilityLevel: "gm", visibilityScopeId: null, createdBy: p.userId, data: lu.data });
  return cree.ok ? { ok: true, data: lu.data } : refus("conflict");
}

const blocDeLaPage = async (supabase: TypedClient, page: string) => (await listBlocksByTypesForEntities(supabase, [page], ["map_edits"])).find((b) => b.block_type === "map_edits") ?? null;

/** Le nom d'une page suit celui de sa ville sur la carte ; `siVaut` : seulement si elle porte encore ce nom-là. */
export async function renommerLaPage(supabase: TypedClient, p: { page: string; userId: string; nom: string; siVaut?: string }): Promise<void> {
  const page = await getEntityById(supabase, p.page);
  if (!page || page.name === p.nom || (p.siVaut !== undefined && page.name !== p.siVaut)) return;
  const ecrit = await updateEntity(supabase, { id: page.id, changedBy: p.userId, expectedVersion: page.version, name: p.nom, entityKind: page.entity_kind, aliases: page.aliases, isPublic: page.is_public });
  if (!ecrit.ok) console.error("Retouches : la page n'a pas pris le nom de sa ville", p.page, ecrit.reason);
}

/** La population du bloc Ville : zéro quand le MJ retire la ville, ce qu'elle était quand il l'annule. Rend ce qu'elle valait. */
export async function peupler(supabase: TypedClient, p: { page: string; userId: string; population: number; siVaut?: number }): Promise<number | null> {
  const bloc = (await listBlocksByTypesForEntities(supabase, [p.page], ["settlement"])).find((b) => b.block_type === "settlement");
  const ville = bloc && zSettlementBlockData.safeParse(bloc.data);
  if (!bloc || !ville?.success || (p.siVaut !== undefined && ville.data.population !== p.siVaut)) return null;
  const ecrit = await updateBlockContent(supabase, { id: bloc.id, expectedVersion: bloc.version, display: bloc.display, data: { ...ville.data, population: p.population }, visibilityLevel: bloc.visibility_level, visibilityScopeId: bloc.visibility_scope_id, changedBy: p.userId });
  if (!ecrit.ok) console.error("Retouches : la population de la ville n'a pas suivi", p.page, ecrit.reason);
  return ville.data.population;
}

export const populationDeLaPage = async (supabase: TypedClient, page: string): Promise<number | undefined> => {
  const bloc = (await listBlocksByTypesForEntities(supabase, [page], ["settlement"])).find((b) => b.block_type === "settlement");
  return bloc ? zSettlementBlockData.safeParse(bloc.data).data?.population : undefined;
};

/** Ce que l'écran relit après un geste : les retouches du monde, d'où il redessine la carte sans rien redemander. */
type Ecrite = { ok: true; monde: RetoucheDuMonde[] };

/** `remplace` : la retouche orpheline que celle-ci repose ailleurs. */
export async function poserUneRetouche(supabase: TypedClient, p: Demandeur & { demande: RetoucheDemandee; remplace?: AdresseDeRetouche | undefined }): Promise<Ecrite | Refus> {
  const lue = await carteDuMj(supabase, p);
  if (!lue.ok) return lue;
  const { carte } = lue;
  const garde = await contreeDeLaCarte(supabase, carte);
  if (!garde) return refus("not_found");
  const { demande: d } = p;
  const meta = { id: randomUUID().slice(0, 13), ...(await quand(supabase, p.worldId, carte.map.world.presentYear)) };

  let page: string | null;
  let bloc: BlockRow | null;
  let retouche: Retouche;
  if (d.palier === "monde") {
    const lu = zRetoucheDuMonde.safeParse(retoucheDuMondeDe(d, { carte, garde, meta }));
    if (!lu.success) return refus("impossible");
    retouche = lu.data;
    if (retoucherLeMonde(carte.tire, [...carte.retouches.edits, lu.data]).orphelines.includes(meta.id)) return refus("impossible");
    page = carte.timelineId;
    bloc = carte.retouches.bloc;
    const sienne = "siteId" in d ? pageDeLaVille(carte, d.siteId) : null;
    if (retouche.op === "ville-retirer" && sienne) {
      const avant = await populationDeLaPage(supabase, sienne);
      if (avant) retouche = { ...retouche, valeur: { ...retouche.valeur, avant } };
    }
  } else if (d.palier === "contree") {
    const voulue = retoucheDeContreeDe(d, meta);
    const ou = "cases" in d ? d.cases[0]! : d.case;
    const siteId = await paysEtEssai(supabase, { carte, garde, retouche: voulue, ou });
    if (siteId === null) return refus("impossible");
    retouche = voulue;
    page = await pageOuNaissance(supabase, { ...p, carte, siteId });
    bloc = page === null ? null : await blocDeLaPage(supabase, page);
  } else {
    page = pageDeLaVille(carte, d.siteId);
    if (!page) return refus("sans_page");
    const ville = await villeDeLaPage(supabase, p.worldId, page);
    if (!ville) return refus("not_found");
    const voulue = retoucheDeVilleDe(d, meta);
    if (d.op === "lieu-epingler" && !ville.lieux.some((l) => l.id === d.entityId)) return refus("impossible");
    if (retoucherLePlan(ville.plan, [voulue]).orphelines.length > 0) return refus("impossible");
    retouche = voulue;
    bloc = ville.blocDesRetouches;
  }
  if (!page) return refus("conflict");

  const memePage = p.remplace && (p.remplace.siteId === null ? carte.timelineId : pageDeLaVille(carte, p.remplace.siteId)) === page;
  const ecrit = await ranger(supabase, { page, userId: p.userId, bloc, changer: (avant) => [...avant.edits.filter((e) => !memePage || e.id !== p.remplace!.id), retouche] });
  if (!ecrit.ok) return ecrit;
  if (p.remplace && !memePage) await retirerUneRetouche(supabase, { ...p, adresse: p.remplace });

  // La page de la ville suit la carte : son nom, et une ville retirée n'a plus personne.
  if (d.palier === "monde" && "siteId" in d) {
    const sienne = pageDeLaVille(carte, d.siteId);
    if (sienne && d.op === "ville-renommer") await renommerLaPage(supabase, { page: sienne, userId: p.userId, nom: d.nom });
    if (sienne && d.op === "ville-retirer") await peupler(supabase, { page: sienne, userId: p.userId, population: 0 });
  }
  return { ok: true, monde: d.palier === "monde" ? retouchesDuMonde(ecrit.data) : carte.retouches.edits };
}

/** Le pays où ranger une retouche de contrée ; `null` si l'endroit ne s'y prête pas. */
async function paysEtEssai(supabase: TypedClient, p: { carte: CarteDuMonde; garde: ContreeGardee; retouche: RetoucheDeContree; ou: { i: number; j: number } }): Promise<string | null> {
  const ici = await contreeAutour(supabase, p.carte, p.garde, p.ou);
  if (retoucherLaContree(ici.contree, [p.retouche]).orphelines.length > 0) return null;
  return paysDeLaCase(p.garde, ici.contree, p.ou);
}

export async function retirerUneRetouche(supabase: TypedClient, p: Demandeur & { adresse: AdresseDeRetouche }): Promise<Ecrite | Refus> {
  const lue = await carteDuMj(supabase, p);
  if (!lue.ok) return lue;
  const { carte } = lue;
  const { id, siteId } = p.adresse;
  const page = siteId === null ? carte.timelineId : pageDeLaVille(carte, siteId);
  if (!page) return refus("not_found");
  const bloc = siteId === null ? carte.retouches.bloc : await blocDeLaPage(supabase, page);
  const retiree = retouchesDuBloc(bloc)?.edits.find((e) => e.id === id);
  if (!retiree) return refus("not_found");
  const ecrit = await ranger(supabase, { page, userId: p.userId, bloc, changer: (avant) => avant.edits.filter((e) => e.id !== id) });
  if (!ecrit.ok) return ecrit;
  if (retiree.palier === "monde" && (retiree.op === "ville-renommer" || retiree.op === "ville-retirer")) {
    const sienne = pageDeLaVille(carte, retiree.cible.siteId);
    if (sienne && retiree.op === "ville-renommer" && retiree.valeur.avant) await renommerLaPage(supabase, { page: sienne, userId: p.userId, nom: retiree.valeur.avant, siVaut: retiree.valeur.nom });
    if (sienne && retiree.op === "ville-retirer" && retiree.valeur.avant) await peupler(supabase, { page: sienne, userId: p.userId, population: retiree.valeur.avant, siVaut: 0 });
  }
  return { ok: true, monde: siteId === null ? retouchesDuMonde(ecrit.data) : carte.retouches.edits };
}
