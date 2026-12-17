import "server-only";
import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import {
  apresLaSauvegardeDeSelle,
  causeDeChute,
  chuteDeSelle,
  descendreDeSelle,
  lireSelle,
  marquesDeSelle,
  MARQUE_CHUTE_DEMANDEE,
  MARQUE_SELLE_SECOUEE,
  monterEnSelle,
  montureDressee,
  placeDeChute,
  type CauseDeChute,
} from "@/src/core/rules/combatsParticuliers";
import { DODGE_MARKER } from "@/src/core/rules/actionsCommunes";
import { interditParEtats } from "@/src/core/rules/etats";
import { CONTACT_METRES, distance, feetToPlanMetres, type Point } from "@/src/core/rules/geometry";
import { speedInMetres } from "@/src/core/rules/npcPlanMoves";
import { resoudreJetPnj } from "@/src/core/rules/npcRolls";
import type { SaveRequestEffect } from "@/src/core/rules/saveRequest";
import { tailleDe, TAILLE_PJ_PAR_DEFAUT, type Taille } from "@/src/core/rules/tailles";
import { grantTurnBudget, spendMovement } from "@/src/core/rules/turnBudget";
import { metresDe } from "@/src/core/rules/vitessesCreature";
import { zStatblockBlockData } from "@/src/core/schemas/blocks/statblock";
import { listBlocksByTypeForEntities } from "@/src/server/repos/blocks";
import { getClaimedCharacterEntityId, listCampaignCharacters } from "@/src/server/repos/campaigns";
import { getCombatById, listCombatParticipants, listPlayerCombatViewRows, updateCombatParticipant, type CombatParticipantRow, type CombatRow } from "@/src/server/repos/combats";
import { insertSaveRequest } from "@/src/server/repos/saveRequests";
import { resolveCharacterActionContext } from "@/src/server/services/characterActions";
import { getCampaign } from "@/src/server/services/campaigns";
import { checkCombatAccess, journalCombatEvent, patchCombatParticipant } from "@/src/server/services/combats";
import { applySignedEngineChange, readCombatParticipantsSigned, readCombatStatblocksForEngine } from "@/src/server/services/engineSigning";
import { loadMonsterBlocks, targetSaveBonus } from "@/src/server/services/participantSave";
import { serverRng } from "@/src/server/services/rng";
import { nomDeLInterdit, updateTurnBudgetFor } from "@/src/server/services/turnBudgetWrite";
import type { Locale } from "@/src/i18n/request";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-188 (esquisse 1A) — le combat monté à la table. « Monter… » dans les
 * actions de la ligne d'un personnage : la monture passe sous la ligne de son
 * cavalier ; « Descendre » ; les ordres d'une monture contrôlée (Foncer, Se
 * désengager, Esquiver) ; la bascule Contrôlée / Libre du MJ. Le lien vit dans
 * les états des deux lignes, comme en solo (ADR 0175), sans migration.
 *
 * Le MJ agit pour tout le monde (hors de son tour, il installe une selle sans
 * rien payer) ; une joueuse pour son seul PJ, pendant son tour, par
 * changements signés (ADR 0041).
 *
 * Coût (docs/QUOTAS.md) : le combat, l'accès, les lignes (ou la vue de la
 * joueuse et la lecture signée), la fiche du PJ, le bloc de la monture
 * (monter, foncer, basculer), une écriture du compte de tour, une écriture des
 * états de chaque ligne touchée, une ligne de journal chacune.
 */

export const GESTES_DE_SELLE_TABLE = ["monter", "descendre", "dash", "disengage", "dodge", "controlee", "libre"] as const;
export type GesteDeSelleTable = (typeof GESTES_DE_SELLE_TABLE)[number];

export type RefusDeSelleTable =
  | "not_found"
  | "not_running"
  | "no_character"
  | "not_yours"
  | "forbidden"
  | "not_your_turn"
  | "already_mounted"
  | "not_a_mount"
  | "mount_too_far"
  | "mount_too_small"
  | "not_enough_movement"
  | "immobile"
  | "not_mounted"
  | "not_controlled"
  | "mount_acted";

export type SelleTableResult = { ok: true; fait: string } | { ok: false; reason: RefusDeSelleTable; detail?: string };

/** L'ordre d'une monture contrôlée, une fois par tour de son cavalier : daté sur le compte de tour du cavalier. */
const CLE_ACTION_DE_MONTURE = "monture:action";

