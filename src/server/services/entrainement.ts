import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { avantLEcheance, competenceDite, JOURS_MAX_AVEC_LA_FAIM, JOURS_MAX_D_ENTRAINEMENT, langueRequise, NIVEAU_D_UN_TRAITE, niveauDeLaVille, niveauLisible, paroleDEntrainement, sEntrainer, sortNomme, type CommentSEntrainer, type ParoleDEntrainement } from "@/src/core/rules/entrainement";
import { prixDeLaLecon } from "@/src/core/rules/etudes";
import { SEUIL_D_HOSTILITE } from "@/src/core/rules/gages";
import { langueNommee, niveauDansLaLangue, pageDesLangues } from "@/src/core/rules/langues";
import { languesDuPresent } from "@/src/core/rules/languesDUnePersonne";
import { cleDeLangue, HEURES_PAR_JOUR, langueDeLaCle, niveauDe, plusDHeures, type PratiqueGardee, type SourceDHeures, noterLesHeures, provenance } from "@/src/core/rules/pratique";
import { SEUIL_D_AMITIE } from "@/src/core/rules/releve";
import type { SceneState } from "@/src/core/rules/scene";
import { villeDeLaScene } from "@/src/core/rules/sceneLife";
import { SERVICES_SRD } from "@/src/core/rules/servicesSrd";
import { etudierUnSort, heuresDesRecettes, heuresPourApprendre, lireLeSort, recetteDuSort, type SourceDEtude } from "@/src/core/rules/recettes";
import { SORT_INSCRIT } from "@/src/core/rules/objetQuiLance";
import { RECETTES_FR } from "@/src/i18n/recettesFr";
import { sortsEnseignes } from "@/src/core/worldgen/sortsDeLaVille";
import { dansSaVille } from "@/src/server/services/sceneLife";
import { sortsDesObjets } from "@/src/server/services/objetsQuiLancent";
import { savoirLeSort } from "@/src/server/services/recettes";
import { resolveRuleNames } from "@/src/server/services/referenceChips";
import { resolveEntryBlocksInRuleset } from "@/src/server/services/rules";
import { zRuntimeState } from "@/src/core/schemas/runtimeState";
import { villeDuPresent } from "@/src/core/worldgen/groupes";
import { languePublique, parlersDIci } from "@/src/core/worldgen/parlers";
import { ENTRAINEMENT_FR, type AvecQuoi } from "@/src/i18n/entrainementFr";
import { listAttitudesTowardTarget } from "@/src/server/repos/psyche";
import { getRuntimeState } from "@/src/server/repos/runtimeState";
import { presentNomme } from "@/src/server/services/biens";
import { getOrInitializeRuntimeState, itemLabel, type CharacterActionContext } from "@/src/server/services/characterActions";
import { dejaPris } from "@/src/server/services/etudes";
import type { TourDeFabrication } from "@/src/server/services/fabrication";
import { bouger, lireLaBourse } from "@/src/server/services/maisonDuPersonnage";
import { apprentissageDe } from "@/src/server/services/pratique";
import { dire } from "@/src/server/services/recueilDesFaits";
import { applyRuntimeStateChange } from "@/src/server/services/runtimeState";
import { heuresDuPnj } from "@/src/server/services/viesDesPnj";

type TypedClient = SupabaseClient<Database>;

/**
 * V5-29 (`specs/regles-sans-classes.md` §3.3) — des journées d'entraînement en
 * solo : la phrase, la source, le prix, puis les heures, créditées d'un coup.
 * L'horloge avance ensuite d'autant : le train de vie, les gages, les
 * intrigues et la ville rattrapent comme après un voyage.
 *
 * Coût (docs/QUOTAS.md) : rien si la phrase n'en parle pas ou avec un ruleset
 * à classes. Sinon l'état lu et écrit une fois, quel que soit le nombre de
 * jours ; auprès d'une personne, son état et son attitude ; une leçon payée,
 * la bourse.
 */

const note = (texte: string): string => dire({ sorte: "note", texte });
const rien = (texte: string): TourDeFabrication => ({ minutes: null, jours: 0, faits: [note(texte)] });

interface Source {
  source: SourceDHeures;
  avec: AvecQuoi;
  prixCp: number;
}
type Params = { ctx: CharacterActionContext; scene: SceneState; texte: string; campaignId: string; callerId: string };

