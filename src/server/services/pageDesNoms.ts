import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { CHOIX_PAGE_DES_NOMS, gesteDeLaPage, inscrireSurLaPage, pageDesNoms, placesDeLaPage, PRESENT_DES_SAUVEURS, RESSOURCE_DU_PRESENT } from "@/src/core/rules/pacteDeLaChaine";
import { listCampaignCharacters } from "@/src/server/repos/campaigns";
import { updateBlockWithVersionCheck } from "@/src/server/repos/blocks";
import { listEntitiesByIds } from "@/src/server/repos/entities";
import type { CharacterActionContext } from "@/src/server/services/characterActions";
import { getEntityRuntimeState } from "@/src/server/services/runtimeState";
import { depenserGesteSolo, lireTourDuPj } from "@/src/server/services/turnBudgetWrite";

type TypedClient = SupabaseClient<Database>;

export interface PageDesNomsLue {
  noms: { id: string; name: string }[];
  /** Les places de la page : le modificateur de Charisme, une au moins. */
  places: number;
  /** Le Présent est-il encore prêt (une fois par repos long) ? */
  disponible: boolean;
  /** Ceux qu'on peut inscrire : les personnages de la partie (PJ et compagnons), sauf ceux déjà inscrits. */
  candidats: { id: string; name: string }[];
}

export type ErreurPageDesNoms = "feature_not_owned" | "deja_inscrit" | "page_pleine" | "not_in_campaign" | "version_conflict";

const aLePresent = (ctx: CharacterActionContext) => ctx.sheet.features.some((f) => f.key === PRESENT_DES_SAUVEURS);

/**
 * V4-138 (esquisse 2A) — la page des noms du Présent des sauveurs, pour sa
 * carte sur la fiche de l'occultiste. Coût : les personnages de la partie,
 * leurs noms (une lecture chacune), l'état de jeu ; à l'ouverture de la carte.
 */
export async function lirePageDesNoms(supabase: TypedClient, p: { ctx: CharacterActionContext; campaignId: string }): Promise<PageDesNomsLue | null> {
  if (!aLePresent(p.ctx)) return null;
  const page = pageDesNoms(p.ctx.characterData.choices);
  const persos = (await listCampaignCharacters(supabase, p.campaignId)).map((c) => c.entity_id);
  const ids = [...new Set([...page, ...persos])];
  const [entites, etat] = await Promise.all([listEntitiesByIds(supabase, ids), getEntityRuntimeState(supabase, p.ctx.entityId, p.campaignId)]);
  const nom = new Map(entites.map((e) => [e.id, e.name]));
  const max = p.ctx.sheet.resources.find((r) => r.key === RESSOURCE_DU_PRESENT)?.max ?? 1;
  return {
    noms: page.map((id) => ({ id, name: nom.get(id) ?? "Nom effacé du wiki" })),
    places: placesDeLaPage(p.ctx.sheet.abilities.cha.mod),
    disponible: (etat.resources[RESSOURCE_DU_PRESENT] ?? 0) < max,
    candidats: persos.filter((id) => !page.includes(id)).map((id) => ({ id, name: nom.get(id) ?? id })),
  };
}

/**
 * V4-138 — inscrire un nom (un personnage de la partie) ou l'effacer. Le
 * moteur revérifie le Présent, la place et la partie. Coût : les personnages
 * de la partie (pour une inscription), une écriture du bloc du personnage.
 */
export async function changerPageDesNoms(
  supabase: TypedClient,
  p: { ctx: CharacterActionContext; campaignId: string; geste: "inscrire" | "effacer"; entityId: string },
): Promise<{ ok: true; noms: string[] } | { ok: false; reason: ErreurPageDesNoms }> {
  if (!aLePresent(p.ctx)) return { ok: false, reason: "feature_not_owned" };
  const page = pageDesNoms(p.ctx.characterData.choices);
  let suite: string[];
  if (p.geste === "effacer") suite = page.filter((id) => id !== p.entityId);
  else {
    const persos = (await listCampaignCharacters(supabase, p.campaignId)).map((c) => c.entity_id);
    if (!persos.includes(p.entityId)) return { ok: false, reason: "not_in_campaign" };
    const r = inscrireSurLaPage(page, p.entityId, placesDeLaPage(p.ctx.sheet.abilities.cha.mod));
    if (!r.ok) return { ok: false, reason: r.raison };
    suite = r.page;
  }
  const row = p.ctx.characterBlockRow;
  const ecrit = await updateBlockWithVersionCheck(supabase, {
    id: row.id,
    expectedVersion: row.version,
    display: row.display,
    data: { ...p.ctx.characterData, choices: { ...p.ctx.characterData.choices, [CHOIX_PAGE_DES_NOMS]: suite } } as unknown as Json,
    visibilityLevel: row.visibility_level,
    visibilityScopeId: row.visibility_scope_id,
  });
  if (ecrit === null) return { ok: false, reason: "version_conflict" };
  return { ok: true, noms: suite };
}

