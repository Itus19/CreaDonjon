# Relecture des tickets des règles jouables (V4-53 à V4-60)

**Date :** 9 décembre 2026 · **Par :** Fable, à la demande de l'auteur (« est-ce qu'il faudrait que Fable passe sur les derniers tickets afin de voir s'il y a des manques ou des choses à améliorer ? »)
**Lu :** V4-30, V4-53 à V4-60, `docs/CAP.md`, `specs/regles-blocs.md`, `specs/ruleset-personnel.md` §1 à §3, `docs/etude-regles-jouables.md`, `docs/couverture-srd.md`, les schémas de `src/core/schemas/rule-blocks/`, `src/core/rules/triggers.ts`, `components/rules/`, et les quatre fichiers de données du dossier du projet (comptés, non recopiés).
**Livré avec cette note :** `specs/editeur-de-fiche.md`, les tickets corrigés, V4-61 et V4-62. Aucun code.

## En bref

Les tickets vont dans la bonne direction : une seule façon d'écrire ce qu'une règle fait, un seul éditeur, le contenu personnel hors de Git. Trois défauts de construction, corrigés dans cette PR :

1. **La même décision était demandée six fois.** Chaque ticket de V4-55 à V4-60 devait trancher « un vocabulaire d'effets commun ? » dans son ADR. Elle est prise une fois, dans V4-61, avant les sorts.
2. **Le corpus était découpé deux fois.** V4-54 découpait les 2 000 fiches, puis chaque ticket de famille redécoupait les siennes. V4-54 travaille maintenant sur un échantillon, et chaque famille complète le catalogue.
3. **Le ticket le plus urgent était aussi le plus gros.** V4-53 demandait de structurer 90 pages avant que la table puisse jouer. Il livre d'abord ce qui est prêt et les 13 sous-classes des joueuses ; le reste passe à V4-62.

Quatre décisions reviennent à l'auteur : §6.

## 1. Les manques

| # | Manque | Où | Corrigé |
|---|---|---|---|
| 1 | Les 109 objets magiques sont dans le texte de V4-53 mais dans aucun critère d'acceptation. V4-59 en comptait 101, le fichier en a 109 (plus Vague, sans texte) | V4-53, V4-59 | oui |
| 2 | Rien ne dit d'où le script d'import se lance. La table joue sur la base en ligne, et les fichiers sont dans le dossier du projet, pas sur le poste | V4-53 | oui : le script prend son dossier en argument |
| 3 | Quatre sorts du Manuel ont un autre nom dans le SRD français. L'import créerait des doublons | V4-53 | oui : le script les liste et refuse le doublon |
| 4 | `ingest-srd` purge les entrées inconnues : rien ne vérifie qu'il épargne le ruleset personnel | V4-53 | oui : un test |
| 5 | Les fiches sans texte (certains dons, Vague) : importées ou ignorées ? | V4-53 | oui : importées et signalées |
| 6 | **Relire les anciennes fiches.** « Remettre tout le corpus dans cette forme » ne parlait que de l'import. Restaient les surcharges des variantes (`patch_block` écrits contre l'ancienne forme), les entrées maison, et les sauvegardes en fichier, qui contiennent des lignes exactes (ADR 0140) | V4-55 à V4-60 | oui : `specs/editeur-de-fiche.md` §3 |
| 7 | **Le moteur.** Unifier le vocabulaire veut dire que `castSpell` et l'exécution d'une activation appellent le même code. Aucun ticket ne le portait : c'était caché dans « passer tout le corpus à la nouvelle forme » | V4-55 | oui : V4-61, puis V4-55 |
| 8 | Aucun critère ne mesurait ce que le chantier rapporte en règles jouables : on pouvait finir six tickets avec de belles fiches et la même couverture | V4-55 à V4-60 | oui : couverture avant et après |
| 9 | Les anciens formulaires n'étaient jamais supprimés : on finissait avec l'éditeur unique **et** les cinq formulaires | V4-55 à V4-60 | oui |
| 10 | `specs/regles-blocs.md` §5 et `REQUIRED_BLOCKS` n'étaient mis à jour par aucun ticket. La spec ne décrit plus la moitié des blocs du code | V4-55 à V4-60 | oui |
| 11 | **Les actions communes** (Attaquer, Foncer, Esquiver, Se cacher, Aider, Chercher, Influencer, Se tenir prêt, lutte, combat à deux armes, abri, repos) ne sont dans aucune famille de fiches | aucun | oui : relevées par V4-30 |
| 12 | Une portée, une zone et une durée s'écrivent de trois façons dans le code. V4-55 le voyait pour les sorts seulement | V4-55 | oui : `specs/editeur-de-fiche.md` §2.4, V4-61 |
| 13 | Une zone géométrique (un cône) face aux zones abstraites du solo : « à trancher » depuis l'étude, jamais repris | V4-55, V4-60 | oui : question de l'ADR de V4-61 |
| 14 | Quatre artefacts et les modrons viennent de textes de 2014 : la fiche ne le disait pas | V4-53 | oui |

