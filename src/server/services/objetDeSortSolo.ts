import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import type { Point } from "@/src/core/rules/geometry";
import { distance } from "@/src/core/rules/geometry";
import type { SceneState } from "@/src/core/rules/scene";
import { arriveeDansLaPiece, butDeTeleportation, objetDeSortDit } from "@/src/core/rules/teleportation";
import { estObjetDeSort, vitesseDeLObjetDeSort } from "@/src/core/rules/targeting";
import { suiteDuTour } from "@/src/core/rules/tourSolo";
import { zTurnUsage } from "@/src/core/rules/rollWindow";
import type { CharacterActionContext } from "@/src/server/services/characterActions";
import type { PaladinJoue } from "@/src/server/services/paladinSolo";
import { moveParticipant } from "@/src/server/services/combatPositions";
import { planDeLaPiece, positionsDuCombat } from "@/src/server/services/scenePlan";
import { lireTourDuPj, spendSpellObjectMovement } from "@/src/server/services/turnBudgetWrite";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-197 (Ténèbres de l'Artiste des ombres, la réplique du Domaine de la
 * ruse) — en combat solo, « je déplace mes ténèbres près du gobelin » : un
 * objet de sort posé par le personnage, nommé par l'effet de zone ou la ligne
 * qu'il porte, va à la place libre la plus proche de la créature nommée (ou
 * du personnage, « sur moi »), dans le pas que sa règle lui donne ce tour
 * (`object_move`, compté comme à la table). Sans plan, la zone suit le récit.
 *
 * Coût (QUOTAS) : rien sans verbe de déplacement ni objet de sort à soi ;
 * sinon le tour du personnage (une lecture), le plan de la pièce, le pas de
 * l'objet (une écriture) et sa position (le déplacement du combat).
 */
export async function deplacerSonObjetSolo(
  supabase: TypedClient,
  p: { ctx: CharacterActionContext; campaignId: string; callerId: string; locale: Locale; text: string; scene: SceneState },
): Promise<PaladinJoue | null> {
  if (!p.scene.activeCombatId || (p.ctx.activeEffects ?? []).every((e) => e.zone?.anchor !== "spell_object")) return null;
  const lu = await lireTourDuPj(supabase, { campaignId: p.campaignId, entityId: p.ctx.entityId });
  if (!lu) return null;
  const objets = lu.lignes.filter((l) => estObjetDeSort(l) && l.summoned_by === lu.ligne.id && l.pos_x !== null && l.pos_y !== null);
  const noms = (l: (typeof objets)[number]) => [
    l.label.replace(/\s*\(.*\)\s*$/, ""),
    ...p.ctx.activeEffects.filter((e) => e.zone?.anchor === "spell_object" && e.ruleKey === l.rule_key).map((e) => e.label.replace(/\s*\(.*\)\s*$/, "")),
  ];
  const id = objetDeSortDit(p.text, objets.map((l) => ({ id: l.id, noms: noms(l) })));
  const objet = objets.find((l) => l.id === id);
  if (!objet) return null;
  const tel = { budget: lu.budget, over: false, neuf: !suiteDuTour(lu.budget, lu.stamp), lu };
  const plan = (await planDeLaPiece(supabase, p.scene))?.plan ?? null;
  const at = positionsDuCombat(lu.lignes);
  const ici = at[objet.id];
  if (!plan || !ici) return { geste: tel, fait: `${p.ctx.entityName} déplace ${objet.label} : hors du plan, la zone suit le récit.` };
  const usage = zTurnUsage.safeParse(objet.turn_usage);
  const pas = vitesseDeLObjetDeSort(objet.rule_key, usage.success ? usage.data.once : {}, lu.stamp);
  if (pas === null) return { geste: tel, fait: `${objet.label} ne se déplace pas par la phrase.` };
  // « sur moi » : au contact du personnage ; sinon près de la créature que la phrase nomme.
  const autres = lu.lignes.filter((l) => l.id !== objet.id && !estObjetDeSort(l) && (l.hp_current ?? 1) > 0).map((l) => ({ id: l.id, nom: l.label }));
  const but = /\bmoi\b/i.test(p.text) ? { pres: lu.ligne.id } : butDeTeleportation(p.text, autres);
  if (!("pres" in but) || !at[but.pres]) return { geste: tel, fait: `${p.ctx.entityName} ne dit pas où mener ${objet.label} : rien ne bouge.` };
  const dejaFait = usage.success && usage.data.budget?.at === lu.stamp ? (usage.data.budget.moved ?? 0) : 0;
  const reste = Math.max(0, pas - dejaFait);
  const vers: Point | null = reste > 0 ? arriveeDansLaPiece({ plan, at, moiId: objet.id, porteeM: reste, vise: { pres: at[but.pres]! } }) : null;
  if (!vers) return { geste: tel, fait: `${objet.label} ne peut plus avancer ce tour (${pas} m par tour).` };
  const compte = await spendSpellObjectMovement(supabase, { campaignId: p.campaignId, participantId: objet.id, metres: distance(ici, vers), callerIsGm: true, bloquer: true });
  if (compte?.over) return { geste: tel, fait: `${objet.label} ne peut pas aller si loin ce tour (${pas} m par tour).` };
  const r = await moveParticipant(supabase, { campaignId: p.campaignId, combatId: lu.combatId, userId: p.callerId, participantId: objet.id, position: vers, locale: p.locale });
  if (!r.ok) return { geste: tel, fait: `${objet.label} n'a pas pu être déplacé (${r.reason}).` };
  return { geste: tel, fait: `${p.ctx.entityName} déplace ${objet.label} de ${Math.round(distance(ici, vers) * 10) / 10} m.` };
}
