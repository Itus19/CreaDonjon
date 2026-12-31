import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { computeSortKey, yearLength } from "@/src/core/calendar/sortKey";
import { naissancesDeLaVille } from "@/src/core/family/naissancesEnVille";
import { creerCalculFamilial, type CalculFamilial, type Foyer, type Genre, type RelationEcrite } from "@/src/core/family/family";
import { parenteDuFoyer, regleDHeritage } from "@/src/core/family/heritage";
import type { LiensDeFamille } from "@/src/core/family/links";
import { aDroitAUneAutreUnion, anDeTrainDeVie, contesterLePartage, gardeLeToit, palierDeLaMaison, partDHeritage, payerLEchange, proposeraitDAdopter, termesDeLUnion, tientLaPlaceDeLEpoux, toitQuiSOuvre, vuDeLAutre, type TermesDeLUnion } from "@/src/core/family/unionEnJeu";
import { ageFromCharacter } from "@/src/core/genealogy/lifeDates";
import { isComputedPersonId } from "@/src/core/intrigues/notables";
import { gendersFromPronounSets, penchantsOf } from "@/src/core/psyche/orientation";
import { totalValueCp } from "@/src/core/rules/currency";
import {
  avecLaDette, avecLaProposition, avecLeDeuil, avecLEnfant, avecLeToit, avecLHeritage, JOURS_PAR_MOIS, maisonVide, ouvrirUnToit, paroleDeMaison, passerLesJours, payerUneDette, repondreALaMaison,
  type HeritageRecu, type MaisonDuPersonnage, type Proposition,
} from "@/src/core/rules/maisonDuPersonnage";
import { enfantReconnu, joursDAttente, partager, prixDeLAccord } from "@/src/core/rules/enfantsDuPersonnage";
import { zPronouns } from "@/src/core/rules/pronouns";
import { SEUIL_D_AMITIE } from "@/src/core/rules/releve";
import { sceneCalendarDate, type SceneState } from "@/src/core/rules/scene";
import { villeDeLaScene } from "@/src/core/rules/sceneLife";
import { SERVICES_SRD, type PalierDeVie } from "@/src/core/rules/servicesSrd";
import { zCharacterBlockData } from "@/src/core/schemas/blocks/character";
import { zPersonalityBlockData, type PersonalityBlockData } from "@/src/core/schemas/blocks/personality";
import { zSettlementBlockData, type SettlementBlockData } from "@/src/core/schemas/blocks/settlement";
import { aisanceApparente, conditionDe, graineDeLaCondition, type Aisance } from "@/src/core/worldgen/condition";
import { LIEN_POUR_UNE_UNION, repondreALaDemande, type ReponseALaDemande } from "@/src/core/worldgen/demandeEnMariage";
import { usagesDeLIntime } from "@/src/core/worldgen/intime";
import { estAdulteDIntimite, maturiteParDefaut } from "@/src/core/worldgen/intimeEnVille";
import { loisQueLUsageContredit, type LoiDeFamille, type Parente } from "@/src/core/worldgen/parente";
import { parenteDeLaPage } from "@/src/core/worldgen/parenteEnVille";
import { deriveSeed } from "@/src/core/worldgen/seed";
import { SeededRng } from "@/src/core/dice/rng";
import { lignesDeLaMaison, PAS_DE_TOIT, phraseDeLaContestation, phraseDeLAdoption, phraseDeLaDettePayee, phraseDeLaProposition, phraseDeLaReponse, phraseDeLaSuite, phraseDeLHeritage, phraseDuPaiement, phraseDuRefus, phraseDuService, phraseDuToit, phraseDuVeuvage, type LigneDeMaison } from "@/src/i18n/maisonFr";
import { phraseDeLAideDonnee } from "@/src/i18n/enfantsFr";
import { listBlocksByTypeForEntities, listBlocksByTypesForEntities } from "@/src/server/repos/blocks";
import { listEntitiesByIds } from "@/src/server/repos/entities";
import { listAttitudesTowardTarget } from "@/src/server/repos/psyche";
import { insertRelation, listUnionsOf } from "@/src/server/repos/relations";
import { getSceneState } from "@/src/server/repos/sceneStates";
import { getSessionEventById } from "@/src/server/repos/sessions";
import { readCurrencySystemForEntity } from "@/src/server/services/currencySystem";
import { releveDuTour } from "@/src/server/services/effetsDIntrigue";
import { changeCurrency, readInventorySnapshot } from "@/src/server/services/inventoryActions";
import { dire } from "@/src/server/services/recueilDesFaits";
import { personnageDuJoueur } from "@/src/server/services/soloFin";
import { serverRng } from "@/src/server/services/rng";
import { getCalendar } from "@/src/server/services/worlds";
import type { Database } from "@/src/types/database";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-331 (`specs/societes.md` §4.9) — la parenté en jeu, côté serveur : les
 * noces et ce qu'elles coûtent, le toit et ses obligations, les dettes entre
 * maisons, ce qui revient au personnage quand quelqu'un des siens meurt, et ce
 * qu'on lui propose. Les règles vivent dans `family/unionEnJeu.ts` et
 * `rules/maisonDuPersonnage.ts`, les mêmes pour un PNJ.
 *
 * Tout se garde dans la scène (« Annuler ce tour » la remet), et rien
 * n'arrive dans un monde où la parenté est restée simple.
 */

