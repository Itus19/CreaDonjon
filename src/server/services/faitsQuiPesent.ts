import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { CalendarConfig } from "@/src/core/calendar/types";
import { yearLength } from "@/src/core/calendar/sortKey";
import { lifeDatesFromCharacter } from "@/src/core/genealogy/lifeDates";
import { contagionDuSrd } from "@/src/core/rules/afflictions";
import type { ActiveDurableEffect } from "@/src/core/rules/durableEffects";
import { argentDuTour, faitDuFleau, faitDUneMort, faitsDesChocs, faitsDesHautsFaits, faitsDuTour, lireDestructionDeReserves, lireGesteDeContestation, victimesTuees } from "@/src/core/rules/faitsDuTour";
import { anneeDuJourDeJeu, saisonDeLaSimulation, villeDeLaScene, type SceneState } from "@/src/core/rules/scene";
import type { GeneratedWorldBlockData } from "@/src/core/schemas/blocks/generatedWorld";
import type { TimelineEntry } from "@/src/core/schemas/blocks/timeline";
import { regnesDeLaFrise } from "@/src/core/worldgen/history/apres";
import { cumuler, faitsEnAttente, type FaitQuiPese, type RangDeNotable } from "@/src/core/worldgen/history/sim/faits";
import { zRegimeBlockData } from "@/src/core/worldgen/regime";
import { listBlocksByTypeForEntities, type BlockRow } from "@/src/server/repos/blocks";
import { listEntitiesByIds } from "@/src/server/repos/entities";
import { listPcDeedsSince } from "@/src/server/repos/pcDeeds";
import { listNotablePostsOf, listRelationsOfTypesFromSources, listRelationsOfTypesToTargets } from "@/src/server/repos/relations";
import { effetsDesPorteurs } from "@/src/server/services/afflictionsEnBase";
import { getCalendar } from "@/src/server/services/worlds";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-220 (specs/histoire-du-monde.md §13.8, ADR 0182 points 3 et 4) — ce qui
 * s'est passé en jeu et que l'histoire doit savoir. Deux moments :
 *
 * 1. **Pendant le tour** (`noterLesFaitsDuTour`) : l'argent, les greniers et
 *    la maladie portée s'écrivent dans la scène (`faitsQuiPesent`), donc
 *    « Annuler ce tour » les reprend. Rien à lire si le tour n'a rien fait de
 *    tel ; sinon le calendrier.
 * 2. **Au pas annuel** (`rassemblerLesFaits`) : à ceux de la scène s'ajoutent
 *    les faits que la base garde déjà — les hauts faits de l'année, les morts
 *    de ceux qui comptent, les chocs du régime des villes.
 *
 * Aucun fait ne part vers l'écran : la liste vit dans l'état de scène, côté
 * serveur, et la frise dit le reste.
 */

const LIENS_DE_POSTE: Readonly<Record<string, RangDeNotable>> = { leads: "souverain", serves: "poste" };

/** Note les faits du tour qui vient de se jouer, à la date où il s'est joué. Rend la scène et ce que le récit doit savoir. */
export async function noterLesFaitsDuTour(
  supabase: TypedClient,
  p: { worldId: string; campaignId: string; entityId: string; entityName: string; scene: SceneState; jourDuTour: number; phrase: string; detail: Record<string, unknown>; effets: readonly ActiveDurableEffect[] }
): Promise<{ scene: SceneState; phrases: string[] }> {
  const rien = { scene: p.scene, phrases: [] };
  const siteId = villeDeLaScene(p.scene);
  if (!siteId || !p.scene.life) return rien;
  const politique = p.scene.life.settlement.history_present?.politics;
  // La maladie prend en ville quand le personnage y passe la nuit, pas à chaque tour.
  const malade = p.scene.time.day !== p.jourDuTour && p.effets.some((e) => e.affliction?.famille === "contagion" && !e.affliction.dormante);
  if (!malade && argentDuTour(p.detail) === 0 && lireDestructionDeReserves(p.phrase) === null && !(politique?.contests && lireGesteDeContestation(p.phrase))) return rien;

  const quand = saisonDeLaSimulation(p.jourDuTour, await getCalendar(supabase, p.worldId));
  if (!quand) return rien;
  const ville = { siteId, population: p.scene.life.settlement.population, ...(politique ? { politique } : {}) };
  const { faits, phrases } = faitsDuTour({ quand, ville, phrase: p.phrase, detail: p.detail });
  if (malade) {
    // Un mal que le personnage ne connaît pas est masqué dans ses effets : son vrai nom se relit côté serveur.
    const vrais = await effetsDesPorteurs(supabase, p.campaignId, [{ cle: p.entityId, nom: p.entityName, entityId: p.entityId, participant: null, estPj: true }]);
    const contagions = vrais.flatMap((e) => (e.affliction?.famille === "contagion" && !e.affliction.dormante ? (contagionDuSrd(e.affliction.cle) ?? []) : []));
    const fleau = faitDuFleau({ quand, ville, contagions });
    if (fleau) faits.push(fleau);
  }
  if (faits.length === 0) return rien;
  // Une année de marge : le monde peut vivre l'année passée en retard, jamais celle d'avant.
  const garde = faitsEnAttente(p.scene.faitsQuiPesent ?? [], quand.annee - 2);
  return { scene: { ...p.scene, faitsQuiPesent: faits.reduce(cumuler, garde) }, phrases };
}

