import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { ResolvedEffect } from "@/src/core/rules/triggers";
import { CLE_RESISTANCE_LEGENDAIRE, depenserResistances, usagesDeLaLigne } from "@/src/core/rules/legendaires";
import { getCombatParticipantById, type CombatParticipantRow } from "@/src/server/repos/combats";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-115 (F3) — la Résistance légendaire des monstres, autour de `legendaires.ts`.
 *
 * Le moteur la décide dans `resolveEffect` (`triggers.ts`) quand l'appelant
 * donne à la cible ses Résistances restantes (`legendaryResistance`) ; ce
 * module les lit dans la ligne de combat et décompte celles qu'un lot de
 * sauvegardes a employées. La règle des PNJ : une sauvegarde ratée devient une
 * réussite tant qu'il en reste (esquisse A de la table, d'office et annulable).
 *
 * Coût (QUOTAS) : aucune lecture pour lire les restantes (la fiche et la ligne
 * sont déjà lues par l'appelant) ; une lecture et une écriture de la ligne par
 * créature qui en a employé.
 */

/**
 * L'écriture des usages d'une ligne, fournie par l'appelant : `patchCombatParticipant` (journalisée,
 * annulable) en général ; le dépôt seul pour la bascule de tour, que `combats.ts` mène (cycle d'imports).
 */
export type EcrireLesUsages = (participantId: string, resourcesUsed: Record<string, number>, note: string) => Promise<unknown>;

/**
 * Décompte les Résistances employées dans `resolus` (les sauvegardes réussies par une Résistance), sur la
 * ligne de chaque créature (`participant:<id>`). `peutEcrire` faux (une joueuse : la ligne du monstre n'est
 * pas à elle) : rien n'est écrit, le MJ décompte. Rend les faits, pour le fil et le journal.
 */
export async function decompterResistancesLegendaires(
  supabase: TypedClient,
  p: {
    resolus: readonly ResolvedEffect[];
    ecrire: EcrireLesUsages;
    peutEcrire: boolean;
    note: string;
    /** Les lignes déjà lues par l'appelant (une joueuse ne lit pas toujours celle d'un monstre) ; absentes : relues. */
    lignes?: readonly Pick<CombatParticipantRow, "id" | "label" | "resources_used">[];
  }
): Promise<string[]> {
  const parLigne = new Map<string, number>();
  for (const e of p.resolus) {
    if (e.action !== "saving_throw" || !e.legendary_resistance || !e.who.startsWith("participant:")) continue;
    const id = e.who.slice("participant:".length);
    parLigne.set(id, (parLigne.get(id) ?? 0) + 1);
  }
  const faits: string[] = [];
  for (const [id, n] of parLigne) {
    const row = p.lignes?.find((l) => l.id === id) ?? (await getCombatParticipantById(supabase, id));
    if (!row) continue;
    const usages = usagesDeLaLigne(row.resources_used);
    const faitBase = `${row.label} emploie ${n > 1 ? `${n} Résistances légendaires` : "sa Résistance légendaire"} : la sauvegarde ratée devient une réussite`;
    if (!p.peutEcrire) {
      faits.push(`${faitBase} (à décompter par le MJ).`);
      continue;
    }
    const apres = depenserResistances(usages, n);
    await p.ecrire(id, apres, `${p.note} : Résistance légendaire`);
    faits.push(`${faitBase} (${apres[CLE_RESISTANCE_LEGENDAIRE]} employée${(apres[CLE_RESISTANCE_LEGENDAIRE] ?? 0) > 1 ? "s" : ""} aujourd'hui).`);
  }
  return faits;
}
