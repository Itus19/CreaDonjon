import "server-only";
import { MARQUE_IMMOBILISE, MARQUE_PRIS_AU_PIEGE } from "@/src/core/rules/objetsJetes";
import { ordreDesEffetsSimultanes, preferenceDeLaLigne } from "@/src/core/rules/effetsSimultanes";
import { getEntityRuntimeState } from "@/src/server/services/runtimeState";
import { definitionsDEtatsDeLaCampagne } from "@/src/server/services/definitionsDEtats";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { distance, type Point } from "@/src/core/rules/geometry";
import { coupsALaTouche, liesParUneEmpoignade } from "@/src/core/rules/pouvoirsDuConvoque";
import { ABILITY_LABELS } from "@/src/core/rules/abilities";
import { sauvegardeSelonEtats } from "@/src/core/rules/etats";
import type { Ability } from "@/src/core/rules/abilities";
import { issueAvecSituation } from "@/src/core/rules/situation";
import { issuesImposeesParLesZones } from "@/src/server/services/issuesDesZones";
import { EMPTY_TURN_USAGE, turnStamp, zTurnUsage } from "@/src/core/rules/rollWindow";
import { estObjetDeSort } from "@/src/core/rules/targeting";
import { appuiDesZonesPosees } from "@/src/server/services/toileEnFeu";
import { reconnaissancesALaPoseDesZones, reconnuesParLesCoups } from "@/src/server/services/solPiegeTable";
import { ancreDeLaZone, campDeLaLigne, lireLesZones, posOf, zonesDitesPour, type ScèneDesZones } from "@/src/server/services/zonesLecture";
import type { ResolvedEffect } from "@/src/core/rules/triggers";
import type { TurnActor } from "@/src/core/rules/turn";
import {
  coupQuiReferme,
  coupsALApparition,
  coupsALEntree,
  coupsAuParcours,
  evitePrudemment,
  coupsDeLaZoneQuiArrive,
  coupsDuMoment,
  etatsQuiTombentEnSortant,
  effetDuPeriodique,
  periodiquesDuMoment,
  pointDeDerive,
  poussesHorsDuMur,
  repousseeParLaZone,
  pointADistance,
  pointDEntree,
  resoudreCoup,
  zonesDuPorteurADistance,
  zonesDissipees,
  lumieresPorteesDissipees,
  type CoupDue,
  type ZonePosee,
  type ZoneFigee,
  type CoupFige,
} from "@/src/core/rules/zones";
import { applyResolvedEffects, targetDamageDefenses } from "@/src/server/services/targetedRoll";
import { getCombatById, listCombatParticipants, updateCombatParticipant, type CombatParticipantRow, type CombatRow } from "@/src/server/repos/combats";
import { getCampaignById } from "@/src/server/repos/campaigns";
import { deleteFeatureEffect, updateFeatureEffect } from "@/src/server/repos/activeEffects";
import { feuxEteintsParLesZones } from "@/src/core/rules/flammesEteintes";
import { effectToRow, type ActiveDurableEffect } from "@/src/core/rules/durableEffects";
import { applySignedEngineChange, readCombatParticipantsSigned, setParticipantUsageForEngine, type EngineChangeLine } from "@/src/server/services/engineSigning";
import { effetsDuCombat, porteurDeLaLigne } from "@/src/server/services/marquesEtTransferts";
import { ecrireLaTenue } from "@/src/server/services/tenueDEtat";
import { enregistrerLeJoueurDEclats, type EclatsAJouer } from "@/src/server/services/eclatsDesConvoques";
import { targetSaveBonus } from "@/src/server/services/participantSave";
import { decompterResistancesLegendaires } from "@/src/server/services/resistanceLegendaire";
import { ecrireUsages, ecrireUsagesSignes } from "@/src/server/services/ecrireUsages";
import { patchCombatParticipant } from "@/src/server/services/combats";
import { breakConcentration } from "@/src/server/services/concentration";
import { serverRng } from "@/src/server/services/rng";
import { etatsDeLaLigne } from "@/src/server/services/turnBudgetWrite";
import { periodiqueEmpeche, typesSubis } from "@/src/core/rules/legendaires";
import { fenetresApresDegatsALaTable, type DegatsSurUnPj } from "@/src/server/services/reactionApresDegatsTable";
import { lancerUnDeDeBonus } from "@/src/core/dice/roll";

type TypedClient = SupabaseClient<Database>;

/** V4-181 : les états tels que la ligne les porte (un coup qui demande de voir épargne une créature Aveuglée). */
const etatsBruts = (l: CombatParticipantRow): string[] => (Array.isArray(l.conditions) ? l.conditions.filter((c): c is string => typeof c === "string") : []);

/**
 * V4-108 (D5, D6, D11) — les zones qui durent et l'effet de chaque tour à la
 * table, autour des fonctions pures de `zones.ts`.
 *
 * Une zone est portée par un effet qui dure : elle est où est son porteur
 * (`bearer`, les Esprits gardiens suivent le clerc), ou son objet de sort
 * (`spell_object`, la Toile se pose et se déplace par son jeton). Les
 * sauvegardes et les dégâts sont lancés par le serveur (règle 8) ; la
 * créature frappée l'est une fois par tour au plus (sa ligne date la zone
 * dans `turn_usage.once`, du tour en cours).
 *
 * Coût (QUOTAS) : une lecture des effets du combat par bascule de tour et par
 * déplacement pendant un combat ; pour chaque coup, une fiche (sa sauvegarde),
 * ses défenses si des dégâts typés la visent, et les écritures du coup.
 */

function dejaFrappeSur(ligne: CombatParticipantRow, stamp: string) {
  const lu = zTurnUsage.safeParse(ligne.turn_usage);
  const once = lu.success ? lu.data.once : {};
  return (cle: string) => once[cle] === stamp;
}

interface Coup {
  ligne: CombatParticipantRow;
  du: CoupDue;
}

/**
 * Joue des coups de zone : sauvegarde (d20 + bonus de la créature, avec ses
 * états et ses règles contre un sort), dégâts et états, puis date chaque zone
 * sur la ligne frappée pour le tour en cours. Rend les phrases du journal.
 */
/** V4-132 — les états qui mettent la Vitesse à 0 : un pas qui en reçoit un s'arrête où il est entré. */
const ETATS_QUI_ARRETENT = new Set<string>([MARQUE_IMMOBILISE, MARQUE_PRIS_AU_PIEGE, "restrained", "grappled", "paralyzed", "petrified", "stunned", "unconscious"]);

/**
 * V4-187 — la fin de la phrase d'une poussée le long d'une ligne de vent. À la table, la poussée
 * ne change rien en base (la table place le jeton, V4-147) : l'appelant écrit ces phrases au journal.
 */
export const LE_LONG_DE_LA_LIGNE = "le long de la ligne";

type ParamsDesCoups = {
  campaignId: string;
  worldId: string;
  combat: CombatRow;
  lignes: CombatParticipantRow[];
  pcEntityIds: ReadonlySet<string>;
  /** V4-132 : les zones déjà lues, où ranger un piège refermé ; absente, aucun piège ne se referme dans ce lot (coups d'apparition, de moment). */
  scene?: ScèneDesZones;
  coups: readonly Coup[];
  stamp: string;
  callerId: string;
  callerIsGm: boolean;
  ownEntityId?: string;
  /** V4-187 : déplacer les jetons repoussés (le solo) ; à la table, la poussée s'annonce au journal et la table place le jeton (V4-147). */
  deplacerLesPousses?: boolean;
  /** V4-132 : une créature retenue par un coup de ce lot (Vitesse 0), avec les coups qui la retiennent. */
  surRetenue?: (ligneId: string, coups: readonly CoupDue[]) => void;
};

/** V4-132 (règles 2014) : la phrase d'une zone traversée prudemment, sans jet. */
const traverseePrudente = (qui: string, zone: string) => `${qui} traverse ${zone} prudemment, à la moitié de sa Vitesse : pas de jet.`;

/** Ce que des coups de zone ont donné : les effets à écrire, et les suites (usages, zones refermées). */
interface CoupsResolus {
  phrases: string[];
  effets: ResolvedEffect[];
  defenses: Record<string, TurnActor["defenses"]>;
  datees: Map<string, Set<string>>;
  surDesPj: DegatsSurUnPj[];
  employees: Map<string, number>;
  refermees: Set<string>;
  /** V4-247 : les tirs usés par ce lot, par zone (Cordon de flèches). */
  tirs: Map<string, number>;
  /** V4-181 : les effets qui tiennent les états posés par un coup (`hold`). */
  tenues: { ligne: CombatParticipantRow; estPj: boolean; effet: ActiveDurableEffect }[];
  /** V4-187 : les créatures repoussées le long d'une ligne de vent (Bourrasque). */
  pousses: { ligne: CombatParticipantRow; point: Point }[];
  /** V4-195 (Tempête de neige) : les lignes dont un coup raté rompt la Concentration. */
  rompues: CombatParticipantRow[];
  /** Par ligne frappée : ses dégâts et ses états, et la zone qui l'a retenue (vitesse 0) s'il y en a une. */
  parLigne: Map<string, { degats: { amount: number; damage_type: string }[]; conditions: string[]; retenuPar: CoupDue[] }>;
}

