/**
 * V5-72 (ADR 0238) — quel côté répond à une requête : la table en ligne, ou la
 * machine. L'en-tête `Host` décide, et rien d'autre ; un hôte inconnu n'a pas
 * de côté. Sans import, comme `mode.ts` : le proxy et les tests le lisent seul.
 */
export type Cote = "table" | "machine";
type Env = Record<string, string | undefined>;

const HOTES: Readonly<Record<Cote, string>> = { table: "127.0.0.1", machine: "solo.localhost" };

/** Cette page vient de la machine ; pour le navigateur, qui n'a ni port ni réglages. */
export const estLHoteDeLaMachine = (nom: string) => nom === HOTES.machine;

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

/**
 * Le côté d'une requête. Après une action, Next redemande lui-même la page
 * suivante à l'adresse où il écoute (`127.0.0.1`) : l'hôte que la personne
 * avait demandé n'est plus que dans `x-forwarded-host`. Sans lui, une page de
 * la machine se rendrait depuis la table. Une page web ne peut pas poser cet
 * en-tête vers une autre adresse ; et les deux hôtes doivent être connus.
 */
export function coteDesEntetes(entetes: { get(nom: string): string | null }, poste: boolean, env: Env = process.env): Cote | null {
  const cote = coteDeLHote(entetes.get("host"), poste, env);
  const relaye = entetes.get("x-forwarded-host");
  return cote === null || relaye === null ? cote : coteDeLHote(relaye, poste, env);
}

/** L'origine d'un côté, sur un poste : pour les redirections et le lien vers l'autre côté. */
export const origineDuCote = (cote: Cote, env: Env = process.env) => `http://${HOTES[cote]}:${env.PORT}`;
