# ☐ V4-230 — L'écran de conversation : choisir un sujet, lire la réponse · `M` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [04-le-moteur-prepare-l-ia-raconte](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Une fois le ticket fait, la personne qui joue parle à un présent depuis l'écran solo : elle voit les sujets, en choisit un, lit la réplique dans le fil, et voit ce qu'elle vient d'apprendre.

**Lignes directrices (V4-227).** `specs/module-joueur-et-solo.md` §B4. Les esquisses doivent montrer : un sujet `neuf` et un sujet `aborde` ; le geste d'insister ; l'hésitation, avec l'action Influence proposée et la possibilité de renoncer ; un renvoi vers quelqu'un ; la ligne « appris » (témoignage ajouté au wiki) ; le fait « Quelque chose sonne faux. » ; la personne qui prend congé, patience épuisée ; la liste des sujets montrée après une phrase non reconnue. L'écran ne reçoit ni couche, ni issue, ni patience chiffrée.

**À faire.**
- **Esquisses d'abord**, choix de l'auteur avant de coder : où s'ouvre la conversation (volet de la personne, ou sous la barre de saisie), comment se montrent les sujets neufs, un sujet gardé (avec son test d'Influence), et la fin de la conversation.
- Chercher d'abord au catalogue (`docs/CHARTE-UI.md` §9). Un sujet gardé prend l'une des sept formes de `specs/grammaire-des-mecaniques.md` (ADR 0179).
- Une route serveur validée par Zod (règle 4) ; aucun accès à la base depuis le composant (règle 21).
- Visible aux quatre crans : avec un modèle, le récit suit la réplique.
- Aucun sondage : la liste des sujets arrive avec la réponse du tour (`docs/QUOTAS.md`).

**Sous-tâches Haiku** : libellés dans `messages/`, planche du catalogue.

**Critères d'acceptation**
- [ ] Parler à un présent, choisir trois sujets et prendre congé, au clavier comme à la souris.
- [ ] La barre de saisie reste utilisable pendant la conversation : une phrase tapée et un sujet choisi mènent au même échange.
- [ ] Un sujet neuf se distingue d'un sujet déjà traité.
- [ ] Ce que la réponse a fait découvrir apparaît dans le wiki du personnage sans recharger la page.
- [ ] Au cran `aucun`, toute la conversation se joue sans appel d'IA (test).

**Dépend de.** V4-228, V4-229.

**Ce qui a été fait** (à remplir à la clôture).
