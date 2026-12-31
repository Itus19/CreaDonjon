# ☐ V5-63 — Importer un donjon dessiné ailleurs comme un lieu du wiki · `S` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [03-la-carte-du-monde-a-la-piece](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Objectif.** Le MJ dessine parfois un donjon dans le générateur de watabou (One Page Dungeon), dont les cartes sont libres d'emploi et qui exporte un fichier JSON. Une fois le ticket fait, il dépose ce fichier sur la page d'un lieu et obtient ses salles dans le bloc « Pièces », prêtes à jouer. Né de V5-10 (`specs/generation-du-monde.md` §12.8) ; un plan de ville ou de village ne s'importe pas, pour les raisons dites là.

**À faire.**
- **D'abord, vérifier le format sur un fichier réel** exporté par l'auteur (salles en rectangles, portes, notes) : V5-10 ne l'a pas lu. Si le format ne porte pas ces trois choses, le ticket s'arrête et le dit.
- Dans `src/core`, tests d'abord : une fonction pure du fichier vers un bloc `rooms` (une salle par rectangle, son nom et sa description d'après la note, `floor` et `next_to` d'après les portes, V5-13) et, pour les dimensions, les retouches de `space_plan`.
- Le fichier est une entrée non sûre : schéma Zod, taille bornée (200 ko, 40 salles, la limite du bloc), aucun texte du fichier n'est interprété.
- L'écran : un bouton « Importer un donjon » dans l'éditeur du bloc « Pièces », réservé à qui peut modifier la page (`canEditEntity`). Un aperçu avant d'écrire ; les pièces existantes ne sont jamais écrasées sans le dire.
- Aucun code de watabou n'est repris, aucune dépendance ajoutée.

**Critères d'acceptation**
- [ ] Un fichier exporté donne un lieu dont on parcourt les salles, avec leurs portes.
- [ ] Un fichier trop gros ou mal formé est refusé avec un message clair, sans rien écrire.
- [ ] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V5-13 (les champs `floor` et `next_to`), V5-14.

**Ce qui a été fait** (à remplir à la clôture).
