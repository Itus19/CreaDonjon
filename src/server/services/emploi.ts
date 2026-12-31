import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { accorder, candidat, embaucher, employeNomme, fonctionDEmployeur, gagesDUneSaison, paroleDEmploi, refusDEmploi, reglerLEquipe, renvoyer, vivreUneEquipe, type GesteDEmploi } from "@/src/core/fonctions/employer";
import type { CompteDeSaison } from "@/src/core/fonctions/comptes";
import { cranDe, type FonctionTenue } from "@/src/core/fonctions/fonction";
import { placesPourTravailler } from "@/src/core/fonctions/posseder";
import { prendre, rangDeSaison } from "@/src/core/fonctions/registre";
import { villeDesFonctions, type VilleDesFonctions } from "@/src/core/fonctions/ville";
import { ageFromCharacter } from "@/src/core/genealogy/lifeDates";
import { saisonDeLaSimulation, sceneCalendarDate, type SceneState } from "@/src/core/rules/scene";
import { villeDeLaScene } from "@/src/core/rules/sceneLife";
import { peserSurLesVies } from "@/src/core/rules/viesDesGens";
import type { SettlementBlockData } from "@/src/core/schemas/blocks/settlement";
import { conditionDe, graineDeLaCondition } from "@/src/core/worldgen/condition";
import type { ViesSuivies } from "@/src/core/worldgen/filDeVieEtat";
import { deriveSeed } from "@/src/core/worldgen/seed";
import { refusDeLaLoi } from "@/src/i18n/biensFr";
import { EMPLOI_FR, phraseDeLArret, phraseDeRenvoi, phraseDesDemandes, phraseDesFormes, PHRASE_DEMPLOI, phrasesDesDeparts, texteDeLEmploye, texteDeLEquipe, type LigneDEmploi } from "@/src/i18n/emploiFr";
import { phraseDesSaisons } from "@/src/i18n/fonctionsFr";
import { listBlocksByTypesForEntities } from "@/src/server/repos/blocks";
import { listEntitiesByIds } from "@/src/server/repos/entities";
import { listAttitudesTowardTarget } from "@/src/server/repos/psyche";
import { getSceneState } from "@/src/server/repos/sceneStates";
import { loiDuLieu, nomDIci, presentNomme } from "@/src/server/services/biens";
import type { QuiJoue } from "@/src/server/services/maisonDuPersonnage";
import { dire } from "@/src/server/services/recueilDesFaits";
import { poserLesTenues, tenuesAccordees } from "@/src/server/services/registreDesBiens";
import { personnageDuJoueur } from "@/src/server/services/soloFin";
import { getCalendar } from "@/src/server/services/worlds";
import type { Database } from "@/src/types/database";

type TypedClient = SupabaseClient<Database>;
type Suite = { scene: SceneState; faits: string[] };

/**
 * V4-296 (`specs/societes.md` §12.2) — les gens employés, côté serveur. Les
 * règles sont dans `core/fonctions/employer.ts`, l'état dans le registre de la
 * scène : « Annuler ce tour » le remet. Les gages à la journée (V4-97) restent
 * ce qu'ils sont ; qui passe à la saison en sort.
 *
 * Coût (docs/QUOTAS.md) : une phrase qui n'en parle pas ne lit rien. Sinon le
 * calendrier ; pour une personne nommée, ses fiches et son attitude. À la
 * saison, une lecture des attitudes, seulement si quelqu'un a une page.
 */

const note = (texte: string): string => dire({ sorte: "note", texte });
const pageDIci = (scene: SceneState): { cityId: string; ville: SettlementBlockData; v: VilleDesFonctions } | null => {
  const cityId = villeDeLaScene(scene);
  return cityId && scene.life ? { cityId, ville: scene.life.settlement, v: villeDesFonctions(scene.life.settlement) } : null;
};
const equipeIci = (tenues: readonly FonctionTenue[], cityId: string) => tenues.find((t) => t.employes && !t.usurpee && t.fonction.cityId === cityId);