export interface QuiJoue {
  campaignId: string;
  worldId: string;
  pcEntityId: string;
  pcName: string;
  callerId: string;
  sessionEventId: string | null;
}

const maison = (texte: string): string => dire({ sorte: "vie_de_maison", texte });

export const poserLaMaison = (scene: SceneState, pcEntityId: string, m: MaisonDuPersonnage): SceneState => ({ ...scene, maisons: { ...(scene.maisons ?? {}), [pcEntityId]: m } });

/** La parenté d'une ville pour le jeu ; `null` : ce monde est resté simple. */
export function parenteEnJeu(ville: SettlementBlockData): { parente: Parente; lois: Partial<Record<LoiDeFamille, number>> | undefined; uneSeuleReconnue: boolean } | null {
  const parente = parenteDeLaPage(ville);
  if (!parente) return null;
  const lois = ville.history_present?.kinship?.laws;
  return { parente, lois, uneSeuleReconnue: loisQueLUsageContredit(lois, parente).includes("one_spouse") };
}

export async function lireLaBourse(supabase: TypedClient, p: Pick<QuiJoue, "pcEntityId" | "campaignId">): Promise<number> {
  const [sac, systeme] = await Promise.all([readInventorySnapshot(supabase, p.pcEntityId), readCurrencySystemForEntity(supabase, { entityId: p.pcEntityId, campaignId: p.campaignId })]);
  return sac ? totalValueCp(sac.currency, systeme) : 0;
}

/** Fait entrer (positif) ou sortir (négatif) de l'argent de la bourse ; `false` : rien n'a bougé. */
export async function bouger(supabase: TypedClient, p: Pick<QuiJoue, "pcEntityId" | "campaignId" | "callerId">, cp: number): Promise<boolean> {
  if (cp === 0) return true;
  const system = await readCurrencySystemForEntity(supabase, { entityId: p.pcEntityId, campaignId: p.campaignId });
  const ecrit = await changeCurrency(supabase, { entityId: p.pcEntityId, delta: { cp }, actorUserId: p.callerId, system });
  if (!("error" in ecrit)) return true;
  console.error("Parenté : la bourse n'a pas bougé", p.pcEntityId, ecrit.error);
  return false;
}

/** Écrit une relation du personnage ; « Annuler ce tour » la défait. */
async function relier(supabase: TypedClient, p: QuiJoue, type: "partner_of" | "married_to" | "adopted_by", avec: string): Promise<void> {
  const ecrit = await insertRelation(supabase, { worldId: p.worldId, sourceEntityId: p.pcEntityId, targetEntityId: avec, relationType: type, visibilityLevel: "public", visibilityScopeId: null, createdBy: p.callerId });
  if (ecrit.ok) {
    const sessionId = p.sessionEventId ? (await getSessionEventById(supabase, p.sessionEventId))?.session_id : undefined;
    if (sessionId) await releveDuTour(supabase, { campaignId: p.campaignId, sessionId, callerId: p.callerId }).ecrire({ kind: "relation_added", source: p.pcEntityId, type, target: avec });
  } else if (ecrit.reason !== "duplicate") console.error("Lien de famille non écrit", type, avec, ecrit.reason);
}

export async function ecrireLUnion(supabase: TypedClient, p: QuiJoue, u: { avec: string; lien: "partner_of" | "married_to" | null; promis: boolean }): Promise<void> {
  if (u.lien && !(u.promis && u.lien === "partner_of")) await relier(supabase, p, u.lien, u.avec);
}

/**
 * Ce qu'une réponse engage : le service qui commence avec la promesse ; le
 * jour des noces, ce qui se paie ou devient une dette, et le toit qui s'ouvre.
 * `termes` : vus du personnage (`demande` est lui).
 */
