# ☐ V3.2-186 — Le noyau : l'état du monde simulé, le pas annuel et le journal · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [20-histoire-du-monde](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Le simulateur actuel tire tout dans un seul générateur et ne garde aucun état : rien ne peut monter ni descendre. Il faut le socle sur lequel les couches 187 à 192 se branchent.

Spec : [`specs/histoire-du-monde.md`](../../../specs/histoire-du-monde.md) · ADR 0137.

**À faire.**
- `src/core/worldgen/history/sim/etat.ts` : l'état numérique (régions, villes, États, peuples, fléaux), construit depuis le monde abstrait.
- `sim/pas.ts` : le pas annuel, les couches dans l'ordre de la spec §5, une graine par couche et par année.
- Un journal d'événements typés avec leur cause structurée et leur importance.
- `simulateHistory` garde sa signature et son type `Chronicle` ; fondations, règnes et guerres de la couche 1 passent par le pas annuel.
- `npm run apercu:histoire` : un tableau par siècle (population totale, États vivants, événements par genre).
- Mesure du temps sur Anteau à 300 et 2 000 ans, notée dans la spec §9.
- Tests d'abord (noyau pur).

**Sous-tâches Haiku** : rien

**Critères d'acceptation**
- [ ] Même monde, même graine, même durée : même journal (test).
- [ ] Désactiver une couche ne change pas les tirages des autres (test).
- [ ] 2 000 ans tournent en moins de 3 s sur Anteau (mesure notée).

**Dépend de.** V3.2-185 (choix de l'auteur).

**Ce qui a été fait** (à remplir à la clôture).
