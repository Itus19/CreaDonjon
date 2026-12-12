# ADR 0164 — La Forme sauvage est un effet qui porte une fiche de bête

- Statut : proposée
- Date : 12 décembre 2026
- Ticket : V4-157 (le druide complet)

## Contexte

Avant V4-157, la Forme sauvage n'était qu'une étiquette sur la ligne de combat (`combat_participants.form`) : la fiche du druide ne changeait pas, il attaquait avec ses armes. Les règles 2024 demandent le contraire : la bête prête sa CA, ses vitesses, FOR, DEX, CON, ses sens et ses attaques ; le druide garde ses PV, ses caractéristiques mentales, ses aptitudes et le meilleur de ses bonus. Deux chemins existaient : une ligne de créature pilotée (comme un convoqué, V4-117), ou un effet durable posé sur le druide.

## Décision

1. **Un effet durable qui nomme sa forme.** L'effet `wild-shape-form` porte `form: <clé de la fiche de bête>` (champ `form` de `ActiveDurableEffect`, stocké dans `payload`) ; sa durée se calcule par formule (`amount_formula` : la moitié du niveau de Druide, en heures).
2. **Le profil se lit, il ne se stocke pas** (règle 16). À chaque `resolveCharacterActionContext`, le serveur relit la fiche de la bête et en fait un effet actif de la couche 7 (`modificateursDeForme`, `druide.ts`) : `set` pour FOR, DEX, CON, CA et vitesses, `min` pour les sens, compétences et sauvegardes (le meilleur des deux).
3. **Les attaques de la bête sont des armes de forme** (`forme:<action>`), construites depuis ses actions (`armesDeLaForme`) ; sous forme, `armeDuPersonnage` ne rend qu'elles. Le solo, le jet ciblé et les fenêtres de réaction (Attaques primitives) les lisent comme des armes.
4. **La fin** : l'action Bonus (`dismissed`), et, faute d'événement `drops_to_zero` dans l'expiration, une vérification explicite à la bascule de tour (table) et après le tour des PNJ (solo) : Neutralisé, 0 PV ou mort (`formesSauvagesInterrompues`).
5. **Le choix de la forme** passe par `creature` à l'activation ; le serveur vérifie Bête, FP, vol (niveau 8) et formes connues (`druid-wild-shape.known-forms`, une liste vide permettant toute forme légale).

## Conséquences

- Une seule fiche, une seule ligne : pas de créature fantôme à synchroniser, les PV restent ceux du druide.
- Toute autre transformation qui « prête un profil » (Métamorphose, Forme de bête d'une sous-classe) pourra reprendre le même champ `form`.
- Le choix des formes connues et le geste d'attaque sous forme à la table attendent l'esquisse retenue par l'auteur.