/**
 * Lance les coups de zone : sauvegarde (d20 + bonus de la créature, avec ses
 * états et ses règles contre un sort), dégâts et états. N'écrit rien.
 */
async function resoudreLesCoups(supabase: TypedClient, p: ParamsDesCoups): Promise<CoupsResolus> {
  const phrases: string[] = [];
  const parLigne: CoupsResolus["parLigne"] = new Map();
  const effets: ResolvedEffect[] = [];
  const defenses: Record<string, TurnActor["defenses"]> = {};
  const datees = new Map<string, Set<string>>();
  /** V4-173 : les dégâts tombés sur un PJ ; une réaction aux dégâts subis s'offre après coup. */
  const surDesPj: DegatsSurUnPj[] = [];
  /** V4-115 (F3) : les Résistances légendaires employées dans ce lot, par ligne. */
  const employees = new Map<string, number>();
  /** V4-132 : les zones refermées par ce lot (Piège à mâchoires). */
  const refermees = new Set<string>();
  /** V4-181 : les effets qui tiennent les états posés par un coup (`hold`). */
  const tenues: { ligne: CombatParticipantRow; estPj: boolean; effet: ActiveDurableEffect }[] = [];
  /** V4-187 : les créatures repoussées le long d'une ligne de vent (Bourrasque). */
  const pousses: { ligne: CombatParticipantRow; point: Point }[] = [];
  const rompues: CombatParticipantRow[] = [];
  // V4-197 (Auréole) : ce que le lanceur de la zone impose encore à chaque sauvegarde.
  const imposeeParLaZone = issuesImposeesParLesZones(supabase, { campaignId: p.campaignId, combatId: p.combat.id, lignes: p.lignes, pcEntityIds: p.pcEntityIds, callerIsGm: p.callerIsGm });
  /** V4-247 (Cordon de flèches) : les tirs usés par ce lot, par zone. */
  const tirs = new Map<string, number>();
  for (const { ligne, du } of p.coups) {
    // V4-132 : un piège refermé plus tôt dans ce lot ne prend plus personne.
    if (refermees.has(du.zone.instanceId) && du.coup.springs) continue;
    // V4-247 (Cordon de flèches) : plus de tir dans la zone, plus de coup ; sinon ce coup en use un.
    if (du.zone.zone.ammo !== undefined) {
      const uses = tirs.get(du.zone.instanceId) ?? 0;
      if (du.zone.zone.ammo - uses <= 0) continue;
      tirs.set(du.zone.instanceId, uses + 1);
    }
    const estPj = ligne.entity_id !== null && p.pcEntityIds.has(ligne.entity_id);
    const who = `participant:${ligne.id}`;
    let total: number | null = null;
    let detail = "";
    let restantes = 0;
    if (du.coup.save) {
      const ability = du.coup.save.ability;
      const lu = await targetSaveBonus(supabase, { target: ligne, isPc: estPj, ability, campaignId: p.campaignId, worldId: p.worldId, locale: "fr", source: { sort: true, etats: du.coup.conditions ?? [] } });
      const imposee = await imposeeParLaZone(du, ligne);
      const selonLesEtats = issueAvecSituation(sauvegardeSelonEtats(etatsDeLaLigne(ligne, undefined, await definitionsDEtatsDeLaCampagne(supabase, p.campaignId)), ability as Ability), lu.situation.avantage);
      const issue = imposee === "fail" ? "fail" : imposee === "disadvantage" ? issueAvecSituation(selonLesEtats, "disadvantage") : selonLesEtats;
      const d1 = serverRng.nextInt(20) + 1;
      const d2 = issue === "advantage" || issue === "disadvantage" ? serverRng.nextInt(20) + 1 : d1;
      const de = issue === "advantage" ? Math.max(d1, d2) : issue === "disadvantage" ? Math.min(d1, d2) : d1;
      let ajout = 0;
      for (const d of lu.dice) ajout += lancerUnDeDeBonus(d, serverRng).total;
      total = issue === "fail" ? 0 : de + lu.bonus + lu.situation.bonus + ajout;
      restantes = (lu.legendaire ?? 0) - (employees.get(ligne.id) ?? 0);
      detail = issue === "fail" ? ` : JS de ${ABILITY_LABELS[ability]} raté d'office` : ` : JS de ${ABILITY_LABELS[ability]} ${total} contre DD ${du.coup.save.dc}`;
    }
    let issue = resoudreCoup(du.coup, total, serverRng);
    // V4-115 (F3) : ratée, un monstre emploie une Résistance légendaire qui lui reste : le coup se joue comme une réussite.
    let legendaire = false;
    if (du.coup.save && !issue.reussie && restantes > 0) {
      issue = resoudreCoup(du.coup, du.coup.save.dc, serverRng);
      legendaire = true;
      employees.set(ligne.id, (employees.get(ligne.id) ?? 0) + 1);
    }
    if (issue.degats) {
      effets.push({ action: "deal_damage", who, amount: issue.degats.amount, damage_type: issue.degats.damage_type });
      if (estPj) surDesPj.push({ ligne, montant: issue.degats.amount, type: issue.degats.damage_type, quoi: du.zone.label });
      if (!(who in defenses)) defenses[who] = await targetDamageDefenses(supabase, { target: ligne, isPc: estPj, campaignId: p.campaignId, worldId: p.worldId, locale: "fr", typesSubis: [issue.degats.damage_type, ...(issue.degatsEnPlus ? [issue.degatsEnPlus.damage_type] : [])] });
    }
    if (issue.degatsEnPlus) {
      effets.push({ action: "deal_damage", who, amount: issue.degatsEnPlus.amount, damage_type: issue.degatsEnPlus.damage_type });
      if (estPj) surDesPj.push({ ligne, montant: issue.degatsEnPlus.amount, type: issue.degatsEnPlus.damage_type, quoi: du.zone.label });
    }
    for (const key of issue.conditions) effets.push({ action: "apply_condition", who, key });
    if (issue.rompConcentration && !rompues.some((l) => l.id === ligne.id)) rompues.push(ligne);
    const suiteDeLigne = parLigne.get(ligne.id) ?? { degats: [], conditions: [], retenuPar: [] };
    if (issue.degats) suiteDeLigne.degats.push(issue.degats);
    suiteDeLigne.conditions.push(...issue.conditions);
    if (issue.conditions.some((c) => ETATS_QUI_ARRETENT.has(c))) suiteDeLigne.retenuPar.push(du);
    parLigne.set(ligne.id, suiteDeLigne);
    // V4-181 : des états qui tiennent (une durée, une sauvegarde répétée) : un effet qui dure les porte, et les retire en finissant.
    if (du.coup.hold && issue.conditions.length > 0) tenues.push({ ligne, estPj, effet: tenueDuCoup(du, issue.conditions, porteurDeLaLigne(ligne, p.pcEntityIds), p.combat.round, ligne.id) });
    const depart = posOf(ligne);
    const repousseVers = du.coup.push && !(du.coup.save && issue.reussie) && depart ? repousseeParLaZone(du.zone, depart, du.coup.push.metres) : null;
    if (repousseVers) pousses.push({ ligne, point: repousseVers });
    const suite = [
      issue.degats ? `${issue.degats.amount} dégâts (${issue.degats.damage_type})` : null,
      issue.degatsEnPlus ? `${issue.degatsEnPlus.amount} dégâts (${issue.degatsEnPlus.damage_type})` : null,
      issue.conditions.length > 0 ? issue.conditions.join(", ") : null,
      repousseVers ? `repoussé de ${String(du.coup.push!.metres).replace(".", ",")} m ${du.zone.zone.aimed ? LE_LONG_DE_LA_LIGNE : "loin de la zone"}` : null,
    ]
      .filter(Boolean)
      .join(", ");
    const referme = coupQuiReferme(du.coup, issue);
    if (referme) refermees.add(du.zone.instanceId);
    phrases.push(`${ligne.label} dans ${du.zone.label}${detail}${du.coup.save ? (legendaire ? ", raté, puis réussi par sa Résistance légendaire" : issue.reussie ? ", réussi" : ", raté") : ""}${suite ? ` : ${suite}` : ""}${referme ? ` ; ${du.zone.label} se referme` : ""}`);
    datees.set(ligne.id, (datees.get(ligne.id) ?? new Set()).add(du.cle));
  }
  return { phrases, effets, defenses, datees, surDesPj, employees, refermees, tenues, pousses, rompues, parLigne, tirs };
}

/**
 * Joue des coups de zone : les lance, écrit dégâts et états, puis date chaque
 * zone sur la ligne frappée pour le tour en cours. Rend les phrases du journal.
 */
