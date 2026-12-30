import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { npcAddressedBy } from "@/src/core/ai/npcAddressed";
import { ageFromCharacter } from "@/src/core/genealogy/lifeDates";
import type { Manque } from "@/src/core/intrigues/manque";
import { gendersFromPronounSets, penchantsOf } from "@/src/core/psyche/orientation";
import { sceneCalendarDate, type SceneState } from "@/src/core/rules/scene";
import { amitieDansLaScene, personneIntime, type FicheIntime } from "@/src/core/rules/sceneLife";
import { presentsIci } from "@/src/core/rules/scenePresence";
import { zPronouns } from "@/src/core/rules/pronouns";
import { zPersonalityBlockData } from "@/src/core/schemas/blocks/personality";
import { aisanceApparente } from "@/src/core/worldgen/condition";
import { demandeEnMariage, demandeLesUsages, faitDeLaDemande, lienDeLaReponse, repondreALaDemande, usagesAppris } from "@/src/core/worldgen/demandeEnMariage";
import { CLES_DES_USAGES, facetteDeLUsage, phrasesDesUsages, usagesConnus, usagesDeLIntime, type Usage, type UsagesDeLIntime } from "@/src/core/worldgen/intime";
import { phraseDesFois } from "@/src/core/worldgen/lieuxDeCulte";
import { estAdulteDIntimite, maturiteParDefaut, situationIntimeDe } from "@/src/core/worldgen/intimeEnVille";
import { listBlocksByTypesForEntities } from "@/src/server/repos/blocks";
import { listEntitiesByIds } from "@/src/server/repos/entities";
import { listAttitudesTowardTarget } from "@/src/server/repos/psyche";
import { insertRelation, listUnionsOf } from "@/src/server/repos/relations";
import { releveDuTour } from "@/src/server/services/effetsDIntrigue";
import { revealFacets } from "@/src/server/services/facetDiscoveries";
import { serverRng } from "@/src/server/services/rng";
import { getCalendar } from "@/src/server/services/worlds";
import { getSessionEventById } from "@/src/server/repos/sessions";
import type { Database } from "@/src/types/database";

type TypedClient = SupabaseClient<Database>;
type Bloc = { entity_id: string; block_type: string; data: unknown };
type LienEcrit = { source_entity_id: string; target_entity_id: string; relation_type: string };

/** V4-49 (specs/histoire-du-monde.md §29) — l'intime dans une partie. */

/** Avec qui cette personne est unie, d'après le wiki ; un mariage l'emporte sur un couple. */
function unionDe(id: string, liens: readonly LienEcrit[]): { avec: string; type: "married" | "couple" } | null {
  const siens = liens.filter((l) => l.source_entity_id === id || l.target_entity_id === id).sort((a, b) => (a.relation_type === b.relation_type ? 0 : a.relation_type === "married_to" ? -1 : 1));
  const l = siens[0];
  return l ? { avec: l.source_entity_id === id ? l.target_entity_id : l.source_entity_id, type: l.relation_type === "married_to" ? "married" : "couple" } : null;
}

const pronomsDe = (id: string, blocs: readonly Bloc[]): readonly string[] => {
  const lu = zPronouns.safeParse((blocs.find((b) => b.entity_id === id && b.block_type === "character")?.data as { pronouns?: unknown } | null)?.pronouns);
  return lu.success ? lu.data.sets : [];
};

/** Ce que les fiches des présents disent de leur intimité ; rien n'est lu ici. Un bloc illisible est tenu pour absent. */
export function fichesIntimes(gens: readonly { entityId: string; age: number | null }[], blocs: readonly Bloc[], liens: readonly LienEcrit[], manque: ReadonlyMap<string, Manque>): FicheIntime[] {
  return gens.map(({ entityId, age }) => {
    const bloc = blocs.find((b) => b.entity_id === entityId && b.block_type === "personality");
    const fiche = bloc ? zPersonalityBlockData.safeParse(bloc.data).data : undefined;
    const orientation = fiche?.intimacy?.orientation ?? null;
    return {
      entityId,
      age,
      archetype: fiche?.routine ?? null,
      penchants: penchantsOf(entityId, orientation, pronomsDe(entityId, blocs)),
      style: orientation?.relational.style ?? null,
      unionEcrite: unionDe(entityId, liens)?.type ?? null,
      ...(manque.get(entityId)?.amourCache ? { amourCache: true } : {}),
    };
  });
}

interface TourIntime {
  campaignId: string;
  worldId: string;
  pcEntityId: string;
  pcName: string;
  callerId: string;
  sessionEventId: string | null;
  scene: SceneState;
  texte: string;
}

/** La ville où la scène se tient et ses usages ; `null` en route, ou dans un monde plus ancien. */
function usagesDuLieu(scene: SceneState): { cityId: string; usages: UsagesDeLIntime } | null {
  const { life } = scene;
  if (!life?.cityId || life.locationId !== scene.locationId) return null;
  const usages = usagesDeLIntime(life.settlement.history_present);
  return usages === null ? null : { cityId: life.cityId, usages };
}

async function apprendre(supabase: TypedClient, p: TourIntime, cityId: string, usages: readonly Usage[]): Promise<Usage[]> {
  if (usages.length === 0) return [];
  try {
    const { revealed } = await revealFacets(supabase, { campaignId: p.campaignId, entityId: cityId, facets: usages.map(facetteDeLUsage), sourceEventId: p.sessionEventId });
    return usagesConnus(revealed);
  } catch (e) {
    // La réponse vaut quand même ; elle manquera seulement à la page de la ville, jusqu'à la prochaine fois.
    console.error("Usages de la ville non retenus", cityId, e);
    return [];
  }
}

