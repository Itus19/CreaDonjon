import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { CLES_DES_DOSES, cleDeLaDose } from "@/src/core/nature/prise";
import { SUBSTANCES } from "@/src/core/nature/substances";
import { itemCostPrice, priceCp } from "@/src/core/rules/priceList";
import { regleDeDependance, type RegleDeDependance } from "@/src/core/rules/dependance";
import { zDependenceBlockData, zItemPropertiesBlockData, zSubstanceBlockData, type DependenceBlockData, type SubstanceBlockData } from "@/src/core/schemas/rule-blocks";
import { cleParCote } from "@/lib/supabase/cote";
import { epoqueDesRegles } from "@/src/server/repos/epoqueDesRegles";
import { listRuleEntryBlocksByKeys } from "@/src/server/services/rules";

type TypedClient = SupabaseClient<Database>;

/** Une substance que les règles de ce monde connaissent. */
export interface SubstanceDuMonde {
  nom: string;
  bloc: SubstanceBlockData;
  /** Le prix d'une dose à l'ordinaire ; `null` : elle ne se vend pas à la dose. */
  prixCp: number | null;
  /** `null` : elle n'installe pas de dépendance, ou le monde n'a pas de table des degrés. */
  dependance: RegleDeDependance | null;
}
export type SubstancesDuMonde = ReadonlyMap<string, SubstanceDuMonde>;

const CLE_DE_LA_TABLE = "dependence";
const DUREE_MS = 5 * 60 * 1000;
const memoire = new Map<string, { expire: number; epoque: number; valeur: Promise<SubstancesDuMonde> }>();

/**
 * V4-218 — les substances jouables d'un monde, lues sur les fiches de son
 * ruleset (`substance-…`, et la table `dependence`). Un ruleset sans ces fiches
 * rend une liste vide : rien ne se joue.
 *
 * Coût (docs/QUOTAS.md) : la chaîne du ruleset et ses fiches (quelques
 * lectures), gardées cinq minutes en mémoire et relues dès qu'une règle change
 * par l'app, comme les états (`definitionsDEtats.ts`). Seul un appelant qui a
 * déjà pu lire le monde (RLS) arrive ici ; ses règles sont les mêmes pour toute
 * la table.
 */
export function substancesDuMonde(supabase: TypedClient, worldId: string): Promise<SubstancesDuMonde> {
  const cle = cleParCote(supabase, worldId);
  const connu = memoire.get(cle);
  if (connu && connu.expire > Date.now() && connu.epoque === epoqueDesRegles()) return connu.valeur;
  const valeur = lire(supabase, worldId);
  memoire.set(cle, { expire: Date.now() + DUREE_MS, epoque: epoqueDesRegles(), valeur });
  valeur.then(undefined, () => memoire.delete(cle));
  return valeur;
}

async function lire(supabase: TypedClient, worldId: string): Promise<SubstancesDuMonde> {
  return substancesDesFiches(await listRuleEntryBlocksByKeys(supabase, worldId, [CLE_DE_LA_TABLE, ...CLES_DES_DOSES], "fr"));
}

/** Les fiches lues, vérifiées une à une : une fiche mal saisie est signalée et ne se joue pas. */
export function substancesDesFiches(blocs: Readonly<Record<string, readonly { blockType: string; data: unknown }[]>>): SubstancesDuMonde {
  const bloc = (cle: string, type: string) => blocs[cle]?.find((b) => b.blockType === type)?.data;
  const table = lireLaTable(bloc(CLE_DE_LA_TABLE, "dependence"));
  const monde = new Map<string, SubstanceDuMonde>();
  for (const s of SUBSTANCES) {
    const cle = cleDeLaDose(s.key);
    const brut = bloc(cle, "substance");
    if (brut === undefined) continue;
    const lu = zSubstanceBlockData.safeParse(brut);
    if (!lu.success || lu.data.substance !== s.key) {
      console.error("Fiche de substance illisible, ignorée", cle, lu.success ? lu.data.substance : lu.error.issues.slice(0, 3));
      continue;
    }
    const cout = zItemPropertiesBlockData.safeParse(bloc(cle, "item_properties") ?? {});
    const prix = cout.success && cout.data.cost ? itemCostPrice(cout.data.cost) : null;
    monde.set(s.key, { nom: s.name, bloc: lu.data, prixCp: prix ? priceCp(prix) : null, dependance: table ? regleDeDependance(table, lu.data) : null });
  }
  return monde;
}

function lireLaTable(brut: unknown): DependenceBlockData | null {
  if (brut === undefined) return null;
  const lu = zDependenceBlockData.safeParse(brut);
  if (lu.success) return lu.data;
  console.error("Table des degrés de dépendance illisible, ignorée", lu.error.issues.slice(0, 3));
  return null;
}
