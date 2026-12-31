import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { SeededRng } from "@/src/core/dice/rng";
import { composeCharacterName } from "@/src/core/rules/characterName";
import { affairesDeNaissance, blocDeNaissance, competencesEnVue, tirerNaissance, type EspeceANaitre, type PersonnageNe } from "@/src/core/rules/personnageNe";
import { equiperDepart, graineDuTirage } from "@/src/core/rules/personnageTire";
import type { ReglagesDeNaissance } from "@/src/core/rules/reglagesDeNaissance";
import { remplirChoixOuverts, remplirChoixRestants } from "@/src/core/rules/remplirChoix";
import { createCharacterFromWizard } from "@/src/server/services/characterCreator";
import { resolveCharacterActionContext } from "@/src/server/services/characterActions";
import type { JeuDuRuleset } from "@/src/server/services/competencesDuRuleset";
import { especesDuRuleset } from "@/src/server/services/longevites";
import type { CartePersonnageTire } from "@/src/server/services/personnagesTires";
import { assembleResolvedRuleset, readSpellMeta, resolveEquipmentData } from "@/src/server/services/resolvedRuleset";
import { listRuleEntriesForWorld } from "@/src/server/services/rules";
import { applyRuntimeStateChange } from "@/src/server/services/runtimeState";
import type { Locale } from "@/src/i18n/request";

type TypedClient = SupabaseClient<Database>;

/**
 * V5-52 — les personnages tirés au sort d'une partie sans classes : un par
 * origine du ruleset. Même contrat que `personnagesTires.ts`, qui y mène : le
 * navigateur ne donne que la clé et le compteur, le serveur refait le tirage.
 *
 * Coût (docs/QUOTAS.md) : les espèces du ruleset (une dizaine de lectures) par
 * affichage ; à la création, trois écritures de plus que l'assistant (la fiche
 * naît avec ses heures, et ses points de vie en dépendent).
 */
interface Regles {
  rulesetId: string;
  jeu: JeuDuRuleset;
  graine: number;
  /** V5-37 : ce que la partie fixe à la création. */
  reglages: ReglagesDeNaissance;
}

async function especes(supabase: TypedClient, { rulesetId, jeu }: Regles): Promise<EspeceANaitre[]> {
  return (await especesDuRuleset(supabase, rulesetId)).map((e) => ({ key: e.key, label: e.name, adulte: e.adult, gifts: jeu.donsDesEspeces[e.key] ?? [] }));
}

function carte(jeu: JeuDuRuleset, connues: readonly EspeceANaitre[], p: PersonnageNe): Omit<CartePersonnageTire, "foi"> {
  return {
    classKey: p.origine,
    compteur: p.compteur,
    nom: composeCharacterName(p.givenName, p.familyName),
    classeLabel: jeu.origines.find((o) => o.key === p.origine)?.name ?? p.origine,
    especeLabel: connues.find((e) => e.key === p.especeKey)?.label ?? null,
    historiqueLabel: null,
    caracteristiques: null,
    sansClasse: { age: p.age, competences: competencesEnVue(jeu, p) },
    description: p.description,
  };
}

/** Une carte par origine, dans l'ordre de leur nom ; avec `tirage`, celle-là seule. */
export async function cartesDeNaissance(supabase: TypedClient, regles: Regles, tirage?: { origine: string; compteur: number }): Promise<Omit<CartePersonnageTire, "foi">[]> {
  const { jeu, graine, reglages } = regles;
  const voulues = tirage ? [tirage] : jeu.origines.map((o) => ({ origine: o.key, compteur: 0 }));
  const connues = await especes(supabase, regles);
  return voulues.flatMap(({ origine, compteur }) => {
    const p = tirerNaissance(jeu, connues, graine, origine, compteur, reglages);
    return p ? [carte(jeu, connues, p)] : [];
  });
}