/** Ce qu'enseigne qui parle une langue du pays, ou à demi (§2.5). */
const NIVEAU_DE_QUI_PARLE = { fluent: 9, half: 4 } as const;
const PRIX_D_UNE_LECON = prixDeLaLecon("master", SERVICES_SRD.trainDeVieCp.modeste);

/** Une personne présente : son niveau est celui de ses heures, et son attitude dit si elle veut bien. */
async function aupresDe(supabase: TypedClient, p: Params, qui: { id: string; nom: string }, key: string, quoi: string): Promise<Source | string> {
  const [accord, heures] = await Promise.all([accordDe(supabase, p, qui), heuresDe(supabase, p, qui.id)]);
  const parlee = languesDuPresent(p.scene, { id: qui.id }).find((l) => cleDeLangue(l.parler.key) === key);
  const level = parlee ? NIVEAU_DE_QUI_PARLE[parlee.force] : niveauDe(heures[key] ?? 0);
  if (level === 0) return ENTRAINEMENT_FR.rienDElle(qui.nom, quoi);
  return typeof accord === "string" ? accord : { source: { kind: "teacher", level }, avec: { sorte: "personne", nom: qui.nom }, prixCp: accord.prixCp };
}

/** Les heures de pratique de quelqu'un d'autre : un PNJ les garde dans sa fiche (V5-47) ; un personnage, dans son état de jeu. */
async function heuresDe(supabase: TypedClient, p: Params, id: string): Promise<Readonly<Record<string, number>>> {
  const [siennes, etat] = await Promise.all([heuresDuPnj(supabase, id), getRuntimeState(supabase, id, p.campaignId)]);
  return plusDHeures(siennes, zRuntimeState.safeParse(etat?.state).data?.practice?.hours);
}

/** Cette personne veut-elle bien enseigner, et à quel prix par jour ? Un texte : elle refuse. */
async function accordDe(supabase: TypedClient, p: Params, qui: { id: string; nom: string }): Promise<{ prixCp: number } | string> {
  const attitudes = await listAttitudesTowardTarget(supabase, { campaignId: p.campaignId, sourceEntityIds: [qui.id], targetEntityId: p.ctx.entityId });
  const axe = (attitudes[0]?.axes as Record<string, unknown> | null | undefined)?.friendship_hostility;
  const amitie = typeof axe === "number" ? axe : 0;
  // V4-275 : le renom dépensé pour une leçon ouvre la porte de cette personne, et la leçon ne se paie plus.
  const promise = p.scene.savoir?.depenses.some((d) => d.personne === qui.id && d.quoi === "lecon") ?? false;
  if (!promise && amitie <= SEUIL_D_HOSTILITE) return ENTRAINEMENT_FR.refuse(qui.nom);
  return { prixCp: promise || amitie >= SEUIL_D_AMITIE ? 0 : PRIX_D_UNE_LECON };
}

/** Un livre du sac qui en traite, sinon ceux de la ville. */
function dansUnLivre(p: Params, key: string, quoi: string, heures: Readonly<Record<string, number>>): Source | string {
  const { ctx, scene } = p;
  const lit = (langue: { key: string; name: string }) => niveauDansLaLangue(scene, ctx.entityId, langue, heures);
  const livres = (ctx.inventoryData?.items ?? []).flatMap((i) => (i.manual?.skill === key && i.qty > 0 ? [{ nom: itemLabel(i, ctx.ruleNameByKey), ...i.manual }] : [])).sort((a, b) => b.level - a.level);
  const lisible = livres.find((l) => lit(l.language) >= langueRequise(l.level));
  if (lisible) return { source: { kind: "book", level: lisible.level }, avec: { sorte: "livre", nom: lisible.nom }, prixCp: 0 };
  const ville = villeDeLaScene(scene) ? scene.life?.settlement : undefined;
  if (ville && villeDuPresent(ville).institutions.some((i) => i.cle === "school")) {
    const page = pageDesLangues(scene);
    const langue = page ? languePublique(page) : null;
    const level = niveauLisible(niveauDeLaVille(ville.population), langue ? lit(langue) : Infinity);
    if (level !== null && level > 0) return { source: { kind: "book", level }, avec: { sorte: "bibliotheque" }, prixCp: 0 };
    if (langue && livres.length === 0) return ENTRAINEMENT_FR.illisible(langue.name, langueRequise(1), false);
  }
  const ferme = livres.at(-1);
  return ferme ? ENTRAINEMENT_FR.illisible(ferme.language.name, langueRequise(ferme.level), ferme.level >= NIVEAU_D_UN_TRAITE) : ENTRAINEMENT_FR.pasDeLivre(quoi);
}

