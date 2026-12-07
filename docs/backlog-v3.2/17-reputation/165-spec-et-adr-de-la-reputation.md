# ☑ V3.2-165 — Concevoir la réputation : spec et ADR · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [17-reputation](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Demande de l'auteur (6 décembre) : une réputation à la *Fable*. Avant tout code, fixer le modèle : ce qu'est un haut fait, où vit une rumeur, comment elle se répand et se déforme, comment un groupe la juge, et ce que la personne qui joue en voit. Suit l'option choisie par l'auteur (voir le contexte du thème).

**À faire.**
- `specs/reputation.md` : le haut fait (nature dans une liste fermée, gravité, lieu, date, témoins), la rumeur de ville ou de faction (portée, véracité, déformation), le tirage à la rencontre, le jugement par les convictions (`worldview`) et les normes (`regime.norms`), la renommée et ses bandes nommées, ce qui part au prompt (règles 10 et 11) et ce qui part à l'écran (règle 5).
- Un ADR : options A, B, C, la décision de l'auteur, les tables à créer (et leur RLS, MJ seulement comme `npc_knowledge`), le coût en requêtes (`docs/QUOTAS.md`).
- Mettre à jour `docs/SCHEMA.md` des tables prévues, sans migration.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] La spec et l'ADR existent, l'index des ADR les cite ; l'auteur a choisi l'option A (7 décembre), le détail se valide à la relecture de la PR.
- [x] Les tickets 166 à 170 sont relus contre la spec et corrigés s'il le faut.

**Dépend de.** V3.2-157 (fait), choix de l'auteur.

**Ce qui a été fait** (7 décembre). `specs/reputation.md` (haut fait et ses natures, rumeur calculée : portée, extinction, voyage, déformation ; rencontre et jugement ; la réputation qui précède ; renommée et jugement d'une ville ; prompt ; écran ; données et coût) et ADR 0136. `docs/SCHEMA.md` décrit `pc_deeds` et `pc_titles`, prévues. Tickets relus : 166 nomme `pc_deeds` et `set_deed`, 169 passe par une facette de la ville (aucune table), 170 par `pc_titles`.
