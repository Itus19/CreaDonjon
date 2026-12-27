import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import type { AnnonceDeDeplacement } from "@/src/core/rules/annonceDeDeplacement";
import { activationDemandee, optionsAuJet, type SortDuJet } from "@/src/core/rules/optionsAuJet";
import { choixParRegle } from "@/src/core/rules/sheet";
import type { RollGesture, RollOptionRoll } from "@/src/core/schemas/rule-blocks/rollOptions";
import type { CharacterActionContext } from "@/src/server/services/characterActions";
import { activateFeature } from "@/src/server/services/featureActivation";

type TypedClient = SupabaseClient<Database>;

/** Une option cochée dans l'outil de dés : la fiche qui la porte, et son identifiant dans cette fiche. */
export interface OptionCochee {
  rule: string;
  option: string;
}

/** Joue les options cochées d'un jet ; rend ce qui s'est passé, refus compris (le jet part quand même). */
export type JouerLesOptions = (
  ctx: CharacterActionContext,
  p: { cochees: readonly OptionCochee[]; rolls: readonly RollOptionRoll[]; sort?: SortDuJet; gestesPris?: readonly RollGesture[]; cibleParticipantId: string }
) => Promise<{ faits: string[]; annonces: AnnonceDeDeplacement[]; joue: boolean }>;

/** Pourquoi une option ne se joue pas, pour les refus les plus courants ; les autres gardent leur code. */
const RAISONS: Readonly<Record<string, string>> = {
  not_enough_resource: "plus d'usage",
  limit_reached: "déjà pris",
  requires_not_met: "la condition n'est pas remplie",
  no_target: "sans cible permise",
  invalid_target: "cette cible ne convient pas",
};

/**
 * V4-211 (brique A14, ADR 0190) — les options au jet qui jouent une activation de leur fiche (une règle maison
 * n'a besoin d'aucun code). L'option se relit sur la fiche du personnage, jamais sur la demande : le serveur
 * vérifie qu'il la porte, que son choix est fait, et qu'elle vaut pour ce jet ; `activateFeature` vérifie le
 * reste (coût, limites, cible). Une fermeture passée par les routes : `resolveTargetedRoll` ne peut importer
 * les activations (cycle), et rien n'est lu tant qu'aucune option n'est cochée.
 */
export function optionsAuJetALaTable(supabase: TypedClient, p: { campaignId: string; callerId: string; callerIsGm: boolean; locale: Locale }): JouerLesOptions {
  return async (ctx, demande) => {
    const options = optionsAuJet(ctx.sheet.features, choixParRegle(ctx.characterData.choices, ctx.sheet.features));
    const faits: string[] = [];
    const annonces: AnnonceDeDeplacement[] = [];
    let joue = false;
    for (const c of demande.cochees) {
      const trouvee = activationDemandee({ options, rule: c.rule, option: c.option, rolls: demande.rolls, ...(demande.sort ? { sort: demande.sort } : {}), gestesPris: demande.gestesPris ?? [] });
      if (!trouvee) {
        faits.push("Une option cochée ne vaut pas pour ce jet : elle n'est pas jouée.");
        continue;
      }
      const nom = trouvee.label[p.locale] ?? trouvee.label.fr ?? c.option;
      const activation = ctx.sheet.features.find((f) => f.key === c.rule)?.activation?.activations.find((a) => a.id === trouvee.activation);
      if (activation?.targets.kind === "area" || activation?.targets.kind === "point") {
        faits.push(`${nom} se place sur le plan : à jouer depuis l'onglet Actions.`);
        continue;
      }
      const r = await activateFeature(supabase, {
        entityId: ctx.entityId,
        campaignId: p.campaignId,
        ruleKey: trouvee.rule,
        activationId: trouvee.activation,
        variantId: null,
        targetParticipantIds: activation?.targets.kind === "self" ? [] : [demande.cibleParticipantId],
        callerId: p.callerId,
        callerIsGm: p.callerIsGm,
        locale: p.locale,
      });
      if (!r.ok) {
        faits.push(`${nom} impossible (${RAISONS[r.reason] ?? r.reason}).`);
        continue;
      }
      joue = true;
      faits.push(`${nom}${r.changes.length > 0 ? ` : ${r.changes.join(" ")}` : "."}`);
      annonces.push(...(r.annonces ?? []));
    }
    return { faits, annonces, joue };
  };
}