async function trouverLaSource(supabase: TypedClient, p: Params, comment: CommentSEntrainer, key: string, quoi: string, heures: Readonly<Record<string, number>>): Promise<Source | string> {
  if (comment === "livre") return dansUnLivre(p, key, quoi, heures);
  const { ctx, scene } = p;
  const personne = await presentNomme(supabase, { campaignId: p.campaignId, worldId: ctx.worldId, pcEntityId: ctx.entityId, pcName: ctx.entityName, callerId: p.callerId, sessionEventId: null, scene, texte: p.texte });
  if (personne) return aupresDe(supabase, p, personne, key, quoi);
  if (comment === "seul") return { source: { kind: "alone" }, avec: { sorte: "seul" }, prixCp: 0 };
  // Une langue qu'on entend ici a toujours quelqu'un pour l'enseigner.
  const level = langueDeLaCle(key) !== null ? NIVEAU_DE_QUI_PARLE.fluent : villeDeLaScene(scene) ? niveauDeLaVille(scene.life?.settlement.population ?? 0) : 0;
  return level > 0 ? { source: { kind: "teacher", level }, avec: { sorte: "maitre" }, prixCp: PRIX_D_UNE_LECON } : ENTRAINEMENT_FR.pasDeMaitre(quoi);
}

/** Les armes du sac, sous le nom que la phrase leur donne, et la compétence qui les manie. */
const armesDuSac = (ctx: CharacterActionContext): { nom: string; key: string }[] =>
  (ctx.inventoryData?.items ?? []).flatMap((i) => {
    const cle = "ref" in i && i.ref.kind === "rule" && ctx.weaponByKey[i.ref.key] ? i.ref.key : null;
    const key = cle ? ctx.competences?.lecteur.arme(cle).key : null;
    const nom = cle ? (ctx.ruleNameByKey?.[cle] ?? cle) : "";
    // « Épée longue » se dit aussi « l'épée ».
    return key ? [{ nom, key }, { nom: nom.split(" ")[0]!, key }] : [];
  });

/** Combien de journées tiennent dans la phrase, la bourse et ce qui presse, et ce qui l'a arrêté avant. */
async function bornesDuTemps(supabase: TypedClient, p: Params & { faim: boolean }, demandes: number | null, prixCp: number): Promise<{ permis: number; arret: (jours: number) => string | null }> {
  const voulus = Math.min(demandes ?? 1, p.faim ? JOURS_MAX_AVEC_LA_FAIM : JOURS_MAX_D_ENTRAINEMENT);
  const echeance = avantLEcheance(p.scene, p.ctx.entityId);
  const payables = prixCp > 0 ? Math.floor((await lireLaBourse(supabase, { pcEntityId: p.ctx.entityId, campaignId: p.campaignId })) / prixCp) : Infinity;
  return {
    permis: Math.min(voulus, echeance?.jours ?? Infinity, payables),
    arret: (jours) => (jours >= voulus ? null : payables <= jours ? ENTRAINEMENT_FR.arret.bourse : echeance ? ENTRAINEMENT_FR.arret.echeance(echeance.quoi) : null),
  };
}

/** Payer les leçons puis garder les heures ; faux : la bourse ne suit plus, rien n'est gardé. */
async function retenir(supabase: TypedClient, p: Params, practice: PratiqueGardee, cp: number): Promise<boolean> {
  if (cp > 0 && !(await bouger(supabase, { pcEntityId: p.ctx.entityId, campaignId: p.campaignId, callerId: p.callerId }, -cp))) return false;
  await applyRuntimeStateChange(supabase, { entityId: p.ctx.entityId, campaignId: p.campaignId, patch: { practice }, note: "", actor: "system" });
  return true;
}

/**
 * V5-32 (§7.5) — étudier un sort par son nom : auprès d'une personne présente
 * qui le sait, dans un parchemin du sac, auprès d'un maître de la ville si elle
 * tient ce sort (V5-38), ou seul·e pour affiner un sort qu'on
 * connaît. `null` : la phrase ne nomme aucun sort à portée.
 */
