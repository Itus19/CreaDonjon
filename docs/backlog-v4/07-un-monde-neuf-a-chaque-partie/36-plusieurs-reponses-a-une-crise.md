# ☑ V4-36 — Une crise a plusieurs réponses possibles, selon la société qui la traverse · `L` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [07-un-monde-neuf-a-chaque-partie](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** L'auteur ne veut pas d'effets binaires (8 décembre) : une épidémie ne pousse pas forcément à la piété, elle peut aussi réorganiser la société ou faire avancer la médecine ; une famine peut mener à une loi sur les naissances, à de meilleures techniques de culture, ou au cannibalisme. Une fois le ticket fait, chaque crise ouvre un éventail de réponses, et celle qu'une société choisit s'inscrit dans son histoire.

**À faire.**
- **Fable d'abord** : pour chaque genre de crise que la simulation produit déjà (épidémie, famine, sécheresse, défaite, conquête, ruine du commerce, schisme, révolte, catastrophe naturelle), une table de quatre à huit réponses, avec ce qui les rend probables et ce qu'elles changent. À faire relire par l'auteur : c'est là que se décide la richesse du monde.
- Les familles de réponses : **croire** (piété, culte nouveau, bouc émissaire), **s'organiser** (loi, institution, réforme du pouvoir), **inventer** (un savoir ou une technique qui reste acquis), **partir** (exode, colonie), **se durcir** (fermeture, persécution, coutume cruelle), **subir**.
- Le tirage est pondéré par l'état de la société : ses mœurs (V4-35), sa richesse, son régime, ses savoirs, et ce qu'elle a déjà vécu. La même épidémie ne fait pas la même chose à deux villes.
- Une réponse **laisse une trace durable** : une loi, une coutume, un savoir, une institution, rangés sur la ville ou l'État, qui changent la suite (une ville qui a appris la quarantaine résiste mieux à la prochaine épidémie) et qui dérivent ou se perdent.
- Les traces voyagent comme les mœurs : par le commerce, la conquête, les migrations.
- Le journal garde la cause et la réponse ; le tamis peut en faire une entrée de la frise ou une légende.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Chaque genre de crise a au moins quatre réponses, toutes observées sur vingt graines (test).
- [x] Deux villes de mœurs opposées répondent différemment à la même crise, en moyenne (test).
- [x] Une trace acquise change l'issue d'une crise ultérieure (test).
- [x] Sur Anteau à 2 000 ans, l'aperçu montre des sociétés qui ont divergé par leurs réponses.

**Dépend de.** V4-35.

**Ce qui a été fait** (27 décembre 2026).
- **Spec** : `specs/histoire-du-monde.md` §15, écrite par Opus et non par Fable. L'auteur peut relire la table des réponses au §15.1 : ajouter ou régler une réponse ne touche que `src/core/worldgen/reponses.ts`.
- **Le catalogue** : neuf crises, de cinq à neuf réponses chacune, trente-cinq traces possibles.
- **La couche** `sim/reponses.ts` : choix pondéré par les mœurs, la richesse, la stabilité, les traces et le vécu ; traces qui s'usent, se ravivent, s'excluent et voyagent. Sans migration de base.
- **Les effets** : épidémies, famines, sécheresses, catastrophes, naissances, richesse, migrations, guerres, sièges, révoltes, stabilité, mœurs.
- **Dans le jeu** : frise, section « Histoire », bloc Ville (esquisse B, « Lois et coutumes »), usages réservés au MJ pour le récit, contenus durs soumis au réglage de la partie.
- **Corrigé au passage** (V4-35) : la tutelle rapproche une ville des mœurs de la capitale du moment, et non plus de la première capitale de l'État.
- **Critères** : tests dans `sim/reponses.test.ts` et `worldgen/reponses.test.ts` ; l'aperçu (`npm run apercu:histoire`) montre les traces de chaque capitale d'Anteau, différentes à 91 %.
- **Temps** sur Anteau, 2 000 ans : de 1,85 s à 3,0 s (§15.6). Le budget était déjà dépassé avant : V4-233.
- **Reste à d'autres tickets** : le retour d'une trace en institution (V4-39), les lois et le crime (V4-47), les réponses magiques (V4-42).