const etatsDe = (row: { conditions: unknown }): string[] => (Array.isArray(row.conditions) ? row.conditions.filter((c): c is string => typeof c === "string") : []);
const pos = (l: CombatParticipantRow): Point | null => (l.pos_x !== null && l.pos_y !== null ? { x: Number(l.pos_x), y: Number(l.pos_y) } : null);
const metresFr = (m: number) => `${String(m).replace(".", ",")} m`;
const sans = (etats: readonly string[], ...retirer: (string | undefined)[]) => etats.filter((e) => !retirer.includes(e));

/** Qui écrit, et comment : le MJ directement ; une joueuse par changement signé (et l'état de jeu de son PJ suit). */
interface Ecrivain {
  combat: CombatRow;
  campaignId: string;
  userId: string;
  callerIsGm: boolean;
  /** L'entité du PJ de la joueuse (son état de jeu recopié avec sa ligne). */
  mine: string | null;
}

/** Le PJ de la joueuse qui appelle (son état de jeu suit sa ligne) ; rien pour le MJ, qui écrit par `patchCombatParticipant`. */
async function leMien(supabase: TypedClient, p: { callerIsGm: boolean; campaignId: string; userId: string }): Promise<string | null> {
  return p.callerIsGm ? null : getClaimedCharacterEntityId(supabase, { campaignId: p.campaignId, userId: p.userId });
}

async function ecrireEtats(supabase: TypedClient, e: Ecrivain, ligne: CombatParticipantRow, conditions: string[], note: string): Promise<void> {
  if (e.callerIsGm) {
    await patchCombatParticipant(supabase, { participantId: ligne.id, patch: { conditions }, actorUserId: e.userId, note });
    return;
  }
  await applySignedEngineChange(supabase, {
    campaignId: e.campaignId,
    changes: [{ kind: "participant", id: ligne.id, conditions }, ...(ligne.entity_id && ligne.entity_id === e.mine ? [{ kind: "runtime" as const, id: e.mine, conditions }] : [])],
  });
  const vue = { id: ligne.id, label: ligne.label, conditions: ligne.conditions };
  await journalCombatEvent(supabase, e.combat, { target: "participant", targetId: ligne.id, before: vue, after: { ...vue, conditions }, note, actorUserId: e.userId, actor: "player" });
}

async function ecrirePlace(supabase: TypedClient, e: Ecrivain, ligne: CombatParticipantRow, vers: Point, note: string): Promise<void> {
  if (e.callerIsGm) await updateCombatParticipant(supabase, ligne.id, { position: vers });
  else await applySignedEngineChange(supabase, { campaignId: e.campaignId, changes: [{ kind: "position", id: ligne.id, position: vers }] });
  await journalCombatEvent(supabase, e.combat, { target: "participant", targetId: ligne.id, before: ligne, after: { ...ligne, pos_x: vers.x, pos_y: vers.y }, note, actorUserId: e.userId, actor: e.callerIsGm ? "gm" : "player" });
}

/**
 * La taille et la vitesse d'une créature : son entrée de bestiaire, la fiche
 * allégée de son entité (lue signée pour une joueuse), ou son nom (un cheval :
 * G, 18 m). `null` : inconnues.
 */
export async function profilDeLaLigne(
  supabase: TypedClient,
  ligne: CombatParticipantRow,
  p: { worldId: string; locale: Locale; callerIsGm: boolean; campaignId: string },
): Promise<{ taille: Taille | null; vitesseM: number | null }> {
  if (ligne.rule_key) {
    const blocs = await loadMonsterBlocks(supabase, { worldId: p.worldId, ruleKey: ligne.rule_key, locale: p.locale });
    if (blocs?.statBlock) return { taille: tailleDe(blocs.statBlock.size), vitesseM: metresDe(blocs.statBlock.speed) };
  }
  if (ligne.entity_id) {
    const data = p.callerIsGm
      ? (await listBlocksByTypeForEntities(supabase, [ligne.entity_id], "statblock"))[0]?.data
      : (await readCombatStatblocksForEngine(supabase, { campaignId: p.campaignId, combatId: ligne.combat_id })).find((b) => b.entity_id === ligne.entity_id)?.data;
    const lu = data ? zStatblockBlockData.safeParse(data) : null;
    if (lu?.success) return { taille: tailleDe(lu.data.size), vitesseM: speedInMetres(lu.data.speed) };
  }
  return montureDressee(ligne.label) ? { taille: "large", vitesseM: feetToPlanMetres(60) } : { taille: null, vitesseM: null };
}

