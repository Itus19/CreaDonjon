import "server-only";
import { ligneDeliee } from "@/src/core/rules/harmonisation";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { aubesEntre, jetDeDerniereCharge, rechargerALAube, type IssueDerniereCharge } from "@/src/core/rules/chargesObjet";
import type { InventoryItem } from "@/src/core/schemas/blocks/inventory";
import { updateBlockWithVersionCheck } from "@/src/server/repos/blocks";
import { getSceneState } from "@/src/server/repos/sceneStates";
import type { CharacterActionContext } from "@/src/server/services/characterActions";
import { serverRng } from "@/src/server/services/rng";
import { applyRuntimeStateChange, getEntityRuntimeState } from "@/src/server/services/runtimeState";
import { getOrOpenSessionForCampaign } from "@/src/server/services/sessions";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-111 (brique A5) — les charges d'un objet en jeu, en solo comme à la
 * table. Le calcul est dans `src/core/rules/chargesObjet.ts` ; ici, la
 * lecture de l'heure de jeu, les dés du serveur (règle 8) et les écritures.
 *
 * Coût (docs/QUOTAS.md) : rien pour un personnage sans ressource « à
 * l'aube » ; sinon une lecture de la scène et de l'état de jeu, et une
 * écriture seulement quand une aube est passée (ou la toute première fois,
 * pour poser la marque).
 */

const libelle = (ctx: CharacterActionContext, cle: string) => {
  const r = ctx.sheet.resources.find((x) => x.key === cle);
  return r ? (r.label.fr ?? Object.values(r.label)[0] ?? cle) : cle;
};

/**
 * Les aubes passées depuis la dernière fois rendent leurs charges. L'heure
 * vient de l'horloge de la scène ; la première fois, la marque est posée
 * sans rien rendre. Sans horloge (une table sans scène posée), un repos long
 * compte pour une aube (`reposLongSansHorloge`) : la nuit passe, mais rien ne
 * dit l'heure. Rend les faits, en clair, pour le fil ou le journal.
 */
export async function rendreLesChargesDeLAube(
  supabase: TypedClient,
  params: { ctx: CharacterActionContext; campaignId: string | null; actorUserId: string; reposLongSansHorloge?: boolean }
): Promise<string[]> {
  const { ctx } = params;
  const aLAube = ctx.sheet.resources.filter((r) => r.recharge === "dawn");
  if (aLAube.length === 0) return [];
  const scene = params.campaignId ? await getSceneState(supabase, params.campaignId) : null;
  if (!scene && !params.reposLongSansHorloge) return [];
  const state = await getEntityRuntimeState(supabase, ctx.entityId, params.campaignId);
  const maintenant = scene?.time ?? null;
  const marque = state.dawn_checked_at ?? null;
  const aubes = maintenant ? (marque ? aubesEntre(marque, maintenant) : 0) : 1;
  if (aubes === 0 && (!maintenant || marque)) return [];

  const r = rechargerALAube(aLAube, state.resources, aubes, serverRng);
  const rendues = Object.keys(r.used).filter((k) => r.used[k] !== state.resources[k]);
  const detail = (cle: string) => {
    const jets = r.jets.filter((j) => j.key === cle);
    const rendu = (state.resources[cle] ?? 0) - (r.used[cle] ?? 0);
    return jets.length > 0 ? `${libelle(ctx, cle)} +${rendu} (tiré : ${jets.map((j) => j.tire).join(", ")})` : `${libelle(ctx, cle)} rendues`;
  };
  await applyRuntimeStateChange(supabase, {
    entityId: ctx.entityId,
    campaignId: params.campaignId,
    patch: { ...(rendues.length > 0 ? { resources: r.used } : {}), ...(maintenant ? { dawn_checked_at: maintenant } : {}) },
    note: rendues.length > 0 ? `Aube : ${rendues.map(detail).join(", ")}` : "Aube : marque posée",
    sessionId: rendues.length > 0 && params.campaignId ? await getOrOpenSessionForCampaign(supabase, params.campaignId) : null,
    actor: "system",
    actorUserId: params.actorUserId,
  });
  return rendues.map((k) => `L'aube rend des charges : ${detail(k)}.`);
}

