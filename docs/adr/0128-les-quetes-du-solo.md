# ADR 0128 — Les quêtes du solo : proposées par le récit, tranchées par le moteur

**Statut** : acceptée (28 novembre 2026, V3.2-94).

## Contexte

Le bloc `quest` existait (états, donneur, étapes, récompenses en texte), mais rien dans un tour solo ne créait une quête, ne l'acceptait ni ne la faisait avancer. Le cap du solo (ADR 0104) impose : l'IA propose, le moteur décide, ses chiffres viennent des règles (règle 8).

## Décision

- **Proposer.** La narration a deux champs facultatifs : `new_quest` (donneur parmi les présents, titre, une à cinq étapes, enjeu `modeste | serieux | grand`) et `quest_offer` (l'id d'une quête du wiki pas commencée dont le donneur est présent, listée dans `quetes-a-confier`). Le moteur revalide contre la scène (`validerNouvelleQuete`, `validerOffreExistante`), refuse un doublon de titre et une offre déjà en attente. Une esquisse qui confie une quête s'ancre d'abord.
- **Écrire.** Une quête inventée devient une page (`entity_kind = quest`, bloc `quest` `not_started`) née d'une proposition `create_entity` appliquée d'office (règle 9). La carte de l'offre est un événement `world_update` portant `quest_offer` ; la quête est découverte.
- **Répondre.** Le bouton de la carte et la phrase (« j'accepte », « je refuse », lexique fermé `reponseDansLaPhrase`) jouent un tour sans jet. Accepter passe la quête `in_progress` ; refuser la laisse `not_started` (reproposable). L'événement `quest_change` relève le bloc d'avant (`quest_before`), que « Annuler ce tour » remet.
- **Récompenses (choix de l'auteur, 28 novembre).** L'XP est **toujours** donnée et chiffrée par le moteur : une part du chemin vers le niveau suivant selon l'enjeu (un dixième, un quart, la moitié), au moins 1 XP. La récompense matérielle n'est **jamais** automatique : elle vient d'une affiche ou d'une quête écrite dans le wiki (champ facultatif `grant` d'une récompense), ou d'une négociation avec le donneur et de sa reconnaissance (ticket V3.2-116).

## Conséquences

- `rewards[].grant` (pièces, XP, objet) est facultatif : les blocs déjà écrits restent valides, sans `__v` de plus.
- `listActiveQuestsForWorld` lit les quêtes du monde en une requête (`listBlocksOfTypeForWorld`) au lieu d'une par entité, à chaque tour.
- La remise de la récompense, les étapes vérifiées et la fin de quête viennent avec V3.2-95.