/** Ce que pensent de lui celles et ceux qui ont une page. */
export async function amitiesDesGens(supabase: TypedClient, p: { campaignId: string; pcEntityId: string }, tenues: readonly FonctionTenue[]): Promise<Map<string, number>> {
  return amitiesDe(supabase, p, tenues.flatMap((t) => [...(t.employes ?? []), ...(t.delegue ? [t.delegue] : [])].flatMap((e) => (e.id ? [e.id] : []))));
}
export async function amitiesDe(supabase: TypedClient, p: { campaignId: string; pcEntityId: string }, ids: string[]): Promise<Map<string, number>> {
  if (ids.length === 0) return new Map();
  const lues = await listAttitudesTowardTarget(supabase, { campaignId: p.campaignId, sourceEntityIds: ids, targetEntityId: p.pcEntityId });
  return new Map(lues.flatMap((a) => { const n = (a.axes as Record<string, unknown> | null)?.friendship_hostility; return typeof n === "number" ? [[a.source_entity_id, n] as const] : []; }));
}

/** Les saisons passées d'une équipe, et ce qu'il y a à en dire. */
export function saisonsDUneEquipe(t: FonctionTenue, p: { saison: number; bourseCp: number; ville: SettlementBlockData; v: VilleDesFonctions; places: number; gere?: boolean; vies: ViesSuivies | undefined; amities: ReadonlyMap<string, number> }): { tenue: FonctionTenue | null; bourseCp: number; faits: string[]; comptes: CompteDeSaison[] } {
  const r = vivreUneEquipe(t, { saison: p.saison, bourseCp: p.bourseCp, places: p.places, ...(p.gere ? { gere: true } : {}), ville: p.v, page: p.ville, graine: p.ville.seed, vies: new Map((p.vies?.gens ?? []).map((v) => [v.id, v])), amities: p.amities });
  if (r.comptes.length === 0) return { tenue: t, bourseCp: 0, faits: [], comptes: [] };
  const demandes = phraseDesDemandes(r.tenue?.employes ?? []);
  return {
    tenue: r.tenue,
    bourseCp: r.bourseCp,
    comptes: r.comptes,
    faits: [
      phraseDesSaisons(r.tenue ?? { ...t, duCp: 0 }, r.comptes, r.bourseCp),
      ...phrasesDesDeparts(r.partis),
      ...(r.formes.length > 0 ? [phraseDesFormes(r.formes)] : []),
      ...(r.arrets > 0 ? [phraseDeLArret(r.arrets)] : []),
      ...(demandes ? [demandes] : []),
    ],
  };
}