export async function conclureLUnion(
  supabase: TypedClient,
  p: QuiJoue,
  u: { scene: SceneState; reponse: ReponseALaDemande; termes: TermesDeLUnion; pnj: { id: string; nom: string; genre?: Genre; palier: PalierDeVie }; cityId: string; parente: Parente; seconde: boolean; joursParAn: number; genrePj: Genre | undefined }
): Promise<{ scene: SceneState; faits: string[] }> {
  const { termes, pnj, cityId, reponse } = u;
  const jour = u.scene.time.day;
  let m = u.scene.maisons?.[p.pcEntityId] ?? maisonVide(jour);
  const faits: string[] = [];
  if (reponse === "promised" && termes.echange === "service" && termes.donne === "demande" && m.service?.avec !== pnj.id) {
    m = { ...m, annonce: { avec: pnj.id, jour, termes }, service: { avec: pnj.id, nom: pnj.nom, cityId, jours: termes.jours, faits: 0 } };
    faits.push(maison(phraseDuService(m.service!)));
  } else if (reponse === "service_first" && m.service) {
    faits.push(maison(phraseDuService(m.service)));
  } else if (reponse === "wed" || reponse === "together") {
    // Une union que l'usage admet sans noces n'a pas de prix ; une seconde union que la loi ignore, si.
    if ((reponse === "wed" || u.seconde) && termes.montantCp > 0) {
      const due = termes.donne === "demande";
      const moyens = due ? await lireLaBourse(supabase, p) : anDeTrainDeVie(pnj.palier, u.joursParAn);
      let regle = payerLEchange(termes.montantCp, moyens);
      if (regle.payeCp > 0 && !(await bouger(supabase, p, due ? -regle.payeCp : regle.payeCp))) regle = { payeCp: 0, detteCp: termes.montantCp };
      if (regle.detteCp > 0) m = avecLaDette(m, { avec: pnj.id, nom: pnj.nom, cityId, cause: termes.echange === "dowry" ? "dowry" : "bridewealth", due, resteCp: regle.detteCp, depuis: jour, parMoisCp: due ? 0 : SERVICES_SRD.trainDeVieCp[pnj.palier] * JOURS_PAR_MOIS });
      const phrase = phraseDuPaiement(termes, { pj: p.pcName, pnj: pnj.nom, ...regle });
      if (phrase) faits.push(maison(phrase));
    }
    const place = tientLaPlaceDeLEpoux(u.genrePj, pnj.genre) === "demande" ? "epoux" : "epouse";
    if (toitQuiSOuvre(u.parente, place)) {
      const toit = ouvrirUnToit({ cityId, par: pnj.id, nom: pnj.nom, palier: pnj.palier, parente: u.parente, jour });
      m = avecLeToit(m, toit);
      faits.push(maison(phraseDuToit(toit)));
    } else if (u.parente.residence === "apart") faits.push(maison(PAS_DE_TOIT));
    const { annonce, service, ...reste } = m;
    m = { ...reste, ...(annonce && annonce.avec !== pnj.id ? { annonce } : {}), ...(service && service.avec !== pnj.id ? { service } : {}) };
  } else return { scene: u.scene, faits };
  return { scene: poserLaMaison(u.scene, p.pcEntityId, m), faits };
}

/**
 * Chaque minuit passé, pour la maison du personnage. Appelé après les comptes
 * de la vie. Coût (docs/QUOTAS.md) : rien sans maison, ni les tours où aucun
 * minuit ne passe ; sinon le calendrier du monde, et une révision du sac quand
 * une maison lui rend de l'argent.
 */
export async function vivreEnMaison(supabase: TypedClient, p: Pick<QuiJoue, "campaignId" | "worldId" | "pcEntityId" | "callerId"> & { scene: SceneState }): Promise<{ scene: SceneState; faits: string[] }> {
  const m = p.scene.maisons?.[p.pcEntityId];
  if (!m || m.jour >= p.scene.time.day) return { scene: p.scene, faits: [] };
  const calendrier = await getCalendar(supabase, p.worldId);
  const r = passerLesJours(m, { jour: p.scene.time.day, cityId: villeDeLaScene(p.scene), joursParAn: yearLength(calendrier) || 365 });
  // La bourse n'a pas pu bouger : rien n'est compté, le prochain minuit rattrapera.
  if (r.recuCp > 0 && !(await bouger(supabase, p, r.recuCp))) return { scene: p.scene, faits: [] };
  return { scene: poserLaMaison(p.scene, p.pcEntityId, r.maison), faits: r.suites.map((s) => maison(phraseDeLaSuite(s))) };
}



/**
 * Le personnage répond à ce que sa maison attend : une proposition, une
 * dette, la part du mois, un partage à contester. Coût : rien sans maison, ni
 * si la phrase n'en dit rien ; sinon la bourse, quand on paie.
 */
