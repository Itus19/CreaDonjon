import { actionDeFiche } from "@/src/core/rules/actionDeCreature";
import "server-only";
import { definitionsDEtatsDeLaCampagne } from "@/src/server/services/definitionsDEtats";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { distance } from "@/src/core/rules/geometry";
import { cleDUsage, incantationDuPnj } from "@/src/core/rules/npcSpells";
import { reactionLibreCeRound } from "@/src/core/rules/opportunite";
import { annulationParSauvegarde, CONTRESORT, distanceDeZone, pnjContreLeSort } from "@/src/core/rules/reactionsAuxEvenements";
import { zStatblockBlockData } from "@/src/core/schemas/blocks/statblock";
import { listBlocksByTypeForEntities } from "@/src/server/repos/blocks";
import { getCombatById, listCombatParticipants, updateCombatParticipant, type CombatParticipantRow, type CombatRow } from "@/src/server/repos/combats";
import { getSceneState } from "@/src/server/repos/sceneStates";
import { depenserReaction, peutReagir, usageDe } from "@/src/server/services/reactionDuParticipant";
import { serverRng } from "@/src/server/services/rng";
import { readCombatStatblocksForEngine } from "@/src/server/services/engineSigning";
import { getParticipantCharacteristics } from "@/src/server/services/combats";
import { resolveEntryBlocksInRuleset } from "@/src/server/services/rules";
import { zSpellCastingBlockData } from "@/src/core/schemas/rule-blocks/blocks";
import type { Locale } from "@/src/i18n/request";

type TypedClient = SupabaseClient<Database>;

export interface Contresort {
  /** Le sort se dissipe : aucun effet, l'action est perdue, l'emplacement n'est pas dépensé (règles 2024). */
  annule: boolean;
  faits: string[];
}

/** Un ennemi qui peut contrer ce sort maintenant, avec ce qu'il faut pour jouer son Contresort. */
export interface ContreurPossible {
  ligne: CombatParticipantRow;
  dd: number;
  /** `null` : à volonté. */
  usages: number | null;
  deja: number;
  utilises: Record<string, number>;
  /** V4-140 : la clé de ses lancers (`spell:counterspell`, ou celle de l'action qui le lance, partagée). */
  cle: string;
}

/**
 * Les ennemis du lanceur qui ont Contresort dans leur incantation et peuvent le jouer contre ce sort
 * (`pnjContreLeSort`) : debout, réaction libre, un usage, à 18 m. Rien pour un sort mineur ou sans
 * composantes. Coût : le combat, ses lignes, la scène, les fiches allégées des ennemis.
 */
export async function contreursPossibles(
  supabase: TypedClient,
  p: {
    campaignId: string;
    combatId: string;
    casterEntityId: string;
    niveauDuSort: number;
    composantes: readonly string[];
    /** À la table, pour une joueuse : les lignes lues par la demande signée (la RLS ne les lui montre pas). */
    lignes?: CombatParticipantRow[];
    /** V4-128 : l'appelant est une joueuse ; les fiches des PNJ se lisent par la demande signée. */
    lectureSignee?: boolean;
    locale?: Locale;
  }
): Promise<{ combat: CombatRow; contreurs: ContreurPossible[] } | null> {
  if (p.niveauDuSort < 1 || p.composantes.length === 0) return null;
  const [combat, lignes, scene] = await Promise.all([getCombatById(supabase, p.combatId), p.lignes ?? listCombatParticipants(supabase, p.combatId), getSceneState(supabase, p.campaignId)]);
  const lanceur = lignes.find((l) => l.entity_id === p.casterEntityId);
  if (!combat || !lanceur) return null;
  // Un ennemi : sa fiche du wiki (entité) ou, à la table, sa fiche de monstre du ruleset (`rule_key`).
  const ennemis = lignes.filter((l) => l.is_ally !== lanceur.is_ally && (l.entity_id !== null || (l.source_kind === "statblock" && l.rule_key !== null)));
  if (ennemis.length === 0) return { combat, contreurs: [] };
  const fiches = new Map<string, ReturnType<typeof incantationDuPnj>>();
  const avecEntite = ennemis.filter((e) => e.entity_id !== null);
  if (avecEntite.length > 0) {
    const parEntite = new Map<string, ReturnType<typeof incantationDuPnj>>();
    // V4-128 : pour une joueuse, les fiches se lisent par la demande signée : la RLS lui cache celle d'un PNJ réservé au MJ.
    const blocs = p.lectureSignee ? await readCombatStatblocksForEngine(supabase, { campaignId: p.campaignId, combatId: p.combatId }) : await listBlocksByTypeForEntities(supabase, avecEntite.map((e) => e.entity_id!), "statblock");
    for (const b of blocs) {
      const lu = zStatblockBlockData.safeParse(b.data);
      if (lu.success) parEntite.set(b.entity_id, incantationDuPnj(lu.data.actions));
    }
    for (const e of avecEntite) {
      const f = parEntite.get(e.entity_id!);
      if (f) fiches.set(e.id, f);
    }
  }
  for (const e of ennemis.filter((x) => x.entity_id === null)) {
    const car = await getParticipantCharacteristics(supabase, { participant: e, campaignId: p.campaignId, locale: p.locale ?? "fr" });
    if (car.kind === "monster") fiches.set(e.id, incantationDuPnj((car.actions?.actions ?? []).map(actionDeFiche)));
  }
  const zones = new Map((scene?.present ?? []).map((x) => [x.entityId, x.zone]));
  const contreurs: ContreurPossible[] = [];
  const definitions = await definitionsDEtatsDeLaCampagne(supabase, p.campaignId);
  for (const e of ennemis) {
    const incantation = fiches.get(e.id);
    const sort = incantation?.sorts.find((s) => s.key === CONTRESORT);
    if (!incantation || !sort || incantation.dd === null) continue;
    const utilises = typeof e.resources_used === "object" && e.resources_used !== null && !Array.isArray(e.resources_used) ? (e.resources_used as Record<string, number>) : {};
    const deja = utilises[cleDUsage(sort)] ?? 0;
    const surLePlan = e.pos_x !== null && e.pos_y !== null && lanceur.pos_x !== null && lanceur.pos_y !== null;
    const distanceM = surLePlan
      ? distance({ x: Number(e.pos_x), y: Number(e.pos_y) }, { x: Number(lanceur.pos_x), y: Number(lanceur.pos_y) })
      : distanceDeZone((zones.get(e.entity_id ?? "") as "engaged" | "near" | "far" | undefined) ?? null);
    const contre = pnjContreLeSort({
      peutAgir: peutReagir(e, scene, definitions),
      reactionLibre: reactionLibreCeRound(usageDe(e), combat.round),
      usagesRestants: sort.usages === null ? null : sort.usages - deja,
      niveauDuSort: p.niveauDuSort,
      composantes: p.composantes,
      distanceM,
    });
    if (contre) contreurs.push({ ligne: e, dd: incantation.dd, usages: sort.usages, deja, utilises, cle: cleDUsage(sort) });
  }
  return { combat, contreurs };
}

