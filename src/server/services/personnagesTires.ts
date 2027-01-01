import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { SeededRng } from "@/src/core/dice/rng";
import { ABILITIES, type Ability } from "@/src/core/rules/abilities";
import { budgetDeSortsDeClasse, type BlocDeRegle, type ClassSpellBudget } from "@/src/core/rules/budgetSorts";
import {
  blocPersonnage,
  caracteristiquesFinales,
  equiperDepart,
  graineDuTirage,
  inventaireDeDepart,
  tirerPersonnage,
  type CatalogueTirage,
  type PersonnageTire,
} from "@/src/core/rules/personnageTire";
import type { ReglagesDeNaissance } from "@/src/core/rules/reglagesDeNaissance";
import { remplirChoixOuverts, remplirChoixRestants, tirerSortsDeClasse } from "@/src/core/rules/remplirChoix";
import { composeCharacterName } from "@/src/core/rules/characterName";
import { zBackgroundBlockData, zClassBasicsBlockData, zClassEquipmentBlockData } from "@/src/core/schemas/rule-blocks/blocks";
import { parseTableSettings } from "@/src/core/campaigns/tableSettings";
import { GAME_SEED_NONE } from "@/src/core/worldgen/gameSeed";
import { deriveSeed } from "@/src/core/worldgen/seed";
import { getCampaignTableSettingsRaw } from "@/src/server/repos/campaigns";
import { getWorldDefaultRulesetId } from "@/src/server/repos/worlds";
import { listRuleEntriesForWorld, listRuleEntryBlocksByKeys } from "@/src/server/services/rules";
import { assembleResolvedRuleset, readSpellMeta, resolveEquipmentData } from "@/src/server/services/resolvedRuleset";
import { createCharacterFromWizard } from "@/src/server/services/characterCreator";
import { cartesDeNaissance, creerPersonnageNe } from "@/src/server/services/personnagesNes";
import { jeuDeNaissance } from "@/src/server/services/competencesDuRuleset";
import { foiTiree, type FoiProposee } from "@/src/core/worldgen/foisDuMonde";
import { listerLesFois } from "@/src/server/services/foiDuPersonnage";
import type { Locale } from "@/src/i18n/request";

type TypedClient = SupabaseClient<Database>;

/**
 * V3.2-206 — Les personnages tirés au sort de l'écran « Choisis ton
 * personnage » d'une partie solo : un par classe du ruleset du monde, ou un
 * par origine quand il n'a pas de classes (V5-52, `personnagesNes.ts`).
 *
 * Lecture : deux requêtes groupées (les fiches du monde, puis les blocs des
 * classes, espèces et historiques) et les fois du monde (V4-326), une fois par affichage de l'écran, et
 * rien d'écrit (docs/QUOTAS.md). L'écriture n'a lieu qu'au choix, par le même
 * service que l'assistant ; le serveur refait alors le tirage d'après la
 * graine de la partie, la classe et le compteur, sans rien croire d'autre du
 * navigateur.
 */

/** Ce que montre une carte du carrousel. */
export interface CartePersonnageTire {
  classKey: string;
  compteur: number;
  nom: string;
  classeLabel: string;
  especeLabel: string | null;
  historiqueLabel: string | null;
  /** `null` sans classe : la carte montre `sansClasse` à la place. */
  caracteristiques: Record<Ability, number> | null;
  /** V5-52 : dans des règles sans classes, `classKey` et `classeLabel` disent l'origine, et la carte montre ses compétences. */
  sansClasse?: { age: number; competences: { key: string; name: string; level: number }[] };
  description: string;
  /** V4-326 : tirée parmi les fois du monde ; `null`, le personnage n'en dit aucune. */
  foi: string | null;
}

interface Contexte {
  worldId: string;
  worldSlug: string;
  campaignId: string;
  locale: Locale;
}

/** La graine de la partie (V3.2-90) ; une partie d'avant, sans graine, prend une graine tirée de sa campagne. */
export async function departDeLaPartie(supabase: TypedClient, campaignId: string): Promise<{ graine: number; reglages: ReglagesDeNaissance }> {
  const brut = await getCampaignTableSettingsRaw(supabase, campaignId);
  const { world_seed, birth } = parseTableSettings(brut);
  return { graine: world_seed !== GAME_SEED_NONE ? world_seed : deriveSeed(0, "campagne", campaignId), reglages: birth };
}
const graineDeLaPartie = async (supabase: TypedClient, campaignId: string): Promise<number> => (await departDeLaPartie(supabase, campaignId)).graine;

const estCaracteristique = (v: unknown): v is Ability => typeof v === "string" && (ABILITIES as readonly string[]).includes(v);

