# ☐ V5-94 — Réglages du monde, modèles de fiche et stations de radio reviennent aussi · `S` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [02-le-wiki-hors-ligne](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Objectif.** Le calendrier, l'ordre des genres, le message d'accueil, les modèles de fiche et les stations du monde se retouchent en préparant. Ils doivent suivre la même règle que le reste au lieu de rester bloqués sur la machine. Demande de l'auteur du 7 décembre 2026 (ADR 0141) ; conception : V5-6, ADR 0242, `specs/wiki-hors-ligne.md`.

**À faire.**
- La ligne `worlds` champ par champ (§3.2) : `owner_id`, `slug` et `default_ruleset_id` ne montent jamais.
- `entity_templates` et `world_radio_stations` : lignes entières.
- Leurs conflits passent par l'écran de V5-92, sans écran nouveau.

**Sous-tâches Haiku** : lancer les vérifications, cocher le backlog.

**Critères d'acceptation**
- [ ] Le calendrier modifié hors ligne monte ; modifié des deux côtés, il sort en conflit.
- [ ] Un modèle de fiche créé hors ligne existe en ligne après le retour.
- [ ] `owner_id` modifié à la main sur la machine ne monte pas (test).

**Dépend de.** V5-91, V5-92.

**Ce qui a été fait** (à remplir à la clôture).