async function jouerLesCoups(supabase: TypedClient, p: ParamsDesCoups): Promise<string[]> {
  if (p.coups.length === 0) return [];
  const r = await resoudreLesCoups(supabase, p);
  const { phrases, effets, defenses, surDesPj } = r;
  if (p.surRetenue) for (const [id, suite] of r.parLigne) if (suite.retenuPar.length > 0) p.surRetenue(id, suite.retenuPar);
  if (r.pousses.length > 0 && p.deplacerLesPousses) {
    if (p.callerIsGm) for (const x of r.pousses) await updateCombatParticipant(supabase, x.ligne.id, { position: x.point });
    else await applySignedEngineChange(supabase, { campaignId: p.campaignId, changes: r.pousses.map((x) => ({ kind: "position" as const, id: x.ligne.id, position: x.point })) });
  }
  if (effets.length > 0) {
    // V4-173 : la fenêtre d'une réaction aux dégâts subis s'ouvre d'abord ; la concentration de ces PJ attend sa reprise.
    const fenetres = await fenetresApresDegatsALaTable(supabase, { campaignId: p.campaignId, combat: p.combat, coups: surDesPj, callerIsGm: p.callerIsGm, locale: "fr" });
    await applyResolvedEffects(supabase, {
      campaignId: p.campaignId,
      callerId: p.callerId,
      actor: null,
      scene: null,
      spend: null,
      effects: effets,
      note: phrases.join(" ; "),
      fromEventId: null,
      combatId: p.combat.id,
      participants: p.lignes,
      defenses,
      ...(p.callerIsGm ? { gmJournal: true } : { signedWrites: { ownEntityIds: new Set(p.ownEntityId ? [p.ownEntityId] : []) } }),
      ...(fenetres.length > 0 ? { concentrationPlusTard: new Set(fenetres.map((f) => f.participantId)) } : {}),
    });
    if (fenetres.length > 0) phrases.push("Une réaction aux dégâts subis peut encore jouer");
  }

  // V4-195 (Croissance d'épines) : qui subit un sol piégé le sait désormais.
  if (p.coups.some((c) => c.du.zone.zone.camouflaged)) await reconnuesParLesCoups(supabase, { campaignId: p.campaignId, lignes: p.lignes, pcEntityIds: p.pcEntityIds, callerIsGm: p.callerIsGm, coups: p.coups });
  phrases.push(...(await rompreLesConcentrations(supabase, p, r.rompues)));
  phrases.push(...(await ecrireLesSuites(supabase, p, r)));
  return phrases;
}

/**
 * V4-195 (Tempête de neige) : la Concentration que des coups ratés rompent. Un PJ par la rupture unique
 * (`breakConcentration`, qui retire ce qu'elle tenait) ; une créature par sa ligne, le MJ directement, une
 * joueuse par l'écriture signée des usages (V4-127).
 */
async function rompreLesConcentrations(supabase: TypedClient, p: ParamsDesCoups, lignes: readonly CombatParticipantRow[]): Promise<string[]> {
  const phrases: string[] = [];
  for (const ligne of lignes) {
    const estPj = ligne.entity_id !== null && p.pcEntityIds.has(ligne.entity_id);
    if (estPj && ligne.entity_id) {
      const change = await breakConcentration(supabase, { entityId: ligne.entity_id, campaignId: p.campaignId, actorUserId: p.callerId });
      if (change.broken) phrases.push(`${ligne.label} perd sa concentration sur ${change.broken.label}`);
      continue;
    }
    const tenue = ligne.concentration as { label?: unknown } | null;
    if (!tenue) continue;
    if (p.callerIsGm) await patchCombatParticipant(supabase, { participantId: ligne.id, patch: { concentration: null }, actorUserId: p.callerId, note: "Concentration rompue (zone)" });
    else await setParticipantUsageForEngine(supabase, { campaignId: p.campaignId, participantId: ligne.id, concentration: null });
    phrases.push(`${ligne.label} perd sa concentration${typeof tenue.label === "string" ? ` sur ${tenue.label}` : ""}`);
  }
  return phrases;
}

/** Les suites des coups : Résistances légendaires décomptées, zones datées « une fois par tour », pièges refermés. */
async function ecrireLesSuites(supabase: TypedClient, p: ParamsDesCoups, r: Pick<CoupsResolus, "employees" | "datees" | "refermees" | "tenues" | "tirs">): Promise<string[]> {
  const { employees, datees, refermees } = r;
  const phrases: string[] = [];
  // V4-181 : les tenues, posées après les états (le MJ directement, une joueuse par un changement signé).
  for (const t of r.tenues) await ecrireLaTenue(supabase, { campaignId: p.campaignId, callerIsGm: p.callerIsGm, ...t });

  // V4-115 (F3) : les Résistances employées, décomptées sur la ligne du monstre (journal du MJ, ou écriture signée).
  if (employees.size > 0) {
    const resolus: ResolvedEffect[] = [...employees].flatMap(([id, n]) =>
      Array.from({ length: n }, () => ({ action: "saving_throw" as const, who: `participant:${id}`, ability: "con", dc: 0, roll: 0, total: 0, passed: true, legendary_resistance: true as const })),
    );
    phrases.push(
      ...(await decompterResistancesLegendaires(supabase, {
        resolus,
        ecrire: p.callerIsGm ? ecrireUsages(supabase, p.callerId) : ecrireUsagesSignes(supabase, p.campaignId),
        peutEcrire: true,
        note: "Zone",
        lignes: p.lignes,
      })),
    );
  }

  // « Une fois par tour » : la zone datée sur la ligne frappée, du tour en cours.
  const signes: EngineChangeLine[] = [];
  for (const [id, cles] of datees) {
    const ligne = p.lignes.find((l) => l.id === id);
    if (!ligne) continue;
    const lu = zTurnUsage.safeParse(ligne.turn_usage);
    const usage = lu.success ? lu.data : EMPTY_TURN_USAGE;
    const once = { ...usage.once };
    for (const c of cles) once[c] = p.stamp;
    const suite = { ...usage, once };
    if (p.callerIsGm) await updateCombatParticipant(supabase, id, { turnUsage: suite as unknown as Json });
    else signes.push({ kind: "turn_usage", id, turn_usage: suite });
  }
  if (signes.length > 0) await applySignedEngineChange(supabase, { campaignId: p.campaignId, changes: signes });
  if (refermees.size > 0 && p.scene) await ecrireLesZonesRefermees(supabase, { ...p, scene: p.scene, instanceIds: refermees, refermees: true });
  if (r.tirs.size > 0 && p.scene) await ecrireLesTirs(supabase, { ...p, scene: p.scene, tirs: r.tirs });
  return phrases;
}

/**
 * V4-132 — range les zones refermées (`zone.sprung`), ou retendues
 * (`refermees: false`), dans leur effet, et dans la scène déjà lue (un autre
 * pas du même lot ne déclenche plus un piège refermé). Le MJ,
 * ou la personne qui porte l'effet, réécrit la ligne ; sinon l'effet est
 * retiré puis reposé par changement signé (ce que la base accepte d'un
 * joueur), comme un transfert. Coût : une écriture par zone refermée.
 */
export async function ecrireLesZonesRefermees(
  supabase: TypedClient,
  p: { campaignId: string; scene: ScèneDesZones; instanceIds: ReadonlySet<string>; refermees: boolean; callerIsGm: boolean; ownEntityId?: string },
): Promise<void> {
  await reecrireLesZones(supabase, p, (zone) => {
    if (p.refermees) zone.sprung = true;
    else delete zone.sprung;
  });
}

/**
 * V4-247 (Cordon de flèches) — les tirs usés par ce lot : la zone garde ce qui reste (`ammo`), écrit comme une
 * zone refermée (dans son effet et dans la scène lue).
 */
async function ecrireLesTirs(
  supabase: TypedClient,
  p: { campaignId: string; scene: ScèneDesZones; tirs: ReadonlyMap<string, number>; callerIsGm: boolean; ownEntityId?: string },
): Promise<void> {
  await reecrireLesZones(supabase, { ...p, instanceIds: new Set(p.tirs.keys()) }, (zone, id) => {
    if (zone.ammo !== undefined) zone.ammo = Math.max(0, zone.ammo - (p.tirs.get(id) ?? 0));
  });
}

async function reecrireLesZones(
  supabase: TypedClient,
  p: { campaignId: string; scene: ScèneDesZones; instanceIds: ReadonlySet<string>; callerIsGm: boolean; ownEntityId?: string },
  changer: (zone: ZoneFigee, instanceId: string) => void,
): Promise<void> {
  const signes: EngineChangeLine[] = [];
  for (const id of p.instanceIds) {
    const e = p.scene.effets.find((x) => x.instanceId === id);
    if (!e?.zone || !e.ruleKey) continue;
    const zone = { ...e.zone };
    changer(zone, id);
    const refermee: ActiveDurableEffect = { ...e, zone };
    for (const z of p.scene.zones) if (z.instanceId === id) z.zone = zone;
    const i = p.scene.effets.indexOf(e);
    p.scene.effets[i] = refermee;
    const ligne = effectToRow(refermee, e.ruleKey);
    if (p.callerIsGm || e.bearer === p.ownEntityId) {
      await updateFeatureEffect(supabase, id, { payload: ligne.payload as unknown as Json });
      continue;
    }
    const versPj = !e.bearer.startsWith("participant:");
    signes.push(
      { kind: "effect_remove", id },
      {
        kind: "effect_add",
        id: versPj ? e.bearer : e.bearer.slice("participant:".length),
        bearer: versPj ? "entity" : "participant",
        effect: { label: ligne.label, source_key: ligne.source_key, modifiers: ligne.modifiers, duration: ligne.duration, payload: ligne.payload },
      },
    );
  }
  if (signes.length > 0) await applySignedEngineChange(supabase, { campaignId: p.campaignId, changes: signes });
}

