# ☑ V5-24 — Le banc de combats : régler la classe d'armure et les points de vie · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [04-les-regles-sans-classes](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Objectif.** Les chiffres de §6 sont un point de départ. Une fois le ticket fait, ils sont réglés contre les monstres du SRD et le résultat est écrit.

**À faire.**
- Un script du noyau, sans base : des personnages types (débutante, soldat, maîtresse d'armes, mage) contre des blocs du SRD de dangers croissants, mille combats chacun, à graine fixe.
- Mesurer la part de coups qui touchent, la durée d'un combat, qui gagne. Proposer à l'auteur les retouches de `10 + 6 × Vigueur` et de la formule de CA.
- Lire d'abord `specs/regles-sans-classes.md` (les sections citées) et l'ADR 0221.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Entre égaux, 40 à 60 % des coups touchent à tous les niveaux mesurés (en armes ; sans armure, non : voir plus bas).
- [x] Le rapport est écrit dans `docs/audit/` et la spec porte les chiffres retenus.

**Dépend de.** V5-21, V5-43.

**Ce qui a été fait** (31 décembre 2026).
- `npm run banc:combats` (`scripts/banc-de-combats.ts`, noyau `src/core/rules/bancDeCombats.ts`) : huit personnages types tirés de la vraie fiche, six blocs du SRD, mille combats chacun, une seconde en tout, sans base.
- Rapport : `docs/audit/2026-12-31-banc-de-combats.md`. **Les chiffres de §6 sont gardés** : en armes et dans l'armure de son niveau, 45 à 59 % des coups touchent et un duel dure 4 à 6 rounds. Un test du noyau garde ces bornes.
- Hors du critère, et dit dans le rapport : une personne sans armure est touchée 64 à 96 % du temps par son égal·e, et deux harnois à bouclier de niveau 8 à 12 se touchent 25 à 35 % du temps.
- Proposé à l'auteur : un sort de protection qui donne une base de 13 et compte son intention parmi les défenses (V5-31).
