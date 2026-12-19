import "server-only";
import { definitionsDEtatsDeLaCampagne } from "@/src/server/services/definitionsDEtats";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { DODGE_MARKER, enActionBonus, jouerActionCommune, lireActionCommune, nomAideDans, type ActionCommune } from "@/src/core/rules/actionsCommunes";
import { CONTACT_METRES, distance } from "@/src/core/rules/geometry";
import type { SceneState } from "@/src/core/rules/scene";
import { suiteDuTour } from "@/src/core/rules/tourSolo";
import { ONCE_ACTION_LIMITEE, type TurnBudget } from "@/src/core/rules/turnBudget";
import { ACTIONS_COMMUNES_FR } from "@/src/i18n/fr";
import { updateCombatParticipant, type CombatParticipantRow } from "@/src/server/repos/combats";
import { getSceneState } from "@/src/server/repos/sceneStates";
import { patchCombatParticipant } from "@/src/server/services/combats";
import { daterDuTour, etatsDeLaLigne, lireTourDuPj, nomDeLInterdit, type Interdit } from "@/src/server/services/turnBudgetWrite";
import { interditParEtats } from "@/src/core/rules/etats";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-66 — la phrase demande-t-elle Esquiver, Se désengager, Foncer ou Aider,
 * pendant un combat ? Lexique fermé, aucun modèle (ADR 0145). La scène n'est
 * lue que si la phrase ressemble à l'une d'elles. Hors combat : `null`
 * (« j'esquive » reste un test d'Acrobaties).
 */
export async function actionCommuneEnCombat(supabase: TypedClient, params: { campaignId: string; text: string }): Promise<ActionCommune | null> {
  const lue = lireActionCommune(params.text, ACTIONS_COMMUNES_FR);
  if (!lue) return null;
  const scene = await getSceneState(supabase, params.campaignId);
  return scene?.activeCombatId ? lue.action : null;
}

const NOM_FR: Record<ActionCommune, string> = { dodge: "Esquiver", disengage: "Se désengager", dash: "Foncer", help: "Aider" };

/** Le personnage est-il au contact d'un ennemi ? Sur le plan, la distance ; sinon la zone des présents. */
function auContactDUnEnnemi(pj: CombatParticipantRow, lignes: readonly CombatParticipantRow[], scene: SceneState | null): boolean {
  const ennemis = lignes.filter((l) => l.is_ally !== pj.is_ally && (l.hp_current ?? 0) > 0);
  const pos = (l: CombatParticipantRow) => (l.pos_x !== null && l.pos_y !== null ? { x: Number(l.pos_x), y: Number(l.pos_y) } : null);
  const ici = pos(pj);
  return ennemis.some((e) => {
    const la = pos(e);
    if (ici && la) return distance(ici, la) <= CONTACT_METRES + 1e-6;
    return scene?.present.some((p) => p.entityId === e.entity_id && p.zone === "engaged") ?? false;
  });
}

export interface ActionCommuneJouee {
  /** Le compte du tour après le geste (le même que `depenserGesteSolo`). */
  geste: { budget: TurnBudget; over: boolean; neuf: boolean; lu: NonNullable<Awaited<ReturnType<typeof lireTourDuPj>>> } & Interdit;
  /** Ce que le récit reçoit : l'action jouée, ou pourquoi elle ne sert à rien. */
  fait: string;
  /** Aider : l'entité de l'allié qui aura l'avantage à sa prochaine attaque (`scene.aideRecue`). */
  aide: string | null;
}

/**
 * V4-66 — jouer l'action commune de la phrase sur le tour de combat du
 * personnage solo : le compte du tour (l'action, ou l'action bonus quand une
 * règle la permet), et pour Esquiver la marque dans ses états (sa ligne et
 * son état de jeu ; `endCombat` la retire si le combat finit avant elle).
 * Aider sans allié nommé ni ennemi au contact ne coûte rien : le fait le dit.
 * `null` : pas d'action commune, ou le personnage n'est pas au combat.
 *
 * Coût (docs/QUOTAS.md) : le combat et ses lignes, une écriture de la ligne
 * du personnage (aucune pour une aide sans effet) ; Esquiver ajoute l'écriture
 * de ses états (ligne, état de jeu, journal).
 */
