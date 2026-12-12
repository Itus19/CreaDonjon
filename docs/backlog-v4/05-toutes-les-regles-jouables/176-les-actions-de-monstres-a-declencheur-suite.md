# ☐ V4-176 — Les actions de monstres à déclencheur, suite : regards, réactions et actions bonus particulières, renforts · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Catalogue : [briques-de-regles.md](../../briques-de-regles.md)

**Objectif.** Ce que V4-142 (12 décembre, ADR 0171) a laissé, après avaler et se fractionner : les actions bonus et réactions des monstres du SRD 2024 qui restent affichées avec la puce « décrite » (`docs/couverture-srd.md`, brique `monster_action`).

**À faire.**
- **Lire d'abord** : `docs/adr/0171-engloutir-et-se-fractionner.md`, `src/core/rules/declencheursDeMonstre.ts`, `src/core/rules/actionBonusPnj.ts`, `src/core/rules/reactionsAuxEvenements.ts` (brique A8, V4-109).
- **Regards et cris à déclencheur** : Regard troublant (diable des chaînes, au début du tour du personnage), Cri (criard, sans effet de combat : `no_combat_effect`), Nuage d'encre (pieuvres), Regard effroyable (momie).
- **Réactions particulières** : Détourner l'attaque (chef gobelin), Protection (gardien protecteur), Dévier le projectile (géant de pierre), Antennes réflexes (oxydeur), Poursuite (nalfeshnee).
- **Actions bonus particulières** : Moulinet (Rampage du gnoll et de la hyène géante), Piqué (rukh), Ramener (ettercap, enlaceur), Marche des arbres, Saut éthéré, Bulles, Disparition, Consumer la vie, Cri de guerre (géant du givre) ; les sauvegardes en action bonus (Gémissement, Regard pétrifiant, Cauchemar) au tour solo.
- **Sorts de renfort** lancés en action bonus en solo : Bénédiction, Sanctuaire, Invisibilité, Arme spirituelle, Restauration partielle (Aide divine de l'acolyte et du prêtre).
- **Engloutir, la suite** : la grenouille et le crapaud géants (une action, sans sauvegarde), le kraken (des dégâts d'abord) ; un PNJ englouti qui fait régurgiter ; l'abri de l'engloutissement contre un sort du personnage en solo.
- **Le trajet d'un téléport** (il suit aujourd'hui le chemin à pied) ; **la taille d'une forme** (l'hybride de taille G d'un lycanthrope, les formes du vampire) ; à la table, se cacher reste au MJ.

**Critères d'acceptation**
- [ ] En solo, un gnoll fait son Moulinet après avoir blessé une cible en péril, et un chef gobelin détourne une attaque sur un allié.
- [ ] `docs/couverture-srd.md` est régénéré ; la part des monstres jouables monte.
- [ ] Tests du noyau d'abord ; `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-142.