/**
 * Un geste de selle à la table : `participantId` est le cavalier (monter,
 * descendre, un ordre à sa monture) ou l'un des deux liés (la bascule
 * Contrôlée / Libre, au MJ seul). `montureId` : la monture visée pour monter.
 */
export async function gesteDeSelleALaTable(
  supabase: TypedClient,
  params: { campaignId: string; combatId: string; participantId: string; geste: GesteDeSelleTable; montureId?: string; userId: string; locale: Locale },
): Promise<SelleTableResult> {
  const combat = await getCombatById(supabase, params.combatId);
  if (!combat || combat.campaign_id !== params.campaignId) return { ok: false, reason: "not_found" };
  if (combat.status !== "running") return { ok: false, reason: "not_running" };
  const callerIsGm = (await checkCombatAccess(supabase, { userId: params.userId, campaignId: params.campaignId, combatId: params.combatId, participantId: params.participantId })) === "ok";

  let lignes: CombatParticipantRow[];
  let mine: string | null = null;
  if (callerIsGm) {
    lignes = await listCombatParticipants(supabase, combat.id);
  } else {
    if (params.geste === "controlee" || params.geste === "libre") return { ok: false, reason: "forbidden" };
    mine = await getClaimedCharacterEntityId(supabase, { campaignId: params.campaignId, userId: params.userId });
    if (!mine) return { ok: false, reason: "no_character" };
    const vue = (await listPlayerCombatViewRows(supabase, combat.id))?.find((r) => r.id === params.participantId);
    if (!vue) return { ok: false, reason: "not_found" };
    if (vue.side !== "ally" || vue.entity_id !== mine) return { ok: false, reason: "not_yours" };
    lignes = await readCombatParticipantsSigned(supabase, { campaignId: params.campaignId, combatId: combat.id });
  }
  const ligne = lignes.find((l) => l.id === params.participantId);
  if (!ligne) return { ok: false, reason: "not_found" };
  const e: Ecrivain = { combat, campaignId: params.campaignId, userId: params.userId, callerIsGm, mine };
  const campagne = await getCampaign(supabase, params.campaignId);
  const lecture = { worldId: campagne?.worldId ?? "", locale: params.locale, callerIsGm, campaignId: params.campaignId };
  const selle = lireSelle(etatsDe(ligne));

  // La bascule du MJ : la monture contrôlée (elle n'a plus de tour) ou libre (elle garde le sien).
  if (params.geste === "controlee" || params.geste === "libre") {
    if (!selle) return { ok: false, reason: "not_mounted" };
    const cavalier = selle.role === "cavalier" ? ligne : lignes.find((l) => l.id === selle.autreId);
    const monture = selle.role === "monture" ? ligne : lignes.find((l) => l.id === selle.autreId);
    if (!cavalier || !monture) return { ok: false, reason: "not_found" };
    const controlee = params.geste === "controlee";
    const bonusM = controlee ? await bonusDeVitesse(supabase, cavalier, monture, lecture) : 0;
    const marques = marquesDeSelle({ cavalierId: cavalier.id, montureId: monture.id, controlee, bonusM });
    const ancienneC = lireSelle(etatsDe(cavalier))?.marque;
    const ancienneM = lireSelle(etatsDe(monture))?.marque;
    await ecrireEtats(supabase, e, cavalier, [...sans(etatsDe(cavalier), ancienneC), marques.cavalier], `Selle de ${monture.label} : ${controlee ? "contrôlée" : "libre"}`);
    await ecrireEtats(supabase, e, monture, [...sans(etatsDe(monture), ancienneM), marques.monture], `Monture ${controlee ? "contrôlée" : "libre"}`);
    return { ok: true, fait: controlee ? `${monture.label} devient une monture contrôlée : plus de tour à elle, elle n'a que Foncer, Se désengager ou Esquiver.` : `${monture.label} devient une monture libre : elle garde son tour et agit à sa guise.` };
  }

  // Le PJ qui monte ou descend : sa vitesse et sa taille ; un PNJ (MJ) : sans mouvement compté à la table.
  const ctx = ligne.entity_id ? await resolveCharacterActionContext(supabase, ligne.entity_id, params.campaignId, params.locale) : null;
  const vitesse = ctx ? feetToPlanMetres(ctx.sheet.speed.value) : null;

  if (params.geste === "monter") {
    if (selle) return { ok: false, reason: "already_mounted" };
    const monture = lignes.find((l) => l.id === params.montureId);
    if (!monture || monture.id === ligne.id || (monture.hp_current ?? 1) <= 0) return { ok: false, reason: "not_found" };
    if (lireSelle(etatsDe(monture))) return { ok: false, reason: "already_mounted" };
    const profil = await profilDeLaLigne(supabase, monture, lecture);
    if (!profil.taille) return { ok: false, reason: "not_a_mount" };
    const tailleCavalier = ctx?.sheet.size.value ? (tailleDe(ctx.sheet.size.value) ?? TAILLE_PJ_PAR_DEFAUT) : ((await profilDeLaLigne(supabase, ligne, lecture)).taille ?? TAILLE_PJ_PAR_DEFAUT);
    const a = pos(ligne);
    const b = pos(monture);
    // Sans plan, la table sait qui est au contact : rien à vérifier.
    const proche = { distanceM: a && b ? distance(a, b) : null, auContact: true };
    const controlee = montureDressee(monture.label) && monture.is_ally === ligne.is_ally;
    const bonusM = controlee && vitesse !== null && profil.vitesseM !== null ? Math.max(0, Math.round((profil.vitesseM - vitesse) * 10) / 10) : 0;

    let refus: RefusDeSelleTable | null = null;
    let detail: string | undefined;
    let cout = 0;
    if (vitesse !== null) {
      const r = await updateTurnBudgetFor(supabase, { campaignId: params.campaignId, actor: { participantId: ligne.id }, callerIsGm }, (budget, t) => {
        if (!t.ownTurn) return null;
        const immobile = interditParEtats(t.profil, "movement", budget);
        if (immobile) {
          refus = "immobile";
          detail = nomDeLInterdit(immobile, t.profil.definitions);
          return { budget, over: true };
        }
        const m = monterEnSelle({ vitesseM: vitesse, restantM: vitesse + (budget.extraMovement ?? 0) - (budget.moved ?? 0), cavalier: tailleCavalier, monture: { taille: profil.taille!, ...proche } });
        if ("refus" in m) {
          refus = m.refus;
          return { budget, over: true };
        }
        cout = m.cout;
        const paye = spendMovement(budget, m.cout, vitesse).budget;
        // Le reste du tour se fait à la vitesse de la monture (contrôlée).
        return { budget: bonusM > 0 ? grantTurnBudget(paye, { kind: "movement", amount: bonusM }) : paye, over: false };
      });
      if (refus) return { ok: false, reason: refus, ...(detail ? { detail } : {}) };
      // Hors de son tour : le MJ installe la selle sans rien payer ; une joueuse attend son tour.
      if (!r && !callerIsGm) return { ok: false, reason: "not_your_turn" };
    } else {
      const m = monterEnSelle({ vitesseM: 0, restantM: 0, cavalier: tailleCavalier, monture: { taille: profil.taille, ...proche } });
      if ("refus" in m) return { ok: false, reason: m.refus };
    }
    const marques = marquesDeSelle({ cavalierId: ligne.id, montureId: monture.id, controlee, bonusM });
    await ecrireEtats(supabase, e, ligne, [...etatsDe(ligne), marques.cavalier], `En selle sur ${monture.label}`);
    await ecrireEtats(supabase, e, monture, [...etatsDe(monture), marques.monture], `Porte ${ligne.label}`);
    // Sur le plan, les deux jetons n'en font plus qu'un : le cavalier passe sur sa monture.
    if (b && (!a || distance(a, b) > 1e-6)) await ecrirePlace(supabase, e, ligne, b, `${ligne.label} monte sur ${monture.label}`);
    const mode = controlee
      ? `Monture contrôlée : elle n'a plus de tour, et ne prend que Foncer, Se désengager ou Esquiver${bonusM > 0 ? ` ; ${ligne.label} se déplace à sa vitesse (+${metresFr(bonusM)})` : ""}.`
      : "Monture libre : elle garde son tour et agit à sa guise.";
    return { ok: true, fait: `${ligne.label} monte ${monture.label}${cout > 0 ? ` (${metresFr(cout)} de déplacement)` : ""}. ${mode}` };
  }

  if (selle?.role !== "cavalier") return { ok: false, reason: "not_mounted" };
  const monture = lignes.find((l) => l.id === selle.autreId) ?? null;

  if (params.geste === "descendre") {
    let refus: RefusDeSelleTable | null = null;
    let cout = 0;
    if (vitesse !== null) {
      const r = await updateTurnBudgetFor(supabase, { campaignId: params.campaignId, actor: { participantId: ligne.id }, callerIsGm }, (budget, t) => {
        if (!t.ownTurn) return null;
        const d = descendreDeSelle({ vitesseM: vitesse, restantM: vitesse + (budget.extraMovement ?? 0) - (budget.moved ?? 0) });
        if ("refus" in d) {
          refus = d.refus;
          return { budget, over: true };
        }
        cout = d.cout;
        const paye = spendMovement(budget, d.cout, vitesse).budget;
        // Sa vitesse redevient la sienne : le bonus de la monture, déjà accordé, se retire de ce qui reste.
        return { budget: selle.bonusM > 0 ? { ...paye, extraMovement: Math.max(0, (paye.extraMovement ?? 0) - selle.bonusM) } : paye, over: false };
      });
      if (refus) return { ok: false, reason: refus };
      if (!r && !callerIsGm) return { ok: false, reason: "not_your_turn" };
    }
    await ecrireEtats(supabase, e, ligne, sans(etatsDe(ligne), selle.marque, MARQUE_CHUTE_DEMANDEE), monture ? `Descend de ${monture.label}` : "Met pied à terre");
    if (monture) await ecrireEtats(supabase, e, monture, sans(etatsDe(monture), lireSelle(etatsDe(monture))?.marque, MARQUE_SELLE_SECOUEE), `Libre de son cavalier`);
    return { ok: true, fait: `${ligne.label} met pied à terre${cout > 0 ? ` (${metresFr(cout)} de déplacement)` : ""}.` };
  }

  // Un ordre à la monture contrôlée, au tour de son cavalier, une fois par tour.
  if (!monture) return { ok: false, reason: "not_found" };
  const sienne = lireSelle(etatsDe(monture));
  if (sienne?.role !== "monture" || !sienne.controlee) return { ok: false, reason: "not_controlled" };
  const vitesseMonture = params.geste === "dash" ? ((await profilDeLaLigne(supabase, monture, lecture)).vitesseM ?? vitesse ?? 0) : 0;
  let dejaFait = false;
  const r = await updateTurnBudgetFor(
    supabase,
    { campaignId: params.campaignId, actor: { participantId: ligne.id }, callerIsGm },
    (budget, t) => {
      if (!t.ownTurn) return null;
      if (t.once[CLE_ACTION_DE_MONTURE] === t.ownStamp) {
        dejaFait = true;
        return { budget, over: true };
      }
      if (params.geste === "dash") return { budget: grantTurnBudget(budget, { kind: "movement", amount: vitesseMonture }), over: false };
      if (params.geste === "disengage") return { budget: { ...budget, disengaged: true }, over: false };
      return { budget, over: false };
    },
    undefined,
    (once, stamp) => (dejaFait ? once : { ...once, [CLE_ACTION_DE_MONTURE]: stamp }),
  );
  if (dejaFait) return { ok: false, reason: "mount_acted" };
  if (!r) return { ok: false, reason: "not_your_turn" };
  if (params.geste === "dodge" && !etatsDe(monture).includes(DODGE_MARKER)) await ecrireEtats(supabase, e, monture, [...etatsDe(monture), DODGE_MARKER], `${monture.label} esquive`);
  const fait =
    params.geste === "dash"
      ? `${monture.label} fonce : +${metresFr(vitesseMonture)} de déplacement pour ${ligne.label} ce tour-ci.`
      : params.geste === "disengage"
        ? `${monture.label} se désengage : s'éloigner ne provoque aucune attaque d'opportunité ce tour-ci.`
        : `${monture.label} esquive : jusqu'au début du prochain tour de ${ligne.label}, les attaques contre elle ont le désavantage.`;
  if (params.geste !== "dodge") await journalCombatEvent(supabase, combat, { target: "participant", targetId: monture.id, before: monture, after: monture, note: fait, actorUserId: params.userId, actor: callerIsGm ? "gm" : "player" });
  return { ok: true, fait };
}

