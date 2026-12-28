import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";

type TypedClient = SupabaseClient<Database>;

/** V4-197 (Fragilisation occulte) — la suite d'une réaction automatique à jouer sur la créature du jet. */
export interface SuiteAutomatique {
  entityId: string;
  campaignId: string;
  ruleKey: string;
  activationId: string;
  cibleParticipantId: string;
  callerId: string;
  callerIsGm: boolean;
  locale: Locale;
  /** V4-197 (Bouclier mental) : les nombres du jet que la suite lit (`roll.total`). */
  nombresDuJet?: Record<string, number>;
}

type JoueurDeSuite = (supabase: TypedClient, s: SuiteAutomatique) => Promise<void>;

let joueur: JoueurDeSuite | null = null;

/**
 * V4-197 — la suite (`follow_up`) d'une réaction automatique se joue par l'activation d'aptitude, que les fenêtres de
 * jet ne peuvent pas importer (elle les importe : `import/no-cycle`). Les routes qui lancent un jet branchent ce
 * joueur au chargement (`brancherLesSuitesAutomatiques`, `suitesAutomatiquesBranchees.ts`) ; sans lui, la suite
 * n'est pas jouée et le journal du serveur le dit.
 */
export function enregistrerLeJoueurDeSuites(f: JoueurDeSuite): void {
  joueur = f;
}

export async function jouerUneSuiteAutomatique(supabase: TypedClient, s: SuiteAutomatique): Promise<void> {
  if (!joueur) {
    console.error("Suite automatique non branchée sur cette route", s.ruleKey, s.activationId);
    return;
  }
  await joueur(supabase, s);
}
