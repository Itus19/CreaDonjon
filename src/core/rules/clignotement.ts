import type { Rng } from "../dice/rng";
import { CONTACT_METRES, distance, type Point } from "./geometry";
import type { ActiveDurableEffect } from "./durableEffects";

/**
 * V4-195 — Clignotement (SRD 5.2.1) : à la fin de chacun de ses tours, le porteur lance 1d6 ; sur 4 à 6, il
 * disparaît sur le Plan Éthéré, et revient au début de son tour suivant. Entre les deux, les créatures de
 * l'autre plan ne le perçoivent pas et ne peuvent l'affecter : en solo, les PNJ ne le visent pas ce round.
 *
 * Le noyau tranche (le dé vient du `Rng` du serveur, règle 8) ; le service tient le passage pour le round.
 */
export const CLIGNOTE_A_PARTIR_DE = 4;

/**
 * V4-195 — à la table, la marque de ligne du passé sur le Plan Éthéré, posée à la fin de son tour, levée au début du
 * suivant : tant qu'elle tient, nulle attaque ni sort ciblé ne l'atteint (la ligne la montre, aucune lecture de plus).
 */
export const MARQUE_ETHERE = "ethere";

/** Hors d'atteinte pour `qui` : la cible porte la marque, et ce n'est pas elle qui agit. */
export function horsDAtteinteEthere(cible: { id: string; conditions: readonly string[] }, qui: string | null): boolean {
  // V4-247 (Châtiment du ban) : la bannie dans son demi-plan (`MARQUE_DEMI_PLAN` de `declencheursDeMonstre.ts`) non plus.
  return cible.id !== qui && (cible.conditions.includes(MARQUE_ETHERE) || cible.conditions.includes("dans_un_demi_plan"));
}

export interface FinDeTourQuiClignote {
  effet: ActiveDurableEffect;
  de: number;
  /** Il passe sur le Plan Éthéré jusqu'au début de son tour suivant. */
  ethere: boolean;
}

/** Le d6 de fin de tour de `bearer`, s'il porte un Clignotement ; `null` sinon. */
export function clignoteALaFinDuTour(effets: readonly ActiveDurableEffect[], bearer: string, rng: Rng): FinDeTourQuiClignote | null {
  const effet = effets.find((e) => e.bearer === bearer && e.clignote);
  if (!effet) return null;
  const de = rng.nextInt(6) + 1;
  return { effet, de, ethere: de >= CLIGNOTE_A_PARTIR_DE };
}

/** La phrase du journal. */
export function phraseDuClignotement(f: FinDeTourQuiClignote, porteur: string): string {
  return f.ethere
    ? `${f.effet.label} : ${f.de} — ${porteur} disparaît sur le Plan Éthéré jusqu'au début de son prochain tour ; personne ici ne peut l'atteindre.`
    : `${f.effet.label} : ${f.de} — ${porteur} reste sur ce plan.`;
}

/**
 * V4-195 — « vous réapparaissez dans un espace inoccupé de votre choix, visible et à 3 m au plus de celui que vous
 * avez quitté ; s'il n'y en a pas, dans l'espace inoccupé le plus proche ». Le jeton n'a pas bougé pendant qu'il était
 * sur le Plan Éthéré : libre (aucune autre créature à moins de 1,5 m), il reste où il est (`null`) ; pris, l'espace
 * libre le plus proche, case par case (1,5 m). Choisir une autre place à 3 m reste au geste de la table.
 */
export function placeDuRetour(quitte: Point, autres: readonly Point[], pas = CONTACT_METRES): Point | null {
  const libre = (p: Point) => autres.every((o) => distance(o, p) >= pas - 1e-9);
  if (libre(quitte)) return null;
  for (let anneau = 1; anneau <= 40; anneau += 1) {
    const candidats: Point[] = [];
    for (let i = -anneau; i <= anneau; i += 1)
      for (let j = -anneau; j <= anneau; j += 1) {
        if (Math.max(Math.abs(i), Math.abs(j)) !== anneau) continue;
        candidats.push({ x: quitte.x + i * pas, y: quitte.y + j * pas });
      }
    const libres = candidats.filter(libre).sort((a, b) => distance(a, quitte) - distance(b, quitte));
    if (libres[0]) return libres[0];
  }
  return null;
}

/**
 * V4-195 (Clignotement) — « vous réapparaissez dans un espace inoccupé de votre choix situé dans un rayon de 3 m »,
 * à la table : au retour, le tour s'inscrit (`ONCE_RETOUR_ETHERE`) ; le premier geste du jeton, s'il ne dépasse pas
 * 3 m (à vol d'oiseau, on réapparaît sans marcher) et précède tout mouvement, est la réapparition : il ne coûte pas
 * de mouvement et n'ouvre aucune attaque d'opportunité. Tout autre pas d'abord fait passer l'offre.
 */
export const ONCE_RETOUR_ETHERE = "retour-ethere";
export const PORTEE_DU_RETOUR_METRES = 3;

export function offrirLeRetour(once: Readonly<Record<string, string>>, stamp: string): Record<string, string> {
  return { ...once, [ONCE_RETOUR_ETHERE]: stamp };
}

export function retourLibre(once: Readonly<Record<string, string>>, stamp: string, dejaBouge: number, droit: number): boolean {
  return once[ONCE_RETOUR_ETHERE] === stamp && dejaBouge <= 1e-9 && droit <= PORTEE_DU_RETOUR_METRES + 1e-6;
}

/** Le pas joué (réapparition ou non) fait passer l'offre. */
export function sansLeRetour(once: Readonly<Record<string, string>>): Record<string, string> {
  const reste = { ...once };
  delete reste[ONCE_RETOUR_ETHERE];
  return reste;
}

/**
 * V4-197 (Linceul d'ombre) — « si vous terminez votre tour dans un tel espace, vous êtes transféré dans le dernier
 * espace inoccupé que vous avez traversé » : le chemin n'est pas gardé ; dans l'espace d'une autre créature (à moins
 * d'un demi-espace de son centre), l'espace libre le plus proche (`placeDuRetour`). `null` : il n'est dans aucun.
 */
export function placeHorsDesEspaces(ici: Point, autres: readonly Point[]): Point | null {
  if (autres.every((o) => distance(o, ici) >= CONTACT_METRES / 2 - 1e-9)) return null;
  return placeDuRetour(ici, autres);
}
