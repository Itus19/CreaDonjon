/**
 * V4-173 — le rôdeur Chasseur à la table : ce que l'écran lit de sa fiche pour proposer
 * ses gestes (Briseur de hordes, Proie supérieure, Savoir du chasseur), et les créatures
 * proches d'une cible. Pur : le serveur revérifie tout (aptitude, distance, fois par tour).
 */

/** « À 1,5 m » et « à 9 m » du plan, avec la tolérance d'arrondi des positions (comme `rodeur.ts`). */
export const RAYON_BRISEUR_M = 1.51;
export const RAYON_PROIE_M = 9.01;

interface ClasseLue {
  class: { kind: string; key?: string };
  level: number;
  subclass?: { kind: string; key?: string } | null;
}

export interface ChoixDuRodeur {
  /** Proie du chasseur : Briseur de hordes choisi (Chasseur 3). */
  briseur: boolean;
  /** Proie du chasseur supérieure (Chasseur 11). */
  proieSuperieure: boolean;
  /** Savoir du chasseur (Chasseur 3). */
  savoir: boolean;
}

/** L'option choisie pour la Proie du chasseur : la réponse de la fiche, quelle que soit l'origine qui préfixe sa clé. */
function optionDeLaProie(choices: Readonly<Record<string, unknown>> | undefined): string | null {
  for (const [cle, valeur] of Object.entries(choices ?? {})) {
    if (cle !== "hunter-hunters-prey.option" && !cle.endsWith(".hunter-hunters-prey.option")) continue;
    if (Array.isArray(valeur) && typeof valeur[0] === "string") return valeur[0];
  }
  return null;
}

/** Un rôdeur du Chasseur au niveau 3 (Savoir, Proie), 11 (Proie supérieure), d'après les niveaux et les choix de sa fiche. */
export function choixDuRodeur(p: { classes: readonly ClasseLue[]; choices?: Readonly<Record<string, unknown>> }): ChoixDuRodeur {
  const rodeur = p.classes.find((c) => c.class.kind === "rule" && c.class.key === "ranger");
  const chasseur = !!rodeur && rodeur.subclass?.kind === "rule" && rodeur.subclass.key === "hunter";
  const niveau = chasseur ? rodeur.level : 0;
  return {
    briseur: niveau >= 3 && optionDeLaProie(p.choices) === "horde-breaker",
    proieSuperieure: niveau >= 11,
    savoir: niveau >= 3,
  };
}

/** Une créature du combat, telle que l'écran la sait (vue du MJ ou de la joueuse). */
export interface CreatureDuCombat {
  id: string;
  label: string;
  camp: "ally" | "enemy";
  /** Position sur le plan, en mètres ; `null` : pas de plan, ou pas encore posée. */
  pos: { x: number; y: number } | null;
  abattu: boolean;
}

/**
 * Les autres créatures adverses à `rayonM` ou moins de la cible. Sans plan (la cible n'a pas de position),
 * toutes les autres ; avec un plan, une créature non posée est écartée (sa distance est inconnue).
 */
export function creaturesAutour(creatures: readonly CreatureDuCombat[], cibleId: string, rayonM: number): CreatureDuCombat[] {
  const cible = creatures.find((c) => c.id === cibleId);
  const autres = creatures.filter((c) => c.id !== cibleId && c.camp === "enemy" && !c.abattu);
  if (!cible || cible.pos === null) return autres;
  const origine = cible.pos;
  return autres.filter((c) => c.pos !== null && Math.hypot(c.pos.x - origine.x, c.pos.y - origine.y) <= rayonM);
}
