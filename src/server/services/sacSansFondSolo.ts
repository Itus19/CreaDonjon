import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { InventoryItem } from "@/src/core/schemas/blocks/inventory";
import { objetNommeDansLeSac, phraseDuRangement, rangementDemande, rangerDansLeContenant, sortirDuContenant } from "@/src/core/rules/contenants";
import { itemLabel, resolveCharacterActionContext, type CharacterActionContext } from "@/src/server/services/characterActions";
import { loadInventory, writeInventory } from "@/src/server/services/sacEcriture";
import { sacPourLeNavigateur } from "@/src/server/services/maledictionsEtIdentification";
import type { InventoryBlockData } from "@/src/core/schemas/blocks/inventory";
import type { Locale } from "@/src/i18n/request";
import { getActiveCombatForCampaign } from "@/src/server/repos/combats";
import { spendTurnBudgetFor } from "@/src/server/services/turnBudgetWrite";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-116 (G1, contenir) — « je range la corde dans le sac sans fond », « je
 * sors la corde du sac » : en solo, la phrase du tour range un objet du sac
 * dans un contenant qui porte une contenance (Sac sans fond), ou l'en sort.
 * Les règles (surcharge, sac dans un sac) sont celles du noyau
 * (`contenants.ts`). `null` : la phrase ne range rien, ou aucun objet du sac
 * ne contient ainsi.
 *
 * Coût : rien sans phrase de rangement ; sinon une lecture et une écriture du
 * bloc `inventory` (contrôle de version). Aucun appel d'IA.
 */
export async function rangerDansLeSacSolo(
  supabase: TypedClient,
  params: { ctx: CharacterActionContext; text: string; callerId: string; /** V4-196 : en combat, sortir un objet dépense l'action Utilisation. */ campaignId?: string },
): Promise<{ fait: string } | null> {
  const demande = rangementDemande(params.text);
  if (!demande) return null;
  const { ctx } = params;
  const contenances = ctx.contenances ?? {};
  if (Object.keys(contenances).length === 0) return null;
  const sac = await loadInventory(supabase, ctx.entityId);
  if (!sac) return null;
  const nom = (i: InventoryItem) => itemLabel(i, ctx.ruleNameByKey);
  const contenants = sac.data.items.filter((i) => contenances[i.id] !== undefined);
  // Le contenant nommé ; « le sac » seul suffit quand il n'y en a qu'un.
  const contenant = objetNommeDansLeSac(contenants, nom, demande.contenant) ?? (contenants.length === 1 && /\bsac\b/.test(demande.contenant) ? contenants[0]! : null);
  if (!contenant) return null;
  const autres = sac.data.items.filter((i) => i.id !== contenant.id || demande.sens === "ranger");
  const objet = objetNommeDansLeSac(autres, nom, demande.objet);
  if (!objet) return { fait: `${ctx.entityName} cherche « ${demande.objet} » à ranger : aucun objet de ce nom dans son sac.` };

  const poidsDe = (i: InventoryItem) => {
    const ref = (i as { ref?: { kind: string; key?: string } }).ref;
    const unitaire = ref?.kind === "rule" && ref.key ? (ctx.poidsParCle?.[ref.key] ?? 0) : ((i as { weight?: { value: number } }).weight?.value ?? 0);
    return unitaire * i.qty;
  };
  const issue =
    demande.sens === "ranger"
      ? rangerDansLeContenant({ inventaire: sac.data, objetId: objet.id, contenantId: contenant.id, nomDuContenant: nom(contenant), poidsDe, contenances })
      : sortirDuContenant(sac.data, objet.id);
  const fait = phraseDuRangement(issue.issue, { qui: ctx.entityName, objet: nom(objet), contenant: nom(contenant), ...(contenances[contenant.id] ? { contenance: contenances[contenant.id] } : {}) });
  if (!("inventaire" in issue)) return { fait };
  const ecrit = await writeInventory(supabase, sac, issue.inventaire, params.callerId);
  if ("error" in ecrit) return { fait: `${ctx.entityName} n'arrive pas à ranger ${nom(objet)} : le sac a changé entre-temps, il faut recommencer.` };
  // V4-196 (compléments) : sortir un objet d'un contenant est l'action Utilisation (SRD 5.2.1), en combat.
  if (demande.sens === "sortir" && params.campaignId && (await getActiveCombatForCampaign(supabase, params.campaignId))) {
    const r = await spendTurnBudgetFor(supabase, { campaignId: params.campaignId, actor: { entityId: ctx.entityId }, kind: "action", attacksPerAction: ctx.sheet.attacksPerAction, callerIsGm: true, callerId: params.callerId });
    return { fait: `${fait}${r?.interdit ? ` Interdit par son état (${r.interdit}).` : r?.over ? " Plus d'action ce tour." : r ? " (action Utilisation)" : ""}` };
  }
  return { fait };
}