/** Crée l'entité tirée, la réclame, et lui donne les heures que sa vie lui a apprises. */
export async function creerPersonnageNe(
  supabase: TypedClient,
  ctx: { worldId: string; worldSlug: string; campaignId: string; locale: Locale; userId: string },
  regles: Regles,
  tirage: { origine: string; compteur: number; foi: string | null },
): Promise<{ ok: true; entityId: string } | { ok: false; reason: "inconnue" }> {
  const { rulesetId, jeu, graine, reglages } = regles;
  const p = tirerNaissance(jeu, await especes(supabase, regles), graine, tirage.origine, tirage.compteur, reglages);
  if (!p) return { ok: false, reason: "inconnue" };
  const character = blocDeNaissance(p);
  const affaires = affairesDeNaissance(jeu, p);
  const cles = affaires.items.flatMap((i) => ("ref" in i && i.ref.kind === "rule" ? [i.ref.key] : []));

  const sorts = ((await listRuleEntriesForWorld(supabase, ctx.worldSlug, ctx.locale)) ?? []).filter((e) => e.entryType === "spell").map((e) => e.key);
  const [assemble, equipement, metaSorts] = await Promise.all([
    assembleResolvedRuleset(
      supabase,
      rulesetId,
      { ...(p.especeKey ? { species: p.especeKey } : {}), classes: [], choices: {}, heures: p.ne.practice.hours, dons: p.ne.gifts },
      ctx.locale,
    ),
    resolveEquipmentData(supabase, rulesetId, cles),
    readSpellMeta(supabase, rulesetId, sorts),
  ]);

  // Ce que l'espèce laisse choisir (une langue, un trait), rempli par le moteur comme pour les règles à classes.
  const rng = new SeededRng(graineDuTirage(graine, `${tirage.origine}:choix`, tirage.compteur));
  const restants = remplirChoixRestants(rng, assemble.remainingChoices, {}, assemble.proficiencies.map((g) => g.key));
  const choices = remplirChoixOuverts(
    rng,
    { sources: assemble.choiceSources, choices: restants, presets: assemble.choicePresets, characterLevel: 1, classLevels: {}, feats: assemble.featCatalog },
    { spells: metaSorts },
  );

  // Un objet que ces règles n'ont pas ne se porte pas : il quitte le sac.
  const connu = (key: string) => key in equipement.armor || key in equipement.weapon;
  const sac = { ...affaires, items: affaires.items.filter((i) => !("ref" in i && i.ref.kind === "rule") || connu(i.ref.key)) };
  const cree = await createCharacterFromWizard(supabase, {
    worldId: ctx.worldId,
    createdBy: ctx.userId,
    name: composeCharacterName(p.givenName, p.familyName),
    character: { ...character, choices },
    inventory: equiperDepart(sac, (key) => (equipement.armor[key] ? "armor" : equipement.weapon[key] ? "main" : null)),
    spellcasting: undefined,
    claimInCampaignId: ctx.campaignId,
    description: [{ text: p.description, concealedDc: null }],
    faith: tirage.foi ?? undefined,
  });

  // Les heures d'abord : les points de vie se lisent sur la Vigueur qu'elles donnent.
  const etat = { entityId: cree.id, campaignId: ctx.campaignId, actor: "system" as const };
  await applyRuntimeStateChange(supabase, { ...etat, patch: { practice: p.ne.practice }, note: "Les heures d'avant la partie" });
  const fiche = await resolveCharacterActionContext(supabase, cree.id, ctx.campaignId, ctx.locale);
  if (!fiche) throw new Error("La fiche tout juste créée ne se relit pas : ses points de vie restent à zéro.");
  await applyRuntimeStateChange(supabase, { ...etat, patch: { hp: { current: fiche.sheet.hitPoints.max, temp: 0 }, hit_dice: fiche.hitDiceTotals }, note: "Initialisation de l'etat de jeu" });
  return { ok: true, entityId: cree.id };
}
