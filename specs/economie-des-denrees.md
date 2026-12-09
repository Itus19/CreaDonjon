# L'économie des denrées

**Statut :** note de conception, rédigée par Fable le 9 décembre 2026 (V4-82), à la demande de l'auteur : « une denrée peut être rare à un endroit et commune à un autre », « des États qui règlent le prix de certains ou de tous les objets ». Décision : ADR 0150 (proposée). Tickets : `docs/backlog-v4/09-l-economie-des-denrees/`. Note sœur : `specs/faune-et-flore.md`.

## 1. Ce que la simulation fait déjà, et ce qui manque

| Sujet | Aujourd'hui | Manque |
|---|---|---|
| Richesse des villes | Simulée année par année, d'après la terre et le commerce ; trois rangs au présent (`sim/economie.ts`, V3.2-190) | Rien |
| Commerce entre villes | Un volume par lien, selon la taille des villes et la distance ; coupé par la guerre et l'embargo | Il porte « de la richesse » et de la nourriture, **pas des denrées distinctes** |
| Trésor des États | Impôt, armée, crises ; la dette et la monnaie sont prévues (V4-48) | Aucune politique de prix |
| Prix en jeu | Prix de base des règles et carte des prix par type d'établissement ; la famine renchérit la nourriture, la guerre ce qui « vient d'ailleurs » (`history/present.ts`) | Le même prix du sel sur la côte et en montagne ; la carte ne sait pas d'où vient un produit |
| Ressources de la terre | Une productivité globale par ville, lue dans les biens d'Azgaar quand la carte en a | Quelles ressources, où (prévu en partie par V4-40) |

En bref : la simulation économique existe **par villes et par États**, pas encore **par denrée**, et aucun État ne règle les prix.

## 2. Les principes

1. **Par familles de denrées, pas objet par objet.** Une quinzaine de familles ; chaque objet des règles appartient à une famille. Le prix d'un objet = son prix de base des règles × le facteur de sa famille dans ce lieu.
2. **L'abondance se recalcule** (règle 16) d'après ce que la ville produit, ce dont elle a besoin et ce que ses routes lui apportent. Rien n'est stocké, sauf les faits de l'histoire (une guerre, un édit).
3. **Aucune carte fixe.** La production part du biome, du relief, de la côte et des fleuves ; les biens d'Azgaar l'affinent quand la carte en porte, sans jamais être requis.
4. **Les prix de base restent ceux des règles** (règle 8, règle 18) : le moteur ne change que le facteur, borné.
5. **Une politique d'État est une réponse, pas un dé** (V4-36) : elle a une cause au journal, et des effets qu'on voit en jeu.
6. **L'IA ne fixe aucun prix** : le moteur lui donne le prix et, au besoin, sa raison en une phrase.

## 3. Les familles de denrées

Liste fermée, à faire relire (V4-83) : `grain`, `meat` (viande et gibier), `fish`, `produce` (fruits, légumes), `salt`, `spices` (épices, herbes), `drink` (vin, bière), `timber`, `stone`, `iron` (métaux communs), `precious` (métaux précieux, gemmes), `cloth` (laine, lin, cuir, fourrures), `craft` (outils, armes, armures), `luxury`, `livestock` (montures, bêtes), `remedies` (potions, remèdes).

Les familles sauvages (`meat`, `fish`, `produce`, `spices`, `timber`, `remedies`) lisent les réserves de la nature (`specs/faune-et-flore.md` §4) : un gibier rare renchérit la viande.

### 3.1 Les denrées nommées

Une famille suffit pour presque tout. Quelques denrées ont leur propre ligne, quand l'auteur le décide : le sel, une épice rare, un vin réputé, une teinture, une fourrure. Une denrée nommée a sa famille, ses lieux de production (biome, relief, ou une ville précise tirée à graine fixe dans le monde) et son propre niveau d'abondance ; elle suit sinon les mêmes calculs. Liste courte, une dizaine au plus pour commencer (V4-83).

Les plantes cultivées du catalogue de la nature (`specs/faune-et-flore.md` §3.6) disent ce que produit la famille `grain`, `produce` ou `drink` d'une ville : du riz ici, du blé là.

### 3.2 Les denrées altérées

Une ville dont les champs, la forêt ou la mine touchent une terre à forte empreinte magique (`specs/faune-et-flore.md` §3.8) produit une **denrée nommée altérée** : un vin, un grain, un fer, un bois à part. Tirée à graine fixe par monde, une par ville au plus, peu de villes par monde. Elle suit les calculs d'une denrée nommée ; sa propriété vient de la même table que les plantes altérées, avec les chiffres des règles. Dans l'histoire, elle enrichit la ville et attire les convoitises : une cause de guerres, de monopoles (§6) et de contrebande.

## 4. L'abondance d'une denrée dans une ville

Cinq niveaux, dits en mots : **pénurie, rare, ordinaire, abondant, surabondant**.

```
abondance = production(biome, relief, côte, fleuve, ressources, réserves de la nature)
          − besoin(population, richesse)
          + apports des routes(volume des liens, abondance chez les voisins)
          ± présent(famine, guerre, siège, embargo, port abîmé)
```