export async function repondrePourLaMaison(supabase: TypedClient, p: QuiJoue & { scene: SceneState; texte: string }): Promise<{ scene: SceneState; faits: string[] }> {
  const { scene } = p;
  const rien = { scene, faits: [] };
  const m = scene.maisons?.[p.pcEntityId];
  if (!m || scene.activeCombatId) return rien;
  const parole = paroleDeMaison(p.texte);
  if (!parole) return rien;
  const cityId = villeDeLaScene(scene);
  const poser = (maison: MaisonDuPersonnage) => poserLaMaison(scene, p.pcEntityId, maison);

  if (parole === "accepte" || parole === "refuse") {
    // Celle dont on dit le nom, sinon la plus récente.
    const proposition = m.propositions.findLast((x) => p.texte.includes(x.nom)) ?? m.propositions.at(-1);
    if (!proposition) return rien;
    const sans = { ...m, propositions: m.propositions.filter((x) => x !== proposition) };
    if (parole === "refuse") return { scene: poser(sans), faits: [maison(phraseDuRefus(proposition))] };
    return accepter(supabase, p, poser(sans), proposition);
  }
  if (parole === "paie_dette" || (parole === "paie_maison" && !m.toits.some((t) => t.cityId === cityId && t.demande && !t.demande.enCours))) {
    if (!m.dettes.some((d) => d.due)) return rien;
    const paye = payerUneDette(m, { bourseCp: await lireLaBourse(supabase, p), avec: m.dettes.find((d) => d.due && p.texte.includes(d.nom))?.avec ?? null });
    if (!paye || !(await bouger(supabase, p, -paye.payeCp))) return rien;
    return { scene: poser(paye.maison), faits: [maison(phraseDeLaDettePayee(paye.dette, paye.payeCp, paye.finie))] };
  }
  if ((parole === "paie_maison" || parole === "travaille") && cityId) {
    const comment = parole === "travaille" ? "travailler" : "payer";
    const r = repondreALaMaison(m, { cityId, comment, bourseCp: comment === "payer" ? await lireLaBourse(supabase, p) : 0 });
    if (!r || !(await bouger(supabase, p, -r.payeCp))) return rien;
    return { scene: poser(r.maison), faits: [maison(phraseDeLaReponse(r.toit, { comment, payeCp: r.payeCp, assez: r.assez }))] };
  }
  if (parole === "conteste" && cityId && scene.life) {
    // Une seule fois, et devant qui juge là où la maison se tient.
    const contestables = m.heritages.filter((x) => x.cityId === cityId && !x.conteste && (x.droit === "passed" || x.droit === "share"));
    const h = contestables.findLast((x) => p.texte.includes(x.nom)) ?? contestables.at(-1);
    if (!h) return rien;
    const gagne = contesterLePartage({ lois: scene.life.settlement.history_present?.kinship?.laws, aisance: aisanceApparente(scene.trainDeVie?.[p.pcEntityId]?.vecu ?? null), jet: serverRng.nextInt(1_000) / 1_000 });
    const part = gagne ? Math.max(0, Math.floor(h.domaineCp / h.enfants) - h.recuCp) : 0;
    if (!(await bouger(supabase, p, part))) return rien;
    return { scene: poser({ ...m, heritages: m.heritages.map((x) => (x === h ? { ...h, recuCp: h.recuCp + part, conteste: true as const } : x)) }), faits: [maison(phraseDeLaContestation(h.nom, gagne ? part : null))] };
  }
  return rien;
}

async function accepter(supabase: TypedClient, p: QuiJoue & { scene: SceneState }, scene: SceneState, proposition: Proposition): Promise<{ scene: SceneState; faits: string[] }> {
  const m = scene.maisons![p.pcEntityId]!;
  const jour = scene.time.day;
  if (proposition.genre === "carry" || proposition.genre === "give") {
    const { prixCp, attente, reconnu } = proposition.accord ?? { prixCp: 0, attente: 1, reconnu: true };
    const { accordCp, soldeCp } = partager(prixCp);
    // L'argent d'abord : s'il n'est pas entré, la proposition attend encore.
    if (!(await bouger(supabase, p, accordCp))) return { scene: p.scene, faits: [] };
    const carry = proposition.genre === "carry";
    const m2 = avecLEnfant(m, { id: `enfant:${proposition.de}:${jour}`, voie: carry ? "carried" : "donor", role: carry ? "carries" : "gives", maniere: prixCp > 0 ? "contract" : "gift", avec: { id: proposition.de, nom: proposition.nom }, cityId: proposition.cityId, jour, attendu: jour + attente, soldeCp, reconnu });
    return { scene: poserLaMaison(scene, p.pcEntityId, m2), faits: [maison(phraseDeLAideDonnee(proposition, p.pcName, accordCp))] };
  }
  if (proposition.genre === "adoption") {
    await relier(supabase, p, "adopted_by", proposition.de);
    const toit = proposition.toit ? { ...proposition.toit, prochaine: jour + JOURS_PAR_MOIS } : null;
    return { scene: poserLaMaison(scene, p.pcEntityId, toit ? avecLeToit(m, toit) : m), faits: [maison(phraseDeLAdoption(proposition.nom, p.pcName)), ...(toit ? [maison(phraseDuToit(toit))] : [])] };
  }
  await relier(supabase, p, "partner_of", proposition.de);
  const termes = proposition.termes ? vuDeLAutre(proposition.termes) : null;
  const service = termes?.echange === "service" && termes.donne === "demande" ? { avec: proposition.de, nom: proposition.nom, cityId: proposition.cityId, jours: termes.jours, faits: 0 } : null;
  return {
    scene: poserLaMaison(scene, p.pcEntityId, { ...m, ...(termes ? { annonce: { avec: proposition.de, jour, termes } } : {}), ...(service ? { service } : {}) }),
    faits: [maison(`${p.pcName} dit oui à ${proposition.nom} : ces deux personnes sont promises l'une à l'autre. Les noces restent à célébrer.`), ...(service ? [maison(phraseDuService(service))] : [])],
  };
}

// ——— La semaine : les morts et les propositions —————————————————————————————————

/** Une chance sur quatre, par semaine, que quelqu'un qui aime le personnage se déclare ; une sur deux, qu'une maison sans enfant se décide. */
const CHANCE_DE_SE_DECLARER = 0.25;
const CHANCE_D_ADOPTER = 0.5;
/** V4-387 — une chance sur dix, par semaine, qu'un couple ami qui ne peut pas avoir d'enfant demande de l'aide au personnage. */
const CHANCE_DE_SOLLICITER = 0.1;
/** Au-delà, un foyer sans enfant ne cherche plus à en avoir. */
const AGE_MAX_POUR_UN_ENFANT = 50;

