# ☑ V4-237 — Le personnage à l'origine d'une intrigue, malgré lui · `L` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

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

**Lignes directrices (Fable, 22 décembre).** Modèle commun : `specs/intrigues.md` §12 à §20, ADR 0184. Une formule est un point de départ, une cible de réglage un engagement. Tout est dans `src/core`, pur, à graine fixe, tests d'abord.

*Spec.* `specs/intrigues.md` §15, §14 pour la recherche ; `specs/reputation.md` §2 pour les hauts faits.

*Le noyau.* `tortDuHautFait(hautFait, témoins)` : table nature du haut fait → nature du tort (§12.2), `knownBy` d'après `witness_ids` et `named` (§15.1). `CastOptions.consequenceOf` place le personnage en cible sans lire `playerMayTakeRoles` (§15.2) ; un test vérifie que `anonymous` n'y change rien. `prixDeLaReparation(tort, trainDeVie)` : une table du noyau, validée par l'auteur (règle 8). `reponseDuPersonnage(geste, tort, porteur)` pour les cinq gestes du §15.4.

*Le serveur.* Le tort s'écrit dans l'écriture qui insère déjà le haut fait (`pc_deeds`), avec `cause = { kind: "deed", id }`. « Annuler ce tour » retire le haut fait par son `source_event_id` et rétablit le bloc `wrongs` par `block_before` : vérifier que les deux partent ensemble. La famille de la victime se matérialise par V4-238 au moment où un porteur est distribué, pas avant.

*Les étapes d'approche* (§15.3) sont des étapes du gabarit de suite, avec leurs indices ; leur phrase par défaut sert au cran « sans récit » (V4-225). Le test de Perception passive est choisi par le moteur (ADR 0104).

*Pièges.* Ne rien lire dans le récit : pas de haut fait, pas de tort. Un haut fait faux (`is_true = false`, une rumeur inventée) n'écrit pas de tort, mais peut désigner le personnage à tort dans une recherche. `victoire` (il se défendait) écrit un tort `death` comme un meurtre : les proches pleurent aussi un agresseur ; la légitimité pousse seulement vers la plainte plutôt que la vengeance. Tuer le vengeur ne ferme pas le tort d'origine.

*Tests en plus.* Les cinq du ticket, plus : en destinée `anonymous`, l'intrigue vise quand même le personnage ; un meurtre devant témoins qui ne savent pas son nom ouvre une recherche ; mentir avec succès relance la recherche.

*Écran.* Aucun écran nouveau : les étapes arrivent par la scène et le journal. Si une demande de réparation réclame un geste à l'écran, c'est une « demande » de la grammaire des mécaniques (ADR 0179), sans esquisse.

*Migration.* Aucune.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Le personnage tue un passant devant témoin : un proche porte le tort et une intrigue naît dans les semaines qui suivent, avec le personnage pour cible (test).
- [x] Le même meurtre sans témoin ni indice : le proche cherche, et l'intrigue ne vise le personnage qu'une fois l'auteur trouvé (test).
- [x] Une victime sans famille connue en reçoit une, la même à chaque fois pour la même graine (test).
- [x] Réparer éteint le tort ; tuer le vengeur en écrit un autre (tests).
- [x] Annuler le tour du meurtre défait le tort et l'intrigue (test).

**Dépend de.** V4-235, V4-236, V4-238.

**Ce qui a été fait** (23 décembre 2026, première PR ; le détail des règles est dans `specs/intrigues.md` §15.5).
- Noyau : `src/core/intrigues/personnage.ts` (`tortDuHautFait`, `tortAuquelIlRepond` pour le rang d'une riposte, `pisteDuTort` et l'innocent d'une rumeur déformée, `prixDeLaReparation`) et `src/core/intrigues/approche.ts` (les étapes d'approche des cinq gabarits de suite, la face, `denouerLaFace` pour les six gestes, `reponseALaFace` qui lit la phrase). Le rattrapage (`catchUp.ts`) arrête une suite qui vise le personnage à sa face, l'attend quand il est hors de la ville, dit ses approches (filature selon sa Perception passive) et dénoue sa réponse. Témoins sans nom et indice aident la recherche ; la renommée entre dans le calcul de puissance.
- Serveur : le tort s'écrit avec le haut fait (`consignerLesTortsDuPersonnage`, appelé par `hautsFaits.ts`), relevé dans la session du tour ; le porteur arrivé à sa face vient au personnage (`scene.confrontation`, son prix) ; `repondreALaConfrontation` (`confrontation.ts`) lit sa réponse comme le racket des brigands : payer débite la bourse, mentir lance la Tromperie (DD 12), attaquer ou une embuscade ouvre le combat, partir sans répondre c'est se dérober.
- Tests : `personnage.test.ts` (43), `confrontation.test.ts` (10), `intrigues.tortsDuPersonnage.test.ts` (3), un test de câblage dans `hautsFaits.test.ts`.
- Reste fait le 24 décembre (seconde PR, après V4-238) : la famille de la victime vient du calcul de V4-238 ; deux tests dans `personnage.test.ts` (des proches calculés, les mêmes pour la même graine, l'un porte le tort ; un proche calculé ouvre la suite qui vise le personnage). Le porteur calculé sans page n'est pas montré au personnage. L'auteur a validé la table du prix de réparation (24 décembre).
