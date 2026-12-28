import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/src/types/database";
import { modePoste } from "@/lib/poste/mode";
import { verifierUrlFournisseur } from "@/src/core/ai/providerUrl";
import { choixEffectif } from "@/src/core/ai/providerChoice";
import { choixEmbedding } from "@/src/core/ai/embeddingChoice";
import { iaPropose, sansRecit } from "@/src/core/campaigns/recit";
import { parseTableSettings } from "@/src/core/campaigns/tableSettings";
import { listAiProvidersWithChoice } from "@/src/server/repos/aiProviders";
import { getCampaignTableSettingsRaw } from "@/src/server/repos/campaigns";
import { OpenAiCompatibleProvider } from "./adapters/openAiCompatible";
import { lireCleDuPoste } from "./clesDuPoste";
import { dechiffrerSecret } from "./secrets";
import type { AiProvider } from "./provider";

type TypedClient = SupabaseClient<Database>;

/**
 * V3.1-224 (ADR 0103) — quel fournisseur sert cet appel.
 *
 * L'ordre, et il compte :
 *  1. **celui du compte** qui déclenche l'appel — sa clé, ses jetons, sa facture ;
 *  2. à défaut, **celui de l'environnement** (`AI_LOCAL_*`), ce qui garde le
 *     comportement d'avant sur une machine locale ;
 *  3. à défaut, **aucun** : l'appel n'a pas lieu, le tour reste joué, et
 *     l'écran le dit (V3.1-223).
 *
 * Toute la résolution vit ici, dans `src/server/ai/` (règle absolue 12) :
 * aucune route ne construit plus un fournisseur elle-même.
 */

/**
 * Les adresses privées (LM Studio sur `localhost`, une machine du réseau de la maison)
 * ne sont tolérées que lorsque le serveur tourne sur la machine du joueur.
 *
 * - Hors production (`npm run dev`) : toujours, comme avant.
 * - En production (`next start` sur le poste, V4-3) : seulement si
 *   `AI_ALLOW_PRIVATE_ADDRESSES` vaut exactement `1`. Variable serveur uniquement
 *   (règle 1), absente par défaut, **jamais posée en ligne** : sur un serveur hébergé,
 *   elle rouvrirait la SSRF vers le réseau privé de l'hébergeur (`docs/SECURITE.md` §4).
 * - Sur Vercel (`VERCEL` posé par l'hébergeur), la variable est ignorée : une erreur de
 *   réglage dans le tableau de bord ne suffit pas à ouvrir la porte.
 */
export function adressesPriveesAutorisees(env: NodeJS.ProcessEnv = process.env): boolean {
  if (env.NODE_ENV !== "production") return true;
  if (env.VERCEL) return false;
  return env.AI_ALLOW_PRIVATE_ADDRESSES === "1";
}

function depuisEnv(): AiProvider | null {
  const baseUrl = process.env.AI_LOCAL_BASE_URL;
  const model = process.env.AI_LOCAL_MODEL;
  if (!baseUrl || !model) return null;
  return new OpenAiCompatibleProvider({ baseUrl, model, apiKey: process.env.AI_LOCAL_API_KEY });
}

/**
 * La clé d'API d'un fournisseur : `{}` s'il n'en demande pas, `null` si une clé
 * est posée mais illisible ici. On n'appelle alors pas « sans clé », ce qui
 * donnerait un 401 incompréhensible.
 *
 * Sur un poste (V4-4, ADR 0187), seule compte la clé rangée sur la machine ;
 * celle de la base est chiffrée avec le secret du portail, donc illisible.
 */
async function cleDuFournisseur(ligne: { id: string; secret: string | null }): Promise<{ valeur?: string } | null> {
  if (modePoste()) {
    const locale = await lireCleDuPoste(ligne.id);
    if (locale.etat === "lue") return { valeur: locale.cle };
    return locale.etat === "absente" && ligne.secret === null ? {} : null;
  }
  if (ligne.secret === null) return {};
  const valeur = dechiffrerSecret(ligne.secret);
  return valeur === null ? null : { valeur };
}

/**
 * Rend `null` plutôt que de jeter : un appel d'IA est toujours best-effort
 * (`specs/cible-locale-et-ia.md` §4). Une adresse devenue invalide, un secret
 * indéchiffrable, et c'est comme s'il n'y avait pas de fournisseur.
 *
 * Coût (docs/QUOTAS.md) : **une lecture** par appel d'IA (les fournisseurs du
 * compte avec leur choix embarqué, au plus dix lignes). Rien quand le compte n'a rien déclaré
 * — et rien du tout si aucun appel n'est fait.
 */
export async function resolveProviderForUser(supabase: TypedClient, userId: string | null): Promise<AiProvider | null> {
  if (!userId) return depuisEnv();

  // ADR 0108 : plusieurs fournisseurs, un seul couple (fournisseur, modèle) qui sert.
  const { providers, choice } = await listAiProvidersWithChoice(supabase, userId);
  const effectif = choixEffectif(
    providers.map((p) => ({ id: p.id, models: p.models, updatedAt: p.updated_at })),
    choice ? { providerId: choice.provider_id, model: choice.model } : null,
  );
  const ligne = effectif ? providers.find((p) => p.id === effectif.providerId) : undefined;
  if (!effectif || !ligne) return depuisEnv();

  // Revérifiée ICI, et pas seulement à l'enregistrement : une ligne peut avoir
  // été écrite autrement depuis (script, éditeur SQL), et c'est notre serveur
  // qui appellera l'adresse.
  if (!verifierUrlFournisseur(ligne.base_url, { adressesPriveesAutorisees: adressesPriveesAutorisees() }).ok) return null;

  const cle = await cleDuFournisseur(ligne);
  if (cle === null) return null;

  return new OpenAiCompatibleProvider({ baseUrl: ligne.base_url, model: effectif.model, apiKey: cle.valeur });
}

