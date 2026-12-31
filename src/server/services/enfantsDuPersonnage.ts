import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { npcAddressedBy } from "@/src/core/ai/npcAddressed";
import { yearLength } from "@/src/core/calendar/sortKey";
import { SeededRng } from "@/src/core/dice/rng";
import type { Genre } from "@/src/core/family/family";
import { parenteDuFoyer } from "@/src/core/family/heritage";
import { PART_DES_STERILES } from "@/src/core/family/naissances";
import { naissancesDeLaVille } from "@/src/core/family/naissancesEnVille";
import { ageFromCharacter } from "@/src/core/genealogy/lifeDates";
import { gendersFromPronounSets } from "@/src/core/psyche/orientation";
import {
  demandeDEnfant, enfantReconnu, joursDAttente, paroleSurUnEnfant, partager, prixDeLAccord, PRIX_DU_RITE_CP, refusDeLEnfant,
  type EnfantDuPersonnage,
} from "@/src/core/rules/enfantsDuPersonnage";
import { avecLEnfant, maisonVide } from "@/src/core/rules/maisonDuPersonnage";
import { zPronouns } from "@/src/core/rules/pronouns";
import { sceneCalendarDate, type SceneState } from "@/src/core/rules/scene";
import { amitieDansLaScene, personneIntime } from "@/src/core/rules/sceneLife";
import { presentsIci } from "@/src/core/rules/scenePresence";
import { aisanceApparente } from "@/src/core/worldgen/condition";
import { estAdulteDIntimite, maturiteParDefaut } from "@/src/core/worldgen/intimeEnVille";
import { deriveSeed } from "@/src/core/worldgen/seed";
import { phraseDeLAccord, phraseDeLEnfantConfie, phraseDuPrenom, phraseDuRefusDUnEnfant, phraseDuRenoncement } from "@/src/i18n/enfantsFr";
import { listBlocksByTypesForEntities } from "@/src/server/repos/blocks";
import { listEntitiesByIds } from "@/src/server/repos/entities";
import { listAttitudesTowardTarget } from "@/src/server/repos/psyche";
import { listUnionsOf } from "@/src/server/repos/relations";
import { fichesIntimes } from "@/src/server/services/intime";
import { bouger, lireLaBourse, poserLaMaison, type QuiJoue } from "@/src/server/services/maisonDuPersonnage";
import { dire } from "@/src/server/services/recueilDesFaits";
import { getCalendar } from "@/src/server/services/worlds";
import type { Database } from "@/src/types/database";

type TypedClient = SupabaseClient<Database>;
const fait = (texte: string): string => dire({ sorte: "vie_de_maison", texte });

const genreDe = (data: unknown): Genre | undefined => {
  const dits = gendersFromPronounSets(zPronouns.safeParse((data as { pronouns?: unknown } | null)?.pronouns).data?.sets ?? []);
  return dits.length === 1 && dits[0] !== "n" ? dits[0] : undefined;
};

/**
 * V4-387 (`specs/societes.md` §4.6 bis, point 6) — le personnage veut un
 * enfant : il l'adopte, le demande à quelqu'un, l'élève à plusieurs ou passe
 * par un rite. Le moteur répond avec les règles des foyers de la ville ; ce
 * que chacun doit est dit avec l'accord. Rien n'arrive là où la parenté est
 * restée simple, ni avec une personne qui n'est pas adulte.
 *
 * Coût (docs/QUOTAS.md) : rien sans l'une de ces phrases. Nommer, confier,
 * renoncer : aucune lecture. Une demande : cinq lectures, la bourse quand elle
 * se paie, et une révision du sac si l'accord se conclut.
 */