/**
 * Un pas sur le plan : la créature qui entre dans une zone (ou la traverse)
 * est frappée ; une zone qui suit sa créature (ou son objet de sort) et qui
 * arrive sur d'autres les frappe. Rend les phrases du journal.
 */
export async function zonesAuPas(
  supabase: TypedClient,
  p: {
    campaignId: string;
    worldId: string;
    combat: CombatRow;
    lignes: CombatParticipantRow[];
    pcEntityIds: ReadonlySet<string>;
    scene: ScèneDesZones;
    moverId: string;
    avant: Point | null;
    apres: Point;
    callerId: string;
    callerIsGm: boolean;
    ownEntityId?: string;
    /** V4-132 (règles 2014) : le pas prudent, à la moitié de sa Vitesse : les coups `half_speed_safe` ne frappent pas. */
    prudent?: boolean;
    /** V4-132 : la créature qui bouge est retenue (chausse-trappes ratées, piège) : le premier point où elle est entrée dans la zone. */
    retenu?: (arret: Point) => void;
    /** V4-193 : relevé après coup (solo) : un coup au parcours déjà daté ce tour a été joué pendant le pas. */
    parcoursDejaJoues?: true;
  },
): Promise<string[]> {
  const stamp = turnStamp(p.combat.round, p.combat.turn_index);
  const mover = p.lignes.find((l) => l.id === p.moverId);
  /** V4-132 : les zones traversées prudemment, sans jet. */
  const evitees: string[] = [];
  if (!mover) return [];
  const coups: Coup[] = [];
  const cleMover = porteurDeLaLigne(mover, p.pcEntityIds);
  // 1. Le pas de la créature (pas d'un objet de sort, qui n'est pas une créature).
  if (p.avant && !estObjetDeSort(mover)) {
    for (const du of coupsALEntree({ zones: p.scene.zones, creature: { id: cleMover, team: campDeLaLigne(mover, p.pcEntityIds), etats: etatsBruts(mover) }, avant: p.avant, apres: p.apres, campDe: p.scene.campDe, dejaFrappe: dejaFrappeSur(mover, stamp) })) {
      if (evitePrudemment(du.coup, p.prudent === true)) {
        if (!evitees.includes(du.zone.label)) evitees.push(du.zone.label);
      } else coups.push({ ligne: mover, du });
    }
    // V4-193 (Croissance d'épines) : les tranches de distance parcourues dans la zone, à chaque pas ; la traversée
    // prudente les évite aussi quand le coup le dit.
    for (const du of coupsAuParcours({ zones: p.scene.zones, creature: { id: cleMover, team: campDeLaLigne(mover, p.pcEntityIds), etats: etatsBruts(mover) }, avant: p.avant, apres: p.apres, campDe: p.scene.campDe })) {
      if (p.parcoursDejaJoues && dejaFrappeSur(mover, stamp)(du.cle)) continue;
      if (evitePrudemment(du.coup, p.prudent === true)) {
        if (!evitees.includes(du.zone.label)) evitees.push(du.zone.label);
      } else coups.push({ ligne: mover, du });
    }
  }
  // 2. Les zones qui ont bougé avec lui (il les porte, ou il est leur objet de sort).
  if (p.avant) {
    const sonObjet = (z: ZonePosee) => {
      const lanceur = p.scene.ligneDe(z.source) ?? p.scene.ligneDe(z.bearer);
      return estObjetDeSort(mover) && z.ruleKey === mover.rule_key && lanceur?.id === mover.summoned_by;
    };
    const bougees = p.scene.zones.filter((z) => (z.zone.anchor === "bearer" && z.bearer === cleMover) || (z.zone.anchor === "spell_object" && sonObjet(z)));
    for (const zone of bougees) {
      const autres = p.lignes.filter((l) => l.id !== mover.id && !estObjetDeSort(l));
      for (const l of autres) {
        const cle = porteurDeLaLigne(l, p.pcEntityIds);
        const dus = coupsDeLaZoneQuiArrive({ zone, centreAvant: p.avant, creatures: [{ id: cle, team: campDeLaLigne(l, p.pcEntityIds), pos: posOf(l), etats: etatsBruts(l) }], campDe: p.scene.campDe, dejaFrappe: dejaFrappeSur(l, stamp) });
        for (const du of dus) coups.push({ ligne: l, du });
      }
    }
  }
  const phrases = [
    ...evitees.map((nom) => traverseePrudente(mover.label, nom)),
    ...(await jouerLesCoups(supabase, {
      campaignId: p.campaignId,
      worldId: p.worldId,
      combat: p.combat,
      lignes: p.lignes,
      pcEntityIds: p.pcEntityIds,
      scene: p.scene,
      coups,
      stamp,
      callerId: p.callerId,
      callerIsGm: p.callerIsGm,
      ...(p.ownEntityId ? { ownEntityId: p.ownEntityId } : {}),
      ...(p.retenu && p.avant
        ? {
            surRetenue: (id: string, retenants: readonly CoupDue[]) => {
              if (id !== mover.id) return;
              const arret = retenants.map((du) => pointDEntree(du.zone, du.coup, p.avant!, p.apres)).find((pt): pt is Point => pt !== null);
              if (arret) p.retenu!(arret);
            },
          }
        : {}),
    })),
  ];
  // 3. Sortir d'une zone dont les états ne durent que dedans (Toile d'araignée) : ceux que la créature porte tombent.
  if (p.avant && !estObjetDeSort(mover)) {
    const porte = Array.isArray(mover.conditions) ? mover.conditions.filter((c): c is string => typeof c === "string") : [];
    const tombent = etatsQuiTombentEnSortant({ zones: p.scene.zones, avant: p.avant, apres: p.apres }).filter((c) => porte.includes(c));
    if (tombent.length > 0) {
      const note = `${mover.label} sort de la zone : ${tombent.join(", ")} tombe.`;
      await applyResolvedEffects(supabase, {
        campaignId: p.campaignId,
        callerId: p.callerId,
        actor: null,
        scene: null,
        spend: null,
        effects: tombent.map((key) => ({ action: "remove_condition" as const, who: cleMover, key })),
        note,
        fromEventId: null,
        combatId: p.combat.id,
        participants: p.lignes,
        ...(p.callerIsGm ? { gmJournal: true } : { signedWrites: { ownEntityIds: new Set(p.ownEntityId ? [p.ownEntityId] : []) } }),
      });
      phrases.push(note);
    }
  }
  return phrases;
}

/**
 * La bascule de tour (au MJ) : à la fin du tour du sortant, ses zones de fin
 * de tour et ses effets de fin de tour ; au début du tour de l'entrant, les
 * mêmes du début. Rend les phrases du journal.
 */
