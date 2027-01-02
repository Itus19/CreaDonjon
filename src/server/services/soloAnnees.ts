import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { CalendarConfig } from "@/src/core/calendar/types";
import { yearLength } from "@/src/core/calendar/sortKey";
import { ageFromCharacter, lifeDatesFromCharacter } from "@/src/core/genealogy/lifeDates";
import {
  faitsDeLAbsence,
  joursDAbsence,
  MORTS_MAX,
  phraseDUneMortPendantLAbsence,
  phraseDUneNaissance,
  sceneApresLAbsence,
  tirerLesMorts,
  tirerLesNaissances,
  type DureeDAbsence,
  type PersonneDuMonde,
} from "@/src/core/rules/annees";
import { anneeDuJourDeJeu, sceneCalendarDate, type SceneState } from "@/src/core/rules/scene";
import { donsPortes } from "@/src/core/rules/dons";
import { regler, vieDansLaPartie } from "@/src/core/rules/vieillir";
import { archidruide } from "@/src/core/rules/druide";
import { regnesDeLaFrise, successionsApres } from "@/src/core/worldgen/history/apres";
import { viesDesEspeces } from "./longevites";
import { jeuDeNaissance } from "./competencesDuRuleset";
import { rulesetDeLaCampagne } from "./memoireDesRegles";
import { givenName } from "@/src/core/worldgen/history/lineages";
import { languesDesEtats } from "@/src/core/worldgen/langue";
import { VIE_DE_REFERENCE, viesDesEtats } from "@/src/core/worldgen/longevite";
import { langueDuLieu } from "@/src/core/rules/sceneLife";
import { houseNameOfTitle } from "@/src/core/worldgen/history/timeline";
import { defaultBlockData } from "@/src/core/schemas/blocks/registry";
import { addRelation } from "@/src/server/services/relations";
import { listFamilyRelationsForWorld } from "@/src/server/repos/relations";
import { createBlockWithData, updateBlockContent } from "@/src/server/services/blocks";
import { createEntity } from "@/src/server/services/entities";
import { listBlocksByTypeForEntities, type BlockRow } from "@/src/server/repos/blocks";
import { listPcEntityIdsForWorld } from "@/src/server/repos/campaigns";
import { listEntitiesByKinds } from "@/src/server/repos/entities";
import { listRuntimeStatesForCampaign } from "@/src/server/repos/runtimeState";
import { horsDuTemps } from "@/src/core/rules/horsDuTemps";
import { zRuntimeState } from "@/src/core/schemas/runtimeState";
import { ecrireSurLaPage } from "@/src/server/services/pageDuDefunt";
import { TRAITS_DU_VISAGE } from "@/src/core/worldgen/traits";
import { poserLesTraitsDeFamille } from "@/src/server/services/traitsDeFamille";
import { vivreLeursAnnees } from "@/src/server/services/viesDesPnj";
import { applyRuntimeStateChange } from "@/src/server/services/runtimeState";
import { readReglagesDesAnnees } from "@/src/server/services/tableSettings";
import { getCalendar } from "@/src/server/services/worlds";
import { faireVivreLesAnnees, type AnneesDuMonde } from "@/src/server/services/mondeApresLePresent";

type TypedClient = SupabaseClient<Database>;

/**
 * V3.2-158 (ADR 0135, option B choisie par l'auteur) — Laisser passer des
 * années entre la mort et la relève. Le moteur fait vivre le monde de CETTE
 * partie (ADR 0126 : chaque partie a le sien), à graine fixe :
 * 1. qui meurt pendant l'absence, d'après l'âge et l'espèce : son état de
 *    jeu dans la partie (trois échecs aux jets contre la mort), sa date de
 *    mort sur sa fiche quand le calendrier la donne, un paragraphe public ;
 * 2. qui naît, des couples du wiki en âge d'avoir des enfants : une page
 *    neuve, sa fiche (naissance), ses liens `parent_of` ;
 * 3. pour un monde né d'une carte (frise et monde généré) : les règnes, les
 *    guerres, les villes prises et les populations ; la frise reçoit les
 *    entrées publiques, le monde généré les nouvelles frontières et
 *    populations, la page de chaque ville qui en a une sa population et son
 *    État (`part_of`) ;
 * 4. la scène avance du nombre de jours, et garde les faits que l'ouverture
 *    racontera (la narration ne les invente pas, règle 8).
 * Les âges suivent d'eux-mêmes (règle 16). Les intrigues et les semaines des
 * villes se rattrapent déjà à l'arrivée, bornées à six mois. Les sentiments
 * envers le défunt s'estompent au moment de l'héritage (`axesHerites`).
 *
 * `epargnes` : les personnes qui ne meurent pas (l'héritier choisi).
 *
 * Coût (docs/QUOTAS.md) : une fois par mort, sur demande. Huit lectures,
 * puis trois écritures par mort (au plus quarante), une dizaine par
 * naissance (au plus vingt), deux par ville prise ou changée qui a sa page,
 * une de frise et une de monde généré.
 */
