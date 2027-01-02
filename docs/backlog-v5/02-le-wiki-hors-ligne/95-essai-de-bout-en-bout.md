# ☐ V5-95 — Essayer le voyage entier, coupures comprises · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [02-le-wiki-hors-ligne](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Objectif.** Chaque pièce est testée seule ; il reste à prouver que le voyage entier tient, avec une autre personne qui écrit à la table pendant l'absence, et une coupure à n'importe quel moment. Demande de l'auteur du 7 décembre 2026 (ADR 0141) ; conception : V5-6, ADR 0242, `specs/wiki-hors-ligne.md`.

**À faire.**
- La méthode d'essai de V5-72 : construction autonome réelle dans le conteneur, deux bases locales, Playwright. Jamais la base en ligne (`docs/QUOTAS.md`, `base-locale-dans-le-conteneur`).
- Scénario : emporter, couper la table, écrire sur la machine (fiche neuve, bloc modifié, bloc supprimé, épingle, relation) ; pendant ce temps un compte de test joueur écrit à la table (même bloc, autre bloc, fiche neuve de même nom) ; rétablir, comparer, arbitrer les trois choix, appliquer.
- Forcer une coupure après chaque pas du §6 et relancer (W9).
- Combler ce que l'essai révèle, dans ce ticket quand cela ne demande ni esquisse ni choix de l'auteur.

**Sous-tâches Haiku** : lancer les vérifications, cocher le backlog.

**Critères d'acceptation**
- [ ] Le scénario passe de bout en bout, et les deux bases ont les mêmes empreintes à la fin.
- [ ] Aucune des cinq coupures ne perd ni ne double une modification.
- [ ] La joueuse de test retrouve en ligne ce qu'elle a écrit, ou le retrouve dans l'historique quand le MJ a gardé sa version.
- [ ] `docs/TESTS.md` dit comment relancer l'essai.

**Dépend de.** V5-91, V5-92, V5-93.

**Ce qui a été fait** (à remplir à la clôture).