export async function zonesALaBascule(
  supabase: TypedClient,
  p: {
    campaignId: string;
    worldId: string;
    combat: CombatRow;
    lignes: CombatParticipantRow[];
    pcEntityIds: ReadonlySet<string>;
    sortant: CombatParticipantRow | undefined;
    entrant: CombatParticipantRow | undefined;
    /** Le tour qui commence. */
    suivant: { round: number; turnIndex: number };
    callerId: string;
  },
): Promise<string[]> {
  const scene = await lireLesZones(supabase, { campaignId: p.campaignId, combatId: p.combat.id, lignes: p.lignes, pcEntityIds: p.pcEntityIds, callerIsGm: true });
  const aDesPeriodiques = scene.effets.some((e) => (e.periodic ?? []).length > 0);
  // V4-149 : une zone d'aura sans jeton peut encore frapper qui le MJ a dit dans l'aura de son porteur.
  const aDesAurasDites = scene.effets.some((e) => e.zone?.aura === true) && p.lignes.some((l) => Array.isArray(l.in_aura_of) && l.in_aura_of.length > 0);
  // V4-195 (Malédiction) : un JS au début du tour, sans effet de chaque tour (l'action perdue sur un échec).
  const aDesJetsDeDebut = scene.effets.some((e) => e.repeatSave?.on === "turn_start");
  // V4-258 (Corps brûlant) : qui commence son tour lié par une empoignade à une créature qui brûle à la touche, même sans plan.
  const aDesTouches = scene.effets.some((e) => e.zone?.hits?.some((h) => h.when.includes("touched")));
  if (scene.zones.length === 0 && !aDesPeriodiques && !aDesAurasDites && !aDesJetsDeDebut && !aDesTouches) return [];
  const phrases: string[] = [];
  const moments: { ligne: CombatParticipantRow | undefined; moment: "turn_end" | "turn_start"; stamp: string }[] = [
    { ligne: p.sortant, moment: "turn_end", stamp: turnStamp(p.combat.round, p.combat.turn_index) },
    { ligne: p.entrant, moment: "turn_start", stamp: turnStamp(p.suivant.round, p.suivant.turnIndex) },
  ];
  let lignes = p.lignes;
  for (const m of moments) {
    if (!m.ligne || estObjetDeSort(m.ligne)) continue;
    const ligne = lignes.find((l) => l.id === m.ligne!.id) ?? m.ligne;
    const cle = porteurDeLaLigne(ligne, p.pcEntityIds);
    // D11 : l'effet de chaque tour du porteur.
    // V4-90 : plusieurs effets au même moment : l'ordre des effets simultanés (soins d'abord, puis le plus ancien, par défaut).
    // V4-183 (choix A) : pour un personnage, la préférence posée d'avance (lue seulement quand deux effets tombent ensemble).
    // V4-195 (Tempête de neige) : au début de son tour, dans une zone qui éteint les flammes, l'effet En feu tombe avant de brûler.
    const eteints = m.moment === "turn_start" ? feuxEteintsParLesZones(scene.effets, cle, scene.zones, ligne.pos_x !== null && ligne.pos_y !== null ? { x: Number(ligne.pos_x), y: Number(ligne.pos_y) } : null) : null;
    if (eteints) {
      for (const id of eteints.instanceIds) await deleteFeatureEffect(supabase, id);
      scene.effets = scene.effets.filter((e) => !eteints.instanceIds.includes(e.instanceId));
      phrases.push(`${ligne.label} : ${eteints.zone} éteint ses flammes.`);
    }
    const duMoment = periodiquesDuMoment(scene.effets, cle, m.moment);
    // V4-185 : pour un monstre, celle que le MJ a posée sur sa ligne.
    const estPj = ligne.entity_id !== null && p.pcEntityIds.has(ligne.entity_id);
    const preference = duMoment.length < 2 ? undefined : estPj && ligne.entity_id ? (await getEntityRuntimeState(supabase, ligne.entity_id, p.campaignId)).ordre_des_effets : preferenceDeLaLigne(zTurnUsage.safeParse(ligne.turn_usage).data?.once);
    const periodiques = ordreDesEffetsSimultanes(duMoment, { cle: (x) => x.instanceId, soigne: (x) => x.effet.kind === "heal", ...(preference ? { preference } : {}) });
    if (periodiques.length > 0) {
      const who = `participant:${ligne.id}`;
      const effets: ResolvedEffect[] = [];
      const dites: string[] = [];
      if (periodiques.length > 1) dites.push(`${ligne.label}, ${periodiques.length} effets au même moment (${preference === "degats" ? "dégâts d'abord" : preference === "arrivee" ? "dans l'ordre d'arrivée" : "soins d'abord"}${preference ? ", son choix" : ""})`);
      for (const per of periodiques) {
        // V4-115 (F5) : un effet de chaque tour qui ne joue pas après certains dégâts subis depuis son dernier tour.
        const empeche = m.moment === "turn_start" ? periodiqueEmpeche(per.effet, typesSubis(Array.isArray(ligne.conditions) ? ligne.conditions.filter((c): c is string => typeof c === "string") : [])) : null;
        if (empeche) {
          dites.push(`${ligne.label} (${per.label}) : sans effet ce tour, il a subi des dégâts (${empeche})`);
          continue;
        }
        // V4-192 : des PV temporaires aussi (Héroïsme).
        const lu = effetDuPeriodique(per, who, serverRng);
        effets.push(lu.effet);
        dites.push(`${ligne.label} (${per.label}) : ${lu.phrase}`);
      }
      // V4-173 : un PJ qui subit l'effet de chaque tour peut y réagir (Défense du chasseur supérieure) ; la fenêtre
      // s'ouvre d'abord, sa concentration attend la reprise.
      const coupsPj = ligne.entity_id !== null && p.pcEntityIds.has(ligne.entity_id) ? effets.flatMap((e) => (e.action === "deal_damage" ? [{ ligne, montant: e.amount, type: e.damage_type ?? null, quoi: periodiques.map((x) => x.label).join(", ") }] : [])) : [];
      const fenetres = await fenetresApresDegatsALaTable(supabase, { campaignId: p.campaignId, combat: p.combat, coups: coupsPj, callerIsGm: true, locale: "fr" });
      await applyResolvedEffects(supabase, { campaignId: p.campaignId, callerId: p.callerId, actor: null, scene: null, spend: null, effects: effets, note: dites.join(" ; "), fromEventId: null, combatId: p.combat.id, participants: lignes, gmJournal: true, ...(fenetres.length > 0 ? { concentrationPlusTard: new Set([ligne.id]) } : {}) });
      phrases.push(...dites);
      if (fenetres.length > 0) phrases.push("Une réaction aux dégâts subis peut encore jouer");
    }
    // V4-192 (Châtiment de fournaise) : la sauvegarde refaite au début du tour, après l'effet de chaque tour.
    if (m.moment === "turn_start" && scene.effets.some((e) => e.bearer === cle && e.repeatSave?.on === "turn_start")) {
      // Import différé : `repeatSaves` passe par la fiche du personnage, qui revient ici.
      const { rollRepeatSavesAtTurnEnd } = await import("@/src/server/services/repeatSaves");
      const apres = (await listCombatParticipants(supabase, p.combat.id)).find((l) => l.id === ligne.id) ?? ligne;
      if ((apres.hp_current ?? 1) > 0) {
        const jets = await rollRepeatSavesAtTurnEnd(supabase, { campaignId: p.campaignId, combatId: p.combat.id, ending: apres, actorUserId: p.callerId, quand: "turn_start", acteurDuTour: `participant:${ligne.id}` });
        for (const j of jets) phrases.push(`${ligne.label} (${j.label}) : sauvegarde ${j.suite ?? (j.passed ? "réussie, l'effet prend fin" : "ratée")}`);
      }
    }
    // D5 : les zones où la créature commence ou finit son tour.
    const creature = { id: cle, team: campDeLaLigne(ligne, p.pcEntityIds), etats: etatsBruts(ligne) };
    const surLePlan = coupsDuMoment({ zones: scene.zones, creature: { ...creature, pos: posOf(ligne) }, moment: m.moment, campDe: scene.campDe, dejaFrappe: dejaFrappeSur(ligne, m.stamp) });
    // V4-149 : sans plan, les zones d'aura où le MJ l'a dite (« Dans l'aura de… ») ; une zone déjà jouée sur le plan ne frappe pas deux fois.
    const dites = coupsDuMoment({ zones: zonesDitesPour(scene, ligne, lignes, p.pcEntityIds), creature: { ...creature, pos: pointADistance(0) }, moment: m.moment, campDe: scene.campDe, dejaFrappe: dejaFrappeSur(ligne, m.stamp) });
    const tenus = m.moment === "turn_start" && aDesTouches ? coupsDEmpoignade(scene.effets, cle) : [];
    const dus = [...surLePlan, ...dites.filter((d) => !surLePlan.some((x) => x.zone.instanceId === d.zone.instanceId)), ...tenus];
    phrases.push(...(await jouerLesCoups(supabase, { campaignId: p.campaignId, worldId: p.worldId, combat: p.combat, lignes, pcEntityIds: p.pcEntityIds, scene, coups: dus.map((du) => ({ ligne, du })), stamp: m.stamp, callerId: p.callerId, callerIsGm: true })));
    if (periodiques.length > 0 || dus.length > 0) {
      lignes = await listCombatParticipants(supabase, p.combat.id);
    }
  }
  return phrases;
}

/** V4-258 — les coups `touched` que subit, au début de son tour, une créature liée à leur porteur par une empoignade. */
export function coupsDEmpoignade(effets: readonly ActiveDurableEffect[], cle: string): CoupDue[] {
  return liesParUneEmpoignade(effets, cle).flatMap((porteur) => coupsALaTouche(effets, porteur).map(({ zone, coup }) => ({ zone, coup, cle: `touche:${zone.instanceId}` })));
}

/**
 * V4-258 (Spasmes d'agonie) — des créatures convoquées tombent à 0 PV, ou ce qui les a convoquées prend fin : leurs
 * coups `vanish` frappent une fois, autour d'elles. L'effet est retiré d'abord : une seconde fin du même porteur ne
 * trouve plus rien. Sans place sur le plan, ceux que le MJ a dits près d'elle (« Dans l'aura de… ») ; personne de
 * dit : une phrase le rappelle. `proches` (le solo sans plan) nomme ces lignes à la place.
 *
 * Coût (QUOTAS) : rien sans créature convoquée qui part ; sinon une lecture des effets du combat, puis, s'il y a
 * une explosion, le combat, la campagne, un retrait et les écritures des coups.
 */
