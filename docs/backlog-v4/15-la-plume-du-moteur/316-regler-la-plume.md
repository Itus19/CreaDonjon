# ☐ V4-316 — Régler la plume : richesse du texte, registre, voix écrites · `S` · sans modèle IA · Modèle conseillé : Sonnet (esquisses d'abord)

Thème : [15-la-plume-du-moteur](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Spec.** `specs/plume-du-moteur.md` §8 et §9 · ADR 0198.

**Objectif.** Les briques de la plume ont des réglages (registre, personne du récit, voix et accents écrits, touches sensibles) que personne ne peut toucher. Une fois le ticket fait, ils se règlent avec le récit, au début de la partie et en cours de jeu.

**À faire.**
- Esquisses d'abord, à côté de la rangée des crans (V4-17, V4-225) : la plume vaut à tous les crans, y compris « sans récit ».
- Réglages : richesse (sobre, détaillée), registre, personne du récit, voix et accents (« marquées », « légères », « non »), voir la cause d'un détail sensible.
- Un aperçu : le même tour d'exemple récrit à chaque changement de réglage, sans appel au serveur si possible.
- Les réglages vivent dans `table_settings.recit` (pas de migration). Catalogue à jour.

**Sous-tâches Haiku** : reporter les libellés dans `messages/` ; mettre la planche du catalogue à jour.

**Critères d'acceptation**
- [ ] Chaque réglage change l'aperçu tout de suite.
- [ ] Un réglage changé en cours de partie vaut dès le tour suivant.
- [ ] La planche du catalogue est à jour.

**Dépend de.** V4-308, V4-309.