export async function laisserPasserLesAnnees(
  supabase: TypedClient,
  p: { campaignId: string; worldId: string; userId: string; defuntId: string; mois: DureeDAbsence; scene: SceneState; epargnes: readonly string[] }
): Promise<SceneState> {
  const [calendrier, { graine, vieillesse }, gens, pjs, familles] = await Promise.all([
    getCalendar(supabase, p.worldId),
    readReglagesDesAnnees(supabase, p.campaignId),
    listEntitiesByKinds(supabase, p.worldId, ["character", "npc"]),
    listPcEntityIdsForWorld(supabase, p.worldId),
    listFamilyRelationsForWorld(supabase, p.worldId),
  ]);
  const jours = joursDAbsence(p.mois, calendrier);
  const jourDuMois = (m: number) => p.scene.time.day + Math.round((jours * m) / p.mois) - 1;
  const aujourdhui = sceneCalendarDate(p.scene.time.day, calendrier);
  const exclus = new Set([p.defuntId, ...pjs, ...p.epargnes]);
  const candidats = gens.filter((g) => !exclus.has(g.id)).map((g) => g.id);
  const kindDe = new Map(gens.map((g) => [g.id, g.entity_kind]));

  const [fiches, etats] = await Promise.all([
    listBlocksByTypeForEntities(supabase, candidats, "character"),
    listRuntimeStatesForCampaign(supabase, { campaignId: p.campaignId, entityIds: candidats }),
  ]);
  const ficheDe = new Map(fiches.map((b) => [b.entity_id, b]));
  const dejaMorts = new Set(etats.filter((e) => zRuntimeState.safeParse(e.state).data?.death_saves.fail === 3).map((e) => e.entity_id));
  // V4-110 : une personne pétrifiée ne vieillit pas (ni mort de l'âge, ni enfant pendant l'absence).
  const petrifies = new Set(etats.filter((e) => {
    const conditions = zRuntimeState.safeParse(e.state).data?.conditions ?? [];
    return conditions.includes("petrified") || horsDuTemps(conditions);
  }).map((e) => e.entity_id));
  // V4-41 : la longévité vient de la fiche de l'espèce, pas d'une table.
  const cleDe = (id: string): string | null => {
    const espece = (ficheDe.get(id)?.data as { species?: { kind?: string; key?: string } | null } | null | undefined)?.species;
    return espece?.kind === "rule" ? (espece.key ?? null) : null;
  };
  const [vies, rulesetId] = await Promise.all([viesDesEspeces(supabase, p.worldId, candidats.flatMap((id) => cleDe(id) ?? [])), rulesetDeLaCampagne(supabase, p.campaignId)]);
  const jeu = rulesetId ? await jeuDeNaissance(supabase, rulesetId) : null;
  // V5-28 : sans classes, qui a des heures vieillit comme le personnage, par ses jets ; les autres gardent le risque de leur âge. Sans vieillesse, plus personne n'en meurt.
  const vecus = jeu
    ? etats.flatMap((e) => {
        const etat = zRuntimeState.safeParse(e.state).data;
        const data = ficheDe.get(e.entity_id)?.data ?? null;
        const age = data ? ageFromCharacter(data, aujourdhui) : null;
        if (!etat?.practice || age === null || dejaMorts.has(e.entity_id) || petrifies.has(e.entity_id)) return [];
        const espece = cleDe(e.entity_id) ?? "";
        const portes = (data as { gifts?: { key: string; of?: string }[] }).gifts ?? [];
        const dons = donsPortes(jeu.dons, [...(jeu.donsDesEspeces[espece] ?? []).map((key) => ({ key })), ...portes]);
        const jour = p.scene.time.day;
        const avant = { ...etat.practice, aged: etat.practice.aged ?? { age: Math.floor(age), day: jour } };
        const r = regler(avant, { id: e.entity_id, graine, vie: vieDansLaPartie((vies.get(espece) ?? 1) * VIE_DE_REFERENCE, vieillesse), dons, catalogue: jeu.competences }, { ageConnu: age, jour: jour + jours, joursParAn: yearLength(calendrier) || 365 });
        return [{ id: e.entity_id, age: avant.aged.age, r }];
      })
    : [];
  const vieillis = new Map(vecus.map((v) => [v.id, v]));
  // V5-47 : un PNJ à la fiche allégée garde ses heures dans cette fiche ; il travaille et vieillit pendant l'absence.
  const auMetier = jeu
    ? await vivreLeursAnnees(supabase, { worldId: p.worldId, callerId: p.userId, graine, vieillesse, depuis: p.scene.time.day, jour: p.scene.time.day + jours, petrifies, fiches: await listBlocksByTypeForEntities(supabase, candidats.filter((id) => !ficheDe.has(id) && !dejaMorts.has(id)), "statblock") })
    : new Map<string, { age: number; mort: number | null }>();
  const personnes: PersonneDuMonde[] = candidats
    .filter((id) => !dejaMorts.has(id) && !lifeDatesFromCharacter(ficheDe.get(id)?.data).death)
    .map((id) => {
      const data = ficheDe.get(id)?.data ?? null;
      // V4-167 : l'Archidruide (druide de niveau 20) ne vieillit que d'un an par décennie.
      const classes = (data as { classes?: unknown } | null)?.classes;
      const lent = Array.isArray(classes) && archidruide(classes.filter(estUneClasse));
      return { id, age: data ? ageFromCharacter(data, aujourdhui) : (auMetier.get(id)?.age ?? null), vie: vies.get(cleDe(id) ?? "") ?? 1, ...(petrifies.has(id) ? { petrifie: true } : {}), ...(lent ? { vieillitLentement: true } : {}), ...((jeu && !vieillesse) || vieillis.has(id) || auMetier.has(id) ? { sansMortDeLAge: true } : {}) };
    });

  // 1. Les morts.
  const tires = tirerLesMorts({ personnes, mois: p.mois, graine, depuisJour: p.scene.time.day });
  const deVieillesse = [...vecus.map(({ id, age, r }) => ({ id, age, mort: r?.mort ?? null })), ...[...auMetier].map(([id, v]) => ({ id, ...v }))].flatMap(({ id, age, mort }) => (mort !== null ? [{ id, moisDeLaMort: Math.min(p.mois, Math.max(1, (mort - age) * 12)) }] : []));
  // Qui meurt deux fois meurt à la première.
  const morts = [...new Map([...tires, ...deVieillesse].sort((a, b) => b.moisDeLaMort - a.moisDeLaMort).map((m) => [m.id, m])).values()].slice(0, MORTS_MAX);
  const partis = new Set(morts.map((m) => m.id));
  for (const { id, r } of vecus.slice(0, MORTS_MAX)) {
    if (r && !partis.has(id)) await applyRuntimeStateChange(supabase, { entityId: id, campaignId: p.campaignId, patch: { practice: r.pratique }, note: "Les années de l'absence", actor: "system" });
  }
  for (const mort of morts) {
    const date = sceneCalendarDate(jourDuMois(mort.moisDeLaMort), calendrier);
    await applyRuntimeStateChange(supabase, { entityId: mort.id, campaignId: p.campaignId, patch: { death_saves: { success: 0, fail: 3 } }, note: "Décès pendant l'absence", actor: "system" });
    const fiche = ficheDe.get(mort.id);
    if (fiche && date) await dater(supabase, { fiche, date, userId: p.userId });
    await ecrireSurLaPage(supabase, { entityId: mort.id, userId: p.userId, texte: phraseDUneMortPendantLAbsence(date?.year ?? null) });
  }

  // 2. Les naissances, des couples vivants du wiki.
  const vivants = new Map(personnes.map((x) => [x.id, x]));
  const couples = familles
    .filter((r) => (r.relation_type === "married_to" || r.relation_type === "partner_of") && vivants.has(r.source_entity_id) && vivants.has(r.target_entity_id))
    .map((r) => ({ a: vivants.get(r.source_entity_id)!, b: vivants.get(r.target_entity_id)! }));
  const naissances = tirerLesNaissances({ couples, mois: p.mois, graine, depuisJour: p.scene.time.day, morts: new Map(morts.map((m) => [m.id, m.moisDeLaMort])), prenom: (rng) => givenName(rng, langueDuLieu(p.scene)) });
  const noms = new Map(gens.map((g) => [g.id, g.name]));
  const nes: string[] = [];
  for (const n of naissances) {
    const jour = jourDuMois(n.moisDeNaissance);
    const ageAuRetour = Math.floor((p.mois - n.moisDeNaissance) / 12);
    const enfant = await faireNaitre(supabase, { ...p, naissance: n, date: sceneCalendarDate(jour, calendrier), ageAuRetour, kind: kindDe.get(n.parents[0]) ?? "character", ficheParent: ficheDe.get(n.parents[0]) ?? null, noms });
    if (enfant) nes.push(enfant);
  }
  // V4-33 : ce qui se voit d'un visage d'enfant ; sa taille et sa carrure se diront quand on le ou la rencontrera.
  await poserLesTraitsDeFamille(supabase, { worldId: p.worldId, scene: p.scene, ids: nes, traits: ["skin", "hair_color", "eyes", ...TRAITS_DU_VISAGE], callerId: p.userId });

  // 3. Le monde : règnes, guerres, villes.
  const monde = await faireVivreLeMonde(supabase, { ...p, graine, calendrier, anneeDuJour: aujourdhui?.year ?? null, anneeDuRetour: anneeDuJourDeJeu(p.scene.time.day + jours, calendrier), longueurAn: yearLength(calendrier) || 365, joursDAbsence: jours });
  const faits = faitsDeLAbsence({ mois: p.mois, successions: monde.successions, morts: morts.length, guerres: monde.guerres, conquetes: monde.conquetes, villes: monde.villes, naissances: nes.length });
  return sceneApresLAbsence(p.scene, { mois: p.mois, jours, faits });
}

