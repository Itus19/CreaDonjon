# ☑ V4-35 — Les mœurs des peuples : tirées au hasard, elles dérivent et s'influencent · `L` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [07-un-monde-neuf-a-chaque-partie](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Rien ne dit aujourd'hui si une région est conformiste, conservatrice, réactionnaire ou ouverte. L'auteur veut des mœurs tirées au hasard au départ, qui grandissent, dérivent, se rencontrent et s'influencent (8 décembre). Une fois le ticket fait, chaque peuple et chaque ville portent des mœurs qui ont une histoire.

**À faire.**
- **Fable d'abord** : une section de `specs/histoire-du-monde.md` qui fixe les axes (proposition : tradition ou nouveauté, autorité ou liberté, ouverture ou fermeture, piété, plus un ou deux au choix de l'auteur), leurs unités, et leurs liens avec les couches existantes.
- **Au départ** : chaque peuple tire ses mœurs à graine fixe, sans lien obligé avec son espèce ou son climat, pour que deux mondes ne se ressemblent pas.
- **La dérive** : lente, propre à chaque ville, avec une part de hasard ; une ville isolée diverge de son peuple.
- **La rencontre** : les mœurs voyagent avec les migrations, le commerce, la conquête et la religion ; deux populations qui vivent ensemble se rapprochent, ou se raidissent l'une contre l'autre si elles se craignent (rancunes, guerres récentes).
- **Les effets** : les mœurs pèsent sur la stabilité, les révoltes, l'accueil des étrangers et des migrants, le régime d'une ville (`regime.ts`), et les réponses aux crises (V4-36).
- **De près** : une personne tire sa psyché autour des mœurs de sa ville, avec ses écarts ; un conformiste dans une ville ouverte existe. L'accueil fait au personnage en dépend.
- Dans le résumé du monde et sur la page des lieux : en mots (« ville pieuse et méfiante »), jamais en nombres.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Deux graines donnent des cartes de mœurs différentes ; la même graine, la même (tests).
- [x] Sur Anteau à 2 000 ans, des régions voisines et longtemps liées se ressemblent plus que des régions éloignées (test).
- [x] Une ville conquise et tenue cent ans a des mœurs entre celles de ses deux peuples (test).
- [x] Le temps de la simulation, avant et après, dans le compte rendu.

**Dépend de.** Rien dans ce thème. Se lit avec V4-32 (les traits suivent les mêmes mouvements de population).

**Ce qui a été fait** (27 décembre 2026).
- **Spec** : `specs/histoire-du-monde.md` §14, écrite par Opus et non par Fable. Six axes : les quatre du ticket, plus entraide et goût de la force, choisis par l'auteur.
- **La couche** `sim/moeurs.ts` : tirage par peuple, dérive par région et par ville, rapprochement par les routes, la foi, la tutelle et les migrants, raidissement par la crainte. Sans migration de base ; un monde plus ancien reçoit ses mœurs à sa prochaine année simulée.
- **Les effets** : stabilité, révoltes, migrations, guerres, régime, convictions et tempérament des personnes calculées, accueil du personnage (action Influence et récit).
- **En mots** : section « Histoire » des villes et des États, et bloc Ville en puces (esquisse B, choisie par l'auteur).
- **Critères** : tests dans `sim/moeurs.test.ts` et `worldgen/moeurs.test.ts`. Le test de ressemblance tourne sur le grand monde de test de 681 villes ; sur l'export d'Anteau, le banc de cohérence donne un écart de 0,05 entre villes reliées contre 0,14 entre États.
- **Temps** sur Anteau, 2 000 ans, même machine : 1,62 s avant, 1,81 s après, dont 110 ms pour la couche. Le budget total du §12.9 (1,5 s) était déjà dépassé avant : V4-233.
- **Reste à d'autres tickets** : les réponses aux crises (V4-36), les axes de l'intime (V4-49).
