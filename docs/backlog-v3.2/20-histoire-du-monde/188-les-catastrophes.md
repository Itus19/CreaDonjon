# ☐ V3.2-188 — Les catastrophes : crues, séismes, éruptions, incendies, épidémies qui voyagent · `M` · sans modèle IA · Modèle conseillé : Fable

Thème : [20-histoire-du-monde](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Aucune catastrophe n'existe dans l'histoire du monde. Chacune doit avoir des conditions (un fleuve pour une crue, un volcan pour une éruption) et des effets chiffrés.

Spec : [`specs/histoire-du-monde.md`](../../../specs/histoire-du-monde.md) · ADR 0137.

**À faire.**
- `sim/catastrophes.ts` : la table de la spec §5.3, fréquences de base réglables.
- L'épidémie voyage par les routes et les ports, d'année en année, puis s'éteint.
- Effets sur la population, les réserves, la richesse, les murailles ; une ville peut être ruinée.

**Sous-tâches Haiku** : rien

**Critères d'acceptation**
- [ ] Aucune catastrophe ne tombe hors de ses conditions (test par genre).
- [ ] Une épidémie partie d'une ville touche des villes reliées les années suivantes, pas les villes isolées (test).
- [ ] L'aperçu montre, siècle par siècle, le nombre de catastrophes par genre.

**Dépend de.** V3.2-186.

**Ce qui a été fait** (à remplir à la clôture).
