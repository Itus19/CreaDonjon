/**
 * V4-124 — l'époque des règles de ce processus : elle avance à chaque écriture
 * d'un ruleset ou du ruleset d'une campagne par l'app (surcharge, version
 * maison, copie, publication, changement de ruleset). Ce qui garde des règles
 * en mémoire (`definitionsDEtats.ts`) les relit quand elle a changé : une
 * fiche d'état modifiée joue dès le tour suivant, sans lecture de plus.
 *
 * Elle ne voit que les écritures de CE processus : une autre instance du
 * serveur, ou un script d'import, se rattrape par la durée de la mémoire.
 */
let epoque = 0;

export function marquerReglesEcrites(): void {
  epoque++;
}

export function epoqueDesRegles(): number {
  return epoque;
}
