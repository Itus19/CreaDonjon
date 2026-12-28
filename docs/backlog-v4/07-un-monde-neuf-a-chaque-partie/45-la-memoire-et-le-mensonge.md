# ☑ V4-45 — La mémoire et le mensonge : chaque peuple a sa version · `M` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [07-un-monde-neuf-a-chaque-partie](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Le journal dit ce qui s'est passé, et les légendes le déforment (`legendes.ts`). Une fois le ticket fait, deux peuples gardent deux versions d'un même événement, et un pouvoir peut effacer un nom.

**À faire.**
- Pour les faits importants entre deux peuples (guerre, conquête, schisme), chaque camp garde sa version : qui a commencé, qui a gagné, combien de morts. La vérité reste au journal, lisible par le MJ.
- Un régime peut effacer ou réécrire (une lignée reniée, un culte interdit) ; la trace survit ailleurs (un peuple voisin, une ruine de V4-43).
- **Les légendes servent la partie** (demande de l'auteur, 8 décembre) : celles que le moteur calcule déjà ne sont lues par rien. Chacune reçoit ses porteurs (un peuple, un métier, un culte, un lieu) et ses formes (un récit de veillée, une chanson de taverne, un livre, une inscription dans une ruine). Le moteur choisit laquelle un présent raconte, dans la version de son peuple (V4-22 le fait dire) ; une légende peut mener à un lieu (V4-43) ou à un artefact (V4-51), et sa page wiki naît en « selon … ».
- De près : ce qu'un présent raconte dépend de son peuple ; le personnage découvre les écarts, et le wiki les garde comme « selon … » avant de trancher par une preuve.
- Tout vit dans `src/core`, à graine fixe, tests d'abord ; le budget de temps de la simulation tient.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Un même fait a deux versions différentes chez deux peuples ennemis (test).
- [x] Un nom effacé reste trouvable par au moins une autre source (test).
- [x] Le wiki du personnage ne montre que les versions entendues (test).
- [x] Dans une ville, le moteur a au moins une légende à faire raconter, portée par un présent qui a une raison de la connaître (test).

**Dépend de.** V4-22 pour le dire en jeu.

**Ce qui a été fait** (28 décembre 2026).
- **Spec** : `specs/histoire-du-monde.md` §20, écrite par Opus et non par Fable.
- **La mémoire** (`history/memoire.ts`) : le résumé garde les guerres, les sièges et les schismes tels qu'ils se sont passés, morts compris (les guerres comptent désormais leurs morts), et les noms qu'un État a effacés, avec ce qui s'en souvient ailleurs.
- **Les récits** (`history/recits.ts`), déduits à graine fixe : la version de chaque camp, qui a une raison de la connaître (l'archétype), sous quelle forme (veillée, chanson, livre), et ce à quoi elle mène (un lieu de V4-43, un artefact).
- **En partie** (`server/services/conteurs.ts`, `pagesDesRecits.ts`) : on demande une histoire, ou une chanson s'élève à l'auberge ; la page du fait garde chaque version entendue en « selon … », et les traces d'un lieu de V4-43 tranchent.
- **Mesuré** sur la vraie carte d'Anteau à 200, 600 et 2 000 ans : aucune des 681 villes n'est sans récit ; le résumé grossit d'environ 11 ko.
- **Reste à V4-22** : sa parole « légende » (PR 536) appellera ce choix de récit au lieu de lire la section « Histoire » de la ville, à la fusion de la seconde des deux PR.