/** Les mètres que la vitesse d'une monture contrôlée ajoute à celle de son cavalier PJ (0 pour un PNJ : son mouvement n'est pas compté). */
async function bonusDeVitesse(
  supabase: TypedClient,
  cavalier: CombatParticipantRow,
  monture: CombatParticipantRow,
  lecture: { worldId: string; locale: Locale; callerIsGm: boolean; campaignId: string },
): Promise<number> {
  const ctx = cavalier.entity_id ? await resolveCharacterActionContext(supabase, cavalier.entity_id, lecture.campaignId, lecture.locale) : null;
  if (!ctx) return 0;
  const vitesseM = (await profilDeLaLigne(supabase, monture, lecture)).vitesseM;
  return vitesseM === null ? 0 : Math.max(0, Math.round((vitesseM - feetToPlanMetres(ctx.sheet.speed.value)) * 10) / 10);
}

/**
 * Sur le plan, le cavalier et sa monture ne font qu'un jeton : celui qui bouge
 * emmène l'autre à la même place (le pas d'un PJ, la monture glissée par le
 * MJ, une poussée). Rien hors selle. Rend le fait pour le journal du pas.
 */
export async function lePartenaireSuit(
  supabase: TypedClient,
  p: { combat: CombatRow; campaignId: string; userId: string; callerIsGm: boolean; ligne: { id: string; conditions: unknown }; vers: Point; lignes?: readonly CombatParticipantRow[] },
): Promise<string | null> {
  const selle = lireSelle(etatsDe(p.ligne));
  if (!selle) return null;
  const lignes = p.lignes ?? (p.callerIsGm ? await listCombatParticipants(supabase, p.combat.id) : await readCombatParticipantsSigned(supabase, { campaignId: p.campaignId, combatId: p.combat.id }));
  const autre = lignes.find((l) => l.id === selle.autreId);
  if (!autre) return null;
  const ici = pos(autre);
  if (ici && distance(ici, p.vers) < 1e-6) return null;
  const note = selle.role === "cavalier" ? `${autre.label} porte son cavalier` : `${autre.label} suit sa monture`;
  await ecrirePlace(supabase, { combat: p.combat, campaignId: p.campaignId, userId: p.userId, callerIsGm: p.callerIsGm, mine: null }, autre, p.vers, note);
  return note;
}

