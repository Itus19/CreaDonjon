import "server-only";
import { epuisementDesEtats, malusDEpuisement } from "@/src/core/rules/epuisement";
import { memoireMagique } from "@/src/core/rules/faveursEpiques";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Ability } from "@/src/core/rules/abilities";
import { annulationParSauvegarde } from "@/src/core/rules/reactionsAuxEvenements";
import { slotLevelsAvailable } from "@/src/core/rules/spellCast";
import { zStatblockBlockData } from "@/src/core/schemas/blocks/statblock";
import { listBlocksByTypeForEntities } from "@/src/server/repos/blocks";
import type { CombatParticipantRow } from "@/src/server/repos/combats";
import type { CharacterActionContext } from "@/src/server/services/characterActions";
import { bonusDeFicheAllegee } from "@/src/server/services/npcSpellCasting";
import { applyRuntimeStateChange, getEntityRuntimeState } from "@/src/server/services/runtimeState";
import { loadSpellActivations } from "@/src/server/services/spellActivations";
import { getOrOpenSessionForCampaign } from "@/src/server/services/sessions";
import { serverRng } from "@/src/server/services/rng";

type TypedClient = SupabaseClient<Database>;

/**
 * V4-109, partagé par V4-127 — le Contresort d'un personnage contre le sort d'un PNJ, en solo comme à
 * la table : la réaction est dépensée par l'appelant ; ici l'emplacement, puis la sauvegarde du PNJ.
 */
/** Contresort du personnage : l'emplacement le plus bas libre, puis la sauvegarde du PNJ contre son DD de sorts. */
export async function contrerLeSortDUnPnj(
  supabase: TypedClient,
  p: {
    ctx: CharacterActionContext;
    campaignId: string;
    callerId: string;
    regle: string;
    label: string;
    pnj: CombatParticipantRow;
    sortNom: string;
    /** V4-127 : le bonus de sauvegarde du PNJ déjà connu (une fiche de monstre du catalogue, à la table) ; absent : lu dans sa fiche du wiki. */
    bonusDuPnj?: (ability: Ability) => number;
  },
): Promise<{ annule: boolean; faits: string[] }> {
  const etat = await getEntityRuntimeState(supabase, p.ctx.entityId, p.campaignId);
  const sorts = await loadSpellActivations(supabase, p.ctx);
  const activation = sorts[p.regle]?.activations.find((a) => a.trigger?.on === "event");
  const op = activation?.event_operations?.find((o) => o.op === "cancel");
  const niveau = activation?.cost.slot?.level ?? 3;
  const [emplacement] = slotLevelsAvailable({
    spellLevel: niveau,
    slots: p.ctx.sheet.spellcasting?.slots ?? {},
    used: etat.spell_slots_used,
    pact: p.ctx.sheet.spellcasting?.pactSlots ?? null,
    pactUsed: etat.pact_slots_used,
  });
  if (!activation || !op || op.op !== "cancel" || !emplacement)
    return {
      annule: false,
      faits: [`${p.ctx.entityName} ne peut plus lancer ${p.label} (plus d'emplacement).`],
    };
  // V4-133 — Mémoire magique : 1d4 du serveur ; égal au niveau de l'emplacement, il n'est pas dépensé.
  const souvenir = memoireMagique(p.ctx.characterData.choices, emplacement.level, serverRng);
  if (!souvenir?.gratuit) await applyRuntimeStateChange(supabase, {
    entityId: p.ctx.entityId,
    campaignId: p.campaignId,
    patch:
      emplacement.pool === "pact"
        ? { pact_slots_used: etat.pact_slots_used + 1 }
        : {
            spell_slots_used: {
              ...etat.spell_slots_used,
              [String(emplacement.level)]: (etat.spell_slots_used[String(emplacement.level)] ?? 0) + 1,
            },
          },
    note: `${p.label} : emplacement de niveau ${emplacement.level}`,
    sessionId: await getOrOpenSessionForCampaign(supabase, p.campaignId),
    actor: "player",
    actorUserId: p.callerId,
  });
  const dd = p.ctx.sheet.spellcasting?.saveDc ?? 10;
  const caracteristique = (op.save?.ability ?? "con") as Ability;
  let bonus = p.bonusDuPnj ? p.bonusDuPnj(caracteristique) : 0;
  if (!p.bonusDuPnj && p.pnj.entity_id) {
    const [bloc] = await listBlocksByTypeForEntities(supabase, [p.pnj.entity_id], "statblock");
    const fiche = bloc ? zStatblockBlockData.safeParse(bloc.data) : null;
    if (fiche?.success) bonus = bonusDeFicheAllegee(fiche.data)(caracteristique) + malusDEpuisement(epuisementDesEtats(p.pnj.conditions as readonly unknown[] | null));
  }
  const d20 = serverRng.nextInt(20) + 1;
  const issue = annulationParSauvegarde(op, { dc: dd, d20, bonus });
  const jet = issue.jet ? ` : sauvegarde de Constitution de ${p.pnj.label} ${issue.jet.total} (dé : ${d20}) contre DD ${dd}, ${issue.annule ? "échec" : "réussite"}` : "";
  return {
    annule: issue.annule,
    faits: [...(souvenir ? [souvenir.fait] : []), `${p.ctx.entityName} lance ${p.label} (emplacement de niveau ${emplacement.level})${jet}. ${issue.annule ? `${p.sortNom} se dissipe sans effet.` : `${p.sortNom} passe.`}`],
  };
}
