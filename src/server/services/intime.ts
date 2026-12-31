import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { npcAddressedBy } from "@/src/core/ai/npcAddressed";
import { SeededRng } from "@/src/core/dice/rng";
import { ageFromCharacter } from "@/src/core/genealogy/lifeDates";
import type { Manque } from "@/src/core/intrigues/manque";
import { gendersFromPronounSets, penchantsOf } from "@/src/core/psyche/orientation";
import { sceneCalendarDate, type SceneState } from "@/src/core/rules/scene";
import { amitieDansLaScene, personneIntime, type FicheIntime } from "@/src/core/rules/sceneLife";
import { presentsIci } from "@/src/core/rules/scenePresence";
import { zPronouns } from "@/src/core/rules/pronouns";
import { zPersonalityBlockData } from "@/src/core/schemas/blocks/personality";
import { yearLength } from "@/src/core/calendar/sortKey";
import { aDroitAUneAutreUnion, palierDeLaMaison, rienAAnnoncer, termesDeLUnion, type TermesDeLUnion } from "@/src/core/family/unionEnJeu";
import { maisonVide, serviceQuiReste } from "@/src/core/rules/maisonDuPersonnage";
import type { SettlementBlockData } from "@/src/core/schemas/blocks/settlement";
import { axesSinguliers, CLES_DE_PARENTE, facetteDeParente, type AxeDeParente } from "@/src/core/worldgen/parente";
import { parenteDeLaPage } from "@/src/core/worldgen/parenteEnVille";
import { phraseDeLAnnonce } from "@/src/i18n/maisonFr";
import { phrasesDeLaParente } from "@/src/i18n/parenteFr";
import { aisanceApparente, conditionDe, type Aisance } from "@/src/core/worldgen/condition";
import { conjointConsent, demandeEnMariage, demandeLesUsages, faitDeLaDemande, lienDeLaReponse, repondreALaDemande, usagesAppris, type Demande } from "@/src/core/worldgen/demandeEnMariage";
import { CLES_DES_USAGES, facetteDeLUsage, phrasesDesUsages, usagesConnus, usagesDeLIntime, type Usage, type UsagesDeLIntime } from "@/src/core/worldgen/intime";
import { phraseDesFois } from "@/src/core/worldgen/lieuxDeCulte";
import { estAdulteDIntimite, maturiteParDefaut, situationIntimeDe, type PersonneIntime } from "@/src/core/worldgen/intimeEnVille";
import { deriveSeed } from "@/src/core/worldgen/seed";
import { listBlocksByTypesForEntities } from "@/src/server/repos/blocks";
import { listEntitiesByIds } from "@/src/server/repos/entities";
import { listAttitudesTowardTarget } from "@/src/server/repos/psyche";
import { listUnionsOf } from "@/src/server/repos/relations";
import { conclureLUnion, ecrireLUnion, lireLaBourse, parenteEnJeu, poserLaMaison } from "@/src/server/services/maisonDuPersonnage";
import { dire } from "@/src/server/services/recueilDesFaits";
import { revealFacets } from "@/src/server/services/facetDiscoveries";
import { serverRng } from "@/src/server/services/rng";
import { getCalendar } from "@/src/server/services/worlds";
import type { Database } from "@/src/types/database";

type TypedClient = SupabaseClient<Database>;
type Bloc = { entity_id: string; block_type: string; data: unknown };
export type LienEcrit = { source_entity_id: string; target_entity_id: string; relation_type: string };

/** V4-49 (specs/histoire-du-monde.md §29) — l'intime dans une partie. */

/** Avec qui cette personne est unie, d'après le wiki ; un mariage l'emporte sur un couple. */
function unionDe(id: string, liens: readonly LienEcrit[]): { avec: string; type: "married" | "couple" } | null {
  const siens = liens.filter((l) => l.source_entity_id === id || l.target_entity_id === id).sort((a, b) => (a.relation_type === b.relation_type ? 0 : a.relation_type === "married_to" ? -1 : 1));
  const l = siens[0];
  return l ? { avec: l.source_entity_id === id ? l.target_entity_id : l.source_entity_id, type: l.relation_type === "married_to" ? "married" : "couple" } : null;
}