export async function suivreLesEnfants(supabase: TypedClient, p: QuiJoue & { scene: SceneState; texte: string }): Promise<{ scene: SceneState; faits: string[] }> {
  const { scene, pcEntityId } = p;
  const rien = { scene, faits: [] };
  const { life } = scene;
  if (scene.activeCombatId) return rien;
  const jour = scene.time.day;
  const m = scene.maisons?.[pcEntityId] ?? maisonVide(jour);

  const parole = m.enfants?.length ? paroleSurUnEnfant(p.texte) : null;
  if (parole) {
    const siens = m.enfants!;
    const e = parole.geste === "renoncer" ? siens.findLast((x) => !x.arrive) : siens.findLast((x) => x.arrive && x.role === "parent" && !(parole.geste === "nommer" ? x.prenom : x.confie));
    if (!e) return rien;
    const poser = (enfants: EnfantDuPersonnage[]) => poserLaMaison(scene, pcEntityId, { ...m, enfants });
    if (parole.geste === "renoncer") return { scene: poser(siens.filter((x) => x !== e)), faits: [fait(phraseDuRenoncement(e))] };
    const change: EnfantDuPersonnage = parole.geste === "nommer" ? { ...e, prenom: parole.prenom.slice(0, 60) } : { ...e, confie: true };
    const usage = life ? naissancesIci(life.settlement)?.confier : undefined;
    return { scene: poser(siens.map((x) => (x === e ? change : x))), faits: [fait(parole.geste === "nommer" ? phraseDuPrenom(parole.prenom) : phraseDeLEnfantConfie(e, usage !== undefined && usage !== "accepted" && usage !== "due" && usage !== "private"))] };
  }

  const demande = demandeDEnfant(p.texte);
  if (!demande || !life?.cityId || life.locationId !== scene.locationId) return rien;
  const { settlement } = life;
  const ville = naissancesIci(settlement);
  if (!ville) return rien;
  const { voie } = demande;
  const seul = voie === "adoption" || voie === "rite";

  const ids = seul ? [] : presentsIci(scene).map((x) => x.entityId).filter((id) => id !== pcEntityId);
  if (!seul && ids.length === 0) return rien;
  const gens = ids.length > 0 ? await listEntitiesByIds(supabase, ids) : [];
  const cible = seul ? null : gens.find((g) => g.id === npcAddressedBy(`« ${p.texte} »`, gens)) ?? (gens.length === 1 ? gens[0] : undefined);
  if (cible === undefined) return rien;

  const [blocs, unions, attitudes, calendrier] = await Promise.all([
    listBlocksByTypesForEntities(supabase, [pcEntityId, ...(cible ? [cible.id] : [])], ["character", "personality"]),
    listUnionsOf(supabase, { worldId: p.worldId, entityIds: [pcEntityId] }),
    cible ? listAttitudesTowardTarget(supabase, { campaignId: p.campaignId, sourceEntityIds: [cible.id], targetEntityId: pcEntityId }) : Promise.resolve([]),
    getCalendar(supabase, p.worldId),
  ]);
  const ficheDe = (id: string) => blocs.find((b) => b.entity_id === id && b.block_type === "character")?.data;
  const date = sceneCalendarDate(jour, calendrier);
  const joursParAn = yearLength(calendrier) || 365;
  const conjoints = unions.map((u) => (u.source_entity_id === pcEntityId ? u.target_entity_id : u.source_entity_id));
  // Le genre du conjoint, quand ce n'est pas à lui que l'on parle : la reconnaissance de la ville en dépend.
  const autreConjoint = conjoints.find((id) => id !== cible?.id);
  const conjoint = cible && conjoints.includes(cible.id) ? cible.id : autreConjoint;
  const ficheDuConjoint = conjoint && conjoint !== cible?.id ? (await listBlocksByTypesForEntities(supabase, [conjoint], ["character"]))[0]?.data : conjoint ? ficheDe(conjoint) : undefined;
  const genrePj = genreDe(ficheDe(pcEntityId));
  const genreConjoint = genreDe(ficheDuConjoint);
  const pj = { ...(genrePj ? { genre: genrePj } : {}), conjoint: conjoint ? (genreConjoint ? { genre: genreConjoint } : {}) : null };

  const personne = cible ? personneIntime(life, jour, fichesIntimes([{ entityId: cible.id, age: ageFromCharacter(ficheDe(cible.id), date) }], blocs, unions, new Map())[0]!) : null;
  const adultes = estAdulteDIntimite(ageFromCharacter(ficheDe(pcEntityId), date), maturiteParDefaut(settlement)) && (!personne || estAdulteDIntimite(personne.age, personne.adulte));
  const axe = (attitudes[0]?.axes as Record<string, unknown> | undefined)?.friendship_hostility;
  const prixCp = voie === "rite" ? (ville.rites === "none" ? 0 : PRIX_DU_RITE_CP[ville.rites]) : demande.contrat && (voie === "carried" || voie === "donor") ? prixDeLAccord(voie, joursParAn) : 0;
  const refus = refusDeLEnfant({
    ...demande,
    adultes,
    dejaEnAttente: (m.enfants ?? []).some((e) => !e.arrive && e.role === "parent"),
    pj,
    autre: cible ? { ...(personne?.genre ? { genre: personne.genre } : {}), amitie: amitieDansLaScene(scene, cible.id, typeof axe === "number" ? axe : null) ?? 0, conjoint: conjoints.includes(cible.id) } : null,
    // Tiré une fois pour toutes pour ce couple, à la part des foyers de la ville.
    sterile: cible !== null && new SeededRng(deriveSeed(settlement.seed, "sterile", ...[pcEntityId, cible.id].sort())).nextInt(1_000) < PART_DES_STERILES * 1_000,
    bourseCp: prixCp > 0 ? await lireLaBourse(supabase, p) : 0,
    prixCp,
    ville,
  });
  const noms = { pj: p.pcName, avec: cible?.name ?? null };
  if (refus) {
    const phrase = phraseDuRefusDUnEnfant(refus, { ...noms, prixCp: voie === "rite" ? prixCp : partager(prixCp).accordCp });
    return phrase ? { scene, faits: [fait(phrase)] } : rien;
  }
  const { accordCp, soldeCp } = voie === "rite" ? { accordCp: prixCp, soldeCp: 0 } : partager(prixCp);
  if (accordCp > 0 && !(await bouger(supabase, p, -accordCp))) return rien;
  const attente = joursDAttente(voie, joursParAn);
  const reconnu = enfantReconnu(voie, pj, aisanceApparente(scene.trainDeVie?.[pcEntityId]?.vecu ?? null), ville);
  const enfant: EnfantDuPersonnage = { id: `enfant:${pcEntityId}:${jour}`, voie, role: "parent", maniere: prixCp > 0 ? "contract" : "gift", ...(cible ? { avec: { id: cible.id, nom: cible.name } } : {}), cityId: life.cityId, jour, attendu: jour + attente, soldeCp, reconnu };
  return { scene: poserLaMaison(scene, pcEntityId, avecLEnfant(m, enfant)), faits: [fait(phraseDeLAccord({ voie, ...noms, prixCp, attente, reconnu }))] };
}

/** Ce que la ville dit des naissances ; `null` là où la parenté est restée simple. */
function naissancesIci(settlement: NonNullable<SceneState["life"]>["settlement"]) {
  const parente = parenteDuFoyer(settlement);
  return parente ? naissancesDeLaVille(settlement, parente) : null;
}
