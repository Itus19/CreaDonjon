import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import { distance } from "@/src/core/rules/geometry";
import { CONTRESORT, poserOffreDeReaction } from "@/src/core/rules/reactionsAuxEvenements";
import { turnStamp, turnUsageOf } from "@/src/core/rules/rollWindow";
import { listCombatParticipants, updateCombatParticipant, type CombatParticipantRow, type CombatRow } from "@/src/server/repos/combats";
import { composantesDuSort, contreursPossibles } from "@/src/server/services/contresortPnj";
import { applySignedEngineChange } from "@/src/server/services/engineSigning";
import { resolveCharacterActionContext } from "@/src/server/services/characterActions";
import { reactionsDuPj } from "@/src/server/services/reactionsDuPj";

type TypedClient = SupabaseClient<Database>;

const position = (p: CombatParticipantRow) => (p.pos_x === null || p.pos_y === null ? null : { x: Number(p.pos_x), y: Number(p.pos_y) });

/**
 * V4-109 (esquisse A, choix de l'auteur) — à la table, un monstre vient de toucher un personnage au
 * corps à corps : si sa fiche a une réaction aux dégâts subis qui rend le coup (Représailles), l'offre
 * se pose sous SA ligne (`turn_usage.once`, clé `reaction:<règle>:<monstre>`), que le MJ voit dans le
 * suivi d'initiative et la joueuse dans son écran de combat. Rien n'est lancé d'office.
 *
 * Coût (docs/QUOTAS.md) : appelé seulement après des dégâts au contact d'un monstre sur un personnage
 * debout ; la fiche du personnage, son état de jeu ; une écriture de sa ligne s'il a une telle réaction.
 */
export async function proposerReactionsALaTable(
  supabase: TypedClient,
  p: { campaignId: string; combat: CombatRow; reacteur: CombatParticipantRow; source: CombatParticipantRow; locale: Locale }
): Promise<string[]> {
  if (p.combat.status !== "running" || !p.reacteur.entity_id) return [];
  const ctx = await resolveCharacterActionContext(supabase, p.reacteur.entity_id, p.campaignId, p.locale);
  if (!ctx) return [];
  const ici = position(p.reacteur);
  const la = position(p.source);
  const offres = (
    await reactionsDuPj(supabase, {
      ctx,
      campaignId: p.campaignId,
      combat: p.combat,
      ligne: p.reacteur,
      evenement: { event: "damaged", relation: "self", distanceM: ici && la ? distance(ici, la) : null },
    })
  ).filter((o) => (o.activation.event_operations ?? []).some((op) => op.op === "weapon_attack"));
  const offre = offres[0];
  if (!offre) return [];
  const usage = poserOffreDeReaction(turnUsageOf(p.reacteur.turn_usage), { regle: offre.regle, sourceId: p.source.id }, turnStamp(p.combat.round, p.combat.turn_index));
  // Posée au geste du MJ (les dégâts d'un monstre), donc écrite directement.
  await updateCombatParticipant(supabase, p.reacteur.id, { turnUsage: usage as unknown as Json });
  return [`${p.reacteur.label} peut rendre le coup à ${p.source.label} (${offre.label}).`];
}

/** La clé du sort suspendu sur la ligne de son lanceur (`turn_usage.once`) : sa demande d'origine, en JSON. */
export const SORT_EN_ATTENTE = "sort_en_attente";

/**
 * V4-109 (esquisse A, choix de l'auteur du 10 décembre 2026) — à la table, un personnage lance un sort
 * de niveau 1 ou plus : si un monstre peut le contrer (`contreursPossibles`), le sort ne part pas. L'offre
 * « Contrer / Pas cette fois » se pose sous la ligne de chaque monstre qui le peut (clé
 * `reaction:counterspell:<lanceur>`), et la demande d'origine attend sur la ligne du lanceur. Le MJ répond
 * (`repondreReactionALaTable`) : le sort se dissipe, ou il part tel quel. Rien n'est dépensé avant.
 *
 * Coût (docs/QUOTAS.md) : seulement pour un sort à emplacement, en combat : la fiche du sort, les lignes,
 * la scène, les fiches des ennemis ; une écriture par ligne touchée si un monstre peut contrer.
 */
export async function suspendrePourContresort(
  supabase: TypedClient,
  p: {
    campaignId: string;
    combatId: string;
    casterEntityId: string;
    casterLabel: string;
    spellLabel: string;
    rulesetId: string;
    spellKey: string;
    niveau: number;
    lignes: CombatParticipantRow[] | null;
    callerIsGm: boolean;
    input: unknown;
    locale: Locale;
  }
): Promise<string[] | null> {
  const composantes = await composantesDuSort(supabase, { rulesetId: p.rulesetId, spellKey: p.spellKey });
  const lu = await contreursPossibles(supabase, {
    campaignId: p.campaignId,
    combatId: p.combatId,
    casterEntityId: p.casterEntityId,
    niveauDuSort: p.niveau,
    composantes,
    ...(p.lignes ? { lignes: p.lignes } : {}),
    lectureSignee: !p.callerIsGm,
    locale: p.locale,
  });
  if (!lu || lu.contreurs.length === 0) return null;
  const lignes = p.lignes ?? (await listCombatParticipants(supabase, p.combatId));
  const lanceur = lignes.find((l) => l.entity_id === p.casterEntityId);
  if (!lanceur) return null;
  const stamp = turnStamp(lu.combat.round, lu.combat.turn_index);
  const ecrits = lu.contreurs.map((c) => ({ id: c.ligne.id, usage: poserOffreDeReaction(turnUsageOf(c.ligne.turn_usage), { regle: CONTRESORT, sourceId: lanceur.id }, stamp) }));
  const usageLanceur = turnUsageOf(lanceur.turn_usage);
  ecrits.push({ id: lanceur.id, usage: { ...usageLanceur, once: { ...usageLanceur.once, [SORT_EN_ATTENTE]: JSON.stringify({ stamp, input: p.input }) } } });
  if (p.callerIsGm) {
    for (const e of ecrits) await updateCombatParticipant(supabase, e.id, { turnUsage: e.usage as unknown as Json });
  } else {
    await applySignedEngineChange(supabase, { campaignId: p.campaignId, changes: ecrits.map((e) => ({ kind: "turn_usage" as const, id: e.id, turn_usage: e.usage })) });
  }
  // V4-128 : la joueuse n'apprend pas qui peut contrer (sa fiche peut lui être cachée) ; le MJ voit l'offre sous la ligne.
  if (!p.callerIsGm) return [`${p.casterLabel} commence à lancer ${p.spellLabel}. Le sort attend la réponse du MJ.`];
  const noms = lu.contreurs.map((c) => c.ligne.label).join(", ");
  return [`${p.casterLabel} commence à lancer ${p.spellLabel} : ${noms} peut le contrer (Contresort). Le sort attend la réponse du MJ.`];
}