const genreDuBloc = (data: unknown): Genre | undefined => {
  const dits = gendersFromPronounSets(zPronouns.safeParse((data as { pronouns?: unknown } | null)?.pronouns).data?.sets ?? []);
  return dits.length === 1 && dits[0] !== "n" ? dits[0] : undefined;
};

export interface SemaineEnVille {
  scene: SceneState;
  qui: Pick<QuiJoue, "campaignId" | "worldId" | "pcEntityId" | "callerId">;
  city: { cityId: string };
  settlement: SettlementBlockData;
  gameSeed: number;
  toWeek: number;
  /** Les lieux de cette ville. */
  places: ReadonlySet<string>;
  relations: readonly RelationEcrite[];
  personalities: ReadonlyMap<string, PersonalityBlockData>;
  liens: LiensDeFamille;
  /** La ville d'un lieu d'ailleurs, lue seulement pour la maison d'un mort. */
  villeDAilleurs: (lieuId: string) => Promise<{ cityId: string; settlement: SettlementBlockData } | null>;
}

const PARENTS = (relations: readonly RelationEcrite[], id: string) => [
  ...relations.filter((r) => r.type === "parent_of" && r.to === id).map((r) => r.from),
  ...relations.filter((r) => r.type === "adopted_by" && r.from === id).map((r) => r.to),
];
const conjointsEcrits = (relations: readonly RelationEcrite[], id: string) =>
  relations.flatMap((r) => (r.type !== "married_to" && r.type !== "partner_of" ? [] : r.from === id ? [r.to] : r.to === id ? [r.from] : []));

/**
 * Ce que la semaine apporte à la maison du personnage : quelqu'un des siens
 * est mort, et la règle de sa ville dit ce qui lui revient ; quelqu'un d'ici
 * le demande en mariage, ou propose de l'adopter.
 *
 * Coût (docs/QUOTAS.md), une fois par semaine de jeu et seulement là où la
 * parenté vit : les fiches du personnage et des siens en une lecture, les
 * attitudes des gens d'ici en une autre, le calendrier ; les noms et la bourse
 * en plus quand il se passe quelque chose, et la ville d'un mort si elle est ailleurs.
 */