/**
 * V4-26 (ADR 0148) — À quoi l'IA sert dans une partie : à rien (cran `aucun`),
 * à conter seulement (`conteuse`), ou aussi à proposer (`complet`, l'ancien
 * récit). Une lecture de `campaigns.table_settings` (docs/QUOTAS.md : une
 * ligne, par tour, seulement en solo). Une partie introuvable est `complet`.
 */
<<<<<<< HEAD
export type RoleDeLIa = "aucun" | "conteuse" | "complet";
export async function roleDeLIa(supabase: TypedClient, campaignId: string): Promise<RoleDeLIa> {
  const raw = await getCampaignTableSettingsRaw(supabase, campaignId);
  if (raw === undefined) return "complet";
  const { recit } = parseTableSettings(raw);
  if (sansRecit(recit)) return "aucun";
  return iaPropose(recit) ? "complet" : "conteuse";
}

/** V4-225 — La partie se joue-t-elle sans récit (cran `aucun`) ? */
export async function partieSansRecit(supabase: TypedClient, campaignId: string): Promise<boolean> {
  return (await roleDeLIa(supabase, campaignId)) === "aucun";
=======
export async function partieSansRecit(supabase: TypedClient, campaignId: string): Promise<boolean> {
  return (await roleDeLIa(supabase, campaignId)).sansRecit;
}

/** V4-25 — Ce que l'IA fait dans cette partie, en la même lecture : `propose` seulement quand elle classe et propose encore (ADR 0148). */
export async function roleDeLIa(supabase: TypedClient, campaignId: string): Promise<{ sansRecit: boolean; propose: boolean }> {
  const raw = await getCampaignTableSettingsRaw(supabase, campaignId);
  if (raw === undefined) return { sansRecit: false, propose: false };
  const { recit } = parseTableSettings(raw);
  return { sansRecit: sansRecit(recit), propose: iaPropose(recit) };
>>>>>>> origin/master
}

/**
 * V4-225 — Le fournisseur d'une PARTIE : `null` au cran « sans récit », même si
 * le compte en déclare un. Tout appel d'IA d'un tour solo passe ici (récit,
 * épilogue), ainsi aucun appel ne part
 * et `ai_usage_log` ne reçoit rien (règle 13 : il n'y a pas d'appel).
 */
export async function resolveProviderForCampaign(supabase: TypedClient, params: { userId: string | null; campaignId: string }): Promise<AiProvider | null> {
  if (await partieSansRecit(supabase, params.campaignId)) return null;
  return resolveProviderForUser(supabase, params.userId);
}

/**
 * V4-26 (ADR 0148) — Le fournisseur des travaux d'à-côté (l'habillage d'une
 * intrigue) : `null` dès que l'IA ne fait que conter, à tous les crans. Le
 * modèle ne sert alors qu'au récit, et l'appelant prend son repli sans modèle.
 */
export async function resolveProviderAnnexe(supabase: TypedClient, params: { userId: string | null; campaignId: string }): Promise<AiProvider | null> {
  if ((await roleDeLIa(supabase, params.campaignId)) !== "complet") return null;
  return resolveProviderForUser(supabase, params.userId);
}

/**
 * V3.2-261 (ADR 0143 §4) — le fournisseur qui encode le wiki : le modèle
 * d'embedding reconnu dans les modèles déclarés du compte (`choixEmbedding`),
 * sinon `AI_LOCAL_EMBED_MODEL` sur l'adresse de l'environnement, sinon aucun
 * (la recherche retombe sur le plein texte). Mêmes revérifications que pour
 * le récit. Coût : une lecture, la même que `resolveProviderForUser`.
 */
export async function resolveEmbeddingProviderForUser(supabase: TypedClient, userId: string | null): Promise<AiProvider | null> {
  const depuisEnvEmbedding = (): AiProvider | null => {
    const baseUrl = process.env.AI_LOCAL_BASE_URL;
    const model = process.env.AI_LOCAL_EMBED_MODEL;
    if (!baseUrl || !model) return null;
    return new OpenAiCompatibleProvider({ baseUrl, model, apiKey: process.env.AI_LOCAL_API_KEY });
  };
  if (!userId) return depuisEnvEmbedding();

  const { providers, choice } = await listAiProvidersWithChoice(supabase, userId);
  const choixRecit = choixEffectif(
    providers.map((p) => ({ id: p.id, models: p.models, updatedAt: p.updated_at })),
    choice ? { providerId: choice.provider_id, model: choice.model } : null,
  );
  const effectif = choixEmbedding(
    providers.map((p) => ({ id: p.id, models: p.models, updatedAt: p.updated_at })),
    choixRecit,
  );
  const ligne = effectif ? providers.find((p) => p.id === effectif.providerId) : undefined;
  if (!effectif || !ligne) return depuisEnvEmbedding();
  if (!verifierUrlFournisseur(ligne.base_url, { adressesPriveesAutorisees: adressesPriveesAutorisees() }).ok) return null;
  const cle = await cleDuFournisseur(ligne);
  if (cle === null) return null;
  return new OpenAiCompatibleProvider({ baseUrl: ligne.base_url, model: effectif.model, apiKey: cle.valeur });
}
