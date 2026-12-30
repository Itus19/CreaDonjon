# ☐ V4-323 — Retirer l'ancien récit structuré : un seul chemin, moins de code · `M` · **avec** un modèle IA joignable · Modèle conseillé : Opus

Thème : [15-la-plume-du-moteur](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Spec.** `specs/plume-du-moteur.md` §11 · ADR 0198 · audit `docs/audit/2026-12-30-recit-sans-ia.md`.

**Objectif.** L'ancien appel où l'IA proposait des données avec le récit (`recit.ia_propose`, cran grand) ne devait rester « que le temps que le moteur reprenne ce qu'il proposait » (ADR 0148). Une fois le ticket fait, il n'y a plus qu'un chemin : le moteur décide, la plume écrit, et un modèle, s'il y en a un, conte ou reformule.

**À faire.**
- **Avant tout : le oui de l'auteur**, après qu'il a joué au moins une séance avec la plume. Ce ticket supprime du code ; il ne part pas d'office.
- Relever ce que l'ancien chemin propose encore que le moteur ne décide pas (`npc_reaction`, `world_note` d'après V4-24) : le reprendre dans le moteur ou l'abandonner, au choix de l'auteur.
- Retirer `recit.ia_propose`, `soloNarrationProposal.ts`, l'ancien prompt et ses lectures, leurs tests et leurs réglages d'écran ; les parties qui l'avaient passent au récit en texte simple.
- Mettre à jour `docs/ARCHITECTURE.md`, l'ADR 0148 (note de clôture) et `CLAUDE.md` (« Le cap du mode solo »).

**Sous-tâches Haiku** : recenser les usages de `ia_propose` et de `soloNarrationProposal`.

**Critères d'acceptation**
- [ ] Plus aucune sortie de modèle n'est relue comme une donnée pendant un tour (test, et recherche dans le code).
- [ ] Une partie ancienne réglée sur l'ancien chemin s'ouvre et se joue (test).
- [ ] Le nombre de lignes retirées est écrit dans le ticket.

**Dépend de.** V4-319, V4-306, et le oui de l'auteur.
