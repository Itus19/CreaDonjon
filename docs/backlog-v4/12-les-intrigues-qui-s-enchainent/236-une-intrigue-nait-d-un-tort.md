# ☐ V4-236 — Une intrigue naît d'un tort : les histoires s'enchaînent · `L` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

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
- [ ] Une ville qui porte un tort grave fait naître une intrigue liée à ce tort avant toute intrigue tirée au sort (test).
- [ ] Sur cent semaines simulées, au moins une chaîne de trois intrigues liées par leurs causes, et aucune ville où tout le monde est mort ou en prison (test sur le vivier d'essai).
- [ ] Un tort à l'auteur inconnu donne une recherche, jamais une vengeance directe (test).
- [ ] Deux personnes de psyché différente répondent différemment au même tort (test).

**Dépend de.** V4-235.

**Ce qui a été fait** (à remplir à la clôture).
