# ☐ V4-198 — Le monde répond aux sorts, les restes : PNJ illusionnistes, objets magiques, horloge de la table · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Catalogue : [briques-de-regles.md](../../briques-de-regles.md)

**Objectif.** Ce que V4-196 a laissé en limites.

**À faire.**
- **PNJ** : un PNJ lanceur pose une illusion (sorts de PNJ, `npcSpells.ts`, après la PR 402) ; elle trompe le personnage jusqu'à son Étude.
- **Objets magiques** : Tarot fantasmagorique et Mimique (G2), Carafe intarissable (G1) — l'activation d'un objet magique hors sort, en solo puis à la table.
- **La table** : la durée d'une illusion et du Verrou magique réprimé (10 minutes) sans horloge à la minute ; « Sortir » du sac en combat compte l'action Utiliser ; une Téléportation à la table déplace le groupe (pas seulement le fait).
- **Provenance** : poser `taken_from` aussi sur un objet trouvé ou reçu (pas seulement acheté en solo).

**Critères d'acceptation**
- [ ] Un PNJ qui sait Image silencieuse la pose en solo, et le personnage la perce par l'Étude ou le toucher.
- [ ] Tests du noyau d'abord ; `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-196, PR 402.
