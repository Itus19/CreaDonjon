# ☐ V3.2-157 — Ce que le personnage fait devant un PNJ change ce qu'il ressent · `M` · **avec** modèle IA · Modèle conseillé : Opus

Thème : [09-ecran-de-jeu](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Trouvé en codant V3.2-154 (6 décembre) : en solo, aucun geste du personnage n'écrit de souvenir dans `attitude_events` chez les PNJ qui le voient. Rendre une bourse, insulter, menacer : l'attitude ressentie ne bouge pas, et la rubrique « Ce qui a changé son attitude » du volet reste vide. `specs/psyche-pnj.md` §5 le prévoit : un cran appliqué et journalisé, deux crans et plus signalés à la personne qui joue.

**À faire.**
- La narration propose un changement d'attitude d'un présent envers le personnage (axe et sens en bande, jamais un nombre), avec la cause en une phrase ; le moteur pose le chiffre, borne l'amplitude et écrit le souvenir (`addAttitudeEvent`, origine `ai`, lié au tour).
- Consigné dans `ai_proposals` (règle 9), défait par « Annuler ce tour » par un souvenir compensatoire, comme la façade (V3.2-15).
- Règles 8, 9 ; ADR 0111 (façade), `specs/psyche-pnj.md` §1.5 et §5.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [ ] Un geste vu par un PNJ écrit un souvenir lié au tour, que son volet montre dans « Ce qui a changé son attitude ».
- [ ] Un changement de deux crans ou plus est signalé ; « Annuler ce tour » le défait.

**Dépend de.** V3.2-154.

**Ce qui a été fait** (à remplir à la clôture).
