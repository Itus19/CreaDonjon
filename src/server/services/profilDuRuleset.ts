import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/src/types/database";
import { parseTableSettings, type CampaignTableSettings } from "@/src/core/campaigns/tableSettings";
import { contenuDuRuleset, FAMILLES_D_OBJETS, profilDe, sourcesAGarder, type ContenuDuRuleset, type Domaine, type Profil, type RefusDeSource, type SourcesChoisies } from "@/src/core/rules/profil";
import { ENTRY_TYPES, type EntryType } from "@/src/core/schemas/rule-blocks/entry-types";
import { zAddEntryPayload } from "@/src/core/schemas/rule-blocks/homebrew";
import { listCampaignsForWorld, updateCampaignTableSettings } from "@/src/server/repos/campaigns";
import { listEntryLevelOverridesForRuleset } from "@/src/server/repos/rules";
import { retenir, type EnMemoire } from "@/src/server/services/memoireDesRegles";
import { listChainEntries, setActiveRuleset, walkRulesetChain } from "@/src/server/services/rules";

type TypedClient = SupabaseClient<Database>;

export interface ProfilDuRuleset {
  profil: Profil;
  contenu: ContenuDuRuleset;
}

/** Héritées du SRD, ces familles y sont toujours : les lire coûterait un millier de lignes pour un oui. */
const DU_SRD: readonly EntryType[] = [...FAMILLES_D_OBJETS, "spell"];
const A_VERIFIER: readonly EntryType[] = ["class", "species", "skill"];

/**
 * V4-416 (`specs/debut-de-partie.md` §3) — ce qu'un ruleset apporte et le
 * profil qui s'en déduit, fiches ajoutées et retirées comprises. Rien n'est
 * gardé en base : c'est une lecture, mémorisée cinq minutes.
 *
 * Coût (docs/QUOTAS.md) : aucune lecture de plus que la chaîne pour une base
 * officielle ; deux par maillon pour une variante, à la création d'un monde.
 */
const parRuleset = new Map<string, EnMemoire<ProfilDuRuleset>>();

const PROFIL_DU_SRD: ProfilDuRuleset = { profil: "srd", contenu: contenuDuRuleset([...DU_SRD, ...A_VERIFIER], { heriteDuSrd: true }) };

/**
 * La chaîne se lit d'abord sous la RLS de l'appelant : qui ne peut pas lire ce
 * ruleset n'atteint pas la mémoire partagée, ni pour la lire, ni pour y laisser
 * sa réponse vide.
 */
export async function profilDuRuleset(supabase: TypedClient, rulesetId: string): Promise<ProfilDuRuleset> {
  const chaine = await walkRulesetChain(supabase, rulesetId);
  if (!chaine[0] || chaine[0].isOfficialBase) return PROFIL_DU_SRD;
  return retenir(parRuleset, supabase, rulesetId, () => lireLeProfil(supabase, rulesetId, chaine));
}

/** Pour les tests : tout oublier. */
export const oublierLesProfils = (): void => parRuleset.clear();

async function lireLeProfil(supabase: TypedClient, rulesetId: string, chaine: Awaited<ReturnType<typeof walkRulesetChain>>): Promise<ProfilDuRuleset> {
  const heriteDuSrd = chaine.some((l) => l.isOfficialBase);
  const [fiches, parNiveau] = await Promise.all([
    listChainEntries(supabase, rulesetId, heriteDuSrd ? A_VERIFIER : [...DU_SRD, ...A_VERIFIER, "language"]),
    Promise.all(chaine.filter((l) => !l.isOfficialBase).map((l) => listEntryLevelOverridesForRuleset(supabase, l.rulesetId))),
  ]);
  const surcharges = parNiveau.flat();
  const retirees = new Set(surcharges.filter((o) => o.action === "disable_entry").map((o) => o.entry_key));
  const ajoutees = surcharges.flatMap((o) => {
    const fiche = o.action === "add_entry" ? zAddEntryPayload.safeParse(o.payload) : null;
    return fiche?.success ? [{ entry_key: o.entry_key, entry_type: fiche.data.entry_type as string }] : [];
  });
  const presentes = new Set<string>([...fiches, ...ajoutees].filter((f) => !retirees.has(f.entry_key)).map((f) => f.entry_type));
  const contenu = contenuDuRuleset(ENTRY_TYPES.filter((f) => presentes.has(f) || (heriteDuSrd && DU_SRD.includes(f))), { heriteDuSrd });
  return { profil: profilDe(contenu, { officiel: false }), contenu };
}

const NOMS: Readonly<Record<Domaine, string>> = { progression: "la progression", especes: "les espèces", longevite: "la longévité", langues: "les langues", objets: "les objets", prix: "les prix", magie: "la magie", fois: "les fois" };
const REFUS: Readonly<Record<RefusDeSource, string>> = {
  hors_du_domaine: "ce choix n'existe pas",
  absent_des_regles: "ce jeu de règles n'en dit rien",
  a_venir: "le monde ne sait pas encore les simuler",
};

/** Les sources à garder avec une partie qui naît ; un choix impossible est refusé, avec sa raison. */
export async function sourcesDuDepart(supabase: TypedClient, rulesetId: string, choisies: SourcesChoisies): Promise<SourcesChoisies | null> {
  const { profil, contenu } = await profilDuRuleset(supabase, rulesetId);
  const lu = sourcesAGarder(profil, contenu, choisies);
  if ("refus" in lu) throw new Error(`Réglage refusé pour ${NOMS[lu.domaine]} : ${REFUS[lu.refus]}.`);
  return lu.gardees;
}

/** Ce que la partie d'un monde a fixé à sa création ; `null` sans partie. */
export async function departDuMonde(supabase: TypedClient, worldId: string): Promise<Pick<CampaignTableSettings, "sources" | "birth" | "aging"> | null> {
  const [partie] = await listCampaignsForWorld(supabase, worldId);
  if (!partie) return null;
  const { sources, birth, aging } = parseTableSettings(partie.table_settings);
  return { sources, birth, aging };
}

/**
 * V5-50 — donner d'autres règles à un monde déjà né. La source de la magie se
 * choisit d'ordinaire à la création ; une partie qui passe à des règles sans
 * classes n'a plus d'emplacements, et n'a jamais pu choisir les points : la
 * magie du monde s'ouvre alors d'elle-même, sans quoi personne ne lancerait rien.
 * Revenir à des règles à classes n'y perd rien : elles ne lisent pas ce choix.
 */
export async function changerDeRegles(supabase: TypedClient, world: { id: string; slug: string }, rulesetId: string): Promise<boolean> {
  if (!(await setActiveRuleset(supabase, world.slug, rulesetId))) return false;
  const [partie] = await listCampaignsForWorld(supabase, world.id);
  if (!partie || !(await profilDuRuleset(supabase, rulesetId)).contenu.magieComposee) return true;
  const reglages = parseTableSettings(partie.table_settings);
  if (reglages.sources?.magie) return true;
  return updateCampaignTableSettings(supabase, { campaignId: partie.id, settings: { ...reglages, sources: { ...reglages.sources, magie: "monde" } } as unknown as Json });
}
