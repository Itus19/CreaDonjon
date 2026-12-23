# ☑ V4-236 — Une intrigue naît d'un tort : les histoires s'enchaînent · `L` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [12-les-intrigues-qui-s-enchainent](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** La germination tire un gabarit au sort parmi ceux qui trouvent preneur (`chooseIntrigue`). Une fois le ticket fait, un tort vivant passe d'abord : la fille du marchand empoisonné cherche l'empoisonneur, le témoin fait chanter, la maison humiliée prépare sa revanche. Chaque dénouement peut ouvrir le chapitre suivant.

**À faire.**
- Dans `src/core/intrigues`, tests d'abord :
  - **La germination** regarde d'abord les torts de la ville. Selon la psyché de qui le porte et la gravité, le tort donne une réponse parmi une liste fermée : venger, chercher l'auteur, porter plainte, demander réparation, faire chanter, fuir, ne rien faire.
  - **Des gabarits de suite** : leur instigateur est le porteur du tort, leur cible est l'auteur. Quand l'auteur est inconnu, l'intrigue commence par une recherche (interroger les témoins, suivre un indice) et ne passe à la suite qu'une fois l'auteur trouvé.
  - **La chaîne** : l'intrigue garde le tort dont elle naît ; son dénouement écrit à son tour un tort (V4-235).
  - **L'amortissement** (ADR de V4-234) : borne de chaînes par ville, usure, et une part des torts qui ne donnent rien.
- Les intrigues tirées au sort restent : elles ouvrent des chaînes neuves quand la ville est calme.
- Le réglage de densité (`settings.ts`) borne le tout.
- Le fil rouge (`redThread.ts`) n'est pas touché.

**Lignes directrices (Fable, 22 décembre).** Modèle commun : `specs/intrigues.md` §12 à §20, ADR 0184. Une formule est un point de départ, une cible de réglage un engagement. Tout est dans `src/core`, pur, à graine fixe, tests d'abord.

*Spec.* `specs/intrigues.md` §13.2, §14, §18.1 (champ `follows`), §18.2, et les cinq gabarits de suite du §18.3.

*Les fonctions.* `reponseAuTort(porteur, tort, ville, graine)` : la table du §13.2 vit dans une constante du noyau, pas dans des `if`. `temoinQuiFaitChanter(tort, vivier)`. `chanceDeTrouver(tort, chercheur, ville)` et `avancerLaRecherche(état, tort, semaine)` (§14). `germerDUnTort(torts, vivier, actives, réglage, graine)` rend l'intrigue à ouvrir ou rien, en appliquant dans l'ordre les bornes du §18.2.

*Le gabarit de suite.* `zIntrigueTemplate` gagne `follows?: { wrongs, answer }`. `castIntrigue` reçoit `fixed: { instigator, target }` : les deux rôles sont posés, le reste se distribue comme d'habitude. `IntrigueState` gagne `wrongId?` et `seeking?` (facultatifs, `__v` inchangé).

*L'issue.* Aboutie : le tort d'origine passe à `avenged` ou `repaired`, et les effets écrivent le tort suivant avec `cause.wrongId` et `rank + 1` (V4-235). Échouée : le tort reste ; `prix_du_sang` refusé multiplie son poids par 1,5.

*Le serveur.* `catchUpCity` appelle `germerDUnTort` avant `chooseIntrigue`. Une seule germination par semaine et par ville, comme aujourd'hui.

*Pièges.* Ne pas tirer la réponse au dé : c'est une note, la graine ne départage que deux notes proches. Un porteur déjà instigateur d'une intrigue active attend. La recherche qui désigne un innocent ne modifie pas `knownBy` : elle fixe une cible fausse dans l'intrigue, et le tort d'origine reste ouvert. Le fil rouge n'est pas touché (`redThread.ts`).

*Tests en plus.* Les quatre cibles de réglage du §13.2 et les trois du §18.2. Au rang 4, aucune vengeance. Au-delà de trois morts en un an, plus de réponse mortelle. Une ville `calm` ne porte jamais deux intrigues de suite.

*Budget.* La germination d'une ville sous 2 ms avec quarante torts vivants.

*Migration.* Aucune.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Une ville qui porte un tort grave fait naître une intrigue liée à ce tort avant toute intrigue tirée au sort (test).
- [x] Sur cent semaines simulées, au moins une chaîne de trois intrigues liées par leurs causes, et aucune ville où tout le monde est mort ou en prison (test sur le vivier d'essai).
- [x] Un tort à l'auteur inconnu donne une recherche, jamais une vengeance directe (test).
- [x] Deux personnes de psyché différente répondent différemment au même tort (test).

**Dépend de.** V4-235.

**Ce qui a été fait** (23 décembre 2026, sans migration).
- `src/core/intrigues/germination.ts` (nouveau, testé par `germination.test.ts`) : la table des réponses en constante (`TABLE_DES_REPONSES`), `noterLesReponses`, `reponseAuTort`, `temoinQuiFaitChanter`, `chanceDeTrouver`, `avancerLaRecherche`, `germerDUnTort` (les freins dans l'ordre du §18.2), `issueDeLaSuite`, `apresLeDenouement`, `chainer`.
- `src/core/intrigues/gabaritsDeSuite.ts` (nouveau) : les cinq gabarits de suite, à part de la banque tirée au sort ; `templateByKey` cherche dans les deux (serveur et `contact.ts` le prennent).
- `template.ts` : champ `follows` ; `casting.ts` : option `fixed` (rôles posés) ; `progress.ts` : `wrongId`, `seeking` (`__v` inchangé), raison `search_abandoned` ; `wrongs.ts` : `answers[].outcome`, `aggravation`, `renommerLesIntrigues`.
- `catchUp.ts` : le rattrapage tient la mémoire des torts semaine après semaine (`consignerLesTorts`), fait avancer les recherches, tranche l'issue d'une suite, puis germe d'un tort avant tout tirage au sort ; rend `wrongs` et `fuites`.
- Serveur (`src/server/services/intrigues.ts`) : le bloc `wrongs` (avec les torts anciens de la chronique) entre dans le rattrapage ; les identifiants provisoires des intrigues nées deviennent leur fiche ; une fuite s'écrit sur la fiche (MJ, relevée pour « Annuler ce tour »).
- Réglages pour tenir les sept cibles (consignés dans `specs/intrigues.md` §13.2 et §18.2) : seuils de `nothing`, `avenge` retenue par la prudence et l'empathie, une réponse refusée n'est pas redonnée, la riposte prend la gravité du tort, quatre réponses par tort, et un frein d'épuisement (15 % de hors-jeu).
- Laissé aux tickets voisins : l'innocent désigné par une rumeur déformée et la renommée du personnage (paramètres prêts, `PisteDeRecherche.innocentId` et `renommeeDuJoueur`) viennent avec V4-237 ; l'âge adulte des porteurs (`mineurs`) avec V4-41 et V4-238.
