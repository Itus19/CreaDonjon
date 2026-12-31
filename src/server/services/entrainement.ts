import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { avantLEcheance, competenceDite, JOURS_MAX_AVEC_LA_FAIM, JOURS_MAX_D_ENTRAINEMENT, langueRequise, NIVEAU_D_UN_TRAITE, niveauDeLaVille, niveauLisible, paroleDEntrainement, sEntrainer, type CommentSEntrainer } from "@/src/core/rules/entrainement";
import { prixDeLaLecon } from "@/src/core/rules/etudes";
import { SEUIL_D_HOSTILITE } from "@/src/core/rules/gages";
import { langueNommee, niveauDansLaLangue, pageDesLangues } from "@/src/core/rules/langues";
import { languesDuPresent } from "@/src/core/rules/languesDUnePersonne";
import { cleDeLangue, HEURES_PAR_JOUR, langueDeLaCle, niveauDe, type SourceDHeures } from "@/src/core/rules/pratique";
import { SEUIL_D_AMITIE } from "@/src/core/rules/releve";
import type { SceneState } from "@/src/core/rules/scene";
import { villeDeLaScene } from "@/src/core/rules/sceneLife";
import { SERVICES_SRD } from "@/src/core/rules/servicesSrd";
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
  const [etat, attitudes, siennes] = await Promise.all([
    getRuntimeState(supabase, qui.id, p.campaignId),
    listAttitudesTowardTarget(supabase, { campaignId: p.campaignId, sourceEntityIds: [qui.id], targetEntityId: p.ctx.entityId }),
    // V5-47 : un PNJ garde ses heures dans sa fiche ; un personnage, dans son état de jeu.
    heuresDuPnj(supabase, qui.id, key),
  ]);
  const parlee = languesDuPresent(p.scene, { id: qui.id }).find((l) => cleDeLangue(l.parler.key) === key);
  const level = parlee ? NIVEAU_DE_QUI_PARLE[parlee.force] : niveauDe(Math.max(siennes, zRuntimeState.safeParse(etat?.state).data?.practice?.hours[key] ?? 0));
  if (level === 0) return ENTRAINEMENT_FR.rienDElle(qui.nom, quoi);
  const axe = (attitudes[0]?.axes as Record<string, unknown> | null | undefined)?.friendship_hostility;
  const amitie = typeof axe === "number" ? axe : 0;
  // V4-275 : le renom dépensé pour une leçon ouvre la porte de cette personne, et la leçon ne se paie plus.
  const promise = p.scene.savoir?.depenses.some((d) => d.personne === qui.id && d.quoi === "lecon") ?? false;
  if (!promise && amitie <= SEUIL_D_HOSTILITE) return ENTRAINEMENT_FR.refuse(qui.nom);
  return { source: { kind: "teacher", level }, avec: { sorte: "personne", nom: qui.nom }, prixCp: promise || amitie >= SEUIL_D_AMITIE ? 0 : PRIX_D_UNE_LECON };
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

/**
 * Un tour solo qui s'entraîne. `null` : la phrase n'en parle pas, ou les
 * règles ont des classes. `minutesEcrites` : une séance plus courte qu'une
 * journée. Appelé AVANT que l'horloge avance.
 */
export async function tourDEntrainement(supabase: TypedClient, p: Params & { minutesEcrites: number | null; faim: boolean }): Promise<TourDeFabrication | null> {
  const { ctx, scene } = p;
  const parole = ctx.competences ? paroleDEntrainement(p.texte) : null;
  if (!parole || !ctx.competences) return null;
  if (scene.activeCombatId) return rien(ENTRAINEMENT_FR.combat);
  if (scene.voyage) return rien(ENTRAINEMENT_FR.route);
  const { catalogue } = ctx.competences;
  const page = pageDesLangues(scene);
  // V5-48 : la langue nommée passe devant une compétence du même nom ; elle s'apprend là où on l'entend.
  const langue = page ? langueNommee(parlersDIci(page), p.texte) : null;
  const key = langue ? cleDeLangue(langue.key) : competenceDite(p.texte, catalogue, armesDuSac(ctx));
  if (!key) return rien(ENTRAINEMENT_FR.quoi);
  const quoi = langue ? langue.name : catalogue.find((c) => c.key === key)!.name;
  if (dejaPris(scene, ctx.entityId)) return rien(ENTRAINEMENT_FR.pris);

  const { state } = await getOrInitializeRuntimeState(supabase, ctx, { persist: true });
  const source = await trouverLaSource(supabase, p, parole.comment, key, quoi, state.practice?.hours ?? {});
  if (typeof source === "string") return rien(source);

  const courte = parole.jours === null && p.minutesEcrites !== null && p.minutesEcrites < HEURES_PAR_JOUR * 60 ? Math.max(1, Math.round(p.minutesEcrites / 60)) : null;
  const voulus = Math.min(parole.jours ?? 1, p.faim ? JOURS_MAX_AVEC_LA_FAIM : JOURS_MAX_D_ENTRAINEMENT);
  const echeance = avantLEcheance(scene, ctx.entityId);
  const payables = source.prixCp > 0 ? Math.floor((await lireLaBourse(supabase, { pcEntityId: ctx.entityId, campaignId: p.campaignId })) / source.prixCp) : Infinity;
  if (payables === 0) return rien(ENTRAINEMENT_FR.bourse(source.prixCp));
  const permis = Math.min(voulus, echeance?.jours ?? Infinity, payables);

  const e = sEntrainer({
    catalogue, pratique: state.practice, key, source: source.source, jours: permis, depuis: scene.time.day,
    ...(courte !== null ? { heures: courte } : {}),
    dons: (await apprentissageDe(supabase, ctx, state.practice, key)) ?? {},
  });
  if (e.heures <= 0) return rien(e.epuise ? ENTRAINEMENT_FR.epuise(quoi, source.avec) : ENTRAINEMENT_FR.journeePleine);
  const cp = source.prixCp * e.jours;
  if (cp > 0 && !(await bouger(supabase, { pcEntityId: ctx.entityId, campaignId: p.campaignId, callerId: p.callerId }, -cp))) return rien(ENTRAINEMENT_FR.bourse(source.prixCp));
  await applyRuntimeStateChange(supabase, { entityId: ctx.entityId, campaignId: p.campaignId, patch: { practice: e.pratique }, note: "", actor: "system" });

  const arret = e.epuise ? ENTRAINEMENT_FR.arret.epuise : e.jours >= voulus ? null : payables <= e.jours ? ENTRAINEMENT_FR.arret.bourse : echeance ? ENTRAINEMENT_FR.arret.echeance(echeance.quoi) : null;
  return {
    minutes: courte !== null ? courte * 60 : (e.jours - 1) * 24 * 60 + HEURES_PAR_JOUR * 60,
    jours: e.jours,
    faits: [note([ENTRAINEMENT_FR.fait({ quoi, jours: e.jours, courte, avec: source.avec, heures: e.heures, avant: e.avant, apres: e.apres, cp }), ...(arret ? [arret] : [])].join(" "))],
  };
}
