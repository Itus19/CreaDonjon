import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import { INTERVENTION_DIVINE, INTERVENTION_DIVINE_SUPREME, NIVEAU_MAX_INTERVENTION, RESSOURCE_INTERVENTION, SOUHAIT } from "@/src/core/rules/clerc";
import type { CharacterActionContext } from "@/src/server/services/characterActions";
import { getEntityRuntimeState } from "@/src/server/services/runtimeState";
import { zEffectsBlockData, zSpellCastingBlockData } from "@/src/core/schemas/rule-blocks/blocks";
import { cleParCote } from "@/lib/supabase/cote";
import { epoqueDesRegles } from "@/src/server/repos/epoqueDesRegles";
import { spellGenre } from "@/src/core/rules/spellCast";
import { listEntriesInRulesetChain, resolveEntryBlocksInRulesetBatch } from "@/src/server/services/rules";

type TypedClient = SupabaseClient<Database>;

/** Un sort que l'Intervention divine peut lancer : sa fiche lue une fois. */
export interface SortDIntervention {
  key: string;
  label: string;
  casting: ReturnType<typeof zSpellCastingBlockData.parse>;
  effects: ReturnType<typeof zEffectsBlockData.parse> | undefined;
}

/**
 * V4-171 — les sorts de la liste du clerc que l'Intervention divine peut
 * lancer, préparés ou non : du 1er au 5e niveau, pas une réaction, plus
 * Souhait (Intervention divine suprême). Le solo les ajoute à la barre d'un
 * clerc qui a encore son Intervention ; la table les propose au toucher.
 *
 * Coût (docs/QUOTAS.md) : la liste des fiches de la chaîne et les blocs de
 * tous les sorts, une fois par ruleset et par langue toutes les cinq minutes
 * (en mémoire du serveur, comme `definitionsDEtats.ts`) ; rien pour qui n'a
 * pas l'aptitude.
 */
const DUREE_MS = 5 * 60 * 1000;
const memoire = new Map<string, { expire: number; epoque: number; valeur: Promise<SortDIntervention[]> }>();

export function sortsDIntervention(supabase: TypedClient, rulesetId: string, locale: Locale): Promise<SortDIntervention[]> {
  const cle = cleParCote(supabase, `${rulesetId}:${locale}`);
  const connu = memoire.get(cle);
  if (connu && connu.expire > Date.now() && connu.epoque === epoqueDesRegles()) return connu.valeur;
  const valeur = lire(supabase, rulesetId, locale);
  memoire.set(cle, { expire: Date.now() + DUREE_MS, epoque: epoqueDesRegles(), valeur });
  // Une lecture en échec n'est pas gardée ; l'erreur atteint toujours l'appelant.
  valeur.then(undefined, () => memoire.delete(cle));
  return valeur;
}

async function lire(supabase: TypedClient, rulesetId: string, locale: Locale): Promise<SortDIntervention[]> {
  const sorts = (await listEntriesInRulesetChain(supabase, rulesetId, locale)).filter((e) => e.entryType === "spell");
  const blocs = await resolveEntryBlocksInRulesetBatch(supabase, rulesetId, sorts.map((s) => s.key));
  return sorts.flatMap((s) => {
    const b = blocs.get(s.key);
    const casting = zSpellCastingBlockData.safeParse(b?.blocksByType.get("spell_casting"));
    if (!casting.success) return [];
    // Souhait n'est pas sur la liste du clerc : l'Intervention divine suprême le permet quand même.
    const permis = s.key === SOUHAIT || (casting.data.classes.includes("cleric") && casting.data.level >= 1 && casting.data.level <= NIVEAU_MAX_INTERVENTION && casting.data.casting_time.unit !== "reaction");
    if (!permis) return [];
    const effects = zEffectsBlockData.safeParse(b?.blocksByType.get("effects"));
    return [{ key: s.key, label: s.name, casting: casting.data, effects: effects.success ? effects.data : undefined }];
  });
}

export interface SortDInterventionALaTable {
  key: string;
  label: string;
  level: number;
  genre: "spell_attack" | "spell_save" | "heal" | "spell_effect";
  area?: ReturnType<typeof zSpellCastingBlockData.parse>["area"];
}

/**
 * V4-171 (esquisse 3A) — la rangée « Intervention divine » de la table : les
 * sorts permis à ce clerc (Souhait au niveau 20), triés par niveau puis nom ;
 * vide sans l'aptitude ou quand l'Intervention est dépensée. Coût : son état
 * de jeu, puis la liste en mémoire (`sortsDIntervention`).
 */
export async function sortsDInterventionDuClerc(
  supabase: TypedClient,
  p: { ctx: CharacterActionContext; campaignId: string; locale: Locale },
): Promise<{ disponible: boolean; sorts: SortDInterventionALaTable[] }> {
  if (!p.ctx.sheet.features.some((f) => f.key === INTERVENTION_DIVINE)) return { disponible: false, sorts: [] };
  const etat = await getEntityRuntimeState(supabase, p.ctx.entityId, p.campaignId);
  if ((etat.resources[RESSOURCE_INTERVENTION] ?? 0) >= 1) return { disponible: false, sorts: [] };
  const supreme = p.ctx.sheet.features.some((f) => f.key === INTERVENTION_DIVINE_SUPREME);
  const sorts = (await sortsDIntervention(supabase, p.ctx.rulesetId, p.locale))
    .filter((s) => s.key !== SOUHAIT || supreme)
    .flatMap((s): SortDInterventionALaTable[] => {
      // Le bouton de la table selon ce que le moteur sait jouer (même critère que `classerSort`) ; un sort laissé au récit n'en a pas.
      const g = spellGenre(s.effects);
      const genre = g === "attack" ? "spell_attack" : g === "save" ? "spell_save" : g === "heal" ? "heal" : g === "threshold" ? "spell_effect" : null;
      return genre ? [{ key: s.key, label: s.label, level: s.casting.level, genre, ...(s.casting.area ? { area: s.casting.area } : {}) }] : [];
    })
    .sort((a, b) => a.level - b.level || a.label.localeCompare(b.label, p.locale));
  return { disponible: true, sorts };
}