/**
 * Après une dépense : chaque ressource qui vient d'être vidée et qui porte un
 * jet de dernière charge le lance (dé du serveur). Détruit, l'objet quitte le
 * sac (un de moins dans une pile) ; devenu ordinaire, il pointe vers sa
 * nouvelle fiche. Une ressource qui ne vient pas d'un objet du sac ne fait
 * que son jet, consigné. Rend les faits, en clair.
 */
export async function jouerLaDerniereCharge(
  supabase: TypedClient,
  params: { ctx: CharacterActionContext; campaignId: string | null; avant: Readonly<Record<string, number>>; apres: Readonly<Record<string, number>>; actorUserId: string }
): Promise<string[]> {
  const { ctx } = params;
  const issues: { issue: IssueDerniereCharge; source: string }[] = [];
  for (const r of ctx.sheet.resources) {
    if (!r.last_charge) continue;
    const issue = jetDeDerniereCharge(r, params.avant[r.key] ?? 0, params.apres[r.key] ?? 0, serverRng);
    if (issue) issues.push({ issue, source: r.source });
  }
  if (issues.length === 0) return [];

  const faits: string[] = [];
  let items = (ctx.inventoryData?.items ?? []) as InventoryItem[];
  let inventaireChange = false;
  for (const { issue, source } of issues) {
    const nom = libelle(ctx, issue.key);
    const objet = items.find((i) => i.id === source);
    if (issue.issue === "intact") {
      faits.push(`Dernière charge (${nom}) : ${issue.jet} au d20, l'objet tient.`);
      continue;
    }
    if (!objet) {
      faits.push(`Dernière charge (${nom}) : ${issue.jet} au d20, l'objet devrait ${issue.issue === "destroyed" ? "être détruit" : "devenir ordinaire"}, mais il n'est pas dans le sac.`);
      continue;
    }
    inventaireChange = true;
    if (issue.issue === "destroyed") {
      items = objet.qty > 1 ? items.map((i) => (i.id === objet.id ? { ...i, qty: objet.qty - 1 } : i)) : items.filter((i) => i.id !== objet.id);
      faits.push(`Dernière charge (${nom}) : ${issue.jet} au d20, l'objet est détruit.`);
    } else {
      const devenu = ligneDeliee({ ...objet, ref: { kind: "rule" as const, key: issue.becomes } });
      items = items.map((i) => (i.id === objet.id ? devenu : i));
      faits.push(`Dernière charge (${nom}) : ${issue.jet} au d20, l'objet perd sa magie.`);
    }
  }

  if (inventaireChange && ctx.inventoryBlockRow && ctx.inventoryData) {
    const ecrit = await updateBlockWithVersionCheck(supabase, {
      id: ctx.inventoryBlockRow.id,
      expectedVersion: ctx.inventoryBlockRow.version,
      display: ctx.inventoryBlockRow.display,
      data: { ...ctx.inventoryData, items } as unknown as Json,
      visibilityLevel: ctx.inventoryBlockRow.visibility_level,
      visibilityScopeId: ctx.inventoryBlockRow.visibility_scope_id,
    });
    if (!ecrit) {
      console.error("Dernière charge : l'inventaire a changé entre-temps, l'objet n'a pas été retiré", { entityId: ctx.entityId });
      faits.push("L'inventaire a changé entre-temps : l'objet est resté dans le sac, à retirer à la main.");
    }
  }
  // Le jet est consigné au journal de la séance, comme tout fait de jeu.
  if (params.campaignId) {
    await applyRuntimeStateChange(supabase, {
      entityId: ctx.entityId,
      campaignId: params.campaignId,
      patch: {},
      note: faits.join(" "),
      sessionId: await getOrOpenSessionForCampaign(supabase, params.campaignId),
      actor: "system",
      actorUserId: params.actorUserId,
    });
  }
  return faits;
}