/** Embaucher à la saison, renvoyer, payer mieux ou moins, ménager, céder. */
export async function repondreDeSesGens(supabase: TypedClient, p: QuiJoue & { scene: SceneState; texte: string }): Promise<Suite> {
  const { scene, pcEntityId: pc } = p;
  const rien: Suite = { scene, faits: [] };
  const parole = scene.activeCombatId ? null : paroleDEmploi(p.texte);
  const ici = parole && pageDIci(scene);
  if (!parole || !ici || !ici.v.services) return rien;
  const equipe = equipeIci(scene.fonctions?.[pc] ?? [], ici.cityId);
  const seulement = (t: string): Suite => ({ scene, faits: [note(t)] });

  if (parole !== "embaucher") {
    // « Je congédie Mira » peut parler d'une personne à gages (V4-97) : sans équipe ni nom connu, on se tait.
    if (parole === "renvoyer") {
      const qui = equipe && employeNomme(p.texte, equipe.employes!);
      if (!equipe || !qui) return rien;
      const reste = renvoyer(equipe, qui);
      const tenues = scene.fonctions![pc]!.flatMap((t) => (t !== equipe ? [t] : reste.employes!.length > 0 ? [reste] : []));
      return { scene: peser(poserLesTenues(scene, pc, tenues), qui.id, "dismiss"), faits: [note(reste.employes!.length > 0 ? EMPLOI_FR.renvoie(qui.nom) : EMPLOI_FR.renvoieSeul(qui.nom))] };
    }
    if (!equipe) return seulement(EMPLOI_FR.personne);
    const n = parole === "accorder" ? accorder(equipe) : reglerLEquipe(equipe, parole);
    if (!n) return seulement(parole === "accorder" ? EMPLOI_FR.rienDemande : EMPLOI_FR.dejaCela);
    const dit = parole === "accorder" ? EMPLOI_FR.accorde : parole === "augmenter" || parole === "baisser" ? EMPLOI_FR.gages(cranDe(n.fonction, "wages")) : EMPLOI_FR.rythme(cranDe(n.fonction, "conditions"));
    return { scene: poserLesTenues(scene, pc, scene.fonctions![pc]!.map((t) => (t === equipe ? n : t))), faits: [note(dit)] };
  }

  const calendrier = await getCalendar(supabase, p.worldId);
  const quand = saisonDeLaSimulation(scene.time.day, calendrier);
  if (!quand) return rien;
  const saison = rangDeSaison(quand);
  const tenues = tenuesAccordees(scene, pc, saison);
  const places = placesPourTravailler(tenues, ici.cityId);
  if (places === 0) return seulement(EMPLOI_FR.sansAtelier);
  const manque = await loiDuLieu(supabase, scene, { pc, cityId: ici.cityId, ville: ici.ville }, { genre: "employer", objet: "people" });
  if (manque) return seulement(refusDeLaLoi(manque));

  const neuve = prendre(tenues, fonctionDEmployeur(ici.cityId, EMPLOI_FR.nom), saison);
  const avec = equipe ? tenues : typeof neuve === "string" ? null : neuve;
  const depart = avec && (equipeIci(avec, ici.cityId) ?? avec[avec.length - 1]!);
  if (!avec || !depart) return rien;
  const gages = cranDe(depart.fonction, "wages");

  const nomme = await presentNomme(supabase, p);
  let qui: Parameters<typeof embaucher>[1];
  let amitie: number | null = null;
  if (nomme) {
    const [blocs, amities] = await Promise.all([listBlocksByTypesForEntities(supabase, [nomme.id], ["personality", "character"]), amitiesDe(supabase, p, [nomme.id])]);
    const routine = (blocs.find((b) => b.block_type === "personality")?.data as { routine?: unknown } | undefined)?.routine;
    const archetype = typeof routine === "string" ? routine : null;
    const age = ageFromCharacter(blocs.find((b) => b.block_type === "character")?.data, sceneCalendarDate(scene.time.day, calendrier));
    const seed = graineDeLaCondition(ici.ville, nomme.id);
    amitie = amities.get(nomme.id) ?? null;
    const refus = refusDEmploi({ condition: conditionDe({ seed, archetype }, ici.ville), adulte: archetype !== "enfant" && (age === null || age >= 18), amitie, gages });
    if (refus) return seulement(EMPLOI_FR.refus(refus, nomme.nom));
    // Qui n'est pas du métier commence par apprendre.
    qui = { id: nomme.id, nom: nomme.nom, seed, talent: archetype === "artisan" ? candidat(seed, "high").talent : "low" };
  } else {
    const graine = deriveSeed(ici.ville.seed, "embauche", depart.fonction.id, saison, depart.employes?.length ?? 0);
    qui = { ...candidat(graine, gages), nom: nomDIci(ici.ville, graine) };
  }
  const t = embaucher(depart, qui, { saison, places, amitie });
  if (typeof t === "string") return seulement(EMPLOI_FR.refus(t, qui.nom));
  const suite = poserLesTenues(scene, pc, avec.map((x) => (x === depart ? t : x)));
  // Une même personne n'est pas payée deux fois : elle quitte les gages à la journée.
  const sansGages = qui.id && suite.gages?.[pc]?.some((e) => e.entityId === qui.id) ? { ...suite, gages: { ...suite.gages, [pc]: suite.gages[pc]!.filter((e) => e.entityId !== qui.id) } } : suite;
  return { scene: peser(sansGages, qui.id, "hire"), faits: [note(EMPLOI_FR.embauche(t.employes![t.employes!.length - 1]!, gagesDUneSaison(t.fonction, ici.v)))] };
}