async function tourDEtudeDUnSort(supabase: TypedClient, p: Params & { faim: boolean }, parole: ParoleDEntrainement): Promise<TourDeFabrication | null> {
  const { ctx } = p;
  if (!ctx.competences?.magie) return null;
  const connus = (ctx.spellcastingData?.known ?? []).flatMap((k) => (k.ref.kind === "rule" ? [k.ref.key] : []));
  // V5-38 : un grimoire de ruine, une fois lu, s'étudie comme un parchemin, et ne s'use pas.
  const grimoires = (ctx.inventoryData?.items ?? []).flatMap((i) => (i.book?.read?.kind === "spell" && i.qty > 0 ? [i.book.read.spell] : []));
  const parchemins = [...grimoires, ...sortsDesObjets(ctx).flatMap((o) => (o.lancer.consomme && o.spellKey !== SORT_INSCRIT ? [o.spellKey] : []))];
  // V5-38 : ce que la ville tient de son histoire, quelqu'un d'ici l'enseigne.
  const ici = villeDeLaScene(p.scene) ? sortsEnseignes(p.scene.life?.settlement) : { sorts: [], banni: false };
  const dIci = new Set(ici.sorts.map(([cle]) => cle));
  const personne = await presentNomme(supabase, { campaignId: p.campaignId, worldId: ctx.worldId, pcEntityId: ctx.entityId, pcName: ctx.entityName, callerId: p.callerId, sessionEventId: null, scene: p.scene, texte: p.texte });
  const siennes = personne ? heuresDesRecettes(await heuresDe(supabase, p, personne.id)) : {};
  const cles = [...new Set([...connus, ...parchemins, ...Object.keys(siennes), ...dIci])];
  if (cles.length === 0) return null;
  const noms = await resolveRuleNames(supabase, ctx.rulesetId, "fr", cles);
  const key = sortNomme(p.texte, [...noms].map(([cle, nom]) => ({ cle, nom })));
  if (!key) return null;
  const quoi = noms.get(key) ?? key;
  if (dejaPris(p.scene, ctx.entityId)) return rien(ENTRAINEMENT_FR.pris);
  const sort = lireLeSort(key, (await resolveEntryBlocksInRuleset(supabase, ctx.rulesetId, key))?.blocksByType);
  if (!sort) return null;
  const { cost, skills } = recetteDuSort(ctx.competences.catalogue, sort);

  const connu = connus.includes(key);
  let source: SourceDEtude;
  let prixCp = 0;
  if (personne) {
    const heures = siennes[key] ?? 0;
    if (heures < heuresPourApprendre(cost)) return rien(RECETTES_FR.pasDePersonne(personne.nom, quoi));
    const accord = await accordDe(supabase, p, personne);
    if (typeof accord === "string") return rien(accord);
    source = { kind: "teacher", heures };
    prixCp = accord.prixCp;
  } else if (connu) source = { kind: "alone" };
  else if (parchemins.includes(key)) source = { kind: "scroll" };
  else if (dIci.has(key)) {
    if (ici.banni) return rien(RECETTES_FR.banni(quoi));
    source = { kind: "teacher", heures: heuresPourApprendre(cost) };
    prixCp = PRIX_D_UNE_LECON;
  } else return rien(RECETTES_FR.source(quoi));

  const { state } = await getOrInitializeRuntimeState(supabase, ctx, { persist: true });
  const b = await bornesDuTemps(supabase, p, parole.jours, prixCp);
  if (b.permis === 0) return rien(ENTRAINEMENT_FR.bourse(prixCp));
  // Les dons de l'intention valent pour les sorts qu'elle fait.
  const dons = (skills[0] ? await apprentissageDe(supabase, ctx, state.practice, skills[0]) : null) ?? {};
  const e = etudierUnSort({ pratique: state.practice, sort: key, cout: cost, source, jours: b.permis, depuis: p.scene.time.day, dons, connu });
  if (e.heures <= 0) return rien(e.epuise ? RECETTES_FR.rien(quoi) : ENTRAINEMENT_FR.journeePleine);
  const cp = prixCp * e.jours;
  if (!(await retenir(supabase, p, e.pratique, cp))) return rien(ENTRAINEMENT_FR.bourse(prixCp));
  if (e.appris) await savoirLeSort(supabase, ctx, key, p.callerId);
  const arret = e.epuise ? null : b.arret(e.jours);
  return {
    minutes: (e.jours - 1) * 24 * 60 + HEURES_PAR_JOUR * 60,
    jours: e.jours,
    faits: [note([RECETTES_FR.etude({ sort: quoi, jours: e.jours, heures: e.heures, appris: e.appris, affine: e.apres, change: e.apres > e.avant, cp }), ...(arret ? [arret] : [])].join(" "))],
  };
}

