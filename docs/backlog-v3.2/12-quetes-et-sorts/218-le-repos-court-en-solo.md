# ☑ V3.2-218 — Le repos court en solo, et Restauration magique · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [12-quetes-et-sorts](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Trouvé en évaluant les règles du magicien (7 décembre) : le solo connaît le repos long (« je dors »), pas le repos court. Restauration magique ne peut donc jamais servir, et le Second souffle du guerrier ne se recharge qu'au repos long.

**À faire.**
- « Je me repose une heure » (ou « je fais une pause », « repos court ») : le moteur décide le repos court, hors combat, une heure d'horloge, et applique celui de la fiche (`takeShortRest` : dés de vie, ressources `short_rest`).
- Restauration magique (`wizard-arcane-recovery`) : ressource d'une utilisation par repos long ; au repos court, si des emplacements sont dépensés, le moteur récupère d'office les meilleurs emplacements permis (niveaux cumulés ≤ moitié du niveau de magicien arrondie au supérieur, aucun de niveau 6 ou plus) et le dit (décision de l'auteur, 7 décembre : pas d'écran).
- Bloc `playable-2024.json` pour la règle, et une brique d'effet « rendre des emplacements » si elle manque.

**Critères d'acceptation**
- [x] Tests du noyau : la phrase du repos court, sa durée, les dés de vie dépensés, le choix des emplacements rendus.
- [ ] À jouer, après `npm run ingest:srd` : un repos court en solo recharge le Second souffle et applique Restauration magique une fois par repos long.

**Dépend de.** Rien.

**Ce qui a été fait.** 7 décembre 2026, avec V3.2-217. `src/core/rules/shortRest.ts` (phrase, durée, dés de vie, emplacements de Restauration magique, phrase du fil) ; `turnLoop.ts` décide le repos court quand le sommeil n'est pas demandé, fait passer l'heure, puis applique `takeShortRest` (nouveaux paramètres `advanceClock`, `arcaneRecovery`) ; `data/srd/playable-2024.json` déclare la ressource `arcane-recovery` (une par repos long). Les dés de vie : ceux que le joueur nomme (« en dépensant 1 dé de vie », « sans dé de vie »), sinon autant que la blessure en absorbe en moyenne. À la table, le bouton « Repos court » ne l'applique pas : la personne qui joue garde son choix. Aucune brique « rendre des emplacements » : la règle est jouée en code par le moteur du repos, sa ressource la limite.
