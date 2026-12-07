# ☐ V3.2-204 — Des personnages tirés au sort, un par classe, à côté de « Nouveau personnage » · `M` · sans modèle IA · Modèle conseillé : Opus (le tirage), Sonnet (l'écran)

Thème : [11-debut-de-partie](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Avant l'assistant de création, l'écran « Choisis ton personnage » ne propose que « Nouveau personnage ». L'auteur veut aussi des personnages prêts à jouer, tirés au sort, un pour chaque classe (retour du 7 décembre 2026). Une fois le ticket fait, on peut lancer une partie solo en un clic avec un personnage de niveau 1 complet et cohérent.

**À faire.**
- Esquisses d'abord : https://claude.ai/artifact/APKKH8P9L3CHAR4hZbRCSd, variantes A (dans le carrousel), B (Nouveau + une table de douze), C (une liste et une fiche). Coder la variante choisie.
- Noyau pur (`src/core/`, tests d'abord) : tirer un personnage de niveau 1 pour une classe donnée, à partir de la graine de la partie, du numéro de classe et d'un compteur de « retirer ». Espèce, historique, tableau standard réparti selon les caractéristiques clés de la classe, bonus d'historique (+2/+1 de 2024), équipement de départ, nom tiré des cultures du monde, courte description par gabarits. Les chiffres viennent des règles (règle 8 : aucun modèle d'IA dans le tirage).
- Le tirage lit les entrées du ruleset de la partie (`worlds.default_ruleset_id`, V3.2-202) : une carte par classe présente, seulement des espèces et historiques présents.
- Rien n'est écrit en base avant le choix. Choisir crée l'entité et sa fiche par le même chemin que l'assistant ; « Retoucher dans l'assistant » l'ouvre prérempli (selon la variante).
- Toute entrée d'action serveur validée par Zod (règle 4).

**Sous-tâches Haiku** : planche du catalogue de l'écran de choix, libellés dans `messages/`.

**Critères d'acceptation**
- [ ] Même graine, même classe, même compteur : même personnage ; un autre compteur en donne un autre (test du noyau).
- [ ] Les caractéristiques suivent le tableau standard et les bonus d'historique ; PV et CA se recalculent par `characterSheet()` et ne sont pas stockés (règle 16).
- [ ] Une classe absente du ruleset n'a pas de carte ; un ruleset sans espèce ni historique ne casse pas l'écran.
- [ ] Choisir un personnage tiré mène à la partie avec une fiche complète.

**Dépend de.** V3.2-202 (le ruleset par défaut du monde).

**Ce qui a été fait** (à remplir à la clôture).