export async function eclaterLesConvoques(
  supabase: TypedClient,
  p: EclatsAJouer,
): Promise<string[]> {
  if (p.ids.length === 0) return [];
  const effets = await effetsDuCombat(supabase, { campaignId: p.campaignId, combatId: p.combatId, participants: p.lignes, pcEntityIds: p.pcEntityIds, callerIsGm: p.callerIsGm });
  const phrases: string[] = [];
  for (const id of p.ids) {
    const ligne = p.lignes.find((l) => l.id === id);
    const cle = `participant:${id}`;
    const siens = effets.filter((e) => e.bearer === cle && e.zone?.hits?.some((h) => h.when.includes("vanish")));
    if (!ligne || siens.length === 0) continue;
    const combat = await getCombatById(supabase, p.combatId);
    const worldId = (await getCampaignById(supabase, p.campaignId))?.world_id;
    if (!combat || !worldId) continue;
    if (p.callerIsGm) for (const e of siens) await deleteFeatureEffect(supabase, e.instanceId);
    else await applySignedEngineChange(supabase, { campaignId: p.campaignId, changes: siens.map((e) => ({ kind: "effect_remove" as const, id: e.instanceId })) });
    // Relues : les PV viennent de changer, et un éclat peut en suivre un autre.
    const lignes = p.callerIsGm ? await listCombatParticipants(supabase, p.combatId) : await readCombatParticipantsSigned(supabase, { campaignId: p.campaignId, combatId: p.combatId });
    const autres = lignes.filter((l) => l.id !== id && !estObjetDeSort(l) && ((l.hp_current ?? 1) > 0 || (l.entity_id !== null && p.pcEntityIds.has(l.entity_id))));
    const ici = posOf(ligne);
    const nommes = new Set(p.proches?.(ligne) ?? autres.flatMap((l) => (Array.isArray(l.in_aura_of) && l.in_aura_of.includes(id) ? [l.id] : [])));
    const zones = zonesDuPorteurADistance(siens, cle);
    const campDe = (k: string) => ((l) => (l ? campDeLaLigne(l, p.pcEntityIds) : null))(lignes.find((l) => porteurDeLaLigne(l, p.pcEntityIds) === k));
    const coups = autres.flatMap((l) => {
      const la = posOf(l);
      const pos = ici && la ? pointADistance(distance(ici, la)) : nommes.has(l.id) ? pointADistance(0) : null;
      return coupsDuMoment({ zones, creature: { id: porteurDeLaLigne(l, p.pcEntityIds), team: campDeLaLigne(l, p.pcEntityIds), pos, etats: etatsBruts(l) }, moment: "vanish", campDe, dejaFrappe: () => false }).map((du) => ({ ligne: l, du }));
    });
    phrases.push(`${ligne.label} : ${[...new Set(siens.map((e) => e.label))].join(", ")}${coups.length > 0 ? "" : ici ? ", personne n'est assez près" : ", sans personne de dit près d'elle (« Dans l'aura de… ») : au MJ de lancer les sauvegardes"}.`);
    phrases.push(...(await jouerLesCoups(supabase, { campaignId: p.campaignId, worldId, combat, lignes, pcEntityIds: p.pcEntityIds, coups, stamp: turnStamp(combat.round, combat.turn_index), callerId: p.callerId, callerIsGm: p.callerIsGm, ...(p.ownEntityId ? { ownEntityId: p.ownEntityId } : {}) })));
  }
  return phrases;
}

/** V4-258 : qui importe ce module a l'explosion ; une route qui ne l'importe pas appelle cette fonction (`eclatsDesConvoques.ts`). */
export function brancherLesEclats(): void {
  enregistrerLeJoueurDEclats(eclaterLesConvoques);
}
brancherLesEclats();

/**
 * V4-132 — le pas d'un PNJ du solo, PENDANT son tour : le moteur des PNJ tient
 * places, PV et états en mémoire et les écrit à la fin. Les zones où il entre
 * sont lancées ici (sauvegardes, dégâts, états) ; leurs suites s'écrivent tout
 * de suite (zone datée « une fois par tour », piège refermé, Résistance
 * légendaire), mais dégâts et états reviennent à l'appelant, qui les tient en
 * mémoire avec les siens. Un coup qui retient (Vitesse 0) l'arrête où il est
 * entré : `arret`. Le relevé de fin de tour (`zonesAuPasDesPnj`) ne le refrappe
 * pas, la zone étant datée.
 *
 * Coût (docs/QUOTAS.md) : rien sans zone où il entre ; sinon le bonus de
 * sauvegarde de la créature, une écriture de son usage du tour, et une par
 * piège refermé.
 */
export async function coupsDuPasEnMemoire(
  supabase: TypedClient,
  p: {
    campaignId: string;
    worldId: string;
    combat: CombatRow;
    lignes: CombatParticipantRow[];
    pcEntityIds: ReadonlySet<string>;
    scene: ScèneDesZones;
    mover: CombatParticipantRow;
    avant: Point;
    apres: Point;
    callerId: string;
    /** Les zones déjà frappées pendant ce tour des PNJ (`<ligne>|<clé>`), tenues par l'appelant ; complété ici. */
    frappes: Set<string>;
    /** V4-132 (règles 2014) : il traverse à la moitié de sa Vitesse : les coups `half_speed_safe` ne le frappent pas. */
    prudent?: boolean;
  },
): Promise<{ phrases: string[]; degats: { amount: number; damage_type: string }[]; conditions: string[]; arret: Point | null }> {
  const rien = { phrases: [], degats: [], conditions: [], arret: null };
  if (estObjetDeSort(p.mover) || p.scene.zones.length === 0) return rien;
  const stamp = turnStamp(p.combat.round, p.combat.turn_index);
  const cle = porteurDeLaLigne(p.mover, p.pcEntityIds);
  const deja = dejaFrappeSur(p.mover, stamp);
  const entres = coupsALEntree({ zones: p.scene.zones, creature: { id: cle, team: campDeLaLigne(p.mover, p.pcEntityIds), etats: etatsBruts(p.mover) }, avant: p.avant, apres: p.apres, campDe: p.scene.campDe, dejaFrappe: (c) => deja(c) || p.frappes.has(`${p.mover.id}|${c}`) });
  // V4-193 (Croissance d'épines) : les tranches de distance parcourues dans la zone, sans limite au tour.
  const parcours = coupsAuParcours({ zones: p.scene.zones, creature: { id: cle, team: campDeLaLigne(p.mover, p.pcEntityIds), etats: etatsBruts(p.mover) }, avant: p.avant, apres: p.apres, campDe: p.scene.campDe });
  const tous = [...entres, ...parcours];
  const dus = tous.filter((du) => !evitePrudemment(du.coup, p.prudent === true));
  const evitees = [...new Set(tous.filter((du) => evitePrudemment(du.coup, p.prudent === true)).map((du) => du.zone.label))].map((nom) => traverseePrudente(p.mover.label, nom));
  if (dus.length === 0) return { ...rien, phrases: evitees };
  const params: ParamsDesCoups = { campaignId: p.campaignId, worldId: p.worldId, combat: p.combat, lignes: p.lignes, pcEntityIds: p.pcEntityIds, scene: p.scene, coups: dus.map((du) => ({ ligne: p.mover, du })), stamp, callerId: p.callerId, callerIsGm: true };
  const r = await resoudreLesCoups(supabase, params);
  for (const du of dus) if (du.coup.per_metres === undefined) p.frappes.add(`${p.mover.id}|${du.cle}`);
  // La zone datée s'ajoute à celles du tour : la ligne en mémoire n'a pas les dates écrites plus tôt dans ce tour.
  const datees = new Map([...r.datees].map(([id, cles]) => [id, new Set([...cles, ...[...p.frappes].filter((f) => f.startsWith(`${id}|`)).map((f) => f.slice(id.length + 1))])]));
  const phrases = [...evitees, ...r.phrases, ...(await ecrireLesSuites(supabase, params, { ...r, datees }))];
  const suite = r.parLigne.get(p.mover.id) ?? { degats: [], conditions: [], retenuPar: [] };
  let arret: Point | null = null;
  for (const du of suite.retenuPar) {
    const pt = pointDEntree(du.zone, du.coup, p.avant, p.apres);
    if (pt) arret = pt;
    if (pt) break;
  }
  return { phrases, degats: suite.degats, conditions: suite.conditions, arret };
}

/**
 * V4-132 — le tour des PNJ du solo : chaque PNJ qui a bougé sur le plan (sa
 * place d'avant est encore celle de sa ligne) traverse les zones posées. Lu
 * seulement si quelqu'un a bougé : une lecture des lignes et des effets du
 * combat ; rien de plus sans zone. Rend les phrases du journal.
 */
