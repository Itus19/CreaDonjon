import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import { changerFormesConnues, CHOIX_FORMES_CONNUES, natureDeForme, paliersAvecLaFiche, voleSelonLaFiche, type RefusDeFormesConnues } from "@/src/core/rules/druide";
import { withoutRefresh } from "@/src/core/rules/choiceRefresh";
import { zStatBlockBlockData } from "@/src/core/schemas/rule-blocks/blocks";
import type { CharacterActionContext } from "@/src/server/services/characterActions";
import { listSummonForms, resolveEntryBlocksInRuleset } from "@/src/server/services/rules";
import { resolveRuleNames } from "@/src/server/services/referenceChips";
import { applyRuntimeStateChange, getEntityRuntimeState } from "@/src/server/services/runtimeState";
import { getOrOpenSessionForCampaign } from "@/src/server/services/sessions";
import { expireFeatureEffects } from "@/src/server/services/effectExpiry";
import { updateBlockWithVersionCheck } from "@/src/server/repos/blocks";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-167 (esquisses 1A et 2A) — la Forme sauvage à la table : la rangée des
 * formes connues sur la carte de l'aptitude, et, sous forme, les attaques de
 * la bête à la place des armes avec « Redevenir soi-même ».
 */
export interface VueFormeSauvage {
  connues: { key: string; name: string }[];
  /** Les Bêtes qu'on peut encore ajouter (FP, vol) ; lues seulement à la demande (`avecPermises`). */
  permises: { key: string; name: string }[] | null;
  max: number;
  frMax: number;
  vol: boolean;
  /** Le repos long a rouvert les formes : une forme peut être retirée (échangée). */
  retraitPermis: boolean;
  enForme: { name: string; armes: { id: string; label: string }[] } | null;
}

const niveauDruide = (ctx: CharacterActionContext) => ctx.characterData.classes.find((c) => c.class.kind === "rule" && c.class.key === "druid")?.level ?? 0;
const connuesDe = (ctx: CharacterActionContext) => ((ctx.characterData.choices[CHOIX_FORMES_CONNUES] as unknown[] | undefined) ?? []).filter((k): k is string => typeof k === "string");

/**
 * Coût (docs/QUOTAS.md) : l'état de jeu et les noms des formes connues (deux
 * lectures) ; le catalogue des Bêtes seulement quand la personne ouvre
 * « + Ajouter une forme » (`avecPermises`), comme la rangée d'Appel de familier.
 */
export async function lireFormesSauvages(
  supabase: TypedClient,
  p: { ctx: CharacterActionContext; worldId: string; campaignId: string; locale: Locale; avecPermises: boolean },
): Promise<VueFormeSauvage> {
  const niveau = niveauDruide(p.ctx);
  const palier = paliersAvecLaFiche(niveau, p.ctx.sheet.wildShapeCrMax);
  const connues = connuesDe(p.ctx);
  const [etat, noms, catalogue] = await Promise.all([
    getEntityRuntimeState(supabase, p.ctx.entityId, p.campaignId),
    connues.length > 0 ? resolveRuleNames(supabase, p.ctx.rulesetId, p.locale, connues) : Promise.resolve(new Map<string, string>()),
    p.avecPermises
      ? listSummonForms(supabase, p.worldId, { keys: [], other: { creature_type: "beast", cr_max: palier.frMax } }, p.locale, false, palier.vol ? undefined : voleSelonLaFiche)
      : Promise.resolve(null),
  ]);
  const forme = p.ctx.formeSauvage;
  return {
    connues: connues.map((k) => ({ key: k, name: noms.get(k) ?? k })),
    permises: catalogue ? (catalogue.other?.choices ?? []).filter((c) => !connues.includes(c.key)) : null,
    max: palier.connues,
    frMax: palier.frMax,
    vol: palier.vol,
    retraitPermis: etat.choices_to_refresh.includes(CHOIX_FORMES_CONNUES),
    enForme: forme ? { name: forme.name, armes: forme.armes.map((a) => ({ id: a.id, label: a.label })) } : null,
  };
}

