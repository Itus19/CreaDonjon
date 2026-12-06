# ☐ V3.2-132 — Afficher le plan de ville, au fil des découvertes · `M` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [14-plans-d-espace](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

- Le plan de ville s'affiche dans le volet de la carte, dessiné selon l'ADR 0133 (V3.2-140) ; seules les rues et les bâtiments découverts sont dessinés (brouillard de guerre, ADR 0117), filtrés côté serveur.
- Le service lit la ville (bloc `settlement`) et ses lieux (relation `part_of`, genre par `placeTypeOf`, dans l'ordre de création), puis appelle `planDeVille` et `batimentsDesLieux` (V3.2-130, 131).

**Sous-tâches Haiku** : planche du catalogue.

**Critères d'acceptation**
- [ ] Un bâtiment non découvert n'est jamais envoyé au client.

**Dépend de.** V3.2-131.
