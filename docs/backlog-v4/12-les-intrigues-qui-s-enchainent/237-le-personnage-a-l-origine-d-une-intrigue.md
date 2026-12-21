# ☐ V4-237 — Le personnage à l'origine d'une intrigue, malgré lui · `L` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [12-les-intrigues-qui-s-enchainent](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Demande de l'auteur du 21 décembre 2026 : « le joueur fait partie de l'univers et peut produire lui-même des intrigues malgré lui ». Son exemple : le personnage tue quelqu'un dans la rue sans raison ; cette personne avait un enfant, qui veut la venger, cherche le meurtrier et devient protagoniste de l'histoire. Aujourd'hui un tel acte change la réputation (hauts faits, V3.2-166) et les attitudes, rien de plus.

**À faire.**
- **Les actes du personnage écrivent des torts** (V4-235), lus sur les faits du moteur et jamais sur le récit : tuer, blesser gravement, voler, ruiner, humilier en public, trahir une promesse ou une quête acceptée, dénoncer, séduire puis abandonner, détruire un bien. Réemployer les natures des hauts faits (`src/core/reputation/natures.ts`) et leurs témoins plutôt que de les doubler.
- **Qui sait que c'est lui** : les témoins présents, ce que la victime a pu dire, un indice laissé (une arme, un objet reconnaissable), la rumeur (ADR 0136). Sans témoin, l'auteur est inconnu : le vengeur enquête, semaine après semaine, et peut le trouver ou non.
- **La victime a des proches** : si elle n'en a pas encore, sa famille se matérialise à ce moment (V4-238), à graine fixe.
- **L'intrigue née de l'acte** (V4-236) prend le personnage pour cible sans passer par le réglage de destinée : c'est une conséquence (ADR de V4-234).
- **Comment elle vient à lui** : quelqu'un pose des questions sur lui en ville, on le suit, une prime est offerte, un proche le confronte, lui demande réparation, le dénonce (V4-47) ou lui tend une embuscade. Chaque étape est un fait du moteur, donné à raconter ; sans IA, il se lit tel quel (V4-225).
- **Il peut y répondre** : réparer, avouer, mentir, fuir la ville, tuer le vengeur (ce qui écrit un nouveau tort).
- Le vengeur devient une personne suivie : sa page, sa psyché, ses propres relations.
- Annuler le tour défait le tort et tout ce qui en est né.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [ ] Le personnage tue un passant devant témoin : un proche porte le tort et une intrigue naît dans les semaines qui suivent, avec le personnage pour cible (test).
- [ ] Le même meurtre sans témoin ni indice : le proche cherche, et l'intrigue ne vise le personnage qu'une fois l'auteur trouvé (test).
- [ ] Une victime sans famille connue en reçoit une, la même à chaque fois pour la même graine (test).
- [ ] Réparer éteint le tort ; tuer le vengeur en écrit un autre (tests).
- [ ] Annuler le tour du meurtre défait le tort et l'intrigue (test).

**Dépend de.** V4-235, V4-236, V4-238.

**Ce qui a été fait** (à remplir à la clôture).