- La **production** est une table maison, 13 biomes × familles, corrigée par le relief (la pierre et le fer en montagne, le sel sur la côte ou dans un désert) et par les ressources de V4-40.
- Les **apports** réutilisent le volume des liens de `sim/economie.ts` : une denrée coule de la ville où elle abonde vers celle où elle manque, et s'amenuise avec la distance. Une route coupée par la guerre n'apporte plus rien.
- Le **prix** : facteur de 0,5 (surabondant) à 3 (pénurie), multiplié par les facteurs déjà en place (famine, guerre), puis par la monnaie (V4-48) et la politique du lieu (§6).

## 5. En jeu

- Le prix d'un même objet change d'une ville à l'autre, et le fil dit pourquoi quand l'écart est net (« le sel vient de loin »).
- **Acheter ici, vendre là-bas** : une personne qui joue peut vivre du commerce. Le prix de vente suit l'abondance du lieu ; les rumeurs disent où une denrée manque ; la charge et la route (ADR 0139) font le reste.
- Une denrée en pénurie disparaît des étals ; elle peut se trouver au marché noir (§6).

## 6. Les États règlent les prix

Une liste fermée de politiques, par État et par famille de denrées :

| Politique | Effet sur le prix | Effet de bord |
|---|---|---|
| Prix fixé (plafond) | Le prix officiel ne monte pas | Si la denrée manque : étals vides, rationnement, marché noir plus cher |
| Monopole (sel, fer…) | Un seul vendeur, prix plus haut | Contrebande ; recette pour le trésor |
| Taxe, octroi, péage | Prix plus haut à l'entrée de la ville ou sur la route | Recette pour le trésor ; fraude ; révolte contre l'impôt (V4-48) |
| Interdit (armes, poisons, magie…) | Rien en vente libre | Marché noir, peine si l'on est pris (V4-47) |
| Réquisition (en guerre) | La denrée manque pour tout le monde | Colère, baisse de la stabilité |

- **Qui choisit quoi** : d'après le régime de l'État (emprise, répression), l'état de son trésor et la crise du moment. Un État à forte emprise fixe les prix pendant une famine ; un État endetté crée un monopole ou une taxe ; un État en guerre réquisitionne. Plusieurs réponses restent possibles (V4-36).
- **Dans l'histoire** : l'édit entre au journal avec sa cause ; il peut nourrir une révolte, une contrebande, une ville marchande qui s'enrichit.
- **Au présent** : la page d'un État liste ses politiques connues ; le moteur les applique aux prix et aux étals.
- **Le marché noir** est un lieu ou une personne à trouver (réputation, Investigation, contacts), avec ses risques ; le détail dépend de la loi et du crime (V4-47).

### 6.1 Les objets magiques : un marché de connaisseurs

Choix de l'auteur (9 décembre 2026) : les objets magiques ne suivent pas l'abondance d'une famille. Ils ont leur marché à part, **comme l'art**.

- **Pas de prix affiché.** Chaque objet a une **estimation**, tirée des règles d'après sa rareté ; personne ne la lit sur une étiquette.
- **Les connaisseurs** : quelques personnes par monde (collectionneurs, sages, marchands d'art, prêtres, mages), surtout dans les villes grandes et riches, tirées à graine fixe et nées au wiki à la découverte. Elles savent estimer, achètent près de l'estimation, vendent rarement, et peuvent chercher une pièce sur commande.
- **Ailleurs** : un marchand ordinaire n'y voit qu'une épée, ou en offre une misère ; il peut aussi se faire rouler. Le personnage estime lui-même par un test d'Arcanes ou d'Histoire.
- **Ce qui fait monter le prix** : la légende de l'objet (un artefact de l'histoire vaut plus qu'un objet sans passé, V4-51), sa rareté, et la rivalité : deux connaisseurs qui le veulent enchérissent.
- **Ce qui le fait baisser ou le cache** : un interdit sur la magie (§6) pousse tout ce marché dans l'ombre ; une provenance douteuse (volé, pillé dans une tombe) fait fuir les uns et attire les autres.
- Les fossiles, les pièces des bêtes altérées et les œuvres d'art passent par les mêmes connaisseurs.
- La monnaie (V4-48) pèse sur l'estimation comme sur tout prix.

## 7. Ce qu'on ne fait pas

- Suivre chaque objet, chaque caravane ou chaque marchand au loin.
- Un marché à l'équilibre calculé (offre, demande, élasticités) : cinq niveaux suffisent.
- Changer un prix de base des règles.
- Laisser l'IA marchander de son cru : le marchandage reste un jet, arbitré par le moteur.

## 8. Choix de l'auteur (9 décembre 2026)

1. **Le grain** : des familles de denrées par défaut, plus **quelques denrées nommées** suivies à part quand elles comptent (§3.1). Pas de suivi objet par objet.
2. **Les dix denrées nommées** proposées dans `docs/economie/denrees.md` §5 sont gardées ; des denrées altérées naissent près des terres à forte empreinte magique (§3.2).
3. **Les objets magiques** : un marché de connaisseurs, comme l'art (§6.1).
4. **Le moment** : la liste des familles tout de suite (V4-83, de la rédaction), le code après le récit et les règles jouables, avec la monnaie (V4-48) et la loi (V4-47).
