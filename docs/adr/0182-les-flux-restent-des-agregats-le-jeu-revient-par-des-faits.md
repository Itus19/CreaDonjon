# 0182 — Les flux restent des agrégats, le jeu revient dans la simulation par une liste fermée de faits

**Date :** 2026-12-21
**Statut :** proposée (V4-213, Fable). Prolonge les ADR 0137 (le moteur d'histoire), 0150 (l'économie des denrées) et 0115 (le régime d'une ville). Choix de l'auteur du 20 décembre notés dans `docs/audit/2026-12-20-simulation-profonde.md` §9.

## Contexte

L'auteur veut une simulation profonde, d'où l'histoire émerge (20 décembre 2026). L'état des lieux montre que les couches existent mais ne se parlent pas assez : le trafic d'un lien est calculé puis oublié, aucun groupe ne dure, la drogue et la servitude n'existent pas, ce que fait le personnage ne revient jamais dans le pas annuel, et la richesse ou la stabilité se mesurent deux fois (dans l'histoire et dans le régime d'une ville) sans règle de préséance. Dix tickets (V4-214 à V4-223) touchent l'histoire, l'économie, la vie du monde et les règles en même temps : sans modèle commun, ils s'empileraient.

## Options

**Les flux.**
- **A — Suivre des objets** : chaque caravane, chaque captif, chaque ballot. Refusé : lourd, hors budget (`specs/histoire-du-monde.md` §12.9), et invisible à hauteur de personnage.
- **B — Des agrégats par lien et par année, matérialisés près du personnage.** Retenu.

**Le retour du jeu.**
- **A — Écrire dans l'instantané à chaque geste du personnage.** Refusé : chaque geste réécrirait un gros bloc, l'ordre d'application dépendrait de l'ordre des tours, et rien ne dirait d'où vient un changement.
- **B — Une liste fermée de faits, accumulés puis appliqués au pas suivant.** Retenu.
- **C — Ne rien faire revenir.** Refusé : c'est l'état d'aujourd'hui, et le monde ne répond pas.

**Les mesures partagées.**
- **A — Deux mesures qui dérivent chacune de son côté.** Refusé : c'est l'état d'aujourd'hui.
- **B — Tout mettre dans l'histoire**, crime et emprise compris. Refusé : il faudrait simuler sept agrégats pour 700 villes sur 2 000 ans, pour un détail qui ne sert qu'au présent.
- **C — Une source par mesure, l'autre côté s'en déduit.** Retenu.

## Décision

1. **Un flux est un nombre par lien et par année**, jamais un objet suivi au loin. Tout ce que le thème ajoute se range dans un seul de trois tiroirs : **recalculé** (le trafic, la garde, la misère, le calendrier des passages, la force du marché noir : des fonctions pures de l'instantané, règle 16), **gardé** (ce qui a une durée et une cause : l'usage et le genre d'un lien, une foire, une bande, la part de consommateurs, la part de personnes asservies, le statut légal d'un commerce : dans l'état de la simulation), **matérialisé** (ce que le personnage croise, tiré à graine fixe à la découverte).
2. **Les mesures communes n'ont qu'une formule** (`misere`, `garde`, `trafic`), dans un seul fichier du noyau.
3. **Ce qui se passe en jeu revient par une liste fermée de « faits qui pèsent »** : mort d'un notable, réserves détruites, richesse déplacée, bande touchée, captifs libérés, choc de régime, fléau porté, haut fait. Le moteur les écrit (jamais l'IA, règle 9), au-dessus d'un seuil ; ils se cumulent par genre, sujet et année ; ils s'appliquent **au début du pas annuel suivant** (ou au rattrapage de la ville, pour les faits locaux), triés par identifiant, puis disparaissent dans la même écriture que l'instantané. Chacun entre au journal avec la cause `personnage` ou `vie_du_monde`.
4. **Une seule source par mesure.** L'histoire fait foi pour la population, les réserves, le maître, la guerre, la richesse et la stabilité ; le régime de la ville en **hérite**, et cet héritage devient vivant (la différence d'héritage s'ajoute à l'équilibre à chaque pas). La vie du monde fait foi pour le crime, l'emprise, la corruption, la légitimité et la cohésion ; l'histoire n'en garde rien et se sert de `garde` et de `misere`. Les chocs de la vie du monde remontent par le fait `choc_de_regime`.
5. **Listes fermées** : cinq crans de trafic, cinq genres de bandes, quatre commerces de l'ombre, cinq statuts légaux (dont « encadré » et « tenu par l'État », qui rejoignent les politiques de l'ADR 0150), huit formes de servitude (partagées avec V4-50), huit faits qui pèsent, sept pentes de la condition matérielle.
6. **Le tamis du présent ne crée aucun fait** : il choisit des fils parmi les faits simulés proches et les montre par les moyens existants (rumeur, demande, événement, détail à raconter).
7. **Aucune migration n'est prévue.** Les morceaux d'état nouveaux sont des clés facultatives de l'instantané (comme `religions`) ; les faits en attente et la mémoire du tamis vivent dans des données déjà en JSON. Deux tickets peuvent en demander une et le disent : V4-221 (les exceptions de condition d'une personne) et V4-220 (si aucun rangement existant ne convient aux faits en attente). Ils s'arrêtent alors et demandent, avec le SQL complet.

## Conséquences

- Une route fréquentée, une bande, une ville rongée ou une révolte servile ont toujours une cause au journal, et le banc de cohérence (V4-223) le vérifie sur vingt graines.
- Le monde répond au personnage avec un an de retard au plus, une saison pour une ville où il revient : c'est voulu, le pas reste annuel.
- Quatre couches de plus dans le pas annuel (routes, bandes, vice, servitude), 120 ms de plus au plus sur Anteau à 2 000 ans.
- Les chiffres de jeu (dépendance, prix des drogues, peines) restent des données du ruleset personnel, validées par l'auteur (règle 8) ; le moteur n'en fixe aucun en dur.
- Contenus durs : les faits existent dans la simulation ; le récit les montre selon les réglages de contenu de la partie, avec les bornes de V4-50.
- Détail : `specs/histoire-du-monde.md` §13, `specs/economie-des-denrees.md` §3.3 et §6.2, `specs/vie-du-monde.md` §16 et §17.
- Précision apportée par V4-220 (28 décembre 2026) : les faits en attente ne se retirent pas dans l'écriture de l'instantané. Chacun porte son année, et seul le pas de cette année l'applique ; la garantie « jamais deux fois » vient de l'année déjà vécue que garde l'instantané. Aucune migration.