/**
 * Ce que l'intime fait de ce tour : le personnage demande les usages du lieu,
 * et les apprend ; ou il demande quelqu'un en mariage, et le moteur répond.
 *
 * Coût (docs/QUOTAS.md) : rien sans l'une de ces deux phrases, ni hors d'une
 * ville aux usages connus. Demander les usages : une lecture et une écriture
 * de facettes. Une demande en mariage : cinq lectures ; si la réponse est oui, une de plus et deux écritures.
 */
export async function suivreLIntime(supabase: TypedClient, p: TourIntime): Promise<string[]> {
  const demande = demandeEnMariage(p.texte);
  const curieux = !demande && demandeLesUsages(p.texte);
  const ici = demande || curieux ? usagesDuLieu(p.scene) : null;
  if (p.scene.activeCombatId) return [];
  if (curieux) {
    const { life } = p.scene;
    // V4-326 : les coutumes disent aussi la foi du lieu, sans rien retenir : elle se redemande.
    const foi = life && life.locationId === p.scene.locationId ? phraseDesFois(life.settlement.history_present?.faiths ?? []) : null;
    const nouveaux = ici ? await apprendre(supabase, p, ici.cityId, CLES_DES_USAGES) : [];
    return [...(ici && nouveaux.length > 0 ? [`On explique au personnage les usages d'ici. ${phrasesDesUsages(ici.usages).join(" ")}`] : []), ...(foi ? [foi] : [])];
  }
  if (!ici) return [];
  return demanderEnMariage(supabase, p, ici);
}

async function demanderEnMariage(supabase: TypedClient, p: TourIntime, ici: { cityId: string; usages: UsagesDeLIntime }): Promise<string[]> {
  const { scene, pcEntityId } = p;
  const ids = presentsIci(scene).map((x) => x.entityId).filter((id) => id !== pcEntityId);
  if (ids.length === 0) return [];
  const gens = await listEntitiesByIds(supabase, ids);
  // Sans nom dit, on ne devine que s'il n'y a qu'une personne à qui parler.
  const cible = gens.find((g) => g.id === npcAddressedBy(`« ${p.texte} »`, gens)) ?? (gens.length === 1 ? gens[0] : undefined);
  if (!cible || !scene.life) return [];
  const [blocs, attitudes, liens, calendrier] = await Promise.all([
    listBlocksByTypesForEntities(supabase, [cible.id, pcEntityId], ["character", "personality"]),
    listAttitudesTowardTarget(supabase, { campaignId: p.campaignId, sourceEntityIds: [cible.id], targetEntityId: pcEntityId }),
    listUnionsOf(supabase, { worldId: p.worldId, entityIds: [cible.id, pcEntityId] }),
    getCalendar(supabase, p.worldId),
  ]);
  const date = sceneCalendarDate(scene.time.day, calendrier);
  const ageDe = (id: string) => ageFromCharacter(blocs.find((b) => b.entity_id === id && b.block_type === "character")?.data, date);
  const unionPnj = unionDe(cible.id, liens);
  const unionPj = unionDe(pcEntityId, liens);
  const promis = unionPnj?.avec === pcEntityId;
  if (promis && unionPnj?.type === "married") return [];

  const [fiche] = fichesIntimes([{ entityId: cible.id, age: ageDe(cible.id) }], blocs, liens, new Map());
  const personne = personneIntime(scene.life, scene.time.day, fiche!);
  const situation = situationIntimeDe(personne, scene.life.settlement);
  const axes = (attitudes[0]?.axes ?? {}) as Record<string, unknown>;
  const axe = (cle: string): number | null => (typeof axes[cle] === "number" ? axes[cle] : null);
  const [siens, miens] = [cible.id, pcEntityId].map((id) => gendersFromPronounSets(pronomsDe(id, blocs)));
  const reponse = repondreALaDemande({
    adultes: estAdulteDIntimite(personne.age, personne.adulte) && estAdulteDIntimite(ageDe(pcEntityId), maturiteParDefaut(scene.life.settlement)),
    usages: ici.usages,
    pnjUni: !promis && (situation?.etat === "married" || situation?.etat === "couple"),
    pjUni: unionPj !== null && unionPj.avec !== cible.id,
    penchant: fiche!.penchants.romantic,
    memeGenre: siens!.length === 0 || miens!.length === 0 ? null : siens!.some((g) => miens!.includes(g)),
    amitie: amitieDansLaScene(scene, cible.id, axe("friendship_hostility")) ?? 0,
    attirance: axe("attraction_repulsion") ?? 0,
    promis,
    accord: serverRng.nextInt(1_000) / 1_000,
    aisance: aisanceApparente(scene.trainDeVie?.[pcEntityId]?.vecu ?? null),
  });

  const lien = lienDeLaReponse(reponse);
  if (lien && !(promis && lien === "partner_of")) {
    const ecrit = await insertRelation(supabase, { worldId: p.worldId, sourceEntityId: pcEntityId, targetEntityId: cible.id, relationType: lien, visibilityLevel: "public", visibilityScopeId: null, createdBy: p.callerId });
    if (ecrit.ok) {
      // V3.2-145 : « Annuler ce tour » défait aussi cette union.
      const sessionId = p.sessionEventId ? (await getSessionEventById(supabase, p.sessionEventId))?.session_id : undefined;
      if (sessionId) await releveDuTour(supabase, { campaignId: p.campaignId, sessionId, callerId: p.callerId }).ecrire({ kind: "relation_added", source: pcEntityId, type: lien, target: cible.id });
    }
    else if (ecrit.reason !== "duplicate") console.error("Union non écrite", cible.id, ecrit.reason);
  }
  await apprendre(supabase, p, ici.cityId, usagesAppris(reponse));
  return [faitDeLaDemande(reponse, { pj: p.pcName, pnj: cible.name, usages: ici.usages })];
}
