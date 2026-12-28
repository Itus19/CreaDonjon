# ADR 0128 — Les quêtes du solo : proposées par le récit, tranchées par le moteur

**Statut** : acceptée (28 novembre 2026, V3.2-94 ; complétée le 29 novembre, V3.2-95 et V3.2-116).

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

## V3.2-95 — la quête avance avec l'histoire

- **Cocher.** Le contexte du tour montre les étapes ouvertes des quêtes en cours sous un jeton court (`[E1]`) ; la narration peut dire `quest_step { step_id }`, borné à ces jetons. La table jeton → (bloc, étape) reste côté serveur. Le moteur vérifie ce que l'étape porte (`check` : l'objet est dans le sac, le PNJ a trois échecs aux jets contre la mort, la scène est au lieu) et refuse le reste ; une étape sans `check` (convaincre, enquêter) se coche sur la parole du récit. Une quête inventée peut nommer l'objet d'une étape (`item`) : il devient un `check` `have_item`.
- **Réussir.** La dernière étape cochée fait passer la quête `succeeded` et remet ses `grant` : l'XP à l'état de jeu, les pièces et objets au sac. Seule une quête en cours se coche, et « raconter autrement » n'appelle pas le moteur : la récompense n'est remise qu'une fois. « Annuler ce tour » remet le bloc (`quest_before`), l'XP et le sac (relevés du début du tour).
- **Échouer, abandonner.** À chaque tour, le moteur fait échouer une quête en cours dont le donneur est mort ou dont le délai est passé, et la narration le reçoit comme fait. « J'abandonne la quête » (lexique fermé) abandonne la quête nommée, ou la seule en cours ; plusieurs et aucune nommée : rien, le moteur ne devine pas.
- **Bilan.** `bilanDesQuetes` compte dans le journal les quêtes réussies, échouées et abandonnées, sans ce qu'une annulation a défait (écran de fin, V3.2-98).
- **Coût.** À chaque tour, une requête (les quêtes du monde) ; s'il y en a en cours, la scène et l'état de jeu de chaque donneur. Le reste seulement quand une étape se coche ou qu'un abandon est dit.
- **Limite.** `reach_location` vise le lieu exact de la scène : être dans le quartier ne vaut pas être dans la ville qui le contient, faute de hiérarchie de lieux lue par le moteur.

## V3.2-116 — la récompense se négocie

- **Le budget.** À l'offre, le moteur tire une fois ce que le donneur peut payer (`budgetDuDonneur`) : l'enjeu (5 à 20, 25 à 100, 150 à 500 po), fois la richesse de la ville (moitié, normale, double). La graine est la partie et le titre de la quête. La somme est gardée sur la carte du journal (`budget_po`), que le fil ne lit jamais, et la narration la reçoit dans `secrets-du-mj` avec la consigne de ne pas la dire. Rien de nouveau en base.
- **L'annonce.** La narration peut dire `notice_quest` (titre, étapes, enjeu, aucun donneur) : la quête naît avec le budget en récompense affichée, sur le bloc et sur la carte. Elle ne se négocie pas.
- **Négocier.** « Je veux 50 po », « c'est trop peu » (lexique fermé) devant le donneur d'une offre en attente ou d'une quête en cours : la route pose un jet de Persuasion, ou d'Intimidation s'il y a une menace, au DD de l'enjeu (12, 15, 18). La marge dévoile la moitié, les trois quarts ou tout le budget ; jamais moins que la somme déjà promise. Un échec garde l'offre ; un échec de 5 ou plus vexe un donneur qui n'est pas amical, qui retire la somme. Une négociation par quête, que « Annuler ce tour » défait (`quest_before`).
- **La reconnaissance.** À la réussite sans somme promise, un donneur à l'amitié forte ou extrême donne d'un quart à la moitié de son budget ; les autres remercient.
- **Coût.** Une lecture du journal récent par tour, seulement quand un donneur est là (le secret du narrateur) ; le reste seulement quand la phrase parle d'argent ou qu'une quête réussit.

## V4-24 — le moteur offre et coche seul (28 décembre 2026, ADR 0148)

Remplace ce que cet ADR fait dire à la narration (`new_quest`, `quest_offer`, `notice_quest`, `quest_step`, le jeton `[E1]`, la section `quetes-a-confier`) ; le reste tient.

- **Offrir.** `src/core/rules/quetesDuTour.ts` décide, avant le récit : la quête du wiki de la personne à qui l'on parle, l'aide contre une intrigue ou une menace, ou une petite quête tirée de tables à graine fixe. Une personne hostile refuse. Un panneau donne la prime de la ville, sinon une annonce tirée pour trois jours.
- **Cocher.** Quatre vérifications de plus sur une étape : `talked_to`, `item_given`, `threat_destroyed`, `intrigue_foiled`. Les deux dernières ne portent qu'une graine : le bloc se lit dans le wiki, il ne nomme jamais qui mène l'affaire. Aucun `__v` de plus : `check` reste facultatif.
- **À la main.** Une étape sans vérification se coche par la personne qui joue, sur sa parole, comme elle se cochait sur celle du récit. `intrigue_foiled` se coche aussi à la main : une intrigue peut se dénouer d'une façon que le moteur ne voit pas.
- **Annuler.** La récompense relève le sac de la personne qui joue ; si un échange du même tour l'a relevé avant, c'est ce relevé-là qui est rendu.
