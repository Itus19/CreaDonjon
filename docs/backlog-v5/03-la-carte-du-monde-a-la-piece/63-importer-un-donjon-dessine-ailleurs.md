# ☑ V5-63 — Importer un donjon dessiné ailleurs comme un lieu du wiki · `S` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [03-la-carte-du-monde-a-la-piece](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Objectif.** Le MJ dessine parfois un donjon dans le générateur de watabou (One Page Dungeon), dont les cartes sont libres d'emploi et qui exporte un fichier JSON. Une fois le ticket fait, il dépose ce fichier sur la page d'un lieu et obtient ses salles dans le bloc « Pièces », prêtes à jouer. Né de V5-10 (`specs/generation-du-monde.md` §12.8) ; un plan de ville ou de village ne s'importe pas, pour les raisons dites là.

**À faire.**
- **D'abord, vérifier le format sur un fichier réel** exporté par l'auteur (salles en rectangles, portes, notes) : V5-10 ne l'a pas lu. Si le format ne porte pas ces trois choses, le ticket s'arrête et le dit.
- Dans `src/core`, tests d'abord : une fonction pure du fichier vers un bloc `rooms` (une salle par rectangle, son nom et sa description d'après la note, `floor` et `next_to` d'après les portes, V5-13) et, pour les dimensions, les retouches de `space_plan`.
- Le fichier est une entrée non sûre : schéma Zod, taille bornée (200 ko, 40 salles, la limite du bloc), aucun texte du fichier n'est interprété.
- L'écran : un bouton « Importer un donjon » dans l'éditeur du bloc « Pièces », réservé à qui peut modifier la page (`canEditEntity`). Un aperçu avant d'écrire ; les pièces existantes ne sont jamais écrasées sans le dire.
- Aucun code de watabou n'est repris, aucune dépendance ajoutée.

**Critères d'acceptation**
- [x] Un fichier exporté donne un lieu dont on parcourt les salles, avec leurs portes.
- [x] Un fichier trop gros ou mal formé est refusé avec un message clair, sans rien écrire.
- [x] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V5-13 (les champs `floor` et `next_to`), V5-14.

**Ce qui a été fait** (31 décembre 2026).

- **Le format, vérifié sur neuf fichiers réels** exportés de l'outil public (version 1.2.7, touche `J`), 1 à 14 ko, 5 à 25 salles : il porte les trois choses. Des rectangles en cases (`rects`), chaque passage étant une case à lui (`doors` : position, axe, genre), des notes avec un texte et un point. Les fichiers ne sont pas dans le dépôt ; le test en a un petit, écrit à la main.
- **La lecture** : `src/core/worldgen/lieu/donjonImporte.ts`, pure, 7 tests. 200 ko au plus, schéma Zod borné, 40 salles au plus avec celles déjà écrites. Une salle est un rectangle large d'au moins deux cases, ou qui porte une note ; le reste est couloir. Elles s'appellent « Salle N », numérotées de proche en proche depuis l'entrée, sous des noms libres. Une case vaut 1,5 m.
- **Les dimensions ne passent pas par `space_plan`**, contrairement à ce que le ticket prévoyait : ses retouches ne savent que poser, bouger ou retirer un meuble ou une sortie. Une pièce gagne donc deux champs facultatifs, `size` et `doors` (`docs/SCHEMA.md`), sans migration. `planDepuisBlocs` les suit avant le tirage et le bâtiment ; l'espace principal ne montre, de ces salles, que l'entrée.
- **L'écran** : « Importer un donjon » dans l'éditeur du bloc « Pièces » (`ImporterUnDonjon.tsx`). Le fichier est lu dans le navigateur, l'aperçu montre tout, et « Ajouter ces salles » passe par l'enregistrement ordinaire du bloc : même Zod, même `canEditEntity`, aucune route nouvelle. Les pièces écrites ne bougent jamais.
- **Les passages secrets** ne sont pas écrits dans les salles, que la table peut lire : l'aperçu les nomme pour que le MJ les note à part. Il prévient aussi que les notes du dessin deviennent des descriptions.
- **Ce qui n'est pas gardé** : l'eau, les colonnes, l'histoire du donjon, le genre des portes (herse, barrée). Un couloir n'est pas une pièce ; quand il mène à plusieurs salles, chaque porte prend la plus proche que rien d'autre ne dessert, et `next_to` les dit toutes (8 au plus). `floor` reste absent : le dessin tient sur un seul niveau.
- **Vérifié** : les neuf fichiers donnent des salles qu'on parcourt toutes, sauf celles que ferme un passage secret ; l'écran essayé dans un navigateur, pas encore en partie.
