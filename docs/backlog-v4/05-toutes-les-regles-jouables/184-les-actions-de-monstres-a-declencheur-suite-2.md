# ☐ V4-184 — Les actions de monstres à déclencheur, suite 2 : regards, réactions et actions bonus particulières, renforts · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Catalogue : [briques-de-regles.md](../../briques-de-regles.md)

**Objectif.** Né de V4-176 (13 décembre 2026), qui a joué le Moulinet du gnoll et de la hyène géante et Détourner l'attaque du chef gobelin. Reste ce que la couverture affiche encore « décrite » parmi les actions à déclencheur (`docs/couverture-srd.md`, brique `monster_action`).

**À faire.**
- **Lire d'abord** : `docs/adr/0171-engloutir-et-se-fractionner.md` (et son amendement V4-176), `src/core/rules/declencheursDeMonstre.ts`, `src/core/rules/actionBonusPnj.ts`, `src/core/rules/reactionsAuxEvenements.ts`.
- **Regards et cris à déclencheur** : Regard troublant (diable des chaînes), Cri (criard, `no_combat_effect`), Nuage d'encre (pieuvres), Regard effroyable (momie).
- **Réactions particulières** : Protection (gardien protecteur), Dévier le projectile (géant de pierre), Antennes réflexes (oxydeur), Poursuite (nalfeshnee).
- **Actions bonus particulières** : Piqué (rukh), Ramener (ettercap, enlaceur), Marche des arbres, Saut éthéré, Bulles, Disparition, Consumer la vie, Cri de guerre (géant du givre) ; les sauvegardes en action bonus (Gémissement, Regard pétrifiant, Cauchemar) au tour solo.
- **Sorts de renfort, la suite** (Bénédiction et Sanctuaire sont joués en solo depuis V4-176) : Invisibilité, Arme spirituelle, Restauration partielle, Dissipation de la magie ; Sanctuaire contre un sort du personnage, et sa durée d'une minute (la marque tient jusqu'à ce que le protégé attaque) ; la Bénédiction d'un PNJ sur le personnage (sa fiche ne lit pas la marque) ; ces renforts à la table.
- **Engloutir, la suite** : la grenouille et le crapaud géants (une action, sans sauvegarde), le kraken (des dégâts d'abord) ; un PNJ englouti qui fait régurgiter ; l'abri de l'engloutissement contre un sort du personnage en solo.
- **Le trajet d'un téléport** (il suit aujourd'hui le chemin à pied) ; **la taille d'une forme** (l'hybride de taille G d'un lycanthrope, les formes du vampire).
- **Les états à durée en tours** (« until the end of the cloaker's next turn ») : Gémissement, Regard effroyable ; l'immunité de 24 h après une réussite ; Effroi et Visage troublant à la table (en solo depuis V4-176), et leur fin d'office après 1 minute.
- **Limites de V4-176** : Détourner l'attaque à la table, contre un sort à jet d'attaque, contre l'attaque d'un allié du personnage, et quand le coup aurait raté (le moteur ne le joue que s'il touche, comme la Parade) ; l'abri de l'allié qui prend la place.

**Critères d'acceptation**
- [ ] En solo, une pieuvre géante lâche son Nuage d'encre et s'éloigne, et un fanatique de secte fait paraître son Arme spirituelle.
- [ ] `docs/couverture-srd.md` est régénéré ; la part des monstres jouables monte.
- [ ] Tests du noyau d'abord ; `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-176.
