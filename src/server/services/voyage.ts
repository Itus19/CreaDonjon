import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { SceneState } from "@/src/core/rules/scene";
import { zGeneratedWorldBlockData, type GeneratedWorldBlockData } from "@/src/core/schemas/blocks/generatedWorld";
import { departEcrit, marcheForcee, merEcrite, moyenEcrit, repriseEcrite, rythmeEcrit } from "@/src/core/voyage/depart";
import { itineraire } from "@/src/core/voyage/itineraire";
import { phraseDepart, phraseProlongee, phrasesDuPas, RAISON_FR } from "@/src/core/voyage/phrases";
import { avancerLaRoute, ouvrirVoyage, type TronconDeVoyage, type Voyage } from "@/src/core/voyage/route";
import { lieuxNommes } from "@/src/core/worldgen/reveal";
import { listBlocksByTypeForEntities, type BlockRow } from "@/src/server/repos/blocks";
import { updateBlockContent } from "@/src/server/services/blocks";
import { createImportedEntities } from "@/src/server/services/entities";
import { lireLaCarte } from "@/src/server/services/lieuxAlentour";
import { isWorldAdmin } from "@/src/server/services/permissions";
import { creerLesPagesDesVilles } from "@/src/server/services/worldReveal";

type TypedClient = SupabaseClient<Database>;

/**
 * V3.2-225 (ADR 0139) — Ce qu'un tour fait de la route, quand le texte du
 * joueur part (« je pars pour Ostral ») ou reprend (« je reprends la
 * route ») : le moteur calcule le chemin, fait avancer le voyage jusqu'au
 * soir, à la nuit ou à l'arrivée, lance les JS de la marche forcée, et dit
 * où poser la scène ensuite (la page de la route, ou la ville d'arrivée).
 *
 * Rien ici ne vient de l'IA (règle 8). `null` : ce tour n'est pas un tour
 * de route, l'horloge suit son cours habituel.
 *
 * Coût (docs/QUOTAS.md) : seulement quand le texte part ou reprend, la
 * carte de la frise (deux lectures) et le droit de MJ ; la première
 * traversée d'un lien crée sa page et met la carte à jour (deux écritures) ;
 * une arrivée dans une ville sans page la fait naître.
 */
export interface TourDeRoute {
  /** Minutes passées en route ; `null` : le tour n'avance pas la route (un refus dit pourquoi). */
  minutes: number | null;
  /** Le voyage après ce tour ; `undefined` à l'arrivée, ou quand rien n'a commencé. */
  voyage: Voyage | undefined;
  faits: string[];
  /** Où poser la scène après le tour, si elle change de lieu. */
  lieu: string | null;
  /** Niveaux d'épuisement gagnés par la marche forcée. */
  epuisement: number;
}

const refus = (fait: string, voyage?: Voyage): TourDeRoute => ({ minutes: null, voyage, faits: [fait], lieu: null, epuisement: 0 });

const cleDeRoute = (t: TronconDeVoyage) => `${t.from < t.to ? t.from : t.to}|${t.from < t.to ? t.to : t.from}|${t.kind}`;