export type ErreurFormesSauvages = RefusDeFormesConnues | "not_a_beast_sheet" | "version_conflict";

/**
 * Ajouter ou retirer une forme connue. Le moteur vérifie la Bête (FP, vol), le
 * nombre du palier, et l'échange après un repos long ; un retrait consomme
 * l'échange rouvert. Coût : la fiche de la bête ajoutée, l'état de jeu, une
 * écriture du bloc du personnage (et de l'état de jeu pour un retrait).
 */
export async function changerFormesSauvages(
  supabase: TypedClient,
  p: { ctx: CharacterActionContext; campaignId: string; ajout?: string; retrait?: string; actorUserId: string },
): Promise<{ ok: true } | { ok: false; reason: ErreurFormesSauvages }> {
  const niveau = niveauDruide(p.ctx);
  const etat = await getEntityRuntimeState(supabase, p.ctx.entityId, p.campaignId);
  let ajout: { cle: string; nature: ReturnType<typeof natureDeForme> } | undefined;
  if (p.ajout) {
    const fiche = await resolveEntryBlocksInRuleset(supabase, p.ctx.rulesetId, p.ajout);
    const stat = zStatBlockBlockData.safeParse(fiche?.blocksByType.get("stat_block"));
    if (!stat.success) return { ok: false, reason: "not_a_beast_sheet" };
    ajout = { cle: p.ajout, nature: natureDeForme(stat.data) };
  }
  const r = changerFormesConnues({
    connues: connuesDe(p.ctx),
    niveau,
    ...(ajout ? { ajout } : {}),
    ...(p.retrait ? { retrait: p.retrait } : {}),
    retraitPermis: etat.choices_to_refresh.includes(CHOIX_FORMES_CONNUES),
    ...(p.ctx.sheet.wildShapeCrMax !== undefined ? { frMax: p.ctx.sheet.wildShapeCrMax } : {}),
  });
  if (!r.ok) return r;
  const row = p.ctx.characterBlockRow;
  const ecrit = await updateBlockWithVersionCheck(supabase, {
    id: row.id,
    expectedVersion: row.version,
    display: row.display,
    data: { ...p.ctx.characterData, choices: { ...p.ctx.characterData.choices, [CHOIX_FORMES_CONNUES]: r.connues } } as unknown as Json,
    visibilityLevel: row.visibility_level,
    visibilityScopeId: row.visibility_scope_id,
  });
  if (ecrit === null) return { ok: false, reason: "version_conflict" };
  if (p.retrait) {
    await applyRuntimeStateChange(supabase, {
      entityId: p.ctx.entityId,
      campaignId: p.campaignId,
      patch: { choices_to_refresh: withoutRefresh(etat.choices_to_refresh, CHOIX_FORMES_CONNUES) },
      note: "Forme sauvage : une forme connue échangée",
      sessionId: await getOrOpenSessionForCampaign(supabase, p.campaignId),
      actor: "player",
      actorUserId: p.actorUserId,
    });
  }
  return { ok: true };
}

/** « Redevenir soi-même » : la fin de l'effet de forme (l'action Bonus se compte à la table, comme la Rage). */
export async function redevenirSoiMeme(
  supabase: TypedClient,
  p: { ctx: CharacterActionContext; campaignId: string; callerId: string; callerIsGm: boolean },
): Promise<boolean> {
  const forme = p.ctx.formeSauvage;
  if (!forme) return false;
  await expireFeatureEffects(supabase, {
    campaignId: p.campaignId,
    events: [{ kind: "dismissed", by: p.ctx.entityId, effectInstanceId: forme.effectInstanceId }],
    callerId: p.callerId,
    callerIsGm: p.callerIsGm,
    onlyBearer: p.ctx.entityId,
    ownEntityId: p.ctx.entityId,
  });
  return true;
}
