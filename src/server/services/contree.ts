import "server-only";
import { cleParCote } from "@/lib/supabase/cote";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import type { MapGeometryBlockData } from "@/src/core/schemas/blocks/mapGeometry";
import { defaultBlockDisplay } from "@/src/core/schemas/blocks/registry";
import type { SettlementBlockData } from "@/src/core/schemas/blocks/settlement";
import type { CampagneDuVoyage } from "@/src/core/voyage/etat";
import { retouchesDeContree, type RetoucheDeContree } from "@/src/core/schemas/blocks/mapEdits";
import { rangDe } from "@/src/core/worldgen/contree/cadre";
import { retoucherLaContree, type ContreeRetouchee } from "@/src/core/worldgen/retouches/contree";
import { cellulesDeLaFenetre, fenetreAutour } from "@/src/core/worldgen/contree/fenetre";
import { assembler, avecLesHabitatsNotes, type Contree } from "@/src/core/worldgen/contree/assemblage";
import { campagneDuDepart, contreeDuDepart, lireLHabitat } from "@/src/core/worldgen/contree/campagne";
import { tirerLaCellule, type TirageDeCellule } from "@/src/core/worldgen/contree/cellule";
import type { Habitat } from "@/src/core/worldgen/contree/habitats";
import { siteDeLHabitat } from "@/src/core/worldgen/contree/siteDeLaVille";
import { retoucherLaGeometrie } from "@/src/core/worldgen/retouches/monde";
import { indexerLaContree, type MondeDeLaContree } from "@/src/core/worldgen/contree/monde";
import { nomDeLHabitat } from "@/src/core/worldgen/contree/noms";
import { languesDuMonde } from "@/src/core/worldgen/langue";
import { lieuxNommes } from "@/src/core/worldgen/reveal";
import { deriveSeed } from "@/src/core/worldgen/seed";
import { insertImportedBlocks, insertImportedRelations } from "@/src/server/repos/worldExport";
import { listBlocksByTypesForEntities } from "@/src/server/repos/blocks";
import { avecSesChemins } from "@/src/core/worldgen/cheminsDeLaCarte";
import { lireLaGeometrie, retenirSurLaCarte, retouchesDuBloc, type CarteDuMonde } from "@/src/server/services/carteDuMonde";
import { createImportedEntities } from "@/src/server/services/entities";

type TypedClient = SupabaseClient<Database>;

/**
 * V5-11 (ADR 0222, specs/generation-du-monde.md §12.3) — la contrée côté
 * serveur : la géométrie lue une fois, son index et les cellules tirées, gardés
 * en mémoire de l'instance, jamais en base (règle 16).
 *
 * Coût (docs/QUOTAS.md) : une lecture d'environ 470 ko à froid ; rien tant que
 * la carte n'a pas changé de version. Jamais à chaque tour : seuls un départ et
 * l'ouverture de la carte passent ici.
 *
 * Sécurité : l'appelant a déjà lu la carte sous sa RLS (`CarteDuMonde`, un bloc
 * du MJ) ; la clé vient d'elle, donc qui ne peut pas la lire n'arrive jamais ici.
 */
export interface ContreeGardee {
  geometrie: MapGeometryBlockData;
  monde: MondeDeLaContree;
  /** Une cellule tirée, gardée le temps de la session. */
  tirer(numero: number): TirageDeCellule;
  /** Le nom d'un village ou d'un hameau de cette cellule. */
  nommer(h: Pick<Habitat, "id">, siteId: string | null): string;
}

const CARTES_GARDEES = 2;
const CELLULES_GARDEES = 24;
const gardees = new Map<string, Promise<ContreeGardee | null>>();

export async function contreeDeLaCarte(supabase: TypedClient, carte: CarteDuMonde): Promise<ContreeGardee | null> {
  // V5-14 : une retouche du monde change la carte sans changer le bloc du tirage.
  const cle = cleParCote(supabase, `${carte.block.id}:${carte.block.version}:${carte.retouches.bloc?.version ?? 0}`);
  const deja = gardees.get(cle);
  if (deja) return deja;
  const calcul = preparer(supabase, carte);
  gardees.set(cle, calcul);
  // Une lecture ratée ne se garde pas : la prochaine réessaie. Une carte sans géométrie, si (V5-13) : seul un import la lui donnerait, et il change sa version.
  calcul.catch(() => gardees.delete(cle));
  for (const ancienne of gardees.keys()) {
    if (gardees.size <= CARTES_GARDEES) break;
    gardees.delete(ancienne);
  }
  return calcul;
}

