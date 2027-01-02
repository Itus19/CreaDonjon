import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Json } from "@/src/types/database";
import type { Database } from "@/src/types/database";
import type { Locale } from "@/src/i18n/request";
import { composer, type Composition, type RefusDeComposer, type SortCompose } from "@/src/core/rules/composer";
import { cleDeRecette, ddDuCout, heuresPourApprendre, minutesDeRecherche, prixDuSort } from "@/src/core/rules/recettes";
import { ORIGINE_PRIERE } from "@/src/core/rules/castableSpells";
import { renfortDuLieu } from "@/src/core/rules/lieuxDeMagie";
import { RECETTES_FR } from "@/src/i18n/recettesFr";
import { rulesetOuvertA } from "@/src/server/repos/rules";
import { listCombatsForCampaign } from "@/src/server/repos/combats";
import { createBlockWithData, updateBlockContent } from "@/src/server/services/blocks";
import { getOrInitializeRuntimeState, resolveCharacterActionContext, type CharacterActionContext } from "@/src/server/services/characterActions";
import { surPlace } from "@/src/server/services/lieuxDeMagie";
import { MOTEUR_DES_AFFLICTIONS } from "@/src/server/services/afflictions";
import { jetDeMagie, pratiquerLaMagie, reserveDeMagie, subirLeContrecoup } from "@/src/server/services/magieDuMonde";
import { importRulesetEntries } from "@/src/server/services/rules";
import { applyRuntimeStateChange } from "@/src/server/services/runtimeState";

type TypedClient = SupabaseClient<Database>;

/**
 * V5-32 (`specs/regles-sans-classes.md` §7.5) — découvrir un sort : une
 * composition qui réussit une fois devient une fiche de sort du ruleset de la
 * partie (copie par monde, ADR 0106), au nom de qui l'a trouvée, et se lance
 * ensuite sans jet. L'essai ne produit pas l'effet du sort : il l'apprend.
 *
 * Coût (docs/QUOTAS.md) : la fiche et son état, le combat en cours, le
 * ruleset ; un ou deux jets au journal ; réussi, la fiche du sort (quatre
 * écritures) et le bloc d'incantation ; raté, le contrecoup.
 */

export type RefusDeDecouverte =
  | { raison: "introuvable" | "magie_des_regles" | "en_combat" | "regles_fermees" }
  | { raison: "composition"; refus: RefusDeComposer }
  | { raison: "trop_haut"; de: number }
  | { raison: "sans_points"; points: number; reste: number };

export type Decouverte = { ok: true; trouve: boolean; faits: string[]; cout: number; /** Le temps que l'essai a pris. */ minutes: number; sort?: { key: string; nom: string }; melange?: { key: string; name: string } } | { ok: false; refus: RefusDeDecouverte };

const non = (refus: RefusDeDecouverte): Decouverte => ({ ok: false, refus });

/** Inscrire un sort parmi ceux que la personne sait lancer ; sans effet s'il y est déjà. */
export async function savoirLeSort(supabase: TypedClient, ctx: CharacterActionContext, cle: string, userId: string): Promise<boolean> {
  const bloc = ctx.spellcastingBlockRow;
  // V5-34 : les prières qu'un dieu prête ne s'inscrivent jamais sur la page.
  const avant = ctx.spellcastingData ? { ...ctx.spellcastingData, known: ctx.spellcastingData.known.filter((k) => k.origin !== ORIGINE_PRIERE) } : { __v: 1 as const, sources: [], known: [], prepared: [], slot_override: null };
  if (avant.known.some((k) => k.ref.kind === "rule" && k.ref.key === cle)) return true;
  const data = { ...avant, known: [...avant.known, { ref: { kind: "rule" as const, key: cle }, origin: "recipe" }] };
  const ecrit = bloc
    ? await updateBlockContent(supabase, { id: bloc.id, expectedVersion: bloc.version, display: bloc.display as Json, data, visibilityLevel: bloc.visibility_level, visibilityScopeId: bloc.visibility_scope_id, changedBy: userId })
    : await createBlockWithData(supabase, { entityId: ctx.entityId, blockType: "spellcasting", label: "Incantation", visibilityLevel: "public", visibilityScopeId: null, createdBy: userId, data });
  if (!ecrit.ok) console.error("Sort appris mais non inscrit sur la fiche", ctx.entityId, cle);
  return ecrit.ok;
}

/** Écrire un sort neuf dans le ruleset de la partie ; rend sa clé. */
export async function ecrireLeSort(supabase: TypedClient, ctx: Pick<CharacterActionContext, "rulesetId" | "entityName">, nom: string, sort: SortCompose, origine: string): Promise<string> {
  const { recipe, ...reste } = sort.casting;
  const ecrit = await importRulesetEntries(supabase, {
    rulesetId: ctx.rulesetId,
    entries: [{
      name: nom,
      entry_type: "spell",
      blocks: [
        { block_type: "spell_casting", data: { ...reste, recipe: { ...recipe, found_by: ctx.entityName } } },
        { block_type: "effects", data: sort.effects },
        { block_type: "description", data: { segments: [{ text: origine }] } },
      ],
    }],
  });
  const cle = ecrit.imported[0]?.entryKey;
  if (!cle) throw new Error(`Sort découvert mais non écrit : ${ecrit.errors[0]?.message ?? "raison inconnue"}`);
  return cle;
}

