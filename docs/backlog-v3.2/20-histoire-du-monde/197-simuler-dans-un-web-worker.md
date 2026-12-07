# ☐ V3.2-197 — La simulation tourne dans un Web Worker, avec une barre d'avancement · `S` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [20-histoire-du-monde](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** À 2 000 ans, le vrai moteur peut prendre quelques secondes : l'écran d'import ou de nouvelle partie ne doit pas geler.

Spec : [`specs/histoire-du-monde.md`](../../../specs/histoire-du-monde.md) · ADR 0137.

**À faire.**
- Un Web Worker qui appelle le noyau, avec messages d'avancement par siècle.
- Une barre d'avancement à l'écran d'import et de nouvelle partie. **Esquisses d'abord**, choix de l'auteur avant de coder.

**Sous-tâches Haiku** : Planche du catalogue de la barre d'avancement.

**Critères d'acceptation**
- [ ] L'écran reste réactif pendant une simulation de 2 000 ans (à l'écran).
- [ ] L'avancement s'affiche siècle par siècle (à l'écran).

**Dépend de.** V3.2-186, V3.2-184.

**Ce qui a été fait** (à remplir à la clôture).