/** Une place trouvée ou perdue pèse sur la vie de la personne (V4-274). */
const peser = (scene: SceneState, id: string | undefined, quoi: "hire" | "dismiss"): SceneState => (id ? peserSurLesVies(scene, { actes: [], service: { kind: quoi, entity_id: id, status: quoi === "hire" ? "hired" : "dismissed" } }) : scene);

/**
 * « Tes gens », pour la personne qui joue. Lu au geste, jamais en sondage.
 * Coût : la partie et la scène ; l'appartenance quand des établis sont vides ;
 * les noms des autres villes.
 */
export async function lireTesGens(supabase: TypedClient, p: { campaignId: string; userId: string }): Promise<LigneDEmploi[]> {
  const qui = await personnageDuJoueur(supabase, p);
  if ("refus" in qui) return [];
  const scene = await getSceneState(supabase, p.campaignId);
  if (!scene) return [];
  const pc = qui.entityId;
  const tenues = scene.fonctions?.[pc] ?? [];
  const lieu = pageDIci(scene);
  const ici = lieu?.v.services ? lieu : null;
  const equipes = tenues.filter((t) => t.employes);
  const ailleurs = equipes.filter((t) => t.fonction.cityId !== ici?.cityId);
  const noms = ailleurs.length > 0 ? await listEntitiesByIds(supabase, ailleurs.map((t) => t.fonction.cityId)) : [];
  const auLoin = ailleurs.map((t): LigneDEmploi => ({ id: t.fonction.id, ville: noms.find((n) => n.id === t.fonction.cityId)?.name ?? "Quelque part", texte: t.employes!.map((e) => e.nom).join(", ") + ".", gestes: [] }));
  if (!ici) return auLoin;

  const equipe = equipeIci(tenues, ici.cityId);
  const n = equipe?.employes?.length ?? 0;
  const places = placesPourTravailler(tenues, ici.cityId);
  const libres = Math.max(0, places - n);
  if (!equipe && libres === 0) return auLoin;
  const permis = libres > 0 && (await loiDuLieu(supabase, scene, { pc, cityId: ici.cityId, ville: ici.ville }, { genre: "employer", objet: "people" })) === null;
  if (!equipe && !permis) return auLoin;
  const f = equipe?.fonction ?? fonctionDEmployeur(ici.cityId, EMPLOI_FR.nom);
  const reglages = (["augmenter", "baisser", "menager", "presser"] as const).filter((g) => equipe && reglerLEquipe(equipe, g));
  const gestes: Exclude<GesteDEmploi, "renvoyer">[] = [...(equipe?.employes?.some((e) => e.demande) ? ["accorder" as const] : []), ...(permis ? ["embaucher" as const] : []), ...reglages];
  return [
    { ...(equipe ? { id: equipe.fonction.id } : {}), texte: texteDeLEquipe(n, { gages: cranDe(f, "wages"), rythme: cranDe(f, "conditions"), parSaison: gagesDUneSaison(f, ici.v), libres }), gestes: gestes.map((cle) => ({ cle, phrase: PHRASE_DEMPLOI[cle] })) },
    ...(equipe?.employes ?? []).map((e): LigneDEmploi => ({ id: equipe!.fonction.id, texte: texteDeLEmploye(e), gestes: [{ cle: "renvoyer", phrase: phraseDeRenvoi(e.nom) }] })),
    ...auLoin,
  ];
}
