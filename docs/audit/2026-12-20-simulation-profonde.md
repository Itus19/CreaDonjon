# État des lieux — une simulation profonde, d'où l'histoire émerge

**Date :** 20 décembre 2026 · **Fil :** « Simuler les flux, la contrebande et les drogues » · **Tickets :** V4-213 à V4-223 (`docs/backlog-v4/11-les-flux-et-les-ombres/`)

## 1. La question de l'auteur

> Les flux de marchandises et de gens sont-ils simulés (des routes plus fréquentées que d'autres) ? La contrebande et les drogues le sont-elles (marché noir, deal, dépendance, traite des esclaves) ? Et qu'est-ce qui peut encore manquer pour avoir une simulation profonde et cohérente avec ce qui peut exister, d'où l'histoire émerge aussi naturellement que possible ?

## 2. Ce qui est simulé aujourd'hui (codé et fusionné)

**L'histoire du monde**, année par année, de la fondation au présent puis après (`src/core/worldgen/history/sim/`, `specs/histoire-du-monde.md`) :

| Couche | Ce qu'elle fait |
|---|---|
| Climat, récoltes | Ères chaudes et froides, sécheresses, famines ; le grain voyage par les liens ouverts |
| Catastrophes | Épidémies qui se propagent par les liens, éruptions, crues, incendies |
| Population, migrations | Croissance plafonnée, réfugiés poussés par la famine, la guerre, l'épidémie, l'oppression ; peuples qui se mêlent ; fondations et ruines |
| Économie | **Un volume de commerce par lien et par année** (modèle gravitaire, coupé par la guerre) ; richesse des villes, trésor des États, âges d'or et crises |
| Politique, guerres, révoltes | Stabilité, relations, guerres aux effets réels, sécessions, effondrements |
| Religions, légendes, artefacts, figures | Diffusion avec les peuples et les conquêtes, schismes ; faits devenus légendes ; figures avec leur page |
| Après le présent | Un an passe pour le monde quand l'horloge franchit une année ; une ville se rattrape à la saison quand on y arrive |

**Le présent, autour du personnage** : routines et agenda des PNJ, régime de chaque ville (prospérité, crime, emprise, corruption…), événements de l'heure et de la semaine, rumeurs, intrigues (dont « La contrebande »), psyché et attitude, réputation et hauts faits, vols à la tire, voyages avec imprévus, brigands et pirates.

## 3. Réponse directe

- **Les flux** : oui dans l'histoire, non au présent. Le volume d'un lien est recalculé chaque année puis oublié (`sim/etat.ts` : « le volume des liens ne se stocke pas »). Les imprévus de la route (`voyage/imprevus.ts`) dépendent du genre de lien, du terrain, de l'éloignement et du régime, pas du trafic. L'histoire transporte de la richesse, pas des denrées (V4-84 le prévoit).
- **La contrebande** : à moitié. Crime, corruption, intrigue de contrebande, brigands existent. Les interdits d'État (V4-87), le marché noir (V4-88) et la loi (V4-47) sont des tickets non codés.
- **Les drogues et la dépendance** : rien.
- **La servitude et la traite** : rien, sauf une mention dans V4-50.

## 4. Ce qui est déjà prévu (tickets ouverts)

- **Thème 07, un monde neuf** (V4-35 à 52) : mœurs, réponses multiples aux crises, langues de nommage, carte générée, classes et institutions, milieu de vie, longévité des espèces, monstres et magie, lieux d'aventure, succession, mémoire et mensonge, vitesse des nouvelles, loi et crime, monnaie et dette, intime, violence, artefacts jouables, religions ramifiées.
- **Thème 06, l'hérédité** (V4-32 à 34).
- **Thème 08, faune et flore** (V4-71 à 81, 98 à 101) : réserves par contrée, chasse et cueillette, nature dans l'histoire, empreinte magique.
- **Thème 09, l'économie des denrées** (V4-82 à 88, 102, 103) : abondance, prix, commerce du personnage, politiques des États, marché noir, marché des connaisseurs.

Ces tickets couvrent beaucoup. Ce qui manque est surtout **ce qui relie** : les flux au présent, des acteurs collectifs qui durent, le retour du jeu dans la simulation, le besoin des individus, et le choix des histoires qui arrivent au personnage.

## 5. Ce qui manque, et les tickets qui le prennent

| Manque | Pourquoi il compte pour une histoire qui émerge | Ticket |
|---|---|---|
| Le trafic d'un lien n'existe pas au présent | Une grande route et un chemin perdu ne racontent pas la même chose ; le trafic attire marchands, auberges et brigands | V4-214 |
| Personne ne voyage pour une raison saisonnière | Foires, pèlerinages, moissons et réfugiés rythment une année et remplissent les routes | V4-215 |
| Aucun groupe ne dure | Une bande née d'une armée licenciée, qui tient une route et finit seigneur ou pendue, est une histoire qui se suit | V4-216 |
| Ni drogue ni commerce de drogue | Une route de la drogue, un monopole, une ville rongée : des causes de crime, de guerre et de crise | V4-217 |
| Ni dépendance | Un levier sur les PNJ, un risque pour le personnage, avec la même règle pour tous | V4-218 |
| Ni servitude ni traite | Les guerres font des captifs, des villes vivent de la traite, d'autres l'abolissent : révoltes, fuites, rancunes | V4-219 |
| Ce que fait le personnage ne revient pas dans le monde | Sans ce retour, le monde ne répond pas : c'est le manque le plus grave pour l'émergence | V4-220 |
| Les gens n'ont pas de condition matérielle | Le manque pousse au vol, à la délation, à la bande, au départ : c'est le pont entre les agrégats et les individus | V4-221 |
| Rien ne choisit ce qui vient au-devant du personnage | Des milliers de faits simulés ne font pas une histoire si on n'en croise aucun ; le tri d'histoires (« story sifting ») en fait des rumeurs, des demandes, des offres, sans rien inventer | V4-222 |
| Rien ne vérifie la cohérence de l'ensemble | Chaque couche ajoutée peut en dérégler une autre ; la chaîne des causes rend chaque fait explicable | V4-223 |

Le tout se conçoit d'abord en une fois (V4-213, Fable), pour que ces tickets partagent un modèle au lieu de s'empiler.

## 6. Plus petits, sans ticket : à la demande de l'auteur

- **Les commerces du vice** : tripots, maisons closes, combats clandestins. **L'auteur les veut dans la simulation (20 décembre)** : ils entrent dans V4-217, avec les mêmes règles que la drogue.
- **L'espionnage** : des États qui ont des informateurs, des nouvelles qui voyagent plus vite pour qui paie. Se grefferait sur V4-46.
- **Les langues de commerce** : une langue véhiculaire le long des grandes routes. Se grefferait sur V4-37 et V4-214.

## 7. Ce qu'on ne fait pas

- Suivre chaque caravane, chaque marchand ou chaque captif au loin : un flux reste un nombre par lien et par année (`specs/economie-des-denrees.md` §7).
- Un marché à l'équilibre calculé.
- Ce que le thème 07 a déjà écarté : démographie fine par âge, techniques une à une, arts.

## 8. Ordre proposé

V4-213 (conception), V4-223 (le banc, pour régler le reste), V4-214, V4-220, V4-216, V4-215, V4-221, V4-222 ; puis V4-217 et V4-218 après l'économie des denrées et le marché noir (V4-84 à 88), et V4-219 après V4-50. Comme les thèmes 07 à 09, ce thème est **hors du chemin critique** (`docs/CAP.md` §4) : après le récit pour un petit modèle et les règles jouables, sauf si l'auteur le demande plus tôt.

## 9. Les choix de l'auteur (20 décembre 2026)

1. **Les substances** : une liste est proposée, `docs/economie/substances.md` (plantes de la flore, plantes et produits animaux à ajouter, préparations, substances magiques) ; à relire.
2. **La dépendance** : aucune règle officielle en D&D 5e ; on part de celle de Pathfinder 1 (licence ouverte), traduite en 2024, et elle devient la nôtre (V4-218). Les chiffres sont à valider.
3. **La servitude** : les huit formes proposées sont validées (V4-219).
4. **Les commerces du vice** : dans la simulation (V4-217), et un État peut les **encadrer ou les tenir lui-même** (comme la prostitution à Amsterdam).
5. **L'ordre** : ce thème reste après le récit pour un petit modèle et les règles jouables.
