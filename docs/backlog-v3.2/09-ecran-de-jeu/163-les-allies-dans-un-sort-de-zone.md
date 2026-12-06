# ☑ V3.2-163 — Un PNJ compte ses alliés avant un sort de zone, et l'évocateur les épargne · `S` · sans modèle IA · Modèle conseillé : Opus

Thème : [09-ecran-de-jeu](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Écart de V3.2-162 : sur le plan, un PNJ lançait une Boule de feu sur ses propres alliés sans y penser. Gab a choisi le 6 décembre « Compter les alliés contre le sort » : chaque allié touché retire de la valeur au sort, et « Sculpter les sorts » épargne les alliés quand la fiche a ce trait.

**À faire.**
- La valeur d'un sort de zone : dégâts moyens fois (ennemis touchés − alliés touchés) ; un sort qui ne vaut rien n'est pas joué. Un PNJ peut donc sacrifier un allié si la zone prend assez d'ennemis.
- Sculpter les sorts (magicien évocateur, niveau 6, SRD 2024) : pour un sort d'évocation, jusqu'à 1 + le niveau du sort créatures choisies réussissent leur sauvegarde et ne subissent aucun dégât. Le PNJ choisit ses alliés.
- L'école du sort lue dans ses données brutes du SRD ; le trait lu dans la fiche du PNJ.
- Règle 8.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Trois ennemis et deux alliés dans la zone : le sort vaut un ennemi, un sort plus fort à une cible l'emporte.
- [x] Autant d'alliés que d'ennemis : le PNJ ne lance pas le sort.
- [x] Avec « Sculpter les sorts », un sort d'évocation de niveau 1 épargne deux alliés ; sans le trait ou pour une autre école, personne.
- [x] Le récit du tour dit qui a été épargné.

**Dépend de.** V3.2-162.

**Ce qui a été fait** (6 décembre). Noyau : `src/core/rules/npcSpells.ts` (`SortJouable.allies`, la valeur de `sortDuTour` retranche les alliés, `epargnerAllies`, `sculpteLesSorts`) et `src/core/rules/spellCast.ts` (`spellSchoolFromRaw`). Serveur : `npcSpellCasting.ts` lit l'école du sort (`MecaniqueSort.ecole`), `sortsJouables` reçoit ennemis et alliés touchés au niveau où le sort est lancé ; `jouerTourDesPnj` retire les alliés épargnés des cibles et ajoute une phrase « façonne le sort pour épargner… ».

Critères : `npcSpells.test.ts` (valeur avec alliés, sacrifice, Sculpter les sorts, lecture du trait) et `spellCast.test.ts` (école).

**Écarts.** Le poids d'un allié est fixe (un ennemi) : la psyché (cruauté, loyauté) ne le règle pas encore. La zone se pose toujours sur la cible choisie, sans chercher un point qui éviterait les alliés. Aucune fiche de monstre du SRD n'a « Sculpter les sorts » : il ne sert qu'aux fiches qui le portent.
