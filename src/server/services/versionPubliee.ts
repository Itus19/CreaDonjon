import "server-only";
import { unstable_cache } from "next/cache";
import { DEPOT_DES_VERSIONS, lireVersionPubliee, type VersionPubliee } from "@/src/core/poste/versionPubliee";

/**
 * V4-7 — la dernière version de l'app installée, demandée à GitHub une fois
 * par heure au plus pour tout le portail. Une panne n'est pas gardée en cache :
 * la page suivante redemande.
 */
const enCache = unstable_cache(
  async (): Promise<VersionPubliee | null> => {
    const reponse = await fetch(`https://api.github.com/repos/${DEPOT_DES_VERSIONS}/releases/latest`, {
      headers: { Accept: "application/vnd.github+json" },
      signal: AbortSignal.timeout(1500),
    });
    // Aucune version publiée : une vraie réponse, qui se garde.
    if (reponse.status === 404) return null;
    if (!reponse.ok) throw new Error(`GitHub a répondu ${reponse.status}`);
    return lireVersionPubliee(await reponse.json());
  },
  ["version-publiee"],
  { revalidate: 3600 },
);

/** `null` : rien à proposer. L'accueil s'affiche alors sans la section, jamais en erreur. */
export async function derniereVersionPubliee(): Promise<VersionPubliee | null> {
  try {
    return await enCache();
  } catch (erreur) {
    console.warn("Version publiée illisible", erreur instanceof Error ? erreur.message : typeof erreur);
    return null;
  }
}
