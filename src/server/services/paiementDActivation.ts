import "server-only";

/**
 * V4-166 — une activation paie d'abord (l'emplacement, les usages, le dé de vie), puis joue ses effets. Si l'écriture
 * suivante échoue alors que rien n'est encore joué, ce qui a été payé est rendu : sinon la personne perdait son
 * emplacement pour une erreur technique. Dès qu'un effet est écrit (`joue`), rien n'est plus rendu : le MJ tranche.
 */
export interface Paiement {
  /** Payé : comment le rendre. */
  paye(rendre: () => Promise<void>): void;
  /** Un effet est écrit : le paiement est acquis. */
  joue(): void;
}

export async function jouerOuRendre<T>(jouer: (paiement: Paiement) => Promise<T>): Promise<T> {
  let rendre: (() => Promise<void>) | null = null;
  try {
    return await jouer({ paye: (r) => void (rendre = r), joue: () => void (rendre = null) });
  } catch (erreur) {
    const aRendre = rendre as (() => Promise<void>) | null;
    if (aRendre) {
      try {
        await aRendre();
      } catch (e) {
        console.error("Activation en échec : ce qu'elle a coûté n'a pas pu être rendu", e);
      }
    }
    throw erreur;
  }
}

/** Les valeurs d'avant des seuls champs que le paiement a écrits. */
export function valeursDAvant<E extends object>(etat: E, patch: Partial<E>): Partial<E> {
  const avant: Partial<E> = {};
  for (const cle of Object.keys(patch) as (keyof E)[]) avant[cle] = etat[cle];
  return avant;
}
