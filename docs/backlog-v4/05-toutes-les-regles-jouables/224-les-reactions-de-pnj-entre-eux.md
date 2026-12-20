# ☐ V4-224 — Les réactions de PNJ entre eux, et la malédiction du lycanthrope à la table · `S` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Catalogue : [briques-de-regles.md](../../briques-de-regles.md)

**Objectif.** Né de V4-184 (20 décembre 2026, PR 427). Le tour solo ne joue les réactions d'un PNJ (Parade, Détourner l'attaque, Dévier le projectile) que contre le personnage ; la malédiction du lycanthrope n'est jouée qu'en solo et sur le personnage.

**À faire.**
- **Lire d'abord** : `src/server/services/detournerLAttaque.ts`, `src/server/services/opportunite.ts`, `src/core/rules/maledictionDuLycanthrope.ts`, la section « Les trois limites tranchées » de [V4-184](184-les-actions-de-monstres-a-declencheur-suite-2.md).
- **Réactions d'un PNJ contre l'attaque d'un autre PNJ** en solo : Parade, Détourner l'attaque contre un allié du personnage, Dévier le projectile.
- **La malédiction à la table** : la Morsure qui maudit un PJ (la sauvegarde passe par la demande au PJ) pose l'effet `curse` ; un PJ maudit à 0 PV devient lycanthrope sous la coupe du MJ (sa ligne passe au MJ, 10 PV).
- **Un PNJ maudit** (compagnon humanoïde du personnage) : l'effet sur sa fiche, et sa bascule à 0 PV.
- Le soleil et l'eau courante qui empêchent la Fuite brumeuse du vampire ; Dissipation de la magie au-delà du niveau 3 (le test de caractéristique).

**Critères d'acceptation.**
- Chaque geste a son test (noyau d'abord) ; `npm run typecheck && npm run lint && npm run test` passent.