export async function preparerLaRoute(
  supabase: TypedClient,
  p: { scene: SceneState; text: string; worldId: string; userId: string; jetDeConstitution: () => number }
): Promise<TourDeRoute | null> {
  const { scene, text } = p;
  if (scene.activeCombatId) return null;
  const enCours = scene.voyage;
  const part = departEcrit(text);
  const forcer = marcheForcee(text);
  if (!enCours && !part) return null;
  if (enCours && !(part || forcer || repriseEcrite(text))) return null;

  const carte = await lireLaCarte(supabase, p.worldId);
  if (!carte) return enCours ? null : refus(RAISON_FR.sans_carte);
  const sites = carte.map.world.sites;
  const noms = new Map(sites.map((s) => [s.id, s.name]));

  const faits: string[] = [];
  let voyage: Voyage;
  if (enCours) {
    voyage = enCours;
  } else {
    // Le nom le plus long d'abord : « Gué-Salé » plutôt que « Gué ».
    const nommes = lieuxNommes(text, sites.map((s) => ({ siteId: s.id, name: s.name }))).sort((a, b) => b.name.length - a.name.length);
    const life = scene.life && scene.life.locationId === scene.locationId ? scene.life : undefined;
    const origine = life?.settlement.siteId;
    const destination = nommes.find((n) => n.siteId !== origine);
    if (!destination) return null; // Un départ sans lieu de la carte : la narration le raconte, l'horloge suit son cours.
    if (!origine || !noms.has(origine)) return refus(RAISON_FR.hors_carte);
    const it = itineraire(carte.map.world, origine, destination.siteId, { rythme: rythmeEcrit(text) ?? "normal", moyen: moyenEcrit(text) ?? "pied", mer: merEcrite(text) ?? false });
    if (!it.ok) return refus(RAISON_FR[it.raison]);
    voyage = ouvrirVoyage({ itineraire: it, originSiteId: origine, destinationName: destination.name, names: noms, moyen: moyenEcrit(text) ?? "pied" });
    faits.push(phraseDepart({ origine: noms.get(origine) ?? origine, voyage, itineraire: it }));
  }

  const pas = avancerLaRoute(voyage, scene.time, { forcer });
  faits.push(...phrasesDuPas(pas, noms));
  let epuisement = 0;
  for (const { heure, dd } of pas.heuresProlongees) {
    const total = p.jetDeConstitution();
    const reussi = total >= dd;
    if (!reussi) epuisement++;
    faits.push(phraseProlongee(heure, dd, total, reussi));
  }

  if (!(await isWorldAdmin(supabase, { worldId: p.worldId, userId: p.userId }))) {
    // Sans droit d'écrire le monde, aucune page ne naît : le voyage avance, la scène reste où elle est.
    return { minutes: pas.minutes, voyage: pas.arret === "arrivee" ? undefined : pas.voyage, faits, lieu: null, epuisement };
  }

  if (pas.arret === "arrivee") {
    const placee = carte.map.places.find((pl) => pl.siteId === pas.voyage.destinationSiteId)?.entity.id;
    let lieu = placee ?? null;
    if (!lieu) {
      const nes = await creerLesPagesDesVilles(supabase, { worldId: p.worldId, userId: p.userId, timelineId: carte.timelineId, block: carte.block, map: carte.map, siteIds: [pas.voyage.destinationSiteId] });
      if (nes.ok) lieu = nes.created[0]?.id ?? null;
      else console.error("Voyage : la ville d'arrivée n'a pas pu naître", p.worldId, pas.voyage.destinationSiteId, nes.reason);
    }
    return { minutes: pas.minutes, voyage: undefined, faits, lieu, epuisement };
  }

  const route = await pageDeLaRoute(supabase, { worldId: p.worldId, userId: p.userId, timelineId: carte.timelineId, block: carte.block, map: carte.map, troncon: pas.voyage.troncons[pas.voyage.index], noms });
  const troncons = pas.voyage.troncons.map((t, k) => (k === pas.voyage.index && route ? { ...t, roadEntityId: route } : t));
  return { minutes: pas.minutes, voyage: { ...pas.voyage, troncons }, faits, lieu: route, epuisement };
}

/**
 * La page d'une route de la carte, née masquée au premier passage (comme
 * les lieux alentour) ; la carte retient qu'elle existe, pour qu'une route
 * n'en reçoive jamais deux. `null` si elle ne peut pas naître.
 */
async function pageDeLaRoute(
  supabase: TypedClient,
  p: { worldId: string; userId: string; timelineId: string; block: BlockRow; map: GeneratedWorldBlockData; troncon: TronconDeVoyage; noms: ReadonlyMap<string, string> }
): Promise<string | null> {
  if (p.troncon.roadEntityId) return p.troncon.roadEntityId;
  const key = cleDeRoute(p.troncon);
  const connue = p.map.roads?.find((r) => r.key === key);
  if (connue) return connue.entity.id;

  const [a, b] = key.split("|").map((id) => p.noms.get(id) ?? id);
  const name = p.troncon.kind === "sea" ? `Traversée de ${a} à ${b}` : p.troncon.kind === "trail" ? `Sentier de ${a} à ${b}` : `Route de ${a} à ${b}`;
  const [cree] = await createImportedEntities(supabase, { worldId: p.worldId, createdBy: p.userId, items: [{ entityKind: "location", name, aliases: [] }], freshWorld: false });
  if (!cree) return null;

  let current = p.block;
  for (let attempt = 0; attempt < 3; attempt++) {
    const base = attempt === 0 ? p.map : zGeneratedWorldBlockData.parse(current.data);
    if (base.roads?.some((r) => r.key === key)) return base.roads.find((r) => r.key === key)!.entity.id;
    const next: GeneratedWorldBlockData = { ...base, roads: [...(base.roads ?? []), { key, entity: { kind: "entity", id: cree.id } }] };
    const saved = await updateBlockContent(supabase, {
      id: current.id,
      expectedVersion: current.version,
      display: current.display,
      data: next,
      visibilityLevel: current.visibility_level,
      visibilityScopeId: current.visibility_scope_id,
      changedBy: p.userId,
    });
    if (saved.ok) return cree.id;
    if (saved.reason !== "conflict") break;
    const [reread] = await listBlocksByTypeForEntities(supabase, [p.timelineId], "generated_world");
    if (!reread) break;
    current = reread;
  }
  console.error("Voyage : la carte n'a pas retenu la page de la route", p.worldId, key);
  return cree.id;
}
