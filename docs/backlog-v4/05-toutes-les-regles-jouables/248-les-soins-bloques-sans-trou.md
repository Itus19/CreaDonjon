# ☑ V4-248 — Les soins bloqués, sans trou · `S` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Les Griffes du slaad (Convocation d'aberration) empêchent la cible de regagner des points de vie jusqu'au début du prochain tour de l'esprit. V4-247 (lot 14, 28 décembre 2026) a posé la brique, `soinsBloques.ts` : une marque sur la ligne de combat, et le compte du tour refuse le soin. L'auteur a demandé le 29 décembre que la règle tienne vraiment. La relecture a trouvé des chemins qui la contournaient, et des cas où le blocage ne finissait jamais.

**Critères d'acceptation**
- [x] Le blocage finit toujours : au tour de sa source, quand elle n'est plus en jeu, à la fin du combat.
- [x] Aucun soin du moteur ne passe à travers, en solo comme à la table.
- [x] Un soin refusé se dit, à l'écran, au journal et au récit.
- [x] Tests du noyau d'abord ; types, lint et tests unitaires au vert.

**Dépend de.** V4-247.

**Ce qui a été fait (29 décembre 2026).**
- **La fin du blocage** (`marquesDeSoinsEteintes`, `sansSoinsBloques`) : une source tombée, partie ou en fuite n'aura plus de tour, sa marque tombe à la bascule suivante (à la table) ou à la fin du tour des PNJ (en solo). La fin du combat retire toutes les marques. Avant, un personnage touché pouvait garder la sienne sur sa fiche après le combat, et ne plus jamais être soigné. Choix du fil : le blocage tombe dès que le moteur voit la source hors jeu, sans attendre le rang qu'elle aurait eu.
- **Le round suivant, en solo** : une cible touchée deux rounds de suite perdait la marque au second. Elle tombe au début du tour de la source, et la nouvelle touche la repose.
- **Les soins qui passaient à travers** : la Régénération d'un monstre et le soin à la fin d'un effet (Illusion guérisseuse) à la table ; en solo, les PV que le tour des PNJ comptait de tête (Régénération, sorts et aptitudes de soin, drains, têtes d'une hydre, effets de chaque tour).
- **Un 20 à un jet contre la mort** ne rend pas le point de vie : il compte comme une réussite.
- **La touche suivie d'une réaction du personnage** (Bouclier, Esquive instinctive) bloque les soins à la reprise : la pause garde le nom de l'attaque (`npcEnPause.action`).
- **Les PNJ ne gaspillent pas un soin** sur quelqu'un qui ne peut pas en recevoir.
- **Un soin refusé se dit** : un changement du tour de plus, `heal_blocked`, avec la même phrase partout.
- **Hors du moteur, à dessein** : le bouton des PV de la fiche et les corrections du MJ restent libres, c'est la main de la table. Les PV temporaires ne sont pas des points de vie regagnés : ils passent.