/** V4-331 — avec qui cette personne est unie : tous ses conjoints écrits. */
export const conjointsDe = (id: string, liens: readonly LienEcrit[]): { avec: string; type: "married" | "couple" }[] =>
  liens.flatMap((l) => (l.source_entity_id === id || l.target_entity_id === id ? [{ avec: l.source_entity_id === id ? l.target_entity_id : l.source_entity_id, type: l.relation_type === "married_to" ? ("married" as const) : ("couple" as const) }] : []));

/** Femme ou homme, quand les pronoms le disent sans hésiter. */
const genreDe = (id: string, blocs: readonly Bloc[]): "f" | "m" | undefined => {
  const dits = gendersFromPronounSets(pronomsDe(id, blocs));
  return dits.length === 1 && dits[0] !== "n" ? dits[0] : undefined;
};

export const pronomsDe = (id: string, blocs: readonly Bloc[]): readonly string[] => {
  const lu = zPronouns.safeParse((blocs.find((b) => b.entity_id === id && b.block_type === "character")?.data as { pronouns?: unknown } | null)?.pronouns);
  return lu.success ? lu.data.sets : [];
};

/** Ce que les fiches des présents disent de leur intimité ; rien n'est lu ici. Un bloc illisible est tenu pour absent. */
export function fichesIntimes(gens: readonly { entityId: string; age: number | null }[], blocs: readonly Bloc[], liens: readonly LienEcrit[], manque: ReadonlyMap<string, Manque>): FicheIntime[] {
  return gens.map(({ entityId, age }) => {
    const bloc = blocs.find((b) => b.entity_id === entityId && b.block_type === "personality");
    const fiche = bloc ? zPersonalityBlockData.safeParse(bloc.data).data : undefined;
    const orientation = fiche?.intimacy?.orientation ?? null;
    const genre = genreDe(entityId, blocs);
    return {
      ...(genre ? { genre } : {}),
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

export interface TourIntime {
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
export function usagesDuLieu(scene: SceneState): { cityId: string; usages: UsagesDeLIntime } | null {
  const { life } = scene;
  if (!life?.cityId || life.locationId !== scene.locationId) return null;
  const usages = usagesDeLIntime(life.settlement.history_present);
  return usages === null ? null : { cityId: life.cityId, usages };
}

async function apprendre(supabase: TypedClient, p: TourIntime, cityId: string, usages: readonly Usage[], axes: readonly AxeDeParente[] = []): Promise<Usage[]> {
  if (usages.length === 0 && axes.length === 0) return [];
  try {
    const { revealed } = await revealFacets(supabase, { campaignId: p.campaignId, entityId: cityId, facets: [...usages.map(facetteDeLUsage), ...axes.map(facetteDeParente)], sourceEventId: p.sessionEventId });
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
 * V4-331, là où la parenté vit : la bourse en plus quand le personnage doit payer, les attitudes des conjoints déjà là pour une seconde union.
 */
export async function suivreLIntime(supabase: TypedClient, p: TourIntime): Promise<{ scene: SceneState; faits: string[] }> {
  const rien = { scene: p.scene, faits: [] };
  const demande = demandeEnMariage(p.texte);
  const curieux = !demande && demandeLesUsages(p.texte);
  const ici = demande || curieux ? usagesDuLieu(p.scene) : null;
  if (p.scene.activeCombatId) return rien;
  if (curieux) {
    const { life } = p.scene;
    // V4-326 : les coutumes disent aussi la foi du lieu, sans rien retenir : elle se redemande.
    const foi = life && life.locationId === p.scene.locationId ? phraseDesFois(life.settlement.history_present?.faiths ?? []) : null;
    const parente = life && ici ? parenteDeLaPage(life.settlement) : null;
    const nouveaux = ici ? await apprendre(supabase, p, ici.cityId, CLES_DES_USAGES, parente ? CLES_DE_PARENTE : []) : [];
    // V4-331 : et ce que les familles d'ici ont de singulier, une phrase par usage.
    const familles = parente ? phrasesDeLaParente(parente, axesSinguliers(parente)) : [];
    return { scene: p.scene, faits: [...(ici && nouveaux.length > 0 ? [`On explique au personnage les usages d'ici. ${[...phrasesDesUsages(ici.usages), ...familles].join(" ")}`] : []), ...(foi ? [foi] : [])] };
  }
  if (!ici) return rien;
  return demanderEnMariage(supabase, p, ici);
}

async function demanderEnMariage(supabase: TypedClient, p: TourIntime, ici: { cityId: string; usages: UsagesDeLIntime }): Promise<{ scene: SceneState; faits: string[] }> {
  const { scene, pcEntityId } = p;
  const rien = { scene, faits: [] };
  const ids = presentsIci(scene).map((x) => x.entityId).filter((id) => id !== pcEntityId);
  if (ids.length === 0) return rien;
  const gens = await listEntitiesByIds(supabase, ids);
  // Sans nom dit, on ne devine que s'il n'y a qu'une personne à qui parler.
  const cible = gens.find((g) => g.id === npcAddressedBy(`« ${p.texte} »`, gens)) ?? (gens.length === 1 ? gens[0] : undefined);
  if (!cible || !scene.life) return rien;
  const [blocs, attitudes, liens, calendrier] = await Promise.all([
    listBlocksByTypesForEntities(supabase, [cible.id, pcEntityId], ["character", "personality"]),
    listAttitudesTowardTarget(supabase, { campaignId: p.campaignId, sourceEntityIds: [cible.id], targetEntityId: pcEntityId }),
    listUnionsOf(supabase, { worldId: p.worldId, entityIds: [cible.id, pcEntityId] }),
    getCalendar(supabase, p.worldId),
  ]);
  const { settlement } = scene.life;
  const date = sceneCalendarDate(scene.time.day, calendrier);
  const ageDe = (id: string) => ageFromCharacter(blocs.find((b) => b.entity_id === id && b.block_type === "character")?.data, date);
  const conjointsPnj = conjointsDe(cible.id, liens);
  const autresDuPj = conjointsDe(pcEntityId, liens).filter((c) => c.avec !== cible.id);
  const entreNous = conjointsPnj.filter((c) => c.avec === pcEntityId);
  const promis = entreNous.length > 0;
  if (entreNous.some((c) => c.type === "married")) return rien;

  const [fiche] = fichesIntimes([{ entityId: cible.id, age: ageDe(cible.id) }], blocs, liens, new Map());
  const personne = personneIntime(scene.life, scene.time.day, fiche!);
  const situation = situationIntimeDe(personne, settlement);
  const axes = lireLesAxes(attitudes[0]?.axes);
  const genrePj = genreDe(pcEntityId, blocs);
  const [siens, miens] = [cible.id, pcEntityId].map((id) => gendersFromPronounSets(pronomsDe(id, blocs)));
  const adultes = estAdulteDIntimite(personne.age, personne.adulte) && estAdulteDIntimite(ageDe(pcEntityId), maturiteParDefaut(settlement));
  const aisance = aisanceApparente(scene.trainDeVie?.[pcEntityId]?.vecu ?? null);
  const autresDuPnj = conjointsPnj.filter((c) => c.avec !== pcEntityId);
  // Promise à l'autre, elle peut encore avoir quelqu'un par ailleurs : seul le wiki le dit alors.
  const pnjUni = promis ? autresDuPnj.length > 0 : situation?.etat === "married" || situation?.etat === "couple";

  // V4-331 — là où la parenté vit : ce qui s'échange, qui y a droit, et l'accord des conjoints déjà là.
  const maison = scene.maisons?.[pcEntityId];
  const familiale = adultes ? parenteEnJeu(settlement) : null;
  const pnj = familiale ? { ...partieDeLUnion(personne, settlement), id: cible.id, nom: cible.name } : null;
  let termes: TermesDeLUnion | null = null;
  let seconde: Demande["seconde"];
  if (familiale && pnj) {
    const vie = scene.trainDeVie?.[pcEntityId];
    termes =
      maison?.annonce?.avec === cible.id
        ? maison.annonce.termes
        : termesDeLUnion({
            parente: familiale.parente,
            arrange: ici.usages.arranged_by,
            lois: familiale.lois,
            demande: { ...(genrePj ? { genre: genrePj } : {}), palier: vie?.vecu ?? vie?.palier ?? "modeste" },
            demandee: pnj,
            joursParAn: yearLength(calendrier) || 365,
          });
    const bourseCp = termes.donne === "demande" && termes.montantCp > 0 ? await lireLaBourse(supabase, p) : null;
    if ((pnjUni || autresDuPj.length > 0) && ici.usages.couple !== "one") {
      const aise = (a: Aisance) => a === "comfortable" || a === "wealthy";
      const droit =
        (autresDuPj.length === 0 || aDroitAUneAutreUnion(familiale.parente.unions, { genre: genrePj, aLesMoyens: aise(aisance) || (bourseCp !== null && bourseCp >= termes.montantCp) })) &&
        (!pnjUni || aDroitAUneAutreUnion(familiale.parente.unions, { genre: pnj.genre, aLesMoyens: aise(pnj.aisance) }));
      const dejaLa = [...autresDuPj.map((c) => ({ id: c.avec, sien: true })), ...autresDuPnj.map((c) => ({ id: c.avec, sien: false }))];
      const ressentis = droit && dejaLa.length > 0 && !promis ? await listAttitudesTowardTarget(supabase, { campaignId: p.campaignId, sourceEntityIds: dejaLa.map((c) => c.id), targetEntityId: pcEntityId }) : [];
      // Un conjoint que la ville calcule, sans page, n'a pas d'avis écrit : il en a un, tiré une fois pour toutes.
      const inconnuConsent = !pnjUni || autresDuPnj.length > 0 || new SeededRng(deriveSeed(personne.seed, "accord-du-conjoint")).nextInt(2) === 0;
      const accord = inconnuConsent && dejaLa.every((c) => {
        const a = lireLesAxes(ressentis.find((r) => r.source_entity_id === c.id)?.axes);
        return conjointConsent({ amitie: a("friendship_hostility") ?? 0, attirance: a("attraction_repulsion") ?? 0, sien: c.sien });
      });
      seconde = { droit, accord, reconnue: !familiale.uneSeuleReconnue };
    }
    // L'annonce vient avant la demande : le personnage sait à quoi il s'engage avant de parler.
    if (maison?.annonce?.avec !== cible.id && !rienAAnnoncer(termes)) {
      await apprendre(supabase, p, ici.cityId, ["arranged_by"], ["exchange"]);
      const jour = scene.time.day;
      return {
        scene: poserLaMaison(scene, pcEntityId, { ...(maison ?? maisonVide(jour)), annonce: { avec: cible.id, jour, termes } }),
        faits: [dire({ sorte: "vie_de_maison", texte: phraseDeLAnnonce(termes, { pj: p.pcName, pnj: cible.name, seconde: seconde !== undefined, bourseCp }) })],
      };
    }
  }

  const reponse = repondreALaDemande({
    adultes,
    usages: ici.usages,
    pnjUni,
    pjUni: autresDuPj.length > 0,
    penchant: fiche!.penchants.romantic,
    memeGenre: siens!.length === 0 || miens!.length === 0 ? null : siens!.some((g) => miens!.includes(g)),
    amitie: amitieDansLaScene(scene, cible.id, axes("friendship_hostility")) ?? 0,
    attirance: axes("attraction_repulsion") ?? 0,
    promis,
    accord: serverRng.nextInt(1_000) / 1_000,
    aisance,
    ...(seconde ? { seconde } : {}),
    serviceDu: serviceQuiReste(maison, cible.id),
  });

  await ecrireLUnion(supabase, p, { avec: cible.id, lien: lienDeLaReponse(reponse), promis });
  await apprendre(supabase, p, ici.cityId, usagesAppris(reponse));
  const fait = faitDeLaDemande(reponse, { pj: p.pcName, pnj: cible.name, usages: ici.usages });
  if (!familiale || !pnj || !termes) return { scene, faits: [fait] };
  const suite = await conclureLUnion(supabase, p, { scene, reponse, termes, pnj, cityId: ici.cityId, parente: familiale.parente, seconde: seconde !== undefined, joursParAn: yearLength(calendrier) || 365, genrePj });
  return { scene: suite.scene, faits: [fait, ...suite.faits] };
}

export const lireLesAxes = (brut: unknown) => {
  const axes = (brut ?? {}) as Record<string, unknown>;
  return (cle: string): number | null => (typeof axes[cle] === "number" ? axes[cle] : null);
};

/** Ce qu'on sait d'une personne pour l'union : son genre, son aisance, le train de vie de sa maison. */
const partieDeLUnion = (personne: PersonneIntime, ville: SettlementBlockData) => {
  const { aisance } = conditionDe({ seed: personne.seed, archetype: personne.archetype ?? null, ...(personne.age === null ? {} : { age: personne.age }), adulte: personne.adulte }, ville);
  return { ...(personne.genre ? { genre: personne.genre } : {}), aisance, palier: palierDeLaMaison(aisance, personne.archetype ?? null) };
};
