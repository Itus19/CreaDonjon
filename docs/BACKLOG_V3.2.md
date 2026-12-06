# Backlog V3.2 — Le solo à l'usage

**Version :** 1.1 — 29 novembre 2026 (tableau remis à jour d'après le code ; version 1.0 du 18 novembre)
**Ouvert après la première séance solo réellement jouée.**

Même esprit que la V3.1, et même discipline : **pas de lots planifiés à l'avance**. Ce backlog recueille ce que le mode solo montre **quand on y joue vraiment**, séance après séance. Un ticket s'y ajoute quand quelque chose a gêné à l'écran, pas quand il a été imaginé. Taille attendue : `S` ou `M` ; un ticket plus gros se découpe.

La différence avec la V3.1 : celle-ci recueillait les rugosités de l'outil (le wiki, les règles, les écrans du MJ) ; celle-là recueille ce qui gêne **en jouant**. C'est la matière que les lots E et F du backlog V3 attendent (`docs/BACKLOG_V3.md`, étape 1 : jouer) — mais ces tickets-ci se corrigent sans attendre, ils ne demandent pas trois séances.

**Lire les titres.** ☑ : terminé, c'est-à-dire code fusionné et critères vérifiables par les tests cochés ; ce qui ne se vérifie qu'en jouant, à l'écran ou avec le modèle local est listé plus bas, « À vérifier par l'auteur ». ☐ : il reste du code à écrire. Sous chaque titre, le **modèle conseillé** et s'il faut un **modèle d'IA joignable** pour coder ou vérifier (même convention que V3 et V3.1).

---

## Déjà ouverts ailleurs, même séance

Trois défauts de la même séance vivent dans la V3.1, parce qu'ils y ont été relevés avant l'ouverture de ce backlog. Ils font partie du même chantier et ne sont pas renumérotés :

| Ticket | Titre |
|---|---|
| [V3.1-225](backlog-v3.1/01-rugosites.md) | Le solo ne peut pas faire apparaître un figurant (le tirage est inerte) |
| [V3.1-226](backlog-v3.1/01-rugosites.md) | Une question posée dans la fiction n'est pas une question au MJ |
| [V3.1-227](backlog-v3.1/01-rugosites.md) | « Présents » doit montrer les inconnus, avec ce qu'on en voit |
| [V3.1-223](backlog-v3.1/01-rugosites.md) | Un tour sans narration doit le dire |

---

## Ordre recommandé

1. **Ce qui coûte peu et gêne à chaque tour** : V3.2-4 (la zone qui ne se vide pas), V3.2-3 (on ne sait pas si c'est parti), V3.2-2 (le contour).
2. **Ce qui change le texte lui-même** : V3.2-5 (la deuxième personne) — une ligne de consigne, un réglage de partie.
3. **Ce qui demande du dessin** : V3.2-1 (les bulles), V3.2-12 (les volets), puis V3.2-7 (l'onglet Wiki).
4. **Ce qui demande de la conception** : V3.2-6 (les liens automatiques), le plus risqué ; V3.2-13 (l'attitude perçue), puis V3.2-14 qui en dépend.
5. **Ce qui casse le jeu à chaque auberge** : V3.2-8 et 9 (le moteur règle un échange, au prix des règles), puis 10 (l'écran), puis 11 (le PNJ sait ce que tu as et ce que tu dois). Décision : ADR 0110.
6. **La vie du monde** (`07-vie-du-monde.md`, ADR 0115) : après la fusion de la PR #17, V3.2-29 à 40.
7. **La fiche allégée des PNJ** (`08-fiche-pnj.md`, ADR 0118) : V3.2-46 à 52.
8. **L'écran de jeu** (`09-ecran-de-jeu.md`, ADR 0120) : lot 1 (V3.2-55 à 58) et la date (V3.2-59), les petits correctifs (69 à 71), puis le volet d'une personne (60 à 65) et le combat (66 à 68, 73, 74 ; ADR 0121).
9. **Le début d'une partie solo** (`11-debut-de-partie.md`) : V3.2-88 (le personnage créé est le personnage joué) et 104 (sa description), puis 89 (un monde par partie, ADR 0126), 90 à 92 (graine, écran de nouvelle partie, carte importée), 93 (parcours et scène d'ouverture), 105 (les réglages en cours de partie), 106 (la faim et la soif).
10. **Les quêtes et les sorts** (`12-quetes-et-sorts.md`) : V3.2-96 et 97 (les sorts), puis 94 et 95 (les quêtes), puis 98 (les chiffres de fin).
11. **Les intrigues et la destinée** (`13-intrigues.md`) : V3.2-107 (spec et ADR), puis 108 et 110 (noyau, banque de gabarits), 109 (l'avancement, après V3.2-33), 111 et 112 (habillage, contact avec les quêtes), 113 (les réglages), 114 (le fil rouge), 115 plus tard, 121 (les indices à portée des sens).
12. **Les plans d'espace** (`14-plans-d-espace.md`, ADR 0132) : V3.2-122 et 123 (noyau, gabarits), 124 (ce qui change), 125 (positions dans la scène), 126 (fouille et indices), 127 (combat), 128 (récit) ; puis le plan de ville à la demande, 129 (étude du portage) à 132.
13. **Le rendu des cartes** (`15-rendu-des-cartes.md`, ADR 0133) : après V3.2-122, 139 (lumière et vision sur le plan) puis 140 (le dessin du plan) ; pour la carte du monde, 141 (la géométrie gardée), 142 (la carte dessinée), 143 (ses calques).
14. **L'outillage de Claude** (`16-outillage-claude.md`, audit du 5 décembre) : V3.2-149 (lire une section) puis 150 (déléguer à nouveau), qui font l'essentiel du gain ; 151 (règle et histoire séparées, index) ; 152 (`CLAUDE.md` allégé, après 149 et 151) ; 153 (planches, sur choix de l'auteur).

---

## À vérifier par l'auteur

*Remise à jour du 29 novembre, d'après le code et les PR fusionnées (jusqu'à #101).* Ces tickets sont codés et testés ; il reste un geste que seul l'auteur peut faire.

**Migrations et test contre la vraie base** (à faire en premier : sans elles, les écrans concernés s'affichent sans indices ni savoir des PNJ) :
- V3.2-49 : `20261127150000_indices_decouverts.sql`.
- V3.2-80 : `20261128100000_savoir_des_pnj.sql`.
- V3.2-87 : `20261128120000_indices_a_table.sql`.
- V3.2-32 : `20261129170000_agenda_de_la_vie.sql`, puis `npx vitest run src/server/repos/lifeAgendaRls.integration.test.ts`.
- V3.2-85 : `npx vitest run src/server/repos/indicesEtSavoirRls.integration.test.ts`, une fois les trois migrations appliquées.

**Avec le modèle local (LM Studio)** : V3.2-64 (parler à un PNJ sans façon de parler au wiki : une note « Façon de parler » apparaît dans Changements ; son humeur vue s'affiche sous son nom dans le volet ; une arme qu'il n'a pas, nommée par le récit, n'entre pas dans sa fiche), V3.2-15 (poser au MJ une façade « amical » sur un PNJ qui hait le personnage : l'anneau du rail dit « amical », la narration le montre aimable, avec au plus un indice), V3.2-32 (un PNJ qui annonce « demain à l'aube, au marché » n'est plus au comptoir le lendemain), V3.2-38 (demander à l'aubergiste où trouver le noble ou un artisan : sa page naît avec « Selon … », puis aller voir ; et en arrivant dans une ville, le noble et le prêtre sont dans le wiki, de nom), V3.2-102 (dix tours sans « narration inutilisable »), V3.2-23 et V3.2-101 (rejouer le corpus du classement, `AI_EVAL_CLASSEMENT=1`), V3.2-111 (l'habillage d'une intrigue).

**En jouant ou à l'écran** :
- L'écran de jeu : V3.2-1 (le fil sur un vrai téléphone), 7, 12, 14, 16 (colonnes), 55 à 58 (rail et volet), 60 à 63 (le volet d'une personne : la psyché découverte après un jet de Perspicacité, « comment tu le sais » au survol ; portrait, état visible, « Envers toi » en barres ; la fiche découverte, CA estimée puis exacte après une attaque, en tête pendant un combat), 67 (le combat dans le rail : entrée rouge et pulsée, contour, pastille du bandeau, volet Combat et déroulé des combats passés), 68 (attaquer un présent : la pastille « Initiative » d'abord, la carte de l'ordre, un PNJ plus rapide frappe avant l'attaque, pastilles d'économie d'action dans le volet ; reste de 66 : changer d'avis avant l'initiative retire le combat, attaquer juste après une Discrétion réussie surprend tout le monde), 72 (page wiki d'un PJ).
- La narration : V3.2-17, 18, 19, 24, 100, 120 (les liens vers les fiches, sur de vrais récits).
- Les PNJ : V3.2-46, 47, 48, 52, 54, 81 à 84, 86.
- La vie du monde : V3.2-37 (l'archétype de vie sous le radar d'une fiche « aubergiste », puis changé à la main) ; V3.2-34 (relire le catalogue des événements dans `src/core/worldgen/events.ts`, puis passer une soirée dans une taverne) ; V3.2-39 (flâner au marché d'une ville agitée avec un personnage peu attentif : la bourse s'allège sans un mot, et le manque se dit une fois, au plus tard quelques heures après ou au premier achat) ; V3.2-35 (revenir dans une ville après quelques semaines : ses grands événements récents se disent à l'arrivée, et une émeute d'une grande ville finit par arriver ailleurs comme rumeur).
- Le combat : V3.2-66.
- Le début de partie : V3.2-91 (avec la carte Anteau), 93.
- La fin de partie : V3.2-78, « Nouveau personnage, même monde » (mourir, passer la main, créer, ouvrir le lendemain) « Reprendre un compagnon » (mourir près d'un ami, le choisir, créer sa fiche, reprendre dans la scène) et « Jouer l'héritier ou l'héritière » (mourir avec une ardoise et de l'argent, créer son enfant, voir à l'ouverture la bourse, l'ardoise et l'accueil des PNJ qui aimaient ou détestaient le défunt).
- Les intrigues : V3.2-112 (une intrigue complète, de l'indice au dénouement).
- La carte du monde : V3.2-142 (réimporter Anteau, ouvrir la carte entière sur la fiche de la frise et sur un vrai téléphone ; en partie, l'onglet Carte ne montre que les villes découvertes) ; V3.2-143 (le groupe sur sa ville, la nuit et la météo du moment sur la carte).
- Le plan de la pièce : V3.2-140 (onglet Plan en partie : on ne voit que ce que la lumière et la vue permettent ; toucher le plan déplace le personnage ; fluidité sur un vrai téléphone et arrêt de la pluie avec « réduire les animations »).

---

## Où trouver un ticket

| Fichier | Contenu |
|---|---|
| [`01-ecran-du-solo.md`](backlog-v3.2/01-ecran-du-solo.md) | L'écran central : bulles, contour, chargement, envoi, jet dans le fil, faux jets (V3.2-1 à 4, 20, 21) |
| [`02-recit-et-liens.md`](backlog-v3.2/02-recit-et-liens.md) | Le texte : la personne du récit, les liens vers les fiches (V3.2-5, 6, 120) |
| [`03-colonnes.md`](backlog-v3.2/03-colonnes.md) | Les colonnes : l'onglet Wiki, les volets, les présents (V3.2-7, 12 à 16, 25) |
| [`04-commerce.md`](backlog-v3.2/04-commerce.md) | Acheter, vendre, échanger : le moteur règle, le PNJ réagit (V3.2-8 à 11) |
| [`05-narration.md`](backlog-v3.2/05-narration.md) | La narration qui fait avancer l'histoire : consigne, horloge, déplacement, repos long, ligne du tour (V3.2-17 à 19, 26, 27) |
| [`06-jet-ou-pas.md`](backlog-v3.2/06-jet-ou-pas.md) | Faut-il un jet ? L'IA classe, le moteur fixe le DD (V3.2-22 à 24, ADR 0113) |
| [`07-vie-du-monde.md`](backlog-v3.2/07-vie-du-monde.md) | La vie du monde : routines, régime, événements, psyché (V3.2-29 à 40, ADR 0115) |
| [`08-fiche-pnj.md`](backlog-v3.2/08-fiche-pnj.md) | La fiche allégée des PNJ, les indices, les jets des PNJ (V3.2-46 à 52, 54, ADR 0118) |
| [`09-ecran-de-jeu.md`](backlog-v3.2/09-ecran-de-jeu.md) | L'écran de jeu : rail de jeu, volet de consultation, volet d'une personne, date, combat, fin de partie, petits correctifs (V3.2-55 à 78, 99, 103, ADR 0120) |
| [`10-correctifs-moteur.md`](backlog-v3.2/10-correctifs-moteur.md) | Les trois correctifs du moteur : contexte de scène, oracle, sortie JSON (V3.2-100 à 102, ADR 0125) |
| [`11-debut-de-partie.md`](backlog-v3.2/11-debut-de-partie.md) | Le début d'une partie solo : un monde par partie, la graine, l'écran de nouvelle partie, la carte importée, la scène d'ouverture (V3.2-88 à 93, 104 à 106) |
| [`12-quetes-et-sorts.md`](backlog-v3.2/12-quetes-et-sorts.md) | Les quêtes et les sorts en solo, et leurs chiffres de fin de partie (V3.2-94 à 98, 116 à 119) |
| [`13-intrigues.md`](backlog-v3.2/13-intrigues.md) | Les intrigues à étapes, leurs réglages de densité et de destinée, le fil rouge (V3.2-107 à 115, 121, 144 à 146) |
| [`14-plans-d-espace.md`](backlog-v3.2/14-plans-d-espace.md) | Les plans d'espace : le plan d'une pièce tiré à graine fixe, positions, fouille, combat, plan de ville (V3.2-122 à 132, ADR 0132) |
| [`15-rendu-des-cartes.md`](backlog-v3.2/15-rendu-des-cartes.md) | Le rendu hybride : la carte du monde dessinée, les plans d'espace dessinés avec repli sur un caractère (V3.2-139 à 143) |
| [`16-outillage-claude.md`](backlog-v3.2/16-outillage-claude.md) | L'outillage de Claude : dépenser moins de jetons (V3.2-148 à 153, audit du 5 décembre) |

**Ouverts** (☐). Les tickets terminés sont dans la table « Terminés », en fin de fichier. Pour lire un ticket : `npm run ticket -- V3.2-NN`.

| Ticket | État | Modèle IA | Titre | Fichier |
|---|---|---|---|---|
| V3.2-78 | ☐ | **avec** | Fin de partie, et continuer dans le même monde | [`09-ecran-de-jeu.md`](backlog-v3.2/09-ecran-de-jeu.md) |
| V3.2-127 | ☐ | sans | Le combat solo sur le plan | [`14-plans-d-espace.md`](backlog-v3.2/14-plans-d-espace.md) |
| V3.2-128 | ☐ | **avec** | Le récit lit le plan | [`14-plans-d-espace.md`](backlog-v3.2/14-plans-d-espace.md) |
| V3.2-129 | ☐ | sans | Étude : porter TownGeneratorOS | [`14-plans-d-espace.md`](backlog-v3.2/14-plans-d-espace.md) |
| V3.2-130 | ☐ | sans | Noyau : le plan d'une ville, tiré à la première visite | [`14-plans-d-espace.md`](backlog-v3.2/14-plans-d-espace.md) |
| V3.2-131 | ☐ | sans | Raccorder les lieux du wiki au plan de ville | [`14-plans-d-espace.md`](backlog-v3.2/14-plans-d-espace.md) |
| V3.2-132 | ☐ | sans | Afficher le plan de ville, au fil des découvertes | [`14-plans-d-espace.md`](backlog-v3.2/14-plans-d-espace.md) |
| V3.2-137 | ☐ | avec | Le récit tient compte de l'intimité du personnage | [`07-vie-du-monde.md`](backlog-v3.2/07-vie-du-monde.md) |
| V3.2-147 | ☐ | sans | Les sorts d'un PNJ, vus puis nommés | [`09-ecran-de-jeu.md`](backlog-v3.2/09-ecran-de-jeu.md) |
| V3.2-153 | ☐ | sans | Des planches du catalogue qu'on lit par section | [`16-outillage-claude.md`](backlog-v3.2/16-outillage-claude.md) |
| V3.2-154 | ☐ | **avec** | L'aveu d'un PNJ, et ce qui a changé son attitude | [`09-ecran-de-jeu.md`](backlog-v3.2/09-ecran-de-jeu.md) |

---

## Méthode

Mêmes règles qu'ailleurs : `docs/CHARTE-UI.md` avant tout code d'interface, une planche du catalogue par élément nouveau ou modifié (`docs/catalogue/`), `docs/CABLAGE.md` avant tout nouveau chargement, `docs/QUOTAS.md` pour ce que ça consomme. Jamais d'émoji.


---

## Terminés

Tickets ☑, gardés pour mémoire ; ce qui reste à vérifier à l'écran ou en jouant est dans « À vérifier par l'auteur ».

| Ticket | État | Modèle IA | Titre | Fichier |
|---|---|---|---|---|
| V3.2-1 | ☑ | sans | Qui parle, et quand : les bulles du fil | [`01-ecran-du-solo.md`](backlog-v3.2/01-ecran-du-solo.md) |
| V3.2-2 | ☑ | sans | Le contour de « Que fais-tu ? » | [`01-ecran-du-solo.md`](backlog-v3.2/01-ecran-du-solo.md) |
| V3.2-3 | ☑ | sans | On ne sait pas si c'est parti, ni si l'IA répond | [`01-ecran-du-solo.md`](backlog-v3.2/01-ecran-du-solo.md) |
| V3.2-4 | ☑ | sans | La zone de texte se vide à l'envoi | [`01-ecran-du-solo.md`](backlog-v3.2/01-ecran-du-solo.md) |
| V3.2-5 | ☑ | **avec** | Le récit s'adresse au joueur : tu, ou vous, son registre et les scènes intimes | [`02-recit-et-liens.md`](backlog-v3.2/02-recit-et-liens.md) |
| V3.2-6 | ☑ | **avec** | Les fiches citées par le récit deviennent des liens | [`02-recit-et-liens.md`](backlog-v3.2/02-recit-et-liens.md) |
| V3.2-7 | ☑ | sans | L'onglet Wiki : chercher et lire sur place | [`03-colonnes.md`](backlog-v3.2/03-colonnes.md) |
| V3.2-8 | ☑ | sans | Le moteur règle un échange | [`04-commerce.md`](backlog-v3.2/04-commerce.md) |
| V3.2-9 | ☑ | sans | Le prix vient des règles et du wiki | [`04-commerce.md`](backlog-v3.2/04-commerce.md) |
| V3.2-10 | ☑ | sans | Acheter, vendre, échanger depuis « Que fais-tu ? » | [`04-commerce.md`](backlog-v3.2/04-commerce.md) |
| V3.2-11 | ☑ | **avec** | Le PNJ sait ce que tu as et ce que tu dois | [`04-commerce.md`](backlog-v3.2/04-commerce.md) |
| V3.2-12 | ☑ | sans | Les volets : le fil s'étale, un onglet au bord de chaque volet | [`03-colonnes.md`](backlog-v3.2/03-colonnes.md) |
| V3.2-13 | ☑ | sans | L'attitude perçue des présents arrive à l'écran (ADR 0111) | [`03-colonnes.md`](backlog-v3.2/03-colonnes.md) |
| V3.2-14 | ☑ | sans | Les présents dans la bande du Monde fermé | [`03-colonnes.md`](backlog-v3.2/03-colonnes.md) |
| V3.2-15 | ☑ | **avec** | Écrire la façade d'un PNJ, et la faire jouer au narrateur | [`03-colonnes.md`](backlog-v3.2/03-colonnes.md) |
| V3.2-16 | ☑ | sans | La fiche repliée montre des jauges circulaires | [`03-colonnes.md`](backlog-v3.2/03-colonnes.md) |
| V3.2-17 | ☑ | **avec** | Une consigne de MJ, et le contexte pour la suivre | [`05-narration.md`](backlog-v3.2/05-narration.md) |
| V3.2-18 | ☑ | sans | L'horloge suit l'histoire | [`05-narration.md`](backlog-v3.2/05-narration.md) |
| V3.2-19 | ☑ | **avec** | L'IA t'emmène ailleurs : lieux et pièces | [`05-narration.md`](backlog-v3.2/05-narration.md) |
| V3.2-20 | ☑ | sans | Le jet demandé se lance depuis le récit, DD et issue masqués au choix | [`01-ecran-du-solo.md`](backlog-v3.2/01-ecran-du-solo.md) |
| V3.2-21 | ☑ | sans | Un nom de compétence ou d'arme au milieu d'une phrase ne lance plus de jet | [`01-ecran-du-solo.md`](backlog-v3.2/01-ecran-du-solo.md) |
| V3.2-22 | ☑ | sans | Du palier au DD, et la réussite automatique | [`06-jet-ou-pas.md`](backlog-v3.2/06-jet-ou-pas.md) |
| V3.2-23 | ☑ | **avec** | Le classifieur, son prompt et son corpus | [`06-jet-ou-pas.md`](backlog-v3.2/06-jet-ou-pas.md) |
| V3.2-24 | ☑ | sans | Le classement joue le tour, la pastille propose | [`06-jet-ou-pas.md`](backlog-v3.2/06-jet-ou-pas.md) |
| V3.2-25 | ☑ | sans | Deux bandes de même largeur | [`03-colonnes.md`](backlog-v3.2/03-colonnes.md) |
| V3.2-26 | ☑ | sans | Dormir dans le récit fait un repos long | [`05-narration.md`](backlog-v3.2/05-narration.md) |
| V3.2-27 | ☑ | sans | La ligne du tour, les notes du monde d'office, le temps du combat | [`05-narration.md`](backlog-v3.2/05-narration.md) |
| V3.2-28 | ☑ | sans | Les présents suivent la pièce | [`05-narration.md`](backlog-v3.2/05-narration.md) |
| V3.2-29 | ☑ | sans | Archétypes de vie et `position()` | [`07-vie-du-monde.md`](backlog-v3.2/07-vie-du-monde.md) |
| V3.2-30 | ☑ | sans | Les gens attachés à un lieu | [`07-vie-du-monde.md`](backlog-v3.2/07-vie-du-monde.md) |
| V3.2-31 | ☑ | sans | La présence calculée dans le solo | [`07-vie-du-monde.md`](backlog-v3.2/07-vie-du-monde.md) |
| V3.2-32 | ☑ | avec | L'agenda : exceptions datées | [`07-vie-du-monde.md`](backlog-v3.2/07-vie-du-monde.md) |
| V3.2-33 | ☑ | sans | Le régime d'une ville | [`07-vie-du-monde.md`](backlog-v3.2/07-vie-du-monde.md) |
| V3.2-34 | ☑ | sans | Les événements à l'heure autour du personnage | [`07-vie-du-monde.md`](backlog-v3.2/07-vie-du-monde.md) |
| V3.2-35 | ☑ | sans | Le rattrapage et les nouvelles qui voyagent | [`07-vie-du-monde.md`](backlog-v3.2/07-vie-du-monde.md) |
| V3.2-36 | ☑ | sans | Le questionnaire de psyché à la Ultima IV | [`07-vie-du-monde.md`](backlog-v3.2/07-vie-du-monde.md) |
| V3.2-37 | ☑ | sans | L'archétype de vie sur la fiche, déduit du métier | [`07-vie-du-monde.md`](backlog-v3.2/07-vie-du-monde.md) |
| V3.2-38 | ☑ | avec | Les absents : témoignages et personnalités publiques | [`07-vie-du-monde.md`](backlog-v3.2/07-vie-du-monde.md) |
| V3.2-39 | ☑ | sans | Un événement non remarqué se découvre plus tard | [`07-vie-du-monde.md`](backlog-v3.2/07-vie-du-monde.md) |
| V3.2-40 | ☑ | sans | Franchise, centres d'intérêt, normes et façades | [`07-vie-du-monde.md`](backlog-v3.2/07-vie-du-monde.md) |
| V3.2-41 | ☑ | sans | Les PNJ restent dans leur rôle, les prix se disent, la pluie reste dehors | [`05-narration.md`](backlog-v3.2/05-narration.md) |
| V3.2-42 | ☑ | sans | La carte se tire dès qu'on la demande | [`05-narration.md`](backlog-v3.2/05-narration.md) |
| V3.2-43 | ☑ | sans | En solo, l'IA sait ce que sait le MJ (ADR 0117) | [`05-narration.md`](backlog-v3.2/05-narration.md) |
| V3.2-44 | ☑ | sans | Une esquisse servie ou nommée par son prénom devient une fiche | [`05-narration.md`](backlog-v3.2/05-narration.md) |
| V3.2-45 | ☑ | sans | Le nom d'une personne calculée, au premier contact | [`07-vie-du-monde.md`](backlog-v3.2/07-vie-du-monde.md) |
| V3.2-46 | ☑ | sans | Jauger quelqu'un n'est pas l'attaquer | [`08-fiche-pnj.md`](backlog-v3.2/08-fiche-pnj.md) |
| V3.2-47 | ☑ | sans | La fiche de base d'un PNJ, tirée du SRD | [`08-fiche-pnj.md`](backlog-v3.2/08-fiche-pnj.md) |
| V3.2-48 | ☑ | sans | Équipement probable et bourse | [`08-fiche-pnj.md`](backlog-v3.2/08-fiche-pnj.md) |
| V3.2-49 | ☑ | sans | La table des indices découverts et la vue joueur (ADR 0118) | [`08-fiche-pnj.md`](backlog-v3.2/08-fiche-pnj.md) |
| V3.2-50 | ☑ | sans | Un jet réussi révèle des indices | [`08-fiche-pnj.md`](backlog-v3.2/08-fiche-pnj.md) |
| V3.2-51 | ☑ | sans | En solo, le wiki se lit en vue joueur | [`08-fiche-pnj.md`](backlog-v3.2/08-fiche-pnj.md) |
| V3.2-52 | ☑ | **avec** | Le moteur fait les jets des PNJ | [`08-fiche-pnj.md`](backlog-v3.2/08-fiche-pnj.md) |
| V3.2-53 | ☑ | sans | Ceux qui partagent la pièce entrent au Wiki | [`05-narration.md`](backlog-v3.2/05-narration.md) |
| V3.2-54 | ☑ | **avec** | Le récit nourrit la fiche du PNJ | [`08-fiche-pnj.md`](backlog-v3.2/08-fiche-pnj.md) |
| V3.2-55 | ☑ | sans | En jeu, le rail devient le rail de jeu | [`09-ecran-de-jeu.md`](backlog-v3.2/09-ecran-de-jeu.md) |
| V3.2-56 | ☑ | sans | Le volet de consultation | [`09-ecran-de-jeu.md`](backlog-v3.2/09-ecran-de-jeu.md) |
| V3.2-57 | ☑ | sans | Les fiches et les règles se lisent en entier dans le volet | [`09-ecran-de-jeu.md`](backlog-v3.2/09-ecran-de-jeu.md) |
| V3.2-58 | ☑ | sans | Les notes dans le volet | [`09-ecran-de-jeu.md`](backlog-v3.2/09-ecran-de-jeu.md) |
| V3.2-59 | ☑ | sans | La date et la saison, dans le bandeau et pour l'IA | [`09-ecran-de-jeu.md`](backlog-v3.2/09-ecran-de-jeu.md) |
| V3.2-60 | ☑ | sans | Le volet d'une personne : portrait, état, humeur | [`09-ecran-de-jeu.md`](backlog-v3.2/09-ecran-de-jeu.md) |
| V3.2-61 | ☑ | sans | « Envers toi » : barres continues avec zone floue | [`09-ecran-de-jeu.md`](backlog-v3.2/09-ecran-de-jeu.md) |
| V3.2-62 | ☑ | sans | Fiche, inventaire et magie découverts | [`09-ecran-de-jeu.md`](backlog-v3.2/09-ecran-de-jeu.md) |
| V3.2-63 | ☑ | sans | La psyché découverte | [`09-ecran-de-jeu.md`](backlog-v3.2/09-ecran-de-jeu.md) |
| V3.2-64 | ☑ | **avec** | Ce que l'IA observe, le moteur l'enregistre | [`09-ecran-de-jeu.md`](backlog-v3.2/09-ecran-de-jeu.md) |
| V3.2-65 | ☑ | sans | L'orientation dans la personnalité | [`09-ecran-de-jeu.md`](backlog-v3.2/09-ecran-de-jeu.md) |
| V3.2-66 | ☑ | sans | ADR : le moteur ouvre un combat en solo | [`09-ecran-de-jeu.md`](backlog-v3.2/09-ecran-de-jeu.md) |
| V3.2-67 | ☑ | sans | Le combat dans le rail | [`09-ecran-de-jeu.md`](backlog-v3.2/09-ecran-de-jeu.md) |
| V3.2-68 | ☑ | sans | L'initiative dans le fil | [`09-ecran-de-jeu.md`](backlog-v3.2/09-ecran-de-jeu.md) |
| V3.2-69 | ☑ | sans | « Demande honorée » ne sort plus dans la ligne du tour | [`09-ecran-de-jeu.md`](backlog-v3.2/09-ecran-de-jeu.md) |
| V3.2-70 | ☑ | sans | Une attaque demande sa cible ; l'attaque à mains nues existe | [`09-ecran-de-jeu.md`](backlog-v3.2/09-ecran-de-jeu.md) |
| V3.2-71 | ☑ | sans | L'outil de dés ne s'ouvre plus après le résultat | [`09-ecran-de-jeu.md`](backlog-v3.2/09-ecran-de-jeu.md) |
| V3.2-72 | ☑ | sans | La page wiki d'un PJ montre sa fiche, pas des titres vides | [`09-ecran-de-jeu.md`](backlog-v3.2/09-ecran-de-jeu.md) |
| V3.2-73 | ☑ | **avec** | Le tour d'un PNJ en combat | [`09-ecran-de-jeu.md`](backlog-v3.2/09-ecran-de-jeu.md) |
| V3.2-74 | ☑ | sans | Moral et fin du combat | [`09-ecran-de-jeu.md`](backlog-v3.2/09-ecran-de-jeu.md) |
| V3.2-75 | ☑ | sans | Le personnage à terre : jets contre la mort, un allié qui stabilise | [`09-ecran-de-jeu.md`](backlog-v3.2/09-ecran-de-jeu.md) |
| V3.2-76 | ☑ | sans | Le sort de qui tombe, et la fin de la partie solo | [`09-ecran-de-jeu.md`](backlog-v3.2/09-ecran-de-jeu.md) |
| V3.2-77 | ☑ | sans | Le butin passe chez le voleur, le capturé est enfermé | [`09-ecran-de-jeu.md`](backlog-v3.2/09-ecran-de-jeu.md) |
| V3.2-80 | ☑ | **avec** | Ce que les PNJ savent du personnage | [`08-fiche-pnj.md`](backlog-v3.2/08-fiche-pnj.md) |
| V3.2-81 | ☑ | sans | Les signes distinctifs dissimulés (paragraphes de description) | [`08-fiche-pnj.md`](backlog-v3.2/08-fiche-pnj.md) |
| V3.2-82 | ☑ | sans | Les jets opposés (mensonge contre Perspicacité, Discrétion contre Perception) | [`08-fiche-pnj.md`](backlog-v3.2/08-fiche-pnj.md) |
| V3.2-83 | ☑ | sans | « Annuler ce tour » efface aussi ce que le tour a appris | [`08-fiche-pnj.md`](backlog-v3.2/08-fiche-pnj.md) |
| V3.2-84 | ☑ | sans | Plus de verbes pour cacher | [`08-fiche-pnj.md`](backlog-v3.2/08-fiche-pnj.md) |
| V3.2-85 | ☑ | sans | Test d'intégration de la RLS des indices et du savoir des PNJ | [`08-fiche-pnj.md`](backlog-v3.2/08-fiche-pnj.md) |
| V3.2-86 | ☑ | sans | Les indices en combat | [`08-fiche-pnj.md`](backlog-v3.2/08-fiche-pnj.md) |
| V3.2-87 | ☑ | sans | Les indices dans le jeu à table | [`08-fiche-pnj.md`](backlog-v3.2/08-fiche-pnj.md) |
| V3.2-88 | ☑ | sans | En solo, le personnage créé est le personnage joué | [`11-debut-de-partie.md`](backlog-v3.2/11-debut-de-partie.md) |
| V3.2-89 | ☑ | sans | Un monde à soi pour chaque partie solo | [`11-debut-de-partie.md`](backlog-v3.2/11-debut-de-partie.md) |
| V3.2-90 | ☑ | sans | La graine du monde | [`11-debut-de-partie.md`](backlog-v3.2/11-debut-de-partie.md) |
| V3.2-91 | ☑ | sans | L'écran « Nouvelle partie » | [`11-debut-de-partie.md`](backlog-v3.2/11-debut-de-partie.md) |
| V3.2-92 | ☑ | sans | Partir d'une carte importée | [`11-debut-de-partie.md`](backlog-v3.2/11-debut-de-partie.md) |
| V3.2-93 | ☑ | **avec** | Le parcours de première partie et la scène d'ouverture | [`11-debut-de-partie.md`](backlog-v3.2/11-debut-de-partie.md) |
| V3.2-94 | ☑ | **avec** | Une quête proposée, acceptée, suivie | [`12-quetes-et-sorts.md`](backlog-v3.2/12-quetes-et-sorts.md) |
| V3.2-95 | ☑ | **avec** | La quête avance avec l'histoire | [`12-quetes-et-sorts.md`](backlog-v3.2/12-quetes-et-sorts.md) |
| V3.2-96 | ☑ | sans | Lancer un sort en solo | [`12-quetes-et-sorts.md`](backlog-v3.2/12-quetes-et-sorts.md) |
| V3.2-97 | ☑ | sans | Les sorts en combat | [`12-quetes-et-sorts.md`](backlog-v3.2/12-quetes-et-sorts.md) |
| V3.2-98 | ☑ | sans | Les chiffres de fin de partie : sorts, quêtes, repas, nuits | [`12-quetes-et-sorts.md`](backlog-v3.2/12-quetes-et-sorts.md) |
| V3.2-99 | ☑ | sans | Le titre « Bretteur » sans record de dégâts | [`09-ecran-de-jeu.md`](backlog-v3.2/09-ecran-de-jeu.md) |
| V3.2-100 | ☑ | **avec** | Le récit connaît l'état du personnage et le tempérament des présents | [`10-correctifs-moteur.md`](backlog-v3.2/10-correctifs-moteur.md) |
| V3.2-101 | ☑ | **avec** | Un oracle oui/non pour les actions libres incertaines | [`10-correctifs-moteur.md`](backlog-v3.2/10-correctifs-moteur.md) |
| V3.2-102 | ☑ | **avec** | Une sortie JSON garantie pour le modèle local | [`10-correctifs-moteur.md`](backlog-v3.2/10-correctifs-moteur.md) |
| V3.2-103 | ☑ | sans | Les signes distinctifs, en liste sur la fiche | [`09-ecran-de-jeu.md`](backlog-v3.2/09-ecran-de-jeu.md) |
| V3.2-104 | ☑ | sans | Le personnage se décrit à la création, et l'IA le lit | [`11-debut-de-partie.md`](backlog-v3.2/11-debut-de-partie.md) |
| V3.2-105 | ☑ | sans | Les réglages de la partie, depuis l'écran solo | [`11-debut-de-partie.md`](backlog-v3.2/11-debut-de-partie.md) |
| V3.2-106 | ☑ | sans | La faim et la soif | [`11-debut-de-partie.md`](backlog-v3.2/11-debut-de-partie.md) |
| V3.2-107 | ☑ | sans | La spec des intrigues et son ADR | [`13-intrigues.md`](backlog-v3.2/13-intrigues.md) |
| V3.2-108 | ☑ | sans | Noyau : le gabarit, le motif et la distribution des rôles | [`13-intrigues.md`](backlog-v3.2/13-intrigues.md) |
| V3.2-109 | ☑ | sans | Noyau : l'avancement chaque semaine, les effets et les indices | [`13-intrigues.md`](backlog-v3.2/13-intrigues.md) |
| V3.2-110 | ☑ | sans | La banque des gabarits de départ | [`13-intrigues.md`](backlog-v3.2/13-intrigues.md) |
| V3.2-111 | ☑ | **avec** | L'habillage d'une intrigue par l'IA | [`13-intrigues.md`](backlog-v3.2/13-intrigues.md) |
| V3.2-112 | ☑ | **avec** | Le contact : une quête née d'une intrigue | [`13-intrigues.md`](backlog-v3.2/13-intrigues.md) |
| V3.2-113 | ☑ | sans | Les réglages « densité d'intrigues » et « destinée » | [`13-intrigues.md`](backlog-v3.2/13-intrigues.md) |
| V3.2-114 | ☑ | **avec** | Le fil rouge des destinées héroïque et élu·e | [`13-intrigues.md`](backlog-v3.2/13-intrigues.md) |
| V3.2-115 | ☑ | sans | Trouver des intrigues dans la chronique (tamisage) | [`13-intrigues.md`](backlog-v3.2/13-intrigues.md) |
| V3.2-116 | ☑ | **avec** | La récompense d'une quête se négocie | [`12-quetes-et-sorts.md`](backlog-v3.2/12-quetes-et-sorts.md) |
| V3.2-117 | ☑ | sans | Les sorts de soin du SRD se jouent | [`12-quetes-et-sorts.md`](backlog-v3.2/12-quetes-et-sorts.md) |
| V3.2-118 | ☑ | sans | La durée d'un sort se décompte en combat | [`12-quetes-et-sorts.md`](backlog-v3.2/12-quetes-et-sorts.md) |
| V3.2-119 | ☑ | sans | « Annuler ce tour » retire l'état posé sur un adversaire | [`12-quetes-et-sorts.md`](backlog-v3.2/12-quetes-et-sorts.md) |
| V3.2-120 | ☑ | sans | Le récit lie les fiches connues (ADR 0129) | [`02-recit-et-liens.md`](backlog-v3.2/02-recit-et-liens.md) |
| V3.2-121 | ☑ | sans | Les indices à portée des sens | [`13-intrigues.md`](backlog-v3.2/13-intrigues.md) |
| V3.2-122 | ☑ | sans | Noyau : le plan d'un espace, tiré à graine fixe | [`14-plans-d-espace.md`](backlog-v3.2/14-plans-d-espace.md) |
| V3.2-123 | ☑ | sans | Les gabarits d'espace | [`14-plans-d-espace.md`](backlog-v3.2/14-plans-d-espace.md) |
| V3.2-124 | ☑ | sans | Ce qui change dans un plan est mémorisé | [`14-plans-d-espace.md`](backlog-v3.2/14-plans-d-espace.md) |
| V3.2-125 | ☑ | sans | Les positions dans la scène solo | [`14-plans-d-espace.md`](backlog-v3.2/14-plans-d-espace.md) |
| V3.2-126 | ☑ | sans | Fouiller à portée, et la place des indices | [`14-plans-d-espace.md`](backlog-v3.2/14-plans-d-espace.md) |
| V3.2-133 | ☑ | sans | Le questionnaire à la création, dans tous les modes | [`07-vie-du-monde.md`](backlog-v3.2/07-vie-du-monde.md) |
| V3.2-134 | ☑ | sans | La synthèse de la psyché et du caractère | [`07-vie-du-monde.md`](backlog-v3.2/07-vie-du-monde.md) |
| V3.2-135 | ☑ | sans | Les questions d'intimité | [`07-vie-du-monde.md`](backlog-v3.2/07-vie-du-monde.md) |
| V3.2-136 | ☑ | sans | Une réponse de compromis à chaque dilemme | [`07-vie-du-monde.md`](backlog-v3.2/07-vie-du-monde.md) |
| V3.2-139 | ☑ | sans | Noyau : la lumière et la vision sur la trame d'un plan | [`15-rendu-des-cartes.md`](backlog-v3.2/15-rendu-des-cartes.md) |
| V3.2-140 | ☑ | sans | Dessiner un plan d'espace, avec repli sur un caractère | [`15-rendu-des-cartes.md`](backlog-v3.2/15-rendu-des-cartes.md) |
| V3.2-141 | ☑ | sans | Garder la géométrie de la carte à l'import | [`15-rendu-des-cartes.md`](backlog-v3.2/15-rendu-des-cartes.md) |
| V3.2-142 | ☑ | sans | La carte du monde dessinée, limitée à ce que sait le personnage | [`15-rendu-des-cartes.md`](backlog-v3.2/15-rendu-des-cartes.md) |
| V3.2-143 | ☑ | sans | Les calques de la carte : le groupe, le brouillard de guerre, la météo, le jour et la nuit | [`15-rendu-des-cartes.md`](backlog-v3.2/15-rendu-des-cartes.md) |
| V3.2-144 | ☑ | sans | Un chapitre du fil rouge s'ouvre aussi à l'arrivée dans une ville | [`13-intrigues.md`](backlog-v3.2/13-intrigues.md) |
| V3.2-145 | ☑ | sans | « Annuler ce tour » défait ce que le moteur a fait vivre pendant le tour | [`13-intrigues.md`](backlog-v3.2/13-intrigues.md) |
| V3.2-146 | ☑ | sans | L'histoire du monde : figures, maisons et trahisons (couches 2 et 3) | [`13-intrigues.md`](backlog-v3.2/13-intrigues.md) |
| V3.2-148 | ☑ | sans | Analyser ce que coûte une session, et proposer les changements | [`16-outillage-claude.md`](backlog-v3.2/16-outillage-claude.md) |
| V3.2-149 | ☑ | sans | Lire une section, pas un document | [`16-outillage-claude.md`](backlog-v3.2/16-outillage-claude.md) |
| V3.2-150 | ☑ | sans | Déléguer à nouveau, avec des briefs à jour | [`16-outillage-claude.md`](backlog-v3.2/16-outillage-claude.md) |
| V3.2-151 | ☑ | sans | Séparer la règle de l'histoire, et indexer | [`16-outillage-claude.md`](backlog-v3.2/16-outillage-claude.md) |
| V3.2-152 | ☑ | sans | `CLAUDE.md` sous 200 lignes, consignes chargées à la demande | [`16-outillage-claude.md`](backlog-v3.2/16-outillage-claude.md) |