export async function zonesAuPasDesPnj(
  supabase: TypedClient,
  p: { campaignId: string; callerId: string; combat: CombatRow; pcEntityId: string; bouges: readonly { id: string; apres: Point }[] },
): Promise<string[]> {
  if (p.bouges.length === 0) return [];
  try {
    const lignes = await listCombatParticipants(supabase, p.combat.id);
    const pcEntityIds = new Set([p.pcEntityId]);
    const scene = await lireLesZones(supabase, { campaignId: p.campaignId, combatId: p.combat.id, lignes, pcEntityIds, callerIsGm: true });
    if (scene.zones.length === 0) return [];
    const worldId = (await getCampaignById(supabase, p.campaignId))?.world_id;
    if (!worldId) return [];
    const phrases: string[] = [];
    for (const b of p.bouges) {
      const ligne = lignes.find((l) => l.id === b.id);
      const avant = ligne ? posOf(ligne) : null;
      if (!ligne || !avant || estObjetDeSort(ligne) || (ligne.hp_current !== null && ligne.hp_current <= 0)) continue;
      if (avant.x === b.apres.x && avant.y === b.apres.y) continue;
      phrases.push(...(await zonesAuPas(supabase, { campaignId: p.campaignId, worldId, combat: p.combat, lignes, pcEntityIds, scene, moverId: b.id, avant, apres: b.apres, callerId: p.callerId, callerIsGm: true, parcoursDejaJoues: true })));
    }
    return phrases;
  } catch (e) {
    console.error("Zones au pas des PNJ (solo) : non jouées", e);
    return [];
  }
}

/**
 * V4-179 — en solo, personne ne bascule le tour : à la fin du round des PNJ
 * (`finDuRoundSolo`), chaque créature nommée subit les zones où elle finit
 * (ou commence) son tour, comme à la bascule de la table — seulement les
 * coups de zone, les effets de chaque tour gardant leur propre chemin en
 * solo. Datés du tour du combat (« une fois par tour »).
 *
 * Coût (QUOTAS) : rien sans objet de sort posé (le cas courant) ; sinon une
 * lecture des effets du combat, puis les écritures des coups. Avec
 * `zonesPortees` (la fin du round solo, V4-247), cette lecture a toujours lieu.
 */
export async function zonesAuMomentEnSolo(
  supabase: TypedClient,
  p: {
    campaignId: string;
    worldId: string;
    combat: CombatRow;
    lignes: CombatParticipantRow[];
    pcEntityIds: ReadonlySet<string>;
    creatures: readonly CombatParticipantRow[];
    moment: "turn_end" | "turn_start";
    callerId: string;
    /** V4-195 : seulement ces coups (le feu d'une toile au début du tour du personnage). */
    seulement?: (coup: CoupFige) => boolean;
    /**
     * V4-247 (Présence royale de Yolane) : lire aussi les zones portées par une créature (une émanation), pas
     * seulement celles d'un objet de sort ; une lecture des effets du combat de plus quand aucun objet n'est posé.
     */
    zonesPortees?: boolean;
  },
): Promise<string[]> {
  if (!p.zonesPortees && !p.lignes.some((l) => estObjetDeSort(l) && posOf(l) !== null)) return [];
  const scene = await lireLesZones(supabase, { campaignId: p.campaignId, combatId: p.combat.id, lignes: p.lignes, pcEntityIds: p.pcEntityIds, callerIsGm: true });
  if (scene.zones.length === 0) return [];
  const stamp = turnStamp(p.combat.round, p.combat.turn_index);
  const coups: Coup[] = [];
  for (const c of p.creatures) {
    const ligne = p.lignes.find((l) => l.id === c.id) ?? c;
    if (estObjetDeSort(ligne) || (ligne.hp_current ?? 1) <= 0) continue;
    const dus = coupsDuMoment({ zones: scene.zones, creature: { id: porteurDeLaLigne(ligne, p.pcEntityIds), team: campDeLaLigne(ligne, p.pcEntityIds), pos: posOf(ligne), etats: etatsBruts(ligne) }, moment: p.moment, campDe: scene.campDe, dejaFrappe: dejaFrappeSur(ligne, stamp) });
    for (const du of dus) if (!p.seulement || p.seulement(du.coup)) coups.push({ ligne, du });
  }
  if (coups.length === 0) return [];
  return jouerLesCoups(supabase, { campaignId: p.campaignId, worldId: p.worldId, combat: p.combat, lignes: p.lignes, pcEntityIds: p.pcEntityIds, scene, coups, stamp, callerId: p.callerId, callerIsGm: true, deplacerLesPousses: true });
}

/**
 * V4-179 — un mur apparaît (sa première pose) : qui est dans son épaisseur en
 * est repoussé (`pushes_out`, Mur de force, Mur de pierre), puis les coups
 * `appear` frappent (Mur de feu : sauvegarde de Dextérité). Le MJ écrit
 * directement ; une joueuse, par écritures signées. Rend les phrases du journal.
 *
 * Coût (QUOTAS) : au geste de pose seulement ; une écriture par créature
 * repoussée, puis ceux des coups.
 */
export async function apparitionDuMur(
  supabase: TypedClient,
  p: { campaignId: string; worldId: string; combat: CombatRow; lignes: CombatParticipantRow[]; pcEntityIds: ReadonlySet<string>; zone: ZonePosee; campDe: (id: string) => string | null; callerId: string; callerIsGm: boolean; ownEntityId?: string; /** V4-181 : les lignes que le lanceur pousse de l'autre côté que le leur. */ retournes?: readonly string[]; /** V4-187 : le solo déplace les jetons repoussés le long d'une ligne de vent. */ deplacerLesPousses?: boolean },
): Promise<string[]> {
  const creatures = p.lignes.filter((l) => !estObjetDeSort(l) && (l.hp_current ?? 1) > 0);
  const phrases: string[] = [];
  const pousses = poussesHorsDuMur(p.zone, creatures.map((l) => ({ id: l.id, pos: posOf(l), retourne: p.retournes?.includes(l.id) === true })));
  let lignes = p.lignes;
  if (pousses.length > 0) {
    if (p.callerIsGm) for (const x of pousses) await updateCombatParticipant(supabase, x.id, { position: x.point });
    else await applySignedEngineChange(supabase, { campaignId: p.campaignId, changes: pousses.map((x) => ({ kind: "position" as const, id: x.id, position: x.point })) });
    lignes = p.lignes.map((l) => {
      const x = pousses.find((q) => q.id === l.id);
      return x ? { ...l, pos_x: x.point.x, pos_y: x.point.y } : l;
    });
    phrases.push(`${p.zone.label} repousse ${pousses.map((x) => p.lignes.find((l) => l.id === x.id)?.label ?? x.id).join(", ")} hors du mur`);
  }
  // Qui est touché se lit aux places d'avant la poussée (Mur de glace : repoussée, puis sauvegarde) ; le coup se joue sur la ligne déplacée.
  const dus = coupsALApparition({
    zone: p.zone,
    creatures: p.lignes.filter((l) => !estObjetDeSort(l) && (l.hp_current ?? 1) > 0).map((l) => ({ id: porteurDeLaLigne(l, p.pcEntityIds), team: campDeLaLigne(l, p.pcEntityIds), pos: posOf(l), etats: etatsBruts(l) })),
    campDe: p.campDe,
  });
  const coups: Coup[] = dus.flatMap((du) => {
    const ligne = lignes.find((l) => porteurDeLaLigne(l, p.pcEntityIds) === du.cle.slice(`zone:${p.zone.instanceId}:`.length));
    return ligne ? [{ ligne, du }] : [];
  });
  const stamp = turnStamp(p.combat.round, p.combat.turn_index);
  phrases.push(...(await jouerLesCoups(supabase, { campaignId: p.campaignId, worldId: p.worldId, combat: p.combat, lignes, pcEntityIds: p.pcEntityIds, coups, stamp, callerId: p.callerId, callerIsGm: p.callerIsGm, deplacerLesPousses: p.deplacerLesPousses === true, ...(p.ownEntityId ? { ownEntityId: p.ownEntityId } : {}) })));
  return phrases;
}

/**
 * V4-181 — un objet de sort posé pour la première fois sur le plan (la Brume mortelle) :
 * les coups `appear` des zones qu'il porte frappent qui s'y trouve déjà (« chaque créature
 * prise dans la Sphère effectue un jet de sauvegarde »). Un mur passe par `poserUnMur`.
 *
 * Coût (QUOTAS) : à la première pose d'un objet de sort seulement ; les zones relues, puis les coups.
 */
