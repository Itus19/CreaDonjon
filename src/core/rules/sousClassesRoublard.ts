/**
 * V4-197 — les sous-classes du roublard du Manuel (fiches personnelles de la
 * variante de la table), en fonctions PURES : ce que leurs briques ne disent
 * pas. Leur texte reste en base, jamais dans Git (specs/ruleset-personnel.md
 * §3.4). Le reste passe par des briques génériques : l'Avantage contre qui
 * n'a pas encore joué (situation `target_not_acted`), des dégâts « au
 * premier round » (`add_damage.first_round`), une sauvegarde de la cible qui
 * multiplie les dégâts (`target_save`).
 */

/**
 * Visée mobile : une retouche de la fiche ajoute à la Visée appliquée cette
 * marque sur soi ; tant qu'elle est là, la Visée ne met pas la Vitesse à 0.
 * Elle tombe avec la Visée, à la fin du tour de son porteur.
 */
export const VISEE_MOBILE_MARKER = "visee-mobile";

/**
 * Au round 1, une créature n'a pas encore joué si son tour vient après celui
 * de l'attaquant dans l'ordre (situation `target_not_acted`) (rangs : index dans l'ordre trié du round). Un
 * rang inconnu (hors de l'ordre) : on ne sait pas, on ne donne rien.
 */
export function pasEncoreJoue(p: { round: number; rangAttaquant: number | null; rangCible: number | null }): boolean {
  if (p.round !== 1 || p.rangAttaquant === null || p.rangCible === null) return false;
  return p.rangCible > p.rangAttaquant;
}
