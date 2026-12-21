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

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [ ] Une ville qui porte un tort grave fait naître une intrigue liée à ce tort avant toute intrigue tirée au sort (test).
- [ ] Sur cent semaines simulées, au moins une chaîne de trois intrigues liées par leurs causes, et aucune ville où tout le monde est mort ou en prison (test sur le vivier d'essai).
- [ ] Un tort à l'auteur inconnu donne une recherche, jamais une vengeance directe (test).
- [ ] Deux personnes de psyché différente répondent différemment au même tort (test).

**Dépend de.** V4-235.

**Ce qui a été fait** (à remplir à la clôture).
