# ☐ V4-192 — Les sorts de classe des niveaux 0 à 3 qui restent · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Les aptitudes des douze classes sont jouables, mais pas leurs listes de sorts : le relevé SRD (`docs/couverture-srd.md`, 16 décembre) compte 117 sorts des niveaux 0 à 3 non jouables, et des listes de classe jouables à 30-55 % (paladin 14/34, rôdeur 11/38, barde 35/116). Une personne qui joue un paladin ou une rôdeuse lance encore Bénédiction ou Peau d'écorce « laissé au récit ». Demande de l'auteur du 16 décembre (continuer le bloc « Toutes les règles jouables », rendre les classes jouables à 100 %).

**À faire.**
- Écrire en briques (`data/srd/spell-effects-2024.json`, charge v2) les sorts des niveaux 0 à 3 qui restent, **liste du paladin d'abord, puis celle du rôdeur**, puis les autres listes par ordre de manque : effets qui durent (modificateurs, état, effet de chaque tour, sauvegarde refaite), fin d'effet, sauvegarde, ou effet décrit quand le sort n'a aucune conséquence de règle (ADR 0059).
- Un sort à effet qui dure (genre `buff`) se joue en solo par l'exécuteur (V4-120) et à la table par une carte : sa carte (bloc `activation`) se déduit à l'import de sa charge, sans la réécrire à la main.
- Ce qui manque au moteur pour un sort se code dans le noyau d'abord, tests en premier, en réutilisant les briques (V4-54, V4-61).
- Une interface nouvelle passe d'abord par des esquisses montrées à l'auteur.
- Après fusion : import des sorts (`--only=Spells`), relevé de couverture régénéré, Project status republié.

**Sous-tâches Haiku** : régénérer le relevé de couverture, cocher le backlog.

**Critères d'acceptation**
- [ ] La liste du paladin des niveaux 1 à 3 est jouable en entier (relevé de couverture), sauf ce que les Limites nomment avec son ticket.
- [ ] La liste du rôdeur des niveaux 1 à 3 est jouable en entier, mêmes réserves.
- [ ] En solo, Bénédiction lancée sur trois alliés ajoute 1d4 à leurs attaques et sauvegardes, et tombe avec la concentration (test).
- [ ] À la table, un sort à effet qui dure a sa carte sur la fiche (test de la déduction).
- [ ] Tests du noyau d'abord ; `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-120, V4-108, V4-110, V4-112.
