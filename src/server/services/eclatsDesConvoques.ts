import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { CombatParticipantRow } from "@/src/server/repos/combats";

type TypedClient = SupabaseClient<Database>;

/** V4-258 (Spasmes d'agonie) — des créatures convoquées tombent à 0 PV, ou ce qui les a convoquées prend fin. */
export interface EclatsAJouer {
  campaignId: string;
  combatId: string;
  /** Les lignes qui partent. */
  ids: readonly string[];
  lignes: readonly CombatParticipantRow[];
  pcEntityIds: ReadonlySet<string>;
  callerId: string;
  callerIsGm: boolean;
  ownEntityId?: string;
  /** Le solo sans plan : qui est au contact de cette ligne. */
  proches?: (ligne: CombatParticipantRow) => readonly string[];
}

type JoueurDEclats = (supabase: TypedClient, p: EclatsAJouer) => Promise<string[]>;

let joueur: JoueurDEclats | null = null;

/**
 * L'explosion se joue par les coups de zone (`zonesALaTable`), que l'écriture des dégâts et la fin d'un effet ne
 * peuvent pas importer (ils les importent : `import/no-cycle`). Même branchement que les suites automatiques
 * (`suitesAutomatiques.ts`) : `zonesALaTable` s'enregistre à son chargement ; une route qui blesse ou qui met fin à
 * un sort sans l'importer appelle `brancherLesEclats`. Sans lui, l'explosion n'est pas jouée et le journal du serveur le dit.
 */
export function enregistrerLeJoueurDEclats(f: JoueurDEclats): void {
  joueur = f;
}

export async function jouerLesEclats(supabase: TypedClient, p: EclatsAJouer): Promise<string[]> {
  if (p.ids.length === 0) return [];
  if (!joueur) {
    console.error("Explosion d'une créature convoquée non branchée sur cette route", p.combatId);
    return [];
  }
  return joueur(supabase, p);
}
