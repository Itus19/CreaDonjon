/**
 * V5-72 (ADR 0238) — quel côté répond à une requête : la table en ligne, ou la
 * machine. L'en-tête `Host` décide, et rien d'autre ; un hôte inconnu n'a pas
 * de côté. Sans import, comme `mode.ts` : le proxy et les tests le lisent seul.
 */
export type Cote = "table" | "machine";
type Env = Record<string, string | undefined>;

const HOTES: Readonly<Record<Cote, string>> = { table: "127.0.0.1", machine: "solo.localhost" };

/** La base de la machine est prête : son adresse est donnée au serveur à son lancement. */
export const laMachineEstPrete = (env: Env = process.env) => Boolean(env.POSTE_BASE_URL);

/** `null` : hôte refusé. Sur le portail, il n'y a que la table, et l'hôte ne se lit pas. */
export function coteDeLHote(hote: string | null | undefined, poste: boolean, env: Env = process.env): Cote | null {
  if (!poste) return "table";
  const recu = hote?.toLowerCase();
  if (recu === `${HOTES.table}:${env.PORT}`) return "table";
  if (recu === `${HOTES.machine}:${env.PORT}` && laMachineEstPrete(env)) return "machine";
  return null;
}

/** L'origine d'un côté, sur un poste : pour les redirections et le lien vers l'autre côté. */
export const origineDuCote = (cote: Cote, env: Env = process.env) => `http://${HOTES[cote]}:${env.PORT}`;
