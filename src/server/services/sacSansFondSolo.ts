import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { InventoryItem } from "@/src/core/schemas/blocks/inventory";
import { objetNommeDansLeSac, phraseDuRangement, rangementDemande, rangerDansLeContenant, sortirDuContenant } from "@/src/core/rules/contenants";
import { itemLabel, type CharacterActionContext } from "@/src/server/services/characterActions";
import { loadInventory, writeInventory } from "@/src/server/services/sacEcriture";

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
  params: { ctx: CharacterActionContext; text: string; callerId: string },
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
  return { fait };
}