export async function semaineDeLaMaison(supabase: TypedClient, s: SemaineEnVille): Promise<{ scene: SceneState; faits: string[] }> {
  const { qui, scene, settlement } = s;
  const jour = scene.time.day;
  const pj = qui.pcEntityId;
  const ici = parenteEnJeu(settlement);
  if (!ici) return { scene, faits: [] };
  let m = scene.maisons?.[pj] ?? maisonVide(jour);
  const faits: string[] = [];

  const parents = PARENTS(s.relations, pj);
  const conjoints = conjointsEcrits(s.relations, pj);
  const proches = [...new Set([...parents, ...conjoints])].filter((id) => !isComputedPersonId(id));
  const gensDIci = [...s.personalities.keys()].filter((id) => id !== pj).sort();
  const aGuetter = proches.filter((id) => !m.deuils.includes(id));
  const [blocs, attitudes, calendrier] = await Promise.all([
    listBlocksByTypesForEntities(supabase, [pj, ...aGuetter], ["character"]),
    gensDIci.length > 0 ? listAttitudesTowardTarget(supabase, { campaignId: qui.campaignId, sourceEntityIds: gensDIci, targetEntityId: pj }) : Promise.resolve([]),
    getCalendar(supabase, qui.worldId),
  ]);
  const ficheDe = (id: string) => blocs.find((b) => b.entity_id === id)?.data;
  const date = sceneCalendarDate(jour, calendrier);
  const joursParAn = yearLength(calendrier) || 365;
  const vie = scene.trainDeVie?.[pj];
  const aisanceDuPj = aisanceApparente(vie?.vecu ?? null);
  const conditionIci = (id: string, ville: SettlementBlockData): { aisance: Aisance; palier: PalierDeVie } => {
    const archetype = s.personalities.get(id)?.routine ?? null;
    const { aisance } = conditionDe({ seed: graineDeLaCondition(ville, id), archetype }, ville);
    return { aisance, palier: palierDeLaMaison(aisance, archetype) };
  };

  // 1. Les morts des siens, depuis le début de la partie.
  const depart = calendrier.currentDate;
  const morts = aGuetter.filter((id) => {
    const mort = zCharacterBlockData.safeParse(ficheDe(id)).data?.death;
    if (!mort || !depart) return false;
    const ecoule = computeSortKey(mort, calendrier) - computeSortKey(depart, calendrier);
    return ecoule >= 0 && ecoule <= jour;
  });
  const noms = morts.length > 0 ? new Map((await listEntitiesByIds(supabase, morts)).map((e) => [e.id, e.name])) : new Map<string, string>();
  for (const defunt of morts) {
    const nom = noms.get(defunt) ?? "Quelqu'un des siens";
    const lieu = (s.relations.find((r) => r.from === defunt && r.type === "located_in") ?? s.relations.find((r) => r.from === defunt && r.type === "works_at"))?.to;
    // Sans adresse connue, la maison est tenue pour celle d'ici.
    const chez = !lieu || s.places.has(lieu) ? { cityId: s.city.cityId, settlement } : await s.villeDAilleurs(lieu);
    const parente = chez && parenteDuFoyer(chez.settlement);
    if (!chez || !parente) {
      m = avecLeDeuil(m, defunt);
      continue;
    }
    const mortsConnus = new Set([...s.liens.morts, ...m.deuils, defunt]);
    const calc: CalculFamilial = creerCalculFamilial(s.gameSeed, { population: chez.settlement.population, relations: s.relations, parente, naissances: { ville: naissancesDeLaVille(chez.settlement, parente), aisance: (id) => conditionIci(id, chez.settlement).aisance }, morts: mortsConnus, ...genresDe(blocs) });
    const regle = regleDHeritage(parente);
    const { palier } = conditionIci(defunt, chez.settlement);
    const part = partDHeritage({ foyer: calc.familleDe(defunt), regle, calc, personne: pj, domaineCp: anDeTrainDeVie(palier, joursParAn) });
    // L'argent d'abord : si la bourse n'a pas pu bouger, tout se rejoue la semaine suivante.
    if (part.partCp > 0 && !(await bouger(supabase, qui, part.partCp))) continue;
    m = avecLeDeuil(m, defunt);
    if (conjoints.includes(defunt) && m.toits.some((t) => t.par === defunt)) {
      const garde = gardeLeToit(parente.parente.authority);
      if (!garde) m = { ...m, toits: m.toits.filter((t) => t.par !== defunt) };
      faits.push(maison(phraseDuVeuvage(nom, garde)));
    }
    // Un conjoint n'hérite que là où l'usage le lui donne : rien à dire, sinon.
    if (conjoints.includes(defunt) && part.partCp === 0) continue;
    const enfants = calc.familleDe(defunt).proches.filter((x) => x.lien === "child" && x.vivant).length;
    const heritage: HeritageRecu = { defunt, nom, cityId: chez.cityId, jour, droit: part.droit, recuCp: part.partCp, domaineCp: anDeTrainDeVie(palier, joursParAn), enfants: Math.max(1, enfants) };
    m = avecLHeritage(m, heritage);
    if ((part.droit === "all" || part.droit === "place") && parente.parente.residence !== "apart") m = avecLeToit(m, ouvrirUnToit({ cityId: chez.cityId, par: defunt, nom, palier, parente: parente.parente, jour }));
    faits.push(maison(phraseDeLHeritage(heritage, parente.parente, part.entre)));
  }

  // 2. Qui l'aime ou l'estime assez pour se déclarer. Une seule proposition par semaine.
  const ageDuPj = ageFromCharacter(ficheDe(pj), date);
  const adulte = estAdulteDIntimite(ageDuPj, maturiteParDefaut(settlement));
  const usages = usagesDeLIntime(settlement.history_present);
  if (adulte && usages && m.propositions.length === 0) {
    const proposition = await quiSePropose(supabase, { s, m, ici, usages, attitudes, ageDuPj: ageDuPj!, genrePj: genreDuBloc(ficheDe(pj)), pjEstUni: conjoints.length > 0, conjoints, parents, aisanceDuPj, palierDuPj: vie?.vecu ?? vie?.palier ?? "modeste", joursParAn, date, conditionIci });
    if (proposition) {
      m = avecLaProposition(m, proposition);
      const [fiche] = await listEntitiesByIds(supabase, [pj]);
      faits.push(maison(phraseDeLaProposition(proposition, fiche?.name ?? "le personnage")));
    }
  }
  const change = faits.length > 0 || m.deuils.length !== (scene.maisons?.[pj]?.deuils.length ?? 0);
  return change ? { scene: poserLaMaison(scene, pj, m), faits } : { scene, faits: [] };
}

const genresDe = (blocs: readonly { entity_id: string; data: unknown }[]) => ({
  genres: new Map(blocs.flatMap((b) => { const g = genreDuBloc(b.data); return g ? [[b.entity_id, g] as const] : []; })),
});