/**
 * Les faits que le monde n'a pas encore vécus, au moment où des années passent.
 * Coût (docs/QUOTAS.md), une fois par année de jeu : trois lectures (hauts
 * faits, liens des États, fiches de qui les mène ou les sert) ; une
 * de plus par haut fait hors de la page d'une ville, trois quand le personnage
 * a tué quelqu'un dans l'année.
 */
export async function rassemblerLesFaits(
  supabase: TypedClient,
  p: { campaignId: string; worldId: string; scene: SceneState; calendrier: CalendarConfig; generated: GeneratedWorldBlockData; entries: readonly TimelineEntry[]; regimes: readonly BlockRow[]; derniereAnnee: number; jusquA: number }
): Promise<FaitQuiPese[]> {
  const g = p.generated;
  const anneeDe = (jour: number) => anneeDuJourDeJeu(jour, p.calendrier);
  const aVivre = (annee: number | null | undefined): annee is number => typeof annee === "number" && annee > p.derniereAnnee && annee < p.jusquA;
  const quandDe = (heure: number) => {
    const quand = saisonDeLaSimulation(Math.floor(heure / 24), p.calendrier);
    return quand && aVivre(quand.annee) ? quand : null;
  };
  let faits = faitsEnAttente(p.scene.faitsQuiPesent ?? [], p.derniereAnnee);
  const ajouter = (f: FaitQuiPese) => {
    faits = cumuler(faits, f);
  };

  // 1. Les chocs que la vie du monde a donnés aux villes, dans leur régime.
  const villeDeLaPage = new Map(g.places.map((pl) => [pl.entity.id, pl.siteId]));
  for (const b of p.regimes) {
    const siteId = villeDeLaPage.get(b.entity_id);
    const regime = zRegimeBlockData.safeParse(b.data);
    if (!siteId || !regime.success || !regime.data.shocks) continue;
    const annees = new Set(regime.data.shocks.map((s) => anneeDe(s.week * 7 + 1)).filter(aVivre));
    for (const annee of annees) for (const f of faitsDesChocs(regime.data, siteId, { annee, saison: 3 }, (w) => anneeDe(w * 7 + 1))) ajouter(f);
  }

  // 2. Les hauts faits, et qui mène ou sert les États de la carte.
  const longueur = yearLength(p.calendrier) || 365;
  const premierJour = p.scene.time.day - longueur * Math.max(1, (anneeDe(p.scene.time.day) ?? p.jusquA) - p.derniereAnnee);
  const etatDeLaFaction = new Map(g.factions.map((f) => [f.entity.id, f.stateId]));
  const [hauts, postes] = await Promise.all([
    listPcDeedsSince(supabase, { campaignId: p.campaignId, fromHour: Math.max(0, premierJour - 1) * 24 }),
    listRelationsOfTypesToTargets(supabase, { worldId: p.worldId, relationTypes: Object.keys(LIENS_DE_POSTE), targetIds: [...etatDeLaFaction.keys()] }),
  ]);
  const vrais = hauts.filter((h) => h.isTrue);
  // Un haut fait arrive dans une auberge : la ville dont elle fait partie le retient.
  const lieux = [...new Set(vrais.flatMap((h) => (h.placeEntityId && !villeDeLaPage.has(h.placeEntityId) && quandDe(h.occurredHour) ? [h.placeEntityId] : [])))];
  const parents = await listRelationsOfTypesFromSources(supabase, { worldId: p.worldId, relationTypes: ["part_of"], sourceIds: lieux });
  const villeDuLieu = (lieu: string | null) => (lieu === null ? null : (villeDeLaPage.get(lieu) ?? parents.flatMap((l) => (l.source_entity_id === lieu ? (villeDeLaPage.get(l.target_entity_id) ?? []) : []))[0] ?? null));
  const parAnnee = new Map<number, { quand: { annee: number; saison: number }; hauts: Parameters<typeof faitsDesHautsFaits>[0][number][] }>();
  for (const h of vrais) {
    const quand = quandDe(h.occurredHour);
    if (!quand) continue;
    const annee = parAnnee.get(quand.annee) ?? { quand, hauts: [] };
    annee.hauts.push({ id: h.id, kind: h.kind, gravity: h.gravity, witnesses: h.witnessIds.length + h.anonymousWitnesses, summary: h.summary, ville: villeDuLieu(h.placeEntityId) });
    parAnnee.set(quand.annee, annee);
  }
  for (const a of parAnnee.values()) for (const f of faitsDesHautsFaits(a.hauts, a.quand)) ajouter(f);

  // 3. Les morts de ceux qui comptent. Le lien le plus haut l'emporte (mener avant servir).
  const role = new Map<string, { etat: string; rang: RangDeNotable }>();
  for (const l of postes) {
    const rang = LIENS_DE_POSTE[l.relation_type];
    const etat = etatDeLaFaction.get(l.target_entity_id);
    if (rang && etat && (rang === "souverain" || !role.has(l.source_entity_id))) role.set(l.source_entity_id, { etat, rang });
  }
  const tues = victimesTuees(vrais).filter((h) => quandDe(h.occurredHour) !== null);
  const victimes = tues.map((h) => h.victimEntityId!);
  const souverains = [...role].filter(([, r]) => r.rang === "souverain").map(([id]) => id);
  const [fiches, notables, enfants] = await Promise.all([
    listBlocksByTypeForEntities(supabase, [...role.keys()], "character"),
    listNotablePostsOf(supabase, { worldId: p.worldId, personIds: victimes }),
    victimes.length === 0 ? [] : listRelationsOfTypesFromSources(supabase, { worldId: p.worldId, relationTypes: ["parent_of"], sourceIds: souverains }),
  ]);
  const morts = fiches.flatMap((b) => {
    const mort = lifeDatesFromCharacter(b.data).death;
    return mort && aVivre(mort.year) && !victimes.includes(b.entity_id) ? [{ id: b.entity_id, annee: mort.year }] : [];
  });
  const noms = new Map((await listEntitiesByIds(supabase, [...victimes, ...morts.map((m) => m.id)])).map((e) => [e.id, e.name]));
  for (const m of morts) {
    const r = role.get(m.id)!;
    ajouter(faitDUneMort({ quand: { annee: m.annee, saison: 3 }, victimId: m.id, nom: noms.get(m.id) ?? "quelqu'un", rang: r.rang, etat: r.etat, parLePersonnage: false }));
  }
  if (tues.length === 0) return faits;

  // Un souverain n'a souvent que son nom, écrit dans la frise à son avènement.
  const regnes = Object.values(regnesDeLaFrise(p.entries, g.world.states.map((s) => ({ id: s.id, name: s.name })))).filter((r) => r.name !== null);
  for (const h of tues) {
    const id = h.victimEntityId!;
    const nom = noms.get(id);
    if (!nom) continue;
    const regne = regnes.find((r) => r.name === nom);
    const parent = enfants.find((e) => e.target_entity_id === id);
    const villePage = notables.find((n) => n.source_entity_id === id)?.target_entity_id;
    const ville = villePage ? villeDeLaPage.get(villePage) : undefined;
    const compte = regne ? { etat: regne.stateId, rang: "souverain" as const } : role.get(id)?.rang === "souverain" ? role.get(id)! : parent ? { etat: role.get(parent.source_entity_id)!.etat, rang: "heritier" as const } : role.get(id);
    if (!compte && !ville) continue;
    ajouter(faitDUneMort({ quand: quandDe(h.occurredHour)!, victimId: id, nom, rang: compte?.rang ?? "poste", ...(compte ? { etat: compte.etat } : {}), ...(ville ? { ville } : {}), parLePersonnage: true }));
  }
  return faits;
}

/** Les États dont le souverain est mort en jeu, et l'année : la frise des règnes doit le savoir comme la simulation. */
export function souverainsMorts(faits: readonly FaitQuiPese[]): Map<string, number> {
  return new Map(faits.flatMap((f) => (f.genre === "mort_de_notable" && f.rang === "souverain" && f.etat ? [[f.etat, f.annee] as const] : [])));
}