/** La date de mort sur la fiche (bloc `character`) : c'est elle que lisent l'âge, l'arbre et les intrigues. */
export async function dater(supabase: TypedClient, p: { fiche: BlockRow; date: NonNullable<ReturnType<typeof sceneCalendarDate>>; userId: string }): Promise<void> {
  const data = { ...((p.fiche.data ?? {}) as Record<string, unknown>), death: p.date };
  const r = await updateBlockContent(supabase, { id: p.fiche.id, expectedVersion: p.fiche.version, display: p.fiche.display, data, visibilityLevel: p.fiche.visibility_level, visibilityScopeId: p.fiche.visibility_scope_id, changedBy: p.userId });
  if (!r.ok) console.error("Date de mort non écrite sur la fiche", p.fiche.entity_id, r.reason);
}

/**
 * Une naissance : la page de l'enfant (du même genre que celle du premier
 * parent), sa fiche avec sa naissance (ou son âge au retour, quand le
 * calendrier n'a pas de date du jour), le nom de famille du premier parent
 * quand il en a un, ses deux liens `parent_of` et une phrase publique. Rend
 * sa page, ou `null` si elle n'a pas pu naître.
 */
async function faireNaitre(
  supabase: TypedClient,
  p: {
    worldId: string;
    userId: string;
    naissance: { parents: [string, string]; prenom: string };
    date: ReturnType<typeof sceneCalendarDate>;
    ageAuRetour: number;
    kind: string;
    ficheParent: BlockRow | null;
    noms: ReadonlyMap<string, string>;
  }
): Promise<string | null> {
  const famille = (p.ficheParent?.data as { family_name?: unknown } | null)?.family_name;
  const nomDeFamille = typeof famille === "string" && famille.trim() ? famille.trim() : null;
  const nom = nomDeFamille ? `${p.naissance.prenom} ${nomDeFamille}` : p.naissance.prenom;
  let enfant;
  try {
    enfant = await createEntity(supabase, { worldId: p.worldId, createdBy: p.userId, name: nom, entityKind: p.kind, aliases: [] });
  } catch (err) {
    console.error("Années d'absence : la page d'un enfant n'a pas pu naître", p.naissance.parents, err);
    return null;
  }
  const data = {
    ...(defaultBlockData("character") as Record<string, unknown>),
    given_name: p.naissance.prenom,
    ...(nomDeFamille ? { family_name: nomDeFamille } : {}),
    ...(p.date ? { birth: p.date } : { age: p.ageAuRetour }),
  };
  const fiche = await createBlockWithData(supabase, { entityId: enfant.id, blockType: "character", label: "Personnage", visibilityLevel: "public", visibilityScopeId: null, createdBy: p.userId, data });
  if (!fiche.ok) console.error("Années d'absence : fiche de l'enfant non écrite", enfant.id);
  for (const parent of p.naissance.parents) {
    const lien = await addRelation(supabase, { worldId: p.worldId, sourceEntityId: parent, targetEntityId: enfant.id, relationType: "parent_of", visibilityLevel: "public", visibilityScopeId: null, createdBy: p.userId });
    if (!lien.ok) console.error("Années d'absence : lien de parenté non écrit", parent, enfant.id, lien.reason);
  }
  await ecrireSurLaPage(supabase, { entityId: enfant.id, userId: p.userId, texte: phraseDUneNaissance({ annee: p.date?.year ?? null, parents: p.naissance.parents.map((id) => p.noms.get(id) ?? "?") as [string, string] }) });
  return enfant.id;
}