/** Le catalogue du tirage, lu dans le ruleset du monde. Une fiche aux blocs illisibles entre sans ce qui manque. */
async function chargerCatalogue(
  supabase: TypedClient,
  ctx: Contexte
): Promise<{ catalogue: CatalogueTirage; blocs: Record<string, BlocDeRegle[]>; sorts: string[] }> {
  const entrees = (await listRuleEntriesForWorld(supabase, ctx.worldSlug, ctx.locale)) ?? [];
  const deType = (t: string) => entrees.filter((e) => e.entryType === t);
  const classes = deType("class");
  const especes = deType("species");
  const historiques = deType("background");
  const blocs = await listRuleEntryBlocksByKeys(
    supabase,
    ctx.worldId,
    [...classes, ...historiques].map((e) => e.key),
    ctx.locale
  );
  const bloc = (key: string, type: string) => blocs[key]?.find((b) => b.blockType === type)?.data;

  const catalogue: CatalogueTirage = {
    classes: classes.map((c) => {
      const bases = zClassBasicsBlockData.safeParse(bloc(c.key, "class_basics"));
      const equipement = zClassEquipmentBlockData.safeParse(bloc(c.key, "class_equipment"));
      return {
        key: c.key,
        label: c.name,
        suggested: bases.success ? (bases.data.suggested_abilities ?? []) : [],
        equipement: equipement.success ? equipement.data : null,
      };
    }),
    especes: especes.map((e) => ({ key: e.key, label: e.name })),
    historiques: historiques.map((h) => {
      const data = zBackgroundBlockData.safeParse(bloc(h.key, "background"));
      return {
        key: h.key,
        label: h.name,
        abilities: data.success ? data.data.ability_scores.filter(estCaracteristique) : [],
        equipement: data.success ? data.data.equipment_options : [],
      };
    }),
  };
  return { catalogue, blocs, sorts: deType("spell").map((e) => e.key) };
}

/** La foi ne passe pas par `tirerPersonnage` : elle ne vient pas des règles mais du monde, et sa propre graine ne change aucun tirage d'avant. */
const foiDuTirage = (graine: number, p: Pick<PersonnageTire, "classKey" | "compteur">, fois: readonly FoiProposee[]) => foiTiree(graineDuTirage(graine, `${p.classKey}:foi`, p.compteur), fois);

function carte(p: PersonnageTire, catalogue: CatalogueTirage, foi: string | null): CartePersonnageTire {
  const label = <T extends { key: string; label: string }>(liste: readonly T[], key: string | null) => (key ? (liste.find((x) => x.key === key)?.label ?? null) : null);
  return {
    classKey: p.classKey,
    compteur: p.compteur,
    nom: composeCharacterName(p.givenName, p.familyName),
    classeLabel: label(catalogue.classes, p.classKey) ?? p.classKey,
    especeLabel: label(catalogue.especes, p.speciesKey),
    historiqueLabel: label(catalogue.historiques, p.backgroundKey),
    caracteristiques: caracteristiquesFinales(p),
    description: p.description,
    foi,
  };
}

/** V5-52 — ce qu'il faut pour tirer une personne sans classe ; `null` quand le ruleset du monde a des classes. */
async function reglesSansClasses(supabase: TypedClient, ctx: Contexte) {
  const rulesetId = await getWorldDefaultRulesetId(supabase, ctx.worldId);
  const jeu = rulesetId ? await jeuDeNaissance(supabase, rulesetId) : null;
  if (!rulesetId || !jeu) return null;
  const [{ graine, reglages }, fois] = await Promise.all([departDeLaPartie(supabase, ctx.campaignId), listerLesFois(supabase, ctx.worldId)]);
  return { rulesetId, jeu, graine, reglages, fois };
}

/** Un personnage par classe, dans l'ordre alphabétique des classes, au compteur 0. */
export async function listerPersonnagesTires(supabase: TypedClient, ctx: Contexte): Promise<CartePersonnageTire[]> {
  const libre = await reglesSansClasses(supabase, ctx);
  if (libre) return (await cartesDeNaissance(supabase, libre)).map((c) => ({ ...c, foi: foiDuTirage(libre.graine, c, libre.fois) }));
  const [{ catalogue }, graine, fois] = await Promise.all([chargerCatalogue(supabase, ctx), graineDeLaPartie(supabase, ctx.campaignId), listerLesFois(supabase, ctx.worldId)]);
  return [...catalogue.classes]
    .sort((a, b) => a.label.localeCompare(b.label, "fr"))
    .flatMap((c) => {
      const p = tirerPersonnage(catalogue, graine, c.key, 0);
      return p ? [carte(p, catalogue, foiDuTirage(graine, p, fois))] : [];
    });
}