async function preparer(supabase: TypedClient, carte: CarteDuMonde): Promise<ContreeGardee | null> {
  const tiree = await lireLaGeometrie(supabase, carte.timelineId);
  if (!tiree) return null;
  const { geometrie } = retoucherLaGeometrie(avecSesChemins(tiree, carte.tire.world), carte.tire.world, carte.retouches.edits);
  const { world } = carte.map;
  // L'index ne sert qu'à qui regarde la contrée : un simple départ entre deux villes ne le calcule pas.
  let index: MondeDeLaContree | null = null;
  const monde = () => (index ??= indexerLaContree(geometrie, { seed: world.seed, sites: world.sites, links: world.travelLinks ?? world.links }, { geo: avecSesChemins(tiree, carte.tire.world, true), sites: carte.tire.world.sites }));
  let langues: ReturnType<typeof languesDuMonde> | null = null;
  const tirees = new Map<number, TirageDeCellule>();
  const cultures = new Map(world.sites.map((s) => [s.id, s.cultureId]));
  return {
    geometrie,
    get monde() {
      return monde();
    },
    tirer: (numero) => {
      const deja = tirees.get(numero);
      const t = deja ?? tirerLaCellule(monde(), numero);
      // La dernière demandée passe en queue : la plus ancienne s'oublie la première.
      tirees.delete(numero);
      tirees.set(numero, t);
      for (const ancienne of tirees.keys()) {
        if (tirees.size <= CELLULES_GARDEES) break;
        tirees.delete(ancienne);
      }
      return t;
    },
    nommer: (h, siteId) => {
      langues ??= languesDuMonde(world);
      const culture = siteId === null ? null : (cultures.get(siteId) ?? null);
      return nomDeLHabitat(world.seed, h, culture === null ? undefined : langues.get(culture));
    },
  };
}

/** Une retouche, et la ville sur la page de laquelle elle est rangée (`null` : la fiche de la frise). */
export interface RetoucheRangee<R> {
  siteId: string | null;
  retouche: R;
}

/** Le pays de chaque case d'une contrée ; `null` : de l'eau, ou un monde sans ville placée. */
export const paysDeLaCase = (garde: ContreeGardee, contree: Contree, c: { i: number; j: number }): string | null => {
  const n = contree.cellule[rangDe(contree.cadre, c.i, c.j)] ?? -1;
  return n < 0 ? null : garde.monde.cellules[n]!.pays;
};

/**
 * V5-14 — la contrée tirée, les villages qui ont leur page, puis les retouches du MJ, rangées sur la page de la ville
 * de chaque pays de la fenêtre. Coût : une lecture des seuls blocs de retouches de ces pages. La RLS les réserve au MJ ;
 * en solo, la personne qui joue l'est de son monde, et la vue filtrée ne lui en dit que ce qu'elle connaît.
 */
export async function contreeTelleQuelle(supabase: TypedClient, carte: CarteDuMonde, garde: ContreeGardee, tiree: Contree): Promise<ContreeRetouchee & { retouches: RetoucheRangee<RetoucheDeContree>[] }> {
  const contree = avecLesHabitatsNotes(tiree, habitatsDesPages(carte));
  const pays = new Set([...new Set(contree.cellule)].flatMap((n) => (n < 0 ? [] : (garde.monde.cellules[n]!.pays ?? []))));
  const pages = new Map(carte.map.places.filter((p) => pays.has(p.siteId)).map((p) => [p.entity.id, p.siteId]));
  const blocs = pages.size === 0 ? [] : (await listBlocksByTypesForEntities(supabase, [...pages.keys()], ["map_edits"])).filter((b) => b.block_type === "map_edits");
  const retouches = blocs.flatMap((b) => retouchesDeContree(retouchesDuBloc(b)).map((retouche) => ({ siteId: pages.get(b.entity_id)!, retouche })));
  return { ...retoucherLaContree(contree, retouches.map((r) => r.retouche)), retouches };
}

/** V5-14 — la contrée autour d'une case, telle qu'elle est. */
export function contreeAutour(supabase: TypedClient, carte: CarteDuMonde, garde: ContreeGardee, c: { i: number; j: number }) {
  const cadre = fenetreAutour({ x: c.i, y: c.j });
  return contreeTelleQuelle(supabase, carte, garde, assembler(cadre, cellulesDeLaFenetre(garde.monde, cadre).map(garde.tirer)));
}

/** Les villages et les hameaux qui ont leur page, à la case que leur identifiant note. */
export function habitatsDesPages(carte: CarteDuMonde): Habitat[] {
  return (carte.map.placePages ?? []).flatMap((x) => {
    const h = lireLHabitat(x.placeId);
    return h ? [{ id: x.placeId, ...h, population: h.genre === "village" ? 200 : 40, metier: "labour" as const }] : [];
  });
}

/**
 * Le village ou le hameau que nomme un départ, et les chemins qui y mènent ;
 * `vers` : `null` quand on ne fait que repartir d'un habitat. `null` : aucun
 * habitat dans ce départ, ou une carte sans géométrie.
 */
