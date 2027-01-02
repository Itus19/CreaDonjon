import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { TITRE_DE_LA_ROUTE, texteDeLaRoute } from "@/src/core/voyage/phrases";
import type { Relais } from "@/src/core/voyage/relais";
import type { BandeDuTroncon, Ouvrage, PassageDuTroncon, TronconDeVoyage } from "@/src/core/voyage/etat";
import { bandeDuLien } from "@/src/core/worldgen/history/sim/bandeAuPresent";
import { paieLePoste } from "@/src/core/worldgen/history/sim/coffres";
import { cranDuTrafic } from "@/src/core/worldgen/history/sim/crans";
import { decompresserInstantane, depuisInstantane } from "@/src/core/worldgen/history/sim/instantane";
import { traficDuLien } from "@/src/core/worldgen/history/sim/mesures";
import { indexerMonde, type MondeSim } from "@/src/core/worldgen/history/sim/monde";
import type { WorldSimState } from "@/src/core/worldgen/history/sim/etat";
import { passagesDe, passagesDuLien, traficAvecPassages, type Passage } from "@/src/core/worldgen/history/sim/passages";
import { religionPremiere } from "@/src/core/worldgen/history/sim/religions";
import type { AbstractWorld } from "@/src/core/worldgen/world";
import { defaultBlockDisplay } from "@/src/core/schemas/blocks/registry";
import type { GeneratedWorldBlockData } from "@/src/core/schemas/blocks/generatedWorld";
import { insertImportedBlocks } from "@/src/server/repos/worldExport";
import { createImportedEntities } from "@/src/server/services/entities";
import type { Database, Json } from "@/src/types/database";

type TypedClient = SupabaseClient<Database>;

/** Un chemin de l'autre genre que celui que l'histoire a compté (un sentier à côté de la route) ne porte qu'un quart du passage. */
const PART_DU_CHEMIN_SECONDAIRE = 0.25;
/** V4-215 — ce que la scène garde des passages d'un tronçon : assez pour les raconter, pas toute l'histoire. */
const PASSAGES_PAR_TRONCON = 12;
const ORIGINES_PAR_PASSAGE = 3;
const PEUPLES_PAR_VILLE = 3;

/**
 * V4-214 — Le passage et la garde de chaque tronçon, relus de l'instantané de
 * l'histoire que la carte garde déjà : aucune requête de plus. Les tronçons qui
 * les ont sont rendus tels quels, et rien n'est décompressé s'ils les ont tous.
 */
export async function traficDesTroncons(map: GeneratedWorldBlockData, troncons: readonly TronconDeVoyage[]): Promise<TronconDeVoyage[]> {
  if (!map.simulation || troncons.every((t) => t.trafic)) return [...troncons];
  try {
    const state = depuisInstantane(await decompresserInstantane(map.simulation));
    const monde = indexerMonde(map.world);
    const calendrier = passagesDe(map.world, monde, state);
    const dire = gensDuMonde(map.world, monde, state);
    return troncons.map((t) => {
      if (t.trafic) return t;
      const lu = traficDuLien(state, monde, t.from, t.to);
      if (!lu) return t;
      const principal = map.world.links.find((l) => (l.a === t.from && l.b === t.to) || (l.a === t.to && l.b === t.from));
      const part = principal && principal.kind !== t.kind ? PART_DU_CHEMIN_SECONDAIRE : 1;
      const ici = { ...lu, trafic: lu.trafic * part, cran: part === 1 ? lu.cran : cranDuTrafic(lu.trafic * part) };
      // V4-215 : ceux qui passent là dans l'année, avec le trafic de leur semaine ; en mer, on ne croise pas les gens à pied.
      const passages = t.kind === "sea" ? [] : passagesDuLien(calendrier, t.from, t.to).slice(0, PASSAGES_PAR_TRONCON).map((p) => dire(p, t, traficAvecPassages(ici, [p.facteur]).cran));
      // V4-216 : la bande qui tient ce lien ; `null` quand l'histoire sait qu'il n'y en a pas.
      const bande = state.bandes ? bandeDuTroncon(map.world, monde, state, t) : undefined;
      // V5-18 : un fort tient le passage entre deux pays, quand l'État de la ville la plus proche paie sa garde et qu'aucune bande n'y règne.
      const ouvrages = t.ouvrages?.map((o) => (!bande && unFortLeTient(state, monde, t, o.siteId) ? { ...o, fort: true as const } : o));
      return { ...t, ...(ouvrages ? { ouvrages } : {}), ...(bande === undefined ? {} : { bande }), trafic: { cran: ici.cran, garde: Math.min(1, Math.max(0, lu.garde)) }, ...(passages.length > 0 ? { passages } : {}) };
    });
  } catch (e) {
    // Un instantané illisible : le voyage se fait comme dans un monde sans histoire.
    console.error("Voyage : le trafic des routes n'a pas pu être relu", e);
    return [...troncons];
  }
}

function unFortLeTient(state: WorldSimState, monde: MondeSim, t: TronconDeVoyage, siteId: string): boolean {
  const maitre = (id: string) => state.politique.maitre[monde.siteIds.indexOf(id)] ?? -1;
  const e = maitre(siteId);
  const autre = maitre(siteId === t.from ? t.to : t.from);
  return e >= 0 && autre >= 0 && e !== autre && (paieLePoste(state, e, "guard") ?? (state.economie.tresor[e] ?? 0) >= 0);
}

