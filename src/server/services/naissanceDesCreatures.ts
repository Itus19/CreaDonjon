import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { SeededRng } from "@/src/core/dice/rng";
import { assemblerLaRencontre, basesPossibles, naitAssemblee, type Assemblage, type TerreDeNaissance } from "@/src/core/nature/naissance";
import type { CreatureEnBlocs, FicheDAssemblage } from "@/src/core/rules/assemblerCreature";
import type { Creature, CreatureTiree } from "@/src/core/voyage/rencontre";
import { deriveSeed } from "@/src/core/worldgen/seed";
import { nomDeLAssemblage } from "@/src/i18n/creatureAssembleeFr";
import { blocsDeLaCreature, pieceDuRuleset } from "@/src/server/services/creatureAssemblee";
import { piecesDeCreature } from "@/src/server/services/jeuSansClasses";
import { retenir, type EnMemoire } from "@/src/server/services/memoireDesRegles";
import { getRuleEntryForWorld, resolveEntryBlocksInRulesetBatch, walkRulesetChain } from "@/src/server/services/rules";

type TypedClient = SupabaseClient<Database>;

/** Ce que l'appelant dit d'une rencontre à faire naître quelque part. */
export interface Naissance {
  terre: TerreDeNaissance;
  /** Les créatures parmi lesquelles la rencontre a été tirée : une plus faible, assemblée, peut prendre la tête. */
  parmi?: readonly Creature[];
  /** La puissance d'un grand donjon : son âge se dit, d'office. */
  agee?: boolean;
  /** Le danger est celui du lieu, pas celui de qui entre (réglage `monde`). */
  sansBorne?: boolean;
}

/**
 * Les gabarits et les traits d'élite d'un ruleset. Coût : la chaîne ; pour une
 * variante, ses surcharges et ses fiches, puis rien pendant cinq minutes.
 */
const parRuleset = new Map<string, EnMemoire<FicheDAssemblage[]>>();
export async function gabaritsDuRuleset(supabase: TypedClient, rulesetId: string): Promise<FicheDAssemblage[]> {
  const chaine = await walkRulesetChain(supabase, rulesetId);
  if (!chaine[0] || chaine[0].isOfficialBase) return [];
  return retenir(parRuleset, supabase, rulesetId, async () => {
    const cles = await piecesDeCreature(supabase, chaine);
    if (cles.length === 0) return [];
    const fiches = await resolveEntryBlocksInRulesetBatch(supabase, rulesetId, cles);
    return cles.flatMap((cle) => pieceDuRuleset(cle, fiches.get(cle)) ?? []);
  });
}
/** Pour les tests : tout oublier. */
export const oublierLesGabarits = (): void => parRuleset.clear();

/**
 * V5-46 — la rencontre telle que sa terre la fait naître ; `null` : elle reste
 * ce que le budget a tiré. Un ruleset sans gabarit n'en assemble jamais.
 *
 * Coût (docs/QUOTAS.md) : rien quand le dé dit non (cinq fois sur six en terre
 * ordinaire) ; sinon les gabarits, en mémoire, et une à trois fiches de base.
 */
export async function faireNaitre(supabase: TypedClient, p: { worldId: string; rulesetId: string; tirage: readonly CreatureTiree[]; naissance: Naissance; graine: number }): Promise<Assemblage | null> {
  const { terre, parmi = [], agee, sansBorne } = p.naissance;
  const rng = new SeededRng(deriveSeed(p.graine, "naissance"));
  if (!agee && !naitAssemblee(terre, rng)) return null;
  const fiches = await gabaritsDuRuleset(supabase, p.rulesetId);
  if (fiches.length === 0) return null;
  const bases: { creature: Creature; blocs: CreatureEnBlocs }[] = [];
  for (const creature of basesPossibles(p.tirage, parmi, rng)) {
    const fiche = await getRuleEntryForWorld(supabase, p.worldId, creature.key, "fr");
    const blocs = fiche && blocsDeLaCreature(fiche);
    if (blocs) bases.push({ creature, blocs });
  }
  return assemblerLaRencontre({ tirage: p.tirage, bases, fiches, terre, rng, nommer: (nom, pieces) => nomDeLAssemblage(nom, pieces.map((x) => x.epithet)), ...(agee ? { agee } : {}), ...(sansBorne ? { sansBorne } : {}) });
}
