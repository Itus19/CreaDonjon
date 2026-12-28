import { z } from "zod";

/**
 * V4-7 — la dernière version publiée de l'app installée, telle que GitHub la
 * décrit (`/releases/latest`). Pur : la réponse entre, la version sort, ou
 * `null` si elle n'a pas d'installateur à proposer.
 */
export interface VersionPubliee {
  version: string;
  /** La date de publication, en ISO. */
  publieeLe: string;
  adresse: string;
  octets: number;
}

/** Seules les adresses de fichiers de ce dépôt : la réponse d'un tiers ne choisit pas où le bouton mène. */
export const DEPOT_DES_VERSIONS = "Itus19/CreaDonjon";
const PREFIXE = `https://github.com/${DEPOT_DES_VERSIONS}/releases/download/`;

const zVersion = z.object({
  tag_name: z.string().regex(/^v\d+\.\d+\.\d+$/),
  published_at: z.iso.datetime(),
  assets: z.array(z.object({ name: z.string(), size: z.number().int().positive(), browser_download_url: z.string() })),
});

export function lireVersionPubliee(reponse: unknown): VersionPubliee | null {
  const lue = zVersion.safeParse(reponse);
  if (!lue.success) return null;
  const installateur = lue.data.assets.find((a) => /^CreaDonjon-Installation-[\d.]+\.exe$/.test(a.name) && a.browser_download_url.startsWith(PREFIXE));
  if (!installateur) return null;
  return { version: lue.data.tag_name.slice(1), publieeLe: lue.data.published_at, adresse: installateur.browser_download_url, octets: installateur.size };
}