/**
 * Une poussée a déplacé une monture contre son gré : la marque sur sa ligne,
 * puis les chutes à trancher. Le cavalier poussé, lui, quitte la selle (sa
 * monture ne le suit pas ; lecture de l'auteur, la règle n'en dit rien).
 */
export async function selleApresUnePoussee(
  supabase: TypedClient,
  p: { combat: CombatRow; campaignId: string; userId: string; callerIsGm: boolean; ligne: CombatParticipantRow; vers: Point; locale: Locale },
): Promise<string[]> {
  // La ligne relue entière (celle d'une joueuse ne porte pas ses états) : une lecture par poussée.
  const lignes = p.callerIsGm ? await listCombatParticipants(supabase, p.combat.id) : await readCombatParticipantsSigned(supabase, { campaignId: p.campaignId, combatId: p.combat.id });
  const ici = lignes.find((l) => l.id === p.ligne.id) ?? p.ligne;
  const selle = lireSelle(etatsDe(ici));
  if (!selle) return [];
  const e: Ecrivain = { combat: p.combat, campaignId: p.campaignId, userId: p.userId, callerIsGm: p.callerIsGm, mine: await leMien(supabase, p) };
  const autre = lignes.find((l) => l.id === selle.autreId);
  if (selle.role === "cavalier") {
    await ecrireEtats(supabase, e, ici, sans(etatsDe(ici), selle.marque), "Arraché de selle");
    if (autre) await ecrireEtats(supabase, e, autre, sans(etatsDe(autre), lireSelle(etatsDe(autre))?.marque, MARQUE_SELLE_SECOUEE), "Libre de son cavalier");
    return [`${ici.label} est arraché de sa selle.`];
  }
  if (!etatsDe(ici).includes(MARQUE_SELLE_SECOUEE)) await ecrireEtats(supabase, e, ici, [...etatsDe(ici), MARQUE_SELLE_SECOUEE], "Monture déplacée contre son gré");
  const suit = autre ? await lePartenaireSuit(supabase, { ...p, ligne: { id: ici.id, conditions: [...etatsDe(ici)] }, lignes }) : null;
  return [...(suit ? [suit] : []), ...(await chutesDeSelleALaTable(supabase, { combatId: p.combat.id, campaignId: p.campaignId, userId: p.userId, callerIsGm: p.callerIsGm, locale: p.locale }))];
}

