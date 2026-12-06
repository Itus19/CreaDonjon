# ☑ V3.2-162 — Le sort de zone d'un PNJ touche tous ceux qui s'y trouvent · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [09-ecran-de-jeu](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Reste de V3.2-161 : une Boule de feu de PNJ ne touchait que sa cible. Gab l'a demandé le 6 décembre (« enchaîne avec le ticket pour les sorts de zones »).

**À faire.**
- Qui est dans la zone : sur le plan, la zone du sort en mètres (posée sur la cible, ou partant du lanceur pour un cône, une ligne ou une portée « Self ») ; sans plan, les zones du solo lues depuis le personnage.
- Les dégâts se lancent une fois, chaque cible fait sa sauvegarde (règles 2024).
- Le choix du sort compte les ennemis touchés.
- Règle 8 ; ADR 0077 (géométrie du plan), ADR 0132.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Sur le plan, une Boule de feu posée sur le personnage touche aussi son allié à 1 m, et un gobelin allié du mage qui s'y trouve ; jamais le mage pour un cône qui part de lui.
- [x] Un jet de dégâts, une sauvegarde par cible, la moitié pour qui réussit.
- [x] Sans plan, la cible au contact du personnage entraîne les ennemis du lanceur au contact ; une cible loin reste seule.

**Dépend de.** V3.2-161.

**Ce qui a été fait** (6 décembre). Noyau `src/core/rules/npcSpells.ts` : `ciblesDeZone` (sur le plan, `areaTargets` de `geometry.ts` avec la zone convertie en mètres ; un cylindre se lit comme une sphère) et `sortDuTour`, qui vaut désormais les dégâts moyens fois les ennemis pris (`touches`). Serveur `src/server/services/npcSpellCasting.ts` : la zone et la portée « Self » lues dans la fiche du sort (`spellAreaFromRaw`, comme les sorts du personnage), `resoudreSortDePnj` prend plusieurs cibles et rend les dégâts de chacune. `jouerTourDesPnj` calcule les cibles de chaque sort de zone, choisit, puis applique les dégâts par cible (et les jets de concentration du personnage s'il est pris).

Critères : `npcSpells.test.ts` (sphère sur le plan avec allié du lanceur, cône qui part du lanceur, sans plan, valeur d'une zone) et `npcSpellCasting.test.ts` (un jet de dégâts, deux sauvegardes, moitié pour la réussite).

**Écarts.** La zone se pose toujours sur la cible que la tactique choisit, sans chercher le point qui prendrait le plus d'ennemis ; les alliés pris comptent contre le sort depuis V3.2-163. Sans plan, les alliés du lanceur ne sont jamais pris (on ne sait pas où ils sont). Le mobilier n'abrite pas d'une zone (pas de bonus à la sauvegarde de Dextérité pour un sort de PNJ).