/**
 * Un tour solo qui s'entraîne. `null` : la phrase n'en parle pas, ou les
 * règles ont des classes. `minutesEcrites` : une séance plus courte qu'une
 * journée. Appelé AVANT que l'horloge avance.
 */
export async function tourDEntrainement(supabase: TypedClient, tour: Params & { minutesEcrites: number | null; faim: boolean }): Promise<TourDeFabrication | null> {
  const { ctx } = tour;
  const parole = ctx.competences ? paroleDEntrainement(tour.texte) : null;
  if (!parole || !ctx.competences) return null;
  // Une demande peut parler d'autre chose : en combat ou en route, elle suit son cours.
  if (tour.scene.activeCombatId) return parole.demande ? null : rien(ENTRAINEMENT_FR.combat);
  if (tour.scene.voyage) return parole.demande ? null : rien(ENTRAINEMENT_FR.route);
  // Dans la rue, la scène ne porte pas la ville : maîtres, écoles et langues du pays y sont pourtant à portée.
  const scene = await dansSaVille(supabase, tour.scene);
  const p = { ...tour, scene };
  const { catalogue } = ctx.competences;
  // V5-32 : un sort nommé s'étudie, avant toute compétence dont son nom porterait le mot.
  const sort = await tourDEtudeDUnSort(supabase, p, parole);
  if (sort) return sort;
  const page = pageDesLangues(scene);
  // V5-48 : la langue nommée passe devant une compétence du même nom ; elle s'apprend là où on l'entend.
  const langue = page ? langueNommee(parlersDIci(page), p.texte) : null;
  const key = langue ? cleDeLangue(langue.key) : competenceDite(p.texte, catalogue, armesDuSac(ctx));
  if (!key) return parole.demande ? null : rien(ENTRAINEMENT_FR.quoi);
  const quoi = langue ? langue.name : catalogue.find((c) => c.key === key)!.name;
  if (dejaPris(scene, ctx.entityId)) return rien(ENTRAINEMENT_FR.pris);

  const { state } = await getOrInitializeRuntimeState(supabase, ctx, { persist: true });
  const source = await trouverLaSource(supabase, p, parole.comment, key, quoi, state.practice?.hours ?? {});
  if (typeof source === "string") return rien(source);

  const courte = parole.jours === null && p.minutesEcrites !== null && p.minutesEcrites < HEURES_PAR_JOUR * 60 ? Math.max(1, Math.round(p.minutesEcrites / 60)) : null;
  const b = await bornesDuTemps(supabase, p, parole.jours, source.prixCp);
  if (b.permis === 0) return rien(ENTRAINEMENT_FR.bourse(source.prixCp));

  const e = sEntrainer({
    catalogue, pratique: state.practice, key, source: source.source, jours: b.permis, depuis: scene.time.day,
    ...(courte !== null ? { heures: courte } : {}),
    dons: (await apprentissageDe(supabase, ctx, state.practice, key)) ?? {},
  });
  if (e.heures <= 0) return rien(e.epuise ? ENTRAINEMENT_FR.epuise(quoi, source.avec) : ENTRAINEMENT_FR.journeePleine);
  const cp = source.prixCp * e.jours;
  if (!(await retenir(supabase, p, noterLesHeures(state.practice, e.pratique, { key, from: provenance([source.source]), day: `scene:${scene.time.day}` }), cp))) return rien(ENTRAINEMENT_FR.bourse(source.prixCp));
  const arret = e.epuise ? ENTRAINEMENT_FR.arret.epuise : b.arret(e.jours);
  return {
    minutes: courte !== null ? courte * 60 : (e.jours - 1) * 24 * 60 + HEURES_PAR_JOUR * 60,
    jours: e.jours,
    faits: [note([ENTRAINEMENT_FR.fait({ quoi, jours: e.jours, courte, avec: source.avec, heures: e.heures, avant: e.avant, apres: e.apres, cp }), ...(arret ? [arret] : [])].join(" "))],
  };
}