async function quiSePropose(
  supabase: TypedClient,
  p: {
    s: SemaineEnVille;
    m: MaisonDuPersonnage;
    ici: NonNullable<ReturnType<typeof parenteEnJeu>>;
    usages: NonNullable<ReturnType<typeof usagesDeLIntime>>;
    attitudes: readonly { source_entity_id: string; axes: unknown }[];
    ageDuPj: number;
    genrePj: Genre | undefined;
    pjEstUni: boolean;
    conjoints: readonly string[];
    parents: readonly string[];
    aisanceDuPj: Aisance;
    palierDuPj: PalierDeVie;
    joursParAn: number;
    date: ReturnType<typeof sceneCalendarDate>;
    conditionIci: (id: string, ville: SettlementBlockData) => { aisance: Aisance; palier: PalierDeVie };
  }
): Promise<Proposition | null> {
  const { s, m, ici, usages } = p;
  const jour = s.scene.time.day;
  const dejaDesSiens = new Set([...p.conjoints, ...p.parents]);
  const candidats = p.attitudes
    .flatMap((a) => {
      const axes = (a.axes ?? {}) as Record<string, unknown>;
      const de = (cle: string) => (typeof axes[cle] === "number" ? axes[cle] : 0);
      const id = a.source_entity_id;
      const amitie = de("friendship_hostility");
      const deja = m.sollicitee[id];
      if (dejaDesSiens.has(id) || amitie < LIEN_POUR_UNE_UNION || (deja !== undefined && jour - deja < p.joursParAn)) return [];
      const rng = new SeededRng(deriveSeed(s.settlement.seed, "proposition", id, s.toWeek));
      return [{ id, amitie, attirance: de("attraction_repulsion"), seDeclare: rng.nextInt(1_000) / 1_000 < CHANCE_DE_SE_DECLARER, adopte: rng.nextInt(1_000) / 1_000 < CHANCE_D_ADOPTER, sollicite: p.genrePj !== undefined && rng.nextInt(1_000) / 1_000 < CHANCE_DE_SOLLICITER }];
    })
    .filter((c) => (c.seDeclare && c.attirance >= LIEN_POUR_UNE_UNION) || ((c.adopte || c.sollicite) && c.amitie >= SEUIL_D_AMITIE))
    .sort((a, b) => b.amitie + b.attirance - a.amitie - a.attirance || a.id.localeCompare(b.id))
    .slice(0, 3);
  if (candidats.length === 0) return null;

  const ids = candidats.map((c) => c.id);
  const [fiches, gens] = await Promise.all([listBlocksByTypesForEntities(supabase, ids, ["character"]), listEntitiesByIds(supabase, ids)]);
  for (const c of candidats) {
    const nom = gens.find((g) => g.id === c.id)?.name;
    const fiche = fiches.find((b) => b.entity_id === c.id)?.data;
    const age = ageFromCharacter(fiche, p.date) ?? s.liens.ages[c.id] ?? null;
    if (!nom || s.liens.morts.has(c.id) || !estAdulteDIntimite(age, maturiteParDefaut(s.settlement))) continue;
    const genre = genreDuBloc(fiche);
    const sienne = p.conditionIci(c.id, s.settlement);
    const commun = { de: c.id, nom, cityId: s.city.cityId, jour };
    if (c.seDeclare && c.attirance >= LIEN_POUR_UNE_UNION) {
      const personnalite = zPersonalityBlockData.safeParse(s.personalities.get(c.id)).data;
      const sesConjoints = [...conjointsEcrits(s.relations, c.id), ...s.liens.relations.filter((r) => r.type === "married_to" && (r.from === c.id || r.to === c.id))];
      const seconde = p.pjEstUni || sesConjoints.length > 0;
      const aise = (a: Aisance) => a === "comfortable" || a === "wealthy";
      const droit =
        (sesConjoints.length === 0 || aDroitAUneAutreUnion(ici.parente.unions, { genre, aLesMoyens: aise(sienne.aisance) })) &&
        (!p.pjEstUni || aDroitAUneAutreUnion(ici.parente.unions, { genre: p.genrePj, aLesMoyens: aise(p.aisanceDuPj) }));
      // La même décision que pour une demande du personnage : ici, c'est lui qui aura le dernier mot.
      const reponse = repondreALaDemande({
        adultes: true,
        usages,
        pnjUni: sesConjoints.length > 0,
        pjUni: p.pjEstUni,
        penchant: penchantsOf(c.id, personnalite?.intimacy?.orientation ?? null, genre === undefined ? [] : [genre === "f" ? "she" : "he"]).romantic,
        memeGenre: genre && p.genrePj ? genre === p.genrePj : null,
        amitie: c.amitie,
        attirance: c.attirance,
        promis: false,
        accord: new SeededRng(deriveSeed(s.settlement.seed, "accord", c.id, s.toWeek)).nextInt(1_000) / 1_000,
        aisance: sienne.aisance,
        // Qui a déjà quelqu'un ne se déclare que si on y consent chez soi : ses conjoints ont parlé avant.
        ...(seconde ? { seconde: { droit, accord: !p.pjEstUni, reconnue: !ici.uneSeuleReconnue } } : {}),
      });
      if (reponse === "promised" || reponse === "together") {
        const termes = termesDeLUnion({ parente: ici.parente, arrange: usages.arranged_by, lois: ici.lois, demande: { ...(genre ? { genre } : {}), palier: sienne.palier }, demandee: { ...(p.genrePj ? { genre: p.genrePj } : {}), palier: p.palierDuPj }, joursParAn: p.joursParAn });
        return { genre: "union", ...commun, termes, ...(sesConjoints.length > 0 ? { seconde: true as const } : {}) };
      }
    }
    if (c.sollicite && c.amitie >= SEUIL_D_AMITIE && !(m.enfants ?? []).some((e) => !e.arrive)) {
      const demande = demandeDAide({ ville: s.settlement, foyer: s.liens.calcul.familleDe(c.id), age, genrePj: p.genrePj!, genre, aisance: sienne.aisance, joursParAn: p.joursParAn });
      if (demande) return { ...commun, ...demande };
    }
    if (c.adopte && c.amitie >= SEUIL_D_AMITIE && p.parents.length === 0) {
      const parente = parenteDuFoyer(s.settlement);
      const foyer = s.liens.calcul.familleDe(c.id);
      const connu = age === null ? foyer : { ...foyer, age };
      if (parente && proposeraitDAdopter({ foyer: connu, regle: regleDHeritage(parente), calc: s.liens.calcul, ageDeLAdopte: p.ageDuPj, adulte: true }))
        return { genre: "adoption", ...commun, toit: ouvrirUnToit({ cityId: s.city.cityId, par: c.id, nom, palier: sienne.palier, parente: ici.parente, jour }) };
    }
  }
  return null;
}