export async function decouvrirUnSort(supabase: TypedClient, p: { entityId: string; campaignId: string; callerId: string; locale: Locale; composition: Composition; nom: string }): Promise<Decouverte> {
  const lu = await resolveCharacterActionContext(supabase, p.entityId, p.campaignId, p.locale);
  if (!lu) return non({ raison: "introuvable" });
  const ctx = await surPlace(supabase, lu, { campaignId: p.campaignId });
  if (!ctx.competences?.magie) return non({ raison: "magie_des_regles" });
  const { catalogue, lecteur } = ctx.competences;

  // Tout ce qui se refuse se refuse avant le moindre dé, et ne coûte rien.
  const compose = composer(catalogue, p.composition, p.nom);
  if (!compose.ok) return non({ raison: "composition", refus: compose.refus });
  const { sort } = compose;
  const prix = prixDuSort(catalogue, lecteur, { cle: "", casting: sort.casting }, 0, renfortDuLieu(ctx.competences.magie.lieu));
  if (prix.effort.geste === "refus") return non({ raison: "trop_haut", de: prix.effort.de });
  const [reserve, combats, ouvert] = await Promise.all([reserveDeMagie(supabase, ctx), listCombatsForCampaign(supabase, p.campaignId), rulesetOuvertA(supabase, ctx.rulesetId, p.callerId)]);
  // Un sort devenu gratuit pour qui le sait coûte encore ses points à qui le cherche.
  if (!reserve || reserve.reste < sort.cout) return non({ raison: "sans_points", points: sort.cout, reste: reserve?.reste ?? 0 });
  if (combats.some((c) => c.status === "running")) return non({ raison: "en_combat" });
  if (!ouvert) return non({ raison: "regles_fermees" });

  const faits: string[] = [];
  let tient = true;
  if (prix.effort.geste === "forcer") {
    const jet = await jetDeMagie(supabase, ctx, lecteur.fond("will"), prix.effort.dd, `Volonté pour forcer ${p.nom}`);
    faits.push(RECETTES_FR.force(ctx.entityName, jet.total, prix.effort.dd, jet.reussi));
    tient = jet.reussi;
  }
  const arcanes = tient ? await jetDeMagie(supabase, ctx, lecteur.test("arcana"), ddDuCout(sort.cout), `Arcanes pour découvrir ${p.nom}`) : null;
  if (arcanes) faits.push(RECETTES_FR.decouverte(ctx.entityName, p.nom, arcanes.total, ddDuCout(sort.cout), arcanes.reussi));
  const trouve = arcanes?.reussi === true;

  // La fiche s'écrit avant la dépense : si la base la refuse, la personne garde ses points.
  let cle: string | null = null;
  if (trouve) {
    cle = await ecrireLeSort(supabase, ctx, p.nom, sort, RECETTES_FR.auteur(ctx.entityName));
    await savoirLeSort(supabase, ctx, cle, p.callerId);
  }

  const { state } = await getOrInitializeRuntimeState(supabase, ctx, { persist: true });
  const pratique = state.practice ?? { hours: {} };
  const melanges = sort.melange && !(pratique.mixes ?? []).includes(sort.melange.key) ? [...(pratique.mixes ?? []), sort.melange.key] : null;
  await applyRuntimeStateChange(supabase, {
    entityId: ctx.entityId,
    campaignId: p.campaignId,
    patch: {
      resources: { [reserve.key]: reserve.depenses + sort.cout },
      // Qui l'a trouvé le sait comme si on le lui avait appris : l'affiner part de là.
      ...(melanges || cle ? { practice: { ...pratique, ...(melanges ? { mixes: melanges } : {}), ...(cle ? { hours: { ...pratique.hours, [cleDeRecette(cle)]: heuresPourApprendre(sort.cout) } } : {}) } } : {}),
    },
    note: `Recherche d'un sort : ${p.nom}, ${sort.cout} point(s) de magie`,
    actor: "player",
    actorUserId: p.callerId,
  });
  faits.push(RECETTES_FR.perdus(sort.cout, reserve.reste - sort.cout));
  if (!trouve) faits.push(...(await subirLeContrecoup(supabase, { ctx, campaignId: p.campaignId, callerId: p.callerId, de: prix.effort.geste === "forcer" ? prix.effort.de : 1, moteur: MOTEUR_DES_AFFLICTIONS })));
  await pratiquerLaMagie(supabase, ctx, sort.competences);
  return { ok: true, trouve, faits, cout: sort.cout, minutes: minutesDeRecherche(sort.cout), ...(cle ? { sort: { key: cle, nom: p.nom } } : {}), ...(sort.melange ? { melange: sort.melange } : {}) };
}
