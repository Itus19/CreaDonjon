# ☐ V3.2-199 — Couche 4 : religions qui se répandent, légendes, artefacts · `L` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [20-histoire-du-monde](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Plus tard, après 186 à 196. Les religions de la carte ne bougent pas dans l'histoire, et aucun fait marquant ne devient légende.

Spec : [`specs/histoire-du-monde.md`](../../../specs/histoire-du-monde.md) · ADR 0137.

**À faire.**
- Les religions d'Azgaar se répandent avec les peuples et les conquêtes, se divisent (schismes).
- Les faits les plus importants deviennent des légendes ; certains objets, des artefacts (entités nées à la découverte).

**Lignes directrices (Fable, 7 décembre).** Règles communes : spec §12, et §5.8. À ne commencer qu'après V3.2-192 : la couche doit, elle aussi, finir sur le présent de la carte.

- **Import** : les religions de la carte (`pack.religions` : nom, genre, peuple d'origine, centre) et celle de chaque ville, facultatives.
- **État** : par ville, des parts de religions (comme les parts de peuples, V3.2-189) ; par État, une religion d'État (celle de sa capitale).
- **La diffusion** : les migrants emportent leur religion (même formule que les peuples) ; une ville conquise glisse de 1 % par an vers la religion de son nouveau maître, 3 % si celui-ci est instable et réprime ; une religion « organisée » de la carte gagne aussi le long des routes (0,5 % par an vers les villes reliées où elle est minoritaire).
- **Le schisme** : une religion présente dans deux États en guerre depuis plus de cinq ans, ou tenue par un État qui s'effondre, peut se diviser ; la branche nouvelle prend les villes d'un des camps. Nom tiré du lieu (« rite de … »). Les religions de la carte au présent sont tenues comme les États (V3.2-192) : une religion de la carte peut naître d'un schisme, une religion hors carte s'éteint ou se fond avant le présent.
- **Les légendes** : une fonction pure, après la simulation (pas une couche du pas) : les faits de plus de deux siècles et d'importance 8 ou plus deviennent des légendes. Une légende garde l'identifiant du fait réel et une **déformation structurée** (chiffres grossis, vainqueur magnifié, cause attribuée à un dieu), jamais de prose : c'est le récit qui la raconte, et le MJ voit le fait derrière.
- **Les artefacts** : nés d'un fait (l'épée d'une bataille décisive, la relique d'une sainte d'épidémie, la couronne d'un royaume disparu), avec leur dernier lieu connu (une ruine, un trésor d'État). Ce sont des entités qui naissent à la découverte, comme les ruines (V3.2-194) ; leurs chiffres de jeu viennent des règles, jamais de l'IA (cap du solo).

*Tests.* Ceux du ticket, plus : les parts de religions d'une ville somment à 1 ; au présent, la religion première de chaque ville est celle de la carte ; une légende sans fait réel n'existe pas.

**Sous-tâches Haiku** : rien

**Critères d'acceptation**
- [ ] Une religion s'étend avec une conquête et peut connaître un schisme (test).
- [ ] Une légende cite des faits réels du journal (test).

**Dépend de.** V3.2-191.

**Ce qui a été fait** (à remplir à la clôture).