/**
 * V4-196 (esquisse A, choisie par l'auteur le 18 décembre 2026) — « Ranger »
 * et « Sortir » sur les lignes de l'onglet Sac : le même noyau que la phrase
 * (`contenants.ts`). Un geste qui perdrait le sac (surcharge, sac dans un sac)
 * n'écrit rien sans `confirmer` : il rend d'abord ce qui arriverait.
 * `contenantId` `null` : sortir l'objet de son contenant.
 *
 * En combat, « Sortir » demande l'action Utilisation (SRD 5.2.1, Sac sans fond) :
 * elle se dépense sur le budget du tour ; un budget déjà vide n'empêche rien,
 * le fait le dit et le MJ tranche (comme pour toute activation).
 *
 * Coût : la fiche (`resolveCharacterActionContext`), une lecture et au plus
 * une écriture du bloc `inventory` ; en combat, le combat en cours et le budget
 * du tour (une lecture, une écriture). Aucun appel d'IA.
 */
export async function rangerDepuisLaFiche(
  supabase: TypedClient,
  p: { entityId: string; campaignId: string | null; itemId: string; contenantId: string | null; confirmer: boolean; userId: string; callerIsGm: boolean; locale: Locale },
): Promise<{ fait: string; block: { id: string; version: number; data: InventoryBlockData } } | { aConfirmer: string } | { error: "not_found" | "item_not_found" | "pas_un_contenant" | "refuse" | "forbidden" | "conflict"; fait?: string }> {
  const ctx = await resolveCharacterActionContext(supabase, p.entityId, p.campaignId, p.locale);
  if (!ctx) return { error: "not_found" };
  const sac = await loadInventory(supabase, p.entityId);
  const objet = sac?.data.items.find((i) => i.id === p.itemId);
  if (!sac || !objet) return { error: "item_not_found" };
  const contenances = ctx.contenances ?? {};
  const nom = (i: InventoryItem) => itemLabel(i, ctx.ruleNameByKey);
  const contenant = p.contenantId === null ? sac.data.items.find((i) => sac.data.containers.find((c) => c.id === i.id)?.contains.includes(objet.id)) : sac.data.items.find((i) => i.id === p.contenantId);
  if (!contenant || (p.contenantId !== null && contenances[contenant.id] === undefined)) return { error: p.contenantId === null ? "refuse" : "pas_un_contenant", ...(p.contenantId === null ? { fait: `${nom(objet)} n'est rangé dans aucun contenant.` } : {}) };
  const poidsDe = (i: InventoryItem) => {
    const ref = (i as { ref?: { kind: string; key?: string } }).ref;
    const unitaire = ref?.kind === "rule" && ref.key ? (ctx.poidsParCle?.[ref.key] ?? 0) : ((i as { weight?: { value: number } }).weight?.value ?? 0);
    return unitaire * i.qty;
  };
  const issue = p.contenantId === null ? sortirDuContenant(sac.data, objet.id) : rangerDansLeContenant({ inventaire: sac.data, objetId: objet.id, contenantId: contenant.id, nomDuContenant: nom(contenant), poidsDe, contenances });
  const fait = phraseDuRangement(issue.issue, { qui: ctx.entityName, objet: nom(objet), contenant: nom(contenant), ...(contenances[contenant.id] ? { contenance: contenances[contenant.id] } : {}) });
  if (!("inventaire" in issue)) return { error: "refuse", fait };
  if ((issue.issue === "surcharge" || issue.issue === "portail") && !p.confirmer) return { aConfirmer: fait };
  const ecrit = await writeInventory(supabase, sac, issue.inventaire, p.userId);
  if ("error" in ecrit) return { error: ecrit.error === "forbidden" ? "forbidden" : "conflict" };
  let budget = "";
  if (p.contenantId === null && p.campaignId && (await getActiveCombatForCampaign(supabase, p.campaignId))) {
    const r = await spendTurnBudgetFor(supabase, { campaignId: p.campaignId, actor: { entityId: p.entityId }, kind: "action", attacksPerAction: ctx.sheet.attacksPerAction, callerIsGm: p.callerIsGm, callerId: p.userId });
    budget = r?.interdit ? ` Interdit par son état (${r.interdit}) : le MJ tranche.` : r?.over ? " Plus d'action ce tour : le MJ tranche." : r ? " (action Utilisation)" : "";
  }
  const data = await sacPourLeNavigateur(supabase, { worldId: ctx.worldId, entityId: p.entityId, userId: p.userId, data: ecrit.block.data });
  return { fait: `${fait}${budget}`, block: { ...ecrit.block, data } };
}