/**
 * Les chutes de selle à la table, à trancher maintenant : la monture À terre
 * ou déplacée de force, le cavalier mis À terre. Un PJ reçoit sa sauvegarde
 * de Dextérité DD 10 dans la fenêtre habituelle (la marque `selle_en_peril`
 * attend la réponse) ; un PNJ la jette au serveur, aussitôt. Une monture à
 * 0 PV jette son cavalier à bas, sans jet. Appelée après ce qui peut mettre À
 * terre (les états du MJ, un jet ciblé, une réponse de sauvegarde), et à la
 * bascule de tour en filet.
 *
 * Coût : les lignes du combat (une lecture) ; rien d'autre sans cavalier.
 */
export async function chutesDeSelleALaTable(
  supabase: TypedClient,
  p: { campaignId: string; combatId: string; userId: string; callerIsGm: boolean; locale: Locale; lignes?: readonly CombatParticipantRow[] },
): Promise<string[]> {
  const lignes = p.lignes ?? (p.callerIsGm ? await listCombatParticipants(supabase, p.combatId) : await readCombatParticipantsSigned(supabase, { campaignId: p.campaignId, combatId: p.combatId }));
  const cavaliers = lignes.filter((l) => lireSelle(etatsDe(l))?.role === "cavalier");
  if (cavaliers.length === 0) return [];
  const combat = await getCombatById(supabase, p.combatId);
  if (!combat || combat.status !== "running") return [];
  const e: Ecrivain = { combat, campaignId: p.campaignId, userId: p.userId, callerIsGm: p.callerIsGm, mine: await leMien(supabase, p) };
  const persos = await listCampaignCharacters(supabase, p.campaignId);
  const faits: string[] = [];
  for (const cavalier of cavaliers) {
    const selle = lireSelle(etatsDe(cavalier))!;
    const monture = lignes.find((l) => l.id === selle.autreId) ?? null;
    if (!monture || (monture.hp_current ?? 1) <= 0) {
      await ecrireEtats(supabase, e, cavalier, [...sans(etatsDe(cavalier), selle.marque, MARQUE_CHUTE_DEMANDEE, "prone"), "prone"], "Monture tombée");
      if (monture) await ecrireEtats(supabase, e, monture, sans(etatsDe(monture), lireSelle(etatsDe(monture))?.marque, MARQUE_SELLE_SECOUEE), "Plus de cavalier");
      await poserACote(supabase, e, cavalier, monture, lignes);
      faits.push(`${cavalier.label} est jeté à bas de sa monture et tombe À terre.`);
      continue;
    }
    const cause = causeDeChute(etatsDe(cavalier), etatsDe(monture));
    if (!cause) continue;
    const regle = chuteDeSelle(cause);
    const joueuse = cavalier.entity_id ? (persos.find((c) => c.is_pc && c.entity_id === cavalier.entity_id)?.user_id ?? null) : null;
    if (joueuse && cavalier.entity_id) {
      const effect: SaveRequestEffect = { on_fail: { damage: 0, conditions: ["prone"] }, on_success: { damage: 0, conditions: [] }, selle: { cause } };
      const label = `${cavalier.label} : ${regle.raison}, tenir en selle`;
      if (p.callerIsGm)
        await insertSaveRequest(supabase, { campaignId: p.campaignId, combatId: combat.id, originRollId: null, targetKind: "participant", targetId: cavalier.id, targetEntityId: cavalier.entity_id, targetUserId: joueuse, label, ability: regle.caracteristique, dc: regle.dd, effect: effect as unknown as Json });
      else
        await applySignedEngineChange(supabase, {
          campaignId: p.campaignId,
          changes: [{ kind: "save_request", id: randomUUID(), request: { combat_id: combat.id, target_id: cavalier.id, label, ability: regle.caracteristique, dc: regle.dd, effect: effect as unknown as Record<string, unknown>, origin_roll_id: null } }],
        });
      await ecrireEtats(supabase, e, cavalier, [...etatsDe(cavalier), MARQUE_CHUTE_DEMANDEE], "Doit tenir en selle");
      faits.push(`${cavalier.label} : ${regle.raison} ; sauvegarde de Dextérité DD ${regle.dd} demandée.`);
      continue;
    }
    // Un PNJ en selle : le serveur jette sa sauvegarde, aussitôt.
    const campagne = await getCampaign(supabase, p.campaignId);
    const bonus = (await targetSaveBonus(supabase, { target: cavalier, isPc: false, ability: "dex", campaignId: p.campaignId, worldId: campagne?.worldId ?? "", locale: p.locale })).bonus;
    const jet = resoudreJetPnj(bonus, regle.dd, serverRng);
    const fin = await trancherLaSelle(supabase, e, { cavalier, monture, cause, reussie: jet.reussi, lignes });
    faits.push(`${cavalier.label} : ${regle.raison} ; sauvegarde de Dextérité ${jet.total} (dé : ${jet.naturel}) contre DD ${regle.dd}, ${jet.reussi ? "réussie" : "ratée"} : ${fin}.`);
  }
  return faits;
}

