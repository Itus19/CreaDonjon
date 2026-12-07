# ☐ V3.2-187 — Le climat et les récoltes : siècles froids, sécheresses, hivers volcaniques · `M` · sans modèle IA · Modèle conseillé : Fable

Thème : [20-histoire-du-monde](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Rien ne simule le climat : une sécheresse ou un siècle froid ne peut pas affamer un royaume. La carte Azgaar donne pourtant la température et les précipitations de chaque cellule, et ses volcans.

Spec : [`specs/histoire-du-monde.md`](../../../specs/histoire-du-monde.md) · ADR 0137.

**À faire.**
- Import Azgaar : température, précipitations, altitude, fleuve et côte de chaque ville, provinces (régions), volcans (`markers`). Champs facultatifs du monde abstrait : un monde fait à la main tourne sans.
- `sim/climat.ts` : anomalie globale lente, anomalie régionale, éruptions (spec §5.1).
- `sim/recoltes.ts` : récolte par région selon le biome et l'écart au climat, réserves et famine (§5.2).
- Le climat du présent est rendu dans la chronique pour la météo (branchement dans V3.2-195).

**Sous-tâches Haiku** : rien

**Critères d'acceptation**
- [ ] Sur un monde de 2 000 ans, l'anomalie globale a au moins un creux et un sommet marqués (test sur graine fixe).
- [ ] Une éruption refroidit le monde un à trois ans et fait chuter les récoltes alentour (test).
- [ ] Une famine naît seulement quand les réserves et le commerce manquent (test).

**Dépend de.** V3.2-186.

**Ce qui a été fait** (à remplir à la clôture).