/**
 * Les règnes, les guerres et les villes pendant l'absence, pour un monde né
 * d'une carte (V3.2-196 : par le chemin commun du monde après le présent,
 * `faireVivreLesAnnees`). Un monde fait à la main n'a ni monde généré ni
 * frise : rien ne change, rien n'est inventé. Un monde créé avant V3.2-196
 * n'a pas d'état de simulation gardé : seuls ses règnes passent.
 */
async function faireVivreLeMonde(
  supabase: TypedClient,
  p: { campaignId: string; worldId: string; userId: string; mois: number; graine: number; scene: SceneState; calendrier: CalendarConfig; anneeDuJour: number | null; anneeDuRetour: number | null; longueurAn: number; joursDAbsence: number }
): Promise<AnneesDuMonde> {
  return faireVivreLesAnnees(supabase, {
    campaignId: p.campaignId,
    calendrier: p.calendrier,
    worldId: p.worldId,
    userId: p.userId,
    graine: p.graine,
    scene: p.scene,
    jusquA: p.anneeDuRetour ?? ((world) => world.presentYear + Math.floor((p.scene.time.day - 1 + p.joursDAbsence) / p.longueurAn)),
    sansEtatGarde: "regnes",
    regnes: ({ entries, world, morts, trones }) => {
      const depuisAnnee = p.anneeDuJour ?? world.presentYear + Math.floor((p.scene.time.day - 1) / p.longueurAn);
      const etats = world.states.map((s) => ({ id: s.id, name: s.name }));
      const r = successionsApres({ depuisAnnee, mois: p.mois, graine: p.graine, depuisJour: p.scene.time.day, regnes: regnesDeLaFrise(entries, etats), etats, maisons: entries.map((e) => houseNameOfTitle(e.title)).filter((n): n is string => n !== null), langues: languesDesEtats(world), vies: viesDesEtats(world), morts, ...(trones ? { trones } : {}) });
      return { entrees: r.entrees, successions: r.successions };
    },
  });
}

/** Une ligne de `classes` d'une fiche (bloc `character`), lue sans confiance : une forme inattendue est ignorée. */
function estUneClasse(c: unknown): c is { class: { kind: string; key?: string }; level: number } {
  if (typeof c !== "object" || c === null) return false;
  const ligne = c as { class?: unknown; level?: unknown };
  return typeof ligne.level === "number" && typeof ligne.class === "object" && ligne.class !== null && typeof (ligne.class as { kind?: unknown }).kind === "string";
}