function bandeDuTroncon(world: AbstractWorld, monde: MondeSim, state: WorldSimState, t: TronconDeVoyage): BandeDuTroncon | null {
  const b = bandeDuLien(world, monde, state, t.from, t.to, t.kind === "sea");
  return b && { id: b.id, genre: b.genre, graine: b.graine, effectif: b.effectif, chefs: b.chefs, repaire: b.repaire, ville: b.ville };
}

/** V4-215 — un passage du calendrier tel que le tronçon le garde : des noms à la place des identifiants, et les gens de ses villes de départ. */
function gensDuMonde(world: AbstractWorld, monde: MondeSim, state: WorldSimState) {
  const noms = new Map([...world.sites, ...(world.freeSites ?? [])].map((s) => [s.id, s.name]));
  const cultures = new Map(world.cultures.map((c) => [c.id, c.name]));
  const religions = state.religions;
  const foiDe = (k: number) => (religions && k >= 0 ? (religions.noms[k] ?? null) : null);
  const nbPeuples = monde.peupleIds.length;
  const origine = (id: string) => {
    const i = monde.siteIds.indexOf(id);
    const peuples = monde.peupleIds
      .map((peuple, k) => ({ nom: cultures.get(peuple) ?? peuple, part: state.population.parts[i * nbPeuples + k] ?? 0 }))
      .filter((x) => x.part > 0)
      .sort((a, b) => b.part - a.part)
      .slice(0, PEUPLES_PAR_VILLE);
    return { nom: noms.get(id) ?? id, foi: religions ? foiDe(religionPremiere(religions, i)) : null, peuples };
  };
  return (p: Passage, t: TronconDeVoyage, cran: PassageDuTroncon["cran"]): PassageDuTroncon => {
    const surLeLien = p.liens.filter((l) => (l.de === t.from && l.vers === t.to) || (l.de === t.to && l.vers === t.from));
    const foi = p.religionId ? foiDe(religions?.ids.indexOf(p.religionId) ?? -1) : null;
    return {
      genre: p.genre,
      semaines: p.semaines,
      villeId: p.ville,
      ville: noms.get(p.ville) ?? p.ville,
      vers: noms.get(surLeLien[0].vers) ?? surLeLien[0].vers,
      cran,
      ...(foi ? { foi } : {}),
      ...(p.fleau ? { fleau: p.fleau } : {}),
      origines: [...new Set(surLeLien.flatMap((l) => l.origines))].slice(0, ORIGINES_PAR_PASSAGE).map(origine),
    };
  };
}

/** La page d'une route telle que le personnage la découvre : une phrase sur son passage, qui ne se met pas à jour toute seule. */
export async function decrireLaRoute(supabase: TypedClient, p: { entityId: string; userId: string; troncon: TronconDeVoyage }): Promise<void> {
  const texte = texteDeLaRoute(p.troncon);
  if (texte === null) return;
  await insertImportedBlocks(supabase, [
    {
      entityId: p.entityId,
      blockType: "text",
      display: defaultBlockDisplay("text", TITRE_DE_LA_ROUTE) as unknown as Json,
      data: { __v: 1, dropCap: false, segments: [{ id: "route-1", blockType: "paragraph", visibility: { level: "public", scopeId: null }, align: "left", content: [{ t: "text", v: texte }] }] },
      displayOrder: 0,
      visibilityLevel: "public",
      createdBy: p.userId,
    },
  ]);
}

/** V5-18 — la page d'un col, d'un gué ou d'un pont, née masquée quand le personnage le passe pour la première fois. */
export async function pageDeLOuvrage(supabase: TypedClient, p: { worldId: string; userId: string; nom: string; genre: Ouvrage["genre"]; route: string }): Promise<string | null> {
  const [cree] = await createImportedEntities(supabase, { worldId: p.worldId, createdBy: p.userId, items: [{ entityKind: "location", name: p.nom, aliases: [] }], freshWorld: false });
  if (!cree) return null;
  await insertImportedBlocks(supabase, [
    {
      entityId: cree.id,
      blockType: "infobox",
      display: defaultBlockDisplay("infobox", "Encadré") as unknown as Json,
      data: { __v: 1, entries: [{ label: "Type", value: { col: "Col", gue: "Gué", pont: "Pont" }[p.genre] }, { label: "Route", value: p.route }] },
      displayOrder: 0,
      visibilityLevel: "public",
      createdBy: p.userId,
    },
  ]);
  return cree.id;
}

/**
 * La page d'un relais, née masquée quand le personnage s'y arrête. Son nom et
 * son encadré disent une auberge de hameau : la vie du lieu (l'aubergiste, les
 * gens de passage, la carte) s'en déduit comme pour toute auberge.
 */
export async function pageDuRelais(supabase: TypedClient, p: { worldId: string; userId: string; relais: Relais; route: string }): Promise<string | null> {
  const [cree] = await createImportedEntities(supabase, { worldId: p.worldId, createdBy: p.userId, items: [{ entityKind: "location", name: p.relais.nom, aliases: [] }], freshWorld: false });
  if (!cree) return null;
  await insertImportedBlocks(supabase, [
    {
      entityId: cree.id,
      blockType: "infobox",
      display: defaultBlockDisplay("infobox", "Encadré") as unknown as Json,
      data: { __v: 1, entries: [{ label: "Type", value: "Auberge" }, { label: "Zone", value: "Hameau" }, { label: "Population", value: "60" }, { label: "Route", value: p.route }] },
      displayOrder: 0,
      visibilityLevel: "public",
      createdBy: p.userId,
    },
  ]);
  return cree.id;
}