export async function jouerActionCommuneSolo(
  supabase: TypedClient,
  params: { campaignId: string; entityId: string; callerId: string; text: string; scene: SceneState | null; vitesseMetres: number; enBonusPermis: readonly string[]; attacksPerAction: number; /** V4-195 (Hâte) : le personnage a l'action en plus limitée. */ actionLimitee?: boolean }
): Promise<ActionCommuneJouee | null> {
  const lue = lireActionCommune(params.text, ACTIONS_COMMUNES_FR);
  if (!lue) return null;
  const lu = await lireTourDuPj(supabase, params);
  if (!lu) return null;
  const neuf = !suiteDuTour(lu.budget, lu.stamp);
  const pj = lu.ligne;
  const qui = pj.label;

  let aide: string | null = null;
  if (lue.action === "help") {
    const allies = lu.lignes.filter((l) => l.is_ally === pj.is_ally && l.id !== pj.id && l.entity_id !== null && (l.hp_current ?? 0) > 0);
    const i = nomAideDans(lue.reste, allies.map((l) => l.label));
    const sansEffet = (fait: string): ActionCommuneJouee => ({ geste: { budget: lu.budget, over: false, neuf, lu }, fait, aide: null });
    if (i === null) return sansEffet(`${qui} veut aider, mais aucun allié de ce nom ne se bat à ses côtés : l'action Aider ne sert à rien.`);
    if (!auContactDUnEnnemi(pj, lu.lignes, params.scene)) return sansEffet(`${qui} veut aider ${allies[i]!.label}, mais aucun ennemi n'est à son contact pour être distrait : l'action Aider ne sert à rien.`);
    aide = allies[i]!.entity_id;
  }

  // V4-105 (D8) : un état qui interdit l'action (ou l'action bonus) : rien ne se paie, le journal le dit (`turnLoop`).
  const enBonusVise = enActionBonus(lu.budget, lue.action, params.enBonusPermis);
  const definitions = await definitionsDEtatsDeLaCampagne(supabase, params.campaignId);
  const interdit = interditParEtats(etatsDeLaLigne(pj, undefined, definitions), enBonusVise ? "bonus" : "action", lu.budget);
  if (interdit) return { geste: { budget: lu.budget, over: true, neuf, lu, interdit: nomDeLInterdit(interdit, definitions) }, fait: `${qui} ne peut pas prendre l'action ${NOM_FR[lue.action]}.`, aide: null };
  const r = jouerActionCommune(lu.budget, lue.action, { ...params, actionLimitee: params.actionLimitee === true && lu.usage.once[ONCE_ACTION_LIMITEE] !== lu.stamp });
  const etats = Array.isArray(pj.conditions) ? pj.conditions.filter((c): c is string => typeof c === "string") : [];
  const esquive = lue.action === "dodge" && !etats.includes(DODGE_MARKER);
  const usage = r.actionLimitee ? { ...lu.usage, once: daterDuTour(lu.usage.once, [ONCE_ACTION_LIMITEE], lu.stamp) } : lu.usage;
  await updateCombatParticipant(supabase, pj.id, { turnUsage: { ...usage, budget: r.budget } as unknown as Json });
  // L'esquive passe par la ligne ET l'état de jeu (`patchCombatParticipant`) : l'état de jeu d'un personnage se recopie
  // sur sa ligne à chaque écriture (déclencheur `sync_combat_participants_from_runtime_state`), la marque doit y être.
  if (esquive) await patchCombatParticipant(supabase, { participantId: pj.id, patch: { conditions: [...etats, DODGE_MARKER] }, actorUserId: params.callerId, note: "Esquiver" });

  const effet: Record<ActionCommune, string> = {
    dodge: `jusqu'au début de son prochain tour, les attaques contre ${qui} ont le désavantage et ses sauvegardes de Dextérité l'avantage`,
    disengage: "s'éloigner ne provoque aucune attaque d'opportunité ce tour-ci",
    dash: `son déplacement double ce tour-ci (+${String(params.vitesseMetres).replace(".", ",")} m)`,
    help: `${lu.lignes.find((l) => l.entity_id === aide)?.label ?? "son allié"} aura l'avantage à sa prochaine attaque`,
  };
  const enBonus = r.enBonus ? " en action bonus" : "";
  const hors = r.over ? " (son action est déjà dépensée ce tour-ci)" : r.actionLimitee ? " (l'action en plus de Hâte)" : "";
  const fait = `${qui} prend l'action ${NOM_FR[lue.action]}${enBonus}${hors} : ${effet[lue.action]}.`;
  const ecrite = { ...pj, turn_usage: { ...usage, budget: r.budget } as unknown as Json };
  const ligne = esquive ? { ...ecrite, conditions: [...etats, DODGE_MARKER] as unknown as Json } : ecrite;
  return { geste: { budget: r.budget, over: r.over, neuf, lu: { ...lu, ligne, lignes: lu.lignes.map((l) => (l.id === pj.id ? ligne : l)), budget: r.budget } }, fait, aide };
}