export async function apparitionDesZonesDeLObjet(
  supabase: TypedClient,
  p: { campaignId: string; worldId: string; combat: CombatRow; lignes: CombatParticipantRow[]; pcEntityIds: ReadonlySet<string>; objetId: string; callerId: string; callerIsGm: boolean; ownEntityId?: string },
): Promise<string[]> {
  const scene = await lireLesZones(supabase, { campaignId: p.campaignId, combatId: p.combat.id, lignes: p.lignes, pcEntityIds: p.pcEntityIds, callerIsGm: true });
  const phrases: string[] = [];
  // V4-195 (Lumière du jour, Ténèbres) : la zone posée dissipe celles qu'elle chevauche (le MJ directement, une joueuse par l'écriture signée).
  for (const effet of scene.effets) {
    if (!effet.zone?.dispels || ancreDeLaZone({ ...effet, zone: effet.zone }, p.lignes, p.pcEntityIds) !== p.objetId) continue;
    const posee = scene.zones.find((z) => z.instanceId === effet.instanceId);
    for (const z of posee ? zonesDissipees(posee, scene.zones) : []) {
      if (p.callerIsGm) await deleteFeatureEffect(supabase, z.instanceId);
      else await applySignedEngineChange(supabase, { campaignId: p.campaignId, changes: [{ kind: "effect_remove", id: z.instanceId }] });
      phrases.push(`${effet.label} dissipe ${z.label}`);
    }
    // Et la lumière d'un sort portée par une créature (Lumière, Flamme éternelle) dont l'éclat touche la zone.
    const porteurs = p.lignes.map((l) => ({ cle: porteurDeLaLigne(l, p.pcEntityIds), pos: posOf(l) }));
    for (const e of posee ? lumieresPorteesDissipees(posee, porteurs, scene.effets) : []) {
      if (p.callerIsGm) await deleteFeatureEffect(supabase, e.instanceId);
      else await applySignedEngineChange(supabase, { campaignId: p.campaignId, changes: [{ kind: "effect_remove", id: e.instanceId }] });
      const porteur = p.lignes.find((l) => porteurDeLaLigne(l, p.pcEntityIds) === e.bearer);
      phrases.push(`${effet.label} dissipe ${e.label}${porteur ? ` de ${porteur.label}` : ""}`);
    }
  }
  // V4-195 (Croissance d'épines) : qui voit la zone apparaître la sait piégée.
  await reconnaissancesALaPoseDesZones(supabase, { campaignId: p.campaignId, lignes: p.lignes, pcEntityIds: p.pcEntityIds, callerIsGm: p.callerIsGm, objetId: p.objetId, scene });
  // V4-195 (Toile d'araignée) : posée sans appui sur le plan, la toile s'effondre au prochain tour du lanceur.
  phrases.push(...(await appuiDesZonesPosees(supabase, { campaignId: p.campaignId, combat: p.combat, lignes: p.lignes, pcEntityIds: p.pcEntityIds, callerIsGm: p.callerIsGm, objetId: p.objetId, scene })));
  for (const effet of scene.effets) {
    const zone = effet.zone;
    if (!zone || zone.wall || zone.anchor !== "spell_object" || !(zone.hits ?? []).some((h) => h.when.includes("appear"))) continue;
    if (ancreDeLaZone({ ...effet, zone }, p.lignes, p.pcEntityIds) !== p.objetId) continue;
    const posee = scene.zones.find((z) => z.instanceId === effet.instanceId);
    if (!posee) continue;
    phrases.push(...(await apparitionDuMur(supabase, { campaignId: p.campaignId, worldId: p.worldId, combat: p.combat, lignes: p.lignes, pcEntityIds: p.pcEntityIds, zone: posee, campDe: scene.campDe, callerId: p.callerId, callerIsGm: p.callerIsGm, ...(p.ownEntityId ? { ownEntityId: p.ownEntityId } : {}) })));
  }
  return phrases;
}

/**
 * V4-181 — au début du tour d'une créature, ses zones qui dérivent (Brume
 * mortelle) s'éloignent d'elle : l'objet du sort avance de `drift.metres`, et
 * la zone qui arrive sur d'autres les frappe comme un objet déplacé
 * (`zonesAuPas`). Rend les phrases du journal.
 *
 * Coût (QUOTAS) : rien n'est lu si la créature n'a pas d'objet de sort posé ;
 * sinon les zones, une écriture par objet qui dérive, puis les coups.
 */
export async function deriveDesZones(
  supabase: TypedClient,
  p: { campaignId: string; worldId: string; combat: CombatRow; lignes: CombatParticipantRow[]; pcEntityIds: ReadonlySet<string>; starting: CombatParticipantRow; callerId: string; callerIsGm: boolean; ownEntityId?: string },
): Promise<string[]> {
  const objets = p.lignes.filter((l) => l.summoned_by === p.starting.id && estObjetDeSort(l) && posOf(l) !== null);
  const depuis = posOf(p.starting);
  if (objets.length === 0 || !depuis) return [];
  const scene = await lireLesZones(supabase, { campaignId: p.campaignId, combatId: p.combat.id, lignes: p.lignes, pcEntityIds: p.pcEntityIds, callerIsGm: true });
  const phrases: string[] = [];
  let lignes = p.lignes;
  for (const effet of scene.effets) {
    const zone = effet.zone;
    if (!zone?.drift) continue;
    const objetId = ancreDeLaZone({ ...effet, zone }, lignes, p.pcEntityIds);
    const objet = objets.find((o) => o.id === objetId);
    const avant = objet ? posOf(lignes.find((l) => l.id === objet.id) ?? objet) : null;
    const apres = avant ? pointDeDerive(avant, depuis, zone.drift.metres) : null;
    if (!objet || !avant || !apres) continue;
    if (p.callerIsGm) await updateCombatParticipant(supabase, objet.id, { position: apres });
    else await applySignedEngineChange(supabase, { campaignId: p.campaignId, changes: [{ kind: "position", id: objet.id, position: apres }] });
    lignes = lignes.map((l) => (l.id === objet.id ? { ...l, pos_x: apres.x, pos_y: apres.y } : l));
    phrases.push(`${effet.label} s'éloigne de ${p.starting.label} de ${String(zone.drift.metres).replace(".", ",")} m`);
    const apresLaDerive = await lireLesZones(supabase, { campaignId: p.campaignId, combatId: p.combat.id, lignes, pcEntityIds: p.pcEntityIds, callerIsGm: true });
    phrases.push(...(await zonesAuPas(supabase, { campaignId: p.campaignId, worldId: p.worldId, combat: p.combat, lignes, pcEntityIds: p.pcEntityIds, scene: apresLaDerive, moverId: objet.id, avant, apres, callerId: p.callerId, callerIsGm: p.callerIsGm, ...(p.ownEntityId ? { ownEntityId: p.ownEntityId } : {}) })));
  }
  return phrases;
}

/**
 * V4-181 — l'effet qui tient les états d'un coup de zone (`hold`) : Aveuglé pendant 1 minute, Entravé jusqu'à trois
 * réussites ou trois échecs (couche indigo du Mur prismatique). Sa source est celle de la zone (le lanceur).
 */
export function tenueDuCoup(du: CoupDue, conditions: readonly string[], porteur: string, round: number | null, ligneId?: string): ActiveDurableEffect {
  const h = du.coup.hold!;
  const rs = h.repeat_save;
  const id = `${du.zone.instanceId}:tenue:${conditions.join("+")}`;
  return {
    instanceId: id,
    effectId: `zone_hold:${du.zone.ruleKey ?? du.zone.instanceId}`,
    activationId: `zone_hold:${du.zone.ruleKey ?? du.zone.instanceId}`,
    label: `${du.zone.label} (${conditions.join(", ")})`,
    bearer: porteur,
    // V4-258 : « jusqu'au début de son prochain tour » : compté sur les tours de qui le subit.
    source: h.until_next_turn_start ? porteur : du.zone.source,
    conditions: [...conditions],
    modifiers: [],
    concentration: false,
    // V4-197 (Ange vengeur) : « ou jusqu'à ce qu'elle subisse des dégâts ».
    endsOn: h.ends_on_damage ? [{ event: "damage_taken", subject: "bearer" }] : [],
    ...(h.attacks_against && h.attacks_against.length > 0 ? { rolls: { attacks_against: h.attacks_against.map((a) => ({ ...a })) } } : {}),
    remainingRounds: h.until_next_turn_start ? 1 : (h.rounds ?? null),
    // V4-181 : « jusqu'à la fin du tour en cours » (Nuage nauséabond) : le tour de qui le subit.
    untilTurnEnd: h.until_turn_end ? { actor: ligneId ? `participant:${ligneId}` : porteur, left: 1 } : null,
    ...(h.restrictions && h.restrictions.length > 0 ? { restrictions: [...h.restrictions] } : {}),
    untilRest: false,
    tokenGrants: null,
    tokenUsesLeft: 0,
    startedRound: round,
    ...(rs
      ? {
          repeatSave: {
            ability: rs.ability,
            dc: rs.dc,
            ...(rs.on === "source_turn_start" ? { on: "source_turn_start" as const } : {}),
            ...(rs.needed !== undefined || rs.on_fail_limit || rs.leaves_plan
              ? { tally: { needed: rs.needed ?? 1, passed: 0, failed: 0, ...(rs.on_fail_limit ? { on_fail_limit: [...rs.on_fail_limit] } : {}), ...(rs.leaves_plan ? { leaves_plan: true } : {}) } }
              : {}),
          },
        }
      : {}),
  };
}