/**
 * V4-387 — un couple de même genre, ou sans enfant, demande au personnage de
 * porter ou de donner. Qui en a les moyens propose un contrat là où le commerce
 * l'emporte ; les autres le demandent par amitié. Un tel accord ne se
 * contraint pas : le personnage répond, et un refus n'a pas de suite.
 */
function demandeDAide(p: { ville: SettlementBlockData; foyer: Foyer; age: number | null; genrePj: Genre; genre: Genre | undefined; aisance: Aisance; joursParAn: number }): Pick<Proposition, "genre" | "accord"> | null {
  const parente = parenteDuFoyer(p.ville);
  const conjoint = p.foyer.proches.find((x) => x.lien === "spouse" && x.vivant);
  if (!parente || !conjoint || (p.age ?? p.foyer.age) > AGE_MAX_POUR_UN_ENFANT || p.foyer.proches.some((x) => x.lien === "child" && x.vivant)) return null;
  const memeGenre = p.genre !== undefined && p.genre === conjoint.genre;
  // Deux hommes cherchent qui porte, deux femmes qui donne ; un couple qui ne peut pas, l'un ou l'autre.
  if (memeGenre && p.genre === p.genrePj) return null;
  const ville = naissancesDeLaVille(p.ville, parente);
  const voie = p.genrePj === "f" ? "carried" : "donor";
  const contrat = ville.commerce > 0 && (p.aisance === "comfortable" || p.aisance === "wealthy");
  return {
    genre: voie === "carried" ? "carry" : "give",
    accord: { prixCp: contrat ? prixDeLAccord(voie, p.joursParAn) : 0, attente: joursDAttente(voie, p.joursParAn), reconnu: enfantReconnu(voie, { ...(p.genre ? { genre: p.genre } : {}), conjoint: conjoint.genre ? { genre: conjoint.genre } : {} }, p.aisance, ville) },
  };
}

/** La ville d'un lieu, pour la maison d'un mort : le premier bloc « Ville » de la chaîne donnée. */
export async function villeDeLaChaine(supabase: TypedClient, chaine: string[]): Promise<{ cityId: string; settlement: SettlementBlockData } | null> {
  const blocs = await listBlocksByTypeForEntities(supabase, chaine, "settlement");
  const cityId = chaine.find((id) => blocs.some((b) => b.entity_id === id));
  const lu = cityId ? zSettlementBlockData.safeParse(blocs.find((b) => b.entity_id === cityId)!.data) : null;
  if (!cityId || !lu?.success) return null;
  return { cityId, settlement: lu.data };
}

// ——— « Ta maison », pour l'écran ————————————————————————————————————————————————

/**
 * V4-331 — « Ta maison », pour la personne qui joue : ce qu'on lui propose, ce
 * que sa maison attend, ses dettes, ses toits, ses conjoints. Que des choses
 * qu'on lui a dites (règle 5) : ni la valeur d'une maison qu'elle n'a pas
 * reçue, ni les tirages.
 *
 * Lu au geste (ouvrir la rubrique), jamais en sondage. Coût : la partie et la
 * scène ; puis, s'il y a une maison, ses unions et leurs noms.
 */
export async function lireTaMaison(supabase: TypedClient, p: { campaignId: string; userId: string }): Promise<LigneDeMaison[]> {
  const qui = await personnageDuJoueur(supabase, p);
  if ("refus" in qui) return [];
  const scene = await getSceneState(supabase, p.campaignId);
  const m = scene?.maisons?.[qui.entityId];
  if (!scene || !m) return [];
  const unions = await listUnionsOf(supabase, { worldId: qui.worldId, entityIds: [qui.entityId] });
  const autre = (u: (typeof unions)[number]) => (u.source_entity_id === qui.entityId ? u.target_entity_id : u.source_entity_id);
  const ids = [...new Set([...unions.map(autre), ...(m.annonce ? [m.annonce.avec] : [])])];
  const noms = new Map(ids.length > 0 ? (await listEntitiesByIds(supabase, ids)).map((e) => [e.id, e.name]) : []);
  return lignesDeLaMaison(m, {
    cityId: villeDeLaScene(scene),
    jour: scene.time.day,
    noms,
    // Des promesses devenues un mariage gardent leurs deux liens : on n'en dit qu'un.
    unions: [...new Set(unions.map(autre))].map((avec) => ({ avec, mariage: unions.some((u) => autre(u) === avec && u.relation_type === "married_to") })),
  });
}
