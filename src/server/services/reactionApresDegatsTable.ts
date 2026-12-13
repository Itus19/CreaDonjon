import "server-only";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import { listCampaignCharacters } from "@/src/server/repos/campaigns";
import type { CombatParticipantRow, CombatRow } from "@/src/server/repos/combats";
import { resolveCharacterActionContext } from "@/src/server/services/characterActions";
import { interveneOnRoll, selfReactorPool } from "@/src/server/services/rollWindows";
import { applyResolvedEffects } from "@/src/server/services/targetedRoll";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-173 — une réaction aux dégâts subis APRÈS coup, à la table, quand les dégâts tombent sans qu'aucun jet
 * n'attende (une zone qui dure à la bascule du tour, un pas dans la zone) : Défense du chasseur supérieure.
 *
 * Les dégâts sont déjà écrits, avec ceux des autres créatures du même lot. La fenêtre s'ouvre ensuite sur ce
 * coup ; à la reprise, la réaction est jouée (sa Réaction, l'effet qui dure dans le type) et la part que sa
 * Résistance aurait retirée est rendue en PV. Écart assumé : un jet de Concentration déjà fait l'a été sur le
 * coup entier.
 *
 * Coût (QUOTAS) : rien quand aucun PJ n'est touché ; par PJ touché, les personnages de la campagne (une lecture
 * par lot) et sa fiche ; sans réaction aux dégâts dessus, rien de plus ; sinon son réservoir et une écriture si
 * la fenêtre s'ouvre.
 */
export interface DegatsSurUnPj {
  ligne: CombatParticipantRow;
  montant: number;
  type: string | null;
  quoi: string;
}

export const zResumeDegatsSubis = z.object({
  campaignId: z.string().uuid(),
  combatId: z.string().uuid(),
  entityId: z.string().uuid(),
  montant: z.number().int().min(0),
  quoi: z.string().max(200),
  callerIsGm: z.boolean(),
});

export async function fenetresApresDegatsALaTable(
  supabase: TypedClient,
  p: { campaignId: string; combat: CombatRow; coups: readonly DegatsSurUnPj[]; callerIsGm: boolean; locale: Locale },
): Promise<string[]> {
  const touches = p.coups.filter((c) => c.montant > 0 && c.ligne.entity_id !== null);
  if (touches.length === 0) return [];
  const personnages = await listCampaignCharacters(supabase, p.campaignId);
  const fenetres: string[] = [];
  for (const c of touches) {
    const pj = personnages.find((x) => x.is_pc && x.entity_id === c.ligne.entity_id);
    if (!pj || !pj.user_id) continue;
    const fiche = await resolveCharacterActionContext(supabase, pj.entity_id, p.campaignId, p.locale);
    if (!fiche?.sheet.features.some((f) => f.activation?.activations.some((a) => a.trigger?.on === "roll" && a.trigger.roll === "damage"))) continue;
    const { pool, combat } = await selfReactorPool(supabase, { campaignId: p.campaignId, entityId: pj.entity_id, userId: pj.user_id, callerIsGm: p.callerIsGm, loaded: fiche, locale: p.locale });
    const r = await interveneOnRoll(supabase, {
      callerIsGm: p.callerIsGm,
      campaignId: p.campaignId,
      combat: combat ?? p.combat,
      roll: {
        kind: "damage",
        roller: `zone:${c.ligne.id}`,
        target: pj.entity_id,
        natural: null,
        total: c.montant,
        critRange: 20,
        ac: null,
        dc: null,
        acBonus: 0,
        damage: { base: c.montant, multiplier: 1 },
        ...(c.type ? { damageType: c.type.toLowerCase() } : {}),
        fromAttack: false,
      },
      pool,
      label: `${c.ligne.label} — ${c.quoi} : ${c.montant} dégâts`,
      resume: { campaignId: p.campaignId, combatId: p.combat.id, entityId: pj.entity_id, montant: c.montant, quoi: c.quoi, callerIsGm: p.callerIsGm },
      origin: "table_damage_taken",
      locale: p.locale,
    });
    if (r.kind === "window") fenetres.push(r.windowId);
  }
  return fenetres;
}

/** La reprise : la réaction est jouée ; la part retirée par sa Résistance est rendue en PV (par l'auteur, avec ses droits). */
export async function reprendreApresDegatsALaTable(
  supabase: TypedClient,
  p: { callerId: string; totalApres: number; reprise: z.infer<typeof zResumeDegatsSubis> },
): Promise<string[]> {
  const rendus = p.reprise.montant - Math.max(0, Math.min(p.reprise.montant, p.totalApres));
  if (rendus <= 0) return [];
  await applyResolvedEffects(supabase, {
    campaignId: p.reprise.campaignId,
    callerId: p.callerId,
    actor: null,
    scene: null,
    spend: null,
    effects: [{ action: "heal", who: p.reprise.entityId, amount: rendus }],
    note: `Réaction aux dégâts (${p.reprise.quoi}) : ${rendus} PV rendus`,
    fromEventId: null,
    combatId: p.reprise.combatId,
    ...(p.reprise.callerIsGm ? { gmJournal: true } : { signedWrites: { ownEntityIds: new Set<string>() } }),
  });
  return [`${p.reprise.quoi} : ${rendus} dégâts retirés après la réaction (${p.reprise.montant - rendus} au lieu de ${p.reprise.montant}).`];
}