Non corrigé, à garder en tête : le relevé `docs/couverture-srd.md` date du 17 novembre. V4-30 le régénère ; les pourcentages cités dans les tickets sont ceux de novembre.

## 2. Les recouvrements

**V4-30 et V4-54.** Les deux listaient les briques manquantes, écrivaient les tickets de moteur et soumettaient un ordre à l'auteur. Partage retenu :

| | V4-30 | V4-54 |
|---|---|---|
| Relevé jouable, partiel, non évalué, par classe et par niveau | oui | — |
| Phases d'un tour, actions communes | oui | les lit |
| Catalogue de briques, briques manquantes | — | oui, le seul |
| Tickets | phases et actions manquantes | briques du moteur |
| Choix soumis à l'auteur | la première classe | l'ordre des briques |

**V4-54 et V4-55 à V4-60.** Découpage en double : voir « En bref », point 2. Un seul catalogue, `docs/briques-de-regles.md`, que chaque famille complète.

**V4-55 et V4-54.** V4-55 se disait « premier lot de V4-54 » et pouvait partir avant lui, pendant que V4-56 en dépendait. L'ordre est maintenant net : V4-54, V4-61, V4-55.

**V4-59 et V4-51.** V4-51 (les artefacts de l'histoire deviennent jouables) attendait « les objets magiques de V4-30 ». C'est V4-59 qui les rend jouables : renvoi corrigé.

**V4-60 et la fiche PNJ allégée.** Deux formes de créature. Recommandation portée au ticket : une seule, dont la fiche allégée est une vue.

**V4-58 et V4-34.** L'hérédité lit les traits d'espèce : les clés des traits ne doivent pas changer.

## 3. La cohérence avec le cap

- **Le cap place les règles jouables à l'étape 7**, après l'installateur, le récit et la liberté. La demande du 9 décembre met V4-53 en tête, et c'est dit dans l'index. Mais V4-54 à V4-61 sont huit tickets lourds, et l'index ne disait pas s'ils passent avant ou après le récit. **Décision 1.**
- **Le chantier sert bien le pilier « durée »**, à une condition : qu'il rapporte des règles jouables et pas seulement des fiches bien rangées. D'où le critère de couverture ajouté partout.
- **« L'IA ne produit aucune donnée »** : le bouton « Proposer depuis le texte » (V3.2-270), gardé par V4-55, n'y contrevient pas. C'est un outil d'écriture, hors du tour de jeu, relu par une personne et validé par Zod. Dit dans les lignes directrices (§4.3).
- **La table ne dirige plus les priorités**, dit le cap ; V4-53 est une exception demandée par l'auteur, et elle est petite une fois découpée.
- **Pas d'abstraction pour un besoin futur** : créer une classe entière, un objet intelligent ou une créature dans l'éditeur n'est demandé par aucun cas concret aujourd'hui. Les tickets gardent ces points, mais derrière la conversion du corpus, et la création de classe attend (**décision 4**).

## 4. La cohérence avec `specs/regles-blocs.md`

- **§2, `schema_version`** : prévu pour faire évoluer un bloc, jamais employé. C'est le mécanisme de relecture de V4-61.
- **§3, les primitives** : `Range`, `Area` et `Duration` existent dans le code et ne servent pas aux sorts. « Ajouter une primitive est une décision d'architecture » : le vocabulaire d'effets commun en est une, d'où un ADR, mais un seul.
- **§4, six mises en page** : les tickets les respectent.
- **§5** : la spec prévoyait `effects` avec « déclencheur, cibles, sauvegarde, dégâts, conditions ». Le code en a fait un champ par sort. La cible des tickets est un retour à la spec.
- **§5, `REQUIRED_BLOCKS`** : « fixer la fiche minimale » n'a pas besoin d'un ADR par famille. C'est une mise à jour de cette liste et du catalogue.
- **§8, la surcharge par bloc** : c'est elle qui rend la conversion délicate (manque 6).
- **§12** : un bloc n'apparaît qu'une fois par fiche, sauf `custom_table` et `description`. L'éditeur le fait respecter.

Et avec `specs/ruleset-personnel.md` : V4-53 met en base **le texte entier** des règles, là où la spec (§1) et le skill `saisir-regles` demandent la mécanique et une référence de page. **Décision 2.**

## 5. L'ordre

```
V4-53 ──▶ V4-62 ──▶ V4-54 ──▶ V4-61 ──▶ V4-55 ──▶ V4-56 ──┬▶ V4-57
(table)   (reste)   (briques)  (noyau)   (sorts,   (dons,   ├▶ V4-58
V4-30 ────────────────▲                  éditeur)  états)   ├▶ V4-59 (dès V4-55)
(relevé, en parallèle)                                      └▶ V4-60

Après la décision 4 de l'auteur : l'éditeur sort de V4-55 et devient V4-63, après V4-60.
```

- V4-53 et V4-30 partent tout de suite, ensemble.
- La part SRD de V4-54 peut commencer avant V4-62.
- V4-56 passe juste après les sorts : les classes, les espèces et les créatures renvoient vers des aptitudes.
- V4-59 ne dépend pas de V4-56 : il peut se faire à côté de V4-57 ou V4-58.
- Chaque ticket de famille se coupe en deux PR : données et noyau (Opus), puis écran (Sonnet) après le choix des esquisses.

## 6. Les décisions de l'auteur

**Réponses de l'auteur, le 9 décembre** : 1, en parallèle ; 2, le texte entier en base ; 3, le vocabulaire recommandé ; 4, on restructure d'abord toutes les fiches, et l'outil de création vient ensuite. Cette dernière réponse sort l'éditeur de V4-55 à V4-60 : il devient V4-63, après la série. Les tickets et `specs/editeur-de-fiche.md` sont à jour.

Les questions, telles qu'elles étaient posées :

1. **Quand faire V4-54 à V4-61 ?** Le cap les met après le récit (étapes 3 à 6). Recommandation : en parallèle, dans un fil à part, une famille à la fois. Ils vivent dans le noyau, sans modèle d'IA et presque sans base, donc ils ne gênent ni l'installateur ni le récit.
2. **Le texte des règles personnelles en base, ou une référence de page ?** V4-53 dit « le texte entier, la table le lit en jouant » ; la spec et le skill disent « une référence de page ». Si l'auteur confirme le texte entier, V4-53 amende la spec et le skill. Dans les deux cas rien n'entre dans Git, et les garde-fous de partage restent.
3. **Le vocabulaire commun est celui des aptitudes** (déclencheurs et activations), étendu aux sorts, aux objets et aux monstres. C'est le choix qui engage le plus : il réécrit le chemin des sorts dans le moteur. Recommandé (`specs/editeur-de-fiche.md` §2) ; l'ADR de V4-61 le soumettra avec les comptes de V4-54.
4. **Créer une classe entière dans l'éditeur** : recommandation, attendre que les sous-classes de l'auteur soient faites avec l'éditeur.