/** Le cavalier qui quitte sa selle retombe à 1,5 m de sa monture, sur une case libre (rien sans jeton posé). */
async function poserACote(supabase: TypedClient, e: Ecrivain, cavalier: CombatParticipantRow, monture: CombatParticipantRow | null, lignes: readonly CombatParticipantRow[]): Promise<void> {
  const ici = monture ? pos(monture) : null;
  if (!ici) return;
  const occupees = lignes.filter((l) => l.id !== cavalier.id && l.id !== monture!.id).flatMap((l) => pos(l) ?? []);
  await ecrirePlace(supabase, e, cavalier, placeDeChute(ici, occupees), `${cavalier.label} retombe à côté de ${monture!.label}`);
}

/** La selle tranchée sur les deux lignes ; rend ce qui arrive au cavalier. */
async function trancherLaSelle(
  supabase: TypedClient,
  e: Ecrivain,
  p: { cavalier: CombatParticipantRow; monture: CombatParticipantRow | null; cause: CauseDeChute; reussie: boolean; lignes: readonly CombatParticipantRow[] },
): Promise<string> {
  const fin = apresLaSauvegardeDeSelle(p.cause, p.reussie);
  const selle = lireSelle(etatsDe(p.cavalier));
  let etats = sans(etatsDe(p.cavalier), MARQUE_CHUTE_DEMANDEE);
  if (fin.quitte) etats = sans(etats, selle?.role === "cavalier" ? selle.marque : undefined);
  if (fin.aTerre && !etats.includes("prone")) etats = [...etats, "prone"];
  if (!fin.aTerre) etats = sans(etats, "prone");
  await ecrireEtats(supabase, e, p.cavalier, etats, fin.quitte ? (fin.aTerre ? "Chute de selle" : "Saute de selle") : "Reste en selle");
  if (p.monture) {
    const sienne = lireSelle(etatsDe(p.monture));
    const etatsM = sans(etatsDe(p.monture), MARQUE_SELLE_SECOUEE, fin.quitte ? sienne?.marque : undefined);
    if (etatsM.length !== etatsDe(p.monture).length) await ecrireEtats(supabase, e, p.monture, etatsM, fin.quitte ? "Plus de cavalier" : "Selle tenue");
  }
  if (fin.quitte) await poserACote(supabase, e, p.cavalier, p.monture, p.lignes);
  return fin.quitte ? (fin.aTerre ? `il tombe de selle, À terre` : `il saute à terre et retombe sur ses pieds`) : "il reste en selle";
}

