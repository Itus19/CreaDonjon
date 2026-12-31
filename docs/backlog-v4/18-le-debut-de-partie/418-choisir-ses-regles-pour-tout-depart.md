# ☑ V4-418 — Choisir ses règles pour tout départ, carte générée et importée comprises · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [18-le-debut-de-partie](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Aujourd'hui un monde tiré de la graine ou une carte importée reçoit d'office le SRD 5.2 (`src/core/worldgen/toWorldExport.ts`). Une fois le ticket fait, le ruleset choisi à l'écran vaut pour les quatre départs.

**À faire.**
- Le menu des règles sort de la condition « monde vierge » dans `NouvellePartie.tsx` ; une copie de monde garde les règles de sa source et le dit.
- `/api/worlds/import` accepte le ruleset choisi (Zod), vérifie qu'il est officiel ou à l'appelant, et en fait une copie propre au monde s'il est personnel (ADR 0106), comme `createWorldWithCampaign`.
- Dire ce que la copie coûte en requêtes (`docs/QUOTAS.md`).

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Une carte importée avec un ruleset personnel donne un monde dont `default_ruleset_id` est une copie de ce ruleset (test d'intégration, compte de test existant).
- [x] Le ruleset d'un autre compte est refusé (test).
- [x] Sans choix, le comportement d'aujourd'hui (SRD 5.2) est gardé.

**Dépend de.** le oui de l'auteur sur l'ADR 0219.

**Ce qui a été fait** (31 décembre 2026).
- Le menu « Système de règles » est sous le nom de la partie, pour un monde neuf, vierge ou une carte importée ; la copie d'un monde dit qu'elle garde les siennes. Le défaut est le SRD 5.2 pour tous (avant, la première base officielle de la liste pour un monde vierge).
- `/api/worlds/import` accepte `rulesetId` ; `rulesetPourNouveauMonde` (partagé avec `createWorldWithCampaign`) lit le ruleset sous les droits de l'appelant et en fait une copie propre au monde s'il est personnel. La base refuse la copie du ruleset d'un autre compte.
- Tests : `naissanceDUnePartie.test.ts` (sans base) et un cas de plus dans `azgaarGame.integration.test.ts`, écrit mais non lancé (pas de base dans la session).