/**
 * V4-138 — la page des noms en solo, par la phrase (« j'inscris le nom de
 * Brann dans mon grimoire »). Rien n'est lu pour une autre phrase ni sans le
 * Présent. Le fait dit ce qui a été écrit, ou pourquoi rien ne l'a été.
 */
export async function pageDesNomsSolo(
  supabase: TypedClient,
  p: { ctx: CharacterActionContext; campaignId: string; text: string; callerId?: string },
): Promise<{ fait: string; geste?: NonNullable<Awaited<ReturnType<typeof depenserGesteSolo>>> } | null> {
  if (!/\bnoms?\b/i.test(p.text) || !aLePresent(p.ctx)) return null;
  const page = await lirePageDesNoms(supabase, p);
  if (!page) return null;
  const nommables = [...page.noms, ...page.candidats, { id: p.ctx.entityId, name: p.ctx.entityName }];
  const geste = gesteDeLaPage(p.text, nommables, p.ctx.entityId);
  if (!geste) return null;
  const qui = nommables.find((n) => n.id === geste.id)?.name ?? "Ce nom";
  // En combat, écrire son nom prend une action à qui l'écrit, effacer un nom l'action Magie de l'occultiste.
  // Le tour solo ne joue que le personnage : un autre que lui écrit le sien hors du combat.
  let paye: NonNullable<Awaited<ReturnType<typeof depenserGesteSolo>>> | undefined;
  if (await lireTourDuPj(supabase, { campaignId: p.campaignId, entityId: p.ctx.entityId })) {
    if (geste.geste === "inscrire" && geste.id !== p.ctx.entityId) return { fait: `Écrire son nom sur la page prend une action à ${qui} : pas en plein combat, mais une fois le calme revenu.` };
    const g = await depenserGesteSolo(supabase, { campaignId: p.campaignId, entityId: p.ctx.entityId, cout: { kind: geste.geste === "effacer" ? "magic" : "action" }, attacksPerAction: p.ctx.sheet.attacksPerAction, ...(p.callerId ? { callerId: p.callerId } : {}) });
    if (g?.interdit) return { fait: `${p.ctx.entityName} ne peut pas toucher la page : ${g.interdit}.` };
    if (g?.over) return { fait: `${p.ctx.entityName} n'a plus d'action ce tour pour la page des noms.` };
    if (g) paye = g;
  }
  const r = await changerPageDesNoms(supabase, { ctx: p.ctx, campaignId: p.campaignId, geste: geste.geste, entityId: geste.id });
  if (!r.ok) {
    const pourquoi: Record<ErreurPageDesNoms, string> = {
      feature_not_owned: "le Présent des sauveurs manque",
      deja_inscrit: `${qui} y est déjà`,
      page_pleine: `la page est pleine (${page.places} nom${page.places > 1 ? "s" : ""})`,
      not_in_campaign: `${qui} ne fait pas partie de l'aventure`,
      version_conflict: "la fiche a changé entre-temps",
    };
    return { fait: `Rien n'est écrit sur la page des noms : ${pourquoi[r.reason]}.` };
  }
  return {
    ...(paye ? { geste: paye } : {}),
    fait:
      geste.geste === "inscrire"
        ? `${qui} écrit son nom sur la page du Codex des Ombres de ${p.ctx.entityName} (${r.noms.length} sur ${page.places}) : s'il tombe à 0 point de vie sans être tué, il restera à 1, une fois jusqu'au prochain repos long de ${p.ctx.entityName}.`
        : `${p.ctx.entityName} efface le nom de ${qui} de la page du Codex des Ombres.`,
  };
}