/**
 * La réponse à la sauvegarde de chute d'un PJ (fenêtre habituelle) : la selle
 * se tranche. Appelée par la réponse aux demandes, après ses états (`on_fail`
 * a déjà posé À terre). Le MJ écrit, une joueuse par changement signé.
 */
export async function selleApresLaSauvegarde(
  supabase: TypedClient,
  p: { campaignId: string; combatId: string; cavalierId: string; cause: CauseDeChute; reussie: boolean; userId: string; callerIsGm: boolean; mine: string | null },
): Promise<string | null> {
  const combat = await getCombatById(supabase, p.combatId);
  if (!combat) return null;
  const lignes = p.callerIsGm ? await listCombatParticipants(supabase, p.combatId) : await readCombatParticipantsSigned(supabase, { campaignId: p.campaignId, combatId: p.combatId });
  const cavalier = lignes.find((l) => l.id === p.cavalierId);
  const selle = cavalier ? lireSelle(etatsDe(cavalier)) : null;
  if (!cavalier || selle?.role !== "cavalier") return null;
  const monture = lignes.find((l) => l.id === selle.autreId) ?? null;
  const fin = await trancherLaSelle(supabase, { combat, campaignId: p.campaignId, userId: p.userId, callerIsGm: p.callerIsGm, mine: p.mine }, { cavalier, monture, cause: p.cause, reussie: p.reussie, lignes });
  return `${cavalier.label} : ${fin}.`;
}

/** Au contact (1,5 m) l'un de l'autre sur le plan ; sans positions, `null`. Exporté pour l'écran. */
export function auContactSurLePlan(a: { pos_x: number | null; pos_y: number | null }, b: { pos_x: number | null; pos_y: number | null }): boolean | null {
  if (a.pos_x === null || a.pos_y === null || b.pos_x === null || b.pos_y === null) return null;
  return distance({ x: Number(a.pos_x), y: Number(a.pos_y) }, { x: Number(b.pos_x), y: Number(b.pos_y) }) <= CONTACT_METRES + 1e-6;
}
