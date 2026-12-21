import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { InventoryItem } from "@/src/core/schemas/blocks/inventory";
import { objetNommeDansLeSac } from "@/src/core/rules/contenants";
import { mainLibre, tenueDemandee } from "@/src/core/rules/tenirEnMain";
import { ACTIONS_SRD } from "@/src/core/rules/actionsSrd";
import { itemLabel, type CharacterActionContext } from "@/src/server/services/characterActions";
import { loadInventory, writeInventory } from "@/src/server/services/sacEcriture";
import { getActiveCombatForCampaign } from "@/src/server/repos/combats";
import { interagirPour } from "@/src/server/services/turnBudgetWrite";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-197 (Carte stellaire) — « je sors ma carte », « je range ma carte » : en solo, la phrase du tour prend en main
 * un objet du sac (la main libre) ou le range. Ce qu'un objet tenu accorde (les sorts de la carte) suit la fiche.
 * En combat, c'est l'interaction gratuite avec un objet du tour (la suivante paie l'action). `null` : la phrase ne
 * nomme aucun objet du sac à prendre ou à ranger.
 *
 * Coût : rien sans phrase de tenue ; sinon une lecture du bloc `inventory`, et au plus une écriture ; en combat, le
 * combat en cours et le budget du tour. Aucun appel d'IA.
 */
export async function tenirEnMainSolo(supabase: TypedClient, params: { ctx: CharacterActionContext; text: string; callerId: string; campaignId?: string }): Promise<{ fait: string } | null> {
  const demande = tenueDemandee(params.text);
  if (!demande) return null;
  const { ctx } = params;
  const sac = await loadInventory(supabase, ctx.entityId);
  if (!sac) return null;
  const nom = (i: InventoryItem) => itemLabel(i, ctx.ruleNameByKey);
  const enMain = (i: InventoryItem) => i.equipped === true && i.slot !== undefined && /hand/.test(i.slot);
  const candidats = sac.data.items.filter((i) => i.qty > 0 && (demande.sens === "prendre" ? !enMain(i) : enMain(i)));
  const objet = objetNommeDansLeSac(candidats, nom, demande.objet);
  if (!objet) return null;
  const estUneArme = "ref" in objet && objet.ref.kind === "rule" && Boolean(ctx.weaponByKey[objet.ref.key]);
  let slot: string | undefined;
  if (demande.sens === "prendre") {
    const libre = mainLibre(sac.data.items, objet.id);
    if (!libre) return { fait: `${ctx.entityName} a les mains pleines : ${nom(objet)} reste dans son sac.` };
    // Une arme va d'abord à la main principale, si elle est libre.
    const principaleLibre = !sac.data.items.some((i) => i.id !== objet.id && enMain(i) && i.slot === "main_hand");
    slot = estUneArme && principaleLibre ? "main_hand" : libre;
  }
  const items = sac.data.items.map((i) => (i.id !== objet.id ? i : demande.sens === "prendre" ? { ...i, equipped: true, slot: slot! } : { ...i, equipped: false }));
  const ecrit = await writeInventory(supabase, sac, { ...sac.data, items }, params.callerId);
  if ("error" in ecrit) return { fait: `${ctx.entityName} n'arrive pas à ${demande.sens === "prendre" ? "prendre" : "ranger"} ${nom(objet)} : le sac a changé entre-temps, il faut recommencer.` };
  const fait = demande.sens === "prendre" ? `${ctx.entityName} prend ${nom(objet)} en main.` : `${ctx.entityName} range ${nom(objet)}.`;
  if (params.campaignId && (await getActiveCombatForCampaign(supabase, params.campaignId))?.status === "running") {
    const r = await interagirPour(supabase, { campaignId: params.campaignId, actor: { entityId: ctx.entityId }, gratuitesParTour: ACTIONS_SRD.interaction.gratuitesParTour, callerIsGm: true, callerId: params.callerId });
    return { fait: `${fait}${r?.interdit ? ` Interdit par son état (${r.interdit}).` : r?.payee === "action" ? r.over ? " Plus d'action ce tour." : " (son action : l'interaction gratuite est déjà prise)" : ""}` };
  }
  return { fait };
}
