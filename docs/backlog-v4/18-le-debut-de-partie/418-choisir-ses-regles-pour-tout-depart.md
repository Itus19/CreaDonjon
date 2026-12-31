# ☐ V4-418 — Choisir ses règles pour tout départ, carte générée et importée comprises · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [18-le-debut-de-partie](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Aujourd'hui un monde tiré de la graine ou une carte importée reçoit d'office le SRD 5.2 (`src/core/worldgen/toWorldExport.ts`). Une fois le ticket fait, le ruleset choisi à l'écran vaut pour les quatre départs.

**À faire.**
- Le menu des règles sort de la condition « monde vierge » dans `NouvellePartie.tsx` ; une copie de monde garde les règles de sa source et le dit.
- `/api/worlds/import` accepte le ruleset choisi (Zod), vérifie qu'il est officiel ou à l'appelant, et en fait une copie propre au monde s'il est personnel (ADR 0106), comme `createWorldWithCampaign`.
- Dire ce que la copie coûte en requêtes (`docs/QUOTAS.md`).

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [ ] Une carte importée avec un ruleset personnel donne un monde dont `default_ruleset_id` est une copie de ce ruleset (test d'intégration, compte de test existant).
- [ ] Le ruleset d'un autre compte est refusé (test).
- [ ] Sans choix, le comportement d'aujourd'hui (SRD 5.2) est gardé.

**Dépend de.** le oui de l'auteur sur l'ADR 0219.

**Ce qui a été fait** (à remplir à la clôture).
