# ☑ V3.2-161 — Un PNJ lance un sort de sa fiche en combat · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [09-ecran-de-jeu](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Trouvé en ouvrant V3.2-147 (6 décembre) : en solo, un PNJ n'attaque qu'avec ses armes, jamais avec les sorts que sa fiche du SRD lui donne (« Spellcasting »). Gab a choisi d'apprendre d'abord les sorts aux PNJ, puis de faire V3.2-147 par-dessus.

**À faire.**
- Lire l'action « Spellcasting » d'une fiche allégée : caractéristique, DD, bonus d'attaque des sorts, sorts à volonté et par jour.
- Le tour du PNJ choisit un sort de dégâts quand il frappe plus fort que sa meilleure arme à portée ; le serveur lance les dés (règle 8) ; les usages se décomptent sur la ligne de combat.
- Règles 8 et 16 ; ADR 0121 et 0122 (tactique fixe, moral, but).

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Un mage du SRD lance Boule de feu (au niveau 4) sur le personnage : sauvegarde de Dextérité contre le DD de sa fiche, tous les dégâts sur un échec, la moitié sur une réussite.
- [x] Deux usages par jour : pas de troisième Boule de feu dans le combat ; « Annuler ce tour » rend l'usage.

**Dépend de.** Rien.

**Ce qui a été fait** (6 décembre). Noyau `src/core/rules/npcSpells.ts` : `incantationDuPnj` (lecture de l'action du SRD 2024, « (level 4 version) » compris, le trait d'union cassé du PDF réparé), `moyenneFormule`, `sortDuTour` (le sort de dégâts le plus fort qui reste, s'il dépasse la meilleure arme ; un sort à volonté seulement sans arme ; qui veut survivre ne lance rien). Serveur `src/server/services/npcSpellCasting.ts` : `chargerSortsDesPnj` (fiches des sorts et noms, en une lecture groupée, seulement quand un PNJ du combat a une incantation), `sortsJouables`, `resoudreSortDePnj` (sauvegarde contre le DD de la fiche, ou attaque de sort contre la CA ; dégâts au niveau lancé, moitié selon le sort). `jouerTourDesPnj` l'appelle avant l'attaque d'arme ; la sauvegarde du personnage vient de sa fiche, celle d'un PNJ de sa fiche allégée ; les usages (`resources_used`, clé `spell:<clé>`) passent par `patchCombatParticipant`, que « Annuler ce tour » restaure.

Critères : `npcSpells.test.ts` (lecture du mage et du fanatique, choix du sort, usages épuisés), `npcSpellCasting.test.ts` (Boule de feu au niveau 4 : 9d6, échec et réussite).

**Écarts.** Une seule cible, même pour un sort de zone (repris par V3.2-162). Les sorts qui imposent un état (Immobilisation de personne, Injonction, Enchevêtrement) ne sont pas encore lancés : il faudrait tenir l'état par la concentration du PNJ. Le plan de la pièce (abri, déplacement) ne joue pas pour un sort de PNJ. Les usages par jour se comptent par combat, pas par journée de jeu.