/**
 * Le Contresort joué : la réaction du PNJ dépensée (journalisée), un usage, puis la sauvegarde de
 * Constitution du lanceur contre son DD, d20 du serveur (règle 8).
 */
export async function jouerContresort(
  supabase: TypedClient,
  c: ContreurPossible,
  p: { combat: CombatRow; casterName: string; spellLabel: string; bonusCon: () => number; callerId: string }
): Promise<Contresort> {
  await depenserReaction(supabase, c.ligne, p.combat, p.callerId);
  if (c.usages !== null) await updateCombatParticipant(supabase, c.ligne.id, { resourcesUsed: { ...c.utilises, [c.cle]: c.deja + 1 } as unknown as Json });
  const d20 = serverRng.nextInt(20) + 1;
  const issue = annulationParSauvegarde({ op: "cancel", save: { ability: "con", dc: { op: "num", value: c.dd } } }, { dc: c.dd, d20, bonus: p.bonusCon() });
  const jet = issue.jet!;
  return {
    annule: issue.annule,
    faits: [
      `${c.ligne.label} lance Contresort contre ${p.spellLabel} de ${p.casterName} : sauvegarde de Constitution ${jet.total} (dé : ${d20}) contre DD ${jet.dd}, ` +
        (issue.annule ? "échec. Le sort se dissipe sans effet ; l'emplacement n'est pas dépensé." : "réussite. Le sort passe."),
    ],
  };
}

/**
 * V4-109 (brique A8) — le personnage lance un sort en combat solo : un ennemi qui
 * a Contresort dans son incantation le contre, s'il le peut (la règle des PNJ
 * décidée par le moteur). Le PNJ dépense sa réaction (« Annuler ce tour » la
 * rend) et un usage de Contresort (`resources_used`, clé `spell:counterspell`).
 */
export async function contresortDesPnj(
  supabase: TypedClient,
  p: { campaignId: string; combatId: string; casterEntityId: string; casterName: string; spellLabel: string; niveauDuSort: number; composantes: readonly string[]; /** Lu seulement si un PNJ contre. */ bonusCon: () => number; callerId: string }
): Promise<Contresort> {
  const lu = await contreursPossibles(supabase, p);
  const premier = lu?.contreurs[0];
  if (!lu || !premier) return { annule: false, faits: [] };
  return jouerContresort(supabase, premier, { combat: lu.combat, casterName: p.casterName, spellLabel: p.spellLabel, bonusCon: p.bonusCon, callerId: p.callerId });
}

/** Les composantes d'un sort (V, S, M), lues dans sa fiche résolue ; une fiche illisible : aucune. */
export async function composantesDuSort(supabase: TypedClient, p: { rulesetId: string; spellKey: string }): Promise<string[]> {
  const r = await resolveEntryBlocksInRuleset(supabase, p.rulesetId, p.spellKey);
  const lu = zSpellCastingBlockData.safeParse(r?.blocksByType.get("spell_casting"));
  return lu.success ? (lu.data.components ?? []) : [];
}