export async function campagneNommee(supabase: TypedClient, p: { carte: CarteDuMonde; origine: string; texte: string; destinationConnue: boolean }): Promise<{ campagne: CampagneDuVoyage; vers: string | null } | null> {
  const garde = await contreeDeLaCarte(supabase, p.carte);
  if (!garde) return null;
  const tiree = contreeDuDepart(garde.monde, p.origine, garde.tirer);
  if (!tiree) return null;
  const { contree } = await contreeTelleQuelle(supabase, p.carte, garde, tiree);
  const paysDe = (h: Pick<Habitat, "i" | "j">) => paysDeLaCase(garde, contree, h);
  const noms = new Map(contree.habitats.map((h) => [h.id, garde.nommer(h, paysDe(h))]));
  let vers: string | null = null;
  if (!p.destinationConnue) {
    const milieu = { i: contree.cadre.i0 + contree.cadre.l / 2, j: contree.cadre.j0 + contree.cadre.h / 2 };
    const loin = (id: string) => {
      const h = contree.habitats.find((x) => x.id === id)!;
      return Math.hypot(h.i - milieu.i, h.j - milieu.j);
    };
    // Le nom le plus long d'abord, puis le plus proche : deux hameaux peuvent porter le même.
    const nommes = lieuxNommes(p.texte, contree.habitats.filter((h) => h.id !== p.origine).map((h) => ({ siteId: h.id, name: noms.get(h.id)! })));
    vers = nommes.sort((a, b) => b.name.length - a.name.length || loin(a.siteId) - loin(b.siteId))[0]?.siteId ?? null;
  }
  const campagne = campagneDuDepart(garde.monde, contree, { origine: p.origine, vers, nommer: (h) => noms.get(h.id) ?? h.id });
  return campagne && { campagne, vers };
}

/** Ce que vaut un métier de campagne au bloc Ville d'un hameau : le nom que `metiersDe` lui donne. */
const METIER_AU_BLOC = { labour: "paysan·ne", elevage: "éleveur·euse", peche: "pêcheur·euse", mine: "mineur·euse", bois: "bûcheron·ne", carriere: "carrier·ère" } as const;

/**
 * La page d'un village ou d'un hameau où l'on arrive : celle qui existe, sinon
 * elle naît, masquée, avec son bloc Ville réservé au MJ, et rejoint l'État de
 * sa ville. La carte la retient sous son identifiant, qui dit sa case : sa
 * place ne bougera plus (ADR 0222, point 5).
 */
export async function pageDeLHabitat(supabase: TypedClient, p: { worldId: string; userId: string; carte: CarteDuMonde; lieu: CampagneDuVoyage["lieux"][number] }): Promise<string | null> {
  const { map } = p.carte;
  const connue = map.placePages?.find((x) => x.placeId === p.lieu.id);
  if (connue) return connue.entity.id;
  const ville = map.world.sites.find((s) => s.id === p.lieu.siteId);
  if (!ville) return null;
  const garde = await contreeDeLaCarte(supabase, p.carte);
  const tiree = garde && contreeDuDepart(garde.monde, p.lieu.id, garde.tirer);
  const contree = garde && tiree ? (await contreeTelleQuelle(supabase, p.carte, garde, tiree)).contree : null;
  const habitat = contree?.habitats.find((h) => h.id === p.lieu.id);
  const [cree] = await createImportedEntities(supabase, { worldId: p.worldId, createdBy: p.userId, items: [{ entityKind: "location", name: p.lieu.name, aliases: [] }], freshWorld: false });
  if (!cree) return null;
  const { settlement } = ville;
  const data: SettlementBlockData = {
    __v: 1,
    seed: deriveSeed(map.world.seed, "contree", "habitat", p.lieu.id),
    population: p.lieu.population,
    zone: "bourg",
    wealth: "modeste",
    biome: settlement.biome,
    ...(settlement.climate ? { climate: settlement.climate } : {}),
    peoples: settlement.peoples,
    ...(contree && habitat ? { site: siteDeLHabitat(contree, habitat) } : {}),
    trades: [{ key: METIER_AU_BLOC[habitat?.metier ?? "labour"], share: 70 }, { key: "artisan·e", share: 10 }],
  };
  await insertImportedBlocks(supabase, [{ entityId: cree.id, blockType: "settlement", display: defaultBlockDisplay("settlement", p.lieu.id.startsWith("village") ? "Village" : "Hameau") as unknown as Json, data: data as unknown as Json, displayOrder: 0, visibilityLevel: "gm", createdBy: p.userId }]);
  const etat = map.factions.find((f) => f.stateId === ville.stateId)?.entity.id;
  if (etat) await insertImportedRelations(supabase, [{ worldId: p.worldId, sourceEntityId: cree.id, targetEntityId: etat, relationType: "part_of", visibilityLevel: "gm", createdBy: p.userId }]);
  let ne = cree.id;
  const retenue = await retenirSurLaCarte(supabase, {
    carte: p.carte,
    userId: p.userId,
    deja: (base) => {
      const deja = base.placePages?.find((x) => x.placeId === p.lieu.id);
      if (deja) ne = deja.entity.id;
      return deja !== undefined;
    },
    changer: (base) => ({ ...base, placePages: [...(base.placePages ?? []), { placeId: p.lieu.id, entity: { kind: "entity", id: cree.id } }] }),
  });
  if (!retenue) console.error("Voyage : la carte n'a pas retenu la page d'un hameau", p.worldId, p.lieu.id);
  return ne;
}
