# ☑ V3.2-90 — La graine du monde · `S` · sans modèle IA · Modèle conseillé : Opus

Thème : [11-debut-de-partie](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

- Une graine par partie, tirée au hasard à la création ou saisie par la personne qui joue. Elle remplace le `0` de `deriveSeed(0, …)` partout où une personne, une esquisse ou la météo se tire (point 6 ci-dessus).
- Même graine et même monde source : mêmes gens, mêmes caractères, même météo au départ. Une autre graine : un autre monde vivant sur la même carte.
- La graine se lit (et se copie) dans les réglages de la partie ; elle ne se change plus une fois la partie commencée, sinon les PNJ déjà rencontrés changeraient de fiche.
- **Où la ranger** : `table_settings` de la campagne (aucune migration, lu par `parseTableSettings`) ou une colonne de `worlds`. Recommandation : `table_settings`, puisqu'avec V3.2-89 une partie et un monde vont ensemble. Si l'auteur préfère une colonne, c'est une migration, à valider.

**Critères d'acceptation**
- [x] Tests du noyau : deux graines différentes donnent deux occupants différents pour la même auberge ; la même graine donne le même occupant.
- [x] Une partie existante sans graine garde exactement ses PNJ (graine absente lue comme `0`).
