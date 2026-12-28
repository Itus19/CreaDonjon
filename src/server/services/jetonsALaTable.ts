import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { ResolvedEffect } from "@/src/core/rules/triggers";
import type { ActiveDurableEffect } from "@/src/core/rules/durableEffects";
import { reductionParJeton } from "@/src/core/rules/jetonDeReduction";
import { zActivationBlockData, type Activation } from "@/src/core/schemas/rule-blocks/playable";
import { getCampaignById } from "@/src/server/repos/campaigns";
import { resolveEntryBlocksInRulesetBatch } from "@/src/server/services/rules";
import { consumeGrantedToken } from "@/src/server/services/grantedTokens";
import { serverRng } from "@/src/server/services/rng";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-197 (Bastion de loi) — à la table, une créature qui n'est pas un personnage joueur (un PNJ allié, que le MJ
 * mène) dépense d'office, à chaque coup, un usage du jeton qui lui accorde une réduction de dégâts, comme un
 * compagnon du solo : le premier coup de dégâts du lot qui la vise est réduit du dé lancé par le serveur.
 *
 * Coût (QUOTAS) : rien sans jeton porté par une ligne blessée (les effets sont déjà lus) ; sinon la campagne, les
 * blocs des règles des jetons (une lecture groupée) et une écriture par dé dépensé.
 */
export async function reduireParLesJetonsALaTable(
  supabase: TypedClient,
  p: { campaignId: string; effects: readonly ResolvedEffect[]; jetonsParLigne: ReadonlyMap<string, ActiveDurableEffect[]>; noms: Readonly<Record<string, string>> },
): Promise<{ effects: ResolvedEffect[]; faits: string[] }> {
  const effects = [...p.effects];
  const faits: string[] = [];
  const porteurs = [...p.jetonsParLigne.entries()].filter(([, liste]) => liste.some((e) => e.tokenGrants !== null && e.tokenUsesLeft > 0 && e.ruleKey));
  if (porteurs.length === 0) return { effects, faits };
  const campagne = await getCampaignById(supabase, p.campaignId);
  if (!campagne) return { effects, faits };
  const cles = [...new Set(porteurs.flatMap(([, liste]) => liste.flatMap((e) => (e.ruleKey ? [e.ruleKey] : []))))];
  const blocs = await resolveEntryBlocksInRulesetBatch(supabase, campagne.ruleset_id, cles);
  const activationDe = (cle: string, id: string): Activation | undefined => {
    const lu = zActivationBlockData.safeParse(blocs.get(cle)?.blocksByType.get("activation"));
    return lu.success ? lu.data.activations.find((a) => a.id === id) : undefined;
  };
  for (const [who, liste] of porteurs) {
    const i = effects.findIndex((e) => e.action === "deal_damage" && e.who === who && e.amount > 0 && e.token_spent !== true);
    const coup = effects[i];
    if (!coup || coup.action !== "deal_damage") continue;
    const r = reductionParJeton(liste, [who], coup.amount, activationDe, serverRng);
    if (!r) continue;
    await consumeGrantedToken(supabase, liste, { instanceId: r.instanceId, bearer: r.bearer });
    effects[i] = { ...coup, amount: coup.amount - r.reduction };
    faits.push(`${p.noms[who] ?? who} dépense un dé de ${r.label} : ${coup.amount - r.reduction} dégâts au lieu de ${coup.amount}.`);
  }
  return { effects, faits };
}