/** « Retirer au sort » : le personnage d'une classe à un autre compteur. `null` si la classe n'est pas au ruleset. */
export async function retirerPersonnage(supabase: TypedClient, ctx: Contexte, classKey: string, compteur: number): Promise<CartePersonnageTire | null> {
  const libre = await reglesSansClasses(supabase, ctx);
  if (libre) {
    const [c] = await cartesDeNaissance(supabase, libre, { origine: classKey, compteur });
    return c ? { ...c, foi: foiDuTirage(libre.graine, c, libre.fois) } : null;
  }
  const [{ catalogue }, graine, fois] = await Promise.all([chargerCatalogue(supabase, ctx), graineDeLaPartie(supabase, ctx.campaignId), listerLesFois(supabase, ctx.worldId)]);
  const p = tirerPersonnage(catalogue, graine, classKey, compteur);
  return p ? carte(p, catalogue, foiDuTirage(graine, p, fois)) : null;
}

/**
 * Crée la fiche du personnage tiré et la réclame pour l'appelant : le tirage
 * refait, l'équipement de départ porté, les choix restants et les sorts
 * remplis par le moteur, puis le même service que l'assistant.
 */
export async function creerPersonnageTire(
  supabase: TypedClient,
  ctx: Contexte & { userId: string },
  classKey: string,
  compteur: number
): Promise<{ ok: true; entityId: string } | { ok: false; reason: "inconnue" | "sans_ruleset" }> {
  const libre = await reglesSansClasses(supabase, ctx);
  if (libre) return creerPersonnageNe(supabase, ctx, libre, { origine: classKey, compteur, foi: foiDuTirage(libre.graine, { classKey, compteur }, libre.fois) });
  const rulesetId = await getWorldDefaultRulesetId(supabase, ctx.worldId);
  if (!rulesetId) return { ok: false, reason: "sans_ruleset" };
  const [{ catalogue, blocs, sorts }, graine, fois] = await Promise.all([chargerCatalogue(supabase, ctx), graineDeLaPartie(supabase, ctx.campaignId), listerLesFois(supabase, ctx.worldId)]);
  const p = tirerPersonnage(catalogue, graine, classKey, compteur);
  if (!p) return { ok: false, reason: "inconnue" };
  const rng = new SeededRng(graineDuTirage(graine, `${classKey}:choix`, compteur));

  const character = blocPersonnage(p);
  const inventaire = inventaireDeDepart(p, catalogue, graine);
  const cles = [...new Set(inventaire.items.flatMap((i) => ("ref" in i && i.ref.kind === "rule" ? [i.ref.key] : [])))];

  const [assemble, equipement, metaSorts] = await Promise.all([
    assembleResolvedRuleset(
      supabase,
      rulesetId,
      {
        ...(p.speciesKey ? { species: p.speciesKey } : {}),
        ...(p.backgroundKey ? { background: p.backgroundKey } : {}),
        classes: [{ key: classKey, level: 1 }],
        choices: character.choices,
      },
      ctx.locale
    ),
    resolveEquipmentData(supabase, rulesetId, cles),
    readSpellMeta(supabase, rulesetId, sorts),
  ]);

  // Choix restants (compétences de classe, langues, maîtrises d'armes), puis les choix des fiches (don d'historique…).
  let choices = remplirChoixRestants(
    rng,
    assemble.remainingChoices,
    character.choices,
    assemble.proficiencies.map((g) => g.key)
  );
  choices = remplirChoixOuverts(
    rng,
    { sources: assemble.choiceSources, choices, presets: assemble.choicePresets, characterLevel: 1, classLevels: { [classKey]: 1 }, feats: assemble.featCatalog },
    { spells: metaSorts }
  );

  const classe = catalogue.classes.find((c) => c.key === classKey);
  const budget: ClassSpellBudget | null = budgetDeSortsDeClasse(classKey, classe?.label ?? classKey, 1, character.abilities.base, blocs[classKey]);
  const spellcasting = tirerSortsDeClasse(rng, budget ? [budget] : [], metaSorts);

  const porte = equiperDepart(inventaire, (key) => {
    const armure = equipement.armor[key];
    if (armure) return armure.category === "Shield" ? "shield" : "armor";
    return equipement.weapon[key] ? "main" : null;
  });

  const cree = await createCharacterFromWizard(supabase, {
    worldId: ctx.worldId,
    createdBy: ctx.userId,
    name: composeCharacterName(p.givenName, p.familyName),
    character: { ...character, choices },
    inventory: porte,
    spellcasting,
    claimInCampaignId: ctx.campaignId,
    description: [{ text: p.description, concealedDc: null }],
    faith: foiDuTirage(graine, p, fois) ?? undefined,
  });
  return { ok: true, entityId: cree.id };
}
